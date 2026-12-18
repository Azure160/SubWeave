import {
  resolveProfile,
  type ProfileDefinition,
  type MatchExpression as ProfileDefinitionMatcher,
} from '@subweave/compiler';
import {
  importBaseConfiguration,
  MAX_PROJECT_BYTES,
  importMaterial,
  inspectOnlineRules,
  inspectSourceNode,
  isProxyRecord,
  updateLocalNode,
  appendLocalNodes,
  nodeCatalog,
  parseWorkspaceRules,
  projectDocumentSchema,
  readTemplateUrl,
  setRoutingGroups,
  workspaceId,
  validateMihomoSettings,
  type ProjectSource,
} from '@subweave/project';
import { parse, stringify } from 'yaml';
import { createHash } from 'node:crypto';
import { InputValidationError, UserActionError } from './input-error.js';

const text = (value: unknown, label: string) => {
  if (typeof value !== 'string' || !value.trim())
    throw new UserActionError(`请填写${label}`);
  return value;
};
const list = (value: unknown): string[] => {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string'))
    throw new UserActionError('选择列表无效');
  return [...new Set(value)];
};

/** Old projects may predate the personal flag. Pin the fallback before changing source order. */
export function defaultLocalSource(sources: ProjectSource[]) {
  return (
    sources.find((s) => s.type === 'inline' && s.managed === 'personal') ??
    sources.find((s) => s.type === 'inline')
  );
}

export function guardSourceDeletion(
  sources: ProjectSource[],
  source: ProjectSource,
) {
  if (defaultLocalSource(sources)?.id === source.id)
    throw new UserActionError('默认本地分组不能删除。可以改名或删除组内节点。');
}

/** Draft-only commands: never save, publish, or create a subscription implicitly. */
export async function editWorkspace(
  payload: Record<string, unknown>,
  fetchTemplate = readTemplateUrl,
  readFileSource?: (
    source: Extract<ProjectSource, { type: 'file' }>,
  ) => Promise<string>,
) {
  if (payload.action === 'import-base')
    return importBaseConfiguration(
      text(payload.template, '基础配置'),
      text(payload.name, '素材名称'),
    );
  const document = projectDocumentSchema.parse(
    parse(text(payload.content, '项目配置'), {
      uniqueKeys: true,
      maxAliasCount: 20,
    }),
  );
  const profileId =
    typeof payload.profileId === 'string'
      ? payload.profileId
      : document.defaultProfile;
  const profile = document.profiles.find((profile) => profile.id === profileId);
  const resolved = resolveProfile(
    profileId,
    document.profiles as readonly ProfileDefinition[],
    document.routingPlans,
  );
  if (!profile || !resolved.ok)
    throw new UserActionError('订阅版本不存在或继承无效');
  const currentOrder = resolved.value.routingPlanId
    ? [...resolved.value.trafficRuleGroupIds]
    : [...resolved.value.trafficRuleGroupIds].sort((a, b) => {
        const rank = (id: string) =>
          document.trafficRuleGroups.find((g) => g.id === id)?.origin ===
          'custom'
            ? 0
            : 1;
        return rank(a) - rank(b);
      });
  const saveVersionRouting = (ids: readonly string[]) => {
    const custom = new Set(
      document.trafficRuleGroups
        .filter((group) => group.origin === 'custom')
        .map((group) => group.id),
    );
    setRoutingGroups(
      document,
      profile,
      profile.routingPlanId
        ? ids
        : [
            ...ids.filter((id) => custom.has(id)),
            ...ids.filter((id) => !custom.has(id)),
          ],
      profile.routingPlanId ? undefined : `${profile.name} · 路由`,
      resolved.value,
    );
  };
  const effectivePolicyGroups = () =>
    document.policyGroups.map(
      (group) =>
        profile.policyGroupOverrides?.find(
          (override) => override.id === group.id,
        ) ?? group,
    );
  const usersOfRuleGroup = (id: string) =>
    document.profiles.filter((other) => {
      const resolution = resolveProfile(
        other.id,
        document.profiles as readonly ProfileDefinition[],
        document.routingPlans,
      );
      return (
        !resolution.ok || resolution.value.trafficRuleGroupIds.includes(id)
      );
    });
  const usedElsewhere = (id: string) =>
    document.routingPlans.some(
      (plan) => plan.id !== profile.routingPlanId && plan.groupIds.includes(id),
    ) || usersOfRuleGroup(id).some((other) => other.id !== profileId);
  const builtIns = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS']);
  if (payload.action === 'import-material') {
    if (
      payload.conflictPolicy !== undefined &&
      payload.conflictPolicy !== 'none' &&
      payload.conflictPolicy !== 'ip' &&
      payload.conflictPolicy !== 'ip-port'
    )
      throw new UserActionError('请选择有效的冲突处理方式');
    const url =
      typeof payload.url === 'string' && payload.url.trim()
        ? payload.url.trim()
        : undefined;
    const content = url
      ? await fetchTemplate(url)
      : text(payload.template, '模板或节点内容');
    if (
      payload.includeRules !== undefined &&
      typeof payload.includeRules !== 'boolean'
    )
      throw new UserActionError('规则选择无效');
    return importMaterial(document, content, {
      name: text(payload.name, '素材名称'),
      profileId,
      ...(typeof payload.groupId === 'string' && payload.groupId
        ? { groupId: payload.groupId }
        : {}),
      attach: payload.attach !== false,
      ...(url ? { url } : {}),
      ...(typeof payload.location === 'string'
        ? { location: payload.location }
        : {}),
      ...(typeof payload.prefix === 'string' ? { prefix: payload.prefix } : {}),
      includeRules: payload.includeRules === true,
      extractUnusedRules: payload.extractUnusedRules !== false,
      ...(typeof payload.ruleTarget === 'string' && payload.ruleTarget
        ? { ruleTarget: payload.ruleTarget }
        : {}),
      metered: payload.metered === true,
      ...(payload.conflictPolicy !== undefined
        ? { conflictPolicy: payload.conflictPolicy }
        : {}),
    });
  }
  let selectedProfileId = profileId;
  let report: { message: string } | undefined;
  let changedCatalog: ReturnType<typeof nodeCatalog> | undefined;
  let changedSourceId: string | undefined;
  if (payload.action === 'add-personal-nodes') {
    if (typeof payload.attach !== 'boolean')
      throw new UserActionError('请选择是否加入当前版本');
    const groupId = typeof payload.groupId === 'string' ? payload.groupId : '';
    if (
      groupId &&
      (!payload.attach || !resolved.value.policyGroupIds.includes(groupId))
    )
      throw new UserActionError('策略组不属于当前版本，或未选择加入版本');
    const specified = payload.sourceId !== undefined;
    let source = specified
      ? document.sources.find((item) => item.id === payload.sourceId)
      : document.sources.find(
          (item) => item.type === 'inline' && item.managed === 'personal',
        );
    if (specified && source?.type !== 'inline')
      throw new UserActionError('请选择现有本地分组，外部订阅和文件来源只读。');
    if (!source) {
      source = {
        id: workspaceId('personal'),
        name: '本地维护',
        type: 'inline',
        managed: 'personal',
        priority: 100,
        content: 'proxies: []\n',
      };
      document.sources.push(source);
    }
    if (source.type !== 'inline') throw new UserActionError('个人节点存储无效');
    const previousIds = nodeCatalog(source.content, source.id).map(
      (node) => node.id,
    );
    if (
      profile.common &&
      previousIds.length &&
      !resolved.value.sourceIds.includes(source.id) &&
      payload.confirmAttachSource !== true
    )
      throw new UserActionError(
        '该分组当前不在通用配置中，请先确认将整个分组重新加入。',
      );
    const incoming = isProxyRecord(payload.proxy)
      ? stringify({ proxies: [payload.proxy] })
      : text(payload.nodes, '节点链接或 YAML');
    let added;
    try {
      added = appendLocalNodes(source, incoming);
    } catch (error) {
      if (
        error instanceof Error &&
        /^(节点解析失败：|没有可添加的节点|节点含有当前无法无损转换|当前来源无法无损转换|本地节点集合超过)/u.test(
          error.message,
        )
      )
        throw new UserActionError(error.message);
      throw error;
    }
    const requestedIds = added.requestedNodeIds;
    changedSourceId = source.id;
    changedCatalog = added.catalog;
    // Explicit additions may extend only this version's whitelist, never other versions.
    if (payload.attach && requestedIds.length) {
      const selected = resolved.value.nodeSelection;
      const previouslyIncluded =
        resolved.value.sourceIds.includes(source.id) &&
        (!selected?.sourceIds || selected.sourceIds.includes(source.id));
      profile.sourceIds = {
        operation: 'replace',
        values: [...new Set([...resolved.value.sourceIds, source.id])],
      };
      profile.nodeSelection = {
        ...(selected?.sourceIds
          ? { sourceIds: [...new Set([...selected.sourceIds, source.id])] }
          : {}),
        ...(selected?.nodeIds
          ? {
              nodeIds: [...new Set([...selected.nodeIds, ...requestedIds])],
            }
          : {}),
        excludeNodeIds: [
          ...new Set([
            ...(selected?.excludeNodeIds ?? []),
            ...(!previouslyIncluded && !selected?.nodeIds ? previousIds : []),
          ]),
        ].filter((id) => !requestedIds.includes(id)),
      };
      if (groupId) {
        const hasDefault = document.assignmentRules.some(
          (rule) =>
            resolved.value.assignmentRuleIds.includes(rule.id) &&
            rule.matcher.type === 'source' &&
            rule.matcher.sourceIds.includes(source.id),
        );
        if (
          !hasDefault &&
          !previousIds.length &&
          source.managed === 'personal'
        ) {
          const id = workspaceId('personal-default');
          document.assignmentRules.push({
            id,
            priority: -1000,
            matcher: { type: 'source', sourceIds: [source.id] },
            actions: [{ type: 'add-to-group', groupId }],
            terminal: true,
          });
          profile.assignmentRuleIds = {
            operation: 'replace',
            values: [...resolved.value.assignmentRuleIds, id],
          };
        }
        const original = effectivePolicyGroups().find(
          (group) => group.id === groupId,
        );
        if (!original) throw new UserActionError('策略组不存在');
        profile.policyGroupOverrides = [
          ...(profile.policyGroupOverrides ?? []).filter(
            (group) => group.id !== groupId,
          ),
          {
            ...structuredClone(original),
            nodeIds: [
              ...new Set([...(original.nodeIds ?? []), ...requestedIds]),
            ],
          },
        ];
      }
    }
    if (!payload.attach && added.addedNodeIds.length) {
      const selected = resolved.value.nodeSelection;
      profile.nodeSelection = {
        ...(selected?.sourceIds ? { sourceIds: [...selected.sourceIds] } : {}),
        ...(selected?.nodeIds ? { nodeIds: [...selected.nodeIds] } : {}),
        excludeNodeIds: [
          ...new Set([
            ...(selected?.excludeNodeIds ?? []),
            ...added.addedNodeIds,
          ]),
        ],
      };
    }
    report = {
      message: `已新增 ${String(added.addedNodeIds.length)} 个节点${added.skipped ? `，跳过 ${String(added.skipped)} 个重复连接` : ''}；${payload.attach ? '所选节点已明确加入当前版本' : '新增节点仅存入节点库，未加入当前版本；其他版本仍按各自的跟随或白名单设置生效'}。`,
    };
  } else if (payload.action === 'save-version-outputs') {
    const outputs = projectDocumentSchema.shape.outputs.safeParse(
      payload.outputs,
    );
    if (!outputs.success || payload.outputs === undefined)
      throw new UserActionError(
        '请至少选择一种不重复的发布格式：Mihomo 或 URI',
      );
    profile.outputs = outputs.data;
  } else if (
    payload.action === 'inspect-node-source' ||
    payload.action === 'inspect-node' ||
    payload.action === 'save-node' ||
    payload.action === 'delete-node' ||
    payload.action === 'toggle-node'
  ) {
    const source = document.sources.find(
      (item) => item.id === payload.sourceId,
    );
    if (!source) throw new UserActionError('节点来源不存在');
    const nodeId =
      typeof payload.nodeId === 'string' ? payload.nodeId : undefined;
    if (
      payload.action === 'inspect-node-source' ||
      payload.action === 'inspect-node'
    ) {
      const content =
        source.type === 'url'
          ? await fetchTemplate(source.url)
          : source.type === 'inline'
            ? source.content
            : await readFileSource?.(source);
      if (content === undefined)
        throw new UserActionError('不能读取该服务器文件');
      if (payload.action === 'inspect-node-source')
        return { nodes: nodeCatalog(content, source.id) };
      if (!nodeId) throw new UserActionError('请选择节点');
      // Authenticated explicit read only. Keep diagnostic redaction independent of editable data.
      return {
        nodeDetails: JSON.stringify(
          inspectSourceNode(content, source.id, nodeId),
        ),
      };
    }
    if (payload.action === 'toggle-node') {
      if (
        !nodeId ||
        !/^[a-f0-9]{32}$/u.test(nodeId) ||
        typeof payload.enabled !== 'boolean'
      )
        throw new UserActionError('节点标识或启用状态无效');
      source.disabledNodeIds = payload.enabled
        ? (source.disabledNodeIds ?? []).filter((item) => item !== nodeId)
        : [...new Set([...(source.disabledNodeIds ?? []), nodeId])];
    } else {
      if (source.type !== 'inline')
        throw new UserActionError(
          '远程或服务器文件节点不可直接改写，请复制到本地来源',
        );
      if (payload.action === 'save-node' && !isProxyRecord(payload.proxy))
        throw new UserActionError('节点字段无效');
      if (payload.action === 'delete-node' && !nodeId)
        throw new UserActionError('请选择待删除节点');
      const groupId =
        typeof payload.groupId === 'string' && payload.groupId
          ? payload.groupId
          : undefined;
      if (groupId && !resolved.value.policyGroupIds.includes(groupId))
        throw new UserActionError('策略组不属于当前版本');
      changedCatalog = updateLocalNode(document, source, {
        ...(nodeId ? { nodeId } : {}),
        ...(isProxyRecord(payload.proxy) && payload.action === 'save-node'
          ? { proxy: payload.proxy }
          : {}),
        ...(groupId ? { groupId } : {}),
        profileId,
        detach: payload.detach === true,
      });
      changedSourceId = source.id;
    }
  } else if (
    payload.action === 'inspect-online-rules' ||
    payload.action === 'save-online-rules'
  ) {
    const url = text(payload.url, '公开规则地址').trim();
    if (url.length > 4096) throw new UserActionError('规则地址过长');
    const format = text(payload.format, '规则格式');
    const targetId = text(payload.target, '本地出口');
    const target = resolved.value.policyGroupIds.includes(targetId)
      ? { targetGroupId: targetId }
      : ['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'].includes(targetId)
        ? {
            targetBuiltIn: targetId as
              | 'DIRECT'
              | 'REJECT'
              | 'REJECT-DROP'
              | 'PASS',
          }
        : undefined;
    if (!target)
      throw new UserActionError('请选择当前版本中的本地策略或内置出口');
    const previous =
      typeof payload.id === 'string'
        ? document.trafficRuleGroups.find(
            (g) =>
              g.id === payload.id &&
              (g.onlineSourceId ?? g.clientProvider) &&
              currentOrder.includes(g.id),
          )
        : undefined;
    if (payload.id !== undefined && !previous)
      throw new UserActionError('此版本未启用该在线规则组');
    // Common subscribers follow the same plan; editing it must not orphan
    // the old address or leave the old source in the refresh queue.
    const previousIsShared =
      previous &&
      (profile.common
        ? document.routingPlans.some(
            (plan) =>
              plan.id !== profile.routingPlanId &&
              plan.groupIds.includes(previous.id),
          ) ||
          usersOfRuleGroup(previous.id).some(
            (other) =>
              other.id !== profileId &&
              (other.routingPlanId !== undefined ||
                other.trafficRuleGroupIds?.values.includes(previous.id)),
          )
        : usedElsewhere(previous.id));
    const id =
      previous && !previousIsShared ? previous.id : workspaceId('online-rules');
    const oldSource =
      previous && !previousIsShared ? previous.onlineSourceId : undefined;
    const sourceIndex =
      oldSource &&
      !document.trafficRuleGroups.some(
        (group) =>
          group.id !== id &&
          (group.onlineSourceId === oldSource ||
            group.sourceIds.includes(oldSource)),
      ) &&
      !document.profiles.some((p) =>
        p.trafficRuleSourceIds?.values.includes(oldSource),
      ) &&
      !document.routingPlans.some((p) => p.sourceIds?.includes(oldSource))
        ? document.trafficRuleSources.findIndex((item) => item.id === oldSource)
        : -1;
    let updated: (typeof document.trafficRuleGroups)[number];
    const base = {
      id,
      origin: 'template' as const,
      enabled: previous?.enabled ?? true,
      ...(previous?.ownerProfileId ? { ownerProfileId: profileId } : {}),
    };
    if (payload.mode === 'client') {
      if (payload.action !== 'save-online-rules')
        throw new UserActionError('客户端清单不会由服务器读取或预览');
      if (payload.confirmPublicUrl !== true)
        throw new UserActionError('请确认此公开地址可以下发给所有订阅接收者');
      const result = projectDocumentSchema.shape.trafficRuleGroups
        .unwrap()
        .element.safeParse({
          ...base,
          name: text(payload.name, '在线规则组名称').trim(),
          clientProvider: {
            url,
            format,
            behavior: payload.behavior,
            interval: payload.interval,
            confirmPublicUrl: true,
            ...target,
          },
        });
      if (!result.success)
        throw new UserActionError(
          '请使用公开 HTTPS 域名路径（不含凭据、端口或查询参数），检查清单类型、格式及更新周期（300–2592000 秒）。MRS 不支持 classical。',
        );
      updated = result.data;
      if (sourceIndex !== -1)
        document.trafficRuleSources.splice(sourceIndex, 1);
      report = {
        message: '已将客户端清单加入草稿。发布后由接收者的客户端直接下载。',
      };
    } else {
      if (
        previous?.clientProvider &&
        payload.mode !== 'auto' &&
        payload.mode !== 'review'
      )
        throw new UserActionError('请明确切换至服务端同步');
      const upstreamTargets =
        payload.upstreamTargets === undefined
          ? []
          : list(payload.upstreamTargets);
      const sourceId = workspaceId('online-source');
      const sourceSchema =
        projectDocumentSchema.shape.trafficRuleSources.unwrap().element;
      // Validate the URL and selected format before fetching.
      const source = sourceSchema.parse({
        id: sourceId,
        type: 'url',
        url,
        format,
        ...target,
        requireRules: true,
        ...(format === 'clash-config'
          ? {
              upstreamTargets: upstreamTargets.length
                ? upstreamTargets
                : ['preview'],
            }
          : {}),
        staleIfErrorSeconds: 604_800,
      });
      const inspected = inspectOnlineRules(
        await fetchTemplate(url),
        format,
        upstreamTargets,
        target,
      );
      const digest =
        inspected.digest &&
        createHash('sha256')
          .update(JSON.stringify([profileId, url, inspected.digest]))
          .digest('hex');
      if (payload.action === 'inspect-online-rules') {
        const condition = (r: {
          matcher: string;
          value?: string | undefined;
        }) => `${r.matcher}\0${r.value ?? ''}`;
        const local = new Set(
          [
            ...document.trafficRules.filter((r) =>
              resolved.value.trafficRuleIds.includes(r.id),
            ),
            ...document.trafficRuleGroups
              .filter(
                (g) =>
                  currentOrder.includes(g.id) &&
                  g.enabled &&
                  g.id !== previous?.id,
              )
              .flatMap((g) => g.rules),
          ].map(condition),
        );
        const key = (r: {
          matcher: string;
          value?: string | undefined;
          targetGroupId?: string | undefined;
          targetBuiltIn?: string | undefined;
          noResolve?: boolean | undefined;
        }) =>
          JSON.stringify([
            r.matcher,
            r.value,
            r.targetGroupId,
            r.targetBuiltIn,
            !!r.noResolve,
          ]);
        const before = new Set(previous?.rules.map(key));
        const after = new Set(inspected.rules.map(key));
        const added = inspected.rules.filter((r) => !before.has(key(r)));
        const removed = previous?.rules.filter((r) => !after.has(key(r))) ?? [];
        return {
          preview: {
            digest,
            categories: inspected.categories,
            count: inspected.rules.length,
            exactOverlap: inspected.rules.filter((r) => local.has(condition(r)))
              .length,
            sample: inspected.rules.slice(0, 20),
            diagnostics: inspected.diagnostics,
            ...(previous &&
            !previous.clientProvider &&
            !previous.sourceIds.length &&
            digest
              ? {
                  diff: {
                    added: added.length,
                    removed: removed.length,
                    additions: added.slice(0, 10),
                    removals: removed.slice(0, 10),
                  },
                }
              : {}),
          },
        };
      }
      if (!digest || digest !== payload.digest)
        throw new UserActionError('规则选择或上游内容已变化，请重新预览后应用');
      if (payload.mode !== 'auto' && payload.mode !== 'review')
        throw new UserActionError('请选择更新方式');
      if (sourceIndex !== -1 && oldSource) source.id = oldSource;
      if (sourceIndex !== -1) document.trafficRuleSources[sourceIndex] = source;
      else document.trafficRuleSources.push(source);
      updated = {
        ...base,
        name: text(payload.name, '在线规则组名称').trim(),
        onlineSourceId: source.id,
        rules:
          payload.mode === 'review'
            ? inspected.rules.map((r, index) => ({
                ...r,
                id: `${id}-${String(index + 1)}`,
              }))
            : [],
        sourceIds: payload.mode === 'auto' ? [source.id] : [],
      };
      report = {
        message: `已将 ${String(inspected.rules.length)} 条在线规则的配置应用到当前版本草稿；确认发布后才会生效。`,
      };
    }
    if (id === previous?.id)
      document.trafficRuleGroups[document.trafficRuleGroups.indexOf(previous)] =
        updated;
    else document.trafficRuleGroups.push(updated);
    setRoutingGroups(
      document,
      profile,
      previous
        ? currentOrder.map((item) => (item === previous.id ? id : item))
        : [...currentOrder, id],
      profile.routingPlanId ? undefined : `${profile.name} · 路由`,
      resolved.value,
    );
  } else if (payload.action === 'save-routing-plan') {
    setRoutingGroups(
      document,
      profile,
      currentOrder,
      text(payload.name, '路由方案名称').trim(),
      resolved.value,
    );
  } else if (payload.action === 'split-rule-group') {
    const group = document.trafficRuleGroups.find(
      (g) => g.id === payload.id && currentOrder.includes(g.id),
    );
    const after = payload.after;
    if (
      !group ||
      group.onlineSourceId ||
      group.clientProvider ||
      group.sourceIds.length
    )
      throw new UserActionError('仅可拆分当前方案内的静态规则组');
    if (
      typeof after !== 'number' ||
      !Number.isInteger(after) ||
      after < 1 ||
      after >= group.rules.length
    )
      throw new UserActionError('拆分位置必须在规则组内，且两部分都要有规则');
    const front = workspaceId('rules');
    const back = workspaceId('rules');
    document.trafficRuleGroups.push(
      {
        ...group,
        id: front,
        name: group.name,
        rules: group.rules
          .slice(0, after)
          .map((r, i) => ({ ...r, id: `${front}-${String(i + 1)}` })),
      },
      {
        ...group,
        id: back,
        name: text(payload.name, '拆出规则组名称').trim(),
        rules: group.rules
          .slice(after)
          .map((r, i) => ({ ...r, id: `${back}-${String(i + 1)}` })),
      },
    );
    setRoutingGroups(
      document,
      profile,
      currentOrder.flatMap((id) => (id === group.id ? [front, back] : [id])),
      profile.routingPlanId ? undefined : `${profile.name} · 路由`,
      resolved.value,
    );
    report = {
      message:
        '已拆为相邻的两个规则组，匹配顺序不变；原组留在规则库供其他版本使用。',
    };
  } else if (payload.action === 'bind-routing-plan') {
    const id = text(payload.id, '路由方案');
    if (!document.routingPlans.some((plan) => plan.id === id))
      throw new UserActionError('路由方案不存在');
    profile.routingPlanId = id;
  } else if (payload.action === 'delete-routing-plan') {
    const id = text(payload.id, '路由方案');
    const references = document.profiles.filter(
      (other) => other.routingPlanId === id,
    );
    if (references.length)
      throw new UserActionError(
        `路由方案仍被引用：${references.map((item) => item.name).join('、')}`,
      );
    document.routingPlans = document.routingPlans.filter(
      (plan) => plan.id !== id,
    );
  } else if (payload.action === 'delete-rule-group') {
    const id = text(payload.id, '规则组');
    const references = [
      ...usersOfRuleGroup(id).map((p) => p.name),
      ...document.routingPlans
        .filter((p) => p.groupIds.includes(id))
        .map((p) => p.name),
    ];
    if (references.length)
      throw new UserActionError(`规则组仍被引用：${references.join('、')}`);
    const group = document.trafficRuleGroups.find((item) => item.id === id);
    if (!group) throw new UserActionError('规则组不存在');
    document.trafficRuleGroups = document.trafficRuleGroups.filter(
      (item) => item.id !== id,
    );
    for (const material of document.materials)
      material.ruleGroupIds = material.ruleGroupIds.filter(
        (item) => item !== id,
      );
    for (const p of document.profiles)
      if (p.trafficRuleGroupIds)
        p.trafficRuleGroupIds.values = p.trafficRuleGroupIds.values.filter(
          (item) => item !== id,
        );
    if (
      group.onlineSourceId &&
      !document.trafficRuleGroups.some(
        (g) =>
          g.onlineSourceId === group.onlineSourceId ||
          g.sourceIds.includes(group.onlineSourceId ?? ''),
      ) &&
      !document.profiles.some((p) =>
        p.trafficRuleSourceIds?.values.includes(group.onlineSourceId ?? ''),
      ) &&
      !document.routingPlans.some((p) =>
        p.sourceIds?.includes(group.onlineSourceId ?? ''),
      )
    )
      document.trafficRuleSources = document.trafficRuleSources.filter(
        (s) => s.id !== group.onlineSourceId,
      );
  } else if (payload.action === 'save-routing-fallback') {
    const target = text(payload.target, '兜底策略');
    if (
      !resolved.value.policyGroupIds.includes(target) &&
      !builtIns.has(target)
    )
      throw new UserActionError('兜底出口不属于当前版本');
    const id = workspaceId('fallback-match');
    const entry = projectDocumentSchema.shape.trafficRules.element.parse({
      id,
      matcher: 'MATCH',
      ...(builtIns.has(target)
        ? { targetBuiltIn: target }
        : { targetGroupId: target }),
    });
    document.trafficRules.push(entry);
    setRoutingGroups(
      document,
      profile,
      currentOrder,
      profile.routingPlanId ? undefined : `${profile.name} · 路由`,
      resolved.value,
    );
    const plan = document.routingPlans.find(
      (item) => item.id === profile.routingPlanId,
    );
    if (!plan) throw new UserActionError('路由方案不存在');
    const priorMatch = new Set(
      document.trafficRules
        .filter((r) => r.matcher === 'MATCH')
        .map((r) => r.id),
    );
    plan.ruleIds = [
      ...resolved.value.trafficRuleIds.filter(
        (ruleId) => !priorMatch.has(ruleId),
      ),
      id,
    ];
  } else if (
    payload.action === 'archive-version' ||
    payload.action === 'delete-version'
  ) {
    if (profile.id === document.defaultProfile)
      throw new UserActionError('不能归档或删除默认版本');
    if (payload.action === 'archive-version')
      profile.archived = payload.archived === true;
    else {
      if (!profile.archived)
        throw new UserActionError('请先归档版本，再删除版本草稿');
      const children = document.profiles.filter((other) =>
        other.extends?.includes(profile.id),
      );
      if (children.length)
        throw new UserActionError(
          `以下版本仍继承它：${children.map((other) => other.name).join('、')}`,
        );
      document.profiles = document.profiles.filter(
        (other) => other.id !== profile.id,
      );
      selectedProfileId = document.defaultProfile;
    }
  } else if (payload.action === 'create-version') {
    const id = workspaceId('version');
    const created: (typeof document.profiles)[number] = {
      id,
      name: text(payload.name, '版本名称'),
      publicationId: workspaceId('sub'),
      extends: [profileId],
      assignmentRuleIds: {
        operation: 'replace',
        values: [...resolved.value.assignmentRuleIds],
      },
      localPolicyGroupIds: [...resolved.value.policyGroupIds],
      ...(profile.policyGroupOverrides?.length
        ? {
            policyGroupOverrides: structuredClone(profile.policyGroupOverrides),
          }
        : {}),
      nodeSelection: { sourceIds: [], nodeIds: [] },
      removeSettings: [
        'secret',
        'authentication',
        'tls',
        'external-controller',
        'external-controller-tls',
        'external-controller-unix',
        'external-controller-pipe',
        'external-controller-cors',
        'external-doh-server',
        'external-ui',
        'external-ui-url',
        'external-ui-name',
        'proxy-providers',
      ],
    };
    document.profiles.push(created);
    const remoteRules = new Set(
      document.trafficRuleSources
        .filter((source) => source.type === 'url')
        .map((source) => source.id),
    );
    const online = new Set(
      document.trafficRuleGroups
        .filter(
          (group) =>
            !!group.onlineSourceId ||
            !!group.clientProvider ||
            group.sourceIds.some((sourceId) => remoteRules.has(sourceId)),
        )
        .map((group) => group.id),
    );
    setRoutingGroups(
      document,
      created,
      currentOrder.filter((groupId) => !online.has(groupId)),
      `${created.name} · 路由`,
      {
        trafficRuleIds: resolved.value.trafficRuleIds,
        trafficRuleSourceIds: resolved.value.trafficRuleSourceIds.filter(
          (sourceId) => !remoteRules.has(sourceId),
        ),
      },
    );
    selectedProfileId = id;
  } else if (payload.action === 'rename-version') {
    profile.name = text(payload.name, '版本名称').trim();
  } else if (payload.action === 'save-client-setting') {
    const key = text(payload.key, '设置项').trim();
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,127}$/u.test(key) ||
      ['proxies', 'proxy-groups', 'rules', 'prototype', 'constructor'].includes(
        key,
      )
    )
      throw new UserActionError('不能在此编辑该配置字段');
    if (!['inherit', 'remove', 'override'].includes(String(payload.mode)))
      throw new UserActionError('设置操作无效');
    const entries = Object.entries(profile.settings ?? {}).filter(
      ([item]) => item !== key,
    );
    profile.removeSettings = (profile.removeSettings ?? []).filter(
      (item) => item !== key,
    );
    if (payload.mode === 'remove') profile.removeSettings.push(key);
    if (payload.mode === 'override') {
      const value = payload.value;
      if (value === undefined) throw new UserActionError('请填写设置值');
      const diagnostics = validateMihomoSettings({ [key]: value });
      if (diagnostics.length) throw new InputValidationError(diagnostics);
      if (
        [
          'port',
          'mixed-port',
          'socks-port',
          'redir-port',
          'tproxy-port',
        ].includes(key) &&
        (typeof value !== 'number' ||
          !Number.isInteger(value) ||
          value < 0 ||
          value > 65535)
      )
        throw new UserActionError('端口必须为 0–65535 的整数');
      if (['allow-lan', 'ipv6'].includes(key) && typeof value !== 'boolean')
        throw new UserActionError('该设置必须为 true 或 false');
      if (['dns', 'tun'].includes(key) && !isProxyRecord(value))
        throw new UserActionError('DNS 和 TUN 设置必须是 JSON 对象');
      entries.push([key, value]);
    }
    profile.settings = Object.fromEntries(entries);
  } else if (payload.action === 'save-version') {
    profile.name = text(payload.name, '版本名称');
    const sourceIds = list(payload.sourceIds);
    if (
      sourceIds.some(
        (id) => !document.sources.some((source) => source.id === id),
      )
    )
      throw new UserActionError('节点模块不存在');
    profile.sourceIds = {
      operation: 'replace',
      values: sourceIds,
    };
    const additionalRuleIds: string[] = [];
    const defaultGroup = document.policyGroups.find(
      (group) =>
        group.id === payload.groupId &&
        resolved.value.policyGroupIds.includes(group.id),
    );
    if (payload.groupId && !defaultGroup)
      throw new UserActionError('默认策略组不属于当前版本');
    if (defaultGroup)
      for (const sourceId of sourceIds.filter(
        (id) => !resolved.value.sourceIds.includes(id),
      )) {
        const id = workspaceId('fallback');
        document.assignmentRules.push({
          id,
          priority: -1000,
          matcher: { type: 'source', sourceIds: [sourceId] },
          actions: [{ type: 'add-to-group', groupId: defaultGroup.id }],
          terminal: true,
        });
        additionalRuleIds.push(id);
      }
    if (additionalRuleIds.length)
      profile.assignmentRuleIds = {
        operation: 'replace',
        values: [...resolved.value.assignmentRuleIds, ...additionalRuleIds],
      };
    const selectedNodes =
      payload.nodeIds === undefined ? undefined : list(payload.nodeIds);
    profile.nodeSelection = {
      sourceIds,
      ...(resolved.value.nodeSelection?.excludeNodeIds
        ? {
            excludeNodeIds:
              payload.clearExclusions === true
                ? []
                : resolved.value.nodeSelection.excludeNodeIds.filter(
                    (id) => !selectedNodes?.includes(id),
                  ),
          }
        : {}),
      ...(selectedNodes === undefined ? {} : { nodeIds: selectedNodes }),
    };
    const ruleGroupIds = list(payload.ruleGroupIds);
    if (
      ruleGroupIds.some(
        (id) => !document.trafficRuleGroups.some((group) => group.id === id),
      )
    )
      throw new UserActionError('规则分组不存在');
    if (
      ruleGroupIds.join('\0') !== resolved.value.trafficRuleGroupIds.join('\0')
    )
      saveVersionRouting(ruleGroupIds);
  } else if (payload.action === 'select-rule-groups') {
    const ids = list(payload.ids);
    if (
      ids.some(
        (id) => !document.trafficRuleGroups.some((group) => group.id === id),
      )
    )
      throw new UserActionError('规则分组不存在');
    saveVersionRouting(ids);
  } else if (payload.action === 'reset-policy-group') {
    const id = text(payload.id, '策略组');
    if (!profile.policyGroupOverrides?.some((group) => group.id === id))
      throw new UserActionError('当前版本没有此策略组覆盖');
    profile.policyGroupOverrides = profile.policyGroupOverrides.filter(
      (group) => group.id !== id,
    );
  } else if (payload.action === 'save-policy-group') {
    const existing = document.policyGroups.find(
      (group) => group.id === payload.id,
    );
    const id = existing?.id ?? workspaceId('policy');
    if (
      !payload.group ||
      typeof payload.group !== 'object' ||
      Array.isArray(payload.group)
    )
      throw new UserActionError('策略组无效');
    const group = projectDocumentSchema.shape.policyGroups.element.parse({
      ...payload.group,
      id,
    });
    if (existing) {
      const others = (profile.policyGroupOverrides ?? []).filter(
        (item) => item.id !== id,
      );
      if (payload.editShared === true) {
        document.policyGroups[document.policyGroups.indexOf(existing)] = group;
        profile.policyGroupOverrides = others;
      } else profile.policyGroupOverrides = [...others, group];
    } else document.policyGroups.push(group);
    if (!resolved.value.policyGroupIds.includes(id))
      profile.localPolicyGroupIds = [...resolved.value.policyGroupIds, id];
  } else if (payload.action === 'delete-policy-group') {
    const id = text(payload.id, '策略组');
    const references = [
      ...[
        ...document.policyGroups,
        ...document.profiles.flatMap((item) => item.policyGroupOverrides ?? []),
      ]
        .filter(
          (g) =>
            g.id !== id &&
            (g.groupIds?.includes(id) === true ||
              g.memberOrder?.includes(`group:${id}`) === true),
        )
        .map((g) => g.name),
      ...document.trafficRuleGroups
        .filter(
          (g) =>
            g.clientProvider?.targetGroupId === id ||
            g.rules.some((r) => r.targetGroupId === id),
        )
        .map((g) => g.name),
      ...document.trafficRuleSources
        .filter((r) => r.targetGroupId === id)
        .map((r) => r.id),
      ...document.trafficRules
        .filter((r) => r.targetGroupId === id)
        .map((r) => r.id),
      ...document.assignmentRules
        .filter((r) =>
          r.actions.some(
            (a) =>
              (a.type === 'add-to-group' || a.type === 'remove-from-group') &&
              a.groupId === id,
          ),
        )
        .map((r) => r.id),
    ];
    if (references.length)
      throw new UserActionError(
        `策略组仍被引用：${references.slice(0, 10).join('、')}`,
      );
    document.policyGroups = document.policyGroups.filter(
      (group) => group.id !== id,
    );
    for (const item of document.profiles) {
      if (item.localPolicyGroupIds)
        item.localPolicyGroupIds = item.localPolicyGroupIds.filter(
          (value) => value !== id,
        );
      if (item.policyGroupOverrides)
        item.policyGroupOverrides = item.policyGroupOverrides.filter(
          (group) => group.id !== id,
        );
      if (item.policyGroupIds)
        item.policyGroupIds.values = item.policyGroupIds.values.filter(
          (value) => value !== id,
        );
    }
  } else if (payload.action === 'extract-material-rules') {
    const material = document.materials.find(
      (material) => material.id === payload.materialId,
    );
    if (!material?.ruleTemplate)
      throw new UserActionError('没有待映射的规则模板');
    const id = workspaceId('rules');
    const rules = parseWorkspaceRules(
      material.ruleTemplate,
      { policyGroups: effectivePolicyGroups() },
      {
        id,
        target: text(payload.target, '本地目标策略'),
      },
    );
    document.trafficRuleGroups.push({
      id,
      name: `${material.name} · 规则`,
      origin: 'template',
      enabled: true,
      rules,
      sourceIds: [],
    });
    material.ruleGroupIds.push(id);
    delete material.ruleTemplate;
  } else if (
    [
      'save-rule-group',
      'save-rule-entry',
      'delete-rule-entry',
      'move-rule-entry',
    ].includes(String(payload.action))
  ) {
    const existing = document.trafficRuleGroups.find(
      (group) => group.id === payload.id,
    );
    if (payload.id !== undefined && !existing)
      throw new UserActionError('规则组已不存在，请重新加载');
    if (existing?.onlineSourceId || existing?.clientProvider)
      throw new UserActionError('请通过在线规则编辑或确认更新');
    const shared = existing && usedElsewhere(existing.id);
    const id =
      existing && (!shared || payload.editShared === true)
        ? existing.id
        : workspaceId('rules');
    if (
      payload.action !== 'save-rule-group' &&
      (!existing || existing.sourceIds.length)
    )
      throw new UserActionError('请选择一个静态规则组');
    const rules =
      payload.action === 'save-rule-group'
        ? parseWorkspaceRules(
            text(payload.rules, '规则内容'),
            { policyGroups: effectivePolicyGroups() },
            {
              id,
              allowFinal: true,
              ...(typeof payload.target === 'string' && payload.target
                ? { target: payload.target }
                : {}),
            },
          )
        : [...(existing?.rules ?? [])];
    if (payload.action !== 'save-rule-group') {
      const index =
        typeof payload.ruleId === 'string'
          ? rules.findIndex((r) => r.id === payload.ruleId)
          : -1;
      if (payload.ruleId !== undefined && index === -1)
        throw new UserActionError('规则已不存在');
      if (payload.action === 'save-rule-entry') {
        const rule = parseWorkspaceRules(
          text(payload.rules, '规则'),
          { policyGroups: effectivePolicyGroups() },
          { id: workspaceId('entry'), allowFinal: true },
        );
        if (rule.length !== 1 || !rule[0])
          throw new UserActionError('一次只能编辑一条规则');
        if (index < 0) rules.push(rule[0]);
        else rules[index] = { ...rule[0], id: rules[index]?.id ?? rule[0].id };
      } else if (payload.action === 'delete-rule-entry' && index >= 0)
        rules.splice(index, 1);
      else if (
        payload.action === 'move-rule-entry' &&
        index >= 0 &&
        (payload.delta === -1 || payload.delta === 1)
      ) {
        const other = index + payload.delta;
        const first = rules[index],
          second = rules[other];
        if (first && second) {
          rules[other] = first;
          rules[index] = second;
        }
      } else throw new UserActionError('规则操作无效');
    }
    if (rules.some((rule) => rule.matcher === 'MATCH'))
      throw new UserActionError(
        '规则分组不能包含 MATCH；兜底由基础配置统一管理',
      );
    if (
      payload.origin !== undefined &&
      payload.origin !== 'custom' &&
      payload.origin !== 'template'
    )
      throw new UserActionError('规则组来源无效');
    const group: (typeof document.trafficRuleGroups)[number] = {
      id,
      name:
        payload.action === 'save-rule-group'
          ? text(payload.name, '规则组名称').trim()
          : (existing?.name ?? '规则组'),
      origin:
        existing?.origin ??
        (payload.origin === 'template' ? 'template' : 'custom'),
      enabled: existing?.enabled ?? true,
      rules:
        existing && id !== existing.id
          ? rules.map((rule, index) => ({
              ...rule,
              id: `${id}-${String(index + 1)}`,
            }))
          : rules,
      sourceIds: existing?.sourceIds ?? [],
    };
    if (id === existing?.id)
      document.trafficRuleGroups[document.trafficRuleGroups.indexOf(existing)] =
        group;
    else document.trafficRuleGroups.push(group);
    const wasActive = existing && currentOrder.includes(existing.id);
    const assigned =
      wasActive && id !== existing.id
        ? currentOrder.map((groupId) =>
            groupId === existing.id ? id : groupId,
          )
        : existing
          ? currentOrder
          : group.origin === 'custom'
            ? [id, ...currentOrder]
            : [...currentOrder, id];
    if (!existing || wasActive) saveVersionRouting(assigned);
    else
      report = {
        message: '备用规则组已保存，未在当前版本启用；需要时请明确点击启用。',
      };
  } else if (payload.action === 'order-rule-groups') {
    const ids = list(payload.ids);
    if (
      ids.length !== resolved.value.trafficRuleGroupIds.length ||
      ids.some((id) => !resolved.value.trafficRuleGroupIds.includes(id))
    )
      throw new UserActionError('排序必须包含当前版本的全部规则组');
    saveVersionRouting(ids);
  } else if (payload.action === 'save-naming') {
    const source = document.sources.find(
      (source) => source.id === payload.sourceId,
    );
    if (!source) throw new UserActionError('节点模块不存在');
    if (typeof payload.prefix === 'string') source.namePrefix = payload.prefix;
    if (typeof payload.nodeId === 'string') {
      const name = typeof payload.name === 'string' ? payload.name.trim() : '';
      if (/[,\r\n]/u.test(name))
        throw new UserActionError('节点名称不能包含逗号或换行');
      if (name)
        source.nodeNames = { ...source.nodeNames, [payload.nodeId]: name };
      else if (source.nodeNames)
        source.nodeNames = Object.fromEntries(
          Object.entries(source.nodeNames).filter(
            ([id]) => id !== payload.nodeId,
          ),
        );
    }
  } else if (payload.action === 'create-local-source') {
    const id = workspaceId('local');
    const name = text(payload.name, '本地分组名称').trim();
    if (document.sources.some((s) => s.name.trim() === name))
      throw new UserActionError('来源名称已存在，请换一个分组名称。');
    const firstLocal = !defaultLocalSource(document.sources);
    const defaultId =
      firstLocal && profile.common ? workspaceId('personal') : undefined;
    if (defaultId) {
      if (name === '本地维护')
        throw new UserActionError('本地维护是默认分组，请使用其他名称。');
      document.sources.push({
        id: defaultId,
        name: '本地维护',
        type: 'inline',
        managed: 'personal',
        priority: 100,
        content: 'proxies: []\n',
      });
    }
    document.sources.push({
      id,
      type: 'inline',
      name,
      ...(firstLocal && !defaultId ? { managed: 'personal' as const } : {}),
      priority: Math.max(
        -1_000_000,
        document.sources.length
          ? Math.min(...document.sources.map((source) => source.priority)) - 10
          : 100,
      ),
      content: 'proxies: []\n',
    });
    if (profile.common)
      profile.sourceIds = {
        operation: 'replace',
        values: [
          ...resolved.value.sourceIds,
          ...(defaultId ? [defaultId] : []),
          id,
        ],
      };
    changedSourceId = id;
    changedCatalog = [];
  } else if (payload.action === 'delete-source') {
    const source = document.sources.find(
      (item) => item.id === payload.sourceId,
    );
    if (!source) throw new UserActionError('找不到来源');
    guardSourceDeletion(document.sources, source);
    const references = document.profiles.filter((other) => {
      const resolution = resolveProfile(
        other.id,
        document.profiles as readonly ProfileDefinition[],
        document.routingPlans,
      );
      return (
        !resolution.ok ||
        (resolution.value.sourceIds.includes(source.id) &&
          (!resolution.value.nodeSelection?.sourceIds ||
            resolution.value.nodeSelection.sourceIds.includes(source.id)))
      );
    });
    if (references.length)
      throw new UserActionError(
        `请先在这些版本移除来源：${references.map((item) => item.name).join('、')}`,
      );
    const explicitIds = new Set([
      ...[
        ...document.policyGroups,
        ...document.profiles.flatMap((item) => item.policyGroupOverrides ?? []),
      ].flatMap((group) => [
        ...(group.nodeIds ?? []),
        ...(group.memberOrder ?? [])
          .filter((value) => value.startsWith('node:'))
          .map((value) => value.slice(5)),
      ]),
      ...document.profiles.flatMap((item) => item.nodeSelection?.nodeIds ?? []),
    ]);
    if (explicitIds.size) {
      const content =
        source.type === 'url'
          ? await fetchTemplate(source.url)
          : source.type === 'inline'
            ? source.content
            : await readFileSource?.(source);
      if (
        content === undefined ||
        (content.trim() &&
          nodeCatalog(content, source.id).some((node) =>
            explicitIds.has(node.id),
          ))
      )
        throw new UserActionError(
          '来源的节点仍有显式引用，或无法安全确认；请先解除策略组和白名单引用',
        );
    }
    const matcherUsesSource = (matcher: ProfileDefinitionMatcher): boolean =>
      matcher.type === 'source'
        ? matcher.sourceIds.includes(source.id)
        : matcher.type === 'all' || matcher.type === 'any'
          ? matcher.expressions.some(matcherUsesSource)
          : matcher.type === 'not'
            ? matcherUsesSource(matcher.expression)
            : false;
    const attachedRules = document.assignmentRules.filter(
      (rule) =>
        rule.sourceIds?.includes(source.id) === true ||
        matcherUsesSource(rule.matcher),
    );
    const direct = (matcher: ProfileDefinitionMatcher) =>
      matcher.type === 'source' &&
      matcher.sourceIds.length === 1 &&
      matcher.sourceIds[0] === source.id;
    if (
      attachedRules.some(
        (rule) =>
          !direct(rule.matcher) &&
          !(
            rule.matcher.type === 'all' &&
            rule.matcher.expressions.length === 2 &&
            rule.matcher.expressions.some(direct) &&
            rule.matcher.expressions.some(
              (item) => item.type === 'node-key' || item.type === 'node-id',
            )
          ),
      )
    )
      throw new UserActionError('该来源有高级分配规则引用，请先解除后再删除');
    const removed = new Set(attachedRules.map((rule) => rule.id));
    document.assignmentRules = document.assignmentRules.filter(
      (rule) => !removed.has(rule.id),
    );
    for (const other of document.profiles) {
      if (other.sourceIds)
        other.sourceIds.values = other.sourceIds.values.filter(
          (id) => id !== source.id,
        );
      if (other.nodeSelection?.sourceIds)
        other.nodeSelection.sourceIds = other.nodeSelection.sourceIds.filter(
          (id) => id !== source.id,
        );
      if (other.assignmentRuleIds)
        other.assignmentRuleIds.values = other.assignmentRuleIds.values.filter(
          (id) => !removed.has(id),
        );
    }
    for (const material of document.materials)
      if (material.sourceId === source.id) delete material.sourceId;
    document.materials = document.materials.filter(
      (item) =>
        !!item.sourceId || item.ruleGroupIds.length > 0 || !!item.ruleTemplate,
    );
    document.sources = document.sources.filter((item) => item.id !== source.id);
  } else if (payload.action === 'save-source') {
    const source = document.sources.find(
      (source) => source.id === payload.sourceId,
    );
    if (!source) throw new UserActionError('节点模块不存在');
    source.name = text(payload.name, '素材名称');
    if (typeof payload.prefix === 'string') source.namePrefix = payload.prefix;
    if (source.type === 'url') {
      const nextUrl = text(payload.url, '订阅 URL');
      if (nextUrl !== source.url) changedSourceId = source.id;
      source.url = nextUrl;
      source.metered = payload.metered === true;
      if (payload.conflictPolicy !== undefined) {
        if (payload.conflictPolicy === '') delete source.conflictPolicy;
        else if (
          payload.conflictPolicy === 'none' ||
          payload.conflictPolicy === 'ip' ||
          payload.conflictPolicy === 'ip-port'
        )
          source.conflictPolicy = payload.conflictPolicy;
        else throw new UserActionError('请选择有效的冲突处理方式');
      }
    } else if (source.type === 'inline' && payload.template !== undefined) {
      source.content = text(payload.template, '节点内容');
      changedSourceId = source.id;
    }
  } else if (
    payload.action === 'source-default' ||
    payload.action === 'node-policy'
  ) {
    const sourceId = text(payload.sourceId, '节点模块'),
      groupId = typeof payload.groupId === 'string' ? payload.groupId : '';
    if (
      !resolved.value.sourceIds.includes(sourceId) ||
      (groupId !== '' && !resolved.value.policyGroupIds.includes(groupId))
    )
      throw new UserActionError('节点模块或策略不属于当前版本');
    const nodeId =
      payload.action === 'node-policy' && typeof payload.nodeId === 'string'
        ? payload.nodeId
        : undefined;
    if (nodeId && !/^[a-f0-9]{32}$/u.test(nodeId))
      throw new UserActionError('节点身份无效');
    const key =
      payload.action === 'node-policy'
        ? (nodeId ?? text(payload.key, '节点键'))
        : undefined;
    const id = `assignment-${createHash('sha256')
      .update(`${profileId}\0${sourceId}\0${key ?? ''}`)
      .digest('hex')
      .slice(0, 24)}`;
    const assignment = {
      id,
      priority: nodeId ? 200 : key ? 100 : -900,
      matcher: key
        ? {
            type: 'all' as const,
            expressions: [
              { type: 'source' as const, sourceIds: [sourceId] },
              nodeId
                ? { type: 'node-id' as const, ids: [nodeId] }
                : { type: 'node-key' as const, keys: [key] },
            ],
          }
        : { type: 'source' as const, sourceIds: [sourceId] },
      actions: [{ type: 'add-to-group' as const, groupId }],
      terminal: true,
    };
    const exactReferences = new Set(
      nodeId
        ? document.assignmentRules
            .filter(
              (rule) =>
                rule.matcher.type === 'all' &&
                rule.matcher.expressions.length === 2 &&
                rule.matcher.expressions.some(
                  (m) =>
                    m.type === 'source' &&
                    m.sourceIds.length === 1 &&
                    m.sourceIds[0] === sourceId,
                ) &&
                rule.matcher.expressions.some(
                  (m) =>
                    m.type === 'node-id' &&
                    m.ids.length === 1 &&
                    m.ids[0] === nodeId,
                ),
            )
            .map((rule) => rule.id)
        : payload.action === 'source-default'
          ? document.assignmentRules
              .filter(
                (rule) =>
                  rule.matcher.type === 'source' &&
                  rule.matcher.sourceIds.length === 1 &&
                  rule.matcher.sourceIds[0] === sourceId &&
                  rule.actions.length === 1 &&
                  rule.actions[0]?.type === 'add-to-group' &&
                  rule.terminal,
              )
              .map((rule) => rule.id)
          : [],
    );
    exactReferences.add(id);
    if (groupId) {
      const index = document.assignmentRules.findIndex(
        (rule) => rule.id === id,
      );
      if (index >= 0) document.assignmentRules[index] = assignment;
      else document.assignmentRules.push(assignment);
    }
    profile.assignmentRuleIds = {
      operation: 'replace',
      values: [
        ...resolved.value.assignmentRuleIds.filter(
          (item) => !exactReferences.has(item),
        ),
        ...(groupId ? [id] : []),
      ],
    };
    // Clearing a default/override must not leave an invisible assignment that
    // prevents deleting its old policy group. Keep rules used by other outputs.
    const resolutions = document.profiles.map((other) =>
      resolveProfile(
        other.id,
        document.profiles as readonly ProfileDefinition[],
        document.routingPlans,
      ),
    );
    if (resolutions.every((resolution) => resolution.ok)) {
      const used = new Set(
        resolutions.flatMap((resolution) => resolution.value.assignmentRuleIds),
      );
      document.assignmentRules = document.assignmentRules.filter(
        (rule) => !exactReferences.has(rule.id) || used.has(rule.id),
      );
    }
  } else throw new UserActionError('未知工作区操作');
  const validated = projectDocumentSchema.parse(document);
  const content = stringify(validated, { lineWidth: 0 });
  if (Buffer.byteLength(content) > MAX_PROJECT_BYTES)
    throw new UserActionError(
      '项目已超过 8 MiB，未应用变更。请清理未使用的内容或把大型名单改为在线来源。',
    );
  return {
    document: validated,
    content,
    selectedProfileId,
    ...(report ? { report } : {}),
    ...(changedCatalog
      ? { catalog: changedCatalog, catalogSourceId: changedSourceId }
      : {}),
    ...(changedSourceId ? { changedSourceId } : {}),
  };
}
