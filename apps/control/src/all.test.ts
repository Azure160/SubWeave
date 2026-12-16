import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { createUnifiedServer } from './all.js';
import { ensureLocalInstallation } from './initialize.js';

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true })),
  );
});

describe('unified local server', () => {
  it('initializes persistent state and routes control and distribution paths', async () => {
    const root = await mkdtemp(join(tmpdir(), 'subweave-all-'));
    directories.push(root);
    const configDirectory = join(root, 'config');
    const dataDirectory = join(root, 'data');
    const first = await ensureLocalInstallation(configDirectory, dataDirectory);
    const second = await ensureLocalInstallation(
      configDirectory,
      dataDirectory,
    );
    expect(first.initialized).toBe(true);
    expect(second.initialized).toBe(false);
    expect(second.adminToken).toBe(first.adminToken);

    const server = await createUnifiedServer({
      configDirectory,
      dataDirectory,
      adminToken: first.adminToken,
    });
    await new Promise<void>((resolvePromise, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolvePromise);
    });
    try {
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('missing address');
      const origin = `http://127.0.0.1:${String(address.port)}`;
      const rootResponse = await fetch(origin, { redirect: 'manual' });
      expect(rootResponse.status).toBe(302);
      expect(rootResponse.headers.get('location')).toBe('/admin/');
      expect((await fetch(`${origin}/admin/`)).status).toBe(200);
      for (const asset of [
        'app.js',
        'workspace.js',
        'nodes.js',
        'sources.js',
        'forms.js',
      ]) {
        const response = await fetch(`${origin}/${asset}`);
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('javascript');
      }
      expect((await fetch(`${origin}/api/health`)).status).toBe(200);
      expect((await fetch(`${origin}/healthz`)).status).toBe(200);
      expect((await fetch(`${origin}/api/project`)).status).toBe(401);
      expect(
        (
          await fetch(`${origin}/api/project`, {
            headers: { authorization: `Bearer ${first.adminToken}` },
          })
        ).status,
      ).toBe(200);
    } finally {
      await new Promise<void>((resolvePromise) =>
        server.close(() => resolvePromise()),
      );
    }
  });
});
