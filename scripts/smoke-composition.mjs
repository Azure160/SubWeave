/* global document, innerWidth */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
const { parse } = createRequire(
  new URL('../apps/control/package.json', import.meta.url),
)('yaml');
import { createUnifiedServer } from '../apps/control/dist/all.js';
import { ensureLocalInstallation } from '../apps/control/dist/initialize.js';

// Entirely isolated fixtures; never attaches to the user's existing Docker volumes.
process.env.SUBWEAVE_REFRESH_INTERVAL_SECONDS = '0';
process.env.SUBWEAVE_BACKUP_INTERVAL_SECONDS = '0';
const root = await mkdtemp(join(tmpdir(), 'subweave-v3-browser-'));
const screenshots = resolve('.review-smoke');
await mkdir(screenshots, { recursive: true });
const installation = await ensureLocalInstallation(
  join(root, 'config'),
  join(root, 'data'),
);
const externalOrigin = process.env.SUBWEAVE_SMOKE_ORIGIN;
if (externalOrigin)
  assert.ok(
    process.env.SUBWEAVE_SMOKE_DISPOSABLE === '1' &&
      process.env.SUBWEAVE_ADMIN_TOKEN &&
      ['127.0.0.1', 'localhost'].includes(new URL(externalOrigin).hostname),
    '只能连接明确标记为可清空的本机隔离实例',
  );
const server = externalOrigin
  ? undefined
  : await createUnifiedServer({
      configDirectory: join(root, 'config'),
      dataDirectory: join(root, 'data'),
      adminToken: installation.adminToken,
    });
if (server) await new Promise((done) => server.listen(0, '127.0.0.1', done));
const address = server?.address();
if (!externalOrigin) assert.ok(address && typeof address !== 'string');
const origin = externalOrigin ?? 'http://127.0.0.1:' + address.port;
const adminToken = externalOrigin
  ? process.env.SUBWEAVE_ADMIN_TOKEN
  : installation.adminToken;
if (externalOrigin) {
  const headers = {
      authorization: 'Bearer ' + adminToken,
      'content-type': 'application/json',
    },
    existing = await fetch(origin + '/api/project', { headers });
  assert.equal(existing.status, 200);
  const reset = await fetch(origin + '/api/project', {
    method: 'PUT',
    headers: { ...headers, 'if-match': existing.headers.get('etag') },
    body: JSON.stringify({
      content: await readFile(installation.projectPath, 'utf8'),
    }),
  });
  assert.equal(reset.status, 200);
}
const browser = await chromium.launch({
  headless: true,
  ...(process.env.SUBWEAVE_BROWSER_CHANNEL
    ? { channel: process.env.SUBWEAVE_BROWSER_CHANNEL }
    : process.platform === 'win32'
      ? { channel: 'msedge' }
      : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
page.setDefaultTimeout(12000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
let dismissNextDialog = false;
page.on('dialog', (dialog) => {
  if (dismissNextDialog) {
    dismissNextDialog = false;
    return dialog.dismiss();
  }
  return dialog.accept();
});
const ready = () =>
  page.waitForFunction(() => !document.querySelector('#reload')?.disabled);
async function readDraft() {
  const response = await fetch(origin + '/api/composition', {
    headers: { authorization: 'Bearer ' + adminToken },
  });
  return JSON.parse((await response.json()).documentJson);
}
const fixture = `mixed-port: 7890
dns: { enable: true, nameserver: [1.1.1.1] }
proxies:
  - { name: Owned-A, type: hysteria2, server: a.example.com, port: 443, password: fake-a }
  - { name: Owned-B, type: hysteria2, server: b.example.com, port: 443, password: fake-b }
  - { name: Owned-C, type: hysteria2, server: c.example.com, port: 443, password: fake-c }
proxy-groups:
  - { name: Main, type: select, proxies: [Owned-A, Owned-B, Owned-C] }
rules:
  - DOMAIN-SUFFIX,example.com,Main
  - MATCH,Main
`;
try {
  await page.goto(origin + '/admin/#nodes');
  await page.getByLabel('登录密钥', { exact: true }).fill(adminToken);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.locator('#workspace').waitFor({ state: 'visible' });
  await ready();
  assert.equal(await page.locator('#main-navigation > a').count(), 8);
  await page.getByRole('button', { name: '导入内容', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('导入名称', { exact: true }).fill('原配置');
  await dialog.getByLabel('配置内容或节点链接', { exact: true }).fill(fixture);
  await dialog.getByLabel('采用内容', { exact: true }).selectOption('base');
  await dialog.getByRole('button', { name: '读取并预览', exact: true }).click();
  await ready();
  await dialog
    .getByRole('button', { name: '确认导入并保存', exact: true })
    .click();
  await dialog.waitFor({ state: 'hidden' });
  await ready();
  assert.equal(await page.locator('.node-row').count(), 3);
  await page.getByRole('link', { name: '全部订阅', exact: true }).click();
  await page.getByRole('button', { name: '新建订阅', exact: true }).click();
  await page.getByLabel('新订阅名称', { exact: true }).fill('A');
  await page.getByRole('button', { name: '创建订阅', exact: true }).click();
  await ready();
  await page.getByRole('button', { name: '检查并预览', exact: true }).click();
  await ready();
  await page
    .getByRole('button', { name: '确认更新并创建链接', exact: true })
    .click();
  await ready();
  const linkA = await page
    .getByLabel('订阅链接（请妥善保管）', { exact: true })
    .inputValue();
  const configA = parse(await (await fetch(linkA)).text());
  assert.equal(configA.proxies.length, 3);
  assert.deepEqual(configA.rules, [
    'DOMAIN-SUFFIX,example.com,Main',
    'MATCH,Main',
  ]);
  await page
    .getByRole('button', { name: '← 返回订阅列表', exact: true })
    .click();
  await page.getByRole('button', { name: '新建订阅', exact: true }).click();
  await page.getByLabel('新订阅名称', { exact: true }).fill('B');
  await page.getByRole('button', { name: '创建订阅', exact: true }).click();
  await ready();
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '订阅管理', exact: true })
    .click();
  await page.getByLabel('订阅名称', { exact: true }).fill('B-未保存');
  dismissNextDialog = true;
  await page.getByRole('link', { name: '节点库', exact: true }).click();
  assert.equal(
    await page.getByLabel('订阅名称', { exact: true }).inputValue(),
    'B-未保存',
  );
  await page
    .locator('form')
    .filter({ has: page.getByLabel('订阅名称', { exact: true }) })
    .getByRole('button', { name: '取消修改', exact: true })
    .click();
  assert.equal(
    await page.getByLabel('订阅名称', { exact: true }).inputValue(),
    'B',
  );
  await page
    .getByRole('button', { name: '← 返回订阅详情', exact: true })
    .click();
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '节点范围', exact: true })
    .click();
  await page.getByLabel('Owned-C', { exact: true }).uncheck();
  await page.getByRole('button', { name: '保存订阅设置', exact: true }).click();
  await ready();
  await page
    .getByRole('button', { name: '← 返回订阅详情', exact: true })
    .click();
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '分流规则', exact: true })
    .click();
  await page.getByRole('button', { name: '新建例外规则' }).click();
  await page
    .locator('.sw-editor')
    .getByRole('button', { name: '文本', exact: true })
    .click();
  await page.locator('.cm-content').focus();
  await page.keyboard.insertText('DOMAIN-SUFFIX,private.example,DIRECT');
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await ready();
  await page
    .getByRole('button', { name: '← 返回订阅详情', exact: true })
    .click();
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '客户端设置', exact: true })
    .click();
  const dnsRow = page
    .locator('#settings-view .wp-row')
    .filter({ has: page.getByText('DNS', { exact: true }) });
  await dnsRow.getByText('使用通用值', { exact: true }).waitFor();
  await dnsRow.getByRole('button', { name: '编辑', exact: true }).click();
  const dns = page.locator('#settings-view .wp-panel');
  await dns.getByLabel('设置方式', { exact: true }).selectOption('override');
  await dns
    .getByLabel('DNS 服务器（每行一个）', { exact: true })
    .fill('9.9.9.9');
  await dns.getByRole('button', { name: '保存DNS', exact: true }).click();
  await ready();
  await page
    .getByRole('button', { name: '← 返回订阅详情', exact: true })
    .click();
  await page.getByRole('button', { name: '检查并预览', exact: true }).click();
  await ready();
  await page
    .getByRole('button', { name: '确认更新并创建链接', exact: true })
    .click();
  await ready();
  const linkB = await page
    .getByLabel('订阅链接（请妥善保管）', { exact: true })
    .inputValue();
  const configB = parse(await (await fetch(linkB)).text());
  assert.equal(configB.proxies.length, 2);
  assert.equal(configB.rules[0], 'DOMAIN-SUFFIX,private.example,DIRECT');
  assert.deepEqual(configB.dns.nameserver, ['9.9.9.9']);
  assert.ok(!JSON.stringify(configB).includes('fake-c'));
  const stableA = parse(await (await fetch(linkA)).text());
  assert.equal(stableA.proxies.length, 3);
  assert.deepEqual(stableA.dns.nameserver, ['1.1.1.1']);
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '分流规则', exact: true })
    .click();
  await page.getByRole('button', { name: '编辑这组例外', exact: true }).click();
  const editor = page.locator('article.sw-editor');
  await editor.getByLabel('规则组名称', { exact: true }).fill('局部例外');
  await editor.getByRole('button', { name: '编辑', exact: true }).click();
  await page
    .getByLabel('规则内容', { exact: true })
    .fill('DOMAIN-SUFFIX,second.example,REJECT');
  await editor.getByRole('button', { name: '应用到草稿' }).click();
  await editor.getByRole('button', { name: '保存草稿', exact: true }).click();
  await ready();
  await page.getByText('局部例外 · 1 条', { exact: true }).waitFor();
  assert.equal(
    parse(await (await fetch(linkB)).text()).rules[0],
    'DOMAIN-SUFFIX,private.example,DIRECT',
    '保存例外不能立即改变线上',
  );
  await page
    .getByRole('button', { name: '← 返回订阅详情', exact: true })
    .click();
  await page.getByRole('button', { name: '检查并预览', exact: true }).click();
  await ready();
  await page.getByRole('button', { name: '确认更新订阅', exact: true }).click();
  await ready();
  assert.equal(
    parse(await (await fetch(linkB)).text()).rules[0],
    'DOMAIN-SUFFIX,second.example,REJECT',
  );
  assert.equal(
    parse(await (await fetch(linkA)).text()).rules[0],
    'DOMAIN-SUFFIX,example.com,Main',
  );
  await page.screenshot({
    path: join(screenshots, 'v3-subscription-desktop.png'),
    fullPage: true,
  });
  await page.getByRole('link', { name: '节点库', exact: true }).click();
  const beforeAddition = await readDraft();
  await page.getByRole('button', { name: '新增节点', exact: true }).click();
  assert.doesNotMatch(
    await page.locator('#nodes-view').textContent(),
    /策略组|策略覆盖/,
  );
  const node = page.locator('.node-create');
  await node.getByLabel('节点名称', { exact: true }).fill('手动-HY2');
  await node.getByLabel('协议', { exact: true }).selectOption('hysteria2');
  await node.getByLabel('服务器', { exact: true }).fill('manual.example.com');
  await node.getByLabel('password', { exact: true }).fill('fake-manual');
  await node.getByRole('button', { name: '保存节点', exact: true }).click();
  await ready();
  assert.ok((await page.locator('.node-row').count()) >= 4);
  const manual = page
    .locator('.node-row')
    .filter({ hasText: 'manual.example.com' });
  await manual.getByRole('button', { name: '名称与标签', exact: true }).click();
  assert.equal(await manual.locator('form').count(), 1);
  assert.equal(await manual.locator('button[type=submit]').count(), 1);
  assert.equal(await manual.locator('select').count(), 0);
  await manual.getByLabel('自定义名称（留空恢复来源默认名）').fill('新线路');
  await manual.getByLabel('标签（逗号分隔）').fill('备用, 测试');
  await manual.getByRole('button', { name: '保存修改' }).click();
  await ready();
  await manual.getByRole('heading', { name: '新线路', exact: true }).waitFor();
  await manual.getByText('备用', { exact: true }).waitFor();
  const afterMetadata = await readDraft();
  assert.deepEqual(afterMetadata.policyGroups, beforeAddition.policyGroups);
  assert.deepEqual(
    afterMetadata.assignmentRules,
    beforeAddition.assignmentRules,
  );
  assert.equal(await page.locator('.node-batch').isVisible(), false);
  await page.getByLabel('选择节点：Owned-A', { exact: true }).check();
  await page.getByLabel('选择节点：Owned-B', { exact: true }).check();
  const batch = page.locator('.node-batch');
  await batch.getByText('已选 2 个节点', { exact: true }).waitFor();
  await batch.getByRole('button', { name: '改标签' }).click();
  await page
    .getByLabel('标签（逗号分隔，留空清除）', { exact: true })
    .fill('批量测试, 共用');
  await batch.getByRole('button', { name: '保存标签', exact: true }).click();
  await ready();
  assert.equal(
    await page
      .locator('.node-row .badge')
      .filter({ hasText: /^批量测试$/ })
      .count(),
    2,
  );
  const beforeOrder = JSON.parse(
    (
      await (
        await fetch(origin + '/api/composition', {
          headers: { authorization: 'Bearer ' + adminToken },
        })
      ).json()
    ).documentJson,
  )
    .sources.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
    .map((source) => source.id);
  await page
    .getByRole('navigation')
    .getByRole('link', { name: '节点库', exact: true })
    .click();
  const sourceCards = page.locator('#sources-view [data-source-card]');
  await sourceCards.nth(1).waitFor();
  const reordered = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/composition') &&
      response.request().method() === 'POST',
  );
  await sourceCards
    .last()
    .locator('[data-drag-source]')
    .first()
    .dragTo(sourceCards.first().locator('[data-drag-source]').first());
  assert.equal((await reordered).status(), 200);
  await ready();
  const afterOrder = JSON.parse(
    (
      await (
        await fetch(origin + '/api/composition', {
          headers: { authorization: 'Bearer ' + adminToken },
        })
      ).json()
    ).documentJson,
  )
    .sources.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
    .map((source) => source.id);
  assert.equal(afterOrder[0], beforeOrder.at(-1));
  await page.getByRole('link', { name: '全部订阅', exact: true }).click();
  await page
    .locator('.output-card')
    .filter({ has: page.getByRole('heading', { name: 'A', exact: true }) })
    .getByRole('button', { name: '打开订阅', exact: true })
    .click();
  await ready();
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '节点范围', exact: true })
    .click();
  const dynamicSource = page
    .locator('fieldset.source-selection')
    .filter({ has: page.getByLabel('Owned-A', { exact: true }) });
  await dynamicSource
    .getByLabel('自动包含此来源之后新增的节点', { exact: true })
    .check();
  await page.getByRole('button', { name: '保存订阅设置', exact: true }).click();
  await ready();
  const snapshot = await (
    await fetch(origin + '/api/composition', {
      headers: { authorization: 'Bearer ' + adminToken },
    })
  ).json();
  const edited = JSON.parse(snapshot.documentJson).profiles.find(
    (item) => item.name === 'A',
  );
  assert.equal(edited.nodeSelection.followSourceIds.length, 1);
  assert.deepEqual(edited.nodeSelection.nodeIds, []);
  assert.equal(
    parse(await (await fetch(linkA)).text()).proxies.length,
    3,
    '仅修改草稿不能改变线上',
  );
  await page.getByRole('link', { name: '节点库', exact: true }).click();
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await ready();
  assert.ok((await page.locator('.node-row').count()) >= 4);
  await page.screenshot({
    path: join(screenshots, 'v3-nodes-desktop.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: join(screenshots, 'v3-nodes-mobile.png'),
    fullPage: true,
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 2,
    ),
  );
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page
    .getByRole('navigation')
    .getByRole('link', { name: '策略组', exact: true })
    .click();
  const policies = page.locator('#policies-view');
  for (const name of ['工作', '影音']) {
    await policies
      .getByRole('button', { name: '新建策略组', exact: true })
      .click();
    await policies.getByLabel('策略组名称', { exact: true }).fill(name);
    await policies.getByLabel('新线路', { exact: true }).check();
    await policies.getByRole('button', { name: '保存策略组' }).click();
    await ready();
    await policies.getByRole('heading', { name, exact: true }).waitFor();
  }
  const savedGroups = (await readDraft()).policyGroups.filter((g) =>
    ['工作', '影音'].includes(g.name),
  );
  assert.equal(savedGroups.length, 2);
  assert.equal(savedGroups[0].nodeIds.length, 1);
  assert.deepEqual(savedGroups[0].nodeIds, savedGroups[1].nodeIds);
  assert.deepEqual(errors, []);
  console.log(
    'V3 浏览器主流程通过：完整导入、双输出隔离、例外完整编辑与 DNS 差异、真实链接、手动节点、名称与标签、多策略组成员、批量标签、来源拖动、未保存保护、动态范围、窄屏。',
  );
} catch (error) {
  await page
    .screenshot({ path: join(screenshots, 'v3-failure.png'), fullPage: true })
    .catch(() => undefined);
  console.error('浏览器错误：', errors);
  throw error;
} finally {
  await browser.close();
  if (server) await new Promise((done) => server.close(done));
  if (basename(root).startsWith('subweave-v3-browser-'))
    await rm(root, { recursive: true });
}
