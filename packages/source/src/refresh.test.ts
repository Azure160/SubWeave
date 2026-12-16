import { describe, expect, it } from 'vitest';

import type { SafeHttpTransport } from '@subweave/input';

import { MemorySourceSnapshotStore } from './memory.js';
import { refreshRemoteSource, serializeUsage } from './refresh.js';

function body(content: string): AsyncIterable<Uint8Array> {
  return {
    async *[Symbol.asyncIterator]() {
      await Promise.resolve();
      yield new TextEncoder().encode(content);
    },
  };
}

const definition = {
  id: 'provider',
  name: 'Paid provider',
  priority: 50,
  url: 'https://provider.example/subscription',
  metered: true,
  quotaGuard: {
    warnUsedBasisPoints: 2000,
    maxUsedBasisPoints: 9000,
    action: 'tag' as const,
  },
};

describe('remote source refresh', () => {
  it('keeps exact usage accounting and derives remaining quota', () => {
    expect(
      serializeUsage({
        uploadedBytes: 10n,
        downloadedBytes: 20n,
        totalBytes: 100n,
      }),
    ).toMatchObject({
      usedBytes: '30',
      remainingBytes: '70',
      usedBasisPoints: 3000,
    });
  });

  it('uses validators and falls back to the last valid snapshot on failure', async () => {
    const store = new MemorySourceSnapshotStore();
    let calls = 0;
    let conditional = '';
    const transport: SafeHttpTransport = {
      execute(request) {
        calls += 1;
        conditional = request.headers['if-none-match'] ?? '';
        if (calls === 1)
          return Promise.resolve({
            status: 200,
            headers: {
              etag: '"revision-1"',
              'subscription-userinfo': 'upload=10; download=20; total=100',
            },
            body: body(
              'ss://YWVzLTI1Ni1nY206c2VjcmV0@edge.example.com:443#Edge',
            ),
          });
        return Promise.reject(new Error('provider unavailable'));
      },
    };
    const fetch = {
      resolver: { resolve: () => Promise.resolve(['1.1.1.1']) },
      transport,
    };
    const fresh = await refreshRemoteSource(definition, {
      store,
      fetch,
      now: '2026-01-01T00:00:00.000Z',
    });
    expect(fresh.ok).toBe(true);
    if (!fresh.ok) return;
    expect(fresh.value.freshness).toBe('fresh');
    expect(fresh.value.snapshot.usage?.remainingBytes).toBe('70');
    expect(fresh.value.source.nodes[0]?.tags).toEqual([
      'subweave:metered',
      'subweave:quota-warning',
    ]);

    const stale = await refreshRemoteSource(definition, {
      store,
      fetch,
      now: '2026-01-01T01:00:00.000Z',
    });
    expect(stale.ok).toBe(true);
    if (!stale.ok) return;
    expect(conditional).toBe('"revision-1"');
    expect(stale.value.freshness).toBe('stale');
    expect(stale.value.source.nodes).toHaveLength(1);
    expect(
      stale.diagnostics.some(({ code }) => code === 'SOURCE_STALE_FALLBACK'),
    ).toBe(true);
  });

  it('can explicitly remove nodes after a hard quota guard is crossed', async () => {
    const result = await refreshRemoteSource(
      {
        ...definition,
        quotaGuard: { maxUsedBasisPoints: 2000, action: 'exclude' },
      },
      {
        store: new MemorySourceSnapshotStore(),
        now: '2026-01-01T00:00:00.000Z',
        fetch: {
          resolver: { resolve: () => Promise.resolve(['1.1.1.1']) },
          transport: {
            execute: () =>
              Promise.resolve({
                status: 200,
                headers: {
                  'subscription-userinfo': 'upload=10; download=20; total=100',
                },
                body: body(
                  'ss://YWVzLTI1Ni1nY206c2VjcmV0@edge.example.com:443#Edge',
                ),
              }),
          },
        },
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.source.nodes).toHaveLength(0);
    expect(
      result.diagnostics.some(
        ({ code }) => code === 'SOURCE_QUOTA_GUARD_BLOCKED',
      ),
    ).toBe(true);
  });

  it('reuses content on HTTP 304 while renewing the validation timestamp', async () => {
    const store = new MemorySourceSnapshotStore();
    await store.put({
      id: 'snapshot-1',
      sourceId: 'provider',
      fetchedAt: '2026-01-01T00:00:00.000Z',
      finalUrl: definition.url,
      contentHash: 'hash',
      content: 'ss://YWVzLTI1Ni1nY206c2VjcmV0@edge.example.com:443#Edge',
      etag: '"revision-1"',
    });
    const result = await refreshRemoteSource(definition, {
      store,
      now: '2026-01-01T01:00:00.000Z',
      fetch: {
        resolver: { resolve: () => Promise.resolve(['1.1.1.1']) },
        transport: {
          execute: () =>
            Promise.resolve({ status: 304, headers: {}, body: body('') }),
        },
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.freshness).toBe('not-modified');
    expect(result.value.snapshot.id).toBe('snapshot-1');
    expect((await store.getLatest('provider'))?.fetchedAt).toBe(
      '2026-01-01T01:00:00.000Z',
    );
  });

  it('does not reuse validators or stale content after a configured URL changes', async () => {
    const store = new MemorySourceSnapshotStore();
    await store.put({
      id: 'old',
      sourceId: 'provider',
      fetchedAt: '2026-01-01T00:00:00.000Z',
      finalUrl: 'https://old.example/sub',
      contentHash: 'old',
      content: 'proxies: []',
      etag: 'old-etag',
    });
    let conditional: string | undefined;
    const result = await refreshRemoteSource(definition, {
      store,
      now: '2026-01-01T01:00:00.000Z',
      fetch: {
        resolver: { resolve: () => Promise.resolve(['1.1.1.1']) },
        transport: {
          execute(request) {
            conditional = request.headers['if-none-match'];
            return Promise.reject(new Error('new source is unavailable'));
          },
        },
      },
    });
    expect(result.ok).toBe(false);
    expect(conditional).toBeUndefined();
  });
});
