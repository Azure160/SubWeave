import { describe, expect, it } from 'vitest';
import {
  compileProject,
  type CompileProjectInput,
} from '@subweave/application';
import { parseInputDocument } from '@subweave/input';
import {
  importBaseConfiguration,
  importMaterial,
  nodeCatalog,
  parseWorkspaceRules,
} from './workspace.js';
import type { ProjectDocument } from './schema.js';

it('tracks non-identity node changes with a non-secret catalog revision', () => {
  const input = (extra: string) =>
    `proxies: [{name: same, type: ss, server: node.example.test, port: 443, cipher: aes-128-gcm, password: synthetic-only, x-custom: ${extra}}]`;
  const first = nodeCatalog(input('first'), 'fixture')[0]!;
  const next = nodeCatalog(input('next'), 'fixture')[0]!;
  expect(next.id).toBe(first.id);
  expect(next.revision).not.toBe(first.revision);
  expect(next.revision).toMatch(/^[a-f0-9]{64}$/u);
  expect(JSON.stringify(next)).not.toContain('synthetic-only');
});

export const BASE = `port: 7890
mode: rule
dns: {enable: true, nameserver: [1.1.1.1]}
proxies:
  - {name: Local, type: hysteria2, server: local.example.com, port: 443, password: local-secret}
proxy-groups:
  - {name: Main, type: select, proxies: [Auto, DIRECT, Local]}
  - {name: Auto, type: url-test, url: 'https://www.gstatic.com/generate_204', interval: 300, proxies: [Local]}
rules:
  - DOMAIN-SUFFIX,example.com,DIRECT
  - GEOIP,CN,DIRECT,no-resolve
  - MATCH,Main
`;

function compile(
  document: ProjectDocument,
  profileId = document.defaultProfile,
) {
  return compileProject({
    profileId,
    sources: document.sources.map((source) => {
      const result = parseInputDocument({
        sourceId: source.id,
        content: source.type === 'inline' ? source.content : '',
      });
      if (!result.ok) throw new Error('fixture');
      return {
        source: {
          id: source.id,
          name: source.name,
          priority: source.priority,
          ...(source.namePrefix !== undefined
            ? { namePrefix: source.namePrefix }
            : {}),
          ...(source.nodeNames ? { nodeNames: source.nodeNames } : {}),
        },
        nodes: result.value.nodes,
      };
    }),
    profiles: document.profiles as CompileProjectInput['profiles'],
    assignmentRules:
      document.assignmentRules as CompileProjectInput['assignmentRules'],
    policyGroups: document.policyGroups as CompileProjectInput['policyGroups'],
    trafficRules: document.trafficRules as CompileProjectInput['trafficRules'],
    trafficRuleGroups: document.trafficRuleGroups as NonNullable<
      CompileProjectInput['trafficRuleGroups']
    >,
  });
}

describe('template workspace', () => {
  it('redirects imported explicit memberships to the selected duplicate when source priority changes', () => {
    const imported = importMaterial(
      importBaseConfiguration(BASE).document,
      'proxies:\n- {name: Peer, type: hysteria2, server: local.example.com, port: 443, password: local-secret}',
      { name: '优先来源', profileId: 'full', groupId: 'base-group-2' },
    );
    imported.document.sources[1]!.priority = 2000;
    const result = compile(imported.document);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.renderInput.nodes).toHaveLength(1);
    expect(result.value.renderInput.nodes[0]?.sourceId).toBe(
      imported.document.sources[1]?.id,
    );
    expect(result.value.artifact.config['proxy-groups']).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Main',
          proxies: ['Auto', 'DIRECT', '优先来源 · Peer'],
        }),
      ]),
    );
  });
  it('renames nodes without changing their identities or policy references', () => {
    const document = importBaseConfiguration(BASE).document;
    const before = compile(document);
    expect(before.ok).toBe(true);
    if (!before.ok) return;
    const id = before.value.renderInput.nodes[0]!.id;
    document.sources[0]!.nodeNames = { [id]: '我的自定义名称' };
    const after = compile(document);
    expect(after.ok).toBe(true);
    if (!after.ok) return;
    expect(after.value.renderInput.nodes[0]?.id).toBe(id);
    expect(after.value.renderInput.nodes[0]?.displayName).toBe(
      '我的自定义名称',
    );
    expect(after.value.artifact.content).toContain('我的自定义名称');
  });
  it('rejects unfiltered providers in selected-node versions', () => {
    const document = importBaseConfiguration(BASE).document;
    document.profiles[0]!.nodeSelection = { nodeIds: [] };
    document.profiles[0]!.settings!['proxy-providers'] = {
      remote: { type: 'http', url: 'https://example.com/nodes' },
    };
    const result = compile(document);
    expect(result.ok).toBe(false);
    expect(
      result.diagnostics.some(
        (d) => d.code === 'COMPILATION_NODE_SELECTION_PROVIDER_UNSAFE',
      ),
    ).toBe(true);
  });
  it('accepts classical YAML condition lists only with an explicit local target', () => {
    const document = importBaseConfiguration(BASE).document;
    expect(
      parseWorkspaceRules(
        'payload: ["DOMAIN,example.org", "IP-CIDR,1.1.1.0/24,no-resolve"]',
        document,
        { id: 'list', target: 'DIRECT' },
      ),
    ).toHaveLength(2);
    expect(() =>
      parseWorkspaceRules('DOMAIN,example.org,DIRECT,extra', document, {
        id: 'list',
        target: 'DIRECT',
      }),
    ).toThrow();
  });
  it('extracts rules-only material without creating a node source or enabling rules implicitly', () => {
    const base = importBaseConfiguration(BASE).document;
    const imported = importMaterial(
      base,
      'rules: ["DOMAIN,example.org,DIRECT", "MATCH,DIRECT"]',
      { name: '规则模板', profileId: 'full', groupId: 'base-group-1' },
    );
    expect(imported.document.sources).toHaveLength(base.sources.length);
    expect(imported.document.materials.at(-1)?.sourceId).toBeUndefined();
    expect(imported.document.trafficRuleGroups).toHaveLength(2);
    expect(imported.document.profiles[0]?.trafficRuleGroupIds?.values).toEqual([
      'base-rules',
    ]);
    const result = compile(imported.document);
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.artifact.content).not.toContain('example.org');
  });
  it('retains unresolved rules-only templates for explicit local mapping', () => {
    const imported = importMaterial(
      importBaseConfiguration(BASE).document,
      'rules: ["DOMAIN,example.org,Foreign"]',
      { name: '待映射', profileId: 'full', groupId: 'base-group-1' },
    );
    expect(imported.document.materials.at(-1)?.ruleTemplate).toContain(
      'Foreign',
    );
    expect(imported.document.materials.at(-1)?.sourceId).toBeUndefined();
  });
  it('imports a whole base without changing routing, settings or default group member order', () => {
    const result = compile(importBaseConfiguration(BASE).document);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.artifact.config.rules).toEqual([
      'DOMAIN-SUFFIX,example.com,DIRECT',
      'GEOIP,CN,DIRECT,no-resolve',
      'MATCH,Main',
    ]);
    expect(result.value.artifact.config.dns).toEqual({
      enable: true,
      nameserver: ['1.1.1.1'],
    });
    expect(result.value.artifact.config['proxy-groups']).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Main',
          proxies: ['Auto', 'DIRECT', 'Local'],
        }),
      ]),
    );
  });
  it('adds a namespaced AnyTLS node but never imports remote settings or routes implicitly', () => {
    const base = importBaseConfiguration(BASE).document;
    const imported = importMaterial(
      base,
      `proxies:\n- {name: Local, type: anytls, server: remote.example.com, port: 443, password: remote-secret, client-fingerprint: chrome}\nrules: [MATCH,REJECT]\ndns: {enable: false}`,
      { name: '朋友', profileId: 'full', groupId: 'base-group-2' },
    );
    const result = compile(imported.document);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.artifact.config.rules).toEqual([
      'DOMAIN-SUFFIX,example.com,DIRECT',
      'GEOIP,CN,DIRECT,no-resolve',
      'MATCH,Main',
    ]);
    expect(
      result.value.renderInput.nodes.map((node) => node.displayName),
    ).toContain('朋友 · Local');
    expect(result.value.artifact.config.proxies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'anytls',
          password: 'remote-secret',
          'client-fingerprint': 'chrome',
        }),
      ]),
    );
  });
  it('shares only explicit nodes while keeping independent version routes and fail-closed empty groups', () => {
    const imported = importMaterial(
      importBaseConfiguration(BASE).document,
      'ss://YWVzLTI1Ni1nY206c2VjcmV0@remote.example.com:443#Remote',
      { name: '朋友', profileId: 'full', groupId: 'base-group-2' },
    );
    const remote = imported.catalog[0]!;
    imported.document.profiles.push({
      id: 'share',
      name: '分享',
      publicationId: 'share',
      extends: ['full'],
      nodeSelection: { nodeIds: [remote.id] },
    });
    const full = compile(imported.document),
      share = compile(imported.document, 'share');
    expect(full.ok && share.ok).toBe(true);
    if (!full.ok || !share.ok) return;
    expect(full.value.renderInput.nodes).toHaveLength(2);
    expect(share.value.renderInput.nodes.map((node) => node.id)).toEqual([
      remote.id,
    ]);
    expect(share.value.artifact.content).not.toContain('local-secret');
  });
  it('puts custom groups before base rules, keeps templates after the base, and keeps MATCH last', () => {
    const document = importBaseConfiguration(BASE).document;
    document.trafficRuleGroups.push({
      id: 'custom',
      name: '自定义',
      origin: 'custom',
      enabled: true,
      rules: [
        {
          id: 'override',
          matcher: 'DOMAIN-SUFFIX',
          value: 'example.com',
          targetBuiltIn: 'REJECT',
        },
      ],
      sourceIds: [],
    });
    document.profiles[0]!.trafficRuleGroupIds!.values.push('custom');
    const result = compile(document);
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.artifact.config.rules).toEqual([
        'DOMAIN-SUFFIX,example.com,REJECT',
        'DOMAIN-SUFFIX,example.com,DIRECT',
        'GEOIP,CN,DIRECT,no-resolve',
        'MATCH,Main',
      ]);
  });
  it('maps template targets locally and rejects unresolved or unsupported routing instead of silently changing it', () => {
    const project = importBaseConfiguration(BASE).document;
    expect(() =>
      parseWorkspaceRules('DOMAIN,example.com,Foreign', project, {
        id: 'rules',
      }),
    ).toThrow('目标策略');
    expect(
      parseWorkspaceRules(
        'rules: ["DOMAIN,example.com,Foreign", "MATCH,Foreign"]',
        project,
        { id: 'rules', target: 'DIRECT' },
      ),
    ).toHaveLength(1);
    expect(() =>
      importBaseConfiguration(
        BASE.replace('interval: 300', 'interval: 300, use: [provider]'),
      ),
    ).toThrow('尚未映射');
    expect(() =>
      importBaseConfiguration(
        BASE.replace('port: 7890', 'port: 7890\nport: 7891'),
      ),
    ).toThrow();
  });
});
