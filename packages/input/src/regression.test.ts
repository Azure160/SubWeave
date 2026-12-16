import { describe, expect, it } from 'vitest';

import {
  fetchSubscription,
  isPublicIp,
  parseClashYaml,
  parseShareUri,
  parseSubscriptionUserInfo,
} from './index.js';

const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('input safety and connection identity regressions', () => {
  it('supports bounded YAML anchors and merge keys used by Clash providers', () => {
    const result = parseClashYaml(
      'defaults: &base\n  type: ss\n  server: example.com\n  port: 443\n  cipher: aes-256-gcm\n  password: demo\nproxies:\n  - <<: *base\n    name: merged\n',
      'test',
    );
    expect(result.ok && result.value.nodes[0]).toMatchObject({
      protocol: 'shadowsocks',
      server: 'example.com',
      displayName: 'merged',
    });
  });
  it('returns diagnostics for deeply nested YAML from an untrusted subscription', () => {
    const result = parseClashYaml(
      'proxies: ' + '['.repeat(5000) + '1' + ']'.repeat(5000),
      'test',
    );
    expect(result.ok).toBe(false);
  });
  it('returns diagnostics for malformed percent escapes rather than throwing', () => {
    expect(
      parseShareUri('trojan://bad%ZZ@example.com:443', { sourceId: 'test' }).ok,
    ).toBe(false);
  });

  it('distinguishes credentials and transport paths but remains stable across renames', () => {
    const links = [
      'trojan://one@example.com:443#A',
      'trojan://two@example.com:443#A',
      'trojan://one@example.com:443#Renamed',
      'trojan://one@example.com:443?type=ws&path=%2Fa',
    ];
    const nodes = links
      .map((link) => parseShareUri(link, { sourceId: 'test' }))
      .map((result) => {
        if (!result.ok) throw new Error('invalid fixture');
        return result.value;
      });
    expect(nodes[0]?.id).not.toBe(nodes[1]?.id);
    expect(nodes[0]?.id).toBe(nodes[2]?.id);
    expect(nodes[0]?.id).not.toBe(nodes[3]?.id);
  });

  it('preserves mandatory Trojan SNI without an explicit security query', () => {
    const node = parseShareUri(
      'trojan://secret@[2606:4700::1111]:443?sni=edge.example.com',
      { sourceId: 'test' },
    );
    expect(node.ok && node.value).toMatchObject({
      server: '2606:4700::1111',
      tls: { enabled: true, serverName: 'edge.example.com' },
    });
  });

  it('preserves Hysteria2 user:password authentication and defaults to port 443', () => {
    const result = parseShareUri('hy2://user:password@example.com', {
      sourceId: 'test',
    });
    expect(result.ok && result.value).toMatchObject({
      password: 'user:password',
      port: 443,
    });
  });

  it('does not confuse client fingerprints with certificate fingerprints', () => {
    const result = parseClashYaml(
      `proxies:\n- {name: edge, type: vless, server: example.com, port: 443, uuid: ${UUID}, tls: true, client-fingerprint: chrome, fingerprint: aabb}`,
      'test',
    );
    expect(result.ok && result.value.nodes[0]).toMatchObject({
      tls: { clientFingerprint: 'chrome', fingerprint: 'aabb' },
    });
    const uri = parseShareUri(
      `vless://${UUID}@example.com:443?security=tls&fp=chrome`,
      { sourceId: 'test' },
    );
    expect(uri.ok && uri.value).toMatchObject({
      tls: { clientFingerprint: 'chrome' },
      extensions: {},
    });
  });

  it.each([
    'tls: yes',
    'skip-cert-verify: "false"',
    'alpn: h2',
    'ws-opts: {path: [wrong]}',
  ])('rejects malformed optional YAML field: %s', (field) => {
    const result = parseClashYaml(
      `proxies:\n- name: edge\n  type: vless\n  server: example.com\n  port: 443\n  uuid: ${UUID}\n  ${field}\n`,
      'test',
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('CLASH_PROXY_FIELD_INVALID');
  });

  it('keeps HTTP path lists and H2 options during parsing', () => {
    const result = parseClashYaml(
      `proxies:\n- {name: http, type: vmess, server: example.com, port: 80, uuid: ${UUID}, network: http, http-opts: {path: [/one, /two], method: GET, headers: {Host: [a.example, b.example]}}}\n- {name: h2, type: vmess, server: example.com, port: 443, uuid: ${UUID}, network: h2, h2-opts: {path: /h2, host: [a.example, b.example]}}`,
      'test',
    );
    expect(result.ok && result.value.nodes[0]).toMatchObject({
      transport: {
        paths: ['/one', '/two'],
        httpHeaders: { Host: ['a.example', 'b.example'] },
      },
    });
    expect(result.ok && result.value.nodes[1]).toMatchObject({
      transport: { path: '/h2', hosts: ['a.example', 'b.example'] },
    });
  });

  it.each([
    '0:0:0:0:0:0:0:1',
    '2001:0db8::1',
    '2001::1',
    '2002:7f00:1::',
    '64:ff9b::7f00:1',
    '3fff::1',
    '::ffff:7f00:1',
  ])('blocks alternate spellings and transition IPv6 ranges: %s', (address) => {
    expect(isPublicIp(address)).toBe(false);
  });

  it('ignores out-of-range expiry metadata without losing valid counters', () => {
    expect(
      parseSubscriptionUserInfo(
        'upload=1; expire=99999999999999999999999999999',
      ),
    ).toEqual({ uploadedBytes: 1n });
  });

  it('bounds DNS resolution by the overall request deadline', async () => {
    const result = await fetchSubscription('test', 'https://example.com/sub', {
      timeoutMs: 10,
      resolver: { resolve: () => new Promise(() => undefined) },
      transport: {
        execute: () => Promise.reject(new Error('must not be reached')),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('FETCH_TIMEOUT');
  });

  it('rejects malformed redirects and HTTPS downgrades', async () => {
    for (const location of ['http://example.com/sub', 'http://[invalid']) {
      const result = await fetchSubscription(
        'test',
        'https://example.com/sub',
        {
          resolver: { resolve: () => Promise.resolve(['1.1.1.1']) },
          transport: {
            execute: () =>
              Promise.resolve({
                status: 302,
                headers: { location },
                body: {
                  async *[Symbol.asyncIterator]() {
                    await Promise.resolve();
                    yield new Uint8Array();
                  },
                },
              }),
          },
        },
      );
      expect(result.ok).toBe(false);
      expect(result.diagnostics[0]?.code).toBe('FETCH_REDIRECT_INVALID');
    }
  });
});
