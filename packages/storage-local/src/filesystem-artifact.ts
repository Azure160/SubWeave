import { randomUUID } from 'node:crypto';
import {
  link,
  lstat,
  mkdir,
  open,
  readFile,
  realpath,
  rm,
} from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

import type { ArtifactStore } from '@subweave/release';

const OBJECT_KEY = /^sha256\/[0-9a-f]{2}\/[0-9a-f]{64}\.[a-z0-9]{1,16}$/;

function within(root: string, candidate: string): boolean {
  const path = relative(root, candidate);
  return path === '' || (!path.startsWith('..') && !isAbsolute(path));
}

export class FilesystemArtifactStore implements ArtifactStore {
  readonly #root: string;

  constructor(
    public readonly id: string,
    root: string,
  ) {
    this.#root = resolve(root);
  }

  async #target(objectKey: string): Promise<string> {
    if (!OBJECT_KEY.test(objectKey))
      throw new Error('Invalid artifact object key.');
    await mkdir(this.#root, { recursive: true, mode: 0o700 });
    const root = await realpath(this.#root);
    const target = resolve(root, objectKey);
    if (!within(root, target))
      throw new Error('Artifact path escapes the configured root.');
    const parent = dirname(target);
    await mkdir(parent, { recursive: true, mode: 0o700 });
    const realParent = await realpath(parent);
    if (!within(root, realParent))
      throw new Error('Artifact parent path escapes through a link.');
    return target;
  }

  async putIfAbsent(objectKey: string, bytes: Uint8Array): Promise<void> {
    const target = await this.#target(objectKey);
    const temporary = `${target}.${randomUUID()}.tmp`;
    const handle = await open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      await link(temporary, target);
    } catch (error) {
      if (!(
        error instanceof Error &&
        'code' in error &&
        error.code === 'EEXIST'
      ))
        throw error;
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async remove(objectKey: string): Promise<void> {
    await rm(await this.#target(objectKey), { force: true });
  }

  async get(objectKey: string): Promise<Uint8Array | undefined> {
    const target = await this.#target(objectKey);
    try {
      const metadata = await lstat(target);
      if (!metadata.isFile() || metadata.isSymbolicLink()) return undefined;
      return new Uint8Array(await readFile(target));
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        return undefined;
      throw error;
    }
  }
}
