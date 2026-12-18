export const CONSOLE_CSS = `.node-create>summary,.node-import>summary{display:none}.node-create[open],.node-import[open]{padding:18px;margin:16px 0;border:1px solid #dce3ee;border-radius:10px;background:#f8faff}.filter-bar{display:grid;grid-template-columns:minmax(140px,1fr) minmax(200px,2fr) auto;align-items:end;gap:12px;margin:20px 0}.filter-bar label{display:grid;gap:6px}.filter-bar input,.filter-bar select{width:100%}.node-row h3{margin:8px 0}.node-row .mini-actions{margin:10px 0}.mini-actions a{font-size:13px;text-decoration:none;color:#365ad7}.node-row .badge{margin-top:6px}.version-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.version-card{margin:0}.version-card button{padding:6px 9px;font-size:13px}.inline-form{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:end;gap:10px;margin:18px 0}.inline-form label{margin:0}.inline-form button{margin:0}.setup-card{border-style:dashed}.setup-card h2{font-size:15px}.node-row,.material-card{overflow-wrap:anywhere}@media(max-width:700px){.filter-bar,.inline-form{grid-template-columns:1fr}.filter-bar button{width:100%}.version-list{grid-template-columns:1fr}}`;

export const DUPLICATE_NODE_CSS = `.node-row.node-duplicate{background:#fffaf0;border-color:#e6d4ab}.node-row .duplicate-badge{background:#fff0cc;color:#684500;border:1px solid #dfc27e;font-weight:600}`;

export const NODES_JS = String.raw`
export function createNodePage(ui) {
  const {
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
    groupOptions,
    inspectNode,
    ctx,
  } = ui;
  let currentNodeSource = '',
    nodeSearch = '',
    nodeLimit = 40;
  const picked = new Map();
  let refreshVisible;

  const orderedSources = () =>
    [...doc().sources].sort(
      (a, b) => b.priority - a.priority || a.id.localeCompare(b.id),
    );
  function destinationOptions() {
    const locals = orderedSources().filter((s) => s.type === 'inline');
    const defaultId = ctx.defaultLocal()?.id;
    return locals.length
      ? locals.map((s) => [
          s.id,
          s.name + (s.id === defaultId ? '（默认）' : ''),
        ])
      : [['', '本地维护（默认）']];
  }
  function destination() {
    const choices = destinationOptions();
    const target = select(
      '存入本地分组',
      choices,
      choices.some(([id]) => id === currentNodeSource)
        ? currentNodeSource
        : ctx.defaultLocal()?.id,
    );
    target.control.dataset.localDestination = '';
    return target;
  }
  function sourceOption(target) {
    return target?.control.value ? { sourceId: target.control.value } : {};
  }
  async function addPersonal(options, inline) {
    const id = options.sourceId;
    if (
      ctx.composition &&
      id &&
      catalog()[id]?.length &&
      !resolve().sourceIds.includes(id)
    ) {
      const name = doc().sources.find((s) => s.id === id)?.name;
      if (
        !confirm(
          '「' +
            name +
            '」当前不在通用配置中。继续会把本组原有节点也加入通用配置，影响跟随全部来源的订阅。确认继续？',
        )
      )
        return;
      options.confirmAttachSource = true;
    }
    const result = await command('add-personal-nodes', options);
    if (result && inline) {
      // The save re-renders the entire workspace. Restore the group's position, not the page top.
      inline.restore();
    } else if (result) {
      if (currentNodeSource) currentNodeSource = options.sourceId ?? '';
      nodeSearch = '';
      nodeLimit = 40;
      nodesPage();
    }
    return result;
  }
  const protocols = {
    ss: ['cipher', 'password'],
    ssr: ['cipher', 'password', 'protocol', 'obfs'],
    vless: ['uuid', 'tls', 'servername', 'network', 'client-fingerprint'],
    vmess: ['uuid', 'cipher', 'alterId', 'tls', 'servername', 'network'],
    trojan: ['password', 'sni', 'skip-cert-verify', 'network'],
    hysteria: ['auth-str'],
    hysteria2: ['password', 'sni', 'skip-cert-verify', 'fingerprint'],
    tuic: ['uuid', 'password'],
    anytls: ['password'],
    wireguard: ['private-key', 'public-key', 'ip'],
    http: ['username', 'password'],
    socks5: ['username', 'password'],
  };
  function nodeEditor(host, source, proxy, node, inline) {
    const form = el('form'),
      name = input('节点名称', proxy?.name ?? ''),
      type = select(
        '协议',
        Object.keys(protocols).map((id) => [id, id]),
        proxy?.type ?? 'ss',
      ),
      server = input('服务器', proxy?.server ?? ''),
      port = input('端口', proxy?.port ?? 443, 'number'),
      fields = el('div');
    for (const f of [name, server, port]) f.control.required = true;
    port.control.min = '1';
    port.control.max = '65535';
    const settings = el('div', undefined, 'node-options');
    const more = el('button', '高级连接选项', 'secondary');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.onclick = () => {
      advanced.wrap.hidden = !advanced.wrap.hidden;
      more.setAttribute('aria-expanded', String(!advanced.wrap.hidden));
    };
    settings.append(more);
    const values = Object.fromEntries(
      Object.entries(proxy ?? {}).filter(
        ([key]) => !['name', 'type', 'server', 'port'].includes(key),
      ),
    );
    const advanced = area('其他连接选项', '{}', 7);
    advanced.wrap.hidden = true;
    settings.append(advanced.wrap);
    let controls = [];
    const draw = (config) => {
      fields.replaceChildren();
      controls = (protocols[type.control.value] ?? []).map((key) => {
        const choices =
          key === 'cipher'
            ? type.control.value === 'ss'
              ? [
                  'aes-128-gcm',
                  'aes-256-gcm',
                  'chacha20-ietf-poly1305',
                  '2022-blake3-aes-128-gcm',
                  '2022-blake3-aes-256-gcm',
                  '2022-blake3-chacha20-poly1305',
                ]
              : type.control.value === 'ssr'
                ? ['aes-128-cfb', 'aes-256-cfb', 'chacha20-ietf', 'none']
                : ['auto', 'none', 'aes-128-gcm', 'chacha20-poly1305']
            : key === 'network'
              ? ['tcp', 'ws', 'grpc']
              : undefined;
        const f = ['tls', 'skip-cert-verify'].includes(key)
          ? check(
              key,
              config[key] === true ||
                (key === 'tls' && config[key] === undefined && !proxy),
            )
          : choices
            ? select(
                key,
                [
                  ...new Set([
                    ...(config[key] ? [config[key]] : []),
                    ...choices,
                  ]),
                ].map((value) => [value, value]),
                config[key],
              )
            : input(
                key,
                config[key] ?? '',
                ['password', 'uuid', 'auth-str', 'private-key'].includes(key)
                  ? 'password'
                  : key === 'alterId'
                    ? 'number'
                    : 'text',
              );
        fields.append(f.wrap);
        if (
          [
            'password',
            'uuid',
            'auth-str',
            'private-key',
            'public-key',
            'ip',
            'protocol',
            'obfs',
            'cipher',
          ].includes(key) &&
          !['http', 'socks5'].includes(type.control.value)
        )
          f.control.required = true;
        return [key, f.control];
      });
      const shown = new Set(controls.map(([key]) => key));
      advanced.control.value = JSON.stringify(
        Object.fromEntries(
          Object.entries(config).filter(([key]) => !shown.has(key)),
        ),
        null,
        2,
      );
    };
    draw(values);
    type.control.onchange = () => {
      if (
        proxy?.type &&
        type.control.value !== proxy.type &&
        !confirm('切换协议会重置协议专用字段。是否继续？')
      ) {
        type.control.value = proxy.type;
        return;
      }
      draw(type.control.value === proxy?.type ? values : {});
    };
    const toCopy = !!node && source?.type !== 'inline';
    const local =
      ctx.composition && !inline && (!node || toCopy)
        ? destination()
        : undefined;
    if (local) form.append(local.wrap);
    form.append(name.wrap, type.wrap, server.wrap, port.wrap, fields, settings);
    const attach = check('保存后加入当前版本', true);
    if ((!node || toCopy) && !ctx.composition) form.append(attach.wrap);
    const group = select('加入策略组（可选）', [
      ['', '不加入策略组（节点仍可输出）'],
      ...groupOptions(),
    ]);
    if (!node || toCopy) {
      if (groupOptions().length) group.control.value = groupOptions()[0][0];
      attach.control.onchange = () =>
        (group.wrap.hidden = !attach.control.checked);
      form.append(group.wrap);
    }
    submit(
      form,
      toCopy ? '复制到本地' : node ? '应用节点修改' : '保存节点',
      () => {
        let extra;
        try {
          extra = JSON.parse(advanced.control.value || '{}');
        } catch {
          throw new Error('其他连接选项不是有效 JSON');
        }
        if (!extra || typeof extra !== 'object' || Array.isArray(extra))
          throw new Error('其他连接选项必须是 JSON 对象');
        const data = {
          ...extra,
          name: name.control.value.trim(),
          type: type.control.value,
          server: server.control.value.trim(),
          port: Number(port.control.value),
        };
        for (const [key, control] of controls)
          if (control.type === 'checkbox') {
            if (
              proxy &&
              proxy.type === type.control.value &&
              values[key] === undefined &&
              !control.checked
            )
              continue;
            data[key] = control.checked;
          } else if (control.value !== '')
            data[key] =
              control.type === 'number' ? Number(control.value) : control.value;
        const save =
          node && !toCopy
            ? (options) => command('save-node', options)
            : (options) => addPersonal(options, inline);
        return save({
          ...(node && !toCopy
            ? { sourceId: source.id, nodeId: node.id }
            : {
                attach: attach.control.checked,
                ...sourceOption(local),
                ...(inline?.id ? { sourceId: inline.id } : {}),
              }),
          ...(!node || toCopy
            ? { groupId: attach.control.checked ? group.control.value : '' }
            : {}),
          proxy: data,
        });
      },
    );
    host.append(form);
    return form;
  }
  function groupCreateButton(card, source) {
    const trigger = el('button', '在此组新增', 'secondary');
    trigger.type = 'button';
    trigger.dataset.addHere = '';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.onclick = () => {
      const existing = card.querySelector('.group-create');
      if (existing) {
        existing.querySelector('input')?.focus({ preventScroll: true });
        return;
      }
      const top = trigger.getBoundingClientRect().top;
      const panel = el('div', undefined, 'group-create inline-panel');
      panel.append(el('h4', '新增节点 · ' + source.name));
      const restore = () => {
        const group = [
          ...document.querySelectorAll('#sources-view [data-source-card]'),
        ].find(
          (g) => g.dataset.sourceCard === (source.id || ctx.defaultLocal()?.id),
        );
        const anchor = trigger.isConnected
          ? trigger
          : group?.querySelector('[data-add-here]');
        if (!anchor) return;
        anchor.focus({ preventScroll: true });
        window.scrollBy(0, anchor.getBoundingClientRect().top - top);
      };
      const form = nodeEditor(panel, undefined, undefined, undefined, {
        id: source.id,
        restore,
      });
      form.lastElementChild.addEventListener('click', () => {
        panel.remove();
        trigger.setAttribute('aria-expanded', 'false');
        restore();
      });
      trigger.setAttribute('aria-expanded', 'true');
      card.append(panel);
      if (matchMedia('(pointer:fine)').matches)
        form.querySelector('input')?.focus({ preventScroll: true });
    };
    return trigger;
  }
  function nodesPage() {
    picked.clear();
    const host = q('#nodes-view');
    discardFormsWithin(host);
    host.replaceChildren();
    const a = article(
      host,
      ctx.composition ? '节点与来源' : '节点管理',
      ctx.composition
        ? '按来源优先级分组。重复节点优先保留靠前的来源。'
        : '统一管理所有节点。来源用于追溯；是否输出由当前订阅版本决定。外部节点只读，可复制到我的节点。',
    );
    const create = el('details');
    create.className = 'node-create';
    create.append(el('summary', '手动新增节点'));
    nodeEditor(create);
    function openCreate() {
      if (!ctx.hasDirtyForm?.(quick)) quick.open = false;
      create.open = true;
      setTimeout(() => create.querySelector('input')?.focus(), 0);
    }
    const add = button('新增节点', () => openCreate());
    add.className = '';
    a.append(add, create);
    const quick = el('details');
    quick.className = 'node-import';
    quick.append(el('summary', '粘贴链接 / 批量添加节点'));
    const importForm = el('form'),
      raw = area('节点分享链接或 proxies YAML', '', 5),
      attach = check('导入后加入当前版本', true),
      target = select('导入节点加入的策略组', [
        ['', '不加入策略组'],
        ...groupOptions(),
      ]);
    if (groupOptions().length) target.control.value = groupOptions()[0][0];
    attach.control.onchange = () =>
      (target.wrap.hidden = !attach.control.checked);
    const importLocal = ctx.composition ? destination() : undefined;
    if (importLocal) importForm.append(importLocal.wrap);
    importForm.append(raw.wrap);
    if (!ctx.composition) importForm.append(attach.wrap);
    importForm.append(target.wrap);
    note(
      importForm,
      '仅添加节点，跳过组内重复连接。原有规则和客户端设置保持不变。',
    );
    submit(importForm, '导入到本地', () =>
      addPersonal({
        ...sourceOption(importLocal),
        nodes: raw.control.value,
        attach: attach.control.checked,
        groupId: attach.control.checked ? target.control.value : '',
      }),
    );
    quick.append(importForm);
    a.append(quick);
    const paste = button('粘贴导入', () => {
      if (!ctx.hasDirtyForm?.(create)) create.open = false;
      quick.open = true;
      setTimeout(() => quick.querySelector('textarea').focus(), 0);
    });
    const creationBar = el('div', undefined, 'mini-actions');
    creationBar.classList.add('node-tools');
    creationBar.append(add, paste);
    a.insertBefore(creationBar, create);
    if (ctx.composition) {
      const localForm = el('form', undefined, 'inline-panel');
      const name = input('本地分组名称');
      name.control.required = true;
      localForm.append(name.wrap);
      localForm.hidden = true;
      const createGroup = button('新建本地分组', () => {
        localForm.hidden = false;
        setTimeout(() => name.control.focus(), 0);
      });
      creationBar.append(createGroup);
      submit(localForm, '创建分组', async () => {
        const before = new Set(doc().sources.map((s) => s.id));
        if (
          !(await command('create-local-source', {
            name: name.control.value.trim(),
          }))
        )
          return;
        const added = doc().sources.find(
          (s) =>
            !before.has(s.id) &&
            s.type === 'inline' &&
            s.name === name.control.value.trim(),
        );
        if (added) {
          currentNodeSource = added.id;
          nodeSearch = '';
          nodeLimit = 40;
          nodesPage();
        }
      });
      localForm.lastElementChild.addEventListener('click', () => {
        localForm.hidden = true;
        createGroup.focus();
      });
      a.insertBefore(localForm, create);
    }
    if (
      currentNodeSource &&
      !doc().sources.some((s) => s.id === currentNodeSource)
    )
      currentNodeSource = '';
    const selectSource = select(
      '节点来源',
      [['', '全部来源'], ...orderedSources().map((s) => [s.id, s.name])],
      currentNodeSource,
    );
    const search = input('搜索节点名称、协议或地址', nodeSearch),
      list = el('div');
    search.control.placeholder = '搜索节点';
    search.control.setAttribute('aria-label', '搜索节点名称、协议或地址');
    const canDiscard = () =>
      (!ctx.hasDirtyForm?.(list) &&
        ![...pendingForms].some((form) => list.contains(form))) ||
      confirm('放弃未应用的节点表单修改？');
    selectSource.control.onchange = () => {
      if (!canDiscard()) {
        selectSource.control.value = currentNodeSource;
        return;
      }
      currentNodeSource = selectSource.control.value;
      for (const picker of a.querySelectorAll('[data-local-destination]')) {
        if (!ctx.hasDirtyForm(picker.form))
          picker.value =
            doc().sources.find(
              (s) => s.id === currentNodeSource && s.type === 'inline',
            )?.id ??
            ctx.defaultLocal()?.id ??
            '';
      }
      nodeLimit = 40;
      draw();
    };
    const filters = el('div', undefined, 'filter-bar');
    filters.append(
      selectSource.wrap,
      search.wrap,
      button('同步', async () => {
        if (!canDiscard()) return;
        const selected = doc().sources.filter(
            (s) => !currentNodeSource || s.id === currentNodeSource,
          ),
          failed = [];
        for (const source of selected) {
          try {
            const data = await inspectNode('inspect-node-source', source.id);
            ctx.setCatalog(source.id, data.nodes);
          } catch {
            failed.push(source.name);
          }
        }
        await ctx.refreshNodeStatuses?.();
        draw();
        ctx.notify(
          failed.length
            ? '部分来源读取失败，保留已有列表：' + failed.join('、')
            : '节点列表已刷新，草稿与在线订阅均不变。',
        );
      }),
    );
    filters.lastElementChild.title = '重新读取所选来源的节点和用量';
    const batch = el('section', undefined, 'node-batch');
    batch.hidden = true;
    batch.setAttribute('aria-label', '已选节点操作');
    const summary = el('div', undefined, 'batch-summary');
    const count = el('strong');
    count.setAttribute('aria-live', 'polite');
    const actions = el('div', undefined, 'batch-buttons');
    const selectAll = check('全选筛选结果', false);
    const listStatus = el('small');
    const listTools = el('div', undefined, 'node-selection');
    listTools.append(selectAll.wrap, listStatus);
    let matched = [];
    const keyOf = ({ source, node }) => source.id + ':' + node.id;
    function plainButton(label, work) {
      const b = el('button', label, 'secondary');
      b.type = 'button';
      b.onclick = work;
      return b;
    }
    function closeBatchEditor() {
      const form = batch.querySelector('form');
      if (form) {
        form.remove();
        discardFormsWithin(form);
      }
      actions.hidden = false;
    }
    function selectRows(items, checked) {
      for (const item of items) {
        if (checked) picked.set(keyOf(item), item);
        else picked.delete(keyOf(item));
      }
      syncSelection();
    }
    const includesReadOnly = () =>
      [...picked.values()].some((item) => item.source.type !== 'inline');
    function syncSelection() {
      if (!ctx.composition) return;
      const totals = new Map();
      let selected = 0;
      for (const item of matched) {
        const id = item.source.id;
        if (!totals.has(id)) totals.set(id, { total: 0, checked: 0 });
        const group = totals.get(id);
        group.total++;
        if (picked.has(keyOf(item))) {
          selected++;
          group.checked++;
        }
      }
      const setCheck = (control, n, total) => {
        control.checked = total > 0 && n === total;
        control.indeterminate = n > 0 && n < total;
        control.disabled = !total;
      };
      setCheck(selectAll.control, selected, matched.length);
      for (const control of list.querySelectorAll('[data-pick-group]')) {
        const group = totals.get(control.dataset.pickGroup);
        setCheck(control, group?.checked ?? 0, group?.total ?? 0);
      }
      for (const row of list.querySelectorAll('.node-row')) {
        row.querySelector('.node-pick').checked = picked.has(
          row.dataset.sourceId + ':' + row.dataset.nodeId,
        );
      }
      batch.hidden = !picked.size;
      if (!picked.size) closeBatchEditor();
      const outside = picked.size - selected;
      count.textContent =
        '已选 ' +
        picked.size +
        ' 个节点' +
        (outside ? '（筛选外 ' + outside + ' 个）' : '');
      remove.disabled = includesReadOnly();
      remove.title = remove.disabled
        ? '包含只读节点，请使用停用'
        : '删除所选本地节点';
      restriction.hidden = !remove.disabled;
    }
    selectAll.control.onchange = () =>
      selectRows(matched, selectAll.control.checked);
    const clear = plainButton('取消选择', () => {
      picked.clear();
      syncSelection();
    });
    summary.append(count, clear);
    async function applyBatch(operation, value = '') {
      if (!picked.size) return;
      if (
        operation === 'delete' &&
        (includesReadOnly() ||
          !confirm(
            '删除选中的 ' +
              picked.size +
              ' 个本地节点并解除编辑引用？已发布内容暂不改变。',
          ))
      )
        return;
      await command('batch-nodes', {
        operation,
        value,
        tags: value
          .split(/[,，\n]/u)
          .map((item) => item.trim())
          .filter(Boolean),
        nodes: [...picked.values()].map(({ source, node }) => ({
          sourceId: source.id,
          nodeId: node.id,
          name: source.nodeNames?.[node.id] ?? node.name,
        })),
      });
    }
    function editBatch(operation) {
      const form = el('form');
      const tags = operation === 'tags';
      const value = input(tags ? '标签（逗号分隔，留空清除）' : '名称前缀');
      value.control.required = !tags;
      form.append(value.wrap);
      submit(form, tags ? '保存标签' : '添加前缀', () =>
        applyBatch(operation, value.control.value),
      );
      form.lastElementChild.addEventListener('click', closeBatchEditor);
      actions.hidden = true;
      batch.append(form);
      value.control.focus({ preventScroll: true });
    }
    const remove = button('删除', () => applyBatch('delete'));
    remove.classList.add('danger');
    const restriction = el(
      'small',
      '含只读节点，无法批量删除。',
      'batch-restriction',
    );
    actions.append(
      button('停用', () => applyBatch('disable')),
      button('恢复', () => applyBatch('enable')),
      plainButton('改标签', () => editBatch('tags')),
      plainButton('加前缀', () => editBatch('prefix')),
      remove,
    );
    batch.append(summary, actions, restriction);
    list.className = 'node-list';
    if (ctx.composition) {
      a.append(filters);
      list.id = 'sources-view';
      host.append(listTools, list, batch);
    } else a.append(filters, list);
    function draw(incremental = false) {
      const target = incremental ? el('div') : list;
      if (!incremental) {
        list.replaceChildren();
        discardFormsWithin(list);
      }
      const ordered = orderedSources();
      if (picked.size) {
        const remaining = new Set(picked.keys());
        for (const source of ordered)
          for (const node of catalog()[source.id] ?? []) {
            const key = source.id + ':' + node.id;
            if (remaining.delete(key)) picked.set(key, { source, node });
          }
        for (const key of remaining) picked.delete(key);
      }
      const selectedSources = ordered.filter(
          (s) => !currentNodeSource || s.id === currentNodeSource,
        ),
        missing = selectedSources.filter((s) => !catalog()[s.id]);
      if (missing.length && !ctx.composition)
        note(
          target,
          '尚未读取：' +
            missing.map((s) => s.name).join('、') +
            '。可点击刷新节点列表；不要求先将来源加入版本。',
        );
      const key = nodeSearch.trim().toLowerCase();
      const conflicts = new Map(
        (ctx.getNodeConflicts?.() ?? []).map((item) => [item.nodeId, item]),
      );
      const found = selectedSources
        .flatMap((source) =>
          (catalog()[source.id] ?? []).map((node) => ({ source, node })),
        )
        .filter(({ source, node }) =>
          [
            node.name,
            source.nodeNames?.[node.id],
            source.name,
            ...(source.nodeTags?.[node.id] ?? []),
            node.protocol,
            node.server,
            node.port,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(key),
        );
      const ignoredCount = found.filter(({ node }) =>
        conflicts.has(node.id),
      ).length;
      matched = found;
      listStatus.textContent =
        '显示 ' +
        Math.min(found.length, nodeLimit) +
        ' / ' +
        found.length +
        ' 个节点' +
        (ignoredCount ? ' · ' + ignoredCount + ' 个重复项' : '');
      if (!found.length && (nodeSearch || !ctx.composition))
        note(
          target,
          nodeSearch
            ? '没有匹配的节点，可清空搜索条件。'
            : '暂无节点。可直接新增、粘贴链接，或到来源管理添加订阅；无需创建本地集合。',
        );
      if (
        ctx.composition &&
        !ctx.defaultLocal() &&
        !key &&
        !currentNodeSource
      ) {
        const placeholder = el('section', undefined, 'source-tile');
        placeholder.append(
          el('h3', '本地维护 · 默认分组'),
          el('p', '首次添加节点后保存到项目。', 'hint'),
          groupCreateButton(placeholder, { name: '本地维护' }),
        );
        target.append(placeholder);
      }
      const groups = new Map(selectedSources.map((s) => [s, []]));
      for (const item of found) groups.get(item.source).push(item);
      let remaining = nodeLimit;
      const offsets = new Map(selectedSources.map((s) => [s, 0]));
      // Distribute the page budget so one large upstream cannot bury the other groups.
      while (remaining > 0) {
        const before = remaining;
        for (const [source, items] of groups) {
          const n = offsets.get(source);
          if (n < items.length) {
            offsets.set(source, n + 1);
            remaining--;
            if (!remaining) break;
          }
        }
        if (remaining === before) break;
      }
      for (const [source, items] of groups) {
        if (key && !items.length) continue;
        if (ctx.composition) {
          const header = ctx.sourceCard(
            source,
            ordered.indexOf(source),
            ordered,
            groupCreateButton,
          );
          const selectGroup = el('input');
          selectGroup.type = 'checkbox';
          selectGroup.dataset.pickGroup = source.id;
          selectGroup.setAttribute('aria-label', '全选本组：' + source.name);
          selectGroup.title = '选择本组全部匹配节点，包括尚未展开的节点';
          selectGroup.onchange = () =>
            selectRows(
              matched.filter((item) => item.source.id === source.id),
              selectGroup.checked,
            );
          header.querySelector('.source-symbol').before(selectGroup);
          target.append(header);
          if (items.length > offsets.get(source))
            header.append(
              el(
                'p',
                '本组显示 ' +
                  offsets.get(source) +
                  ' / ' +
                  items.length +
                  ' 个节点，可用顶部来源筛选单独查看。',
                'hint empty-group',
              ),
            );
          if (!items.length && source.type === 'inline')
            header.append(
              el('p', '分组为空，可直接在此组新增节点。', 'hint empty-group'),
            );
        }
        for (const { node } of items.slice(0, offsets.get(source))) {
          const row = el('div', undefined, 'node-row'),
            actions = el('div', undefined, 'mini-actions');
          row.dataset.sourceId = source.id;
          row.dataset.nodeId = node.id;
          if (ctx.composition) {
            const c = check(
              '选择节点：' + (source.nodeNames?.[node.id] ?? node.name),
              picked.has(source.id + ':' + node.id),
            );
            c.control.onchange = () => {
              if (c.control.checked)
                picked.set(source.id + ':' + node.id, { source, node });
              else picked.delete(source.id + ':' + node.id);
              syncSelection();
            };
            c.control.setAttribute(
              'aria-label',
              '选择节点：' + (source.nodeNames?.[node.id] ?? node.name),
            );
            c.control.className = 'node-pick';
            row.append(c.control);
          }
          const r = resolve(),
            selection = r.nodeSelection;
          const disabled = source.disabledNodeIds?.includes(node.id);
          const conflict = conflicts.get(node.id);
          if (conflict) {
            row.classList.add('node-duplicate');
            row.dataset.duplicate = 'true';
            row.append(el('span', '重复 · 已忽略', 'badge duplicate-badge'));
          }
          const included =
            !disabled &&
            !conflict &&
            r.sourceIds.includes(source.id) &&
            (!selection?.sourceIds ||
              selection.sourceIds.includes(source.id)) &&
            (!selection?.nodeIds || selection.nodeIds.includes(node.id)) &&
            !selection?.excludeNodeIds?.includes(node.id);
          if (!ctx.composition)
            row.append(
              el(
                'span',
                source.name +
                  (source.metered ? ' · 收费来源' : '') +
                  (source.type === 'inline' ? ' · 可编辑' : ' · 只读'),
                'badge',
              ),
              el(
                'span',
                included ? '当前版本已选中（草稿）' : '当前版本未选中',
                'badge' + (included ? ' custom' : ''),
              ),
            );
          const label =
            source.nodeNames?.[node.id] ??
            (source.namePrefix ?? '') + node.name;
          if (conflict)
            row.append(
              el(
                'p',
                '通用配置因冲突已忽略；保留：' +
                  conflict.winnerNames.join('、') +
                  '。输出订阅只选择本节点时仍可使用。',
                'hint',
              ),
            );
          row.append(
            el('h3', label),
            el(
              'p',
              [
                node.protocol,
                node.server && node.server + ':' + node.port,
                disabled
                  ? '已停用（所有版本）'
                  : conflict
                    ? '因冲突未启用'
                    : '已启用',
              ]
                .filter(Boolean)
                .join(' · '),
            ),
          );
          for (const tag of (source.nodeTags?.[node.id] ?? []).slice(0, 12))
            row.append(el('span', tag, 'badge'));
          const groupRefs = [
            ...doc().policyGroups,
            ...doc().profiles.flatMap((p) => p.policyGroupOverrides ?? []),
          ].filter((group) => group.nodeIds?.includes(node.id));
          const versionRefs = doc().profiles.filter((item) =>
            resolve(item.id).nodeSelection?.nodeIds?.includes(node.id),
          );
          if (groupRefs.length || versionRefs.length)
            row.append(
              el(
                'p',
                '显式引用：' +
                  [
                    ...new Set([
                      ...groupRefs.map((g) => g.name),
                      ...versionRefs.map((p) => p.name),
                    ]),
                  ].join('、'),
                'hint',
              ),
            );
          const edit = el('div');
          const overrides = el('div', undefined, 'inline-panel');
          overrides.hidden = true;
          const toggle = el('button', '名称与策略覆盖', 'secondary');
          toggle.type = 'button';
          toggle.setAttribute('aria-expanded', 'false');
          let shown = false;
          toggle.onclick = () => {
            overrides.hidden = !overrides.hidden;
            toggle.setAttribute('aria-expanded', String(!overrides.hidden));
            if (overrides.hidden || shown) return;
            shown = true;
            const naming = el('form'),
              name = input(
                '自定义名称（留空恢复来源默认名）',
                source.nodeNames?.[node.id] ?? '',
              );
            naming.append(name.wrap);
            const tags = input(
              '标签（逗号分隔）',
              (source.nodeTags?.[node.id] ?? []).join(', '),
            );
            if (ctx.composition) naming.append(tags.wrap);
            submit(naming, '保存节点别名', () =>
              command(ctx.composition ? 'save-node-metadata' : 'save-naming', {
                sourceId: source.id,
                nodeId: node.id,
                name: name.control.value,
                ...(ctx.composition
                  ? {
                      tags: tags.control.value
                        .split(/[,，\n]/u)
                        .map((item) => item.trim())
                        .filter(Boolean),
                    }
                  : {}),
              }),
            );
            overrides.append(naming);
            const r = resolve();
            if (r.sourceIds.includes(source.id)) {
              const existing = doc()
                .assignmentRules.filter(
                  (rule) =>
                    r.assignmentRuleIds.includes(rule.id) &&
                    rule.matcher.type === 'all' &&
                    rule.matcher.expressions.some(
                      (m) => m.type === 'node-id' && m.ids.includes(node.id),
                    ),
                )
                .sort((a, b) => b.priority - a.priority)[0];
              const group = select(
                ctx.composition
                  ? '此节点优先加入策略组'
                  : '仅本版：节点优先分配',
                [['', '恢复来源默认分配'], ...groupOptions()],
                existing?.actions.find((a) => a.type === 'add-to-group')
                  ?.groupId ?? '',
              );
              const f = el('form');
              f.append(group.wrap);
              submit(
                f,
                ctx.composition ? '保存节点策略' : '保存本版节点策略',
                () =>
                  command('node-policy', {
                    sourceId: source.id,
                    nodeId: node.id,
                    groupId: group.control.value,
                  }),
              );
              overrides.append(f);
            }
          };
          actions.append(
            button(
              source.type === 'inline' ? '查看 / 编辑' : '查看 / 复制为本地',
              async () => {
                if (edit.children.length) {
                  edit.hidden = !edit.hidden;
                  return;
                }
                const detail = await inspectNode(
                  'inspect-node',
                  source.id,
                  node.id,
                );
                nodeEditor(edit, source, JSON.parse(detail.nodeDetails), node);
              },
            ),
            button(disabled ? '恢复节点' : '停用节点', () => {
              if (
                !disabled &&
                !confirm(
                  '停用此节点会影响所有版本的下次发布，当前线上订阅不变。继续？',
                )
              )
                return;
              return command('toggle-node', {
                sourceId: source.id,
                nodeId: node.id,
                enabled: !!disabled,
              });
            }),
          );
          if (source.type === 'inline')
            actions.append(
              button('删除节点', () => {
                if (
                  !confirm(
                    '删除「' +
                      label +
                      '」并移除它在白名单和策略组中的显式引用？已发布订阅不会立即改变。',
                  )
                )
                  return;
                return command('delete-node', {
                  sourceId: source.id,
                  nodeId: node.id,
                  detach: true,
                });
              }),
            );
          if (source.type === 'inline')
            actions.lastElementChild.classList.add('danger');
          actions.prepend(toggle);
          if (!ctx.composition) {
            const configure = el('a', '调整当前版本输出范围');
            configure.href = '#versions';
            actions.append(configure);
          }
          row.prepend(row.querySelector('h3'));
          if (ctx.composition) row.prepend(row.querySelector('.node-pick'));
          row.append(actions, overrides, edit);
          row.dataset.liveKey = source.id + ':' + node.id;
          row._liveVersion = JSON.stringify([
            row.textContent,
            node.revision,
            picked.has(source.id + ':' + node.id),
            doc().policyGroups.map((group) => [group.id, group.name]),
            doc().assignmentRules,
          ]);
          target.append(row);
        }
      }
      if (found.length > nodeLimit)
        target.append(
          button('再显示 40 个', () => {
            if (!canDiscard()) return;
            nodeLimit += 40;
            draw();
          }),
        );
      if (incremental) ctx.reconcileRows(list, [...target.children]);
      syncSelection();
    }
    refreshVisible = () => {
      if (
        currentNodeSource &&
        !doc().sources.some((source) => source.id === currentNodeSource)
      )
        currentNodeSource = '';
      selectSource.control.replaceChildren(
        ...[
          ['', '全部来源'],
          ...doc().sources.map((source) => [source.id, source.name]),
        ].map(([id, name]) => {
          const option = el('option', name);
          option.value = id;
          return option;
        }),
      );
      selectSource.control.value = currentNodeSource;
      for (const picker of host.querySelectorAll('[data-local-destination]')) {
        const value = picker.value;
        picker.replaceChildren(
          ...destinationOptions().map(([id, name]) => new Option(name, id)),
        );
        picker.value = [...picker.options].some((o) => o.value === value)
          ? value
          : (ctx.defaultLocal()?.id ?? '');
      }
      draw(true);
    };
    let queryTimer;
    search.control.oninput = () => {
      clearTimeout(queryTimer);
      queryTimer = setTimeout(() => {
        if (
          search.control.isConnected &&
          search.control.value !== nodeSearch &&
          !pendingForms.size
        )
          search.control.onchange();
      }, 180);
    };
    search.control.onchange = () => {
      clearTimeout(queryTimer);
      if (search.control.value === nodeSearch) return;
      if (!canDiscard()) {
        search.control.value = nodeSearch;
        return;
      }
      nodeSearch = search.control.value;
      nodeLimit = 40;
      draw();
    };
    draw();
  }

  return {
    render: nodesPage,
    refresh: () => refreshVisible?.(),
    showSource(id) {
      currentNodeSource = id;
      nodeSearch = '';
      nodeLimit = 40;
    },
  };
}
`;
