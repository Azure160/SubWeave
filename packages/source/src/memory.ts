import type { SourceSnapshot, SourceSnapshotStore } from './model.js';

export class MemorySourceSnapshotStore implements SourceSnapshotStore {
  readonly #latest = new Map<string, SourceSnapshot>();

  getLatest(sourceId: string): Promise<SourceSnapshot | undefined> {
    return Promise.resolve(this.#latest.get(sourceId));
  }

  put(snapshot: SourceSnapshot): Promise<void> {
    this.#latest.set(snapshot.sourceId, snapshot);
    return Promise.resolve();
  }
}
