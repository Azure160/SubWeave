import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { ensureLocalInstallation } from './initialize.js';
import { prepareProjectSave, readProjectState } from './project-save.js';

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0))
    await rm(root, { recursive: true, force: true });
});
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'subweave-stage-save-'));
  roots.push(root);
  const data = join(root, 'data'),
    config = join(root, 'config');
  const installation = await ensureLocalInstallation(config, data);
  const state = await readProjectState(installation.projectPath);
  return { data, config, path: installation.projectPath, ...state };
}
it('stages without changing the live file and commits once', async () => {
  const test = await setup();
  const next = test.content.replace('通用配置', '新的通用名称');
  const prepared = await prepareProjectSave(
    test.path,
    test.data,
    next,
    test.etag,
  );
  expect(prepared).toBeDefined();
  if (!prepared) throw new Error('fixture missing');
  try {
    expect(await readFile(test.path, 'utf8')).toBe(test.content);
    expect(
      (await readdir(test.config)).filter((name) =>
        name.startsWith('.subweave-'),
      ),
    ).toHaveLength(1);
    expect(await prepared.commit()).toBe('saved');
    expect(await readFile(test.path, 'utf8')).toBe(next);
    expect(await prepared.commit()).toBe('conflict');
  } finally {
    await prepared.discard();
  }
  expect(
    (await readdir(test.config)).filter((name) =>
      name.startsWith('.subweave-'),
    ),
  ).toHaveLength(0);
});
it('does not overwrite an external edit made after staging', async () => {
  const test = await setup();
  const prepared = await prepareProjectSave(
    test.path,
    test.data,
    test.content.replace('通用配置', '待保存名称'),
    test.etag,
  );
  if (!prepared) throw new Error('fixture missing');
  const external = test.content.replace('通用配置', '另一个编辑器的内容');
  try {
    await writeFile(test.path, external);
    expect(await prepared.commit()).toBe('conflict');
    expect(await readFile(test.path, 'utf8')).toBe(external);
  } finally {
    await prepared.discard();
  }
});
it('rejects a stale ETag without creating staged files', async () => {
  const test = await setup();
  expect(
    await prepareProjectSave(test.path, test.data, test.content, 'stale'),
  ).toBeUndefined();
  expect(
    (await readdir(test.config)).filter((name) =>
      name.startsWith('.subweave-'),
    ),
  ).toHaveLength(0);
  expect(await readFile(test.path, 'utf8')).toBe(test.content);
});
