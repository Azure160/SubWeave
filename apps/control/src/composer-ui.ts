export const COMPOSER_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>clash订阅管理</title><link rel="stylesheet" href="/app.css"></head>
<body><main><header class="login-brand"><h1>clash订阅管理</h1></header>
<section class="auth" aria-labelledby="login-title"><h2 id="login-title">登录</h2><label for="token">登录密钥</label><input id="token" type="password" autocomplete="off" placeholder="输入登录密钥"><button id="connect">登录</button></section>
<p id="notification" role="alert" hidden></p>
<div id="auth-expired" class="notice warning" hidden>登录已失效，请重新登录。<button id="reauth" type="button">重新登录</button></div>
<div data-operation hidden><p role="status" aria-live="polite"></p><button type="button" data-cancel-read class="secondary" hidden>取消本次读取 / 检查</button></div>
<section id="workspace" hidden><aside><a class="wordmark" href="#subscriptions">clash订阅管理</a><button id="nav-toggle" type="button" class="secondary" aria-controls="main-navigation" aria-expanded="false">菜单</button><nav id="main-navigation" aria-label="主菜单"><a href="#subscriptions">订阅管理</a><span class="nav-section">共享配置</span><a href="#nodes">节点</a><a href="#policies">策略组</a><a href="#rules">分流规则</a><a href="#settings">客户端设置</a><span class="nav-section">系统</span><a href="#preferences">设置</a></nav></aside>
<div class="workspace-content"><div class="workspace-toolbar"><div><p id="scope" class="eyebrow" hidden></p><h2 id="page-title">订阅管理</h2></div><div class="toolbar-actions"><button id="open-import" class="secondary" hidden>导入内容</button><button id="reload" class="secondary">刷新</button><button id="review-changes" class="secondary" hidden>查看更新</button></div></div><p id="dirty" class="hint" role="status" hidden></p>
<p id="workspace-loading" class="notice" role="status" hidden>登录成功，正在读取已保存的配置快照…</p>
<p id="snapshot-status" class="hint" role="status" hidden>后台正在处理，当前显示最近一次完整快照；写入仍需通过最新版本校验。</p>
<div id="remote-changes" class="notice" role="status" hidden><p></p><button id="accept-changes" type="button">更新变动内容</button><button id="defer-changes" type="button" class="secondary">稍后</button></div>
<section data-page="migration" hidden><div id="migration-view"></div></section>
<section data-page="nodes"><div id="nodes-view"></div><div id="sources-view"></div></section>
<section data-page="policies" hidden><div id="policies-view"></div></section>
<section data-page="rules" hidden><div id="rules-view"></div></section>
<section data-page="settings" hidden><div id="settings-view"></div></section>
<section data-page="subscriptions" hidden><div id="subscriptions-view"></div></section>
<section data-page="operations" hidden><div id="operations-view"></div></section>
<section data-page="security" hidden><div id="security-view"></div></section>
<section data-page="preferences" hidden><div id="preferences-view"></div><section class="account-actions"><h3>账号</h3><button id="disconnect" type="button" class="secondary">退出登录</button></section></section>
<section data-page="advanced" hidden><div id="advanced-view"></div></section>
</div></section>
<dialog id="import-dialog" aria-labelledby="import-title"><div class="dialog-head"><h2 id="import-title">导入内容</h2><button id="close-import" class="secondary" aria-label="关闭导入">关闭</button></div><div data-operation hidden><p role="status" aria-live="polite"></p><button type="button" data-cancel-read class="secondary" hidden>取消本次读取 / 检查</button></div><div id="import-view"></div></dialog>
</main><script type="module" src="/app.js"></script></body></html>`;

export const COMPOSER_CSS = `.nav-section{font-size:11px;letter-spacing:2px;padding:12px;color:#8b97a9}.scope-badge{font-size:13px;color:#365ad7}.workspace-content>[data-page]>div:empty{display:none}.subscription-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.summary-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 0;border-bottom:1px solid #edf0f5}.summary-row small{display:block;color:#73829a}.summary-row button{flex-shrink:0}.tab-actions{display:flex;gap:8px;flex-wrap:wrap;margin:15px 0}dialog{border:1px solid #dce3ee;border-radius:14px;width:min(760px,94vw);max-height:90vh;padding:24px;color:inherit}dialog::backdrop{background:#15264199}.dialog-head{display:flex;align-items:center;justify-content:space-between;gap:16px}.compact-form{display:grid;gap:12px}.compact-form label{display:grid;gap:5px}.compact-form input,.compact-form select,.compact-form textarea{width:100%}.compact-form label.check{display:flex}.compact-form .check input{width:17px}.compact-form textarea{min-height:90px}.source-settings{margin-top:10px;padding:12px;border:1px solid #e1e7f1;border-radius:8px}.source-settings summary{color:#52677f}.output-card{background:white;border:1px solid #dce3ee;border-radius:12px;padding:20px;margin:14px 0}.output-card h3{margin:0 0 8px}.danger{color:#a53d36!important;border-color:#eac8c5!important;background:white!important}article>details{padding:10px 0;border-bottom:1px solid #edf0f5}dialog form{margin-top:14px}.form-actions{display:flex;gap:10px;flex-wrap:wrap}.flow-back{margin:12px 0}.output-config{max-height:460px;overflow:auto}.source-selection{padding:12px;border:1px solid #e0e6ef;border-radius:9px;margin:12px 0}.source-selection legend{font-weight:600}.status-line{font-size:13px;color:#64758e}.empty-state{text-align:center;padding:36px 18px}.empty-state button{margin:6px}.link-secret{width:100%;font-family:ui-monospace,monospace}.mini-actions{margin-top:10px}@media(max-width:700px){.summary-row{align-items:flex-start}.dialog-head{align-items:flex-start}dialog{padding:16px}}`;

export const COMPOSER_LAYOUT_CSS = `#notification{position:static;margin:16px 0;background:#eef5ff;border-color:#dce8fc;color:#426289}#notification.warning{background:#fff7e9;border-color:#eed8ad;color:#86602d}header{padding:8px 0 16px}header h1{font-size:clamp(23px,2.5vw,30px)}.auth[hidden]{display:none}#scope{font-family:inherit;letter-spacing:1px}@media(max-width:700px){nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));overflow:visible;gap:5px}.nav-section{grid-column:1/-1;padding:5px;font-size:10px}nav a{white-space:normal;text-align:center;padding:7px 3px;font-size:12px}.wordmark{font-size:18px}header #disconnect{font-size:12px;padding:6px 10px}header p:not(.eyebrow){font-size:13px}}`;

export const COMPOSER_JS = String.raw`
import { mountWorkspace } from '/workspace.js';
const q = (selector) => document.querySelector(selector);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
let token = '',
  etag = '',
  doc,
  resolved = {},
  resolutionErrors = [],
  content = '',
  catalog = {},
  sourceStatus = [],
  nodeConflicts = [],
  publications = [],
  activeProfile = '',
  editorSection = '',
  editors,
  pending = false,
  busy = false,
  routeHash = '',
  loaded = false;
const previews = new Map();
const subscriptionNameViews = new Map();
const dirtyForms = new Set();
let eventForm;
let readController;
let sessionExpired = false;
let consoleRevision = '',
  snapshotSections,
  pendingSnapshot,
  polling = false,
  deferredRevision = '',
  baselineNeeded = false;
const sectionLabels = {
  nodes: '节点与来源',
  policies: '策略组',
  rules: '分流规则',
  settings: '客户端设置',
  subscriptions: '订阅与发布状态',
  advanced: '配置',
};

function reconcileRows(host, nodes) {
  const previous = new Map(
    [...host.children].map((node, index) => [
      node.dataset.liveKey ?? 'slot:' + index,
      node,
    ]),
  );
  let cursor = host.firstChild;
  for (const [index, fresh] of nodes.entries()) {
    const old = previous.get(fresh.dataset?.liveKey ?? 'slot:' + index);
    const unchanged =
      old &&
      (fresh.dataset?.liveKey
        ? (old._liveVersion ?? old.dataset.liveVersion) ===
          (fresh._liveVersion ?? fresh.dataset.liveVersion)
        : old.outerHTML === fresh.outerHTML);
    const node = unchanged ? old : fresh;
    if (node !== cursor) host.insertBefore(node, cursor);
    cursor = node.nextSibling;
  }
  while (cursor) {
    const next = cursor.nextSibling;
    cursor.remove();
    cursor = next;
  }
}
function installSnapshot(snapshot, response) {
  const previousPreviews =
    response.headers.get('etag') === etag ? new Map(previews) : undefined;
  apply(snapshot.composition, response);
  if (previousPreviews)
    for (const [id, preview] of previousPreviews) previews.set(id, preview);
  sourceStatus = snapshot.sources.sources;
  nodeConflicts = snapshot.sources.nodeConflicts ?? [];
  publications = snapshot.publications.publications;
  catalog = Object.fromEntries(
    sourceStatus
      .filter((source) => source.nodes !== null)
      .map((source) => [source.id, source.nodes]),
  );
  consoleRevision = snapshot.revision;
  snapshotSections = snapshot.sections;
  baselineNeeded = false;
  pendingSnapshot = undefined;
  deferredRevision = '';
  q('#remote-changes').hidden = true;
  q('#review-changes').hidden = true;
  q('#snapshot-status').hidden = !snapshot.updating;
}
function changedSections(snapshot) {
  const changed = Object.keys(sectionLabels).filter(
    (key) => snapshot.sections[key] !== snapshotSections?.[key],
  );
  return changed.length > 1
    ? changed.filter((key) => key !== 'advanced')
    : changed;
}
async function checkForChanges() {
  if (!token || sessionExpired || !loaded || busy || polling || document.hidden)
    return;
  polling = true;
  const baseRevision = consoleRevision,
    baseEtag = etag;
  try {
    const { data, response } = await api(
      '/api/console-state?revision=' + encodeURIComponent(consoleRevision),
      { signal: AbortSignal.timeout(8000) },
    );
    if (busy || baseRevision !== consoleRevision || baseEtag !== etag) return;
    q('#snapshot-status').hidden = !data.updating;
    if (data.unchanged) {
      if (!data.updating) {
        pendingSnapshot = undefined;
        q('#remote-changes').hidden = true;
        q('#review-changes').hidden = true;
      }
      return;
    }
    if (data.updating && response.headers.get('etag') !== etag) return;
    if (
      baselineNeeded &&
      response.headers.get('etag') === etag &&
      JSON.stringify(data.sources.sources) === JSON.stringify(sourceStatus) &&
      JSON.stringify(data.sources.nodeConflicts ?? []) ===
        JSON.stringify(nodeConflicts) &&
      JSON.stringify(data.publications.publications) ===
        JSON.stringify(publications)
    ) {
      consoleRevision = data.revision;
      snapshotSections = data.sections;
      baselineNeeded = false;
      return;
    }
    pendingSnapshot = { data, response };
    q('#review-changes').hidden = false;
    if (deferredRevision !== data.revision) {
      q('#remote-changes p').textContent =
        changedSections(data)
          .map((key) => sectionLabels[key])
          .join('、') +
        '出现变化。当前内容与未保存输入保持不变，是否更新变动部分？';
      q('#remote-changes').hidden = false;
    }
  } catch {
    /* Background failures do not discard the current view or user input. */
  } finally {
    polling = false;
  }
}
async function acceptChanges() {
  if (!pendingSnapshot) return;
  if (pending || q('#import-dialog').open) {
    notify(
      '有未保存输入或正在导入，已保留当前内容。请先复制或取消这些输入，再更新变动部分。',
      true,
    );
    return;
  }
  const changed = changedSections(pendingSnapshot.data),
    beforeSources = JSON.stringify(doc.sources);
  const scroll = window.scrollY,
    projectChanged = pendingSnapshot.response.headers.get('etag') !== etag;
  const [, previousId] = location.hash.slice(1).split('/');
  const previousProfile = doc.profiles.find(
    (profile) => profile.id === previousId,
  );
  const previousProfileState = JSON.stringify(previousProfile);
  const previousOnlineState = JSON.stringify(
    previousProfile && online(previousProfile),
  );
  const { data, response } = pendingSnapshot;
  installSnapshot(data, response);
  const [page, id, section] = location.hash.slice(1).split('/');
  if (page === 'nodes' && changed.includes('nodes') && editors?.refreshNodes) {
    editors.refreshNodes();
    if (beforeSources !== JSON.stringify(doc.sources)) sourcesPage(true);
    else refreshSourceSummaries();
  } else if (
    ['subscriptions', 'publish', 'versions', ''].includes(page) &&
    !id &&
    changed.includes('subscriptions')
  )
    subscriptionsPage(true);
  else if (page === 'subscriptions' && id) {
    const profile = doc.profiles.find((item) => item.id === id);
    if (
      section
        ? changed.includes(section)
        : projectChanged ||
          ['nodes', 'policies', 'rules', 'settings'].some((key) =>
            changed.includes(key),
          ) ||
          previousProfileState !== JSON.stringify(profile) ||
          previousOnlineState !== JSON.stringify(profile && online(profile))
    )
      render();
    else if (profile && section && previousProfile?.name !== profile.name) {
      q('#page-title').textContent = profile.name + ' · ' + titles[section];
      q('#scope').textContent = '仅对订阅「' + profile.name + '」生效';
    }
  } else if (changed.includes(page) || (page === 'advanced' && projectChanged))
    render();
  window.scrollTo(0, scroll);
  notify(
    '已更新变动内容；未变化的节点和订阅行保持原位。在线内容仍以实际发布状态为准。',
  );
}
function operationStatus(message, cancellable = false) {
  document.querySelectorAll('[data-operation]').forEach((bar) => {
    bar.hidden = !message;
    bar.querySelector('p').textContent = message;
    const cancel = bar.querySelector('[data-cancel-read]');
    cancel.hidden = !cancellable;
    cancel.disabled = false;
  });
}
document.querySelectorAll('[data-cancel-read]').forEach((button) => {
  button.onclick = () => readController?.abort();
});
document.addEventListener(
  'click',
  (event) => {
    eventForm = event.target.closest?.('button')?.form;
  },
  { capture: true },
);
document.addEventListener(
  'submit',
  (event) => {
    eventForm = event.target;
  },
  { capture: true },
);
for (const type of ['input', 'change'])
  document.addEventListener(
    type,
    (event) => {
      const form = event.target.closest?.('form');
      if (form) {
        dirtyForms.add(form);
        markPending(true);
      }
    },
    { capture: true },
  );
const titles = {
  nodes: '节点',
  policies: '策略组',
  rules: '分流规则',
  settings: '客户端设置',
  subscriptions: '订阅管理',
  operations: '运行与备份',
  security: '访问与密钥',
  preferences: '设置',
  advanced: '高级配置',
};
function notify(message, error = false) {
  const box = q('#notification');
  box.textContent = message;
  box.hidden = false;
  box.classList.toggle('warning', error);
}
function button(label, work, primary = false) {
  const b = el('button', label, primary ? '' : 'secondary');
  b.type = 'button';
  b.onclick = () => run(work);
  return b;
}
function field(label, value = '', type = 'text') {
  const wrap = el('label', label),
    control = el(type === 'textarea' ? 'textarea' : 'input');
  if (type !== 'textarea') control.type = type;
  else control.spellcheck = false;
  control.value = value;
  wrap.append(control);
  return { wrap, control };
}
function select(label, options, value) {
  const wrap = el('label', label),
    control = el('select');
  control.setAttribute('aria-label', label);
  for (const [id, name] of options) control.append(new Option(name, id));
  if (value !== undefined) control.value = value;
  wrap.append(control);
  return { wrap, control };
}
function check(label, value = false) {
  const wrap = el('label', undefined, 'check'),
    control = el('input');
  control.type = 'checkbox';
  control.checked = !!value;
  wrap.append(control, el('span', label));
  return { wrap, control };
}
function article(host, title, description) {
  const box = el('article');
  box.append(el('h2', title));
  if (description) box.append(el('p', description, 'hint'));
  host.append(box);
  return box;
}
function form(host, fields, label, save) {
  const f = el('form', undefined, 'compact-form');
  for (const item of fields) f.append(item.wrap ?? item);
  const actions = el('div', undefined, 'form-actions'),
    submit = el('button', label);
  submit.type = 'submit';
  actions.append(submit);
  const initial = [...f.querySelectorAll('input,select,textarea')].map(
    (control) => ({ control, value: control.value, checked: control.checked }),
  );
  const cancel = el('button', '取消修改', 'secondary');
  cancel.type = 'button';
  cancel.onclick = () => {
    for (const { control, value, checked } of initial) {
      control.value = control.type === 'file' ? '' : value;
      if (control.type === 'checkbox') control.checked = checked;
      control.dispatchEvent(new Event('change', { bubbles: true }));
    }
    dirtyForms.delete(f);
    markPending(false);
  };
  actions.append(cancel);
  f.append(actions);
  f.addEventListener('input', () => markPending(true));
  f.addEventListener('change', () => markPending(true));
  f.onsubmit = (event) => {
    event.preventDefault();
    run(() => save(f));
  };
  host.append(f);
  return f;
}
function markPending(value) {
  if (!value && eventForm) dirtyForms.delete(eventForm);
  for (const form of dirtyForms) if (!form.isConnected) dirtyForms.delete(form);
  value = value || dirtyForms.size > 0;
  pending = value;
  q('#dirty').textContent = value ? '有尚未保存的表单输入' : '';
  q('#dirty').hidden = !value;
}
document.addEventListener('subweave:form-pending', (event) =>
  markPending(event.detail === true),
);
async function api(path, options = {}, cancellable = false) {
  const controller = cancellable ? new AbortController() : undefined;
  if (controller) {
    readController = controller;
    operationStatus(
      '正在读取或检查配置。取消只会放弃本次结果，不修改已保存配置或在线订阅。',
      true,
    );
  }
  try {
    const response = await fetch(path, {
      ...options,
      ...(controller ? { signal: controller.signal } : {}),
      headers: {
        authorization: 'Bearer ' + token,
        'content-type': 'application/json',
        ...(options.headers ?? {}),
      },
    });
    const data = await response.json().catch((error) => {
      if (controller?.signal.aborted) throw error;
      return { error: '响应内容无效' };
    });
    if (!response.ok) {
      if (response.status === 401 && path !== '/api/auth/login') {
        sessionExpired = true;
        q('#auth-expired').hidden = false;
      }
      const message =
        response.status === 412
          ? '配置已在其他页面改变。当前输入仍保留，请复制后重新加载再保存。'
          : (data.error ??
            data.diagnostics
              ?.map((item) => item.message + ' [' + item.code + ']')
              .join('\n') ??
            '请求失败（' + response.status + '）');
      throw new Error(message);
    }
    return { data, response };
  } finally {
    if (controller && readController === controller) {
      readController = undefined;
      operationStatus(
        busy ? '正在处理，请稍候。保存或更新操作提交后不可中途撤销。' : '',
      );
    }
  }
}
async function run(work) {
  if (busy) return;
  busy = true;
  operationStatus('正在处理，请稍候。保存或更新操作提交后不可中途撤销。');
  const controls = [
    ...document.querySelectorAll('button,input,select,textarea'),
  ].filter((node) => !node.disabled && !node.matches('[data-cancel-read]'));
  controls.forEach((node) => (node.disabled = true));
  try {
    await work();
  } catch (error) {
    notify(
      error.name === 'AbortError'
        ? '已取消本次读取或检查。已保存配置和在线订阅不变，可以修改输入后重试。'
        : error.message,
      true,
    );
  } finally {
    busy = false;
    operationStatus('');
    eventForm = undefined;
    controls.forEach((node) => {
      if (node.isConnected) node.disabled = false;
    });
  }
}
function apply(data, response) {
  pendingSnapshot = undefined;
  q('#remote-changes').hidden = true;
  q('#review-changes').hidden = true;
  if (data.documentJson) doc = JSON.parse(data.documentJson);
  if (data.resolvedJson) resolved = JSON.parse(data.resolvedJson);
  resolutionErrors = data.resolutionErrors ?? [];
  if (data.content !== undefined) content = data.content;
  baselineNeeded = true;
  etag = response.headers.get('etag') ?? etag;
  if (data.catalog && data.catalogSourceId)
    catalog[data.catalogSourceId] = data.catalog;
  dirtyForms.clear();
  markPending(false);
  previews.clear();
}
async function statuses() {
  const [sources, online] = await Promise.all([
    api('/api/sources/status'),
    api('/api/publications'),
  ]);
  sourceStatus = sources.data.sources;
  nodeConflicts = sources.data.nodeConflicts ?? [];
  publications = online.data.publications;
  const next = {};
  for (const source of sourceStatus)
    if (source.nodes !== null) next[source.id] = source.nodes;
  catalog = next;
  baselineNeeded = true;
}
async function load(fresh = false) {
  if (fresh) {
    const project = await api('/api/composition');
    const [sources, online] = await Promise.all([
      api('/api/sources/status'),
      api('/api/publications'),
    ]);
    if (
      sources.response.headers.get('etag') !==
      project.response.headers.get('etag')
    )
      throw new Error('读取期间配置发生变化，当前内容保持不变，请重试。');
    installSnapshot(
      {
        composition: project.data,
        sources: sources.data,
        publications: online.data,
        revision: '',
        sections: undefined,
        updating: false,
      },
      project.response,
    );
    baselineNeeded = true;
    loaded = true;
    render();
    return;
  }
  const result = await api('/api/console-state');
  if (
    doc &&
    result.data.updating &&
    result.response.headers.get('etag') !== etag
  ) {
    notify('后台处理中，保留当前已加载版本；新的完整快照准备好后会提示。');
    return;
  }
  installSnapshot(result.data, result.response);
  baselineNeeded = false;
  loaded = true;
  render();
}
function current() {
  return doc?.profiles.find((profile) => profile.id === activeProfile);
}
function resolution(id = activeProfile) {
  return resolved[id];
}
function online(profile) {
  const id =
    profile.publicationId ??
    (profile.id === doc.defaultProfile ? doc.publicationId : '');
  return publications.find((item) => item.id === id);
}
function nodeName(source, node) {
  return source.nodeNames?.[node.id] ?? (source.namePrefix ?? '') + node.name;
}
function allNodes() {
  return doc.sources.flatMap((source) =>
    (catalog[source.id] ?? [])
      .filter((node) => !source.disabledNodeIds?.includes(node.id))
      .map((node) => ({ ...node, label: nodeName(source, node) })),
  );
}
function included(profile, node) {
  const r = resolved[profile.id],
    s = r?.nodeSelection;
  if (!r) return false;
  return (
    r.sourceIds.includes(node.sourceId) &&
    (!s?.sourceIds || s.sourceIds.includes(node.sourceId)) &&
    (!s?.nodeIds ||
      s.nodeIds.includes(node.id) ||
      s.followSourceIds?.includes(node.sourceId)) &&
    !s?.excludeNodeIds?.includes(node.id)
  );
}
async function inspect(action, options = {}) {
  const { data } = await api(
    '/api/composition',
    {
      method: 'POST',
      headers: { 'if-match': etag },
      body: JSON.stringify({
        action,
        scope:
          activeProfile === doc.commonProfileId ? 'common' : 'subscription',
        profileId: activeProfile,
        ...options,
      }),
    },
    true,
  );
  return data;
}
async function command(action, options = {}) {
  const other = [...dirtyForms].some(
    (form) => form.isConnected && form !== eventForm,
  );
  if (
    other &&
    !confirm(
      '其他表单还有未保存输入。继续保存这项操作会放弃那些输入，是否继续？',
    )
  )
    return;
  const result = await api('/api/composition', {
    method: 'POST',
    headers: { 'if-match': etag },
    body: JSON.stringify({
      action,
      scope: activeProfile === doc.commonProfileId ? 'common' : 'subscription',
      profileId: activeProfile,
      ...options,
    }),
  });
  apply(result.data, result.response);
  await statuses();
  if (
    action === 'create-subscription' &&
    result.data.selectedProfileId &&
    result.data.selectedProfileId !== doc.commonProfileId
  )
    location.hash = 'subscriptions/' + result.data.selectedProfileId;
  if (action === 'delete-subscription') location.hash = 'subscriptions';
  const aliasScroll = [
    'save-subscription-node-name',
    'save-subscription-node-order',
  ].includes(action)
    ? window.scrollY
    : undefined;
  render();
  if (aliasScroll !== undefined) {
    const panel = q(
      action === 'save-subscription-node-order'
        ? '[data-subscription-order]'
        : '[data-subscription-names]',
    );
    if (panel) panel.open = true;
    window.scrollTo(0, aliasScroll);
  }
  notify(
    result.data.report?.message ??
      '已保存。在线订阅保持不变，确认更新后才生效。',
  );
  return result.data;
}
function canLeave() {
  if (!pending) return true;
  if (!confirm('有尚未保存的输入。离开会放弃这些输入，是否继续？'))
    return false;
  dirtyForms.clear();
  markPending(false);
  return true;
}
function details(host, title, draw) {
  const box = el('details');
  box.append(el('summary', title));
  let drawn = false;
  box.ontoggle = () => {
    if (box.open && !drawn) {
      drawn = true;
      Promise.resolve()
        .then(() => draw(box))
        .catch((error) => {
          drawn = false;
          notify(error.message, true);
        });
    }
  };
  host.append(box);
  return box;
}
function backToOutput(id) {
  location.hash = 'subscriptions/' + id;
}
function mountEditors() {
  if (editors) return;
  editors = mountWorkspace({
    composition: true,
    getDocument: () => doc,
    getProfile: () => activeProfile,
    getContent: () => content,
    getCatalog: () => catalog,
    getNodeConflicts: () => nodeConflicts,
    reconcileRows,
    refreshNodeStatuses: statuses,
    resolve: resolution,
    getEditorSection: () => editorSection,
    getResult: () => ({}),
    hasAdvancedPending: () => false,
    api: async (path, options) => api(path, options),
    run,
    command,
    inspect,
    notify,
    setCatalog: (id, nodes) => (catalog[id] = nodes),
    markPending,
  });
}
function render() {
  if (!doc) return;
  if (routeHash !== location.hash) q('#notification').hidden = true;
  q('#workspace aside').classList.remove('menu-open');
  q('#nav-toggle').setAttribute('aria-expanded', 'false');
  routeHash = location.hash;
  let [page, id, section] = location.hash.slice(1).split('/');
  if (['versions', 'publish'].includes(page)) page = 'subscriptions';
  if (page === 'overview' || !titles[page]) page = 'subscriptions';
  const broken =
    doc.commonProfileId &&
    (!resolved[doc.commonProfileId] ||
      (page === 'subscriptions' && id && !resolved[id]));
  if (
    broken &&
    !['advanced', 'operations', 'security', 'preferences'].includes(page)
  ) {
    page = 'advanced';
    notify(
      '编辑配置的依赖存在错误，已打开高级配置供修复。在线订阅保持原样，其他数据未删除。',
      true,
    );
  }
  document
    .querySelectorAll('[data-page]')
    .forEach((node) => (node.hidden = true));
  document.querySelectorAll('nav a').forEach((node) => {
    const navigationPage = ['operations', 'security', 'advanced'].includes(page)
      ? 'preferences'
      : page;
    if (node.hash === '#' + navigationPage)
      node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  });
  q('#page-title').textContent = titles[page];
  document.title = titles[page] + ' · clash订阅管理';
  activeProfile = doc.commonProfileId ?? doc.defaultProfile;
  editorSection = '';
  q('#scope').textContent = '共享配置';
  q('#scope').hidden = !['nodes', 'policies', 'rules', 'settings'].includes(
    page,
  );
  q('#open-import').hidden =
    !doc.commonProfileId ||
    !resolved[doc.commonProfileId] ||
    !['nodes', 'policies', 'rules', 'settings'].includes(page);
  if (!doc.commonProfileId) {
    if (['advanced', 'operations', 'security', 'preferences'].includes(page)) {
      q('[data-page="' + page + '"]').hidden = false;
      if (page === 'advanced') advancedPage();
      else if (page === 'security')
        securityPage().catch((error) => notify(error.message, true));
      else if (page === 'preferences') preferencesPage();
      else operationsPage();
      return;
    }
    q('[data-page="migration"]').hidden = false;
    migration();
    return;
  }
  if (page === 'subscriptions' && id) {
    const profile = doc.profiles.find((item) => item.id === id && !item.common);
    if (profile) {
      activeProfile = id;
      q('#scope').textContent = '仅对订阅「' + profile.name + '」生效';
      q('#scope').hidden = false;
      q('#page-title').textContent = profile.name;
      q('#open-import').hidden = true;
      if (['policies', 'settings', 'rules'].includes(section)) {
        editorSection = section;
        page = section;
        const host = q('#' + section + '-view');
        host.replaceChildren();
        q('[data-page="' + section + '"]').hidden = false;
        mountEditors();
        editors();
        const back = el('div', undefined, 'flow-back');
        back.append(button('← 返回订阅详情', () => backToOutput(id)));
        host.prepend(back);
        q('#page-title').textContent = profile.name + ' · ' + titles[section];
        return;
      }
    }
  }
  q('[data-page="' + page + '"]').hidden = false;
  if (['nodes', 'policies', 'rules', 'settings'].includes(page)) {
    editorSection = page;
    mountEditors();
    editors();
    if (page === 'nodes') sourcesPage();
  } else if (page === 'subscriptions')
    activeProfile !== doc.commonProfileId
      ? subscriptionDetail(current())
      : subscriptionsPage();
  else if (page === 'operations') operationsPage();
  else if (page === 'security')
    securityPage().catch((error) => notify(error.message, true));
  else if (page === 'advanced') advancedPage();
  else if (page === 'preferences') preferencesPage();
  if (['operations', 'security', 'advanced'].includes(page)) {
    const back = el('a', '← 返回设置', 'settings-back');
    back.href = '#preferences';
    q('#' + page + '-view').prepend(back);
  }
}
function migration() {
  const host = q('#migration-view');
  host.replaceChildren();
  const box = article(
    host,
    '选择通用配置的起点',
    '检测到旧版配置。原订阅、在线结果和链接保持不变；不同配置会保留为订阅差异。本操作只迁移编辑结构。',
  );
  const base = select(
    '作为通用配置的原订阅',
    doc.profiles.map((item) => [item.id, item.name]),
    doc.defaultProfile,
  );
  form(box, [base], '确认并启用新版编辑', () =>
    command('enable-composition', { baseId: base.control.value }),
  );
}
function sourcesPage(incremental = false, destination) {
  const host = destination ?? q('#sources-view');
  if (incremental && host.querySelector('[data-source-cards]')) {
    const fresh = el('div');
    sourcesPage(false, fresh);
    reconcileRows(host.querySelector('[data-source-cards]'), [
      ...fresh.querySelector('[data-source-cards]').children,
    ]);
    refreshSourceSummaries();
    return;
  }
  host.replaceChildren();
  const box = article(
    host,
    '来源与更新',
    '来源设置只管理输入地址、名称和刷新，不是另一套节点编辑器。',
  );
  box.append(button('从文件或订阅导入节点', openImport));
  const ordered = [...doc.sources].sort(
    (a, b) => b.priority - a.priority || a.id.localeCompare(b.id),
  );
  const list = el('div');
  list.dataset.sourceCards = '';
  box.append(list);
  const cards = ordered.map((source, index) =>
    details(
      list,
      source.name +
        ' · ' +
        (catalog[source.id]
          ? catalog[source.id].length +
            ' 个原始节点' +
            (nodeConflicts.some((item) => item.sourceId === source.id)
              ? ' · 通用配置忽略 ' +
                nodeConflicts.filter((item) => item.sourceId === source.id)
                  .length +
                ' 个重复项'
              : '')
          : '尚未读取或暂不可用') +
        (source.type === 'url' ? ' · 可刷新' : ''),
      (panel) => {
        const name = field('来源名称', source.name),
          prefix = field('节点名称前缀', source.namePrefix ?? ''),
          fields = [name, prefix];
        let address, metered, conflictPolicy;
        if (source.type === 'url') {
          address = field(
            '订阅 URL（含密钥，请勿公开）',
            source.url,
            'password',
          );
          metered = check('这是收费机场', source.metered);
          conflictPolicy = select(
            '冲突处理',
            [
              ['', '沿用原有精确去重（兼容）'],
              ['none', '不处理'],
              ['ip', 'IP 唯一'],
              ['ip-port', 'IP＋端口唯一'],
            ],
            source.conflictPolicy ?? '',
          );
          fields.push(
            address,
            metered,
            conflictPolicy,
            el(
              'p',
              '按来源排序保留先出现的节点。节点页会标记重复项，原始节点不删除，各输出订阅按所选范围去重。IP 指配置中的地址（域名按名称比较，不查询 DNS）；IP 唯一会忽略端口、协议和账号的差别。',
              'hint',
            ),
          );
        }
        if (source.type === 'file')
          panel.append(el('p', '服务器挂载文件：' + source.file, 'hint'));
        form(panel, fields, '保存来源设置', () =>
          command('save-source', {
            sourceId: source.id,
            name: name.control.value,
            prefix: prefix.control.value,
            ...(address
              ? {
                  url: address.control.value,
                  metered: metered.control.checked,
                  conflictPolicy: conflictPolicy.control.value,
                }
              : {}),
          }),
        );
        if (source.type === 'url')
          details(
            panel,
            '额度预警与保护（更新订阅确认后生效）',
            (guardPanel) => {
              const guard = source.quotaGuard ?? {},
                enabled = check('启用额度策略', !!source.quotaGuard),
                action = select(
                  '达到保护阈值时',
                  [
                    ['tag', '仅标记和预警'],
                    ['exclude', '停止受影响订阅分发'],
                  ],
                  guard.action ?? 'tag',
                ),
                warn = field(
                  '用量预警阈值（%，可留空）',
                  guard.warnUsedBasisPoints === undefined
                    ? ''
                    : guard.warnUsedBasisPoints / 100,
                  'number',
                ),
                max = field(
                  '用量保护阈值（%，可留空）',
                  guard.maxUsedBasisPoints === undefined
                    ? ''
                    : guard.maxUsedBasisPoints / 100,
                  'number',
                ),
                remaining = field(
                  '剩余额度低于（GiB，可留空）',
                  guard.minRemainingBytes === undefined
                    ? ''
                    : Number(guard.minRemainingBytes) / 1024 ** 3,
                  'number',
                ),
                days = field(
                  '距离到期不足（天，可留空）',
                  guard.minValiditySeconds === undefined
                    ? ''
                    : guard.minValiditySeconds / 86400,
                  'number',
                );
              for (const item of [warn, max, remaining, days]) {
                item.control.min = '0';
                item.control.step = '0.01';
              }
              form(
                guardPanel,
                [
                  enabled,
                  action,
                  warn,
                  max,
                  remaining,
                  days,
                  el(
                    'p',
                    '只按来源上报数据判断，不是实时计量或硬限额。保护停发不会收回客户端已有节点；未知用量不会冒充已耗尽。',
                    'hint',
                  ),
                ],
                '保存额度策略',
                () =>
                  command('save-quota-guard', {
                    sourceId: source.id,
                    enabled: enabled.control.checked,
                    guard: {
                      action: action.control.value,
                      ...(warn.control.value !== ''
                        ? {
                            warnUsedBasisPoints: Math.round(
                              Number(warn.control.value) * 100,
                            ),
                          }
                        : {}),
                      ...(max.control.value !== ''
                        ? {
                            maxUsedBasisPoints: Math.round(
                              Number(max.control.value) * 100,
                            ),
                          }
                        : {}),
                      ...(remaining.control.value !== ''
                        ? {
                            minRemainingBytes: String(
                              Math.round(
                                Number(remaining.control.value) * 1024 ** 3,
                              ),
                            ),
                          }
                        : {}),
                      ...(days.control.value !== ''
                        ? {
                            minValiditySeconds: Math.round(
                              Number(days.control.value) * 86400,
                            ),
                          }
                        : {}),
                    },
                  }),
              );
            },
          );
        const actions = el('div', undefined, 'mini-actions');
        actions.append(
          button('读取最新节点', async () => {
            if (!canLeave()) return;
            const data = await inspect('inspect-node-source', {
              sourceId: source.id,
            });
            catalog[source.id] = data.nodes;
            await statuses();
            render();
            notify('已读取来源，在线订阅未改变。');
          }),
        );
        for (const [label, delta] of [
          ['上移', -1],
          ['下移', 1],
        ]) {
          const b = button(label, () => {
            const ids = ordered.map((item) => item.id),
              target = index + delta;
            if (target < 0 || target >= ids.length) return;
            [ids[index], ids[target]] = [ids[target], ids[index]];
            return command('source-order', { ids });
          });
          b.disabled = index + delta < 0 || index + delta >= ordered.length;
          actions.append(b);
        }
        actions.append(
          button('删除来源', () => {
            if (
              confirm(
                '删除「' +
                  source.name +
                  '」并解除所有编辑引用？已发布内容不会自动变化。请先确认受影响订阅和节点。',
              )
            )
              return command('delete-source', {
                sourceId: source.id,
                detach: true,
              });
          }),
        );
        panel.append(actions);
        const runtime = el('div');
        runtime.dataset.sourceRuntime = source.id;
        drawSourceRuntime(runtime, source.id);
        panel.append(runtime);
      },
    ),
  );
  cards.forEach((card, index) => {
    card.dataset.sourceCard = ordered[index].id;
    card.dataset.liveKey = ordered[index].id;
    card._liveVersion = JSON.stringify([
      ordered[index],
      ordered.map((source) => source.id),
    ]);
    const handle = card.querySelector('summary');
    handle.draggable = true;
    handle.title = '拖动排序来源优先级，也可展开后使用上移 / 下移';
    handle.ondragstart = (event) =>
      event.dataTransfer.setData(
        'application/x-subweave-source',
        ordered[index].id,
      );
    card.ondragover = (event) => {
      if (event.dataTransfer.types.includes('application/x-subweave-source'))
        event.preventDefault();
    };
    card.ondrop = (event) => {
      event.preventDefault();
      const id = event.dataTransfer.getData('application/x-subweave-source'),
        ids = ordered.map((item) => item.id),
        from = ids.indexOf(id);
      if (from < 0 || from === index) return;
      ids.splice(from, 1);
      ids.splice(index, 0, id);
      run(() => command('source-order', { ids }));
    };
  });
}
function refreshSourceSummaries() {
  for (const card of q('#sources-view').querySelectorAll(
    '[data-source-card]',
  )) {
    const source = doc.sources.find(
      (item) => item.id === card.dataset.sourceCard,
    );
    if (!source) continue;
    const ignored = nodeConflicts.filter(
      (item) => item.sourceId === source.id,
    ).length;
    card.querySelector('summary').textContent =
      source.name +
      ' · ' +
      (catalog[source.id]
        ? catalog[source.id].length +
          ' 个原始节点' +
          (ignored ? ' · 通用配置忽略 ' + ignored + ' 个重复项' : '')
        : '尚未读取或暂不可用') +
      (source.type === 'url' ? ' · 可刷新' : '');
    const runtime = card.querySelector('[data-source-runtime]');
    if (runtime) drawSourceRuntime(runtime, source.id);
  }
}
function drawSourceRuntime(panel, sourceId) {
  panel.replaceChildren();
  const status = sourceStatus.find((item) => item.id === sourceId);
  if (status?.error) panel.append(el('p', status.error, 'notice warning'));
  else if (status?.nodes === null)
    panel.append(
      el(
        'p',
        '尚无可用节点信息。请读取来源或检查文件；这不表示来源为空。',
        'notice warning',
      ),
    );
  if (status?.usage) panel.append(el('p', usageText(status), 'hint'));
  if (status?.fetchedAt)
    panel.append(
      el(
        'p',
        '最后成功读取：' + new Date(status.fetchedAt).toLocaleString(),
        'hint',
      ),
    );
}
function openImport() {
  if (!canLeave()) return;
  render();
  markPending(false);
  const host = q('#import-view');
  host.replaceChildren();
  const name = field('导入名称', '新来源'),
    origin = select(
      '输入方式',
      [
        ['text', '粘贴内容 / 上传文件'],
        ['url', '订阅或配置 URL'],
      ],
      'text',
    ),
    raw = field('配置内容或节点链接', '', 'textarea'),
    url = field('远程地址', '', 'url'),
    kind = select(
      '采用内容',
      [
        ['nodes', '追加选定内容（默认只取节点）'],
        ['base', '完整配置，替换通用配置'],
      ],
      allNodes().length === 0 && !doc.profiles.some((item) => !item.common)
        ? 'base'
        : 'nodes',
    ),
    prefix = field('新增节点前缀', '新来源 · '),
    group = select('新增节点加入策略组', [
      ['', '暂不分配'],
      ...resolution(doc.commonProfileId).policyGroupIds.map((id) => [
        id,
        doc.policyGroups.find((item) => item.id === id)?.name ?? id,
      ]),
    ]),
    metered = check('这是收费机场', false),
    conflictPolicy = select(
      '冲突处理',
      [
        ['none', '不处理'],
        ['ip', 'IP 唯一'],
        ['ip-port', 'IP＋端口唯一'],
      ],
      'none',
    ),
    file = field('上传文件', '', 'file');
  file.control.accept = '.yaml,.yml,.ymal,.txt,.conf';
  file.control.onchange = async () => {
    const selected = file.control.files?.[0];
    if (!selected) return;
    if (selected.size > 2 * 1024 * 1024) {
      notify('文件超过 2 MiB', true);
      return;
    }
    raw.control.value = await selected.text();
    if (name.control.value === '新来源') name.control.value = selected.name;
    markPending(true);
  };
  url.wrap.hidden = true;
  conflictPolicy.wrap.hidden = true;
  origin.control.onchange = () => {
    url.wrap.hidden = origin.control.value !== 'url';
    conflictPolicy.wrap.hidden = origin.control.value !== 'url';
    raw.wrap.hidden = file.wrap.hidden = origin.control.value === 'url';
  };
  const report = el(
    'p',
    '完整配置导入不会删除订阅和链接，但会改变通用内容；更新订阅前请检查实际差异。',
    'notice',
  );
  const parts = el('div'),
    includeNodes = check('节点', true),
    includePolicies = check('策略组（同时导入其节点）'),
    includeRules = check('路由规则（保留本地兜底）');
  const ruleTarget = select('导入规则使用的策略', [
    ['', '按策略名称匹配'],
    ...resolution(doc.commonProfileId).policyGroupIds.map((id) => [
      id,
      doc.policyGroups.find((item) => item.id === id)?.name ?? id,
    ]),
    ['DIRECT', 'DIRECT'],
    ['REJECT', 'REJECT'],
  ]);
  const settingFields = el('div'),
    inspected = el('div');
  parts.append(
    includeNodes.wrap,
    includePolicies.wrap,
    includeRules.wrap,
    ruleTarget.wrap,
    settingFields,
  );
  let digest = '',
    settings = [],
    prefixTouched = false;
  const f = form(
    host,
    [
      name,
      origin,
      file,
      raw,
      url,
      kind,
      parts,
      prefix,
      group,
      metered,
      conflictPolicy,
      report,
      inspected,
    ],
    '读取并预览',
    async () => {
      const options = {
        scope: 'common',
        profileId: doc.commonProfileId,
        name: name.control.value,
        ...(origin.control.value === 'url'
          ? {
              url: url.control.value,
              conflictPolicy: conflictPolicy.control.value,
            }
          : { template: raw.control.value }),
        prefix: prefix.control.value,
        groupId: group.control.value,
        metered: metered.control.checked,
        kind: kind.control.value,
        nodes: includeNodes.control.checked,
        policies: includePolicies.control.checked,
        rules: includeRules.control.checked,
        ruleTarget: ruleTarget.control.value,
        settingKeys: settings
          .filter(([, control]) => control.checked)
          .map(([key]) => key),
      };
      if (!digest) {
        const data = await inspect('preview-import', options),
          preview = data.importPreview;
        digest = preview.digest;
        inspected.replaceChildren(
          el(
            'p',
            '将采用 ' +
              preview.nodes +
              ' 个节点、' +
              preview.groups +
              ' 个策略组、' +
              preview.rules +
              ' 条分组规则。',
            'notice',
          ),
          el('p', preview.message, 'hint'),
        );
        if (preview.ignoredFinal)
          inspected.append(
            el(
              'p',
              '不采用远程 ' +
                preview.ignoredFinal +
                ' 条 MATCH，继续使用本地兜底。',
              'hint',
            ),
          );
        if (
          !settings.length &&
          preview.settingKeys.length &&
          kind.control.value !== 'base'
        ) {
          settingFields.append(
            el('p', '可选：只覆盖勾选的客户端设置字段', 'hint'),
          );
          for (const key of preview.settingKeys) {
            const c = check(key, false);
            settings.push([key, c.control]);
            settingFields.append(c.wrap);
          }
        }
        f.querySelector('button[type=submit]').textContent = '确认导入并保存';
        return;
      }
      if (kind.control.value === 'base') {
        if (
          !confirm(
            '以这份完整 YAML 替换通用配置？原有输出订阅和在线结果不会被删除。',
          )
        )
          return;
      }
      await command('apply-import', {
        ...options,
        digest,
        confirmReplace: kind.control.value === 'base',
      });
      q('#import-dialog').close();
      location.hash = 'nodes';
      render();
    },
  );
  const invalidate = () => {
    digest = '';
    inspected.replaceChildren();
    f.querySelector('button[type=submit]').textContent = '读取并预览';
  };
  const visibility = () => {
    const base = kind.control.value === 'base';
    parts.hidden = base;
    prefix.wrap.hidden = group.wrap.hidden = metered.wrap.hidden = base;
    ruleTarget.wrap.hidden = !includeRules.control.checked;
  };
  f.addEventListener('input', invalidate);
  f.addEventListener('change', invalidate);
  kind.control.addEventListener('change', visibility);
  includeRules.control.addEventListener('change', visibility);
  includePolicies.control.addEventListener('change', () => {
    if (includePolicies.control.checked) includeNodes.control.checked = true;
  });
  prefix.control.addEventListener('input', () => (prefixTouched = true));
  name.control.addEventListener('input', () => {
    if (!prefixTouched) prefix.control.value = name.control.value + ' · ';
  });
  raw.control.addEventListener('input', () => {
    settings = [];
    settingFields.replaceChildren();
  });
  url.control.addEventListener('input', () => {
    settings = [];
    settingFields.replaceChildren();
  });
  visibility();
  q('#import-dialog').showModal();
}
function subscriptionsPage(incremental = false, destination) {
  const host = destination ?? q('#subscriptions-view');
  if (incremental && host.querySelector('[data-subscription-cards]')) {
    const fresh = el('div');
    subscriptionsPage(false, fresh);
    reconcileRows(host.querySelector('[data-subscription-cards]'), [
      ...fresh.querySelector('[data-subscription-cards]').children,
    ]);
    return;
  }
  host.replaceChildren();
  const box = el('div', undefined, 'subscription-list');
  host.append(box);
  const toolbar = el('div', undefined, 'list-toolbar');
  toolbar.append(el('p', '管理不同节点范围和分流设置的订阅。', 'hint'));
  box.append(toolbar);
  const create = article(
    box,
    '新建订阅',
    '默认包含当前节点，创建后可调整节点范围、分流和输出格式。',
  );
  create.hidden = true;
  const name = field(
    '新订阅名称',
    '订阅 ' + String(doc.profiles.filter((item) => !item.common).length + 1),
  );
  toolbar.append(
    button(
      '新建订阅',
      () => {
        create.hidden = false;
        name.control.focus();
        name.control.select();
      },
      true,
    ),
  );
  const createForm = form(create, [name], '创建订阅', () => {
    const nodes = allNodes().filter((node) =>
      resolution(doc.commonProfileId).sourceIds.includes(node.sourceId),
    );
    return command('create-subscription', {
      name: name.control.value,
      nodeIds: nodes.map((node) => node.id),
      sourceIds: [...new Set(nodes.map((node) => node.sourceId))],
    });
  });
  const profiles = doc.profiles.filter((item) => !item.common);
  const cancel = createForm.querySelector('.form-actions .secondary'),
    reset = cancel.onclick;
  cancel.textContent = '取消';
  cancel.onclick = () => {
    reset();
    create.hidden = true;
  };
  const cards = el('div');
  cards.dataset.subscriptionCards = '';
  box.append(cards);
  if (!profiles.length) {
    const empty = el('div', undefined, 'empty-state');
    empty.append(
      el('h3', '还没有订阅'),
      el('p', '先添加或导入节点，再创建一个订阅。', 'hint'),
    );
    const addNodes = el('a', '添加节点');
    addNodes.href = '#nodes';
    empty.append(addNodes);
    cards.append(empty);
  }
  for (const profile of profiles) {
    const card = el('div', undefined, 'output-card'),
      live = online(profile),
      nodes = allNodes().filter((node) => included(profile, node));
    card.append(
      el('h3', profile.name),
      el(
        'p',
        nodes.length +
          ' 个可见入选节点 · ' +
          (profile.nodeSelection?.followSourceIds?.length
            ? profile.nodeSelection.nodeIds?.length
              ? '固定 + 跟随来源'
              : '跟随来源'
            : profile.nodeSelection?.nodeIds
              ? '固定选择'
              : '动态范围') +
          ' · ' +
          (profile.routingPlanId
            ? '单独路由'
            : profile.trafficRuleGroupIds?.operation === 'prepend'
              ? '通用路由 + 本订阅例外'
              : '通用路由'),
        'hint',
      ),
      el(
        'p',
        live?.activeReleaseId
          ? '在线 · 最近一次确认的结果继续分发'
          : '尚未更新或已停止分发',
        'status-line',
      ),
    );
    if (!resolved[profile.id])
      card.append(
        el(
          'p',
          '编辑配置存在依赖错误，请打开后修复。此处的节点数不是线上节点数，已有在线内容不变。',
          'notice warning',
        ),
      );
    const actions = el('div', undefined, 'mini-actions');
    actions.append(
      button(
        '打开订阅',
        () => {
          location.hash = 'subscriptions/' + profile.id;
        },
        true,
      ),
      button('复制已有链接', () => copyExisting(profile)),
      button('复制为另一个订阅', () => {
        const next = prompt('新订阅名称', profile.name + ' 副本');
        if (next)
          return command('create-subscription', {
            name: next,
            copyFrom: profile.id,
          });
      }),
    );
    card.append(actions);
    card.dataset.liveKey = profile.id;
    // Include captured profile data so reused actions cannot target stale publication
    // bindings. Ignore transient disabled/focus DOM attributes.
    card._liveVersion = JSON.stringify([profile, card.textContent]);
    cards.append(card);
  }
}
function subscriptionDetail(profile) {
  const host = q('#subscriptions-view');
  host.replaceChildren();
  const box = article(
    host,
    '配置范围与差异',
    '这里的选择与调整只对本订阅生效。预览、更新、链接和历史都在这里完成。',
  );
  box.append(
    button('← 返回订阅列表', () => {
      location.hash = 'subscriptions';
    }),
  );
  const live = online(profile);
  const overview = el('div', undefined, 'subscription-overview');
  for (const [value, label] of [
    [
      allNodes().filter((node) => included(profile, node)).length,
      '候选节点（去重前）',
    ],
    [(profile.outputs ?? doc.outputs).length, '输出格式'],
    [routedGroupCount(profile), '使用的策略组'],
  ]) {
    const item = el('div');
    item.append(el('strong', String(value)), el('span', label));
    overview.append(item);
  }
  box.append(
    overview,
    el('p', '第一步：选择节点范围，按需调整与通用配置不同的部分。', 'hint'),
  );
  box.append(
    el(
      'p',
      live?.activeReleaseId
        ? '在线 · 编辑保存不会立即改变下载内容'
        : '尚未更新或已停止分发',
      'notice',
    ),
  );
  details(box, '包含的节点、输出格式与自动更新', (panel) =>
    selectionForm(panel, profile),
  );
  const names = details(box, '节点在本订阅中的名称', (panel) =>
    subscriptionNames(panel, profile.id),
  );
  names.dataset.subscriptionNames = profile.id;
  details(box, '发布节点顺序', (panel) =>
    subscriptionOrder(panel, profile),
  ).dataset.subscriptionOrder = profile.id;
  const rows = [
    [
      'policies',
      '策略组',
      profile.policyGroupOverrides?.length ||
      profile.additionalPolicyGroupIds?.length ||
      profile.excludedPolicyGroupIds?.length
        ? '有本订阅策略差异（调整、增加或排除）'
        : '使用通用策略',
    ],
    [
      'rules',
      '路由',
      profile.routingPlanId
        ? '单独设置整套路由'
        : profile.trafficRuleGroupIds?.operation === 'prepend'
          ? '通用路由 + 本订阅例外'
          : '使用通用路由',
    ],
    [
      'settings',
      '客户端设置',
      Object.keys(profile.settings ?? {}).length
        ? '有单独覆盖字段'
        : profile.removeSettings?.some((key) =>
              Object.hasOwn(resolved[doc.commonProfileId].settings, key),
            )
          ? '使用通用值，并移除部分客户端字段'
          : '使用通用设置',
    ],
  ];
  for (const [section, title, summary] of rows) {
    const row = el('div', undefined, 'summary-row'),
      text = el('div', title);
    text.append(el('small', summary));
    row.append(
      text,
      button('调整' + title, () => {
        if (section === 'rules') routeDifferences(box, profile);
        else location.hash = 'subscriptions/' + profile.id + '/' + section;
      }),
    );
    box.append(row);
  }
  if (profile.routingPlanId)
    box.append(
      button('编辑独立路由', () => {
        location.hash = 'subscriptions/' + profile.id + '/rules';
      }),
    );
  const delivery = article(
    host,
    '第二步：检查、发布与订阅链接',
    '先检查实际输出，再确认更新。URI 只包含节点，不包含路由、策略组或 DNS。',
  );
  const target = select(
    '输出格式',
    (profile.outputs ?? doc.outputs).map((id) => [
      id,
      id === 'mihomo' ? 'Mihomo / Clash Meta' : 'URI 节点链接',
    ]),
  );
  delivery.append(target.wrap);
  const previewHost = el('div');
  target.control.onchange = () => {
    previews.delete(profile.id);
    previewHost.replaceChildren();
  };
  delivery.append(
    button(
      '检查并预览',
      () => previewSubscription(profile, target.control.value, previewHost),
      true,
    ),
  );
  const currentLink = el('div');
  currentLink.id = 'subscription-current-link';
  delivery.append(previewHost, currentLink);
  details(delivery, '管理订阅链接', (panel) => linksPage(panel, profile));
  details(host, '更新记录与回退', (panel) =>
    run(() => historyPage(panel, profile)),
  );
  details(host, '停止分发与删除', (panel) => {
    panel.append(
      el('p', '停发不删除配置；撤销链接无法收回客户端已保存的节点。', 'hint'),
    );
    panel.append(
      button('停止分发', async () => {
        const pointer = online(profile);
        if (!pointer?.activeReleaseId) {
          notify('当前没有在线内容。');
          return;
        }
        if (!confirm('停止「' + profile.name + '」所有链接的后续下载？'))
          return;
        await api('/api/publications', {
          method: 'POST',
          body: JSON.stringify({
            publicationId: pointer.id,
            expectedReleaseId: pointer.activeReleaseId,
            releaseId: null,
          }),
        });
        await statuses();
        render();
        notify('已停止分发。');
      }),
      button('删除订阅并撤销链接', () => {
        if (
          confirm(
            '删除「' +
              profile.name +
              '」及其全部发布版本？所有链接将立即失效，无法回退。通用配置和其他订阅保留。',
          )
        )
          return command('delete-subscription', { confirmStopped: true });
      }),
    );
  });
}
function routedGroupCount(profile) {
  return resolved[profile.id]?.policyGroupIds.length ?? 0;
}
function subscriptionNames(host, profileId) {
  const view = subscriptionNameViews.get(profileId) ?? { query: '', limit: 40 };
  subscriptionNameViews.set(profileId, view);
  const hint = el(
    'p',
    '默认跟随通用名称及现有命名规则。这里只覆盖本订阅的输出名称，不改变去重、节点选择或策略匹配；重名处理及最终启用状态以预览为准。',
    'hint',
  );
  const search = field('搜索本订阅节点名称', view.query);
  const list = el('div');
  host.append(hint, search.wrap, list);
  let limit = view.limit;
  const draw = () => {
    if ([...dirtyForms].some((form) => list.contains(form))) {
      notify('请先保存或取消节点名称输入，再切换搜索或分页。', true);
      return;
    }
    const profile = doc.profiles.find((item) => item.id === profileId);
    if (!profile) return;
    list.replaceChildren();
    const all = allNodes(),
      byId = new Map(all.map((node) => [node.id, node]));
    const rows = all.filter((node) => included(profile, node));
    for (const id of Object.keys(profile.nodeNameOverrides ?? {}))
      if (!rows.some((node) => node.id === id))
        rows.push(
          byId.get(id) ?? {
            id,
            label: '暂不可用节点 · ' + id.slice(0, 8),
            unavailable: true,
          },
        );
    const filtered = rows.filter((node) =>
      [node.label, profile.nodeNameOverrides?.[node.id], node.id]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(search.control.value.trim().toLowerCase()),
    );
    list.append(
      el(
        'p',
        '显示 ' +
          Math.min(limit, filtered.length) +
          ' / ' +
          filtered.length +
          ' 个候选或已覆盖节点。',
        'hint',
      ),
    );
    for (const node of filtered.slice(0, limit)) {
      const row = el('div', undefined, 'node-row subscription-node-name');
      row.dataset.nodeId = node.id;
      row.append(
        el('h4', node.label),
        el('p', '通用名称：' + node.label, 'hint'),
      );
      if (node.unavailable)
        row.append(
          el(
            'p',
            '节点暂不可用，覆盖记录仍保留；不会绑定到同名的其他节点。可清空恢复默认。',
            'notice warning',
          ),
        );
      else if (!included(profile, node))
        row.append(
          el('p', '此节点暂不在本订阅范围，保留覆盖不会扩大授权。', 'hint'),
        );
      const name = field(
        '本订阅名称（留空跟随默认）',
        profile.nodeNameOverrides?.[node.id] ?? '',
      );
      name.control.maxLength = 256;
      form(row, [name], '保存本订阅名称', () =>
        command('save-subscription-node-name', {
          nodeId: node.id,
          name: name.control.value,
        }),
      );
      row.append(
        button('恢复默认名称', () =>
          command('save-subscription-node-name', { nodeId: node.id, name: '' }),
        ),
      );
      list.append(row);
    }
    if (filtered.length > limit)
      list.append(
        button('再显示 40 个名称', () => {
          limit += 40;
          view.limit = limit;
          draw();
        }),
      );
  };
  search.control.onchange = () => {
    if ([...dirtyForms].some((form) => list.contains(form))) {
      search.control.value = view.query;
      notify('请先保存或取消名称输入，再切换搜索。', true);
      return;
    }
    view.query = search.control.value;
    limit = 40;
    view.limit = limit;
    draw();
  };
  draw();
}
function subscriptionOrder(host, profile) {
  const candidates = new Map(
    allNodes()
      .filter((n) => included(profile, n))
      .map((n) => [n.id, n]),
  );
  const defaults = [...candidates.keys()].sort((a, b) =>
    a.localeCompare(b, 'en'),
  );
  const saved = profile.nodeOrder ?? [];
  const ordered = [...new Set([...saved, ...defaults])].filter((id) =>
    candidates.has(id),
  );
  const list = el('div', undefined, 'node-order-list');
  const note = el('p', undefined, 'hint');
  const reset = el('button', '恢复默认顺序', 'secondary');
  reset.type = 'button';
  const fields = [
    el(
      'p',
      '拖动节点或用箭头调整。保存后请预览并确认发布。新节点排在末尾；去重、排除后的实际顺序以预览为准。',
      'hint',
    ),
    note,
    list,
    reset,
  ];
  let order = [...ordered],
    custom = !!saved.length,
    dragged;
  const f = form(host, fields, '保存节点顺序', () =>
    command('save-subscription-node-order', {
      nodeOrder: custom
        ? [...order, ...saved.filter((id) => !candidates.has(id))]
        : [],
    }),
  );
  const sources = new Map(doc.sources.map((s) => [s.id, s.name]));
  const mark = () => f.dispatchEvent(new Event('change', { bubbles: true }));
  const refresh = () => {
    note.textContent =
      (custom ? '自定义顺序' : '默认顺序') +
      ' · ' +
      order.length +
      ' 个候选节点';
    reset.disabled = !custom;
    Array.from(list.children).forEach((row, index) => {
      row.querySelector('span').textContent = String(index + 1);
      const buttons = row.querySelectorAll('button');
      buttons[0].disabled = buttons[1].disabled = index === 0;
      buttons[2].disabled = index === order.length - 1;
    });
  };
  const move = (from, to) => {
    if (busy || from < 0 || to < 0 || to >= order.length || from === to) return;
    const row = list.children[from],
      target = list.children[to];
    order.splice(to, 0, ...order.splice(from, 1));
    list.insertBefore(row, from < to ? target.nextSibling : target);
    custom = true;
    refresh();
    mark();
    row.scrollIntoView({ block: 'nearest' });
  };
  const draw = () => {
    list.replaceChildren();
    for (const id of order) {
      const n = candidates.get(id),
        label = profile.nodeNameOverrides?.[id] ?? n.label;
      const row = el('div', undefined, 'node-order-row');
      row.dataset.orderId = id;
      row.draggable = true;
      const title = el('div');
      title.append(
        el('strong', label),
        el(
          'small',
          (sources.get(n.sourceId) ?? n.sourceId) +
            ' · ' +
            n.server +
            ':' +
            n.port,
        ),
      );
      row.append(el('span'), title);
      for (const [icon, name, delta] of [
        ['⇈', '置顶', 0],
        ['↑', '上移', -1],
        ['↓', '下移', 1],
      ]) {
        const b = el('button', icon, 'secondary');
        b.type = 'button';
        b.title = name;
        b.setAttribute('aria-label', name + ' ' + label);
        b.onclick = () => {
          const i = order.indexOf(id);
          move(i, delta ? i + delta : 0);
        };
        row.append(b);
      }
      row.ondragstart = (e) => {
        dragged = id;
        e.dataTransfer.setData('text/plain', id);
      };
      row.ondragover = (e) => {
        if (dragged) {
          e.preventDefault();
          row.classList.add('drop-target');
        }
      };
      row.ondragleave = () => row.classList.remove('drop-target');
      row.ondragend = () => {
        dragged = undefined;
        list
          .querySelectorAll('.drop-target')
          .forEach((r) => r.classList.remove('drop-target'));
      };
      row.ondrop = (e) => {
        e.preventDefault();
        row.classList.remove('drop-target');
        move(order.indexOf(dragged), order.indexOf(id));
        dragged = undefined;
      };
      list.append(row);
    }
    refresh();
  };
  reset.onclick = () => {
    order = [...defaults];
    custom = false;
    draw();
    mark();
  };
  f.querySelector('.form-actions .secondary').addEventListener('click', () => {
    order = [...ordered];
    custom = !!saved.length;
    draw();
  });
  draw();
}
function selectionForm(host, profile) {
  const r = resolved[profile.id],
    s = r.nodeSelection ?? {},
    name = field('订阅名称', profile.name),
    all = check(
      '跟随全部来源（包括未来新增来源，可排除节点）',
      !s.sourceIds && !s.nodeIds,
    ),
    fields = [name, all],
    checks = [],
    follow = [];
  for (const source of doc.sources) {
    const set = el('fieldset', undefined, 'source-selection');
    set.append(el('legend', source.name));
    const dynamic = check(
      '自动包含此来源之后新增的节点',
      s.followSourceIds?.includes(source.id) ||
        (!s.nodeIds && (!s.sourceIds || s.sourceIds.includes(source.id))),
    );
    follow.push([source.id, dynamic.control]);
    set.append(dynamic.wrap);
    for (const node of catalog[source.id] ?? []) {
      const disabled = source.disabledNodeIds?.includes(node.id),
        c = check(
          nodeName(source, node) + (disabled ? '（已停用）' : ''),
          !disabled && included(profile, node),
        );
      c.control.disabled = !!disabled;
      checks.push([source.id, node.id, c.control, !disabled]);
      set.append(c.wrap);
    }
    dynamic.control.addEventListener('change', () => {
      if (dynamic.control.checked)
        for (const [id, , control] of checks)
          if (id === source.id && !control.disabled) control.checked = true;
    });
    fields.push(set);
  }
  const syncAll = (initialize = false) => {
    for (const [, control] of follow) {
      control.disabled = all.control.checked;
      if (all.control.checked) control.checked = true;
    }
    if (all.control.checked && !initialize)
      for (const [, id, control, selectable] of checks)
        if (selectable) control.checked = !s.excludeNodeIds?.includes(id);
  };
  all.control.addEventListener('change', () => syncAll());
  syncAll(true);
  const visible = new Set(
      checks.filter(([, , , selectable]) => selectable).map(([, id]) => id),
    ),
    missing = (s.nodeIds ?? []).filter((id) => !visible.has(id)),
    keepMissing = check(
      '保留暂不可用的固定节点（取消勾选则移除这些选择）',
      true,
    );
  if (missing.length)
    fields.push(
      el(
        'p',
        '有 ' +
          missing.length +
          ' 个固定节点暂不可用。请刷新或启用来源节点；也可以取消下方勾选来明确移除。',
        'notice warning',
      ),
      keepMissing,
    );
  const unavailableExclusions = (s.excludeNodeIds ?? []).filter(
    (id) => !visible.has(id),
  );
  if (unavailableExclusions.length)
    fields.push(
      el(
        'p',
        '保留 ' +
          unavailableExclusions.length +
          ' 条暂不可见或已停用节点的排除记录。仅改名称或来源刷新不会重新授权这些节点。',
        'notice',
      ),
    );
  const formatSet = new Set(profile.outputs ?? doc.outputs),
    mihomo = check('输出 Mihomo 配置', formatSet.has('mihomo')),
    uri = check('输出 URI 节点列表', formatSet.has('uri')),
    followEdits = check(
      '自动发布已选本地节点的修改',
      profile.followNodeEdits === true,
    ),
    auto = check(
      '按上次确认的配置自动刷新外部内容',
      profile.autoRefresh ?? !doc.commonProfileId,
    );
  fields.push(
    mihomo,
    uri,
    followEdits,
    el(
      'p',
      '确认更新订阅后生效。修改已选本地节点的连接参数、名称或标签时自动更新原链接，不发布其他草稿。新增、删除和停用仍需手动确认。',
      'hint',
    ),
    auto,
    el(
      'p',
      '固定选择不会授权未来节点；跟随来源会包含后续新增节点，取消个别节点可将其排除。节点范围和自动更新只有在更新订阅确认后才影响线上。',
      'hint',
    ),
  );
  form(host, fields, '保存订阅设置', () => {
    const chosen = checks.filter(
        ([, , control, selectable]) => control.checked && selectable,
      ),
      retainedMissing = keepMissing.control.checked ? missing : [],
      dynamic = all.control.checked
        ? []
        : follow.filter(([, control]) => control.checked).map(([id]) => id),
      sourceIds = [
        ...new Set([
          ...chosen.map(([sourceId]) => sourceId),
          ...dynamic,
          ...(retainedMissing.length ? (s.sourceIds ?? []) : []),
        ]),
      ];
    const exclusions = new Set(s.excludeNodeIds ?? []);
    for (const [sourceId, id, control, selectable] of checks) {
      if (!selectable) continue;
      if (control.checked) exclusions.delete(id);
      else if (all.control.checked || dynamic.includes(sourceId))
        exclusions.add(id);
    }
    return command('save-subscription', {
      name: name.control.value,
      sourceIds,
      nodeIds: [
        ...retainedMissing,
        ...chosen
          .filter(([sourceId]) => !dynamic.includes(sourceId))
          .map(([, id]) => id),
      ],
      followSourceIds: dynamic,
      excludeNodeIds: [...exclusions],
      followAll: all.control.checked,
      outputs: [
        ...(mihomo.control.checked ? ['mihomo'] : []),
        ...(uri.control.checked ? ['uri'] : []),
      ],
      autoRefresh: auto.control.checked,
      followNodeEdits: followEdits.control.checked,
    });
  });
}
function routeDifferences(host, profile) {
  let panel = host.querySelector('.routing-differences');
  if (panel) {
    panel.scrollIntoView({ behavior: 'smooth' });
    return;
  }
  panel = el('div', undefined, 'routing-differences');
  panel.append(el('h3', '本订阅路由差异'));
  if (profile.routingPlanId)
    panel.append(
      button('编辑独立路由', () => {
        location.hash = 'subscriptions/' + profile.id + '/rules';
      }),
    );
  else {
    panel.append(
      el('p', '例外规则在通用规则之前匹配；通用规则之后仍可更新。', 'hint'),
    );
    for (const id of profile.trafficRuleGroupIds?.operation === 'prepend'
      ? profile.trafficRuleGroupIds.values
      : []) {
      const group = doc.trafficRuleGroups.find((item) => item.id === id);
      if (group) {
        panel.append(
          el('p', group.name + ' · ' + group.rules.length + ' 条'),
          button('移除这组例外', () => command('remove-exception', { id })),
        );
        details(panel, '编辑这组例外：' + group.name, (host) => {
          const name = field('例外组名称', group.name),
            rules = field(
              '例外组规则（按顺序，每行一条）',
              group.rules
                .map((rule) =>
                  [
                    rule.matcher,
                    ...(rule.matcher === 'MATCH' ? [] : [rule.value]),
                    rule.targetBuiltIn ||
                      profile.policyGroupOverrides?.find(
                        (item) => item.id === rule.targetGroupId,
                      )?.name ||
                      doc.policyGroups.find(
                        (item) => item.id === rule.targetGroupId,
                      )?.name ||
                      rule.targetGroupId,
                    ...(rule.noResolve ? ['no-resolve'] : []),
                  ].join(','),
                )
                .join('\n'),
              'textarea',
            );
          form(host, [name, rules], '保存这组例外', () =>
            command('save-exceptions', {
              id,
              name: name.control.value,
              rules: rules.control.value,
            }),
          );
        });
      }
    }
    const raw = field('本订阅例外规则（每行一条）', '', 'textarea');
    form(panel, [raw], '添加本订阅例外', () =>
      command('save-exceptions', { rules: raw.control.value }),
    );
    panel.append(
      button('单独设置整套路由', () => {
        if (
          confirm(
            '复制当前完整路由供本订阅独立编辑？此后不接收通用路由变化，在线规则仍按原来源更新。',
          )
        )
          return command('customize-routing');
      }),
    );
  }
  panel.append(
    button('恢复通用路由', () => {
      if (confirm('移除本订阅路由差异，恢复当前通用路由？更新订阅后生效。'))
        return command('reset-section', { section: 'routing' });
    }),
  );
  host.append(panel);
  panel.scrollIntoView({ behavior: 'smooth' });
}
async function previewSubscription(profile, target, host) {
  if (pending)
    throw new Error('还有未保存的表单输入。请先保存或取消，再检查最终配置。');
  const { data } = await api(
    '/api/preview',
    {
      method: 'POST',
      headers: { 'if-match': etag },
      body: JSON.stringify({ profileId: profile.id }),
    },
    true,
  );
  previews.set(profile.id, data);
  host.replaceChildren();
  const output = data.outputs.find((item) => item.target === target);
  host.append(
    el(
      'p',
      data.nodeCount +
        ' 个输出节点 · ' +
        data.outputs.map((item) => item.target).join(' / ') +
        ' · 全部格式检查通过',
      'notice',
    ),
  );
  if (data.deduplicatedNodeCount > 0)
    host.append(
      el(
        'p',
        '按冲突处理设置忽略了 ' +
          data.deduplicatedNodeCount +
          ' 个重复节点；来源中的原始节点保持不变。',
        'hint',
      ),
    );
  for (const item of data.changes ?? []) host.append(el('p', item, 'hint'));
  for (const item of data.diagnostics ?? [])
    host.append(
      el(
        'p',
        item.message,
        item.severity === 'warning' ? 'notice warning' : 'hint',
      ),
    );
  details(host, '查看完整配置（包含节点凭据）', (panel) =>
    panel.append(el('pre', output?.content ?? '', 'output-config')),
  );
  host.append(
    button('下载本次预览', () => download('clash.yaml', output?.content ?? '')),
    button(
      online(profile)?.activeReleaseId ? '确认更新订阅' : '确认更新并创建链接',
      async () => {
        if (previews.get(profile.id)?.id !== data.id)
          throw new Error('预览已失效，请重新检查。');
        const confirmed = await api('/api/confirm', {
          method: 'POST',
          headers: { 'if-match': etag },
          body: JSON.stringify({ candidateId: data.id }),
        });
        previews.delete(profile.id);
        const warnings = [...(confirmed.data.warnings ?? [])];
        try {
          await statuses();
          render();
        } catch {
          warnings.push('订阅已更新，但状态刷新失败，请重新加载。');
        }
        notify(
          warnings.length
            ? warnings.join('\n')
            : '订阅已更新，现有链接保持不变。',
          warnings.length > 0,
        );
        if (confirmed.data.path)
          showLink(
            q('#subscription-current-link') ?? q('#subscriptions-view'),
            confirmed.data.url ?? confirmed.data.path,
            profile.outputs ?? doc.outputs,
            target,
            confirmed.data.urls ?? confirmed.data.paths,
          );
        else if (!warnings.length) {
          try {
            await copyExisting(profile, false, target);
          } catch {
            notify(
              '订阅已更新，但链接读取失败，请在管理订阅链接中重试。',
              true,
            );
          }
        }
      },
      true,
    ),
  );
}
function download(name, value) {
  const url = URL.createObjectURL(
      new Blob([value], { type: 'text/plain;charset=utf-8' }),
    ),
    link = el('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
function showLink(host, path, targets = [], preferred, paths) {
  const selectedTarget =
    preferred && targets.includes(preferred) ? preferred : targets[0];
  const address = new URL(paths?.[selectedTarget] ?? path, location.origin),
    box = el('div', undefined, 'notice'),
    input = field('订阅链接（请妥善保管）', address.href);
  if (!paths && preferred && targets.includes(preferred))
    address.searchParams.set('format', preferred);
  input.control.value = address.href;
  if (targets.length > 1) {
    const format = select(
      '链接下载格式',
      targets.map((target) => [
        target,
        target === 'mihomo' ? 'Mihomo 配置' : 'URI 节点列表',
      ]),
      selectedTarget ??
        address.searchParams.get('format') ??
        address.searchParams.get('target'),
    );
    format.control.onchange = () => {
      if (paths?.[format.control.value]) {
        input.control.value = new URL(
          paths[format.control.value],
          location.origin,
        ).href;
        return;
      }
      address.searchParams.delete('target');
      address.searchParams.set('format', format.control.value);
      input.control.value = address.href;
    };
    box.append(format.wrap);
  }
  input.control.readOnly = true;
  input.control.className = 'link-secret';
  box.append(
    input.wrap,
    button('复制链接', async () => {
      try {
        await navigator.clipboard.writeText(input.control.value);
        notify('已复制订阅链接。');
      } catch {
        input.control.select();
        notify('自动复制不可用，请复制已选中的链接。');
      }
    }),
  );
  host.append(box);
}
async function copyExisting(profile, copy = true, preferred) {
  const { data } = await api(
    '/api/links?profileId=' + encodeURIComponent(profile.id),
  );
  const link = data.links.find(
    (item) =>
      item.path &&
      !item.revokedAt &&
      (!item.expiresAt || Date.parse(item.expiresAt) > Date.now()),
  );
  if (!link) {
    notify('没有可重新显示的有效链接。请在订阅详情中管理或创建链接。', true);
    return;
  }
  if (copy) {
    const selected = new URL(
      link.urls?.[preferred] ??
        link.paths?.[preferred] ??
        link.url ??
        link.path,
      location.origin,
    );
    if (
      !link.paths &&
      preferred &&
      (link.targets ?? data.targets ?? []).includes(preferred)
    )
      selected.searchParams.set('format', preferred);
    const address = selected.href;
    try {
      await navigator.clipboard.writeText(address);
      notify('已复制订阅「' + profile.name + '」的链接。');
    } catch {
      showLink(
        q('#subscription-current-link') ?? q('#subscriptions-view'),
        link.url ?? link.path,
        link.targets ?? data.targets ?? [],
        preferred,
        link.urls ?? link.paths,
      );
    }
  } else
    showLink(
      q('#subscription-current-link') ?? q('#subscriptions-view'),
      link.url ?? link.path,
      link.targets ?? data.targets ?? [],
      preferred,
      link.urls ?? link.paths,
    );
}
async function linksPage(host, profile) {
  const { data } = await api(
    '/api/links?profileId=' + encodeURIComponent(profile.id),
  );
  host.replaceChildren();
  for (const link of data.links) {
    const row = el('div', undefined, 'source-settings');
    row.append(
      el(
        'p',
        (link.note || '订阅链接') +
          ' · ' +
          (link.revokedAt
            ? '已撤销'
            : link.expiresAt
              ? '到期：' + new Date(link.expiresAt).toLocaleString()
              : '无到期时间'),
      ),
    );
    if (!link.revokedAt) {
      if (link.path)
        row.append(
          button('显示 / 复制此链接', () =>
            showLink(
              row,
              link.url ?? link.path,
              link.targets ?? data.targets ?? [],
              undefined,
              link.urls ?? link.paths,
            ),
          ),
        );
      else
        row.append(
          el(
            'p',
            '旧链接仅存验证散列，无法重新显示；它仍按原授权有效。',
            'hint',
          ),
        );
      row.append(
        button('撤销此链接', async () => {
          if (!confirm('撤销此链接的后续下载权限？客户端已保存内容无法收回。'))
            return;
          await api(
            '/api/tokens/' +
              encodeURIComponent(link.id) +
              '?profileId=' +
              encodeURIComponent(profile.id),
            { method: 'DELETE' },
          );
          await linksPage(host, profile);
        }),
      );
    }
    host.append(row);
  }
  const expiry = field('到期时间（可选）', '', 'datetime-local'),
    note = field('链接备注', '');
  const permissions = (data.targets ?? []).map((target) => [
    target,
    check('允许 ' + target + ' 格式', true),
  ]);
  form(
    host,
    [note, expiry, ...permissions.map(([, control]) => control)],
    '创建新的独立链接',
    async () => {
      const { data: created } = await api('/api/links', {
        method: 'POST',
        body: JSON.stringify({
          profileId: profile.id,
          note: note.control.value,
          ...(expiry.control.value
            ? { expiresAt: new Date(expiry.control.value).toISOString() }
            : {}),
          targets: permissions
            .filter(([, item]) => item.control.checked)
            .map(([target]) => target),
        }),
      });
      markPending(false);
      showLink(
        host,
        created.url ?? created.path,
        permissions
          .filter(([, item]) => item.control.checked)
          .map(([target]) => target),
        undefined,
        created.urls ?? created.paths,
      );
    },
  );
}
async function historyPage(host, profile) {
  const publication = online(profile);
  if (!publication) {
    host.append(el('p', '尚无更新记录。', 'hint'));
    return;
  }
  const { data } = await api(
    '/api/publications?publicationId=' + encodeURIComponent(publication.id),
  );
  host.replaceChildren();
  for (const entry of data.history) {
    const row = el('div', undefined, 'source-settings');
    row.append(
      el(
        'p',
        '第 ' +
          entry.sequence +
          ' 次更新 · ' +
          new Date(entry.createdAt).toLocaleString() +
          ' · ' +
          entry.targets.join(' / '),
      ),
    );
    if (entry.id !== publication.activeReleaseId)
      row.append(
        button('回退到本次结果', async () => {
          if (!confirm('回退本订阅并暂停自动更新？其他订阅和通用配置不变。'))
            return;
          await api('/api/publications', {
            method: 'POST',
            body: JSON.stringify({
              publicationId: publication.id,
              expectedReleaseId: publication.activeReleaseId,
              releaseId: entry.id,
            }),
          });
          await statuses();
          render();
          notify('已回退，自动刷新已暂停。');
        }),
      );
    else row.append(el('span', '当前在线', 'badge'));
    host.append(row);
  }
}
function usageText(source) {
  const usage = source.usage,
    bytes = (value) =>
      value === undefined
        ? '未知'
        : (Number(value) / 1024 / 1024 / 1024).toFixed(2) + ' GiB';
  return (
    source.name +
    '：已用 ' +
    bytes(
      usage.usedBytes !== undefined
        ? usage.usedBytes
        : usage.uploadedBytes !== undefined &&
            usage.downloadedBytes !== undefined
          ? String(BigInt(usage.uploadedBytes) + BigInt(usage.downloadedBytes))
          : undefined,
    ) +
    ' / ' +
    bytes(usage.totalBytes) +
    (usage.expiresAt ? ' · 到期 ' + usage.expiresAt : '')
  );
}
function preferencesPage() {
  const host = q('#preferences-view');
  host.replaceChildren();
  const links = el('div', undefined, 'settings-grid');
  for (const [hash, title, description] of [
    ['security', '访问与密钥', '管理登录密钥、API / MCP 授权与有效期。'],
    [
      'operations',
      '运行与备份',
      '查看后台任务、来源用量，创建和下载加密备份。',
    ],
    ['advanced', '高级配置', '查看和修复原始 YAML，日常配置通常不需要使用。'],
  ]) {
    const link = el('a', undefined, 'settings-tile');
    link.href = '#' + hash;
    link.setAttribute('aria-label', title);
    link.append(el('h3', title), el('p', description));
    links.append(link);
  }
  host.append(links);
}
async function securityPage() {
  const host = q('#security-view');
  host.replaceChildren();
  const intro = article(
    host,
    '访问与密钥',
    '管理登录和自动化访问权限。撤销密钥后，后续请求立即失效；已下载的配置无法收回。',
  );
  intro.append(
    el(
      'p',
      '公网请使用 HTTPS。密钥只在创建时返回一次；数据库仅保存管理密钥的校验散列。read 权限也能读取节点凭据，请只授予可信工具。',
      'notice',
    ),
  );
  const formHost = article(
    host,
    '创建密钥',
    '建议为每个客户端单独创建，自动化默认只读，按需增加权限。',
  );
  const name = field('密钥名称', ''),
    kind = select(
      '密钥用途',
      [
        ['api', 'API / MCP 自动化'],
        ['login', '控制台登录（管理员）'],
      ],
      'api',
    ),
    expiry = field(
      '密钥到期时间（可选）',
      new Date(
        Date.now() + 90 * 86400_000 - new Date().getTimezoneOffset() * 60_000,
      )
        .toISOString()
        .slice(0, 16),
      'datetime-local',
    );
  const permissions = el('div', undefined, 'access-permissions'),
    choices = [
      ['read', '读取配置（含敏感信息）', true],
      ['write', '修改草稿', false],
      ['publish', '发布、停发及订阅链接', false],
      ['security', '密钥与备份管理（高权限）', false],
    ].map(([id, label, value]) => [id, check(label, value)]);
  permissions.append(...choices.map(([, item]) => item.wrap));
  kind.control.onchange = () => {
    permissions.hidden = kind.control.value === 'login';
  };
  const secretBox = el('div');
  const list = article(
    host,
    '已创建的密钥',
    '可查看用途、权限、有效期与最近使用情况；密钥原文不能重新查看。',
  );
  const drawKeys = async () => {
    const { data } = await api('/api/access/keys');
    if (location.hash !== '#security') return;
    list.querySelectorAll('.access-key').forEach((row) => row.remove());
    for (const key of data.keys) {
      const row = el('section', undefined, 'access-key');
      row.append(
        el('h3', key.name),
        el('span', key.kind === 'login' ? '登录密钥' : 'API / MCP', 'badge'),
        el(
          'span',
          key.revokedAt
            ? '已撤销'
            : key.expiresAt && Date.parse(key.expiresAt) <= Date.now()
              ? '已过期'
              : '有效',
          'badge',
        ),
        el('p', '权限：' + key.scopes.join(' / '), 'hint'),
        el(
          'p',
          '到期：' +
            (key.expiresAt
              ? new Date(key.expiresAt).toLocaleString()
              : '未设置') +
            ' · 最近使用：' +
            (key.lastUsedAt
              ? new Date(key.lastUsedAt).toLocaleString()
              : '尚未使用'),
          'hint',
        ),
      );
      if (key.id === data.currentKeyId)
        row.append(el('span', '当前登录使用', 'badge'));
      if (!key.revokedAt)
        row.append(
          button('撤销密钥', async () => {
            if (
              !confirm(
                '撤销这把密钥及其所有会话？若是当前登录密钥，本页面也会失去访问权限。',
              )
            )
              return;
            await api('/api/access/keys/' + encodeURIComponent(key.id), {
              method: 'DELETE',
            });
            await drawKeys();
          }),
        );
      list.append(row);
    }
  };
  form(
    formHost,
    [name, kind, permissions, expiry],
    '创建并显示一次',
    async () => {
      const { data } = await api('/api/access/keys', {
        method: 'POST',
        body: JSON.stringify({
          name: name.control.value,
          kind: kind.control.value,
          scopes: choices
            .filter(([, item]) => item.control.checked)
            .map(([id]) => id),
          ...(expiry.control.value
            ? { expiresAt: new Date(expiry.control.value).toISOString() }
            : {}),
        }),
      });
      markPending(false);
      secretBox.replaceChildren();
      const secret = field(
        '新密钥（仅显示一次，请立即保存）',
        data.secret,
        'password',
      );
      secret.control.readOnly = true;
      secretBox.append(
        el('p', '请立即保存。离开页面后无法重新查看。', 'notice warning'),
        secret.wrap,
        button('复制新密钥', async () => {
          try {
            await navigator.clipboard.writeText(secret.control.value);
            notify('已复制，请妥善保管。');
          } catch {
            secret.control.type = 'text';
            secret.control.select();
            notify('请复制选中的密钥。');
          }
        }),
        button('已保存密钥，关闭显示', () => {
          secret.control.value = '';
          secretBox.replaceChildren();
        }),
      );
      await drawKeys();
    },
  );
  formHost.append(secretBox);
  const remote = article(
    host,
    '远程 API 与 MCP',
    'AI 客户端和脚本使用 API 密钥，不要提供你的登录密钥。MCP 采用无会话 Streamable HTTP；当前支持手动 Bearer 配置，不提供 OAuth 自动授权。',
  );
  remote.append(
    el('p', 'MCP 地址：' + location.origin + '/mcp'),
    el('p', '认证头：Authorization: Bearer <API密钥>', 'hint'),
    el(
      'p',
      'REST 清单：GET /api/catalog；MCP 工具：subweave_api_catalog、subweave_api_request。先获取 ETag 再修改，发布须另行确认。',
      'hint',
    ),
    button('查看 API 清单', async () => {
      const { data } = await api('/api/catalog');
      const panel = el('pre', JSON.stringify(data, null, 2), 'output-config');
      remote.append(panel);
    }),
  );
  await drawKeys();
}
function operationsPage() {
  const host = q('#operations-view');
  host.replaceChildren();
  const tasks = article(
    host,
    '运行状态',
    '下载使用已发布内容，不会等待来源现场抓取。自动刷新只使用已确认方案，不发布当前编辑。',
  );
  tasks.append(
    button('刷新已批准自动更新的订阅', async () => {
      await api('/api/tasks/refresh', { method: 'POST' });
      await statuses();
      notify('已执行刷新，具体结果见任务状态。');
    }),
  );
  details(tasks, '任务详情', (panel) =>
    run(async () => {
      const { data } = await api('/api/tasks');
      panel.append(el('pre', JSON.stringify(data, null, 2)));
    }),
  );
  const usage = article(
    host,
    '收费来源用量',
    '按机场分项展示，不合并成一条虚假总额度。未上报为未知，不是零。',
  );
  for (const source of sourceStatus.filter((item) => item.metered))
    usage.append(
      el('p', source.usage ? usageText(source) : source.name + '：用量未知'),
    );
  const backups = article(
    host,
    '完整加密备份',
    '请下载到其他设备，并单独保存恢复密钥。同机备份不能抵御主机丢失。',
  );
  backups.append(
    button('创建加密备份', async () => {
      await api('/api/backups', { method: 'POST' });
      notify('已创建加密备份。请展开备份列表下载。');
    }),
  );
  details(backups, '备份列表', (panel) =>
    run(async () => {
      const { data } = await api('/api/backups');
      for (const item of data.backups ?? []) {
        const a = el('a', item.name ?? item.id ?? item.file);
        a.href = '#';
        a.onclick = (event) => {
          event.preventDefault();
          run(async () => {
            const result = await fetch(
              '/api/backups/' +
                encodeURIComponent(item.name ?? item.id ?? item.file),
              { headers: { authorization: 'Bearer ' + token } },
            );
            if (!result.ok) throw new Error('备份下载失败');
            const url = URL.createObjectURL(await result.blob()),
              link = el('a');
            link.href = url;
            link.download = item.name ?? item.file ?? 'subweave-backup';
            link.click();
            URL.revokeObjectURL(url);
          });
        };
        panel.append(a, el('br'));
      }
    }),
  );
}
function advancedPage() {
  const host = q('#advanced-view');
  host.replaceChildren();
  const box = article(
    host,
    '高级配置',
    '包含敏感信息，仅在确有需要时使用。保存只改变编辑配置，不会更新在线订阅。',
  );
  for (const error of resolutionErrors) {
    const name =
      doc.profiles.find((profile) => profile.id === error.profileId)?.name ??
      error.profileId;
    box.append(el('p', name + '：' + error.message, 'notice warning'));
  }
  if (
    (resolutionErrors.length ||
      publications.some(
        (item) =>
          item.activeReleaseId &&
          !doc.profiles.some(
            (profile) => !profile.common && online(profile)?.id === item.id,
          ),
      )) &&
    publications.some((item) => item.activeReleaseId)
  )
    details(
      box,
      resolutionErrors.length
        ? '草稿损坏时仍可停止线上分发'
        : '配置缺失：检查并停止仍在线的分发',
      (panel) => {
        panel.append(
          el(
            'p',
            '停发只改变线上状态，不删除待修复草稿。已下载的节点无法收回。',
            'hint',
          ),
        );
        for (const item of publications.filter(
          (publication) => publication.activeReleaseId,
        )) {
          panel.append(
            el('p', item.id),
            button('停止此订阅分发', async () => {
              if (!confirm('停止该订阅所有链接的后续下载？')) return;
              await api('/api/publications', {
                method: 'POST',
                body: JSON.stringify({
                  publicationId: item.id,
                  expectedReleaseId: item.activeReleaseId,
                  releaseId: null,
                }),
              });
              await statuses();
              // Preserve unsaved repair input: update only the emergency controls.
              panel.replaceChildren(
                el(
                  'p',
                  '已停止此订阅分发。可继续修复上方配置，或重新加载查看其他订阅。',
                  'notice',
                ),
              );
            }),
          );
        }
      },
    );
  const yaml = field('项目 YAML', content, 'textarea');
  yaml.control.rows = 22;
  yaml.control.wrap = 'off';
  const file = field('载入完整项目文件（仅替换输入）', '', 'file');
  file.control.accept = '.yaml,.yml,.ymal,.json';
  file.control.onchange = async () => {
    const selected = file.control.files?.[0];
    if (!selected) return;
    if (selected.size > 8 * 1024 * 1024) {
      notify('项目文件超过 8 MiB，未载入。', true);
      return;
    }
    yaml.control.value = await selected.text();
    yaml.control.dispatchEvent(new Event('input', { bubbles: true }));
    notify('文件已载入输入框，尚未保存；请检查后点击校验并保存。');
  };
  form(box, [file, yaml], '校验并保存高级配置', async () => {
    await api('/api/project', {
      method: 'PUT',
      headers: { 'if-match': etag },
      body: JSON.stringify({ content: yaml.control.value }),
    });
    await load(true);
    notify('高级配置已保存。请检查受影响订阅。');
  });
  box.append(
    button('下载完整编辑配置', () => download('subweave.yaml', content)),
  );
}
q('#connect').onclick = () =>
  run(async () => {
    const key = q('#token').value;
    q('#token').value = '';
    const login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ key }),
    });
    token = login.data.session;
    sessionExpired = false;
    q('#notification').hidden = true;
    q('#workspace').hidden = false;
    q('.auth').hidden = true;
    document.body.classList.add('connected');
    q('#workspace-loading').hidden = false;
    try {
      await load();
    } finally {
      q('#workspace-loading').hidden = true;
    }
  });
q('#token').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    q('#connect').click();
  }
});
q('#nav-toggle').onclick = () => {
  const open = q('#workspace aside').classList.toggle('menu-open');
  q('#nav-toggle').setAttribute('aria-expanded', String(open));
};
document.querySelectorAll('#main-navigation a').forEach((link) =>
  link.addEventListener('click', () => {
    q('#workspace aside').classList.remove('menu-open');
    q('#nav-toggle').setAttribute('aria-expanded', 'false');
  }),
);
q('#reauth').onclick = () => q('#disconnect').click();
q('#disconnect').onclick = () =>
  run(async () => {
    if (!canLeave()) return;
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } finally {
      token = '';
      doc = undefined;
      content = '';
      catalog = {};
      resolved = {};
      publications = [];
      sourceStatus = [];
      previews.clear();
      location.reload();
    }
  });
q('#reload').onclick = () =>
  run(async () => {
    if (canLeave()) await load(true);
  });
q('#accept-changes').onclick = () => run(acceptChanges);
q('#defer-changes').onclick = () => {
  deferredRevision = pendingSnapshot?.data.revision ?? '';
  q('#remote-changes').hidden = true;
};
q('#review-changes').onclick = () => {
  if (pendingSnapshot) q('#remote-changes').hidden = false;
};
setInterval(() => {
  void checkForChanges();
}, 4000);
addEventListener('focus', () => {
  void checkForChanges();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void checkForChanges();
});
q('#open-import').onclick = () => run(openImport);
q('#close-import').onclick = () => {
  if (canLeave()) {
    markPending(false);
    q('#import-dialog').close();
  }
};
q('#import-dialog').addEventListener('cancel', (event) => {
  if (busy) {
    event.preventDefault();
    readController?.abort();
    return;
  }
  if (!canLeave()) event.preventDefault();
  else markPending(false);
});
addEventListener('hashchange', () => {
  if (!loaded) return;
  if (busy || !canLeave()) {
    history.replaceState(null, '', routeHash);
    return;
  }
  markPending(false);
  render();
});
addEventListener('beforeunload', (event) => {
  if (pending) {
    event.preventDefault();
    event.returnValue = '';
  }
});
`;
