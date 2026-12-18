import assert from 'node:assert/strict';
const origin = process.env.SUBWEAVE_SMOKE_ORIGIN,
  token = process.env.SUBWEAVE_ADMIN_TOKEN;
assert.ok(
  origin &&
    token &&
    ['127.0.0.1', 'localhost'].includes(new URL(origin).hostname),
  '只允许本机隔离实例',
);
const base = `port: 7890
mode: rule
proxies:
  - {name: Owned A, type: hysteria2, server: a.example.com, port: 443, password: fake-a}
  - {name: Owned B, type: hysteria2, server: b.example.com, port: 443, password: fake-b}
  - {name: Owned C, type: hysteria2, server: c.example.com, port: 443, password: fake-c}
proxy-groups:
  - {name: Main, type: select, proxies: [Auto, DIRECT, Owned A, Owned B, Owned C]}
  - {name: Auto, type: url-test, url: 'https://www.gstatic.com/generate_204', interval: 300, proxies: [Owned A, Owned B, Owned C]}
rules:
  - DOMAIN-SUFFIX,example.com,DIRECT
  - MATCH,Main
`;
async function api(path, body, headers = {}) {
  const response = await fetch(new URL(path, origin), {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.ok(response.ok, `${path}: HTTP ${response.status}`);
  return { response, value: await response.json() };
}
for (const path of [
  '/app.js',
  '/forms.js',
  '/workspace.js',
  '/app.css',
  '/names.js',
  '/rules.js',
  '/rule-import.js',
  '/code-editor.js',
  '/editors.css',
])
  assert.equal((await fetch(new URL(path, origin))).status, 200);
const imported = await api('/api/workspace/transform', {
  action: 'import-base',
  template: base,
  name: '自有基础',
});
const joined = await api('/api/workspace/transform', {
  action: 'import-material',
  content: imported.value.content,
  profileId: 'full',
  name: '朋友',
  groupId: 'base-group-2',
  template:
    'proxies:\n- {name: Remote, type: anytls, server: remote.example.com, port: 443, password: fake-remote, client-fingerprint: chrome}\n- {name: Owned A, type: hysteria2, server: a.example.com, port: 443, password: fake-a}\nrules: ["DOMAIN,remote.example.org,Unknown", "MATCH,Unknown"]',
});
assert.equal(
  joined.value.document.trafficRuleGroups.length,
  1,
  '未映射的模板规则不能被偷偷启用',
);
assert.ok(
  joined.value.document.materials.at(-1).ruleTemplate,
  '保留未映射规则供用户之后处理',
);
const created = await api('/api/workspace/transform', {
  action: 'create-version',
  content: joined.value.content,
  profileId: 'full',
  name: '两节点分享版',
});
const shareId = created.value.selectedProfileId;
const catalog = imported.value.document.sources[0].content;
assert.ok(catalog.includes('Owned A'));
// Real identities from the importer remain usable when a duplicate wins elsewhere.
const reordered = await api('/api/project/transform', {
  content: created.value.content,
  sourceOrder: [joined.value.document.sources.at(-1).id, 'base-nodes'],
});
async function save(content) {
  const current = await api('/api/project');
  const response = await fetch(new URL('/api/project', origin), {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'if-match': current.response.headers.get('etag'),
    },
    body: JSON.stringify({ content }),
  });
  assert.equal(response.status, 200);
  return response.headers.get('etag');
}
let etag = await save(reordered.value.content);
const full = await api(
  '/api/compile',
  { profileId: 'full' },
  { 'if-match': etag },
);
assert.equal(
  full.value.explain.assignments.filter((a) => !a.excluded).length,
  4,
);
assert.ok(full.value.content.includes('朋友 · Remote'));
assert.ok(full.value.content.includes('朋友 · Owned A'));
const selectedIds = imported.value.catalog
  .filter((node) => ['Owned A', 'Owned B'].includes(node.name))
  .map((node) => node.id);
assert.equal(selectedIds.length, 2);
const combined = await api('/api/workspace/transform', {
  action: 'save-version',
  content: reordered.value.content,
  profileId: shareId,
  name: '两节点分享版',
  sourceIds: ['base-nodes'],
  nodeIds: selectedIds,
  ruleGroupIds: ['base-rules'],
});
etag = await save(combined.value.content);
const share = await api(
  '/api/compile',
  { profileId: shareId },
  { 'if-match': etag },
);
assert.equal(share.value.explain.assignments.length, 2);
assert.ok(
  !share.value.content.includes('fake-c') &&
    !share.value.content.includes('fake-remote'),
);
for (const profileId of ['full', shareId]) {
  await api('/api/publish', { profileId }, { 'if-match': etag });
  const link = await api('/api/tokens', { profileId });
  const response = await fetch(new URL(link.value.path, origin));
  assert.equal(response.status, 200);
  const content = await response.text();
  assert.equal(content.includes('fake-remote'), profileId === 'full');
  assert.ok(
    content.includes('DOMAIN-SUFFIX,example.com,DIRECT') &&
      content.includes('MATCH,Main'),
  );
}
console.log(
  '通过：模块提取、待映射规则保留、AnyTLS、优先级去重重映射、独立发布、白名单及真实订阅隔离',
);
