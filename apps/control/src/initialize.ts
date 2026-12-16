import { randomBytes } from 'node:crypto';
import { chmod, mkdir, open, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const DEFAULT_PROJECT = `version: 1
publicationId: unpublished
defaultProfile: common
commonProfileId: common
sources:
  - { id: owned, name: 手动添加, priority: 100, type: inline, managed: personal, content: 'proxies: []' }
profiles:
  - id: common
    name: 通用配置
    common: true
    settings: { mixed-port: 7890, mode: rule, allow-lan: false, log-level: info }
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
  - { id: main, name: 节点选择, type: select, emptyFallback: REJECT }
trafficRules:
  - { id: final, matcher: MATCH, targetGroupId: main }
`;

async function createOnce(path: string, content: string): Promise<boolean> {
  try {
    const handle = await open(path, 'wx', 0o600);
    try {
      await handle.writeFile(content, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    return true;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST')
      return false;
    throw error;
  }
}

export interface LocalInstallation {
  readonly projectPath: string;
  readonly adminToken: string;
  readonly initialized: boolean;
}

export async function ensureLocalInstallation(
  configDirectory: string,
  dataDirectory: string,
): Promise<LocalInstallation> {
  const config = resolve(configDirectory);
  const data = resolve(dataDirectory);
  await Promise.all([
    mkdir(config, { recursive: true, mode: 0o700 }),
    mkdir(data, { recursive: true, mode: 0o700 }),
  ]);
  await Promise.all([
    chmod(config, 0o700).catch(() => undefined),
    chmod(data, 0o700).catch(() => undefined),
  ]);

  const projectPath = join(config, 'subweave.yaml');
  const projectCreated = await createOnce(projectPath, DEFAULT_PROJECT);
  await createOnce(
    join(config, 'nodes.txt'),
    '# 每行填写一个 SS、SSR、VMess、VLESS、Trojan、Hysteria2 等分享链接。\n',
  );

  const configured = process.env.SUBWEAVE_ADMIN_TOKEN;
  if (configured && Buffer.byteLength(configured, 'utf8') < 32)
    throw new Error('SUBWEAVE_ADMIN_TOKEN must contain at least 32 bytes');
  const tokenPath = join(data, 'admin.token');
  await createOnce(
    join(data, 'backup.key'),
    `${randomBytes(32).toString('base64url')}\n`,
  );
  if (configured) {
    await createOnce(tokenPath, `${configured}\n`);
    return { projectPath, adminToken: configured, initialized: projectCreated };
  }
  await createOnce(tokenPath, `${randomBytes(32).toString('base64url')}\n`);
  const adminToken = (await readFile(tokenPath, 'utf8')).trim();
  if (Buffer.byteLength(adminToken, 'utf8') < 32)
    throw new Error('stored admin token is invalid');
  return { projectPath, adminToken, initialized: projectCreated };
}
