import { describe, expect, it } from 'vitest';

import { assignNodes, type AssignmentRule } from './index.js';
import { shadowsocksNode } from './test-fixtures.js';

describe('node assignment', () => {
  it('routes known nodes specifically and future source nodes through a fallback', () => {
    const rules: readonly AssignmentRule[] = [
      {
        id: 'friend-japan',
        priority: 100,
        sourceIds: ['friend'],
        matcher: { type: 'name', operator: 'glob', value: '*JP*' },
        actions: [{ type: 'add-to-group', groupId: 'japan' }],
        terminal: true,
      },
      {
        id: 'friend-fallback',
        priority: 0,
        sourceIds: ['friend'],
        matcher: { type: 'source', sourceIds: ['friend'] },
        actions: [{ type: 'add-to-group', groupId: 'friend-default' }],
        terminal: true,
      },
    ];
    const result = assignNodes(
      [
        shadowsocksNode('jp', 'friend', { name: 'Tokyo JP' }),
        shadowsocksNode('new', 'friend', { name: 'New upstream node' }),
      ],
      rules,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.value.map(({ node, groupIds }) => [node.id, groupIds]),
    ).toEqual([
      ['jp', ['japan']],
      ['new', ['friend-default']],
    ]);
    expect(result.value[0]?.trace).toHaveLength(1);
    expect(
      result.value[1]?.trace.map(({ ruleId, matched }) => [ruleId, matched]),
    ).toEqual([
      ['friend-japan', false],
      ['friend-fallback', true],
    ]);
  });

  it('applies deterministic rename and tag actions before lower rules', () => {
    const result = assignNodes(
      [shadowsocksNode('a', 'owned', { tags: ['fast'] })],
      [
        {
          id: 'decorate',
          priority: 10,
          matcher: { type: 'tag', tags: ['fast'] },
          actions: [
            { type: 'add-tag', tag: 'shareable' },
            { type: 'rename', template: '{source} / {name}' },
          ],
          terminal: false,
        },
      ],
      [{ id: 'owned', name: 'My nodes', priority: 1 }],
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]?.node).toMatchObject({
      displayName: 'My nodes / a',
      tags: ['fast', 'shareable'],
    });
  });

  it('rejects matchers beyond the configured safety limits', () => {
    const result = assignNodes(
      [shadowsocksNode('a', 'owned')],
      [
        {
          id: 'unsafe-pattern',
          priority: 1,
          matcher: { type: 'name', operator: 'glob', value: '*'.repeat(300) },
          actions: [{ type: 'exclude' }],
          terminal: true,
        },
      ],
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('ASSIGNMENT_MATCHER_LIMIT');
  });
});
