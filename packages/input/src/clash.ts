import type {
  CanonicalNode,
  Diagnostic,
  Result,
  TlsOptions,
  TransportOptions,
} from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';
import { parseDocument } from 'yaml';

import { connectionIdentity, nodeIdentity, sourceNodeKey } from './identity.js';
import {
  bandwidth,
  integerPort,
  isRecord,
  nonEmptyString,
  optionalBoolean,
  optionalNumber,
  stringArray,
  withoutKeys,
} from './value.js';

const MAX_YAML_CHARS = 2 * 1024 * 1024;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COMMON_KEYS = new Set([
  'name',
  'type',
  'server',
  'port',
  'udp',
  'ip-version',
]);

function nodeError(
  sourceId: string,
  itemIndex: number,
  code: string,
  message: string,
): Diagnostic {
  return diagnostic(code, 'error', message, {
    location: { sourceId, itemIndex, path: `proxies[${String(itemIndex)}]` },
  });
}

function tls(
  raw: Readonly<Record<string, unknown>>,
  defaultEnabled = false,
): TlsOptions | undefined {
  const enabled = optionalBoolean(raw.tls) ?? defaultEnabled;
  if (!enabled) return undefined;
  const serverName = nonEmptyString(raw.servername) ?? nonEmptyString(raw.sni);
  const insecure = optionalBoolean(raw['skip-cert-verify']);
  const fingerprint = nonEmptyString(raw.fingerprint);
  const clientFingerprint = nonEmptyString(raw['client-fingerprint']);
  const alpn = stringArray(raw.alpn);
  return {
    enabled,
    ...(serverName ? { serverName } : {}),
    ...(insecure !== undefined ? { insecure } : {}),
    ...(fingerprint ? { fingerprint } : {}),
    ...(clientFingerprint ? { clientFingerprint } : {}),
    ...(alpn ? { alpn } : {}),
  };
}

function transport(
  raw: Readonly<Record<string, unknown>>,
): TransportOptions | undefined {
  const value = nonEmptyString(raw.network) ?? 'tcp';
  const type = value;
  if (!['tcp', 'ws', 'grpc', 'http', 'h2', 'quic', 'xhttp'].includes(type))
    return undefined;

  const ws = isRecord(raw['ws-opts']) ? raw['ws-opts'] : undefined;
  const grpc = isRecord(raw['grpc-opts']) ? raw['grpc-opts'] : undefined;
  const http = isRecord(raw['http-opts']) ? raw['http-opts'] : undefined;
  const h2 = isRecord(raw['h2-opts']) ? raw['h2-opts'] : undefined;
  const headers =
    ws && isRecord(ws.headers)
      ? Object.fromEntries(
          Object.entries(ws.headers).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        )
      : undefined;
  const path = nonEmptyString(ws?.path) ?? nonEmptyString(h2?.path);
  const paths = stringArray(http?.path);
  const hosts = stringArray(h2?.host);
  const method = nonEmptyString(http?.method);
  const httpHeaders =
    http && isRecord(http.headers)
      ? Object.fromEntries(
          Object.entries(http.headers).flatMap(([key, value]) => {
            const values = stringArray(value);
            return values ? [[key, values]] : [];
          }),
        )
      : undefined;
  const host = headers?.Host ?? headers?.host;
  const serviceName = nonEmptyString(grpc?.['grpc-service-name']);
  return {
    type: type as TransportOptions['type'],
    ...(path ? { path } : {}),
    ...(paths ? { paths } : {}),
    ...(hosts ? { hosts } : {}),
    ...(method ? { method } : {}),
    ...(httpHeaders ? { httpHeaders } : {}),
    ...(host ? { host } : {}),
    ...(serviceName ? { serviceName } : {}),
    ...(headers && Object.keys(headers).length ? { headers } : {}),
  };
}

function parseProxy(
  raw: unknown,
  sourceId: string,
  itemIndex: number,
): {
  readonly node?: CanonicalNode;
  readonly diagnostics: readonly Diagnostic[];
} {
  if (!isRecord(raw)) {
    return {
      diagnostics: [
        nodeError(
          sourceId,
          itemIndex,
          'CLASH_PROXY_NOT_OBJECT',
          'Proxy entry must be a mapping.',
        ),
      ],
    };
  }
  const name = nonEmptyString(raw.name);
  const type = nonEmptyString(raw.type)?.toLowerCase();
  const server = nonEmptyString(raw.server);
  const port = integerPort(raw.port);
  if (!name || !type || !server || !port) {
    return {
      diagnostics: [
        nodeError(
          sourceId,
          itemIndex,
          'CLASH_PROXY_REQUIRED_FIELD',
          'Proxy requires non-empty name, type, server, and a valid port.',
        ),
      ],
    };
  }

  const invalidField = (field: string) => ({
    diagnostics: [
      nodeError(
        sourceId,
        itemIndex,
        'CLASH_PROXY_FIELD_INVALID',
        `Proxy field is invalid or unsupported: ${field}`,
      ),
    ],
  });
  for (const field of ['tls', 'skip-cert-verify', 'udp'])
    if (raw[field] !== undefined && typeof raw[field] !== 'boolean')
      return invalidField(field);
  if (
    raw['ip-version'] !== undefined &&
    (typeof raw['ip-version'] !== 'string' ||
      !['dual', 'ipv4', 'ipv6', 'ipv4-prefer', 'ipv6-prefer'].includes(
        raw['ip-version'],
      ))
  )
    return invalidField('ip-version');
  for (const field of [
    'network',
    'servername',
    'sni',
    'fingerprint',
    'client-fingerprint',
  ])
    if (raw[field] !== undefined && typeof raw[field] !== 'string')
      return invalidField(field);
  if (raw.alpn !== undefined && !stringArray(raw.alpn))
    return invalidField('alpn');
  const transportOptions: Readonly<Record<string, readonly string[]>> = {
    'ws-opts': ['path', 'headers'],
    'grpc-opts': ['grpc-service-name'],
    'h2-opts': ['path', 'host'],
    'http-opts': ['path', 'headers', 'method'],
    'reality-opts': ['public-key', 'short-id', 'support-x25519mlkem768'],
  };
  for (const [field, allowed] of Object.entries(transportOptions)) {
    const options = raw[field];
    if (options === undefined) continue;
    if (
      !isRecord(options) ||
      Object.keys(options).some((key) => !allowed.includes(key))
    )
      return invalidField(field);
    for (const [key, value] of Object.entries(options)) {
      if (key === 'support-x25519mlkem768') {
        if (type !== 'vless' || typeof value !== 'boolean')
          return invalidField(`${field}.${key}`);
      } else if (key === 'headers') {
        if (
          !isRecord(value) ||
          Object.values(value).some((item) =>
            field === 'http-opts'
              ? !stringArray(item)
              : typeof item !== 'string',
          )
        )
          return invalidField(`${field}.${key}`);
      } else if (
        (field === 'http-opts' && key === 'path') ||
        (field === 'h2-opts' && key === 'host')
      ) {
        if (!stringArray(value)) return invalidField(`${field}.${key}`);
      } else if (typeof value !== 'string')
        return invalidField(`${field}.${key}`);
    }
  }
  if (
    raw['reality-opts'] !== undefined &&
    (!isRecord(raw['reality-opts']) ||
      !nonEmptyString(raw['reality-opts']['public-key']) ||
      raw.tls !== true)
  )
    return invalidField('reality-opts');

  const protocol =
    type === 'ss' ? 'shadowsocks' : type === 'ssr' ? 'shadowsocksr' : type;
  const key = sourceNodeKey(protocol, server, port);
  const common = {
    sourceId,
    sourceNodeKey: key,
    displayName: name,
    server,
    port,
    tags: [] as readonly string[],
    ...(raw['ip-version'] !== undefined
      ? { ipVersion: raw['ip-version'] as CanonicalNode['ipVersion'] & string }
      : {}),
    ...(typeof raw.udp === 'boolean' ? { udp: raw.udp } : {}),
  };
  const missing = (field: string) => ({
    diagnostics: [
      nodeError(
        sourceId,
        itemIndex,
        'CLASH_PROXY_REQUIRED_FIELD',
        `${type} proxy requires ${field}.`,
      ),
    ],
  });

  if (type === 'vless' || type === 'vmess') {
    const uuid = nonEmptyString(raw.uuid);
    const parsedTransport = transport(raw);
    if (!uuid || !UUID_PATTERN.test(uuid)) return missing('a valid uuid');
    if (!parsedTransport) return missing('a supported network');
    const known = new Set([
      ...COMMON_KEYS,
      'uuid',
      'flow',
      'alterId',
      'alter-id',
      'cipher',
      'network',
      'tls',
      'servername',
      'sni',
      'skip-cert-verify',
      'client-fingerprint',
      'fingerprint',
      'alpn',
      'reality-opts',
      'ws-opts',
      'grpc-opts',
      'http-opts',
      'h2-opts',
    ]);
    const identity = nodeIdentity(sourceId, key, {
      uuid,
      alterId: raw.alterId ?? raw['alter-id'],
    });
    const parsedTls = tls(raw);
    if (type === 'vless') {
      const reality = isRecord(raw['reality-opts'])
        ? raw['reality-opts']
        : undefined;
      const publicKey = nonEmptyString(reality?.['public-key']);
      const shortId = nonEmptyString(reality?.['short-id']);
      const support = reality?.['support-x25519mlkem768'];
      if (
        raw.spx !== undefined &&
        (!publicKey || typeof raw.spx !== 'string' || !raw.spx.startsWith('/'))
      )
        return invalidField('spx');
      known.add('spx');
      const flow = nonEmptyString(raw.flow);
      return {
        diagnostics: [],
        node: {
          ...identity,
          ...common,
          protocol: 'vless',
          ...(typeof raw.spx === 'string' ? { spx: raw.spx } : {}),
          uuid,
          extensions: withoutKeys(raw, known),
          ...(flow ? { flow } : {}),
          transport: parsedTransport,
          ...(parsedTls ? { tls: parsedTls } : {}),
          ...(publicKey
            ? {
                reality: {
                  publicKey,
                  ...(shortId ? { shortId } : {}),
                  ...(typeof support === 'boolean'
                    ? { supportX25519Mlkem768: support }
                    : {}),
                },
              }
            : {}),
        },
      };
    }
    const alterId =
      optionalNumber(raw.alterId) ?? optionalNumber(raw['alter-id']);
    const cipher = nonEmptyString(raw.cipher);
    return {
      diagnostics: [],
      node: {
        ...identity,
        ...common,
        protocol: 'vmess',
        uuid,
        extensions: withoutKeys(raw, known),
        ...(alterId !== undefined ? { alterId } : {}),
        ...(cipher ? { cipher } : {}),
        transport: parsedTransport,
        ...(parsedTls ? { tls: parsedTls } : {}),
      },
    };
  }

  if (type === 'ss') {
    const cipher = nonEmptyString(raw.cipher);
    const password =
      typeof raw.password === 'string' ? raw.password : undefined;
    if (!cipher || password === undefined)
      return missing('cipher and password');
    const pluginOptions = isRecord(raw['plugin-opts'])
      ? Object.fromEntries(
          Object.entries(raw['plugin-opts']).filter(
            (entry): entry is [string, string | number | boolean] =>
              ['string', 'number', 'boolean'].includes(typeof entry[1]),
          ),
        )
      : undefined;
    const plugin = nonEmptyString(raw.plugin);
    const known = new Set([
      ...COMMON_KEYS,
      'cipher',
      'password',
      'plugin',
      'plugin-opts',
    ]);
    return {
      diagnostics: [],
      node: {
        ...nodeIdentity(sourceId, key, { cipher, password }),
        ...common,
        protocol: 'shadowsocks',
        extensions: withoutKeys(raw, known),
        cipher,
        password,
        ...(plugin ? { plugin } : {}),
        ...(pluginOptions ? { pluginOptions } : {}),
      },
    };
  }

  if (type === 'ssr') {
    const cipher = nonEmptyString(raw.cipher);
    const password =
      typeof raw.password === 'string' ? raw.password : undefined;
    const obfs = nonEmptyString(raw.obfs);
    const protocolName = nonEmptyString(raw.protocol);
    if (!cipher || password === undefined || !obfs || !protocolName)
      return missing('cipher, password, obfs, and protocol');
    const known = new Set([
      ...COMMON_KEYS,
      'cipher',
      'password',
      'obfs',
      'protocol',
      'obfs-param',
      'protocol-param',
    ]);
    const obfsParam = nonEmptyString(raw['obfs-param']);
    const protocolParam = nonEmptyString(raw['protocol-param']);
    return {
      diagnostics: [],
      node: {
        ...nodeIdentity(sourceId, key, { cipher, password, protocolName }),
        ...common,
        protocol: 'shadowsocksr',
        extensions: withoutKeys(raw, known),
        cipher,
        password,
        obfs,
        protocolName,
        ...(obfsParam ? { obfsParam } : {}),
        ...(protocolParam ? { protocolParam } : {}),
      },
    };
  }

  if (type === 'anytls') {
    if (typeof raw.password !== 'string' || !raw.password)
      return missing('password');
    const fields = {
      idleSessionCheckInterval: 'idle-session-check-interval',
      idleSessionTimeout: 'idle-session-timeout',
      minIdleSession: 'min-idle-session',
    };
    for (const key of Object.values(fields))
      if (
        raw[key] !== undefined &&
        (typeof raw[key] !== 'number' ||
          !Number.isSafeInteger(raw[key]) ||
          raw[key] < 0)
      )
        return invalidField(key);
    if (raw.tls === false) return invalidField('tls');
    return {
      diagnostics: [],
      node: {
        ...nodeIdentity(sourceId, key, { password: raw.password }),
        ...common,
        protocol: 'anytls',
        password: raw.password,
        tls: { enabled: true, ...tls(raw, true) },
        ...Object.fromEntries(
          Object.entries(fields).flatMap(([name, key]) =>
            raw[key] === undefined ? [] : [[name, raw[key]]],
          ),
        ),
        extensions: withoutKeys(
          raw,
          new Set([
            ...COMMON_KEYS,
            'password',
            'tls',
            'sni',
            'servername',
            'skip-cert-verify',
            'fingerprint',
            'client-fingerprint',
            'alpn',
            ...Object.values(fields),
          ]),
        ),
      },
    };
  }

  if (type === 'trojan') {
    const password =
      typeof raw.password === 'string' ? raw.password : undefined;
    const parsedTransport = transport(raw);
    if (password === undefined || !parsedTransport)
      return missing('password and a supported network');
    return {
      diagnostics: [],
      node: {
        ...nodeIdentity(sourceId, key, { password }),
        ...common,
        protocol: 'trojan',
        extensions: withoutKeys(
          raw,
          new Set([
            ...COMMON_KEYS,
            'password',
            'network',
            'tls',
            'servername',
            'sni',
            'skip-cert-verify',
            'client-fingerprint',
            'fingerprint',
            'alpn',
            'ws-opts',
            'grpc-opts',
            'http-opts',
            'h2-opts',
          ]),
        ),
        password,
        transport: parsedTransport,
        tls: { enabled: true, ...tls(raw, true) },
      },
    };
  }

  if (type === 'hysteria' || type === 'hysteria2') {
    if (
      type === 'hysteria2' &&
      raw.fingerprint !== undefined &&
      (!nonEmptyString(raw.fingerprint) || raw.tls === false)
    )
      return invalidField('fingerprint');
    const password = nonEmptyString(raw.password);
    const auth = nonEmptyString(raw['auth-str']) ?? nonEmptyString(raw.auth);
    if (type === 'hysteria2' && !password) return missing('password');
    const identitySecret = type === 'hysteria2' ? password : auth;
    const obfs = nonEmptyString(raw.obfs);
    const parsedTls = tls(raw, true);
    const upMbps = bandwidth(raw.up);
    const downMbps = bandwidth(raw.down);
    const base = {
      ...nodeIdentity(sourceId, key, { credential: identitySecret }),
      ...common,
      extensions: withoutKeys(
        raw,
        new Set([
          ...COMMON_KEYS,
          'password',
          'auth-str',
          'auth',
          'up',
          'down',
          'obfs',
          'obfs-password',
          'sni',
          'client-fingerprint',
          'skip-cert-verify',
          'fingerprint',
          'alpn',
        ]),
      ),
      ...(obfs ? { obfs } : {}),
      ...(parsedTls ? { tls: parsedTls } : {}),
      ...(upMbps !== undefined ? { upMbps } : {}),
      ...(downMbps !== undefined ? { downMbps } : {}),
    };
    if (type === 'hysteria2') {
      const obfsPassword = nonEmptyString(raw['obfs-password']);
      if (!password) return missing('password');
      return {
        diagnostics: [],
        node: {
          ...base,
          protocol: 'hysteria2',
          password,
          ...(obfsPassword ? { obfsPassword } : {}),
        },
      };
    }
    return {
      diagnostics: [],
      node: {
        ...base,
        protocol: 'hysteria',
        ...(auth ? { auth } : {}),
      },
    };
  }

  if (type === 'tuic') {
    const uuid = nonEmptyString(raw.uuid);
    const password =
      typeof raw.password === 'string' ? raw.password : undefined;
    if (!uuid || password === undefined) return missing('uuid and password');
    const congestionController = nonEmptyString(raw['congestion-controller']);
    const udpRelayMode = nonEmptyString(raw['udp-relay-mode']);
    const parsedTls = tls(raw, true);
    return {
      diagnostics: [],
      node: {
        ...nodeIdentity(sourceId, key, { uuid, password }),
        ...common,
        protocol: 'tuic',
        uuid,
        password,
        extensions: withoutKeys(
          raw,
          new Set([
            ...COMMON_KEYS,
            'uuid',
            'password',
            'congestion-controller',
            'udp-relay-mode',
            'sni',
            'skip-cert-verify',
            'fingerprint',
            'alpn',
          ]),
        ),
        ...(congestionController ? { congestionController } : {}),
        ...(udpRelayMode ? { udpRelayMode } : {}),
        ...(parsedTls ? { tls: parsedTls } : {}),
      },
    };
  }

  if (type === 'wireguard') {
    const privateKey = nonEmptyString(raw['private-key']);
    const publicKey = nonEmptyString(raw['public-key']);
    const singleIp = nonEmptyString(raw.ip);
    const ip = stringArray(raw.ip) ?? (singleIp ? [singleIp] : undefined);
    if (!privateKey || !publicKey || !ip)
      return missing('private-key, public-key, and ip');
    const preSharedKey = nonEmptyString(raw['pre-shared-key']);
    const mtu = optionalNumber(raw.mtu);
    return {
      diagnostics: [],
      node: {
        ...nodeIdentity(sourceId, key, { publicKey, ip }),
        ...common,
        protocol: 'wireguard',
        privateKey,
        publicKey,
        ip,
        extensions: withoutKeys(
          raw,
          new Set([
            ...COMMON_KEYS,
            'private-key',
            'public-key',
            'pre-shared-key',
            'ip',
            'mtu',
          ]),
        ),
        ...(preSharedKey ? { preSharedKey } : {}),
        ...(mtu !== undefined ? { mtu } : {}),
      },
    };
  }

  if (type === 'http' || type === 'socks5') {
    const username = nonEmptyString(raw.username);
    const password =
      typeof raw.password === 'string' ? raw.password : undefined;
    const parsedTls = tls(raw);
    const base = {
      ...nodeIdentity(sourceId, key, { username, password }),
      ...common,
      extensions: withoutKeys(
        raw,
        new Set([
          ...COMMON_KEYS,
          'username',
          'password',
          'tls',
          'sni',
          'skip-cert-verify',
          'fingerprint',
          'alpn',
        ]),
      ),
      ...(username ? { username } : {}),
      ...(password !== undefined ? { password } : {}),
      ...(parsedTls ? { tls: parsedTls } : {}),
    };
    return {
      diagnostics: [],
      node:
        type === 'http'
          ? { ...base, protocol: 'http' }
          : { ...base, protocol: 'socks5' },
    };
  }

  return {
    diagnostics: [
      nodeError(
        sourceId,
        itemIndex,
        'CLASH_PROXY_TYPE_UNSUPPORTED',
        `Unsupported Clash proxy type: ${type}`,
      ),
    ],
  };
}

export interface ParsedClashDocument {
  readonly nodes: readonly CanonicalNode[];
  readonly extensions: Readonly<Record<string, unknown>>;
}

export function parseClashYaml(
  content: string,
  sourceId: string,
): Result<ParsedClashDocument> {
  if (content.length > MAX_YAML_CHARS) {
    return failure([
      diagnostic(
        'INPUT_TOO_LARGE',
        'error',
        'YAML input exceeds the 2 MiB character limit.',
        { location: { sourceId } },
      ),
    ]);
  }

  const document = parseDocument(content, {
    merge: true,
    prettyErrors: false,
    strict: true,
    stringKeys: true,
    uniqueKeys: true,
  });
  if (document.errors.length) {
    return failure(
      document.errors.map((entry) =>
        diagnostic(`YAML_${entry.code}`, 'error', entry.message, {
          location: { sourceId },
        }),
      ),
    );
  }

  let value: unknown;
  try {
    value = document.toJS({ maxAliasCount: 20 });
  } catch {
    return failure([
      diagnostic(
        'YAML_ALIAS_LIMIT',
        'error',
        'YAML alias expansion exceeds the safety limit.',
        { location: { sourceId } },
      ),
    ]);
  }
  if (!isRecord(value)) {
    return failure([
      diagnostic(
        'CLASH_ROOT_NOT_OBJECT',
        'error',
        'Clash configuration root must be a mapping.',
        { location: { sourceId } },
      ),
    ]);
  }
  if (!Array.isArray(value.proxies)) {
    return failure([
      diagnostic(
        'CLASH_PROXIES_REQUIRED',
        'error',
        'Clash configuration requires a proxies sequence.',
        { location: { sourceId, path: 'proxies' } },
      ),
    ]);
  }

  const nodes: CanonicalNode[] = [];
  const diagnostics: Diagnostic[] = [];
  const rootFields = Object.keys(value).filter((key) => key !== 'proxies');
  if (rootFields.length)
    diagnostics.push(
      diagnostic(
        'CLASH_DOCUMENT_FIELDS_NOT_IMPORTED',
        'info',
        '已读取来源中的节点；上游路由、策略组与全局设置不会自动覆盖本地配置。',
        { location: { sourceId }, metadata: { fields: rootFields.join(',') } },
      ),
    );
  value.proxies.forEach((proxy, itemIndex) => {
    const parsed = parseProxy(proxy, sourceId, itemIndex);
    diagnostics.push(...parsed.diagnostics);
    if (parsed.node) nodes.push(connectionIdentity(parsed.node));
  });
  if (diagnostics.some(({ severity }) => severity === 'error'))
    return failure(diagnostics);
  return success(
    { nodes, extensions: withoutKeys(value, new Set(['proxies'])) },
    diagnostics,
  );
}
