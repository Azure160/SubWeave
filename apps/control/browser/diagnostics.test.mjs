import { describe, expect, it } from 'vitest';
import { diagnose, policyTable } from './diagnostics.mjs';

describe('rule editor diagnostics', () => {
  const { targets } = policyTable([['p1', '默认']]);
  it('reports all errors on physical lines including comments and blanks', () => {
    const result = diagnose(
      [
        '# note',
        '',
        'IP-CIDR,10.0.0.1/33,DIRECT',
        'DOMAIN,ok.example,默认',
        'DOMAIN,next.example,missing',
        'MATCH,REJECT',
        'NETWORK,quic,p1',
        'DOMAIN,https://invalid.example,p1',
        'DOMAIN,example.com,DIRECT,no-resolve',
        'UNSUPPORTED,foo,p1',
        'IP-CIDR6,2001:db8::/129,DIRECT',
      ],
      targets,
    );
    expect(result.issues.map((x) => x.i)).toEqual([2, 4, 5, 6, 7, 8, 9, 10]);
    expect(result.issues.every((x) => x.severity === 'error')).toBe(true);
  });
  it('checks the project schema length bound before saving', () => {
    const lines = [1024, 1025].map(
      (n) => 'DOMAIN-KEYWORD,' + 'x'.repeat(n) + ',DIRECT',
    );
    expect(diagnose(lines, targets).issues).toEqual([
      { i: 1, severity: 'error', message: '匹配值不能超过 1024 个字符' },
    ]);
  });
  it('accepts IDs, aliases, internationalized domains and supported IP options', () => {
    expect(
      diagnose(
        [
          'DOMAIN,测试.example,p1',
          'NETWORK,udp,默认',
          'IP-CIDR6,2001:db8::/32,DIRECT,no-resolve',
          'IP-CIDR,192.0.2.0/24,DIRECT',
          'GEOIP,CN,REJECT-DROP,no-resolve',
        ],
        targets,
      ).issues,
    ).toEqual([]);
  });
  it('warns on duplicates and earlier covering conditions, not lookalike suffixes or disjoint networks', () => {
    const issues = diagnose(
      [
        'DOMAIN-SUFFIX,example.com,p1',
        'DOMAIN,sub.example.com,DIRECT',
        'DOMAIN-SUFFIX,EXAMPLE.COM,默认',
        'DOMAIN,notexample.com,DIRECT',
        'IP-CIDR,10.0.0.0/8,DIRECT',
        'IP-CIDR,10.1.0.0/16,p1',
        'IP-CIDR,11.1.0.0/16,DIRECT',
      ],
      targets,
    ).issues;
    expect(issues.map((x) => x.i)).toEqual([1, 2, 5]);
    expect(issues.every((x) => x.severity === 'warning')).toBe(true);
    expect(issues[1].message).toContain('重复');
  });
  it('retains unambiguous IDs if a label collides or contains delimiters', () => {
    const p = policyTable([
      ['one', 'A,B'],
      ['two', 'one'],
    ]);
    expect(
      p.line({ matcher: 'DOMAIN', value: 'a.test', targetGroupId: 'one' }),
    ).toBe('DOMAIN,a.test,one');
    expect(
      p.line({ matcher: 'DOMAIN', value: 'b.test', targetGroupId: 'two' }),
    ).toBe('DOMAIN,b.test,two');
  });
});

describe('ordered coverage', () => {
  const { targets } = policyTable([['p1', '默认']]);
  const flagged = (lines) => diagnose(lines, targets).issues.map((x) => x.i);
  it('recognizes IPv6 networks, compressed spellings and separate resolver modes', () => {
    expect(
      flagged([
        'IP-CIDR6,2001:db8::/32,p1',
        'IP-CIDR6,2001:0DB8:1::/48,REJECT',
        'IP-CIDR6,2001:db9::/48,p1',
        'IP-CIDR6,2001:db8::/33,p1,no-resolve',
        'IP-CIDR6,2001:db8:ffff::/32,p1',
      ]),
    ).toEqual([1, 4]);
  });
  it('compares keywords with exact domains, suffixes and longer keywords', () => {
    expect(
      flagged([
        'DOMAIN-KEYWORD,AdS,p1',
        'DOMAIN,ads.example,DIRECT',
        'DOMAIN-SUFFIX,cdn.ads.net,DIRECT',
        'DOMAIN-KEYWORD,noads,REJECT',
        'DOMAIN-SUFFIX,example,DIRECT',
      ]),
    ).toEqual([1, 2, 3]);
  });
  it('keeps earlier exceptions and PASS, detects transport exhaustion', () => {
    expect(
      flagged([
        'DOMAIN,abc.test,REJECT',
        'DOMAIN-SUFFIX,test,p1',
        'DOMAIN,abc.com,PASS',
        'DOMAIN,abc.com,DIRECT',
        'NETWORK,tcp,p1',
        'NETWORK,UDP,REJECT',
        'DOMAIN,x.net,p1',
      ]),
    ).toEqual([6]);
  });
});
