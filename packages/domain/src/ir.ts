import type { CanonicalNode } from './protocols.js';

export const CURRENT_IR_VERSION = '1.0.0' as const;

export type CapabilitySupport = 'full' | 'partial' | 'unsupported';

export interface PluginVersion {
  readonly id: string;
  readonly version: string;
}

export interface SourceProvenance {
  readonly sourceId: string;
  readonly snapshotId: string;
  readonly contentHash: string;
  readonly fetchedAt?: string;
}

export interface CanonicalIr {
  readonly irVersion: typeof CURRENT_IR_VERSION;
  readonly workspaceId: string;
  readonly nodes: readonly CanonicalNode[];
  readonly provenance: readonly SourceProvenance[];
  readonly plugins: readonly PluginVersion[];
}

export interface CanonicalIrInput extends Omit<
  CanonicalIr,
  'irVersion' | 'plugins' | 'provenance'
> {
  readonly provenance?: readonly SourceProvenance[];
  readonly plugins?: readonly PluginVersion[];
}

function compareById<T extends { readonly id: string }>(
  left: T,
  right: T,
): number {
  return left.id.localeCompare(right.id, 'en');
}

export function createCanonicalIr(input: CanonicalIrInput): CanonicalIr {
  return {
    irVersion: CURRENT_IR_VERSION,
    workspaceId: input.workspaceId,
    nodes: [...input.nodes].sort(compareById),
    provenance: [...(input.provenance ?? [])].sort((left, right) =>
      left.sourceId.localeCompare(right.sourceId, 'en'),
    ),
    plugins: [...(input.plugins ?? [])].sort(compareById),
  };
}
