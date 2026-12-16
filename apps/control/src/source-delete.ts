import {
  nodeCatalog,
  type ProjectDocument,
  type ProjectSource,
} from '@subweave/project';
import type { MatchExpression } from '@subweave/compiler';
import { UserActionError } from './input-error.js';

/** Explicit draft-only detach. Never deletes releases, links or the underlying input file. */
export function detachSource(
  document: ProjectDocument,
  source: ProjectSource,
  content: string,
) {
  const nodes = new Set([
    ...(content.trim()
      ? nodeCatalog(content, source.id).map((node) => node.id)
      : []),
  ]);
  const uses = (matcher: MatchExpression): boolean => {
    if (matcher.type === 'source') return matcher.sourceIds.includes(source.id);
    if (matcher.type === 'node-id')
      return matcher.ids.some((id) => nodes.has(id));
    if (matcher.type === 'all' || matcher.type === 'any')
      return matcher.expressions.some(uses);
    return matcher.type === 'not' && uses(matcher.expression);
  };
  const direct = (matcher: MatchExpression) =>
    matcher.type === 'source' &&
    matcher.sourceIds.length === 1 &&
    matcher.sourceIds[0] === source.id;
  const attached = document.assignmentRules.filter(
    (rule) =>
      rule.sourceIds?.includes(source.id) === true || uses(rule.matcher),
  );
  // Do not guess the meaning of arbitrary boolean or cross-source assignments.
  for (const rule of attached)
    if (
      rule.sourceIds?.some((id) => id !== source.id) === true ||
      !(
        direct(rule.matcher) ||
        (rule.matcher.type === 'all' &&
          rule.matcher.expressions.length === 2 &&
          rule.matcher.expressions.some(direct) &&
          rule.matcher.expressions.some(
            (item) => item.type === 'node-id' || item.type === 'node-key',
          ))
      )
    )
      throw new UserActionError(
        '该来源有高级跨来源分配规则，请先明确修改这些规则后再删除。',
      );
  const rules = new Set(attached.map((rule) => rule.id));
  document.assignmentRules = document.assignmentRules.filter(
    (rule) => !rules.has(rule.id),
  );
  const withoutSource = (ids: string[]) => ids.filter((id) => id !== source.id);
  const withoutNodes = (ids: string[]) => ids.filter((id) => !nodes.has(id));
  for (const profile of document.profiles) {
    if (profile.sourceIds)
      profile.sourceIds.values = withoutSource(profile.sourceIds.values);
    if (profile.assignmentRuleIds)
      profile.assignmentRuleIds.values =
        profile.assignmentRuleIds.values.filter((id) => !rules.has(id));
    const selection = profile.nodeSelection;
    if (selection?.sourceIds)
      selection.sourceIds = withoutSource(selection.sourceIds);
    if (selection?.followSourceIds)
      selection.followSourceIds = withoutSource(selection.followSourceIds);
    // Keep empty whitelists explicitly empty. Removing these fields would widen access.
    if (selection?.nodeIds) selection.nodeIds = withoutNodes(selection.nodeIds);
    if (selection?.excludeNodeIds)
      selection.excludeNodeIds = withoutNodes(selection.excludeNodeIds);
  }
  for (const group of [
    ...document.policyGroups,
    ...document.profiles.flatMap(
      (profile) => profile.policyGroupOverrides ?? [],
    ),
  ]) {
    const changed =
      group.sourceIds?.includes(source.id) === true ||
      group.nodeIds?.some((id) => nodes.has(id)) === true ||
      group.memberOrder?.some(
        (item) => item.startsWith('node:') && nodes.has(item.slice(5)),
      ) === true;
    if (group.sourceIds) group.sourceIds = withoutSource(group.sourceIds);
    if (group.nodeIds) group.nodeIds = withoutNodes(group.nodeIds);
    if (group.memberOrder)
      group.memberOrder = group.memberOrder.filter(
        (item) => !item.startsWith('node:') || !nodes.has(item.slice(5)),
      );
    if (changed && !group.emptyFallback) group.emptyFallback = 'REJECT';
  }
  for (const material of document.materials)
    if (material.sourceId === source.id) delete material.sourceId;
  document.materials = document.materials.filter(
    (material) =>
      !!material.sourceId ||
      material.ruleGroupIds.length > 0 ||
      !!material.ruleTemplate,
  );
  document.sources = document.sources.filter((item) => item.id !== source.id);
}
