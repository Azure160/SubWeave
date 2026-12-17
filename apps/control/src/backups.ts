import {
  createBackupKey,
  createEncryptedBackup,
  readBackupKey,
} from '@subweave/cli/backup';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const BACKUP_NAME = /^backup-\d{13}-[a-f0-9-]{36}\.swbk$/u;

export async function backupList(dataDirectory: string) {
  const directory = join(resolve(dataDirectory), 'backups');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const entries = (await readdir(directory))
    .filter((name) => BACKUP_NAME.test(name))
    .sort()
    .reverse();
  return Promise.all(
    entries.map(async (name) => {
      const info = await stat(join(directory, name));
      return { name, bytes: info.size, createdAt: info.mtime.toISOString() };
    }),
  );
}

export function backupPath(dataDirectory: string, name: string): string {
  if (!BACKUP_NAME.test(name)) throw new Error('备份名称无效');
  return join(resolve(dataDirectory), 'backups', name);
}

export async function backupInstallation(
  configDirectory: string,
  dataDirectory: string,
  retention: number,
  adminToken?: string,
) {
  const directory = join(resolve(dataDirectory), 'backups');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const keyPath =
    process.env.SUBWEAVE_BACKUP_KEY_FILE ??
    join(resolve(dataDirectory), 'backup.key');
  if (!process.env.SUBWEAVE_BACKUP_KEY_FILE) {
    try {
      await createBackupKey(keyPath);
    } catch (error) {
      if (!(
        error instanceof Error &&
        'code' in error &&
        error.code === 'EEXIST'
      ))
        throw error;
    }
  }
  const name = `backup-${String(Date.now())}-${randomUUID()}.swbk`;
  const temporary = join(directory, `.${name}.tmp`);
  try {
    await createEncryptedBackup(
      {
        configDirectory,
        dataDirectory,
        key: await readBackupKey(keyPath),
        ...(adminToken ? { adminToken } : {}),
      },
      temporary,
    );
    await rename(temporary, join(directory, name));
  } finally {
    await rm(temporary, { force: true });
  }
  // 仅在新备份成功后清理本模块命名的旧备份，不触碰任意用户文件。
  for (const old of (await backupList(dataDirectory)).slice(retention))
    await rm(backupPath(dataDirectory, old.name));
  return name;
}
