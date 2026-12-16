// 只读升级核对：输出摘要，不输出配置、凭据、节点、token 或发布对象名称。
// 在容器内可用：docker exec -i <容器> node --input-type=module < scripts/inspect-installation.mjs
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const config = resolve(process.env.SUBWEAVE_INSPECT_CONFIG ?? '/config');
const data = resolve(process.env.SUBWEAVE_INSPECT_DATA ?? '/data');
const hash = (value) => createHash('sha256').update(value).digest('hex');
async function directoryDigest(root, optional = false) {
  try {
    const stat = await lstat(root);
    if (!stat.isDirectory() || stat.isSymbolicLink())
      throw new Error('核对目标不是普通目录');
  } catch (error) {
    if (optional && error.code === 'ENOENT')
      return { count: 0, digest: hash(''), missing: true };
    throw error;
  }
  const digest = createHash('sha256');
  let count = 0;
  async function walk(relative) {
    const entries = await readdir(join(root, relative), {
      withFileTypes: true,
    });
    entries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const entry of entries) {
      const path = join(relative, entry.name);
      if (entry.isSymbolicLink()) throw new Error('核对目录不允许符号链接');
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) {
        digest.update(JSON.stringify(path));
        digest.update(hash(await readFile(join(root, path))));
        count++;
      }
    }
  }
  await walk('');
  return { count, digest: digest.digest('hex') };
}
const database = new DatabaseSync(join(data, 'subweave.sqlite'), {
  readOnly: true,
});
try {
  const tables = {};
  for (const name of [
    'releases',
    'publication_pointers',
    'distribution_tokens',
    'approved_projects',
    'source_snapshots',
  ]) {
    const rows = database
      .prepare('SELECT * FROM ' + name + ' ORDER BY 1')
      .all();
    tables[name] = { count: rows.length, digest: hash(JSON.stringify(rows)) };
  }
  console.log(
    JSON.stringify({
      config: await directoryDigest(config),
      artifacts: await directoryDigest(join(data, 'artifacts'), true),
      adminDigest: hash(
        process.env.SUBWEAVE_ADMIN_TOKEN ||
          (await readFile(join(data, 'admin.token'), 'utf8')),
      ),
      pepperDigest: hash(
        process.env.SUBWEAVE_TOKEN_PEPPER
          ? Buffer.from(process.env.SUBWEAVE_TOKEN_PEPPER, 'base64url')
          : await readFile(join(data, 'token.pepper')),
      ),
      tables,
    }),
  );
} finally {
  database.close();
}
