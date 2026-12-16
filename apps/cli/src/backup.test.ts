import { createCipheriv, randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, expect, it } from 'vitest';

import {
  createEncryptedBackup,
  parseBackupKey,
  restoreEncryptedBackup,
} from './backup.js';
import {
  createLocalToken,
  openLocalRuntime,
  publishLocalProject,
  readLocalLinks,
} from './runtime.js';
import { createDistributionServer } from './server.js';
import { decodeSubscriptionPath } from '@subweave/release';

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});

it('backs up config, database, effective credentials and restores without overwriting', async () => {
  const root = await mkdtemp(join(tmpdir(), 'subweave-sealed-'));
  directories.push(root);
  const configDirectory = join(root, 'config'),
    dataDirectory = join(root, 'data');
  await mkdir(configDirectory);
  await writeFile(
    join(configDirectory, 'subweave.yaml'),
    `version: 1
publicationId: demo
defaultProfile: default
sources: [{id: owned, name: Owned, priority: 1, type: inline, content: 'ss://YWVzLTI1Ni1nY206c2VjcmV0@edge.example.com:443#Node'}]
profiles: [{id: default, name: Default, trafficRuleIds: {operation: replace, values: [final]}}]
policyGroups: []
trafficRules: [{id: final, matcher: MATCH, targetBuiltIn: DIRECT}]
`,
  );
  const publication = await publishLocalProject(
    join(configDirectory, 'subweave.yaml'),
    dataDirectory,
  );
  expect(publication.ok, JSON.stringify(publication.diagnostics)).toBe(true);
  const token = await createLocalToken('demo', dataDirectory);
  expect(token.ok).toBe(true);
  await writeFile(
    join(dataDirectory, 'admin.token'),
    'test-administrator-secret-abcdefghijklmnopqrstuvwxyz',
  );
  const key = randomBytes(32),
    file = join(root, 'archive.swbk');
  const management = new DatabaseSync(join(dataDirectory, 'subweave.sqlite'));
  management.exec(
    "CREATE TABLE management_sessions (digest TEXT PRIMARY KEY,key_id TEXT NOT NULL,expires_at INTEGER NOT NULL); INSERT INTO management_sessions VALUES ('fixture-hash','fixture-key',9999999999999);",
  );
  management.close();
  await createEncryptedBackup({ configDirectory, dataDirectory, key }, file);
  const encrypted = await readFile(file);
  expect(encrypted.toString()).not.toContain('edge.example.com');
  expect(encrypted.toString()).not.toContain('test-administrator');
  const restored = {
    configDirectory: join(root, 'restored-config'),
    dataDirectory: join(root, 'restored-data'),
    key,
  };
  await expect(
    restoreEncryptedBackup({ ...restored, key: randomBytes(32) }, file),
  ).rejects.toThrow('密钥错误');
  await restoreEncryptedBackup(restored, file);
  const restoredManagement = new DatabaseSync(
    join(restored.dataDirectory, 'subweave.sqlite'),
  );
  expect(
    restoredManagement
      .prepare('SELECT count(*) AS n FROM management_sessions')
      .get(),
  ).toMatchObject({ n: 0 });
  restoredManagement.close();
  const recoveredLinks = await readLocalLinks('demo', restored.dataDirectory);
  expect(recoveredLinks).toHaveLength(1);
  if (!token.ok) throw new Error('fixture token missing');
  expect(recoveredLinks[0]?.path).toMatch(/^\/s\/[A-Za-z0-9_-]+$/u);
  expect(
    await readFile(join(restored.configDirectory, 'subweave.yaml'), 'utf8'),
  ).toContain('edge.example.com');
  expect(
    await readFile(join(restored.dataDirectory, 'admin.token'), 'utf8'),
  ).toContain('test-administrator');
  const runtime = await openLocalRuntime(restored.dataDirectory);
  try {
    expect(
      decodeSubscriptionPath(
        recoveredLinks[0]?.path?.slice(3) ?? '',
        runtime.pepper,
      )?.token,
    ).toBe(token.value.token);
    expect(await runtime.database.listByPublication('demo')).toHaveLength(1);
  } finally {
    runtime.database.close();
    runtime.snapshots.close();
  }
  const server = await createDistributionServer(restored.dataDirectory);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('fixture invalid');
    const response = await fetch(
      `http://127.0.0.1:${String(address.port)}/s/demo/${token.value.token}?target=clash`,
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('MATCH,DIRECT');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await expect(restoreEncryptedBackup(restored, file)).rejects.toThrow(
    '新目录',
  );
  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] = (tampered[tampered.length - 1] ?? 0) ^ 1;
  await writeFile(join(root, 'bad.swbk'), tampered);
  await expect(
    restoreEncryptedBackup(
      {
        ...restored,
        configDirectory: join(root, 'new-c'),
        dataDirectory: join(root, 'new-d'),
      },
      join(root, 'bad.swbk'),
    ),
  ).rejects.toThrow('已损坏');
});

it('rejects invalid keys and overlapping directories', async () => {
  expect(() => parseBackupKey('password')).toThrow();
  const key = randomBytes(32);
  expect(parseBackupKey(key.toString('base64url'))).toEqual(key);
  await expect(
    createEncryptedBackup(
      { configDirectory: 'config', dataDirectory: 'config/data', key },
      'backup',
    ),
  ).rejects.toThrow('重叠');
});

it.each([
  '../escape',
  '/absolute',
  'a/../../escape',
  'C:/escape',
  'a\\escape',
  'NUL',
  'a:stream',
  'a\u0000b',
  'trailing.',
])('rejects authenticated archives with unsafe paths: %s', async (path) => {
  const root = await mkdtemp(join(tmpdir(), 'subweave-unsafe-'));
  directories.push(root);
  const key = randomBytes(32),
    iv = randomBytes(12),
    magic = Buffer.from('SUBWEAVE-BACKUP-1\n');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(magic);
  const content = Buffer.from(
    JSON.stringify({
      version: 1,
      files: [{ area: 'config', path, content: '' }],
    }),
  );
  const encrypted = Buffer.concat([cipher.update(content), cipher.final()]);
  const file = join(root, 'unsafe.swbk');
  await writeFile(
    file,
    Buffer.concat([magic, iv, cipher.getAuthTag(), encrypted]),
  );
  await expect(
    restoreEncryptedBackup(
      {
        configDirectory: join(root, 'new-config'),
        dataDirectory: join(root, 'new-data'),
        key,
      },
      file,
    ),
  ).rejects.toThrow('路径不安全');
});
