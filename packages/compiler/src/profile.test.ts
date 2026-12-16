import { describe, expect, it } from 'vitest';

import {
  applyListPatch,
  resolveProfile,
  type ProfileDefinition,
} from './index.js';

describe('profile inheritance', () => {
  it('linearizes a DAG once and applies explicit list patches in order', () => {
    const profiles: readonly ProfileDefinition[] = [
      {
        id: 'base',
        name: 'Base',
        sourceIds: { operation: 'replace', values: ['owned'] },
        policyGroupIds: { operation: 'replace', values: ['common'] },
        settings: { mode: 'rule', ipv6: false },
      },
      {
        id: 'friends',
        name: 'Friends',
        extends: ['base'],
        sourceIds: { operation: 'append', values: ['friend-a', 'friend-b'] },
      },
      {
        id: 'streaming',
        name: 'Streaming',
        extends: ['base'],
        policyGroupIds: { operation: 'append', values: ['streaming'] },
        settings: { ipv6: true },
      },
      {
        id: 'personal',
        name: 'Personal',
        extends: ['friends', 'streaming'],
        sourceIds: { operation: 'remove', values: ['friend-b'] },
      },
    ];
    const result = resolveProfile('personal', profiles);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.linearization).toEqual([
      'base',
      'friends',
      'streaming',
      'personal',
    ]);
    expect(result.value.sourceIds).toEqual(['owned', 'friend-a']);
    expect(result.value.policyGroupIds).toEqual(['common', 'streaming']);
    expect(result.value.settings).toEqual({ mode: 'rule', ipv6: true });
    expect(result.value.fieldOrigins['settings.ipv6']).toBe('streaming');
  });

  it('detects inheritance cycles with a structured diagnostic', () => {
    const result = resolveProfile('a', [
      { id: 'a', name: 'A', extends: ['b'] },
      { id: 'b', name: 'B', extends: ['a'] },
    ]);
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('PROFILE_INHERITANCE_CYCLE');
  });

  it('never implicitly concatenates list patches', () => {
    expect(
      applyListPatch(['a', 'b'], { operation: 'replace', values: ['c'] }),
    ).toEqual(['c']);
    expect(
      applyListPatch(['a', 'b'], { operation: 'remove', values: ['a'] }),
    ).toEqual(['b']);
  });
});
