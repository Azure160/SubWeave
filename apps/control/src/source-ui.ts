export const SOURCES_JS = String.raw`
export function createSourcePage(ui) {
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
    fileField,
    command,
    doc,
    catalog,
    resolve,
    groupOptions,
    targets,
    openSourceNodes,
  } = ui;
  function materials() {
    const host = q('#materials-view');
    host.replaceChildren();
    const a = article(
        host,
        '导入基础配置',
        '整份迁入自己的策略、路由和客户端设置，会替换项目草稿；原始文件不修改。接入外部模板请使用“添加来源”。',
      ),
      details = el('details');
    details.append(el('summary', '选择已有 Clash / Mihomo 配置作为基础'));
    const f = el('form'),
      name = input('基础素材名称', '我的基础配置'),
      raw = area('基础 YAML 内容');
    fileField(f, '选择基础配置文件', (text, file) => {
      raw.control.value = text;
      name.control.value = file.replace(/\.[^.]+$/, '');
    });
    f.append(name.wrap, raw.wrap);
    submit(f, '导入为基础草稿', async () => {
      if (
        !confirm(
          '替换当前项目草稿？已发布订阅不会自动撤销；需要保留的旧项目请先下载备份。',
        )
      )
        return;
      await command('import-base', {
        name: name.control.value,
        template: raw.control.value,
      });
    });
    details.append(f);
    a.append(details);
    const b = article(
        host,
        '添加来源',
        '接入订阅或导入配置模板。此处只管理输入；节点到节点管理，规则到路由方案。单个节点可直接在节点管理新增。',
      ),
      form = el('form'),
      n = input('素材名称'),
      kind = select(
        '输入方式',
        [
          ['url', '远程订阅 / 模板 URL'],
          ['file', '本地文件'],
          ['inline', '粘贴配置模板'],
        ],
        'url',
      ),
      url = input('订阅 / 模板 URL', '', 'url'),
      content = area('素材内容'),
      prefix = input('默认节点前缀（可留空）'),
      attach = check('同时把节点来源加入当前版本', false),
      group = select('新节点默认加入的本地策略组', [
        ['', '暂不分配'],
        ...groupOptions(),
      ]),
      rules = check('同时启用此素材的规则模块', false),
      target = select('模板规则映射目标', targets()),
      metered = check('收费计量订阅（各机场分别展示额度）', false);
    let prefixEdited = false,
      location = '';
    if (groupOptions().length) group.control.value = groupOptions()[0][0];
    prefix.control.oninput = () => (prefixEdited = true);
    n.control.oninput = () => {
      if (!prefixEdited) prefix.control.value = n.control.value + ' · ';
    };
    form.append(n.wrap, kind.wrap, url.wrap);
    const file = fileField(form, '选择素材文件', (text, filename) => {
      content.control.value = text;
      location = filename;
      if (!n.control.value) {
        n.control.value = filename.replace(/\.[^.]+$/, '');
        if (!prefixEdited) prefix.control.value = n.control.value + ' · ';
      }
    });
    form.append(
      content.wrap,
      prefix.wrap,
      attach.wrap,
      group.wrap,
      metered.wrap,
      rules.wrap,
      target.wrap,
    );
    function update() {
      url.wrap.hidden = kind.control.value !== 'url';
      file.wrap.hidden = kind.control.value !== 'file';
      content.wrap.hidden = kind.control.value === 'url';
      metered.wrap.hidden = kind.control.value !== 'url';
      target.wrap.hidden = !rules.control.checked;
      group.wrap.hidden = !attach.control.checked;
    }
    kind.control.onchange = update;
    rules.control.onchange = update;
    attach.control.onchange = update;
    update();
    note(
      form,
      'URL 节点自动更新。模板规则按同名策略导入为快照；URL + 明确本地目标可动态更新规则。外部 MATCH、DNS、控制器与策略组不接管本地配置。',
    );
    submit(form, '导入素材', () =>
      command('import-material', {
        name: n.control.value,
        ...(kind.control.value === 'url'
          ? { url: url.control.value }
          : { template: content.control.value, location }),
        prefix: prefix.control.value,
        attach: attach.control.checked,
        groupId: attach.control.checked ? group.control.value : '',
        includeRules: rules.control.checked,
        ruleTarget: target.control.value,
        metered: metered.control.checked,
      }),
    );
    b.append(form);
    const c = article(
      host,
      '已接入的来源',
      '来源只负责提供内容和更新。来源存在不代表已选入订阅；来源前缀与更新地址全项目共享。',
    );
    for (const source of doc().sources) {
      const card = el('div', undefined, 'material-card');
      card.append(
        el('h3', source.name),
        el(
          'span',
          source.type === 'url' ? '远程自动更新' : '本地快照 / 文件',
          'badge',
        ),
        el(
          'span',
          (catalog()[source.id]?.length ?? '未读取') + ' 个节点',
          'badge',
        ),
      );
      card.dataset.sourceId = source.id;
      card.append(
        el(
          'p',
          '当前被 ' +
            doc().profiles.filter((p) => {
              const r = resolve(p.id);
              return (
                r.sourceIds.includes(source.id) &&
                (!r.nodeSelection?.sourceIds ||
                  r.nodeSelection.sourceIds.includes(source.id))
              );
            }).length +
            ' 个版本选择',
          'hint',
        ),
      );
      card.append(
        button('删除未引用来源', () => {
          if (
            confirm(
              '从草稿中删除来源「' +
                source.name +
                '」及其节点？仍被版本或策略组引用时会拒绝。',
            )
          )
            return command('delete-source', { sourceId: source.id });
        }),
      );
      const material = doc().materials.find(
        (material) => material.sourceId === source.id,
      );
      if (material?.ruleGroupIds.length)
        note(
          card,
          '已提取独立规则模块：' +
            material.ruleGroupIds
              .map(
                (id) =>
                  doc().trafficRuleGroups.find((group) => group.id === id)
                    ?.name ?? id,
              )
              .join('、') +
            '。请到“路由方案”选择是否启用。',
        );
      if (material?.ruleTemplate) {
        const mapping = select('待映射规则的本地出口', [
          ...groupOptions(),
          ...['DIRECT', 'REJECT'].map((value) => [value, value]),
        ]);
        note(
          card,
          '此素材包含规则，但原目标无法映射；规则暂未启用。选择本地出口后提取为备用规则模块。',
        );
        const mappingForm = el('form');
        mappingForm.append(mapping.wrap);
        submit(mappingForm, '映射并提取规则模块', () =>
          command('extract-material-rules', {
            materialId: material.id,
            target: mapping.control.value,
          }),
        );
        card.append(mappingForm);
      }
      const settings = el('details');
      settings.append(el('summary', '来源设置（名称、前缀与更新地址）'));
      let settingsDrawn = false;
      settings.ontoggle = () => {
        if (!settings.open || settingsDrawn) return;
        settingsDrawn = true;
        const form = el('form'),
          name = input('素材名称', source.name);
        const raw =
          source.type === 'url'
            ? input('订阅 URL', source.url, 'url')
            : undefined;
        const prefix = input('默认名称前缀', source.namePrefix ?? '');
        const metered = check('收费计量订阅', source.metered === true);
        form.append(name.wrap);
        form.append(prefix.wrap);
        if (raw) form.append(raw.wrap);
        if (source.type === 'url') form.append(metered.wrap);
        submit(form, '应用素材修改', () =>
          command('save-source', {
            sourceId: source.id,
            name: name.control.value,
            prefix: prefix.control.value,
            ...(raw
              ? { url: raw.control.value, metered: metered.control.checked }
              : {}),
          }),
        );
        note(
          form,
          '本地节点内容请在节点管理编辑。修改远程地址后需刷新并预览；独立规则模块不会被自动替换。',
        );
        settings.append(form);
      };
      card.append(settings);
      if (resolve().sourceIds.includes(source.id)) {
        const fallbackForm = el('form');
        const fallback = select('新增节点默认策略', groupOptions());
        const existing = [...doc().assignmentRules]
          .filter(
            (rule) =>
              resolve().assignmentRuleIds.includes(rule.id) &&
              rule.matcher.type === 'source' &&
              rule.matcher.sourceIds.includes(source.id),
          )
          .sort((a, b) => b.priority - a.priority)[0];
        const gid = existing?.actions.find(
          (a) => a.type === 'add-to-group',
        )?.groupId;
        if (gid) fallback.control.value = gid;
        fallbackForm.append(fallback.wrap);
        submit(fallbackForm, '应用默认策略', () =>
          command('source-default', {
            sourceId: source.id,
            groupId: fallback.control.value,
          }),
        );
        card.append(fallbackForm);
      }
      const openNodes = el('a', '查看来源节点');
      openNodes.href = '#nodes';
      openNodes.onclick = (event) => openSourceNodes(source.id, event);
      card.append(openNodes);
      c.append(card);
    }
    a.classList.add('setup-card');
    host.append(a);
  }

  function ruleOnlyMaterials(host) {
    const materials = doc().materials.filter((material) => !material.sourceId);
    if (!materials.length) return;
    const a = article(
      host,
      '独立规则素材',
      '只含规则的模板不会创建空节点模块。先完成本地出口映射，再到路由菜单选择启用。',
    );
    for (const material of materials) {
      const card = el('div', undefined, 'material-card');
      card.append(el('h3', material.name));
      if (material.ruleTemplate) {
        const target = select('规则素材的本地出口', [
          ...groupOptions(),
          ['DIRECT', 'DIRECT'],
          ['REJECT', 'REJECT'],
        ]);
        const mappingForm = el('form');
        mappingForm.append(target.wrap);
        submit(mappingForm, '映射并提取规则模块', () =>
          command('extract-material-rules', {
            materialId: material.id,
            target: target.control.value,
          }),
        );
        card.append(mappingForm);
      } else
        note(
          card,
          '规则模块已提取：' +
            material.ruleGroupIds
              .map(
                (id) =>
                  doc().trafficRuleGroups.find((group) => group.id === id)
                    ?.name ?? id,
              )
              .join('、'),
        );
      a.append(card);
    }
  }

  return {
    render() {
      materials();
      ruleOnlyMaterials(q('#materials-view'));
    },
  };
}
`;
