import type {
  DistributionTokenRecord,
  PublicationPointer,
  ReleaseManifest,
} from './model.js';
import type {
  ArtifactStore,
  DistributionTokenStore,
  ReleaseStore,
} from './ports.js';

function copyBytes(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(bytes);
}

export class MemoryDistributionTokenStore implements DistributionTokenStore {
  readonly #records = new Map<string, DistributionTokenRecord>();

  getByPrefix(prefix: string): Promise<DistributionTokenRecord | undefined> {
    return Promise.resolve(this.#records.get(prefix));
  }

  listByPublication(
    publicationId: string,
  ): Promise<readonly DistributionTokenRecord[]> {
    return Promise.resolve(
      [...this.#records.values()].filter(
        (record) => record.publicationId === publicationId,
      ),
    );
  }

  put(record: DistributionTokenRecord): Promise<void> {
    this.#records.set(record.prefix, record);
    return Promise.resolve();
  }

  revokeByPrefix(prefix: string, revokedAt: string): Promise<boolean> {
    const record = this.#records.get(prefix);
    if (!record) return Promise.resolve(false);
    this.#records.set(prefix, { ...record, revokedAt });
    return Promise.resolve(true);
  }
}

export class MemoryArtifactStore implements ArtifactStore {
  readonly #objects = new Map<string, Uint8Array>();

  constructor(public readonly id: string) {}

  putIfAbsent(objectKey: string, bytes: Uint8Array): Promise<void> {
    if (!this.#objects.has(objectKey))
      this.#objects.set(objectKey, copyBytes(bytes));
    return Promise.resolve();
  }

  get(objectKey: string): Promise<Uint8Array | undefined> {
    const value = this.#objects.get(objectKey);
    return Promise.resolve(value ? copyBytes(value) : undefined);
  }

  corrupt(objectKey: string, bytes: Uint8Array): void {
    this.#objects.set(objectKey, copyBytes(bytes));
  }
}

export class MemoryReleaseStore implements ReleaseStore {
  readonly #releases = new Map<string, ReleaseManifest>();
  readonly #pointers = new Map<string, PublicationPointer>();

  getRelease(releaseId: string): Promise<ReleaseManifest | undefined> {
    return Promise.resolve(this.#releases.get(releaseId));
  }

  putRelease(release: ReleaseManifest): Promise<void> {
    this.#releases.set(release.id, release);
    return Promise.resolve();
  }

  getPointer(publicationId: string): Promise<PublicationPointer> {
    return Promise.resolve(
      this.#pointers.get(publicationId) ?? {
        publicationId,
        activeReleaseId: null,
        previousReleaseId: null,
        sequence: 0,
      },
    );
  }

  async compareAndSwapPointer(
    publicationId: string,
    expectedActiveReleaseId: string | null,
    next: PublicationPointer,
  ): Promise<boolean> {
    const current = await this.getPointer(publicationId);
    if (current.activeReleaseId !== expectedActiveReleaseId) return false;
    this.#pointers.set(publicationId, next);
    return true;
  }
}
