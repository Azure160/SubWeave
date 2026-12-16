import { resolveProfile, type ProfileDefinition } from '@subweave/compiler';
import { projectDocumentSchema, type ProjectDocument } from './schema.js';
import { workspaceId } from './workspace.js';

const same = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);
const replace = (values: readonly string[]) => ({
  operation: 'replace' as const,
  values: [...values],
});
const lists = [
  'sourceIds',
  'assignmentRuleIds',
  'policyGroupIds',
  'trafficRuleIds',
  'trafficRuleSourceIds',
  'trafficRuleGroupIds',
] as const;

export function resolveCompositionProfile(
  document: ProjectDocument,
  id: string,
) {
  const result = resolveProfile(
    id,
    document.profiles as readonly ProfileDefinition[],
    document.routingPlans,
  );
  if (!result.ok) throw new Error('配置引用无效，请先修复依赖。');
  return result.value;
}

/** Explicit, draft-only migration. Publication IDs, artifacts and credentials are untouched. */
export function createCommonConfiguration(
  input: ProjectDocument,
  baseId = input.defaultProfile,
): ProjectDocument {
  if (input.commonProfileId) return structuredClone(input);
  const document = structuredClone(input);
  const previous = document.profiles.map((profile) => ({
    profile: structuredClone(profile),
    resolved: resolveCompositionProfile(document, profile.id),
    groups: document.policyGroups.map(
      (group) =>
        profile.policyGroupOverrides?.find((item) => item.id === group.id) ??
        group,
    ),
  }));
  const base = previous.find(({ profile }) => profile.id === baseId);
  if (!base) throw new Error('请选择通用配置的起点。');
  const commonId = workspaceId('common');
  const common: ProjectDocument['profiles'][number] = {
    id: commonId,
    name: '通用配置',
    common: true,
    settings: structuredClone(base.resolved.settings),
  };
  for (const field of lists) common[field] = replace(base.resolved[field]);
  document.policyGroups = structuredClone(base.groups);
  const ordered = (resolved: typeof base.resolved) =>
    resolved.routingPlanId
      ? [...resolved.trafficRuleGroupIds]
      : [
          ...resolved.trafficRuleGroupIds.filter(
            (id) =>
              document.trafficRuleGroups.find((group) => group.id === id)
                ?.origin === 'custom',
          ),
          ...resolved.trafficRuleGroupIds.filter(
            (id) =>
              document.trafficRuleGroups.find((group) => group.id === id)
                ?.origin !== 'custom',
          ),
        ];
  const planId = workspaceId('common-routing');
  document.routingPlans.push({
    id: planId,
    name: '通用路由',
    groupIds: ordered(base.resolved),
    ruleIds: [...base.resolved.trafficRuleIds],
    sourceIds: [...base.resolved.trafficRuleSourceIds],
  });
  common.routingPlanId = planId;
  delete common.trafficRuleGroupIds;
  document.profiles = previous.map(({ profile, resolved, groups }) => {
    profile.extends = [commonId];
    delete profile.localPolicyGroupIds;
    delete profile.routingPlanId;
    for (const field of lists) {
      if (same(resolved[field], base.resolved[field]))
        profile[field] = undefined;
      else profile[field] = replace(resolved[field]);
    }
    if (
      !same(ordered(resolved), ordered(base.resolved)) ||
      !same(resolved.trafficRuleIds, base.resolved.trafficRuleIds) ||
      !same(resolved.trafficRuleSourceIds, base.resolved.trafficRuleSourceIds)
    ) {
      const id = workspaceId('routing');
      document.routingPlans.push({
        id,
        name: `${profile.name} · 单独路由`,
        groupIds: ordered(resolved),
        ruleIds: [...resolved.trafficRuleIds],
        sourceIds: [...resolved.trafficRuleSourceIds],
      });
      profile.routingPlanId = id;
      delete profile.trafficRuleGroupIds;
    }
    profile.settings = Object.fromEntries(
      Object.entries(resolved.settings).filter(
        ([key, value]) => !same(value, base.resolved.settings[key]),
      ),
    );
    profile.removeSettings = Object.keys(base.resolved.settings).filter(
      (key) => !Object.hasOwn(resolved.settings, key),
    );
    profile.policyGroupOverrides = groups.filter(
      (group) =>
        !same(
          group,
          document.policyGroups.find((item) => item.id === group.id),
        ),
    );
    if (resolved.nodeSelection) {
      profile.nodeSelection = {};
      for (const key of [
        'sourceIds',
        'nodeIds',
        'followSourceIds',
        'excludeNodeIds',
      ] as const) {
        const values = resolved.nodeSelection[key];
        if (values) profile.nodeSelection[key] = [...values];
      }
    }
    return profile;
  });
  document.profiles.unshift(common);
  document.commonProfileId = commonId;
  for (const profile of document.profiles)
    if (!profile.common && profile.routingPlanId)
      makeIndependentRouting(document, profile.id);
  return projectDocumentSchema.parse(document);
}

function routeCloner(document: ProjectDocument, ownerProfileId: string) {
  const sources = new Map<string, string>();
  const cloneSource = (sourceId: string) => {
    const existing = sources.get(sourceId);
    if (existing) return existing;
    const source = document.trafficRuleSources.find(
      (item) => item.id === sourceId,
    );
    if (!source) throw new Error('路由依赖的规则来源不存在。');
    const id = workspaceId('rule-source');
    document.trafficRuleSources.push({ ...structuredClone(source), id });
    sources.set(sourceId, id);
    return id;
  };
  const cloneGroup = (groupId: string) => {
    const group = document.trafficRuleGroups.find(
      (item) => item.id === groupId,
    );
    if (!group) throw new Error('路由规则组不存在。');
    const id = workspaceId('rule-group');
    document.trafficRuleGroups.push({
      ...structuredClone(group),
      id,
      ownerProfileId,
      rules: group.rules.map((rule) => ({
        ...structuredClone(rule),
        id: workspaceId('rule'),
      })),
      sourceIds: group.sourceIds.map(cloneSource),
      ...(group.onlineSourceId
        ? { onlineSourceId: cloneSource(group.onlineSourceId) }
        : {}),
    });
    return id;
  };
  const cloneRule = (ruleId: string) => {
    const rule = document.trafficRules.find((item) => item.id === ruleId);
    if (!rule) throw new Error('路由条目不存在。');
    const id = workspaceId('rule');
    document.trafficRules.push({ ...structuredClone(rule), id });
    return id;
  };
  return { cloneGroup, cloneRule, cloneSource };
}

/** Copy route structure without freezing the copied online lists' explicit update behavior. */
export function makeIndependentRouting(
  document: ProjectDocument,
  profileId: string,
) {
  const profile = document.profiles.find(
    (item) => item.id === profileId && !item.common,
  );
  if (!profile) throw new Error('请选择输出订阅。');
  const resolved = resolveCompositionProfile(document, profileId);
  const clone = routeCloner(document, profile.id);
  const groupIds = resolved.trafficRuleGroupIds.map(clone.cloneGroup);
  const ruleIds = resolved.trafficRuleIds.map(clone.cloneRule);
  const sourceIds = resolved.trafficRuleSourceIds.map(clone.cloneSource);
  const id = workspaceId('routing');
  document.routingPlans.push({
    id,
    name: `${profile.name} · 单独路由`,
    groupIds,
    ruleIds,
    sourceIds,
  });
  profile.routingPlanId = id;
  delete profile.trafficRuleGroupIds;
  delete profile.trafficRuleIds;
  delete profile.trafficRuleSourceIds;
}

export function addOutputSubscription(
  document: ProjectDocument,
  options: {
    name: string;
    nodeIds: readonly string[];
    sourceIds: readonly string[];
    copyFrom?: string;
  },
) {
  const commonId = document.commonProfileId;
  if (!commonId) throw new Error('请先确认通用配置。');
  const source = options.copyFrom
    ? document.profiles.find(
        (item) => item.id === options.copyFrom && !item.common,
      )
    : undefined;
  if (options.copyFrom && !source) throw new Error('待复制订阅不存在。');
  if (source) resolveCompositionProfile(document, source.id);
  const profile: ProjectDocument['profiles'][number] = source
    ? structuredClone(source)
    : {
        id: '',
        name: '',
        extends: [commonId],
        nodeSelection: {
          sourceIds: [...options.sourceIds],
          nodeIds: [...options.nodeIds],
        },
        // Client-specific credentials are not implicitly distributed by new outputs.
        removeSettings: [
          'secret',
          'authentication',
          'external-controller',
          'external-controller-tls',
          'external-controller-unix',
          'external-controller-pipe',
          'external-controller-cors',
          'external-doh-server',
          'external-ui',
          'external-ui-url',
          'external-ui-name',
          'proxy-providers',
        ],
      };
  profile.id = workspaceId('subscription');
  profile.publicationId = workspaceId('sub');
  profile.name = options.name.trim();
  profile.autoRefresh = false;
  delete profile.followNodeEdits;
  delete profile.archived;
  document.profiles.push(profile);
  if (source) {
    if (source.routingPlanId) makeIndependentRouting(document, profile.id);
    else {
      // Copy output-local differences, not their shared global references. Keep
      // intentional references to common rules so the copy still follows them.
      const shared = resolveCompositionProfile(document, commonId);
      const clone = routeCloner(document, profile.id);
      for (const [field, duplicate] of [
        ['trafficRuleGroupIds', clone.cloneGroup],
        ['trafficRuleIds', clone.cloneRule],
        ['trafficRuleSourceIds', clone.cloneSource],
      ] as const) {
        const patch = profile[field];
        if (patch && patch.operation !== 'remove')
          patch.values = patch.values.map((id) =>
            shared[field].includes(id) ? id : duplicate(id),
          );
      }
    }
  }
  if (document.defaultProfile === commonId)
    document.defaultProfile = profile.id;
  return profile;
}
