import { describe, expect, it } from 'vitest';
import { Script } from 'node:vm';
import { parse } from 'yaml';

import { editProject } from './project-edit.js';
import { APP_JS } from './ui.js';
import { FORMS_JS } from './forms.js';
import { WORKSPACE_JS } from './workspace-ui.js';
import { NODES_JS } from './node-ui.js';
import { SOURCES_JS } from './source-ui.js';
import { projectJsonSchema } from '@subweave/project';

const content = `# important comment
version: 1
publicationId: personal
defaultProfile: base
sources:
  - {id: owned, name: Owned, type: inline, content: '', priority: 100}
  - {id: friend, name: Friend, type: inline, content: '', priority: 10}
profiles:
  - id: base
    name: Base
    sourceIds: {operation: replace, values: [owned]}
    policyGroupIds: {operation: replace, values: [main]}
policyGroups:
  - {id: main, name: Main, type: select, emptyFallback: DIRECT}
trafficRules:
  - {id: final, matcher: MATCH, targetBuiltIn: DIRECT}
`;

describe('project editor', () => {
  it('preserves comments and manual edits while reordering sources', () => {
    const result = editProject(
      content.replace('name: Base', 'name: 手动修改'),
      { sourceOrder: ['friend', 'owned'] },
    );
    expect(result.content).toContain('# important comment');
    expect(result.content).toContain('手动修改');
    expect(result.document.sources.map((source) => source.id)).toEqual([
      'friend',
      'owned',
    ]);
    expect(result.document.sources[0]?.priority).toBeGreaterThan(
      result.document.sources[1]?.priority ?? 0,
    );
  });
  it('rejects missing or repeated ordering IDs', () => {
    expect(() =>
      editProject(content, { sourceOrder: ['owned', 'owned'] }),
    ).toThrow();
  });
  it('adds a source and a catch-all assignment to the selected profile', () => {
    const result = editProject(content, {
      addSource: {
        id: 'paid',
        name: 'Paid',
        type: 'url',
        url: 'https://example.com/sub',
        priority: 50,
      },
      profileId: 'base',
      groupId: 'main',
    });
    expect(result.document.profiles[0]?.sourceIds?.values).toEqual([
      'owned',
      'paid',
    ]);
    expect(result.document.assignmentRules[0]).toMatchObject({
      matcher: { type: 'source', sourceIds: ['paid'] },
      actions: [{ type: 'add-to-group', groupId: 'main' }],
    });
    expect(parse(result.content)).toBeTruthy();
  });
  it('serves syntactically valid browser code', () => {
    expect(
      () => new Script(APP_JS.replace(/^import .*$/gmu, '')),
    ).not.toThrow();
    expect(
      () =>
        new Script(
          WORKSPACE_JS.replace(/^import .*$/gmu, '').replace(
            'export function',
            'function',
          ),
        ),
    ).not.toThrow();
    for (const code of [NODES_JS, SOURCES_JS])
      expect(
        () => new Script(code.replace('export function', 'function')),
      ).not.toThrow();
    expect(
      () => new Script(FORMS_JS.replace('export function', 'function')),
    ).not.toThrow();
    expect(projectJsonSchema().properties).toHaveProperty('profiles');
  });
  it('edits entities and output choices without overwriting unrelated comments', () => {
    const result = editProject(content, {
      entity: {
        collection: 'profiles',
        originalId: 'base',
        value: { id: 'base', name: 'Edited', publicationId: 'new' },
      },
      outputs: ['mihomo', 'uri'],
    });
    expect(result.document.profiles[0]?.name).toBe('Edited');
    expect(result.content).toContain('# important comment');
    expect(result.document.outputs).toEqual(['mihomo', 'uri']);
    expect(() =>
      editProject(content, { entity: { collection: '__proto__', value: {} } }),
    ).toThrow();
    expect(() =>
      editProject(content, {
        entity: { collection: 'sources', originalId: 'missing', remove: true },
      }),
    ).toThrow();
  });
});
