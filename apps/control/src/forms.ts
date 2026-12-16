/** 无第三方脚本的 Schema 驱动配置表单；只使用 DOM/textContent，不插入用户 HTML。 */
export const FORMS_JS = String.raw`
const names = {
  id: '标识',
  name: '名称',
  publicationId: '独立订阅标识',
  extends: '继承 Profile',
  sourceIds: '信息源选择',
  assignmentRuleIds: '节点分配规则选择',
  policyGroupIds: '策略组选择',
  trafficRuleIds: '自有路由规则选择',
  trafficRuleSourceIds: '外部名单选择',
  settings: '客户端设置',
  operation: '列表操作',
  values: '标识列表',
  priority: '优先级（大数优先）',
  matcher: '匹配条件',
  actions: '执行动作',
  terminal: '命中后停止后续分配',
  groupId: '策略组标识',
  groupIds: '嵌套策略组',
  nodeIds: '节点标识',
  builtIns: '内置出口',
  emptyFallback: '空组兜底',
  url: 'URL',
  interval: '检测间隔（秒）',
  tolerance: '容差（毫秒）',
  strategy: '负载策略',
  value: '匹配值',
  targetGroupId: '目标策略组',
  targetBuiltIn: '内置目标',
  noResolve: '不进行 DNS 解析',
  format: '名单格式',
  file: '文件路径',
  content: '内容',
  type: '类型',
  metered: '收费计量',
  staleIfErrorSeconds: '失效回退期限（秒）',
  quotaGuard: '额度保护',
  warnUsedBasisPoints: '用量警告阈值（万分比）',
  maxUsedBasisPoints: '最大用量（万分比）',
  minRemainingBytes: '最少剩余字节',
  minValiditySeconds: '最少有效秒数',
  action: '处理方式',
  sourceId: '来源',
  mode: '去重模式',
  customFields: '自定义去重字段',
  resolutions: '冲突处理',
  conflictKey: '冲突键',
  winnerSourceId: '优先来源',
  operator: '运算符',
  expressions: '组合条件',
  expression: '条件',
  keys: '节点连接键',
  protocols: '协议',
  servers: '主机',
  ports: '端口',
  tags: '标签',
  tag: '标签',
  template: '命名模板',
};
const categories = {
  sources: '信息源编辑',
  profiles: 'Profile 与继承',
  policyGroups: '策略组',
  assignmentRules: '节点分配与兜底',
  trafficRules: '自有路由规则',
  trafficRuleSources: '外部域名 / IP 名单',
  merge: '去重与冲突处理',
  outputs: '发布输出格式',
};
const elem = (tag, text) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  return e;
};
export function mountEditor(host, schema, getDocument, apply, run) {
  const deref = (s) => {
    while (s?.$ref) {
      s = s.$ref
        .split('/')
        .slice(1)
        .reduce(
          (v, k) => v?.[k.replace(/~1/g, '/').replace(/~0/g, '~')],
          schema,
        );
    }
    return s || {};
  };
  const initial = (s) => {
    s = deref(s);
    if (s.default !== undefined) return structuredClone(s.default);
    if (s.const !== undefined) return s.const;
    if (s.enum) return s.enum[0];
    if (s.anyOf || s.oneOf) return initial((s.anyOf || s.oneOf)[0]);
    if (s.type === 'object')
      return Object.fromEntries(
        (s.required || []).map((k) => [k, initial(s.properties?.[k] || {})]),
      );
    if (s.type === 'array') return [];
    if (s.type === 'boolean') return false;
    if (s.type === 'integer' || s.type === 'number')
      return Math.max(0, s.minimum || 0);
    return '';
  };
  function field(raw, value, depth = 0) {
    const s = deref(raw),
      box = elem('div');
    box.className = 'schema-field';
    if (depth > 24) {
      const t = elem('textarea');
      t.value = JSON.stringify(value, null, 2);
      box.append(t);
      return { box, read: () => JSON.parse(t.value) };
    }
    const variants = s.anyOf || s.oneOf;
    if (variants) {
      const select = elem('select');
      let child;
      variants.forEach((v, i) => {
        const d = deref(v);
        select.append(
          new Option(String(d.properties?.type?.const || d.type || i), i),
        );
      });
      let index = variants.findIndex((v) => {
        const d = deref(v);
        return d.properties?.type?.const
          ? value?.type === d.properties.type.const
          : d.type === typeof value;
      });
      if (index < 0) index = 0;
      select.value = String(index);
      const slot = elem('div');
      const draw = (v) => {
        child = field(variants[Number(select.value)], v, depth + 1);
        slot.replaceChildren(child.box);
      };
      select.onchange = () => draw(initial(variants[Number(select.value)]));
      draw(value);
      box.append(select, slot);
      return { box, read: () => child.read() };
    }
    if (s.const !== undefined) {
      box.append(elem('span', String(s.const)));
      return { box, read: () => s.const };
    }
    if (s.enum) {
      const input = elem('select');
      s.enum.forEach((v) => input.append(new Option(String(v), String(v))));
      if (value !== undefined) input.value = String(value);
      box.append(input);
      return { box, read: () => s.enum.find((v) => String(v) === input.value) };
    }
    if (s.type === 'object' && s.properties) {
      const children = [];
      for (const [key, prop] of Object.entries(s.properties)) {
        const required = (s.required || []).includes(key),
          entry = elem('details');
        entry.open = required || value?.[key] !== undefined;
        const summary = elem('summary', names[key] || key);
        entry.append(summary);
        const enabled = elem('input');
        enabled.type = 'checkbox';
        enabled.setAttribute('aria-label', '启用' + (names[key] || key));
        enabled.checked = required || value?.[key] !== undefined;
        enabled.disabled = required;
        const label = elem('label', required ? '必填' : '启用此项');
        label.prepend(enabled);
        entry.append(label);
        const nested = elem('div');
        let child;
        const draw = () => {
          nested.replaceChildren();
          child = undefined;
          if (enabled.checked) {
            child = field(prop, value?.[key] ?? initial(prop), depth + 1);
            nested.append(child.box);
            child.box
              .querySelectorAll(
                'input:not([aria-label]),select:not([aria-label]),textarea:not([aria-label])',
              )
              .forEach((input) =>
                input.setAttribute('aria-label', names[key] || key),
              );
          }
        };
        enabled.onchange = draw;
        draw();
        entry.append(nested);
        children.push({ key, enabled, read: () => child?.read() });
        box.append(entry);
      }
      return {
        box,
        read: () =>
          Object.fromEntries(
            children
              .filter((c) => c.enabled.checked)
              .map((c) => [c.key, c.read()]),
          ),
      };
    }
    if (s.type === 'array') {
      const entries = Array.isArray(value) ? structuredClone(value) : [],
        list = elem('div'),
        children = [];
      const draw = () => {
        list.replaceChildren();
        children.length = 0;
        entries.forEach((v, i) => {
          const row = elem('fieldset'),
            legend = elem('legend', String(i + 1)),
            child = field(s.items || {}, v, depth + 1);
          const del = elem('button', '删除'),
            up = elem('button', '上移');
          del.type = up.type = 'button';
          del.className = up.className = 'secondary';
          const capture = () => {
            children.forEach((c, j) => {
              entries[j] = c.read();
            });
          };
          del.onclick = () => {
            capture();
            entries.splice(i, 1);
            draw();
          };
          up.onclick = () => {
            capture();
            if (i > 0) {
              [entries[i - 1], entries[i]] = [entries[i], entries[i - 1]];
              draw();
            }
          };
          row.append(legend, child.box, up, del);
          children.push(child);
          list.append(row);
        });
      };
      const add = elem('button', '添加一项');
      add.type = 'button';
      add.className = 'secondary';
      add.onclick = () => {
        children.forEach((c, i) => {
          entries[i] = c.read();
        });
        entries.push(initial(s.items || {}));
        draw();
      };
      draw();
      box.append(list, add);
      return { box, read: () => children.map((c) => c.read()) };
    }
    if (s.type === 'boolean') {
      const input = elem('input');
      input.type = 'checkbox';
      input.checked = value === true;
      box.append(input);
      return { box, read: () => input.checked };
    }
    if (s.type === 'integer' || s.type === 'number') {
      const input = elem('input');
      input.type = 'number';
      input.step = s.type === 'integer' ? '1' : 'any';
      if (s.minimum !== undefined) input.min = s.minimum;
      if (s.maximum !== undefined) input.max = s.maximum;
      input.value = value ?? initial(s);
      box.append(input);
      return {
        box,
        read: () => {
          if (!input.checkValidity() || input.value === '')
            throw new Error('数字输入无效');
          return Number(input.value);
        },
      };
    }
    if (!s.type || s.type === 'object') {
      const input = elem('textarea');
      input.rows = 6;
      input.value = JSON.stringify(value ?? {}, null, 2);
      box.append(elem('p', '扩展配置使用 JSON；不会执行其中的代码。'), input);
      return { box, read: () => JSON.parse(input.value) };
    }
    const input = elem(s.maxLength > 2048 ? 'textarea' : 'input');
    if (input.tagName === 'TEXTAREA') input.rows = 5;
    input.value = value ?? '';
    if (s.maxLength) input.maxLength = s.maxLength;
    box.append(input);
    return { box, read: () => input.value };
  }
  const category = elem('select'),
    selection = elem('select'),
    slot = elem('div'),
    applyButton = elem('button', '应用到待保存配置'),
    remove = elem('button', '删除此项');
  remove.className = 'secondary';
  let editor, originalId;
  category.setAttribute('aria-label', '配置分类');
  selection.setAttribute('aria-label', '配置项');
  for (const [id, label] of Object.entries(categories))
    category.append(new Option(label, id));
  const draw = () => {
    const key = category.value,
      doc = getDocument();
    let s = schema.properties[key],
      value;
    if (key === 'merge' || key === 'outputs') {
      value = doc[key] ?? (key === 'merge' ? {} : ['mihomo']);
      originalId = undefined;
      remove.hidden = true;
    } else {
      const item = doc[key]?.find((v) => v.id === selection.value);
      value = item;
      originalId = item?.id;
      s = deref(s).items;
      remove.hidden = !item;
    }
    editor = field(s, value ?? initial(s));
    slot.replaceChildren(editor.box);
  };
  const reload = () => {
    const key = category.value,
      selected = selection.value;
    selection.hidden = key === 'merge' || key === 'outputs';
    selection.replaceChildren(new Option('＋ 新建', ''));
    if (!selection.hidden)
      for (const item of Array.isArray(getDocument()[key])
        ? getDocument()[key]
        : [])
        selection.append(
          new Option(
            item.name ? item.name + ' · ' + item.id : item.id,
            item.id,
          ),
        );
    selection.value = [...selection.options].some((o) => o.value === selected)
      ? selected
      : '';
    draw();
  };
  category.onchange = () => {
    selection.value = '';
    reload();
  };
  selection.onchange = draw;
  applyButton.onclick = () =>
    run(async () => {
      const value = editor.read();
      if (category.value === 'merge' || category.value === 'outputs')
        await apply({ [category.value]: value });
      else
        await apply({
          entity: {
            collection: category.value,
            ...(originalId ? { originalId } : {}),
            value,
          },
        });
      reload();
    });
  remove.onclick = () =>
    run(async () => {
      if (!confirm('删除后可能留下引用；请编译检查所有发布 Profile。继续？'))
        return;
      await apply({
        entity: { collection: category.value, originalId, remove: true },
      });
      reload();
    });
  host.replaceChildren(category, selection, slot, applyButton, remove);
  reload();
  return reload;
}
`;
