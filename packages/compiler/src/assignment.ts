import type { CanonicalNode, Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';

import type {
  AssignedNode,
  AssignmentAction,
  AssignmentRule,
  AssignmentTraceEntry,
  MatchExpression,
  SourceOrder,
} from './model.js';

const MAX_MATCH_DEPTH = 16;
const MAX_PATTERN_LENGTH = 256;

function globPattern(value: string): RegExp | undefined {
  if (value.length > MAX_PATTERN_LENGTH) return undefined;
  const escaped = value.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
  return new RegExp(`^${escaped.replace(/\*/g, '.*')}$`, 'iu');
}

function matches(
  expression: MatchExpression,
  node: CanonicalNode,
  depth = 0,
): boolean | undefined {
  if (depth > MAX_MATCH_DEPTH) return undefined;
  switch (expression.type) {
    case 'all': {
      for (const item of expression.expressions) {
        const matched = matches(item, node, depth + 1);
        if (matched === undefined) return undefined;
        if (!matched) return false;
      }
      return true;
    }
    case 'any': {
      let invalid = false;
      for (const item of expression.expressions) {
        const matched = matches(item, node, depth + 1);
        if (matched) return true;
        if (matched === undefined) invalid = true;
      }
      return invalid ? undefined : false;
    }
    case 'not': {
      const matched = matches(expression.expression, node, depth + 1);
      return matched === undefined ? undefined : !matched;
    }
    case 'source':
      return expression.sourceIds.includes(node.sourceId);
    case 'node-key':
      return expression.keys.includes(node.sourceNodeKey);
    case 'node-id':
      return expression.ids.includes(node.id);
    case 'name':
      if (expression.operator === 'exact')
        return node.displayName === expression.value;
      return globPattern(expression.value)?.test(node.displayName);
    case 'protocol':
      return expression.protocols.includes(node.protocol);
    case 'server':
      return expression.servers.some(
        (server) =>
          server.toLocaleLowerCase('en') ===
          node.server.toLocaleLowerCase('en'),
      );
    case 'port':
      return expression.ports.includes(node.port);
    case 'tag':
      return expression.tags.some((tag) => node.tags.includes(tag));
  }
}

function renamedNode(
  node: CanonicalNode,
  template: string,
  sourceName: string,
): CanonicalNode {
  const displayName = template
    .replaceAll('{name}', node.displayName)
    .replaceAll('{source}', sourceName)
    .replaceAll('{protocol}', node.protocol);
  return { ...node, displayName };
}

function applyAction(
  action: AssignmentAction,
  state: { node: CanonicalNode; groups: Set<string>; excluded: boolean },
  sourceName: string,
): string {
  switch (action.type) {
    case 'add-to-group':
      state.groups.add(action.groupId);
      return `add-to-group:${action.groupId}`;
    case 'remove-from-group':
      state.groups.delete(action.groupId);
      return `remove-from-group:${action.groupId}`;
    case 'add-tag':
      state.node = {
        ...state.node,
        tags: [...new Set([...state.node.tags, action.tag])].sort((a, b) =>
          a.localeCompare(b, 'en'),
        ),
      };
      return `add-tag:${action.tag}`;
    case 'rename':
      state.node = renamedNode(state.node, action.template, sourceName);
      return 'rename';
    case 'exclude':
      state.excluded = true;
      return 'exclude';
  }
}

export function assignNodes(
  nodes: readonly CanonicalNode[],
  rules: readonly AssignmentRule[],
  sources: readonly SourceOrder[] = [],
): Result<readonly AssignedNode[]> {
  const diagnostics: Diagnostic[] = [];
  const sourceNames = new Map(sources.map(({ id, name }) => [id, name]));
  const orderedRules = [...rules].sort(
    (left, right) =>
      right.priority - left.priority || left.id.localeCompare(right.id, 'en'),
  );
  const result = [...nodes]
    .sort((a, b) => a.id.localeCompare(b.id, 'en'))
    .map((original): AssignedNode => {
      const state = {
        node: original,
        groups: new Set<string>(),
        excluded: false,
      };
      const trace: AssignmentTraceEntry[] = [];
      for (const rule of orderedRules) {
        const inScope =
          !rule.sourceIds || rule.sourceIds.includes(state.node.sourceId);
        const matched = inScope ? matches(rule.matcher, state.node) : false;
        if (matched === undefined) {
          diagnostics.push(
            diagnostic(
              'ASSIGNMENT_MATCHER_LIMIT',
              'error',
              `Assignment rule ${rule.id} exceeds matcher safety limits.`,
              { metadata: { ruleId: rule.id } },
            ),
          );
          trace.push({
            ruleId: rule.id,
            matched: false,
            actions: [],
            terminal: false,
          });
          continue;
        }
        const actions = matched
          ? rule.actions.map((action) =>
              applyAction(
                action,
                state,
                sourceNames.get(state.node.sourceId) ?? state.node.sourceId,
              ),
            )
          : [];
        trace.push({
          ruleId: rule.id,
          matched,
          actions,
          terminal: matched && rule.terminal,
        });
        if (matched && rule.terminal) break;
      }
      return {
        node: state.node,
        groupIds: [...state.groups].sort((a, b) => a.localeCompare(b, 'en')),
        excluded: state.excluded,
        trace,
      };
    });
  return diagnostics.some(({ severity }) => severity === 'error')
    ? failure(diagnostics)
    : success(result, diagnostics);
}
