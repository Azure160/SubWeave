import { parse, stringify } from 'yaml';
import { parseInputDocument } from '@subweave/input';
import { renderMihomo } from '@subweave/target-mihomo';
import type { CanonicalNode } from '@subweave/domain';
import { canonicalJson } from '@subweave/domain';
import type { ProjectDocument, ProjectSource } from './schema.js';
import { nodeCatalog } from './workspace.js';

type Proxy = Record<string, unknown>;
export const isProxyRecord = (value: unknown): value is Proxy =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function parseNodes(content: string, sourceId: string) {
  const parsed = parseInputDocument({ content, sourceId });
  if (!parsed.ok)
    throw new Error(
      `节点解析失败：${parsed.diagnostics
        .filter((d) => d.severity === 'error')
        .map((d) => d.code)
        .slice(0, 5)
        .join('、')}`,
    );
  return parsed.value.nodes;
}

function exportProxy(node: CanonicalNode): Proxy {
  const artifact = renderMihomo({
    nodes: [node],
    outputNames: { [node.id]: 'SubWeaveNode' },
    groups: [],
    rules: [{ id: 'match', matcher: 'MATCH', targetBuiltIn: 'DIRECT' }],
  });
  const proxies = artifact.ok ? artifact.value.config.proxies : undefined;
  const proxy: unknown = Array.isArray(proxies) ? proxies[0] : undefined;
  if (!isProxyRecord(proxy)) throw new Error('节点含有当前无法无损转换的选项');
  return {
    ...proxy,
    name: node.displayName,
    ...(node.protocol === 'vless' && node.spx ? { spx: node.spx } : {}),
  };
}

function equivalentConnection(node: CanonicalNode) {
  const value = { ...node, id: '', fingerprint: '' };
  if (
    'transport' in value &&
    value.transport.type === 'ws' &&
    value.transport.host &&
    value.transport.headers
  ) {
    const host = value.transport.host;
    const headers = Object.fromEntries(
      Object.entries(value.transport.headers).filter(
        ([key, item]) => !(key.toLowerCase() === 'host' && item === host),
      ),
    );
    const { headers: _headers, ...transport } = value.transport;
    void _headers;
    value.transport = {
      ...transport,
      ...(Object.keys(headers).length ? { headers } : {}),
    };
  }
  return canonicalJson(value);
}

function readRows(
  content: string,
  sourceId: string,
  allowEquivalentConversion = false,
  preserveOriginalIds = false,
) {
  if (!content.trim()) return { nodes: [], proxies: [] as Proxy[] };
  const nodes = parseNodes(content, sourceId);
  let raw: unknown;
  try {
    raw = parse(content, { uniqueKeys: true, maxAliasCount: 20, merge: true });
  } catch {
    /* URI lists */
  }
  if (
    isProxyRecord(raw) &&
    Array.isArray(raw.proxies) &&
    raw.proxies.length === nodes.length &&
    raw.proxies.every(isProxyRecord)
  )
    return { nodes, proxies: raw.proxies };
  const proxies = nodes.map(exportProxy);
  const converted = parseNodes(stringify({ proxies }), sourceId);
  if (
    converted.some(
      (node, index) =>
        node.id !== nodes[index]?.id &&
        (!allowEquivalentConversion ||
          !nodes[index] ||
          equivalentConnection(node) !== equivalentConnection(nodes[index])),
    )
  )
    throw new Error(
      '当前来源无法无损转换为可编辑节点，请复制目标节点到本地来源',
    );
  return {
    nodes:
      allowEquivalentConversion && !preserveOriginalIds ? converted : nodes,
    proxies,
  };
}

export function inspectSourceNode(
  content: string,
  sourceId: string,
  nodeId: string,
) {
  const nodes = parseNodes(content, sourceId);
  const index = nodes.findIndex((node) => node.id === nodeId);
  const node = nodes[index];
  if (!node || nodes.filter((item) => item.id === nodeId).length !== 1)
    throw new Error('节点不存在或有重复连接，请刷新来源并先消除重复项');
  try {
    const raw: unknown = parse(content, {
      uniqueKeys: true,
      maxAliasCount: 20,
      merge: true,
    });
    if (
      isProxyRecord(raw) &&
      Array.isArray(raw.proxies) &&
      raw.proxies.length === nodes.length
    ) {
      const proxy: unknown = raw.proxies[index];
      if (isProxyRecord(proxy)) return proxy;
    }
  } catch {
    /* share URI lists need not be valid YAML */
  }
  return exportProxy(node);
}

const unique = (ids: string[]) => [...new Set(ids)];
/** Append URI/YAML rows atomically without replacing the existing local collection. */
export function appendLocalNodes(
  source: Extract<ProjectSource, { type: 'inline' }>,
  content: string,
) {
  const current = readRows(source.content, source.id);
  const incoming = readRows(content, source.id, true);
  if (!incoming.nodes.length) throw new Error('没有可添加的节点');
  const ids = new Set(current.nodes.map((node) => node.id));
  const addedNodeIds: string[] = [];
  const proxies = [...current.proxies];
  let skipped = 0;
  incoming.nodes.forEach((node, index) => {
    exportProxy(node);
    if (ids.has(node.id)) {
      skipped++;
      return;
    }
    const proxy = incoming.proxies[index];
    if (!proxy) throw new Error('节点行与解析结果不一致');
    ids.add(node.id);
    addedNodeIds.push(node.id);
    proxies.push(proxy);
  });
  const nextContent = stringify({ proxies }, { lineWidth: 0 });
  if (Buffer.byteLength(nextContent) > 2 * 1024 * 1024)
    throw new Error('本地节点集合超过 2 MiB');
  const catalog = nodeCatalog(nextContent, source.id);
  source.content = nextContent;
  return {
    catalog,
    addedNodeIds,
    requestedNodeIds: [...new Set(incoming.nodes.map((node) => node.id))],
    skipped,
  };
}
export function updateLocalNode(
  document: ProjectDocument,
  source: Extract<ProjectSource, { type: 'inline' }>,
  options: {
    nodeId?: string;
    proxy?: Proxy;
    detach?: boolean;
    groupId?: string;
    profileId?: string;
  },
) {
  const { nodes, proxies } = readRows(source.content, source.id, true, true);
  const policies = [
    ...document.policyGroups,
    ...document.profiles.flatMap((item) => item.policyGroupOverrides ?? []),
  ];
  const id = options.nodeId;
  const index = id ? nodes.findIndex((node) => node.id === id) : proxies.length;
  if (
    id &&
    (index === -1 || nodes.filter((node) => node.id === id).length !== 1)
  )
    throw new Error('节点不存在或身份重复，请先在来源中清理重复项');
  if (id && !options.proxy) {
    const references = [
      ...policies
        .filter(
          (group) =>
            group.nodeIds?.includes(id) === true ||
            group.memberOrder?.includes(`node:${id}`) === true,
        )
        .map((group) => `策略组「${group.name}」`),
      ...document.profiles
        .filter((profile) => profile.nodeSelection?.nodeIds?.includes(id))
        .map((profile) => `版本「${profile.name}」`),
    ];
    if (references.length && !options.detach)
      throw new Error(
        `节点仍被引用：${references.join('、')}。可以先解除引用或选择同时移除引用。`,
      );
    proxies.splice(index, 1);
  } else if (options.proxy) proxies[index] = options.proxy;
  else throw new Error('请选择待删除节点');
  const nextContent = stringify({ proxies }, { lineWidth: 0 });
  const next = parseNodes(nextContent, source.id);
  const replacement = options.proxy ? next[index] : undefined;
  if (
    replacement &&
    next.filter((node) => node.id === replacement.id).length !== 1
  )
    throw new Error('来源中已有连接参数完全相同的节点');
  if (replacement) exportProxy(replacement);
  function migrateReferences(
    id: string,
    original: CanonicalNode | undefined,
    replacement: CanonicalNode | undefined,
  ) {
    const remap = (ids: string[]) =>
      unique(
        ids.flatMap((value) =>
          value === id ? (replacement ? [replacement.id] : []) : [value],
        ),
      );
    for (const group of policies) {
      if (group.nodeIds?.includes(id)) {
        group.nodeIds = remap(group.nodeIds);
        if (!replacement && !group.emptyFallback)
          group.emptyFallback = 'REJECT';
      }
      if (group.memberOrder)
        group.memberOrder = unique(
          group.memberOrder.flatMap((member) =>
            member === `node:${id}`
              ? replacement
                ? [`node:${replacement.id}`]
                : []
              : [member],
          ),
        );
    }
    for (const profile of document.profiles) {
      const alias = profile.nodeNameOverrides?.[id];
      if (profile.nodeOrder) profile.nodeOrder = remap(profile.nodeOrder);
      if (alias && profile.nodeNameOverrides) {
        Reflect.deleteProperty(profile.nodeNameOverrides, id);
        if (replacement) profile.nodeNameOverrides[replacement.id] = alias;
      }
      if (profile.nodeSelection?.nodeIds)
        profile.nodeSelection.nodeIds = remap(profile.nodeSelection.nodeIds);
      if (profile.nodeSelection?.excludeNodeIds)
        profile.nodeSelection.excludeNodeIds = remap(
          profile.nodeSelection.excludeNodeIds,
        );
    }
    if (source.nodeNames && Object.hasOwn(source.nodeNames, id)) {
      if (replacement)
        source.nodeNames[replacement.id] =
          source.nodeNames[id] ?? replacement.displayName;
      source.nodeNames = Object.fromEntries(
        Object.entries(source.nodeNames).filter(([key]) => key !== id),
      );
    }
    if (source.disabledNodeIds)
      source.disabledNodeIds = remap(source.disabledNodeIds);
    // The pin participates in connection identity. Retain the previous
    // presentation key, not the previous credential or a frozen group list.
    if (
      source.nodeSortKeys?.[id] ||
      (original?.protocol === 'hysteria2' &&
        replacement?.protocol === 'hysteria2' &&
        original.tls?.fingerprint !== replacement.tls?.fingerprint)
    ) {
      const keys = source.nodeSortKeys ?? {};
      const key = keys[id] ?? id;
      Reflect.deleteProperty(keys, id);
      if (replacement && replacement.id !== key) keys[replacement.id] = key;
      if (Object.keys(keys).length) source.nodeSortKeys = keys;
      else delete source.nodeSortKeys;
    }
    if (source.nodeTags && Object.hasOwn(source.nodeTags, id)) {
      const tags = source.nodeTags[id];
      source.nodeTags = Object.fromEntries(
        Object.entries(source.nodeTags).filter(([key]) => key !== id),
      );
      if (replacement && tags) source.nodeTags[replacement.id] = tags;
    }
    if (original) {
      const uniqueEndpoint =
        nodes.filter((node) => node.sourceNodeKey === original.sourceNodeKey)
          .length === 1;
      const removed = new Set<string>();
      for (const rule of document.assignmentRules) {
        if (
          rule.matcher.type !== 'all' ||
          rule.matcher.expressions.length !== 2 ||
          !rule.matcher.expressions.some(
            (m) =>
              m.type === 'source' &&
              m.sourceIds.length === 1 &&
              m.sourceIds[0] === source.id,
          )
        )
          continue;
        const key = rule.matcher.expressions.find(
          (m) =>
            (m.type === 'node-id' && m.ids.length === 1 && m.ids[0] === id) ||
            (uniqueEndpoint &&
              m.type === 'node-key' &&
              m.keys.length === 1 &&
              m.keys[0] === original.sourceNodeKey),
        );
        if (!key) continue;
        if (replacement)
          rule.matcher = {
            ...rule.matcher,
            expressions: rule.matcher.expressions.map((expression) =>
              expression === key
                ? key.type === 'node-id'
                  ? { type: 'node-id', ids: [replacement.id] }
                  : { type: 'node-key', keys: [replacement.sourceNodeKey] }
                : expression,
            ),
          };
        else removed.add(rule.id);
      }
      document.assignmentRules = document.assignmentRules.filter(
        (rule) => !removed.has(rule.id),
      );
      for (const profile of document.profiles)
        if (profile.assignmentRuleIds)
          profile.assignmentRuleIds.values =
            profile.assignmentRuleIds.values.filter(
              (ruleId) => !removed.has(ruleId),
            );
    }
  }
  for (const [oldIndex, original] of nodes.entries()) {
    const nextNode =
      oldIndex === index
        ? replacement
        : next[oldIndex - (id && !options.proxy && oldIndex > index ? 1 : 0)];
    if (original.id !== nextNode?.id)
      migrateReferences(original.id, original, nextNode);
  }
  if (replacement && options.groupId) {
    const global = document.policyGroups.find(
      (item) => item.id === options.groupId,
    );
    if (!global) throw new Error('目标策略组不存在');
    const profile = document.profiles.find(
      (item) => item.id === options.profileId,
    );
    let group = global;
    if (profile && !profile.common) {
      const overrides = profile.policyGroupOverrides ?? [];
      group =
        overrides.find((item) => item.id === global.id) ??
        structuredClone(global);
      profile.policyGroupOverrides = [
        ...overrides.filter((item) => item.id !== global.id),
        group,
      ];
    }
    group.nodeIds = unique([...(group.nodeIds ?? []), replacement.id]);
  }
  source.content = nextContent;
  return nodeCatalog(nextContent, source.id);
}

/** One parse and one reference pass for normal YAML collections, including thousand-node batches. */
export function removeLocalNodes(
  document: ProjectDocument,
  source: Extract<ProjectSource, { type: 'inline' }>,
  ids: readonly string[],
) {
  const nodes = parseNodes(source.content, source.id),
    removed = new Set(ids);
  if (ids.some((id) => !nodes.some((node) => node.id === id)))
    throw new Error('部分节点已变化，请重新选择。');
  let raw: unknown;
  try {
    raw = parse(source.content, { uniqueKeys: true, maxAliasCount: 20 });
  } catch {
    /* legacy URI source */
  }
  if (
    !isProxyRecord(raw) ||
    !Array.isArray(raw.proxies) ||
    raw.proxies.length !== nodes.length
  ) {
    const indices = nodes
      .flatMap((node, index) => (removed.has(node.id) ? [index] : []))
      .sort((a, b) => b - a);
    for (const index of indices) {
      const item = nodeCatalog(source.content, source.id)[index];
      if (!item) throw new Error('节点已变化');
      updateLocalNode(document, source, { nodeId: item.id, detach: true });
    }
    return nodeCatalog(source.content, source.id);
  }
  raw.proxies = raw.proxies.filter(
    (_, index) => !removed.has(nodes[index]?.id ?? ''),
  );
  source.content = stringify(raw, { lineWidth: 0 });
  for (const group of [
    ...document.policyGroups,
    ...document.profiles.flatMap((item) => item.policyGroupOverrides ?? []),
  ]) {
    if (group.nodeIds)
      group.nodeIds = group.nodeIds.filter((id) => !removed.has(id));
    if (group.memberOrder)
      group.memberOrder = group.memberOrder.filter(
        (member) =>
          !member.startsWith('node:') || !removed.has(member.slice(5)),
      );
    if (!group.emptyFallback && group.nodeIds?.length === 0)
      group.emptyFallback = 'REJECT';
  }
  for (const profile of document.profiles) {
    if (profile.nodeOrder)
      profile.nodeOrder = profile.nodeOrder.filter((id) => !removed.has(id));
    if (profile.nodeSelection?.nodeIds)
      profile.nodeSelection.nodeIds = profile.nodeSelection.nodeIds.filter(
        (id) => !removed.has(id),
      );
    if (profile.nodeSelection?.excludeNodeIds)
      profile.nodeSelection.excludeNodeIds =
        profile.nodeSelection.excludeNodeIds.filter((id) => !removed.has(id));
  }
  source.nodeNames = Object.fromEntries(
    Object.entries(source.nodeNames ?? {}).filter(([id]) => !removed.has(id)),
  );
  source.nodeTags = Object.fromEntries(
    Object.entries(source.nodeTags ?? {}).filter(([id]) => !removed.has(id)),
  );
  source.disabledNodeIds = (source.disabledNodeIds ?? []).filter(
    (id) => !removed.has(id),
  );
  if (source.nodeSortKeys)
    for (const id of removed) Reflect.deleteProperty(source.nodeSortKeys, id);
  const assignments = new Set(
    document.assignmentRules
      .filter(
        (rule) =>
          rule.matcher.type === 'all' &&
          rule.matcher.expressions.some(
            (match) =>
              match.type === 'source' &&
              match.sourceIds.length === 1 &&
              match.sourceIds[0] === source.id,
          ) &&
          rule.matcher.expressions.some(
            (match) =>
              match.type === 'node-id' &&
              match.ids.length === 1 &&
              removed.has(match.ids[0] ?? ''),
          ),
      )
      .map((rule) => rule.id),
  );
  document.assignmentRules = document.assignmentRules.filter(
    (rule) => !assignments.has(rule.id),
  );
  for (const profile of document.profiles)
    if (profile.assignmentRuleIds)
      profile.assignmentRuleIds.values =
        profile.assignmentRuleIds.values.filter((id) => !assignments.has(id));
  return nodeCatalog(source.content, source.id);
}
