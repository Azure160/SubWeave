export const WORKSPACE_CSS = `#workspace{display:grid;grid-template-columns:210px minmax(0,1fr);gap:28px}#workspace aside{align-self:start;position:sticky;top:20px;background:white;border:1px solid #e0e6ef;border-radius:12px;padding:20px 14px}.wordmark{font-size:21px;font-weight:800;text-decoration:none;color:#243652;display:block;padding:4px 10px}.wordmark span{display:block;font-size:11px;letter-spacing:1px;font-weight:400;color:#8694a8}nav{display:grid;gap:5px;margin-top:24px}nav a{padding:10px 12px;border-radius:8px;text-decoration:none;color:#617188;font-size:14px;font-weight:600}nav a small{display:block;font-size:11px;color:#8b97a9;font-weight:400}nav a[aria-current=page]{background:#eef2ff;color:#365ad7}.workspace-toolbar,.toolbar-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.workspace-toolbar h2{font-size:25px;margin:3px 0}.workspace-content{min-width:0}.workspace-toolbar label{font-size:12px;color:#7b8ba0}#dirty{border-bottom:1px solid #e0e6ef;padding-bottom:17px;margin:17px 0}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin:16px 0}.stat{background:white;border:1px solid #e0e6ef;border-radius:10px;padding:18px}.stat strong{display:block;font-size:28px}.stat span,.muted{font-size:12px;color:#8291a5}.material-card{padding:18px;border:1px solid #e0e6ef;border-radius:9px;background:white;margin:14px 0}.material-card h3{margin:0 0 6px;font-size:16px}.badge{display:inline-block;font-size:11px;border-radius:5px;padding:3px 8px;background:#eef2ff;color:#546eab;margin:0 6px 6px 0}.badge.custom{background:#eaf7ef;color:#39885a}.notice{font-size:13px;color:#5c7399;padding:12px 15px;background:#f0f5ff;border:1px solid #e1e9fb;border-radius:8px}.notice.warning{background:#fff7eb;border-color:#f1e0bd;color:#8a6c38}.checks{max-height:340px;overflow:auto;border:1px solid #e0e6ef;border-radius:8px;padding:10px 14px;margin:12px 0}.checks fieldset{border:0;border-top:1px solid #e5eaf1;margin:10px 0;padding:10px 0}.checks legend{font-size:12px;color:#7c8ba0}label.check{display:flex;align-items:flex-start;gap:9px;padding:5px 0;margin:6px 0!important}label.check input{width:17px!important;margin:4px 0 0!important;flex-shrink:0}.check span{overflow-wrap:anywhere}.mini-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.node-row{border-top:1px solid #e5eaf1;padding:12px 0}.node-row p{margin:3px 0;font-size:13px}.node-row input{margin:5px 0}form .notice{margin:13px 0}form>button{margin:8px 8px 0 0}.step{border-bottom:1px solid #edf0f5;padding:14px 0}.step a{text-decoration:none;font-weight:600;color:#365ad7}.step p{font-size:13px;color:#7d8ca0;margin:4px 0}#notification{position:sticky;top:12px;z-index:5;background:#fff7e9;border:1px solid #eed8ad;color:#86602d;padding:13px 18px;border-radius:9px;white-space:pre-wrap;overflow-wrap:anywhere}input[type=checkbox]{accent-color:#365ad7}article>h2{letter-spacing:-.3px}@media(max-width:950px){#workspace{grid-template-columns:170px minmax(0,1fr);gap:18px}.toolbar-actions{justify-content:flex-start}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:700px){#workspace{display:block}#workspace aside{position:static;padding:12px}nav{display:flex;overflow:auto;margin-top:8px}nav a{white-space:nowrap;padding:7px 9px}nav a small,.wordmark span{display:none}.workspace-toolbar{margin-top:22px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
.wp-list{container-type:inline-size;min-width:0;overflow-wrap:anywhere;border-radius:14px;background:#fff;color:#263e53}
.wp-list.wp-editing>:not(.wp-panel),.wp-list [hidden]{display:none!important}
.wp-list .mini-actions,.wp-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#workspace .wp-list>.wp-bar{margin:16px 0 12px}
#workspace .wp-list :is(.wp-row,.material-card)>.mini-actions{margin:0}
.wp-list .wp-bar input{flex:1 1 180px;max-width:320px;margin:0}
.wp-list button{margin:0;border-radius:9px;min-height:36px;white-space:normal;max-width:100%}
.wp-list button.wp-main{background:#00796d;color:white;border-color:#00796d}
.wp-list button.wp-main:hover{background:#00675e}
.wp-list .wp-row,.wp-list .material-card{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border:0;border-top:1px solid #e2eaea;border-radius:0;padding:16px 0;margin:0}
.wp-row .wp-info,.wp-list .material-card>.wp-info{flex:1 1 230px;min-width:0}
.wp-list .wp-info h3{display:inline;font-size:15px;margin:0 10px 0 0}
.wp-list .wp-info p{margin:5px 0 0;font-size:13px;color:#607587}
.wp-list .badge{background:#edf5f4;color:#29655f;margin:3px 6px 0 0;vertical-align:middle}
.wp-list .wp-head{justify-content:space-between;margin-bottom:18px}
.wp-head h3{margin:0;font-size:18px;flex:1 1 150px;outline:none}
.wp-panel{scroll-margin-top:90px;max-width:820px;margin:auto}
.wp-panel form{display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px 8px}
.wp-panel form>:not(button){flex:1 0 100%;min-width:0}
.wp-panel :is(input,select,textarea):not([type=checkbox]){width:100%;min-width:0;max-width:100%;box-sizing:border-box}
.wp-panel .wp-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:8px 16px}
.wp-panel label{min-width:0;margin:0}
.wp-panel .checks{background:#f7faf9;max-height:280px;margin:8px 0}
.wp-panel pre{white-space:pre-wrap;overflow:auto;max-height:240px}
.wp-panel form>button{margin:8px 0 0}
.wp-panel form>div>button{margin:8px 8px 0 0}
@container(max-width:480px){.wp-list .material-card,#policies-view .wp-row{align-items:stretch;flex-direction:column}#policies-view .wp-row .wp-info,.wp-list .material-card>.wp-info{flex:auto}.wp-list button{font-size:13px;padding:8px 11px;min-height:40px}.wp-list .wp-bar input{max-width:none;flex-basis:100%}}
.wp-list .wp-row:has(.mini-actions>button:only-child){display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px}
.wp-list .wp-row .hint{margin:4px 0 0}
.wp-list .wp-row .wp-info{min-width:0}
.wp-members{display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px 8px}
.wp-panel .wp-members form{display:contents}
.wp-members>input{order:1;margin:0}
.wp-members form>.checks,.wp-members form>.checks~*{order:2}
.wp-members form>:not(button){min-width:0;flex-basis:100%}

`;

/** Task-oriented UI adapter; project draft and network/security remain in app.js. */
export const WORKSPACE_JS = String.raw`
import { createNodePage } from '/nodes.js';
import { createSourcePage } from '/sources.js';
export function mountWorkspace(ctx) {
  const q = (s) => document.querySelector(s),
    el = (tag, text, cls) => {
      const n = document.createElement(tag);
      if (text !== undefined) n.textContent = text;
      if (cls) n.className = cls;
      return n;
    };
  const routes = {
    overview: '总览',
    materials: '来源管理',
    nodes: '节点管理',
    versions: '订阅版本',
    rules: '路由方案',
    policies: '策略组',
    settings: '客户端设置',
    publish: '预览与发布',
    operations: '运行与备份',
    advanced: '高级配置',
  };
  const page = () => {
    const key =
      location.hash.slice(1) === 'sources'
        ? 'materials'
        : location.hash.slice(1);
    return routes[key] ? key : 'overview';
  };
  const doc = () => ctx.getDocument(),
    profile = () => ctx.getProfile(),
    catalog = () => ctx.getCatalog();
  const pendingForms = new Set();
  let applyingForm;
  function view() {
    if (ctx.composition) return;
    if (!doc()) return;
    const id = page();
    q('#page-title').textContent = routes[id];
    document.title = routes[id] + ' · SubWeave';
    q('#page-context').textContent = ['nodes', 'materials'].includes(id)
      ? '资源库为全项目共享；加入版本、保存草稿、发布订阅是三个独立操作。当前版本：' +
        currentVersion().name
      : '当前编辑「' +
        currentVersion().name +
        '」的草稿；发布前不改变在线订阅。';
    document
      .querySelectorAll('[data-page]')
      .forEach((p) => (p.hidden = p.dataset.page !== id));
    document.querySelectorAll('nav a').forEach((a) => {
      if ((a.hash === '#sources' ? '#materials' : a.hash) === '#' + id)
        a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }
  window.subweaveWorkspaceNavigation?.abort();
  const navigation = new AbortController();
  window.subweaveWorkspaceNavigation = navigation;
  addEventListener('hashchange', view, { signal: navigation.signal });
  function button(label, work) {
    const b = el('button', label, 'secondary');
    b.type = 'button';
    b.onclick = () => ctx.run(work);
    return b;
  }
  function input(label, value = '', type = 'text') {
    const wrap = el('label', label),
      control = el('input');
    control.type = type;
    control.value = value;
    wrap.append(control);
    return { wrap, control };
  }
  function area(label, value = '', rows = 6) {
    const wrap = el('label', label),
      control = el('textarea');
    control.value = value;
    control.rows = rows;
    control.spellcheck = false;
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
  function check(label, checked) {
    const wrap = el('label', undefined, 'check'),
      control = el('input');
    control.type = 'checkbox';
    control.checked = !!checked;
    wrap.append(control, el('span', label));
    return { wrap, control };
  }
  function article(host, title, description) {
    const a = el('article');
    a.append(el('h2', title));
    if (description) a.append(el('p', description, 'hint'));
    host.append(a);
    return a;
  }
  function note(host, text, warning = false) {
    host.append(el('p', text, 'notice' + (warning ? ' warning' : '')));
  }
  function pending(value) {
    document.dispatchEvent(
      new CustomEvent('subweave:form-pending', { detail: value }),
    );
  }
  function discardFormsWithin(host) {
    for (const form of pendingForms)
      if (!form.isConnected || host.contains(form)) pendingForms.delete(form);
    pending(pendingForms.size > 0);
  }
  function watch(form) {
    const mark = () => {
      pendingForms.add(form);
      pending(true);
    };
    form.addEventListener('input', mark);
    form.addEventListener('change', mark);
  }
  function submit(form, label, work) {
    const b = el('button', label);
    b.type = 'submit';
    form.append(b);
    const initial = [...form.querySelectorAll('input,select,textarea')].map(
      (control) => ({
        control,
        value: control.value,
        checked: control.checked,
      }),
    );
    const cancel = el('button', '取消修改', 'secondary');
    cancel.type = 'button';
    cancel.onclick = () => {
      // Restore selects first so dependent protocol/settings controls can rebuild safely.
      for (const state of initial.filter(
        ({ control }) => control.tagName === 'SELECT',
      )) {
        state.control.value = state.value;
        state.control.dispatchEvent(new Event('change', { bubbles: true }));
      }
      for (const { control, value, checked } of initial) {
        if (!control.isConnected) continue;
        control.value = control.type === 'file' ? '' : value;
        if (control.type === 'checkbox') control.checked = checked;
        if (control.type === 'checkbox')
          control.dispatchEvent(new Event('change', { bubbles: true }));
      }
      pendingForms.delete(form);
      for (const candidate of pendingForms)
        if (!candidate.isConnected) pendingForms.delete(candidate);
      pending(pendingForms.size > 0);
      const panel = form.closest('.node-create,.node-import');
      if (panel) panel.open = false;
    };
    form.append(cancel);
    form.onsubmit = (e) => {
      e.preventDefault();
      ctx.run(async () => {
        applyingForm = form;
        try {
          return await work();
        } finally {
          applyingForm = undefined;
        }
      });
    };
    watch(form);
  }
  function fileField(form, label, receive) {
    const f = input(label, '', 'file');
    f.control.accept = '.yaml,.yml,.ymal,.txt,.conf';
    f.control.onchange = () =>
      ctx.run(async () => {
        const file = f.control.files?.[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) throw new Error('文件超过 2 MiB');
        receive(await file.text(), file.name);
        ctx.markPending?.(true);
      });
    form.append(f.wrap);
    return f;
  }
  function resolve(id = profile()) {
    if (ctx.composition) return ctx.resolve(id);
    const byId = new Map(doc().profiles.map((p) => [p.id, p]));
    const visiting = new Set(),
      seen = new Set(),
      ordered = [];
    const visit = (key) => {
      if (seen.has(key)) return;
      if (visiting.has(key)) throw new Error('版本继承存在循环');
      const p = byId.get(key);
      if (!p) throw new Error('版本不存在');
      visiting.add(key);
      for (const parent of p.extends ?? []) visit(parent);
      visiting.delete(key);
      seen.add(key);
      ordered.push(p);
    };
    visit(id);
    const r = {
      sourceIds: [],
      policyGroupIds: [],
      assignmentRuleIds: [],
      trafficRuleIds: [],
      trafficRuleSourceIds: [],
      trafficRuleGroupIds: [],
      settings: {},
    };
    const fields = [
      'sourceIds',
      'policyGroupIds',
      'assignmentRuleIds',
      'trafficRuleIds',
      'trafficRuleSourceIds',
      'trafficRuleGroupIds',
    ];
    for (const p of ordered) {
      for (const key of fields) {
        const patch = p[key];
        if (patch)
          r[key] =
            patch.operation === 'replace'
              ? [...new Set(patch.values)]
              : patch.operation === 'remove'
                ? r[key].filter((id) => !patch.values.includes(id))
                : patch.operation === 'prepend'
                  ? [...new Set([...patch.values, ...r[key]])]
                  : [...new Set([...r[key], ...patch.values])];
      }
      if (p.nodeSelection) r.nodeSelection = p.nodeSelection;
      if (p.settings) r.settings = { ...r.settings, ...p.settings };
      for (const key of p.removeSettings ?? []) delete r.settings[key];
    }
    const plan = doc().routingPlans?.find(
      (plan) => plan.id === byId.get(id).routingPlanId,
    );
    if (plan) {
      r.trafficRuleGroupIds = plan.groupIds;
      if (plan.ruleIds) r.trafficRuleIds = plan.ruleIds;
      if (plan.sourceIds) r.trafficRuleSourceIds = plan.sourceIds;
      r.routingPlan = plan;
    }
    const current = byId.get(id);
    if (current.localPolicyGroupIds)
      r.policyGroupIds = [...new Set(current.localPolicyGroupIds)];
    return r;
  }
  const currentVersion = () =>
    doc().profiles.find((version) => version.id === profile());
  const policy = (id) =>
    currentVersion()?.policyGroupOverrides?.find((item) => item.id === id) ??
    doc().policyGroups.find((item) => item.id === id);
  const groups = () => {
    const selected = new Set(resolve().policyGroupIds);
    return doc()
      .policyGroups.filter((g) => selected.has(g.id))
      .map((g) => policy(g.id));
  };
  const groupOptions = () => groups().map((g) => [g.id, g.name]);
  const targets = () => [
    ['', '按规则同名策略映射（导入快照）'],
    ...groupOptions(),
    ...['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'].map((v) => [v, v]),
  ];
  function line(rule) {
    return [
      rule.matcher,
      ...(rule.matcher === 'MATCH' ? [] : [rule.value]),
      rule.targetBuiltIn ||
        policy(rule.targetGroupId)?.name ||
        rule.targetGroupId,
      ...(rule.noResolve ? ['no-resolve'] : []),
    ].join(',');
  }
  async function command(action, options = {}) {
    if (ctx.composition) return ctx.command(action, options);
    if (
      (ctx.hasAdvancedPending() ||
        [...pendingForms].some(
          (form) => form !== applyingForm && form.isConnected,
        )) &&
      !confirm('还有未应用的表单输入。继续会放弃这些输入，确定吗？')
    )
      return;
    const { data } = await ctx.api('/api/workspace/transform', {
      method: 'POST',
      body: JSON.stringify({
        action,
        content: ctx.getContent(),
        profileId: profile(),
        ...options,
      }),
    });
    pendingForms.clear();
    pending(false);
    ctx.applyDraft(data);
    await ctx.persistDraft();
    ctx.notify(
      data.report?.message
        ? data.report.message + ' 草稿已保存，线上订阅不变。'
        : '已保存到草稿。预览确认后再发布。',
    );
    return data;
  }
  function overview() {
    const host = q('#overview-view');
    host.replaceChildren();
    const stats = el('div', undefined, 'stats');
    for (const [n, label] of [
      [doc().sources.length, '节点模块'],
      [doc().trafficRuleGroups.length, '规则模块'],
      [doc().profiles.length, '订阅版本'],
    ]) {
      const card = el('div', undefined, 'stat');
      card.append(el('strong', String(n)), el('span', label));
      stats.append(card);
    }
    host.append(stats);
    const a = article(
      host,
      '从这里开始',
      '已有配置可以导入；没有配置也可以直接新增节点。按需选择下面的任务。',
    );
    for (const [href, title, text] of [
      [
        'nodes',
        '手动新增 / 粘贴节点链接',
        '直接存入我的节点，可同时加入当前版本；不需要预建本地集合。',
      ],
      [
        'materials',
        '接入订阅 / 导入已有配置',
        '以自己的完整配置为基础；其他模板只选择需要的节点或规则。',
      ],
      [
        'versions',
        '选择自用或分享范围',
        '完整版跟随节点更新，分享版只输出指定来源或固定节点。',
      ],
      [
        'rules',
        '安排规则与出口',
        '自定义覆盖优先，原有/模板规则分组排序，统一 MATCH 兜底在最后。',
      ],
      [
        'publish',
        '检查并发布订阅',
        '检查真实输出范围，再更新当前版本的订阅链接。',
      ],
    ]) {
      const s = el('div', undefined, 'step'),
        link = el('a', title);
      link.href = '#' + href;
      s.append(link, el('p', text));
      a.append(s);
    }
    note(
      a,
      '原始导入文件不修改。节点前缀只改变显示名，不改变连接身份。保存草稿不会立即改变在线订阅。',
    );
  }
  const sourceView = createSourcePage({
    q,
    el,
    input,
    area,
    select,
    check,
    article,
    note,
    button,
    submit,
    fileField,
    command,
    doc,
    catalog,
    resolve,
    groupOptions,
    targets,
    openSourceNodes(id, event) {
      const host = q('#nodes-view');
      if (
        [...pendingForms].some((f) => host.contains(f)) &&
        !confirm('放弃未应用的节点表单修改？')
      ) {
        event.preventDefault();
        return;
      }
      discardFormsWithin(host);
      nodesView.showSource(id);
      nodesPage();
    },
  });
  const materials = () => sourceView.render();
  async function inspectNode(action, sourceId, nodeId) {
    if (ctx.composition) return ctx.inspect(action, { sourceId, nodeId });
    return (
      await ctx.api('/api/workspace/transform', {
        method: 'POST',
        body: JSON.stringify({
          action,
          content: ctx.getContent(),
          profileId: profile(),
          sourceId,
          nodeId,
        }),
      })
    ).data;
  }
  const nodesView = createNodePage({
    q,
    el,
    input,
    area,
    select,
    check,
    article,
    note,
    button,
    submit,
    command,
    pendingForms,
    discardFormsWithin,
    doc,
    catalog,
    resolve,
    inspectNode,
    ctx,
  });
  const nodesPage = () => nodesView.render();
  function versions() {
    const host = q('#versions-view');
    host.replaceChildren();
    const a = article(
      host,
      '同一套素材，多个订阅成品',
      '版本共享基础配置和素材，分别发布。新建分享版默认不输出任何节点，直到你明确选择。',
    );
    const versionList = el('div', undefined, 'version-list');
    a.append(versionList);
    for (const p of doc().profiles) {
      const card = el('div', undefined, 'material-card version-card');
      card.append(
        el('h3', p.name),
        el(
          'span',
          p.id === profile()
            ? p.archived
              ? '已归档 · 正在查看'
              : '正在编辑'
            : p.archived
              ? '已归档'
              : p.extends?.length
                ? '继承版本'
                : '基础版本',
          'badge',
        ),
        button(p.id === profile() ? '当前版本' : '编辑此版本', async () =>
          ctx.selectProfile(p.id),
        ),
      );
      if (p.id !== doc().defaultProfile) {
        card.append(
          button(p.archived ? '恢复版本' : '归档版本', () => {
            if (
              !p.archived &&
              !confirm(
                '归档会标记版本草稿并禁止发布。线上旧链接若需停止，请先在发布历史停发。继续？',
              )
            )
              return;
            return command('archive-version', {
              profileId: p.id,
              archived: !p.archived,
            });
          }),
        );
        if (p.archived)
          card.append(
            button('删除版本草稿', () => {
              if (
                !confirm('删除归档版本的草稿？发布历史仍可在运行与备份管理。')
              )
                return;
              return command('delete-version', { profileId: p.id });
            }),
          );
      }
      versionList.append(card);
    }
    const create = el('form'),
      name = input('新版本名称（继承当前版本）', '分享版');
    create.append(name.wrap);
    create.className = 'inline-form';
    submit(create, '创建独立版本', () =>
      command('create-version', { name: name.control.value }),
    );
    a.append(create);
    const r = resolve(),
      p = doc().profiles.find((p) => p.id === profile()),
      b = article(
        host,
        '组合：' + p.name,
        '按来源跟随可自动接住新节点；固定白名单不会意外分享未来新增节点。',
      ),
      form = el('form'),
      rename = el('form'),
      pn = input('版本名称', p.name);
    rename.append(pn.wrap);
    rename.className = 'inline-form';
    submit(rename, '仅改版本名称', () =>
      command('rename-version', { name: pn.control.value }),
    );
    b.append(rename);
    const sources = [],
      checks = [];
    const sourceBox = el('div', undefined, 'checks');
    for (const source of doc().sources) {
      const c = check(
        source.name +
          ' · ' +
          (catalog()[source.id]?.length ?? '未读取') +
          ' 个节点',
        r.nodeSelection?.sourceIds
          ? r.nodeSelection.sourceIds.includes(source.id)
          : r.sourceIds.includes(source.id),
      );
      sources.push([source.id, c.control]);
      sourceBox.append(c.wrap);
    }
    const mode = select(
      '输出节点范围',
      [
        ['follow', '跟随所选来源（未来节点自动纳入）'],
        ['fixed', '固定节点白名单（未来节点不自动分享）'],
      ],
      r.nodeSelection?.nodeIds ? 'fixed' : 'follow',
    );
    form.append(mode.wrap);
    form.append(sourceBox);
    const sourceFallback = select('本次新加入来源的默认策略组', [
      ['', '不分配（可稍后在来源管理配置）'],
      ...groupOptions(),
    ]);
    if (groupOptions().length)
      sourceFallback.control.value = groupOptions()[0][0];
    const distribution = el('details');
    distribution.append(
      el('summary', '新来源的默认策略分配（可选）'),
      sourceFallback.wrap,
    );
    form.append(distribution);
    const box = el('div', undefined, 'checks');
    for (const source of doc().sources) {
      const fieldset = el('fieldset');
      fieldset.append(el('legend', source.name));
      const nodes = catalog()[source.id];
      if (!nodes)
        fieldset.append(el('p', '节点未读取，请先预览获取上游。', 'hint'));
      for (const node of nodes ?? []) {
        const c = check(
          source.nodeNames?.[node.id] ?? (source.namePrefix ?? '') + node.name,
          r.nodeSelection?.nodeIds?.includes(node.id) ?? false,
        );
        checks.push([node.id, c.control, source.id]);
        c.control.onchange = () => {
          const item = sources.find(([id]) => id === source.id);
          if (c.control.checked && item) item[1].checked = true;
        };
        fieldset.append(c.wrap);
      }
      box.append(fieldset);
    }
    box.hidden = mode.control.value !== 'fixed';
    sourceBox.hidden = mode.control.value === 'fixed';
    mode.control.onchange = () => {
      box.hidden = mode.control.value !== 'fixed';
      sourceBox.hidden = mode.control.value === 'fixed';
    };
    form.append(box);
    const clearExclusions = check(
      '清除本版逐节点排除（所选来源的全部节点可输出）',
      false,
    );
    if (r.nodeSelection?.excludeNodeIds?.length) {
      note(
        form,
        '本版有 ' +
          r.nodeSelection.excludeNodeIds.length +
          ' 个逐节点排除。固定白名单中明确勾选的节点会解除其排除；跟随模式可在下方选择全部清除。',
      );
      form.append(clearExclusions.wrap);
    }
    note(
      form,
      '白名单身份随连接参数保持稳定；上游仅改名不会影响。端点或凭据更换后视为新节点，不会自动分享。',
    );
    const visibleNodeIds = new Set(checks.map(([id]) => id));
    const unavailable = (r.nodeSelection?.nodeIds ?? []).filter(
      (id) => !visibleNodeIds.has(id),
    );
    const preserveMissing = check(
      '保留暂不可见的 ' + unavailable.length + ' 个已选节点',
      true,
    );
    if (unavailable.length) form.append(preserveMissing.wrap);
    submit(form, '应用版本组合', () =>
      command('save-version', {
        name: p.name,
        groupId: sourceFallback.control.value,
        clearExclusions: clearExclusions.control.checked,
        sourceIds: sources
          .filter(
            ([id, c]) =>
              c.checked &&
              (mode.control.value !== 'fixed' ||
                checks.some(
                  ([, node, sourceId]) => sourceId === id && node.checked,
                ) ||
                (unavailable.length &&
                  preserveMissing.control.checked &&
                  r.nodeSelection?.sourceIds?.includes(id))),
          )
          .map(([id]) => id),
        ...(mode.control.value === 'fixed'
          ? {
              nodeIds: [
                ...(preserveMissing.control.checked ? unavailable : []),
                ...checks
                  .filter(
                    ([, c, sourceId]) =>
                      c.checked &&
                      sources.find(([id]) => id === sourceId)?.[1].checked,
                  )
                  .map(([id]) => id),
              ],
            }
          : {}),
        ruleGroupIds: r.trafficRuleGroupIds,
      }),
    );
    b.append(form);
    const recipe = article(
      host,
      '路由、设置与交付格式',
      '节点范围、路由方案和客户端设置分别管理。此处查看当前版本的组合和发布格式。',
    );
    for (const [href, title, text] of [
      ['rules', '路由方案', r.routingPlan?.name ?? '兼容原路由顺序'],
      ['policies', '策略组', groups().length + ' 个有效策略组'],
      [
        'settings',
        '客户端设置',
        Object.keys(r.settings).length + ' 个有效字段',
      ],
    ]) {
      const link = el('a', title + '：' + text + ' →');
      link.href = '#' + href;
      recipe.append(link, el('br'));
    }
    const delivery = el('form'),
      outputSet = new Set(p.outputs ?? doc().outputs),
      mihomo = check('发布 Mihomo / Clash Meta', outputSet.has('mihomo')),
      uri = check('发布 URI 节点链接', outputSet.has('uri'));
    delivery.append(mihomo.wrap, uri.wrap);
    note(
      delivery,
      '至少选择一种。只影响当前版本；URI 不含路由。格式保存后需重新发布，才能在订阅链接中使用。',
    );
    submit(delivery, '保存本版发布格式', () =>
      command('save-version-outputs', {
        outputs: [
          ...(mihomo.control.checked ? ['mihomo'] : []),
          ...(uri.control.checked ? ['uri'] : []),
        ],
      }),
    );
    recipe.append(delivery);
    note(
      b,
      '当前版本的节点范围独立保存。路由和客户端设置请使用各自的菜单；新来源不会自动进入固定的分享白名单。',
    );
  }
  function ruleForm(host, group) {
    const f = el('form'),
      name = input('规则组名称', group?.name ?? '我的例外规则'),
      raw = area(
        '每行一条 Clash 规则，或完整 YAML rules/payload',
        group?.rules.map(line).join('\n') ?? '',
        10,
      ),
      target = select('规则出口', targets()),
      origin = select(
        ctx.composition ? '新规则组默认位置' : '规则组优先层',
        [
          [
            'custom',
            ctx.composition ? '放在现有规则之前' : '自定义覆盖（优先于原配置）',
          ],
          [
            'template',
            ctx.composition ? '放在现有规则之后' : '模板补充（位于原配置之后）',
          ],
        ],
        group?.origin === 'template' ? 'template' : 'custom',
      );
    if (!group)
      fileField(
        f,
        '可选：从文件提取规则',
        (text) => (raw.control.value = text),
      );
    f.append(name.wrap);
    if (!group) f.append(origin.wrap);
    const shared = check('更新所有引用此规则组的版本（默认只改本版）', false);
    if (group && !ctx.composition) f.append(shared.wrap);
    f.append(target.wrap, raw.wrap);
    submit(f, group ? '应用此规则组' : '创建自定义规则组', () =>
      command('save-rule-group', {
        ...(group ? { id: group.id } : {}),
        name: name.control.value,
        rules: raw.control.value,
        target: target.control.value,
        origin: origin.control.value,
        editShared: shared.control.checked,
      }),
    );
    host.append(f);
  }
  function onlineRuleForm(host, group) {
    const provider = group?.clientProvider;
    const source =
      provider ??
      doc().trafficRuleSources.find((s) => s.id === group?.onlineSourceId);
    const f = el('form'),
      name = input('规则组名称', group?.name ?? '公开规则'),
      url = input('公开规则 URL', source?.url ?? '', 'url'),
      format = select(
        '来源格式',
        [
          ['clash-config', '完整 Clash / Mihomo YAML（按上游出口选择）'],
          ['clash-yaml', 'YAML rules / payload（经典规则）'],
          ['payload-domain-suffix', 'YAML payload（域名及子域名）'],
          ['payload-domain', 'YAML payload（精确域名）'],
          ['payload-cidr', 'YAML payload（IP / CIDR）'],
          ['domain-suffix', '文本域名列表（含子域名）'],
          ['domain', '文本域名列表（精确匹配）'],
          ['cidr', '文本 IP / CIDR 列表'],
          ['mihomo-classical', '文本经典规则列表'],
        ],
        provider ? 'clash-config' : (source?.format ?? 'clash-config'),
      ),
      target = select(
        '统一映射到本地出口',
        [['', '请选择'], ...targets().slice(1)],
        source?.targetGroupId ?? source?.targetBuiltIn ?? '',
      ),
      mode = select(
        '更新方式',
        [
          ['auto', '服务端同步 · 自动刷新'],
          ['review', '服务端同步 · 手动确认（固定快照）'],
          ['client', '客户端同步 · Mihomo 直接下载'],
        ],
        provider
          ? 'client'
          : group && !group.sourceIds.length
            ? 'review'
            : 'auto',
      ),
      selections = el('div'),
      result = el('div');
    let categories = [],
      digest = '',
      inspected = '',
      selected = [...(source?.upstreamTargets ?? [])];
    const options = () => ({
      url: url.control.value,
      format: format.control.value,
      target: target.control.value,
      upstreamTargets: format.control.value === 'clash-config' ? selected : [],
    });
    const forget = () => {
      digest = '';
      result.replaceChildren();
    };
    const reset = () => {
      categories = [];
      selected = [];
      selections.replaceChildren();
      forget();
    };
    const client = () => mode.control.value === 'client';
    const behavior = select(
      '清单类型',
      [
        ['domain', '域名 (domain)'],
        ['ipcidr', '网段 (ipcidr)'],
        ['classical', '经典规则 (classical)'],
      ],
      provider?.behavior ?? 'domain',
    );
    const encoding = select(
      '清单格式',
      [
        ['yaml', 'YAML payload'],
        ['text', '纯文本'],
        ['mrs', 'MRS 二进制'],
      ],
      provider?.format ?? 'yaml',
    );
    const interval = input(
      '更新周期（秒）',
      String(provider?.interval ?? 86400),
      'number',
    );
    interval.control.min = '300';
    interval.control.max = '2592000';
    const consent = check('我确认此 URL 可以公开下发给所有接收者', false);
    const local = el('div'),
      remote = el('div');
    note(
      local,
      '只使用可信的公开 HTTPS 清单，不含凭据、端口或查询参数。接收者会看到完整地址，客户端会直接访问上游并暴露其 IP。服务端不读取、不检查清单内容。MRS 仅支持域名和网段。',
      true,
    );
    local.append(behavior.wrap, encoding.wrap, interval.wrap, consent.wrap);
    remote.className = 'rule-preview-actions';
    remote.append(format.wrap, selections, result);
    function showMode() {
      local.hidden = !client();
      remote.hidden = client();
      interval.control.disabled = !client();
      consent.control.checked = false;
    }
    let wasClient = client();
    mode.control.onchange = () => {
      if (wasClient !== client()) {
        if (client()) url.control.value = provider?.url ?? '';
        reset();
      }
      wasClient = client();
      showMode();
    };
    showMode();
    url.control.addEventListener('input', () => {
      reset();
      consent.control.checked = false;
    });
    format.control.addEventListener('change', reset);
    target.control.addEventListener('change', forget);
    f.append(name.wrap, mode.wrap, url.wrap, target.wrap, local, remote);
    remote.append(button('重选上游分类', reset));
    remote.append(
      button('读取并预览规则', async () => {
        if (client()) return;
        forget();
        const requested = options();
        const { data } = await ctx.api('/api/workspace/transform', {
          method: 'POST',
          body: JSON.stringify({
            action: 'inspect-online-rules',
            mode: mode.control.value,
            ...(ctx.composition ? {} : { content: ctx.getContent() }),
            profileId: profile(),
            ...requested,
            ...(group ? { id: group.id } : {}),
          }),
        });
        if (client() || JSON.stringify(options()) !== JSON.stringify(requested))
          return;
        const preview = data.preview;
        categories = preview.categories;
        selections.replaceChildren();
        if (categories.length) {
          const box = el('div', undefined, 'checks');
          box.append(el('h3', '仅接入这些上游出口的规则'));
          for (const item of categories) {
            const c = check(
              item.name + ' · ' + item.count + ' 条',
              selected.includes(item.name),
            );
            c.control.onchange = () => {
              selected = c.control.checked
                ? [...selected, item.name]
                : selected.filter((name) => name !== item.name);
              forget();
            };
            box.append(c.wrap);
          }
          selections.append(box);
        }
        digest = preview.digest;
        inspected = JSON.stringify(requested);
        if (!digest) {
          note(
            result,
            '选择一个或多个上游出口分类，然后再次预览。上游策略不会导入。',
          );
          return;
        }
        note(
          result,
          '选中 ' +
            preview.count +
            ' 条规则；与当前本地规则条件完全相同的有 ' +
            preview.exactOverlap +
            ' 条。其他覆盖关系仍以最终顺序为准。',
          preview.exactOverlap > 0,
        );
        for (const diagnostic of preview.diagnostics)
          note(result, diagnostic.message);
        if (preview.diff) {
          note(
            result,
            '与现有快照相比：新增 ' +
              preview.diff.added +
              ' 条，删除 ' +
              preview.diff.removed +
              ' 条。',
          );
          if (preview.diff.added || preview.diff.removed) {
            const detail = el('div');
            detail.append(
              el('h3', '变化样例'),
              el(
                'pre',
                [
                  ...preview.diff.additions.map((r) => '+ ' + line(r)),
                  ...preview.diff.removals.map((r) => '- ' + line(r)),
                ].join('\n'),
              ),
            );
            result.append(detail);
          }
        }
        const sample = el('div');
        sample.append(
          el(
            'h3',
            '查看前 ' + preview.sample.length + ' 条（已映射到本地出口）',
          ),
          el('pre', preview.sample.map(line).join('\n')),
        );
        result.append(sample);
      }),
    );
    submit(
      f,
      group ? '确认更新此版本的在线规则' : '加入当前版本的路由',
      async () => {
        if (client()) {
          if (!consent.control.checked)
            throw new Error('请确认此地址可公开下发');
          if (
            behavior.control.value === 'classical' &&
            encoding.control.value === 'mrs'
          )
            throw new Error('MRS 仅支持 domain 和 ipcidr');
          await command('save-online-rules', {
            ...(group ? { id: group.id } : {}),
            name: name.control.value,
            url: url.control.value,
            target: target.control.value,
            mode: 'client',
            behavior: behavior.control.value,
            format: encoding.control.value,
            interval: interval.control.valueAsNumber,
            confirmPublicUrl: true,
          });
          return;
        }
        if (!digest || inspected !== JSON.stringify(options()))
          throw new Error('请先读取并预览当前规则选择');
        await command('save-online-rules', {
          ...options(),
          ...(group ? { id: group.id } : {}),
          name: name.control.value,
          mode: mode.control.value,
          digest,
        });
      },
    );
    host.append(f);
  }
  // Replace only this list while editing. Keep its search and scroll state,
  // but dispose the form on close so it can never submit for another scope.
  function panelAction(list, label, title, draw) {
    const trigger = el('button', label, 'secondary');
    trigger.type = 'button';
    trigger.onclick = () => {
      if (list.classList.contains('wp-editing')) return;
      const panel = el('section', undefined, 'wp-panel');
      const head = el('div', undefined, 'wp-head');
      const back = el('button', '返回列表', 'secondary');
      back.type = 'button';
      const heading = el('h3', title);
      heading.tabIndex = -1;
      head.append(heading, back);
      panel.append(head);
      const top = window.scrollY;
      const close = () => {
        if (
          [...pendingForms].some((form) => panel.contains(form)) &&
          !confirm('放弃尚未保存的修改？')
        )
          return;
        panel.remove();
        list.classList.remove('wp-editing');
        discardFormsWithin(panel);
        trigger.focus({ preventScroll: true });
        window.scrollTo(0, top);
      };
      back.onclick = close;
      draw(panel);
      for (const form of panel.querySelectorAll('form')) {
        const cancel = form.querySelector('button[type=submit] + button');
        if (cancel) cancel.onclick = close;
      }
      list.append(panel);
      list.classList.add('wp-editing');
      heading.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start' });
    };
    return trigger;
  }
  function panelList(host, title, description) {
    const list = article(host, title, description);
    list.classList.add('wp-list');
    const bar = el('div', undefined, 'mini-actions wp-bar');
    list.append(bar);
    return { list, bar };
  }
  function summaryRow(host, title, summary, state) {
    const row = el('div', undefined, 'wp-row');
    const info = el('div', undefined, 'wp-info');
    const actions = el('div', undefined, 'mini-actions');
    info.append(el('h3', title));
    if (state) info.append(el('span', state, 'badge'));
    if (summary) info.append(el('p', summary, 'hint'));
    row.append(info, actions);
    host.append(row);
    return actions;
  }
  function searchList(list, bar, label) {
    const rows = [...list.querySelectorAll('.wp-row,.material-card')];
    if (rows.length < 8) return;
    const search = el('input');
    search.type = 'search';
    search.placeholder = label;
    search.setAttribute('aria-label', label);
    const empty = el('p', '没有匹配项', 'hint');
    empty.hidden = true;
    empty.role = 'status';
    list.append(empty);
    const entries = rows.map((row) => [
      row,
      [...row.querySelector('.wp-info').children]
        .map((c) => c.textContent)
        .join(' ')
        .toLowerCase(),
    ]);
    search.oninput = () => {
      const query = search.value.trim().toLowerCase();
      for (const [row, text] of entries) row.hidden = !text.includes(query);
      for (const section of list.querySelectorAll(
        ':scope > section:not(.wp-panel)',
      ))
        section.hidden = !section.querySelector('.material-card:not([hidden])');
      empty.hidden = rows.some((row) => !row.hidden);
    };
    bar.prepend(search);
  }
  function rules() {
    const host = q('#rules-view');
    host.replaceChildren();
    const r = resolve(),
      { list: a, bar } = panelList(
        host,
        '规则分组与顺序',
        '从上到下匹配，未命中时使用兜底出口。',
      );
    const create = ctx.openRules
      ? button('新建规则组', () =>
          ctx.openRules({
            targets: groupOptions(),
            common: currentVersion().common,
          }),
        )
      : panelAction(a, '新建规则组', '新建规则组', ruleForm);
    create.classList.add('wp-main');
    bar.append(
      create,
      panelAction(a, '添加在线规则', '添加在线规则', (panel) =>
        onlineRuleForm(panel),
      ),
    );
    if (!ctx.composition) {
      note(
        a,
        r.routingPlan
          ? '当前方案：' +
              r.routingPlan.name +
              '。更改组合、顺序或在线规则仅影响当前版本；共用方案会先分离。'
          : '当前使用旧版默认顺序：自定义在前。保存为路由方案后可明确安排组顺序。',
      );
      const scheme = el('form'),
        planName = input(
          '路由方案名称',
          r.routingPlan?.name ??
            doc().profiles.find((p) => p.id === profile()).name + ' · 路由',
        );
      scheme.append(planName.wrap);
      submit(scheme, '保存当前组合为路由方案', () =>
        command('save-routing-plan', { name: planName.control.value }),
      );
      a.append(scheme);
      const choices = (doc().routingPlans ?? []).filter(
        (p) => p.id !== r.routingPlan?.id,
      );
      if (choices.length) {
        const picker = select(
          '复用已有路由方案',
          choices.map((p) => [p.id, p.name]),
        );
        const pickerForm = el('form');
        pickerForm.append(picker.wrap);
        submit(pickerForm, '切换方案', () => {
          if (
            !confirm(
              '替换当前版本的规则组组合？节点和策略组不变；请预览检查出口引用。',
            )
          )
            return;
          return command('bind-routing-plan', { id: picker.control.value });
        });
        a.append(pickerForm);
        const unused = choices.filter(
          (item) =>
            !doc().profiles.some(
              (version) => version.routingPlanId === item.id,
            ),
        );
        if (unused.length) {
          const manage = el('div');
          manage.append(el('h3', '未引用的路由方案'));
          for (const item of unused) {
            const actions = el('div', undefined, 'mini-actions');
            actions.append(
              el('span', item.name),
              button('删除此方案', () => {
                if (
                  confirm(
                    '删除未引用的方案「' + item.name + '」？规则素材会保留。',
                  )
                )
                  return command('delete-routing-plan', { id: item.id });
              }),
            );
            manage.append(actions);
          }
          a.append(manage);
        }
      }
    }
    const byGroup = new Map(doc().trafficRuleGroups.map((g) => [g.id, g]));
    const ordered = r.routingPlan
      ? r.trafficRuleGroupIds
      : [
          ...r.trafficRuleGroupIds.filter(
            (id) => byGroup.get(id)?.origin === 'custom',
          ),
          ...r.trafficRuleGroupIds.filter(
            (id) => byGroup.get(id)?.origin !== 'custom',
          ),
        ];
    const library = el('section');
    library.append(el('h3', '未启用的规则组'));
    const privatelyUsed = new Set(
      ctx.composition
        ? doc()
            .profiles.filter((version) => !version.common)
            .flatMap(
              (version) => resolve(version.id)?.trafficRuleGroupIds ?? [],
            )
        : [],
    );
    if (
      r.trafficRuleIds.some((id) =>
        doc().trafficRules.some(
          (rule) => rule.id === id && rule.matcher !== 'MATCH',
        ),
      )
    )
      note(a, '旧式自有规则先于下列规则组。完整生效顺序可在预览中核对。');
    if (r.trafficRuleSourceIds.length)
      note(a, '旧式独立名单按兼容规则插入；建议逐步迁入命名规则组。');
    const selected = new Set(ordered);
    const listedGroups = [
      ...ordered.map((id) => byGroup.get(id)).filter(Boolean),
      ...doc().trafficRuleGroups.filter(
        (g) =>
          !selected.has(g.id) &&
          (!ctx.composition ||
            g.ownerProfileId === profile() ||
            (currentVersion().common &&
              !g.ownerProfileId &&
              !privatelyUsed.has(g.id))),
      ),
    ];
    const editable = listedGroups.filter(
      (g) => !g.clientProvider && !g.onlineSourceId && !g.sourceIds.length,
    );
    if (ordered.length > 1 && ctx.openOrder) {
      const orderButton = button('调整组顺序', () =>
        ctx.openOrder(
          a,
          listedGroups.filter((g) => selected.has(g.id)),
          !!r.routingPlan,
        ),
      );
      bar.append(orderButton);
    }
    let position = 0;
    const onlineSources = new Map(
      doc().trafficRuleSources.map((s) => [s.id, s]),
    );
    for (const group of listedGroups) {
      const active = selected.has(group.id) && group.enabled;
      const card = el('div', undefined, 'material-card');
      const info = el('div', undefined, 'wp-info');
      card.append(info);
      info.append(
        el('h3', (active ? String(++position) + ' · ' : '') + group.name),
        el(
          'span',
          group.origin === 'custom'
            ? '自定义'
            : group.origin === 'base'
              ? '原配置规则'
              : '模板规则',
          'badge ' + group.origin,
        ),
        el(
          'span',
          group.clientProvider
            ? '客户端同步 · ' +
                group.clientProvider.behavior +
                ' / ' +
                group.clientProvider.format
            : group.sourceIds.length
              ? '动态更新'
              : (group.ruleCount ?? group.rules.length) +
                (group.onlineSourceId ? ' 条 · 固定快照' : ' 条'),
          'badge',
        ),
      );
      const provider =
        group.clientProvider ?? onlineSources.get(group.onlineSourceId);
      if (provider)
        info.append(
          el(
            'p',
            '出口：' +
              (provider.targetBuiltIn ??
                policy(provider.targetGroupId)?.name ??
                '未指定') +
              (group.clientProvider
                ? ' · 每 ' + provider.interval + ' 秒更新'
                : ''),
            'hint',
          ),
        );
      if (!group.enabled) info.append(el('span', '全局停用', 'badge'));
      const tools = el('div', undefined, 'mini-actions');
      tools.append(
        button(selected.has(group.id) ? '禁用' : '启用', () =>
          command('select-rule-groups', {
            ids: selected.has(group.id)
              ? r.trafficRuleGroupIds.filter((id) => id !== group.id)
              : [...r.trafficRuleGroupIds, group.id],
          }),
        ),
      );
      if (!selected.has(group.id))
        tools.append(
          button('删除未引用规则组', () => {
            if (
              confirm(
                '从规则库删除「' + group.name + '」？有引用时会拒绝删除。',
              )
            )
              return command('delete-rule-group', { id: group.id });
          }),
        );
      if (r.routingPlan && active && ordered.length > 1) {
        const handle = el('span', '↕ 拖动排序', 'badge');
        handle.draggable = true;
        handle.ondragstart = (event) =>
          event.dataTransfer.setData('application/x-subweave-rule', group.id);
        card.ondragover = (event) => {
          if (event.dataTransfer.types.includes('application/x-subweave-rule'))
            event.preventDefault();
        };
        card.ondrop = (event) => {
          event.preventDefault();
          const from = event.dataTransfer.getData(
            'application/x-subweave-rule',
          );
          const start = ordered.indexOf(from),
            end = ordered.indexOf(group.id);
          if (start < 0 || start === end) return;
          const range = ordered.slice(
            Math.min(start, end),
            Math.max(start, end) + 1,
          );
          if (
            doc().trafficRuleGroups.some(
              (item) =>
                (item.onlineSourceId || item.clientProvider) &&
                range.includes(item.id),
            ) &&
            !confirm('重新排序可能使在线规则先于本地规则匹配。确定调整？')
          )
            return;
          const ids = [...ordered];
          ids.splice(start, 1);
          ids.splice(end, 0, from);
          ctx.run(() => command('order-rule-groups', { ids }));
        };
        tools.prepend(handle);
      }
      if (!ctx.openOrder && selected.has(group.id))
        for (const [label, delta] of [
          ['上移', -1],
          ['下移', 1],
        ])
          tools.append(
            button(label, async () => {
              const tier = r.routingPlan
                  ? ordered
                  : ordered.filter(
                      (id) =>
                        (doc().trafficRuleGroups.find((g) => g.id === id)
                          ?.origin ===
                          'custom') ===
                        (group.origin === 'custom'),
                    ),
                index = tier.indexOf(group.id),
                other = tier[index + delta];
              if (!other) return;
              if (
                delta === -1 &&
                (group.onlineSourceId || group.clientProvider) &&
                !confirm(
                  '提前在线规则后，它可能先于下面的本地规则匹配。确认上移？',
                )
              )
                return;
              const ids = [...r.trafficRuleGroupIds],
                left = ids.indexOf(group.id),
                right = ids.indexOf(other);
              [ids[left], ids[right]] = [ids[right], ids[left]];
              await command('order-rule-groups', { ids });
            }),
          );
      card.append(tools);
      if (
        (group.onlineSourceId || group.clientProvider) &&
        selected.has(group.id)
      ) {
        tools.prepend(
          panelAction(a, '编辑来源', '在线规则 · ' + group.name, (panel) =>
            onlineRuleForm(panel, group),
          ),
        );
      } else if (
        !group.sourceIds.length &&
        !group.clientProvider &&
        !group.onlineSourceId
      ) {
        if (ctx.openRules) {
          const edit = button('编辑规则', async () => {
            if (!group.rules) await ctx.loadRules(group);
            if (!card.isConnected || !group.rules) return;
            await ctx.openRules({
              group,
              choices: editable,
              load: ctx.loadRules,
              targets: groupOptions(),
              common: currentVersion().common,
            });
          });
          edit.className = '';
          tools.prepend(edit);
        }
        if (!ctx.openRules)
          tools.prepend(
            panelAction(a, '编辑规则', group.name, (panel) =>
              ruleForm(panel, group),
            ),
          );
        const count = group.ruleCount ?? group.rules?.length ?? 0;
        if (selected.has(group.id) && count > 1) {
          tools.append(
            panelAction(a, '拆分规则组', '拆分 · ' + group.name, (panel) => {
              const split = el('form'),
                after = input('在第几条规则后拆分', '', 'number'),
                name = input('拆出规则组名称', group.name + ' · 后半段');
              after.control.min = '1';
              after.control.max = String(count - 1);
              after.control.required = true;
              name.control.required = true;
              note(
                panel,
                '共 ' +
                  count +
                  ' 条，拆分后两组将按原顺序启用，原组保留在未启用列表。',
              );
              split.append(after.wrap, name.wrap);
              submit(split, '拆成两个相邻规则组', () =>
                command('split-rule-group', {
                  id: group.id,
                  after: Number(after.control.value),
                  name: name.control.value,
                }),
              );

              panel.append(split);
            }),
          );
        }
      }
      (active ? a : library).append(card);
    }
    if (!position) note(a, '尚无启用的规则组，可新建规则组或添加在线规则。');
    const final = doc().trafficRules.find(
      (rule) => rule.matcher === 'MATCH' && r.trafficRuleIds.includes(rule.id),
    );
    const fallbackActions = summaryRow(
      a,
      '兜底出口',
      final
        ? (final.targetBuiltIn ?? policy(final.targetGroupId)?.name ?? '未指定')
        : '未设置',
      'MATCH',
    );
    fallbackActions.append(
      panelAction(a, '编辑兜底', '兜底出口', (panel) => {
        const fallbackForm = el('form'),
          fallback = select(
            '未匹配时的出口',
            targets().slice(1),
            final?.targetGroupId ?? final?.targetBuiltIn,
          );
        fallbackForm.append(fallback.wrap);
        submit(fallbackForm, '保存本版兜底', () =>
          command('save-routing-fallback', { target: fallback.control.value }),
        );
        panel.append(fallbackForm);
      }),
    );
    if (library.childElementCount > 1) a.append(library);
    searchList(a, bar, '搜索规则组或出口');
  }
  // Older editors saved terminal assignments separately from fixed members.
  // Only offer a reset when the existing command can target one unambiguous rule.
  function policyAssignments() {
    const result = new Map();
    if (!currentVersion().common) return result;
    const r = resolve();
    const active = new Set(r.assignmentRuleIds);
    const sources = new Map(doc().sources.map((s) => [s.id, s]));
    const matches = new Map();
    for (const rule of doc().assignmentRules) {
      if (!active.has(rule.id)) continue;
      const m = rule.matcher;
      const pair = m.type === 'all' && m.expressions.length === 2;
      const from = pair ? m.expressions.find((e) => e.type === 'source') : m;
      if (from?.type !== 'source' || from.sourceIds.length !== 1) continue;
      const source = sources.get(from.sourceIds[0]);
      if (!source || !r.sourceIds.includes(source.id)) continue;
      const ids = pair
        ? m.expressions.find((e) => e.type === 'node-id')?.ids
        : undefined;
      if (pair && ids?.length !== 1) continue;
      const nodeId = ids?.[0];
      const key = source.id + ':' + (nodeId ?? '');
      matches.set(key, (matches.get(key) ?? 0) + 1);
      if (
        !rule.terminal ||
        rule.actions.length !== 1 ||
        rule.actions[0].type !== 'add-to-group'
      )
        continue;
      const id = rule.actions[0].groupId;
      if (!result.has(id)) result.set(id, []);
      result.get(id).push({ source, nodeId, key });
    }
    for (const entries of result.values())
      for (const entry of entries) entry.unique = matches.get(entry.key) === 1;
    return result;
  }
  function assignmentPanel(panel, g, entries) {
    note(
      panel,
      '这些分配会在固定成员和动态来源之外生效。移除后仍按现有成员设置和其他匹配规则计算。',
    );
    const nodes = new Map();
    for (const { source, nodeId, unique } of entries) {
      if (nodeId && !nodes.has(source.id))
        nodes.set(
          source.id,
          new Map(
            (catalog()[source.id] ?? []).map((n) => [
              n.id,
              (source.namePrefix ?? '') + n.name,
            ]),
          ),
        );
      const label = nodeId
        ? (source.nodeNames?.[nodeId] ??
          nodes.get(source.id).get(nodeId) ??
          '暂不可见 · ' + nodeId.slice(0, 8))
        : source.name;
      const actions = summaryRow(
        panel,
        label,
        nodeId ? source.name : '包含之后新增的节点',
        nodeId ? '节点优先分配' : '来源默认分配',
      );
      if (!unique) {
        actions.append(el('span', '多条规则匹配，请在高级配置中调整', 'hint'));
        continue;
      }
      actions.append(
        button('移除分配', () => {
          if (
            confirm(
              '移除「' +
                label +
                '」到「' +
                g.name +
                '」的分配？固定成员和动态来源设置保持不变。',
            )
          )
            return command(nodeId ? 'node-policy' : 'source-default', {
              sourceId: source.id,
              nodeId,
              groupId: '',
            });
        }),
      );
    }
  }
  function policyGroups() {
    const host = q('#policies-view');
    host.replaceChildren();
    const { list: policies, bar } = panelList(
      host,
      '策略组',
      currentVersion().common
        ? '通用策略由订阅继承，成员按各订阅的节点范围计算。'
        : '修改只影响当前订阅。',
    );
    const add = panelAction(policies, '新建策略组', '新建策略组', (panel) =>
      policyForm(panel),
    );
    add.classList.add('wp-main');
    bar.append(add);
    const types = {
      select: '手动选择',
      'url-test': '自动测速',
      fallback: '故障切换',
      'load-balance': '负载均衡',
    };
    const items = groups();
    const assignments = policyAssignments();
    if (!items.length)
      note(policies, '还没有策略组。新建后可在分流规则中选择它作为出口。');
    for (const g of items) {
      const hasOverride = currentVersion()?.policyGroupOverrides?.some(
        (item) => item.id === g.id,
      );
      const parts = [types[g.type] ?? g.type];
      for (const [key, label] of [
        ['nodeIds', '个节点'],
        ['groupIds', '个策略组'],
        ['sourceIds', '个动态来源'],
        ['builtIns', '个内置出口'],
      ])
        if (g[key]?.length) parts.push(g[key].length + ' ' + label);
      const actions = summaryRow(
        policies,
        g.name,
        parts.join(' · '),
        hasOverride ? '本版覆盖' : currentVersion().common ? '通用' : '继承',
      );
      actions.append(
        panelAction(policies, '编辑', '编辑策略组 · ' + g.name, (panel) =>
          policyForm(panel, g),
        ),
      );
      const assigned = assignments.get(g.id);
      if (assigned?.length)
        actions.append(
          panelAction(
            policies,
            '已有分配 · ' + assigned.length,
            '已有分配 · ' + g.name,
            (panel) => assignmentPanel(panel, g, assigned),
          ),
        );
      if (hasOverride)
        actions.append(
          button('移除本版覆盖', () => {
            if (confirm('恢复使用共享策略定义？仅影响当前版本草稿。'))
              return command('reset-policy-group', { id: g.id });
          }),
        );
      actions.append(
        button(
          ctx.composition && !currentVersion().common
            ? '从本订阅排除此组'
            : '删除策略组',
          () => {
            if (
              confirm(
                ctx.composition && !currentVersion().common
                  ? '只从本订阅排除此组？如果路由或其他组仍引用它，更新检查会提示修复。'
                  : '删除策略组「' +
                      g.name +
                      '」？若仍有规则或策略引用会拒绝。',
              )
            )
              return command('delete-policy-group', { id: g.id });
          },
        ),
      );
    }
    searchList(policies, bar, '搜索策略组或类型');
  }
  function policyForm(host, g) {
    const f = el('form'),
      name = input('策略组名称', g?.name ?? ''),
      type = select(
        '策略类型',
        [
          ['select', '手动选择'],
          ['url-test', '自动测速'],
          ['fallback', '故障切换'],
          ['load-balance', '负载均衡'],
        ],
        g?.type ?? 'select',
      ),
      url = input(
        '检测 URL',
        g?.url ?? 'https://www.gstatic.com/generate_204',
        'url',
      ),
      interval = input('检测间隔（秒）', g?.interval ?? 300, 'number');
    const base = el('div', undefined, 'wp-fields');
    base.append(name.wrap, type.wrap, url.wrap, interval.wrap);
    const detection = () => {
      url.wrap.hidden = interval.wrap.hidden = type.control.value === 'select';
      url.control.disabled = interval.control.disabled = url.wrap.hidden;
    };
    type.control.onchange = detection;
    detection();
    name.control.required = true;
    f.append(base);
    const dynamic = el('div'),
      sourceChecks = [];
    dynamic.append(el('h3', '动态加入来源节点'));
    for (const source of doc().sources) {
      const c = check(
        source.name + '（包含之后新增的节点）',
        g?.sourceIds?.includes(source.id),
      );
      sourceChecks.push([source.id, c.control]);
      dynamic.append(c.wrap);
    }
    const nameContains = input(
      '名称包含（仅筛选动态成员，可选）',
      g?.nameContains ?? '',
    );
    dynamic.append(nameContains.wrap);
    f.append(dynamic);
    const box = el('div', undefined, 'checks'),
      members = [];
    const nodeIds = new Set(g?.nodeIds);
    const availableNodes = new Set();
    for (const v of ['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS']) {
      const c = check(v, g?.builtIns?.includes(v));
      members.push(['built-in', v, c.control, v]);
      box.append(c.wrap);
    }
    for (const group of groups().filter((group) => group.id !== g?.id)) {
      const c = check(
        '策略组 · ' + group.name,
        g?.groupIds?.includes(group.id),
      );
      members.push(['group', group.id, c.control, group.name]);
      box.append(c.wrap);
    }
    for (const source of doc().sources)
      for (const node of catalog()[source.id] ?? []) {
        const label =
            source.nodeNames?.[node.id] ??
            (source.namePrefix ?? '') + node.name,
          c = check(label, nodeIds.has(node.id));
        availableNodes.add(node.id);
        members.push(['node', node.id, c.control, label]);
        box.append(c.wrap);
      }
    const find = el('input');
    find.type = 'search';
    find.placeholder = '搜索节点、策略组或内置出口';
    find.setAttribute('aria-label', find.placeholder);
    const count = el('p', undefined, 'hint');
    const filter = () => {
      const text = find.value.trim().toLowerCase();
      let visible = 0,
        selected = 0;

      for (const [, , control, label] of members) {
        control.parentElement.hidden = !label.toLowerCase().includes(text);
        if (!control.parentElement.hidden) visible++;
        if (control.checked) selected++;
      }
      count.textContent = '已选 ' + selected + ' 项，匹配 ' + visible + ' 项';
    };
    find.oninput = filter;
    f.append(
      el('h3', '固定成员'),
      el(
        'p',
        '同一节点可以加入多个策略组。取消勾选只移除本组的固定成员，按来源匹配的节点仍会自动加入。',
        'hint',
      ),
      count,
      box,
    );
    const first = select('默认出口', []);
    const choices = () => {
      const previous = first.control.value;
      const options = document.createDocumentFragment();
      options.append(new Option('保留原顺序 / 自动追加', ''));
      for (const [kind, id, c, label] of members)
        if (c.checked) options.append(new Option(label, kind + ':' + id));
      first.control.replaceChildren(options);
      first.control.value = previous;
      if (first.control.selectedIndex < 0) first.control.selectedIndex = 0;
      filter();
    };
    box.onchange = choices;
    choices();
    f.append(first.wrap);
    const shared = check(
      '同时修改共享定义（未单独覆盖的其他版本也会变）',
      false,
    );
    if (g && !ctx.composition) f.append(shared.wrap);
    submit(f, '保存策略组', () => {
      if (
        shared.control.checked &&
        !confirm('确定修改共享策略组？其他引用该共享定义的版本草稿也会更新。')
      )
        return;
      const chosen = members.filter(([, , c]) => c.checked),
        keys = chosen.map(([kind, id]) => kind + ':' + id);
      if (first.control.value && !keys.includes(first.control.value))
        throw new Error('默认出口必须是已选成员');
      const unseen = g?.nodeIds?.filter((id) => !availableNodes.has(id)) ?? [];
      return command('save-policy-group', {
        ...(g ? { id: g.id } : {}),
        editShared: shared.control.checked,
        group: {
          ...g,
          name: name.control.value,
          type: type.control.value,
          sourceIds: sourceChecks
            .filter(([, control]) => control.checked)
            .map(([id]) => id),
          nameContains: nameContains.control.value.trim(),
          nodeIds: [
            ...unseen,
            ...chosen.filter(([k]) => k === 'node').map(([, id]) => id),
          ],
          groupIds: chosen.filter(([k]) => k === 'group').map(([, id]) => id),
          builtIns: chosen
            .filter(([k]) => k === 'built-in')
            .map(([, id]) => id),
          memberOrder: [
            ...(first.control.value ? [first.control.value] : []),
            ...(g?.memberOrder ?? []),
            ...keys,
          ],
          emptyFallback: g?.emptyFallback ?? 'REJECT',
          ...(type.control.value === 'select'
            ? {}
            : {
                url: url.control.value,
                interval: Number(interval.control.value),
              }),
        },
      });
    });
    const membersEditor = el('div', undefined, 'wp-members');
    membersEditor.append(f, find);
    host.append(membersEditor);
  }
  function preview() {
    const host = q('#preview-view');
    host.replaceChildren();
    const result = ctx.getResult();
    if (!result.explain) {
      note(host, '请先保存并预览当前版本。预览不会更新在线订阅。');
      return;
    }
    const nodes = result.explain.assignments.filter((n) => !n.excluded),
      stats = el('div', undefined, 'stats');
    for (const [n, label] of [
      [nodes.length, '输出节点'],
      [result.explain.ruleGroups?.length ?? 0, '启用规则组'],
      [result.explain.conflicts.length, '去重冲突'],
    ]) {
      const s = el('div', undefined, 'stat');
      s.append(el('strong', String(n)), el('span', label));
      stats.append(s);
    }
    host.append(stats);
    const list = el('div', undefined, 'checks');
    for (const { node } of nodes)
      list.append(
        el(
          'p',
          node.displayName +
            ' · ' +
            (doc().sources.find((s) => s.id === node.sourceId)?.name ??
              node.sourceId) +
            ' · ' +
            node.protocol,
        ),
      );
    host.append(list);
    for (const group of result.explain.ruleGroups ?? [])
      host.append(el('p', group.name + ' · ' + group.count + ' 条', 'hint'));
    for (const d of result.diagnostics ?? [])
      if (
        [
          'ONLINE_RULE_EXACT_CONFLICT',
          'RULE_SOURCE_STALE_FALLBACK',
          'RULE_TEMPLATE_MATCH_IGNORED',
        ].includes(d.code)
      )
        note(host, d.message, d.severity === 'warning');
    note(host, '完整配置含节点凭据，仅在明确需要时显示或下载。', true);
  }
  function settingsPage() {
    if (ctx.composition) return compositionSettings();
    const host = q('#settings-view');
    host.replaceChildren();
    const { list: a, bar } = panelList(
      host,
      '客户端设置',
      '从基础版本继承；本版可以单独覆盖或移除。不会写回导入的原文件。',
    );
    const p = doc().profiles.find((version) => version.id === profile()),
      resolved = resolve().settings;
    const labels = {
      mode: '代理模式',
      port: 'HTTP 端口',
      'mixed-port': '混合端口',
      'socks-port': 'SOCKS 端口',
      'allow-lan': '允许局域网访问',
      dns: 'DNS',
      tun: 'TUN',
      'external-controller': '外部控制器',
      secret: '控制器凭据',
    };
    const keys = [
      ...new Set([
        ...Object.keys(labels),
        ...Object.keys(resolved),
        ...(p.removeSettings ?? []),
      ]),
    ];
    if (
      p.id !== doc().defaultProfile &&
      [
        'external-controller',
        'external-controller-tls',
        'secret',
        'proxy-providers',
      ].some((key) => Object.hasOwn(resolved, key))
    )
      note(
        a,
        '此版本包含控制器、凭据或节点提供者设置。分享前请检查，并对不应发送的设置选择「从本版移除」。',
        true,
      );
    const editor = (host, existing) => {
      const f = el('form'),
        key = input('设置字段', existing ?? ''),
        mode = select(
          '本版操作',
          [
            ['override', '覆盖'],
            ['inherit', '恢复继承'],
            ['remove', '从本版移除'],
          ],
          (p.removeSettings ?? []).includes(existing)
            ? 'remove'
            : Object.hasOwn(p.settings ?? {}, existing) || !existing
              ? 'override'
              : 'inherit',
        ),
        value = area(
          '设置值（JSON）',
          existing && Object.hasOwn(resolved, existing)
            ? JSON.stringify(resolved[existing], null, 2)
            : 'null',
          5,
        );
      key.control.readOnly = !!existing;
      const visibility = () =>
        (value.wrap.hidden = mode.control.value !== 'override');
      mode.control.onchange = visibility;
      visibility();
      f.append(key.wrap, mode.wrap, value.wrap);
      submit(f, '保存本版设置', () => {
        let parsed;
        if (mode.control.value === 'override')
          try {
            parsed = JSON.parse(value.control.value);
          } catch {
            throw new Error('设置值不是有效 JSON，文本值需要双引号');
          }
        return command('save-client-setting', {
          key: key.control.value,
          mode: mode.control.value,
          ...(mode.control.value === 'override' ? { value: parsed } : {}),
        });
      });
      host.append(f);
    };
    for (const key of keys) {
      const status = (p.removeSettings ?? []).includes(key)
        ? '已移除'
        : Object.hasOwn(p.settings ?? {}, key)
          ? '本版设置'
          : Object.hasOwn(resolved, key)
            ? '继承'
            : '未配置';
      const title = labels[key] ?? key;
      summaryRow(a, title, key, status).append(
        panelAction(a, '编辑', title, (panel) => editor(panel, key)),
      );
    }
    bar.append(
      panelAction(a, '新增字段', '新增客户端字段', (panel) => editor(panel)),
    );
    searchList(a, bar, '搜索客户端字段');
  }
  function compositionSettings() {
    const host = q('#settings-view');
    host.replaceChildren();
    const p = currentVersion(),
      values = resolve().settings;
    const { list: a, bar } = panelList(
      host,
      p.common ? '通用客户端设置' : '本订阅客户端设置',
      p.common
        ? '供所有未单独设置的订阅使用。保存只修改配置，更新订阅后才生效。'
        : '只覆盖需要不同的字段；其他字段继续使用通用值。',
    );
    if (
      !p.common &&
      (Object.keys(p.settings ?? {}).length || p.removeSettings?.length)
    )
      bar.append(
        button('恢复全部通用设置', () => {
          if (
            confirm(
              '移除此订阅的全部设置差异？其中可能包含敏感字段的移除设置，更新前请检查。',
            )
          )
            return command('reset-section', { section: 'settings' });
        }),
      );
    const keys = {
      mode: '代理模式',
      'mixed-port': '混合端口',
      port: 'HTTP 端口',
      'socks-port': 'SOCKS 端口',
      'allow-lan': '允许局域网访问',
      ipv6: 'IPv6',
      dns: 'DNS',
      tun: 'TUN',
    };
    const editor = (container, key, advanced = false) => {
      const f = el('form'),
        value = values[key];
      const operation = select(
        '设置方式',
        [
          ['override', p.common ? '设置此项' : '为本订阅单独设置'],
          ['inherit', p.common ? '不设置此项' : '恢复通用值'],
          ['remove', '从输出中移除'],
        ],
        Object.hasOwn(p.settings ?? {}, key)
          ? 'override'
          : (p.removeSettings ?? []).includes(key)
            ? 'remove'
            : p.common
              ? 'override'
              : 'inherit',
      );
      f.append(operation.wrap);
      const fields = el('div');
      let collect;
      if (key === 'dns' || key === 'tun') {
        const original =
          value && typeof value === 'object' && !Array.isArray(value)
            ? value
            : {};
        const enable = check(
          '启用 ' + key.toUpperCase(),
          original.enable === true,
        );
        fields.append(enable.wrap);
        if (key === 'dns') {
          const nameserver = area(
            'DNS 服务器（每行一个）',
            (original.nameserver ?? []).join('\n'),
            4,
          );
          const fallback = area(
            '备用 DNS（每行一个，可选）',
            (original.fallback ?? []).join('\n'),
            3,
          );
          const enhanced = select(
            'DNS 模式',
            [
              ['', '保持未指定'],
              ['fake-ip', 'Fake IP'],
              ['redir-host', 'Redir Host'],
            ],
            original['enhanced-mode'] ?? '',
          );
          const listen = input('DNS 监听地址（可选）', original.listen ?? '');
          fields.append(
            nameserver.wrap,
            fallback.wrap,
            enhanced.wrap,
            listen.wrap,
          );
          collect = () => {
            const result = { ...original, enable: enable.control.checked };
            const split = (control) =>
              control.value
                .split(/\r?\n/u)
                .map((line) => line.trim())
                .filter(Boolean);
            result.nameserver = split(nameserver.control);
            if (!result.nameserver.length) delete result.nameserver;
            result.fallback = split(fallback.control);
            if (!result.fallback.length) delete result.fallback;
            if (enhanced.control.value)
              result['enhanced-mode'] = enhanced.control.value;
            else delete result['enhanced-mode'];
            if (listen.control.value.trim())
              result.listen = listen.control.value.trim();
            else delete result.listen;
            return result;
          };
        } else {
          const stack = select(
            '网络栈',
            [
              ['', '未指定'],
              ['mixed', 'mixed'],
              ['system', 'system'],
              ['gvisor', 'gvisor'],
            ],
            original.stack ?? '',
          );
          const device = input('虚拟网卡名称（可选）', original.device ?? '');
          const autoRoute = check('自动路由', original['auto-route'] === true),
            detect = check(
              '自动检测出口网卡',
              original['auto-detect-interface'] === true,
            ),
            strict = check('严格路由', original['strict-route'] === true);
          const hijack = area(
            'DNS 劫持（每行一项）',
            (original['dns-hijack'] ?? []).join('\n'),
            3,
          );
          fields.append(
            stack.wrap,
            device.wrap,
            autoRoute.wrap,
            detect.wrap,
            strict.wrap,
            hijack.wrap,
          );
          collect = () => {
            const result = {
              ...original,
              enable: enable.control.checked,
              'auto-route': autoRoute.control.checked,
              'auto-detect-interface': detect.control.checked,
              'strict-route': strict.control.checked,
            };
            if (stack.control.value) result.stack = stack.control.value;
            else delete result.stack;
            if (device.control.value.trim())
              result.device = device.control.value.trim();
            else delete result.device;
            result['dns-hijack'] = hijack.control.value
              .split(/\r?\n/u)
              .map((line) => line.trim())
              .filter(Boolean);
            if (!result['dns-hijack'].length) delete result['dns-hijack'];
            return result;
          };
        }
      } else if (key === 'mode') {
        const mode = select(
          '代理模式',
          [
            ['rule', '规则模式'],
            ['global', '全局模式'],
            ['direct', '直连模式'],
          ],
          value ?? 'rule',
        );
        fields.append(mode.wrap);
        collect = () => mode.control.value;
      } else if (key === 'allow-lan' || key === 'ipv6') {
        const c = check(keys[key], value === true);
        fields.append(c.wrap);
        collect = () => c.control.checked;
      } else if (key.endsWith('port') && !advanced) {
        const port = input(keys[key] ?? key, value ?? 7890, 'number');
        port.control.min = '0';
        port.control.max = '65535';
        fields.append(port.wrap);
        collect = () => Number(port.control.value);
      } else {
        const raw = area(
          '高级设置值（JSON）',
          JSON.stringify(value ?? null, null, 2),
          6,
        );
        fields.append(raw.wrap);
        collect = () => {
          try {
            return JSON.parse(raw.control.value);
          } catch {
            throw new Error('高级设置不是有效 JSON');
          }
        };
      }
      const update = () =>
        (fields.hidden = operation.control.value !== 'override');
      operation.control.onchange = update;
      update();
      f.append(fields);
      submit(f, '保存' + (keys[key] ?? key), () =>
        command('save-client-setting', {
          key,
          mode: operation.control.value,
          ...(operation.control.value === 'override'
            ? { value: collect() }
            : {}),
        }),
      );
      container.append(f);
    };
    const extraKeys = [
      ...new Set([
        ...Object.keys(values),
        ...Object.keys(p.settings ?? {}),
        ...(p.removeSettings ?? []),
      ]),
    ].filter((key) => !Object.hasOwn(keys, key));
    for (const key of [...Object.keys(keys), ...extraKeys]) {
      const advanced = !Object.hasOwn(keys, key);
      const title = advanced ? key : keys[key];
      const state = (p.removeSettings ?? []).includes(key)
        ? '已移除'
        : Object.hasOwn(p.settings ?? {}, key)
          ? p.common
            ? '已设置'
            : '本订阅单独设置'
          : Object.hasOwn(values, key)
            ? '使用通用值'
            : '未设置';
      const value = values[key];
      let summary = advanced ? '高级字段' : key;
      if (!advanced && Object.hasOwn(values, key)) {
        if (typeof value === 'boolean') summary = value ? '已开启' : '已关闭';
        else if (typeof value === 'number') summary = String(value);
        else if (key === 'mode')
          summary =
            { rule: '规则模式', global: '全局模式', direct: '直连模式' }[
              value
            ] ?? key;
        else if (typeof value?.enable === 'boolean')
          summary = value.enable ? '已开启' : '已关闭';
      }
      summaryRow(a, title, summary, state).append(
        panelAction(a, '编辑', title, (panel) => editor(panel, key, advanced)),
      );
    }
    const add = panelAction(a, '新增字段', '新增客户端字段', (extra) => {
      const f = el('form'),
        key = input('其他字段名'),
        value = area('字段值（JSON）', 'null', 4);
      f.append(key.wrap, value.wrap);
      submit(f, '保存高级字段', () => {
        const field = key.control.value.trim();
        if (!field) throw new Error('请填写字段名');
        if (Object.hasOwn(keys, field) || extraKeys.includes(field))
          throw new Error('此字段已存在，请返回列表编辑。');
        let parsed;
        try {
          parsed = JSON.parse(value.control.value);
        } catch {
          throw new Error('字段值不是有效 JSON');
        }
        return command('save-client-setting', {
          key: field,
          mode: 'override',
          value: parsed,
        });
      });
      extra.append(f);
    });
    add.classList.add('wp-main');
    bar.prepend(add);
    searchList(a, bar, '搜索字段名称或状态');
  }
  function render() {
    if (!doc()) return;
    pendingForms.clear();
    if (ctx.composition) {
      const section = ctx.getEditorSection();
      if (section === 'nodes') nodesPage();
      else if (section === 'rules') rules();
      else if (section === 'policies') policyGroups();
      else if (section === 'settings') settingsPage();
      return;
    }
    overview();
    materials();
    nodesPage();
    versions();
    rules();
    policyGroups();
    settingsPage();
    preview();
    view();
  }
  render();
  render.preview = preview;
  render.refreshNodes = () => nodesView.refresh();
  return render;
}
`;
