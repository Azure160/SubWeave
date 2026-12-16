#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createUnifiedServer } from './all.js';
import { ensureLocalInstallation } from './initialize.js';
import { AccessStore } from './access-store.js';

function argument(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}

async function main(): Promise<void> {
  const configDirectory = argument('config-dir', '/config');
  const dataDirectory = argument('data-dir', '/data');
  const installation = await ensureLocalInstallation(
    configDirectory,
    dataDirectory,
  );
  if (process.argv[2] === 'credentials') {
    process.stdout.write(`${installation.adminToken}\n`);
    return;
  }
  if (process.argv[2] === 'recover-login') {
    const store = new AccessStore(
      join(dataDirectory, 'subweave.sqlite'),
      installation.adminToken,
    );
    try {
      process.stdout.write(store.recover().secret + '\n');
    } finally {
      store.close();
    }
    return;
  }
  if (process.argv[2] === 'backup-key') {
    process.stdout.write(
      await readFile(
        process.env.SUBWEAVE_BACKUP_KEY_FILE ??
          join(dataDirectory, 'backup.key'),
        'utf8',
      ),
    );
    return;
  }
  if (process.argv[2] === 'initialize') {
    process.stdout.write('SubWeave 配置与数据目录已初始化。\n');
    return;
  }
  const host = argument('host', '127.0.0.1');
  const port = Number(argument('port', '8787'));
  if (!Number.isInteger(port) || port < 1 || port > 65_535)
    throw new Error('port must be between 1 and 65535');
  const server = await createUnifiedServer({
    configDirectory,
    dataDirectory,
    adminToken: installation.adminToken,
  });
  server.listen(port, host, () => {
    process.stdout.write(
      `SubWeave 已启动：http://${host}:${String(port)}/admin/\n` +
        '查看管理令牌：docker compose exec subweave node control/dist/all-main.js credentials\n',
    );
  });
  const stop = (): void => {
    server.close();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

main().catch((error: unknown) => {
  process.stderr.write(
    `Error: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
