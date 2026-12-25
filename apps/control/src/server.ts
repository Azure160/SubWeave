import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { isIP } from 'node:net';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

import {
  compileLocalProject,
  changeLocalPublication,
  createLocalToken,
  listLocalTokens,
  readLocalLinks,
  openLocalRuntime,
  publishLocalProject,
  refreshApprovedProjects,
  followLocalNodeEdit,
} from '@subweave/cli/runtime';
import { redactSecrets } from '@subweave/domain';
import {
  profilePublicationId,
  MAX_PROJECT_BYTES,
  projectDocumentSchema,
  projectJsonSchema,
  nodeCatalog,
  readProjectNodeSource,
  readTemplateData,
  resolveCompositionProfile,
} from '@subweave/project';
import { parse } from 'yaml';

import { editProject } from './project-edit.js';
import { editWorkspace } from './workspace-edit.js';
import { auditRoute } from './route-audit.js';
import { editComposition } from './composition-edit.js';
import { subscriptionDiff } from './subscription-diff.js';
import { InputValidationError, UserActionError } from './input-error.js';
import { APP_CSS } from './ui.js';
import {
  COMPOSER_HTML,
  COMPOSER_CSS,
  COMPOSER_LAYOUT_CSS,
  COMPOSER_JS,
} from './composer-ui.js';
import { createTask, parseSchedule, taskInterval } from './tasks.js';
import { backupInstallation, backupList, backupPath } from './backups.js';
import { FORMS_JS } from './forms.js';
import { WORKSPACE_JS, WORKSPACE_CSS } from './workspace-ui.js';
import { NODES_JS, CONSOLE_CSS, DUPLICATE_NODE_CSS } from './node-ui.js';
import { SOURCES_JS } from './source-ui.js';
import { outputTargets } from '@subweave/application';
import {
  prepareProjectSave,
  readProjectState as projectState,
} from './project-save.js';
import { closeWithDrain } from './close-with-drain.js';
import { uniqueDiagnostics } from './diagnostics.js';
import { AccessStore, requiredScope } from './access-store.js';
import { API_CATALOG, serveMcp } from './remote-api.js';
import { MODERN_LAYOUT_CSS } from './layout.js';
import {
  publicationIds,
  readPublicationsState,
  readSourcesState,
} from './console-sources.js';
import {
  editorDocument,
  createCommittedProjectReader,
  createConsoleCache,
  readConsoleState,
} from './console-state.js';
import {
  subscriptionAddresses,
  subscriptionOrigin,
} from './subscription-address.js';

// Leave room for JSON escaping; the decoded project/template has its own limit.
const MAX_REQUEST_BYTES = 2 * MAX_PROJECT_BYTES + 64 * 1024;
const AUTH_WINDOW_MS = 60_000;
const AUTH_FAILURE_LIMIT = 20;

class RequestBodyTooLargeError extends Error {}
class ProjectConflictError extends Error {}
class PartialDeleteError extends UserActionError {
  constructor() {
    super(
      '订阅的线上记录和链接已删除，但文件或草稿删除未完成。请检查目录权限并重新加载后重试删除。',
    );
  }
}

interface FailureWindow {
  count: number;
  resetAt: number;
}

export interface ControlServerOptions {
  readonly projectPath: string;
  readonly dataDirectory: string;
  readonly adminToken: string;
  readonly refreshIntervalSeconds?: number;
  readonly backupIntervalSeconds?: number;
  readonly prepareDraft?: typeof prepareProjectSave;
  readonly allowedOrigins?: readonly string[];
  readonly subscriptionOrigin?: string;
}

// Only public, compile-time UI assets. Never route private API data through here.
function asset(content: string) {
  const identity = Buffer.from(content);
  return {
    identity,
    gzip: gzipSync(identity),
    br: brotliCompressSync(identity, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
    }),
  };
}
const assets = new Map([
  [
    '/app.css',
    asset(
      APP_CSS +
        WORKSPACE_CSS +
        CONSOLE_CSS +
        DUPLICATE_NODE_CSS +
        COMPOSER_CSS +
        COMPOSER_LAYOUT_CSS +
        MODERN_LAYOUT_CSS +
        '[data-source-cards]>details{padding:10px 0;border-bottom:1px solid #edf0f5}' +
        '\n.schema-field details{margin:8px 0;padding:8px 12px;border:1px solid #e2e7ef;border-radius:8px}.schema-field input:not([type=checkbox]),.schema-field textarea{width:100%;margin:6px 0}.schema-field fieldset{border:1px solid #dce3ee;margin:8px 0;border-radius:8px}#structured-editor>select{margin:0 10px 10px 0}#structured-editor>button{margin:10px 10px 0 0}',
    ),
  ],
  ['/app.js', asset(COMPOSER_JS)],
  ['/forms.js', asset(FORMS_JS)],
  ['/workspace.js', asset(WORKSPACE_JS)],
  ['/nodes.js', asset(NODES_JS)],
  ['/sources.js', asset(SOURCES_JS)],
]);
export const editorAssets = new Set([
  '/names.js',
  '/rules.js',
  '/rule-import.js',
  '/code-editor.js',
  '/editors.css',
]);
function serveAsset(
  path: string,
  request: IncomingMessage,
  response: ServerResponse,
) {
  if (editorAssets.has(path) && !assets.has(path)) {
    const file = new URL('../dist/browser' + path, import.meta.url);
    assets.set(path, asset(readFileSync(file, 'utf8')));
  }
  const variants = assets.get(path);
  if (!variants) return false;
  const weights = new Map<string, number>();
  for (const entry of (request.headers['accept-encoding'] ?? '')
    .toLowerCase()
    .split(',')) {
    const match =
      /^\s*([a-z*]+)\s*(?:;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/.exec(
        entry,
      );
    if (match?.[1]) weights.set(match[1], Number(match[2] ?? 1));
  }
  const quality = (key: string) =>
    weights.get(key) ??
    (key === 'identity'
      ? weights.get('*') === 0
        ? 0
        : 0.0001
      : (weights.get('*') ?? 0));
  const coding = (['br', 'gzip', 'identity'] as const).find(
    (k) =>
      quality(k) > 0 &&
      quality(k) >=
        Math.max(quality('br'), quality('gzip'), quality('identity')),
  );
  response.setHeader('vary', 'Accept-Encoding');
  if (!coding) {
    response.writeHead(406).end();
    return true;
  }
  const body = variants[coding];
  const tag = '"' + createHash('sha256').update(body).digest('hex') + '"';
  response.setHeader('etag', tag);
  response.setHeader('cache-control', 'public, no-cache');
  if (coding !== 'identity') response.setHeader('content-encoding', coding);
  if (
    request.headers['if-none-match']
      ?.split(',')
      .some((v) => v.trim() === '*' || v.trim().replace(/^W\//, '') === tag)
  ) {
    response.writeHead(304).end();
  } else
    response
      .writeHead(200, {
        'content-type':
          (path.endsWith('.css') ? 'text/css' : 'text/javascript') +
          '; charset=utf-8',
        'content-length': body.length,
      })
      .end(body);
  return true;
}

function securityHeaders(response: ServerResponse, styleNonce?: string): void {
  response.setHeader('cache-control', 'no-store');
  response.setHeader(
    'content-security-policy',
    `default-src 'self'; connect-src 'self'; style-src 'self'${styleNonce ? " 'nonce-" + styleNonce + "'" : ''}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
  );
  response.setHeader('referrer-policy', 'no-referrer');
  response.setHeader('x-content-type-options', 'nosniff');
  response.setHeader('x-frame-options', 'DENY');
}

function stateDigest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

// History belongs to the detail view and is absent from polling snapshots.
function publicationDigest({
  publications,
}: Awaited<ReturnType<typeof readPublicationsState>>) {
  return stateDigest({ publications });
}

function json(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(redactSecrets(value)));
}

async function readBody(
  request: IncomingMessage,
  limit = MAX_REQUEST_BYTES,
): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    if (!(chunk instanceof Uint8Array))
      throw new Error('request body chunk is invalid');
    const bytes = Buffer.from(chunk);
    size += bytes.byteLength;
    if (size > limit) throw new RequestBodyTooLargeError();
    chunks.push(bytes);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(
    Buffer.concat(chunks),
  );
}

async function saveProject(
  path: string,
  dataDirectory: string,
  content: string,
  expectedEtag: string | undefined,
): Promise<'saved' | 'conflict'> {
  const prepared = await prepareProjectSave(
    path,
    dataDirectory,
    content,
    expectedEtag,
  );
  if (!prepared) return 'conflict';
  try {
    return await prepared.commit();
  } finally {
    await prepared.discard().catch(() => undefined);
  }
}

export function createControlServer(options: ControlServerOptions): Server {
  if (Buffer.byteLength(options.adminToken) < 32)
    throw new Error('管理令牌至少需要 32 字节');
  const projectPath = resolve(options.projectPath);
  const publicSubscriptionOrigin = subscriptionOrigin(
    options.subscriptionOrigin ?? process.env.SUBWEAVE_SUBSCRIPTION_ORIGIN,
  );
  const allowedOrigins = new Set(
    options.allowedOrigins ??
      (process.env.SUBWEAVE_ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
  );
  for (const origin of allowedOrigins) {
    const value = new URL(origin);
    if (
      value.origin !== origin ||
      !['http:', 'https:'].includes(value.protocol)
    )
      throw new Error('SUBWEAVE_ALLOWED_ORIGINS 必须是无路径的完整来源地址');
  }
  const access = new AccessStore(
    join(options.dataDirectory, 'subweave.sqlite'),
    options.adminToken,
  );
  let updateQueue: Promise<void> = Promise.resolve();
  let queuedOperations = 0;
  const readCommittedProject = createCommittedProjectReader(projectPath);
  const consoleCache = createConsoleCache(
    () =>
      readConsoleState(
        readCommittedProject,
        projectPath,
        options.dataDirectory,
      ),
    () => queuedOperations > 0,
  );
  let auditQueue: Promise<void> = Promise.resolve();
  const candidates = new Map<
    string,
    {
      createdAt: number;
      etag: string;
      profileId: string;
      activeReleaseId: string | null;
      activeSequence: number;
      prepared: NonNullable<Parameters<typeof publishLocalProject>[4]>;
    }
  >();
  const failures = new Map<string, FailureWindow>();
  const audit = (
    event: string,
    outcome: string,
    identity?: { actorKeyId: string; targetKeyId?: string },
  ): Promise<void> => {
    const entry = JSON.stringify({
      timestamp: new Date().toISOString(),
      event,
      outcome,
      ...identity,
    });
    auditQueue = auditQueue
      .then(async () => {
        const directory = resolve(options.dataDirectory);
        await mkdir(directory, { recursive: true, mode: 0o700 });
        await appendFile(join(directory, 'audit.jsonl'), `${entry}\n`, {
          encoding: 'utf8',
          mode: 0o600,
        });
      })
      .catch(() => undefined);
    return auditQueue;
  };
  const withProjectLock = async <T>(
    operation: () => Promise<T>,
  ): Promise<T> => {
    // On cold start give the first committed snapshot priority over a long writer.
    await consoleCache.prime();
    queuedOperations++;
    consoleCache.invalidate();
    const previous = updateQueue;
    let releaseLock: () => void = () => undefined;
    updateQueue = new Promise<void>((resolvePromise) => {
      releaseLock = resolvePromise;
    });
    await previous;
    try {
      return await operation();
    } finally {
      queuedOperations--;
      consoleCache.invalidate();
      releaseLock();
      if (!queuedOperations) void consoleCache.refresh();
    }
  };
  const refreshResults: { profileId: string; ok: boolean; codes: string[] }[] =
    [];
  const defaults = {
    refresh:
      options.refreshIntervalSeconds ??
      taskInterval(process.env.SUBWEAVE_REFRESH_INTERVAL_SECONDS),
    backup:
      options.backupIntervalSeconds ??
      taskInterval(process.env.SUBWEAVE_BACKUP_INTERVAL_SECONDS, 86400),
  };
  let schedule = access.taskSchedule();
  const refresh = createTask(schedule.refresh ?? defaults.refresh, () =>
    withProjectLock(async () => {
      refreshResults.length = 0;
      refreshResults.push(
        ...(await refreshApprovedProjects(projectPath, options.dataDirectory)),
      );
      const ok = refreshResults.every((result) => result.ok);
      await audit('refresh', ok ? 'success' : 'failed');
      return ok;
    }),
  );
  const backup = createTask(schedule.backup ?? defaults.backup, () =>
    withProjectLock(async () => {
      await backupInstallation(
        dirname(projectPath),
        options.dataDirectory,
        7,
        options.adminToken,
      );
      await audit('backup', 'success');
      return true;
    }),
  );
  const pendingRequests = new Set<Promise<void>>();
  const server = createServer((request, response) => {
    const operation = (async () => {
      const requestStarted = performance.now();
      const url = new URL(request.url ?? '/', 'http://subweave.invalid');
      const nonce =
        url.pathname === '/' ? randomBytes(18).toString('base64') : undefined;
      securityHeaders(response, nonce);
      if (request.method === 'GET' && nonce) {
        response
          .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
          .end(
            COMPOSER_HTML.replace(
              '<head>',
              '<head><meta name="editor-style" content="' + nonce + '">',
            ),
          );
        return;
      }
      if (
        request.method === 'GET' &&
        serveAsset(url.pathname, request, response)
      )
        return;
      if (url.pathname === '/api/health') {
        json(response, 200, { status: 'ok' });
        return;
      }
      const client = request.socket.remoteAddress ?? 'unknown';
      const origin = request.headers.origin;
      if (origin !== undefined) {
        let validOrigin = false;
        try {
          const parsed = new URL(origin);
          validOrigin =
            ['http:', 'https:'].includes(parsed.protocol) &&
            parsed.host === request.headers.host &&
            parsed.origin === origin &&
            (allowedOrigins.size
              ? allowedOrigins.has(origin)
              : parsed.hostname === 'localhost' ||
                isIP(parsed.hostname.replace(/^\[|\]$/gu, '')) !== 0) &&
            !parsed.username &&
            !parsed.password;
        } catch {
          /* Reject opaque and malformed origins. */
        }
        if (!validOrigin) {
          json(response, 403, { error: '拒绝跨域管理请求' });
          return;
        }
      }
      const isLogin =
        request.method === 'POST' && url.pathname === '/api/auth/login';
      let loginKey = '';
      if (isLogin) {
        const body: unknown = JSON.parse(await readBody(request, 4096));
        if (
          body &&
          typeof body === 'object' &&
          'key' in body &&
          typeof body.key === 'string'
        )
          loginKey = body.key;
      }
      const now = Date.now();
      for (const [address, window] of failures)
        if (window.resetAt <= now) failures.delete(address);
      const window = failures.get(client);
      const header = request.headers.authorization;
      const bearer =
        typeof header === 'string' && header.startsWith('Bearer ')
          ? header.slice(7)
          : '';
      const principal = access.authenticate(isLogin ? loginKey : bearer);
      const authenticated =
        !!principal &&
        (!isLogin || (principal.kind === 'login' && !principal.sessionDigest));
      if (
        !authenticated &&
        window &&
        window.resetAt > now &&
        window.count >= AUTH_FAILURE_LIMIT
      ) {
        response.setHeader(
          'retry-after',
          String(Math.max(1, Math.ceil((window.resetAt - now) / 1000))),
        );
        json(response, 429, { error: 'too many authentication failures' });
        return;
      }
      if (!authenticated) {
        const active = window && window.resetAt > now ? window : undefined;
        if (!active && failures.size >= 4096)
          failures.delete(failures.keys().next().value ?? '');
        failures.set(client, {
          count: (active?.count ?? 0) + 1,
          resetAt: active?.resetAt ?? now + AUTH_WINDOW_MS,
        });
        if (!active) void audit('authentication', 'denied');
        response.setHeader('www-authenticate', 'Bearer realm="SubWeave"');
        json(response, 401, { error: '未鉴权或密钥／会话已失效' });
        return;
      }
      failures.delete(client);
      if (url.pathname === '/mcp') {
        if (principal.kind !== 'api' || principal.sessionDigest) {
          json(response, 403, { error: 'MCP 请使用独立 API 密钥' });
          return;
        }
        await serveMcp(
          request,
          response,
          await readBody(request),
          async (method, path, body, etag) => {
            const address = server.address();
            if (!address || typeof address === 'string')
              throw new UserActionError('服务尚未就绪');
            const result = await fetch(
              `http://127.0.0.1:${String(address.port)}${path}`,
              {
                method,
                headers: {
                  authorization: 'Bearer ' + bearer,
                  'content-type': 'application/json',
                  ...(etag ? { 'if-match': etag } : {}),
                },
                ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
                signal: AbortSignal.timeout(60_000),
                redirect: 'error',
              },
            );
            const text = await result.text();
            let data: unknown;
            try {
              data = JSON.parse(text);
            } catch {
              data = {
                encoding: 'base64',
                content: Buffer.from(text).toString('base64'),
              };
            }
            return {
              status: result.status,
              etag: result.headers.get('etag'),
              body: data,
            };
          },
        );
        return;
      }
      if (isLogin) {
        const session = access.login(loginKey);
        if (!session) {
          json(response, 401, { error: '登录密钥无效' });
          return;
        }
        await audit('session.create', 'success', {
          actorKeyId: principal.keyId,
        });
        response.setHeader(
          'server-timing',
          `login;dur=${(performance.now() - requestStarted).toFixed(1)}`,
        );
        json(response, 200, session);
        return;
      }
      if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
        access.logout(principal);
        json(response, 200, { ok: true });
        return;
      }
      if (
        url.pathname !== '/mcp' &&
        !principal.scopes.includes(
          requiredScope(request.method ?? 'GET', url.pathname),
        )
      ) {
        json(response, 403, { error: '当前密钥没有执行该操作的权限' });
        return;
      }
      if (url.pathname === '/api/auth/me' && request.method === 'GET') {
        json(response, 200, {
          keyId: principal.keyId,
          name: principal.name,
          kind: principal.kind,
          scopes: principal.scopes,
          session: !!principal.sessionDigest,
        });
        return;
      }
      if (url.pathname === '/api/catalog' && request.method === 'GET') {
        json(response, 200, API_CATALOG);
        return;
      }
      if (url.pathname === '/api/access/keys' && request.method === 'GET') {
        json(response, 200, {
          keys: access.list(),
          currentKeyId: principal.keyId,
        });
        return;
      }
      if (url.pathname === '/api/access/keys' && request.method === 'POST') {
        const input = JSON.parse(await readBody(request, 4096)) as {
          name: unknown;
          kind: unknown;
          scopes?: unknown;
          expiresAt?: unknown;
        };
        try {
          const created = access.create(input, principal);
          await audit('access.create', 'success', {
            actorKeyId: principal.keyId,
            targetKeyId: created.id,
          });
          json(response, 201, created);
        } catch (error) {
          throw new UserActionError(
            error instanceof Error ? error.message : '无法创建密钥',
          );
        }
        return;
      }
      if (
        url.pathname.startsWith('/api/access/keys/') &&
        request.method === 'DELETE'
      ) {
        try {
          access.revoke(url.pathname.slice('/api/access/keys/'.length));
          await audit('access.revoke', 'success', {
            actorKeyId: principal.keyId,
            targetKeyId: url.pathname.slice('/api/access/keys/'.length),
          });
          json(response, 200, { ok: true });
        } catch (error) {
          throw new UserActionError(
            error instanceof Error ? error.message : '无法撤销密钥',
          );
        }
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/schema') {
        json(response, 200, projectJsonSchema());
        return;
      }
      if (request.method === 'PUT' && url.pathname === '/api/tasks/schedule') {
        if (!principal.scopes.includes('publish')) {
          json(response, 403, { error: '设置定时任务还需要发布权限' });
          return;
        }
        const body: unknown = JSON.parse(await readBody(request, 4096));
        let next;
        try {
          next = parseSchedule(body);
          if (body && typeof body === 'object' && 'expected' in body) {
            const expected = parseSchedule(body.expected);
            if (
              expected.refresh !== schedule.refresh ||
              expected.backup !== schedule.backup
            ) {
              json(response, 409, {
                error: '周期已在其他窗口修改，请刷新后重试。',
              });
              return;
            }
          }
        } catch {
          throw new UserActionError(
            '请同时指定刷新和备份间隔。使用 60–604800 的整数秒、0 关闭或 null 跟随部署。',
          );
        }
        access.saveTaskSchedule(next);
        schedule = next;
        refresh.setIntervalSeconds(next.refresh ?? defaults.refresh);
        backup.setIntervalSeconds(next.backup ?? defaults.backup);
        await audit('tasks.schedule', 'success', {
          actorKeyId: principal.keyId,
        });
        json(response, 200, { ok: true });
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/tasks') {
        json(response, 200, {
          defaults,
          schedule,
          refresh: refresh.status(),
          backup: backup.status(),
          profiles: refreshResults,
        });
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/backups') {
        json(response, 200, {
          backups: await backupList(options.dataDirectory),
        });
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/backups') {
        const status = await backup.run();
        json(response, status.outcome === 'success' ? 201 : 422, {
          backup: status,
        });
        return;
      }
      if (
        request.method === 'GET' &&
        url.pathname.startsWith('/api/backups/')
      ) {
        const path = backupPath(
          options.dataDirectory,
          url.pathname.slice('/api/backups/'.length),
        );
        const bytes = await readFile(path);
        if (bytes.byteLength > 96 * 1024 * 1024) throw new Error('备份过大');
        response.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-disposition': 'attachment; filename="subweave.swbk"',
        });
        response.end(bytes);
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/tasks/refresh') {
        const status = await refresh.run();
        json(response, status.outcome === 'success' ? 200 : 422, {
          refresh: status,
          profiles: refreshResults,
        });
        return;
      }
      if (
        request.method === 'POST' &&
        url.pathname === '/api/project/transform'
      ) {
        const payload = JSON.parse(await readBody(request)) as {
          content?: unknown;
          sourceOrder?: unknown;
          addSource?: unknown;
          profileId?: unknown;
          target?: unknown;
          groupId?: unknown;
          entity?: unknown;
          merge?: unknown;
          outputs?: unknown;
        };
        if (
          typeof payload.content !== 'string' ||
          (payload.sourceOrder !== undefined &&
            (!Array.isArray(payload.sourceOrder) ||
              !payload.sourceOrder.every((id) => typeof id === 'string')))
        )
          throw new Error('invalid project edit');
        if (payload.entity !== undefined) {
          if (
            !payload.entity ||
            typeof payload.entity !== 'object' ||
            !('collection' in payload.entity) ||
            typeof payload.entity.collection !== 'string'
          )
            throw new Error('invalid entity');
          for (const [key, type] of [
            ['originalId', 'string'],
            ['remove', 'boolean'],
          ] as const)
            if (
              key in payload.entity &&
              typeof (payload.entity as Record<string, unknown>)[key] !== type
            )
              throw new Error('invalid entity');
        }
        const result = editProject(payload.content, {
          ...(payload.entity && typeof payload.entity === 'object'
            ? {
                entity: payload.entity as {
                  collection: string;
                  originalId?: string;
                  value?: unknown;
                  remove?: boolean;
                },
              }
            : {}),
          ...(payload.merge !== undefined ? { merge: payload.merge } : {}),
          ...(payload.outputs !== undefined
            ? { outputs: payload.outputs }
            : {}),
          ...(Array.isArray(payload.sourceOrder)
            ? { sourceOrder: payload.sourceOrder }
            : {}),
          ...(payload.addSource !== undefined
            ? { addSource: payload.addSource }
            : {}),
          ...(typeof payload.profileId === 'string'
            ? { profileId: payload.profileId }
            : {}),
          ...(typeof payload.groupId === 'string'
            ? { groupId: payload.groupId }
            : {}),
        });
        json(response, 200, result);
        return;
      }
      if (
        request.method === 'POST' &&
        url.pathname === '/api/workspace/transform'
      ) {
        const payload: unknown = JSON.parse(await readBody(request));
        if (!payload || typeof payload !== 'object' || Array.isArray(payload))
          throw new Error('工作区操作无效');
        if (
          'action' in payload &&
          payload.action === 'inspect-online-rules' &&
          !('content' in payload)
        ) {
          const current = await readCommittedProject();
          if (request.headers['if-match'] !== current.etag)
            throw new ProjectConflictError();
          Object.assign(payload, { content: current.data.content });
        }
        json(
          response,
          200,
          await editWorkspace(
            payload as Record<string, unknown>,
            undefined,
            (source) => readProjectNodeSource(projectPath, source),
          ),
        );
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/console-state') {
        if (url.searchParams.get('view') === 'group') {
          const current = await readCommittedProject();
          if (request.headers['if-match'] !== current.etag)
            throw new ProjectConflictError();
          const group = current.document.trafficRuleGroups.find(
            (g) => g.id === url.searchParams.get('group'),
          );
          if (!group) throw new UserActionError('规则组不存在，请刷新。');
          response.setHeader('etag', current.etag);
          // Positional rows avoid repeating six JSON keys for every rule.
          json(response, 200, {
            rows: group.rules.map((r) => [
              r.id,
              r.matcher,
              r.value,
              r.targetGroupId,
              r.targetBuiltIn,
              r.noResolve,
            ]),
          });
          return;
        }
        if (url.searchParams.get('fresh') === '1') await consoleCache.refresh();
        const cached = await consoleCache.read().catch(() => undefined);
        if (!cached) {
          json(response, 503, {
            error: '配置快照暂不可用，请稍后重试；已有发布不会因此改变。',
          });
          return;
        }
        const {
          snapshot: { overview, editorJson, ...snapshot },
          updating,
        } = cached;
        response.setHeader(
          'server-timing',
          `snapshot;dur=${(performance.now() - requestStarted).toFixed(1)}`,
        );
        response.setHeader('etag', snapshot.etag);
        json(
          response,
          200,
          url.searchParams.get('revision') === snapshot.revision
            ? { revision: snapshot.revision, unchanged: true, updating }
            : url.searchParams.get('view') === 'changes'
              ? {
                  revision: snapshot.revision,
                  sections: snapshot.sections,
                  updating,
                  ...(url.searchParams.has('baseline')
                    ? {
                        sourceDigest: stateDigest(snapshot.sources),
                        publicationDigest: publicationDigest(
                          snapshot.publications,
                        ),
                      }
                    : {}),
                }
              : url.searchParams.get('view') === 'overview' && overview
                ? {
                    overview,
                    revision: snapshot.revision,
                    sections: snapshot.sections,
                    updating,
                  }
                : ['editor', 'advanced'].includes(
                      url.searchParams.get('view') ?? '',
                    ) && overview
                  ? {
                      ...snapshot,
                      updating,
                      composition: {
                        ...snapshot.composition,
                        content:
                          url.searchParams.get('view') === 'advanced'
                            ? snapshot.composition.content
                            : undefined,
                        documentJson: editorJson,
                        compact: true,
                      },
                    }
                  : { ...snapshot, updating },
        );
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/composition') {
        const state = await readCommittedProject();
        response.setHeader('etag', state.etag);
        json(response, 200, state.data);
        return;
      }
      if (url.pathname === '/api/composition' && request.method === 'POST') {
        await withProjectLock(async () => {
          const state = await projectState(projectPath);
          let document = projectDocumentSchema.parse(
            parse(state.content, { uniqueKeys: true, maxAliasCount: 20 }),
          );
          let extra: Record<string, unknown> = {};
          if (request.method === 'POST') {
            if (request.headers['if-match'] !== state.etag)
              throw new ProjectConflictError();
            const raw: unknown = JSON.parse(await readBody(request));
            if (!raw || typeof raw !== 'object' || Array.isArray(raw))
              throw new UserActionError('操作内容无效。');
            const payload = raw as Record<string, unknown>;
            if (payload.action === 'audit-routing') {
              response.setHeader('etag', state.etag);
              json(
                response,
                200,
                await auditRoute(
                  projectPath,
                  options.dataDirectory,
                  document,
                  state.content,
                  payload,
                ),
              );
              return;
            }
            if (
              payload.action === 'delete-subscription' &&
              !principal.scopes.includes('publish')
            ) {
              json(response, 403, {
                error: '删除订阅并撤销线上链接需要发布权限',
              });
              return;
            }
            const fetched = new Map<
              string,
              Awaited<ReturnType<typeof readTemplateData>>
            >();
            const result = await editComposition(
              document,
              payload,
              async (address) => {
                // Inspect the same snapshot as the list, even if the upstream is offline.
                // Explicit source refresh still fetches the upstream.
                if (
                  payload.action === 'inspect-node' ||
                  (payload.action === 'delete-source' &&
                    payload.detach === true)
                ) {
                  const source = document.sources.find(
                    (item) =>
                      item.id === payload.sourceId &&
                      item.type === 'url' &&
                      item.url === address,
                  );
                  if (source) {
                    const runtime = await openLocalRuntime(
                      options.dataDirectory,
                    );
                    try {
                      const stored = await runtime.snapshots.getLatest(
                        source.id,
                      );
                      if (stored?.requestedUrl === address)
                        return stored.content;
                    } finally {
                      runtime.snapshots.close();
                      runtime.database.close();
                    }
                  }
                }
                const snapshot = await readTemplateData(address);
                fetched.set(address, snapshot);
                return snapshot.content;
              },
              (source) => readProjectNodeSource(projectPath, source),
            );
            // Cache verified inputs before committing the authoritative draft. A failed
            // cache write must not report a failed save after the draft was committed.
            if (fetched.size) {
              const snapshotDocument =
                'document' in result ? result.document : document;
              const runtime = await openLocalRuntime(options.dataDirectory);
              try {
                for (const source of snapshotDocument.sources) {
                  if (source.type !== 'url') continue;
                  const snapshot = fetched.get(source.url);
                  if (snapshot === undefined) continue;
                  const content = snapshot.content;
                  try {
                    nodeCatalog(content, source.id);
                  } catch {
                    continue;
                  }
                  const contentHash = createHash('sha256')
                    .update(content)
                    .digest('hex');
                  await runtime.snapshots.put({
                    id: randomUUID(),
                    sourceId: source.id,
                    fetchedAt: new Date().toISOString(),
                    requestedUrl: source.url,
                    finalUrl: snapshot.finalUrl,
                    contentHash,
                    content,
                    ...(snapshot.usage ? { usage: snapshot.usage } : {}),
                    ...(snapshot.mediaType
                      ? { mediaType: snapshot.mediaType }
                      : {}),
                    ...(snapshot.etag ? { etag: snapshot.etag } : {}),
                    ...(snapshot.lastModified
                      ? { lastModified: snapshot.lastModified }
                      : {}),
                  });
                }
              } finally {
                runtime.snapshots.close();
                runtime.database.close();
              }
            }
            if ('document' in result) {
              if (payload.action === 'delete-subscription') {
                let prepared: Awaited<ReturnType<typeof prepareProjectSave>>;
                try {
                  prepared = await (options.prepareDraft ?? prepareProjectSave)(
                    projectPath,
                    options.dataDirectory,
                    result.content,
                    state.etag,
                  );
                } catch {
                  throw new UserActionError(
                    '草稿写入准备失败，本次未执行停发或撤销。请检查磁盘空间和目录权限后重试。',
                  );
                }
                if (!prepared) throw new ProjectConflictError();
                let retired = false;
                try {
                  const publicationId = profilePublicationId(
                    document,
                    String(payload.profileId),
                  );
                  const runtime = await openLocalRuntime(options.dataDirectory);
                  try {
                    const pointer =
                      await runtime.database.getPointer(publicationId);
                    if (
                      !runtime.database.deletePublication(
                        publicationId,
                        pointer,
                      )
                    )
                      throw new UserActionError('线上状态已变化，请重试。');
                    retired = true;
                    for (const [id, candidate] of candidates)
                      if (candidate.profileId === payload.profileId)
                        candidates.delete(id);
                    for (let i = refreshResults.length - 1; i >= 0; i--)
                      if (refreshResults[i]?.profileId === payload.profileId)
                        refreshResults.splice(i, 1);
                    await runtime.database.cleanArtifacts((key) =>
                      runtime.artifacts.remove(key),
                    );
                  } finally {
                    runtime.snapshots.close();
                    runtime.database.close();
                  }
                  if ((await prepared.commit()) !== 'saved')
                    throw new PartialDeleteError();
                } catch (error) {
                  if (retired) throw new PartialDeleteError();
                  throw error;
                } finally {
                  await prepared.discard().catch(() => undefined);
                }
              } else if (
                (await saveProject(
                  projectPath,
                  options.dataDirectory,
                  result.content,
                  state.etag,
                )) !== 'saved'
              )
                throw new ProjectConflictError();
              document = result.document;
              extra = {
                ...('selectedProfileId' in result
                  ? { selectedProfileId: result.selectedProfileId }
                  : {}),
                ...('report' in result ? { report: result.report } : {}),
                ...('catalog' in result
                  ? {
                      catalog: result.catalog,
                      catalogSourceId: result.catalog[0]?.sourceId,
                    }
                  : {}),
              };
              await audit('composition.edit', 'success');
              if (
                typeof payload.nodeId === 'string' &&
                (payload.action === 'save-node' ||
                  payload.action === 'save-node-metadata') &&
                document.profiles.some((p) => p.followNodeEdits)
              ) {
                if (!principal.scopes.includes('publish')) {
                  extra.report = {
                    message:
                      '已保存草稿。当前密钥没有发布权限，未自动更新订阅。',
                  };
                } else {
                  try {
                    const updates = await followLocalNodeEdit(
                      projectPath,
                      options.dataDirectory,
                      document,
                      payload,
                    );
                    if (updates.length) {
                      const failed = updates.filter((item) => !item.ok);
                      const names = failed.map(
                        (item) =>
                          document.profiles.find((p) => p.id === item.profileId)
                            ?.name ?? item.profileId,
                      );
                      extra.report = {
                        updates,
                        message:
                          '节点已保存，自动更新了 ' +
                          String(updates.length - failed.length) +
                          ' 份订阅。' +
                          (failed.length
                            ? '以下订阅未更新，请检查并手动发布：' +
                              names.join('、')
                            : ''),
                      };
                      await audit(
                        'subscription.follow-node',
                        failed.length ? 'failed' : 'success',
                      );
                    }
                  } catch {
                    extra.report = {
                      message:
                        '节点已保存，自动更新未完成，请检查订阅并手动发布。',
                    };
                    await audit('subscription.follow-node', 'failed');
                  }
                }
              }
            } else {
              if (request.headers['x-console-view'] === 'inspect') {
                response.setHeader('etag', state.etag);
                json(response, 200, result);
                return;
              }
              extra = result;
            }
          }
          const current = await projectState(projectPath);
          response.setHeader('etag', current.etag);
          const resolutionErrors: { profileId: string; message: string }[] = [];
          const resolved = document.commonProfileId
            ? Object.fromEntries(
                document.profiles.flatMap((profile) => {
                  try {
                    const value = resolveCompositionProfile(
                      document,
                      profile.id,
                    );
                    return [
                      [
                        profile.id,
                        {
                          ...value,
                          routingPlan: value.routingPlanId
                            ? document.routingPlans.find(
                                (plan) => plan.id === value.routingPlanId,
                              )
                            : undefined,
                        },
                      ],
                    ];
                  } catch {
                    resolutionErrors.push({
                      profileId: profile.id,
                      message:
                        '配置继承或路由引用无效。请在高级配置修复依赖；现有在线内容保持不变。',
                    });
                    return [];
                  }
                }),
              )
            : {};
          // Explicit authenticated editing payloads, not diagnostic objects: preserve exact values.
          const compact =
            request.headers['x-console-view'] === 'editor' &&
            document.commonProfileId &&
            !resolutionErrors.length;
          json(response, 200, {
            ...(compact
              ? { compact: true, documentJson: editorDocument(document) }
              : {
                  content: current.content,
                  documentJson: JSON.stringify(document),
                }),
            resolvedJson: JSON.stringify(resolved),
            resolutionErrors,
            ...extra,
          });
        });
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/sources/status') {
        const state = await readCommittedProject();
        response.setHeader('etag', state.etag);
        const sources = await readSourcesState(
          projectPath,
          options.dataDirectory,
          state.document,
        );
        response.setHeader('x-state-digest', stateDigest(sources));
        json(response, 200, sources);
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/tokens') {
        const document = projectDocumentSchema.parse(
          parse((await projectState(projectPath)).content),
        );
        const publicationId = profilePublicationId(
          document,
          url.searchParams.get('profileId') ?? undefined,
        );
        const records = await listLocalTokens(
          publicationId,
          options.dataDirectory,
        );
        json(response, 200, {
          publicationId,
          tokens: records.map(({ id, createdAt, expiresAt, revokedAt }) => ({
            id,
            createdAt,
            expiresAt,
            revokedAt,
          })),
        });
        return;
      }
      if (
        url.pathname === '/api/links' &&
        (request.method === 'GET' || request.method === 'POST')
      ) {
        const state = await projectState(projectPath);
        const document = projectDocumentSchema.parse(parse(state.content));
        const payload =
          request.method === 'POST'
            ? (JSON.parse(await readBody(request)) as Record<string, unknown>)
            : {};
        const profileId =
          request.method === 'POST'
            ? payload.profileId
            : url.searchParams.get('profileId');
        if (typeof profileId !== 'string')
          throw new UserActionError('请选择订阅。');
        const publicationId = profilePublicationId(document, profileId);
        if (request.method === 'GET') {
          const runtime = await openLocalRuntime(options.dataDirectory);
          let targets: string[] = [];
          try {
            const pointer = await runtime.database.getPointer(publicationId);
            const release = pointer.activeReleaseId
              ? await runtime.database.getRelease(pointer.activeReleaseId)
              : undefined;
            targets = release?.artifacts.map((item) => item.target) ?? [];
          } finally {
            runtime.snapshots.close();
            runtime.database.close();
          }
          json(response, 200, {
            links: (
              await readLocalLinks(publicationId, options.dataDirectory)
            ).map((link) => ({
              ...link,
              ...subscriptionAddresses(
                publicSubscriptionOrigin,
                link.path,
                link.paths,
              ),
            })),
            targets,
          });
          return;
        }
        const profile = document.profiles.find((item) => item.id === profileId);
        if (!profile) throw new UserActionError('订阅不存在。');
        const available = profile.outputs ?? document.outputs;
        if (
          !Array.isArray(payload.targets) ||
          payload.targets.length === 0 ||
          !payload.targets.every((item) =>
            available.includes(item as 'mihomo' | 'uri'),
          )
        )
          throw new UserActionError('链接格式必须属于本订阅已启用格式。');
        const targets = [...new Set(payload.targets)] as string[];
        if (
          payload.expiresAt !== undefined &&
          typeof payload.expiresAt !== 'string'
        )
          throw new UserActionError('到期时间无效。');
        const result = await withProjectLock(async () => {
          const runtime = await openLocalRuntime(options.dataDirectory);
          try {
            const pointer = await runtime.database.getPointer(publicationId);
            const release = pointer.activeReleaseId
              ? await runtime.database.getRelease(pointer.activeReleaseId)
              : undefined;
            if (!release)
              throw new UserActionError('请先更新订阅，再创建链接。');
            if (
              targets.some(
                (target) =>
                  !release.artifacts.some(
                    (artifact) => artifact.target === target,
                  ),
              )
            )
              throw new UserActionError('所选格式尚未在线生成，请先更新订阅。');
          } finally {
            runtime.snapshots.close();
            runtime.database.close();
          }
          return createLocalToken(
            publicationId,
            options.dataDirectory,
            typeof payload.expiresAt === 'string'
              ? payload.expiresAt
              : undefined,
            {
              targets,
              ...(typeof payload.note === 'string'
                ? { note: payload.note }
                : {}),
            },
          );
        });
        if (!result.ok) throw new InputValidationError(result.diagnostics);
        await audit('link.create', 'success');
        json(response, 201, {
          id: result.value.record.id,
          path: result.value.paths[targets[0] ?? 'mihomo'],
          paths: result.value.paths,
          ...subscriptionAddresses(
            publicSubscriptionOrigin,
            result.value.paths[targets[0] ?? 'mihomo'],
            result.value.paths,
          ),
        });
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/preview') {
        const payload = JSON.parse(await readBody(request)) as Record<
          string,
          unknown
        >;
        if (typeof payload.profileId !== 'string')
          throw new UserActionError('请选择订阅。');
        await withProjectLock(async () => {
          const state = await projectState(projectPath);
          if (request.headers['if-match'] !== state.etag)
            throw new ProjectConflictError();
          const document = projectDocumentSchema.parse(parse(state.content));
          const publicationId = profilePublicationId(
            document,
            payload.profileId as string,
          );
          const compilation = await compileLocalProject(
            projectPath,
            payload.profileId as string,
            options.dataDirectory,
          );
          if (!compilation.ok)
            throw new InputValidationError(compilation.diagnostics);
          const profile = document.profiles.find(
            (item) => item.id === payload.profileId,
          );
          if (!profile) throw new UserActionError('订阅不存在。');
          const outputs = [];
          const preparedArtifacts = [];
          const diagnostics = [...compilation.diagnostics];
          for (const target of profile.outputs ?? document.outputs) {
            const plugin = outputTargets.resolve(target);
            if (!plugin) throw new UserActionError('输出格式不存在。');
            const rendered =
              target === 'mihomo'
                ? {
                    ok: true as const,
                    value: compilation.value.compiled.artifact,
                    diagnostics: [],
                  }
                : plugin.render(compilation.value.compiled.renderInput);
            diagnostics.push(...rendered.diagnostics);
            if (!rendered.ok) throw new InputValidationError(diagnostics);
            outputs.push({ target, content: rendered.value.content });
            preparedArtifacts.push({ target, ...rendered.value });
          }
          const nodeCount = compilation.value.compiled.renderInput.nodes.length;
          if (nodeCount === 0)
            throw new UserActionError(
              '当前范围没有可输出节点，请选择节点后重新检查。',
            );
          const runtime = await openLocalRuntime(options.dataDirectory);
          let activeReleaseId: string | null;
          let activeSequence: number;
          const changes: string[] = [];
          try {
            const pointer = await runtime.database.getPointer(publicationId);
            activeReleaseId = pointer.activeReleaseId;
            activeSequence = pointer.sequence;
            const release = activeReleaseId
              ? await runtime.database.getRelease(activeReleaseId)
              : undefined;
            for (const output of outputs) {
              const artifact = release?.artifacts.find(
                (item) => item.target === output.target,
              );
              const replica = artifact?.replicas.find(
                (item) =>
                  item.storeId === runtime.artifacts.id && item.verified,
              );
              const bytes = replica
                ? await runtime.artifacts.get(replica.objectKey)
                : undefined;
              changes.push(
                ...subscriptionDiff(
                  bytes ? new TextDecoder().decode(bytes) : undefined,
                  output.content,
                  output.target,
                ).map((item) => `${output.target}：${item}`),
              );
            }
          } finally {
            runtime.snapshots.close();
            runtime.database.close();
          }
          for (const [id, item] of candidates)
            if (Date.now() - item.createdAt > 10 * 60_000)
              candidates.delete(id);
          while (candidates.size >= 8) {
            const oldest = candidates.keys().next().value;
            if (!oldest) break;
            candidates.delete(oldest);
          }
          const id = randomUUID();
          candidates.set(id, {
            createdAt: Date.now(),
            etag: state.etag,
            profileId: profile.id,
            activeReleaseId,
            activeSequence,
            prepared: {
              ...compilation.value,
              diagnostics: uniqueDiagnostics(diagnostics),
              artifacts: preparedArtifacts,
            },
          });
          json(response, 200, {
            id,
            nodeCount,
            deduplicatedNodeCount: new Set(
              compilation.value.compiled.explain.conflicts.flatMap((conflict) =>
                conflict.candidates
                  .filter((candidate) => !candidate.selected)
                  .map((candidate) => candidate.nodeId),
              ),
            ).size,
            outputs,
            diagnostics: uniqueDiagnostics(diagnostics),
            changes,
          });
        });
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/confirm') {
        const payload = JSON.parse(await readBody(request)) as Record<
          string,
          unknown
        >;
        const candidate =
          typeof payload.candidateId === 'string'
            ? candidates.get(payload.candidateId)
            : undefined;
        if (!candidate || Date.now() - candidate.createdAt > 10 * 60_000)
          throw new UserActionError('预览已过期，请重新检查。');
        await withProjectLock(async () => {
          if (
            candidates.get(String(payload.candidateId)) !== candidate ||
            Date.now() - candidate.createdAt > 10 * 60_000
          )
            throw new UserActionError('预览已使用或过期，请重新检查。');
          if (
            request.headers['if-match'] !== candidate.etag ||
            (await projectState(projectPath)).etag !== candidate.etag
          )
            throw new ProjectConflictError();
          const document = candidate.prepared.loaded.document;
          const publicationId = profilePublicationId(
            document,
            candidate.profileId,
          );
          const runtime = await openLocalRuntime(options.dataDirectory);
          try {
            const pointer = await runtime.database.getPointer(publicationId);
            if (
              pointer.activeReleaseId !== candidate.activeReleaseId ||
              pointer.sequence !== candidate.activeSequence
            )
              throw new UserActionError('线上内容已改变，请重新检查差异。');
          } finally {
            runtime.snapshots.close();
            runtime.database.close();
          }
          const result = await publishLocalProject(
            projectPath,
            options.dataDirectory,
            candidate.profileId,
            undefined,
            candidate.prepared,
          );
          if (!result.ok) throw new InputValidationError(result.diagnostics);
          candidates.delete(String(payload.candidateId));
          let path: string | undefined;
          let paths: Record<string, string> | undefined;
          const warnings: string[] = [];
          try {
            const links = await listLocalTokens(
              publicationId,
              options.dataDirectory,
            );
            if (
              !links.some(
                (link) =>
                  !link.revokedAt &&
                  (!link.expiresAt || Date.parse(link.expiresAt) > Date.now()),
              )
            ) {
              const targets =
                document.profiles.find(
                  (item) => item.id === candidate.profileId,
                )?.outputs ?? document.outputs;
              const created = await createLocalToken(
                publicationId,
                options.dataDirectory,
                undefined,
                { targets },
              );
              if (!created.ok)
                throw new InputValidationError(created.diagnostics);
              paths = created.value.paths;
              path = paths[targets[0] ?? 'mihomo'];
            }
          } catch {
            warnings.push(
              '配置已更新，但订阅链接检查或创建失败。请在“管理订阅链接”检查并创建链接，无需重复发布。',
            );
            await audit('link.create', 'failed');
          }
          await audit('subscription.update', 'success');
          json(response, 200, {
            releaseId: result.value.release.id,
            ...(path ? { path } : {}),
            ...(paths ? { paths } : {}),
            ...subscriptionAddresses(publicSubscriptionOrigin, path, paths),
            ...(warnings.length ? { warnings } : {}),
          });
        });
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/publications') {
        const selected = url.searchParams.get('publicationId');
        const publications = await readPublicationsState(
          options.dataDirectory,
          (await readCommittedProject()).document,
          selected,
        );
        response.setHeader('x-state-digest', publicationDigest(publications));
        json(response, 200, publications);
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/publications') {
        const { publicationId, expectedReleaseId, releaseId } = JSON.parse(
          await readBody(request),
        ) as Record<string, unknown>;
        if (
          typeof publicationId !== 'string' ||
          !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(publicationId) ||
          (expectedReleaseId !== null &&
            typeof expectedReleaseId !== 'string') ||
          (releaseId !== null && typeof releaseId !== 'string')
        )
          throw new Error('发布操作无效');
        if (
          !(await withProjectLock(async () => {
            if (
              releaseId &&
              !publicationIds((await readCommittedProject()).document).has(
                publicationId,
              )
            )
              return false;
            return changeLocalPublication(
              options.dataDirectory,
              publicationId,
              expectedReleaseId,
              releaseId,
            );
          }))
        ) {
          json(response, 409, { error: '线上版本已改变，请刷新历史后重试' });
          return;
        }
        await audit(
          releaseId ? 'publication.rollback' : 'publication.stop',
          'success',
        );
        json(response, 200, { changed: true });
        return;
      }
      if (
        request.method === 'DELETE' &&
        url.pathname.startsWith('/api/tokens/')
      ) {
        const document = projectDocumentSchema.parse(
          parse((await projectState(projectPath)).content),
        );
        const publicationId = profilePublicationId(
          document,
          url.searchParams.get('profileId') ?? undefined,
        );
        const record = (
          await listLocalTokens(publicationId, options.dataDirectory)
        ).find(
          (record) => record.id === url.pathname.slice('/api/tokens/'.length),
        );
        if (!record) {
          json(response, 404, { error: 'token not found' });
          return;
        }
        const runtime = await openLocalRuntime(options.dataDirectory);
        try {
          await withProjectLock(() =>
            runtime.database.revokeByPrefix(
              record.prefix,
              new Date().toISOString(),
            ),
          );
        } finally {
          runtime.snapshots.close();
          runtime.database.close();
        }
        await audit('token.revoke', 'success');
        json(response, 200, { revoked: true });
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/project') {
        const state = await projectState(projectPath);
        const validated = projectDocumentSchema.parse(parse(state.content));
        response.setHeader('etag', state.etag);
        json(response, 200, { content: state.content, document: validated });
        return;
      }
      if (request.method === 'PUT' && url.pathname === '/api/project') {
        const payload = JSON.parse(await readBody(request)) as {
          content?: unknown;
        };
        if (typeof payload.content !== 'string')
          throw new Error('content must be a string');
        const content = payload.content;
        const saved = await withProjectLock(() =>
          saveProject(
            projectPath,
            options.dataDirectory,
            content,
            request.headers['if-match'],
          ),
        );
        if (saved === 'conflict') {
          json(response, 412, {
            error: 'project changed; reload before saving',
          });
          return;
        }
        const state = await projectState(projectPath);
        response.setHeader('etag', state.etag);
        await audit('project.save', 'success');
        json(response, 200, { saved: true });
        return;
      }
      if (
        request.method === 'POST' &&
        (url.pathname === '/api/compile' || url.pathname === '/api/publish')
      ) {
        const payload = JSON.parse(await readBody(request)) as {
          profileId?: unknown;
          target?: unknown;
        };
        const profileId =
          typeof payload.profileId === 'string' ? payload.profileId : undefined;
        const guarded = <T>(operation: () => Promise<T>): Promise<T> =>
          withProjectLock(async () => {
            if (
              request.headers['if-match'] &&
              request.headers['if-match'] !==
                (await projectState(projectPath)).etag
            )
              throw new ProjectConflictError();
            return operation();
          });
        if (url.pathname === '/api/compile') {
          const result = await guarded(() =>
            compileLocalProject(projectPath, profileId, options.dataDirectory),
          );
          if (!result.ok) {
            json(response, 422, { diagnostics: result.diagnostics });
            return;
          }
          const plugin = outputTargets.resolve(
            typeof payload.target === 'string' ? payload.target : 'mihomo',
          );
          if (!plugin) throw new Error('未知输出格式');
          const rendered = plugin.render(result.value.compiled.renderInput);
          if (!rendered.ok) {
            json(response, 422, { diagnostics: rendered.diagnostics });
            return;
          }
          json(response, 200, {
            content: rendered.value.content,
            explain: result.value.compiled.explain,
            diagnostics: [...result.diagnostics, ...rendered.diagnostics],
          });
          await audit('project.compile', 'success');
          return;
        }
        const result = await guarded(() =>
          publishLocalProject(projectPath, options.dataDirectory, profileId),
        );
        if (!result.ok) {
          json(response, 422, { diagnostics: result.diagnostics });
          return;
        }
        json(response, 200, result.value);
        await audit('project.publish', 'success');
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/tokens') {
        const state = await projectState(projectPath);
        const document = projectDocumentSchema.parse(parse(state.content));
        const body = await readBody(request);
        const payload = (body ? JSON.parse(body) : {}) as {
          profileId?: unknown;
          expiresAt?: unknown;
          target?: unknown;
        };
        const publicationId = profilePublicationId(
          document,
          typeof payload.profileId === 'string' ? payload.profileId : undefined,
        );
        if (
          payload.expiresAt !== undefined &&
          typeof payload.expiresAt !== 'string'
        )
          throw new Error('invalid expiry');
        const result = await withProjectLock(async () => {
          if ((await projectState(projectPath)).etag !== state.etag)
            throw new ProjectConflictError();
          return createLocalToken(
            publicationId,
            options.dataDirectory,
            typeof payload.expiresAt === 'string'
              ? payload.expiresAt
              : undefined,
          );
        });
        if (!result.ok) {
          json(response, 422, { diagnostics: result.diagnostics });
          return;
        }
        await audit('token.create', 'success');
        const outputs =
          document.profiles.find(
            (profile) =>
              profile.id ===
              (typeof payload.profileId === 'string'
                ? payload.profileId
                : document.defaultProfile),
          )?.outputs ?? document.outputs;
        const target =
          outputs.find((target) => target === payload.target) ??
          outputs[0] ??
          'mihomo';
        json(response, 201, {
          id: result.value.record.id,
          path: result.value.paths[target],
          paths: result.value.paths,
          ...subscriptionAddresses(
            publicSubscriptionOrigin,
            result.value.paths[target],
            result.value.paths,
          ),
        });
        return;
      }
      json(response, 404, { error: 'not found' });
    })().catch((error: unknown) => {
      if (!response.headersSent) {
        const status =
          error instanceof RequestBodyTooLargeError
            ? 413
            : error instanceof ProjectConflictError
              ? 412
              : error instanceof PartialDeleteError
                ? 409
                : 400;
        void audit('request', 'failed');
        json(response, status, {
          error:
            status === 413
              ? '请求超过传输上限；项目最多 8 MiB，输入模板最多 2 MiB。'
              : error instanceof InputValidationError ||
                  error instanceof UserActionError
                ? error.message
                : '请求无效或操作失败，请检查配置和输入',
          ...(error instanceof InputValidationError
            ? { diagnostics: error.diagnostics.slice(0, 5) }
            : {}),
          ...(error instanceof PartialDeleteError
            ? { onlineStateChanged: true }
            : {}),
        });
      } else response.end();
    });
    pendingRequests.add(operation);
    void operation.then(
      () => pendingRequests.delete(operation),
      () => pendingRequests.delete(operation),
    );
  });
  server.once('listening', () => {
    void consoleCache.refresh();
    refresh.start();
    backup.start();
  });
  let stopping: Promise<unknown> | undefined;
  closeWithDrain(
    server,
    async () => {
      await stopping;
      await Promise.allSettled([...pendingRequests]);
      await updateQueue;
      await consoleCache.close();
      await auditQueue;
      access.close();
    },
    () => {
      stopping = Promise.all([refresh.stop(), backup.stop()]);
    },
  );
  return server;
}
