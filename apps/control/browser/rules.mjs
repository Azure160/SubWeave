/* global confirm, document */
import {
  field,
  btn,
  box,
  el,
  label,
  select,
  message,
  pager,
  moveTo,
  dialog,
} from './controls.mjs';
import { diagnose, policyTable, lineError, matchers } from './diagnostics.mjs';

const size = 50;
export function mountRules(
  ctx,
  { group, choices, targets, exception, common },
) {
  const { root } = ctx,
    policy = policyTable(targets);
  const initial = (group?.rules ?? []).map(policy.line).join('\n');
  const title = group?.name ?? (exception ? '本订阅例外' : '自定义分流');
  const name = field('规则组名称', 'text', title);
  const origin = select('新规则组默认位置', [
    ['custom', '放在现有规则之前'],
    ['template', '放在现有规则之后'],
  ]);
  const heading = box('sw-bar', btn('← 返回', ctx.close), name);
  if (choices?.length > 1) {
    const picker = select(
      '切换规则组',
      choices.map((g) => [
        g.id,
        g.name + ' · ' + (g.ruleCount ?? g.rules.length) + ' 条',
      ]),
    );
    picker.value = group.id;
    picker.onchange = () => {
      const next = choices.find((g) => g.id === picker.value);
      picker.value = group.id;
      if (next && next !== group) ctx.switchGroup(next);
    };
    heading.append(picker);
  }
  if (!group && !exception) heading.append(origin);
  root.append(
    heading,
    el(
      'p',
      'hint',
      common
        ? '正在编辑共享配置，引用本组的订阅会跟随变化。'
        : '仅调整当前订阅的草稿，发布后生效。',
    ),
  );
  const tableBtn = btn('表格', () => switchView(false)),
    codeBtn = btn('文本', () => switchView(true));
  const undo = btn('撤销', () => restore(back, forward)),
    redo = btn('重做', () => restore(forward, back));
  const add = btn('新增规则', () => edit(-1));
  const mode = box('sw-switch', tableBtn, codeBtn);
  const audit = btn('检查整条路由', () => {
    const physical = lines.flatMap((text, i) =>
      text.trim() && !text.trim().startsWith('#') ? [i] : [],
    );
    ctx.audit(
      {
        id: group?.id,
        ...(dirty()
          ? {
              name: name.value.trim(),
              rules: raw,
              origin: origin.value,
              exception: !!exception,
            }
          : {}),
      },
      (n) => reveal(physical[n - 1]),
    );
  });
  const tools = box('sw-bar', mode, undo, redo, add, audit);
  const find = field('查找组内规则', 'search'),
    jump = field('行号', 'number');
  jump.min = 1;
  async function pasteRules(text) {
    const current = cm;
    if (!current || !ctx.active()) return;
    try {
      const { extractRules, mappedText } = await import('/rule-import.js');
      if (disposed || current !== cm || !ctx.active()) return;
      const { rows, skipped } = extractRules(text);
      const target = select('规则出口', [
        ['', '保留每行的出口'],
        ...policy.options,
      ]);
      const insertion = select('加入方式', [
        ['cursor', '插入光标处或替换选区'],
        ['replace', '替换整组规则'],
      ]);
      const info = el(
        'p',
        'hint',
        '共 ' +
          rows.length +
          ' 条规则' +
          (skipped ? '，跳过 ' + skipped + ' 条组外兜底 MATCH' : '') +
          '。只提取规则，其他配置不会导入。',
      );
      const sample = el('pre', 'sw-import-sample');
      const preview = () => {
        sample.textContent = mappedText(rows.slice(0, 3), target.value);
      };
      preview();
      target.onchange = preview;
      dialog(
        root,
        '加入规则',
        [info, label('规则出口', target), label('加入方式', insertion), sample],
        '加入草稿',
        () => {
          if (!disposed && cm === current)
            cm.insertRules(
              mappedText(rows, target.value),
              insertion.value === 'replace',
            );
        },
      );
    } catch (e) {
      if (!disposed) ctx.error(e.message);
    }
  }
  const readFile = btn('打开文件', () => {
    const picker = el('input');
    picker.type = 'file';
    picker.accept = '.yaml,.yml,.txt,text/plain';
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) return ctx.error('文件不能超过 8 MiB。');
      try {
        await pasteRules(await file.text());
      } catch {
        ctx.error('读取失败，请检查文件。');
      }
    };
    picker.click();
  });
  const findCode = btn('查找替换', () => cm?.search());
  const bulk = box('sw-bar');
  const jumpTo = () => {
    const n = Number(jump.value);
    if (Number.isInteger(n) && n > 0 && n <= lines.length) reveal(n - 1);
    else ctx.error('请输入 1 至 ' + lines.length + ' 的原行号。');
  };
  jump.onkeydown = (e) => {
    if (e.key === 'Enter') jumpTo();
  };
  const bar = box(
    'sw-bar',
    find,
    findCode,
    readFile,
    box('sw-jump', jump, btn('跳转', jumpTo)),
  );
  const notice = box('sw-notice');
  notice.setAttribute('aria-live', 'polite');
  const body = box('sw-scroll sw-rules'),
    error = message(ctx),
    count = el('span', 'sw-count');
  const save = btn('保存草稿', submit, '');
  const pages = pager(size, (n) => {
    start = n;
    table();
    body.scrollTop = 0;
  });
  const help = el(
    'small',
    'hint',
    '可直接粘贴 YAML 或逐行规则。空行和 # 注释不会保存。Alt + ↑ / ↓ 移动选中行，Ctrl + 空格补全。',
  );
  root.append(
    tools,
    bar,
    bulk,
    notice,
    body,
    pages.nav,
    error,
    box('sw-bar sw-foot', count, save),
    help,
  );
  let raw = initial,
    lines = [],
    shown = [],
    start = 0,
    cm,
    loading = false,
    disposed = false,
    problem = 0,
    issues = [],
    flags = new Map(),
    validCount = 0,
    timer,
    codeStart = '';
  const selected = new Set(),
    back = [],
    forward = [];
  function push(stack, s) {
    if (stack.at(-1) !== s) stack.push(s);
    if (stack.length > 20) stack.shift();
  }
  function dirty() {
    return (
      raw !== initial ||
      name.value !== title ||
      (!group && origin.value !== 'custom')
    );
  }
  function refresh() {
    ctx.dirty(dirty());
    undo.disabled = loading || !(cm?.canUndo() || back.length);
    redo.disabled = loading || !(cm?.canRedo() || forward.length);
    audit.disabled =
      !!timer ||
      loading ||
      !name.value.trim() ||
      !validCount ||
      issues.some((p) => p.severity === 'error');
    save.disabled =
      !!timer ||
      loading ||
      !name.value.trim() ||
      !validCount ||
      issues.some((p) => p.severity === 'error') ||
      !dirty();
    count.textContent =
      (cm
        ? validCount + ' 条规则'
        : shown.length + ' / ' + lines.length + ' 行') +
      (dirty() ? ' · 未保存' : '');
  }
  ctx.refresh = refresh;
  ctx.destroy = () => {
    disposed = true;
    clearTimeout(timer);
    cm?.destroy();
  };
  name.oninput = origin.onchange = refresh;
  function submit() {
    if (save.disabled) return;
    if (
      issues.length &&
      !confirm(
        '有 ' +
          issues.length +
          ' 条重复或可能被覆盖的规则。确认保留这些规则并保存？',
      )
    )
      return;
    ctx.error('');
    return ctx.save(exception ? 'save-exceptions' : 'save-rule-group', {
      ...(group ? { id: group.id } : {}),
      name: name.value.trim(),
      rules: raw,
      ...(!group && !exception ? { origin: origin.value } : {}),
    });
  }
  function check() {
    clearTimeout(timer);
    timer = undefined;
    lines = raw.split('\n');
    const result = diagnose(lines, policy.targets);
    issues = result.issues;
    validCount = result.count;
    flags = new Map(issues.map((issue) => [issue.i, issue]));
    problem = Math.max(
      0,
      issues.findIndex((x) => x.severity === 'error'),
    );
    cm?.diagnose(issues);
    showProblem();
    refresh();
  }
  function showProblem() {
    notice.replaceChildren();
    notice.hidden = !issues.length;
    if (!issues.length) return;
    const errors = issues.filter((x) => x.severity === 'error').length;
    const item = issues[problem];
    const stats = [
      errors ? errors + ' 处错误' : '',
      issues.length > errors ? issues.length - errors + ' 条警告' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    notice.classList.toggle('is-warning', !errors);
    notice.append(
      el('strong', '', stats),
      el('span', '', '第 ' + (item.i + 1) + ' 行 · ' + item.message),
      btn('定位', () => reveal(item.i)),
      btn('下一处', () => {
        problem = (problem + 1) % issues.length;
        showProblem();
        reveal(issues[problem].i);
      }),
    );
  }
  function restore(src, dest) {
    if (cm) {
      if (src === back ? cm.undo() : cm.redo()) return;
      leaveCode();
    }
    if (!src.length) return;
    push(dest, raw);
    raw = src.pop();
    selected.clear();
    refreshTable();
  }
  function leaveCode() {
    if (!cm) return;
    if (codeStart !== raw) push(back, codeStart);
    cm.destroy();
    cm = undefined;
    clearTimeout(timer);
    timer = undefined;
  }
  function refreshTable() {
    modeState();
    check();
    table();
  }
  function modeState() {
    tableBtn.setAttribute('aria-pressed', String(!cm));
    codeBtn.setAttribute('aria-pressed', String(!!cm));
    find.hidden = !!cm;
    findCode.hidden = readFile.hidden = help.hidden = !cm;
    pages.nav.hidden = !!cm;
    bulk.hidden = !!cm || !selected.size;
    body.classList.toggle('is-code', !!cm);
    add.hidden = !!cm;
  }
  async function switchView(wantCode) {
    if (loading || wantCode === !!cm) return;
    if (!wantCode) {
      const i = cm.line();
      leaveCode();
      refreshTable();
      reveal(i);
      return;
    }
    loading = true;
    refresh();
    codeBtn.textContent = '加载中…';
    ctx.error('');
    try {
      const { mountCode } = await import('/code-editor.js');
      if (!ctx.active() || disposed) return;
      codeStart = raw;
      const focus = shown[start] ?? 0;
      body.replaceChildren();
      body.scrollTop = 0;
      cm = mountCode(body, raw, {
        matchers,
        pasteRules,
        complete: policy.options.map(([id]) => id),
        change(text) {
          raw = text;
          forward.length = 0;
          ctx.error('');
          selected.clear();
          notice.hidden = true;
          clearTimeout(timer);
          timer = setTimeout(check, 180);
          refresh();
        },
      });
      modeState();
      check();
      if (focus) cm.reveal(focus);
    } catch {
      if (disposed) return;
      leaveCode();
      refreshTable();
      ctx.error('文本编辑器加载失败，已保留草稿，可以继续使用表格。');
    } finally {
      loading = false;
      codeBtn.textContent = '文本';
      if (!disposed) refresh();
    }
  }
  function reveal(i) {
    ctx.error('');
    if (cm) {
      cm.reveal(i);
      return;
    }
    if (!shown.includes(i)) {
      find.value = '';
      table();
    }
    const n = shown.indexOf(i);
    if (n < 0) return;
    start = Math.floor(n / size) * size;
    table();
    const row = body.querySelector('[data-line="' + (i + 1) + '"]');
    row?.scrollIntoView({ block: 'center' });
    row?.classList.add('sw-highlight');
  }
  function change(a, i) {
    push(back, raw);
    forward.length = 0;
    raw = a.join('\n');
    selected.clear();
    check();
    table();
    reveal(Math.min(i, lines.length - 1));
  }
  function move(indices) {
    moveTo(
      root,
      indices.length === 1
        ? '当前为第 ' + (indices[0] + 1) + ' 行'
        : '按原顺序整体移动 ' + indices.length + ' 行',
      lines.length - indices.length + 1,
      (to) => {
        const ids = new Set(indices),
          remaining = lines.filter((_, i) => !ids.has(i));
        change(
          remaining.slice(0, to).concat(
            indices.map((i) => lines[i]),
            remaining.slice(to),
          ),
          to,
        );
      },
    );
  }
  function selection() {
    const pick = body.querySelector('.sw-head input');
    const part = shown.slice(start, start + size),
      n = part.filter((i) => selected.has(i)).length;
    pick.checked = n > 0 && n === part.length;
    pick.indeterminate = n > 0 && !pick.checked;
    bulk.hidden = !selected.size;
    bulk.replaceChildren();
    if (selected.size)
      bulk.append(
        btn('移动 ' + selected.size + ' 行', () =>
          move([...selected].sort((a, b) => a - b)),
        ),
        btn('清空选择', () => {
          selected.clear();
          table();
        }),
      );
  }
  function table() {
    const q = find.value.trim().toLowerCase();
    shown = [];
    lines.forEach((s, i) => {
      if (!q || s.toLowerCase().includes(q)) shown.push(i);
    });
    if (start >= shown.length) start = 0;
    const part = shown.slice(start, start + size);
    const all = field('选择本页', 'checkbox');
    all.onchange = () => {
      for (const i of part) {
        if (all.checked) selected.add(i);
        else selected.delete(i);
      }
      table();
    };
    const head = box(
      'sw-rule sw-head',
      all,
      ...['行号', '类型', '匹配值', '目标策略', '操作'].map((t) =>
        el('span', '', t),
      ),
    );
    const rows = part.map((i) => {
      const issue = flags.get(i),
        s = lines[i].trim(),
        [kind, value, target, flag] = s.split(',').map((x) => x.trim());
      const check = field('选择第 ' + (i + 1) + ' 行', 'checkbox');
      check.checked = selected.has(i);
      const val = box('sw-val', el('span', '', value ?? ''));
      if (flag) val.append(el('small', '', flag));
      if (issue) val.append(el('small', '', issue.message));
      const tools = box(
        'sw-row-tools',
        btn('编辑', () => edit(i)),
        btn('移动', () => move([i])),
      );
      const row = box(
        'sw-rule sw-entry',
        check,
        el('span', 'sw-index', String(i + 1)),
        el('span', 'sw-match', kind || '空行'),
        val,
        el('span', 'sw-target', target ?? ''),
        tools,
      );
      row.dataset.line = String(i + 1);
      if (issue) row.classList.add('sw-line-' + issue.severity);
      check.onchange = () => {
        if (check.checked) selected.add(i);
        else selected.delete(i);
        selection();
      };
      row.ondblclick = (e) => {
        if (!e.target.closest('button,input')) edit(i);
      };
      return row;
    });
    body.replaceChildren(head, ...rows);
    if (!rows.length) body.append(el('p', 'hint', '没有匹配的规则。'));
    pages.update(start, shown.length);
    selection();
    refresh();
  }
  function edit(i) {
    const adding = i < 0;
    const text = field(
      '规则内容',
      'text',
      adding ? 'DOMAIN,,DIRECT' : lines[i],
    );
    const type = select('匹配类型', [
      ['', '选择类型'],
      ...matchers.map((m) => [m, m]),
    ]);
    const dest = select('目标策略', [['', '选择策略'], ...policy.options]);
    const note = el('small', '');
    const items = [
      label('规则内容', text),
      label('匹配类型', type),
      label('目标策略', dest),
      note,
    ];
    const remove = btn('删除本行', () => {
      if (confirm('确认从草稿移除第 ' + (i + 1) + ' 行？')) {
        const a = lines.slice();
        a.splice(i, 1);
        d.close();
        change(a, i);
      }
    });
    if (!adding) items.push(remove);
    const { d, ok } = dialog(
      root,
      adding ? '新增规则' : '编辑第 ' + (i + 1) + ' 行',
      items,
      '应用到草稿',
      () => {
        const a = raw ? lines.slice() : [],
          pos = adding ? a.length : i;
        a[pos] = text.value.trim();
        change(a, pos);
      },
    );
    const validate = () => {
      const fields = text.value.split(',').map((x) => x.trim());
      type.value = fields[0];
      dest.value = fields[2] ?? '';
      const error = lineError(fields, policy.targets);
      note.textContent = error ?? '格式检查通过';
      note.classList.toggle('sw-error', !!error);
      ok.disabled = !!error;
    };
    function set(n, v) {
      if (!v) return;
      const fields = text.value.split(',');
      fields[n] = v;
      text.value = fields.join(',');
      validate();
    }
    text.oninput = validate;
    type.onchange = () => set(0, type.value);
    dest.onchange = () => set(2, dest.value);
    validate();
  }
  find.oninput = () => {
    start = 0;
    table();
    body.scrollTop = 0;
  };
  modeState();
  refreshTable();
}

export function orderDialog(host, groups, independent, save) {
  const order = groups.slice();
  const note = el(
    'p',
    'hint',
    independent
      ? '从上到下匹配。组内规则顺序不变，统一兜底始终在最后。'
      : '当前按优先层排列，自定义规则在前，只能在同一层内移动。',
  );
  const list = box('sw-order');
  const allowed = (a, b) =>
    !!a &&
    !!b &&
    (independent || (a.origin === 'custom') === (b.origin === 'custom'));
  function draw() {
    list.replaceChildren(
      ...order.map((group, i) => {
        function move(to) {
          if (!allowed(group, order[to])) return;
          order.splice(to, 0, ...order.splice(i, 1));
          draw();
          list.children[to].scrollIntoView({ block: 'nearest' });
        }
        const up = btn('上移', () => move(i - 1)),
          down = btn('下移', () => move(i + 1));
        up.disabled = !allowed(group, order[i - 1]);
        down.disabled = !allowed(group, order[i + 1]);

        const pos = btn('第 ' + (i + 1) + ' 位', () => {
          const next = field('目标位置', 'number', i + 1);
          next.min = 1;
          next.max = order.length;
          next.required = true;
          next.oninput = () => next.setCustomValidity('');
          dialog(d, '移动规则组', [label(group.name, next)], '移动', () => {
            const j = Number(next.value) - 1;
            if (!allowed(group, order[j])) {
              next.setCustomValidity('请在相同优先层内移动');
              next.reportValidity();
              return false;
            }
            move(j);
          });
          next.select();
        });
        pos.title = '移动到指定位置';
        return box(
          'sw-group-row',
          el(
            'strong',
            '',
            group.name + (group.onlineSourceId ? ' · 在线' : ''),
          ),
          pos,
          up,
          down,
        );
      }),
    );
  }
  draw();
  const { d } = dialog(host, '调整组顺序', [note, list], '保存组顺序', () => {
    if (order.every((g, i) => g === groups[i])) return;
    if (
      order.some((g, i) => g.onlineSourceId && g !== groups[i]) &&
      !confirm('在线规则的优先级将改变，确认保存？')
    )
      return false;
    save(order.map((g) => g.id));
  });
  d.classList.add('sw-editor', 'sw-groups');
}

export function showRouteAudit(report, locate) {
  const { errors, warnings, findings, notes, count, groupCount, draftId } =
    report;
  const modal = el('dialog', 'sw-dialog sw-audit');
  modal.setAttribute('aria-label', '路由检查结果');
  const list = box('sw-audit-list');
  const header = box(
    'sw-audit-heading',
    el('h3', '', '路由检查结果'),
    btn('关闭', () => modal.close()),
  );
  const summary = el(
    'strong',
    '',
    groupCount +
      ' 组 · ' +
      count +
      ' 条规则 · ' +
      errors +
      ' 处错误 · ' +
      warnings +
      ' 条警告',
  );
  const note = el(
    'p',
    'hint',
    '按当前配置的匹配顺序和本地快照检查，不保存草稿，不测试实时连通性。',
  );
  if (!findings.length)
    list.append(
      el(
        'p',
        'sw-audit-good',
        notes.length ? '已检查的部分未发现冲突。' : '未发现冲突。',
      ),
    );
  for (const item of findings) {
    const row = box('sw-audit-row sw-audit-' + item.severity);
    const where = item.place;
    const details = box('sw-audit-detail');
    details.append(
      el(
        'strong',
        '',
        (item.severity === 'error' ? '错误' : '警告') +
          (where ? ' · ' + where.name + ' · 第 ' + where.line + ' 行' : ''),
      ),
      el('div', '', item.message),
    );
    row.append(details);
    if (locate && draftId && where?.groupId === draftId)
      row.append(
        btn('定位', () => {
          modal.close();
          locate(where.line);
        }),
      );
    list.append(row);
  }
  if (findings.length < errors + warnings)
    list.append(el('p', 'hint', '仅展示前 ' + findings.length + ' 处。'));
  if (notes.length)
    list.prepend(
      box(
        'sw-audit-note',
        el('strong', '', '检查范围'),
        ...notes.map((text) => el('div', '', text)),
      ),
    );
  modal.append(header, summary, note, list);
  modal.onclose = () => modal.remove();
  document.body.append(modal);
  modal.showModal();
}
