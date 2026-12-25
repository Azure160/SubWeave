import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { createControlServer } from './server.js';

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true })),
  );
});

describe('control server', () => {
  it('persists validated admin schedules and restores deployment intervals', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'subweave-schedule-'));
    directories.push(directory);
    const adminToken = 'a-secure-management-token-that-is-long-enough';
    for (const restart of [false, true]) {
      const server = createControlServer({
        projectPath: join(directory, 'subweave.yaml'),
        dataDirectory: join(directory, 'data'),
        adminToken,
        refreshIntervalSeconds: 0,
        backupIntervalSeconds: 86400,
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      try {
        const address = server.address();
        if (!address || typeof address === 'string')
          throw new Error('missing address');
        const api = (
          path: string,
          method = 'GET',
          body?: unknown,
          key = adminToken,
        ) =>
          fetch('http://127.0.0.1:' + String(address.port) + '/api/' + path, {
            method,
            headers: {
              authorization: 'Bearer ' + key,
              'content-type': 'application/json',
            },
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
          });
        const state = async (): Promise<unknown> => (await api('tasks')).json();
        const save = (body: unknown, key?: string) =>
          api('tasks/schedule', 'PUT', body, key);
        const schedule = { refresh: 3600, backup: 0 };
        const defaults = { refresh: null, backup: null };
        if (!restart) {
          expect(await state()).toMatchObject({
            schedule: defaults,
            refresh: { enabled: false, nextRunAt: null },
          });
          for (const scopes of [['read', 'write', 'publish'], ['security']]) {
            const key = (await (
              await api('access/keys', 'POST', {
                name: 'limited',
                kind: 'api',
                scopes,
              })
            ).json()) as { secret: string };
            expect((await save(schedule, key.secret)).status).toBe(403);
          }
          for (const backup of [
            -1,
            1,
            59,
            60.1,
            604801,
            undefined,
            '3600',
            true,
          ]) {
            expect((await save({ refresh: 3600, backup })).status).toBe(400);
          }
          expect(await state()).toMatchObject({ schedule: defaults });
          expect((await save(schedule)).status).toBe(200);
          expect((await save({ ...defaults, expected: defaults })).status).toBe(
            409,
          );
        }
        expect(await state()).toMatchObject({
          schedule,
          refresh: {
            enabled: true,
            intervalSeconds: 3600,
            nextRunAt: expect.any(String) as unknown,
            lastTrigger: null,
          },
          backup: { enabled: false, nextRunAt: null },
        });
        if (restart) {
          expect((await save(defaults)).status).toBe(200);
          expect(await state()).toMatchObject({
            schedule: defaults,
            refresh: { enabled: false, nextRunAt: null },
            backup: {
              intervalSeconds: 86400,
              nextRunAt: expect.any(String) as unknown,
            },
          });
        }
      } finally {
        await new Promise<void>((done) => server.close(() => done()));
      }
    }
  });
  it('authenticates API access and prevents stale project overwrites', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'subweave-control-'));
    directories.push(directory);
    const project = join(directory, 'subweave.yaml');
    const content = `version: 1
publicationId: demo
defaultProfile: default
sources:
  - { id: owned, name: Owned, priority: 10, type: file, file: nodes.txt }
profiles:
  - { id: default, name: Default }
assignmentRules: []
policyGroups: []
trafficRules:
  - { id: final, matcher: MATCH, targetBuiltIn: DIRECT }
`;
    await writeFile(project, content);
    await writeFile(
      join(directory, 'nodes.txt'),
      'ss://YWVzLTI1Ni1nY206c2VjcmV0@edge.example.com:443#Edge',
    );
    const token = 'a-secure-management-token-that-is-long-enough';
    const server = createControlServer({
      projectPath: project,
      dataDirectory: join(directory, 'data'),
      adminToken: token,
    });
    await new Promise<void>((resolvePromise, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolvePromise);
    });
    try {
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('missing address');
      const url = `http://127.0.0.1:${String(address.port)}/api/project`;
      expect((await fetch(url)).status).toBe(401);
      const first = await fetch(url, {
        headers: { authorization: `Bearer ${token}` },
      });
      expect(first.status).toBe(200);
      const etag = first.headers.get('etag');
      expect(etag).toBeTruthy();
      const saved = await fetch(url, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'if-match': etag ?? '',
        },
        body: JSON.stringify({ content: content.replace('demo', 'demo2') }),
      });
      expect(saved.status).toBe(200);
      const stale = await fetch(url, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'if-match': etag ?? '',
        },
        body: JSON.stringify({ content }),
      });
      expect(stale.status).toBe(412);
      const createdToken = await fetch(
        `http://127.0.0.1:${String(address.port)}/api/tokens`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${token}` },
        },
      );
      expect(createdToken.status).toBe(201);
      const tokenPayload: unknown = await createdToken.json();
      if (
        !tokenPayload ||
        typeof tokenPayload !== 'object' ||
        !('path' in tokenPayload) ||
        typeof tokenPayload.path !== 'string'
      )
        throw new Error('invalid token response');
      expect(tokenPayload.path).toMatch(/^\/s\/[A-Za-z0-9_-]+$/u);
      expect(tokenPayload.path).not.toContain('demo2');
      const root = `http://127.0.0.1:${String(address.port)}`;
      const auth = { authorization: `Bearer ${token}` };
      const invalidSetting = await fetch(`${root}/api/workspace/transform`, {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'save-client-setting',
          content,
          key: 'dns',
          mode: 'override',
          value: { enable: 'private-value-must-not-be-echoed' },
        }),
      });
      expect(invalidSetting.status).toBe(400);
      const validation = await invalidSetting.text();
      expect(validation).toContain('settings.dns.enable');
      expect(validation).toContain('MIHOMO_SETTINGS_INVALID');
      expect(validation).not.toContain('private-value-must-not-be-echoed');
      const unexpected = await fetch(`${root}/api/workspace/transform`, {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'inspect-node-source',
          content: content.replace('nodes.txt', 'private-missing-path.txt'),
          sourceId: 'owned',
        }),
      });
      expect(unexpected.status).toBe(400);
      const unexpectedText = await unexpected.text();
      expect(unexpectedText).not.toContain('private-missing-path');
      expect(unexpectedText).not.toContain(directory);
      expect(unexpectedText).not.toContain('ENOENT');
      const records = await fetch(`${root}/api/tokens`, { headers: auth });
      const listed = (await records.json()) as { tokens: { id: string }[] };
      expect(listed.tokens).toHaveLength(1);
      expect(JSON.stringify(listed)).not.toContain('verifier');
      const revoked = await fetch(
        `${root}/api/tokens/${listed.tokens[0]!.id}`,
        { method: 'DELETE', headers: auth },
      );
      expect(revoked.status).toBe(200);
      const denied = await fetch(`${root}/api/compile`, {
        method: 'POST',
        headers: { ...auth, 'if-match': etag ?? '' },
        body: '{}',
      });
      expect(denied.status).toBe(412);
      for (let attempt = 0; attempt < 22; attempt++) await fetch(url);
      expect((await fetch(url)).status).toBe(429);
      // An attacker must not lock an administrator out through the shared gateway.
      expect((await fetch(url, { headers: auth })).status).toBe(200);
      const audit = await readFile(
        join(directory, 'data', 'audit.jsonl'),
        'utf8',
      );
      expect(audit).toContain('project.save');
      expect(audit).not.toContain(token);
    } finally {
      await new Promise<void>((resolvePromise) =>
        server.close(() => resolvePromise()),
      );
    }
  });
});
