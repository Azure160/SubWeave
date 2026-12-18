import type { CanonicalNode, NodeProtocol } from '@subweave/domain';

export interface SourceOrder {
  readonly id: string;
  readonly name: string;
  readonly priority: number;
  readonly namePrefix?: string;
  readonly nodeNames?: Readonly<Record<string, string>>;
  readonly nodeTags?: Readonly<Record<string, readonly string[]>>;
  readonly nodeSortKeys?: Readonly<Record<string, string>>;
  readonly disabledNodeIds?: readonly string[];
  readonly conflictPolicy?: 'none' | 'ip' | 'ip-port';
}

export interface SourceNodes {
  readonly source: SourceOrder;
  readonly nodes: readonly CanonicalNode[];
}

export type DeduplicationMode =
  | 'identity'
  | 'endpoint-protocol'
  | 'endpoint'
  | 'name'
  | 'custom';

export type ConflictAction =
  | 'first-source-wins'
  | 'keep-all'
  | 'select-source'
  | 'merge-tags';

export interface ConflictResolution {
  readonly conflictKey: string;
  readonly action: ConflictAction;
  readonly winnerSourceId?: string;
}

export interface NodeConflictCandidate {
  readonly nodeId: string;
  readonly sourceId: string;
  readonly displayName: string;
  readonly selected: boolean;
}

export interface NodeConflictReport {
  readonly conflictKey: string;
  readonly mode: DeduplicationMode | 'ip';
  readonly action: ConflictAction;
  readonly winnerNodeIds: readonly string[];
  readonly candidates: readonly NodeConflictCandidate[];
  readonly reason: string;
}

export interface MergeOptions {
  readonly mode?: DeduplicationMode;
  readonly customFields?: readonly string[];
  readonly resolutions?: readonly ConflictResolution[];
}

export interface MergeResult {
  readonly nodes: readonly CanonicalNode[];
  readonly conflicts: readonly NodeConflictReport[];
  readonly outputNames: Readonly<Record<string, string>>;
}

export type MatchExpression =
  | { readonly type: 'all'; readonly expressions: readonly MatchExpression[] }
  | { readonly type: 'any'; readonly expressions: readonly MatchExpression[] }
  | { readonly type: 'not'; readonly expression: MatchExpression }
  | { readonly type: 'source'; readonly sourceIds: readonly string[] }
  | { readonly type: 'node-key'; readonly keys: readonly string[] }
  | { readonly type: 'node-id'; readonly ids: readonly string[] }
  | {
      readonly type: 'name';
      readonly operator: 'exact' | 'glob';
      readonly value: string;
    }
  | { readonly type: 'protocol'; readonly protocols: readonly NodeProtocol[] }
  | { readonly type: 'server'; readonly servers: readonly string[] }
  | { readonly type: 'port'; readonly ports: readonly number[] }
  | { readonly type: 'tag'; readonly tags: readonly string[] };

export type AssignmentAction =
  | { readonly type: 'add-to-group'; readonly groupId: string }
  | { readonly type: 'remove-from-group'; readonly groupId: string }
  | { readonly type: 'add-tag'; readonly tag: string }
  | { readonly type: 'rename'; readonly template: string }
  | { readonly type: 'exclude' };

export interface AssignmentRule {
  readonly id: string;
  readonly priority: number;
  readonly sourceIds?: readonly string[];
  readonly matcher: MatchExpression;
  readonly actions: readonly AssignmentAction[];
  readonly terminal: boolean;
}

export interface AssignmentTraceEntry {
  readonly ruleId: string;
  readonly matched: boolean;
  readonly actions: readonly string[];
  readonly terminal: boolean;
}

export interface AssignedNode {
  readonly node: CanonicalNode;
  readonly groupIds: readonly string[];
  readonly excluded: boolean;
  readonly trace: readonly AssignmentTraceEntry[];
}

export type PatchList<T> =
  | { readonly operation: 'replace'; readonly values: readonly T[] }
  | { readonly operation: 'prepend'; readonly values: readonly T[] }
  | { readonly operation: 'append'; readonly values: readonly T[] }
  | { readonly operation: 'remove'; readonly values: readonly T[] };

export interface ProfileDefinition {
  readonly id: string;
  readonly name: string;
  /** Internal shared configuration, never a distributable subscription. */
  readonly common?: boolean;
  readonly extends?: readonly string[];
  readonly sourceIds?: PatchList<string>;
  readonly assignmentRuleIds?: PatchList<string>;
  readonly policyGroupIds?: PatchList<string>;
  readonly localPolicyGroupIds?: readonly string[];
  readonly additionalPolicyGroupIds?: readonly string[];
  readonly excludedPolicyGroupIds?: readonly string[];
  readonly trafficRuleIds?: PatchList<string>;
  readonly trafficRuleSourceIds?: PatchList<string>;
  readonly trafficRuleGroupIds?: PatchList<string>;
  readonly routingPlanId?: string;
  readonly nodeSelection?: NodeSelection;
  /** Output-only labels, never used for identity, deduplication or routing matches. */
  readonly nodeNameOverrides?: Readonly<Record<string, string>>;
  readonly nodeOrder?: readonly string[];
  readonly settings?: Readonly<Record<string, unknown>>;
  readonly removeSettings?: readonly string[];
}

export interface ResolvedProfile {
  readonly id: string;
  readonly name: string;
  readonly linearization: readonly string[];
  readonly sourceIds: readonly string[];
  readonly assignmentRuleIds: readonly string[];
  readonly policyGroupIds: readonly string[];
  readonly trafficRuleIds: readonly string[];
  readonly trafficRuleSourceIds: readonly string[];
  readonly trafficRuleGroupIds: readonly string[];
  readonly routingPlanId?: string;
  readonly nodeSelection?: NodeSelection;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly fieldOrigins: Readonly<Record<string, string>>;
}

export interface NodeSelection {
  readonly sourceIds?: readonly string[];
  readonly nodeIds?: readonly string[];
  readonly followSourceIds?: readonly string[];
  readonly excludeNodeIds?: readonly string[];
}
