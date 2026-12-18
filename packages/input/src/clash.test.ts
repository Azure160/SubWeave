import { describe, expect, it } from 'vitest';

import { parseClashYaml } from './index.js';

describe('Clash YAML input', () => {
  it('validates the nested REALITY capability as a boolean only', () => {
    const node = {
      type: 'vless',
      name: 'test',
      server: 'test.example.org',
      port: 443,
      uuid: '11111111-1111-4111-8111-111111111111',
      tls: true,
    };
    const read = (value: unknown, type = 'vless') =>
      parseClashYaml(
        JSON.stringify({
          proxies: [
            {
              ...node,
              type,
              'reality-opts': {
                'public-key': 'fixture',
                'support-x25519mlkem768': value,
              },
            },
          ],
        }),
        'fixture',
      );
    for (const flag of [true, false]) {
      const parsed = read(flag);
      expect(parsed.ok && parsed.value.nodes[0]).toMatchObject({
        reality: { supportX25519Mlkem768: flag },
        extensions: {},
      });
    }
    for (const other of ['true', 1, null, {}])
      expect(read(other).ok).toBe(false);
    expect(read(true, 'vmess').ok).toBe(false);
  });
  it('recognizes REALITY spx without rekeying an existing VLESS selection', () => {
    const raw = {
      name: 'edge',
      type: 'vless',
      server: 'edge.example.com',
      port: 443,
      uuid: '0f8fad5b-d9cb-469f-a165-70867728950e',
      network: 'tcp',
      tls: true,
      udp: true,
      'reality-opts': { 'public-key': 'public', 'short-id': '01' },
    };
    const read = (spx?: unknown) =>
      parseClashYaml(JSON.stringify({ proxies: [{ ...raw, spx }] }), 'local');
    const original = read(),
      next = read('/fixture');
    if (!original.ok || !next.ok) throw new Error('fixture invalid');
    expect(next.value.nodes[0]).toMatchObject({
      id: original.value.nodes[0]!.id,
      spx: '/fixture',
      extensions: {},
    });
    expect(read(123).ok).toBe(false);
  });
  it('maps IP version without changing existing node identities and rejects invalid preferences', () => {
    const content =
      'proxies: [{name: Test, type: ss, server: example.com, port: 443, cipher: aes-128-gcm, password: fake}]';
    const before = parseClashYaml(content, 'test');
    const after = parseClashYaml(
      content.replace('port: 443', 'port: 443, ip-version: ipv4'),
      'test',
    );
    expect(before.ok && after.ok).toBe(true);
    if (!before.ok || !after.ok) return;
    expect(after.value.nodes[0]?.id).toBe(before.value.nodes[0]?.id);
    expect(after.value.nodes[0]?.ipVersion).toBe('ipv4');
    expect(after.value.nodes[0]?.extensions).toEqual({});
    expect(
      parseClashYaml(
        content.replace('port: 443', 'port: 443, ip-version: invalid'),
        'test',
      ).ok,
    ).toBe(false);
  });
  it('strictly parses supported nodes and preserves unknown fields as extensions', () => {
    const result = parseClashYaml(
      `
mode: rule
proxies:
  - name: Edge
    type: vless
    server: edge.example.com
    port: 443
    uuid: 0f8fad5b-d9cb-469f-a165-70867728950e
    network: grpc
    tls: true
    servername: edge.example.com
    grpc-opts:
      grpc-service-name: tunnel
    udp: true
  - name: Paid HY2
    type: hysteria2
    server: hy2.example.com
    port: 8443
    password: secret
    obfs: salamander
    obfs-password: mask
`,
      'source-a',
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.nodes).toHaveLength(2);
    expect(result.value.extensions).toEqual({ mode: 'rule' });
    expect(result.value.nodes[0]).toMatchObject({
      protocol: 'vless',
      transport: { type: 'grpc', serviceName: 'tunnel' },
      udp: true,
      extensions: {},
    });
  });

  it('rejects duplicate YAML keys', () => {
    const result = parseClashYaml(
      `
proxies:
  - name: A
    name: B
    type: ss
    server: 1.1.1.1
    port: 443
    cipher: aes-256-gcm
    password: secret
`,
      'source-a',
    );

    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('YAML_DUPLICATE_KEY');
  });

  it('rejects unsupported proxy types instead of silently dropping them', () => {
    const result = parseClashYaml(
      `
proxies:
  - name: Unsupported
    type: snell
    server: example.com
    port: 443
    psk: secret
`,
      'source-a',
    );

    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('CLASH_PROXY_TYPE_UNSUPPORTED');
  });
});
