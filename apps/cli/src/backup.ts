import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { projectDocumentSchema } from '@subweave/project';
import { parse } from 'yaml';

import { backupLocalRuntime } from './runtime.js';

const MAGIC = Buffer.from('SUBWEAVE-BACKUP-1\n');
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 96 * 1024 * 1024;
const MAX_FILES = 10_000;
// eslint-disable-next-line no-control-regex -- 拒绝归档路径中的 ASCII 控制字符。
const UNSAFE_PATH = /[\\:\x00-\x1f]/u;
interface Entry {
  area: 'config' | 'data';
  path: string;
  content: string;
}
interface Archive {
  version: 1;
  createdAt: string;
  files: Entry[];
}
export interface BackupOptions {
  configDirectory: string;
  dataDirectory: string;
  key: Uint8Array;
  adminToken?: string;
}

export function parseBackupKey(value: string): Buffer {
  const key = value.trim();
  if (!/^[A-Za-z0-9_-]{43}$/u.test(key))
    throw new Error('备份密钥必须是 32 字节 Base64URL 随机值');
  const bytes = Buffer.from(key, 'base64url');
  if (bytes.byteLength !== 32 || bytes.toString('base64url') !== key)
    throw new Error('备份密钥格式无效');
  return bytes;
}

export async function createBackupKey(path: string): Promise<void> {
  await writeFile(path, `${randomBytes(32).toString('base64url')}\n`, {
    flag: 'wx',
    mode: 0o600,
  });
}

function within(root: string, candidate: string): boolean {
  const path = relative(root, candidate);
  return (
    path === '' ||
    (!isAbsolute(path) &&
      path !== '..' &&
      !path.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`))
  );
}

function roots(options: BackupOptions): { config: string; data: string } {
  const config = resolve(options.configDirectory);
  const data = resolve(options.dataDirectory);
  if (within(config, data) || within(data, config))
    throw new Error('配置与数据目录不能重叠');
  if (options.key.byteLength !== 32) throw new Error('备份密钥长度无效');
  return { config, data };
}

async function boundedRead(path: string, limit = MAX_BYTES): Promise<Buffer> {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit)
      throw new Error('备份文件不是普通文件或超过大小限制');
    const chunks: Buffer[] = [];
    let total = 0;
    for (;;) {
      const buffer = Buffer.alloc(Math.min(65536, limit - total + 1));
      const { bytesRead } = await handle.read(buffer);
      if (!bytesRead) break;
      total += bytesRead;
      if (total > limit) throw new Error('备份文件超过大小限制');
      chunks.push(buffer.subarray(0, bytesRead));
    }
    return Buffer.concat(chunks);
  } finally {
    await handle.close();
  }
}

/** 调用方需阻止同时修改配置/授权；CLI 应停机执行，控制面通过统一队列执行。 */
export async function createEncryptedBackup(
  options: BackupOptions,
  output: string,
): Promise<void> {
  const { config, data } = roots(options);
  const target = resolve(output);
  if (within(config, target)) throw new Error('备份不能写入配置目录');
  const temporary = await mkdtemp(join(tmpdir(), 'subweave-backup-'));
  const files: Entry[] = [];
  let total = 0;
  const add = (area: Entry['area'], path: string, content: Buffer) => {
    total += content.byteLength;
    if (total > MAX_BYTES || files.length >= MAX_FILES)
      throw new Error('备份超过 64 MiB / 10000 文件限制');
    files.push({ area, path, content: content.toString('base64') });
  };
  const collect = async (
    area: Entry['area'],
    root: string,
    prefix = '',
    depth = 0,
  ): Promise<void> => {
    if (depth > 16) throw new Error('备份目录嵌套过深');
    for (const entry of await readdir(join(root, prefix), {
      withFileTypes: true,
    })) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) throw new Error('备份拒绝符号链接');
      if (entry.isDirectory()) await collect(area, root, path, depth + 1);
      else if (entry.isFile())
        add(area, path, await boundedRead(join(root, path), MAX_BYTES - total));
      else throw new Error('备份拒绝特殊文件');
    }
  };
  try {
    await collect('config', config);
    // SQLite 原生在线备份，不复制正在写入的数据库文件/WAL。
    const snapshot = join(temporary, 'snapshot');
    await backupLocalRuntime(data, snapshot);
    await collect('data', snapshot);
    for (const name of ['admin.token']) {
      try {
        add('data', name, await boundedRead(join(data, name)));
      } catch (error) {
        if (
          !(
            error instanceof Error &&
            'code' in error &&
            error.code === 'ENOENT'
          )
        )
          throw error;
      }
    }
    // 环境变量覆盖的密钥也要纳入恢复，而不是备份过时的文件值。
    for (const [name, value] of [
      ['admin.token', options.adminToken ?? process.env.SUBWEAVE_ADMIN_TOKEN],
      ['token.pepper', process.env.SUBWEAVE_TOKEN_PEPPER],
    ] as const) {
      if (!value) continue;
      const content =
        name === 'token.pepper'
          ? Buffer.from(value, 'base64url')
          : Buffer.from(`${value}\n`);
      const existing = files.find(
        (entry) => entry.area === 'data' && entry.path === name,
      );
      if (existing) existing.content = content.toString('base64');
      else add('data', name, content);
    }
    if (
      !files.some(
        (entry) => entry.area === 'config' && entry.path === 'subweave.yaml',
      )
    )
      throw new Error('缺少项目配置');
    const archive: Archive = {
      version: 1,
      createdAt: new Date().toISOString(),
      files,
    };
    const plain = Buffer.from(JSON.stringify(archive));
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', options.key, iv);
    cipher.setAAD(MAGIC);
    const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(
      target,
      Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]),
      { flag: 'wx', mode: 0o600 },
    );
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

function validateArchive(raw: unknown): Archive {
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('version' in raw) ||
    raw.version !== 1 ||
    !('files' in raw) ||
    !Array.isArray(raw.files) ||
    raw.files.length > MAX_FILES
  )
    throw new Error('备份格式无效');
  const seen = new Set<string>();
  let total = 0;
  for (const item of raw.files as unknown[]) {
    if (
      !item ||
      typeof item !== 'object' ||
      !('area' in item) ||
      !['config', 'data'].includes(String(item.area)) ||
      !('path' in item) ||
      typeof item.path !== 'string' ||
      !('content' in item) ||
      typeof item.content !== 'string'
    )
      throw new Error('备份条目无效');
    // 跨平台拒绝路径穿越、盘符、Windows ADS、设备名和大小写重复。
    const parts = item.path.split('/');
    if (
      parts.length > 17 ||
      parts.some(
        (part) =>
          !part ||
          part === '.' ||
          part === '..' ||
          UNSAFE_PATH.test(part) ||
          /[. ]$/u.test(part) ||
          /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part),
      )
    )
      throw new Error('备份路径不安全');
    const id = `${String(item.area)}/${item.path}`.toLowerCase();
    if (seen.has(id)) throw new Error('备份包含重复路径');
    seen.add(id);
    const bytes = Buffer.from(item.content, 'base64');
    if (bytes.toString('base64') !== item.content)
      throw new Error('备份编码无效');
    total += bytes.byteLength;
    if (total > MAX_BYTES) throw new Error('备份超出大小限制');
  }
  if (
    !seen.has('config/subweave.yaml') ||
    !seen.has('data/subweave.sqlite') ||
    !seen.has('data/token.pepper')
  )
    throw new Error('备份缺少必要文件');
  return raw as Archive;
}

export async function restoreEncryptedBackup(
  options: BackupOptions,
  input: string,
): Promise<void> {
  const { config, data } = roots(options);
  // 不覆盖现有目录，连空目录也拒绝，避免误指向生产目录。
  for (const path of [config, data]) {
    try {
      await lstat(path);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        continue;
      throw error;
    }
    throw new Error('恢复目标必须是不存在的新目录');
  }
  const encrypted = await boundedRead(input, MAX_ARCHIVE_BYTES);
  if (!encrypted.subarray(0, MAGIC.length).equals(MAGIC))
    throw new Error('不是 SubWeave 加密备份');
  let plain: Buffer;
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      options.key,
      encrypted.subarray(MAGIC.length, MAGIC.length + 12),
    );
    decipher.setAAD(MAGIC);
    decipher.setAuthTag(
      encrypted.subarray(MAGIC.length + 12, MAGIC.length + 28),
    );
    plain = Buffer.concat([
      decipher.update(encrypted.subarray(MAGIC.length + 28)),
      decipher.final(),
    ]);
  } catch {
    throw new Error('备份密钥错误或备份已损坏');
  }
  const archive = validateArchive(
    JSON.parse(plain.toString('utf8')) as unknown,
  );
  const project = archive.files.find(
    (entry) => entry.area === 'config' && entry.path === 'subweave.yaml',
  );
  projectDocumentSchema.parse(
    parse(Buffer.from(project?.content ?? '', 'base64').toString('utf8')),
  );
  const staged: { destination: string; temporary: string }[] = [];
  try {
    for (const [area, destination] of [
      ['config', config],
      ['data', data],
    ] as const) {
      await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
      const temporary = await mkdtemp(
        join(dirname(destination), '.subweave-restore-'),
      );
      staged.push({ destination, temporary });
      for (const entry of archive.files.filter(
        (entry) => entry.area === area,
      )) {
        const path = join(temporary, entry.path);
        await mkdir(dirname(path), { recursive: true, mode: 0o700 });
        await writeFile(path, Buffer.from(entry.content, 'base64'), {
          flag: 'wx',
          mode: 0o600,
        });
      }
      if (area === 'data') {
        // Restoring credentials must not resurrect previously active browser
        // sessions, even if a backup was created less than one hour ago.
        const database = new DatabaseSync(join(temporary, 'subweave.sqlite'));
        try {
          if (
            database
              .prepare(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='management_sessions'",
              )
              .get()
          )
            database.exec('DELETE FROM management_sessions');
        } finally {
          database.close();
        }
        await writeFile(
          join(temporary, 'backup.key'),
          `${Buffer.from(options.key).toString('base64url')}\n`,
          { flag: 'wx', mode: 0o600 },
        );
      }
    }
    for (const entry of staged)
      await rename(entry.temporary, entry.destination);
  } finally {
    for (const entry of staged)
      await rm(entry.temporary, { recursive: true, force: true });
  }
}

export async function readBackupKey(path: string): Promise<Buffer> {
  return parseBackupKey((await boundedRead(path, 1024)).toString('utf8'));
}
