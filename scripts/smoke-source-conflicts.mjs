/* global document, innerWidth */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { ensureLocalInstallation } from '../apps/control/dist/initialize.js';
import { createUnifiedServer } from '../apps/control/dist/all.js';
import { openLocalRuntime } from '../apps/cli/dist/runtime.js';
import {
  createCommonConfiguration,
  importBaseConfiguration,
} from '../packages/project/dist/index.js';
const require = createRequire(
  new URL('../apps/control/package.json', import.meta.url),
);
const { stringify } = require('yaml');

// Entirely isolated installation: never connects to the user's Docker instance.
process.env.SUBWEAVE_REFRESH_INTERVAL_SECONDS = '0';
process.env.SUBWEAVE_BACKUP_INTERVAL_SECONDS = '0';
const root = await mkdtemp(join(tmpdir(), 'subweave-source-conflicts-'));
const config = join(root, 'config'),
  data = join(root, 'data');
const installation = await ensureLocalInstallation(config, data);
const local =
  'proxies: [{name: Local, type: ss, server: 203.0.113.1, port: 443, cipher: aes-128-gcm, password: fake}]\nproxy-groups: [{name: Main, type: select, proxies: [Local]}]\nrules: ["MATCH,Main"]\n';
const remote =
  'proxies: [{name: Same, type: ss, server: 203.0.113.1, port: 443, cipher: aes-128-gcm, password: different}, {name: OtherPort, type: ss, server: 203.0.113.1, port: 8443, cipher: aes-128-gcm, password: different}]\n';
const doc = createCommonConfiguration(importBaseConfiguration(local).document);
// A blocked URL with a valid cache exercises safe fallback without an upstream.
const url = 'https://127.0.0.1/blocked-test';
doc.sources.push({
  id: 'remote',
  name: '测试外部来源',
  priority: -10,
  type: 'url',
  url,
  staleIfErrorSeconds: 86400,
});
doc.profiles.find((profile) => profile.common).sourceIds.values.push('remote');
const profile = doc.profiles.find((profile) => !profile.common);
delete profile.nodeSelection;
await writeFile(installation.projectPath, stringify(doc));
const runtime = await openLocalRuntime(data);
await runtime.snapshots.put({
  id: 'fixture',
  sourceId: 'remote',
  fetchedAt: new Date().toISOString(),
  requestedUrl: url,
  finalUrl: url,
  content: remote,
  usage: { usedBytes: '1073741824', totalBytes: '4294967296' },
  contentHash: createHash('sha256').update(remote).digest('hex'),
});
runtime.snapshots.close();
runtime.database.close();
const server = await createUnifiedServer({
  configDirectory: config,
  dataDirectory: data,
  adminToken: installation.adminToken,
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
});
const page = await browser.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('dialog', (dialog) => dialog.accept());
const ready = () =>
  page.waitForFunction(() => !document.querySelector('#reload')?.disabled);
try {
  await page.goto(origin + '/admin/');
  await page
    .getByLabel('登录密钥', { exact: true })
    .fill(installation.adminToken);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.locator('#workspace').waitFor({ state: 'visible' });
  await ready();
  for (const [policy, count, ignored] of [
    ['none', 3, 0],
    ['ip', 1, 2],
    ['ip-port', 2, 1],
  ]) {
    await page
      .getByRole('navigation')
      .getByRole('link', { name: '来源与用量', exact: true })
      .click();
    const card = page
      .locator('#sources-view [data-source-card]')
      .filter({ hasText: '测试外部来源' });
    await card.getByText('原始节点', { exact: true }).waitFor();
    await card.getByText('1.00 GiB / 4.00 GiB').waitFor();
    assert.equal(
      await card.getByRole('progressbar').evaluate((bar) => bar.position),
      0.25,
    );
    await card.getByRole('button', { name: '来源设置', exact: true }).click();
    await card.getByLabel('冲突处理', { exact: true }).selectOption(policy);
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/composition') &&
        response.request().method() === 'POST',
    );
    await card
      .getByRole('button', { name: '保存来源设置', exact: true })
      .click();
    assert.equal((await saved).status(), 200);
    await ready();
    await page
      .getByRole('navigation')
      .getByRole('link', { name: '节点库', exact: true })
      .click();
    await page.locator('.node-row').first().waitFor();
    assert.equal(
      await page.locator('.node-row').count(),
      3,
      '重复项保留可查看',
    );
    assert.equal(
      await page.locator('.node-row[data-duplicate="true"]').count(),
      ignored,
    );
    assert.equal(await page.locator('.duplicate-badge').count(), ignored);
    if (ignored) {
      const duplicate = page
        .locator('.node-row[data-duplicate="true"]')
        .first();
      assert.ok(
        await duplicate.getByText('重复 · 已忽略', { exact: true }).isVisible(),
      );
      assert.ok((await duplicate.innerText()).includes('保留：Local'));
      assert.ok((await duplicate.innerText()).includes('因冲突未启用'));
    }
    const current = await fetch(origin + '/api/composition', {
      headers: { authorization: 'Bearer ' + installation.adminToken },
    });
    const etag = current.headers.get('etag');
    const snapshot = await current.json();
    assert.equal(
      JSON.parse(snapshot.documentJson).sources.find(
        (source) => source.id === 'remote',
      ).conflictPolicy,
      policy,
    );
    const response = await fetch(origin + '/api/preview', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + installation.adminToken,
        'content-type': 'application/json',
        'if-match': etag,
      },
      body: JSON.stringify({ profileId: profile.id }),
    });
    assert.equal(response.status, 200);
    const preview = await response.json();
    assert.equal(preview.nodeCount, count);
    assert.equal(preview.deduplicatedNodeCount, ignored);
    const statuses = await (
      await fetch(origin + '/api/sources/status', {
        headers: { authorization: 'Bearer ' + installation.adminToken },
      })
    ).json();
    assert.equal(statuses.nodeConflicts.length, ignored);
    await page.getByRole('link', { name: '全部订阅', exact: true }).click();
    await page.getByRole('button', { name: '打开订阅', exact: true }).click();
    await page.getByRole('button', { name: '检查并预览', exact: true }).click();
    await ready();
    assert.ok(
      await page.getByText(count + ' 个输出节点', { exact: false }).isVisible(),
    );
    if (ignored)
      assert.ok(
        await page
          .getByText('按冲突处理设置忽略了 ' + ignored + ' 个重复节点', {
            exact: false,
          })
          .isVisible(),
      );
  }
  await page.getByRole('link', { name: '节点库', exact: true }).click();
  await page.getByRole('button', { name: '导入内容', exact: true }).click();
  const dialog = page.getByRole('dialog');
  assert.equal(
    await dialog.getByLabel('冲突处理', { exact: true }).isVisible(),
    false,
  );
  await dialog.getByLabel('输入方式', { exact: true }).selectOption('url');
  assert.equal(
    await dialog.getByLabel('冲突处理', { exact: true }).inputValue(),
    'none',
  );
  await dialog.getByLabel('冲突处理', { exact: true }).selectOption('ip-port');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 2,
    ),
  );
  await dialog.getByRole('button', { name: '关闭导入', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page
    .getByRole('navigation')
    .getByRole('link', { name: '来源与用量', exact: true })
    .click();
  const sourceCard = page
    .locator('#sources-view [data-source-card]')
    .filter({ hasText: '测试外部来源' });
  await sourceCard.waitFor();
  await sourceCard
    .getByRole('button', { name: '来源设置', exact: true })
    .click();
  const deleted = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/composition') &&
      response.request().method() === 'POST',
  );
  await sourceCard
    .getByRole('button', { name: '删除来源', exact: true })
    .click();
  assert.equal((await deleted).status(), 200);
  await ready();
  await page.getByRole('link', { name: '节点库', exact: true }).click();
  await page.locator('.node-row').first().waitFor();
  assert.equal(await page.locator('.node-row').count(), 1);
  assert.equal(
    await page
      .locator('#sources-view [data-source-card]')
      .filter({ hasText: '测试外部来源' })
      .count(),
    0,
  );
  const afterDeletion = await fetch(origin + '/api/composition', {
    headers: { authorization: 'Bearer ' + installation.adminToken },
  });
  const afterDocument = JSON.parse((await afterDeletion.json()).documentJson);
  assert.equal(afterDocument.sources.length, 1);
  assert.deepEqual(afterDocument.trafficRules, doc.trafficRules);
  assert.deepEqual(afterDocument.trafficRuleGroups, doc.trafficRuleGroups);
  assert.deepEqual(errors, []);
  console.log(
    '来源冲突浏览器验证通过：三种选项保存、重复行可见标记及保留项、真实 API 输出与去重数量、导入默认值、窄屏、断网来源快照删除与原路由保留；用户实例未改动。',
  );
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
  if (basename(root).startsWith('subweave-source-conflicts-'))
    await rm(root, { recursive: true });
}
