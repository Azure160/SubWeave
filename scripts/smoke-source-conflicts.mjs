/* global document, innerWidth, location, getComputedStyle */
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
      .getByRole('link', { name: '节点库', exact: true })
      .click();
    const card = page
      .locator('#sources-view [data-source-card]')
      .filter({ hasText: '测试外部来源' });
    await card.getByText('原始节点', { exact: true }).waitFor();
    await card.getByText('1.00 GiB / 4.00 GiB').waitFor();
    await card.getByText('剩余 3.00 GiB').waitFor();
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
    .getByRole('link', { name: '节点库', exact: true })
    .click();
  // The original source deep link and the node menu now lead to one view.
  await page.evaluate(() => {
    location.hash = 'sources';
  });
  await page
    .locator('#main-navigation a[href="#nodes"][aria-current="page"]')
    .waitFor();
  const localCard = page.locator('[data-source-card="base-nodes"]');
  await localCard
    .getByRole('button', { name: '来源设置', exact: true })
    .click();
  assert.equal(
    await localCard.getByRole('button', { name: '删除来源' }).count(),
    0,
  );
  await localCard
    .getByRole('button', { name: '来源设置', exact: true })
    .click();
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole('button', { name: '新建本地分组' }).click();
  await page.getByLabel('本地分组名称', { exact: true }).fill('第二组');
  await page.getByRole('button', { name: '创建分组', exact: true }).click();
  const second = page
    .locator('[data-source-card]')
    .filter({ hasText: '第二组' });
  await second.waitFor();
  await ready();
  const localId = await second.getAttribute('data-source-card');
  assert.ok(localId);
  const narrow = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  await narrow();
  await second.getByRole('button', { name: '在此组新增' }).click();
  const create = page.locator('.node-create');
  const choose = (host) => host.getByLabel('存入本地分组', { exact: true });
  const here = second.locator('.group-create');
  await here.getByText('新增节点 · 第二组').waitFor();
  assert.equal(await create.isVisible(), false);
  await narrow();
  await here.getByRole('button', { name: '取消修改' }).click();
  await page.getByRole('button', { name: '粘贴导入' }).click();
  const quick = page.locator('.node-import');
  assert.equal(await choose(quick).inputValue(), localId);
  await quick
    .locator('textarea')
    .fill(
      'proxies: [{name: BatchOnly, type: ss, server: 192.0.2.12, port: 443, cipher: aes-128-gcm, password: dummy}]',
    );
  await quick.getByRole('button', { name: '导入到本地' }).click();
  await page.locator('.node-row').filter({ hasText: 'BatchOnly' }).waitFor();
  await ready();
  await page.getByLabel('节点来源', { exact: true }).selectOption('');
  const remoteNode = page.locator('.node-row[data-source-id="remote"]').first();
  await remoteNode.getByRole('button', { name: '查看 / 复制为本地' }).click();
  await choose(remoteNode).selectOption(localId);
  await remoteNode.getByLabel('节点名称', { exact: true }).fill('CopiedOnly');
  await remoteNode.getByLabel('服务器', { exact: true }).fill('192.0.2.13');
  await remoteNode.getByRole('button', { name: '复制到本地' }).click();
  await page.locator('.node-row').filter({ hasText: 'CopiedOnly' }).waitFor();
  await ready();
  await page.getByRole('button', { name: '新增节点', exact: true }).click();
  assert.equal(await choose(create).inputValue(), 'base-nodes');
  await choose(create).selectOption(localId);
  await create.getByLabel('节点名称', { exact: true }).fill('ManualOnly');
  await create.getByLabel('服务器', { exact: true }).fill('192.0.2.14');
  await create.getByLabel('password', { exact: true }).fill('fixture');
  await create.getByRole('button', { name: '保存节点', exact: true }).click();
  await page.locator('.node-row').filter({ hasText: 'ManualOnly' }).waitFor();
  await ready();
  await narrow();
  const addHere = second.getByRole('button', {
    name: '在此组新增',
    exact: true,
  });
  await second.evaluate((card) => card.scrollIntoView({ block: 'start' }));
  const anchorY = async () => Math.round((await addHere.boundingBox()).y);
  const initialY = await anchorY();
  await addHere.click();
  await here.getByLabel('节点名称', { exact: true }).fill('InlineOnly');
  assert.ok(
    Math.abs((await anchorY()) - initialY) < 3,
    'in-place add keeps group in view',
  );
  await here.getByLabel('服务器', { exact: true }).fill('192.0.2.15');
  await here.getByLabel('password', { exact: true }).fill('fixture');
  await here.getByRole('button', { name: '保存节点', exact: true }).click();
  const inlineRow = page.locator('.node-row').filter({ hasText: 'InlineOnly' });
  await inlineRow.waitFor();
  await ready();
  assert.equal(await inlineRow.getAttribute('data-source-id'), localId);
  assert.ok(
    Math.abs((await anchorY()) - initialY) < 3,
    'after saving, return to the same group position',
  );
  const floating = page.locator('.node-batch');
  const selectGroup = second.getByLabel('全选本组：第二组', { exact: true });
  await selectGroup.check();
  await floating.getByText('已选 4 个节点', { exact: true }).waitFor();
  await narrow();
  assert.equal(
    await floating.evaluate((el) => getComputedStyle(el).position),
    'fixed',
  );
  await remoteNode.locator('.node-pick').check();
  const removeSelected = floating.getByRole('button', {
    name: '删除',
    exact: true,
  });
  assert.ok(await removeSelected.isDisabled());
  await floating.getByRole('button', { name: '取消选择' }).click();
  assert.ok(await floating.isHidden());
  assert.equal(await page.locator('.node-pick:checked').count(), 0);
  for (const action of ['停用', '恢复']) {
    await selectGroup.check();
    await floating.getByRole('button', { name: action, exact: true }).click();
    await floating.waitFor({ state: 'hidden' });
    await ready();
    await inlineRow
      .getByRole('button', {
        name: action === '停用' ? '恢复节点' : '停用节点',
        exact: true,
      })
      .waitFor();
  }
  await inlineRow.locator('.node-pick').check();
  await removeSelected.click();
  await inlineRow.waitFor({ state: 'detached' });
  await ready();
  assert.ok(await floating.isHidden());
  const checkedDoc = JSON.parse(
    (
      await (
        await fetch(origin + '/api/composition', {
          headers: { authorization: 'Bearer ' + installation.adminToken },
        })
      ).json()
    ).documentJson,
  );
  const newContent = checkedDoc.sources.find((s) => s.id === localId).content;
  for (const label of ['ManualOnly', 'BatchOnly', 'CopiedOnly'])
    assert.ok(newContent.includes(label));
  assert.equal(
    checkedDoc.sources.find((s) => s.id === 'base-nodes').content,
    doc.sources[0].content,
  );
  await second.getByRole('button', { name: '来源设置', exact: true }).click();
  await second.getByRole('button', { name: '删除来源', exact: true }).click();
  await second.waitFor({ state: 'detached' });
  await ready();
  await page.setViewportSize({ width: 1440, height: 1080 });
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
    '来源冲突浏览器验证通过：三种选项保存、重复行可见标记及保留项、真实 API 输出与去重数量、导入默认值、窄屏、断网快照复制与删除、默认组保护、组内原地新增、底部批量操作与分组写入隔离；用户实例未改动。',
  );
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
  if (basename(root).startsWith('subweave-source-conflicts-'))
    await rm(root, { recursive: true });
}
