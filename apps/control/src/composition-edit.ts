import {
  addOutputSubscription,
  MAX_PROJECT_BYTES,
  createCommonConfiguration,
  importBaseConfiguration,
  makeIndependentRouting,
  removeLocalNodes,
  nodeCatalog,
  parseWorkspaceRules,
  projectDocumentSchema,
  readTemplateUrl,
  resolveCompositionProfile,
  workspaceId,
  type ProjectDocument,
  type ProjectSource,
} from '@subweave/project';
import { stringify } from 'yaml';
import {
  defaultLocalSource,
  editWorkspace,
  guardSourceDeletion,
} from './workspace-edit.js';
import { UserActionError } from './input-error.js';
import { prepareCompositionImport } from './composition-import.js';
import { detachSource } from './source-delete.js';

const required = (value: unknown, label: string): string => {
  if (typeof value !== 'string' || !value.trim())
    throw new UserActionError(`请填写${label}`);
  return value.trim();
};
const strings = (value: unknown): string[] => {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))
    throw new UserActionError('选择内容无效');
  return [...new Set(value)] as string[];
};
const replace = (values: readonly string[]) => ({
  operation: 'replace' as const,
  values: [...values],
});
const need = <T>(value: T | undefined): T => {
  if (value === undefined)
    throw new UserActionError('配置引用不完整，请重新检查。');
  return value;
};

// Drop only resources belonging to this output. Shared plans, detached
// templates and references from other profiles must survive.
function removePrivateRouting(
  document: ProjectDocument,
  profile: ProjectDocument['profiles'][number],
) {
  const plan = document.routingPlans.find(
    (item) => item.id === profile.routingPlanId,
  );
  if (plan && !document.profiles.some((item) => item.routingPlanId === plan.id))
    document.routingPlans = document.routingPlans.filter(
      (item) => item !== plan,
    );
  const groups = new Set(
    document.routingPlans.flatMap((item) => item.groupIds),
  );
  for (const material of document.materials)
    for (const id of material.ruleGroupIds) groups.add(id);
  const rules = new Set(
    document.routingPlans.flatMap((item) => item.ruleIds ?? []),
  );
  const sources = new Set(
    document.routingPlans.flatMap((item) => item.sourceIds ?? []),
  );
  for (const other of document.profiles) {
    for (const id of other.trafficRuleGroupIds?.values ?? []) groups.add(id);
    for (const id of other.trafficRuleIds?.values ?? []) rules.add(id);
    for (const id of other.trafficRuleSourceIds?.values ?? []) sources.add(id);
  }
  const ownedSources = new Set(plan?.sourceIds ?? []);
  document.trafficRuleGroups = document.trafficRuleGroups.filter((group) => {
    const owned = group.ownerProfileId === profile.id;
    const keep = !owned || groups.has(group.id);
    if (keep && owned) delete group.ownerProfileId;
    const refs = keep ? sources : ownedSources;
    for (const id of group.sourceIds) refs.add(id);
    if (group.onlineSourceId) refs.add(group.onlineSourceId);
    return keep;
  });
  const ownedRules = new Set(plan?.ruleIds ?? []);
  document.trafficRules = document.trafficRules.filter(
    (item) => !ownedRules.has(item.id) || rules.has(item.id),
  );
  document.trafficRuleSources = document.trafficRuleSources.filter(
    (item) => !ownedSources.has(item.id) || sources.has(item.id),
  );
}

/** Import into the common editor without replacing existing subscriptions or their IDs. */
function importCommon(
  document: ProjectDocument,
  content: string,
  name: string,
) {
  const imported = importBaseConfiguration(content, name);
  const common = need(
    document.profiles.find((item) => item.id === document.commonProfileId),
  );
  const prefix = workspaceId('import');
  const ids = new Map<string, string>();
  for (const collection of [
    'sources',
    'policyGroups',
    'trafficRules',
    'trafficRuleGroups',
    'trafficRuleSources',
    'assignmentRules',
  ] as const)
    for (const item of imported.document[collection])
      ids.set(item.id, `${prefix}-${item.id}`);
  const ref = (id: string) => ids.get(id) ?? id;
  for (const source of imported.document.sources) {
    if (source.type !== 'inline') throw new UserActionError('导入来源类型无效');
    const before = nodeCatalog(source.content, source.id);
    const after = nodeCatalog(source.content, ref(source.id));
    for (const [index, node] of before.entries())
      if (after[index]) ids.set(node.id, after[index].id);
    document.sources.push({ ...source, id: ref(source.id) });
  }
  const rule = (item: ProjectDocument['trafficRules'][number]) => ({
    ...item,
    id: ref(item.id),
    ...(item.targetGroupId ? { targetGroupId: ref(item.targetGroupId) } : {}),
  });
  document.policyGroups.push(
    ...imported.document.policyGroups.map((group) => ({
      ...group,
      id: ref(group.id),
      ...(group.nodeIds ? { nodeIds: group.nodeIds.map(ref) } : {}),
      ...(group.groupIds ? { groupIds: group.groupIds.map(ref) } : {}),
      ...(group.memberOrder
        ? {
            memberOrder: group.memberOrder.map((member) => {
              const split = member.indexOf(':');
              return `${member.slice(0, split + 1)}${ref(member.slice(split + 1))}`;
            }),
          }
        : {}),
    })),
  );
  document.trafficRules.push(...imported.document.trafficRules.map(rule));
  document.trafficRuleGroups.push(
    ...imported.document.trafficRuleGroups.map((group) => ({
      ...group,
      id: ref(group.id),
      rules: group.rules.map(rule),
      sourceIds: group.sourceIds.map(ref),
    })),
  );
  const origin = need(imported.document.profiles[0]);
  common.sourceIds = replace(need(origin.sourceIds).values.map(ref));
  common.policyGroupIds = replace(need(origin.policyGroupIds).values.map(ref));
  common.assignmentRuleIds = replace([]);
  common.trafficRuleIds = replace(need(origin.trafficRuleIds).values.map(ref));
  common.trafficRuleSourceIds = replace([]);
  common.settings = structuredClone(origin.settings ?? {});
  common.removeSettings = [];
  delete common.localPolicyGroupIds;
  delete common.policyGroupOverrides;
  delete common.nodeSelection;
  const id = workspaceId('common-routing');
  document.routingPlans.push({
    id,
    name: '通用路由',
    groupIds: need(origin.trafficRuleGroupIds).values.map(ref),
    ruleIds: [...common.trafficRuleIds.values],
    sourceIds: [],
  });
  common.routingPlanId = id;
  delete common.trafficRuleGroupIds;
  return imported.report;
}

export async function editComposition(
  input: ProjectDocument,
  payload: Record<string, unknown>,
  fetchTemplate = readTemplateUrl,
  readFileSource?: (
    source: Extract<ProjectSource, { type: 'file' }>,
  ) => Promise<string>,
) {
  let document = structuredClone(input);
  const action = required(payload.action, '操作');
  let selectedProfileId: string | undefined;
  let report: { message: string } | undefined;
  if (action === 'enable-composition') {
    document = createCommonConfiguration(
      document,
      typeof payload.baseId === 'string'
        ? payload.baseId
        : document.defaultProfile,
    );
    return {
      document,
      content: stringify(document, { lineWidth: 0 }),
      report: {
        message: '通用配置已建立；原订阅身份、在线内容和链接均保持不变。',
      },
    };
  }
  if (!document.commonProfileId)
    throw new UserActionError('请先选择通用配置的起点。');
  const common = need(
    document.profiles.find((item) => item.id === document.commonProfileId),
  );
  const scope = payload.scope === 'subscription';
  if (action === 'delete-version')
    throw new UserActionError('请使用 delete-subscription 明确确认永久删除。');
  if (
    scope &&
    [
      'add-personal-nodes',
      'save-node',
      'delete-node',
      'toggle-node',
      'save-naming',
      'save-source',
      'delete-source',
      'source-order',
      'create-local-source',
    ].includes(action)
  )
    throw new UserActionError('这项操作修改通用资源，请回到通用配置页面。');
  const profileId = scope ? required(payload.profileId, '订阅') : common.id;
  const profile = document.profiles.find((item) => item.id === profileId);
  if (!profile || (scope && profile.common))
    throw new UserActionError('订阅不存在。');
  if (
    ['source-order', 'create-local-source', 'add-personal-nodes'].includes(
      action,
    )
  ) {
    const local = defaultLocalSource(document.sources);
    if (local?.type === 'inline') local.managed = 'personal';
  }
  const selected = resolveCompositionProfile(document, profileId);
  if (scope) {
    // Record the provenance of legacy private groups before detaching them.
    const shared = new Set(
      resolveCompositionProfile(document, common.id).trafficRuleGroupIds,
    );
    for (const group of document.trafficRuleGroups)
      if (
        !group.ownerProfileId &&
        selected.trafficRuleGroupIds.includes(group.id) &&
        !shared.has(group.id)
      )
        group.ownerProfileId = profile.id;
  }
  if (action === 'preview-import' || action === 'apply-import') {
    if (scope)
      throw new UserActionError('导入内容应加入通用配置，请回到通用页面。');
    const result = await prepareCompositionImport(
      document,
      payload,
      fetchTemplate,
      importCommon,
    );
    if (action === 'preview-import') return { importPreview: result.preview };
    return {
      document: result.document,
      content: result.content,
      report: { message: result.preview.message },
    };
  }
  if (action === 'create-subscription') {
    const added = addOutputSubscription(document, {
      name: required(payload.name, '订阅名称'),
      nodeIds: strings(payload.nodeIds ?? []),
      sourceIds: strings(payload.sourceIds ?? []),
      ...(typeof payload.copyFrom === 'string'
        ? { copyFrom: payload.copyFrom }
        : {}),
    });
    selectedProfileId = added.id;
  } else if (action === 'save-subscription') {
    if (!scope) throw new UserActionError('请打开需要修改的订阅。');
    const part = payload.section;
    if (
      part !== undefined &&
      (typeof part !== 'string' ||
        !['range', 'name', 'automatic', 'formats'].includes(part))
    )
      throw new UserActionError('未知的订阅设置。');
    if (part === undefined || part === 'name')
      profile.name = required(payload.name, '订阅名称');
    if (part === undefined || part === 'range') {
      const sourceIds = strings(payload.sourceIds);
      if (
        sourceIds.some(
          (id) => !document.sources.some((source) => source.id === id),
        )
      )
        throw new UserActionError('所选来源不存在。');
      const followSourceIds = strings(payload.followSourceIds ?? []);
      if (followSourceIds.some((id) => !sourceIds.includes(id)))
        throw new UserActionError('动态范围必须来自选中的来源。');
      const nodeIds = strings(payload.nodeIds);
      profile.nodeSelection = {
        ...(payload.followAll === true ? {} : { sourceIds }),
        ...(payload.followAll === true ? {} : { nodeIds }),
        ...(payload.followAll !== true && followSourceIds.length
          ? { followSourceIds }
          : {}),
        excludeNodeIds: strings(payload.excludeNodeIds ?? []),
      };
      // The common source list may not contain older, deliberately retained sources.
      profile.sourceIds =
        payload.followAll === true ? undefined : replace(sourceIds);
    }
    if (part === undefined || part === 'formats') {
      const outputs = projectDocumentSchema.shape.profiles.element.shape.outputs
        .unwrap()
        .parse(payload.outputs);
      profile.outputs = outputs;
    }
    if (part === undefined || part === 'automatic') {
      if (typeof payload.autoRefresh !== 'boolean')
        throw new UserActionError('请选择自动更新方式。');
      profile.autoRefresh = payload.autoRefresh;
      if (payload.followNodeEdits !== undefined) {
        if (typeof payload.followNodeEdits !== 'boolean')
          throw new UserActionError('请选择是否跟随节点修改。');
        profile.followNodeEdits = payload.followNodeEdits;
      }
    }
  } else if (action === 'reset-section') {
    if (!scope) throw new UserActionError('通用配置不能恢复为自身。');
    if (payload.section === 'routing') {
      const previous = { ...profile };
      delete profile.routingPlanId;
      delete profile.trafficRuleIds;
      delete profile.trafficRuleSourceIds;
      delete profile.trafficRuleGroupIds;
      if (previous.routingPlanId) removePrivateRouting(document, previous);
    } else if (payload.section === 'policies') {
      delete profile.localPolicyGroupIds;
      delete profile.policyGroupIds;
      delete profile.policyGroupOverrides;
      delete profile.additionalPolicyGroupIds;
      delete profile.excludedPolicyGroupIds;
    } else if (payload.section === 'settings') {
      delete profile.settings;
      delete profile.removeSettings;
    } else throw new UserActionError('未知配置部分。');
  } else if (action === 'customize-routing') {
    if (!scope) throw new UserActionError('请先打开订阅。');
    if (profile.routingPlanId)
      throw new UserActionError('该订阅已独立设置路由。');
    makeIndependentRouting(document, profileId);
  } else if (action === 'save-exceptions') {
    if (!scope || profile.routingPlanId)
      throw new UserActionError('整套路由已单独设置，请在路由编辑器中修改。');
    const id =
      typeof payload.id === 'string' &&
      profile.trafficRuleGroupIds?.values.includes(payload.id)
        ? payload.id
        : workspaceId('exceptions');
    const effective = resolveCompositionProfile(document, profileId);
    const activeGroupIds = new Set(effective.policyGroupIds);
    const policyGroups = document.policyGroups
      .filter((group) => activeGroupIds.has(group.id))
      .map(
        (group) =>
          profile.policyGroupOverrides?.find((item) => item.id === group.id) ??
          group,
      );
    const rules = parseWorkspaceRules(
      required(payload.rules, '规则'),
      { policyGroups },
      {
        id,
        ...(typeof payload.target === 'string' && payload.target
          ? { target: payload.target }
          : {}),
      },
    );
    const group = {
      id,
      ownerProfileId: profile.id,
      name:
        typeof payload.name === 'string' && payload.name.trim()
          ? payload.name.trim()
          : '本订阅例外',
      origin: 'custom' as const,
      enabled: true,
      rules,
      sourceIds: [],
    };
    const index = document.trafficRuleGroups.findIndex(
      (item) => item.id === id,
    );
    if (index >= 0) document.trafficRuleGroups[index] = group;
    else document.trafficRuleGroups.push(group);
    profile.trafficRuleGroupIds = {
      operation: 'prepend',
      values:
        profile.trafficRuleGroupIds?.operation === 'prepend' &&
        profile.trafficRuleGroupIds.values.includes(id)
          ? [...profile.trafficRuleGroupIds.values]
          : [
              id,
              ...(profile.trafficRuleGroupIds?.operation === 'prepend'
                ? profile.trafficRuleGroupIds.values
                : []),
            ],
    };
  } else if (action === 'remove-exception') {
    if (!scope || profile.trafficRuleGroupIds?.operation !== 'prepend')
      throw new UserActionError('没有可移除的本订阅例外。');
    profile.trafficRuleGroupIds.values =
      profile.trafficRuleGroupIds.values.filter((id) => id !== payload.id);
  } else if (
    action === 'save-subscription-nodes' ||
    action === 'save-subscription-node-order' ||
    action === 'save-subscription-node-name'
  ) {
    if (!scope) throw new UserActionError('请在订阅详情设置名称与排序。');
    const batch = action === 'save-subscription-nodes';
    if (
      action === 'save-subscription-node-order' ||
      (batch && payload.nodeOrder !== undefined)
    ) {
      const order = projectDocumentSchema.shape.profiles.element.shape.nodeOrder
        .unwrap()
        .safeParse(payload.nodeOrder);
      if (!order.success)
        throw new UserActionError(
          '请提供不重复的节点 ID 列表，最多 10000 项。',
        );
      if (order.data.length) profile.nodeOrder = order.data;
      else delete profile.nodeOrder;
    }
    // Only apply supplied names. Filtered and temporarily missing nodes retain their aliases.
    if (action !== 'save-subscription-node-order') {
      const changes = batch ? payload.names : [payload];
      if (!Array.isArray(changes) || changes.length > 10000)
        throw new UserActionError('请提供节点改名列表，最多 10000 项。');
      const seen = new Set<string>();
      const names = new Map(Object.entries(profile.nodeNameOverrides ?? {}));
      for (const item of changes as unknown[]) {
        if (
          !item ||
          typeof item !== 'object' ||
          !('nodeId' in item) ||
          !('name' in item)
        )
          throw new UserActionError('缺少节点或名称。');
        const nodeId = required(item.nodeId, '节点');
        if (!/^[a-f0-9]{32}$/u.test(nodeId) || seen.has(nodeId))
          throw new UserActionError('节点标识无效或重复。');
        seen.add(nodeId);
        if (typeof item.name !== 'string' || item.name.trim().length > 256)
          throw new UserActionError(
            '本订阅名称须为不超过 256 字的文本；留空恢复默认。',
          );
        const name = item.name.trim();
        if (name) names.set(nodeId, name);
        else names.delete(nodeId);
      }
      if (names.size) profile.nodeNameOverrides = Object.fromEntries(names);
      else delete profile.nodeNameOverrides;
    }
    report = {
      message:
        '本订阅的名称与顺序已保存。通用节点和其他订阅不变，确认发布后才影响线上。',
    };
  } else if (action === 'save-node-metadata') {
    if (scope) throw new UserActionError('请在通用节点页编辑。');
    const source = need(
      document.sources.find((item) => item.id === payload.sourceId),
    );
    const id = required(payload.nodeId, '节点');
    if (!/^[a-f0-9]{32}$/u.test(id))
      throw new UserActionError('节点标识无效。');
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    source.nodeNames = Object.fromEntries(
      Object.entries(source.nodeNames ?? {}).filter(([key]) => key !== id),
    );
    if (name) source.nodeNames[id] = name;
    source.nodeTags = { ...source.nodeTags, [id]: strings(payload.tags ?? []) };
  } else if (action === 'batch-nodes') {
    if (
      scope ||
      !Array.isArray(payload.nodes) ||
      payload.nodes.length === 0 ||
      payload.nodes.length > 10_000
    )
      throw new UserActionError('请选择 1–10000 个通用节点。');
    const grouped = new Map<string, { id: string; name: string }[]>();
    for (const raw of payload.nodes as unknown[]) {
      if (
        !raw ||
        typeof raw !== 'object' ||
        !('sourceId' in raw) ||
        !('nodeId' in raw) ||
        typeof raw.sourceId !== 'string' ||
        typeof raw.nodeId !== 'string' ||
        !/^[a-f0-9]{32}$/u.test(raw.nodeId)
      )
        throw new UserActionError('选择的节点无效。');
      const items = grouped.get(raw.sourceId) ?? [];
      items.push({
        id: raw.nodeId,
        name:
          'name' in raw && typeof raw.name === 'string' ? raw.name : raw.nodeId,
      });
      grouped.set(raw.sourceId, items);
    }
    for (const [sourceId, items] of grouped) {
      const source = need(
          document.sources.find((item) => item.id === sourceId),
        ),
        ids = new Set(items.map((item) => item.id));
      if (payload.operation === 'disable')
        source.disabledNodeIds = [
          ...new Set([...(source.disabledNodeIds ?? []), ...ids]),
        ];
      else if (payload.operation === 'enable')
        source.disabledNodeIds = (source.disabledNodeIds ?? []).filter(
          (id) => !ids.has(id),
        );
      else if (payload.operation === 'prefix') {
        const prefix = typeof payload.value === 'string' ? payload.value : '';
        source.nodeNames = {
          ...source.nodeNames,
          ...Object.fromEntries(
            items.map((item) => [item.id, prefix + item.name]),
          ),
        };
      } else if (payload.operation === 'tags') {
        const tags = strings(payload.tags ?? []);
        source.nodeTags = {
          ...source.nodeTags,
          ...Object.fromEntries(items.map((item) => [item.id, tags])),
        };
      } else if (payload.operation === 'delete') {
        if (source.type !== 'inline')
          throw new UserActionError(
            '只能删除本地节点；远程或挂载文件节点请使用停用。',
          );
        removeLocalNodes(document, source, [...ids]);
      } else throw new UserActionError('未知批量操作。');
    }
  } else if (action === 'delete-policy-group' && scope) {
    const id = required(payload.id, '策略组');
    profile.excludedPolicyGroupIds = [
      ...new Set([...(profile.excludedPolicyGroupIds ?? []), id]),
    ];
    profile.additionalPolicyGroupIds = (
      profile.additionalPolicyGroupIds ?? []
    ).filter((item) => item !== id);
    profile.policyGroupOverrides = (profile.policyGroupOverrides ?? []).filter(
      (item) => item.id !== id,
    );
  } else if (action === 'save-quota-guard') {
    const source = need(
      document.sources.find((item) => item.id === payload.sourceId),
    );
    if (scope || source.type !== 'url')
      throw new UserActionError('额度保护只用于远程来源。');
    if (payload.enabled === false) delete source.quotaGuard;
    else
      source.quotaGuard =
        projectDocumentSchema.shape.sources.element.options[2].shape.quotaGuard
          .unwrap()
          .parse(payload.guard);
  } else if (action === 'import-common') {
    if (scope) throw new UserActionError('请从通用配置导入。');
    if (payload.confirmReplace !== true)
      throw new UserActionError(
        '请确认替换通用配置，已有输出及在线结果不会被删除。',
      );
    const content =
      typeof payload.url === 'string' && payload.url.trim()
        ? await fetchTemplate(payload.url.trim())
        : required(payload.template, '配置内容');
    report = importCommon(
      document,
      content,
      required(payload.name, '导入名称'),
    );
  } else if (action === 'delete-source' && payload.detach === true) {
    const source = document.sources.find(
      (item) => item.id === payload.sourceId,
    );
    if (!source) throw new UserActionError('来源不存在。');
    const content =
      source.type === 'inline'
        ? source.content
        : source.type === 'url'
          ? await fetchTemplate(source.url)
          : await readFileSource?.(source);
    if (content === undefined)
      throw new UserActionError(
        '无法安全读取来源的节点身份，未删除；请检查挂载文件或最后可用快照。',
      );
    guardSourceDeletion(document.sources, source);
    detachSource(document, source, content);
    report = {
      message:
        '来源及其通用／订阅编辑引用已移除；静态规则、已有在线内容和链接未改变。请检查受影响的草稿后再决定是否更新订阅。',
    };
  } else if (action === 'source-order') {
    const ids = strings(payload.ids);
    if (
      ids.length !== document.sources.length ||
      ids.some((id) => !document.sources.some((source) => source.id === id))
    )
      throw new UserActionError('来源排序必须包含所有来源。');
    document.sources = ids.map((id, index) => ({
      ...need(document.sources.find((source) => source.id === id)),
      priority: (ids.length - index) * 10,
    }));
  } else if (action === 'delete-subscription') {
    if (!scope) throw new UserActionError('通用配置不能作为订阅删除。');
    if (payload.confirmStopped !== true)
      throw new UserActionError(
        '请确认停止分发并永久删除订阅、全部版本和链接。',
      );
    if (document.profiles.some((item) => item.extends?.includes(profile.id)))
      throw new UserActionError('旧配置仍引用此订阅，请先解除引用。');
    document.profiles = document.profiles.filter(
      (item) => item.id !== profile.id,
    );
    removePrivateRouting(document, profile);
    if (document.defaultProfile === profile.id)
      document.defaultProfile =
        document.profiles.find((item) => !item.common)?.id ?? common.id;
    selectedProfileId = common.id;
  } else {
    const previousGroups = new Map(
      document.trafficRuleGroups.map((group) => [group.id, group]),
    );
    const result = await editWorkspace(
      {
        ...payload,
        content: stringify(document, { lineWidth: 0 }),
        profileId,
        ...(action === 'add-personal-nodes' ? { attach: true } : {}),
        ...(action === 'import-material' ? { extractUnusedRules: false } : {}),
        ...(profile.common &&
        [
          'save-policy-group',
          'save-rule-group',
          'save-rule-entry',
          'delete-rule-entry',
          'move-rule-entry',
        ].includes(action)
          ? { editShared: true }
          : {}),
      },
      fetchTemplate,
      readFileSource,
    );
    if (!('document' in result)) return result;
    document = result.document;
    for (const group of document.trafficRuleGroups) {
      const previous = previousGroups.get(group.id);
      if (!group.ownerProfileId && previous?.ownerProfileId)
        group.ownerProfileId = previous.ownerProfileId;
      if (!previous && !group.ownerProfileId) group.ownerProfileId = profile.id;
    }
    const currentCommon = need(document.profiles.find((item) => item.common));
    if (profile.common) {
      for (const override of currentCommon.policyGroupOverrides ?? []) {
        const index = document.policyGroups.findIndex(
          (group) => group.id === override.id,
        );
        if (index >= 0) document.policyGroups[index] = override;
      }
      delete currentCommon.policyGroupOverrides;
      delete currentCommon.nodeSelection;
    }
    // New common groups must keep following for all outputs; never turn the common list into a local override.
    if (profile.common && currentCommon.localPolicyGroupIds) {
      currentCommon.policyGroupIds = replace(currentCommon.localPolicyGroupIds);
      delete currentCommon.localPolicyGroupIds;
    }
    const output = document.profiles.find((item) => item.id === profile.id);
    if (
      action === 'save-rule-group' &&
      !payload.id &&
      payload.origin !== 'template' &&
      output?.routingPlanId
    ) {
      const previous = new Set(
        input.trafficRuleGroups.map((group) => group.id),
      );
      const added = document.trafficRuleGroups
        .filter((group) => !previous.has(group.id))
        .map((group) => group.id);
      const plan = document.routingPlans.find(
        (item) => item.id === output.routingPlanId,
      );
      if (plan)
        plan.groupIds = [
          ...added,
          ...plan.groupIds.filter((id) => !added.includes(id)),
        ];
    }
    if (!profile.common && output?.localPolicyGroupIds) {
      const commonIds = resolveCompositionProfile(
        document,
        currentCommon.id,
      ).policyGroupIds;
      output.additionalPolicyGroupIds = output.localPolicyGroupIds.filter(
        (id) => !commonIds.includes(id),
      );
      output.excludedPolicyGroupIds = commonIds.filter(
        (id) => !output.localPolicyGroupIds?.includes(id),
      );
      delete output.localPolicyGroupIds;
      delete output.policyGroupIds;
    }
    return {
      ...result,
      document,
      content: stringify(document, { lineWidth: 0 }),
      ...(profile.common
        ? {
            report: {
              message:
                action === 'add-personal-nodes'
                  ? '节点已保存到通用配置。固定节点范围的订阅不会自动扩张。'
                  : action === 'import-material'
                    ? '来源内容已加入通用配置。只追加节点时，原路由与客户端设置保持不变。'
                    : '通用配置已保存，线上订阅未改变。',
            },
          }
        : {}),
    };
  }
  document = projectDocumentSchema.parse(document);
  const content = stringify(document, { lineWidth: 0 });
  if (Buffer.byteLength(content) > MAX_PROJECT_BYTES)
    throw new UserActionError('项目超过 8 MiB，请把大型名单改为在线来源。');
  return {
    document,
    content,
    ...(selectedProfileId ? { selectedProfileId } : {}),
    ...(report ? { report } : {}),
  };
}
