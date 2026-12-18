import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  addOutputSubscription,
  createCommonConfiguration,
  importBaseConfiguration,
  nodeCatalog,
  profilePublicationId,
  resolveCompositionProfile,
  type ProjectDocument,
} from '@subweave/project';
import { editComposition } from './composition-edit.js';

const template = `proxies:
  - { name: one, type: ss, server: one.example.com, port: 443, cipher: aes-128-gcm, password: fake-one }
  - { name: two, type: ss, server: two.example.com, port: 443, cipher: aes-128-gcm, password: fake-two }
proxy-groups:
  - { name: 选择, type: select, proxies: [one, two] }
rules:
  - DOMAIN-SUFFIX,example.com,选择
  - MATCH,选择
dns: { enable: true, nameserver: [1.1.1.1] }
`;
const initial = () => importBaseConfiguration(template).document;
const common = () => createCommonConfiguration(initial());
async function edit(
  document: ProjectDocument,
  options: Record<string, unknown>,
) {
  const result = await editComposition(document, options);
  if (!('document' in result)) throw new Error('expected saved draft');
  return result;
}

describe('common configuration and output subscriptions', () => {
  it('inherits a public list and detaches its settings in an independent routing plan', async () => {
    const options = {
      action: 'save-online-rules',
      mode: 'client',
      name: 'Domains',
      url: 'https://rules.example.org/domains.txt',
      format: 'text',
      behavior: 'domain',
      target: 'DIRECT',
      confirmPublicUrl: true,
    };
    const original = (await edit(common(), options)).document;
    const originalId = original.trafficRuleGroups.find(
      (g) => g.clientProvider,
    )!.id;
    const shared = (
      await edit(original, { ...options, id: originalId, name: 'Renamed' })
    ).document;
    expect(
      shared.trafficRuleGroups.filter((g) => g.clientProvider),
    ).toMatchObject([{ id: originalId, name: 'Renamed' }]);
    const group = shared.trafficRuleGroups.find((g) => g.clientProvider)!;
    expect(
      resolveCompositionProfile(shared, 'full').trafficRuleGroupIds,
    ).toContain(group.id);
    const scope = { scope: 'subscription', profileId: 'full' };
    const local = (
      await edit(shared, { ...scope, action: 'customize-routing' })
    ).document;
    const copy = local.trafficRuleGroups.find(
      (g) => g.clientProvider && g.id !== group.id,
    )!;
    const updated = (
      await edit(local, { ...scope, ...options, id: copy.id, target: 'REJECT' })
    ).document;
    expect(
      updated.trafficRuleGroups.find((g) => g.id === group.id)?.clientProvider
        ?.targetBuiltIn,
    ).toBe('DIRECT');
    expect(
      updated.trafficRuleGroups.find((g) => g.id === copy.id)?.clientProvider
        ?.targetBuiltIn,
    ).toBe('REJECT');
    const ids = resolveCompositionProfile(
      updated,
      'full',
    ).trafficRuleGroupIds.filter((id) => id !== copy.id);
    const disabled = await edit(updated, {
      ...scope,
      action: 'select-rule-groups',
      ids,
    });
    const removed = await edit(disabled.document, {
      ...scope,
      action: 'delete-rule-group',
      id: copy.id,
    });
    expect(
      removed.document.trafficRuleGroups.filter((g) => g.clientProvider),
    ).toEqual([group]);
  });
  it('atomically saves ordered aliases and retains omitted values', async () => {
    const doc = common();
    const profile = doc.profiles.find((p) => !p.common)!;
    const ids = nodeCatalog(template, 'base-nodes')
      .map((n) => n.id)
      .reverse();
    const args = {
      action: 'save-subscription-nodes',
      scope: 'subscription',
      profileId: profile.id,
    };
    const names = ids.map((nodeId, i) => ({
      nodeId,
      name: ' alias' + String(i) + ' ',
    }));
    const original = JSON.stringify(doc);
    for (const invalid of [
      { names: [...names, names[0]] },
      { names: [...names, { nodeId: 'bad', name: '' }] },
      { names, nodeOrder: [...ids, ids[0]] },
    ]) {
      await expect(
        edit(doc, { ...args, nodeOrder: ids, ...invalid }),
      ).rejects.toThrow();
      expect(JSON.stringify(doc)).toBe(original);
    }
    const saved = await edit(doc, { ...args, names, nodeOrder: ids });
    const next = await edit(saved.document, {
      ...args,
      names: [{ nodeId: ids[0], name: '' }],
    });
    expect(
      next.document.profiles.find((p) => p.id === profile.id),
    ).toMatchObject({
      nodeOrder: ids,
      nodeNameOverrides: { [ids[1]!]: 'alias1' },
    });
    expect(
      next.document.profiles.find((p) => p.id === profile.id)
        ?.nodeNameOverrides?.[ids[0]!],
    ).toBeUndefined();
    expect(
      next.document.profiles.find((p) => p.common)?.nodeNameOverrides,
    ).toBeUndefined();
  });
  it('stores and restores a subscription-only name using stable identity and copies overrides independently', async () => {
    let document = common();
    const sourceBefore = JSON.stringify(document.sources);
    const profile = document.profiles.find((item) => !item.common)!;
    const nodeId = nodeCatalog(template, 'base-nodes')[0]!.id;
    document = (
      await edit(document, {
        action: 'save-subscription-node-name',
        scope: 'subscription',
        profileId: profile.id,
        nodeId,
        name: '  香港主用  ',
      })
    ).document;
    expect(
      document.profiles.find((item) => item.id === profile.id)!
        .nodeNameOverrides,
    ).toEqual({ [nodeId]: '香港主用' });
    expect(JSON.stringify(document.sources)).toBe(sourceBefore);
    const copy = addOutputSubscription(document, {
      name: 'copy',
      copyFrom: profile.id,
      sourceIds: ['base-nodes'],
      nodeIds: [nodeId],
    });
    expect(copy.nodeNameOverrides).toEqual({ [nodeId]: '香港主用' });
    document = (
      await edit(document, {
        action: 'save-subscription-node-name',
        scope: 'subscription',
        profileId: copy.id,
        nodeId,
        name: '另一名称',
      })
    ).document;
    expect(
      document.profiles.find((item) => item.id === profile.id)!
        .nodeNameOverrides?.[nodeId],
    ).toBe('香港主用');
    const renamedInput = template.replace(
      'name: one,',
      'name: upstream-new-name,',
    );
    expect(nodeCatalog(renamedInput, 'base-nodes')[0]!.id).toBe(nodeId);
    document = (
      await edit(document, {
        action: 'save-subscription-node-name',
        scope: 'subscription',
        profileId: profile.id,
        nodeId,
        name: '',
      })
    ).document;
    expect(
      document.profiles.find((item) => item.id === profile.id)!
        .nodeNameOverrides,
    ).toBeUndefined();
    await expect(
      edit(document, {
        action: 'save-subscription-node-name',
        nodeId,
        name: 'global',
      }),
    ).rejects.toThrow('订阅详情');
    await expect(
      edit(document, {
        action: 'save-subscription-node-name',
        scope: 'subscription',
        profileId: copy.id,
        nodeId,
        name: 'x'.repeat(257),
      }),
    ).rejects.toThrow('256');
  });
  it('explicitly detaches a source from all drafts without widening a fixed subset or removing routing', async () => {
    let document = common();
    document.sources.push({
      id: 'personal',
      name: '默认分组',
      type: 'inline',
      managed: 'personal',
      priority: 110,
      content: 'proxies: []',
    });
    const ids = nodeCatalog(template, 'base-nodes').map((node) => node.id);
    const output = addOutputSubscription(document, {
      name: '固定子集',
      sourceIds: ['base-nodes'],
      nodeIds: ids,
    });
    document = (
      await edit(document, {
        action: 'add-personal-nodes',
        proxy: {
          name: 'other',
          type: 'ss',
          server: 'other.example.com',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'fixture',
        },
      })
    ).document;
    const otherSource = document.sources.find(
      (source) => source.type === 'inline' && source.managed === 'personal',
    )!;
    if (otherSource.type !== 'inline')
      throw new Error('missing fixture source');
    const otherId = nodeCatalog(otherSource.content, otherSource.id)[0]!.id;
    document.policyGroups[0]!.nodeIds!.push(otherId);
    // Display metadata is not proof of node provenance and must not detach an unrelated node.
    document.sources.find((source) => source.id === 'base-nodes')!.nodeNames = {
      [otherId]: 'misplaced alias',
    };
    const rules = JSON.stringify([
      document.trafficRules,
      document.trafficRuleGroups,
    ]);
    document = (
      await edit(document, {
        action: 'delete-source',
        sourceId: 'base-nodes',
        detach: true,
      })
    ).document;
    expect(document.sources.map((source) => source.id)).not.toContain(
      'base-nodes',
    );
    const selected = resolveCompositionProfile(document, output.id);
    expect(selected.sourceIds).not.toContain('base-nodes');
    expect(selected.nodeSelection?.nodeIds).toEqual([]);
    expect(selected.nodeSelection?.sourceIds).toEqual([]);
    expect(document.policyGroups[0]!.nodeIds).toEqual([otherId]);
    expect(document.policyGroups[0]!.emptyFallback).toBe('REJECT');
    expect(
      JSON.stringify([document.trafficRules, document.trafficRuleGroups]),
    ).toBe(rules);
  });

  it('refuses to guess how to detach advanced cross-source assignments and leaves the input unchanged', async () => {
    const document = common();
    document.sources.push({
      id: 'personal',
      name: '默认分组',
      type: 'inline',
      managed: 'personal',
      priority: 110,
      content: 'proxies: []',
    });
    document.assignmentRules.push({
      id: 'advanced',
      priority: 0,
      matcher: {
        type: 'any',
        expressions: [
          { type: 'source', sourceIds: ['base-nodes'] },
          { type: 'name', operator: 'exact', value: 'other' },
        ],
      },
      actions: [
        { type: 'add-to-group', groupId: document.policyGroups[0]!.id },
      ],
      terminal: false,
    });
    const before = JSON.stringify(document);
    await expect(
      edit(document, {
        action: 'delete-source',
        sourceId: 'base-nodes',
        detach: true,
      }),
    ).rejects.toThrow('高级跨来源');
    expect(JSON.stringify(document)).toBe(before);
  });
  it('uses the active subscription policy name for exceptions', async () => {
    let document = common();
    const group = document.policyGroups[0]!;
    document = (
      await edit(document, {
        action: 'save-policy-group',
        scope: 'subscription',
        profileId: 'full',
        id: group.id,
        group: { ...group, name: '本订阅出口' },
      })
    ).document;
    document = (
      await edit(document, {
        action: 'save-exceptions',
        scope: 'subscription',
        profileId: 'full',
        rules: 'DOMAIN,private.example,本订阅出口',
      })
    ).document;
    expect(document.trafficRuleGroups.at(-1)).toMatchObject({
      ownerProfileId: 'full',
      rules: [{ value: 'private.example', targetGroupId: group.id }],
    });
  });
  it('does not accept an inactive global group as a subscription rule target', async () => {
    const document = common();
    document.policyGroups.push({
      id: 'inactive',
      name: '未启用的策略',
      type: 'select',
      builtIns: ['REJECT'],
    });
    await expect(
      edit(document, {
        action: 'save-exceptions',
        scope: 'subscription',
        profileId: 'full',
        rules: 'DOMAIN,private.example,未启用的策略',
      }),
    ).rejects.toThrow('目标策略不存在');
  });
  it('retains provenance when detaching an old private exception without metadata', async () => {
    let document = (
      await edit(common(), {
        action: 'save-exceptions',
        scope: 'subscription',
        profileId: 'full',
        rules: 'DOMAIN,private.example,DIRECT',
      })
    ).document;
    const privateGroup = document.trafficRuleGroups.at(-1)!;
    delete privateGroup.ownerProfileId;
    document = (
      await edit(document, {
        action: 'reset-section',
        scope: 'subscription',
        profileId: 'full',
        section: 'routing',
      })
    ).document;
    expect(
      document.trafficRuleGroups.find((group) => group.id === privateGroup.id)
        ?.ownerProfileId,
    ).toBe('full');
    expect(
      resolveCompositionProfile(document, 'full').trafficRuleGroupIds,
    ).not.toContain(privateGroup.id);
  });
  it('removes private routing when deleting without touching common rules', async () => {
    const initial = common();
    const scope = { scope: 'subscription', profileId: 'full' };
    const independent = await edit(initial, {
      action: 'customize-routing',
      ...scope,
    });
    expect(independent.document.routingPlans.length).toBeGreaterThan(
      initial.routingPlans.length,
    );
    const { document } = await edit(independent.document, {
      action: 'delete-subscription',
      ...scope,
      confirmStopped: true,
    });
    expect(document.routingPlans).toEqual(initial.routingPlans);
    expect(document.trafficRuleGroups).toEqual(initial.trafficRuleGroups);
    expect(document.trafficRules).toEqual(initial.trafficRules);
    expect(document.trafficRuleSources).toEqual(initial.trafficRuleSources);
  });
  it('copies local exceptions without linking their edits or freezing common routing', async () => {
    let document = (
      await edit(common(), {
        action: 'save-exceptions',
        scope: 'subscription',
        profileId: 'full',
        rules: 'DOMAIN,private.example,DIRECT',
      })
    ).document;
    const original = document.profiles.find(
      (profile) => profile.id === 'full',
    )!;
    const originalId = original.trafficRuleGroupIds!.values[0]!;
    const copy = addOutputSubscription(document, {
      name: 'Copy',
      sourceIds: [],
      nodeIds: [],
      copyFrom: 'full',
    });
    const copiedId = copy.trafficRuleGroupIds!.values[0]!;
    expect(copiedId).not.toBe(originalId);
    expect(
      document.trafficRuleGroups.find((group) => group.id === copiedId)
        ?.ownerProfileId,
    ).toBe(copy.id);
    document = (
      await edit(document, {
        action: 'save-exceptions',
        scope: 'subscription',
        profileId: copy.id,
        id: copiedId,
        rules: 'DOMAIN,copied.example,REJECT',
      })
    ).document;
    expect(
      document.trafficRuleGroups.find((group) => group.id === originalId)
        ?.rules[0]?.value,
    ).toBe('private.example');
    const commonGroups = resolveCompositionProfile(
      document,
      document.commonProfileId!,
    ).trafficRuleGroupIds;
    expect(
      resolveCompositionProfile(document, copy.id).trafficRuleGroupIds,
    ).toEqual([copiedId, ...commonGroups]);
  });
  it('gives a copied independent routing plan its own rules and groups', async () => {
    const document = (
      await edit(common(), {
        action: 'customize-routing',
        scope: 'subscription',
        profileId: 'full',
      })
    ).document;
    const original = resolveCompositionProfile(document, 'full');
    const copy = addOutputSubscription(document, {
      name: 'Copy',
      sourceIds: [],
      nodeIds: [],
      copyFrom: 'full',
    });
    const resolved = resolveCompositionProfile(document, copy.id);
    expect(resolved.routingPlanId).not.toBe(original.routingPlanId);
    expect(
      resolved.trafficRuleGroupIds.some((id) =>
        original.trafficRuleGroupIds.includes(id),
      ),
    ).toBe(false);
    expect(
      resolved.trafficRuleIds.some((id) =>
        original.trafficRuleIds.includes(id),
      ),
    ).toBe(false);
  });
  it('honors explicit exclusions while following present and future sources', async () => {
    const result = await edit(common(), {
      action: 'save-subscription',
      scope: 'subscription',
      profileId: 'full',
      name: 'All',
      sourceIds: [],
      nodeIds: [],
      followSourceIds: [],
      excludeNodeIds: ['obsolete'],
      followAll: true,
      outputs: ['mihomo'],
      autoRefresh: false,
    });
    expect(
      resolveCompositionProfile(result.document, 'full').nodeSelection,
    ).toEqual({ excludeNodeIds: ['obsolete'] });
  });
  it('keeps new common policy groups following after an output adds its own private group', async () => {
    let document = common();
    document = (
      await edit(document, {
        action: 'save-policy-group',
        scope: 'subscription',
        profileId: 'full',
        group: { name: 'Only B', type: 'select', builtIns: ['REJECT'] },
      })
    ).document;
    document = (
      await edit(document, {
        action: 'save-policy-group',
        group: { name: 'New common', type: 'select', builtIns: ['REJECT'] },
      })
    ).document;
    const groups = resolveCompositionProfile(document, 'full').policyGroupIds;
    expect(groups).toContain(
      document.policyGroups.find((item) => item.name === 'Only B')?.id,
    );
    expect(groups).toContain(
      document.policyGroups.find((item) => item.name === 'New common')?.id,
    );
    expect(
      resolveCompositionProfile(document, document.commonProfileId!)
        .policyGroupIds,
    ).not.toContain(
      document.policyGroups.find((item) => item.name === 'Only B')?.id,
    );
  });
  it('fully separates custom route content from later common rule edits', async () => {
    const document = common();
    const copied = await edit(document, {
      action: 'customize-routing',
      scope: 'subscription',
      profileId: 'full',
    });
    const local = resolveCompositionProfile(copied.document, 'full');
    const shared = resolveCompositionProfile(
      copied.document,
      copied.document.commonProfileId!,
    );
    expect(local.trafficRuleGroupIds[0]).not.toBe(
      shared.trafficRuleGroupIds[0],
    );
    expect(local.trafficRuleIds[0]).not.toBe(shared.trafficRuleIds[0]);
    const changed = await edit(copied.document, {
      action: 'save-rule-group',
      id: shared.trafficRuleGroupIds[0],
      name: '通用规则已改变',
      rules: 'DOMAIN-SUFFIX,new.example,DIRECT',
    });
    expect(
      changed.document.trafficRuleGroups.find(
        (item) => item.id === local.trafficRuleGroupIds[0],
      )?.rules[0]?.value,
    ).toBe('example.com');
  });

  it('requires confirmation before bringing other dormant local nodes into common configuration', async () => {
    const document = common();
    const profile = document.profiles.find((p) => p.common)!;
    profile.sourceIds = { operation: 'replace', values: [] };
    const add = {
      action: 'add-personal-nodes',
      sourceId: 'base-nodes',
      nodes: template,
    };
    await expect(edit(document, add)).rejects.toThrow('整个分组');
    const result = await edit(document, { ...add, confirmAttachSource: true });
    expect(
      resolveCompositionProfile(result.document, profile.id).sourceIds,
    ).toContain('base-nodes');
  });
  it('creates a separate protected default for old projects with no local sources', async () => {
    const document = common();
    document.sources = [];
    const profile = document.profiles.find((p) => p.common)!;
    profile.sourceIds = { operation: 'replace', values: [] };
    const result = await edit(document, {
      action: 'create-local-source',
      name: 'other',
    });
    expect(result.document.sources).toMatchObject([
      { type: 'inline', managed: 'personal' },
      { name: 'other', type: 'inline' },
    ]);
    expect(
      resolveCompositionProfile(result.document, profile.id).sourceIds,
    ).toEqual(result.document.sources.map((s) => s.id));
  });
  it('pins the default local group through reordering and appends only to the selected group', async () => {
    let document = common();
    const original = structuredClone(document.sources[0]!);
    const fixed = addOutputSubscription(document, {
      name: 'fixed',
      sourceIds: [original.id],
      nodeIds: nodeCatalog(template, original.id).map((n) => n.id),
    });
    document = (
      await edit(document, { action: 'create-local-source', name: '备用' })
    ).document;
    const extra = document.sources.find((s) => s.name === '备用')!;
    document = (
      await edit(document, {
        action: 'source-order',
        ids: [extra.id, original.id],
      })
    ).document;
    expect(document.sources[1]).toMatchObject({
      id: original.id,
      managed: 'personal',
    });
    for (const detach of [true, false])
      await expect(
        edit(document, {
          action: 'delete-source',
          sourceId: original.id,
          detach,
        }),
      ).rejects.toThrow('默认本地分组不能删除');
    document = (
      await edit(document, {
        action: 'add-personal-nodes',
        nodes: template,
        sourceId: extra.id,
      })
    ).document;
    expect(document.sources[1]).toMatchObject({
      content: original.type === 'inline' ? original.content : '',
    });
    expect(
      resolveCompositionProfile(document, fixed.id).nodeSelection?.sourceIds,
    ).toEqual([original.id]);
    const added = document.sources[0]!;
    if (added.type !== 'inline') throw new Error('expected local');
    expect(nodeCatalog(added.content, added.id)).toHaveLength(2);
    document.sources.push({
      id: 'external',
      name: '只读',
      type: 'url',
      url: 'https://example.org/test',
      priority: 1,
    });
    for (const sourceId of ['external', 'missing', '', null])
      await expect(
        edit(document, {
          action: 'add-personal-nodes',
          nodes: template,
          sourceId,
        }),
      ).rejects.toThrow('现有本地分组');
    document = (
      await edit(document, {
        action: 'delete-source',
        sourceId: extra.id,
        detach: true,
      })
    ).document;
    expect(document.sources.some((s) => s.id === extra.id)).toBe(false);
  });
  it('stores manually added common nodes in the actual common policy rather than a hidden override', async () => {
    const document = common(),
      groupId = document.policyGroups[0]!.id;
    const saved = await edit(document, {
      action: 'add-personal-nodes',
      groupId,
      proxy: {
        name: 'manual',
        type: 'hysteria2',
        server: 'manual.example.com',
        port: 443,
        password: 'fake-only',
      },
    });
    const shared = saved.document.profiles.find((item) => item.common)!;
    expect(shared.policyGroupOverrides).toBeUndefined();
    const source = saved.document.sources.find(
      (item) => item.type === 'inline' && item.managed === 'personal',
    )!;
    if (source.type !== 'inline') throw new Error('source');
    expect(
      saved.document.policyGroups.find((item) => item.id === groupId)?.nodeIds,
    ).toContain(
      nodeCatalog(source.content, source.id).find(
        (node) => node.name === 'manual',
      )!.id,
    );
    expect(shared.nodeSelection).toBeUndefined();
  });
  it('preserves resolved content and publication identities during explicit migration', () => {
    const document = initial();
    const before = resolveCompositionProfile(document, 'full');
    const migrated = createCommonConfiguration(document);
    const after = resolveCompositionProfile(migrated, 'full');
    for (const key of [
      'sourceIds',
      'policyGroupIds',
      'trafficRuleIds',
      'trafficRuleGroupIds',
      'settings',
    ] as const)
      expect(after[key]).toEqual(before[key]);
    expect(profilePublicationId(migrated, 'full')).toBe(
      profilePublicationId(document, 'full'),
    );
    expect(() =>
      profilePublicationId(migrated, migrated.commonProfileId),
    ).toThrow('通用配置');
    expect(createCommonConfiguration(migrated)).toEqual(migrated);
    expect(document.commonProfileId).toBeUndefined();
  });

  it('preserves independent settings and group overrides on legacy outputs', () => {
    const document = initial();
    document.profiles.push({
      id: 'other',
      name: '其他',
      publicationId: 'other-sub',
      extends: ['full'],
      settings: { dns: { enable: false } },
      policyGroupOverrides: [
        { ...document.policyGroups[0]!, name: '另一组名' },
      ],
    });
    const migrated = createCommonConfiguration(document);
    expect(resolveCompositionProfile(migrated, 'other').settings.dns).toEqual({
      enable: false,
    });
    expect(
      migrated.profiles.find((item) => item.id === 'other')
        ?.policyGroupOverrides?.[0]?.name,
    ).toBe('另一组名');
    expect(profilePublicationId(migrated, 'other')).toBe('other-sub');
  });

  it('creates outputs following common configuration but with explicit fixed nodes and new identities', () => {
    const document = common();
    const output = addOutputSubscription(document, {
      name: 'B',
      nodeIds: ['chosen-node'],
      sourceIds: ['base-nodes'],
    });
    expect(output.extends).toEqual([document.commonProfileId]);
    expect(output.sourceIds).toBeUndefined();
    expect(output.autoRefresh).toBe(false);
    expect(output.nodeSelection?.nodeIds).toEqual(['chosen-node']);
    expect(
      resolveCompositionProfile(document, output.id).policyGroupIds,
    ).toEqual(
      resolveCompositionProfile(document, document.commonProfileId!)
        .policyGroupIds,
    );
    const copy = addOutputSubscription(document, {
      name: 'C',
      nodeIds: [],
      sourceIds: [],
      copyFrom: output.id,
    });
    expect(copy.nodeSelection).toEqual(output.nodeSelection);
    expect(copy.publicationId).not.toBe(output.publicationId);
  });

  it('edits common policy definitions once and lets untouched outputs follow new groups', async () => {
    const document = common();
    const id = document.policyGroups[0]!.id;
    const saved = await edit(document, {
      action: 'save-policy-group',
      id,
      group: { ...document.policyGroups[0], name: '新的通用名' },
    });
    expect(saved.document.policyGroups[0]?.name).toBe('新的通用名');
    expect(
      saved.document.profiles.find((item) => item.common)
        ?.policyGroupOverrides ?? [],
    ).toEqual([]);
    const added = await edit(saved.document, {
      action: 'save-policy-group',
      group: { name: '新组', type: 'select', builtIns: ['REJECT'] },
    });
    const commonProfile = added.document.profiles.find((item) => item.common)!;
    expect(commonProfile.localPolicyGroupIds).toBeUndefined();
    expect(
      resolveCompositionProfile(added.document, 'full').policyGroupIds,
    ).toContain(added.document.policyGroups.at(-1)!.id);
  });

  it('adds local exceptions without freezing future common rules and supports restoring common routing', async () => {
    let document = common();
    document = (
      await edit(document, {
        action: 'save-exceptions',
        scope: 'subscription',
        profileId: 'full',
        rules: 'DOMAIN-SUFFIX,private.example,DIRECT',
      })
    ).document;
    const local = document.profiles.find((item) => item.id === 'full')!;
    expect(local.trafficRuleGroupIds?.operation).toBe('prepend');
    expect(local.routingPlanId).toBeUndefined();
    const added = await edit(document, {
      action: 'save-rule-group',
      name: '新的通用规则',
      rules: 'DOMAIN-SUFFIX,another.example,DIRECT',
      origin: 'template',
    });
    const resolved = resolveCompositionProfile(added.document, 'full');
    expect(resolved.trafficRuleGroupIds[0]).toBe(
      local.trafficRuleGroupIds?.values[0],
    );
    expect(resolved.trafficRuleGroupIds).toContain(
      added.document.trafficRuleGroups.at(-1)!.id,
    );
    const reset = await edit(added.document, {
      action: 'reset-section',
      scope: 'subscription',
      profileId: 'full',
      section: 'routing',
    });
    expect(
      resolveCompositionProfile(reset.document, 'full').trafficRuleGroupIds,
    ).toEqual(
      resolveCompositionProfile(reset.document, reset.document.commonProfileId!)
        .trafficRuleGroupIds,
    );
  });

  it('keeps local policy and DNS changes isolated from common configuration', async () => {
    const document = common();
    const saved = await edit(document, {
      action: 'save-client-setting',
      scope: 'subscription',
      profileId: 'full',
      key: 'dns',
      mode: 'override',
      value: { enable: false },
    });
    expect(
      resolveCompositionProfile(saved.document, saved.document.commonProfileId!)
        .settings.dns,
    ).toEqual({ enable: true, nameserver: ['1.1.1.1'] });
    expect(
      resolveCompositionProfile(saved.document, 'full').settings.dns,
    ).toEqual({ enable: false });
    const reset = await edit(saved.document, {
      action: 'reset-section',
      scope: 'subscription',
      profileId: 'full',
      section: 'settings',
    });
    expect(
      resolveCompositionProfile(reset.document, 'full').settings.dns,
    ).toEqual({ enable: true, nameserver: ['1.1.1.1'] });
  });

  it('imports a new full common configuration without losing output identity or resources needed by old outputs', async () => {
    const document = common();
    const previousPublication = profilePublicationId(document, 'full');
    const saved = await edit(document, {
      action: 'import-common',
      template,
      name: '新的基础',
      confirmReplace: true,
    });
    expect(profilePublicationId(saved.document, 'full')).toBe(
      previousPublication,
    );
    const commonSourceIds = resolveCompositionProfile(
      saved.document,
      saved.document.commonProfileId!,
    ).sourceIds;
    expect(commonSourceIds).not.toContain('base-nodes');
    const source = saved.document.sources.find(
      (item) => item.id === commonSourceIds[0],
    )!;
    if (source.type !== 'inline') throw new Error('invalid source');
    const ids = nodeCatalog(source.content, source.id).map((item) => item.id);
    expect(saved.document.policyGroups.at(-1)?.nodeIds).toEqual(ids);
    expect(
      saved.document.sources.some((item) => item.id === 'base-nodes'),
    ).toBe(true);
    const roundtrip = parse(saved.content) as ProjectDocument;
    expect(roundtrip.commonProfileId).toBe(saved.document.commonProfileId);
  });

  it('requires explicit confirmation before replacing or deleting and rejects invalid scope', async () => {
    const document = common();
    await expect(
      edit(document, { action: 'import-common', template, name: '替换' }),
    ).rejects.toThrow('确认');
    await expect(
      edit(document, {
        action: 'delete-subscription',
        scope: 'subscription',
        profileId: 'full',
      }),
    ).rejects.toThrow('停止');
    await expect(
      edit(document, {
        action: 'save-subscription',
        scope: 'subscription',
        profileId: document.commonProfileId,
      }),
    ).rejects.toThrow('不存在');
  });
});
