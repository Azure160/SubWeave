// 在 CI 临时容器内运行；只恢复到新的 /tmp 目录，不修改原实例。
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';

const { restoreEncryptedBackup, readBackupKey } =
  await import('/app/cli/dist/backup.js');
const { openLocalRuntime, createLocalToken } =
  await import('/app/cli/dist/runtime.js');
const { createDistributionServer } = await import('/app/cli/dist/server.js');

const names = (await readdir('/data/backups'))
  .filter((name) => /^backup-.*\.swbk$/u.test(name))
  .sort();
assert.ok(names.length);
await restoreEncryptedBackup(
  {
    configDirectory: '/tmp/restored-config',
    dataDirectory: '/tmp/restored-data',
    key: await readBackupKey('/data/backup.key'),
  },
  `/data/backups/${names.at(-1)}`,
);
const original = await openLocalRuntime('/data'),
  restored = await openLocalRuntime('/tmp/restored-data');
try {
  assert.deepEqual(restored.pepper, original.pepper);
  assert.deepEqual(
    await restored.database.getPointer('personal'),
    await original.database.getPointer('personal'),
  );
  assert.deepEqual(
    await restored.database.listByPublication('personal'),
    await original.database.listByPublication('personal'),
  );
} finally {
  original.database.close();
  original.snapshots.close();
  restored.database.close();
  restored.snapshots.close();
}
const token = await createLocalToken('personal', '/tmp/restored-data');
assert.ok(token.ok);
const server = await createDistributionServer('/tmp/restored-data');
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
try {
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const response = await fetch(
    `http://127.0.0.1:${address.port}/s/personal/${token.value.token}?target=mihomo`,
  );
  assert.equal(response.status, 200);
  assert.ok((await response.text()).includes('ci.example.com'));
} finally {
  await new Promise((resolve) => server.close(resolve));
}
console.log('通过：容器中完整恢复、授权状态一致、恢复后的真实订阅读取');
