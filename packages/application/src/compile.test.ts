import { describe, expect, it } from 'vitest';
import type { ProfileDefinition, SourceNodes } from '@subweave/compiler';
import type { ShadowsocksNode } from '@subweave/domain';

import { compileProject } from './compile.js';

function shadowsocksNode(
  id: string,
  sourceId: string,
  options: {
    readonly server?: string;
    readonly tags?: readonly string[];
  } = {},
): ShadowsocksNode {
  const server = options.server ?? 'edge.example.com';
  return {
    id,
    sourceId,
    sourceNodeKey: `shadowsocks:${server}:443`,
    displayName: id,
    protocol: 'shadowsocks',
    server,
    port: 443,
    fingerprint: `fingerprint-${id}`,
    tags: options.tags ?? [],
    extensions: {},
    cipher: 'aes-256-gcm',
    password: `password-${id}`,
  };
}

const sources: readonly SourceNodes[] = [
  {
    source: { id: 'owned', name: 'Owned', priority: 100 },
    nodes: [
      shadowsocksNode('owned-a', 'owned', { tags: ['share'] }),
      shadowsocksNode('owned-b', 'owned', {
        server: 'b.example.com',
        tags: ['share'],
      }),
      shadowsocksNode('owned-c', 'owned', {
        server: 'private.example.com',
        tags: ['private'],
      }),
    ],
  },
  {
    source: { id: 'friend', name: 'Friend', priority: 50 },
    nodes: [
      shadowsocksNode('friend-known', 'friend', {
        server: 'known.example.com',
        tags: ['known'],
      }),
      shadowsocksNode('friend-new', 'friend', {
        server: 'new.example.com',
      }),
    ],
  },
];

const profiles: readonly ProfileDefinition[] = [
  {
    id: 'base',
    name: 'Base',
    sourceIds: { operation: 'replace', values: ['owned'] },
    policyGroupIds: { operation: 'replace', values: ['main'] },
    trafficRuleIds: { operation: 'replace', values: ['own-rule', 'final'] },
  },
  {
    id: 'shared',
    name: 'Shared',
    extends: ['base'],
    assignmentRuleIds: { operation: 'replace', values: ['hide-private'] },
  },
  {
    id: 'personal',
    name: 'Personal',
    extends: ['base'],
    sourceIds: { operation: 'append', values: ['friend'] },
    assignmentRuleIds: {
      operation: 'replace',
      values: ['friend-known', 'friend-fallback', 'owned-main'],
    },
    policyGroupIds: {
      operation: 'append',
      values: ['friend-fast', 'friend-fallback'],
    },
    trafficRuleSourceIds: {
      operation: 'replace',
      values: ['external-sites'],
    },
  },
];

const common = {
  sources,
  profiles,
  assignmentRules: [
    {
      id: 'hide-private',
      priority: 100,
      matcher: { type: 'tag' as const, tags: ['private'] },
      actions: [{ type: 'exclude' as const }],
      terminal: true,
    },
    {
      id: 'friend-known',
      priority: 100,
      sourceIds: ['friend'],
      matcher: { type: 'tag' as const, tags: ['known'] },
      actions: [{ type: 'add-to-group' as const, groupId: 'friend-fast' }],
      terminal: true,
    },
    {
      id: 'friend-fallback',
      priority: 10,
      sourceIds: ['friend'],
      matcher: { type: 'source' as const, sourceIds: ['friend'] },
      actions: [{ type: 'add-to-group' as const, groupId: 'friend-fallback' }],
      terminal: true,
    },
    {
      id: 'owned-main',
      priority: 1,
      sourceIds: ['owned'],
      matcher: { type: 'source' as const, sourceIds: ['owned'] },
      actions: [{ type: 'add-to-group' as const, groupId: 'main' }],
      terminal: true,
    },
  ],
  policyGroups: [
    {
      id: 'main',
      name: 'Main',
      type: 'select' as const,
      emptyFallback: 'DIRECT' as const,
    },
    {
      id: 'friend-fast',
      name: 'Friend Fast',
      type: 'url-test' as const,
      emptyFallback: 'DIRECT' as const,
      url: 'https://www.gstatic.com/generate_204',
    },
    {
      id: 'friend-fallback',
      name: 'Friend New',
      type: 'select' as const,
      emptyFallback: 'DIRECT' as const,
    },
  ],
  trafficRules: [
    {
      id: 'own-rule',
      matcher: 'DOMAIN-SUFFIX' as const,
      value: 'own.example',
      targetGroupId: 'main',
    },
    { id: 'final', matcher: 'MATCH' as const, targetGroupId: 'main' },
  ],
  trafficRuleSources: [
    {
      id: 'external-sites',
      rules: [
        {
          id: 'external-sites:1',
          matcher: 'DOMAIN-SUFFIX' as const,
          value: 'external.example',
          targetGroupId: 'friend-fast',
        },
      ],
    },
  ],
};

describe('compileProject', () => {
  it('ranks only visible nodes in this subscription and preserves built-in group slots', () => {
    const result = compileProject({
      ...common,
      profileId: 'shared',
      profiles: [
        profiles[0]!,
        { ...profiles[1]!, nodeOrder: ['owned-c', 'owned-b'] },
      ],
      policyGroups: [
        {
          id: 'main',
          name: 'Main',
          type: 'select',
          nodeIds: ['owned-a', 'owned-b'],
          builtIns: ['DIRECT'],
          memberOrder: ['node:owned-a', 'built-in:DIRECT', 'node:owned-b'],
        },
      ],
    });
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) return;
    expect(result.value.renderInput.nodes.map((n) => n.id)).toEqual([
      'owned-b',
      'owned-a',
    ]);
    expect(result.value.artifact.config['proxy-groups']).toMatchObject([
      { proxies: ['owned-b', 'DIRECT', 'owned-a'] },
    ]);
  });
  it('applies per-output names after matching without inheriting them into other outputs', () => {
    const changedProfiles = profiles.map((profile) =>
      profile.id === 'base'
        ? {
            ...profile,
            nodeNameOverrides: { 'owned-a': '香港主用', 'owned-b': '香港主用' },
          }
        : profile,
    );
    const input = {
      ...common,
      profiles: changedProfiles,
      profileId: 'base',
      policyGroups: [
        {
          id: 'main',
          name: 'Main',
          type: 'select' as const,
          sourceIds: ['owned'],
          nameContains: 'owned-',
        },
      ],
    };
    const result = compileProject(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.renderInput.groups[0]!.nodeIds).toContain('owned-a');
    expect(
      result.value.renderInput.nodes.find((node) => node.id === 'owned-a')!
        .displayName,
    ).toBe('香港主用');
    const names = Object.values(result.value.renderInput.outputNames!);
    expect(new Set(names).size).toBe(names.length);
    expect(
      result.diagnostics.some(
        (item) => item.code === 'SUBSCRIPTION_NODE_NAME_DISAMBIGUATED',
      ),
    ).toBe(true);
    const other = compileProject({ ...input, profileId: 'shared' });
    expect(other.ok).toBe(true);
    if (other.ok)
      expect(
        other.value.renderInput.nodes.find((node) => node.id === 'owned-a')!
          .displayName,
      ).toBe('owned-a');
  });
  it.each([true, false])(
    'deduplicates selected nodes and remaps explicit policy references (both sources selected: %s)',
    (both) => {
      const result = compileProject({
        ...common,
        profileId: 'base',
        sources: [
          {
            source: { id: 'owned', name: 'Owned', priority: 100 },
            nodes: [shadowsocksNode('first', 'owned')],
          },
          {
            source: {
              id: 'friend',
              name: 'Friend',
              priority: 50,
              conflictPolicy: 'ip',
            },
            nodes: [shadowsocksNode('second', 'friend')],
          },
        ],
        profiles: [
          {
            ...profiles[0]!,
            sourceIds: { operation: 'replace', values: ['owned', 'friend'] },
            nodeSelection: { nodeIds: both ? ['first', 'second'] : ['second'] },
          },
        ],
        policyGroups: [
          {
            id: 'main',
            name: 'Main',
            type: 'select',
            nodeIds: ['second'],
            memberOrder: ['node:second'],
          },
        ],
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.renderInput.nodes.map((node) => node.id)).toEqual([
        both ? 'first' : 'second',
      ]);
      expect(result.value.renderInput.groups[0]?.nodeIds).toEqual([
        both ? 'first' : 'second',
      ]);
      expect(result.value.renderInput.groups[0]?.memberOrder).toEqual([
        both ? 'node:first' : 'node:second',
      ]);
      expect(result.value.explain.conflicts).toHaveLength(both ? 1 : 0);
    },
  );
  it('follows replacement nodes without requiring removed dynamic identities', () => {
    const profile: ProfileDefinition = {
      ...profiles[0]!,
      nodeSelection: {
        sourceIds: ['owned'],
        nodeIds: [],
        followSourceIds: ['owned'],
        excludeNodeIds: ['owned-b'],
      },
    };
    const compile = (nodes: readonly ShadowsocksNode[]) =>
      compileProject({
        ...common,
        profiles: [profile],
        profileId: 'base',
        sources: [{ source: sources[0]!.source, nodes }],
      });
    const before = compile([shadowsocksNode('old', 'owned')]);
    const after = compile([
      shadowsocksNode('replacement', 'owned'),
      shadowsocksNode('owned-b', 'owned'),
    ]);
    expect(before.ok).toBe(true);
    expect(after.ok).toBe(true);
    if (after.ok) {
      expect(
        after.value.explain.assignments.map((item) => item.node.id),
      ).toEqual(['replacement']);
    }
  });
  it('rejects unfrozen rule providers only in the new common mode', () => {
    const profile: ProfileDefinition = {
      ...profiles[0]!,
      common: true,
      settings: { 'rule-providers': { remote: { type: 'http' } } },
    };
    const result = compileProject({
      ...common,
      profiles: [profile],
      profileId: 'base',
    });
    expect(result.ok).toBe(false);
    expect(
      result.diagnostics.some(
        (item) => item.code === 'COMPILATION_UNFROZEN_RULE_PROVIDER',
      ),
    ).toBe(true);
  });
  it('derives a two-node sharing profile without leaking the private node', () => {
    const result = compileProject({ ...common, profileId: 'shared' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const config = result.value.artifact.config as {
      proxies: unknown[];
    };
    expect(config.proxies).toHaveLength(2);
    expect(result.value.artifact.content).not.toContain('private.example.com');
  });

  it('inherits external nodes and sends unknown future nodes to a fallback group', () => {
    const result = compileProject({ ...common, profileId: 'personal' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.explain.profile.linearization).toEqual([
      'base',
      'personal',
    ]);
    const assignment = result.value.explain.assignments.find(
      ({ node }) => node.id === 'friend-new',
    );
    expect(assignment?.groupIds).toEqual(['friend-fallback']);
    const config = result.value.artifact.config as {
      proxies: unknown[];
      'proxy-groups': { name: string; proxies: string[] }[];
    };
    expect(config.proxies).toHaveLength(5);
    expect(
      config['proxy-groups'].find(({ name }) => name === 'Friend New')?.proxies,
    ).toContain('friend-new');
    expect(result.value.artifact.config.rules).toEqual([
      'DOMAIN-SUFFIX,own.example,Main',
      'DOMAIN-SUFFIX,external.example,Friend Fast',
      'MATCH,Main',
    ]);
  });
});
