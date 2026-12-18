import { describe, expect, it } from 'vitest';
import {
  createCommonConfiguration,
  importBaseConfiguration,
  resolveCompositionProfile,
} from '@subweave/project';
import { auditOrder } from './route-audit.js';

function fixture() {
  const doc = createCommonConfiguration(
    importBaseConfiguration(`proxies:
  - { name: one, type: ss, server: one.example.com, port: 443, cipher: aes-128-gcm, password: fixture }
proxy-groups:
  - { name: Main, type: select, proxies: [one] }
rules:
  - DOMAIN-SUFFIX,example.org,Main
  - MATCH,Main
`).document,
  );
  const id = doc.commonProfileId!;
  const r = resolveCompositionProfile(doc, id);
  const plan = doc.routingPlans.find((p) => p.id === r.routingPlanId)!;
  const group = doc.trafficRuleGroups.find((g) => g.id === plan.groupIds[0])!;
  const second = {
    ...group,
    id: 'second',
    name: '第二组',
    rules: [
      {
        id: 'specific',
        matcher: 'DOMAIN' as const,
        value: 'x.example.org',
        targetBuiltIn: 'DIRECT' as const,
      },
    ],
  };
  doc.trafficRuleGroups.push(second);
  plan.groupIds.push(second.id);
  return { doc, id, plan, group, second };
}
describe('route audit', () => {
  it('uses effective order, preserves intended exceptions and skips disabled groups', () => {
    const { doc, id, plan, group } = fixture();
    const report = auditOrder(doc, id, []);
    expect(report.findings[0]).toMatchObject({
      severity: 'warning',
      place: { name: '第二组', line: 1 },
    });
    expect(report.findings[0]?.message).toContain(group.name);
    plan.groupIds.reverse();
    expect(auditOrder(doc, id, []).warnings).toBe(0);
    plan.groupIds.reverse();
    group.enabled = false;
    expect(auditOrder(doc, id, []).warnings).toBe(0);
  });
  it('includes cached online rules in their group but distinguishes missing snapshots', () => {
    const { doc, id, group } = fixture();
    const rules = group.rules;
    group.rules = [];
    group.sourceIds = ['cached'];
    expect(auditOrder(doc, id, []).notes.join('')).toContain(
      '缺少本地规则快照',
    );
    expect(auditOrder(doc, id, [{ id: 'cached', rules }]).warnings).toBe(1);
  });
  it('checks nested policies, missing targets and fallback-only groups', () => {
    const { doc, id, second } = fixture();
    const policy = doc.policyGroups[0]!;
    const nested = [
      { ...policy, groupIds: ['child'], nodeIds: [] },
      {
        ...policy,
        id: 'child',
        name: 'Empty',
        nodeIds: [],
        emptyFallback: 'REJECT' as const,
      },
    ];
    const report = auditOrder(doc, id, [], nested);
    expect(
      report.findings.some(
        (f) => f.message.includes('Empty') && f.message.includes('REJECT'),
      ),
    ).toBe(true);
    expect(
      auditOrder(doc, id, [], [{ ...policy, groupIds: [policy.id] }]).errors,
    ).toBeGreaterThan(0);
    second.rules = [];
    expect(auditOrder(doc, id, [], []).errors).toBeGreaterThan(0);
  });
  it('reports the client-side coverage boundary without returning the URL', () => {
    const { doc, id, second } = fixture();
    doc.trafficRuleGroups[1] = {
      ...second,
      rules: [],
      clientProvider: {
        url: 'https://example.com/private-path',
        behavior: 'domain',
        format: 'yaml',
        interval: 3600,
        confirmPublicUrl: true,
        targetBuiltIn: 'DIRECT',
      },
    };
    const report = auditOrder(doc, id, []);
    expect(report.notes.join('')).toContain('客户端同步');
    expect(JSON.stringify(report)).not.toContain('private-path');
  });
});
