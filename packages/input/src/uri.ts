import type {
  CanonicalNode,
  Diagnostic,
  Result,
  TransportOptions,
} from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';

import { decodeBase64, decodeBase64Parameter } from './base64.js';
import { connectionIdentity, nodeIdentity, sourceNodeKey } from './identity.js';
import { integerPort, isRecord, nonEmptyString, withoutKeys } from './value.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUPPORTED_SCHEMES = new Set([
  'hy2:',
  'hysteria:',
  'hysteria2:',
  'http:',
  'https:',
  'socks5:',
  'ss:',
  'ssr:',
  'trojan:',
  'tuic:',
  'vless:',
  'vmess:',
  'wireguard:',
]);

export interface UriParseContext {
  readonly sourceId: string;
  readonly itemIndex?: number;
}

function location(context: UriParseContext) {
  return {
    sourceId: context.sourceId,
    ...(context.itemIndex !== undefined
      ? { itemIndex: context.itemIndex }
      : {}),
  };
}

function error(
  context: UriParseContext,
  code: string,
  message: string,
): Result<CanonicalNode> {
  return failure([
    diagnostic(code, 'error', message, { location: location(context) }),
  ]);
}

function displayName(url: URL, fallback: string): string {
  if (!url.hash) return fallback;
  try {
    return decodeURIComponent(url.hash.slice(1)) || fallback;
  } catch {
    return fallback;
  }
}

function endpoint(
  url: URL,
  defaultPort?: number,
): { server: string; port: number } | undefined {
  const port = integerPort(url.port) ?? (url.port ? undefined : defaultPort);
  const server = nonEmptyString(url.hostname.replace(/^\[|\]$/g, ''));
  return server && port ? { server, port } : undefined;
}

function transportFromUrl(url: URL): TransportOptions | undefined {
  const rawType = url.searchParams.get('type') ?? 'tcp';
  const type = rawType;
  if (!['tcp', 'ws', 'grpc', 'http', 'h2', 'quic', 'xhttp'].includes(type)) {
    return undefined;
  }

  const path = url.searchParams.get('path') ?? undefined;
  const host = url.searchParams.get('host') ?? undefined;
  const serviceName = url.searchParams.get('serviceName') ?? undefined;
  return {
    type: type as TransportOptions['type'],
    ...(path ? { path } : {}),
    ...(host ? { host } : {}),
    ...(serviceName ? { serviceName } : {}),
  };
}

function tlsFromUrl(url: URL, defaultEnabled = false) {
  const security = url.searchParams.get('security');
  if (security !== 'tls' && security !== 'reality' && !defaultEnabled)
    return undefined;
  const serverName =
    url.searchParams.get('sni') ?? url.searchParams.get('peer') ?? undefined;
  const clientFingerprint = url.searchParams.get('fp') ?? undefined;
  const alpn = url.searchParams.get('alpn')?.split(',').filter(Boolean);
  return {
    enabled: true as const,
    ...(['1', 'true'].includes(
      url.searchParams.get('allowInsecure') ??
        url.searchParams.get('insecure') ??
        '',
    )
      ? { insecure: true }
      : {}),
    ...(serverName ? { serverName } : {}),
    ...(clientFingerprint ? { clientFingerprint } : {}),
    ...(alpn?.length ? { alpn } : {}),
  };
}

function parseVless(url: URL, context: UriParseContext): Result<CanonicalNode> {
  const target = endpoint(url);
  const uuid = decodeURIComponent(url.username);
  const transport = transportFromUrl(url);
  if (!target)
    return error(context, 'URI_ENDPOINT_INVALID', 'VLESS endpoint is invalid.');
  if (!UUID_PATTERN.test(uuid))
    return error(context, 'URI_CREDENTIAL_INVALID', 'VLESS UUID is invalid.');
  if (!transport)
    return error(
      context,
      'URI_TRANSPORT_UNSUPPORTED',
      'VLESS transport is unsupported.',
    );

  const key = sourceNodeKey('vless', target.server, target.port);
  const identity = nodeIdentity(context.sourceId, key, { uuid });
  const security = url.searchParams.get('security');
  const publicKey = url.searchParams.get('pbk') ?? undefined;
  const shortId = url.searchParams.get('sid') ?? undefined;
  const spx = url.searchParams.get('spx');
  const support = url.searchParams.get('support-x25519mlkem768');
  if (
    support !== null &&
    (security !== 'reality' || !['true', 'false', '1', '0'].includes(support))
  )
    return error(
      context,
      'URI_REALITY_SUPPORT_INVALID',
      'Invalid REALITY support flag.',
    );
  const udp = url.searchParams.get('udp');
  if (udp !== null && !['true', 'false', '1', '0'].includes(udp))
    return error(context, 'URI_VLESS_UDP_INVALID', 'Invalid VLESS UDP option.');
  if (spx !== null && (security !== 'reality' || !spx.startsWith('/')))
    return error(
      context,
      'URI_REALITY_SPX_INVALID',
      'Invalid REALITY SpiderX path.',
    );
  const parsedTls = tlsFromUrl(url);
  const flow = url.searchParams.get('flow') ?? undefined;
  if (security === 'reality' && !publicKey)
    return error(
      context,
      'URI_REALITY_KEY_MISSING',
      'Reality requires a public key.',
    );
  return success({
    ...identity,
    ...target,
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: displayName(url, target.server),
    protocol: 'vless',
    ...(spx ? { spx } : {}),
    ...(udp !== null ? { udp: udp === 'true' || udp === '1' } : {}),
    tags: [],
    extensions: Object.fromEntries(url.searchParams),
    uuid,
    ...(flow ? { flow } : {}),
    transport,
    ...(parsedTls ? { tls: parsedTls } : {}),
    ...(security === 'reality' && publicKey
      ? {
          reality: {
            publicKey,
            ...(shortId ? { shortId } : {}),
            ...(support !== null
              ? { supportX25519Mlkem768: support === 'true' || support === '1' }
              : {}),
          },
        }
      : {}),
  });
}

function parseTrojan(
  url: URL,
  context: UriParseContext,
): Result<CanonicalNode> {
  const target = endpoint(url);
  const password = decodeURIComponent(url.username);
  const transport = transportFromUrl(url);
  if (!target)
    return error(
      context,
      'URI_ENDPOINT_INVALID',
      'Trojan endpoint is invalid.',
    );
  if (!password)
    return error(
      context,
      'URI_CREDENTIAL_INVALID',
      'Trojan password is missing.',
    );
  if (!transport)
    return error(
      context,
      'URI_TRANSPORT_UNSUPPORTED',
      'Trojan transport is unsupported.',
    );

  const key = sourceNodeKey('trojan', target.server, target.port);
  return success({
    ...nodeIdentity(context.sourceId, key, { password }),
    ...target,
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: displayName(url, target.server),
    protocol: 'trojan',
    tags: [],
    extensions: Object.fromEntries(url.searchParams),
    password,
    transport,
    tls: tlsFromUrl(url, true) ?? { enabled: true },
  });
}

function parseHysteria2(
  url: URL,
  context: UriParseContext,
): Result<CanonicalNode> {
  const target = endpoint(url, 443);
  const password = decodeURIComponent(
    url.password ? `${url.username}:${url.password}` : url.username,
  );
  if (!target)
    return error(
      context,
      'URI_ENDPOINT_INVALID',
      'Hysteria2 endpoint is invalid.',
    );
  if (!password)
    return error(
      context,
      'URI_CREDENTIAL_INVALID',
      'Hysteria2 password is missing.',
    );

  const key = sourceNodeKey('hysteria2', target.server, target.port);
  const pins = ['pinSHA256', 'fingerprint'].flatMap((k) =>
    url.searchParams.getAll(k),
  );
  if (new Set(pins).size > 1 || pins.some((pin) => !pin.trim()))
    return error(
      context,
      'URI_HY2_PIN_INVALID',
      'Empty or conflicting certificate pins.',
    );
  const udp = url.searchParams.get('udp');
  if (udp !== null && !['true', 'false', '1', '0'].includes(udp))
    return error(context, 'URI_HY2_UDP_INVALID', 'Invalid HY2 UDP option.');
  const obfs = url.searchParams.get('obfs') ?? undefined;
  const obfsPassword = url.searchParams.get('obfs-password') ?? undefined;
  const upMbps = url.searchParams.get('upmbps') ?? undefined;
  const downMbps = url.searchParams.get('downmbps') ?? undefined;
  return success({
    ...nodeIdentity(context.sourceId, key, { password }),
    ...target,
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: displayName(url, target.server),
    protocol: 'hysteria2',
    ...(udp !== null ? { udp: udp === 'true' || udp === '1' } : {}),
    tags: [],
    extensions: Object.fromEntries(url.searchParams),
    password,
    ...(obfs ? { obfs } : {}),
    ...(obfsPassword ? { obfsPassword } : {}),
    ...(upMbps ? { upMbps } : {}),
    ...(downMbps ? { downMbps } : {}),
    tls: {
      ...tlsFromUrl(url, true),
      enabled: true,
      ...(pins[0] ? { fingerprint: pins[0] } : {}),
    },
  });
}

function parseHysteria(
  url: URL,
  context: UriParseContext,
): Result<CanonicalNode> {
  const target = endpoint(url);
  if (!target)
    return error(
      context,
      'URI_ENDPOINT_INVALID',
      'Hysteria endpoint is invalid.',
    );
  const auth = decodeURIComponent(
    url.username || (url.searchParams.get('auth') ?? ''),
  );
  const key = sourceNodeKey('hysteria', target.server, target.port);
  const serverName =
    url.searchParams.get('sni') ?? url.searchParams.get('peer');
  const upMbps = url.searchParams.get('upmbps') ?? url.searchParams.get('up');
  const downMbps =
    url.searchParams.get('downmbps') ?? url.searchParams.get('down');
  const obfs = url.searchParams.get('obfs');
  return success({
    ...nodeIdentity(context.sourceId, key, { auth }),
    ...target,
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: displayName(url, target.server),
    protocol: 'hysteria',
    tags: [],
    extensions: Object.fromEntries(url.searchParams),
    ...(auth ? { auth } : {}),
    ...(upMbps ? { upMbps } : {}),
    ...(downMbps ? { downMbps } : {}),
    ...(obfs ? { obfs } : {}),
    tls: {
      enabled: true,
      ...(serverName ? { serverName } : {}),
      ...(url.searchParams.get('insecure') === '1' ? { insecure: true } : {}),
    },
  });
}

function parseTuic(url: URL, context: UriParseContext): Result<CanonicalNode> {
  const target = endpoint(url);
  const uuid = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  if (!target)
    return error(context, 'URI_ENDPOINT_INVALID', 'TUIC endpoint is invalid.');
  if (!UUID_PATTERN.test(uuid) || !password)
    return error(
      context,
      'URI_CREDENTIAL_INVALID',
      'TUIC credentials are invalid.',
    );
  const key = sourceNodeKey('tuic', target.server, target.port);
  const congestionController =
    url.searchParams.get('congestion_control') ??
    url.searchParams.get('congestion-controller');
  const udpRelayMode =
    url.searchParams.get('udp_relay_mode') ??
    url.searchParams.get('udp-relay-mode');
  const serverName = url.searchParams.get('sni');
  return success({
    ...nodeIdentity(context.sourceId, key, { uuid, password }),
    ...target,
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: displayName(url, target.server),
    protocol: 'tuic',
    tags: [],
    extensions: Object.fromEntries(url.searchParams),
    uuid,
    password,
    ...(congestionController ? { congestionController } : {}),
    ...(udpRelayMode ? { udpRelayMode } : {}),
    tls: {
      enabled: true,
      ...(serverName ? { serverName } : {}),
      ...(url.searchParams.get('insecure') === '1' ? { insecure: true } : {}),
    },
  });
}

function parseSimpleProxy(
  url: URL,
  context: UriParseContext,
): Result<CanonicalNode> {
  const server = nonEmptyString(url.hostname.replace(/^\[|\]$/g, ''));
  const port =
    integerPort(url.port) ??
    (url.protocol === 'https:'
      ? 443
      : url.protocol === 'http:'
        ? 80
        : undefined);
  const target = server && port ? { server, port } : undefined;
  if (!target)
    return error(context, 'URI_ENDPOINT_INVALID', 'Proxy endpoint is invalid.');
  const protocol = url.protocol === 'socks5:' ? 'socks5' : 'http';
  const username = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const key = sourceNodeKey(protocol, target.server, target.port);
  return success({
    ...nodeIdentity(context.sourceId, key, { username, password }),
    ...target,
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: displayName(url, target.server),
    protocol,
    tags: [],
    extensions: Object.fromEntries(url.searchParams),
    ...(username ? { username } : {}),
    ...(password ? { password } : {}),
    ...(url.protocol === 'https:' ? { tls: { enabled: true } } : {}),
  });
}

function parseWireGuard(
  url: URL,
  context: UriParseContext,
): Result<CanonicalNode> {
  const target = endpoint(url);
  const privateKey = decodeURIComponent(url.username);
  const publicKey =
    url.searchParams.get('publickey') ?? url.searchParams.get('public-key');
  const ip = (
    url.searchParams.get('address') ??
    url.searchParams.get('ip') ??
    ''
  )
    .split(',')
    .filter(Boolean);
  if (!target)
    return error(
      context,
      'URI_ENDPOINT_INVALID',
      'WireGuard endpoint is invalid.',
    );
  if (!privateKey || !publicKey || !ip.length)
    return error(
      context,
      'URI_CREDENTIAL_INVALID',
      'WireGuard keys and address are required.',
    );
  const key = sourceNodeKey('wireguard', target.server, target.port);
  const preSharedKey = url.searchParams.get('presharedkey') ?? undefined;
  const mtuValue = url.searchParams.get('mtu');
  const mtu =
    mtuValue && /^\d+$/u.test(mtuValue) ? Number(mtuValue) : undefined;
  return success({
    ...nodeIdentity(context.sourceId, key, { privateKey, publicKey }),
    ...target,
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: displayName(url, target.server),
    protocol: 'wireguard',
    tags: [],
    extensions: Object.fromEntries(url.searchParams),
    privateKey,
    publicKey,
    ip,
    ...(preSharedKey ? { preSharedKey } : {}),
    ...(mtu ? { mtu } : {}),
  });
}

function parseShadowsocks(
  urlText: string,
  context: UriParseContext,
): Result<CanonicalNode> {
  const withoutScheme = urlText.slice('ss://'.length);
  const hashIndex = withoutScheme.indexOf('#');
  const fragment = hashIndex >= 0 ? withoutScheme.slice(hashIndex + 1) : '';
  const main =
    hashIndex >= 0 ? withoutScheme.slice(0, hashIndex) : withoutScheme;
  const queryIndex = main.indexOf('?');
  const query = queryIndex >= 0 ? main.slice(queryIndex + 1) : '';
  const authority = (
    queryIndex >= 0 ? main.slice(0, queryIndex) : main
  ).replace(/\/$/u, '');

  let decodedAuthority = authority;
  if (!authority.includes('@')) {
    decodedAuthority = decodeBase64(authority) ?? '';
  } else {
    const at = authority.lastIndexOf('@');
    const userInfo = authority.slice(0, at);
    decodedAuthority = `${decodeBase64(userInfo) ?? decodeURIComponent(userInfo)}@${authority.slice(at + 1)}`;
  }

  const match =
    /^(?<cipher>[^:]+):(?<password>.*)@(?<host>\[[^\]]+\]|[^:]+):(?<port>\d+)$/.exec(
      decodedAuthority,
    );
  const cipher = match?.groups?.cipher;
  const password = match?.groups?.password;
  const server = match?.groups?.host?.replace(/^\[|\]$/g, '');
  const port = integerPort(match?.groups?.port);
  if (!cipher || password === undefined || !server || !port) {
    return error(context, 'URI_SS_INVALID', 'Shadowsocks URI is invalid.');
  }

  const params = new URLSearchParams(query);
  const pluginValue = params.get('plugin');
  const [plugin, ...pluginParts] = pluginValue?.split(';') ?? [];
  const pluginOptions = Object.fromEntries(
    pluginParts.map((part): [string, string | boolean] => {
      const separator = part.indexOf('=');
      return separator < 0
        ? [part, true]
        : [part.slice(0, separator), part.slice(separator + 1)];
    }),
  );
  const key = sourceNodeKey('shadowsocks', server, port);
  let name = server;
  try {
    name = decodeURIComponent(fragment) || server;
  } catch {
    // Keep the safe fallback for malformed display names.
  }
  return success({
    ...nodeIdentity(context.sourceId, key, { cipher, password }),
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: name,
    protocol: 'shadowsocks',
    server,
    port,
    tags: [],
    extensions: Object.fromEntries(params),
    cipher,
    password,
    ...(plugin ? { plugin } : {}),
    ...(Object.keys(pluginOptions).length ? { pluginOptions } : {}),
  });
}

function parseVmess(
  value: string,
  context: UriParseContext,
): Result<CanonicalNode> {
  const decoded = decodeBase64(value.slice('vmess://'.length));
  if (!decoded)
    return error(
      context,
      'URI_VMESS_BASE64_INVALID',
      'VMess payload is not valid Base64 UTF-8.',
    );

  let raw: unknown;
  try {
    raw = JSON.parse(decoded);
  } catch {
    return error(
      context,
      'URI_VMESS_JSON_INVALID',
      'VMess payload is not valid JSON.',
    );
  }
  if (!isRecord(raw))
    return error(
      context,
      'URI_VMESS_INVALID',
      'VMess payload must be an object.',
    );

  const server = nonEmptyString(raw.add);
  const port = integerPort(raw.port);
  const uuid = nonEmptyString(raw.id);
  if (!server || !port)
    return error(context, 'URI_ENDPOINT_INVALID', 'VMess endpoint is invalid.');
  if (!uuid || !UUID_PATTERN.test(uuid))
    return error(context, 'URI_CREDENTIAL_INVALID', 'VMess UUID is invalid.');

  const rawTransport = nonEmptyString(raw.net) ?? 'tcp';
  const type = rawTransport;
  if (!['tcp', 'ws', 'grpc', 'http', 'h2', 'quic', 'xhttp'].includes(type)) {
    return error(
      context,
      'URI_TRANSPORT_UNSUPPORTED',
      'VMess transport is unsupported.',
    );
  }
  const key = sourceNodeKey('vmess', server, port);
  const alterId =
    typeof raw.aid === 'number'
      ? raw.aid
      : typeof raw.aid === 'string' && /^\d+$/.test(raw.aid)
        ? Number(raw.aid)
        : undefined;
  const tlsEnabled = raw.tls === 'tls';
  const cipher = nonEmptyString(raw.scy);
  const path = nonEmptyString(raw.path);
  const host = nonEmptyString(raw.host);
  const serverName = nonEmptyString(raw.sni);
  return success({
    ...nodeIdentity(context.sourceId, key, { uuid, alterId }),
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: nonEmptyString(raw.ps) ?? server,
    protocol: 'vmess',
    server,
    port,
    tags: [],
    extensions: raw,
    uuid,
    ...(alterId !== undefined ? { alterId } : {}),
    ...(cipher ? { cipher } : {}),
    transport: {
      type: type as TransportOptions['type'],
      ...(path ? { path } : {}),
      ...(host ? { host } : {}),
    },
    ...(tlsEnabled
      ? { tls: { enabled: true, ...(serverName ? { serverName } : {}) } }
      : {}),
  });
}

function parseShadowsocksR(
  value: string,
  context: UriParseContext,
): Result<CanonicalNode> {
  const decoded = decodeBase64(value.slice('ssr://'.length));
  if (!decoded)
    return error(
      context,
      'URI_SSR_BASE64_INVALID',
      'SSR payload is not valid Base64 UTF-8.',
    );
  const [main, query = ''] = decoded.split('/?');
  const parts = main?.split(':') ?? [];
  if (parts.length < 6)
    return error(
      context,
      'URI_SSR_INVALID',
      'SSR payload has an invalid field count.',
    );
  const [server, portValue, protocolName, cipher, obfs, passwordValue] = parts;
  const port = integerPort(portValue);
  const password = passwordValue ? decodeBase64(passwordValue) : undefined;
  if (
    !server ||
    !port ||
    !protocolName ||
    !cipher ||
    !obfs ||
    password === undefined
  ) {
    return error(
      context,
      'URI_SSR_INVALID',
      'SSR payload has invalid required fields.',
    );
  }
  const params = new URLSearchParams(query);
  const remarks = params.get('remarks');
  const obfsParam = params.get('obfsparam');
  const protocolParam = params.get('protoparam');
  const key = sourceNodeKey('shadowsocksr', server, port);
  return success({
    ...nodeIdentity(context.sourceId, key, { cipher, password, protocolName }),
    sourceId: context.sourceId,
    sourceNodeKey: key,
    displayName: remarks ? (decodeBase64Parameter(remarks) ?? server) : server,
    protocol: 'shadowsocksr',
    server,
    port,
    tags: [],
    extensions: Object.fromEntries(params),
    cipher,
    password,
    obfs,
    protocolName,
    ...(obfsParam
      ? { obfsParam: decodeBase64Parameter(obfsParam) ?? obfsParam }
      : {}),
    ...(protocolParam
      ? { protocolParam: decodeBase64Parameter(protocolParam) ?? protocolParam }
      : {}),
  });
}

function parseShareUriUnsafe(
  value: string,
  context: UriParseContext,
): Result<CanonicalNode> {
  const trimmed = value.trim();
  let scheme: string;
  try {
    scheme = new URL(trimmed).protocol;
  } catch {
    return error(context, 'URI_INVALID', 'Share link is not a valid URI.');
  }
  if (!SUPPORTED_SCHEMES.has(scheme)) {
    return error(
      context,
      'URI_SCHEME_UNSUPPORTED',
      `Unsupported share-link scheme: ${scheme}`,
    );
  }

  if (scheme === 'ss:') return parseShadowsocks(trimmed, context);
  if (scheme === 'ssr:') return parseShadowsocksR(trimmed, context);
  if (scheme === 'vmess:') return parseVmess(trimmed, context);

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return error(context, 'URI_INVALID', 'Share link is not a valid URI.');
  }
  if (scheme === 'vless:') return parseVless(url, context);
  if (scheme === 'trojan:') return parseTrojan(url, context);
  if (scheme === 'hysteria:') return parseHysteria(url, context);
  if (scheme === 'tuic:') return parseTuic(url, context);
  if (scheme === 'http:' || scheme === 'https:' || scheme === 'socks5:')
    return parseSimpleProxy(url, context);
  if (scheme === 'wireguard:') return parseWireGuard(url, context);
  return parseHysteria2(url, context);
}

export function parseShareUri(
  value: string,
  context: UriParseContext,
): Result<CanonicalNode> {
  try {
    const parsed = parseShareUriUnsafe(value, context);
    if (!parsed.ok) return parsed;
    const mapped: Readonly<
      Partial<Record<CanonicalNode['protocol'], readonly string[]>>
    > = {
      vless: [
        'type',
        'path',
        'host',
        'serviceName',
        'security',
        'sni',
        'peer',
        'fp',
        'alpn',
        'allowInsecure',
        'insecure',
        'pbk',
        'sid',
        'spx',
        'support-x25519mlkem768',
        'udp',
        'flow',
      ],
      trojan: [
        'type',
        'path',
        'host',
        'serviceName',
        'security',
        'sni',
        'peer',
        'fp',
        'alpn',
        'allowInsecure',
        'insecure',
      ],
      vmess: [
        'v',
        'ps',
        'add',
        'port',
        'id',
        'aid',
        'scy',
        'net',
        'path',
        'host',
        'tls',
        'sni',
      ],
      shadowsocks: ['plugin'],
      shadowsocksr: ['remarks', 'obfsparam', 'protoparam'],
      hysteria: [
        'auth',
        'sni',
        'peer',
        'upmbps',
        'downmbps',
        'up',
        'down',
        'obfs',
        'insecure',
      ],
      hysteria2: [
        'pinSHA256',
        'fingerprint',
        'fp',
        'alpn',
        'udp',
        'security',
        'allowInsecure',
        'sni',
        'peer',
        'insecure',
        'obfs',
        'obfs-password',
        'upmbps',
        'downmbps',
      ],
      tuic: [
        'congestion_control',
        'congestion-controller',
        'udp_relay_mode',
        'udp-relay-mode',
        'sni',
        'insecure',
      ],
      wireguard: [
        'publickey',
        'public-key',
        'address',
        'ip',
        'presharedkey',
        'mtu',
      ],
    };
    return success(
      connectionIdentity({
        ...parsed.value,
        extensions: withoutKeys(
          parsed.value.extensions,
          new Set(mapped[parsed.value.protocol] ?? []),
        ),
      }),
      parsed.diagnostics,
    );
  } catch {
    return error(
      context,
      'URI_ENCODING_INVALID',
      'Share link contains invalid encoded fields.',
    );
  }
}

export function parseUriList(
  content: string,
  sourceId: string,
): Result<readonly CanonicalNode[]> {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
  const nodes: CanonicalNode[] = [];
  const diagnostics: Diagnostic[] = [];

  lines.forEach((line, itemIndex) => {
    const result = parseShareUri(line, { sourceId, itemIndex });
    diagnostics.push(...result.diagnostics);
    if (result.ok) nodes.push(result.value);
  });

  return diagnostics.some(({ severity }) => severity === 'error')
    ? failure(diagnostics)
    : success(nodes, diagnostics);
}
