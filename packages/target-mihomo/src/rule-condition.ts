import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';
import type { MihomoTrafficRule } from './model.js';

export function ruleConditionError(rule: {
  matcher: MihomoTrafficRule['matcher'];
  value?: string | undefined;
  noResolve?: boolean | undefined;
}): string | undefined {
  if (
    rule.noResolve &&
    !['IP-CIDR', 'IP-CIDR6', 'GEOIP'].includes(rule.matcher)
  )
    return '只有 IP-CIDR、IP-CIDR6、GEOIP 可使用 no-resolve';
  const value = rule.value;
  if (rule.matcher === 'MATCH')
    return value === undefined ? undefined : 'MATCH 不接受匹配值';
  if (!value?.trim() || /[,\p{Cc}]/u.test(value))
    return '规则匹配值为空或包含非法分隔符';
  if (rule.matcher === 'NETWORK' && !/^(tcp|udp)$/iu.test(value))
    return 'NETWORK 只能匹配 TCP 或 UDP';
  if (rule.matcher === 'IP-CIDR' || rule.matcher === 'IP-CIDR6') {
    const [address, prefix, extra] = value.split('/');
    const ip = rule.matcher === 'IP-CIDR' ? 4 : 6;
    if (
      !address ||
      !prefix ||
      extra !== undefined ||
      isIP(address) !== ip ||
      !/^\d{1,3}$/u.test(prefix) ||
      Number(prefix) > (ip === 4 ? 32 : 128)
    )
      return 'CIDR 地址、地址族或前缀长度无效';
  }
  if (rule.matcher === 'DOMAIN' || rule.matcher === 'DOMAIN-SUFFIX') {
    if (/[:/\\?#@\s]/u.test(value)) return '域名格式无效';
    const name = domainToASCII(value);
    if (
      !name ||
      name.length > 253 ||
      name
        .split('.')
        .some(
          (label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/iu.test(label),
        )
    )
      return '域名格式无效';
  }
  return undefined;
}
