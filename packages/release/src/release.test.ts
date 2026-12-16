import { describe, expect, it } from 'vitest';

import {
  distribute,
  MemoryArtifactStore,
  MemoryReleaseStore,
  publishRelease,
  type ArtifactStore,
  type PublishRequest,
} from './index.js';

const encoder = new TextEncoder();

function request(
  releaseId: string,
  expectedActiveReleaseId: string | null,
  content = 'mode: rule\n',
): PublishRequest {
  return {
    releaseId,
    publicationId: 'publication-a',
    compilerVersion: '0.1.0',
    inputManifestHash: `input-${releaseId}`,
    createdAt: '2026-08-13T00:00:00.000Z',
    plugins: [{ id: 'subweave.target.mihomo', version: '0.1.0' }],
    artifacts: [
      {
        target: 'mihomo',
        mediaType: 'application/yaml',
        extension: 'yaml',
        bytes: encoder.encode(content),
      },
    ],
    expectedActiveReleaseId,
    replicaQuorum: 2,
  };
}

class FailingArtifactStore implements ArtifactStore {
  constructor(public readonly id: string) {}

  putIfAbsent(): Promise<void> {
    return Promise.reject(new Error('injected write failure'));
  }

  get(): Promise<Uint8Array | undefined> {
    return Promise.resolve(undefined);
  }
}

describe('reliable publication', () => {
  it('stages, verifies, and atomically activates a multi-replica release', async () => {
    const releases = new MemoryReleaseStore();
    const stores = [new MemoryArtifactStore('a'), new MemoryArtifactStore('b')];
    const result = await publishRelease(
      request('release-1', null),
      stores,
      releases,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.release).toMatchObject({
      id: 'release-1',
      sequence: 1,
      state: 'active',
      artifacts: [
        { target: 'mihomo', replicas: [{ storeId: 'a' }, { storeId: 'b' }] },
      ],
    });
    expect(await releases.getPointer('publication-a')).toEqual({
      publicationId: 'publication-a',
      activeReleaseId: 'release-1',
      previousReleaseId: null,
      sequence: 1,
    });
  });

  it('does not move last-good when replica quorum fails', async () => {
    const releases = new MemoryReleaseStore();
    const goodStores = [
      new MemoryArtifactStore('a'),
      new MemoryArtifactStore('b'),
    ];
    expect(
      (await publishRelease(request('release-1', null), goodStores, releases))
        .ok,
    ).toBe(true);

    const failed = await publishRelease(
      request('release-2', 'release-1', 'broken candidate'),
      [
        new MemoryArtifactStore('only-good'),
        new FailingArtifactStore('failed'),
      ],
      releases,
    );
    expect(failed.ok).toBe(false);
    expect(failed.diagnostics[0]?.code).toBe('PUBLISH_REPLICA_QUORUM_FAILED');
    expect((await releases.getPointer('publication-a')).activeReleaseId).toBe(
      'release-1',
    );
    expect(await releases.getRelease('release-2')).toMatchObject({
      state: 'failed',
    });
  });

  it('keeps previous release and rejects a stale compare-and-swap', async () => {
    const releases = new MemoryReleaseStore();
    const stores = [new MemoryArtifactStore('a'), new MemoryArtifactStore('b')];
    await publishRelease(request('release-1', null), stores, releases);
    const second = await publishRelease(
      request('release-2', 'release-1'),
      stores,
      releases,
    );
    const stale = await publishRelease(
      request('release-stale', 'release-1'),
      stores,
      releases,
    );

    expect(second.ok).toBe(true);
    expect(stale.ok).toBe(false);
    expect(stale.diagnostics[0]?.code).toBe('PUBLISH_ACTIVE_CONFLICT');
    expect(await releases.getPointer('publication-a')).toMatchObject({
      activeReleaseId: 'release-2',
      previousReleaseId: 'release-1',
      sequence: 2,
    });
    expect(await releases.getRelease('release-1')).toMatchObject({
      state: 'superseded',
    });
  });
});

describe('read-only distribution', () => {
  it('serves GET and HEAD, handles ETag, and falls back from a corrupt replica', async () => {
    const releases = new MemoryReleaseStore();
    const first = new MemoryArtifactStore('a');
    const second = new MemoryArtifactStore('b');
    const published = await publishRelease(
      request('release-1', null),
      [first, second],
      releases,
    );
    expect(published.ok).toBe(true);
    if (!published.ok) return;
    const artifact = published.value.release.artifacts[0];
    const firstReplica = artifact?.replicas.find(
      ({ storeId }) => storeId === 'a',
    );
    expect(firstReplica).toBeDefined();
    if (!firstReplica) return;
    first.corrupt(firstReplica.objectKey, encoder.encode('tampered'));

    const get = await distribute(
      { publicationId: 'publication-a', target: 'mihomo', method: 'GET' },
      releases,
      [first, second],
    );
    expect(get.ok).toBe(true);
    if (!get.ok) return;
    expect(new TextDecoder().decode(get.value.body)).toBe('mode: rule\n');
    expect(get.value.headers.etag).toMatch(/^"sha256-[0-9a-f]{64}"$/);
    const responseEtag = get.value.headers.etag;
    if (!responseEtag) return;

    const notModified = await distribute(
      {
        publicationId: 'publication-a',
        target: 'mihomo',
        method: 'GET',
        ifNoneMatch: responseEtag,
      },
      releases,
      [first, second],
    );
    expect(notModified.ok).toBe(true);
    if (!notModified.ok) return;
    expect(notModified.value).toMatchObject({ status: 304 });
    expect(notModified.value.body).toBeUndefined();

    const head = await distribute(
      { publicationId: 'publication-a', target: 'mihomo', method: 'HEAD' },
      releases,
      [],
    );
    expect(head.ok).toBe(true);
    if (!head.ok) return;
    expect(head.value.status).toBe(200);
    expect(head.value.body).toBeUndefined();
  });
});
