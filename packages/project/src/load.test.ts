import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { loadLocalProject } from './load.js';
import { compileProject } from '@subweave/application';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((path) => rm(path, { recursive: true })),
  );
});

async function projectDirectory(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), 'subweave-project-'));
  temporaryDirectories.push(path);
  await writeFile(
    join(path, 'nodes.yaml'),
    'proxies:\n  - name: edge\n    type: ss\n    server: edge.example.com\n    port: 443\n    cipher: aes-256-gcm\n    password: secret\n',
  );
  return path;
}

const validProject = `version: 1
publicationId: personal
defaultProfile: default
sources:
  - id: owned
    name: Owned
    priority: 100
    type: file
    file: nodes.yaml
profiles:
  - id: default
    name: Default
    sourceIds: { operation: replace, values: [owned] }
    assignmentRuleIds: { operation: replace, values: [owned-main] }
    policyGroupIds: { operation: replace, values: [main] }
    trafficRuleIds: { operation: replace, values: [final] }
assignmentRules:
  - id: owned-main
    priority: 1
    matcher: { type: source, sourceIds: [owned] }
    actions: [{ type: add-to-group, groupId: main }]
    terminal: true
policyGroups:
  - id: main
    name: Main
    type: select
    emptyFallback: DIRECT
trafficRules:
  - id: final
    matcher: MATCH
    targetGroupId: main
`;

describe('loadLocalProject', () => {
  it('does not fetch a URL excluded by the version node-source selection', async () => {
    const directory = await projectDirectory();
    const path = join(directory, 'subweave.yaml');
    const content = validProject
      .replace(
        'profiles:',
        '  - {id: broken, name: Broken, priority: 10, type: url, url: https://example.com/offline}\nprofiles:',
      )
      .replace('values: [owned]', 'values: [owned, broken]')
      .replace(
        '    name: Default',
        '    name: Default\n    nodeSelection: {sourceIds: [owned]}',
      );
    await writeFile(path, content);
    const result = await loadLocalProject(path, {
      loadRemoteSource: () => {
        throw new Error('excluded URL must not be fetched');
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.value.compileInput.sources.map((item) => item.source.id),
    ).toEqual(['owned']);
    expect(
      compileProject({ ...result.value.compileInput, profileId: 'default' }).ok,
    ).toBe(true);
  });
  it('strictly validates and loads local input files', async () => {
    const directory = await projectDirectory();
    const project = join(directory, 'subweave.yaml');
    await writeFile(project, validProject);
    const result = await loadLocalProject(project);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.compileInput.sources[0]?.nodes).toHaveLength(1);
    expect(result.value.document.defaultProfile).toBe('default');
  });

  it('rejects unknown fields instead of silently ignoring typos', async () => {
    const directory = await projectDirectory();
    const project = join(directory, 'subweave.yaml');
    await writeFile(project, `${validProject}typoField: true\n`);
    const result = await loadLocalProject(project);
    expect(result.ok).toBe(false);
    expect(
      result.diagnostics.some(({ code }) => code === 'PROJECT_SCHEMA_INVALID'),
    ).toBe(true);
  });

  it('rejects a source path that escapes the project directory', async () => {
    const directory = await projectDirectory();
    const nested = join(directory, 'nested');
    await mkdir(nested);
    const project = join(nested, 'subweave.yaml');
    await writeFile(
      project,
      validProject.replace('nodes.yaml', '../nodes.yaml'),
    );
    const result = await loadLocalProject(project);
    expect(result.ok).toBe(false);
    expect(
      result.diagnostics.some(
        ({ code }) => code === 'PROJECT_SOURCE_READ_FAILED',
      ),
    ).toBe(true);
  });

  it('loads URL declarations only through the injected secure source adapter', async () => {
    const directory = await projectDirectory();
    const project = join(directory, 'subweave.yaml');
    await writeFile(
      project,
      validProject.replace(
        'type: file\n    file: nodes.yaml',
        'type: url\n    url: https://provider.example/subscription\n    conflictPolicy: ip-port',
      ),
    );
    let called = false;
    const result = await loadLocalProject(project, {
      loadRemoteSource: (source) => {
        called = true;
        return Promise.resolve({
          ok: true,
          diagnostics: [],
          value: {
            source: {
              source: {
                id: source.id,
                name: source.name,
                priority: source.priority,
              },
              nodes: [],
            },
            snapshot: {
              id: 'snapshot-a',
              sourceId: source.id,
              fetchedAt: '2026-08-13T00:00:00.000Z',
              finalUrl: source.url,
              contentHash: 'hash',
              content: 'remote-content',
            },
          },
        });
      },
    });
    expect(result.ok).toBe(true);
    expect(called).toBe(true);
    if (!result.ok) return;
    expect(result.value.inputBytes).toHaveLength(2);
    expect(result.value.compileInput.sources[0]?.source.conflictPolicy).toBe(
      'ip-port',
    );
  });
});
