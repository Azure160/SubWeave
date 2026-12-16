import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { SourceSnapshot, SourceSnapshotStore } from '@subweave/source';

interface SnapshotRow {
  readonly source_id: string;
  readonly envelope: string;
}

interface Envelope {
  readonly version: number;
  readonly iv: string;
  readonly ciphertext: string;
  readonly tag: string;
}

function deriveKey(secret: Uint8Array): Buffer {
  if (secret.byteLength < 32)
    throw new Error(
      'Snapshot encryption secret must contain at least 32 bytes.',
    );
  return Buffer.from(
    hkdfSync(
      'sha256',
      secret,
      new Uint8Array(),
      'SubWeave source snapshot encryption v1',
      32,
    ),
  );
}

export class EncryptedSqliteSourceSnapshotStore
  implements SourceSnapshotStore, Disposable
{
  readonly #database: DatabaseSync;
  readonly #key: Buffer;

  constructor(databasePath: string, secret: Uint8Array) {
    const resolved = resolve(databasePath);
    mkdirSync(dirname(resolved), { recursive: true, mode: 0o700 });
    this.#database = new DatabaseSync(resolved);
    this.#database.exec(
      'PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;',
    );
    this.#database.exec(`
      CREATE TABLE IF NOT EXISTS source_snapshots (
        source_id TEXT PRIMARY KEY,
        snapshot_id TEXT NOT NULL,
        envelope TEXT NOT NULL
      ) STRICT;
    `);
    this.#key = deriveKey(secret);
  }

  #encrypt(snapshot: SourceSnapshot): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.#key, iv);
    cipher.setAAD(Buffer.from(snapshot.sourceId, 'utf8'));
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(snapshot), 'utf8'),
      cipher.final(),
    ]);
    const envelope: Envelope = {
      version: 1,
      iv: iv.toString('base64url'),
      ciphertext: ciphertext.toString('base64url'),
      tag: cipher.getAuthTag().toString('base64url'),
    };
    return JSON.stringify(envelope);
  }

  #decrypt(sourceId: string, serialized: string): SourceSnapshot {
    const envelope = JSON.parse(serialized) as Envelope;
    if (envelope.version !== 1)
      throw new Error('Unsupported snapshot envelope.');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.#key,
      Buffer.from(envelope.iv, 'base64url'),
    );
    decipher.setAAD(Buffer.from(sourceId, 'utf8'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64url'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    const snapshot = JSON.parse(plaintext) as SourceSnapshot;
    if (snapshot.sourceId !== sourceId)
      throw new Error('Snapshot source binding is invalid.');
    return snapshot;
  }

  getLatest(sourceId: string): Promise<SourceSnapshot | undefined> {
    const row = this.#database
      .prepare(
        'SELECT source_id, envelope FROM source_snapshots WHERE source_id = ?',
      )
      .get(sourceId) as SnapshotRow | undefined;
    return Promise.resolve().then(() =>
      row ? this.#decrypt(row.source_id, row.envelope) : undefined,
    );
  }

  put(snapshot: SourceSnapshot): Promise<void> {
    this.#database
      .prepare(
        `INSERT INTO source_snapshots (source_id, snapshot_id, envelope)
         VALUES (?, ?, ?)
         ON CONFLICT(source_id) DO UPDATE SET
           snapshot_id = excluded.snapshot_id,
           envelope = excluded.envelope`,
      )
      .run(snapshot.sourceId, snapshot.id, this.#encrypt(snapshot));
    return Promise.resolve();
  }

  close(): void {
    this.#database.close();
  }

  [Symbol.dispose](): void {
    this.close();
  }
}
