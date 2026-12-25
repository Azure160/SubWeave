import appPackage from '../package.json' with { type: 'json' };

export const COMPOSER_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>clash订阅管理</title><link rel="stylesheet" href="/app.css"><link rel="modulepreload" href="/workspace.js"><link rel="modulepreload" href="/nodes.js"><link rel="modulepreload" href="/sources.js"></head>
<body><main><header class="login-brand"><div class="wordmark"><span aria-hidden="true"></span>SubWeave<small class="app-version">v${appPackage.version}</small></div><h1>clash订阅管理</h1></header>
<section class="auth" aria-labelledby="login-title"><h2 id="login-title">登录工作台</h2><label for="token">登录密钥</label><input id="token" type="password" autocomplete="off" placeholder="输入登录密钥"><button id="connect">登录</button></section>
<p id="notification" role="alert" hidden></p>
<div id="auth-expired" class="notice warning" hidden>登录已失效，请重新登录。<button id="reauth" type="button">重新登录</button></div>
<div data-operation hidden><p role="status" aria-live="polite"></p><button type="button" data-cancel-read class="secondary" hidden aria-label="取消本次读取 / 检查">取消</button></div>
<section id="workspace" hidden><aside><a class="wordmark" href="#subscriptions"><span aria-hidden="true"></span>SubWeave<small class="app-version">v${appPackage.version}</small></a><button id="nav-toggle" type="button" class="secondary" aria-controls="main-navigation" aria-expanded="false">菜单</button>
<nav id="main-navigation" aria-label="主菜单">
<div class="nav-section">我的订阅<button id="new-output" type="button" aria-label="添加订阅" title="新建订阅" hidden>＋</button></div>
<a href="#subscriptions" data-icon="matrix" aria-label="全部订阅">全部订阅<small id="output-count"></small></a>
<div id="output-navigation"></div>
<span class="nav-section">共享配置</span>
<a href="#nodes" data-icon="nodes">节点库</a><a href="#policies" data-icon="groups">策略组</a><a href="#rules" data-icon="rules">分流规则</a><a href="#settings" data-icon="settings">客户端设置</a>
<span class="nav-section">系统管理</span>
<a href="#security" data-icon="key">访问与密钥</a><a href="#operations" data-icon="tasks">任务与备份</a><a href="#advanced" data-icon="code">高级配置</a>
<button id="disconnect" type="button" class="secondary" data-icon="logout">退出登录</button></nav></aside>
<div class="workspace-content"><div class="workspace-toolbar"><div><p id="scope" class="eyebrow" hidden></p><h2 id="page-title">订阅管理</h2></div><div class="toolbar-actions"><button id="open-import" class="secondary" hidden>导入内容</button><button id="reload" class="secondary">刷新</button><button id="review-changes" class="secondary" hidden>查看更新</button></div></div><p id="dirty" class="hint" role="status" hidden></p>

<p id="snapshot-status" class="hint" role="status" hidden>后台正在处理，当前显示最近一次完整快照；写入仍需通过最新版本校验。</p>
<div id="remote-changes" class="notice" role="status" hidden><p></p>
<div class="form-actions"><button id="accept-changes" type="button">更新变动内容</button><button id="defer-changes" type="button" class="secondary">稍后</button></div></div>
<section data-page="migration" hidden><div id="migration-view"></div></section>
<section data-page="nodes" hidden><div id="nodes-view"></div></section>
<section data-page="policies" hidden><div id="policies-view"></div></section>
<section data-page="rules" hidden><div id="rules-view"></div></section>
<section data-page="settings" hidden><div id="settings-view"></div></section>
<section data-page="subscriptions" hidden><div id="subscriptions-view"></div></section>
<section data-page="operations" hidden><div id="operations-view"></div></section>
<section data-page="security" hidden><div id="security-view"></div></section>
<section data-page="preferences" hidden><div id="preferences-view"></div></section>
<section data-page="advanced" hidden><div id="advanced-view"></div></section>
</div></section>
<dialog id="import-dialog" aria-labelledby="import-title"><div class="dialog-head"><h2 id="import-title">导入内容</h2><button id="close-import" class="secondary" aria-label="关闭导入">关闭</button></div><div data-operation hidden><p role="status" aria-live="polite"></p><button type="button" data-cancel-read class="secondary" hidden aria-label="取消本次读取 / 检查">取消</button></div><div id="import-view"></div></dialog>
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
  overview,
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
let eventForm, activeEditor;
let readController,
  nextRoute,
  statusTimer,
  statusVisible = false;
let sessionExpired = false;
let consoleRevision = '',
  snapshotSections,
  pendingSnapshot,
  polling = false,
  deferredRevision = '',
  sourceDigest,
  publicationDigest,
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
  overview = snapshot.overview;
  if (overview) {
    doc = undefined;
    content = '';
    resolved = {};
    catalog = {};
    previews.clear();
    etag = response.headers.get('etag');
    dirtyForms.clear();
    markPending(false);
  } else {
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
  }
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
      '/api/console-state?revision=' +
        encodeURIComponent(consoleRevision) +
        '&view=changes' +
        (baselineNeeded ? '&baseline=1' : ''),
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
      sourceDigest &&
      sourceDigest === data.sourceDigest &&
      publicationDigest &&
      publicationDigest === data.publicationDigest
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
  const next = await api(
    '/api/console-state?view=' + (overview ? 'overview' : editorView()),
    {},
    true,
  );
  if (
    next.data.updating ||
    next.data.revision !== pendingSnapshot.data.revision
  )
    throw new Error('配置再次变化，请等待最新变更提示后重试。');
  if (overview) {
    installSnapshot(next.data, next.response);
    if (!overview || !listRoute()) render();
    else {
      navigation('subscriptions');
      subscriptionsPage(true);
    }
    notify('已更新变动内容，未变化的订阅保持原位。');
    return;
  }
  const changed = changedSections(pendingSnapshot.data);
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
  const { data, response } = next;
  installSnapshot(data, response);
  const [page, id, section] = location.hash.slice(1).split('/');
  navigation(page, id);
  if (
    ['nodes', 'sources'].includes(page) &&
    changed.includes('nodes') &&
    editors?.refreshNodes
  ) {
    editors.refreshNodes();
  } else if (
    ['subscriptions', 'publish', 'versions', ''].includes(page) &&
    !id &&
    changed.includes('subscriptions')
  )
    subscriptionsPage(true);
  else if (page === 'subscriptions' && id) {
    const profile = doc.profiles.find((item) => item.id === id);
    if (
      ['rules', 'settings', 'policies'].includes(section)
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
  const show = () => {
    statusTimer = undefined;
    statusVisible = !!message;
    document.querySelectorAll('[data-operation]').forEach((bar) => {
      bar.hidden =
        !message || !!bar.closest('dialog') !== q('#import-dialog').open;
      bar.querySelector('p').textContent = message;
      const cancel = bar.querySelector('[data-cancel-read]');
      cancel.hidden = !cancellable;
      cancel.disabled = false;
    });
  };
  clearTimeout(statusTimer);
  if (!message || statusVisible) show();
  else statusTimer = setTimeout(show, 320);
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
      if (event.target.closest?.('.sw-editor')) return;
      const form = event.target.closest?.('form');
      if (form) {
        dirtyForms.add(form);
        markPending(true);
      }
    },
    { capture: true },
  );
const titles = {
  nodes: '节点库',
  policies: '策略组',
  rules: '分流规则',
  settings: '客户端设置',
  subscriptions: '全部订阅',
  operations: '任务与备份',
  security: '访问与密钥',
  preferences: '设置',
  advanced: '高级配置',
};
function notify(message, error = false) {
  const box =
    error && q('#import-dialog').open
      ? q('#import-feedback')
      : q('#notification');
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
function actionRow(host) {
  const row = el('div', undefined, 'mini-actions');
  host.append(row);
  return row;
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
      options.method === 'POST'
        ? '正在检查配置…'
        : path.includes('view=group')
          ? '正在读取规则组…'
          : '正在加载配置…',
      true,
    );
  } else if (busy && options.method && options.method !== 'GET') {
    operationStatus(
      path === '/api/auth/login'
        ? '正在验证登录密钥…'
        : path === '/api/auth/logout'
          ? '正在退出登录…'
          : path === '/api/confirm'
            ? '正在发布订阅…'
            : '正在提交更改…',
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
    controller?.signal.throwIfAborted();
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
      operationStatus('');
    }
  }
}
async function run(work) {
  if (busy) return;
  busy = true;
  const editing = activeEditor?.root;
  if (editing) editing.inert = true;
  operationStatus('正在读取数据…');
  const controls = [
    ...document.querySelectorAll('button,input,select,textarea'),
  ].filter(
    (node) => !node.disabled && !node.matches('[data-cancel-read],#nav-toggle'),
  );
  controls.forEach((node) => (node.disabled = true));
  try {
    await work();
  } catch (error) {
    if (!nextRoute)
      notify(
        error.name === 'AbortError'
          ? '已取消本次读取或检查。已保存配置和在线订阅不变，可以修改输入后重试。'
          : error.message,
        true,
      );
  } finally {
    busy = false;
    if (editing) editing.inert = false;
    operationStatus('');
    eventForm = undefined;
    controls.forEach((node) => {
      if (node.isConnected) node.disabled = false;
    });
    activeEditor?.refresh?.();
    if (nextRoute) {
      const target = nextRoute;
      nextRoute = undefined;
      if (location.href !== target) location.href = target;
      else dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }
}
function apply(data, response) {
  pendingSnapshot = undefined;
  q('#remote-changes').hidden = true;
  q('#review-changes').hidden = true;
  if (data.documentJson) doc = JSON.parse(data.documentJson);
  if (data.resolvedJson) resolved = JSON.parse(data.resolvedJson);
  resolutionErrors = data.resolutionErrors ?? [];
  if (data.compact || data.content !== undefined) content = data.content;
  baselineNeeded = true;
  etag = response.headers.get('etag') ?? etag;
  if (data.catalog && data.catalogSourceId)
    catalog[data.catalogSourceId] = data.catalog;
  dirtyForms.clear();
  markPending(false);
  previews.clear();
}
async function statuses() {
  if (overview) {
    const snapshot = await api('/api/console-state?view=overview&fresh=1');
    if (
      snapshot.data.updating ||
      snapshot.response.headers.get('etag') !== etag
    )
      throw new Error('配置已变化，请刷新后核对。');
    installSnapshot(snapshot.data, snapshot.response);
    return;
  }
  const [sources, online] = await Promise.all([
    api('/api/sources/status'),
    api('/api/publications'),
  ]);
  sourceDigest = sources.response.headers.get('x-state-digest');
  publicationDigest = online.response.headers.get('x-state-digest');
  sourceStatus = sources.data.sources;
  nodeConflicts = sources.data.nodeConflicts ?? [];
  publications = online.data.publications;
  const next = {};
  for (const source of sourceStatus)
    if (source.nodes !== null) next[source.id] = source.nodes;
  catalog = next;
  baselineNeeded = true;
}
function listRoute() {
  return [
    '',
    '#',
    '#subscriptions',
    '#overview',
    '#versions',
    '#publish',
  ].includes(location.hash);
}
// Summary routes never mount project editors or submit a partial document.
function summaryRoute() {
  if (listRoute()) return true;
  const [page, id, section] = location.hash.slice(1).split('/');
  return (
    ['subscriptions', 'publish', 'versions'].includes(page) &&
    !!id &&
    (!section || section === 'links' || section === 'history')
  );
}
function editorView() {
  return location.hash.split('/')[0] === '#advanced' ? 'advanced' : 'editor';
}
async function ensureFull(forWrite) {
  if (!overview && !(editorView() === 'advanced' && content === undefined))
    return;
  const { data, response } = await api(
    '/api/console-state?view=' + editorView(),
    {},
    true,
  );
  if (
    forWrite &&
    (data.revision !== consoleRevision || response.headers.get('etag') !== etag)
  )
    throw new Error('订阅已发生变化，请先刷新并核对后再保存。');
  installSnapshot(data, response);
  activeProfile = doc.commonProfileId ?? doc.defaultProfile;
}
async function load(fresh = false) {
  const result = await api(
    '/api/console-state?' +
      new URLSearchParams({
        view: summaryRoute() && (!doc || fresh) ? 'overview' : editorView(),
        ...(fresh ? { fresh: '1' } : {}),
      }),
    {},
    true,
  );
  if (
    loaded &&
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
      headers: { 'if-match': etag, 'x-console-view': 'inspect' },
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
  if (overview || !doc) throw new Error('完整配置尚未加载，请刷新后重试。');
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
    headers: { 'if-match': etag, 'x-console-view': 'editor' },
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
  render();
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
function panelAction(host, title, draw, toolbar = host) {
  const open = el('button', title, 'secondary panel-trigger');
  open.type = 'button';
  const panel = el('div', undefined, 'inline-panel');
  panel.hidden = true;
  open.setAttribute('aria-expanded', 'false');
  let ready = false;
  const close = () => {
    panel.hidden = true;
    open.setAttribute('aria-expanded', 'false');
    open.focus();
  };
  open.onclick = async () => {
    if (!panel.hidden) {
      close();
      return;
    }
    panel.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    if (ready) return;
    ready = true;
    try {
      await draw(panel);
      for (const cancel of panel.querySelectorAll(
        '.form-actions button.secondary',
      ))
        cancel.addEventListener('click', close);
    } catch (e) {
      ready = false;
      panel.replaceChildren();
      close();
      notify(e.message, true);
    }
  };
  toolbar.append(open);
  host.append(panel);
  return panel;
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
    sourceCard,
    defaultLocal,
    hasDirtyForm: (host) => [...dirtyForms].some((f) => host.contains(f)),
    resolve: resolution,
    getEditorSection: () => editorSection,
    getResult: () => ({}),
    hasAdvancedPending: () => false,
    api: async (path, options) =>
      path === '/api/workspace/transform'
        ? api(path, { ...options, headers: { 'if-match': etag } }, true)
        : api(path, options),
    openRules,
    openOrder: async (host, groups, independent) => {
      editorStyle();
      const { orderDialog } = await import('/rules.js');
      if (!host.isConnected) return;
      orderDialog(host, groups, independent, (ids) =>
        run(() => command('order-rule-groups', { ids })),
      );
    },
    loadRules: async (group) => {
      const { data, response } = await api(
        '/api/console-state?view=group&group=' + encodeURIComponent(group.id),
        { headers: { 'if-match': etag } },
        true,
      );
      if (
        response.headers.get('etag') !== etag ||
        !doc.trafficRuleGroups.includes(group)
      )
        throw new Error('配置已变化，请刷新。');
      group.rules = data.rows.map(
        ([id, matcher, value, targetGroupId, targetBuiltIn, noResolve]) => ({
          id,
          matcher,
          value,
          targetGroupId,
          targetBuiltIn,
          noResolve,
        }),
      );
    },
    run,
    command,
    inspect,
    notify,
    setCatalog: (id, nodes) => (catalog[id] = nodes),
    markPending,
  });
}
const iconPaths = {
  sources: 'M6 18a4 4 0 0 1-1-8 7 7 0 0 1 13 0 4 4 0 1 1 0 8Z',
  settings: 'M3 3h18v14H3zM3 13h18M12 17v4M7 21h10',
  key: 'M14 13a6 6 0 1 0-3-3l-8 8v4h4v-3h3v-3zM17 7h.2',
  tasks: 'M4 3h16v18H4zM7 8h10M7 12h7M7 16h4',
  code: 'M9 3H6v7l-3 2 3 2v7h3M15 3h3v7l3 2-3 2v7h-3',
  logout: 'M10 3H4v18h6M9 12h12M16 7l5 5-5 5',
  format: 'M5 2h9l5 5v15H5zM14 2v6h5M8 13h8M8 17h6',
  refresh: 'M4 4v6h6M20 20v-6h-6M4 10a8 8 0 0 1 15-2M20 14a8 8 0 0 1-15 2',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  nodes: 'M3 3h18v7H3z M3 14h18v7H3z M7 6.5h.1 M7 17.5h.1 M15 6.5h2 M15 17.5h2',
  groups: 'M12 3 2 8l10 5 10-5-10-5 M2 12l10 5 10-5 M2 16l10 5 10-5',
  rules:
    'M4 5h11m-4-3 4 3-4 3 M20 19H9m4 3-4-3 4-3 M9 12h6 M5 12h.01 M19 12h.01',
  time: 'M3 12a9 9 0 1 0 2-5.6L3 9 M3 4v5h5 M12 7v5l3 2',
  publish: 'M12 15V3m-5 5 5-5 5 5 M4 14v6h16v-6',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  arrow: 'M9 5l7 7-7 7',
  back: 'M19 12H4m6-6-6 6 6 6',
  edit: 'M15 5l4 4 M4 20l4-1L21 6l-3-3L5 16z',
  matrix: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  link: 'M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-2',
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', iconPaths[name]);
  svg.append(path);
  return svg;
}
document
  .querySelectorAll('[data-icon]')
  .forEach((node) => node.prepend(icon(node.dataset.icon)));
function outputProfiles() {
  return overview ?? doc.profiles.filter((item) => !item.common);
}
function navigation(page, id) {
  const profiles = outputProfiles();
  q('#new-output').hidden = !overview && !resolved[doc?.commonProfileId];
  q('#output-count').textContent = String(profiles.length);
  const list = q('#output-navigation');
  list.replaceChildren();
  for (const profile of profiles) {
    const link = el('a');
    link.href = '#subscriptions/' + profile.id;
    link.append(icon('user'), el('span', profile.name));
    list.append(link);
  }
  if (page === 'sources') page = 'nodes';
  const hash =
    '#' +
    page +
    (page === 'subscriptions' && profiles.some((p) => p.id === id)
      ? '/' + id
      : '');
  document.querySelectorAll('nav a').forEach((node) => {
    if (node.hash === hash) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  });
}
function render() {
  if (!doc && !overview) return;
  disposeEditor();
  if (routeHash !== location.hash) q('#notification').hidden = true;
  q('#workspace aside').classList.remove('menu-open');
  q('#nav-toggle').setAttribute('aria-expanded', 'false');
  routeHash = location.hash;
  let [page, id, section] = location.hash.slice(1).split('/');
  if (page === 'sources') page = 'nodes';
  if (['versions', 'publish'].includes(page)) page = 'subscriptions';
  if (page === 'overview' || !titles[page]) page = 'subscriptions';
  const broken =
    doc?.commonProfileId &&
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
  navigation(page, id);
  q('#page-title').textContent = titles[page];
  document.title = titles[page] + ' · clash订阅管理';
  if (overview && !overview.some((item) => item.id === id)) {
    q('#scope').hidden = true;
    q('#open-import').hidden = false;
    q('[data-page="subscriptions"]').hidden = false;
    subscriptionsPage();
    return;
  }
  activeProfile = overview
    ? undefined
    : (doc.commonProfileId ?? doc.defaultProfile);
  editorSection = '';
  q('#scope').textContent = [
    'operations',
    'security',
    'advanced',
    'preferences',
  ].includes(page)
    ? '系统管理'
    : page === 'subscriptions'
      ? '我的订阅'
      : '共享配置';
  q('#scope').hidden = false;
  q('#open-import').hidden =
    overview ||
    !resolved[doc.commonProfileId] ||
    !['subscriptions', 'nodes', 'policies', 'rules', 'settings'].includes(page);
  if (!overview && !doc.commonProfileId) {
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
    const profile = outputProfiles().find((item) => item.id === id);
    if (profile) {
      activeProfile = id;
      if (section)
        q('#scope').textContent = '仅对订阅「' + profile.name + '」生效';
      else {
        const home = el('a', '我的订阅');
        home.href = '#subscriptions';
        q('#scope').replaceChildren(home);
      }
      q('#scope').hidden = false;
      q('#page-title').textContent = profile.name;
      q('#open-import').hidden = true;
      if (overview) {
        q('[data-page="subscriptions"]').hidden = false;
        subscriptionDetail(profile, section);
        return;
      }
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
        if (section === 'rules') back.append(auditButton());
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
    if (page === 'rules') {
      const actions = el('div', undefined, 'flow-back');
      actions.append(auditButton());
      q('#rules-view').prepend(actions);
    }
  } else if (page === 'subscriptions')
    activeProfile !== doc.commonProfileId
      ? subscriptionDetail(current(), section)
      : subscriptionsPage();
  else if (page === 'operations') operationsPage();
  else if (page === 'security')
    securityPage().catch((error) => notify(error.message, true));
  else if (page === 'advanced') advancedPage();
  else if (page === 'preferences') preferencesPage();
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
function defaultLocal() {
  return (
    doc.sources.find((s) => s.type === 'inline' && s.managed === 'personal') ??
    doc.sources.find((s) => s.type === 'inline')
  );
}
function sourceTile(source, index, ordered, drawSettings, drawQuota, addNode) {
  const card = el('section', undefined, 'source-tile');
  const top = el('div', undefined, 'source-top');
  const badge = el('span', undefined, 'source-symbol');
  badge.append(
    icon(
      source.type === 'url'
        ? 'sources'
        : source.type === 'file'
          ? 'format'
          : 'nodes',
    ),
  );
  const text = el('div', undefined, 'source-title');
  text.append(
    el('h3', source.name),
    el(
      'small',
      source.type === 'url'
        ? source.metered
          ? '外部订阅 · 计费'
          : '外部订阅'
        : source.type === 'file'
          ? '本地文件'
          : defaultLocal()?.id === source.id
            ? '本地维护 · 默认分组'
            : '本地维护',
    ),
  );
  const handle = el('span', '⋮⋮', 'source-grip');
  handle.dataset.dragSource = '';
  top.append(
    handle,
    badge,
    text,
    el('span', String(index + 1).padStart(2, '0'), 'source-rank'),
  );
  const runtime = el('div', undefined, 'source-stats');
  runtime.dataset.sourceRuntime = source.id;
  const actions = el('div', undefined, 'mini-actions source-actions');
  const panels = el('div');
  const load = button('读取最新节点', async () => {
    if (!canLeave()) return;
    const data = await inspect('inspect-node-source', { sourceId: source.id });
    catalog[source.id] = data.nodes;
    await statuses();
    render();
    notify('已读取来源，在线订阅未改变。');
  });
  load.prepend(icon('refresh'));
  if (source.type !== 'inline') actions.append(load);
  else actions.append(addNode(card, source));
  panelAction(panels, '来源设置', drawSettings, actions);
  if (source.type === 'url')
    panelAction(panels, '额度保护', drawQuota, actions);
  if (ordered.length > 1) {
    const moves = el('div', undefined, 'move-source');
    for (const [label, delta] of [
      ['上移', -1],
      ['下移', 1],
    ]) {
      const b = button(label, () => {
        const ids = ordered.map((s) => s.id),
          to = index + delta;
        if (to < 0 || to >= ids.length) return;
        [ids[index], ids[to]] = [ids[to], ids[index]];
        return command('source-order', { ids });
      });
      b.disabled = index + delta < 0 || index + delta >= ordered.length;
      b.title = label + '来源优先级';
      moves.append(b);
    }
    actions.append(moves);
  }
  card.append(top, runtime, actions, panels);
  drawSourceRuntime(runtime, source.id);
  return card;
}
function sourceCard(source, index, ordered, addNode) {
  const card = sourceTile(
    source,
    index,
    ordered,
    (panel) => {
      const name = field('来源名称', source.name),
        prefix = field('节点名称前缀', source.namePrefix ?? ''),
        fields = [name, prefix];
      let address, metered, conflictPolicy;
      if (source.type === 'url') {
        address = field('订阅 URL（含密钥，请勿公开）', source.url, 'password');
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
      if (defaultLocal()?.id === source.id) {
        panel.append(
          el('p', '默认本地分组可以改名、清空节点，不能删除。', 'hint'),
        );
        return;
      }
      const actions = actionRow(panel);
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
    },
    (guardPanel) => {
      const guard = source.quotaGuard ?? {},
        enabled = check('启用额度保护', !!source.quotaGuard),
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
        '保存额度保护',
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
                      Math.round(Number(remaining.control.value) * 1024 ** 3),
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
    addNode,
  );
  card.dataset.sourceCard = source.id;
  card.dataset.liveKey = 'source:' + source.id;
  card._liveVersion = JSON.stringify([
    source,
    defaultLocal()?.id,
    card.textContent,
    ordered.map((source) => source.id),
  ]);
  const handle = card.querySelector('[data-drag-source]');
  if (ordered.length === 1) {
    handle.remove();
    return card;
  }
  handle.draggable = true;
  handle.title = '拖动排序来源优先级，也可使用上移 / 下移';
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
  return card;
}
function drawSourceRuntime(panel, sourceId) {
  panel.replaceChildren();
  const status = sourceStatus.find((item) => item.id === sourceId);
  const source = doc.sources.find((item) => item.id === sourceId);
  if (!source) return;
  const nodes = catalog[sourceId];
  const ignored = nodeConflicts.filter(
    (item) => item.sourceId === sourceId,
  ).length;
  const counts = el('div', undefined, 'source-metrics');
  function metric(title, value) {
    const item = el('div');
    item.append(el('small', title), el('strong', String(value)));
    counts.append(item);
  }
  metric('原始节点', nodes?.length ?? '待获取');
  metric('重复忽略', nodes ? ignored : '—');
  metric('已停用', source.disabledNodeIds?.length ?? 0);
  panel.append(counts);
  if (status?.error) panel.append(el('p', status.error, 'notice warning'));
  else if (!nodes)
    panel.append(el('p', '暂无节点快照，请读取来源。', 'notice warning'));
  if (status?.usage) {
    const u = status.usage;
    const used =
      u.usedBytes ??
      (u.uploadedBytes !== undefined && u.downloadedBytes !== undefined
        ? Number(u.uploadedBytes) + Number(u.downloadedBytes)
        : undefined);
    const bytes = (n) =>
      n === undefined ? '未知' : (Number(n) / 1073741824).toFixed(2) + ' GiB';
    const usage = el('div', undefined, 'source-usage');
    usage.append(
      el('span', '流量用量'),
      el('strong', bytes(used) + ' / ' + bytes(u.totalBytes)),
    );
    if (used !== undefined && Number(u.totalBytes) > 0) {
      const progress = el('progress');
      progress.setAttribute('aria-label', '已用流量');
      progress.max = Number(u.totalBytes);
      progress.value = Number(used);
      usage.append(progress);
    }
    panel.append(usage);
    if (used !== undefined && Number(u.totalBytes) > 0)
      panel.append(
        el(
          'small',
          '剩余 ' + bytes(Math.max(0, Number(u.totalBytes) - Number(used))),
        ),
      );
    if (u.expiresAt)
      panel.append(
        el('small', '到期时间 ' + new Date(u.expiresAt).toLocaleString()),
      );
  } else if (source.metered) panel.append(el('small', '上游尚未提供流量数据'));
  if (source.type === 'url')
    panel.append(
      el(
        'small',
        status?.fetchedAt
          ? '最近同步 ' + new Date(status.fetchedAt).toLocaleString()
          : '尚未成功同步',
      ),
    );
}
function openImport() {
  if (!canLeave()) return;
  render();
  markPending(false);
  const host = q('#import-view');
  const feedback = el('p', undefined, 'notice');
  feedback.id = 'import-feedback';
  feedback.setAttribute('role', 'alert');
  feedback.hidden = true;
  host.replaceChildren(feedback);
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
      feedback.hidden = true;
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
    prefix.wrap.hidden = metered.wrap.hidden = base;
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
    host
      .querySelector('.list-summary')
      .replaceWith(fresh.querySelector('.list-summary'));
    reconcileRows(host.querySelector('[data-subscription-cards]'), [
      ...fresh.querySelector('[data-subscription-cards]').children,
    ]);
    return;
  }
  host.replaceChildren();
  const box = el('div', undefined, 'subscription-list');
  host.append(box);
  const toolbar = el('div', undefined, 'list-toolbar');
  const info = el('div', undefined, 'list-summary');
  const profilesNow = outputProfiles();
  const onlineCount = profilesNow.filter((p) =>
    overview ? p.live : online(p)?.activeReleaseId,
  ).length;
  info.append(
    el('strong', profilesNow.length + ' 份订阅'),
    el('small', onlineCount + ' 份在线'),
  );
  toolbar.append(info);
  box.append(toolbar);
  const create = article(
    box,
    '新建订阅',
    '默认包含当前节点，创建后可调整节点范围、分流和输出格式。',
  );
  create.hidden = true;
  const name = field(
    '新订阅名称',
    '订阅 ' + String(outputProfiles().length + 1),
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
  toolbar.querySelector('button').id = 'create-output';
  const createForm = form(create, [name], '创建订阅', async () => {
    await ensureFull(true);
    const nodes = allNodes().filter((node) =>
      resolution(doc.commonProfileId).sourceIds.includes(node.sourceId),
    );
    return command('create-subscription', {
      name: name.control.value,
      nodeIds: nodes.map((node) => node.id),
      sourceIds: [...new Set(nodes.map((node) => node.sourceId))],
    });
  });
  const profiles = outputProfiles();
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
      live = overview ? profile.live : !!online(profile)?.activeReleaseId,
      count = overview
        ? profile.count
        : allNodes().filter((node) => included(profile, node)).length;
    card.append(
      el('h3', profile.name),
      el(
        'p',
        count +
          ' 个节点 · ' +
          (overview
            ? profile.selection
            : profile.nodeSelection?.followSourceIds?.length
              ? profile.nodeSelection.nodeIds?.length
                ? '固定 + 跟随来源'
                : '跟随来源'
              : profile.nodeSelection?.nodeIds
                ? '固定选择'
                : '动态范围') +
          ' · ' +
          (overview
            ? profile.routing
            : profile.routingPlanId
              ? '单独路由'
              : profile.trafficRuleGroupIds?.operation === 'prepend'
                ? '通用路由 + 本订阅例外'
                : '通用路由'),
        'hint',
      ),
      el(
        'p',
        live ? '在线' : '未分发',
        live ? 'status-line is-live' : 'status-line',
      ),
    );
    card.querySelector('h3').prepend(icon('groups'));
    if (!overview && !resolved[profile.id])
      card.append(
        el(
          'p',
          '编辑配置存在依赖错误，请打开后修复。此处的节点数不是线上节点数，已有在线内容不变。',
          'notice warning',
        ),
      );
    const actions = actionRow(card);
    actions.append(
      button(
        '打开订阅',
        () => {
          location.hash = 'subscriptions/' + profile.id;
        },
        true,
      ),
      ...(live ? [button('复制已有链接', () => copyExisting(profile))] : []),
      duplicateButton(profile),
    );
    card.dataset.liveKey = profile.id;
    // Include captured profile data so reused actions cannot target stale publication
    // bindings. Ignore transient disabled/focus DOM attributes.
    card._liveVersion = JSON.stringify([profile, card.textContent]);
    cards.append(card);
  }
}
function duplicateButton(profile) {
  return button('复制为另一个订阅', async () => {
    const next = prompt('新订阅名称', profile.name + ' 副本');
    if (!next) return;
    if (overview && !canLeave()) return;
    await ensureFull(true);
    return command('create-subscription', {
      name: next,
      copyFrom: profile.id,
      scope: 'common',
      profileId: doc.commonProfileId,
    });
  });
}
function subscriptionDetail(profile, section) {
  const host = q('#subscriptions-view');
  host.replaceChildren();
  const formats = (profile.outputs ?? doc.outputs)
    .map((id) => (id === 'mihomo' ? 'Mihomo' : 'URI'))
    .join(' / ');
  const live = overview ? profile.live : !!online(profile)?.activeReleaseId;
  const rows = [
    ['range', '节点范围', '固定选择、跟随来源、排除个别节点', 'nodes'],
    ['names', '名称与排序', '仅在本订阅改名、调整发布顺序', 'edit'],
    [
      'policies',
      '策略组',
      profile.customPolicies ||
      profile.policyGroupOverrides?.length ||
      profile.additionalPolicyGroupIds?.length ||
      profile.excludedPolicyGroupIds?.length
        ? '有本订阅策略差异（调整、增加或排除）'
        : '继承共享策略，可单独覆盖或新增',
      'groups',
    ],
    [
      'routing',
      '分流规则',
      profile.routingPlanId || profile.routing === '单独路由'
        ? '单独设置整套路由'
        : profile.routing === '通用路由 + 本订阅例外' ||
            profile.trafficRuleGroupIds?.operation === 'prepend'
          ? '通用路由 + 本订阅例外'
          : '继承共享规则，可添加例外或独立路由',
      'rules',
    ],
    [
      'settings',
      '客户端设置',
      profile.settingsMode === 'override' ||
      Object.keys(profile.settings ?? {}).length
        ? '有单独覆盖字段'
        : profile.settingsMode === 'remove' ||
            profile.removeSettings?.some((key) =>
              Object.hasOwn(resolved[doc.commonProfileId].settings, key),
            )
          ? '使用通用值，并移除部分客户端字段'
          : '继承共享设置，可覆盖端口、DNS、TUN',
      'settings',
    ],
    ['formats', '输出格式', formats, 'format'],
    [
      'automatic',
      '自动更新',
      '本地修改' +
        (profile.followNodeEdits ? '已开启' : '已关闭') +
        ' · 外部刷新' +
        (profile.autoRefresh ? '已开启' : '已关闭'),
      'refresh',
    ],
    ['links', '订阅链接', '复制、创建独立链接、到期与撤销', 'link'],
    ['history', '发布记录', '查看在线版本、回退历史版本', 'time'],
    ['manage', '订阅管理', '重命名、复制为新订阅、停发与删除', 'more'],
  ];
  const selected = rows.find(([key]) => key === section);
  const go = (key) => '#subscriptions/' + profile.id + '/' + key;
  if (selected) {
    q('#page-title').textContent = profile.name + ' · ' + selected[1];
    const back = el('div', undefined, 'flow-back');
    back.append(button('← 返回订阅详情', () => backToOutput(profile.id)));
    host.append(back);
    const panel = article(host, selected[1], selected[2]);
    if (section === 'range') selectionForm(panel, profile);
    if (section === 'names') {
      const root = el('div', undefined, 'sw-editor');
      panel.append(root);
      const view = subscriptionNameViews.get(profile.id) ?? {};
      subscriptionNameViews.set(profile.id, view);
      const ctx = editorContext(root);
      root.textContent = '正在加载节点列表…';
      editorStyle();
      import('/names.js')
        .then(({ mountNames }) => {
          if (ctx !== activeEditor) return;
          root.replaceChildren();
          const nodes = allNodes();
          const includedIds = new Set(
            nodes.filter((n) => included(profile, n)).map((n) => n.id),
          );
          const sources = new Map(doc.sources.map((s) => [s.id, s.name]));
          mountNames(ctx, profile, nodes, includedIds, sources, view);
        })
        .catch(() => {
          if (ctx === activeEditor)
            root.textContent = '节点编辑器加载失败，请刷新后重试。';
        });
    }
    if (section === 'routing') routeDifferences(panel, profile);
    if (section === 'formats') {
      const formatSet = new Set(profile.outputs ?? doc.outputs),
        mihomo = check('输出 Mihomo 配置', formatSet.has('mihomo')),
        uri = check('输出 URI 节点列表', formatSet.has('uri'));
      form(panel, [mihomo, uri], '保存输出格式', () =>
        command('save-subscription', {
          section,
          outputs: [
            ...(mihomo.control.checked ? ['mihomo'] : []),
            ...(uri.control.checked ? ['uri'] : []),
          ],
        }),
      );
    }
    if (section === 'automatic') {
      const followEdits = check(
          '自动发布已选本地节点的修改',
          profile.followNodeEdits === true,
        ),
        auto = check(
          '按上次确认的配置自动刷新外部内容',
          profile.autoRefresh ?? !doc.commonProfileId,
        );
      form(
        panel,
        [
          followEdits,
          el(
            'p',
            '确认发布后，修改已选本地节点的连接参数、名称或标签时会更新原链接。新增、删除和停用仍需手动确认。',
            'hint',
          ),
          auto,
          el(
            'p',
            '外部内容按上次确认的配置更新，未发布的修改不会随之上线。',
            'hint',
          ),
        ],
        '保存自动更新',
        () =>
          command('save-subscription', {
            section,
            autoRefresh: auto.control.checked,
            followNodeEdits: followEdits.control.checked,
          }),
      );
    }
    if (section === 'links' || section === 'history') {
      const body = el('div', '正在读取…');
      panel.append(body);
      (section === 'links' ? linksPage : historyPage)(body, profile).catch(
        (error) => {
          body.textContent = error.message;
          body.className = 'notice warning';
        },
      );
    }
    if (section === 'manage') {
      const name = field('订阅名称', profile.name);
      form(panel, [name], '保存订阅名称', () =>
        command('save-subscription', {
          section: 'name',
          name: name.control.value,
        }),
      );
      actionRow(panel).append(duplicateButton(profile));
      panel.append(
        el('p', '停发不删除配置；撤销链接无法收回客户端已保存的节点。', 'hint'),
      );
      actionRow(panel).append(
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
    }
    return;
  }
  const hero = el('div', undefined, 'desk-title'),
    heading = el('div');
  const title = el('h2', profile.name);
  title.append(
    el('small', live ? '在线' : '未分发', live ? 'online' : 'offline'),
  );
  heading.append(
    title,
    el(
      'p',
      formats +
        ' · ' +
        (overview
          ? profile.count
          : allNodes().filter((node) => included(profile, node)).length) +
        ' 个候选节点 · ' +
        (overview ? profile.groupCount : routedGroupCount(profile)) +
        ' 个策略组',
      'hint',
    ),
  );
  const actions = el('div', undefined, 'desk-tools');
  const links = el('a', '订阅链接');
  links.href = go('links');
  links.prepend(icon('link'));
  const target = select(
    '预览格式',
    (profile.outputs ?? doc.outputs).map((id) => [
      id,
      id === 'mihomo' ? 'Mihomo / Clash Meta' : 'URI 节点链接',
    ]),
  );
  const previewHost = el('div'),
    currentLink = el('div');
  currentLink.id = 'subscription-current-link';
  const preview = button(
    '检查并预览',
    async () => {
      await previewSubscription(profile, target.control.value, previewHost);
      previewHost.scrollIntoView({ block: 'nearest' });
    },
    true,
  );
  preview.prepend(icon('publish'));
  target.control.onchange = () => {
    previews.delete(profile.id);
    previewHost.replaceChildren();
  };
  actions.append(links);
  if (target.control.options.length > 1) actions.append(target.wrap);
  actions.append(preview);
  hero.append(heading, actions);
  const scope = el(
    'p',
    '这里的调整只影响「' +
      profile.name +
      '」，共享配置保持不变。保存后需确认发布才会更新订阅。',
    'scope-note',
  );
  scope.prepend(icon('lock'));
  const grid = el('div', undefined, 'desk-grid');
  for (const [title, items] of [
    ['配置内容', rows.slice(0, 5)],
    ['分发与管理', rows.slice(5)],
  ]) {
    const group = el('div'),
      list = el('div', undefined, 'desk-list');
    group.append(el('h3', title), list);
    for (const [key, label, summary, symbol] of items) {
      const link = el('a'),
        text = el('span');
      link.href = go(key);
      link.setAttribute('aria-label', label);
      text.append(el('strong', label), el('small', summary));
      link.append(icon(symbol), text, icon('arrow'));
      list.append(link);
    }
    grid.append(group);
  }
  host.append(
    hero,
    scope,
    currentLink,
    previewHost,
    grid,
    button('← 返回订阅列表', () => {
      location.hash = 'subscriptions';
    }),
  );
}
function routedGroupCount(profile) {
  return resolved[profile.id]?.policyGroupIds.length ?? 0;
}

function editorStyle() {
  if (document.querySelector('link[href="/editors.css"]')) return;
  const style = el('link');
  style.rel = 'stylesheet';
  style.href = '/editors.css';
  document.head.append(style);
}
function disposeEditor() {
  if (!activeEditor) return;
  const old = activeEditor;
  activeEditor = undefined;
  dirtyForms.delete(old.root);
  old.destroy?.();
  old.root.remove();
}
function editorContext(root) {
  const ctx = {
    root,
    notify,
    active: () => activeEditor === ctx,
    dirty(value) {
      if (activeEditor !== ctx) return;
      if (value) dirtyForms.add(root);
      else dirtyForms.delete(root);
      markPending(value);
    },
    save(action, options) {
      if (activeEditor !== ctx) return;
      return run(async () => {
        eventForm = root;
        try {
          await command(action, options);
        } catch (e) {
          if (activeEditor === ctx) ctx.error?.(e.message);
          throw e;
        }
      });
    },
  };
  activeEditor = ctx;
  return ctx;
}
function checkRouting(draft = {}, locate) {
  const start = activeProfile,
    currentEditor = activeEditor;
  return run(async () => {
    editorStyle();
    const { showRouteAudit } = await import('/rules.js');
    const { data, response } = await api(
      '/api/composition',
      {
        method: 'POST',
        headers: { 'if-match': etag },
        body: JSON.stringify({
          action: 'audit-routing',
          profileId: start,
          ...draft,
        }),
      },
      true,
    );
    if (start !== activeProfile || currentEditor !== activeEditor || nextRoute)
      return;
    if (response.headers.get('etag') !== etag)
      throw new Error('配置有变化，请刷新后重新检查。');
    showRouteAudit(data, locate);
  });
}
function auditButton() {
  const b = el('button', '检查整条路由', 'secondary');
  b.type = 'button';
  b.onclick = () => checkRouting();
  return b;
}
async function openRules(options) {
  const page = q('[data-page]:not([hidden])');
  if (!page || activeEditor) return;
  const pos = window.scrollY;
  editorStyle();
  const { mountRules } = await import('/rules.js');
  if (!page.isConnected || page.hidden || activeEditor) return;
  const root = el('article', undefined, 'sw-editor');
  page.hidden = true;
  page.after(root);
  const ctx = editorContext(root);
  ctx.audit = checkRouting;
  ctx.switchGroup = (group) =>
    run(async () => {
      if (
        dirtyForms.has(root) &&
        !confirm('切换规则组会放弃未保存的修改，确定切换？')
      )
        return;
      if (!group.rules) await options.load(group);
      if (!group.rules || !ctx.active()) return;
      ctx.destroy?.();
      root.replaceChildren();
      mountRules(ctx, { ...options, group });
    });
  ctx.close = () => {
    if (dirtyForms.has(root) && !confirm('放弃这个规则组尚未保存的修改？'))
      return;
    disposeEditor();
    page.hidden = false;
    markPending(false);
    window.scrollTo(0, pos);
  };
  try {
    mountRules(ctx, options);
    window.scrollTo(0, 0);
  } catch (e) {
    disposeEditor();
    page.hidden = false;
    throw e;
  }
}
function selectionForm(host, profile) {
  const r = resolved[profile.id],
    s = r.nodeSelection ?? {},
    all = check(
      '跟随全部来源（包括未来新增来源，可排除节点）',
      !s.sourceIds && !s.nodeIds,
    ),
    fields = [all],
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
  fields.push(
    el(
      'p',
      '固定选择不会授权未来节点。跟随来源会包含后续新增节点，可取消勾选以排除。确认发布后生效。',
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
      section: 'range',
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
  panel.append(el('h3', '本订阅路由差异'), auditButton());
  if (!profile.routingPlanId) {
    panel.append(
      el('p', '例外规则在通用规则之前匹配；通用规则之后仍可更新。', 'hint'),
    );
    for (const id of profile.trafficRuleGroupIds?.operation === 'prepend'
      ? profile.trafficRuleGroupIds.values
      : []) {
      const group = doc.trafficRuleGroups.find((item) => item.id === id);
      if (group) {
        panel.append(el('p', group.name + ' · ' + group.rules.length + ' 条'));
        actionRow(panel).append(
          button('编辑这组例外', () => editException(group)),
          button('移除这组例外', () => command('remove-exception', { id })),
        );
      }
    }
    function editException(group) {
      const targets = resolution(profile.id).policyGroupIds.map((id) => [
        id,
        profile.policyGroupOverrides?.find((p) => p.id === id)?.name ??
          doc.policyGroups.find((p) => p.id === id)?.name ??
          id,
      ]);
      return openRules({ exception: true, group, targets });
    }
    actionRow(panel).append(button('新建例外规则', () => editException()));
  }
  const actions = actionRow(panel);
  if (profile.routingPlanId)
    actions.append(
      button('编辑独立路由', () => {
        location.hash = 'subscriptions/' + profile.id + '/rules';
      }),
    );
  else
    actions.append(
      button('单独设置整套路由', () => {
        if (
          confirm(
            '复制当前完整路由供本订阅独立编辑？此后不接收通用路由变化，在线规则仍按原来源更新。',
          )
        )
          return command('customize-routing');
      }),
    );
  if (
    profile.routingPlanId ||
    profile.trafficRuleGroupIds?.operation === 'prepend'
  )
    actions.append(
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
  panelAction(host, '查看完整配置（包含节点凭据）', (panel) =>
    panel.append(el('pre', output?.content ?? '', 'output-config')),
  );
  actionRow(host).append(
    button('下载本次预览', () => download('clash.yaml', output?.content ?? '')),
    button(
      (overview ? profile.live : online(profile)?.activeReleaseId)
        ? '确认更新订阅'
        : '确认更新并创建链接',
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
      if (!link.path)
        row.append(
          el(
            'p',
            '旧链接仅存验证散列，无法重新显示；它仍按原授权有效。',
            'hint',
          ),
        );
      const actions = actionRow(row);
      if (link.path)
        actions.append(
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
      actions.append(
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
  const id = overview ? profile.publicationId : online(profile)?.id;
  const data = id
    ? (await api('/api/publications?publicationId=' + encodeURIComponent(id)))
        .data
    : undefined;
  const publication = data?.publications.find((item) => item.id === id);
  host.replaceChildren();
  if (!publication || !data.history.length) {
    host.append(el('p', '尚无更新记录。', 'hint'));
    return;
  }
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
      );
      actionRow(secretBox).append(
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
function taskPeriod(seconds) {
  if (seconds === 0) return '仅手动';
  for (const [unit, name] of [
    [86400, '天'],
    [3600, '小时'],
    [60, '分钟'],
    [1, '秒'],
  ]) {
    if (seconds % unit === 0)
      return '每' + (seconds === unit ? '' : ' ' + seconds / unit + ' ') + name;
  }
}
function scheduleForm(panel, data) {
  const fields = [];
  function period(key, label) {
    const current = data.schedule[key];
    const presets = [0, 900, 1800, 3600, 10800, 21600, 43200, 86400, 604800];
    const choice = select(
      label,
      [
        ['default', '跟随部署（' + taskPeriod(data.defaults[key]) + '）'],
        ...presets.map((seconds) => [String(seconds), taskPeriod(seconds)]),
        ['custom', '自定义间隔'],
      ],
      current === null
        ? 'default'
        : presets.includes(current)
          ? String(current)
          : 'custom',
    );
    const custom = field(
      key === 'refresh' ? '刷新间隔（秒）' : '备份间隔（秒）',
      '',
      'number',
    );
    Object.assign(custom.control, { min: '60', max: '604800', step: '1' });
    const toggle = () => {
      custom.wrap.hidden = choice.control.value !== 'custom';
      custom.control.required = !custom.wrap.hidden;
      if (custom.wrap.hidden) custom.control.value = '';
      else if (!custom.control.value)
        custom.control.value =
          current || data.defaults[key] || (key === 'refresh' ? 3600 : 86400);
    };
    choice.control.addEventListener('change', toggle);
    toggle();
    fields.push(choice, custom);
    return () =>
      choice.control.value === 'default'
        ? null
        : Number(
            choice.control.value === 'custom'
              ? custom.control.value
              : choice.control.value,
          );
  }
  const refresh = period('refresh', '订阅刷新周期');
  const backup = period('backup', '备份周期');
  fields.push(
    el(
      'small',
      '自定义范围为 60–604800 秒。保存后按新周期安排下次执行，正在运行的任务会继续完成。',
      'hint',
    ),
  );
  form(panel, fields, '保存周期', async () => {
    await api('/api/tasks/schedule', {
      method: 'PUT',
      body: JSON.stringify({
        refresh: refresh(),
        backup: backup(),
        expected: data.schedule,
      }),
    });
    operationsPage();
    markPending(false);
    notify('定时任务设置已保存。');
  }).classList.add('task-settings');
}
function operationsPage() {
  const host = q('#operations-view');
  host.replaceChildren();
  const tasks = article(
    host,
    '定时任务',
    '刷新只处理已批准自动更新的订阅，不会发布草稿。关闭定时后仍可手动执行。',
  );
  const actions = el('div', undefined, 'mini-actions');
  const checkSchedule = () => {
    if (dirtyForms.has(tasks.querySelector('.task-settings')))
      throw new Error('请先保存或取消周期设置。');
  };
  actions.append(
    button('手动刷新订阅', async () => {
      checkSchedule();
      await api('/api/tasks/refresh', { method: 'POST' });
      await statuses();
      operationsPage();
      notify('已执行刷新。');
    }),
  );
  const summary = el('div', undefined, 'task-summary');
  tasks.append(summary, actions);
  api('/api/tasks')
    .then(({ data }) => {
      if (!summary.isConnected) return;
      for (const [key, label] of [
        ['refresh', '定时订阅刷新'],
        ['backup', '定时备份'],
      ]) {
        const task = data[key],
          card = el('div');
        card.append(
          el('strong', label),
          el(
            'b',
            taskPeriod(task.intervalSeconds),
            task.enabled ? '' : 'manual-only',
          ),
        );
        const trigger = task.lastTrigger === 'scheduled' ? '定时' : '手动';
        if (task.running) card.append(el('small', trigger + '执行中…'));
        else if (task.lastFinishedAt)
          card.append(
            el(
              'small',
              '上次' +
                trigger +
                '执行' +
                (task.outcome === 'success' ? '成功' : '失败') +
                ' · ' +
                new Date(task.lastFinishedAt).toLocaleString(),
              task.outcome === 'failed' ? 'task-error' : '',
            ),
          );
        if (task.nextRunAt)
          card.append(
            el(
              'small',
              '下次定时执行 · ' + new Date(task.nextRunAt).toLocaleString(),
            ),
          );
        summary.append(card);
      }
      panelAction(
        tasks,
        '设置周期',
        (panel) => scheduleForm(panel, data),
        actions,
      );
      panelAction(
        tasks,
        '查看任务记录',
        (panel) => panel.append(el('pre', JSON.stringify(data, null, 2))),
        actions,
      );
    })
    .catch(() => {
      summary.textContent = '任务状态暂不可用，请刷新重试。';
    });
  const usage = article(
    host,
    '收费来源用量',
    '各来源单独统计，流量信息由上游提供。',
  );
  if (!sourceStatus.some((item) => item.metered)) usage.remove();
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
      checkSchedule();
      await api('/api/backups', { method: 'POST' });
      operationsPage();
      notify('已创建加密备份。');
    }),
  );
  const panel = el('div', undefined, 'backup-files');
  backups.append(panel);
  api('/api/backups')
    .then(({ data }) => {
      if (!panel.isConnected) return;
      if (!data.backups?.length)
        panel.append(el('p', '还没有可下载的备份。', 'hint'));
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
        panel.append(a);
      }
    })
    .catch(() => {
      panel.textContent = '无法读取备份列表，请检查权限。';
    });
}
function advancedPage() {
  const host = q('#advanced-view');
  host.replaceChildren();
  if (typeof content !== 'string') {
    host.append(
      el('p', '完整项目尚未加载，请刷新后再编辑。', 'notice warning'),
    );
    return;
  }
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
    panelAction(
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
  actionRow(box).append(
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
    routeHash = location.hash;
    try {
      await load();
    } catch (error) {
      if (!loaded && error.name === 'AbortError' && !listRoute()) {
        history.replaceState(null, '', '#subscriptions');
        await load();
      }
      throw error;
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
q('#main-navigation').addEventListener('click', (event) => {
  if (!event.target.closest('a,button')) return;
  q('#workspace aside').classList.remove('menu-open');
  q('#nav-toggle').setAttribute('aria-expanded', 'false');
});
q('#new-output').onclick = () => {
  if (busy || !canLeave()) return;
  if (location.hash !== '#subscriptions')
    history.pushState(null, '', '#subscriptions');
  render();
  q('#create-output')?.click();
};
q('#reauth').onclick = () => q('#disconnect').click();
q('#disconnect').onclick = () =>
  run(async () => {
    if (!canLeave()) return;
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } finally {
      token = '';
      doc = undefined;
      overview = undefined;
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
q('#open-import').onclick = () =>
  run(async () => {
    if (!canLeave()) return;
    await ensureFull(false);
    openImport();
  });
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
  if (!loaded) {
    if (busy && token)
      history.replaceState(
        null,
        '',
        routeHash || location.pathname + location.search,
      );
    return;
  }
  if (busy && readController && !q('#import-dialog').open) {
    nextRoute = location.href;
    readController.abort();
    return;
  }
  if (busy || !canLeave()) {
    history.replaceState(
      null,
      '',
      routeHash || location.pathname + location.search,
    );
    return;
  }
  markPending(false);
  const navigate = () => {
    render();
    window.scrollTo(0, 0);
  };
  if (
    (overview && !summaryRoute()) ||
    (editorView() === 'advanced' && content === undefined)
  )
    void run(async () => {
      try {
        await ensureFull(false);
        navigate();
      } catch (error) {
        if (!nextRoute)
          history.replaceState(
            null,
            '',
            routeHash || location.pathname + location.search,
          );
        throw error;
      }
    });
  else navigate();
});
addEventListener('beforeunload', (event) => {
  if (pending) {
    event.preventDefault();
    event.returnValue = '';
  }
});
`;
