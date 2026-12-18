export const matchers = [
  'DOMAIN',
  'DOMAIN-SUFFIX',
  'DOMAIN-KEYWORD',
  'GEOSITE',
  'IP-CIDR',
  'IP-CIDR6',
  'GEOIP',
  'PROCESS-NAME',
  'NETWORK',
  'RULE-SET',
];
const builtins = ['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'];

// Mirror parseWorkspaceRules: explicit group IDs take precedence over names.
export function policyTable(groups) {
  const targets = new Map(builtins.map((k) => [k, k]));
  for (const [id, name] of groups) targets.set(name, id);
  for (const [id] of groups) targets.set(id, id);
  const options = [
    ...groups.map(([id, name]) => [
      targets.get(name) === id && !name.includes(',') && name.trim() === name
        ? name
        : id,
      name,
    ]),
    ...builtins.filter((k) => targets.get(k) === k).map((k) => [k, k]),
  ];
  const display = new Map(groups.map(([id], i) => [id, options[i][0]]));
  return {
    targets,
    options,
    line: (r) =>
      [
        r.matcher,
        r.value,
        r.targetBuiltIn ?? display.get(r.targetGroupId) ?? r.targetGroupId,
        ...(r.noResolve ? ['no-resolve'] : []),
      ].join(','),
  };
}
function ipv4(s) {
  const bytes = s.split('.');
  return (
    bytes.length === 4 &&
    bytes.every((b) => /^(0|[1-9]\d{0,2})$/.test(b) && +b < 256)
  );
}
function condition(m, v) {
  if (m === 'NETWORK' && !/^(tcp|udp)$/i.test(v))
    return 'NETWORK 只支持 TCP 或 UDP';
  if (m === 'DOMAIN' || m === 'DOMAIN-SUFFIX') {
    if (/[:/\\?#@\s]/u.test(v)) return '请填写域名，不要带协议、端口或路径';
    let host = v;
    if (/\P{ASCII}/u.test(v))
      try {
        host = new URL('https://' + v).hostname;
      } catch {
        return '国际化域名无效';
      }
    if (
      host.length > 253 ||
      host
        .split('.')
        .some((x) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(x))
    )
      return '域名格式无效';
  }
  if (m === 'IP-CIDR' || m === 'IP-CIDR6') {
    const [host, len, other] = v.split('/'),
      v4 = m === 'IP-CIDR',
      max = v4 ? 32 : 128;
    if (other !== undefined || !len || !/^\d{1,3}$/.test(len) || +len > max)
      return '前缀长度应为 0–' + max;
    if (v4) {
      if (!ipv4(host)) return 'IPv4 地址无效';
    } else {
      if (!/^[\da-f:.]+$/i.test(host)) return 'IPv6 地址无效';
      try {
        new URL('http://[' + host + ']/');
      } catch {
        return 'IPv6 地址无效';
      }
    }
  }
}
export function lineError(fields, targets) {
  const [m, v, target, opt] = fields;
  if (m === 'MATCH') return '请在组外设置统一兜底 MATCH';
  if (!matchers.includes(m)) return '不支持此匹配类型';
  if (fields.length < 3 || fields.length > 4 || fields.some((x) => !x))
    return '应填写匹配类型、匹配值、出口，可选 no-resolve';
  if (v.length > 1024) return '匹配值不能超过 1024 个字符';
  if (/[\p{Cc}]/u.test(v)) return '匹配值含控制字符';
  if (
    opt &&
    (opt !== 'no-resolve' || !['IP-CIDR', 'IP-CIDR6', 'GEOIP'].includes(m))
  )
    return '附加选项只允许 IP 相关规则使用 no-resolve';
  if (!targets.has(target))
    return '找不到目标策略「' + target.slice(0, 70) + '」';
  return condition(m, v);
}
export function diagnose(lines, targets) {
  const issues = [],
    seen = new Map(),
    suffixes = new Map(),
    nets = new Map();
  let count = 0;
  for (const [i, raw] of lines.entries()) {
    const s = raw.trim();
    if (!s || s.startsWith('#')) continue;
    const fields = s.split(',').map((x) => x.trim()),
      [m, v, t, opt] = fields;
    const error =
      ++count > 100000 ? '每组最多 100000 条规则' : lineError(fields, targets);
    if (error) {
      issues.push({ i, severity: 'error', message: error });
      continue;
    }
    const domain = m === 'DOMAIN' || m === 'DOMAIN-SUFFIX',
      val = domain ? v.toLowerCase() : v;
    const key = [m, val, opt].join(','),
      first = seen.get(key);
    let covered = first?.i;
    if (domain) {
      let parent = val;
      while (parent) {
        if (suffixes.has(parent)) {
          covered ??= suffixes.get(parent);
          break;
        }
        const dot = parent.indexOf('.');
        if (dot < 0) break;
        parent = parent.slice(dot + 1);
      }
      if (m === 'DOMAIN-SUFFIX' && !suffixes.has(val)) suffixes.set(val, i);
    }
    if (m === 'IP-CIDR') {
      const [ip, prefix] = v.split('/'),
        num = ip.split('.').reduce((a, b) => a * 256 + Number(b), 0);
      const net = (n) =>
        n + ':' + Math.floor(num / 2 ** (32 - n)) + ':' + (opt ?? '');
      for (let n = 0; n <= Number(prefix); n++) {
        const found = nets.get(net(n));
        if (found !== undefined) {
          covered ??= found;
          break;
        }
      }
      if (covered === undefined) nets.set(net(Number(prefix)), i);
    }
    if (first === undefined) seen.set(key, { i, target: targets.get(t) });
    if (covered !== undefined)
      issues.push({
        i,
        severity: 'warning',
        message:
          first?.target === targets.get(t)
            ? '与第 ' + (covered + 1) + ' 行重复'
            : '可能被第 ' + (covered + 1) + ' 行覆盖，请核对优先级',
      });
  }
  return { issues, count };
}
