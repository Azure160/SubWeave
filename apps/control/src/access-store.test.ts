import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AccessStore } from './access-store.js';

describe('management credentials', () => {
  it('stores hashes, expires sessions, prevents API login, revokes descendants and does not resurrect a revoked bootstrap', async () => {
    const root = await mkdtemp(join(tmpdir(), 'subweave-access-'));
    const path = join(root, 'state.sqlite');
    const bootstrap = 'bootstrap-random-fixture-32-bytes-long';
    let store = new AccessStore(path, bootstrap);
    try {
      const actor = store.authenticate(bootstrap)!;
      const session = store.login(bootstrap)!;
      expect(store.authenticate(session.session)?.sessionDigest).toBeTruthy();
      expect(store.login(session.session)).toBeUndefined();
      expect(
        store.authenticate(session.session, Date.parse(session.expiresAt)),
      ).toBeUndefined();
      const api = store.create(
        { name: '只读', kind: 'api', scopes: ['read'] },
        actor,
      );
      expect(store.login(api.secret)).toBeUndefined();
      expect(store.list().find((key) => key.id === api.id)?.scopes).toEqual([
        'read',
      ]);
      const limited = store.authenticate(api.secret)!;
      expect(() =>
        store.create(
          { name: '越权', kind: 'api', scopes: ['security'] },
          limited,
        ),
      ).toThrow('权限');
      expect(() => store.revoke(actor.keyId)).toThrow('最后一把');
      const replacement = store.create(
        { name: '新登录', kind: 'login' },
        actor,
      );
      store.revoke(actor.keyId);
      expect(store.authenticate(session.session)).toBeUndefined();
      expect(store.authenticate(bootstrap)).toBeUndefined();
      store.close();
      store = new AccessStore(path, bootstrap);
      expect(store.authenticate(bootstrap)).toBeUndefined();
      expect(store.authenticate(replacement.secret)?.kind).toBe('login');
      store.revoke(api.id);
      expect(store.authenticate(api.secret)).toBeUndefined();
      const another = store.login(replacement.secret)!;
      store.logout(store.authenticate(another.session)!);
      expect(store.authenticate(another.session)).toBeUndefined();
      store.close();
      const bytes = await readFile(path);
      expect(bytes.includes(Buffer.from(bootstrap))).toBe(false);
      expect(bytes.includes(Buffer.from(api.secret))).toBe(false);
      expect(bytes.includes(Buffer.from(session.session))).toBe(false);
    } finally {
      try {
        store.close();
      } catch {
        /* already closed */
      }
      await rm(root, { recursive: true });
    }
  });
});
