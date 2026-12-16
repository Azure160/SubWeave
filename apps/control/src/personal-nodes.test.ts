import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { resolveProfile } from '@subweave/compiler';
import {
  nodeCatalog,
  projectDocumentSchema,
  inspectSourceNode,
} from '@subweave/project';
import { editWorkspace } from './workspace-edit.js';

const initial = projectDocumentSchema.parse({
  version: 1,
  publicationId: 'personal',
  defaultProfile: 'full',
  sources: [
    {
      id: 'legacy',
      name: '已有文件',
      priority: 1000,
      type: 'file',
      file: 'nodes.txt',
    },
  ],
  profiles: [
    {
      id: 'full',
      name: '自用版',
      sourceIds: { operation: 'replace', values: ['legacy'] },
      policyGroupIds: { operation: 'replace', values: ['main'] },
      trafficRuleIds: { operation: 'replace', values: ['final'] },
    },
  ],
  policyGroups: [
    { id: 'main', name: '节点选择', type: 'select', emptyFallback: 'REJECT' },
  ],
  trafficRules: [{ id: 'final', matcher: 'MATCH', targetGroupId: 'main' }],
});
const proxy = (name: string) => ({
  name,
  type: 'hysteria2',
  server: name + '.example.com',
  port: 443,
  password: 'fake-only',
});
async function edit(payload: Record<string, unknown>) {
  const result = await editWorkspace(payload);
  if (!('document' in result)) throw new Error('expected draft');
  return result;
}
const resolve = (draft: typeof initial, profile = 'full') => {
  const result = resolveProfile(
    profile,
    draft.profiles as Parameters<typeof resolveProfile>[1],
    draft.routingPlans,
  );
  if (!result.ok) throw new Error('invalid profile');
  return result.value;
};
const personal = (draft: typeof initial) =>
  draft.sources.find((s) => s.type === 'inline' && s.managed === 'personal');

describe('personal node workflow', () => {
  it('does not inherit future parent assignment rules targeting private policy groups', async () => {
    const child = await edit({
      action: 'create-version',
      content: stringify(initial),
      name: '分享版',
    });
    const shareId = child.document.profiles.at(-1)!.id;
    const policy = await edit({
      action: 'save-policy-group',
      content: child.content,
      profileId: 'full',
      group: { name: '私人策略', type: 'select', emptyFallback: 'REJECT' },
    });
    const privateGroup = policy.document.policyGroups.at(-1)!.id;
    const parent = await edit({
      action: 'add-personal-nodes',
      content: policy.content,
      profileId: 'full',
      proxy: proxy('private-later'),
      attach: true,
      groupId: privateGroup,
    });
    expect(resolve(parent.document, shareId).assignmentRuleIds).toEqual([]);
    expect(resolve(parent.document, shareId).policyGroupIds).not.toContain(
      privateGroup,
    );
    expect(resolve(parent.document, 'full').assignmentRuleIds).toHaveLength(1);
  });
  it('migrates every reference when editing an old local WS URI collection', async () => {
    const draft = structuredClone(initial);
    const uri = (name: string) =>
      'vless://11111111-1111-4111-8111-111111111111@' +
      name +
      '.example.com:443?security=tls&type=ws&host=cdn.example.com&path=%2Fws#' +
      name;
    const content = uri('one') + '\n' + uri('two');
    const old = nodeCatalog(content, 'legacy');
    draft.sources = [
      {
        id: 'legacy',
        type: 'inline',
        name: '旧链接集合',
        priority: 100,
        content,
        nodeNames: { [old[1]!.id]: '保留别名' },
      },
    ];
    draft.policyGroups[0]!.nodeIds = old.map((node) => node.id);
    draft.profiles[0]!.nodeSelection = {
      sourceIds: ['legacy'],
      nodeIds: old.map((node) => node.id),
    };
    const proxy = inspectSourceNode(content, 'legacy', old[0]!.id);
    const changed = await edit({
      action: 'save-node',
      content: stringify(draft),
      sourceId: 'legacy',
      nodeId: old[0]!.id,
      proxy: { ...proxy, port: 8443 },
    });
    const source = changed.document.sources[0]!;
    const next = nodeCatalog(
      source.type === 'inline' ? source.content : '',
      source.id,
    );
    expect(changed.document.profiles[0]!.nodeSelection?.nodeIds).toEqual(
      next.map((node) => node.id),
    );
    expect(changed.document.policyGroups[0]!.nodeIds).toEqual(
      next.map((node) => node.id),
    );
    expect(source.nodeNames?.[next[1]!.id]).toBe('保留别名');
  });
  it.each([
    'ssr://' +
      Buffer.from(
        'ssr.example.com:443:origin:aes-256-cfb:plain:ZmFrZQ/?remarks=U1NS',
      ).toString('base64url'),
    'vmess://' +
      Buffer.from(
        JSON.stringify({
          v: '2',
          ps: 'VMess',
          add: 'vmess.example.com',
          port: 443,
          id: '11111111-1111-4111-8111-111111111111',
          aid: 0,
          scy: 'auto',
          net: 'ws',
          path: '/ws',
          host: 'cdn.example.com',
          tls: 'tls',
        }),
      ).toString('base64url'),
    'https://user:fake@http.example.com:443#HTTP',
    'ss://YWVzLTI1Ni1nY206ZmFrZQ@ss.example.com:443#SS',
    'vless://11111111-1111-4111-8111-111111111111@vless.example.com:443?security=tls&type=ws&host=cdn.example.com&path=%2Fws#VLESS',
    'trojan://fake@trojan.example.com:443?sni=trojan.example.com#Trojan',
    'hysteria2://fake@hy2.example.com:443#HY2',
    'hysteria://fake@hy.example.com:443?upmbps=100&downmbps=200#HY',
    'tuic://11111111-1111-4111-8111-111111111111:fake@tuic.example.com:443#TUIC',
    'wireguard://private@wg.example.com:51820?publickey=public&address=10.0.0.2%2F32#WG',
    'socks5://user:fake@socks.example.com:1080#SOCKS',
  ])('imports a URI as editable personal nodes: %s', async (nodes) => {
    const result = await edit({
      action: 'add-personal-nodes',
      content: stringify(initial),
      nodes,
      attach: true,
      groupId: 'main',
    });
    const own = personal(result.document)!;
    const catalog = nodeCatalog(
      own.type === 'inline' ? own.content : '',
      own.id,
    );
    expect(catalog).toHaveLength(1);
    expect(
      result.document.profiles[0]?.policyGroupOverrides?.[0]?.nodeIds,
    ).toEqual([catalog[0]!.id]);
  });
  it('adds directly from a file-only project and preserves the original file source', async () => {
    const result = await edit({
      action: 'add-personal-nodes',
      content: stringify(initial),
      proxy: proxy('manual'),
      attach: true,
      groupId: 'main',
    });
    expect(result.document.sources[0]).toEqual(initial.sources[0]);
    const own = personal(result.document)!;
    expect(own.type).toBe('inline');
    expect(resolve(result.document).sourceIds).toContain(own.id);
    expect(
      result.document.profiles[0]?.policyGroupOverrides?.[0]?.nodeIds,
    ).toHaveLength(1);
  });
  it('adds from a completely empty source list without requiring a collection', async () => {
    const empty = {
      ...initial,
      sources: [],
      profiles: initial.profiles.map((p) => ({
        ...p,
        sourceIds: { operation: 'replace' as const, values: [] },
      })),
    };
    const result = await edit({
      action: 'add-personal-nodes',
      content: stringify(empty),
      proxy: proxy('empty'),
      attach: true,
    });
    expect(result.document.sources).toHaveLength(1);
    expect(personal(result.document)).toBeDefined();
  });
  it('does not include an unchecked addition even when the version follows personal nodes', async () => {
    const first = await edit({
      action: 'add-personal-nodes',
      content: stringify(initial),
      proxy: proxy('first'),
      attach: true,
    });
    const second = await edit({
      action: 'add-personal-nodes',
      content: first.content,
      proxy: proxy('second'),
      attach: false,
    });
    const own = personal(second.document)!;
    const nodes = nodeCatalog(own.type === 'inline' ? own.content : '', own.id);
    expect(resolve(second.document).nodeSelection?.excludeNodeIds).toContain(
      nodes.find((n) => n.name === 'second')?.id,
    );
    expect(
      resolve(second.document).nodeSelection?.excludeNodeIds,
    ).not.toContain(nodes.find((n) => n.name === 'first')?.id);
  });
  it('extends only the explicitly selected share whitelist, and keeps existing private nodes out', async () => {
    const first = await edit({
      action: 'add-personal-nodes',
      content: stringify(initial),
      proxy: proxy('private'),
      attach: true,
    });
    const created = await edit({
      action: 'create-version',
      content: first.content,
      name: '分享版',
    });
    const id = created.document.profiles.at(-1)!.id;
    const added = await edit({
      action: 'add-personal-nodes',
      content: created.content,
      profileId: id,
      proxy: proxy('shared'),
      attach: true,
      groupId: 'main',
    });
    const own = personal(added.document)!;
    const nodes = nodeCatalog(own.type === 'inline' ? own.content : '', own.id);
    expect(resolve(added.document, id).nodeSelection?.nodeIds).toEqual([
      nodes.find((n) => n.name === 'shared')!.id,
    ]);
    const later = await edit({
      action: 'add-personal-nodes',
      content: added.content,
      profileId: 'full',
      proxy: proxy('later-private'),
      attach: true,
    });
    expect(resolve(later.document, id).nodeSelection).toEqual(
      resolve(added.document, id).nodeSelection,
    );
  });
  it('does not import the old personal collection when attaching a single new node to another version', async () => {
    const first = await edit({
      action: 'add-personal-nodes',
      content: stringify(initial),
      proxy: proxy('private'),
      attach: true,
    });
    const child = structuredClone(first.document);
    child.profiles.push({
      id: 'other',
      name: '跟随版',
      publicationId: 'other',
      extends: ['full'],
      sourceIds: { operation: 'replace', values: [] },
      nodeSelection: { sourceIds: [] },
    });
    const added = await edit({
      action: 'add-personal-nodes',
      content: stringify(child),
      profileId: 'other',
      proxy: proxy('explicit'),
      attach: true,
    });
    const own = personal(added.document)!;
    const nodes = nodeCatalog(own.type === 'inline' ? own.content : '', own.id);
    expect(
      resolve(added.document, 'other').nodeSelection?.excludeNodeIds,
    ).toContain(nodes.find((n) => n.name === 'private')!.id);
    expect(
      resolve(added.document, 'other').nodeSelection?.excludeNodeIds,
    ).not.toContain(nodes.find((n) => n.name === 'explicit')!.id);
  });
  it('deduplicates bulk URI input and permits explicit reattachment of an existing node', async () => {
    const link = 'hysteria2://fake@bulk.example.com:443#Bulk';
    const first = await edit({
      action: 'add-personal-nodes',
      content: stringify(initial),
      nodes: link + '\n' + link,
      attach: false,
    });
    const second = await edit({
      action: 'add-personal-nodes',
      content: first.content,
      nodes: link,
      attach: true,
    });
    const own = personal(second.document)!;
    expect(
      nodeCatalog(own.type === 'inline' ? own.content : '', own.id),
    ).toHaveLength(1);
    expect(resolve(second.document).nodeSelection?.excludeNodeIds).toEqual([]);
  });
  it('rejects mixed invalid input without mutating the submitted project', async () => {
    const content = stringify(initial);
    await expect(
      edit({
        action: 'add-personal-nodes',
        content,
        nodes: 'hysteria2://fake@ok.example.com:443\nnot-a-node',
        attach: true,
      }),
    ).rejects.toThrow();
    expect(stringify(initial)).toBe(content);
    expect(personal(initial)).toBeUndefined();
  });
  it('requires an explicit version choice and validates group ownership', async () => {
    await expect(
      edit({
        action: 'add-personal-nodes',
        content: stringify(initial),
        proxy: proxy('a'),
      }),
    ).rejects.toThrow('请选择');
    await expect(
      edit({
        action: 'add-personal-nodes',
        content: stringify(initial),
        proxy: proxy('a'),
        attach: false,
        groupId: 'main',
      }),
    ).rejects.toThrow('未选择');
  });
  it('saves output formats only for the selected version and rejects empty or duplicate formats', async () => {
    const first = await edit({
      action: 'create-version',
      content: stringify(initial),
      name: '分享',
    });
    const id = first.document.profiles.at(-1)!.id;
    const changed = await edit({
      action: 'save-version-outputs',
      content: first.content,
      profileId: id,
      outputs: ['mihomo', 'uri'],
    });
    expect(changed.document.profiles.at(-1)?.outputs).toEqual([
      'mihomo',
      'uri',
    ]);
    expect(changed.document.profiles[0]?.outputs).toBeUndefined();
    for (const outputs of [[], ['uri', 'uri']])
      await expect(
        edit({
          action: 'save-version-outputs',
          content: first.content,
          profileId: id,
          outputs,
        }),
      ).rejects.toThrow();
  });
});
