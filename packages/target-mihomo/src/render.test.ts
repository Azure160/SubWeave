import type {
  CanonicalNode,
  Hysteria2Node,
  ShadowsocksNode,
  VlessNode,
  WireGuardNode,
} from '@subweave/domain';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { renderMihomo, type MihomoRenderInput } from './index.js';

function common<P extends CanonicalNode['protocol']>(id: string, protocol: P) {
  return {
    id,
    sourceId: 'source-a',
    sourceNodeKey: `${protocol}:example.com:443`,
    displayName: id,
    protocol,
    server: 'example.com',
    port: 443,
    fingerprint: `fingerprint-${id}`,
    tags: [],
    extensions: {},
  } as const;
}

const vless: VlessNode = {
  ...common('vless', 'vless'),
  uuid: '0f8fad5b-d9cb-469f-a165-70867728950e',
  transport: { type: 'ws', path: '/ws', host: 'cdn.example.com' },
  tls: { enabled: true, serverName: 'edge.example.com' },
  reality: { publicKey: 'public', shortId: '01' },
};

const shadowsocks: ShadowsocksNode = {
  ...common('ss', 'shadowsocks'),
  cipher: 'aes-256-gcm',
  password: 'secret',
};

const hysteria2: Hysteria2Node = {
  ...common('hy2', 'hysteria2'),
  password: 'secret',
  upMbps: '30 Mbps',
  downMbps: '200 Mbps',
  obfs: 'salamander',
  obfsPassword: 'mask',
  tls: { enabled: true, serverName: 'hy2.example.com' },
};

const wireguard: WireGuardNode = {
  ...common('wg', 'wireguard'),
  privateKey: 'private',
  publicKey: 'public',
  ip: ['172.16.0.2', 'fd00::2'],
};

function input(overrides: Partial<MihomoRenderInput> = {}): MihomoRenderInput {
  return {
    nodes: [vless, shadowsocks, hysteria2, wireguard],
    outputNames: { vless: 'Edge VLESS' },
    groups: [
      {
        id: 'proxy',
        name: 'Proxy',
        type: 'select',
        nodeIds: ['vless', 'ss'],
        builtIns: ['DIRECT'],
      },
      {
        id: 'auto',
        name: 'Auto',
        type: 'url-test',
        nodeIds: ['hy2', 'wg'],
        url: 'https://www.gstatic.com/generate_204',
        interval: 300,
      },
    ],
    rules: [
      {
        id: 'private',
        matcher: 'DOMAIN-SUFFIX',
        value: 'internal.example',
        targetBuiltIn: 'DIRECT',
      },
      {
        id: 'external',
        matcher: 'RULE-SET',
        value: 'streaming',
        targetGroupId: 'auto',
      },
      { id: 'default', matcher: 'MATCH', targetGroupId: 'proxy' },
    ],
    settings: {
      mode: 'rule',
      'mixed-port': 7890,
      'rule-providers': {
        streaming: {
          type: 'inline',
          behavior: 'domain',
          payload: ['+.example.com'],
        },
      },
    },
    ...overrides,
  };
}

describe('Mihomo target', () => {
  it('keeps certificate and client fingerprints separate in output', () => {
    const node = {
      ...vless,
      tls: { enabled: true, fingerprint: 'aabb', clientFingerprint: 'chrome' },
    };
    const result = renderMihomo(
      input({
        nodes: [node],
        groups: [
          { id: 'proxy', name: 'Proxy', type: 'select', nodeIds: [node.id] },
        ],
        rules: [{ id: 'final', matcher: 'MATCH', targetGroupId: 'proxy' }],
      }),
    );
    expect(result.ok && result.value.config.proxies).toEqual([
      expect.objectContaining({
        fingerprint: 'aabb',
        'client-fingerprint': 'chrome',
      }),
    ]);
  });
  it('rejects reserved output names, rule delimiter injection and unmapped transports', () => {
    const node = {
      ...vless,
      displayName: 'DIRECT',
      transport: { type: 'xhttp' as const },
    };
    const result = renderMihomo(
      input({
        nodes: [node],
        outputNames: {},
        groups: [],
        rules: [
          {
            id: 'bad',
            matcher: 'DOMAIN',
            value: 'example.com,REJECT',
            targetBuiltIn: 'DIRECT',
          },
          { id: 'last', matcher: 'MATCH', targetBuiltIn: 'DIRECT' },
        ],
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(
      expect.arrayContaining([
        'MIHOMO_OUTBOUND_NAME_INVALID',
        'MIHOMO_RULE_VALUE_INVALID',
        'MIHOMO_TRANSPORT_NOT_MAPPED',
      ]),
    );
  });
  it('renders deterministic full configuration with protocol mappings', () => {
    const first = renderMihomo(input());
    const second = renderMihomo(input());

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.value.content).toBe(second.value.content);
    const config = parse(first.value.content) as {
      proxies: Record<string, unknown>[];
      'proxy-groups': Record<string, unknown>[];
      rules: string[];
    };
    expect(config.proxies).toHaveLength(4);
    expect(config.proxies[0]).toMatchObject({
      name: 'Edge VLESS',
      type: 'vless',
      network: 'ws',
      'ws-opts': { path: '/ws', headers: { Host: 'cdn.example.com' } },
      tls: true,
      servername: 'edge.example.com',
    });
    expect(config.proxies[2]).toMatchObject({
      type: 'hysteria2',
      up: '30 Mbps',
      down: '200 Mbps',
      obfs: 'salamander',
    });
    expect(config.proxies[3]).toMatchObject({
      type: 'wireguard',
      ip: '172.16.0.2',
      ipv6: 'fd00::2',
      'allowed-ips': ['0.0.0.0/0', '::/0'],
    });
    expect(config['proxy-groups'][0]).toMatchObject({
      name: 'Proxy',
      proxies: ['DIRECT', 'Edge VLESS', 'ss'],
    });
    expect(config.rules).toEqual([
      'DOMAIN-SUFFIX,internal.example,DIRECT',
      'RULE-SET,streaming,Auto',
      'MATCH,Proxy',
    ]);
  });

  it('rejects missing references, empty groups, group cycles, and misplaced MATCH', () => {
    const result = renderMihomo(
      input({
        groups: [
          { id: 'a', name: 'A', type: 'select', groupIds: ['b'] },
          { id: 'b', name: 'B', type: 'select', groupIds: ['a'] },
          { id: 'empty', name: 'Empty', type: 'select' },
        ],
        rules: [
          { id: 'match', matcher: 'MATCH', targetGroupId: 'a' },
          {
            id: 'missing',
            matcher: 'DOMAIN',
            value: 'example.com',
            targetGroupId: 'missing',
          },
        ],
      }),
    );

    expect(result.ok).toBe(false);
    expect(new Set(result.diagnostics.map(({ code }) => code))).toEqual(
      new Set([
        'MIHOMO_GROUP_EMPTY',
        'MIHOMO_GROUP_CYCLE',
        'MIHOMO_RULE_TARGET_MISSING',
        'MIHOMO_MATCH_NOT_LAST',
      ]),
    );
  });

  it('rejects globally duplicate outbound names and missing final MATCH', () => {
    const node: ShadowsocksNode = {
      ...shadowsocks,
      displayName: 'Proxy',
    };
    const result = renderMihomo(
      input({
        nodes: [node],
        groups: [
          { id: 'proxy', name: 'Proxy', type: 'select', nodeIds: ['ss'] },
        ],
        rules: [
          {
            id: 'only',
            matcher: 'DOMAIN',
            value: 'example.com',
            targetGroupId: 'proxy',
          },
        ],
      }),
    );

    expect(result.ok).toBe(false);
    expect(new Set(result.diagnostics.map(({ code }) => code))).toEqual(
      new Set(['MIHOMO_OUTBOUND_NAME_DUPLICATE', 'MIHOMO_MATCH_COUNT_INVALID']),
    );
  });

  it('explains SpiderX without emitting an unsupported Mihomo key or leaking the path', () => {
    const result = renderMihomo(
      input({
        nodes: [
          { ...vless, spx: '/private-path' },
          shadowsocks,
          hysteria2,
          wireguard,
        ],
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        severity: 'info',
        code: 'MIHOMO_REALITY_SPX_UNSUPPORTED',
      }),
    );
    expect(JSON.stringify(result)).not.toContain('/private-path');
  });
  it('reports input extensions that cannot be mapped', () => {
    const node: ShadowsocksNode = {
      ...shadowsocks,
      extensions: { 'future-option': true },
    };
    const result = renderMihomo(
      input({
        nodes: [node],
        groups: [
          { id: 'proxy', name: 'Proxy', type: 'select', nodeIds: ['ss'] },
        ],
        rules: [{ id: 'default', matcher: 'MATCH', targetGroupId: 'proxy' }],
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.diagnostics[0]?.code).toBe('MIHOMO_NODE_EXTENSIONS_DROPPED');
    expect(result.diagnostics[0]?.metadata).toEqual({
      nodeId: 'ss',
      fields: 'future-option',
    });
  });
  it('preserves node IP version preferences in Mihomo output', () => {
    const result = renderMihomo(
      input({
        nodes: [{ ...shadowsocks, ipVersion: 'ipv4' }],
        groups: [
          { id: 'proxy', name: 'Proxy', type: 'select', nodeIds: ['ss'] },
        ],
        rules: [{ id: 'default', matcher: 'MATCH', targetGroupId: 'proxy' }],
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.config.proxies).toMatchObject([
        { 'ip-version': 'ipv4' },
      ]);
  });
});
