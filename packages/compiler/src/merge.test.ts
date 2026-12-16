import { describe, expect, it } from 'vitest';
import type { HttpNode } from '@subweave/domain';

import { mergeSourceNodes } from './index.js';
import { shadowsocksNode } from './test-fixtures.js';

const owned = { id: 'owned', name: 'Owned', priority: 100 } as const;
const friend = { id: 'friend', name: 'Friend', priority: 20 } as const;

describe('source merge', () => {
  it('keeps identical nodes when the incoming source explicitly disables conflict handling', () => {
    const result = mergeSourceNodes([
      {
        source: owned,
        nodes: [shadowsocksNode('a', 'owned', { fingerprint: 'same' })],
      },
      {
        source: { ...friend, conflictPolicy: 'none' },
        nodes: [shadowsocksNode('b', 'friend', { fingerprint: 'same' })],
      },
    ]);
    expect(result.ok && result.value.nodes.map((node) => node.id)).toEqual([
      'a',
      'b',
    ]);
  });

  it.each(['ip', 'ip-port'] as const)(
    'applies %s only to the incoming source and records replacement IDs',
    (conflictPolicy) => {
      const result = mergeSourceNodes([
        {
          source: { ...friend, conflictPolicy },
          nodes: [
            shadowsocksNode('b', 'friend'),
            shadowsocksNode('c', 'friend', { port: 8443 }),
          ],
        },
        { source: owned, nodes: [shadowsocksNode('a', 'owned')] },
      ]);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.nodes.map((node) => node.id)).toEqual(
        conflictPolicy === 'ip' ? ['a'] : ['a', 'c'],
      );
      expect(result.value.conflicts[0]?.winnerNodeIds).toEqual(['a']);
      expect(result.value.conflicts[0]?.candidates.at(-1)).toMatchObject({
        nodeId: 'b',
        selected: false,
      });
    },
  );

  it('uses source ordering, including same-source duplicates, and normalizes IPv6', () => {
    const result = mergeSourceNodes([
      {
        source: { ...owned, conflictPolicy: 'ip' },
        nodes: [
          shadowsocksNode('a', 'owned', { server: '2001:0DB8:0:0:0:0:0:1' }),
        ],
      },
      {
        source: { ...friend, priority: 200, conflictPolicy: 'ip-port' },
        nodes: [
          shadowsocksNode('b', 'friend', { server: '2001:db8::1' }),
          shadowsocksNode('c', 'friend', { server: '[2001:db8::1]' }),
        ],
      },
    ]);
    expect(result.ok && result.value.nodes.map((node) => node.id)).toEqual([
      'b',
    ]);
  });

  it('normalizes domain casing and trailing dots without DNS resolution', () => {
    const result = mergeSourceNodes([
      {
        source: owned,
        nodes: [shadowsocksNode('a', 'owned', { server: 'EDGE.EXAMPLE.COM.' })],
      },
      {
        source: { ...friend, conflictPolicy: 'ip' },
        nodes: [shadowsocksNode('b', 'friend')],
      },
    ]);
    expect(result.ok && result.value.nodes.map((node) => node.id)).toEqual([
      'a',
    ]);
  });
  it('accepts nodes with no optional TLS configuration', () => {
    const node: HttpNode = {
      ...shadowsocksNode('plain', 'owned'),
      protocol: 'http',
    };
    const result = mergeSourceNodes([{ source: owned, nodes: [node] }]);
    expect(result.ok).toBe(true);
  });
  it('uses source priority for identity conflicts and records shadowed candidates', () => {
    const first = shadowsocksNode('owned-node', 'owned', {
      fingerprint: 'same',
    });
    const second = shadowsocksNode('friend-node', 'friend', {
      fingerprint: 'same',
    });
    const result = mergeSourceNodes([
      { source: friend, nodes: [second] },
      { source: owned, nodes: [first] },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.nodes.map(({ id }) => id)).toEqual(['owned-node']);
    expect(result.value.conflicts[0]).toMatchObject({
      action: 'first-source-wins',
      winnerNodeIds: ['owned-node'],
      candidates: [
        { nodeId: 'owned-node', selected: true },
        { nodeId: 'friend-node', selected: false },
      ],
    });
  });

  it('does not merge distinct credentials at one endpoint in identity mode', () => {
    const result = mergeSourceNodes([
      { source: owned, nodes: [shadowsocksNode('a', 'owned')] },
      { source: friend, nodes: [shadowsocksNode('b', 'friend')] },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.nodes).toHaveLength(2);
    expect(result.value.conflicts).toHaveLength(0);
  });

  it('warns for endpoint-only mode and supports saved source selection', () => {
    const preview = mergeSourceNodes(
      [
        { source: owned, nodes: [shadowsocksNode('a', 'owned')] },
        { source: friend, nodes: [shadowsocksNode('b', 'friend')] },
      ],
      { mode: 'endpoint' },
    );
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    const conflictKey = preview.value.conflicts[0]?.conflictKey;
    expect(conflictKey).toBeDefined();
    expect(preview.diagnostics[0]?.code).toBe('MERGE_AGGRESSIVE_ENDPOINT_MODE');

    const resolved = mergeSourceNodes(
      [
        { source: owned, nodes: [shadowsocksNode('a', 'owned')] },
        { source: friend, nodes: [shadowsocksNode('b', 'friend')] },
      ],
      {
        mode: 'endpoint',
        resolutions: conflictKey
          ? [{ conflictKey, action: 'select-source', winnerSourceId: 'friend' }]
          : [],
      },
    );
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.value.nodes.map(({ id }) => id)).toEqual(['b']);
  });

  it('disambiguates equal display names without changing internal identity', () => {
    const result = mergeSourceNodes([
      {
        source: owned,
        nodes: [shadowsocksNode('a', 'owned', { name: 'Hong Kong' })],
      },
      {
        source: friend,
        nodes: [
          shadowsocksNode('b', 'friend', {
            name: 'Hong Kong',
            server: 'other.example.com',
          }),
        ],
      },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.outputNames).toEqual({
      a: 'Owned · Hong Kong',
      b: 'Friend · Hong Kong',
    });
  });

  it('rejects secret-bearing custom conflict keys', () => {
    const result = mergeSourceNodes([], {
      mode: 'custom',
      customFields: ['server', 'password'],
    });
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('MERGE_CUSTOM_FIELD_SECRET');
  });
});
