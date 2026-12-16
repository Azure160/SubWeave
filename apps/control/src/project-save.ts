import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { MAX_PROJECT_BYTES, projectDocumentSchema } from '@subweave/project';
import { parse } from 'yaml';
import { UserActionError } from './input-error.js';

export async function readProjectState(path: string) {
  const content = await readFile(path, 'utf8');
  return {
    content,
    etag: `"${createHash('sha256').update(content).digest('hex')}"`,
  };
}

export interface PreparedProjectSave {
  commit(): Promise<'saved' | 'conflict'>;
  discard(): Promise<void>;
}

/** Stage all ordinary filesystem work before a destructive operation. */
export async function prepareProjectSave(
  path: string,
  dataDirectory: string,
  content: string,
  expectedEtag: string | undefined,
): Promise<PreparedProjectSave | undefined> {
  if (Buffer.byteLength(content) > MAX_PROJECT_BYTES)
    throw new UserActionError('项目文件超过 8 MiB，未保存。');
  const current = await readProjectState(path);
  if (!expectedEtag || expectedEtag !== current.etag) return undefined;
  const parsed: unknown = parse(content, {
    maxAliasCount: 20,
    uniqueKeys: true,
  });
  projectDocumentSchema.parse(parsed);
  const revisions = join(resolve(dataDirectory), 'project-revisions');
  await mkdir(revisions, { recursive: true, mode: 0o700 });
  await writeFile(
    join(revisions, `${current.etag.slice(1, -1)}.yaml`),
    current.content,
    { encoding: 'utf8', flag: 'wx', mode: 0o600 },
  ).catch((error: unknown) => {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
      throw error;
  });
  const temporary = join(dirname(path), `.subweave-${randomUUID()}.tmp`);
  const discard = async () => {
    await rm(temporary, { force: true });
  };
  try {
    const handle = await open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(content, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch (error) {
    await discard().catch(() => undefined);
    throw error;
  }
  let committed = false;
  return {
    async commit() {
      if (committed || (await readProjectState(path)).etag !== current.etag)
        return 'conflict';
      await rename(temporary, path);
      committed = true;
      return 'saved';
    },
    discard,
  };
}
