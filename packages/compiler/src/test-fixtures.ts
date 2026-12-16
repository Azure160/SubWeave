import type { ShadowsocksNode } from '@subweave/domain';

export function shadowsocksNode(
  id: string,
  sourceId: string,
  options: {
    readonly name?: string;
    readonly server?: string;
    readonly port?: number;
    readonly fingerprint?: string;
    readonly tags?: readonly string[];
  } = {},
): ShadowsocksNode {
  const server = options.server ?? 'edge.example.com';
  const port = options.port ?? 443;
  return {
    id,
    sourceId,
    sourceNodeKey: `shadowsocks:${server}:${String(port)}`,
    displayName: options.name ?? id,
    protocol: 'shadowsocks',
    server,
    port,
    fingerprint: options.fingerprint ?? `fingerprint-${id}`,
    tags: options.tags ?? [],
    extensions: {},
    cipher: 'aes-256-gcm',
    password: `password-${id}`,
  };
}
