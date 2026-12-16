import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

import type {
  DistributionTokenRecord,
  DistributionTokenStore,
  PublicationPointer,
  ReleaseManifest,
  ReleaseStore,
} from '@subweave/release';

interface JsonRow {
  readonly json: string;
}

interface PointerRow {
  readonly publication_id: string;
  readonly active_release_id: string | null;
  readonly previous_release_id: string | null;
  readonly sequence: number;
}

interface ApprovedProject {
  readonly publication_id: string;
  readonly profile_id: string;
  readonly sealed_project: string;
}

export class SqliteReleaseStore
  implements ReleaseStore, DistributionTokenStore, Disposable
{
  readonly #database: DatabaseSync;

  constructor(databasePath: string) {
    const resolved = resolve(databasePath);
    mkdirSync(dirname(resolved), { recursive: true, mode: 0o700 });
    this.#database = new DatabaseSync(resolved);
    this.#database.exec(
      'PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;',
    );
    this.#database.exec(`
      CREATE TABLE IF NOT EXISTS releases (
        id TEXT PRIMARY KEY,
        json TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS publication_pointers (
        publication_id TEXT PRIMARY KEY,
        active_release_id TEXT,
        previous_release_id TEXT,
        sequence INTEGER NOT NULL CHECK (sequence >= 0)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS release_publication_sequence ON releases
        (json_extract(json, '$.publicationId'), json_extract(json, '$.sequence') DESC);
      CREATE TABLE IF NOT EXISTS distribution_tokens (
        prefix TEXT PRIMARY KEY,
        json TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pending_artifact_cleanup (
        object_key TEXT PRIMARY KEY
      ) STRICT;
      CREATE TABLE IF NOT EXISTS approved_projects (
        publication_id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        sealed_project TEXT NOT NULL
      ) STRICT;
    `);
  }

  getRelease(releaseId: string): Promise<ReleaseManifest | undefined> {
    const row = this.#database
      .prepare('SELECT json FROM releases WHERE id = ?')
      .get(releaseId) as JsonRow | undefined;
    return Promise.resolve(
      row ? (JSON.parse(row.json) as ReleaseManifest) : undefined,
    );
  }

  putRelease(release: ReleaseManifest): Promise<void> {
    this.#database
      .prepare(
        'INSERT INTO releases (id, json) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json',
      )
      .run(release.id, JSON.stringify(release));
    return Promise.resolve();
  }

  #readPointer(publicationId: string): PublicationPointer {
    const row = this.#database
      .prepare(
        'SELECT publication_id, active_release_id, previous_release_id, sequence FROM publication_pointers WHERE publication_id = ?',
      )
      .get(publicationId) as PointerRow | undefined;
    return row
      ? {
          publicationId: row.publication_id,
          activeReleaseId: row.active_release_id,
          previousReleaseId: row.previous_release_id,
          sequence: row.sequence,
        }
      : {
          publicationId,
          activeReleaseId: null,
          previousReleaseId: null,
          sequence: 0,
        };
  }

  getPointer(publicationId: string): Promise<PublicationPointer> {
    return Promise.resolve(this.#readPointer(publicationId));
  }

  compareAndSwapPointer(
    publicationId: string,
    expectedActiveReleaseId: string | null,
    next: PublicationPointer,
    approval?: { profileId: string; sealedProject: string },
    expectedApproval?: string,
    clearApproval = false,
    mutation?: {
      readonly expectedSequence?: number;
    },
  ): Promise<boolean> {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const current = this.#readPointer(publicationId);
      const existingApproval =
        expectedApproval === undefined
          ? undefined
          : this.#database
              .prepare(
                'SELECT sealed_project FROM approved_projects WHERE publication_id = ?',
              )
              .get(publicationId);
      if (
        current.activeReleaseId !== expectedActiveReleaseId ||
        (mutation?.expectedSequence !== undefined &&
          current.sequence !== mutation.expectedSequence) ||
        (expectedApproval !== undefined &&
          existingApproval?.sealed_project !== expectedApproval)
      ) {
        this.#database.exec('ROLLBACK');
        return Promise.resolve(false);
      }
      this.#database
        .prepare(
          `INSERT INTO publication_pointers
            (publication_id, active_release_id, previous_release_id, sequence)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(publication_id) DO UPDATE SET
             active_release_id = excluded.active_release_id,
             previous_release_id = excluded.previous_release_id,
             sequence = excluded.sequence`,
        )
        .run(
          next.publicationId,
          next.activeReleaseId,
          next.previousReleaseId,
          next.sequence,
        );
      if (approval)
        this.#database
          .prepare(
            `INSERT INTO approved_projects
          (publication_id, profile_id, sealed_project) VALUES (?, ?, ?)
          ON CONFLICT(publication_id) DO UPDATE SET
          profile_id = excluded.profile_id, sealed_project = excluded.sealed_project`,
          )
          .run(publicationId, approval.profileId, approval.sealedProject);
      if (clearApproval)
        this.#database
          .prepare('DELETE FROM approved_projects WHERE publication_id = ?')
          .run(publicationId);
      this.#database.exec('COMMIT');
      return Promise.resolve(true);
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  listApprovedProjects(): readonly ApprovedProject[] {
    return this.#database
      .prepare(
        `SELECT publication_id, profile_id, sealed_project
      FROM approved_projects ORDER BY publication_id`,
      )
      .all() as unknown as ApprovedProject[];
  }

  deletePublication(
    publicationId: string,
    expected: PublicationPointer,
  ): boolean {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const pointer = this.#readPointer(publicationId);
      if (
        pointer.sequence !== expected.sequence ||
        pointer.activeReleaseId !== expected.activeReleaseId
      ) {
        this.#database.exec('ROLLBACK');
        return false;
      }
      // Keep only content hashes for cleanup retries, never a restorable publication.
      this.#database
        .prepare(
          `
        INSERT OR IGNORE INTO pending_artifact_cleanup
        SELECT json_extract(replica.value, '$.objectKey')
        FROM releases r, json_each(r.json, '$.artifacts') artifact,
             json_each(artifact.value, '$.replicas') replica
        WHERE json_extract(r.json, '$.publicationId') = ?
          AND json_extract(replica.value, '$.storeId') = 'local'
      `,
        )
        .run(publicationId);
      for (const sql of [
        "DELETE FROM distribution_tokens WHERE json_extract(json, '$.publicationId') = ?",
        'DELETE FROM approved_projects WHERE publication_id = ?',
        'DELETE FROM publication_pointers WHERE publication_id = ?',
        "DELETE FROM releases WHERE json_extract(json, '$.publicationId') = ?",
      ])
        this.#database.prepare(sql).run(publicationId);
      this.#database.exec('COMMIT');
      return true;
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  // Called under the same project lock as publishing. Other subscriptions
  // (including their inactive revisions) can reference identical bytes.
  async cleanArtifacts(remove: (key: string) => Promise<void>) {
    const pending = this.#database
      .prepare('SELECT object_key FROM pending_artifact_cleanup')
      .all();
    if (!pending.length) return;
    const retained = new Set(
      this.#database
        .prepare(
          `
      SELECT DISTINCT json_extract(replica.value, '$.objectKey') AS object_key
      FROM releases r, json_each(r.json, '$.artifacts') artifact,
           json_each(artifact.value, '$.replicas') replica
      WHERE json_extract(replica.value, '$.storeId') = 'local'
    `,
        )
        .all()
        .map((row) => row.object_key),
    );
    const done = this.#database.prepare(
      'DELETE FROM pending_artifact_cleanup WHERE object_key = ?',
    );
    for (const { object_key: key } of pending) {
      if (typeof key !== 'string') throw new Error('Invalid cleanup key');
      if (!retained.has(key)) await remove(key);
      done.run(key);
    }
  }

  listPublications() {
    return this.#database
      .prepare(
        `SELECT p.*, a.publication_id IS NOT NULL AS refreshing
      FROM publication_pointers p LEFT JOIN approved_projects a USING (publication_id)
      ORDER BY p.publication_id`,
      )
      .all() as unknown as readonly (PointerRow & {
      readonly refreshing: number;
    })[];
  }

  listReleases(publicationId: string): readonly ReleaseManifest[] {
    const rows = this.#database
      .prepare(
        `SELECT json FROM releases
      WHERE json_extract(json, '$.publicationId') = ?
      ORDER BY json_extract(json, '$.sequence') DESC LIMIT 30`,
      )
      .all(publicationId) as unknown as readonly JsonRow[];
    return rows.map(({ json }) => JSON.parse(json) as ReleaseManifest);
  }

  getByPrefix(prefix: string): Promise<DistributionTokenRecord | undefined> {
    const row = this.#database
      .prepare('SELECT json FROM distribution_tokens WHERE prefix = ?')
      .get(prefix) as JsonRow | undefined;
    return Promise.resolve(
      row ? (JSON.parse(row.json) as DistributionTokenRecord) : undefined,
    );
  }

  listByPublication(
    publicationId: string,
  ): Promise<readonly DistributionTokenRecord[]> {
    const rows = this.#database
      .prepare('SELECT json FROM distribution_tokens')
      .all() as unknown as readonly JsonRow[];
    return Promise.resolve(
      rows
        .map(({ json }) => JSON.parse(json) as DistributionTokenRecord)
        .filter((record) => record.publicationId === publicationId),
    );
  }

  put(record: DistributionTokenRecord): Promise<void> {
    this.#database
      .prepare(
        'INSERT INTO distribution_tokens (prefix, json) VALUES (?, ?) ON CONFLICT(prefix) DO UPDATE SET json = excluded.json',
      )
      .run(record.prefix, JSON.stringify(record));
    return Promise.resolve();
  }

  revokeByPrefix(prefix: string, revokedAt: string): Promise<boolean> {
    const record = this.getByPrefix(prefix);
    return record.then((value) => {
      if (!value) return false;
      this.#database
        .prepare('UPDATE distribution_tokens SET json = ? WHERE prefix = ?')
        .run(JSON.stringify({ ...value, revokedAt }), prefix);
      return true;
    });
  }

  close(): void {
    this.#database.close();
  }

  backup(path: string): Promise<number> {
    return backup(this.#database, resolve(path));
  }

  [Symbol.dispose](): void {
    this.close();
  }
}
