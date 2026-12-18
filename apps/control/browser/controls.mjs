/* global document, Option */
export function el(tag, cls = '', text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
export function box(cls, ...kids) {
  const node = el('div', cls);
  node.append(...kids);
  return node;
}
export function btn(label, work, cls = 'secondary') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.onclick = work;
  return b;
}
export function field(name, type = 'text', value = '') {
  const n = el('input');
  n.type = type;
  n.value = value;
  n.placeholder = name;
  n.setAttribute('aria-label', name);
  return n;
}
export function select(name, choices) {
  const n = el('select');
  n.setAttribute('aria-label', name);
  for (const [value, title] of choices) n.append(new Option(title, value));
  return n;
}
export function label(name, child) {
  const node = el('label', '', name);
  node.append(child);
  return node;
}
export function message(ctx) {
  const error = el('div', 'sw-error');
  error.setAttribute('role', 'alert');
  ctx.error = (text) => {
    error.textContent = text;
  };
  return error;
}
export function dialog(root, title, items, action, submit) {
  const d = el('dialog', 'sw-dialog'),
    f = el('form');
  const ok = el('button', '', action);
  ok.type = 'submit';
  f.append(
    el('h3', '', title),
    ...items,
    box(
      'sw-bar sw-right',
      btn('取消', () => d.close()),
      ok,
    ),
  );
  d.append(f);
  root.append(d);
  f.onsubmit = (e) => {
    e.preventDefault();
    if (submit() !== false) d.close();
  };
  d.onclose = () => d.remove();
  d.showModal();
  return { d, ok };
}
export function moveTo(root, info, max, apply) {
  const pos = field('目标位置', 'number', 1);
  pos.min = 1;
  pos.max = max;
  pos.required = true;
  dialog(
    root,
    '移动到指定位置',
    [
      el('p', 'hint', info),
      label('移动后从第几位开始（1–' + max + '）', pos),
      el('small', '', '按完整列表计算位置，筛选不影响顺序。'),
    ],
    '移动',
    () => apply(Number(pos.value) - 1),
  );
  pos.select();
}
export function pager(size, go) {
  let offset = 0,
    count = 0;
  const show = el('span', 'sw-count'),
    prev = btn('上一页', () => go(offset - size)),
    next = btn('下一页', () => go(offset + size));
  const nav = box('sw-pages', prev, show, next);
  return {
    nav,
    update(start, n) {
      count = n;
      offset = start;
      nav.hidden = n <= size;
      show.textContent =
        offset + 1 + '–' + Math.min(offset + size, count) + ' / ' + count;
      prev.disabled = !offset;
      next.disabled = offset + size >= count;
    },
  };
}
