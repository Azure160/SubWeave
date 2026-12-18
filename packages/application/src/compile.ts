import { validClientProvider, type ClientProvider } from './client-provider.js';
import type {
  AssignedNode,
  AssignmentRule,
  MergeOptions,
  NodeConflictReport,
  ProfileDefinition,
  ResolvedProfile,
  SourceNodes,
} from '@subweave/compiler';
import {
  assignNodes,
  createOutputNames,
  mergeSourceNodes,
  resolveProfile,
} from '@subweave/compiler';
import type { Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';
import type {
  MihomoArtifact,
  MihomoPolicyGroup,
  MihomoTrafficRule,
  MihomoRenderInput,
} from '@subweave/target-mihomo';
import { renderMihomo } from '@subweave/target-mihomo';

export interface CompileProjectInput {
  readonly nodeOnly?: boolean;
  readonly profileId: string;
  readonly sources: readonly SourceNodes[];
  readonly profiles: readonly ProfileDefinition[];
  readonly assignmentRules: readonly AssignmentRule[];
  readonly policyGroups: readonly MihomoPolicyGroup[];
  readonly policyGroupOverrides?: Readonly<
    Record<string, readonly MihomoPolicyGroup[]>
  >;
  readonly trafficRules: readonly MihomoTrafficRule[];
  readonly trafficRuleSources?: readonly TrafficRuleSource[];
  readonly trafficRuleGroups?: readonly TrafficRuleGroup[];
  readonly routingPlans?: Parameters<typeof resolveProfile>[2];
  readonly merge?: MergeOptions;
}

export interface TrafficRuleSource {
  readonly id: string;
  readonly rules: readonly MihomoTrafficRule[];
}

export interface TrafficRuleGroup {
  readonly id: string;
  readonly name: string;
  readonly origin: 'custom' | 'base' | 'template';
  readonly enabled: boolean;
  readonly rules: readonly MihomoTrafficRule[];
  readonly sourceIds: readonly string[];
  readonly onlineSourceId?: string;
  readonly clientProvider?: ClientProvider;
}

export interface CompilationExplain {
  readonly profile: ResolvedProfile;
  readonly conflicts: readonly NodeConflictReport[];
  readonly assignments: readonly AssignedNode[];
  readonly ruleGroups: readonly {
    readonly id: string;
    readonly name: string;
    readonly origin: string;
    readonly count: number;
  }[];
}

export interface CompiledProject {
  readonly artifact: MihomoArtifact;
  readonly explain: CompilationExplain;
  readonly renderInput: MihomoRenderInput;
}

function selectedById<T extends { readonly id: string }>(
  all: readonly T[],
  ids: readonly string[],
  kind: string,
  diagnostics: Diagnostic[],
): readonly T[] {
  const byId = new Map(all.map((item) => [item.id, item]));
  return ids.flatMap((id) => {
    const item = byId.get(id);
    if (item) return [item];
    diagnostics.push(
      diagnostic(
        'COMPILATION_REFERENCE_MISSING',
        'error',
        `Profile references missing ${kind}: ${id}`,
        { metadata: { id, kind } },
      ),
    );
    return [];
  });
}

export function compileProject(
  input: CompileProjectInput,
): Result<CompiledProject> {
  const diagnostics: Diagnostic[] = [];
  const resolvedProfile = resolveProfile(
    input.profileId,
    input.profiles,
    input.routingPlans,
  );
  const profile: Result<ResolvedProfile> =
    resolvedProfile.ok && input.nodeOnly
      ? success(
          {
            ...resolvedProfile.value,
            policyGroupIds: [],
            assignmentRuleIds: [],
            trafficRuleGroupIds: [],
            trafficRuleSourceIds: [],
            trafficRuleIds: ['node-only-final'],
            settings: {},
          },
          resolvedProfile.diagnostics,
        )
      : resolvedProfile;
  diagnostics.push(...profile.diagnostics);
  if (!profile.ok) return failure(diagnostics);

  const sourceIds = new Set(
    profile.value.sourceIds.filter(
      (id) =>
        !profile.value.nodeSelection?.sourceIds ||
        profile.value.nodeSelection.sourceIds.includes(id),
    ),
  );
  let selectedSources = input.sources.filter(({ source }) =>
    sourceIds.has(source.id),
  );
  const selection = profile.value.nodeSelection;
  if (
    !input.nodeOnly &&
    profile.value.settings['rule-providers'] &&
    input.profiles.some(
      (item) => item.common && profile.value.linearization.includes(item.id),
    )
  )
    return failure([
      diagnostic(
        'COMPILATION_UNFROZEN_RULE_PROVIDER',
        'error',
        '通用配置模式不允许直接输出 rule-providers。请在规则页添加在线规则来源，选择服务端或客户端同步。',
      ),
    ]);
  if (selection && profile.value.settings['proxy-providers'])
    return failure([
      diagnostic(
        'COMPILATION_NODE_SELECTION_PROVIDER_UNSAFE',
        'error',
        '节点筛选版本不允许携带未筛选的 proxy-providers，请先展开为节点素材，避免分享越界。',
      ),
    ]);
  selectedSources = selectedSources.map(({ source, nodes }) => ({
    source,
    nodes: nodes
      .filter(
        (node) =>
          !source.disabledNodeIds?.includes(node.id) &&
          (!selection?.sourceIds || selection.sourceIds.includes(source.id)) &&
          (!selection?.nodeIds ||
            selection.nodeIds.includes(node.id) ||
            selection.followSourceIds?.includes(node.sourceId)) &&
          !selection?.excludeNodeIds?.includes(node.id),
      )
      .map((node) => ({
        ...node,
        tags: [
          ...new Set([...node.tags, ...(source.nodeTags?.[node.id] ?? [])]),
        ],
        displayName:
          source.nodeNames?.[node.id] ??
          `${source.namePrefix ?? ''}${node.displayName}`,
      })),
  }));
  if (selection?.nodeIds?.length) {
    const available = new Set(
      selectedSources.flatMap(({ nodes }) => nodes.map((node) => node.id)),
    );
    const missing = selection.nodeIds.filter(
      (id) => !available.has(id) && !selection.excludeNodeIds?.includes(id),
    );
    if (missing.length)
      diagnostics.push(
        diagnostic(
          'COMPILATION_SELECTED_NODE_MISSING',
          'error',
          `已固定选择的 ${String(missing.length)} 个节点已不可用，请确认节点范围后重试。`,
        ),
      );
  }
  for (const id of sourceIds) {
    if (!selectedSources.some(({ source }) => source.id === id)) {
      diagnostics.push(
        diagnostic(
          'COMPILATION_SOURCE_MISSING',
          'error',
          `Profile references missing source: ${id}`,
          { metadata: { sourceId: id } },
        ),
      );
    }
  }
  if (diagnostics.some(({ severity }) => severity === 'error'))
    return failure(diagnostics);

  const merged = mergeSourceNodes(selectedSources, input.merge);
  diagnostics.push(...merged.diagnostics);
  if (!merged.ok) return failure(diagnostics);

  const rules = selectedById(
    input.assignmentRules,
    profile.value.assignmentRuleIds,
    'assignment rule',
    diagnostics,
  );
  const overrides = new Map(
    (input.policyGroupOverrides?.[input.profileId] ?? []).map((group) => [
      group.id,
      group,
    ]),
  );
  const groups = selectedById(
    input.policyGroups.map((group) => overrides.get(group.id) ?? group),
    profile.value.policyGroupIds,
    'policy group',
    diagnostics,
  );
  const trafficRules = selectedById(
    input.nodeOnly
      ? [{ id: 'node-only-final', matcher: 'MATCH', targetBuiltIn: 'REJECT' }]
      : input.trafficRules,
    profile.value.trafficRuleIds,
    'traffic rule',
    diagnostics,
  );
  const selectedGroupIds = new Set(groups.map((group) => group.id));
  for (const rule of rules)
    for (const action of rule.actions) {
      if (
        (action.type === 'add-to-group' ||
          action.type === 'remove-from-group') &&
        !selectedGroupIds.has(action.groupId)
      )
        diagnostics.push(
          diagnostic(
            'COMPILATION_ASSIGNMENT_GROUP_MISSING',
            'error',
            `Assignment rule ${rule.id} references a group not selected by this profile.`,
          ),
        );
    }
  const ruleGroups = selectedById(
    input.trafficRuleGroups ?? [],
    profile.value.trafficRuleGroupIds,
    'traffic rule group',
    diagnostics,
  ).filter((group) => group.enabled);
  // Custom overrides always precede base/template groups; stable order within each tier.
  const orderedGroups = profile.value.routingPlanId
    ? ruleGroups
    : [
        ...ruleGroups.filter((group) => group.origin === 'custom'),
        ...ruleGroups.filter((group) => group.origin !== 'custom'),
      ];
  const trafficRuleSources = selectedById(
    input.trafficRuleSources ?? [],
    [
      ...new Set([
        ...profile.value.trafficRuleSourceIds,
        ...orderedGroups.flatMap((group) => group.sourceIds),
      ]),
    ],
    'traffic rule source',
    diagnostics,
  );
  for (const group of orderedGroups)
    if (group.rules.some((rule) => rule.matcher === 'MATCH'))
      diagnostics.push(
        diagnostic(
          'COMPILATION_RULE_GROUP_MATCH_FORBIDDEN',
          'error',
          '规则分组不能包含 MATCH；请在统一兜底处设置。',
          { metadata: { groupId: group.id } },
        ),
      );
  for (const source of trafficRuleSources) {
    if (source.rules.some(({ matcher }) => matcher === 'MATCH'))
      diagnostics.push(
        diagnostic(
          'COMPILATION_RULE_SOURCE_MATCH_FORBIDDEN',
          'error',
          `Traffic rule source ${source.id} contains a final MATCH rule.`,
          { metadata: { sourceId: source.id } },
        ),
      );
  }
  if (diagnostics.some(({ severity }) => severity === 'error'))
    return failure(diagnostics);

  const userRules = trafficRules.filter(({ matcher }) => matcher !== 'MATCH');
  const finalRules = trafficRules.filter(({ matcher }) => matcher === 'MATCH');
  const sourceMap = new Map(
    trafficRuleSources.map((source) => [source.id, source]),
  );
  const attachedSources = new Set(
    orderedGroups.flatMap((group) => group.sourceIds),
  );
  const standaloneRules = trafficRuleSources
    .filter((source) => !attachedSources.has(source.id))
    .flatMap(({ rules }) => rules);
  const providers: Record<string, unknown> = {};
  const generated = new Set<MihomoTrafficRule>();
  const segments = orderedGroups.map((group) => {
    const p = group.clientProvider;
    if (!p)
      return {
        group,
        rules: [
          ...group.rules,
          ...group.sourceIds.flatMap((id) => sourceMap.get(id)?.rules ?? []),
        ],
      };
    const key = 'sw-' + group.id;
    if (
      !validClientProvider(p) ||
      group.origin !== 'template' ||
      group.onlineSourceId ||
      group.rules.length ||
      group.sourceIds.length ||
      profile.value.settings['rule-providers']
    ) {
      diagnostics.push(
        diagnostic(
          'INVALID_CLIENT_PROVIDER',
          'error',
          '客户端清单配置无效，或与已有规则来源冲突。',
        ),
      );
      return { group, rules: [] };
    }
    providers[key] = {
      type: 'http',
      behavior: p.behavior,
      format: p.format,
      url: p.url,
      interval: p.interval,
      'size-limit': 16777216,
    };
    const rule: MihomoTrafficRule = {
      id: key,
      matcher: 'RULE-SET',
      value: key,
      ...(p.targetBuiltIn
        ? { targetBuiltIn: p.targetBuiltIn }
        : p.targetGroupId
          ? { targetGroupId: p.targetGroupId }
          : {}),
    };
    generated.add(rule);
    return { group, rules: [rule] };
  });
  const firstOnline = segments.findIndex(
    ({ group }) => group.onlineSourceId ?? group.clientProvider,
  );
  if (diagnostics.some(({ severity }) => severity === 'error'))
    return failure(diagnostics);
  const orderedTrafficRules = [...userRules];
  for (const [index, { rules }] of segments.entries()) {
    if (index === firstOnline)
      for (const rule of standaloneRules) orderedTrafficRules.push(rule);
    for (const rule of rules) orderedTrafficRules.push(rule);
  }
  if (firstOnline === -1)
    for (const rule of standaloneRules) orderedTrafficRules.push(rule);
  for (const rule of finalRules) orderedTrafficRules.push(rule);

  if (
    generated.size &&
    orderedTrafficRules.some(
      (rule) => rule.matcher === 'RULE-SET' && !generated.has(rule),
    )
  )
    return failure([
      ...diagnostics,
      diagnostic(
        'UNMANAGED_RULE_SET',
        'error',
        '禁止手写 RULE-SET 引用受控清单，请通过在线规则组指定出口。',
      ),
    ]);

  if (firstOnline !== -1) {
    const onlineRules = new Set(
      segments
        .filter(({ group }) => group.onlineSourceId ?? group.clientProvider)
        .flatMap(({ rules }) => rules),
    );
    const seen = new Map<
      string,
      { rule: MihomoTrafficRule; online: boolean }
    >();
    let collisions = 0;
    for (const rule of orderedTrafficRules) {
      if (rule.matcher === 'MATCH') continue;
      const key = `${rule.matcher}\0${(rule.value ?? '').toLowerCase()}`;
      const earlier = seen.get(key);
      const online = onlineRules.has(rule);
      if (!earlier) seen.set(key, { rule, online });
      else if (
        (online || earlier.online) &&
        (earlier.rule.targetBuiltIn !== rule.targetBuiltIn ||
          earlier.rule.targetGroupId !== rule.targetGroupId)
      )
        collisions += 1;
    }
    if (collisions)
      diagnostics.push(
        diagnostic(
          'ONLINE_RULE_EXACT_CONFLICT',
          'warning',
          `有 ${String(collisions)} 条在线相关规则与更早规则条件相同、出口不同；靠前规则优先。`,
          { metadata: { count: collisions } },
        ),
      );
  }

  const assigned = assignNodes(
    merged.value.nodes,
    rules,
    selectedSources.map(({ source }) => source),
  );
  diagnostics.push(...assigned.diagnostics);
  if (!assigned.ok) return failure(diagnostics);

  const visibleAssignments = assigned.value.filter(({ excluded }) => !excluded);
  // Preserve dynamic group order across local certificate rotations, after
  // deduplication but before explicit group slots and subscription ordering.
  const sortKeys = new Map(
    selectedSources.flatMap(({ source }) =>
      Object.entries(source.nodeSortKeys ?? {}),
    ),
  );
  if (sortKeys.size)
    visibleAssignments.sort(
      ({ node: a }, { node: b }) =>
        (sortKeys.get(a.id) ?? a.id).localeCompare(
          sortKeys.get(b.id) ?? b.id,
          'en',
        ) || a.id.localeCompare(b.id, 'en'),
    );
  const nodes = visibleAssignments.map(({ node }) => node);
  const visibleIds = new Set(nodes.map((node) => node.id));
  const knownInputIds = new Set(
    input.sources
      .filter(({ source }) => sourceIds.has(source.id))
      .flatMap((source) => source.nodes.map((node) => node.id)),
  );
  const replacementIds = new Map<string, readonly string[]>();
  for (const conflict of merged.value.conflicts)
    for (const candidate of conflict.candidates)
      if (!candidate.selected)
        replacementIds.set(candidate.nodeId, conflict.winnerNodeIds);
  const replaceNodeReference = (id: string): readonly string[] =>
    replacementIds.get(id) ?? [id];
  const groupsWithAssignments = groups.map((group) => ({
    ...group,
    ...(selection && !group.emptyFallback
      ? { emptyFallback: 'REJECT' as const }
      : {}),
    nodeIds: [
      ...new Set([
        ...(group.nodeIds ?? [])
          .flatMap(replaceNodeReference)
          .filter(
            (id) =>
              visibleIds.has(id) || (!selection && !knownInputIds.has(id)),
          ),
        ...visibleAssignments
          .filter(({ groupIds }) => groupIds.includes(group.id))
          .map(({ node }) => node.id),
        ...nodes
          .filter(
            (node) =>
              group.sourceIds?.includes(node.sourceId) &&
              (!group.nameContains ||
                node.displayName
                  .toLowerCase()
                  .includes(group.nameContains.toLowerCase())),
          )
          .map((node) => node.id),
      ]),
    ],
    ...(group.memberOrder
      ? {
          memberOrder: group.memberOrder.flatMap((member) =>
            member.startsWith('node:')
              ? replaceNodeReference(member.slice(5)).map((id) => `node:${id}`)
              : [member],
          ),
        }
      : {}),
  }));
  const outputProfile = input.profiles.find(
    (item) => item.id === input.profileId,
  );
  const overridesForNames = outputProfile?.nodeNameOverrides ?? {};
  // Apply labels only after deduplication, assignment and name-based group matching.
  const outputNodes = nodes.map((node) => ({
    ...node,
    displayName: overridesForNames[node.id] ?? node.displayName,
  }));
  const outputNames = createOutputNames(
    outputNodes,
    new Map(selectedSources.map(({ source }) => [source.id, source])),
  );
  const adjustedNames = outputNodes.filter(
    (node) =>
      overridesForNames[node.id] &&
      outputNames[node.id] !== overridesForNames[node.id],
  );
  if (adjustedNames.length)
    diagnostics.push(
      diagnostic(
        'SUBSCRIPTION_NODE_NAME_DISAMBIGUATED',
        'warning',
        `${String(adjustedNames.length)} 个本订阅名称与其他节点重名，已自动区分，请检查预览中的最终名称。`,
      ),
    );
  // Rank only the final visible nodes, after conflict handling and name allocation.
  // Preserve built-in and nested-group slots in each group's effective member list.
  if (outputProfile?.nodeOrder?.length) {
    const rank = new Map(outputProfile.nodeOrder.map((id, i) => [id, i]));
    outputNodes.sort(
      (a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size),
    );
    const position = new Map(outputNodes.map((n, i) => [n.id, i]));
    for (const group of groupsWithAssignments) {
      const members = new Set(group.nodeIds.map((id) => 'node:' + id));
      const slots = [
        ...new Set([
          ...(group.memberOrder ?? []),
          ...group.nodeIds.map((id) => 'node:' + id),
        ]),
      ].filter((key) => !key.startsWith('node:') || members.has(key));
      group.nodeIds.sort(
        (a, b) =>
          (position.get(a) ?? position.size) -
          (position.get(b) ?? position.size),
      );
      if (group.memberOrder?.length) {
        let index = 0;
        group.memberOrder = slots.map((key) =>
          key.startsWith('node:')
            ? 'node:' + String(group.nodeIds[index++])
            : key,
        );
      }
    }
  }
  const renderInput: MihomoRenderInput = {
    nodes: outputNodes,
    outputNames,
    groups: groupsWithAssignments,
    rules: orderedTrafficRules,
    settings: Object.keys(providers).length
      ? { ...profile.value.settings, 'rule-providers': providers }
      : profile.value.settings,
  };
  const rendered = renderMihomo(renderInput);
  diagnostics.push(...rendered.diagnostics);
  if (!rendered.ok) return failure(diagnostics);
  return success(
    {
      artifact: rendered.value,
      renderInput,
      explain: {
        profile: profile.value,
        conflicts: merged.value.conflicts,
        assignments: assigned.value,
        ruleGroups: orderedGroups.map((group) => ({
          id: group.id,
          name: group.name,
          origin: group.origin,
          count:
            group.rules.length +
            (group.clientProvider ? 1 : 0) +
            group.sourceIds.reduce(
              (sum, id) =>
                sum +
                (trafficRuleSources.find((source) => source.id === id)?.rules
                  .length ?? 0),
              0,
            ),
        })),
      },
    },
    diagnostics,
  );
}
