import { describe, expect, it } from 'vitest';
import {
  createCommonConfiguration,
  importBaseConfiguration,
  resolveCompositionProfile,
  type ProjectDocument,
} from '@subweave/project';
import { editComposition } from './composition-edit.js';
import { prepareCompositionImport } from './composition-import.js';

const base = `mixed-port: 7890
proxies: [{name: old, type: ss, server: old.example.com, port: 443, cipher: aes-128-gcm, password: fake-old}]
proxy-groups: [{name: Main, type: select, proxies: [old]}]
rules: ["DOMAIN,old.example,Main", "MATCH,Main"]
dns: {enable: true, nameserver: [1.1.1.1]}
`;
const incoming = `proxies: [{name: new, type: ss, server: new.example.com, port: 443, cipher: aes-128-gcm, password: fake-new}]
proxy-groups: [{name: Remote, type: select, proxies: [new]}]
rules: ["DOMAIN,new.example,Remote", "MATCH,Remote"]
dns: {enable: true, nameserver: [9.9.9.9]}
`;
const current = () =>
  createCommonConfiguration(importBaseConfiguration(base).document);
async function previewApply(
  document: ProjectDocument,
  options: Record<string, unknown>,
) {
  const preview = await editComposition(document, {
    action: 'preview-import',
    name: '新增',
    kind: 'nodes',
    ...options,
  });
  if (!('importPreview' in preview)) throw new Error('preview missing');
  const result = await editComposition(document, {
    action: 'apply-import',
    name: '新增',
    kind: 'nodes',
    ...options,
    digest: preview.importPreview.digest,
  });
  if (!('document' in result)) throw new Error('draft missing');
  return { result, preview: preview.importPreview };
}
describe('selected-content import', () => {
  it.each(['nodes', 'selected', 'base'])(
    'retains URL conflict handling when importing %s',
    async (kind) => {
      const document = current();
      const full = () => ({ message: '' });
      // The real import callback performs ID remapping; use editComposition below
      // to verify both the selected-groups and complete-template paths.
      const payload = {
        action: 'preview-import',
        kind,
        name: '远程',
        url: 'https://example.com/sub',
        conflictPolicy: 'ip-port',
        nodes: true,
        policies: kind === 'selected',
      };
      const preview = await editComposition(document, payload, () =>
        Promise.resolve(incoming),
      );
      if (!('importPreview' in preview)) throw new Error('preview');
      await expect(
        editComposition(
          document,
          {
            ...payload,
            action: 'apply-import',
            conflictPolicy: 'ip',
            digest: preview.importPreview.digest,
          },
          () => Promise.resolve(incoming),
        ),
      ).rejects.toThrow('重新预览');
      const result = await editComposition(
        document,
        {
          ...payload,
          action: 'apply-import',
          confirmReplace: true,
          digest: preview.importPreview.digest,
        },
        () => Promise.resolve(incoming),
      );
      if (!('document' in result)) throw new Error('document');
      expect(result.document.sources.at(-1)).toMatchObject({
        type: 'url',
        conflictPolicy: 'ip-port',
        url: payload.url,
      });
      await expect(
        prepareCompositionImport(
          document,
          { ...payload, conflictPolicy: 'invalid' },
          () => Promise.resolve(incoming),
          full,
        ),
      ).rejects.toThrow('冲突处理');
    },
  );
  it('retains the separate 2 MiB untrusted template limit', async () => {
    await expect(
      editComposition(current(), {
        action: 'preview-import',
        template: '#'.repeat(2 * 1024 * 1024 + 1),
      }),
    ).rejects.toThrow('2 MiB');
  });
  it('rejects client-side rule providers while allowing nodes-only extraction', async () => {
    const template =
      incoming +
      '\nrule-providers: {remote: {type: http, behavior: domain, url: "https://example.com/rules"}}\n';
    await expect(
      editComposition(current(), {
        action: 'preview-import',
        name: 'remote',
        kind: 'base',
        template,
      }),
    ).rejects.toThrow('rule-providers');
    const { result } = await previewApply(current(), { template, nodes: true });
    expect(
      resolveCompositionProfile(
        result.document,
        result.document.commonProfileId!,
      ).settings,
    ).not.toHaveProperty('rule-providers');
  });
  it('previews without writing and refuses changed content or selection', async () => {
    const document = current(),
      before = structuredClone(document),
      options = {
        name: '新增',
        kind: 'nodes',
        template: incoming,
        nodes: true,
      };
    const preview = await editComposition(document, {
      ...options,
      action: 'preview-import',
    });
    expect(document).toEqual(before);
    if (!('importPreview' in preview)) throw new Error('preview');
    await expect(
      editComposition(document, {
        ...options,
        action: 'apply-import',
        template: incoming + '\n# changed',
        digest: preview.importPreview.digest,
      }),
    ).rejects.toThrow('重新预览');
    await expect(
      editComposition(document, {
        ...options,
        action: 'apply-import',
        rules: true,
        digest: preview.importPreview.digest,
      }),
    ).rejects.toThrow('重新预览');
  });
  it('imports only nodes even when unused rules and settings are unsupported', async () => {
    const document = current(),
      before = resolveCompositionProfile(document, document.commonProfileId!);
    const { result, preview } = await previewApply(document, {
      template: incoming.replace('9.9.9.9', 'bad://value'),
      nodes: true,
    });
    expect(preview.nodes).toBe(1);
    expect(preview.groups).toBe(0);
    expect(preview.rules).toBe(0);
    const after = resolveCompositionProfile(
      result.document,
      result.document.commonProfileId!,
    );
    expect(after.trafficRuleGroupIds).toEqual(before.trafficRuleGroupIds);
    expect(after.settings).toEqual(before.settings);
    expect(result.document.trafficRuleGroups).toHaveLength(
      document.trafficRuleGroups.length,
    );
  });
  it('adds mapped rules before the original local fallback without adopting remote MATCH', async () => {
    const document = current(),
      before = resolveCompositionProfile(document, document.commonProfileId!);
    const { result, preview } = await previewApply(document, {
      template: incoming,
      nodes: false,
      rules: true,
      ruleTarget: 'DIRECT',
    });
    const after = resolveCompositionProfile(
      result.document,
      result.document.commonProfileId!,
    );
    expect(after.sourceIds).toEqual(before.sourceIds);
    expect(after.trafficRuleIds).toEqual(before.trafficRuleIds);
    expect(preview.ignoredFinal).toBe(1);
    expect(preview.rules).toBe(1);
    expect(
      result.document.trafficRuleGroups.at(-1)?.rules[0]?.targetBuiltIn,
    ).toBe('DIRECT');
  });
  it('imports groups with required nodes and remaps their rule targets into a prefixed namespace', async () => {
    const { result } = await previewApply(current(), {
      template: incoming,
      nodes: true,
      policies: true,
      rules: true,
      prefix: '外部 · ',
    });
    const group = result.document.policyGroups.find(
      (item) => item.name === '外部 · Remote',
    );
    expect(group).toBeTruthy();
    expect(
      result.document.trafficRuleGroups.at(-1)?.rules[0]?.targetGroupId,
    ).toBe(group?.id);
    const shared = resolveCompositionProfile(
      result.document,
      result.document.commonProfileId!,
    );
    expect(shared.policyGroupIds).toHaveLength(2);
    expect(shared.settings['mixed-port']).toBe(7890);
    expect(shared.settings.dns).toEqual({
      enable: true,
      nameserver: ['1.1.1.1'],
    });
  });
  it('overrides only explicitly selected settings fields', async () => {
    const { result } = await previewApply(current(), {
      template: incoming,
      nodes: false,
      settingKeys: ['dns'],
    });
    const shared = resolveCompositionProfile(
      result.document,
      result.document.commonProfileId!,
    );
    expect(shared.settings.dns).toEqual({
      enable: true,
      nameserver: ['9.9.9.9'],
    });
    expect(shared.settings['mixed-port']).toBe(7890);
    expect(result.document.sources).toHaveLength(1);
  });
});
