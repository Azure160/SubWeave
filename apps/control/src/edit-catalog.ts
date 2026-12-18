/** Discoverable command examples, not a second implementation of project validation. */
const command = (
  description: string,
  fields: string,
  example: Record<string, unknown>,
) => ({ description, fields, example });

export const EDIT_CATALOG = {
  workflow:
    'MCP 优先 subweave_read 分页取得当前 etag 和真实 ID，再通过 subweave_api_request POST /api/composition（建议 compact=true），body.action 选择下面的操作。REST 或完整编辑使用 GET /api/composition。不要使用示例占位 ID。默认编辑通用配置；编辑某份订阅需 scope=subscription、profileId。节点连接和来源只能在通用配置维护；订阅可单独覆盖节点输出名称。写入带 etag；仅保存草稿，不自动发布。创建后的资源 ID 可再次按资源查询；完整约束见 GET /api/schema。',
  operations: {
    'enable-composition': command(
      '旧项目迁移到通用配置，保留订阅身份',
      'baseId?: 起点订阅 ID',
      {},
    ),
    'preview-import': command(
      '导入前检查，不保存；返回 importPreview.digest',
      'name; template 或 url; kind=parts|base; nodes/policies/rules?: boolean; settingKeys?: string[]; prefix?; conflictPolicy=none|ip|ip-port; ruleTarget?: 本地策略 ID 或内置出口',
      {
        name: '外部节点',
        url: 'https://example.com/nodes.yaml',
        kind: 'parts',
        nodes: true,
        policies: false,
        rules: false,
        settingKeys: [],
        conflictPolicy: 'ip',
      },
    ),
    'apply-import': command(
      '应用刚检查的导入；内容和选择变化须重查',
      '与 preview-import 相同的字段，加 digest；kind=base 需 confirmReplace=true，会替换通用配置',
      {
        name: '外部节点',
        url: 'https://example.com/nodes.yaml',
        kind: 'parts',
        nodes: true,
        policies: false,
        rules: false,
        settingKeys: [],
        conflictPolicy: 'ip',
        digest: '<预览摘要>',
      },
    ),
    'save-subscription-nodes': command(
      '一次保存本订阅名称和顺序。仅更新列出的别名，空名称恢复默认，省略顺序则保持原顺序。',
      'scope=subscription; profileId; names: {nodeId,name}[]; nodeOrder?: 稳定节点 ID 数组，空数组恢复默认',
      {
        scope: 'subscription',
        profileId: '<订阅ID>',
        names: [{ nodeId: '<节点ID>', name: '主用' }],
      },
    ),
    'save-subscription-node-order': command(
      '设置本订阅的发布节点顺序；不改变节点范围，空数组恢复默认',
      'scope=subscription; profileId; nodeOrder: 按顺序排列的稳定节点 ID 数组，未列出的节点追加在末尾',
      { scope: 'subscription', profileId: '<订阅ID>', nodeOrder: ['<节点ID>'] },
    ),
    'save-subscription-node-name': command(
      '覆盖单个节点在本订阅中的输出名称；留空恢复默认，不改变通用节点、去重或策略匹配',
      'scope=subscription; profileId; nodeId: 稳定节点ID; name: 文本，空字符串恢复默认',
      {
        scope: 'subscription',
        profileId: '<订阅ID>',
        nodeId: '<节点ID>',
        name: '香港主用',
      },
    ),
    'add-personal-nodes': command(
      '新增本地维护节点，可接收协议链接、YAML 或结构化单节点',
      'nodes: 内容，或 proxy: Mihomo 节点对象；sourceId?: 本地来源 ID（省略使用默认分组）；groupId?: 策略组 ID；confirmAttachSource?: 确认重新加入已有节点的分组',
      {
        proxy: {
          name: '本地节点',
          type: 'ss',
          server: 'node.example.com',
          port: 443,
          cipher: 'aes-128-gcm',
          password: '<节点密码>',
        },
      },
    ),
    'inspect-node-source': command('显式读取来源的节点目录', 'sourceId', {
      sourceId: '<来源ID>',
    }),
    'inspect-node': command(
      '显式读取单个节点原始字段，含敏感凭据',
      'sourceId; nodeId',
      { sourceId: '<来源ID>', nodeId: '<节点ID>' },
    ),
    'save-node': command(
      '新增或修改本地节点；远程节点须复制到本地',
      'sourceId; nodeId?: 修改目标；proxy: Mihomo 节点对象；detach?: 允许解除旧引用',
      {
        sourceId: '<本地来源ID>',
        nodeId: '<节点ID>',
        proxy: {
          name: '改名',
          type: 'ss',
          server: 'node.example.com',
          port: 443,
          cipher: 'aes-128-gcm',
          password: '<节点密码>',
        },
      },
    ),
    'delete-node': command(
      '删除本地节点，存在引用时默认拒绝',
      'sourceId; nodeId; detach?: 明确解除引用',
      { sourceId: '<来源ID>', nodeId: '<节点ID>', detach: true },
    ),
    'toggle-node': command(
      '启停节点，不删除来源内容',
      'sourceId; nodeId; enabled: boolean',
      { sourceId: '<来源ID>', nodeId: '<节点ID>', enabled: false },
    ),
    'save-node-metadata': command(
      '设置显示别名和标签；空名称恢复原名',
      'sourceId; nodeId; name; tags?: string[]',
      {
        sourceId: '<来源ID>',
        nodeId: '<节点ID>',
        name: '我的节点',
        tags: ['香港'],
      },
    ),
    'batch-nodes': command(
      '批量启停、前缀、标签或删除',
      'nodes: {sourceId,nodeId}[]; operation=enable|disable|prefix|tags|delete; value?: 前缀；tags?: string[]',
      {
        nodes: [{ sourceId: '<来源ID>', nodeId: '<节点ID>' }],
        operation: 'disable',
      },
    ),
    'save-naming': command(
      '来源名称前缀或单节点别名',
      'sourceId; prefix?; nodeId?; name?',
      { sourceId: '<来源ID>', prefix: '外部 · ' },
    ),
    'create-local-source': command('创建可独立维护的本地节点来源', 'name', {
      name: '本地节点',
    }),
    'save-source': command(
      '修改来源属性和冲突策略，不改动原始重复行',
      'sourceId; name; prefix?; URL 来源必须传 url、metered；conflictPolicy=none|ip|ip-port；inline 来源可传 template',
      {
        sourceId: '<来源ID>',
        name: '机场',
        url: 'https://example.com/nodes.yaml',
        prefix: '机场 · ',
        metered: true,
        conflictPolicy: 'ip-port',
      },
    ),
    'delete-source': command(
      '删除来源；显式 detach=true 时解除常规编辑引用，保留空白名单和已发布内容；高级跨来源分配规则须先手动解除',
      'sourceId; detach?: boolean；远程来源优先用 URL 匹配的本地快照核对节点身份，无快照且不可读取时安全拒绝',
      { sourceId: '<来源ID>', detach: true },
    ),
    'source-order': command(
      '设置优先级，前面的来源优先保留',
      'ids: 包含全部来源的有序 ID 数组',
      { ids: ['<本地来源ID>', '<外部来源ID>'] },
    ),
    'save-quota-guard': command(
      '收费订阅额度保护，阈值单位是万分比',
      'sourceId; enabled: boolean; guard: {action:tag|exclude,warnUsedBasisPoints?,maxUsedBasisPoints?,minRemainingBytes?:十进制字符串,minValiditySeconds?}',
      {
        sourceId: '<来源ID>',
        enabled: true,
        guard: { action: 'exclude', maxUsedBasisPoints: 9500 },
      },
    ),
    'source-default': command(
      '来源的新节点默认进入某策略，空组 ID 取消',
      'sourceId; groupId: 策略 ID 或空字符串',
      { sourceId: '<来源ID>', groupId: '<策略ID>' },
    ),
    'node-policy': command(
      '单节点策略覆盖，优先于来源默认策略',
      'sourceId; nodeId; groupId: 策略 ID 或空字符串',
      { sourceId: '<来源ID>', nodeId: '<节点ID>', groupId: '<策略ID>' },
    ),
    'save-policy-group': command(
      '新增或编辑策略组，结构见项目 Schema',
      'id?: 现有组 ID；group: {name,type,nodeIds?,sourceIds?,groupIds?,builtIns?,emptyFallback?,...}',
      {
        group: {
          name: '自动选择',
          type: 'url-test',
          sourceIds: ['<来源ID>'],
          builtIns: [],
          emptyFallback: 'REJECT',
          url: 'https://www.gstatic.com/generate_204',
          interval: 300,
        },
      },
    ),
    'delete-policy-group': command('删除策略组；被规则等引用时拒绝', 'id', {
      id: '<策略ID>',
    }),
    'reset-policy-group': command(
      '移除订阅内对共享策略的覆盖',
      'id; scope=subscription; profileId',
      { scope: 'subscription', profileId: '<订阅ID>', id: '<策略ID>' },
    ),
    'save-rule-group': command(
      '新增或编辑静态规则组；不能包含 MATCH',
      'id?; name; rules: 多行 Mihomo 规则；target?: 统一替换出口；origin?: custom|template',
      {
        name: '自定义优先',
        rules: 'DOMAIN-SUFFIX,example.org,DIRECT',
        origin: 'custom',
      },
    ),
    'save-rule-entry': command(
      '新增或修改一条规则',
      'id: 规则组 ID；ruleId?: 修改目标；rules: 单行规则',
      { id: '<规则组ID>', rules: 'DOMAIN,example.org,DIRECT' },
    ),
    'delete-rule-entry': command(
      '删除规则组内一条规则',
      'id: 规则组 ID；ruleId',
      { id: '<规则组ID>', ruleId: '<规则ID>' },
    ),
    'move-rule-entry': command(
      '按相邻位置移动规则',
      'id: 规则组 ID；ruleId; delta=-1|1',
      { id: '<规则组ID>', ruleId: '<规则ID>', delta: -1 },
    ),
    'split-rule-group': command(
      '拆为相邻两组，保留匹配顺序',
      'id; after: 前半组规则数；name: 后半组名称',
      { id: '<规则组ID>', after: 1, name: '后半部分' },
    ),
    'select-rule-groups': command(
      '启用指定规则组，数组即匹配顺序',
      'ids: 有序规则组 ID 数组',
      { ids: ['<自定义组ID>', '<外部组ID>'] },
    ),
    'order-rule-groups': command(
      '重排已启用规则组，必须包含全部',
      'ids: 有序规则组 ID 数组',
      { ids: ['<自定义组ID>', '<外部组ID>'] },
    ),
    'delete-rule-group': command(
      '删除未被引用的规则组',
      'id；先 select-rule-groups 从各方案移除引用',
      { id: '<规则组ID>' },
    ),
    'audit-routing': command(
      '按实际生效顺序检查路由与本地快照，不保存或联网',
      'profileId；可选 rules、name、id、origin、exception，模拟本地草稿',
      { profileId: '<配置ID>' },
    ),
    'inspect-online-rules': command(
      '检查在线域名/IP/完整配置规则并返回 preview.digest；不保存',
      'url; format=domain|domain-suffix|cidr|mihomo-classical|clash-yaml|clash-config|payload-domain|payload-domain-suffix|payload-cidr；target: 本地出口 ID；upstreamTargets?: 完整配置中选择的策略名称数组；id?: 已有在线规则组',
      {
        url: 'https://example.com/domains.txt',
        format: 'domain-suffix',
        target: 'DIRECT',
      },
    ),
    'save-online-rules': command(
      '配置在线规则，auto 自动同步，review 固定快照，client 由客户端同步',
      '服务端：与 inspect-online-rules 相同字段，加 name、digest、mode=auto|review。客户端：mode=client、name、url（公开 HTTPS）、target、behavior=domain|ipcidr|classical、format=yaml|text|mrs、interval（秒）、confirmPublicUrl=true（确认下发地址）；编辑传 id',
      {
        name: '公开名单',
        url: 'https://example.com/domains.txt',
        format: 'domain-suffix',
        target: 'DIRECT',
        mode: 'auto',
        digest: '<预览摘要>',
      },
    ),
    'save-routing-fallback': command(
      '设置最后的 MATCH 出口',
      'target: 策略 ID 或内置出口',
      { target: 'DIRECT' },
    ),
    'save-routing-plan': command('保存当前规则顺序为路由方案', 'name', {
      name: '默认路由',
    }),
    'bind-routing-plan': command('切换已有路由方案', 'id', {
      id: '<路由方案ID>',
    }),
    'delete-routing-plan': command('删除未被任何订阅引用的方案', 'id', {
      id: '<路由方案ID>',
    }),
    'save-client-setting': command(
      '修改单个客户端设置；值是 JSON 类型而不是 YAML 字符串',
      'key; mode=override|inherit|remove; value?: 覆盖值',
      { key: 'mixed-port', mode: 'override', value: 7890 },
    ),
    'create-subscription': command(
      '基于通用配置创建独立输出订阅，不发布',
      'name; sourceIds?: string[]; nodeIds?: string[]; copyFrom?: 来源订阅 ID',
      { name: '选定节点', sourceIds: ['<来源ID>'], nodeIds: ['<节点ID>'] },
    ),
    'save-subscription': command(
      '编辑输出订阅范围；固定节点与动态来源可混合',
      'scope=subscription; profileId; section?: name/range/formats/automatic 仅保存对应部分，省略则提交全部字段；name; sourceIds; nodeIds; followAll?: 跟随全部；followSourceIds?: 跟随这些来源新节点；excludeNodeIds?; outputs: mihomo/uri 数组；autoRefresh:boolean; followNodeEdits?:boolean 确认发布后自动跟随已选本地节点的修改',
      {
        scope: 'subscription',
        profileId: '<订阅ID>',
        name: '动态订阅',
        sourceIds: ['<来源ID>'],
        nodeIds: [],
        followSourceIds: ['<来源ID>'],
        excludeNodeIds: [],
        outputs: ['mihomo'],
        autoRefresh: true,
      },
    ),
    'delete-subscription': command(
      '永久删除订阅、全部发布版本及链接，取消自动刷新；另需 publish 权限',
      'scope=subscription; profileId; confirmStopped=true；不可回退，须先征得用户确认',
      { scope: 'subscription', profileId: '<订阅ID>', confirmStopped: true },
    ),
    'customize-routing': command(
      '让某份订阅独立维护路由',
      'scope=subscription; profileId',
      { scope: 'subscription', profileId: '<订阅ID>' },
    ),
    'reset-section': command(
      '清除订阅内差异，恢复跟随通用配置',
      'scope=subscription; profileId; section=routing|policies|settings',
      { scope: 'subscription', profileId: '<订阅ID>', section: 'routing' },
    ),
    'save-exceptions': command(
      '为某份订阅添加优先匹配的静态例外',
      'scope=subscription; profileId; id?: 现有例外组 ID；name?; rules; target?',
      {
        scope: 'subscription',
        profileId: '<订阅ID>',
        name: '例外',
        rules: 'DOMAIN,example.net,DIRECT',
      },
    ),
    'remove-exception': command(
      '移除某份订阅的例外规则组',
      'scope=subscription; profileId; id',
      { scope: 'subscription', profileId: '<订阅ID>', id: '<例外组ID>' },
    ),
  },
  advanced:
    '旧 workspace/project transform 接口为兼容入口。常规管理优先使用上列命令；未列出的底层字段用 GET /api/schema 和 GET/PUT /api/project 完整校验读写。服务端校验与引用检查是最终依据。inspect 命令经过同一 POST 编辑入口，需要 write 权限；只读查看使用 GET /api/composition 与 /api/sources/status。',
};
