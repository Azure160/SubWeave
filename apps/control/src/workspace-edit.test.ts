import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { resolveProfile } from '@subweave/compiler';
import {
  projectDocumentSchema,
  importBaseConfiguration,
  nodeCatalog,
} from '@subweave/project';
import { editWorkspace as transform } from './workspace-edit.js';

async function editWorkspace(...args: Parameters<typeof transform>) {
  const result = await transform(...args);
  if (!('document' in result)) throw new Error('expected project draft');
  return result;
}

const content = stringify(
  projectDocumentSchema.parse({
    version: 1,
    publicationId: 'personal',
    defaultProfile: 'base',
    sources: [
      { id: 'owned', name: '自有', priority: 100, type: 'inline', content: '' },
    ],
    profiles: [
      {
        id: 'base',
        name: '完整版',
        sourceIds: { operation: 'replace', values: ['owned'] },
        policyGroupIds: { operation: 'replace', values: ['main'] },
      },
    ],
    policyGroups: [
      { id: 'main', name: 'Main', type: 'select', emptyFallback: 'REJECT' },
    ],
    trafficRules: [{ id: 'final', matcher: 'MATCH', targetGroupId: 'main' }],
  }),
);

describe('workspace commands', () => {
  it('never reads client lists and removes unshared remote sources on mode changes', async () => {
    const options = {
      action: 'save-online-rules',
      mode: 'client',
      content,
      profileId: 'base',
      name: 'Public',
      url: 'https://rules.example.org/domains.yaml',
      behavior: 'domain',
      format: 'yaml',
      target: 'main',
      confirmPublicUrl: true,
    };
    const fail = () => {
      throw new Error('unexpected network');
    };
    for (const invalid of [
      { confirmPublicUrl: false },
      { format: 'mrs', behavior: 'classical' },
      { interval: 0 },
      ...[
        'https://localhost/a',
        'https://server.internal/a',
        'https://0x7f000001/a',
        'https://127.0.0.1/a',
        'https://[::1]/a',
        'https://user:pass@example.org/a',
        'https://example.org/a?token=x',
        'http://example.org/a',
        'https://example.org/a#secret',
      ].map((url) => ({ url })),
    ]) {
      await expect(
        editWorkspace({ ...options, ...invalid }, fail),
      ).rejects.toThrow(/公开|下发/);
    }
    const first = await editWorkspace(options, fail);
    expect(first.document.trafficRuleSources).toEqual([]);
    const id = first.document.trafficRuleGroups[0]!.id;
    const current = { ...options, content: first.content, id };
    await expect(
      transform({ ...current, action: 'inspect-online-rules' }, fail),
    ).rejects.toThrow('不会');
    const server = { ...current, mode: 'auto', format: 'domain' };
    const get = () => Promise.resolve('www.example.org');
    const checked = await transform(
      { ...server, action: 'inspect-online-rules' },
      get,
    );
    if (!('preview' in checked)) throw new Error('missing preview');
    const saved = await editWorkspace(
      { ...server, digest: checked.preview.digest },
      get,
    );
    expect(saved.document.trafficRuleGroups[0]?.clientProvider).toBeUndefined();
    expect(saved.document.trafficRuleSources).toHaveLength(1);
    const back = await editWorkspace(
      {
        ...current,
        content: saved.content,
        target: 'DIRECT',
        format: 'mrs',
        behavior: 'ipcidr',
      },
      fail,
    );
    expect(back.document.trafficRuleSources).toEqual([]);
    expect(back.document.trafficRuleGroups).toMatchObject([
      {
        id,
        clientProvider: {
          targetBuiltIn: 'DIRECT',
          format: 'mrs',
          interval: 86400,
        },
        sourceIds: [],
        rules: [],
      },
    ]);
  });
  it('prunes cleared default assignments only after every output stops using them', async () => {
    const added = await editWorkspace({
      action: 'source-default',
      content,
      profileId: 'base',
      sourceId: 'owned',
      groupId: 'main',
    });
    const assignment = added.document.assignmentRules[0]!;
    added.document.profiles.push({
      ...structuredClone(added.document.profiles[0]!),
      id: 'other',
      name: '另一份订阅',
    });
    const cleared = await editWorkspace({
      action: 'source-default',
      content: stringify(added.document),
      profileId: 'base',
      sourceId: 'owned',
      groupId: '',
    });
    expect(cleared.document.assignmentRules.map((rule) => rule.id)).toContain(
      assignment.id,
    );
    const other = await editWorkspace({
      action: 'source-default',
      content: cleared.content,
      profileId: 'other',
      sourceId: 'owned',
      groupId: '',
    });
    expect(
      other.document.profiles.find((profile) => profile.id === 'other')!
        .assignmentRuleIds?.values,
    ).toEqual([]);
    expect(other.document.assignmentRules.map((rule) => rule.id)).not.toContain(
      assignment.id,
    );
  });
  it('saves and clears URL conflict handling without changing other sources', async () => {
    const document = projectDocumentSchema.parse({
      ...projectDocumentSchema.parse((await import('yaml')).parse(content)),
      sources: [
        {
          id: 'remote',
          name: '远程',
          priority: 10,
          type: 'url',
          url: 'https://example.com/sub',
        },
      ],
    });
    const save = (input: string, policy?: string) =>
      editWorkspace({
        action: 'save-source',
        content: input,
        profileId: 'base',
        sourceId: 'remote',
        name: '远程',
        url: 'https://example.com/sub',
        ...(policy !== undefined ? { conflictPolicy: policy } : {}),
      });
    const saved = await save(stringify(document), 'ip-port');
    expect(saved.document.sources[0]).toMatchObject({
      conflictPolicy: 'ip-port',
    });
    const preserved = await save(saved.content);
    expect(preserved.document.sources[0]).toMatchObject({
      conflictPolicy: 'ip-port',
    });
    const cleared = await save(preserved.content, '');
    expect(cleared.document.sources[0]).not.toHaveProperty('conflictPolicy');
    await expect(save(saved.content, 'invalid')).rejects.toThrow('冲突处理');
  });
  it('creates a share version closed by default and supports source/node and rule group selection', async () => {
    const created = await editWorkspace({
      action: 'create-version',
      content,
      name: '分享版',
    });
    const id = 'selectedProfileId' in created ? created.selectedProfileId : '';
    expect(created.document.profiles.at(-1)?.nodeSelection?.nodeIds).toEqual(
      [],
    );
    expect(created.document.profiles.at(-1)?.publicationId).not.toBe(
      'personal',
    );
    const saved = await editWorkspace({
      action: 'save-version',
      content: created.content,
      profileId: id,
      name: '朋友版',
      sourceIds: ['owned'],
      ruleGroupIds: [],
    });
    expect(saved.document.profiles.at(-1)?.nodeSelection).toEqual({
      sourceIds: ['owned'],
    });
    expect(saved.document.profiles.at(-1)?.extends).toEqual(['base']);
  });
  it('imports URL modules through the safe fetch boundary and preserves the base priority', async () => {
    let called = '';
    const result = await editWorkspace(
      {
        action: 'import-material',
        content,
        name: '朋友',
        profileId: 'base',
        groupId: 'main',
        url: 'https://example.com/sub',
      },
      (url) => {
        called = url;
        return Promise.resolve(
          'ss://YWVzLTI1Ni1nY206c2VjcmV0@remote.example.com:443#Remote',
        );
      },
    );
    expect(called).toBe('https://example.com/sub');
    expect(result.document.sources.at(-1)?.namePrefix).toBe('朋友 · ');
    expect(result.document.sources.at(-1)?.priority).toBeLessThan(100);
  });
  it('supports custom rule groups, rejects MATCH and unknown actions', async () => {
    const result = await editWorkspace({
      action: 'save-rule-group',
      content,
      name: '自定义',
      rules: 'DOMAIN,example.com,DIRECT',
    });
    expect(result.document.trafficRuleGroups[0]?.origin).toBe('custom');
    await expect(
      editWorkspace({
        action: 'save-rule-group',
        content,
        name: '兜底',
        rules: 'MATCH,DIRECT',
      }),
    ).rejects.toThrow('MATCH');
    await expect(
      editWorkspace({ action: '__proto__', content }),
    ).rejects.toThrow('未知');
    expect(importBaseConfiguration).toBeTypeOf('function');
  });

  it('previews selected upstream categories and forks a shared plan for a version-local add', async () => {
    const local = await editWorkspace({
      action: 'save-rule-group',
      content,
      name: '本地',
      rules: 'DOMAIN,local.example,DIRECT',
    });
    const plan = await editWorkspace({
      action: 'save-routing-plan',
      content: local.content,
      name: '原方案',
    });
    const versions = await editWorkspace({
      action: 'create-version',
      content: plan.content,
      name: '分享版',
    });
    const bound = await editWorkspace({
      action: 'bind-routing-plan',
      content: versions.content,
      profileId: versions.document.profiles[1]?.id,
      id: plan.document.profiles[0]?.routingPlanId,
    });
    const options = {
      content: bound.content,
      profileId: 'base',
      url: 'https://example.com/rules.yaml',
      format: 'clash-config',
      target: 'main',
      name: '公开规则',
      mode: 'review',
    };
    const upstream = `dns: {enable: true}\nrules:\n- DOMAIN,local.example,Dev\n- DOMAIN,not-selected.example,Game\n- MATCH,Game\n`;
    const fetch = () => Promise.resolve(upstream);
    const scan = await transform(
      { ...options, action: 'inspect-online-rules' },
      fetch,
    );
    if (!('preview' in scan)) throw new Error('expected scan');
    expect(scan.preview.categories).toEqual([
      { name: 'Dev', count: 1 },
      { name: 'Game', count: 1 },
    ]);
    const choice = { ...options, upstreamTargets: ['Dev'] };
    const checked = await transform(
      { ...choice, action: 'inspect-online-rules' },
      fetch,
    );
    if (!('preview' in checked)) throw new Error('expected preview');
    expect(checked.preview.exactOverlap).toBe(1);
    const apply = {
      ...choice,
      action: 'save-online-rules',
      digest: checked.preview.digest,
    };
    await expect(
      editWorkspace(apply, () =>
        Promise.resolve(upstream.replace('local.example', 'changed.example')),
      ),
    ).rejects.toThrow('重新预览');
    const saved = await editWorkspace(apply, fetch);
    const base = saved.document.profiles[0]!;
    const share = saved.document.profiles[1]!;
    expect(base.routingPlanId).not.toBe(share.routingPlanId);
    expect(
      saved.document.routingPlans.find((p) => p.id === share.routingPlanId)
        ?.groupIds,
    ).toHaveLength(1);
    expect(
      saved.document.routingPlans.find((p) => p.id === base.routingPlanId)
        ?.groupIds,
    ).toHaveLength(2);
    expect(saved.document.trafficRuleGroups.at(-1)?.rules).toEqual([
      expect.objectContaining({
        value: 'local.example',
        targetGroupId: 'main',
      }),
    ]);
    expect(saved.document.trafficRuleGroups.at(-1)?.sourceIds).toEqual([]);
  });

  it.each(
    [false, true].flatMap((shared) =>
      [
        'save-rule-group',
        'save-rule-entry',
        'delete-rule-entry',
        'move-rule-entry',
      ].map((action) => ({ shared, action })),
    ),
  )(
    'keeps inactive library edits inactive ($action, shared=$shared)',
    async ({ shared, action }) => {
      let draft = await editWorkspace({
        action: 'save-rule-group',
        content,
        name: '备用规则',
        rules: 'DOMAIN,first.example,DIRECT\nDOMAIN,second.example,REJECT',
      });
      const original = draft.document.trafficRuleGroups[0]!;
      if (shared)
        draft = await editWorkspace({
          action: 'create-version',
          content: draft.content,
          name: '其他版本',
        });
      draft = await editWorkspace({
        action: 'select-rule-groups',
        content: draft.content,
        profileId: 'base',
        ids: [],
      });
      const plans = structuredClone(draft.document.routingPlans);
      const changed = await editWorkspace({
        action,
        content: draft.content,
        profileId: 'base',
        id: original.id,
        name: '备用规则改名',
        rules: 'DOMAIN,changed.example,DIRECT',
        ...(action === 'save-rule-group'
          ? {}
          : { ruleId: original.rules[0]!.id }),
        delta: 1,
      });
      const resolved = resolveProfile(
        'base',
        changed.document.profiles as Parameters<typeof resolveProfile>[1],
        changed.document.routingPlans,
      );
      expect(resolved.ok && resolved.value.trafficRuleGroupIds).toEqual([]);
      expect(changed.document.routingPlans).toEqual(plans);
      if (shared) {
        expect(
          changed.document.trafficRuleGroups.find(
            (group) => group.id === original.id,
          ),
        ).toEqual(original);
        expect(changed.document.trafficRuleGroups).toHaveLength(2);
      } else expect(changed.document.trafficRuleGroups).toHaveLength(1);
      expect('report' in changed && changed.report.message).toContain(
        '未在当前版本启用',
      );
    },
  );

  it('does not recreate a missing rule group when an edit uses a stale id', async () => {
    await expect(
      editWorkspace({
        action: 'save-rule-group',
        content,
        id: 'deleted-group',
        name: '旧表单',
        rules: 'DOMAIN,a.example,DIRECT',
      }),
    ).rejects.toThrow('已不存在');
  });

  it('keeps a missing node whitelist on rename and updates explicit references on local node edits', async () => {
    const created = await editWorkspace({
      action: 'save-node',
      content,
      sourceId: 'owned',
      groupId: 'main',
      proxy: {
        name: 'First',
        type: 'hysteria2',
        server: 'first.example.org',
        port: 443,
        password: 'synthetic-only',
      },
    });
    const node = nodeCatalog(
      (created.document.sources[0] as { content: string }).content,
      'owned',
    )[0]!;
    const selected = await editWorkspace({
      action: 'save-version',
      content: created.content,
      name: '原版本',
      sourceIds: ['owned'],
      nodeIds: [node.id],
      ruleGroupIds: [],
    });
    const rename = await editWorkspace({
      action: 'rename-version',
      content: selected.content,
      name: '只改名字',
    });
    expect(rename.document.profiles[0]?.nodeSelection?.nodeIds).toEqual([
      node.id,
    ]);
    const edited = await editWorkspace({
      action: 'save-node',
      content: rename.content,
      sourceId: 'owned',
      nodeId: node.id,
      proxy: {
        name: 'Second',
        type: 'hysteria2',
        server: 'second.example.org',
        port: 443,
        password: 'synthetic-new',
      },
    });
    const next = nodeCatalog(
      (edited.document.sources[0] as { content: string }).content,
      'owned',
    )[0]!;
    expect(next.id).not.toBe(node.id);
    expect(edited.document.profiles[0]?.nodeSelection?.nodeIds).toEqual([
      next.id,
    ]);
    expect(
      edited.document.profiles[0]?.policyGroupOverrides?.[0]?.nodeIds,
    ).toEqual([next.id]);
    await expect(
      editWorkspace({
        action: 'delete-node',
        content: edited.content,
        sourceId: 'owned',
        nodeId: next.id,
      }),
    ).rejects.toThrow('仍被引用');
    const removed = await editWorkspace({
      action: 'delete-node',
      content: edited.content,
      sourceId: 'owned',
      nodeId: next.id,
      detach: true,
    });
    expect(removed.document.profiles[0]?.nodeSelection?.nodeIds).toEqual([]);
    expect(
      removed.document.profiles[0]?.policyGroupOverrides?.[0]?.nodeIds,
    ).toEqual([]);
  });

  it('isolates single-rule changes between versions sharing a group', async () => {
    const first = await editWorkspace({
      action: 'save-rule-group',
      content,
      name: '规则',
      rules: 'DOMAIN,before.example,DIRECT',
    });
    const group = first.document.trafficRuleGroups[0]!;
    const share = await editWorkspace({
      action: 'create-version',
      content: first.content,
      name: '分享',
    });
    const edited = await editWorkspace({
      action: 'save-rule-entry',
      content: share.content,
      profileId: 'base',
      id: group.id,
      ruleId: group.rules[0]?.id,
      rules: 'DOMAIN,after.example,REJECT',
    });
    expect(
      edited.document.trafficRuleGroups.map((item) => item.rules[0]?.value),
    ).toEqual(['before.example', 'after.example']);
    expect(edited.document.profiles[1]?.routingPlanId).toBe(
      share.document.profiles[1]?.routingPlanId,
    );
    expect(edited.document.profiles[0]?.routingPlanId).toBeDefined();
  });

  it('updates a fixed online group in place and reports its diff', async () => {
    let draft = content,
      id: string | undefined;
    for (const value of ['before.example', 'after.example', 'third.example']) {
      const options = {
        content: draft,
        url: 'https://example.org/rules',
        name: '公开规则',
        mode: 'review',
        target: 'DIRECT',
        format: 'domain',
        ...(id ? { id } : {}),
      };
      const fetch = () => Promise.resolve(value);
      const check = await transform(
        { ...options, action: 'inspect-online-rules' },
        fetch,
      );
      if (!('preview' in check)) throw new Error('expected preview');
      if (id)
        expect(check.preview.diff).toMatchObject({ added: 1, removed: 1 });
      const saved = await editWorkspace(
        {
          ...options,
          action: 'save-online-rules',
          digest: check.preview.digest,
        },
        fetch,
      );
      expect(saved.document.trafficRuleGroups).toHaveLength(1);
      expect(saved.document.trafficRuleSources).toHaveLength(1);
      if (id) expect(saved.document.trafficRuleGroups[0]?.id).toBe(id);
      id = saved.document.trafficRuleGroups[0]?.id;
      draft = saved.content;
    }
  });

  it('isolates new rules and policy-group edits from a share created on a legacy base', async () => {
    const imported = importBaseConfiguration(
      `external-controller: '127.0.0.1:9090'
secret: example-only
proxies: [{name: A, type: hysteria2, server: a.example.org, port: 443, password: fake}]
proxy-groups: [{name: Main, type: select, proxies: [A]}]
rules: ['DOMAIN,local.example,DIRECT', 'MATCH,Main']`,
      '原始',
    );
    const share = await editWorkspace({
      action: 'create-version',
      content: imported.content,
      profileId: 'full',
      name: '分享',
    });
    const altered = await editWorkspace({
      action: 'save-rule-group',
      content: share.content,
      profileId: 'full',
      name: '仅自用',
      rules: 'DOMAIN,private.example,REJECT',
    });
    const shareId = share.document.profiles[1]!.id;
    const resolution = resolveProfile(
      shareId,
      altered.document.profiles as Parameters<typeof resolveProfile>[1],
      altered.document.routingPlans,
    );
    expect(resolution.ok && resolution.value.trafficRuleGroupIds).toEqual([
      'base-rules',
    ]);
    expect(resolution.ok && resolution.value.settings).not.toHaveProperty(
      'secret',
    );
    expect(resolution.ok && resolution.value.settings).not.toHaveProperty(
      'external-controller',
    );
    const original = imported.document.policyGroups[0]!;
    const local = await editWorkspace({
      action: 'save-policy-group',
      content: altered.content,
      profileId: 'full',
      id: original.id,
      group: {
        ...original,
        name: '本版覆盖',
        nodeIds: [],
        builtIns: ['REJECT'],
      },
    });
    expect(local.document.policyGroups[0]).toEqual(original);
    expect(
      local.document.profiles.find((item) => item.id === shareId)
        ?.policyGroupOverrides,
    ).toBeUndefined();
    expect(local.document.profiles[0]?.policyGroupOverrides?.[0]).toMatchObject(
      { name: '本版覆盖', builtIns: ['REJECT'] },
    );
    const reset = await editWorkspace({
      action: 'reset-policy-group',
      content: local.content,
      profileId: 'full',
      id: original.id,
    });
    expect(reset.document.profiles[0]?.policyGroupOverrides).toEqual([]);
  });

  it('rejects wrong DNS types from the client settings form', async () => {
    await expect(
      editWorkspace({
        action: 'save-client-setting',
        content,
        key: 'dns',
        mode: 'override',
        value: { enable: 'banana' },
      }),
    ).rejects.toThrow('settings.dns.enable');
    await expect(
      editWorkspace({
        action: 'save-client-setting',
        content,
        key: 'dns',
        mode: 'override',
        value: { enable: true },
      }),
    ).rejects.toThrow('settings.dns.nameserver');
  });
});
