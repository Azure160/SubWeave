import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseSchedule, type TaskSchedule } from './tasks.js';

export const ACCESS_SCOPES = ['read', 'write', 'publish', 'security'] as const;
export type AccessScope = (typeof ACCESS_SCOPES)[number];
export interface AccessPrincipal {
  keyId: string;
  kind: 'login' | 'api';
  name: string;
  scopes: AccessScope[];
  sessionDigest?: string;
}
interface KeyRow {
  id: string;
  name: string;
  kind: 'login' | 'api';
  digest: string;
  scopes: string;
  created_at: number;
  expires_at: number | null;
  revoked_at: number | null;
  last_used_at: number | null;
}
interface SessionRow {
  digest: string;
  key_id: string;
  expires_at: number;
}
const digest = (value: string) =>
  createHash('sha256')
    .update('subweave/access/v1\0')
    .update(value)
    .digest('hex');
const valid = (row: KeyRow, now: number) =>
  row.revoked_at === null && (row.expires_at === null || row.expires_at > now);

/** High-entropy random keys, stored as domain-separated SHA-256 verifiers only. */
export class AccessStore {
  readonly #database: DatabaseSync;
  constructor(path: string, bootstrapKey: string) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.#database = new DatabaseSync(path);
    this.#database.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS management_meta (id TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS management_keys (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('login','api')),
        digest TEXT NOT NULL UNIQUE, scopes TEXT NOT NULL, created_at INTEGER NOT NULL,
        expires_at INTEGER, revoked_at INTEGER, last_used_at INTEGER
      ) STRICT;
      CREATE TABLE IF NOT EXISTS management_sessions (digest TEXT PRIMARY KEY, key_id TEXT NOT NULL, expires_at INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS management_sessions_key ON management_sessions(key_id);`);
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      if (
        !this.#database
          .prepare("SELECT id FROM management_meta WHERE id='bootstrap-v1'")
          .get()
      ) {
        this.#insert('初始登录密钥（本机恢复入口）', 'login', bootstrapKey, [
          ...ACCESS_SCOPES,
        ]);
        this.#database
          .prepare(
            "INSERT INTO management_meta VALUES ('bootstrap-v1','migrated')",
          )
          .run();
      }
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      this.#database.close();
      throw error;
    }
  }
  #insert(
    name: string,
    kind: 'login' | 'api',
    secret: string,
    scopes: readonly AccessScope[],
    expiresAt?: number,
  ) {
    const id = randomUUID();
    this.#database
      .prepare(
        'INSERT INTO management_keys (id,name,kind,digest,scopes,created_at,expires_at) VALUES (?,?,?,?,?,?,?)',
      )
      .run(
        id,
        name,
        kind,
        digest(secret),
        JSON.stringify(scopes),
        Date.now(),
        expiresAt ?? null,
      );
    return id;
  }
  authenticate(secret: string, now = Date.now()): AccessPrincipal | undefined {
    if (secret.length < 32 || secret.length > 256) return undefined;
    const hash = digest(secret);
    const session = this.#database
      .prepare('SELECT * FROM management_sessions WHERE digest=?')
      .get(hash) as SessionRow | undefined;
    const row = (
      session
        ? this.#database
            .prepare('SELECT * FROM management_keys WHERE id=?')
            .get(session.key_id)
        : this.#database
            .prepare('SELECT * FROM management_keys WHERE digest=?')
            .get(hash)
    ) as KeyRow | undefined;
    if (!row || !valid(row, now) || (session && session.expires_at <= now))
      return undefined;
    if (row.last_used_at === null || row.last_used_at < now - 60_000)
      this.#database
        .prepare('UPDATE management_keys SET last_used_at=? WHERE id=?')
        .run(now, row.id);
    return {
      keyId: row.id,
      kind: row.kind,
      name: row.name,
      scopes: JSON.parse(row.scopes) as AccessScope[],
      ...(session ? { sessionDigest: hash } : {}),
    };
  }
  login(secret: string, now = Date.now()) {
    const principal = this.authenticate(secret, now);
    if (principal?.kind !== 'login' || principal.sessionDigest)
      return undefined;
    this.#database
      .prepare('DELETE FROM management_sessions WHERE expires_at<=?')
      .run(now);
    this.#database
      .prepare(
        'DELETE FROM management_sessions WHERE key_id=? AND digest NOT IN (SELECT digest FROM management_sessions WHERE key_id=? ORDER BY expires_at DESC LIMIT 19)',
      )
      .run(principal.keyId, principal.keyId);
    const session = randomBytes(32).toString('base64url');
    const expiresAt = now + 60 * 60 * 1000;
    this.#database
      .prepare('INSERT INTO management_sessions VALUES (?,?,?)')
      .run(digest(session), principal.keyId, expiresAt);
    return { session, expiresAt: new Date(expiresAt).toISOString() };
  }
  logout(principal: AccessPrincipal) {
    if (principal.sessionDigest)
      this.#database
        .prepare('DELETE FROM management_sessions WHERE digest=?')
        .run(principal.sessionDigest);
  }
  list() {
    const rows = this.#database
      .prepare('SELECT * FROM management_keys ORDER BY created_at,id')
      .all() as unknown as KeyRow[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      scopes: JSON.parse(row.scopes) as AccessScope[],
      createdAt: new Date(row.created_at).toISOString(),
      expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
      revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
      lastUsedAt: row.last_used_at
        ? new Date(row.last_used_at).toISOString()
        : null,
    }));
  }
  create(
    input: {
      name: unknown;
      kind: unknown;
      scopes?: unknown;
      expiresAt?: unknown;
    },
    actor: AccessPrincipal,
  ) {
    if (
      typeof input.name !== 'string' ||
      !input.name.trim() ||
      input.name.length > 100 ||
      !['login', 'api'].includes(String(input.kind))
    )
      throw new Error('名称或密钥类型无效');
    const kind = input.kind as 'login' | 'api';
    const scopes = kind === 'login' ? [...ACCESS_SCOPES] : input.scopes;
    if (
      !Array.isArray(scopes) ||
      !scopes.length ||
      scopes.some(
        (scope: unknown) =>
          !ACCESS_SCOPES.includes(scope as AccessScope) ||
          !actor.scopes.includes(scope as AccessScope),
      )
    )
      throw new Error('权限无效，不能授予自己没有的权限');
    const expiresAt =
      input.expiresAt === undefined
        ? undefined
        : typeof input.expiresAt === 'string'
          ? Date.parse(input.expiresAt)
          : NaN;
    if (
      expiresAt !== undefined &&
      (!Number.isFinite(expiresAt) ||
        expiresAt <= Date.now() ||
        expiresAt > Date.now() + 5 * 365 * 86400_000)
    )
      throw new Error('到期时间需在未来五年内');
    if (this.list().filter((row) => !row.revokedAt).length >= 200)
      throw new Error('有效密钥数量已达上限');
    const secret = randomBytes(32).toString('base64url');
    const id = this.#insert(
      input.name.trim(),
      kind,
      secret,
      [...new Set(scopes as AccessScope[])],
      expiresAt,
    );
    return { id, secret };
  }
  revoke(id: string, now = Date.now()) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const row = this.#database
        .prepare('SELECT * FROM management_keys WHERE id=?')
        .get(id) as KeyRow | undefined;
      if (!row) throw new Error('密钥不存在');
      if (row.kind === 'login' && valid(row, now)) {
        const count = this.#database
          .prepare(
            "SELECT count(*) AS n FROM management_keys WHERE kind='login' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>?)",
          )
          .get(now) as { n: number };
        if (count.n <= 1)
          throw new Error('不能撤销最后一把有效登录密钥，请先创建并保管新密钥');
      }
      this.#database
        .prepare(
          'UPDATE management_keys SET revoked_at=COALESCE(revoked_at,?) WHERE id=?',
        )
        .run(now, id);
      this.#database
        .prepare('DELETE FROM management_sessions WHERE key_id=?')
        .run(id);
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }
  recover() {
    const secret = randomBytes(32).toString('base64url');
    const id = this.#insert('本机恢复登录密钥', 'login', secret, [
      ...ACCESS_SCOPES,
    ]);
    return { id, secret };
  }
  taskSchedule(): TaskSchedule {
    const row = this.#database
      .prepare("SELECT value FROM management_meta WHERE id='task-schedule-v1'")
      .get();
    return row
      ? parseSchedule(JSON.parse(String(row.value)))
      : { refresh: null, backup: null };
  }
  saveTaskSchedule(schedule: TaskSchedule) {
    this.#database
      .prepare(
        "INSERT OR REPLACE INTO management_meta (id,value) VALUES ('task-schedule-v1',?)",
      )
      .run(JSON.stringify(schedule));
  }
  close() {
    this.#database.close();
  }
}

export function requiredScope(method: string, path: string): AccessScope {
  if (
    path.startsWith('/api/access') ||
    path.startsWith('/api/backups') ||
    path === '/api/tasks/schedule'
  )
    return 'security';
  if (
    path === '/api/auth/me' ||
    method === 'GET' ||
    method === 'HEAD' ||
    ['/api/preview', '/api/compile'].includes(path)
  )
    return 'read';
  if (
    [
      '/api/confirm',
      '/api/publish',
      '/api/publications',
      '/api/links',
      '/api/tokens',
      '/api/tasks/refresh',
    ].includes(path) ||
    path.startsWith('/api/tokens/')
  )
    return 'publish';
  return 'write';
}
