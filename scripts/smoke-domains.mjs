import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request as httpsRequest } from 'node:https';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import {
  createCommonConfiguration,
  importBaseConfiguration,
} from '../packages/project/dist/index.js';

// Always create isolated Docker volumes and a private test CA. Never accept a live URL.
const root = resolve(import.meta.dirname, '..');
const temporary = await mkdtemp(join(tmpdir(), 'subweave-domains-'));
const project = 'subweave-domains-' + randomBytes(6).toString('hex');
if (!/^subweave-domains-[0-9a-f]{12}$/u.test(project))
  throw new Error('invalid test project');
const admin = 'admin.example.test',
  share = 'share.example.test';
const socket = createServer();
await new Promise((done) => socket.listen(0, '127.0.0.1', done));
const port = socket.address().port;
await new Promise((done) => socket.close(done));
const caddyfile = join(temporary, 'Caddyfile');
const override = join(temporary, 'compose.test.yaml');
const caFile = join(temporary, 'ca.crt');
await writeFile(
  caddyfile,
  (await readFile(join(root, 'deploy/Caddyfile.split'), 'utf8')).replace(
    'skip_install_trust',
    'skip_install_trust\n\tlocal_certs',
  ),
);
await writeFile(
  override,
  `services:\n  subweave:\n    ports: !reset []\n  caddy:\n    ports: !override\n      - '127.0.0.1:${port}:443'\n`,
);
const environment = {
  ...process.env,
  SUBWEAVE_IMAGE: process.env.SUBWEAVE_DOMAINS_IMAGE || 'subweave:ci',
  SUBWEAVE_CADDYFILE: caddyfile,
  SUBWEAVE_DOMAIN: share,
  SUBWEAVE_ADMIN_DOMAIN: admin,
  SUBWEAVE_ALLOWED_ORIGINS: 'https://' + admin,
  SUBWEAVE_SUBSCRIPTION_ORIGIN: 'https://' + share,
  SUBWEAVE_ADMIN_TOKEN: '',
  SUBWEAVE_TOKEN_PEPPER: '',
  SUBWEAVE_REFRESH_INTERVAL_SECONDS: '0',
  SUBWEAVE_BACKUP_INTERVAL_SECONDS: '0',
};
const composeArgs = [
  'compose',
  '-p',
  project,
  '-f',
  join(root, 'compose.ghcr.yaml'),
  '-f',
  join(root, 'compose.https.yaml'),
  '-f',
  override,
];
const docker = (...args) =>
  execFileSync('docker', [...composeArgs, ...args], {
    cwd: root,
    env: environment,
    encoding: 'utf8',
    timeout: 60_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
let ca;
let token;
function request(
  host,
  path,
  { method = 'GET', body, authorized = false, headers = {} } = {},
) {
  return new Promise((done, reject) => {
    const req = httpsRequest(
      {
        hostname: '127.0.0.1',
        port,
        servername: host,
        ca,
        method,
        path,
        headers: {
          host,
          ...(authorized ? { authorization: 'Bearer ' + token } : {}),
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...headers,
        },
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () =>
          done({
            status: response.statusCode,
            headers: response.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          }),
        );
        response.on('error', reject);
      },
    );
    req.on('error', reject);
    req.setTimeout(10_000, () =>
      req.destroy(new Error('isolated TLS request timed out')),
    );
    req.end(body ? JSON.stringify(body) : undefined);
  });
}
try {
  docker('up', '-d', '--wait', '--wait-timeout', '45');
  for (let attempt = 0; ; attempt++) {
    try {
      docker(
        'exec',
        '-T',
        'caddy',
        'test',
        '-f',
        '/data/caddy/pki/authorities/local/root.crt',
      );
      break;
    } catch {
      if (attempt >= 14) throw new Error('isolated Caddy CA not ready');
      await delay(1000);
    }
  }
  docker('cp', 'caddy:/data/caddy/pki/authorities/local/root.crt', caFile);
  ca = await readFile(caFile);
  token = docker(
    'exec',
    '-T',
    'subweave',
    'node',
    'control/dist/all-main.js',
    'credentials',
  ).trim();
  assert.equal((await request(admin, '/admin/')).status, 200);
  assert.equal((await request(admin, '/api/project')).status, 401);
  assert.equal(
    (await request(admin, '/mcp', { method: 'POST', body: {} })).status,
    401,
  );
  assert.equal((await request(share, '/healthz')).status, 200);
  for (const method of ['GET', 'HEAD', 'POST']) {
    for (const path of [
      '/',
      '/admin/',
      '/api/project',
      '/api/console-state',
      '/api/auth/login',
      '/api/health',
      '/mcp',
      '/app.js',
      '/s/../api/project',
      '/%61pi/project',
      '/s/%2e%2e/api/project',
    ]) {
      assert.equal(
        (await request(share, path, { method, authorized: true })).status,
        404,
        `${method} share management route must be blocked`,
      );
    }
  }
  const { stringify } = createRequire(
    new URL('../packages/project/package.json', import.meta.url),
  )('yaml');
  const fixture =
    'proxies: [{name: fixture, type: ss, server: node.example.test, port: 443, cipher: aes-128-gcm, password: test-only}]\nproxy-groups: [{name: Main, type: select, proxies: [fixture]}]\nrules: ["MATCH,Main"]\n';
  const document = createCommonConfiguration(
    importBaseConfiguration(fixture).document,
  );
  const profile = document.profiles.find((item) => !item.common);
  profile.outputs = ['mihomo', 'uri'];
  const current = await request(admin, '/api/project', { authorized: true });
  const saved = await request(admin, '/api/project', {
    method: 'PUT',
    authorized: true,
    headers: { 'if-match': current.headers.etag },
    body: { content: stringify(document) },
  });
  assert.equal(saved.status, 200);
  const checked = await request(admin, '/api/preview', {
    method: 'POST',
    authorized: true,
    headers: { 'if-match': saved.headers.etag },
    body: { profileId: profile.id },
  });
  assert.equal(checked.status, 200);
  const confirmed = await request(admin, '/api/confirm', {
    method: 'POST',
    authorized: true,
    headers: { 'if-match': saved.headers.etag },
    body: { candidateId: JSON.parse(checked.text).id },
  });
  assert.equal(confirmed.status, 200);
  const published = JSON.parse(confirmed.text);
  assert.equal(published.url, 'https://' + share + published.path);
  for (const [format, url] of Object.entries(published.urls)) {
    const target = new URL(url);
    assert.equal(target.hostname, share);
    const downloaded = await request(share, target.pathname);
    assert.equal(downloaded.status, 200);
    assert.equal(
      downloaded.headers['content-disposition'],
      'attachment; filename="clash.yaml"',
    );
    assert.ok(
      format === 'uri'
        ? downloaded.text.startsWith('ss://')
        : downloaded.text.includes('proxies:'),
    );
    assert.equal((await request(admin, target.pathname)).status, 404);
    assert.equal(
      (await request(share, target.pathname, { method: 'HEAD' })).status,
      200,
    );
    assert.equal(
      (
        await request(share, target.pathname, {
          headers: { 'if-none-match': downloaded.headers.etag },
        })
      ).status,
      304,
    );
  }
  const listed = JSON.parse(
    (
      await request(admin, '/api/links?profileId=' + profile.id, {
        authorized: true,
      })
    ).text,
  );
  const link = listed.links.find((item) => item.path === published.path);
  assert.equal(link.url, published.url);
  const grant = await request(admin, '/api/access/keys', {
    method: 'POST',
    authorized: true,
    body: { name: 'isolated TLS MCP', kind: 'api', scopes: ['read'] },
  });
  assert.equal(grant.status, 201);
  const key = JSON.parse(grant.text).secret;
  const mcpHeaders = {
    authorization: 'Bearer ' + key,
    accept: 'application/json, text/event-stream',
    'mcp-protocol-version': '2025-11-25',
  };
  const initialized = await request(admin, '/mcp', {
    method: 'POST',
    headers: mcpHeaders,
    body: {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'isolated-domains', version: '1.0.0' },
      },
    },
  });
  assert.equal(initialized.status, 200);
  assert.equal(JSON.parse(initialized.text).result.serverInfo.name, 'SubWeave');
  const rpc = {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'subweave_api_request',
      arguments: { method: 'GET', path: '/api/links?profileId=' + profile.id },
    },
  };
  const managed = await request(admin, '/mcp', {
    method: 'POST',
    headers: mcpHeaders,
    body: rpc,
  });
  assert.equal(managed.status, 200);
  const envelope = JSON.parse(
    JSON.parse(managed.text).result.content.find((item) => item.type === 'text')
      .text,
  );
  assert.equal(envelope.status, 200);
  assert.equal(
    envelope.body.links.find((item) => item.id === link.id).url,
    published.url,
  );
  assert.equal(
    (
      await request(share, '/mcp', {
        method: 'POST',
        headers: mcpHeaders,
        body: rpc,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        admin,
        '/api/tokens/' + link.id + '?profileId=' + profile.id,
        { method: 'DELETE', authorized: true },
      )
    ).status,
    200,
  );
  assert.equal((await request(share, published.path)).status, 404);
  assert.equal(
    (await request(share, published.path, { method: 'HEAD' })).status,
    404,
  );
  console.log(
    '双域名隔离通过：独立 CA 的真实 TLS、分享域名拒绝管理路径及编码绕过、管理鉴权和 MCP、双格式分享链接、下载文件名、ETag 和撤销。',
  );
} finally {
  // Only this random, test-created Compose project is removed, never an existing installation.
  try {
    docker('down', '-v', '--remove-orphans');
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
