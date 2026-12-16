import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

import { compileLocalProject } from '../apps/cli/dist/runtime.js';

const executable = process.env.SUBWEAVE_MIHOMO;
if (!executable)
  throw new Error('请用 SUBWEAVE_MIHOMO 指定已校验的 Mihomo 内核路径');
const temporary = await mkdtemp(join(tmpdir(), 'subweave-core-'));
try {
  const project = resolve('examples/protocol-matrix.yaml');
  const compilation = await compileLocalProject(
    project,
    undefined,
    join(temporary, 'data'),
  );
  assert.ok(compilation.ok, JSON.stringify(compilation.diagnostics));
  const config = join(temporary, 'config.yaml');
  await writeFile(config, compilation.value.compiled.artifact.content, {
    mode: 0o600,
  });
  const result = spawnSync(executable, ['-t', '-d', temporary, '-f', config], {
    encoding: 'utf8',
    timeout: 30000,
  });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  assert.equal(result.status, 0, '真实 Mihomo 内核拒绝生成配置');
  const document = structuredClone(compilation.value.loaded.document);
  const profile = document.profiles.find(
    (item) => item.id === document.defaultProfile,
  );
  profile.settings = {
    ...profile.settings,
    mode: 'Rule',
    dns: {
      enable: true,
      'enhanced-mode': 'fake-ip',
      nameserver: ['https://1.1.1.1/dns-query', 'tls://8.8.8.8'],
      'default-nameserver': ['1.1.1.1'],
    },
  };
  const withDns = await compileLocalProject(
    project,
    undefined,
    join(temporary, 'data'),
    JSON.stringify(document),
  );
  assert.ok(withDns.ok, JSON.stringify(withDns.diagnostics));
  await writeFile(config, withDns.value.compiled.artifact.content, {
    mode: 0o600,
  });
  assert.equal(
    spawnSync(executable, ['-t', '-d', temporary, '-f', config], {
      encoding: 'utf8',
      timeout: 30000,
    }).status,
    0,
    '真实 Mihomo 内核拒绝 DNS 验收配置',
  );
  profile.settings.dns.enable = 'invalid';
  const invalid = await compileLocalProject(
    project,
    undefined,
    join(temporary, 'data'),
    JSON.stringify(document),
  );
  assert.ok(
    !invalid.ok &&
      invalid.diagnostics.some(
        (item) => item.location?.path === 'settings.dns.enable',
      ),
  );
  console.log(
    '通过：12 种协议和 DNS 设置的真实内核校验，非法 DNS 类型被编译拒绝（不代表节点网络连通测试）',
  );
} finally {
  await rm(temporary, { recursive: true, force: true });
}
