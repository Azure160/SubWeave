import { parseClashYaml, parseShareUri } from '@subweave/input';
import { expect, it } from 'vitest';

import { renderUriList } from './index.js';

const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e';
it('round trips certificate pins separately from client fingerprints', () => {
  const pin = Array(32).fill('AB').join(':');
  const read = (query: string) =>
    parseShareUri('hy2://fixture@hy.example.org:443?' + query, {
      sourceId: 'fixture',
    });
  const parsed = read('pinSHA256=' + encodeURIComponent(pin) + '&fp=chrome');
  if (!parsed.ok) throw new Error('invalid fixture');
  expect(parsed.value).toMatchObject({
    tls: { fingerprint: pin, clientFingerprint: 'chrome' },
    extensions: {},
  });
  const out = renderUriList({ nodes: [parsed.value] });
  if (!out.ok) throw new Error('cannot export');
  expect(
    Object.fromEntries(new URL(out.value.content.trim()).searchParams),
  ).toMatchObject({ pinSHA256: pin, fp: 'chrome' });
  expect(read('pinSHA256=').ok).toBe(false);
  expect(read('pinSHA256=bad&fingerprint=other').ok).toBe(false);
});
it('exports TCP REALITY YAML with client fingerprint, UDP and SpiderX', () => {
  const parsed = parseClashYaml(
    JSON.stringify({
      proxies: [
        {
          name: 'test',
          type: 'vless',
          server: 'edge.example.com',
          port: 443,
          uuid,
          network: 'tcp',
          tls: true,
          udp: true,
          servername: 'example.org',
          'client-fingerprint': 'chrome',
          'reality-opts': { 'public-key': 'public', 'short-id': '01' },
          spx: '/fixture',
        },
      ],
    }),
    'test',
  );
  if (!parsed.ok) throw new Error('fixture invalid');
  const result = renderUriList({ nodes: parsed.value.nodes });
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  if (!result.ok) return;
  expect(
    Object.fromEntries(new URL(result.value.content.trim()).searchParams),
  ).toMatchObject({
    spx: '/fixture',
    udp: 'true',
    fp: 'chrome',
    sni: 'example.org',
    pbk: 'public',
    sid: '01',
    security: 'reality',
  });
});
it('round trips REALITY spx with escaping exactly once', () => {
  const parsed = parseShareUri(
    `vless://${uuid}@edge.example.com:443?security=reality&pbk=public&sid=01&spx=%2Fdemo%3Fx%3D1%26y%3D2`,
    { sourceId: 'local' },
  );
  if (!parsed.ok) throw new Error('invalid fixture');
  const rendered = renderUriList({ nodes: [parsed.value] });
  if (!rendered.ok) throw new Error('render failed');
  expect(new URL(rendered.value.content.trim()).searchParams.get('spx')).toBe(
    '/demo?x=1&y=2',
  );
  expect(rendered.diagnostics.map((item) => item.code)).toEqual([
    'URI_NODE_ONLY',
  ]);
});
const b64 = (text: string) => Buffer.from(text).toString('base64url');
const links = [
  `ss://${b64('aes-256-gcm:p@ss')}@[2606:4700::1111]:443?plugin=v2ray-plugin%3Btls#SS`,
  `ssr://${b64(`ssr.example.com:443:origin:aes-256-cfb:plain:${b64('secret')}/?remarks=${b64('SSR')}`)}`,
  `vless://${uuid}@edge.example.com:443?security=reality&pbk=public&sid=01&type=ws&path=%2Fws&sni=edge.example.com&fp=chrome#VLESS`,
  `vmess://${b64(JSON.stringify({ v: '2', ps: 'VMess', add: 'edge.example.com', port: 443, id: uuid, aid: 0, scy: 'auto', net: 'ws', path: '/v', host: 'cdn.example.com', tls: 'tls', sni: 'edge.example.com' }))}`,
  'trojan://p%3Ass@edge.example.com:443?sni=edge.example.com#Trojan',
  'hy2://p%3Ass@edge.example.com:443?sni=edge.example.com&obfs=salamander&obfs-password=mask&upmbps=100#HY2',
  'hysteria://auth@edge.example.com:443?upmbps=100&downmbps=200#HY',
  `tuic://${uuid}:secret@edge.example.com:443?congestion_control=bbr#TUIC`,
  'wireguard://private@edge.example.com:51820?publickey=public&address=10.0.0.2%2F32&mtu=1280#WG',
  'https://user:secret@edge.example.com:443#HTTP',
  'socks5://user:secret@edge.example.com:1080#SOCKS',
];

it.each(links)('round trips node connection fields: %s', (link) => {
  const parsed = parseShareUri(link, { sourceId: 'source' });
  if (!parsed.ok) throw new Error('fixture invalid');
  const result = renderUriList({ nodes: [parsed.value] });
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  if (result.ok)
    expect(
      parseShareUri(result.value.content.trim(), { sourceId: 'other' }).ok,
    ).toBe(true);
});

it('refuses lossy transport and TLS mapping instead of silently dropping options', () => {
  const parsed = parseShareUri(
    `vless://${uuid}@edge.example.com:443?security=tls`,
    { sourceId: 'source' },
  );
  if (!parsed.ok || parsed.value.protocol !== 'vless')
    throw new Error('fixture invalid');
  const result = renderUriList({
    nodes: [
      {
        ...parsed.value,
        tls: { enabled: true, fingerprint: 'pinned-certificate' },
      },
    ],
  });
  expect(result.ok).toBe(false);
  expect(
    result.diagnostics.some((d) => d.code === 'URI_OUTPUT_UNREPRESENTABLE'),
  ).toBe(true);
});
it('allows the default dual resolver preference but refuses to drop an IPv4-only constraint', () => {
  const parsed = parseShareUri(links[0] ?? '', { sourceId: 'source' });
  if (!parsed.ok) throw new Error('fixture invalid');
  expect(
    renderUriList({ nodes: [{ ...parsed.value, ipVersion: 'dual' }] }).ok,
  ).toBe(true);
  const result = renderUriList({
    nodes: [{ ...parsed.value, ipVersion: 'ipv4' }],
  });
  expect(result.ok).toBe(false);
  expect(
    result.diagnostics.some(
      (item) => item.code === 'URI_IP_VERSION_UNREPRESENTABLE',
    ),
  ).toBe(true);
});
