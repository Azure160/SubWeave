import {
  el,
  box,
  btn,
  field,
  select,
  message,
  moveTo,
  pager,
} from './controls.mjs';

export function mountNames(ctx, profile, nodes, included, sources, view) {
  const root = ctx.root,
    byId = new Map(nodes.map((n) => [n.id, n])),
    aliases = profile.nodeNameOverrides ?? {},
    saved = profile.nodeOrder ?? [];
  const defaults = [...included].sort((a, b) => a.localeCompare(b, 'en'));
  const hidden = saved.filter((id) => !included.has(id));
  const missing = Object.keys(aliases).filter((id) => !included.has(id));
  const initial = [
    ...new Set([...saved.filter((id) => included.has(id)), ...defaults]),
  ];
  const edits = new Map(),
    history = [];
  let order = initial,
    custom = !!saved.length,
    drag = null,
    start = view.start ?? 0;
  const search = field('搜索原名、别名或地址', 'search', view.query ?? '');
  search.placeholder = '搜索节点';
  const filter = select('筛选节点', [
    ['all', '全部节点'],
    ['alias', '已改名'],
    ['pending', '已修改'],
    ['missing', '不在当前范围'],
  ]);
  filter.value = view.filter ?? 'all';
  const list = box('sw-scroll'),
    count = el('span', 'sw-count'),
    error = message(ctx);
  const undo = btn('撤销', () => {
    history.pop()?.();
    draw();
  });
  const reset = btn('恢复默认顺序', () => {
    rememberOrder();
    custom = false;
    order = defaults;
    start = 0;
    draw();
  });
  reset.classList.add('sw-reset');
  const cancel = btn('取消修改', () => {
    history.length = 0;
    edits.clear();
    order = initial;
    custom = !!saved.length;
    draw();
  });
  const save = btn(
    '保存草稿',
    () => {
      view.scroll = list.scrollTop;
      ctx.save('save-subscription-nodes', {
        names: [...edits].map(([nodeId, name]) => ({ nodeId, name })),
        ...(moved() ? { nodeOrder: custom ? [...order, ...hidden] : [] } : {}),
      });
    },
    '',
  );
  const pages = pager(50, (n) => {
    start = n;
    draw();
    list.scrollTop = 0;
  });
  root.append(
    box('sw-bar', search, filter, reset),
    el('p', 'hint', '别名留空跟随通用名称。按完整列表移动。'),
    list,
    pages.nav,
    error,
    box('sw-bar sw-foot', count, undo, cancel, save),
  );
  if (missing.length)
    root.append(
      el(
        'p',
        'hint',
        missing.length +
          ' 个已改名节点暂不可用或不在本订阅范围。可清空别名，不参与排序。',
      ),
    );
  const name = (id) => edits.get(id) ?? aliases[id] ?? '';
  function moved() {
    return (
      custom !== !!saved.length || order.some((id, i) => id !== initial[i])
    );
  }
  function mark() {
    const dirty = edits.size > 0 || moved();
    count.textContent = dirty
      ? edits.size + ' 个名称已改' + (moved() ? ' · 顺序已改' : '')
      : order.length + ' 个候选节点 · ' + (custom ? '自定义顺序' : '默认顺序');
    undo.disabled = !history.length;
    reset.disabled = !custom;
    cancel.disabled = save.disabled = !dirty;
    ctx.dirty(dirty);
  }
  ctx.refresh = mark;
  function remember(fn) {
    history.push(fn);
    if (history.length > 60) history.shift();
  }
  function rememberOrder() {
    const prior = order,
      flag = custom;
    remember(() => {
      order = prior;
      custom = flag;
    });
  }
  function setName(id, value) {
    if (value === (aliases[id] ?? '')) edits.delete(id);
    else edits.set(id, value);
    mark();
  }
  function move(id, to) {
    const from = order.indexOf(id);
    if (from < 0 || from === to) return;
    rememberOrder();
    order = order.slice();
    order.splice(from, 1);
    order.splice(to, 0, id);
    custom = true;
    if (!search.value && filter.value === 'all')
      start = Math.floor(to / 50) * 50;
    draw();
    list
      .querySelector('[data-order-id="' + id + '"]')
      ?.scrollIntoView({ block: 'nearest' });
  }
  function draw() {
    const q = search.value.trim().toLowerCase(),
      positions = new Map(order.map((id, i) => [id, i]));
    const rows = order.concat(missing).filter((id) => {
      const node = byId.get(id);
      if (filter.value === 'alias' && !name(id)) return false;
      if (
        filter.value === 'pending' &&
        !edits.has(id) &&
        (!included.has(id) || initial[positions.get(id)] === id)
      )
        return false;
      if (filter.value === 'missing' && included.has(id)) return false;
      return (
        !q ||
        [id, node?.label, node?.server, name(id)].some((v) =>
          v?.toLowerCase().includes(q),
        )
      );
    });
    if (start >= rows.length) start = 0;
    Object.assign(view, { start, query: search.value, filter: filter.value });
    pages.update(start, rows.length);
    const header = box(
      'sw-node sw-head',
      ...['顺序', '通用名称 / 来源', '本订阅名称', '位置'].map((t) =>
        el('span', '', t),
      ),
    );
    const visible = rows.slice(start, start + 50).map((id) => {
      const node = byId.get(id),
        i = positions.get(id),
        available = i !== undefined;
      const original = node?.label ?? '暂不可用 · ' + id.slice(0, 8);
      const alias = field('本订阅名称（' + original + '）', 'text', name(id));
      alias.maxLength = 256;
      alias.placeholder = '跟随通用名称';
      const pos = el('span', 'sw-grip', available ? '⠿ ' + (i + 1) : '—');
      const source = node
        ? [sources.get(node.sourceId), node.server + ':' + node.port].join(
            ' · ',
          )
        : id;
      const info = box(
        'sw-id',
        el('strong', '', original),
        el('small', '', available ? source : '范围外 · ' + source),
      );
      const moveButton = btn('移动', () =>
        moveTo(
          root,
          (name(id) || original) + ' · 第 ' + (i + 1) + ' 位',
          order.length,
          (to) => move(id, to),
        ),
      );
      moveButton.disabled = !available;
      const row = box('sw-node sw-entry', pos, info, alias, moveButton);
      row.dataset.nodeId = id;
      if (available) {
        row.dataset.orderId = id;
        pos.draggable = true;
        pos.title = '拖动调整发布顺序';
        pos.ondragstart = (e) => {
          drag = id;
          e.dataTransfer.setData('text/plain', id);
        };
        pos.ondragend = () => {
          drag = null;
        };
        row.ondragover = (e) => {
          if (drag) {
            e.preventDefault();
            row.classList.add('sw-over');
          }
        };
        row.ondragleave = () => row.classList.remove('sw-over');
        row.ondrop = (e) => {
          e.preventDefault();
          row.classList.remove('sw-over');
          if (drag) move(drag, i);
          drag = null;
        };
      }
      const status = () => {
        row.classList.toggle('sw-modified', edits.has(id));
        info.firstChild.classList.toggle('sw-alias', !!name(id));
      };
      let first = true;
      alias.onfocus = () => {
        first = true;
      };
      alias.oninput = () => {
        if (first) {
          const before = name(id);
          remember(() => setName(id, before));
          first = false;
        }
        setName(id, alias.value);
        status();
      };
      status();
      return row;
    });
    list.replaceChildren(header, ...visible);
    if (!rows.length) list.append(el('p', 'hint', '没有匹配的节点。'));
    mark();
  }
  search.oninput = filter.onchange = () => {
    start = 0;
    draw();
    list.scrollTop = 0;
  };
  draw();
  list.scrollTop = view.scroll ?? 0;
}
