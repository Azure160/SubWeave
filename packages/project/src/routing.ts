import { randomUUID } from 'node:crypto';
import type { ProjectDocument } from './schema.js';

/** Preserve legacy inheritance; explicit plans fork on version-local edits. */
export function setRoutingGroups(
  document: ProjectDocument,
  profile: ProjectDocument['profiles'][number],
  groupIds: readonly string[],
  newPlanName?: string,
  bindings?: {
    readonly trafficRuleIds: readonly string[];
    readonly trafficRuleSourceIds: readonly string[];
  },
) {
  const plan = document.routingPlans.find(
    ({ id }) => id === profile.routingPlanId,
  );
  if (!plan && newPlanName === undefined) {
    profile.trafficRuleGroupIds = {
      operation: 'replace',
      values: [...groupIds],
    };
    return;
  }
  const shared =
    plan &&
    document.profiles.some(
      (other) => other.id !== profile.id && other.routingPlanId === plan.id,
    );
  if (plan && !shared) {
    plan.groupIds = [...groupIds];
    if (newPlanName !== undefined) plan.name = newPlanName;
  } else {
    const id = `routing-${randomUUID()}`;
    document.routingPlans.push({
      ...(plan ?? {}),
      id,
      name: newPlanName ?? `${profile.name} · 路由`,
      groupIds: [...groupIds],
      ...(bindings
        ? {
            ruleIds: [...bindings.trafficRuleIds],
            sourceIds: [...bindings.trafficRuleSourceIds],
          }
        : {}),
    });
    profile.routingPlanId = id;
  }
}
