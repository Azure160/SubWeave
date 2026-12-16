export { assignNodes } from './assignment.js';
export { createOutputNames, mergeSourceNodes } from './merge.js';
export type {
  AssignedNode,
  AssignmentAction,
  AssignmentRule,
  AssignmentTraceEntry,
  ConflictAction,
  ConflictResolution,
  DeduplicationMode,
  MatchExpression,
  MergeOptions,
  MergeResult,
  NodeConflictCandidate,
  NodeConflictReport,
  PatchList,
  ProfileDefinition,
  ResolvedProfile,
  SourceNodes,
  SourceOrder,
} from './model.js';
export { applyListPatch, resolveProfile } from './profile.js';
