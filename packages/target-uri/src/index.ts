import {
  canonicalJson,
  diagnostic,
  failure,
  success,
  type CanonicalNode,
  type Diagnostic,
  type Result,
} from '@subweave/domain';
import { parseShareUri } from '@subweave/input';
import type {
  TargetArtifact,
  TargetManifest,
  TargetPlugin,
} from '@subweave/target';

const b64 = (value: string, encoding: 'base64' | 'base64url' = 'base64url') =>
  Buffer.from(value).toString(encoding);
const text = (value: string) => encodeURIComponent(value);

function normalized(node: CanonicalNode): string {
  const metadata = new Set([
    'id',
    'sourceId',
    'sourceNodeKey',
    'fingerprint',
    'tags',
    'displayName',
    'extensions',
  ]);
  const connection = Object.fromEntries(
    Object.entries(node).filter(
      ([key, value]) =>
        !metadata.has(key) && !(key === 'ipVersion' && value === 'dual'),
    ),
  );
  return canonicalJson(
    JSON.parse(
      JSON.stringify(connection, (key, value: unknown) => {
        if (key === 'insecure' && value === false) return undefined;
        if (
          (key === 'upMbps' || key === 'downMbps') &&
          typeof value === 'number'
        )
          return String(value);
        return value;
      }),
    ) as unknown,
  );
}

function uri(node: CanonicalNode, name: string): string {
  const endpoint = `${node.server.includes(':') ? `[${node.server}]` : node.server}:${String(node.port)}`;
  const params = new URLSearchParams();
  const put = (key: string, value: string | number | undefined) => {
    if (value !== undefined) params.set(key, String(value));
  };
  const finish = (scheme: string, credentials = '') =>
    `${scheme}://${credentials ? `${credentials}@` : ''}${endpoint}${params.size ? `?${params.toString()}` : ''}#${text(name)}`;
  if ('tls' in node && node.tls.enabled) {
    put('security', 'tls');
    put('sni', node.tls.serverName);
    if (node.tls.insecure) put('insecure', '1');
    put('fp', node.tls.clientFingerprint);
    if (node.tls.alpn?.length) put('alpn', node.tls.alpn.join(','));
  }
  if ('transport' in node) {
    put('type', node.transport.type);
    put('path', node.transport.path);
    put('host', node.transport.host);
    put('serviceName', node.transport.serviceName);
  }
  switch (node.protocol) {
    case 'anytls':
      throw new Error('AnyTLS 分享链接输出暂未映射，请使用 Mihomo');
    case 'shadowsocks': {
      if (node.plugin) {
        const options = Object.entries(node.pluginOptions ?? {}).map(
          ([key, value]) => (value === true ? key : `${key}=${String(value)}`),
        );
        put('plugin', [node.plugin, ...options].join(';'));
      }
      return finish('ss', b64(`${node.cipher}:${node.password}`));
    }
    case 'shadowsocksr': {
      if (node.server.includes(':')) throw new Error('SSR IPv6 无统一分享格式');
      const query = new URLSearchParams({ remarks: b64(name) });
      if (node.obfsParam) query.set('obfsparam', b64(node.obfsParam));
      if (node.protocolParam) query.set('protoparam', b64(node.protocolParam));
      return `ssr://${b64(`${node.server}:${String(node.port)}:${node.protocolName}:${node.cipher}:${node.obfs}:${b64(node.password)}/?${query.toString()}`)}`;
    }
    case 'vless':
      if (node.udp !== undefined) put('udp', String(node.udp));
      put('flow', node.flow);
      if (node.reality) {
        put('security', 'reality');
        put('pbk', node.reality.publicKey);
        put('sid', node.reality.shortId);
        if (node.reality.supportX25519Mlkem768 !== undefined)
          put(
            'support-x25519mlkem768',
            String(node.reality.supportX25519Mlkem768),
          );
        put('spx', node.spx);
      }
      return finish('vless', text(node.uuid));
    case 'trojan':
      return finish('trojan', text(node.password));
    case 'vmess':
      return `vmess://${b64(JSON.stringify({ v: '2', ps: name, add: node.server, port: node.port, id: node.uuid, ...(node.alterId !== undefined ? { aid: node.alterId } : {}), ...(node.cipher ? { scy: node.cipher } : {}), net: node.transport.type, ...(node.transport.path ? { path: node.transport.path } : {}), ...(node.transport.host ? { host: node.transport.host } : {}), ...(node.tls?.enabled ? { tls: 'tls', ...(node.tls.serverName ? { sni: node.tls.serverName } : {}) } : {}) }), 'base64')}`;
    case 'hysteria':
      put('upmbps', node.upMbps);
      put('downmbps', node.downMbps);
      put('obfs', node.obfs);
      return finish('hysteria', node.auth ? text(node.auth) : '');
    case 'hysteria2':
      put('pinSHA256', node.tls?.fingerprint);
      if (node.udp !== undefined) put('udp', String(node.udp));
      put('upmbps', node.upMbps);
      put('downmbps', node.downMbps);
      put('obfs', node.obfs);
      put('obfs-password', node.obfsPassword);
      return finish('hysteria2', text(node.password));
    case 'tuic':
      put('congestion_control', node.congestionController);
      put('udp_relay_mode', node.udpRelayMode);
      return finish('tuic', `${text(node.uuid)}:${text(node.password)}`);
    case 'wireguard':
      put('publickey', node.publicKey);
      put('address', node.ip.join(','));
      put('presharedkey', node.preSharedKey);
      put('mtu', node.mtu);
      return finish('wireguard', text(node.privateKey));
    case 'http':
    case 'socks5':
      return finish(
        node.protocol === 'http' && node.tls?.enabled ? 'https' : node.protocol,
        node.username
          ? `${text(node.username)}${node.password !== undefined ? `:${text(node.password)}` : ''}`
          : '',
      );
  }
}

export interface UriRenderInput {
  readonly nodes: readonly CanonicalNode[];
  readonly outputNames?: Readonly<Record<string, string>>;
}

export function renderUriList(input: UriRenderInput): Result<TargetArtifact> {
  const diagnostics: Diagnostic[] = [
    diagnostic(
      'URI_NODE_ONLY',
      'warning',
      '分享链接输出仅包含节点，不包含策略组、路由和客户端设置。',
    ),
  ];
  const lines: string[] = [];
  for (const node of input.nodes) {
    if (node.ipVersion && node.ipVersion !== 'dual') {
      diagnostics.push(
        diagnostic(
          'URI_IP_VERSION_UNREPRESENTABLE',
          'error',
          `节点「${node.displayName}」指定了 ${node.ipVersion}，标准分享链接不能无损保留此选项，请使用 Mihomo 输出。`,
          { metadata: { nodeId: node.id } },
        ),
      );
      continue;
    }
    if (Object.keys(node.extensions).length)
      diagnostics.push(
        diagnostic(
          'URI_EXTENSIONS_OMITTED',
          'warning',
          '未映射的扩展字段不导出为分享链接。',
          {
            location: { sourceId: node.sourceId },
            metadata: { nodeId: node.id },
          },
        ),
      );
    try {
      const link = uri(node, input.outputNames?.[node.id] ?? node.displayName);
      const parsed = parseShareUri(link, { sourceId: 'roundtrip' });
      if (!parsed.ok || normalized(parsed.value) !== normalized(node))
        throw new Error('URI 无法无损表示节点连接参数');
      lines.push(link);
    } catch {
      diagnostics.push(
        diagnostic(
          'URI_OUTPUT_UNREPRESENTABLE',
          'error',
          '此节点包含分享链接无法无损表示的连接参数，请使用 Mihomo 输出。',
          {
            location: { sourceId: node.sourceId },
            metadata: { nodeId: node.id, protocol: node.protocol },
          },
        ),
      );
    }
  }
  if (diagnostics.some((d) => d.severity === 'error'))
    return failure(diagnostics);
  return success(
    {
      content: lines.length ? `${lines.join('\n')}\n` : '',
      mediaType: 'text/plain; charset=utf-8',
      extension: 'txt',
      validation: 'roundtrip-validated',
    },
    diagnostics,
  );
}

export const URI_TARGET_MANIFEST: TargetManifest = {
  id: 'subweave.target.uri',
  version: '0.2.0-dev',
  aliases: ['uri', 'links'],
  mediaType: 'text/plain; charset=utf-8',
  extension: 'txt',
  capabilities: {
    anytls: 'unsupported',
    http: 'partial',
    hysteria: 'partial',
    hysteria2: 'partial',
    shadowsocks: 'partial',
    shadowsocksr: 'partial',
    socks5: 'partial',
    trojan: 'partial',
    tuic: 'partial',
    vless: 'partial',
    vmess: 'partial',
    wireguard: 'partial',
  },
};
export const URI_TARGET_PLUGIN: TargetPlugin<UriRenderInput, TargetArtifact> = {
  manifest: URI_TARGET_MANIFEST,
  render: renderUriList,
};
