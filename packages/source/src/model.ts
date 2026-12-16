import type { SourceNodes } from '@subweave/compiler';
import type { Diagnostic } from '@subweave/domain';
import type { FetchSubscriptionOptions } from '@subweave/input';

export interface RemoteSourceDefinition {
  readonly id: string;
  readonly name: string;
  readonly priority: number;
  readonly url: string;
  readonly staleIfErrorSeconds?: number;
  readonly metered?: boolean;
  readonly quotaGuard?: SourceQuotaGuard;
}

export interface SourceQuotaGuard {
  readonly warnUsedBasisPoints?: number;
  readonly maxUsedBasisPoints?: number;
  readonly minRemainingBytes?: string;
  readonly minValiditySeconds?: number;
  readonly action: 'tag' | 'exclude';
}

export interface SerializableSubscriptionUsage {
  readonly uploadedBytes?: string;
  readonly downloadedBytes?: string;
  readonly totalBytes?: string;
  readonly usedBytes?: string;
  readonly remainingBytes?: string;
  readonly usedBasisPoints?: number;
  readonly expiresAt?: string;
  readonly resetDay?: number;
}

export interface SourceSnapshot {
  readonly id: string;
  readonly sourceId: string;
  readonly fetchedAt: string;
  readonly finalUrl: string;
  /** Original URL binds validators and stale data to one configured source. */
  readonly requestedUrl?: string;
  readonly contentHash: string;
  /** Sensitive plaintext. Persistent adapters must encrypt this field at rest. */
  readonly content: string;
  readonly mediaType?: string;
  readonly etag?: string;
  readonly lastModified?: string;
  readonly usage?: SerializableSubscriptionUsage;
}

export interface SourceSnapshotStore {
  getLatest(sourceId: string): Promise<SourceSnapshot | undefined>;
  put(snapshot: SourceSnapshot): Promise<void>;
}

export type SourceFreshness = 'fresh' | 'not-modified' | 'stale';

export interface RefreshedRemoteSource {
  readonly source: SourceNodes;
  readonly snapshot: SourceSnapshot;
  readonly freshness: SourceFreshness;
  readonly diagnostics: readonly Diagnostic[];
}

export interface RefreshRemoteSourceOptions {
  readonly store: SourceSnapshotStore;
  readonly fetch: FetchSubscriptionOptions;
  readonly now: string;
}
