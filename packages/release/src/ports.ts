import type {
  DistributionTokenRecord,
  PublicationPointer,
  ReleaseManifest,
} from './model.js';

export interface ArtifactStore {
  readonly id: string;
  putIfAbsent(objectKey: string, bytes: Uint8Array): Promise<void>;
  get(objectKey: string): Promise<Uint8Array | undefined>;
}

export interface ReleaseStore {
  getRelease(releaseId: string): Promise<ReleaseManifest | undefined>;
  putRelease(release: ReleaseManifest): Promise<void>;
  getPointer(publicationId: string): Promise<PublicationPointer>;
  compareAndSwapPointer(
    publicationId: string,
    expectedActiveReleaseId: string | null,
    next: PublicationPointer,
  ): Promise<boolean>;
}

export interface DistributionTokenStore {
  getByPrefix(prefix: string): Promise<DistributionTokenRecord | undefined>;
  listByPublication(
    publicationId: string,
  ): Promise<readonly DistributionTokenRecord[]>;
  put(record: DistributionTokenRecord): Promise<void>;
  revokeByPrefix(prefix: string, revokedAt: string): Promise<boolean>;
}
