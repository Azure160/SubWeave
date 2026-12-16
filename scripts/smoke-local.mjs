import assert from 'node:assert/strict';

// Contract test for a disposable local/CI installation. No real provider is used.
const origin = process.env.SUBWEAVE_SMOKE_ORIGIN;
const token = process.env.SUBWEAVE_ADMIN_TOKEN;
if (
  !origin ||
  !token ||
  !['127.0.0.1', 'localhost'].includes(new URL(origin).hostname)
)
  throw new Error('冒烟测试需要本机临时实例的地址和管理令牌');

async function api(path, method = 'GET', body, headers = {}) {
  const response = await fetch(new URL(path, origin), {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.ok(response.ok, `${method} ${path}: ${response.status}`);
  return { response, value: await response.json() };
}

assert.equal((await fetch(new URL('/admin/', origin))).status, 200);
const previousProject = await api('/api/project');
const seed = {
  version: 1,
  publicationId: 'personal',
  defaultProfile: 'default',
  sources: [],
  profiles: [
    {
      id: 'default',
      name: '兼容接口回归',
      policyGroupIds: { operation: 'replace', values: ['main'] },
      trafficRuleIds: { operation: 'replace', values: ['final'] },
    },
  ],
  policyGroups: [
    { id: 'main', name: '节点选择', type: 'select', emptyFallback: 'REJECT' },
  ],
  trafficRules: [{ id: 'final', matcher: 'MATCH', targetGroupId: 'main' }],
};
await api(
  '/api/project',
  'PUT',
  { content: JSON.stringify(seed) },
  { 'if-match': previousProject.response.headers.get('etag') },
);
const project = await api('/api/project');
const profileId = project.value.document.defaultProfile;
const transformed = await api('/api/project/transform', 'POST', {
  content: project.value.content,
  addSource: {
    id: 'ci-smoke',
    name: 'CI 演示节点',
    type: 'inline',
    priority: 1000,
    content: 'ss://YWVzLTI1Ni1nY206ZGVtby1vbmx5@ci.example.com:443#CI演示',
  },
  profileId,
  groupId: 'main',
  outputs: ['mihomo', 'uri'],
});
const saved = await api(
  '/api/project',
  'PUT',
  { content: transformed.value.content },
  { 'if-match': project.response.headers.get('etag') },
);
const etag = saved.response.headers.get('etag');
const compiled = await api(
  '/api/compile',
  'POST',
  { profileId },
  { 'if-match': etag },
);
assert.ok(compiled.value.content.includes('ci.example.com'));
await api('/api/publish', 'POST', { profileId }, { 'if-match': etag });
const created = await api('/api/tokens', 'POST', { profileId });
const subscription = new URL(created.value.path, origin);
const content = await fetch(subscription);
assert.equal(content.status, 200);
assert.ok((await content.text()).includes('ci.example.com'));
assert.equal((await fetch(subscription, { method: 'HEAD' })).status, 200);
const candidate = structuredClone(transformed.value.document);
candidate.profiles.find((item) => item.id === profileId).settings = {
  dns: { enable: 'invalid' },
};
const invalid = await api(
  '/api/project',
  'PUT',
  { content: JSON.stringify(candidate) },
  { 'if-match': etag },
);
const denied = await fetch(new URL('/api/publish', origin), {
  method: 'POST',
  headers: {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    'if-match': invalid.response.headers.get('etag'),
  },
  body: JSON.stringify({ profileId }),
});
assert.equal(denied.status, 422);
assert.ok(
  (await denied.json()).diagnostics.some(
    (item) => item.location?.path === 'settings.dns.enable',
  ),
);
assert.equal(
  (await fetch(subscription, { method: 'HEAD' })).headers.get(
    'x-subweave-release',
  ),
  content.headers.get('x-subweave-release'),
);
await api(
  '/api/project',
  'PUT',
  { content: transformed.value.content },
  { 'if-match': invalid.response.headers.get('etag') },
);
assert.equal(
  (
    await fetch(subscription, {
      headers: { 'if-none-match': content.headers.get('etag') },
    })
  ).status,
  304,
);
await api(
  `/api/tokens/${encodeURIComponent(created.value.id)}?profileId=${encodeURIComponent(profileId)}`,
  'DELETE',
);
assert.equal((await fetch(subscription)).status, 404);
const newToken = await api('/api/tokens', 'POST', { profileId });
const uriSubscription = new URL(newToken.value.paths.uri, origin);
const uriResponse = await fetch(uriSubscription);
assert.equal(uriResponse.status, 200);
assert.ok((await uriResponse.text()).includes('ss://'));
assert.ok((await api('/api/schema')).value.properties.profiles);
await api('/api/tasks/refresh', 'POST');
assert.equal((await api('/api/tasks')).value.refresh.outcome, 'success');
await api('/api/backups', 'POST');
const backups = (await api('/api/backups')).value.backups;
assert.ok(backups.length > 0);
const archive = await fetch(
  new URL('/api/backups/' + backups[0].name, origin),
  { headers: { authorization: `Bearer ${token}` } },
);
assert.equal(archive.status, 200);
assert.ok((await archive.text()).startsWith('SUBWEAVE-BACKUP-1'));
console.log('通过：编排、双输出、订阅 GET/HEAD/ETag、撤销、后台刷新与加密备份');
