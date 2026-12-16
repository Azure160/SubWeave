import { createHash } from 'node:crypto';
import { parse, stringify } from 'yaml';
import {
  importMaterial,
  MAX_PROJECT_BYTES,
  MAX_TEMPLATE_BYTES,
  nodeCatalog,
  parseWorkspaceRules,
  projectDocumentSchema,
  resolveCompositionProfile,
  validateMihomoSettings,
  workspaceId,
  type ProjectDocument,
} from '@subweave/project';
import { InputValidationError, UserActionError } from './input-error.js';

const asObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const replace = (values: readonly string[]) => ({
  operation: 'replace' as const,
  values: [...new Set(values)],
});

/** Dry-run and apply share the same transformation; source bytes must match the inspected digest. */
export async function prepareCompositionImport(
  original: ProjectDocument,
  payload: Record<string, unknown>,
  fetchTemplate: (url: string) => Promise<string>,
  importFull: (
    document: ProjectDocument,
    content: string,
    name: string,
  ) => { message: string },
) {
  const name =
    typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : '导入来源';
  const url =
    typeof payload.url === 'string' && payload.url.trim()
      ? payload.url.trim()
      : undefined;
  const content = url
    ? await fetchTemplate(url)
    : typeof payload.template === 'string'
      ? payload.template
      : '';
  const conflictPolicy = payload.conflictPolicy;
  if (
    conflictPolicy !== undefined &&
    conflictPolicy !== 'none' &&
    conflictPolicy !== 'ip' &&
    conflictPolicy !== 'ip-port'
  )
    throw new UserActionError('请选择有效的冲突处理方式');
  if (!content.trim() || Buffer.byteLength(content) > MAX_TEMPLATE_BYTES)
    throw new UserActionError('请输入不超过 2 MiB 的配置或协议链接。');
  const digest = createHash('sha256')
    .update(content)
    .update('\0')
    .update(
      JSON.stringify({
        name,
        kind: payload.kind,
        nodes: payload.nodes,
        policies: payload.policies,
        rules: payload.rules,
        settingKeys: payload.settingKeys,
        ruleTarget: payload.ruleTarget,
        groupId: payload.groupId,
        prefix: payload.prefix,
        metered: payload.metered,
        conflictPolicy,
      }),
    )
    .digest('hex');
  if (payload.action === 'apply-import' && payload.digest !== digest)
    throw new UserActionError('来源或选择已变化，请重新预览后导入。');
  let raw: Record<string, unknown> = {};
  try {
    const value: unknown = parse(content, {
      uniqueKeys: true,
      maxAliasCount: 20,
    });
    if (asObject(value)) raw = value;
  } catch {
    throw new UserActionError('YAML 无效，或包含重复字段／不安全结构。');
  }
  const document = structuredClone(original),
    common = document.profiles.find((item) => item.common);
  if (!common) throw new UserActionError('请先确认通用配置。');
  const current = resolveCompositionProfile(document, common.id);
  const settingsKeys = Object.keys(raw).filter(
    (key) => !['proxies', 'proxy-groups', 'rules'].includes(key),
  );
  const selectedSettings =
    Array.isArray(payload.settingKeys) &&
    payload.settingKeys.every((key) => typeof key === 'string')
      ? payload.settingKeys
      : [];
  if (selectedSettings.some((key) => !settingsKeys.includes(key)))
    throw new UserActionError('所选设置字段已不在来源中，请重新预览。');
  const mode = payload.kind === 'base' ? 'base' : 'parts';
  const usePolicies = mode === 'base' || payload.policies === true;
  const useNodes = mode === 'base' || usePolicies || payload.nodes !== false;
  const useRules = mode === 'base' || payload.rules === true;
  const useSettings = mode === 'base' || selectedSettings.length > 0;
  if (
    (mode === 'base' || selectedSettings.includes('rule-providers')) &&
    raw['rule-providers']
  )
    throw new UserActionError(
      '请不要直接导入 rule-providers。请在规则页添加在线规则来源，由服务端展开、检查后随订阅发布。',
    );
  if (!useNodes && !useRules && !useSettings)
    throw new UserActionError('请至少选择一类内容。');
  const prefix =
    typeof payload.prefix === 'string' ? payload.prefix : `${name} · `;
  let addedNodes = 0,
    addedGroups = 0,
    addedRules = 0;
  if (mode === 'base') {
    if (payload.action === 'apply-import' && payload.confirmReplace !== true)
      throw new UserActionError('请确认替换通用配置。');
    importFull(document, content, name);
    const next = resolveCompositionProfile(document, common.id);
    for (const id of next.sourceIds) {
      const source = document.sources.find((item) => item.id === id);
      if (source?.type === 'inline')
        addedNodes += nodeCatalog(source.content, source.id).length;
    }
    addedGroups = next.policyGroupIds.length;
    addedRules = next.trafficRuleGroupIds.reduce(
      (count, id) =>
        count +
        (document.trafficRuleGroups.find((item) => item.id === id)?.rules
          .length ?? 0),
      0,
    );
  } else if (usePolicies) {
    if (!Array.isArray(raw.proxies) || !Array.isArray(raw['proxy-groups']))
      throw new UserActionError('该内容没有可导入的节点与策略组。');
    const beforeSourceIds = new Set(document.sources.map((item) => item.id)),
      beforeGroupIds = new Set(document.policyGroups.map((item) => item.id));
    const subset = {
      proxies: raw.proxies,
      'proxy-groups': raw['proxy-groups'],
      rules: ['MATCH,DIRECT'],
    };
    importFull(document, stringify(subset), name);
    const imported = resolveCompositionProfile(document, common.id);
    const newGroupIds = new Set(imported.policyGroupIds);
    const ruleTargetGroups = document.policyGroups.map((group) =>
      newGroupIds.has(group.id)
        ? group
        : { ...group, name: '\u0000' + group.name },
    );
    let rules: ProjectDocument['trafficRules'] = [];
    if (useRules)
      rules = parseWorkspaceRules(
        content,
        { policyGroups: ruleTargetGroups },
        {
          id: workspaceId('imported-rule'),
          ...(typeof payload.ruleTarget === 'string' && payload.ruleTarget
            ? { target: payload.ruleTarget }
            : {}),
        },
      );
    for (const group of document.policyGroups)
      if (!beforeGroupIds.has(group.id)) group.name = `${prefix}${group.name}`;
    for (const source of document.sources.filter(
      (item) => !beforeSourceIds.has(item.id),
    )) {
      if (source.type === 'inline')
        addedNodes += nodeCatalog(source.content, source.id).length;
      source.namePrefix = prefix;
    }
    common.sourceIds = replace([...current.sourceIds, ...imported.sourceIds]);
    common.policyGroupIds = replace([
      ...current.policyGroupIds,
      ...imported.policyGroupIds,
    ]);
    common.assignmentRuleIds = replace(current.assignmentRuleIds);
    common.trafficRuleIds = replace(current.trafficRuleIds);
    common.trafficRuleSourceIds = replace(current.trafficRuleSourceIds);
    common.settings = structuredClone(current.settings);
    const planId = workspaceId('routing');
    const ruleGroupId = workspaceId('imported-rules');
    if (useRules)
      document.trafficRuleGroups.push({
        id: ruleGroupId,
        name: `${name} · 规则`,
        origin: 'template',
        enabled: true,
        rules,
        sourceIds: [],
      });
    document.routingPlans.push({
      id: planId,
      name: '通用路由',
      groupIds: [
        ...current.trafficRuleGroupIds,
        ...(useRules ? [ruleGroupId] : []),
      ],
      ruleIds: [...current.trafficRuleIds],
      sourceIds: [...current.trafficRuleSourceIds],
    });
    common.routingPlanId = planId;
    addedGroups = imported.policyGroupIds.length;
    addedRules = rules.length;
  } else {
    if (useNodes) {
      const imported = importMaterial(document, content, {
        name,
        profileId: common.id,
        attach: true,
        prefix,
        ...(url ? { url } : {}),
        ...(typeof payload.groupId === 'string' && payload.groupId
          ? { groupId: payload.groupId }
          : {}),
        metered: payload.metered === true,
        ...(conflictPolicy !== undefined ? { conflictPolicy } : {}),
        includeRules: false,
        extractUnusedRules: false,
      });
      Object.assign(document, imported.document);
      addedNodes = imported.catalog.length;
    }
    if (useRules) {
      const commonProfile = document.profiles.find((item) => item.common);
      if (!commonProfile) throw new UserActionError('通用配置已改变。');
      const id = workspaceId('imported-rules');
      const rules = parseWorkspaceRules(content, document, {
        id,
        ...(typeof payload.ruleTarget === 'string' && payload.ruleTarget
          ? { target: payload.ruleTarget }
          : {}),
      });
      document.trafficRuleGroups.push({
        id,
        name: `${name} · 规则`,
        origin: 'template',
        enabled: true,
        rules,
        sourceIds: [],
      });
      const planId = workspaceId('routing');
      const currentRules = resolveCompositionProfile(document, common.id);
      document.routingPlans.push({
        id: planId,
        name: '通用路由',
        groupIds: [...currentRules.trafficRuleGroupIds, id],
        ruleIds: [...currentRules.trafficRuleIds],
        sourceIds: [...currentRules.trafficRuleSourceIds],
      });
      commonProfile.routingPlanId = planId;
      delete commonProfile.trafficRuleGroupIds;
      addedRules = rules.length;
    }
  }
  if (mode !== 'base' && useSettings) {
    const importedSettings = Object.fromEntries(
      selectedSettings.map((key) => [key, raw[key]]),
    );
    const diagnostics = validateMihomoSettings(importedSettings);
    if (diagnostics.length) throw new InputValidationError(diagnostics);
    const profile = document.profiles.find((item) => item.common);
    if (!profile) throw new UserActionError('通用配置不存在。');
    profile.settings = { ...current.settings, ...importedSettings };
    profile.removeSettings = (profile.removeSettings ?? []).filter(
      (key) => !selectedSettings.includes(key),
    );
  }
  const originalGroups = new Set(
    original.trafficRuleGroups.map((group) => group.id),
  );
  // Keep URL node sources refreshable even when groups or a full template are
  // imported alongside them. Rules/settings remain the explicitly chosen snapshot.
  if (url) {
    const originalSourceIds = new Set(
      original.sources.map((source) => source.id),
    );
    document.sources = document.sources.map((source) => {
      if (originalSourceIds.has(source.id) || source.type !== 'inline')
        return source;
      return {
        id: source.id,
        name: source.name,
        priority: source.priority,
        ...(source.namePrefix !== undefined
          ? { namePrefix: source.namePrefix }
          : {}),
        ...(source.nodeNames ? { nodeNames: source.nodeNames } : {}),
        ...(source.nodeTags ? { nodeTags: source.nodeTags } : {}),
        ...(source.disabledNodeIds
          ? { disabledNodeIds: source.disabledNodeIds }
          : {}),
        type: 'url' as const,
        url,
        metered: payload.metered === true,
        staleIfErrorSeconds: 86400,
        ...(conflictPolicy !== undefined ? { conflictPolicy } : {}),
      };
    });
  }
  for (const group of document.trafficRuleGroups)
    if (!originalGroups.has(group.id) && !group.ownerProfileId)
      group.ownerProfileId = common.id;
  const validated = projectDocumentSchema.parse(document);
  const serialized = stringify(validated, { lineWidth: 0 });
  if (Buffer.byteLength(serialized) > MAX_PROJECT_BYTES)
    throw new UserActionError(
      '拆分后的项目超过 8 MiB，未应用导入。请减少内容或把大型名单改为在线来源。',
    );
  return {
    document: validated,
    content: serialized,
    preview: {
      digest,
      nodes: addedNodes,
      groups: addedGroups,
      rules: addedRules,
      settingKeys: settingsKeys,
      adoptedSettings: mode === 'base' ? settingsKeys : selectedSettings,
      mode,
      message:
        mode === 'base'
          ? '替换通用配置；保留输出订阅、在线结果和链接。'
          : '追加勾选内容；未选择的路由、策略和设置不变。',
      ignoredFinal:
        mode !== 'base' && useRules && Array.isArray(raw.rules)
          ? raw.rules.filter(
              (line) =>
                typeof line === 'string' && line.trim().startsWith('MATCH,'),
            ).length
          : 0,
    },
  };
}
