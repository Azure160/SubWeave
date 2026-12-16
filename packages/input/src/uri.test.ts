import { describe, expect, it } from 'vitest';

import { parseInputDocument, parseShareUri } from './index.js';

const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('share URI input', () => {
  it('parses VLESS Reality and WebSocket options', () => {
    const result = parseShareUri(
      `vless://${UUID}@edge.example.com:443?security=reality&type=ws&path=%2Fws&host=cdn.example.com&pbk=public&sid=01#Edge`,
      { sourceId: 'source-a' },
    );

    expect(result.ok).toBe(true);
    if (!result.ok || result.value.protocol !== 'vless') return;
    expect(result.value).toMatchObject({
      displayName: 'Edge',
      server: 'edge.example.com',
      port: 443,
      uuid: UUID,
      transport: { type: 'ws', path: '/ws', host: 'cdn.example.com' },
      reality: { publicKey: 'public', shortId: '01' },
    });
  });

  it('parses SIP002 Shadowsocks and its plugin options', () => {
    const credentials = Buffer.from('aes-256-gcm:p@ss').toString('base64url');
    const result = parseShareUri(
      `ss://${credentials}@1.1.1.1:8388?plugin=v2ray-plugin%3Bmode%3Dwebsocket#SS`,
      { sourceId: 'source-a' },
    );

    expect(result.ok).toBe(true);
    if (!result.ok || result.value.protocol !== 'shadowsocks') return;
    expect(result.value).toMatchObject({
      cipher: 'aes-256-gcm',
      password: 'p@ss',
      plugin: 'v2ray-plugin',
      pluginOptions: { mode: 'websocket' },
    });
  });

  it('parses VMess, SSR, Trojan, and Hysteria2 links', () => {
    const vmess = Buffer.from(
      JSON.stringify({
        v: '2',
        ps: 'VMess',
        add: 'vm.example.com',
        port: '443',
        id: UUID,
        aid: '0',
        net: 'ws',
        path: '/v',
        host: 'cdn.example.com',
        tls: 'tls',
        sni: 'vm.example.com',
      }),
    ).toString('base64url');
    const password = Buffer.from('secret').toString('base64url');
    const remarks = Buffer.from('SSR').toString('base64url');
    const ssr = Buffer.from(
      `ssr.example.com:8443:auth_sha1_v4:aes-256-cfb:tls1.2_ticket_auth:${password}/?remarks=${remarks}`,
    ).toString('base64url');
    const links = [
      `vmess://${vmess}`,
      `ssr://${ssr}`,
      'trojan://secret@trojan.example.com:443?security=tls&type=tcp#Trojan',
      'hy2://secret@hy2.example.com:443?sni=hy2.example.com&obfs=salamander&obfs-password=mask#HY2',
    ];

    expect(
      links.map((link) => {
        const result = parseShareUri(link, { sourceId: 'source-a' });
        return result.ok ? result.value.protocol : result.diagnostics[0]?.code;
      }),
    ).toEqual(['vmess', 'shadowsocksr', 'trojan', 'hysteria2']);
  });

  it('decodes a Base64 subscription container exactly once', () => {
    const content = Buffer.from(
      `vless://${UUID}@edge.example.com:443?security=tls#Node`,
    ).toString('base64');
    const result = parseInputDocument({ sourceId: 'source-a', content });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.nodes).toHaveLength(1);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'INPUT_BASE64_CONTAINER',
    );
  });

  it('parses Hysteria, TUIC, HTTP, SOCKS5, and WireGuard links', () => {
    const links = [
      'hysteria://auth@hy.example.com:443?upmbps=100&downmbps=200&sni=hy.example.com#HY',
      `tuic://${UUID}:secret@tuic.example.com:443?congestion_control=bbr&sni=tuic.example.com#TUIC`,
      'https://user:secret@http.example.com:443#HTTP',
      'socks5://user:secret@socks.example.com:1080#SOCKS',
      'wireguard://private-key@wg.example.com:51820?publickey=public-key&address=10.0.0.2%2F32&mtu=1280#WG',
    ];
    expect(
      links.map((link) => {
        const result = parseShareUri(link, { sourceId: 'source-a' });
        return result.ok ? result.value.protocol : result.diagnostics[0]?.code;
      }),
    ).toEqual(['hysteria', 'tuic', 'http', 'socks5', 'wireguard']);
  });

  it('never includes credentials in URI error messages', () => {
    const secret = 'very-sensitive-password';
    const result = parseShareUri(`trojan://${secret}@example.com:not-a-port`, {
      sourceId: 'source-a',
    });

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result.diagnostics)).not.toContain(secret);
  });
});
