import { describe, expect, it } from 'vitest';

import {
  authorizeDistribution,
  createDistributionToken,
  distributeAuthorized,
  MemoryArtifactStore,
  MemoryDistributionTokenStore,
  MemoryReleaseStore,
  publishRelease,
  verifyDistributionToken,
} from './index.js';

const pepper = new TextEncoder().encode('deployment-secret-pepper-32-bytes');

describe('distribution tokens', () => {
  it('stores only a peppered verifier and authorizes the intended publication', async () => {
    const created = createDistributionToken(
      'token-a',
      'publication-a',
      pepper,
      '2026-08-13T00:00:00.000Z',
    );
    expect(created.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(created.record)).not.toContain(created.token);
    const store = new MemoryDistributionTokenStore();
    await store.put(created.record);

    expect(
      await authorizeDistribution(
        'publication-a',
        created.token,
        store,
        pepper,
        '2026-08-13T01:00:00.000Z',
      ),
    ).toBe(true);
    expect(
      await authorizeDistribution(
        'publication-b',
        created.token,
        store,
        pepper,
        '2026-08-13T01:00:00.000Z',
      ),
    ).toBe(false);
  });

  it('rejects unauthorized distribution before revealing publication state', async () => {
    const tokens = new MemoryDistributionTokenStore();
    const created = createDistributionToken(
      'token-a',
      'publication-a',
      pepper,
      '2026-08-13T00:00:00.000Z',
    );
    await tokens.put(created.record);
    const releases = new MemoryReleaseStore();
    const stores = [new MemoryArtifactStore('a')];
    await publishRelease(
      {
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
            bytes: new TextEncoder().encode('mode: rule\n'),
          },
        ],
        expectedActiveReleaseId: null,
        replicaQuorum: 1,
      },
      stores,
      releases,
    );

    const invalid = await distributeAuthorized(
      {
        publicationId: 'publication-a',
        target: 'mihomo',
        method: 'GET',
        token: 'invalid',
        now: '2026-08-13T01:00:00.000Z',
      },
      releases,
      stores,
      tokens,
      pepper,
    );
    expect(invalid.ok).toBe(false);
    expect(invalid.diagnostics[0]?.code).toBe('DISTRIBUTION_UNAUTHORIZED');
  });

  it('rejects changed, expired, revoked, and wrong-pepper tokens', () => {
    const created = createDistributionToken(
      'token-a',
      'publication-a',
      pepper,
      '2026-08-13T00:00:00.000Z',
      '2026-08-14T00:00:00.000Z',
    );
    expect(
      verifyDistributionToken(
        `${created.token}x`,
        created.record,
        pepper,
        '2026-08-13T01:00:00.000Z',
      ),
    ).toBe(false);
    expect(
      verifyDistributionToken(
        created.token,
        created.record,
        pepper,
        '2026-08-14T00:00:00.000Z',
      ),
    ).toBe(false);
    expect(
      verifyDistributionToken(
        created.token,
        { ...created.record, revokedAt: '2026-08-13T02:00:00.000Z' },
        pepper,
        '2026-08-13T01:00:00.000Z',
      ),
    ).toBe(false);
    expect(
      verifyDistributionToken(
        created.token,
        created.record,
        new TextEncoder().encode('different-pepper-with-32-byte-minimum'),
        '2026-08-13T01:00:00.000Z',
      ),
    ).toBe(false);
  });

  it('rejects a low-entropy deployment pepper', () => {
    expect(() =>
      createDistributionToken(
        'token-a',
        'publication-a',
        new Uint8Array(16),
        '2026-08-13T00:00:00.000Z',
      ),
    ).toThrow('at least 32 bytes');
  });
});
