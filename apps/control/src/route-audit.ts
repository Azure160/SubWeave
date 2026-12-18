import { createHash } from 'node:crypto';
import {
  compileProject,
  type CompileProjectInput,
  type TrafficRuleSource,
} from '@subweave/application';
import { openLocalRuntime } from '@subweave/cli/runtime';
import {
  loadLocalProject,
  inspectOnlineRules,
  parseNodeSource,
  resolveCompositionProfile,
  type ProjectDocument,
} from '@subweave/project';
import { RuleIndex } from './rule-index.js';
import { UserActionError } from './input-error.js';
import { editComposition } from './composition-edit.js';

type Row =
  | CompileProjectInput['trafficRules'][number]
  | ProjectDocument['trafficRules'][number];
type Group =
  | CompileProjectInput['policyGroups'][number]
  | ProjectDocument['policyGroups'][number];
interface Place {
  name: string;
  groupId?: string;
  line: number;
}
interface Finding {
  severity: 'error' | 'warning';
  message: string;
  place?: Place;
}
type Issue = (
  severity: Finding['severity'],
  message: string,
  place?: Place,
) => void;

function checkGroups(groups: readonly Group[], known: boolean, issue: Issue) {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const checking = new Set<string>(),
    done = new Map<string, boolean>();
  function reachable(id: string): boolean {
    if (done.has(id)) return !!done.get(id);
    const g = byId.get(id);
    if (!g) {
      issue('error', '引用了未启用的策略组「' + id + '」');
      return false;
    }
    if (checking.has(id)) {
      issue('error', '策略组「' + g.name + '」存在循环引用');
      return false;
    }
    checking.add(id);
    const nested = (g.groupIds ?? []).map(reachable);
    const available =
      !!g.nodeIds?.length || !!g.builtIns?.length || nested.some(Boolean);
    if (!available && (known || (!g.sourceIds?.length && !g.nodeIds?.length))) {
      issue(
        'warning',
        '策略组「' +
          g.name +
          '」未找到可用成员' +
          (g.emptyFallback
            ? '，空组将使用 ' + g.emptyFallback
            : '，请核对节点范围和分配规则'),
      );
    }
    checking.delete(id);
    done.set(id, available || !!g.emptyFallback);
    return !!done.get(id);
  }
  for (const g of groups) reachable(g.id);
  return byId;
}

export function auditOrder(
  doc: ProjectDocument,
  profileId: string,
  sources: readonly { id: string; rules: readonly Row[] }[],
  actual?: readonly Group[],
  initial: Finding[] = [],
) {
  const r = resolveCompositionProfile(doc, profileId);
  const profile = doc.profiles.find((p) => p.id === profileId);
  const findings: Finding[] = [],
    notes = new Set<string>();
  let errors = 0,
    warnings = 0;
  const issue: Issue = (severity, message, place) => {
    if (severity === 'error') errors++;
    else warnings++;
    if (findings.length < 200)
      findings.push({ severity, message, ...(place ? { place } : {}) });
  };
  for (const f of initial) issue(f.severity, f.message);
  const overrides = new Map(
    profile?.policyGroupOverrides?.map((g) => [g.id, g]),
  );
  const policies = new Map(doc.policyGroups.map((g) => [g.id, g]));
  const groups = checkGroups(
    actual ??
      r.policyGroupIds.flatMap(
        (id) => overrides.get(id) ?? policies.get(id) ?? [],
      ),
    !!actual,
    issue,
  );
  if (!actual) notes.add('未能完成节点编译，策略组成员只做静态检查。');
  const local = new Map(doc.trafficRuleGroups.map((g) => [g.id, g]));
  const enabled = r.trafficRuleGroupIds.flatMap((id) => {
    const g = local.get(id);
    if (!g) issue('error', '找不到规则组「' + id + '」');
    return g?.enabled ? [g] : [];
  });
  const ordered = r.routingPlanId
    ? enabled
    : [
        ...enabled.filter((g) => g.origin === 'custom'),
        ...enabled.filter((g) => g.origin !== 'custom'),
      ];
  const rulesById = new Map(doc.trafficRules.map((rule) => [rule.id, rule]));
  const base = r.trafficRuleIds.flatMap((id) => rulesById.get(id) ?? []);
  const attached = new Set(ordered.flatMap((g) => g.sourceIds));
  const bySource = new Map(sources.map((s) => [s.id, s.rules]));
  const index = new RuleIndex();
  const clientLists = new Map<string, string>();
  const places: Place[] = [];
  const target = (t: string | undefined, p: Place) => {
    if (t && !groups.has(t))
      issue('error', '目标策略「' + t + '」未在当前配置启用', p);
  };
  let external = 0;
  function add(rule: Row, p: Place) {
    target(rule.targetGroupId, p);
    const m = rule.matcher;
    if (m === 'MATCH') {
      places.push(p);
      return;
    }
    if (m === 'GEOSITE' || m === 'GEOIP' || m === 'RULE-SET') {
      external++;
      if (
        m === 'RULE-SET' &&
        !Object.hasOwn(r.settings['rule-providers'] ?? {}, rule.value ?? '')
      )
        issue('error', 'RULE-SET 未声明对应的规则集合', p);
      else notes.add(m + ' 仅检查相同引用，未展开设备上的数据库或外部文件。');
    }
    const earlier = index.add(
      places.length,
      m,
      rule.value ?? '',
      rule.targetBuiltIn ?? rule.targetGroupId ?? '',
      !!rule.noResolve,
    );
    if (earlier) {
      const loc = places[earlier.index];
      if (loc)
        issue(
          'warning',
          earlier.both
            ? '前面的 TCP 和 UDP 规则可能覆盖此处'
            : (earlier.duplicate
                ? '重复，首次出现于'
                : '可能被前面的规则覆盖，见') +
                '「' +
                loc.name +
                '」第 ' +
                String(loc.line) +
                ' 行',
          p,
        );
    }
    places.push(p);
  }
  const block = (rules: readonly Row[], name: string, groupId?: string) =>
    rules.forEach((rule, i) =>
      add(rule, { name, line: i + 1, ...(groupId ? { groupId } : {}) }),
    );
  const source = (id: string, name: string) => {
    const rules = bySource.get(id);
    if (!rules) {
      notes.add('「' + name + '」缺少本地规则快照，尚未检查其中的条目。');
      return;
    }
    block(rules, name);
  };
  block(
    base.filter((x) => x.matcher !== 'MATCH'),
    '独立规则',
  );
  let inserted = false;
  const standalone = () => {
    if (inserted) return;
    inserted = true;
    for (const id of r.trafficRuleSourceIds)
      if (!attached.has(id)) source(id, '独立来源 ' + id);
  };
  for (const g of ordered) {
    const provider = g.clientProvider;
    if (g.onlineSourceId || provider) standalone();
    if (provider) {
      const p = { name: g.name, line: 1, groupId: g.id };
      target(provider.targetGroupId, p);
      const key = JSON.stringify([
        provider.url,
        provider.format,
        provider.behavior,
      ]);
      const first = clientLists.get(key);
      if (first)
        issue(
          'warning',
          '与「' + first + '」引用同一份客户端清单，请检查优先级',
          p,
        );
      else if (provider.targetBuiltIn !== 'PASS') clientLists.set(key, g.name);
      external++;
      notes.add(
        '「' + g.name + '」由客户端同步，仅检查引用与出口，不读取客户端清单。',
      );
      places.push(p);
    }
    block(g.rules, g.name, g.id);
    for (const id of g.sourceIds) source(id, g.name + ' · 来源');
  }
  standalone();
  const final = base.filter((x) => x.matcher === 'MATCH');
  if (final.length !== 1) issue('error', '需要且只能有一条兜底 MATCH 规则');
  block(final, '统一兜底');
  return {
    errors,
    warnings,
    findings,
    notes: [...notes],
    external,
    count: places.length,
    groupCount: ordered.length,
  };
}

// Simulate only the two rule-edit commands. No writes, upstream fetches or publication.
export async function auditRoute(
  projectPath: string,
  dataDirectory: string,
  doc: ProjectDocument,
  content: string,
  payload: Record<string, unknown>,
) {
  const profileId =
    typeof payload.profileId === 'string' ? payload.profileId : '';
  const profile = doc.profiles.find((p) => p.id === profileId);
  if (!profile) throw new UserActionError('未选择有效配置');
  if ((profile.outputs ?? doc.outputs).every((t) => t === 'uri'))
    throw new UserActionError('纯节点订阅没有分流规则。');
  let draftId = typeof payload.id === 'string' ? payload.id : undefined;
  if (payload.rules !== undefined) {
    if (typeof payload.rules !== 'string')
      throw new UserActionError('规则文本无效');
    const result = await editComposition(
      doc,
      {
        action:
          payload.exception === true ? 'save-exceptions' : 'save-rule-group',
        scope: profile.common ? 'common' : 'subscription',
        profileId,
        id: draftId,
        name: payload.name,
        origin: payload.origin === 'template' ? 'template' : 'custom',
        rules: payload.rules,
      },
      () => Promise.reject(new UserActionError('离线检查禁止外部请求')),
    );
    if (!('document' in result)) throw new UserActionError('未能构造检查草稿');
    const before = new Set(doc.trafficRuleGroups.map((g) => g.id));
    doc = result.document;
    content = result.content;
    draftId =
      doc.trafficRuleGroups.find((g) => !before.has(g.id))?.id ?? draftId;
  }
  const runtime = await openLocalRuntime(dataDirectory);
  const partial = new Set<string>(),
    initial: Finding[] = [];
  const cached: TrafficRuleSource[] = [];
  try {
    const project = await loadLocalProject(projectPath, {
      projectContent: content,
      profileId,
      loadRemoteSource: async (d) => {
        const snapshot = await runtime.snapshots.getLatest(d.id);
        if (
          snapshot &&
          (snapshot.requestedUrl ?? snapshot.finalUrl) === d.url
        ) {
          try {
            const nodes = parseNodeSource(snapshot.content, d.id);
            return {
              ok: true,
              diagnostics: [],
              value: {
                source: {
                  source: { id: d.id, name: d.name, priority: d.priority },
                  nodes,
                },
                snapshot,
              },
            };
          } catch {
            /* A missing or unreadable snapshot cannot establish availability. */
          }
        }
        partial.add('节点来源缺少可用的本地快照，未访问上游。');
        return { ok: false, diagnostics: [] };
      },
      loadRemoteRuleSource: async (d) => {
        const id = d.requireRules
          ? 'rule:' +
            d.id +
            ':' +
            createHash('sha256').update(JSON.stringify(d)).digest('hex')
          : 'rule:' + d.id;
        const snapshot = await runtime.snapshots.getLatest(id);
        if (
          snapshot &&
          (snapshot.requestedUrl ?? snapshot.finalUrl) === d.url
        ) {
          try {
            const parsed = inspectOnlineRules(
              snapshot.content,
              d.format,
              d.upstreamTargets ?? [],
              d.targetGroupId
                ? { targetGroupId: d.targetGroupId }
                : { targetBuiltIn: d.targetBuiltIn ?? 'REJECT' },
            );
            const source = {
              id: d.id,
              rules: parsed.rules.map((rule) =>
                d.noResolve ? { ...rule, noResolve: true } : rule,
              ),
            };
            cached.push(source);
            return { ok: true, diagnostics: [], value: { source, snapshot } };
          } catch {
            /* Do not expose upstream content in error messages. */
          }
        }
        partial.add('部分在线规则没有可用快照，未请求上游。');
        return { ok: false, diagnostics: [] };
      },
    });
    let actual: readonly Group[] | undefined;
    if (project.ok && !partial.size) {
      const compiled = compileProject({
        ...project.value.compileInput,
        profileId,
      });
      if (compiled.ok) actual = compiled.value.renderInput.groups;
      else
        for (const error of compiled.diagnostics.filter(
          (d) => d.severity === 'error',
        )) {
          initial.push({
            severity: 'error',
            message:
              error.code === 'COMPILATION_UNFROZEN_RULE_PROVIDER'
                ? '共享配置不可直接透传 rule-providers，请使用在线规则的客户端同步。'
                : '编译未通过 · ' + error.code,
          });
        }
    } else if (!project.ok && !partial.size)
      partial.add('部分输入无法读取，未完成编译。');
    const report = auditOrder(
      doc,
      profileId,
      project.ok
        ? (project.value.compileInput.trafficRuleSources ?? cached)
        : cached,
      actual,
      initial,
    );
    return { ...report, draftId, notes: [...report.notes, ...partial] };
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}
