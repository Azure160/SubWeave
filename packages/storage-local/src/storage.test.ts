import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  createDistributionToken,
  publishRelease,
  type PublishRequest,
} from '@subweave/release';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  EncryptedSqliteSourceSnapshotStore,
  FilesystemArtifactStore,
  SqliteReleaseStore,
} from './index.js';

const encoder = new TextEncoder();
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'subweave-storage-'));
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

function request(): PublishRequest {
  return {
    releaseId: 'release-a',
    publicationId: 'publication-a',
    compilerVersion: '0.1.0',
    inputManifestHash: 'input-a',
    createdAt: '2026-08-13T00:00:00.000Z',
    plugins: [],
    artifacts: [
      {
        target: 'mihomo',
        mediaType: 'application/yaml',
        extension: 'yaml',
        bytes: encoder.encode('mode: rule\n'),
      },
    ],
    expectedActiveReleaseId: null,
    replicaQuorum: 1,
  };
}

describe('filesystem artifact storage', () => {
  it('rejects an ABA pointer change using the expected sequence', async () => {
    const store = new SqliteReleaseStore(join(directory, 'aba.db'));
    try {
      expect(
        await store.compareAndSwapPointer('p', null, {
          publicationId: 'p',
          activeReleaseId: 'a',
          previousReleaseId: null,
          sequence: 1,
        }),
      ).toBe(true);
      expect(
        await store.compareAndSwapPointer('p', 'a', {
          publicationId: 'p',
          activeReleaseId: null,
          previousReleaseId: 'a',
          sequence: 2,
        }),
      ).toBe(true);
      expect(
        await store.compareAndSwapPointer('p', null, {
          publicationId: 'p',
          activeReleaseId: 'a',
          previousReleaseId: null,
          sequence: 3,
        }),
      ).toBe(true);
      expect(
        await store.compareAndSwapPointer(
          'p',
          'a',
          {
            publicationId: 'p',
            activeReleaseId: 'b',
            previousReleaseId: 'a',
            sequence: 2,
          },
          undefined,
          undefined,
          false,
          { expectedSequence: 1 },
        ),
      ).toBe(false);
      expect(await store.getPointer('p')).toMatchObject({
        activeReleaseId: 'a',
        sequence: 3,
      });
    } finally {
      store.close();
    }
  });
  it('persists immutable content across adapter instances', async () => {
    const root = join(directory, 'artifacts');
    const releases = new SqliteReleaseStore(join(directory, 'release.db'));
    const store = new FilesystemArtifactStore('local', root);
    const result = await publishRelease(request(), [store], releases);
    releases.close();

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const replica = result.value.release.artifacts[0]?.replicas[0];
    expect(replica).toBeDefined();
    if (!replica) return;
    const reopened = new FilesystemArtifactStore('local', root);
    expect(
      new TextDecoder().decode(await reopened.get(replica.objectKey)),
    ).toBe('mode: rule\n');
    expect(
      new TextDecoder().decode(await readFile(join(root, replica.objectKey))),
    ).toBe('mode: rule\n');
  });

  it('rejects traversal and arbitrary object keys', async () => {
    const store = new FilesystemArtifactStore(
      'local',
      join(directory, 'artifacts'),
    );
    await expect(store.get('../secret')).rejects.toThrow(
      'Invalid artifact object key',
    );
    await expect(
      store.putIfAbsent('plain-name', encoder.encode('x')),
    ).rejects.toThrow('Invalid artifact object key');
  });
});

describe('SQLite release storage', () => {
  it('persists releases, pointers, and token verifiers across restart', async () => {
    const databasePath = join(directory, 'release.db');
    const artifacts = new FilesystemArtifactStore(
      'local',
      join(directory, 'artifacts'),
    );
    const first = new SqliteReleaseStore(databasePath);
    const published = await publishRelease(request(), [artifacts], first);
    const pepper = encoder.encode('deployment-secret-pepper-32-bytes');
    const token = createDistributionToken(
      'token-a',
      'publication-a',
      pepper,
      '2026-08-13T00:00:00.000Z',
    );
    await first.put(token.record);
    first.close();

    expect(published.ok).toBe(true);
    const second = new SqliteReleaseStore(databasePath);
    expect(await second.getPointer('publication-a')).toMatchObject({
      activeReleaseId: 'release-a',
      sequence: 1,
    });
    expect(await second.getRelease('release-a')).toMatchObject({
      state: 'active',
    });
    expect(await second.getByPrefix(token.record.prefix)).toEqual(token.record);
    second.close();
  });

  it('uses transactional compare-and-swap for stale writers', async () => {
    const databasePath = join(directory, 'release.db');
    const store = new SqliteReleaseStore(databasePath);
    expect(
      await store.compareAndSwapPointer('publication-a', null, {
        publicationId: 'publication-a',
        activeReleaseId: 'release-a',
        previousReleaseId: null,
        sequence: 1,
      }),
    ).toBe(true);
    expect(
      await store.compareAndSwapPointer('publication-a', null, {
        publicationId: 'publication-a',
        activeReleaseId: 'release-stale',
        previousReleaseId: null,
        sequence: 1,
      }),
    ).toBe(false);
    expect((await store.getPointer('publication-a')).activeReleaseId).toBe(
      'release-a',
    );
    store.close();
  });

  it('encrypts sensitive source snapshots at rest', async () => {
    const databasePath = join(directory, 'snapshots.db');
    const secret = new Uint8Array(32).fill(7);
    const store = new EncryptedSqliteSourceSnapshotStore(databasePath, secret);
    await store.put({
      id: 'snapshot-a',
      sourceId: 'provider',
      fetchedAt: '2026-08-13T00:00:00.000Z',
      finalUrl: 'https://provider.example/sub?token=top-secret-token',
      contentHash: 'content-hash',
      content: 'ss://cipher:top-secret-password@edge.example.com:443',
    });
    expect((await store.getLatest('provider'))?.id).toBe('snapshot-a');
    store.close();

    const databaseBytes = await readFile(databasePath);
    expect(databaseBytes.includes(Buffer.from('top-secret-token'))).toBe(false);
    expect(databaseBytes.includes(Buffer.from('top-secret-password'))).toBe(
      false,
    );
    const wrongKey = new EncryptedSqliteSourceSnapshotStore(
      databasePath,
      new Uint8Array(32).fill(8),
    );
    await expect(wrongKey.getLatest('provider')).rejects.toThrow();
    wrongKey.close();
  });
});
