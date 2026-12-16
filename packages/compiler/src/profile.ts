import type { Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';

import type { PatchList, ProfileDefinition, ResolvedProfile } from './model.js';

function unique<T>(values: readonly T[]): readonly T[] {
  return [...new Set(values)];
}

export function applyListPatch<T>(
  current: readonly T[],
  patch: PatchList<T>,
): readonly T[] {
  switch (patch.operation) {
    case 'replace':
      return unique(patch.values);
    case 'prepend':
      return unique([...patch.values, ...current]);
    case 'append':
      return unique([...current, ...patch.values]);
    case 'remove': {
      const removed = new Set(patch.values);
      return current.filter((value) => !removed.has(value));
    }
  }
}

function linearize(
  profileId: string,
  profiles: ReadonlyMap<string, ProfileDefinition>,
): Result<readonly ProfileDefinition[]> {
  const ordered: ProfileDefinition[] = [];
  const visited = new Set<string>();
  const visiting: string[] = [];
  const diagnostics: Diagnostic[] = [];

  const visit = (id: string): void => {
    if (visited.has(id)) return;
    const cycleAt = visiting.indexOf(id);
    if (cycleAt >= 0) {
      const cycle = [...visiting.slice(cycleAt), id];
      diagnostics.push(
        diagnostic(
          'PROFILE_INHERITANCE_CYCLE',
          'error',
          `Profile inheritance cycle: ${cycle.join(' -> ')}`,
          { metadata: { profileId: id } },
        ),
      );
      return;
    }
    const profile = profiles.get(id);
    if (!profile) {
      diagnostics.push(
        diagnostic(
          'PROFILE_NOT_FOUND',
          'error',
          `Referenced profile does not exist: ${id}`,
          {
            metadata: { profileId: id },
          },
        ),
      );
      return;
    }
    visiting.push(id);
    for (const parentId of profile.extends ?? []) visit(parentId);
    visiting.pop();
    if (!visited.has(id)) {
      visited.add(id);
      ordered.push(profile);
    }
  };
  visit(profileId);
  return diagnostics.length ? failure(diagnostics) : success(ordered);
}

export function resolveProfile(
  profileId: string,
  definitions: readonly ProfileDefinition[],
  routingPlans: readonly {
    id: string;
    groupIds: readonly string[];
    ruleIds?: readonly string[] | undefined;
    sourceIds?: readonly string[] | undefined;
  }[] = [],
): Result<ResolvedProfile> {
  const duplicates = definitions
    .map(({ id }) => id)
    .filter((id, index, ids) => ids.indexOf(id) !== index);
  if (duplicates.length) {
    return failure([
      diagnostic(
        'PROFILE_ID_DUPLICATE',
        'error',
        `Duplicate profile IDs: ${unique(duplicates).join(', ')}`,
      ),
    ]);
  }
  const profiles = new Map(definitions.map((profile) => [profile.id, profile]));
  const ordered = linearize(profileId, profiles);
  if (!ordered.ok) return ordered;

  let sourceIds: readonly string[] = [];
  let assignmentRuleIds: readonly string[] = [];
  let policyGroupIds: readonly string[] = [];
  let trafficRuleIds: readonly string[] = [];
  let trafficRuleSourceIds: readonly string[] = [];
  let trafficRuleGroupIds: readonly string[] = [];
  let settings: Readonly<Record<string, unknown>> = {};
  let nodeSelection: ProfileDefinition['nodeSelection'];
  let commonRoutingPlanId: string | undefined;
  const fieldOrigins: Record<string, string> = {};
  for (const profile of ordered.value) {
    if (profile.common && profile.routingPlanId) {
      const plan = routingPlans.find(({ id }) => id === profile.routingPlanId);
      if (!plan)
        return failure([
          diagnostic('ROUTING_PLAN_NOT_FOUND', 'error', '通用路由不存在。'),
        ]);
      trafficRuleGroupIds = plan.groupIds;
      if (plan.ruleIds) trafficRuleIds = plan.ruleIds;
      if (plan.sourceIds) trafficRuleSourceIds = plan.sourceIds;
      commonRoutingPlanId = plan.id;
    }
    if (profile.sourceIds) {
      sourceIds = applyListPatch(sourceIds, profile.sourceIds);
      fieldOrigins.sourceIds = profile.id;
    }
    if (profile.assignmentRuleIds) {
      assignmentRuleIds = applyListPatch(
        assignmentRuleIds,
        profile.assignmentRuleIds,
      );
      fieldOrigins.assignmentRuleIds = profile.id;
    }
    if (profile.policyGroupIds) {
      policyGroupIds = applyListPatch(policyGroupIds, profile.policyGroupIds);
      fieldOrigins.policyGroupIds = profile.id;
    }
    if (profile.trafficRuleIds) {
      trafficRuleIds = applyListPatch(trafficRuleIds, profile.trafficRuleIds);
      fieldOrigins.trafficRuleIds = profile.id;
    }
    if (profile.trafficRuleSourceIds) {
      trafficRuleSourceIds = applyListPatch(
        trafficRuleSourceIds,
        profile.trafficRuleSourceIds,
      );
      fieldOrigins.trafficRuleSourceIds = profile.id;
    }
    if (profile.settings) {
      settings = { ...settings, ...profile.settings };
      for (const key of Object.keys(profile.settings))
        fieldOrigins[`settings.${key}`] = profile.id;
    }
    if (profile.removeSettings?.length) {
      const removed = new Set(profile.removeSettings);
      settings = Object.fromEntries(
        Object.entries(settings).filter(([key]) => !removed.has(key)),
      );
      for (const key of removed) fieldOrigins[`settings.${key}`] = profile.id;
    }
    if (profile.trafficRuleGroupIds) {
      trafficRuleGroupIds = applyListPatch(
        trafficRuleGroupIds,
        profile.trafficRuleGroupIds,
      );
      fieldOrigins.trafficRuleGroupIds = profile.id;
    }
    if (profile.nodeSelection !== undefined) {
      nodeSelection = profile.nodeSelection;
      fieldOrigins.nodeSelection = profile.id;
    }
    fieldOrigins.name = profile.id;
  }
  const target = profiles.get(profileId);
  if (!target) {
    return failure([
      diagnostic(
        'PROFILE_NOT_FOUND',
        'error',
        `Referenced profile does not exist: ${profileId}`,
      ),
    ]);
  }
  // A routing plan is an explicit binding, not a change to descendants.
  if (target.routingPlanId) {
    const plan = routingPlans.find(({ id }) => id === target.routingPlanId);
    if (!plan)
      return failure([
        diagnostic(
          'ROUTING_PLAN_NOT_FOUND',
          'error',
          '订阅版本引用的路由方案不存在。',
        ),
      ]);
    trafficRuleGroupIds = plan.groupIds;
    fieldOrigins.trafficRuleGroupIds = plan.id;
    if (plan.ruleIds) {
      trafficRuleIds = plan.ruleIds;
      fieldOrigins.trafficRuleIds = plan.id;
    }
    if (plan.sourceIds) {
      trafficRuleSourceIds = plan.sourceIds;
      fieldOrigins.trafficRuleSourceIds = plan.id;
    }
  }
  if (target.localPolicyGroupIds) {
    policyGroupIds = unique(target.localPolicyGroupIds);
    fieldOrigins.policyGroupIds = target.id;
  }
  policyGroupIds = unique([
    ...policyGroupIds,
    ...(target.additionalPolicyGroupIds ?? []),
  ]).filter((id) => !target.excludedPolicyGroupIds?.includes(id));
  const routingPlanId = target.routingPlanId ?? commonRoutingPlanId;
  return success({
    id: target.id,
    name: target.name,
    linearization: ordered.value.map(({ id }) => id),
    sourceIds,
    assignmentRuleIds,
    policyGroupIds,
    trafficRuleIds,
    trafficRuleSourceIds,
    trafficRuleGroupIds,
    ...(routingPlanId ? { routingPlanId } : {}),
    ...(nodeSelection ? { nodeSelection } : {}),
    settings,
    fieldOrigins,
  });
}
