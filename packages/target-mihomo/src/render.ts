import type {
  CanonicalNode,
  Diagnostic,
  Result,
  TlsOptions,
  TransportOptions,
} from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';
import { stringify } from 'yaml';
import { ruleConditionError } from './rule-condition.js';
import { validateMihomoSettings } from './settings.js';

import type {
  MihomoArtifact,
  MihomoPolicyGroup,
  MihomoRenderInput,
  MihomoTrafficRule,
} from './model.js';

type ConfigValue = unknown;
type ConfigObject = Record<string, ConfigValue>;

function tlsFields(options: TlsOptions | undefined, sni = false): ConfigObject {
  if (!options?.enabled) return {};
  return {
    tls: true,
    ...(options.serverName
      ? { [sni ? 'sni' : 'servername']: options.serverName }
      : {}),
    ...(options.insecure !== undefined
      ? { 'skip-cert-verify': options.insecure }
      : {}),
    ...(options.alpn ? { alpn: options.alpn } : {}),
    ...(options.fingerprint ? { fingerprint: options.fingerprint } : {}),
    ...(options.clientFingerprint
      ? { 'client-fingerprint': options.clientFingerprint }
      : {}),
  };
}

function transportFields(options: TransportOptions): ConfigObject {
  const common = options.type === 'tcp' ? {} : { network: options.type };
  if (options.type === 'ws') {
    return {
      ...common,
      'ws-opts': {
        ...(options.path ? { path: options.path } : {}),
        ...(options.headers
          ? { headers: options.headers }
          : options.host
            ? { headers: { Host: options.host } }
            : {}),
      },
    };
  }
  if (options.type === 'grpc') {
    return {
      ...common,
      'grpc-opts': {
        ...(options.serviceName
          ? { 'grpc-service-name': options.serviceName }
          : {}),
      },
    };
  }
  if (options.type === 'h2') {
    return {
      ...common,
      'h2-opts': {
        ...(options.hosts
          ? { host: options.hosts }
          : options.host
            ? { host: [options.host] }
            : {}),
        ...(options.path ? { path: options.path } : {}),
      },
    };
  }
  if (options.type === 'http') {
    return {
      ...common,
      'http-opts': {
        ...(options.paths
          ? { path: options.paths }
          : options.path
            ? { path: [options.path] }
            : {}),
        ...(options.method ? { method: options.method } : {}),
        ...(options.httpHeaders
          ? { headers: options.httpHeaders }
          : options.host
            ? { headers: { Host: [options.host] } }
            : {}),
      },
    };
  }
  return common;
}

function base(
  node: CanonicalNode,
  name: string,
  type: string = node.protocol,
): ConfigObject {
  return {
    name,
    type,
    server: node.server,
    port: node.port,
    ...(node.ipVersion !== undefined ? { 'ip-version': node.ipVersion } : {}),
    ...(node.udp !== undefined ? { udp: node.udp } : {}),
  };
}

function renderNode(node: CanonicalNode, name: string): ConfigObject {
  switch (node.protocol) {
    case 'anytls':
      return {
        ...base(node, name),
        password: node.password,
        ...tlsFields(node.tls, true),
        ...(node.idleSessionCheckInterval !== undefined
          ? { 'idle-session-check-interval': node.idleSessionCheckInterval }
          : {}),
        ...(node.idleSessionTimeout !== undefined
          ? { 'idle-session-timeout': node.idleSessionTimeout }
          : {}),
        ...(node.minIdleSession !== undefined
          ? { 'min-idle-session': node.minIdleSession }
          : {}),
      };
    case 'shadowsocks':
      return {
        ...base(node, name, 'ss'),
        cipher: node.cipher,
        password: node.password,
        ...(node.plugin ? { plugin: node.plugin } : {}),
        ...(node.pluginOptions ? { 'plugin-opts': node.pluginOptions } : {}),
      };
    case 'shadowsocksr':
      return {
        ...base(node, name, 'ssr'),
        cipher: node.cipher,
        password: node.password,
        obfs: node.obfs,
        protocol: node.protocolName,
        ...(node.obfsParam ? { 'obfs-param': node.obfsParam } : {}),
        ...(node.protocolParam ? { 'protocol-param': node.protocolParam } : {}),
      };
    case 'vless':
      return {
        ...base(node, name),
        uuid: node.uuid,
        ...(node.flow ? { flow: node.flow } : {}),
        ...transportFields(node.transport),
        ...tlsFields(node.tls),
        ...(node.reality
          ? {
              'reality-opts': {
                'public-key': node.reality.publicKey,
                ...(node.reality.supportX25519Mlkem768 !== undefined
                  ? {
                      'support-x25519mlkem768':
                        node.reality.supportX25519Mlkem768,
                    }
                  : {}),
                ...(node.reality.shortId
                  ? { 'short-id': node.reality.shortId }
                  : {}),
              },
            }
          : {}),
      };
    case 'vmess':
      return {
        ...base(node, name),
        uuid: node.uuid,
        alterId: node.alterId ?? 0,
        cipher: node.cipher ?? 'auto',
        ...transportFields(node.transport),
        ...tlsFields(node.tls),
      };
    case 'trojan':
      return {
        ...base(node, name),
        password: node.password,
        ...transportFields(node.transport),
        ...tlsFields(node.tls, true),
      };
    case 'hysteria':
      return {
        ...base(node, name),
        ...(node.auth ? { 'auth-str': node.auth } : {}),
        ...(node.upMbps !== undefined ? { up: node.upMbps } : {}),
        ...(node.downMbps !== undefined ? { down: node.downMbps } : {}),
        ...(node.obfs ? { obfs: node.obfs } : {}),
        ...tlsFields(node.tls, true),
      };
    case 'hysteria2':
      return {
        ...base(node, name),
        password: node.password,
        ...(node.upMbps !== undefined ? { up: node.upMbps } : {}),
        ...(node.downMbps !== undefined ? { down: node.downMbps } : {}),
        ...(node.obfs ? { obfs: node.obfs } : {}),
        ...(node.obfsPassword ? { 'obfs-password': node.obfsPassword } : {}),
        ...tlsFields(node.tls, true),
      };
    case 'tuic':
      return {
        ...base(node, name),
        uuid: node.uuid,
        password: node.password,
        ...(node.congestionController
          ? { 'congestion-controller': node.congestionController }
          : {}),
        ...(node.udpRelayMode ? { 'udp-relay-mode': node.udpRelayMode } : {}),
        ...tlsFields(node.tls, true),
      };
    case 'wireguard': {
      const ip = node.ip.find((address) => !address.includes(':'));
      const ipv6 = node.ip.find((address) => address.includes(':'));
      return {
        ...base(node, name),
        ...(ip ? { ip } : {}),
        ...(ipv6 ? { ipv6 } : {}),
        'private-key': node.privateKey,
        'public-key': node.publicKey,
        'allowed-ips': ['0.0.0.0/0', '::/0'],
        ...(node.preSharedKey ? { 'pre-shared-key': node.preSharedKey } : {}),
        ...(node.mtu ? { mtu: node.mtu } : {}),
      };
    }
    case 'http':
    case 'socks5':
      return {
        ...base(node, name),
        ...(node.username ? { username: node.username } : {}),
        ...(node.password !== undefined ? { password: node.password } : {}),
        ...tlsFields(node.tls),
      };
  }
}

function validateGroups(input: MihomoRenderInput): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const groupIds = new Set(input.groups.map(({ id }) => id));
  const nodeIds = new Set(input.nodes.map(({ id }) => id));
  if (groupIds.size !== input.groups.length)
    diagnostics.push(
      diagnostic(
        'MIHOMO_GROUP_ID_DUPLICATE',
        'error',
        'Policy group IDs must be unique.',
      ),
    );
  if (nodeIds.size !== input.nodes.length)
    diagnostics.push(
      diagnostic(
        'MIHOMO_NODE_ID_DUPLICATE',
        'error',
        'Node IDs must be unique.',
      ),
    );
  const names = new Set<string>();
  const edges = new Map<string, readonly string[]>();
  for (const group of input.groups) {
    const key = group.name.normalize('NFKC').toLocaleLowerCase('en');
    if (names.has(key))
      diagnostics.push(
        diagnostic(
          'MIHOMO_GROUP_NAME_DUPLICATE',
          'error',
          `Duplicate policy group name: ${group.name}`,
        ),
      );
    names.add(key);
    for (const id of group.nodeIds ?? [])
      if (!nodeIds.has(id))
        diagnostics.push(
          diagnostic(
            'MIHOMO_GROUP_NODE_MISSING',
            'error',
            `Policy group ${group.id} references missing node ${id}.`,
          ),
        );
    for (const id of group.groupIds ?? [])
      if (!groupIds.has(id))
        diagnostics.push(
          diagnostic(
            'MIHOMO_GROUP_REFERENCE_MISSING',
            'error',
            `Policy group ${group.id} references missing group ${id}.`,
          ),
        );
    const count =
      (group.nodeIds?.length ?? 0) +
      (group.groupIds?.length ?? 0) +
      (group.builtIns?.length ?? 0);
    if (count === 0 && !group.emptyFallback)
      diagnostics.push(
        diagnostic(
          'MIHOMO_GROUP_EMPTY',
          'error',
          `Policy group ${group.id} is empty and has no fallback.`,
        ),
      );
    if ((group.type === 'url-test' || group.type === 'fallback') && !group.url)
      diagnostics.push(
        diagnostic(
          'MIHOMO_GROUP_URL_REQUIRED',
          'error',
          `Policy group ${group.id} requires a health-check URL.`,
        ),
      );
    edges.set(group.id, group.groupIds ?? []);
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): void => {
    if (visiting.has(id)) {
      diagnostics.push(
        diagnostic(
          'MIHOMO_GROUP_CYCLE',
          'error',
          `Policy group cycle includes ${id}.`,
        ),
      );
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const child of edges.get(id) ?? []) visit(child);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of groupIds) visit(id);
  return diagnostics;
}

function renderGroup(
  group: MihomoPolicyGroup,
  nodeNames: ReadonlyMap<string, string>,
  groupNames: ReadonlyMap<string, string>,
): ConfigObject {
  const members: readonly [string, string][] = [
    ...(group.builtIns ?? []).map(
      (value) => [`built-in:${value}`, value] as [string, string],
    ),
    ...(group.nodeIds ?? []).map(
      (id) => [`node:${id}`, nodeNames.get(id) ?? id] as [string, string],
    ),
    ...(group.groupIds ?? []).map(
      (id) => [`group:${id}`, groupNames.get(id) ?? id] as [string, string],
    ),
  ];
  const byId = new Map(members);
  const order = [
    ...new Set([...(group.memberOrder ?? []), ...members.map(([id]) => id)]),
  ];
  const proxies = order.flatMap((id) => {
    const name = byId.get(id);
    return name === undefined ? [] : [name];
  });
  return {
    name: group.name,
    type: group.type,
    proxies,
    ...(group.emptyFallback ? { 'empty-fallback': group.emptyFallback } : {}),
    ...(group.url ? { url: group.url } : {}),
    ...(group.interval !== undefined ? { interval: group.interval } : {}),
    ...(group.tolerance !== undefined ? { tolerance: group.tolerance } : {}),
    ...(group.strategy ? { strategy: group.strategy } : {}),
  };
}

function renderRule(
  rule: MihomoTrafficRule,
  groupNames: ReadonlyMap<string, string>,
): string {
  const target =
    rule.targetBuiltIn ??
    (rule.targetGroupId ? groupNames.get(rule.targetGroupId) : undefined) ??
    'DIRECT';
  return rule.matcher === 'MATCH'
    ? `MATCH,${target}`
    : [
        rule.matcher,
        rule.value ?? '',
        target,
        ...(rule.noResolve ? ['no-resolve'] : []),
      ].join(',');
}

export function renderMihomo(input: MihomoRenderInput): Result<MihomoArtifact> {
  const diagnostics = [
    ...validateGroups(input),
    ...validateMihomoSettings(input.settings ?? {}),
  ];
  for (const node of input.nodes) {
    if (
      'transport' in node &&
      (node.transport.type === 'xhttp' || node.transport.type === 'quic')
    )
      diagnostics.push(
        diagnostic(
          'MIHOMO_TRANSPORT_NOT_MAPPED',
          'error',
          'This transport is not yet safely mapped to Mihomo.',
          { metadata: { nodeId: node.id, transport: node.transport.type } },
        ),
      );
    const extensionKeys = Object.keys(node.extensions);
    if (node.protocol === 'vless' && node.spx)
      diagnostics.push(
        diagnostic(
          'MIHOMO_REALITY_SPX_UNSUPPORTED',
          'info',
          `节点「${node.displayName}」的 REALITY spx 路径已保留。Mihomo 不支持该选项，仅 VLESS 分享链接会输出。`,
          { metadata: { nodeId: node.id } },
        ),
      );
    if (extensionKeys.length) {
      diagnostics.push(
        diagnostic(
          'MIHOMO_NODE_EXTENSIONS_DROPPED',
          'warning',
          `节点「${node.displayName}」的字段尚未映射到 Mihomo：${extensionKeys.join('、')}。这些字段未写入输出，请检查兼容性。`,
          {
            metadata: {
              nodeId: node.id,
              fields: extensionKeys
                .sort((a, b) => a.localeCompare(b, 'en'))
                .join(','),
            },
          },
        ),
      );
    }
  }
  const groupNames = new Map(input.groups.map(({ id, name }) => [id, name]));
  const outputNames = input.nodes.map(
    (node) => input.outputNames?.[node.id] ?? node.displayName,
  );
  const reserved = new Set([
    'DIRECT',
    'REJECT',
    'REJECT-DROP',
    'PASS',
    'COMPATIBLE',
    'GLOBAL',
  ]);
  for (const name of [
    ...outputNames,
    ...input.groups.map((group) => group.name),
  ]) {
    if (
      reserved.has(name.toUpperCase()) ||
      /[,\r\n]/u.test(name) ||
      !name.trim()
    )
      diagnostics.push(
        diagnostic(
          'MIHOMO_OUTBOUND_NAME_INVALID',
          'error',
          'Outbound names cannot be empty, reserved or contain rule delimiters.',
        ),
      );
  }
  const allOutboundNames = [
    ...outputNames,
    ...input.groups.map(({ name }) => name),
  ].map((name) => name.normalize('NFKC').toLocaleLowerCase('en'));
  if (new Set(allOutboundNames).size !== allOutboundNames.length)
    diagnostics.push(
      diagnostic(
        'MIHOMO_OUTBOUND_NAME_DUPLICATE',
        'error',
        'Node and policy group output names must be globally unique.',
      ),
    );
  for (const rule of input.rules) {
    const condition = ruleConditionError(rule);
    if (
      condition &&
      (!rule.value || !/[,\r\n]/u.test(rule.value)) &&
      (!rule.noResolve ||
        ['IP-CIDR', 'IP-CIDR6', 'GEOIP'].includes(rule.matcher))
    )
      diagnostics.push(
        diagnostic('MIHOMO_RULE_CONDITION_INVALID', 'error', condition, {
          metadata: { ruleId: rule.id },
        }),
      );
    if (rule.value && /[,\r\n]/u.test(rule.value))
      diagnostics.push(
        diagnostic(
          'MIHOMO_RULE_VALUE_INVALID',
          'error',
          'Rule values cannot contain extra delimiters.',
        ),
      );
    if (
      rule.noResolve &&
      !['IP-CIDR', 'IP-CIDR6', 'GEOIP'].includes(rule.matcher)
    )
      diagnostics.push(
        diagnostic(
          'MIHOMO_RULE_NO_RESOLVE_INVALID',
          'error',
          'no-resolve only applies to IP matchers.',
        ),
      );
    if (rule.matcher === 'RULE-SET') {
      const providers = input.settings?.['rule-providers'];
      if (
        !providers ||
        typeof providers !== 'object' ||
        !rule.value ||
        !Object.hasOwn(providers, rule.value)
      )
        diagnostics.push(
          diagnostic(
            'MIHOMO_RULE_PROVIDER_MISSING',
            'error',
            'RULE-SET requires a declared rule-provider.',
          ),
        );
    }
    if (
      !rule.targetBuiltIn &&
      (!rule.targetGroupId || !groupNames.has(rule.targetGroupId))
    )
      diagnostics.push(
        diagnostic(
          'MIHOMO_RULE_TARGET_MISSING',
          'error',
          `Traffic rule ${rule.id} has no valid target.`,
        ),
      );
    if (rule.matcher !== 'MATCH' && !rule.value)
      diagnostics.push(
        diagnostic(
          'MIHOMO_RULE_VALUE_MISSING',
          'error',
          `Traffic rule ${rule.id} requires a matcher value.`,
        ),
      );
  }
  const matchIndexes = input.rules.flatMap(({ matcher }, index) =>
    matcher === 'MATCH' ? [index] : [],
  );
  if (matchIndexes.length !== 1)
    diagnostics.push(
      diagnostic(
        'MIHOMO_MATCH_COUNT_INVALID',
        'error',
        'Exactly one MATCH traffic rule is required.',
      ),
    );
  if (matchIndexes.length === 1 && matchIndexes[0] !== input.rules.length - 1)
    diagnostics.push(
      diagnostic(
        'MIHOMO_MATCH_NOT_LAST',
        'error',
        'MATCH must be the final traffic rule.',
      ),
    );
  if (diagnostics.some(({ severity }) => severity === 'error'))
    return failure(diagnostics);
  const nodeNames = new Map(
    input.nodes.map((node) => [
      node.id,
      input.outputNames?.[node.id] ?? node.displayName,
    ]),
  );
  const config = {
    ...(input.settings ?? {}),
    proxies: input.nodes.map((node) =>
      renderNode(node, nodeNames.get(node.id) ?? node.displayName),
    ),
    'proxy-groups': input.groups.map((group) =>
      renderGroup(group, nodeNames, groupNames),
    ),
    rules: input.rules.map((rule) => renderRule(rule, groupNames)),
  };
  return success(
    {
      mediaType: 'application/yaml',
      extension: 'yaml',
      content: stringify(config, { lineWidth: 0, sortMapEntries: true }),
      config,
      validation: 'structural-validated',
    },
    diagnostics,
  );
}
