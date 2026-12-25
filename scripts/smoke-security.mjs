/* global document, innerWidth, window */
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import rootPackage from '../package.json' with { type: 'json' };
import { chromium } from 'playwright';
import { createUnifiedServer } from '../apps/control/dist/all.js';
import { ensureLocalInstallation } from '../apps/control/dist/initialize.js';
import {
  createCommonConfiguration,
  importBaseConfiguration,
} from '../packages/project/dist/index.js';
const { parse, stringify } = createRequire(
  new URL('../apps/control/package.json', import.meta.url),
)('yaml');
process.env.SUBWEAVE_REFRESH_INTERVAL_SECONDS = '0';
process.env.SUBWEAVE_BACKUP_INTERVAL_SECONDS = '0';
const root = await mkdtemp(join(tmpdir(), 'subweave-security-browser-'));
const config = join(root, 'config'),
  data = join(root, 'data');
const installation = await ensureLocalInstallation(config, data);
const fixture =
  'proxies: [{name: IP-Preference-Node, type: ss, server: example.com, port: 443, cipher: aes-128-gcm, password: fake, ip-version: dual}]\nproxy-groups: [{name: Main, type: select, proxies: [IP-Preference-Node]}]\nrules: ["MATCH,Main"]\n';
const doc = createCommonConfiguration(
  importBaseConfiguration(fixture).document,
);
doc.profiles.find((profile) => !profile.common).outputs = ['mihomo', 'uri'];
await writeFile(installation.projectPath, stringify(doc));
const server = await createUnifiedServer({
  configDirectory: config,
  dataDirectory: data,
  adminToken: installation.adminToken,
  subscriptionOrigin: 'https://share.example.net',
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
page.setDefaultTimeout(12000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('dialog', (dialog) => dialog.accept());
const ready = () =>
  page.waitForFunction(() => !document.querySelector('#reload')?.disabled);
const shots = resolve('.review-smoke');
await mkdir(shots, { recursive: true });
let session;
page.on('request', (request) => {
  if (
    [origin + '/api/composition', origin + '/api/console-state'].includes(
      new URL(request.url()).origin + new URL(request.url()).pathname,
    ) &&
    request.method() === 'GET'
  )
    session = request.headers().authorization?.slice(7);
});
try {
  await page.goto(origin + '/admin/');
  assert.equal(await page.title(), 'clash订阅管理');
  assert.equal(
    await page.locator('.login-brand .app-version').innerText(),
    'v' + rootPackage.version,
  );
  assert.ok(
    await page
      .getByRole('heading', { name: 'clash订阅管理', exact: true })
      .isVisible(),
  );
  await page
    .getByLabel('登录密钥', { exact: true })
    .fill(installation.adminToken);
  await page.getByLabel('登录密钥', { exact: true }).press('Enter');
  await page.locator('#workspace').waitFor({ state: 'visible' });
  await ready();
  assert.ok((await page.title()).endsWith(' · clash订阅管理'));
  assert.equal(
    await page.locator('aside .wordmark').textContent(),
    'SubWeavev' + rootPackage.version,
  );
  assert.deepEqual(
    await page
      .locator('#main-navigation > a')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
    [
      '#subscriptions',
      '#nodes',
      '#policies',
      '#rules',
      '#settings',
      '#security',
      '#operations',
      '#advanced',
    ],
  );
  assert.equal(
    await page
      .getByRole('navigation')
      .locator('[aria-current="page"]')
      .getAttribute('href'),
    '#subscriptions',
  );
  assert.equal(
    await page
      .getByRole('button', { name: '退出登录', exact: true })
      .isVisible(),
    true,
  );
  assert.equal(await page.locator('header.login-brand').isVisible(), false);
  assert.ok(
    !/一份配置，多个订阅|断开连接|已登录 · 会话/u.test(
      await page.locator('body').innerText(),
    ),
  );
  assert.equal(
    await page.getByLabel('新订阅名称', { exact: true }).isVisible(),
    false,
  );
  await page.getByRole('button', { name: '新建订阅', exact: true }).click();
  await page.getByLabel('新订阅名称', { exact: true }).fill('取消的订阅');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(
    await page.getByLabel('新订阅名称', { exact: true }).isVisible(),
    false,
  );
  assert.equal(await page.locator('#dirty').isVisible(), false);
  assert.equal(await page.locator('.output-card').count(), 1);
  await page.screenshot({
    path: join(shots, 'navigation-home-desktop.png'),
    fullPage: true,
  });
  assert.ok(
    session && session !== installation.adminToken,
    '页面必须使用短期会话',
  );
  await page.getByRole('link', { name: '全部订阅', exact: true }).click();
  await page.getByRole('button', { name: '打开订阅', exact: true }).click();
  await page.getByRole('button', { name: '检查并预览', exact: true }).click();
  await ready();
  assert.equal(await page.getByText(/尚未映射到 Mihomo/).count(), 0);
  await page
    .getByRole('button', { name: '确认更新并创建链接', exact: true })
    .click();
  await ready();
  const link = await page
    .getByLabel('订阅链接（请妥善保管）', { exact: true })
    .inputValue();
  const address = new URL(link);
  assert.equal(address.origin, 'https://share.example.net');
  assert.equal(address.search, '');
  assert.match(address.pathname, /^\/s\/[A-Za-z0-9_-]+$/u);
  const response = await fetch(origin + address.pathname);
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get('content-disposition'),
    'attachment; filename="clash.yaml"',
  );
  assert.equal(parse(await response.text()).proxies[0]['ip-version'], 'dual');
  await page.getByLabel('链接下载格式', { exact: true }).selectOption('uri');
  const uriLink = await page
    .getByLabel('订阅链接（请妥善保管）', { exact: true })
    .inputValue();
  assert.notEqual(uriLink, link);
  assert.equal(new URL(uriLink).origin, 'https://share.example.net');
  assert.equal(new URL(uriLink).search, '');
  assert.ok(
    (await (await fetch(origin + new URL(uriLink).pathname)).text()).startsWith(
      'ss://',
    ),
  );
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '订阅链接', exact: true })
    .click();
  await page
    .getByRole('button', { name: '显示 / 复制此链接', exact: true })
    .first()
    .click();
  const existingLinks = await page
    .getByLabel('订阅链接（请妥善保管）', { exact: true })
    .evaluateAll((inputs) => inputs.map((input) => input.value));
  assert.equal(existingLinks.length, 1, '离开预览后不保留上个页面的明文链接');
  for (const value of existingLinks)
    assert.equal(new URL(value).origin, 'https://share.example.net');
  await page
    .getByRole('button', { name: '创建新的独立链接', exact: true })
    .click();
  await ready();
  const newLinks = await page
    .getByLabel('订阅链接（请妥善保管）', { exact: true })
    .evaluateAll((inputs) => inputs.map((input) => input.value));
  assert.ok(newLinks.length > existingLinks.length);
  for (const value of newLinks)
    assert.equal(new URL(value).origin, 'https://share.example.net');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: join(shots, 'security-subscription-desktop.png'),
    fullPage: true,
  });
  await page
    .getByRole('navigation')
    .getByRole('link', { name: '访问与密钥', exact: true })
    .click();
  await page.screenshot({
    path: join(shots, 'navigation-settings-desktop.png'),
    fullPage: true,
  });
  await page.locator('#security-view').waitFor();
  assert.equal(
    await page
      .getByRole('navigation')
      .locator('[aria-current="page"]')
      .getAttribute('href'),
    '#security',
  );
  await page
    .getByRole('heading', { name: '初始登录密钥（本机恢复入口）', exact: true })
    .waitFor();
  await page.getByLabel('密钥名称', { exact: true }).fill('浏览器只读 AI');
  await page
    .getByRole('button', { name: '创建并显示一次', exact: true })
    .click();
  await ready();
  const key = await page
    .getByLabel('新密钥（仅显示一次，请立即保存）', { exact: true })
    .inputValue();
  assert.ok(/^[A-Za-z0-9_-]{43}$/u.test(key));
  const auth = {
    authorization: 'Bearer ' + key,
    'content-type': 'application/json',
  };
  assert.equal(
    (await fetch(origin + '/api/project', { headers: auth })).status,
    200,
  );
  assert.equal(
    (
      await fetch(origin + '/api/project', {
        method: 'PUT',
        headers: auth,
        body: JSON.stringify({ content: 'invalid' }),
      })
    ).status,
    403,
  );
  await page
    .getByRole('button', { name: '已保存密钥，关闭显示', exact: true })
    .click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: join(shots, 'security-keys-desktop.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 2,
    ),
  );
  await page.screenshot({
    path: join(shots, 'security-keys-mobile.png'),
    fullPage: true,
  });
  const row = page.locator('.access-key').filter({
    has: page.getByRole('heading', { name: '浏览器只读 AI', exact: true }),
  });
  await row.getByRole('button', { name: '撤销密钥', exact: true }).click();
  await ready();
  assert.equal(
    (await fetch(origin + '/api/project', { headers: auth })).status,
    401,
  );
  await page.getByRole('button', { name: '菜单', exact: true }).click();
  await page.getByRole('link', { name: '任务与备份', exact: true }).click();
  const tasks = page.locator('.task-summary');
  await tasks.getByText('仅手动').first().waitFor();
  await page.getByRole('button', { name: '手动刷新订阅' }).click();
  await tasks.getByText(/上次手动执行成功/u).waitFor();
  assert.equal(await tasks.getByText('仅手动').count(), 2);
  const edit = page.getByRole('button', { name: '设置周期' });
  await edit.click();
  const refresh = page.getByLabel('订阅刷新周期', { exact: true });
  const backup = page.getByLabel('备份周期', { exact: true });
  await refresh.selectOption('3600');
  await backup.selectOption('custom');
  await page.getByLabel('备份间隔（秒）').fill('86400');
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({
    path: join(shots, 'tasks-settings-mobile.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: '保存周期' }).click();
  await tasks.getByText('每小时', { exact: true }).waitFor();
  await tasks.getByText('每天', { exact: true }).waitFor();
  assert.equal(await tasks.getByText(/下次定时执行/u).count(), 2);
  assert.equal(await page.locator('#dirty').isVisible(), false);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({
    path: join(shots, 'tasks-desktop.png'),
    fullPage: true,
  });
  await edit.click();
  await refresh.selectOption('default');
  await backup.selectOption('default');
  await page.getByRole('button', { name: '保存周期' }).click();
  await tasks.getByText('仅手动').first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '菜单', exact: true }).click();
  await page
    .getByRole('navigation')
    .getByRole('link', { name: '高级配置', exact: true })
    .click();
  await page.getByLabel('项目 YAML', { exact: true }).waitFor();
  await page.getByRole('button', { name: '菜单', exact: true }).click();
  await page.screenshot({
    path: join(shots, 'navigation-settings-mobile.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await page
    .getByLabel('登录密钥', { exact: true })
    .waitFor({ state: 'visible' });
  assert.equal(
    (
      await fetch(origin + '/api/project', {
        headers: { authorization: 'Bearer ' + session },
      })
    ).status,
    401,
  );
  assert.deepEqual(errors, []);
  console.log(
    '安全与布局浏览器验收通过：短期会话、密钥创建与撤销、只读隔离、Mihomo 字段保留、分格式不透明链接、下载文件名、退出失效和桌面／手机布局。',
  );
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
  if (basename(root).startsWith('subweave-security-browser-'))
    await rm(root, { recursive: true });
}
