import { expect, it } from 'vitest';
import { subscriptionDiff } from './subscription-diff.js';
it('describes order-only changes without printing links', () => {
  expect(
    subscriptionDiff('secret-a\nsecret-b', 'secret-b\nsecret-a', 'uri'),
  ).toEqual(['节点链接顺序已调整。']);
  expect(
    subscriptionDiff(
      'proxies: [{name: A}, {name: B}]',
      'proxies: [{name: B}, {name: A}]',
      'mihomo',
    ),
  ).toContain('节点顺序已调整。');
});
it('describes node, rule and setting changes without exposing credentials', () => {
  const previous =
    'proxies: [{name: A, password: old-secret}]\nproxy-groups: [{name: Main, proxies: [A]}]\nrules: ["MATCH,Main"]\ndns: {enable: false}\n';
  const next =
    'proxies: [{name: A, password: new-secret}, {name: B, password: another-secret}]\nproxy-groups: [{name: Main, proxies: [A,B]}]\nrules: ["DOMAIN,example.com,DIRECT", "MATCH,Main"]\ndns: {enable: true}\n';
  const diff = subscriptionDiff(previous, next, 'mihomo').join('\n');
  expect(diff).toContain('节点新增：B');
  expect(diff).toContain('参数或名称变化：A');
  expect(diff).toContain('路由新增 1 条');
  expect(diff).toContain('dns');
  expect(diff).not.toContain('secret');
});
