/* global window, getComputedStyle */
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { createUnifiedServer } from '../apps/control/dist/all.js';
import { ensureLocalInstallation } from '../apps/control/dist/initialize.js';
import { prepareProjectSave } from '../apps/control/dist/project-save.js';
import {
  addOutputSubscription,
  createCommonConfiguration,
  importBaseConfiguration,
  nodeCatalog,
} from '../packages/project/dist/index.js';
const { stringify, parse } = createRequire(
  new URL('../packages/project/package.json', import.meta.url),
)('yaml');
process.env.SUBWEAVE_REFRESH_INTERVAL_SECONDS = '0';
process.env.SUBWEAVE_BACKUP_INTERVAL_SECONDS = '0';
const root = await mkdtemp(join(tmpdir(), 'subweave-live-ui-'));
if (!basename(root).startsWith('subweave-live-ui-'))
  throw new Error('unexpected temporary path');
let server, browser, release;
try {
  const config = join(root, 'config'),
    data = join(root, 'data');
  const installation = await ensureLocalInstallation(config, data);
  const fixture =
    'proxies: [{name: first, type: ss, server: first.example.test, port: 443, cipher: aes-128-gcm, password: fixture-only}, {name: second, type: ss, server: second.example.test, port: 443, cipher: aes-128-gcm, password: fixture-only}]\nproxy-groups: [{name: Main, type: select, proxies: [first, second]}]\nrules: ["DOMAIN,existing.example,Main","MATCH,Main"]\n';
  const document = createCommonConfiguration(
    importBaseConfiguration(fixture).document,
  );
  const ids = nodeCatalog(fixture, 'base-nodes').map((node) => node.id);
  const first = document.profiles.find((profile) => !profile.common);
  first.name = '订阅 A';
  first.autoRefresh = false;
  first.outputs = ['mihomo', 'uri'];
  const second = addOutputSubscription(document, {
    name: '订阅 B',
    sourceIds: ['base-nodes'],
    nodeIds: ids,
  });
  const temporary = addOutputSubscription(document, {
    name: '仅测试排队',
    sourceIds: ['base-nodes'],
    nodeIds: ids,
  });
  await writeFile(installation.projectPath, stringify(document));
  let entered;
  const held = new Promise((resolve) => {
    entered = resolve;
  });
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  server = await createUnifiedServer({
    configDirectory: config,
    dataDirectory: data,
    adminToken: installation.adminToken,
    prepareDraft: async (...args) => {
      entered();
      await gate;
      return prepareProjectSave(...args);
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  async function api(path, method = 'GET', body, etag) {
    const response = await fetch(origin + path, {
      method,
      signal: AbortSignal.timeout(15000),
      headers: {
        authorization: 'Bearer ' + installation.adminToken,
        'content-type': 'application/json',
        ...(etag ? { 'if-match': etag } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal(
      response.ok,
      true,
      'isolated API ' + path.split('?')[0] + ' HTTP ' + response.status,
    );
    return { response, data: await response.json() };
  }
  const initial = await api('/api/composition');
  await api('/api/console-state');
  const deletion = api(
    '/api/composition',
    'POST',
    {
      action: 'delete-subscription',
      scope: 'subscription',
      profileId: temporary.id,
      confirmStopped: true,
    },
    initial.response.headers.get('etag'),
  );
  await held;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.SUBWEAVE_BROWSER_CHANNEL
      ? { channel: process.env.SUBWEAVE_BROWSER_CHANNEL }
      : process.platform === 'win32'
        ? { channel: 'msedge' }
        : {}),
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  async function checkButtonGap(firstLabel, secondLabel, host = page) {
    const viewport = page.viewportSize();
    const before = host.getByRole('button', { name: firstLabel, exact: true });
    const after = host.getByRole('button', { name: secondLabel, exact: true });
    await after.waitFor();
    for (const width of [1024, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const a = await before.boundingBox();
      const b = await after.boundingBox();
      const gap = Math.max(b.x - a.x - a.width, b.y - a.y - a.height);
      assert.ok(gap >= 8, firstLabel + ' / ' + secondLabel + ' at ' + width);
    }
    await page.setViewportSize(viewport);
  }
  const errors = [];
  const polls = [];
  const reads = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.pathname === '/api/console-state' &&
      url.searchParams.get('view') !== 'changes'
    )
      reads.push(url.searchParams.get('view'));
  });
  page.on('response', async (response) => {
    if (!response.url().includes('/api/console-state?')) return;
    const data = await response.json().catch(() => ({}));
    polls.push({
      status: response.status(),
      unchanged: data.unchanged,
      updating: data.updating,
      revision: data.revision?.slice(0, 8),
    });
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto(origin + '/admin/');
  await page
    .getByLabel('登录密钥', { exact: true })
    .fill(installation.adminToken);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.locator('#workspace').waitFor({ state: 'visible', timeout: 2000 });
  await page
    .locator('[data-subscription-cards] .output-card')
    .first()
    .waitFor({ timeout: 2000 });
  assert.ok(
    await page
      .getByRole('heading', { name: '仅测试排队', exact: true })
      .isVisible(),
    'login must use last complete snapshot without waiting for writer',
  );
  release();
  await deletion;
  await page
    .locator('#remote-changes')
    .waitFor({ state: 'visible' })
    .catch(async (error) => {
      console.error(
        JSON.stringify({
          phase: 'first-change',
          hidden: await page.evaluate(() => document.hidden),
          errors,
          polls,
        }),
      );
      throw error;
    });
  await page.getByRole('button', { name: '更新变动内容', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#reload').disabled);
  // Switching between summaries and direct legacy URLs must not acquire the project.
  reads.length = 0;
  const switchTo = async (profile) => {
    await page
      .locator('#output-navigation a[href="#subscriptions/' + profile.id + '"]')
      .click();
    await page
      .locator('.desk-title h2')
      .filter({ hasText: profile.name })
      .waitFor();
  };
  await switchTo(first);
  // Hold an editor response, then navigate before it arrives. Never install stale data.
  let unblock;
  const blocked = new Promise((resolve) => {
    unblock = resolve;
  });
  const path = '**/api/console-state?view=editor';
  await page.route(path, async (route) => {
    await blocked;
    await route.abort().catch(() => undefined);
  });
  await page.locator('.desk-list a[href$="/range"]').click();
  const progress = page.locator('[data-operation]:visible');
  await progress.waitFor();
  assert.match(await progress.innerText(), /加载配置/);
  assert.doesNotMatch(await progress.innerText(), /撤销/);
  await switchTo(second);
  unblock();
  await page.unroute(path);
  await progress.waitFor({ state: 'hidden' });
  assert.deepEqual(reads, ['editor']);
  reads.length = 0;
  await switchTo(first);
  const summary = await page.locator('.desk-title .hint').innerText();
  assert.match(summary, /Mihomo \/ URI.*2 个候选节点/);
  await switchTo(second);
  assert.deepEqual(reads, []);
  await page.goto(origin + '/admin/?direct=1#versions/' + first.id);
  await page
    .getByLabel('登录密钥', { exact: true })
    .fill(installation.adminToken);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.locator('.desk-grid').waitFor();
  assert.equal(await page.locator('.desk-title .hint').innerText(), summary);
  await page.locator('#reload').click();
  await page.waitForFunction(() => !document.querySelector('#reload').disabled);
  await page.locator('.desk-list a[href$="/history"]').click();
  await page.getByText('尚无更新记录。', { exact: true }).waitFor();
  await page.getByRole('button', { name: '← 返回订阅详情' }).click();
  await page.locator('.desk-list a[href$="/links"]').click();
  await page.getByRole('button', { name: '创建新的独立链接' }).waitFor();
  assert.deepEqual(reads, ['overview', 'overview']);
  await page.getByRole('button', { name: '← 返回订阅详情' }).click();
  await page.getByRole('button', { name: '检查并预览' }).click();
  await checkButtonGap('下载本次预览', '确认更新并创建链接');
  await page.getByRole('button', { name: '确认更新并创建链接' }).click();
  await page.locator('.desk-title .online').waitFor();
  await page.locator('.desk-list a[href$="/history"]').click();
  await page.getByText('当前在线', { exact: true }).waitFor();
  assert.deepEqual(reads, ['overview', 'overview', 'overview']);
  await page
    .getByRole('navigation')
    .getByRole('link', { name: '节点库', exact: true })
    .click();
  await page.getByLabel('搜索节点名称、协议或地址').fill('example.test');
  assert.deepEqual(reads, ['overview', 'overview', 'overview', 'editor']);
  await page.getByLabel('搜索节点名称、协议或地址').press('Tab');
  const row = (id) => page.locator('.node-row[data-node-id="' + id + '"]');
  await row(ids[1]).getByText('名称与策略覆盖', { exact: true }).click();
  const draft = row(ids[1]).getByLabel('自定义名称（留空恢复来源默认名）', {
    exact: true,
  });
  await draft.fill('尚未保存的输入');
  await row(ids[1]).evaluate((node) => {
    window.unchangedRow = node;
  });
  const state = await api('/api/composition');
  await api(
    '/api/composition',
    'POST',
    {
      action: 'save-node-metadata',
      sourceId: 'base-nodes',
      nodeId: ids[0],
      name: '外部修改后的名称',
      tags: [],
    },
    state.response.headers.get('etag'),
  );
  await page.locator('#remote-changes').waitFor({ state: 'visible' });
  await checkButtonGap('更新变动内容', '稍后');
  // Force a wrap independently of platform font metrics.
  const rowGap = await page.locator('#remote-changes').evaluate((notice) => {
    const accept = notice.querySelector('#accept-changes');
    const defer = notice.querySelector('#defer-changes');
    const actions = accept.parentElement;
    actions.style.maxWidth = accept.offsetWidth + 'px';
    const gap =
      defer.getBoundingClientRect().top - accept.getBoundingClientRect().bottom;
    actions.style.removeProperty('max-width');
    return gap;
  });
  assert.ok(rowGap >= 8, 'wrapped prompt buttons need vertical spacing');
  assert.equal(await row(ids[0]).getByRole('heading').innerText(), 'first');
  await page.getByRole('button', { name: '更新变动内容', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#reload').disabled);
  assert.equal(await draft.inputValue(), '尚未保存的输入');
  assert.equal(
    await row(ids[1]).evaluate((node) => window.unchangedRow === node),
    true,
  );
  await row(ids[1])
    .getByRole('button', { name: '取消修改', exact: true })
    .first()
    .click();
  await page.getByRole('button', { name: '更新变动内容', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#reload').disabled);
  assert.equal(
    await row(ids[0]).getByRole('heading').innerText(),
    '外部修改后的名称',
  );
  assert.equal(
    await row(ids[1]).evaluate((node) => window.unchangedRow === node),
    true,
    'unchanged node row must not be rebuilt',
  );
  assert.equal(
    await page.getByLabel('搜索节点名称、协议或地址').inputValue(),
    'example.test',
  );
  await page
    .getByRole('navigation')
    .getByRole('link', { name: '全部订阅', exact: true })
    .click();
  const card = (id) => page.locator('.output-card[data-live-key="' + id + '"]');
  // A hash navigation click can finish before the hashchange handler renders.
  // Hidden cards from the last visit are still queryable: do not capture those.
  await card(second.id).waitFor({ state: 'visible' });
  await card(second.id).evaluate((node) => {
    window.unchangedCard = node;
  });
  const next = await api('/api/project');
  const changed = parse(next.data.content);
  changed.profiles.find((profile) => profile.id === first.id).name =
    '订阅 A 更新';
  await api(
    '/api/project',
    'PUT',
    { content: stringify(changed) },
    next.response.headers.get('etag'),
  );
  await page.locator('#remote-changes').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: '稍后', exact: true }).click();
  assert.equal(await card(first.id).getByRole('heading').innerText(), '订阅 A');
  // A later focus check can reveal a deferred snapshot only when a new revision arrives;
  // the explicit toolbar refresh is intentionally not used here.
  await page.getByRole('button', { name: '查看更新', exact: true }).click();
  assert.equal(
    await card(second.id).evaluate((node) => window.unchangedCard === node),
    true,
    'showing the change prompt must preserve the visible subscription card',
  );
  await page.getByRole('button', { name: '更新变动内容', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#reload').disabled);
  assert.equal(
    await card(first.id).getByRole('heading').innerText(),
    '订阅 A 更新',
  );
  assert.equal(
    await card(second.id).evaluate((node) => window.unchangedCard === node),
    true,
    'unchanged subscription card must not be rebuilt',
  );
  await card(first.id)
    .getByRole('button', { name: '打开订阅', exact: true })
    .click();
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '自动更新', exact: true })
    .click();
  const follow = page.getByLabel('自动发布已选本地节点的修改', { exact: true });
  assert.equal(await follow.isChecked(), false);
  await follow.check();
  await page.getByRole('button', { name: '保存自动更新' }).click();
  await page.waitForFunction(() => !document.querySelector('#reload').disabled);
  await follow.waitFor();
  assert.equal(await follow.isChecked(), true);
  // A local save must advance the polling baseline without a second confirmation.
  const saved = await api('/api/console-state?view=changes&fresh=1');
  const pollAfterFocus = async () => {
    const nextPoll = page.waitForResponse(
      '**/api/console-state?*view=changes*',
    );
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    return nextPoll;
  };
  const afterSave = await pollAfterFocus();
  assert.equal((await afterSave.json()).revision, saved.data.revision);
  const subsequent = await pollAfterFocus();
  assert.equal(await page.locator('#remote-changes').isVisible(), false);
  assert.equal(await page.locator('#review-changes').isVisible(), false);
  assert.equal((await subsequent.json()).unchanged, true);
  await page
    .getByRole('button', { name: '← 返回订阅详情', exact: true })
    .click();
  await page
    .locator('.desk-list')
    .getByRole('link', { name: '名称与排序', exact: true })
    .click();

  const orderPanel = page.locator('.sw-editor');
  const orderedIds = () =>
    orderPanel
      .locator('[data-order-id]')
      .evaluateAll((rows) => rows.map((row) => row.dataset.orderId));
  const rows = orderPanel.locator('[data-order-id]');
  await rows.first().waitFor();
  const initialOrder = await orderedIds();
  assert.equal(initialOrder.length, 2);
  await rows.first().locator('.sw-grip').dragTo(rows.last().locator('.sw-id'));
  assert.deepEqual(await orderedIds(), [...initialOrder].reverse());
  const action = (name) =>
    orderPanel.getByRole('button', { name, exact: true });
  await action('取消修改').click();
  assert.deepEqual(await orderedIds(), initialOrder);
  await action('移动').last().click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '移动', exact: true })
    .click();
  assert.deepEqual(await orderedIds(), [...initialOrder].reverse());
  await action('恢复默认顺序').click();
  assert.deepEqual(await orderedIds(), initialOrder);
  await action('撤销').click();
  assert.deepEqual(await orderedIds(), [...initialOrder].reverse());
  const alias = () =>
    orderPanel.locator('[data-order-id="' + ids[0] + '"] input');
  await alias().fill('只在 A 中改名');
  const search = page.getByLabel('搜索原名、别名或地址');
  await search.fill('只在 A');
  assert.equal(await rows.count(), 1);
  await search.fill('');
  await checkButtonGap('取消修改', '保存草稿', orderPanel);
  const saveNames = async () => {
    const saved = page.waitForResponse(
      (r) =>
        r.url().endsWith('/api/composition') && r.request().method() === 'POST',
    );
    await action('保存草稿').click();
    assert.equal((await saved).status(), 200);
    await page.waitForFunction(
      () => !document.querySelector('#reload').disabled,
    );
    await alias().waitFor();
  };
  await saveNames();
  assert.deepEqual(await orderedIds(), [...initialOrder].reverse());
  assert.equal(await alias().inputValue(), '只在 A 中改名');
  for (const [profile, expected] of [
    [first, true],
    [second, false],
  ]) {
    const current = await api('/api/composition');
    const preview = await api(
      '/api/preview',
      'POST',
      { profileId: profile.id },
      current.response.headers.get('etag'),
    );
    assert.equal(
      preview.data.outputs.some((output) =>
        decodeURIComponent(output.content).includes('只在 A 中改名'),
      ),
      expected,
    );
  }

  await alias().fill('');
  await saveNames();
  assert.equal(await alias().inputValue(), '');
  assert.deepEqual(await orderedIds(), [...initialOrder].reverse());
  const restoredState = await api('/api/composition');
  const restored = await api(
    '/api/preview',
    'POST',
    { profileId: first.id },
    restoredState.response.headers.get('etag'),
  );
  assert.equal(
    restored.data.outputs.some((output) =>
      output.content.includes('外部修改后的名称'),
    ),
    true,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2,
    ),
    true,
  );

  await page.setViewportSize({ width: 1200, height: 910 });
  await page.getByRole('link', { name: '分流规则', exact: true }).click();
  await page.getByRole('button', { name: '新建规则组', exact: true }).click();
  const editor = page.locator('article.sw-editor');
  const editorAction = (name) =>
    editor.getByRole('button', { name, exact: true });
  await editorAction('文本').click();
  const cm = page.locator('.cm-content');
  await cm.focus();
  await cm.evaluate((node) => {
    const data = new window.DataTransfer();
    data.setData(
      'text/plain',
      'rules:\n  - DOMAIN-SUFFIX,example.com,Main\n  - DOMAIN,sub.example.com,DIRECT\n  - MATCH,DIRECT',
    );
    node.dispatchEvent(
      new window.ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  const pasted = page.getByRole('dialog');
  await pasted.getByText(/跳过 1 条/).waitFor({ timeout: 7000 });
  await pasted.getByRole('button', { name: '加入草稿' }).click();
  assert.ok(!(await cm.innerText()).includes('MATCH'));
  await page.getByText('1 条警告', { exact: true }).waitFor();
  await editorAction('检查整条路由').click();
  const audit = page.getByRole('dialog', { name: '路由检查结果' });
  await audit.waitFor({ timeout: 8000 });
  assert.match(await audit.innerText(), /1 条警告/);
  await audit.getByRole('button', { name: '定位' }).click();
  await audit.waitFor({ state: 'hidden' });
  await editorAction('保存草稿').click();
  const orderButton = page.getByRole('button', {
    name: '调整组顺序',
    exact: true,
  });
  await orderButton.waitFor();
  await orderButton.click();
  const orderDialog = page.getByRole('dialog');
  await orderDialog
    .getByRole('button', { name: '下移', exact: true })
    .first()
    .click();
  await orderDialog
    .getByRole('button', { name: '保存组顺序', exact: true })
    .click();
  await page.waitForFunction(() => !document.querySelector('#reload').disabled);
  await page
    .getByRole('button', { name: '编辑规则', exact: true })
    .first()
    .click();
  await editor.getByText('existing.example', { exact: true }).waitFor();
  await editor.getByLabel('切换规则组').selectOption({ index: 1 });
  await editor.getByText('sub.example.com', { exact: true }).waitFor();
  await page.setViewportSize({ width: 320, height: 800 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2,
    ),
    true,
  );
  await editorAction('文本').click();
  await cm.waitFor();
  await editorAction('查找替换').click();
  const panel = page.locator('.cm-search');
  await panel.waitFor();
  assert.equal(
    await panel.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        [...el.querySelectorAll('button, input.cm-textfield')].every(
          (control) => parseFloat(getComputedStyle(control).borderRadius) >= 8,
        ),
    ),
    true,
  );
  const warning = page.locator('.cm-line.sw-line-warning').first();
  await warning.waitFor();
  assert.equal(
    await warning.evaluate((row) => {
      const style = getComputedStyle(row.querySelector('.cm-lintRange'));
      return (
        getComputedStyle(row).backgroundColor !== 'rgba(0, 0, 0, 0)' &&
        style.backgroundImage === 'none' &&
        style.textDecorationLine === 'none'
      );
    }),
    true,
  );
  await panel.locator('input[name=case]').check();
  await panel.locator('input[name=search]').fill('sub.example.com');
  await panel.locator('input[name=replace]').fill('other.test');
  await panel.locator('button[name=replaceAll]').click();
  await cm.getByText('other.test', { exact: false }).waitFor();
  await panel.locator('button[name=close]').click();
  await panel.waitFor({ state: 'hidden' });
  await editorAction('检查整条路由').click();
  await audit.waitFor({ timeout: 8000 });
  assert.equal(
    await audit.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    true,
  );
  await audit.getByRole('button', { name: '关闭' }).click();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2,
    ),
    true,
  );
  assert.deepEqual(errors, []);

  console.log(
    '实时控制台回归通过：排队时缓存登录、变更提示、稍后、未保存输入保护、节点/订阅 DOM 增量保留、筛选保留和订阅名称覆盖/恢复隔离。',
  );
} finally {
  release?.();
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await rm(root, { recursive: true });
}
