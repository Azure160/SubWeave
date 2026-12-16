import { describe, expect, it } from 'vitest';

import { parseRuleSource } from './parse.js';

describe('parseRuleSource', () => {
  it('normalizes, deduplicates, and locally binds domain-list targets', () => {
    const result = parseRuleSource({
      sourceId: 'ads',
      content: '# comment\n+.Example.COM\nexample.com\n例子.测试\n',
      format: 'domain-suffix',
      target: { targetBuiltIn: 'REJECT' },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(2);
    expect(result.value[0]).toMatchObject({
      matcher: 'DOMAIN-SUFFIX',
      value: 'example.com',
      targetBuiltIn: 'REJECT',
    });
  });

  it('validates IPv4 and IPv6 prefixes and defaults them to no-resolve', () => {
    const result = parseRuleSource({
      sourceId: 'networks',
      content: '1.1.1.0/24\n2606:4700::/32\n',
      format: 'cidr',
      target: { targetGroupId: 'proxy' },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map(({ matcher }) => matcher)).toEqual([
      'IP-CIDR',
      'IP-CIDR6',
    ]);
    expect(result.value.every(({ noResolve }) => noResolve)).toBe(true);
  });

  it('ignores upstream policy targets in classical lists', () => {
    const result = parseRuleSource({
      sourceId: 'external',
      content: 'DOMAIN-SUFFIX,example.com,UPSTREAM-POLICY\n',
      format: 'mihomo-classical',
      target: { targetGroupId: 'my-policy' },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]?.targetGroupId).toBe('my-policy');
  });

  it('fails closed on malformed entries instead of silently skipping them', () => {
    const result = parseRuleSource({
      sourceId: 'bad',
      content: '10.0.0.0/99\n',
      format: 'cidr',
      target: { targetBuiltIn: 'DIRECT' },
    });
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('RULE_SOURCE_ENTRY_INVALID');
  });
});
