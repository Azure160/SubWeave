import { isIP } from 'node:net';
import { diagnostic, type Diagnostic } from '@subweave/domain';

type Check = (value: unknown, path: string, diagnostics: Diagnostic[]) => void;
type Shape = Readonly<Record<string, Check>>;

const issue = (diagnostics: Diagnostic[], path: string, expected: string) =>
  diagnostics.push(
    diagnostic('MIHOMO_SETTINGS_INVALID', 'error', `${path}：${expected}`, {
      location: { path },
    }),
  );
const atom =
  (valid: (value: unknown) => boolean, expected: string): Check =>
  (value, path, diagnostics) => {
    if (!valid(value)) issue(diagnostics, path, expected);
  };
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);
const str = atom(
  (v) => typeof v === 'string' && !/\p{Cc}/u.test(v),
  '需要文本',
);
const multiline = atom((v) => typeof v === 'string', '需要文本');
const bool = atom((v) => typeof v === 'boolean', '需要 true 或 false');
const int = (min: number, max: number) =>
  atom(
    (v) =>
      typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max,
    `需要 ${String(min)}–${String(max)} 的整数`,
  );
const port = int(0, 65535);
const uint = int(0, 0xffffffff);
const one = (...values: string[]) =>
  atom(
    (v) => typeof v === 'string' && values.includes(v),
    `只能是 ${values.join('、')}`,
  );
const array =
  (check: Check): Check =>
  (value, path, diagnostics) => {
    if (!Array.isArray(value)) {
      issue(diagnostics, path, '需要列表');
      return;
    }
    value.forEach((item, i) =>
      check(item, `${path}[${String(i)}]`, diagnostics),
    );
  };
const dict =
  (check: Check): Check =>
  (value, path, diagnostics) => {
    if (!object(value)) {
      issue(diagnostics, path, '需要键值对象');
      return;
    }
    for (const [key, item] of Object.entries(value))
      check(item, `${path}.${key}`, diagnostics);
  };
const shape =
  (checks: Shape): Check =>
  (value, path, diagnostics) => {
    if (!object(value)) {
      issue(diagnostics, path, '需要键值对象');
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      const at = `${path}.${key}`;
      if (!Object.hasOwn(checks, key)) {
        issue(diagnostics, at, '当前版本不支持此设置，不会原样发布');
        continue;
      }
      checks[key]?.(item, at, diagnostics);
    }
  };
const strs = array(str);
const strOrList: Check = (value, path, diagnostics) =>
  (typeof value === 'string' ? str : strs)(value, path, diagnostics);
const ip = atom(
  (v) => typeof v === 'string' && isIP(v) !== 0,
  '需要 IPv4 或 IPv6 地址',
);
const cidr = atom((v) => {
  if (typeof v !== 'string') return false;
  const [addr, mask, extra] = v.split('/');
  if (!addr || !mask || extra !== undefined || !/^\d{1,3}$/u.test(mask))
    return false;
  const family = isIP(addr);
  return family !== 0 && Number(mask) <= (family === 4 ? 32 : 128);
}, '需要有效的 IP/CIDR 前缀');
const cidrs = array(cidr);
const fields = (check: Check, keys: string) =>
  Object.fromEntries(keys.split(' ').map((key) => [key, check]));

const resolverSchemes = new Set([
  'udp:',
  'tcp:',
  'tls:',
  'http:',
  'https:',
  'quic:',
  'system:',
  'dhcp:',
  'rcode:',
  'ts:',
  'tailscale:',
  'et:',
  'easytier:',
]);
const rcodes = new Set([
  'success',
  'format_error',
  'server_failure',
  'name_error',
  'not_implemented',
  'refused',
]);
function parseResolver(value: unknown): URL | undefined {
  if (typeof value !== 'string' || !value || value !== value.trim()) return;
  try {
    const url = new URL(
      value === 'system'
        ? 'system://'
        : value.includes('://')
          ? value
          : `udp://${isIP(value) === 6 ? `[${value}]` : value}`,
    );
    if (
      !resolverSchemes.has(url.protocol) ||
      (url.protocol === 'rcode:' && !rcodes.has(url.hostname))
    )
      return;
    if (!['system:', 'dhcp:'].includes(url.protocol) && !url.hostname) return;
    if (
      url.port &&
      (!/^\d+$/u.test(url.port) ||
        Number(url.port) > 65535 ||
        Number(url.port) === 0)
    )
      return;
    return url;
  } catch {
    return;
  }
}
const resolver = atom(
  (value) => !!parseResolver(value),
  '无效或不受支持的 DNS 服务器地址',
);
const resolvers = array(resolver);
const defaultResolver = atom((value) => {
  const url = parseResolver(value);
  return (
    !!url &&
    (url.protocol === 'system:' ||
      (url.protocol === 'dhcp:' && url.hostname === 'system') ||
      isIP(url.hostname.replace(/^\[|\]$/gu, '')) !== 0)
  );
}, '引导 DNS 必须是 IP 地址或 system');
const resolverOrList: Check = (value, path, diagnostics) =>
  (typeof value === 'string' ? resolver : resolvers)(value, path, diagnostics);

// Kept in the target adapter: the editor and every publication use the same contract.
// Field types follow the v1.19.32 RawConfig/RawDNS/RawTun definitions.
const dnsFields = shape({
  ...fields(
    bool,
    'enable prefer-h3 ipv6 use-hosts use-system-hosts respect-rules fallback-lazy-query direct-nameserver-follow-policy',
  ),
  ...fields(
    resolvers,
    'nameserver fallback proxy-server-nameserver direct-nameserver',
  ),
  'fake-ip-filter': strs,
  'default-nameserver': array(defaultResolver),
  ...fields(
    uint,
    'ipv6-timeout listen-routing-mark fake-ip-ttl cache-max-size',
  ),
  'fallback-filter': shape({
    geoip: bool,
    'geoip-code': str,
    ipcidr: cidrs,
    domain: strs,
    geosite: strs,
  }),
  listen: str,
  'enhanced-mode': one('normal', 'redir-host', 'fake-ip'),
  'fake-ip-range': cidr,
  'fake-ip-range6': cidr,
  'fake-ip-filter-mode': one('blacklist', 'whitelist', 'rule'),
  'cache-algorithm': one('lru', 'arc'),
  'nameserver-policy': dict(resolverOrList),
  'proxy-server-nameserver-policy': dict(resolverOrList),
});
const dns: Check = (value, path, diagnostics) => {
  dnsFields(value, path, diagnostics);
  if (!object(value)) return;
  const present = (key: string) =>
    Array.isArray(value[key]) && value[key].length > 0;
  if (value.enable === true && !present('nameserver'))
    issue(
      diagnostics,
      `${path}.nameserver`,
      'DNS 已启用，至少需要一个解析服务器',
    );
  const proxyPolicy = value['proxy-server-nameserver-policy'];
  if (
    (value['respect-rules'] === true ||
      (object(proxyPolicy) && Object.keys(proxyPolicy).length > 0)) &&
    !present('proxy-server-nameserver')
  )
    issue(
      diagnostics,
      `${path}.proxy-server-nameserver`,
      '按规则解析或使用代理域名策略时不能为空',
    );
  if (
    Array.isArray(value['default-nameserver']) &&
    !present('default-nameserver')
  )
    issue(
      diagnostics,
      `${path}.default-nameserver`,
      '不能显式设置空的引导 DNS',
    );
  for (const [key, family] of [
    ['fake-ip-range', 4],
    ['fake-ip-range6', 6],
  ] as const) {
    const range = value[key];
    if (typeof range === 'string' && isIP(range.split('/')[0] ?? '') !== family)
      issue(diagnostics, `${path}.${key}`, `需要 IPv${String(family)} 前缀`);
  }
};
const tun = shape({
  ...fields(
    bool,
    'enable auto-route auto-detect-interface gso auto-redirect strict-route endpoint-independent-nat disable-icmp-forwarding',
  ),
  ...fields(
    uint,
    'mtu gso-max-size iproute2-table-index iproute2-rule-index auto-redirect-input-mark auto-redirect-output-mark auto-redirect-iproute2-fallback-rule-index udp-timeout',
  ),
  ...fields(
    strs,
    'dns-hijack route-address-set route-exclude-address-set include-interface exclude-interface include-uid-range exclude-uid-range include-package exclude-package include-mac-address exclude-mac-address',
  ),
  ...fields(
    cidrs,
    'inet6-address route-address route-exclude-address inet4-route-address inet6-route-address inet4-route-exclude-address inet6-route-exclude-address',
  ),
  ...fields(array(uint), 'include-uid exclude-uid include-android-user'),
  device: str,
  stack: one('system', 'gvisor', 'mixed'),
  'loopback-address': array(ip),
});
const ruleProviderBase = shape({
  type: one('http', 'file', 'inline'),
  behavior: one('domain', 'ipcidr', 'classical'),
  format: one('yaml', 'text', 'mrs'),
  url: str,
  path: str,
  interval: uint,
  proxy: str,
  'size-limit': uint,
  header: dict(strs),
  payload: strs,
});
const ruleProvider: Check = (value, path, diagnostics) => {
  ruleProviderBase(value, path, diagnostics);
  if (!object(value)) return;
  if (!Object.hasOwn(value, 'type') || !Object.hasOwn(value, 'behavior'))
    issue(diagnostics, path, '名单须明确配置 type 和 behavior');
  if (value.type === 'http') {
    try {
      const url = new URL(typeof value.url === 'string' ? value.url : '');
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
    } catch {
      issue(diagnostics, `${path}.url`, '需要 HTTP(S) URL');
    }
  } else if (
    value.type === 'file' &&
    !(typeof value.path === 'string' && value.path.trim())
  )
    issue(diagnostics, `${path}.path`, 'file 名单须配置路径');
  else if (value.type === 'inline' && !Array.isArray(value.payload))
    issue(diagnostics, `${path}.payload`, 'inline 名单须提供列表');
};

const settings = shape({
  ...fields(port, 'port socks-port mixed-port redir-port tproxy-port'),
  ...fields(
    bool,
    'allow-lan ipv6 inbound-tfo inbound-mptcp unified-delay tcp-concurrent geo-auto-update geodata-mode etag-support disable-keep-alive',
  ),
  ...fields(
    uint,
    'routing-mark external-controller-routing-mark geo-update-interval keep-alive-idle keep-alive-interval',
  ),
  ...fields(
    str,
    'bind-address external-controller external-controller-unix external-controller-pipe external-controller-tls external-doh-server external-ui external-ui-url external-ui-name secret interface-name global-ua geodata-loader geosite-matcher',
  ),
  ...fields(cidrs, 'skip-auth-prefixes lan-allowed-ips lan-disallowed-ips'),
  mode: atom(
    (value) =>
      typeof value === 'string' &&
      ['rule', 'global', 'direct'].includes(value.toLowerCase()),
    '只能是 rule、global、direct（不区分大小写）',
  ),
  'log-level': one('silent', 'error', 'warning', 'info', 'debug'),
  'find-process-mode': one('always', 'strict', 'off'),
  authentication: strs,
  'external-controller-cors': shape({
    'allow-origins': strs,
    'allow-private-network': bool,
  }),
  dns,
  tun,
  hosts: dict(strOrList),
  profile: shape({ 'store-selected': bool, 'store-fake-ip': bool }),
  'geox-url': shape(fields(str, 'geoip geosite mmdb asn')),
  ntp: shape({
    enable: bool,
    server: str,
    port,
    interval: uint,
    'dialer-proxy': str,
    'write-to-system': bool,
  }),
  sniffer: shape({
    ...fields(
      bool,
      'enable override-destination force-dns-mapping parse-pure-ip',
    ),
    ...fields(
      strs,
      'sniffing force-domain skip-src-address skip-dst-address skip-domain port-whitelist',
    ),
    sniff: dict(
      shape({
        ports: array((value, path, diagnostics) =>
          (typeof value === 'number' ? port : str)(value, path, diagnostics),
        ),
        'override-destination': bool,
      }),
    ),
  }),
  tls: shape({
    certificate: multiline,
    'private-key': multiline,
    'client-auth-type': str,
    'client-auth-cert': multiline,
    'ech-key': multiline,
    'custom-certifactes': array(multiline),
  }),
  'rule-providers': dict(ruleProvider),
});

/** Reject unsupported settings rather than silently shipping arbitrary YAML. */
export function validateMihomoSettings(value: unknown): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  settings(value, 'settings', diagnostics);
  return diagnostics;
}
