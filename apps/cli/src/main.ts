#!/usr/bin/env node
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { importBaseConfiguration } from '@subweave/project';
import { dirname, resolve } from 'node:path';

import { redactSecrets, type Diagnostic } from '@subweave/domain';
import { outputTargets } from '@subweave/application';

import {
  backupLocalRuntime,
  compileLocalProject,
  createLocalToken,
  exportLocalBundle,
  listLocalTokens,
  openLocalRuntime,
  publishLocalProject,
  revokeLocalToken,
} from './runtime.js';
import { createDistributionServer } from './server.js';
import {
  createBackupKey,
  createEncryptedBackup,
  readBackupKey,
  restoreEncryptedBackup,
} from './backup.js';

interface Arguments {
  readonly positional: readonly string[];
  readonly options: Readonly<Record<string, string | boolean>>;
}

const USAGE = `SubWeave

Usage:
  subweave import <clash.yaml> --output FILE [--name NAME]
  subweave compile <project.yaml> [--profile ID] [--target mihomo|uri] [--output FILE] [--data-dir DIR] [--force]
  subweave publish <project.yaml> [--profile ID] [--data-dir DIR]
  subweave token create <publication-id> [--data-dir DIR] [--expires ISO_DATE]
  subweave token list <publication-id> [--data-dir DIR]
  subweave token revoke <token> [--data-dir DIR]
  subweave bundle export <publication-id> --output FILE [--data-dir DIR] [--force]
  subweave bundle keygen --output FILE
  subweave backup create <directory> [--data-dir DIR]
  subweave backup keygen --output FILE
  subweave backup seal <file.swbk> --config-dir DIR --data-dir DIR --key-file FILE
  subweave backup restore <file.swbk> --config-dir NEW_DIR --data-dir NEW_DIR --key-file FILE
  subweave source status <source-id> [--data-dir DIR]
  subweave serve [--data-dir DIR] [--host ADDRESS] [--port NUMBER]

Subscription URL:
  /s/<publication-id>/<token>?target=clash
  /s/<publication-id>/<token>/mihomo.yaml
`;

function parseArguments(
  values: readonly string[],
  booleans: readonly string[] = [],
): Arguments {
  const booleanSet = new Set(booleans);
  const positional: string[] = [];
  const options: Record<string, string | boolean> = {};
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (!value) continue;
    if (!value.startsWith('--')) {
      positional.push(value);
      continue;
    }
    const name = value.slice(2);
    if (!name || name in options)
      throw new Error(`Invalid or duplicate option: ${value}`);
    if (booleanSet.has(name)) {
      options[name] = true;
      continue;
    }
    const next = values[index + 1];
    if (!next || next.startsWith('--'))
      throw new Error(`Missing value for ${value}`);
    options[name] = next;
    index += 1;
  }
  return { positional, options };
}

function option(
  args: Arguments,
  name: string,
  fallback?: string,
): string | undefined {
  const value = args.options[name];
  if (value === undefined) return fallback;
  if (typeof value !== 'string') throw new Error(`--${name} requires a value`);
  return value;
}

function rejectUnknown(args: Arguments, allowed: readonly string[]): void {
  const known = new Set(allowed);
  const unknown = Object.keys(args.options).filter((name) => !known.has(name));
  if (unknown.length) throw new Error(`Unknown option: --${unknown[0] ?? ''}`);
}

function reportDiagnostics(diagnostics: readonly Diagnostic[]): void {
  if (!diagnostics.length) return;
  process.stderr.write(
    `${JSON.stringify(redactSecrets(diagnostics), null, 2)}\n`,
  );
}

async function writeAtomic(
  path: string,
  content: string,
  force: boolean,
): Promise<void> {
  const target = resolve(path);
  await mkdir(dirname(target), { recursive: true });
  if (!force) {
    await writeFile(target, content, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    return;
  }
  const temporary = `${target}.${randomUUID()}.tmp`;
  await writeFile(temporary, content, {
    encoding: 'utf8',
    flag: 'wx',
    mode: 0o600,
  });
  try {
    await rename(temporary, target);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function compileCommand(values: readonly string[]): Promise<number> {
  const args = parseArguments(values, ['force']);
  rejectUnknown(args, ['profile', 'target', 'output', 'data-dir', 'force']);
  const project = args.positional[0];
  if (!project || args.positional.length !== 1)
    throw new Error('compile requires one project file');
  const result = await compileLocalProject(
    project,
    option(args, 'profile'),
    option(args, 'data-dir', '.subweave'),
  );
  reportDiagnostics(result.diagnostics);
  if (!result.ok) return 1;
  const plugin = outputTargets.resolve(
    option(args, 'target', 'mihomo') ?? 'mihomo',
  );
  if (!plugin) throw new Error('未知输出格式');
  const rendered = plugin.render(result.value.compiled.renderInput);
  reportDiagnostics(rendered.diagnostics);
  if (!rendered.ok) return 1;
  const profile = option(
    args,
    'profile',
    result.value.loaded.document.defaultProfile,
  );
  const output = option(
    args,
    'output',
    `dist/${profile ?? 'subscription'}.${rendered.value.extension}`,
  );
  await writeAtomic(
    output ?? 'dist/subscription.yaml',
    rendered.value.content,
    args.options.force === true,
  );
  process.stdout.write(`${resolve(output ?? 'dist/subscription.yaml')}\n`);
  return 0;
}

async function publishCommand(values: readonly string[]): Promise<number> {
  const args = parseArguments(values);
  rejectUnknown(args, ['profile', 'data-dir']);
  const project = args.positional[0];
  if (!project || args.positional.length !== 1)
    throw new Error('publish requires one project file');
  const result = await publishLocalProject(
    project,
    option(args, 'data-dir', '.subweave') ?? '.subweave',
    option(args, 'profile'),
  );
  reportDiagnostics(result.diagnostics);
  if (!result.ok) return 1;
  process.stdout.write(
    `release=${result.value.release.id} sequence=${String(result.value.pointer.sequence)}\n`,
  );
  return 0;
}

async function tokenCommand(values: readonly string[]): Promise<number> {
  const subcommand = values[0];
  if (!['create', 'list', 'revoke'].includes(subcommand ?? ''))
    throw new Error('token requires create, list, or revoke');
  const args = parseArguments(values.slice(1));
  rejectUnknown(args, ['data-dir', 'expires']);
  const subject = args.positional[0];
  if (!subject || args.positional.length !== 1)
    throw new Error(`token ${subcommand ?? ''} requires one argument`);
  const dataDirectory = option(args, 'data-dir', '.subweave') ?? '.subweave';
  if (subcommand === 'list') {
    if (args.options.expires)
      throw new Error('--expires is only valid for token create');
    const records = await listLocalTokens(subject, dataDirectory);
    process.stdout.write(`${JSON.stringify(records, null, 2)}\n`);
    return 0;
  }
  if (subcommand === 'revoke') {
    if (args.options.expires)
      throw new Error('--expires is only valid for token create');
    const revoked = await revokeLocalToken(subject, dataDirectory);
    if (!revoked) {
      process.stderr.write('Token was not found.\n');
      return 1;
    }
    process.stdout.write('revoked\n');
    return 0;
  }
  const result = await createLocalToken(
    subject,
    dataDirectory,
    option(args, 'expires'),
  );
  reportDiagnostics(result.diagnostics);
  if (!result.ok) return 1;
  process.stderr.write(
    'Store this token securely; it cannot be recovered later.\n',
  );
  process.stdout.write(`${result.value.token}\n`);
  return 0;
}

async function sourceCommand(values: readonly string[]): Promise<number> {
  if (values[0] !== 'status')
    throw new Error('source requires the status subcommand');
  const args = parseArguments(values.slice(1));
  rejectUnknown(args, ['data-dir']);
  const sourceId = args.positional[0];
  if (!sourceId || args.positional.length !== 1)
    throw new Error('source status requires one source ID');
  const runtime = await openLocalRuntime(
    option(args, 'data-dir', '.subweave') ?? '.subweave',
  );
  try {
    const snapshot = await runtime.snapshots.getLatest(sourceId);
    if (!snapshot) {
      process.stderr.write(
        `No successful snapshot exists for source ${sourceId}.\n`,
      );
      return 1;
    }
    process.stdout.write(
      `${JSON.stringify(
        {
          sourceId: snapshot.sourceId,
          snapshotId: snapshot.id,
          fetchedAt: snapshot.fetchedAt,
          contentHash: snapshot.contentHash,
          usage: snapshot.usage ?? null,
        },
        null,
        2,
      )}\n`,
    );
    return 0;
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

async function bundleCommand(values: readonly string[]): Promise<number> {
  if (values[0] === 'keygen') {
    const args = parseArguments(values.slice(1));
    rejectUnknown(args, ['output']);
    const output = option(args, 'output');
    if (!output || args.positional.length)
      throw new Error('bundle keygen requires --output FILE');
    const keys = generateKeyPairSync('ed25519');
    const privateKey = keys.privateKey
      .export({ format: 'der', type: 'pkcs8' })
      .toString('base64url');
    const publicKey = keys.publicKey
      .export({ format: 'der', type: 'spki' })
      .toString('base64url');
    await writeAtomic(
      output,
      `SUBWEAVE_BUNDLE_PRIVATE_KEY=${privateKey}\nSUBWEAVE_BUNDLE_PUBLIC_KEY=${publicKey}\n`,
      false,
    );
    process.stdout.write(`已创建签名密钥文件：${resolve(output)}\n`);
    return 0;
  }
  if (values[0] !== 'export')
    throw new Error('bundle requires keygen or export');
  const args = parseArguments(values.slice(1), ['force']);
  rejectUnknown(args, ['data-dir', 'output', 'force']);
  const publicationId = args.positional[0];
  const output = option(args, 'output');
  if (!publicationId || args.positional.length !== 1 || !output)
    throw new Error('bundle export requires a publication ID and --output');
  const encodedKey = process.env.SUBWEAVE_BUNDLE_PRIVATE_KEY;
  if (!encodedKey) throw new Error('SUBWEAVE_BUNDLE_PRIVATE_KEY is required');
  const privateKey = Buffer.from(encodedKey, 'base64url');
  const content = await exportLocalBundle(
    publicationId,
    option(args, 'data-dir', '.subweave') ?? '.subweave',
    privateKey,
  );
  await writeAtomic(output, content, args.options.force === true);
  process.stdout.write(`${resolve(output)}\n`);
  return 0;
}

async function serveCommand(values: readonly string[]): Promise<number> {
  const args = parseArguments(values);
  rejectUnknown(args, ['data-dir', 'host', 'port']);
  if (args.positional.length)
    throw new Error('serve does not accept positional arguments');
  const host = option(args, 'host', '127.0.0.1') ?? '127.0.0.1';
  const portValue = option(args, 'port', '8787') ?? '8787';
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 1 || port > 65_535)
    throw new Error('port must be between 1 and 65535');
  const server = await createDistributionServer(
    option(args, 'data-dir', '.subweave') ?? '.subweave',
  );
  await new Promise<void>((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      process.stdout.write(
        `SubWeave subscription service listening on http://${host}:${String(port)}\n`,
      );
    });
    const stop = (): void => {
      server.close(() => resolvePromise());
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
  return 0;
}

async function backupCommand(values: readonly string[]): Promise<number> {
  if (['keygen', 'seal', 'restore'].includes(values[0] ?? '')) {
    const args = parseArguments(values.slice(1));
    rejectUnknown(args, ['output', 'config-dir', 'data-dir', 'key-file']);
    if (values[0] === 'keygen') {
      const output = option(args, 'output');
      if (!output || args.positional.length)
        throw new Error('backup keygen 需要 --output FILE');
      await createBackupKey(output);
      process.stdout.write(
        '备份密钥已生成，请单独安全保存，不能随备份一起公开。\n',
      );
      return 0;
    }
    const file = args.positional[0];
    const configDirectory = option(args, 'config-dir');
    const dataDirectory = option(args, 'data-dir');
    const keyFile = option(args, 'key-file');
    if (
      !file ||
      args.positional.length !== 1 ||
      !configDirectory ||
      !dataDirectory ||
      !keyFile
    )
      throw new Error('需要备份文件、--config-dir、--data-dir 和 --key-file');
    const options = {
      configDirectory,
      dataDirectory,
      key: await readBackupKey(keyFile),
    };
    if (values[0] === 'restore') await restoreEncryptedBackup(options, file);
    else await createEncryptedBackup(options, file);
    process.stdout.write(
      values[0] === 'restore'
        ? '恢复完成，请核对环境变量覆盖项后启动服务。\n'
        : '加密备份完成。\n',
    );
    return 0;
  }
  if (values[0] !== 'create')
    throw new Error('backup requires the create subcommand');
  const args = parseArguments(values.slice(1));
  rejectUnknown(args, ['data-dir']);
  const output = args.positional[0];
  if (!output || args.positional.length !== 1)
    throw new Error('backup create requires one new output directory');
  await backupLocalRuntime(
    option(args, 'data-dir', '.subweave') ?? '.subweave',
    output,
  );
  process.stdout.write(`${resolve(output)}\n`);
  return 0;
}

async function main(): Promise<number> {
  const [command, ...values] = process.argv.slice(2);
  if (!command || command === 'help' || command === '--help') {
    process.stdout.write(USAGE);
    return 0;
  }
  if (command === 'compile') return compileCommand(values);
  if (command === 'import') {
    const args = parseArguments(values);
    rejectUnknown(args, ['output', 'name']);
    const file = args.positional[0],
      output = option(args, 'output');
    if (!file || args.positional.length !== 1 || !output)
      throw new Error('需要原始配置和 --output 新项目路径');
    const result = importBaseConfiguration(
      await readFile(file, 'utf8'),
      option(args, 'name', '我的基础配置'),
    );
    await writeAtomic(output, result.content, false);
    process.stdout.write(
      `导入成功：${String(result.report.nodes)} 个节点、${String(result.report.groups)} 个策略组、${String(result.report.rules)} 条规则。\n${resolve(output)}\n`,
    );
    return 0;
  }
  if (command === 'publish') return publishCommand(values);
  if (command === 'token') return tokenCommand(values);
  if (command === 'bundle') return bundleCommand(values);
  if (command === 'backup') return backupCommand(values);
  if (command === 'source') return sourceCommand(values);
  if (command === 'serve') return serveCommand(values);
  throw new Error(`Unknown command: ${command}`);
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    process.stderr.write(
      `Error: ${error instanceof Error ? error.message : 'unknown error'}\n`,
    );
    process.exitCode = 1;
  });
