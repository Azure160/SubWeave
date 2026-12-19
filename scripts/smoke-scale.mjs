/* global document */
// 大配置交互回归。只创建临时实例，不接受现有安装地址。
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { createUnifiedServer } from '../apps/control/dist/all.js';
import { ensureLocalInstallation } from '../apps/control/dist/initialize.js';
const { parse } = createRequire(
  new URL('../apps/control/package.json', import.meta.url),
)('yaml');

process.env.SUBWEAVE_REFRESH_INTERVAL_SECONDS = '0';
process.env.SUBWEAVE_BACKUP_INTERVAL_SECONDS = '0';
const root = await mkdtemp(join(tmpdir(), 'subweave-scale-'));
const installation = await ensureLocalInstallation(
  join(root, 'config'),
  join(root, 'data'),
);
const server = await createUnifiedServer({
  configDirectory: join(root, 'config'),
  dataDirectory: join(root, 'data'),
  adminToken: installation.adminToken,
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const address = server.address();
assert.ok(address && typeof address !== 'string');
const origin = 'http://127.0.0.1:' + address.port;
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(45000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('dialog', (dialog) => dialog.accept());
const ready = () =>
  page.waitForFunction(() => !document.querySelector('#reload')?.disabled);
const timings = {};
let publishedLink;
async function checkDividerGap(list) {
  const gap = await list.evaluate((panel) => {
    const bar = panel.querySelector('.wp-bar');
    const row = panel.querySelector('.wp-row,.material-card');
    return row.getBoundingClientRect().top - bar.getBoundingClientRect().bottom;
  });
  assert.ok(gap >= 8, '工具栏与首行分割线间距不足：' + gap + 'px');
}
async function step(name, task) {
  const start = performance.now();
  await task();
  timings[name] = Math.round(performance.now() - start);
  console.log(name + ': ' + timings[name] + ' ms');
}
const nodes = Array.from(
  { length: 1000 },
  (_, i) =>
    '{name: N' +
    i +
    ', type: ss, server: n' +
    i +
    '.example.com, port: 443, cipher: aes-128-gcm, password: fake-' +
    i +
    '}',
);
const fixture =
  'mixed-port: 7890\nproxies:\n' +
  nodes.map((node) => '  - ' + node).join('\n') +
  '\nproxy-groups: [{name: Main, type: select, proxies: [' +
  nodes.map((_, i) => 'N' + i).join(',') +
  ']}]\nrules:\n' +
  Array.from(
    { length: 20000 },
    (_, i) => '  - DOMAIN-SUFFIX,site' + i + '.example.com,Main',
  ).join('\n') +
  '\n  - MATCH,Main\n';
const headers = { authorization: 'Bearer ' + installation.adminToken };
try {
  await page.goto(origin + '/admin/#nodes');
  await page
    .getByLabel('登录密钥', { exact: true })
    .fill(installation.adminToken);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await ready();
  await step('importMs', async () => {
    await page.getByRole('button', { name: '导入内容', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('导入名称', { exact: true }).fill('容量原配置');
    await dialog.getByLabel('上传文件', { exact: true }).setInputFiles({
      name: 'scale.yaml',
      mimeType: 'application/yaml',
      buffer: Buffer.from(fixture),
    });
    await page.waitForFunction(
      () =>
        document.querySelector('#import-view textarea')?.value.length > 900000,
    );
    await dialog
      .getByRole('button', { name: '读取并预览', exact: true })
      .click();
    await ready();
    await dialog
      .getByRole('button', { name: '确认导入并保存', exact: true })
      .click();
    await dialog.waitFor({ state: 'hidden' });
    await ready();
  });
  assert.equal(
    await page.locator('.node-row').count(),
    40,
    '节点不能一次渲染全部 1000 条',
  );
  await step('nodeSearchEditMs', async () => {
    const search = page.getByLabel('搜索节点名称、协议或地址', { exact: true });
    await search.fill('n999.example.com');
    await search.press('Tab');
    assert.equal(await page.locator('.node-row').count(), 1);
    await page.getByText('名称与标签', { exact: true }).click();
    await page
      .getByLabel('自定义名称（留空恢复来源默认名）', { exact: true })
      .fill('容量别名');
    await page.getByRole('button', { name: '保存修改', exact: true }).click();
    await ready();
  });
  await step('workspacePanelsMs', async () => {
    for (const [name, id] of [
      ['策略组', 'policies'],
      ['客户端设置', 'settings'],
    ]) {
      await page.getByRole('link', { name, exact: true }).click();
      const list = page.locator('#' + id + '-view .wp-list');
      await list.waitFor();
      await checkDividerGap(list);
      assert.equal(await list.locator('details, form').count(), 0);
      await list
        .getByRole('button', { name: '编辑', exact: true })
        .first()
        .click();
      const panel = list.locator('.wp-panel');
      await panel.waitFor();
      assert.equal(await panel.locator('form').count(), 1);
      if (id === 'policies') {
        await panel.getByRole('searchbox').fill('N998');
        assert.equal(await panel.locator('.checks label:visible').count(), 1);
        assert.equal(await page.locator('#dirty').isVisible(), false);
      }
      await panel.getByRole('button', { name: '返回列表' }).click();
      assert.equal(await list.locator('form').count(), 0);
    }
  });
  await step('ruleSearchEditMs', async () => {
    await page.getByRole('link', { name: '分流规则', exact: true }).click();
    await checkDividerGap(page.locator('#rules-view .wp-list:visible'));

    const click = (name) =>
      page.getByRole('button', { name, exact: true }).first().click();
    await click('编辑规则');
    const rows = page.locator('.sw-entry[data-line]');
    await rows.first().waitFor();
    assert.equal(await rows.count(), 50);
    assert.equal(
      await page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .some((r) => r.name.endsWith('/code-editor.js')),
      ),
      false,
    );
    const find = page.getByLabel('查找组内规则', { exact: true });
    await find.fill('site19999.example.com');
    assert.equal(await rows.count(), 1);
    assert.equal(await rows.first().getAttribute('data-line'), '20000');
    await click('编辑');
    await page
      .getByLabel('规则内容', { exact: true })
      .fill('DOMAIN-SUFFIX,updated.example.com,Main');
    await click('应用到草稿');
    // Editing the matched value can take the row out of the filter.
    // The editor keeps its absolute position on the last page.
    await page.getByLabel('行号', { exact: true }).fill('1');
    await click('跳转');
    await page.getByLabel('选择第 1 行', { exact: true }).check();
    await page.getByLabel('选择第 3 行', { exact: true }).check();
    await click('移动 2 行');
    await page.getByRole('dialog').getByRole('spinbutton').fill('1800');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: '移动', exact: true })
      .click();
    assert.equal(
      await page.locator('[data-line="1800"] .sw-val').innerText(),
      'site0.example.com',
    );
    await click('撤销');
    await click('文本');
    const text = page.locator('.cm-content');
    await text.waitFor();
    await text.focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.insertText(
      'IP-CIDR,10.0.0.0/33,DIRECT\nDOMAIN,error.example,missing-policy\n',
    );
    await page.getByText('2 处错误', { exact: true }).waitFor();
    assert.equal(
      await page
        .getByRole('button', { name: '保存草稿', exact: true })
        .isDisabled(),
      true,
    );
    await click('表格');
    assert.equal(await page.locator('.sw-entry.sw-line-error').count(), 2);
    await click('撤销');
    await page.getByLabel('行号', { exact: true }).fill('20000');
    await click('跳转');
    assert.equal(
      await page.locator('[data-line="20000"] .sw-val').innerText(),
      'updated.example.com',
    );
    await click('保存草稿');
    await ready();
  });
  await page.getByRole('link', { name: '全部订阅', exact: true }).click();
  await page.getByRole('button', { name: '新建订阅', exact: true }).click();
  await page.getByLabel('新订阅名称', { exact: true }).fill('容量验收');
  await page.getByRole('button', { name: '创建订阅', exact: true }).click();
  await ready();
  let resume;
  const paused = new Promise((done) => {
    resume = done;
  });
  const intercept = async (route) => {
    await paused;
    await route.abort();
  };
  await page.route('**/api/preview', intercept);
  await page.getByRole('button', { name: '检查并预览', exact: true }).click();
  await page
    .getByRole('button', { name: '取消本次读取 / 检查', exact: true })
    .filter({ visible: true })
    .click();
  resume();
  await ready();
  assert.match(await page.locator('#notification').innerText(), /已取消/);
  assert.equal(
    await page
      .getByRole('button', { name: '确认更新并创建链接', exact: true })
      .count(),
    0,
  );
  await page.unroute('**/api/preview', intercept);
  await step('previewPublishMs', async () => {
    await page.getByRole('button', { name: '检查并预览', exact: true }).click();
    await ready();
    await page
      .getByRole('button', { name: '确认更新并创建链接', exact: true })
      .click();
    await ready();
    const link = await page
      .getByLabel('订阅链接（请妥善保管）', { exact: true })
      .inputValue();
    publishedLink = link;
    const response = await fetch(link);
    assert.equal(response.status, 200);
    const output = parse(await response.text());
    assert.equal(output.proxies.length, 1000);
    assert.equal(output.rules.length, 20001);
    assert.equal(
      output.proxies.find((item) => item.server === 'n999.example.com').name,
      '容量别名',
    );
    assert.equal(output.rules.at(-2), 'DOMAIN-SUFFIX,updated.example.com,Main');
  });
  const state = await (
    await fetch(origin + '/api/composition', { headers })
  ).json();
  assert.ok(Buffer.byteLength(state.content) > 2 * 1024 * 1024);
  const broken = JSON.parse(state.documentJson);
  broken.profiles.find((profile) => profile.common).extends = [
    broken.profiles.find((profile) => !profile.common).id,
  ];
  await writeFile(installation.projectPath, JSON.stringify(broken));
  await page.reload();
  await page
    .getByLabel('登录密钥', { exact: true })
    .fill(installation.adminToken);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await ready();
  await Promise.race([
    page.getByLabel('项目 YAML', { exact: true }).waitFor(),
    page.locator('#remote-changes').waitFor({ state: 'visible' }),
  ]);
  if (!(await page.getByLabel('项目 YAML', { exact: true }).isVisible()))
    await page
      .getByRole('button', { name: '更新变动内容', exact: true })
      .click();
  await page.getByLabel('项目 YAML', { exact: true }).waitFor();
  assert.equal(
    (await fetch(publishedLink)).status,
    200,
    '草稿损坏不能删除线上内容',
  );
  await page.getByText('草稿损坏时仍可停止线上分发', { exact: true }).click();
  await page
    .getByRole('button', { name: '停止此订阅分发', exact: true })
    .click();
  await ready();
  assert.equal(
    (await fetch(publishedLink)).status,
    404,
    '坏草稿不能阻止明确停发',
  );
  await step('repairMs', async () => {
    await page
      .getByLabel('载入完整项目文件（仅替换输入）', { exact: true })
      .setInputFiles({
        name: 'repair.yaml',
        mimeType: 'application/yaml',
        buffer: Buffer.from(state.content),
      });
    await page.waitForFunction(() =>
      document
        .querySelector('#advanced-view textarea')
        ?.value.startsWith('version: 1'),
    );
    await page
      .getByRole('button', { name: '校验并保存高级配置', exact: true })
      .click();
    await ready();
    await page
      .getByRole('heading', { name: '容量验收', exact: true })
      .waitFor();
    assert.equal(
      (await fetch(publishedLink)).status,
      404,
      '修复草稿不能自动恢复停发',
    );
  });
  assert.deepEqual(errors, []);
  console.log(
    '容量回归通过：1000 节点、20000 条分组规则、导入、分段显示、搜索编辑、取消检查、真实订阅、刷新持久化及坏继承修复。',
  );
  console.log(
    JSON.stringify({
      inputBytes: Buffer.byteLength(fixture),
      projectBytes: Buffer.byteLength(state.content),
      timings,
    }),
  );
} catch (error) {
  await mkdir('.review-smoke', { recursive: true });
  await page
    .screenshot({ path: '.review-smoke/v3-scale-failure.png' })
    .catch(() => undefined);
  console.error('容量回归失败；浏览器错误数：' + errors.length);
  throw new Error(String(error.message).split('\n')[0]);
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
  await rm(root, { recursive: true, force: true });
}
