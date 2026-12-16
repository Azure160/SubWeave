import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  backupLocalRuntime,
  compileLocalProject,
  createLocalToken,
  revokeLocalToken,
  publishLocalProject,
} from './runtime.js';
import { createDistributionServer } from './server.js';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((path) => rm(path, { recursive: true })),
  );
});

async function fixture(): Promise<{ project: string; data: string }> {
  const directory = await mkdtemp(join(tmpdir(), 'subweave-cli-'));
  temporaryDirectories.push(directory);
  await writeFile(
    join(directory, 'nodes.txt'),
    'ss://YWVzLTI1Ni1nY206c2VjcmV0@edge.example.com:443#Edge\n',
  );
  const project = join(directory, 'subweave.yaml');
  await writeFile(
    project,
    `version: 1
publicationId: personal
defaultProfile: default
sources:
  - { id: owned, name: Owned, priority: 100, type: file, file: nodes.txt }
profiles:
  - id: default
    name: Default
    sourceIds: { operation: replace, values: [owned] }
    assignmentRuleIds: { operation: replace, values: [main] }
    policyGroupIds: { operation: replace, values: [main] }
    trafficRuleIds: { operation: replace, values: [final] }
assignmentRules:
  - id: main
    priority: 1
    matcher: { type: source, sourceIds: [owned] }
    actions: [{ type: add-to-group, groupId: main }]
    terminal: true
policyGroups:
  - { id: main, name: Main, type: select, emptyFallback: DIRECT }
trafficRules:
  - { id: final, matcher: MATCH, targetGroupId: main }
`,
  );
  return { project, data: join(directory, 'data') };
}

describe('local CLI runtime', () => {
  it('does not grow release history when scheduled publication has unchanged inputs and verified artifacts', async () => {
    const { project, data } = await fixture();
    const first = await publishLocalProject(project, data);
    const second = await publishLocalProject(project, data);
    expect(
      first.ok &&
        second.ok &&
        first.value.release.id === second.value.release.id,
    ).toBe(true);
    expect(
      first.ok &&
        second.ok &&
        first.value.pointer.sequence === second.value.pointer.sequence,
    ).toBe(true);
  });
  it('publishes private and shared profiles independently and skips unselected failed sources', async () => {
    const { project, data } = await fixture();
    const content = await readFile(project, 'utf8');
    await writeFile(
      project,
      content.replace(
        'profiles:\n',
        `  - { id: unavailable, name: Unavailable, priority: 1, type: file, file: missing.txt }\nprofiles:\n  - id: shared\n    name: Shared\n    publicationId: shared\n    extends: [default]\n    sourceIds: { operation: replace, values: [] }\n`,
      ),
    );
    const shared = await publishLocalProject(project, data, 'shared');
    const personal = await publishLocalProject(project, data, 'default');
    expect(shared.ok && shared.value.release.publicationId).toBe('shared');
    expect(personal.ok && personal.value.release.publicationId).toBe(
      'personal',
    );
    const sharedToken = await createLocalToken('shared', data);
    const personalToken = await createLocalToken('personal', data);
    if (!sharedToken.ok || !personalToken.ok)
      throw new Error('token creation failed');
    const server = await createDistributionServer(data);
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    try {
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('missing address');
      const base = `http://127.0.0.1:${String(address.port)}`;
      const response = await fetch(
        `${base}/s/shared/${sharedToken.value.token}?target=clash`,
      );
      expect(response.status).toBe(200);
      expect(await response.text()).not.toContain('edge.example.com');
      expect(
        await fetch(
          `${base}/s/personal/${personalToken.value.token}?target=clash`,
        ).then((r) => r.text()),
      ).toContain('edge.example.com');
      expect(
        (
          await fetch(
            `${base}/s/personal/${sharedToken.value.token}?target=clash`,
          )
        ).status,
      ).toBe(404);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
  it('compiles, publishes, authorizes, and distributes one immutable release', async () => {
    const { project, data } = await fixture();
    const compilation = await compileLocalProject(project, undefined, data);
    expect(compilation.ok).toBe(true);
    if (!compilation.ok) return;
    expect(compilation.value.compiled.artifact.content).toContain(
      'edge.example.com',
    );

    const publication = await publishLocalProject(project, data);
    expect(publication.ok).toBe(true);
    const credential = await createLocalToken('personal', data);
    expect(credential.ok).toBe(true);
    if (!credential.ok) return;

    const server = await createDistributionServer(data);
    await new Promise<void>((resolvePromise, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolvePromise);
    });
    try {
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('missing server address');
      const base = `http://127.0.0.1:${String(address.port)}`;
      const health = await fetch(`${base}/healthz`);
      expect(health.status).toBe(200);
      expect(await health.json()).toEqual({ status: 'ok' });
      const response = await fetch(
        `${base}/s/personal/${credential.value.token}?target=clash`,
      );
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('application/yaml');
      expect(await response.text()).toContain('edge.example.com');
      expect(
        await fetch(`${base}/s/personal/not-a-token?target=clash`).then(
          ({ status }) => status,
        ),
      ).toBe(404);
      expect(await revokeLocalToken(credential.value.token, data)).toBe(true);
      expect(
        await fetch(
          `${base}/s/personal/${credential.value.token}?target=clash`,
        ).then(({ status }) => status),
      ).toBe(404);
    } finally {
      await new Promise<void>((resolvePromise) =>
        server.close(() => resolvePromise()),
      );
    }
    const backup = join(project, '..', 'backup');
    await backupLocalRuntime(data, backup);
    await expect(
      access(join(backup, 'subweave.sqlite')),
    ).resolves.toBeUndefined();
    await expect(access(join(backup, 'token.pepper'))).resolves.toBeUndefined();
    expect(
      JSON.parse(await readFile(join(backup, 'backup.json'), 'utf8')),
    ).toMatchObject({
      version: 1,
    });
  });
});
