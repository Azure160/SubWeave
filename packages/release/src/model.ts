import type { Diagnostic, PluginVersion } from '@subweave/domain';

export interface ArtifactInput {
  readonly target: string;
  readonly mediaType: string;
  readonly extension: string;
  readonly bytes: Uint8Array;
}

export interface ArtifactReplica {
  readonly storeId: string;
  readonly objectKey: string;
  readonly verified: boolean;
}

export interface ReleaseArtifact {
  readonly target: string;
  readonly mediaType: string;
  readonly extension: string;
  readonly sha256: string;
  readonly size: number;
  readonly replicas: readonly ArtifactReplica[];
}

export type ReleaseState = 'staged' | 'active' | 'superseded' | 'failed';

export interface ReleaseManifest {
  readonly id: string;
  readonly sequence: number;
  readonly publicationId: string;
  readonly compilerVersion: string;
  readonly inputManifestHash: string;
  readonly createdAt: string;
  readonly plugins: readonly PluginVersion[];
  readonly artifacts: readonly ReleaseArtifact[];
  readonly diagnostics: readonly Diagnostic[];
  readonly state: ReleaseState;
}

export interface PublicationPointer {
  readonly publicationId: string;
  readonly activeReleaseId: string | null;
  readonly previousReleaseId: string | null;
  readonly sequence: number;
}

export interface PublishRequest {
  readonly releaseId: string;
  readonly publicationId: string;
  readonly compilerVersion: string;
  readonly inputManifestHash: string;
  readonly createdAt: string;
  readonly plugins: readonly PluginVersion[];
  readonly artifacts: readonly ArtifactInput[];
  readonly diagnostics?: readonly Diagnostic[];
  readonly expectedActiveReleaseId: string | null;
  readonly replicaQuorum: number;
}

export interface PublishResult {
  readonly release: ReleaseManifest;
  readonly pointer: PublicationPointer;
}

export interface DistributionTokenRecord {
  readonly id: string;
  readonly publicationId: string;
  readonly prefix: string;
  readonly verifier: string;
  readonly createdAt: string;
  readonly expiresAt?: string;
  readonly revokedAt?: string;
  readonly allowedTargets?: readonly string[];
  readonly note?: string;
  /** AEAD encrypted secret, usable only by the authenticated local control plane. */
  readonly sealedToken?: string;
  /** Non-secret per-format IVs for the immutable encrypted link payload. */
  readonly opaqueNonces?: Readonly<Record<string, string>>;
}

export interface CreatedDistributionToken {
  readonly token: string;
  readonly record: DistributionTokenRecord;
}
