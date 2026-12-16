export const INDEX_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SubWeave · 配置工作台</title><link rel="stylesheet" href="/app.css"></head>
<body><main><header><div><p class="eyebrow">SUBWEAVE / 配置工作台</p><h1>管理节点与路由，发布自己的订阅</h1><p>新增节点或接入订阅，组合路由，为自己和朋友发布不同的版本。</p></div><span id="state" role="status" aria-live="polite">未连接</span></header>
<section class="auth"><label for="token">管理令牌</label><input id="token" type="password" autocomplete="off" placeholder="只保留在当前页面内存中"><button id="connect">进入工作台</button><button id="disconnect" class="secondary" hidden>断开连接</button></section>
<p id="notification" role="alert" hidden></p><section id="workspace" hidden><aside><a class="wordmark" href="#overview">SubWeave<span>配置工作台</span></a><nav aria-label="主菜单"><a href="#overview">总览<small>从这里开始</small></a><a href="#nodes">节点管理<small>新增、导入与编辑</small></a><a href="#sources">来源管理<small>订阅、文件与更新</small></a><a href="#versions">订阅版本<small>完整版与分享版</small></a><a href="#rules">路由方案<small>规则、顺序与在线名单</small></a><a href="#policies">策略组<small>节点成员与可用出口</small></a><a href="#settings">客户端设置<small>继承、覆盖与移除</small></a><a href="#publish">预览与发布<small>检查结果、分发链接</small></a><a href="#operations">运行与备份<small>更新、额度与恢复</small></a><a href="#advanced">高级配置<small>YAML 与底层实体</small></a></nav></aside><div class="workspace-content"><div class="workspace-toolbar"><div><p class="eyebrow">WORKSPACE</p><h2 id="page-title">总览</h2></div><div class="toolbar-actions"><label for="profile">当前订阅版本</label><select id="profile"></select><button id="save" class="secondary">保存草稿</button><button id="compile">保存并预览</button></div></div><p id="page-context" class="notice"></p><p id="dirty" class="hint">草稿已保存 · 发布是独立操作</p>
<section data-page="overview"><div id="overview-view"></div></section>
<section data-page="nodes" hidden><div id="nodes-view"></div></section>
<section data-page="materials" hidden><div id="materials-view"></div><article><h2>来源优先级</h2><p class="hint">拖动或点击箭头排序，靠前优先。重名靠前缀区分，连接重复仍按优先级去重。</p><ol id="sources"></ol></article></section>
<section data-page="versions" hidden><div id="versions-view"></div></section>
<section data-page="rules" hidden><div id="rules-view"></div></section>
<section data-page="policies" hidden><div id="policies-view"></div></section>
<section data-page="settings" hidden><div id="settings-view"></div></section>
<section data-page="publish" hidden><article><h2>预览与发布</h2><p class="hint">草稿与在线订阅分开。先预览实际节点范围和规则顺序，再发布当前版本。</p><p id="publication-state" class="notice"></p><div class="actions"><label for="output-target">预览格式</label><select id="output-target"><option value="mihomo">Mihomo / Clash Meta</option><option value="uri">分享链接（仅节点）</option></select><button id="publish">保存并发布当前版本</button><button id="download-output" class="secondary">下载预览配置</button></div><p id="result-summary" role="status">尚未预览</p><div id="preview-view"></div><details><summary>完整配置与详细诊断（可能包含敏感信息）</summary><div class="actions"><button id="show-content" class="secondary">显示配置</button><button id="show-explain" class="secondary">冲突与分配说明</button><button id="show-diagnostics" class="secondary">诊断</button></div><pre id="output" tabindex="0"></pre></details></article><article><h2>当前版本的订阅链接</h2><div class="actions"><label>过期时间（可选）<input id="expiry" type="datetime-local"></label><button id="create-token">创建订阅链接</button><button id="refresh-tokens" class="secondary">刷新链接列表</button></div><p class="hint">各版本独立管理链接。明文只展示一次；复制后请安全保存。撤销不会抹除客户端已下载的配置。</p><div id="new-subscription"></div><div id="tokens"></div></article></section>
<section data-page="operations" hidden><article><h2>运行任务</h2><div class="actions"><button id="run-refresh">刷新已发布版本</button><button id="task-status" class="secondary">刷新任务状态</button></div><p class="hint">默认每小时按上次明确发布的配置刷新上游，不发布草稿；失败保留旧发布。</p><div id="tasks"></div></article><article><h2>发布历史与停发</h2><p class="hint">管理现有订阅的发布版本。停发不删除历史或令牌；重新发布时未撤销的旧链接可重新使用。</p><button id="publication-list" class="secondary">读取发布列表</button><div id="publications"></div><div id="publication-history"></div></article><article><h2>机场用量与快照</h2><p class="hint">各机场单独展示其上报额度，不合并伪造总用量。这不是实时计量。</p><button id="refresh-status" class="secondary">刷新显示</button><div id="usage"></div></article><article><h2>完整加密备份</h2><div class="actions"><button id="backup-create">创建完整备份</button><button id="backup-list" class="secondary">刷新备份列表</button></div><p class="hint">默认每天创建，保留最近 7 份。请下载到别处，并单独保存 backup-key 命令提供的恢复密钥。同机备份不是异地容灾。</p><div id="backups"></div></article></section>
<section data-page="advanced" hidden><article><h2>项目 YAML</h2><p class="hint">日常编排无需编辑这里。手工修改后先校验应用，再保存。原始导入文件不会被覆盖。</p><label class="sr-only" for="editor">项目 YAML</label><textarea id="editor" spellcheck="false"></textarea><div class="actions"><button id="apply-yaml">校验应用到草稿</button><button id="reload" class="secondary">重新加载服务器版本</button><button id="download-project" class="secondary">下载项目（含敏感信息）</button></div></article><details><summary>底层实体编辑器</summary><p class="hint">复杂继承、分配规则、名单及额度保护。引用标识须一致，变更后请预览检查。</p><div id="structured-editor"></div></details><details><summary>兼容入口：手工添加信息源</summary><form id="add-source"><label>标识<input id="source-id" required pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,63}"></label><label>名称<input id="source-name" required maxlength="128"></label><label>类型<select id="source-type"><option value="inline">节点 / YAML</option><option value="url">订阅 URL</option></select></label><label>内容<textarea id="source-content" required rows="4"></textarea></label><label>新节点默认策略<select id="source-group"></select></label><label class="checkbox"><input id="source-metered" type="checkbox">收费计量订阅</label><button type="submit">加入当前版本</button></form></details></section>
</div></section></main><script type="module" src="/app.js"></script></body></html>`;

export const APP_CSS = `:root{font-family:system-ui,"Microsoft YaHei",sans-serif;color:#1c2b3b;background:#f4f6f9;line-height:1.6}*{box-sizing:border-box}body{margin:0}main{max-width:1320px;margin:auto;padding:32px}header,.actions,.auth{display:flex;gap:12px;align-items:center;flex-wrap:wrap}header{justify-content:space-between;gap:24px;padding:12px 0 24px}h1{margin:6px 0;font-size:clamp(24px,3vw,36px);letter-spacing:-1px}h2{font-size:18px;margin:0 0 12px}.eyebrow{font:600 12px ui-monospace,monospace;letter-spacing:2px;color:#365ad7}p{margin:6px 0 14px}#state{border:1px solid #d5ddec;border-radius:24px;padding:6px 16px;background:white}.auth,article,.actions{background:white;border:1px solid #dce3ee;border-radius:12px;padding:18px}article{margin-top:18px}.actions{justify-content:flex-start}section#workspace{margin-top:24px}.grid{display:grid;grid-template-columns:340px minmax(0,1fr);gap:20px}input,select,button,textarea{font:inherit;border:1px solid #bbc8d9;border-radius:7px;padding:9px 12px;min-width:0}input,select,textarea{background:#fff;color:inherit}button{background:#365ad7;color:white;border-color:#365ad7;cursor:pointer;font-weight:600}button.secondary{background:white;color:#365ad7;border-color:#ced8ec}button:disabled{opacity:.5;cursor:wait}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #9ab2ff;outline-offset:2px}.auth input{flex:1;min-width:180px}label{display:block;font-size:14px}form label{margin-top:12px}form input,form textarea,form select{width:100%;display:block}form .checkbox{display:flex;align-items:center;gap:8px}form input[type=checkbox]{width:auto}textarea#editor{width:100%;min-height:570px;font:13px/1.7 ui-monospace,monospace;resize:vertical;background:#f8fafc}ol{padding:0;list-style:none}li.source{display:flex;justify-content:space-between;align-items:center;padding:10px;margin:8px 0;border:1px solid #e1e7f1;border-radius:8px;gap:8px;background:#f8faff;cursor:grab}li.source button{padding:3px 8px}li.source small{display:block;color:#65738a}.hint{font-size:13px;color:#65738a}summary{cursor:pointer;color:#365ad7;font-weight:600}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.65 ui-monospace,monospace;background:#142338;color:#e5edfa;padding:20px;border-radius:9px;max-height:650px;overflow:auto;min-height:100px}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}td,th{text-align:left;padding:9px;border-bottom:1px solid #e2e7ef;overflow-wrap:anywhere}.table-wrap{overflow-x:auto}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}[hidden]{display:none!important}@media(max-width:850px){main{padding:18px}.grid{grid-template-columns:1fr}textarea#editor{min-height:420px}}`;

export const APP_JS = String.raw`
import { mountEditor } from '/forms.js';
import { mountWorkspace } from '/workspace.js';
let etag = '',
  token = '',
  documentState,
  savedContent = '',
  lastResult = {},
  busy = false,
  schema,
  reloadForms,
  workspaceReload,
  catalog = {},
  yamlPending = false;
let workspacePending = false,
  advancedPending = false,
  currentProfile = '',
  appliedContent = '',
  previewSnapshot,
  publishedRecords = [];
const q = (s) => document.querySelector(s);
const dirty = () => q('#editor').value !== savedContent;
const profile = () => q('#profile').value;
const hasPendingForm = () => workspacePending || advancedPending;
function clearPendingForms() {
  workspacePending = false;
  advancedPending = false;
}
function invalidatePreview(message = '草稿已改变，请重新预览') {
  lastResult = {};
  previewSnapshot = undefined;
  q('#output').replaceChildren();
  q('#result-summary').textContent = message;
  if (workspaceReload?.preview) workspaceReload.preview();
}
function previewIsCurrent() {
  return (
    !hasPendingForm() &&
    !yamlPending &&
    previewSnapshot?.content === q('#editor').value &&
    previewSnapshot?.profileId === profile() &&
    previewSnapshot?.target === q('#output-target').value
  );
}
function updateDirty() {
  q('#dirty').textContent = hasPendingForm()
    ? '表单有尚未应用的修改'
    : yamlPending
      ? 'YAML 尚未校验应用'
      : dirty()
        ? '草稿有更改 · 尚未发布'
        : '草稿已保存 · 后台只刷新已经发布的配置';
}
document.addEventListener('subweave:form-pending', (event) => {
  workspacePending = event.detail === true;
  updateDirty();
});
for (const selector of ['#structured-editor', '#add-source'])
  q(selector).addEventListener('input', () => {
    advancedPending = true;
    updateDirty();
  });
async function api(path, options = {}) {
  const r = await fetch(path, {
    ...options,
    headers: {
      authorization: 'Bearer ' + token,
      'content-type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await r.json().catch(() => ({ error: 'HTTP ' + r.status }));
  if (!r.ok)
    throw new Error(
      r.status === 412
        ? '配置已被其他操作修改，请重新加载后再保存'
        : data.error || JSON.stringify(data.diagnostics || data, null, 2),
    );
  return { data, r };
}
function display(value) {
  q('#output').textContent =
    typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}
async function run(work) {
  if (busy) return;
  busy = true;
  const controls = [
    ...document.querySelectorAll('button,input,select,textarea'),
  ].filter((n) => !n.disabled);
  controls.forEach((b) => (b.disabled = true));
  try {
    q('#notification').hidden = true;
    await work();
  } catch (e) {
    q('#notification').textContent = e.message;
    q('#notification').hidden = false;
    q('#state').textContent = '操作失败';
  } finally {
    busy = false;
    controls.forEach((b) => (b.disabled = false));
    updatePublicationState();
  }
}
function publication() {
  const p = documentState.profiles.find((p) => p.id === profile());
  return p?.publicationId || documentState.publicationId;
}
function updatePublicationState() {
  const current =
    documentState && publishedRecords.find((p) => p.id === publication());
  const formats = documentState
    ? (
        documentState.profiles.find((p) => p.id === profile())?.outputs ??
        documentState.outputs
      ).join(' / ')
    : '';
  q('#publication-state').textContent =
    (current?.activeReleaseId
      ? '在线：订阅提供上次发布的内容。'
      : '当前版本尚未发布或已停发；请先预览并发布。') +
    ' 本版发布格式：' +
    formats +
    '。格式可在订阅版本中修改；下方选择器仅用于预览。';
  q('#create-token').disabled = !current?.activeReleaseId;
}
async function publicationStatus() {
  publishedRecords = (await api('/api/publications')).data.publications;
  updatePublicationState();
}
function groupsForProfile(id, visited = new Set()) {
  if (visited.has(id)) return [];
  visited.add(id);
  const p = documentState.profiles.find((p) => p.id === id);
  if (!p) return [];
  let groups = [
    ...new Set(
      (p.extends || []).flatMap((parent) => groupsForProfile(parent, visited)),
    ),
  ];
  const patch = p.policyGroupIds;
  if (patch) {
    if (patch.operation === 'replace') groups = patch.values;
    else if (patch.operation === 'remove')
      groups = groups.filter((id) => !patch.values.includes(id));
    else
      groups =
        patch.operation === 'prepend'
          ? [...patch.values, ...groups]
          : [...groups, ...patch.values];
  }
  return [...new Set(groups)];
}
function renderGroups() {
  const ids = groupsForProfile(profile());
  q('#source-group').replaceChildren(
    ...documentState.policyGroups
      .filter((g) => ids.includes(g.id))
      .map((g) => new Option(g.name, g.id)),
  );
}
function render(doc) {
  appliedContent = q('#editor').value;
  documentState = doc;
  const selected = profile();
  q('#profile').replaceChildren(
    ...doc.profiles.map((p) => new Option(p.name, p.id)),
  );
  q('#profile').value = doc.profiles.some((p) => p.id === selected)
    ? selected
    : doc.defaultProfile;
  renderGroups();
  updatePublicationState();
  const list = q('#sources');
  list.textContent = '';
  const ordered = [...doc.sources].sort(
    (a, b) => b.priority - a.priority || a.id.localeCompare(b.id, 'en'),
  );
  ordered.forEach((s, index) => {
    const li = document.createElement('li');
    li.className = 'source';
    li.draggable = true;
    li.dataset.id = s.id;
    const title = document.createElement('span');
    title.textContent = s.name;
    const hint = document.createElement('small');
    hint.textContent = s.type === 'url' ? '远程更新' : '本地素材';
    title.append(hint);
    li.append(title);
    const actions = document.createElement('span');
    for (const [label, delta] of [
      ['↑', -1],
      ['↓', 1],
    ]) {
      const button = document.createElement('button');
      button.className = 'secondary';
      button.textContent = label;
      button.setAttribute('aria-label', s.name + (delta < 0 ? '上移' : '下移'));
      button.onclick = () =>
        run(async () => {
          const ids = ordered.map((s) => s.id),
            to = index + delta;
          if (to < 0 || to >= ids.length) return;
          [ids[index], ids[to]] = [ids[to], ids[index]];
          await applySourceOrder(ids);
        });
      actions.append(button);
    }
    li.append(actions);
    li.ondragstart = (e) => e.dataTransfer.setData('text/plain', s.id);
    li.ondragover = (e) => e.preventDefault();
    li.ondrop = (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain'),
        ids = ordered.map((s) => s.id);
      if (!ids.includes(id) || id === s.id) return;
      ids.splice(ids.indexOf(id), 1);
      ids.splice(ids.indexOf(s.id), 0, id);
      run(() => applySourceOrder(ids));
    };
    list.append(li);
  });
  updateDirty();
  if (reloadForms) reloadForms();
  if (workspaceReload) workspaceReload();
}
async function transform(edit, confirmed = false) {
  if (
    !confirmed &&
    workspacePending &&
    !confirm('还有未应用的表单输入。继续会放弃这些输入，确定吗？')
  )
    return false;
  const { data } = await api('/api/project/transform', {
    method: 'POST',
    body: JSON.stringify({ content: q('#editor').value, ...edit }),
  });
  q('#editor').value = data.content;
  clearPendingForms();
  invalidatePreview();
  render(data.document);
  return true;
}
async function applySourceOrder(sourceOrder) {
  if (yamlPending) throw new Error('请先校验或放弃未应用的高级 YAML 修改');
  if (
    hasPendingForm() &&
    !confirm('还有未应用的表单输入。继续排序会放弃这些输入，确定吗？')
  )
    return;
  await transform({ sourceOrder }, true);
  await saveDraft();
  q('#notification').textContent = '来源顺序已保存到草稿，已发布订阅不变。';
  q('#notification').hidden = false;
}
async function reload() {
  const { data, r } = await api('/api/project');
  etag = r.headers.get('etag');
  savedContent = data.content;
  q('#editor').value = data.content;
  clearPendingForms();
  yamlPending = false;
  invalidatePreview('当前版本尚未预览');
  render(data.document);
  currentProfile = profile();
  q('#state').textContent = '已连接';
}
function table(target, head, rows) {
  const wrapper = document.createElement('div');
  wrapper.className = 'table-wrap';
  const table = document.createElement('table');
  const header = document.createElement('tr');
  head.forEach((value) => {
    const th = document.createElement('th');
    th.textContent = value;
    header.append(th);
  });
  table.append(header);
  rows.forEach((values) => {
    const row = document.createElement('tr');
    values.forEach((value) => {
      const cell = document.createElement('td');
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value;
      row.append(cell);
    });
    table.append(row);
  });
  wrapper.append(table);
  q(target).replaceChildren(wrapper);
}
function bytes(value) {
  if (value === undefined) return '未知';
  const n = BigInt(value);
  return (
    (n / 1073741824n).toString() +
    '.' +
    (((n % 1073741824n) * 100n) / 1073741824n).toString().padStart(2, '0') +
    ' GiB'
  );
}
async function sourceStatus() {
  const { data } = await api('/api/sources/status');
  for (const s of data.sources) if (s.nodes) catalog[s.id] = s.nodes;
  table(
    '#usage',
    ['信息源', '已用 / 总额', '剩余', '到期', '最近成功刷新'],
    data.sources.map((s) => [
      s.name + (s.metered ? ' · 计费' : ''),
      s.usage
        ? bytes(s.usage.usedBytes) + ' / ' + bytes(s.usage.totalBytes)
        : '未上报',
      bytes(s.usage?.remainingBytes),
      s.usage?.expiresAt
        ? new Date(s.usage.expiresAt).toLocaleString()
        : '未知',
      s.fetchedAt ? new Date(s.fetchedAt).toLocaleString() : '尚无快照',
    ]),
  );
}
async function tokenStatus() {
  const selectedProfile = profile();
  const { data } = await api(
    '/api/tokens?profileId=' + encodeURIComponent(selectedProfile),
  );
  if (profile() !== selectedProfile) return;
  table(
    '#tokens',
    ['标识', '创建时间', '到期', '状态', '操作'],
    data.tokens.map((t) => {
      const button = document.createElement('button');
      button.className = 'secondary';
      button.textContent = '撤销';
      button.onclick = () =>
        run(async () => {
          if (!confirm('撤销后，此凭据对应的订阅将无法更新。继续？')) return;
          await api(
            '/api/tokens/' +
              encodeURIComponent(t.id) +
              '?profileId=' +
              encodeURIComponent(selectedProfile),
            { method: 'DELETE' },
          );
          await tokenStatus();
        });
      return [
        t.id,
        new Date(t.createdAt).toLocaleString(),
        t.expiresAt ? new Date(t.expiresAt).toLocaleString() : '长期',
        t.revokedAt
          ? '已撤销'
          : t.expiresAt && Date.parse(t.expiresAt) <= Date.now()
            ? '已过期'
            : '有效',
        button,
      ];
    }),
  );
}
q('#connect').onclick = () =>
  run(async () => {
    token = q('#token').value;
    schema = (await api('/api/schema')).data;
    await reload();
    reloadForms = mountEditor(
      q('#structured-editor'),
      schema,
      () => documentState,
      transform,
      run,
    );
    await sourceStatus();
    await publicationStatus();
    workspaceReload = mountWorkspace({
      getDocument: () => documentState,
      getProfile: profile,
      getCatalog: () => catalog,
      setCatalog: (id, nodes) => {
        catalog[id] = nodes;
      },
      getResult: () => lastResult,
      api,
      run,
      persistDraft: saveDraft,
      hasAdvancedPending: () => advancedPending,
      transform,
      applyDraft: (data) => {
        clearPendingForms();
        q('#editor').value = data.content;
        yamlPending = false;
        invalidatePreview();
        if (data.changedSourceId) delete catalog[data.changedSourceId];
        if (data.catalogSourceId)
          catalog[data.catalogSourceId] = data.catalog ?? [];
        if (data.catalog) {
          for (const sourceId of new Set(
            data.catalog.map((node) => node.sourceId),
          ))
            catalog[sourceId] = data.catalog.filter(
              (node) => node.sourceId === sourceId,
            );
        }
        if (data.selectedProfileId) {
          render(data.document);
          q('#profile').value = data.selectedProfileId;
          q('#profile').dispatchEvent(new Event('change'));
        } else render(data.document);
        if (workspaceReload) workspaceReload();
      },
      selectProfile: (id) => {
        q('#profile').value = id;
        q('#profile').dispatchEvent(new Event('change'));
      },
      notify: (message) => {
        q('#notification').textContent = message;
        q('#notification').hidden = false;
      },
      getContent: () => {
        if (yamlPending) throw new Error('请先校验应用高级 YAML 修改');
        return q('#editor').value;
      },
    });
    await tokenStatus();
    await taskStatus();
    q('#token').value = '';
    q('#workspace').hidden = false;
    q('#disconnect').hidden = false;
    q('header').append(q('#disconnect'));
    q('.auth').hidden = true;
  });
q('#disconnect').onclick = () => {
  if ((dirty() || hasPendingForm()) && !confirm('丢弃未保存草稿并断开连接？'))
    return;
  clearPendingForms();
  token = '';
  etag = '';
  savedContent = '';
  documentState = undefined;
  lastResult = {};
  previewSnapshot = undefined;
  reloadForms = undefined;
  schema = undefined;
  workspaceReload = undefined;
  catalog = {};
  publishedRecords = [];
  appliedContent = '';
  yamlPending = false;
  for (const id of [
    'output',
    'usage',
    'tokens',
    'structured-editor',
    'tasks',
    'publications',
    'publication-history',
    'backups',
    'sources',
    'overview-view',
    'materials-view',
    'nodes-view',
    'versions-view',
    'rules-view',
    'policies-view',
    'settings-view',
    'preview-view',
    'new-subscription',
  ])
    q('#' + id).replaceChildren();
  q('#editor').value = '';
  q('#notification').textContent = '';
  q('#notification').hidden = true;
  q('#workspace').hidden = true;
  q('#disconnect').hidden = true;
  q('.auth').append(q('#disconnect'));
  q('.auth').hidden = false;
  q('#state').textContent = '已断开';
};
q('#reload').onclick = () =>
  run(async () => {
    if ((dirty() || hasPendingForm()) && !confirm('放弃未保存修改并重新加载？'))
      return;
    await reload();
  });
q('#editor').oninput = () => {
  yamlPending = true;
  invalidatePreview('YAML 已改变，请校验应用后重新预览');
  updateDirty();
};
async function saveDraft() {
  if (hasPendingForm())
    throw new Error('请先点击表单中的“应用”按钮，再保存或预览');
  if (yamlPending) throw new Error('请先在高级配置校验应用 YAML 修改');
  if (!dirty()) return;
  const selected = profile();
  const { r } = await api('/api/project', {
    method: 'PUT',
    headers: { 'if-match': etag },
    body: JSON.stringify({ content: q('#editor').value }),
  });
  etag = r.headers.get('etag');
  savedContent = q('#editor').value;
  q('#profile').value = selected;
  updateDirty();
  q('#state').textContent = '草稿已保存';
}
q('#save').onclick = () => run(saveDraft);
for (const action of ['compile', 'publish'])
  q('#' + action).onclick = () =>
    run(async () => {
      if (
        action === 'publish' &&
        !confirm('发布当前版本？此版本已有订阅链接会更新，其他版本不变。')
      )
        return;
      await saveDraft();
      if (action === 'compile') invalidatePreview('正在预览当前版本');
      let data;
      try {
        ({ data } = await api('/api/' + action, {
          method: 'POST',
          headers: { 'if-match': etag },
          body: JSON.stringify({
            profileId: profile(),
            target: q('#output-target').value,
          }),
        }));
      } catch (error) {
        if (action === 'compile')
          invalidatePreview('预览失败，请检查上方诊断后重试');
        throw error;
      }
      if (action === 'compile') {
        lastResult = data;
        previewSnapshot = {
          content: q('#editor').value,
          profileId: profile(),
          target: q('#output-target').value,
        };
      }
      q('#result-summary').textContent =
        action === 'compile'
          ? '预览通过 · ' +
            (data.explain?.conflicts.length || 0) +
            ' 个冲突 · ' +
            (data.diagnostics?.length || 0) +
            ' 条诊断'
          : '当前版本已发布 · ' + publication();
      display(
        action === 'compile'
          ? '预览通过。需要时点击“显示配置”查看完整内容。'
          : '发布成功，订阅链接已更新。',
      );
      await sourceStatus();
      if (action === 'publish') await publicationStatus();
      if (workspaceReload) workspaceReload();
      location.hash = 'publish';
    });
q('#create-token').onclick = () =>
  run(async () => {
    if (
      !publishedRecords.some((p) => p.id === publication() && p.activeReleaseId)
    )
      throw new Error('请先发布当前版本，再创建可用的订阅链接');
    await saveDraft();
    const expiry = q('#expiry').value;
    const { data } = await api('/api/tokens', {
      method: 'POST',
      body: JSON.stringify({
        profileId: profile(),
        target: q('#output-target').value,
        ...(expiry ? { expiresAt: new Date(expiry).toISOString() } : {}),
      }),
    });
    const field = document.createElement('input');
    field.value = data.url ?? new URL(data.path, location.origin).href;
    field.readOnly = true;
    field.setAttribute('aria-label', '新订阅链接');
    const label = document.createElement('p');
    label.textContent = '请立即安全保存，明文只显示一次：';
    q('#new-subscription').replaceChildren(label, field);
    await tokenStatus();
  });
q('#profile').onchange = () => {
  if (
    (hasPendingForm() || yamlPending) &&
    !confirm('切换版本将放弃未应用的表单或 YAML 输入，继续？')
  ) {
    q('#profile').value = currentProfile;
    return;
  }
  clearPendingForms();
  if (yamlPending) q('#editor').value = appliedContent;
  yamlPending = false;
  currentProfile = profile();
  invalidatePreview('当前版本尚未预览');
  q('#new-subscription').replaceChildren();
  q('#tokens').replaceChildren();
  renderGroups();
  updatePublicationState();
  if (workspaceReload) workspaceReload();
  void tokenStatus().catch((error) => {
    q('#notification').textContent = error.message;
    q('#notification').hidden = false;
  });
};
q('#refresh-status').onclick = () => run(sourceStatus);
q('#refresh-tokens').onclick = () => run(tokenStatus);
async function taskStatus() {
  const { data } = await api('/api/tasks');
  table(
    '#tasks',
    ['任务', '运行中', '最近结果', '最近成功', '下次运行'],
    [
      ['订阅更新', data.refresh],
      ['完整备份', data.backup],
    ].map(([name, s]) => [
      name,
      s.running ? '是' : '否',
      { never: '尚未运行', success: '成功', failed: '失败' }[s.outcome],
      s.lastSucceededAt ? new Date(s.lastSucceededAt).toLocaleString() : '无',
      s.nextRunAt
        ? new Date(s.nextRunAt).toLocaleString()
        : s.enabled
          ? '等待'
          : '已禁用定时',
    ]),
  );
  const details = document.createElement('ul');
  for (const p of data.profiles ?? []) {
    const li = document.createElement('li');
    const label =
      documentState?.profiles.find((version) => version.id === p.profileId)
        ?.name ?? p.profileId;
    li.textContent =
      label +
      '：' +
      (!p.ok
        ? '失败，旧订阅不变'
        : p.codes.includes('RULE_SOURCE_STALE_FALLBACK')
          ? '使用上一次有效规则，在线来源需检查'
          : '成功') +
      (p.codes.length ? ' · ' + p.codes.join(' / ') : '');
    details.append(li);
  }
  if (details.children.length) q('#tasks').append(details);
}
let historySelection = '';
async function publicationHistory() {
  const { data } = await api(
    '/api/publications' +
      (historySelection
        ? '?publicationId=' + encodeURIComponent(historySelection)
        : ''),
  );
  publishedRecords = data.publications;
  updatePublicationState();
  const titleFor = (id) =>
    documentState?.profiles.find(
      (p) =>
        (p.publicationId ??
          (p.id === documentState.defaultProfile
            ? documentState.publicationId
            : undefined)) === id,
    )?.name ?? id + '（不在当前草稿）';
  const control = (label, work) => {
    const b = document.createElement('button');
    b.className = 'secondary';
    b.textContent = label;
    b.onclick = () => run(work);
    return b;
  };
  const change = async (publication, releaseId, warning) => {
    if (!confirm(warning)) return;
    await api('/api/publications', {
      method: 'POST',
      body: JSON.stringify({
        publicationId: publication.id,
        expectedReleaseId: publication.activeReleaseId,
        releaseId,
      }),
    });
    await publicationHistory();
    await taskStatus();
  };
  table(
    '#publications',
    ['订阅版本', '分发', '后台刷新', '操作'],
    data.publications.map((p) => {
      const actions = document.createElement('div');
      actions.className = 'mini-actions';
      actions.append(
        control('查看发布历史', async () => {
          historySelection = p.id;
          await publicationHistory();
        }),
      );
      if (p.activeReleaseId) {
        if (p.refreshing)
          actions.append(
            control('暂停自动刷新', () =>
              change(
                p,
                p.activeReleaseId,
                '保留当前订阅内容，但暂停自动刷新，直到下次手动发布？',
              ),
            ),
          );
        actions.append(
          control('停发', () =>
            change(
              p,
              null,
              '停发后该版本的所有链接将不可下载；不会删除历史或撤销令牌。确认停发？',
            ),
          ),
        );
      }
      return [
        titleFor(p.id),
        p.activeReleaseId ? '在线' : '已停发',
        p.refreshing ? '已启用' : '未启用',
        actions,
      ];
    }),
  );
  const current = data.publications.find((p) => p.id === historySelection);
  if (!current) {
    q('#publication-history').replaceChildren();
    return;
  }
  table(
    '#publication-history',
    ['历史版本 · ' + titleFor(current.id), '发布时间', '格式', '操作'],
    data.history.map((r) => [
      '#' +
        r.sequence +
        (r.id === current.activeReleaseId ? ' · 正在分发' : ''),
      new Date(r.createdAt).toLocaleString(),
      r.targets.join(' / '),
      r.id !== current.activeReleaseId &&
      ['active', 'superseded'].includes(r.state)
        ? control('分发这一版', () =>
            change(
              current,
              r.id,
              '切换到此历史配置，并暂停自动刷新直到下一次明确发布？',
            ),
          )
        : r.state === 'failed'
          ? '发布失败'
          : '—',
    ]),
  );
}
q('#publication-list').onclick = () => run(publicationHistory);
q('#task-status').onclick = () => run(taskStatus);
q('#run-refresh').onclick = () =>
  run(async () => {
    if (!confirm('按各版本上次明确发布的配置刷新上游？不会发布草稿。')) return;
    try {
      await api('/api/tasks/refresh', { method: 'POST' });
    } finally {
      await taskStatus();
      await sourceStatus();
    }
  });
async function backupList() {
  const { data } = await api('/api/backups');
  table(
    '#backups',
    ['时间', '大小', '操作'],
    data.backups.map((b) => {
      const button = document.createElement('button');
      button.textContent = '下载加密备份';
      button.onclick = () =>
        run(async () => {
          const response = await fetch(
            '/api/backups/' + encodeURIComponent(b.name),
            { headers: { authorization: 'Bearer ' + token } },
          );
          if (!response.ok) throw new Error('备份下载失败');
          const href = URL.createObjectURL(await response.blob()),
            a = document.createElement('a');
          a.href = href;
          a.download = b.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(href), 30000);
        });
      return [
        new Date(b.createdAt).toLocaleString(),
        String(b.bytes) + ' B',
        button,
      ];
    }),
  );
}
q('#backup-list').onclick = () => run(backupList);
q('#backup-create').onclick = () =>
  run(async () => {
    if (dirty()) throw new Error('请先保存配置；备份只包含服务器已保存的内容');
    await api('/api/backups', { method: 'POST' });
    await backupList();
    await taskStatus();
  });
q('#add-source').onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const type = q('#source-type').value;
    const source = {
      id: q('#source-id').value,
      name: q('#source-name').value,
      priority: Math.min(
        1000000,
        Math.max(0, ...documentState.sources.map((s) => s.priority)) + 10,
      ),
      type,
      ...(type === 'url'
        ? {
            url: q('#source-content').value.trim(),
            metered: q('#source-metered').checked,
          }
        : { content: q('#source-content').value }),
    };
    if (
      await transform({
        addSource: source,
        profileId: profile(),
        groupId: q('#source-group').value,
      })
    )
      q('#add-source').reset();
  });
};
q('#show-content').onclick = () => display(lastResult.content || lastResult);
q('#show-explain').onclick = () =>
  display(lastResult.explain || '请先编译预览');
q('#show-diagnostics').onclick = () => display(lastResult.diagnostics || []);
q('#output-target').onchange = () =>
  invalidatePreview('预览格式已改变，请重新预览后下载');
addEventListener('beforeunload', (e) => {
  if (token && (dirty() || hasPendingForm())) {
    e.preventDefault();
    e.returnValue = '';
  }
});
q('#apply-yaml').onclick = () =>
  run(async () => {
    if (!(await transform({}))) return;
    yamlPending = false;
    updateDirty();
  });
function download(name, content, type) {
  const href = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
q('#download-project').onclick = () =>
  download('subweave.project.yaml', q('#editor').value, 'application/yaml');
q('#download-output').onclick = () => {
  if (!lastResult.content || !previewIsCurrent()) {
    q('#notification').textContent =
      '配置、表单或格式已改变，请先预览当前版本再下载';
    q('#notification').hidden = false;
    return;
  }
  download(
    profile() + '.' + (previewSnapshot.target === 'uri' ? 'txt' : 'yaml'),
    lastResult.content,
    previewSnapshot.target === 'uri' ? 'text/plain' : 'application/yaml',
  );
};
`;
