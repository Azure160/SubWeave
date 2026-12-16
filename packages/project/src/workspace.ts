import { createHash, randomUUID } from 'node:crypto';
import { canonicalJson } from '@subweave/domain';
import {
  compileProject,
  type CompileProjectInput,
} from '@subweave/application';
import { resolveProfile } from '@subweave/compiler';
import {
  parseInputDocument,
  parseClashYaml,
  fetchSubscription,
  nodeDnsResolver,
  NodeSafeHttpTransport,
} from '@subweave/input';
import { parse, stringify } from 'yaml';
import { projectDocumentSchema, type ProjectDocument } from './schema.js';
import { setRoutingGroups } from './routing.js';
import { ruleConditionError } from '@subweave/target-mihomo';
import { serializeUsage } from '@subweave/source';

import { MAX_TEMPLATE_BYTES } from './limits.js';
const MAX_BYTES = MAX_TEMPLATE_BYTES;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
export const workspaceId = (prefix: string) =>
  `${prefix}-${randomUUID().slice(0, 8)}`;

function yamlObject(content: string): Record<string, unknown> {
  if (Buffer.byteLength(content) > MAX_BYTES)
    throw new Error('模板超过 2 MiB 限制');
  const value: unknown = parse(content, {
    uniqueKeys: true,
    maxAliasCount: 20,
    merge: true,
  });
  if (!record(value)) throw new Error('模板必须是 YAML 对象');
  return value;
}

/** A single safe fetch boundary for URL imports; redirects and DNS are checked. */
export async function readTemplateData(url: string) {
  const result = await fetchSubscription('template-import', url, {
    resolver: nodeDnsResolver,
    transport: new NodeSafeHttpTransport(),
    maxBytes: MAX_BYTES,
  });
  if (!result.ok || result.value.notModified)
    throw new Error('无法安全读取远程模板，请检查地址、网络和文件大小');
  return { ...result.value, usage: serializeUsage(result.value.usage) };
}
export async function readTemplateUrl(url: string): Promise<string> {
  return (await readTemplateData(url)).content;
}

export function parseNodeSource(content: string, sourceId: string) {
  const parsed = parseInputDocument({ content, sourceId });
  if (!parsed.ok)
    throw new Error(
      `节点解析失败：${parsed.diagnostics
        .filter((d) => d.severity === 'error')
        .map((d) => d.code)
        .join('、')}`,
    );
  return parsed.value.nodes;
}

export function nodeCatalog(content: string, sourceId: string) {
  return parseNodeSource(content, sourceId).map((node) => ({
    id: node.id,
    sourceId,
    revision: createHash('sha256').update(canonicalJson(node)).digest('hex'),
    name: node.displayName,
    protocol: node.protocol,
    key: node.sourceNodeKey,
    server: node.server,
    port: node.port,
  }));
}

/** Rules are mapped to local groups only. No remote groups/settings are activated. */
export function parseWorkspaceRules(
  content: string,
  project: Pick<ProjectDocument, 'policyGroups'>,
  options: { id: string; target?: string; allowFinal?: boolean },
) {
  const trimmed = content.trim();
  let lines: unknown;
  if (
    /^(?:---\s*\n)?\s*(?:rules|payload|proxies|port|mixed-port|allow-lan|dns|mode|log-level|socks-port|proxy-groups)\s*:/mu.test(
      trimmed,
    )
  ) {
    const raw = yamlObject(trimmed);
    lines = raw.rules ?? raw.payload;
  } else
    lines = trimmed
      .split(/\r?\n/u)
      .filter((line) => line.trim() && !line.trim().startsWith('#'));
  if (
    !Array.isArray(lines) ||
    lines.length > 100_000 ||
    !lines.every((line) => typeof line === 'string')
  )
    throw new Error('需要 rules/payload 字符串列表，或每行一条 Clash 规则');
  const groups = new Map(
    project.policyGroups.map((group) => [group.name, group.id]),
  );
  const groupIds = new Set(project.policyGroups.map((group) => group.id));
  const builtIns = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS']);
  const rules = lines.flatMap((line: string, index: number) => {
    const fields = line.split(',').map((value) => value.trim());
    const matcher = fields[0];
    if (matcher === 'MATCH' && !options.allowFinal) return [];
    const expected = matcher === 'MATCH' ? 2 : 3;
    const explicitTarget = !!options.target && matcher !== 'MATCH';
    const validFields = explicitTarget
      ? fields.length === 2 ||
        fields.length === 3 ||
        (fields.length === 4 && fields.at(-1) === 'no-resolve')
      : fields.length === expected ||
        (fields.length === expected + 1 && fields.at(-1) === 'no-resolve');
    if (!validFields || fields.some((field) => !field))
      throw new Error(
        `第 ${String(index + 1)} 条规则格式不受支持，未导入任何规则`,
      );
    const target = options.target ?? fields[expected - 1] ?? '';
    const targetGroupId = groupIds.has(target) ? target : groups.get(target);
    if (!targetGroupId && !builtIns.has(target))
      throw new Error(
        `第 ${String(index + 1)} 条规则的目标策略不存在，请选择本地目标策略后重试`,
      );
    return [
      {
        id: `${options.id}-${String(index + 1)}`,
        matcher,
        ...(matcher === 'MATCH' ? {} : { value: fields[1] }),
        ...(targetGroupId ? { targetGroupId } : { targetBuiltIn: target }),
        ...(fields.at(-1) === 'no-resolve' ? { noResolve: true } : {}),
      },
    ];
  });
  // Reuse the authoritative schema, not a second weaker rule validator.
  const validated = projectDocumentSchema.shape.trafficRules.parse(rules);
  for (const [index, rule] of validated.entries()) {
    const error = ruleConditionError(rule);
    if (error) throw new Error(`第 ${String(index + 1)} 条规则：${error}`);
  }
  return validated;
}

export function importBaseConfiguration(
  content: string,
  name = '我的基础配置',
) {
  const raw = yamlObject(content);
  if (raw['proxy-providers'] !== undefined)
    throw new Error(
      '基础配置含 proxy-providers；请先展开为 proxies，避免导入后丢失动态成员',
    );
  if (!Array.isArray(raw['proxy-groups']) || !Array.isArray(raw.rules))
    throw new Error('基础配置需要 proxy-groups 和 rules');
  const parsed = parseClashYaml(
    stringify({ proxies: raw.proxies }),
    'base-nodes',
  );
  if (!parsed.ok)
    throw new Error(
      `基础节点无法解析：${parsed.diagnostics.map((d) => d.code).join('、')}`,
    );
  if (parsed.value.nodes.some((node) => Object.keys(node.extensions).length))
    throw new Error('基础节点包含尚未映射的字段；为防止参数丢失，拒绝导入');
  const nodeNames = new Map(
    parsed.value.nodes.map((node) => [node.displayName, node.id]),
  );
  if (nodeNames.size !== parsed.value.nodes.length)
    throw new Error('基础节点名称重复，请先修改名称');
  const groupNames = new Map<string, string>();
  raw['proxy-groups'].forEach((group, index) => {
    if (
      !record(group) ||
      typeof group.name !== 'string' ||
      groupNames.has(group.name)
    )
      throw new Error('基础策略组名称无效或重复');
    groupNames.set(group.name, `base-group-${String(index + 1)}`);
  });
  const groups = raw['proxy-groups'].map((group) => {
    if (
      !record(group) ||
      !Array.isArray(group.proxies) ||
      !group.proxies.every((member) => typeof member === 'string')
    )
      throw new Error('策略组需要显式 proxies 成员');
    const supported = new Set([
      'name',
      'type',
      'proxies',
      'url',
      'interval',
      'tolerance',
      'strategy',
      'empty-fallback',
    ]);
    if (Object.keys(group).some((key) => !supported.has(key)))
      throw new Error('基础策略组含尚未映射的选项，拒绝静默丢弃');
    const builtIns: string[] = [],
      nodeIds: string[] = [],
      groupIds: string[] = [],
      memberOrder: string[] = [];
    for (const member of group.proxies) {
      const node = nodeNames.get(member),
        child = groupNames.get(member);
      if (node) {
        nodeIds.push(node);
        memberOrder.push(`node:${node}`);
      } else if (child) {
        groupIds.push(child);
        memberOrder.push(`group:${child}`);
      } else if (['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'].includes(member)) {
        builtIns.push(member);
        memberOrder.push(`built-in:${member}`);
      } else throw new Error('基础策略组引用了不存在的成员');
    }
    return {
      id: groupNames.get(String(group.name)),
      name: group.name,
      type: group.type,
      nodeIds,
      groupIds,
      builtIns,
      memberOrder,
      ...Object.fromEntries(
        ['url', 'interval', 'tolerance', 'strategy'].flatMap((key) =>
          group[key] === undefined ? [] : [[key, group[key]]],
        ),
      ),
      ...(group['empty-fallback']
        ? { emptyFallback: group['empty-fallback'] }
        : {}),
    };
  });
  const settings = Object.fromEntries(
    Object.entries(raw).filter(
      ([key]) => !['proxies', 'proxy-groups', 'rules'].includes(key),
    ),
  );
  let document = projectDocumentSchema.parse({
    version: 1,
    publicationId: 'full',
    defaultProfile: 'full',
    sources: [
      {
        id: 'base-nodes',
        name,
        type: 'inline',
        content: stringify({ proxies: raw.proxies }),
        priority: 1000,
      },
    ],
    profiles: [
      {
        id: 'full',
        name: '完整版',
        sourceIds: { operation: 'replace', values: ['base-nodes'] },
        policyGroupIds: {
          operation: 'replace',
          values: [...groupNames.values()],
        },
        trafficRuleGroupIds: { operation: 'replace', values: ['base-rules'] },
        settings,
      },
    ],
    policyGroups: groups,
    trafficRules: [{ id: 'final', matcher: 'MATCH', targetBuiltIn: 'DIRECT' }],
    materials: [
      {
        id: 'base',
        name,
        origin: 'local',
        sourceId: 'base-nodes',
        ruleGroupIds: ['base-rules'],
      },
    ],
  });
  const rules = parseWorkspaceRules(stringify({ rules: raw.rules }), document, {
    id: 'base-rule',
    allowFinal: true,
  });
  if (
    rules.filter((rule) => rule.matcher === 'MATCH').length !== 1 ||
    rules.at(-1)?.matcher !== 'MATCH'
  )
    throw new Error('基础配置需要且只能有一条位于最后的 MATCH');
  document = projectDocumentSchema.parse({
    ...document,
    trafficRules: rules.filter((rule) => rule.matcher === 'MATCH'),
    trafficRuleGroups: [
      {
        id: 'base-rules',
        name: `${name} · 原始规则`,
        origin: 'base',
        enabled: true,
        rules: rules.filter((rule) => rule.matcher !== 'MATCH'),
      },
    ],
    profiles: document.profiles.map((profile) => ({
      ...profile,
      trafficRuleIds: {
        operation: 'replace',
        values: rules
          .filter((rule) => rule.matcher === 'MATCH')
          .map((rule) => rule.id),
      },
    })),
  });
  const verified = compileProject({
    profileId: 'full',
    sources: [
      {
        source: { id: 'base-nodes', name, priority: 1000 },
        nodes: parsed.value.nodes,
      },
    ],
    profiles: document.profiles as CompileProjectInput['profiles'],
    assignmentRules: [],
    policyGroups: document.policyGroups as CompileProjectInput['policyGroups'],
    trafficRules: document.trafficRules as CompileProjectInput['trafficRules'],
    trafficRuleGroups: document.trafficRuleGroups as NonNullable<
      CompileProjectInput['trafficRuleGroups']
    >,
  });
  if (!verified.ok)
    throw new Error(
      `基础配置校验失败：${verified.diagnostics
        .filter((d) => d.severity === 'error')
        .slice(0, 5)
        .map((d) => (d.code === 'MIHOMO_SETTINGS_INVALID' ? d.message : d.code))
        .join('；')}`,
    );
  return {
    document,
    content: stringify(document, { lineWidth: 0 }),
    catalog: parsed.value.nodes.map((node) => ({
      id: node.id,
      sourceId: node.sourceId,
      name: node.displayName,
      protocol: node.protocol,
      key: node.sourceNodeKey,
      server: node.server,
      port: node.port,
    })),
    report: {
      nodes: parsed.value.nodes.length,
      groups: groups.length,
      rules: rules.length,
      message: '已保留原始路由、策略成员顺序和客户端设置。',
    },
  };
}

export interface MaterialImportOptions {
  readonly name: string;
  readonly url?: string;
  readonly location?: string;
  readonly profileId: string;
  readonly groupId?: string;
  readonly attach?: boolean;
  readonly prefix?: string;
  readonly includeRules?: boolean;
  readonly ruleTarget?: string;
  readonly metered?: boolean;
  readonly conflictPolicy?: 'none' | 'ip' | 'ip-port';
  readonly extractUnusedRules?: boolean;
}

export function importMaterial(
  current: ProjectDocument,
  content: string,
  options: MaterialImportOptions,
) {
  const document = structuredClone(current);
  const resolved = resolveProfile(
    options.profileId,
    document.profiles as CompileProjectInput['profiles'],
    document.routingPlans,
  );
  if (!resolved.ok) throw new Error('订阅版本或路由方案无效');
  if (
    options.groupId &&
    !resolved.value.policyGroupIds.includes(options.groupId)
  )
    throw new Error('默认策略组不属于当前版本');
  const attach = options.attach !== false;
  const id = workspaceId('material'),
    sourceId = `${id}-nodes`,
    ruleId = `${id}-fallback`;
  let rawTemplate: Record<string, unknown> | undefined;
  try {
    rawTemplate = yamlObject(content);
  } catch {
    /* URI list */
  }
  const hasNodes = !rawTemplate || Array.isArray(rawTemplate.proxies);
  if (
    !hasNodes &&
    !Array.isArray(rawTemplate?.rules) &&
    !Array.isArray(rawTemplate?.payload)
  )
    throw new Error('素材不包含可提取的节点或规则');
  const catalog = hasNodes ? nodeCatalog(content, sourceId) : [];
  const priority = Math.max(
    -1_000_000,
    Math.min(0, ...document.sources.map((source) => source.priority)) - 10,
  );
  if (hasNodes)
    document.sources.push({
      id: sourceId,
      name: options.name,
      priority,
      namePrefix: options.prefix ?? `${options.name} · `,
      ...(options.url
        ? {
            type: 'url' as const,
            url: options.url,
            metered: options.metered ?? false,
            ...(options.conflictPolicy !== undefined
              ? { conflictPolicy: options.conflictPolicy }
              : {}),
            staleIfErrorSeconds: 86400,
          }
        : { type: 'inline' as const, content }),
    });
  if (hasNodes && attach && options.groupId)
    document.assignmentRules.push({
      id: ruleId,
      priority: -1000,
      matcher: { type: 'source', sourceIds: [sourceId] },
      actions: [{ type: 'add-to-group', groupId: options.groupId }],
      terminal: true,
    });
  const profile = document.profiles.find(
    (profile) => profile.id === options.profileId,
  );
  if (!profile) throw new Error('订阅版本不存在');
  if (hasNodes && attach)
    profile.sourceIds = {
      operation: 'replace',
      values: [...resolved.value.sourceIds, sourceId],
    };
  if (
    hasNodes &&
    attach &&
    resolved.value.nodeSelection?.sourceIds &&
    !resolved.value.nodeSelection.nodeIds
  )
    profile.nodeSelection = {
      ...resolved.value.nodeSelection,
      sourceIds: [...resolved.value.nodeSelection.sourceIds, sourceId],
    } as ProjectDocument['profiles'][number]['nodeSelection'];
  if (hasNodes && attach && options.groupId)
    profile.assignmentRuleIds = {
      operation: 'replace',
      values: [...resolved.value.assignmentRuleIds, ruleId],
    };
  const groupId = `${id}-rules`;
  let ruleCount = 0,
    ruleTemplate: string | undefined,
    extracted = false;
  try {
    const raw = yamlObject(content);
    if (Array.isArray(raw.rules) || Array.isArray(raw.payload))
      ruleTemplate = stringify({ rules: raw.rules ?? raw.payload });
  } catch {
    /* Sharing URI lists have no YAML rules to extract. */
  }
  if (
    options.includeRules ||
    (options.extractUnusedRules !== false && ruleTemplate)
  ) {
    let rules: ProjectDocument['trafficRules'] = [];
    try {
      const policyGroups = document.policyGroups.map(
        (group) =>
          profile.policyGroupOverrides?.find(
            (override) => override.id === group.id,
          ) ?? group,
      );
      rules = parseWorkspaceRules(
        ruleTemplate ?? content,
        { policyGroups },
        {
          id: groupId,
          ...(options.ruleTarget ? { target: options.ruleTarget } : {}),
        },
      );
      extracted = true;
    } catch (error) {
      if (options.includeRules) throw error;
    }
    ruleCount = rules.length;
    const dynamic =
      options.includeRules && !!options.url && !!options.ruleTarget;
    if (dynamic) {
      const target = document.policyGroups.some(
        (group) => group.id === options.ruleTarget,
      )
        ? { targetGroupId: options.ruleTarget }
        : { targetBuiltIn: options.ruleTarget };
      document.trafficRuleSources.push(
        projectDocumentSchema.shape.trafficRuleSources.unwrap().element.parse({
          id: `${id}-rule-source`,
          type: 'url',
          url: options.url,
          format: 'clash-yaml',
          requireRules: true,
          staleIfErrorSeconds: 86400,
          ...target,
        }),
      );
    }
    if (extracted)
      document.trafficRuleGroups.push({
        id: groupId,
        name: `${options.name} · 规则`,
        enabled: true,
        origin: 'template',
        rules: dynamic ? [] : rules,
        sourceIds: dynamic ? [`${id}-rule-source`] : [],
      });
    if (options.includeRules) {
      const prior = resolved.value.trafficRuleGroupIds;
      const custom = new Set(
        document.trafficRuleGroups
          .filter((group) => group.origin === 'custom')
          .map((group) => group.id),
      );
      const ordered = profile.routingPlanId
        ? prior
        : [
            ...prior.filter((id) => custom.has(id)),
            ...prior.filter((id) => !custom.has(id)),
          ];
      setRoutingGroups(
        document,
        profile,
        [...ordered, groupId],
        profile.routingPlanId ? undefined : `${profile.name} · 路由`,
        resolved.value,
      );
    }
  }
  document.materials.push({
    id,
    name: options.name,
    origin: options.url ? 'url' : options.location ? 'local' : 'inline',
    ...(options.url || options.location
      ? { location: options.url ?? options.location }
      : {}),
    ...(hasNodes ? { sourceId } : {}),
    ruleGroupIds: extracted ? [groupId] : [],
    ...(ruleTemplate && !extracted ? { ruleTemplate } : {}),
  });
  const validated = projectDocumentSchema.parse(document);
  return {
    document: validated,
    content: stringify(validated, { lineWidth: 0 }),
    catalog,
    report: {
      nodes: catalog.length,
      rules: ruleCount,
      message: options.includeRules
        ? '节点与规则已拆为独立模块；原规则在模板规则之前，MATCH 仍由本地控制。'
        : hasNodes && attach
          ? '已接入节点，规则提取备用但未启用；外部策略组、DNS 和客户端设置均未启用。'
          : hasNodes
            ? '已提取节点和规则素材，未修改任何订阅版本。'
            : '已提取规则素材备用，请在路由方案菜单映射并启用；未创建空节点来源。',
    },
  };
}
