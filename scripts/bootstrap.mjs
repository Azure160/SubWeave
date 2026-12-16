import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { access, mkdir, writeFile } from 'node:fs/promises';

const bundleKeys = generateKeyPairSync('ed25519');
const bundlePrivateKey = bundleKeys.privateKey
  .export({ format: 'der', type: 'pkcs8' })
  .toString('base64url');
const bundlePublicKey = bundleKeys.publicKey
  .export({ format: 'der', type: 'spki' })
  .toString('base64url');

const env = `SUBWEAVE_ADMIN_TOKEN=${randomBytes(32).toString('base64url')}
SUBWEAVE_TOKEN_PEPPER=${randomBytes(32).toString('base64url')}
SUBWEAVE_ALLOWED_ORIGINS=
SUBWEAVE_BUNDLE_PRIVATE_KEY=${bundlePrivateKey}
SUBWEAVE_BUNDLE_PUBLIC_KEY=${bundlePublicKey}
SUBWEAVE_CONTROL_BIND=127.0.0.1
SUBWEAVE_CONTROL_PORT=8788
SUBWEAVE_SUBSCRIPTION_BIND=127.0.0.1
SUBWEAVE_SUBSCRIPTION_PORT=8787
SUBWEAVE_UID=${process.getuid?.() ?? 1000}
SUBWEAVE_GID=${process.getgid?.() ?? 1000}
`;

const project = `version: 1
publicationId: personal
defaultProfile: default
sources:
  - { id: owned, name: Owned, priority: 100, type: file, file: nodes.txt }
profiles:
  - id: default
    name: Default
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
  - { id: main, name: Main, type: select, emptyFallback: DIRECT }
trafficRules:
  - { id: final, matcher: MATCH, targetGroupId: main }
`;

await mkdir('config', { recursive: true, mode: 0o700 });
await mkdir('data', { recursive: true, mode: 0o700 });

const outputs = ['.env', 'config/subweave.yaml', 'config/nodes.txt'];
for (const output of outputs) {
  try {
    await access(output);
    throw new Error(`Bootstrap refused to overwrite ${output}.`);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      continue;
    throw error;
  }
}

await Promise.all([
  writeFile('.env', env, { encoding: 'utf8', flag: 'wx', mode: 0o600 }),
  writeFile('config/subweave.yaml', project, {
    encoding: 'utf8',
    flag: 'wx',
    mode: 0o600,
  }),
  writeFile('config/nodes.txt', '# Add one share URI per line.\n', {
    encoding: 'utf8',
    flag: 'wx',
    mode: 0o600,
  }),
]);

process.stdout.write(
  'Created .env, config/subweave.yaml, config/nodes.txt, and data/.\n',
);
