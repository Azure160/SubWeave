// 反向验收：每个案例创建新的临时安装，不接受用户实例地址。
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { createUnifiedServer } from '../apps/control/dist/all.js';
import { ensureLocalInstallation } from '../apps/control/dist/initialize.js';
import {
  createCommonConfiguration,
  importBaseConfiguration,
  nodeCatalog,
} from '../packages/project/dist/index.js';
const { parse, stringify } = createRequire(
  new URL('../apps/control/package.json', import.meta.url),
)('yaml');
process.env.SUBWEAVE_REFRESH_INTERVAL_SECONDS = '0';
process.env.SUBWEAVE_BACKUP_INTERVAL_SECONDS = '0';
const fixture = `mixed-port: 7890
proxies:
  - {name: Node-A, type: ss, server: a.example.com, port: 443, cipher: aes-128-gcm, password: fake-a}
  - {name: Node-B, type: ss, server: b.example.com, port: 443, cipher: aes-128-gcm, password: fake-b}
  - {name: Node-C, type: ss, server: c.example.com, port: 443, cipher: aes-128-gcm, password: fake-c}
proxy-groups:
  - {name: Main, type: select, proxies: [Node-A, Node-B, Node-C]}
rules: ["MATCH,Main"]
`;
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
});
const failures = [];
let casesRun = 0;
async function scenario(name, prepare, task) {
  casesRun++;
  const root = await mkdtemp(join(tmpdir(), 'subweave-adversarial-'));
  const config = join(root, 'config'),
    data = join(root, 'data');
  const installation = await ensureLocalInstallation(config, data);
  const document = createCommonConfiguration(
    importBaseConfiguration(fixture).document,
  );
  const nodes = nodeCatalog(fixture, 'base-nodes');
  const output = document.profiles.find((profile) => !profile.common);
  output.outputs = ['mihomo'];
  output.autoRefresh = false;
  output.nodeSelection = {
    sourceIds: ['base-nodes'],
    nodeIds: nodes.map((node) => node.id),
  };
  await prepare?.(document, nodes, output);
  await writeFile(installation.projectPath, stringify(document));
  const server = await createUnifiedServer({
    configDirectory: config,
    dataDirectory: data,
    adminToken: installation.adminToken,
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = 'http://127.0.0.1:' + address.port;
  const headers = {
    authorization: 'Bearer ' + installation.adminToken,
    'content-type': 'application/json',
  };
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  let dismiss = false;
  page.on('dialog', (dialog) => {
    if (dismiss) {
      dismiss = false;
      return dialog.dismiss();
    }
    return dialog.type() === 'prompt' ? dialog.accept('副本') : dialog.accept();
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const ready = () =>
    page.waitForFunction(() => !document.querySelector('#reload')?.disabled);
  async function read() {
    const response = await fetch(origin + '/api/composition', { headers });
    assert.equal(response.status, 200);
    const body = await response.json();
    return {
      ...body,
      document: JSON.parse(body.documentJson),
      etag: response.headers.get('etag'),
    };
  }
  async function request(path, payload) {
    const state = await read();
    return fetch(origin + path, {
      method: 'POST',
      headers: { ...headers, 'if-match': state.etag },
      body: JSON.stringify(payload),
    });
  }
  async function command(action, options = {}) {
    const response = await request('/api/composition', { action, ...options });
    assert.equal(response.status, 200, '前置命令失败：' + action);
    return response.json();
  }
  async function names(profileId = output.id) {
    const response = await request('/api/preview', { profileId });
    assert.equal(response.status, 200, '实际输出检查失败');
    const body = await response.json();
    const confirmation = await request('/api/confirm', {
      candidateId: body.id,
    });
    assert.equal(confirmation.status, 200, '确认输出失败');
    const published = await confirmation.json();
    const path =
      published.path ??
      (
        await get('/api/links?profileId=' + encodeURIComponent(profileId))
      ).links.find((link) => link.path)?.path;
    assert.ok(path, '未得到可验证的分发链接');
    const actual = await fetch(new URL(path, origin));
    assert.equal(actual.status, 200, '已确认订阅无法实际下载');
    return parse(await actual.text()).proxies.map((node) => node.name);
  }
  async function get(path) {
    const response = await fetch(origin + path, { headers });
    assert.equal(response.status, 200);
    return response.json();
  }
  async function login(hash = 'subscriptions/' + output.id) {
    await page.goto(origin + '/admin/#' + hash);
    await page
      .getByLabel('登录密钥', { exact: true })
      .fill(installation.adminToken);
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await ready();
    await page.locator('#workspace').waitFor({ state: 'visible' });
  }
  const selection = async () => {
    await page
      .locator('.desk-list')
      .getByRole('link', { name: '节点范围', exact: true })
      .click();
  };
  const save = async () => {
    await page
      .getByRole('button', { name: '保存订阅设置', exact: true })
      .click();
    await ready();
  };
  try {
    await task({
      page,
      document,
      nodes,
      output,
      ready,
      read,
      request,
      command,
      names,
      login,
      selection,
      save,
      get,
      origin,
      data,
      dismissNext: () => {
        dismiss = true;
      },
    });
    assert.deepEqual(errors, [], '出现未处理的浏览器错误');
    console.log('通过：' + name);
  } catch (error) {
    failures.push(name);
    console.log('失败：' + name + '；' + String(error.message).split('\n')[0]);
  } finally {
    await page.close();
    await new Promise((done) => server.close(done));
    await rm(root, { recursive: true, force: true });
  }
}
try {
  await scenario(
    '跟随全部来源时，界面取消的节点不得进入实际输出',
    undefined,
    async ({ page, login, selection, save, names }) => {
      await login();
      await selection();
      await page.getByLabel(/始终包含全部可用节点|跟随全部来源/).check();
      await page.getByLabel('Node-C', { exact: true }).uncheck();
      await save();
      assert.ok(
        !(await names()).includes('Node-C'),
        '界面排除了 Node-C，但实际输出仍包含它',
      );
    },
  );
  await scenario(
    '被排除节点暂时停用后，仅改订阅名不得丢失排除项',
    (document, nodes, output) => {
      const id = nodes.find((node) => node.name === 'Node-C').id;
      output.nodeSelection = {
        sourceIds: ['base-nodes'],
        nodeIds: [],
        followSourceIds: ['base-nodes'],
        excludeNodeIds: [id],
      };
      document.sources[0].disabledNodeIds = [id];
    },
    async ({ page, nodes, login, ready, read, command, names }) => {
      await login();
      await page
        .locator('.desk-list')
        .getByRole('link', { name: '订阅管理', exact: true })
        .click();
      await page.getByLabel('订阅名称', { exact: true }).fill('仅改名称');
      await page.getByRole('button', { name: '保存订阅名称' }).click();
      await ready();
      const id = nodes.find((node) => node.name === 'Node-C').id;
      assert.ok(
        (await read()).document.profiles
          .find((profile) => !profile.common)
          .nodeSelection.excludeNodeIds.includes(id),
        '保存名称清除了暂不可用节点的排除记录',
      );
      await command('toggle-node', {
        sourceId: 'base-nodes',
        nodeId: id,
        enabled: true,
      });
      assert.ok(
        !(await names()).includes('Node-C'),
        '恢复通用节点后，分享范围被扩大',
      );
    },
  );
  await scenario(
    '本订阅策略改名后，例外规则应能引用其当前名称',
    undefined,
    async ({ page, document, output, command, login, ready, read }) => {
      const group = document.policyGroups[0];
      await command('save-policy-group', {
        scope: 'subscription',
        profileId: output.id,
        id: group.id,
        group: { ...group, name: '本订阅出口' },
      });
      await login();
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
      await page.keyboard.insertText('DOMAIN,only.example,本订阅出口');
      const saved = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/composition') &&
          response.request().method() === 'POST',
      );
      await page.getByRole('button', { name: '保存草稿', exact: true }).click();
      assert.equal((await saved).status(), 200, '有效的本订阅策略名被拒绝');
      await ready();
      assert.ok(
        (await read()).document.trafficRuleGroups.some((item) =>
          item.rules.some(
            (rule) =>
              rule.value === 'only.example' && rule.targetGroupId === group.id,
          ),
        ),
      );
    },
  );
  await scenario(
    '复制订阅后收缩范围，不得改变原订阅',
    undefined,
    async ({ page, output, login, selection, save, read, names }) => {
      await login('subscriptions');
      await page
        .getByRole('button', { name: '复制为另一个订阅', exact: true })
        .click();
      await page.getByRole('heading', { name: '副本', exact: true }).waitFor();
      await selection();
      await page.getByLabel('Node-C', { exact: true }).uncheck();
      await save();
      const copy = (await read()).document.profiles.find(
        (profile) => profile.name === '副本',
      );
      assert.equal((await names(copy.id)).length, 2);
      assert.equal((await names(output.id)).length, 3);
    },
  );
  await scenario(
    '旧节点分配仅在策略组中移除，保留固定成员与来源默认分配',
    undefined,
    async ({ page, login, command, read, ready, dismissNext }) => {
      const group = (await read()).document.policyGroups[0];
      const sourceId = 'base-nodes',
        nodeId = group.nodeIds[0];
      await command('source-default', { sourceId, groupId: group.id });
      await command('node-policy', { sourceId, nodeId, groupId: group.id });
      await login('policies');
      const policies = page.locator('#policies-view');
      await policies
        .getByRole('button', { name: '已有分配 · 2', exact: true })
        .click();
      const remove = policies
        .locator('.wp-panel .wp-row')
        .filter({ hasText: '节点优先分配' })
        .getByRole('button', { name: '移除分配' });
      dismissNext();
      await remove.click();
      await ready();
      assert.equal((await read()).document.assignmentRules.length, 2);
      await remove.click();
      await ready();
      await policies
        .getByRole('button', { name: '已有分配 · 1', exact: true })
        .waitFor();
      const draft = (await read()).document;
      assert.deepEqual(draft.policyGroups[0], group);
      assert.deepEqual(
        draft.assignmentRules.map((r) => r.matcher.type),
        ['source'],
      );
    },
  );
  await scenario(
    '取消跨表单保存确认后，两个输入都保留且不冒充已保存',
    undefined,
    async ({ page, login, ready, read, dismissNext }) => {
      await login('nodes');
      await page.getByLabel('选择节点：Node-A', { exact: true }).check();
      await page
        .locator('.node-batch')
        .getByRole('button', { name: '改标签' })
        .click();
      await page
        .getByLabel('标签（逗号分隔，留空清除）', { exact: true })
        .fill('未保存的批量内容');
      const row = page.locator('.node-row').filter({
        has: page.getByRole('heading', { name: 'Node-A', exact: true }),
      });
      await row.getByText('名称与标签', { exact: true }).click();
      await row
        .getByLabel('自定义名称（留空恢复来源默认名）', { exact: true })
        .fill('未保存的别名');
      dismissNext();
      await row.getByRole('button', { name: '保存修改', exact: true }).click();
      await ready();
      assert.equal(
        await row
          .getByLabel('自定义名称（留空恢复来源默认名）', { exact: true })
          .inputValue(),
        '未保存的别名',
      );
      assert.equal(
        await page
          .getByLabel('标签（逗号分隔，留空清除）', { exact: true })
          .inputValue(),
        '未保存的批量内容',
      );
      assert.match(await page.locator('#dirty').innerText(), /尚未保存/);
      assert.ok(!(await read()).document.sources[0].nodeNames);
    },
  );
  await scenario(
    '删除一个已发布订阅只撤销它，共用节点和其他订阅保留',
    undefined,
    async ({
      page,
      output,
      command,
      login,
      request,
      read,
      ready,
      names,
      get,
      origin,
    }) => {
      const copy = await command('create-subscription', {
        name: '保留订阅',
        copyFrom: output.id,
      });
      assert.equal((await names(copy.selectedProfileId)).length, 3);
      const preserved = (
        await get('/api/links?profileId=' + copy.selectedProfileId)
      ).links.find((link) => link.path).path;
      const preview = await (
        await request('/api/preview', { profileId: output.id })
      ).json();
      const confirmed = await request('/api/confirm', {
        candidateId: preview.id,
      });
      assert.equal(confirmed.status, 200);
      const primaryPath = (await confirmed.json()).path;
      assert.equal((await fetch(new URL(primaryPath, origin))).status, 200);
      await login();
      await page
        .locator('.desk-list')
        .getByRole('link', { name: '订阅管理', exact: true })
        .click();
      await page
        .getByRole('button', { name: '删除订阅并撤销链接', exact: true })
        .click();
      await ready();
      const state = (await read()).document;
      assert.ok(!state.profiles.some((profile) => profile.id === output.id));
      assert.equal(state.sources.length, 1);
      assert.equal((await fetch(new URL(primaryPath, origin))).status, 404);
      const remaining = await fetch(new URL(preserved, origin));
      assert.equal(remaining.status, 200, '删除一个订阅影响了另一个已发布链接');
      assert.equal(parse(await remaining.text()).proxies.length, 3);
    },
  );
  await scenario(
    '删除自动刷新的订阅后，后台任务不得重新发布它',
    (document, nodes, output) => {
      output.autoRefresh = true;
    },
    async ({ output, document, request, command, get }) => {
      const preview = await (
        await request('/api/preview', { profileId: output.id })
      ).json();
      assert.equal(
        (await request('/api/confirm', { candidateId: preview.id })).status,
        200,
      );
      await command('delete-subscription', {
        scope: 'subscription',
        profileId: output.id,
        confirmStopped: true,
      });
      assert.equal((await request('/api/tasks/refresh', {})).status, 200);
      const id = output.publicationId ?? document.publicationId;
      const publication = (await get('/api/publications')).publications.find(
        (item) => item.id === id,
      );
      assert.equal(publication, undefined, '删除后仍保留发布记录');
    },
  );
  await scenario(
    '编辑 HY2 指纹与 VLESS 名称不丢失证书固定或 REALITY 布尔选项',
    undefined,
    async ({ page, command, login, ready, read }) => {
      const reality = {
        'public-key': 'fixture',
        'short-id': '0123',
        'support-x25519mlkem768': true,
      };
      for (const proxy of [
        {
          name: 'PinDemo',
          type: 'hysteria2',
          server: 'hy.example.com',
          port: 443,
          password: 'fixture',
          fingerprint: 'ab'.repeat(32),
        },
        {
          name: 'RealityDemo',
          type: 'vless',
          server: 'v.example.com',
          port: 443,
          uuid: '11111111-1111-4111-8111-111111111111',
          tls: true,
          'reality-opts': reality,
        },
      ])
        await command('save-node', { sourceId: 'base-nodes', proxy });
      await login('nodes');
      for (const name of ['PinDemo', 'RealityDemo']) {
        const row = page.locator('.node-row').filter({ hasText: name });
        await row
          .getByRole('button', { name: '查看 / 编辑', exact: true })
          .click();
        if (name === 'PinDemo')
          await row
            .getByLabel('fingerprint', { exact: true })
            .fill('06'.repeat(32));
        else
          await row
            .getByLabel('节点名称', { exact: true })
            .fill('RealityEdited');
        const saved = page.waitForResponse(
          (r) =>
            r.url().endsWith('/api/composition') &&
            r.request().method() === 'POST',
        );
        await row.getByRole('button', { name: '应用节点修改' }).click();
        assert.equal((await saved).status(), 200);
        await ready();
      }
      const proxies = parse(
        (await read()).document.sources.find((s) => s.id === 'base-nodes')
          .content,
      ).proxies;
      const pin = proxies.find((p) => p.name === 'PinDemo');
      assert.equal(pin.fingerprint, '06'.repeat(32));
      assert.equal(pin['client-fingerprint'], undefined);
      assert.equal(pin['skip-cert-verify'], undefined);
      assert.deepEqual(
        proxies.find((p) => p.name === 'RealityEdited')['reality-opts'],
        reality,
      );
    },
  );
  await scenario(
    '订阅自己的例外不应出现在通用规则库',
    undefined,
    async ({ page, output, command, login }) => {
      await command('save-exceptions', {
        scope: 'subscription',
        profileId: output.id,
        rules: 'DOMAIN,only.example,DIRECT',
      });
      await login('rules');
      await page.locator('#rules-view .wp-list').waitFor();
      assert.equal(
        await page
          .locator('#rules-view')
          .getByText('本订阅例外', { exact: true })
          .count(),
        0,
        '本订阅例外被当作通用规则素材展示',
      );
    },
  );
  await scenario(
    '恢复通用路由后，旧例外不应成为通用规则素材',
    undefined,
    async ({ page, output, command, login }) => {
      await command('save-exceptions', {
        scope: 'subscription',
        profileId: output.id,
        rules: 'DOMAIN,only.example,DIRECT',
      });
      await command('reset-section', {
        scope: 'subscription',
        profileId: output.id,
        section: 'routing',
      });
      await login('rules');
      await page.locator('#rules-view .wp-list').waitFor();
      assert.equal(
        await page
          .locator('#rules-view')
          .getByText('本订阅例外', { exact: true })
          .count(),
        0,
        '恢复通用后遗留的私有例外污染了通用素材',
      );
    },
  );
  await scenario(
    '删除的草稿写入失败时，不得误停发已有链接',
    undefined,
    async ({ page, output, login, names, get, origin, data, ready, read }) => {
      await names();
      const link = (await get('/api/links?profileId=' + output.id)).links.find(
        (item) => item.path,
      ).path;
      await writeFile(
        join(data, 'project-revisions'),
        'fault fixture: not a directory',
      );
      await login();
      await page
        .locator('.desk-list')
        .getByRole('link', { name: '订阅管理', exact: true })
        .click();
      await page
        .getByRole('button', { name: '删除订阅并撤销链接', exact: true })
        .click();
      await ready();
      assert.equal(
        (await fetch(new URL(link, origin))).status,
        200,
        '删除失败却撤销了线上链接',
      );
      assert.ok(
        (await read()).document.profiles.some(
          (profile) => profile.id === output.id,
        ),
      );
    },
  );
  await scenario(
    '停发再恢复后，界面中的旧预览必须失效',
    (document, nodes, output) => {
      output.autoRefresh = true;
    },
    async ({ page, output, document, login, names, ready, get, request }) => {
      await names();
      await login();
      await page
        .getByRole('button', { name: '检查并预览', exact: true })
        .click();
      await ready();
      const publicationId = output.publicationId ?? document.publicationId;
      const current = (await get('/api/publications')).publications.find(
        (item) => item.id === publicationId,
      ).activeReleaseId;
      assert.equal(
        (
          await request('/api/publications', {
            publicationId,
            expectedReleaseId: current,
            releaseId: null,
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await request('/api/publications', {
            publicationId,
            expectedReleaseId: null,
            releaseId: current,
          })
        ).status,
        200,
      );
      await page
        .getByRole('button', { name: '确认更新订阅', exact: true })
        .click();
      await ready();
      assert.match(
        await page.locator('#notification').innerText(),
        /线上内容已改变/,
      );
      assert.equal(
        (await get('/api/publications')).publications.find(
          (item) => item.id === publicationId,
        ).refreshing,
        false,
      );
    },
  );
  await scenario(
    '首次链接创建失败应说明已发布，并允许只补建链接',
    undefined,
    async ({ page, login, data, ready, get, origin }) => {
      const database = new DatabaseSync(join(data, 'subweave.sqlite'));
      try {
        database.exec(
          "CREATE TRIGGER link_fault BEFORE INSERT ON distribution_tokens BEGIN SELECT RAISE(ABORT, 'link fault fixture'); END;",
        );
        await login();
        await page
          .getByRole('button', { name: '检查并预览', exact: true })
          .click();
        await ready();
        await page
          .getByRole('button', { name: '确认更新并创建链接', exact: true })
          .click();
        await ready();
        assert.match(
          await page.locator('#notification').innerText(),
          /配置已更新.*链接/,
        );
        const before = (await get('/api/publications')).publications[0]
          .activeReleaseId;
        assert.ok(before);
        database.exec('DROP TRIGGER link_fault');
        await page
          .locator('.desk-list')
          .getByRole('link', { name: '订阅链接', exact: true })
          .click();
        await page
          .getByRole('button', { name: '创建新的独立链接', exact: true })
          .click();
        await ready();
        const link = await page
          .getByLabel('订阅链接（请妥善保管）', { exact: true })
          .inputValue();
        assert.equal((await fetch(new URL(link, origin))).status, 200);
        assert.equal(
          (await get('/api/publications')).publications[0].activeReleaseId,
          before,
          '补建链接不应重新发布',
        );
      } finally {
        database.close();
      }
    },
  );
} finally {
  await browser.close();
}
if (failures.length) {
  console.log('反向验收未通过：' + failures.length + ' 项。');
  process.exitCode = 1;
} else
  console.log(
    '反向验收全部通过：' +
      casesRun +
      ' 个独立临时安装，实际输出及保存状态均核对。',
  );
