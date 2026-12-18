import { describe, expect, it } from 'vitest';
import { extractRules, mappedText } from './rule-import.mjs';
describe('local YAML import', () => {
  it('reads only rule strings, preserves options and separates final MATCH', () => {
    const result = extractRules(
      'proxies: [private]\nrules: ["IP-CIDR,10.0.0.0/8,DIRECT,no-resolve","MATCH,DIRECT"]',
    );
    expect(result.skipped).toBe(1);
    expect(mappedText(result.rows, 'Main')).toBe(
      'IP-CIDR,10.0.0.0/8,Main,no-resolve',
    );
  });
  it('supports lists, comments, payload and two-field rules', () => {
    expect(extractRules('- DOMAIN,one.example,DIRECT # comment').rows).toEqual([
      'DOMAIN,one.example,DIRECT',
    ]);
    expect(
      mappedText(
        extractRules(
          'payload:\n - DOMAIN,one.example\n - IP-CIDR,10.0.0.0/8,no-resolve',
        ).rows,
        'REJECT',
      ),
    ).toBe('DOMAIN,one.example,REJECT\nIP-CIDR,10.0.0.0/8,REJECT,no-resolve');
    expect(extractRules('# a\nDOMAIN,a.test,DIRECT').rows.length).toBe(1);
  });
  it('rejects mixed and empty documents without importing credentials', () => {
    for (const text of [
      'rules: [1,2]',
      'proxies: [{password: secret}]',
      'rules: ["MATCH,DIRECT"]',
      'rules: [bad',
      'payload: []',
    ])
      expect(() => extractRules(text)).toThrow();
  });
});
