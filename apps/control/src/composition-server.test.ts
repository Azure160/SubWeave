import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import {
  createCommonConfiguration,
  importBaseConfiguration,
  nodeCatalog,
  type ProjectDocument,
} from '@subweave/project';
import { createUnifiedServer } from './all.js';
import { ensureLocalInstallation } from './initialize.js';
import { prepareProjectSave } from './project-save.js';
import { openLocalRuntime } from '@subweave/cli/runtime';

const roots: string[] = [];
function requirePath(body: { path?: string }): string {
  if (!body.path) throw new Error('subscription link missing');
  return body.path;
}
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true });
});
const template = `proxies:
  - { name: one, type: ss, server: one.example.com, port: 443, cipher: aes-128-gcm, password: fake-one }
  - { name: two, type: ss, server: two.example.com, port: 443, cipher: aes-128-gcm, password: fake-two }
proxy-groups:
  - { name: Main, type: select, proxies: [one, two] }
rules: ["DOMAIN-SUFFIX,example.com,Main", "MATCH,Main"]
`;

async function setup(
  options: {
    nodeOnly?: boolean;
    file?: boolean;
    autoRefresh?: boolean;
    failFinalCommit?: boolean;
    subscriptionOrigin?: string;
    prepareDraftGate?: () => Promise<void>;
    dynamicGroup?: boolean;
  } = {},
) {
  const root = await mkdtemp(join(tmpdir(), 'subweave-composition-http-'));
  roots.push(root);
  const config = join(root, 'config'),
    data = join(root, 'data');
  const installation = await ensureLocalInstallation(config, data);
  const document = createCommonConfiguration(
    importBaseConfiguration(template).document,
  );
  const profile = document.profiles.find((item) => !item.common)!;
  if (options.dynamicGroup) {
    const group = document.policyGroups[0]!;
    group.sourceIds = ['base-nodes'];
    delete group.nodeIds;
    delete group.memberOrder;
  }
  profile.autoRefresh = options.autoRefresh ?? false;
  profile.outputs = options.nodeOnly ? ['uri'] : ['mihomo', 'uri'];
  profile.nodeSelection = {
    sourceIds: ['base-nodes'],
    nodeIds: nodeCatalog(template, 'base-nodes').map((node) => node.id),
  };
  if (options.file) {
    document.sources = [
      {
        id: 'base-nodes',
        name: 'file',
        priority: 100,
        type: 'file',
        file: 'nodes.yaml',
      },
    ];
    await writeFile(join(config, 'nodes.yaml'), template);
  }
  if (options.nodeOnly) {
    profile.policyGroupIds = {
      operation: 'replace',
      values: ['missing-policy'],
    };
    profile.trafficRuleSourceIds = {
      operation: 'replace',
      values: ['missing-rules'],
    };
  }
  await writeFile(installation.projectPath, stringify(document));
  let failFinalCommit = options.failFinalCommit === true;
  const server = await createUnifiedServer({
    configDirectory: config,
    dataDirectory: data,
    adminToken: installation.adminToken,
    ...(options.subscriptionOrigin
      ? { subscriptionOrigin: options.subscriptionOrigin }
      : {}),
    ...(options.failFinalCommit || options.prepareDraftGate
      ? {
          prepareDraft: async (
            ...args: Parameters<typeof prepareProjectSave>
          ) => {
            await options.prepareDraftGate?.();
            const prepared = await prepareProjectSave(...args);
            if (!prepared) return undefined;
            return {
              ...prepared,
              async commit() {
                if (failFinalCommit) {
                  failFinalCommit = false;
                  throw new Error('final commit failure fixture');
                }
                return prepared.commit();
              },
            };
          },
        }
      : {}),
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no address');
  const origin = `http://127.0.0.1:${String(address.port)}`;
  const auth = {
    authorization: `Bearer ${installation.adminToken}`,
    'content-type': 'application/json',
  };
  let etag =
    (await fetch(`${origin}/api/composition`, { headers: auth })).headers.get(
      'etag',
    ) ?? '';
  const request = (path: string, body?: unknown, method?: string) =>
    fetch(origin + path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: { ...auth, 'if-match': etag },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const command = async (body: unknown) => {
    const response = await request('/api/composition', body);
    etag = response.headers.get('etag') ?? etag;
    return response;
  };
  const preview = async () => {
    const response = await request('/api/preview', { profileId: profile.id });
    expect(response.status).toBe(200);
    return (await response.json()) as {
      id: string;
      outputs: { target: string; content: string }[];
    };
  };
  const confirm = async (candidateId: string) => {
    const response = await request('/api/confirm', { candidateId });
    return {
      response,
      body: (await response.json()) as {
        path?: string;
        releaseId?: string;
        warnings?: string[];
        url?: string;
        paths?: Record<string, string>;
        urls?: Record<string, string>;
      },
    };
  };
  const close = () => new Promise<void>((done) => server.close(() => done()));
  return {
    root,
    config,
    data,
    adminToken: installation.adminToken,
    document,
    profile,
    origin,
    request,
    command,
    preview,
    confirm,
    close,
  };
}

describe('composition publication HTTP boundary', () => {
  it('keeps private REALITY and HY2 nodes scoped and rotates pins without reordering dynamic groups', async () => {
    const t = await setup({ dynamicGroup: true });
    try {
      const edit = async (body: Record<string, unknown>) => {
        const response = await t.command(body);
        expect(response.status).toBe(200);
        return (await response.json()) as {
          documentJson: string;
          selectedProfileId: string;
          nodeDetails: string;
        };
      };
      const shared: string[] = [];
      for (const name of ['copy-a', 'copy-b']) {
        const { selectedProfileId } = await edit({
          action: 'create-subscription',
          copyFrom: t.profile.id,
          name,
        });
        await edit({
          action: 'save-subscription',
          scope: 'subscription',
          profileId: selectedProfileId,
          name,
          sourceIds: ['base-nodes'],
          nodeIds: [],
          followSourceIds: ['base-nodes'],
          outputs: ['mihomo'],
          autoRefresh: false,
        });
        shared.push(selectedProfileId);
      }
      const created = await edit({
        action: 'create-local-source',
        name: 'private',
      });
      const sourceId = (
        JSON.parse(created.documentJson) as ProjectDocument
      ).sources.find((s) => s.name === 'private')!.id;
      const reality = {
        'public-key': 'mock-public-key',
        'short-id': '0012',
        'support-x25519mlkem768': true,
      };
      const vless = {
        type: 'vless',
        name: 'private',
        server: 'private.example.org',
        port: 443,
        tls: true,
        uuid: '11111111-1111-4111-8111-111111111111',
        'reality-opts': reality,
      };
      await edit({ action: 'save-node', sourceId, proxy: vless });
      const id = (proxy: object, source = 'base-nodes') =>
        nodeCatalog(stringify({ proxies: [proxy] }), source)[0]!.id;
      const nodeId = id(vless, sourceId);
      const details = await edit({ action: 'inspect-node', sourceId, nodeId });
      expect(JSON.parse(details.nodeDetails)).toEqual(vless);
      const hy = (name: string, fingerprint: string) => ({
        type: 'hysteria2',
        name,
        server: name + '.example.org',
        port: 443,
        password: 'fixture',
        fingerprint,
        udp: true,
      });
      const pins = [hy('alpha', 'ab'.repeat(32)), hy('beta', 'cd'.repeat(32))];
      for (const proxy of pins)
        await edit({ action: 'save-node', sourceId: 'base-nodes', proxy });
      await edit({
        action: 'save-subscription',
        profileId: t.profile.id,
        scope: 'subscription',
        name: 'own',
        sourceIds: ['base-nodes', sourceId],
        nodeIds: [nodeId],
        followSourceIds: ['base-nodes'],
        outputs: ['mihomo', 'uri'],
        autoRefresh: false,
        followNodeEdits: true,
      });
      const preview = await t.preview();
      const first = await t.confirm(preview.id);
      const read = async (path: string) => {
        const res = await fetch(t.origin + path);
        expect(res.status).toBe(200);
        return res.text();
      };
      const path = requirePath(first.body);
      const before = await read(path);
      expect(before).toBe(
        preview.outputs.find((o) => o.target === 'mihomo')!.content,
      );
      const initial = parse(before) as {
        proxies: Record<string, unknown>[];
        'proxy-groups': { proxies: string[] }[];
      };
      expect(initial.proxies.find((p) => p.name === 'private')).toMatchObject(
        vless,
      );
      for (const pin of pins) {
        expect(initial.proxies.find((p) => p.name === pin.name)).toMatchObject(
          pin,
        );
        expect(initial['proxy-groups'][0]!.proxies).toContain(pin.name);
      }
      expect(before).not.toContain('client-fingerprint');
      expect(await read(first.body.paths!.uri!)).toContain(
        'support-x25519mlkem768=true',
      );
      let expected = before;
      for (const p of pins) {
        // These fixtures reverse the ID-based order of the two nodes.
        const pin = 'ab' + '0'.repeat(61) + (p.name === 'alpha' ? '8' : '4');
        const replacement = { ...p, fingerprint: pin };
        await edit({
          action: 'save-node',
          sourceId: 'base-nodes',
          nodeId: id(p),
          proxy: replacement,
        });
        expected = expected.replace(p.fingerprint, pin);
        expect(await read(path)).toBe(expected);
        expect(
          (await t.preview()).outputs.find((o) => o.target === 'mihomo')!
            .content,
        ).toBe(expected);
        expect(await read(first.body.paths!.uri!)).toContain(
          'pinSHA256=' + pin,
        );
      }
      for (const profileId of shared) {
        const out = await t.request('/api/preview', { profileId });
        expect(out.status).toBe(200);
        const confirmed = await t.confirm(
          ((await out.json()) as { id: string }).id,
        );
        const content = await read(requirePath(confirmed.body));
        expect(content).not.toContain('private.example.org');
        expect(content).toContain('alpha.example.org');
        expect(content).toContain('beta.example.org');
      }
    } finally {
      await t.close();
    }
  });
  it('saves subscription sections independently and rejects unknown sections', async () => {
    const test = await setup();
    try {
      const edit = (section: string, fields: Record<string, unknown>) =>
        test.command({
          action: 'save-subscription',
          scope: 'subscription',
          profileId: test.profile.id,
          section,
          ...fields,
        });
      const read = async () => {
        const response = await test.request('/api/composition');
        const { documentJson } = (await response.json()) as {
          documentJson: string;
        };
        return (
          JSON.parse(documentJson) as { profiles: { id: string }[] }
        ).profiles.find((p) => p.id === test.profile.id);
      };
      const initial = await read();
      expect(
        (
          await edit('formats', {
            outputs: ['uri'],
            name: 'ignored',
            nodeIds: [],
          })
        ).status,
      ).toBe(200);
      expect(await read()).toEqual({ ...initial, outputs: ['uri'] });
      expect(
        (
          await edit('automatic', {
            autoRefresh: false,
            followNodeEdits: true,
            outputs: ['mihomo'],
          })
        ).status,
      ).toBe(200);
      expect(
        (await edit('name', { name: 'isolated', autoRefresh: true })).status,
      ).toBe(200);
      expect((await edit('other', {})).ok).toBe(false);
      expect(await read()).toEqual({
        ...initial,
        outputs: ['uri'],
        name: 'isolated',
        autoRefresh: false,
        followNodeEdits: true,
      });
    } finally {
      await test.close();
    }
  });
  it('follows only approved local edits across ID changes, keeping aliases and unrelated drafts isolated', async () => {
    const test = await setup();
    try {
      const initialRelease = await test.confirm((await test.preview()).id);
      const path = requirePath(initialRelease.body);
      const read = async () => (await fetch(test.origin + path)).text();
      const ids = nodeCatalog(template, 'base-nodes').map((n) => n.id);
      const settings = {
        action: 'save-subscription',
        scope: 'subscription',
        profileId: test.profile.id,
        name: 'follow',
        sourceIds: ['base-nodes'],
        nodeIds: ids,
        outputs: ['mihomo', 'uri'],
        autoRefresh: false,
        followNodeEdits: true,
      };
      expect((await test.command(settings)).status).toBe(200);
      const sort = {
        action: 'save-subscription-node-order',
        scope: 'subscription',
        profileId: test.profile.id,
      };
      expect(
        (await test.command({ ...sort, nodeOrder: [ids[0], ids[0]] })).ok,
      ).toBe(false);
      expect(
        (await test.command({ ...sort, nodeOrder: [ids[1], ids[0]] })).status,
      ).toBe(200);
      const metadata = {
        action: 'save-node-metadata',
        sourceId: 'base-nodes',
        nodeId: ids[1],
        name: 'second',
        tags: [],
      };
      expect((await test.command(metadata)).status).toBe(200);
      expect(await read()).not.toContain('second');
      await test.command({
        action: 'save-subscription-node-name',
        scope: 'subscription',
        profileId: test.profile.id,
        nodeId: ids[0],
        name: 'alias-one',
      });
      const confirmed = await test.confirm((await test.preview()).id);
      expect(confirmed.response.status).toBe(200);
      const uriPath = initialRelease.body.paths?.uri;
      expect(uriPath).toBeTruthy();
      const publishedUri = await (
        await fetch(test.origin + String(uriPath))
      ).text();
      expect(
        publishedUri
          .trim()
          .split(/\r?\n/u)
          .map((line) => new URL(line).hash),
      ).toEqual(['#second', '#alias-one']);
      const copied = await test.command({
        action: 'create-subscription',
        copyFrom: test.profile.id,
        name: 'manual sibling',
      });
      const sibling = ((await copied.json()) as { selectedProfileId: string })
        .selectedProfileId;
      const siblingPreview = await test.request('/api/preview', {
        profileId: sibling,
      });
      const siblingPath = requirePath(
        (
          await test.confirm(
            ((await siblingPreview.json()) as { id: string }).id,
          )
        ).body,
      );
      const siblingBefore = await (
        await fetch(test.origin + siblingPath)
      ).text();
      expect(
        (
          await test.command({
            action: 'save-client-setting',
            key: 'mixed-port',
            mode: 'override',
            value: 8898,
          })
        ).status,
      ).toBe(200);
      let nodeId = ids[0]!;
      for (const port of [8443, 9443]) {
        const proxy = {
          name: 'changed',
          type: 'ss',
          server: 'changed.example.com',
          port,
          cipher: 'aes-128-gcm',
          password: 'fake-next',
        };
        const response = await test.command({
          action: 'save-node',
          sourceId: 'base-nodes',
          nodeId,
          proxy,
        });
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
          report: { updates: [{ profileId: test.profile.id, ok: true }] },
        });
        const yaml = await read();
        expect(yaml).toContain('alias-one');
        expect(parse(yaml)).toMatchObject({
          proxies: [{ name: 'second' }, { name: 'alias-one' }],
          'proxy-groups': [{ proxies: ['second', 'alias-one'] }],
        });
        expect(yaml).toContain('changed.example.com');
        expect(yaml).toContain(String(port));
        expect(yaml).not.toContain('8898');
        nodeId = nodeCatalog(stringify({ proxies: [proxy] }), 'base-nodes')[0]!
          .id;
      }
      await test.command({ ...metadata, name: 'updated-two' });
      expect(await read()).toContain('updated-two');
      expect(await (await fetch(test.origin + siblingPath)).text()).toBe(
        siblingBefore,
      );
      await test.command({
        ...settings,
        nodeIds: [nodeId, ids[1]],
        followNodeEdits: false,
      });
      await test.command({ ...metadata, name: 'draft-only' });
      expect(await read()).not.toContain('draft-only');
    } finally {
      await test.close();
    }
  });
  it('publishes per-subscription node names in both formats and keeps current online content until confirmed', async () => {
    const test = await setup();
    try {
      const original = await test.confirm((await test.preview()).id);
      const originalPath = requirePath(original.body);
      const before = await (await fetch(test.origin + originalPath)).text();
      const nodeId = nodeCatalog(template, 'base-nodes')[0]!.id;
      expect(
        (
          await test.command({
            action: 'save-subscription-node-name',
            scope: 'subscription',
            profileId: test.profile.id,
            nodeId,
            name: '本订阅主用',
          })
        ).status,
      ).toBe(200);
      expect(await (await fetch(test.origin + originalPath)).text()).toBe(
        before,
      );
      const checked = await test.preview();
      const yaml = parse(
        checked.outputs.find((item) => item.target === 'mihomo')!.content,
      ) as {
        proxies: { name: string }[];
        'proxy-groups': { proxies: string[] }[];
      };
      expect(yaml.proxies.some((node) => node.name === '本订阅主用')).toBe(
        true,
      );
      expect(yaml['proxy-groups'][0]!.proxies).toContain('本订阅主用');
      expect(
        decodeURIComponent(
          checked.outputs.find((item) => item.target === 'uri')!.content,
        ),
      ).toContain('#本订阅主用');
      expect((await test.confirm(checked.id)).response.status).toBe(200);
      expect(await (await fetch(test.origin + originalPath)).text()).toContain(
        '本订阅主用',
      );
      await test.command({
        action: 'save-subscription-node-name',
        scope: 'subscription',
        profileId: test.profile.id,
        nodeId,
        name: '',
      });
      const restored = await test.preview();
      expect(
        restored.outputs.find((item) => item.target === 'mihomo')!.content,
      ).not.toContain('本订阅主用');
    } finally {
      await test.close();
    }
  });
  it('matches the post-save status digests to the console polling baseline', async () => {
    const test = await setup();
    try {
      const saved = await test.command({
        action: 'create-subscription',
        name: 'Local edit',
      });
      expect(saved.status).toBe(200);
      const sources = await test.request('/api/sources/status');
      const publications = await test.request('/api/publications');
      const poll = await test.request(
        '/api/console-state?view=changes&baseline=1&fresh=1',
      );
      expect(poll.headers.get('etag')).toBe(saved.headers.get('etag'));
      expect(await poll.json()).toMatchObject({
        updating: false,
        sourceDigest: sources.headers.get('x-state-digest'),
        publicationDigest: publications.headers.get('x-state-digest'),
      });
    } finally {
      await test.close();
    }
  });
  it('lets console reads and login bypass a held writer without accepting stale writes', async () => {
    let hold = false,
      entered: (() => void) | undefined,
      release: (() => void) | undefined;
    const enteredGate = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const test = await setup({
      prepareDraftGate: async () => {
        if (hold) {
          entered!();
          await gate;
        }
      },
    });
    try {
      const created = await test.command({
        action: 'create-subscription',
        name: 'temporary fixture',
      });
      const body = (await created.json()) as { selectedProfileId: string };
      const state = await test.request('/api/composition');
      const currentEtag = state.headers.get('etag');
      let snapshot: Response;
      for (let i = 0; ; i++) {
        snapshot = await test.request('/api/console-state');
        const data = (await snapshot.clone().json()) as { updating: boolean };
        if (snapshot.headers.get('etag') === currentEtag && !data.updating)
          break;
        if (i > 50) throw new Error('snapshot failed to warm');
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      const prior = (await snapshot.json()) as { revision: string };
      const compact = await test.request('/api/console-state?view=editor');
      expect(compact.headers.get('cache-control')).toBe('no-store');
      const editor = (await compact.json()) as {
        composition: { documentJson: string };
        revision: string;
      };
      expect(editor.revision).toBe(prior.revision);
      expect(editor.composition).not.toHaveProperty('content');
      expect(editor.composition.documentJson).not.toContain('fake-one');
      const group = (
        JSON.parse(editor.composition.documentJson) as {
          trafficRuleGroups: [{ id: string; ruleCount: number }];
        }
      ).trafficRuleGroups[0];
      expect(group).not.toHaveProperty('rules');
      expect(group.ruleCount).toBe(1);
      const groupPath =
        '/api/console-state?view=group&group=' + encodeURIComponent(group.id);
      expect((await fetch(test.origin + groupPath)).status).toBe(401);
      const groupResponse = await test.request(groupPath);
      expect(groupResponse.headers.get('cache-control')).toBe('no-store');
      expect(await groupResponse.text()).toContain('example.com');
      for (const view of ['overview', 'changes']) {
        const response = await test.request(
          '/api/console-state?fresh=1&view=' + view,
        );
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('content-encoding')).toBeNull();
        const data = (await response.json()) as Record<string, unknown>;
        expect(data.revision).toBe(prior.revision);
        expect(Object.keys(data).sort()).toEqual([
          ...(view === 'overview' ? ['overview'] : []),
          'revision',
          'sections',
          'updating',
        ]);
        if (view === 'overview')
          expect(data.overview).toContainEqual(
            expect.objectContaining({ name: 'temporary fixture' }),
          );
      }
      const script = async (encoding: string, tag?: string) =>
        fetch(test.origin + '/app.js', {
          headers: {
            'accept-encoding': encoding,
            ...(tag ? { 'if-none-match': tag } : {}),
          },
        });
      const raw = await (await script('identity')).text();
      for (const coding of ['br', 'gzip']) {
        const asset = await script(coding);
        expect(asset.headers.get('vary')).toBe('Accept-Encoding');
        expect(asset.headers.get('content-encoding')).toBe(coding);
        expect(await asset.text()).toBe(raw);
        expect((await script(coding, asset.headers.get('etag')!)).status).toBe(
          304,
        );
      }
      expect(
        (await script('gzip;q=0, br;q=0')).headers.get('content-encoding'),
      ).toBeNull();
      expect((await fetch(test.origin + '/api/console-state')).status).toBe(
        401,
      );
      const grantResponse = await test.request('/api/access/keys', {
        name: 'cache authorization fixture',
        kind: 'api',
        scopes: ['read'],
      });
      const grant = (await grantResponse.json()) as {
        id: string;
        secret: string;
      };
      expect(
        (
          await fetch(test.origin + '/api/console-state', {
            headers: { authorization: 'Bearer ' + grant.secret },
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await fetch(test.origin + groupPath, {
            headers: {
              authorization: 'Bearer ' + grant.secret,
              'if-match': '"stale"',
            },
          })
        ).status,
      ).toBe(412);
      await test.request('/api/access/keys/' + grant.id, undefined, 'DELETE');
      expect(
        (
          await fetch(test.origin + '/api/console-state', {
            headers: { authorization: 'Bearer ' + grant.secret },
          })
        ).status,
      ).toBe(401);
      hold = true;
      const deletion = test.request('/api/composition', {
        action: 'delete-subscription',
        scope: 'subscription',
        profileId: body.selectedProfileId,
        confirmStopped: true,
      });
      await Promise.race([
        enteredGate,
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('writer did not enter fixture gate')),
            1500,
          ),
        ),
      ]);
      const quick = await Promise.race([
        Promise.all([
          test.request('/api/console-state'),
          test.request('/api/composition'),
          test.request('/api/auth/login', { key: test.adminToken }),
        ]),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('read waited for writer')), 1000),
        ),
      ]);
      expect(quick.map((response) => response.status)).toEqual([200, 200, 200]);
      expect(quick[2].headers.get('server-timing')).toContain('login;dur=');
      const cached = (await quick[0].json()) as {
        revision: string;
        updating: boolean;
      };
      expect(cached).toMatchObject({
        revision: prior.revision,
        updating: true,
      });
      const staleWrite = test.request('/api/composition', {
        action: 'save-client-setting',
        key: 'mixed-port',
        mode: 'override',
        value: 8898,
      });
      release!();
      expect((await deletion).status).toBe(200);
      expect((await staleWrite).status).toBe(412);
      const untouched = await test.request('/api/composition');
      expect(await untouched.text()).not.toContain('8898');
    } finally {
      release?.();
      await test.close();
    }
  });
  it('uses a fixed public origin for initial, existing and newly created links without changing credentials', async () => {
    const publicOrigin = 'https://share.example.net';
    const test = await setup({ subscriptionOrigin: publicOrigin });
    try {
      const published = await test.confirm((await test.preview()).id);
      expect(published.response.status).toBe(200);
      expect(published.body.url).toBe(
        publicOrigin + requirePath(published.body),
      );
      expect(published.body.urls?.uri).toBe(
        publicOrigin + published.body.paths!.uri!,
      );
      const before = await (
        await fetch(test.origin + requirePath(published.body))
      ).text();
      const existing = await test.request(
        '/api/links?profileId=' + test.profile.id,
      );
      const listed = (await existing.json()) as {
        links: {
          id: string;
          path: string;
          url: string;
          paths: Record<string, string>;
          urls: Record<string, string>;
        }[];
      };
      const first = listed.links[0]!;
      expect(first.url).toBe(published.body.url);
      const spoofed = await fetch(
        test.origin + '/api/links?profileId=' + test.profile.id,
        {
          headers: {
            authorization: 'Bearer ' + test.adminToken,
            host: 'attacker.example',
            'x-forwarded-host': 'attacker.example',
            'x-forwarded-proto': 'http',
          },
        },
      );
      const spoofedLinks = (await spoofed.json()) as typeof listed;
      expect(spoofedLinks.links[0]!.url).toBe(first.url);
      const created = await test.request('/api/links', {
        profileId: test.profile.id,
        targets: ['uri', 'mihomo'],
      });
      const link = (await created.json()) as typeof first;
      expect(created.status).toBe(201);
      expect(link.url).toBe(publicOrigin + link.path);
      expect(Object.keys(link.urls).sort()).toEqual(['mihomo', 'uri']);
      for (const format of ['mihomo', 'uri'])
        expect(link.urls[format]).toBe(publicOrigin + link.paths[format]!);
      const legacy = await test.request('/api/tokens', {
        profileId: test.profile.id,
        target: 'uri',
      });
      const legacyLink = (await legacy.json()) as typeof first;
      expect(legacyLink.url).toBe(publicOrigin + legacyLink.paths.uri!);
      expect(
        await (await fetch(test.origin + requirePath(published.body))).text(),
      ).toBe(before);
      await test.request(
        '/api/tokens/' + link.id + '?profileId=' + test.profile.id,
        undefined,
        'DELETE',
      );
      expect((await fetch(test.origin + link.path)).status).toBe(404);
      const revoked = (await (
        await test.request('/api/links?profileId=' + test.profile.id)
      ).json()) as { links: { id: string; url?: string; urls?: unknown }[] };
      expect(
        revoked.links.find((item) => item.id === link.id),
      ).not.toHaveProperty('url');
      expect(
        revoked.links.find((item) => item.id === link.id),
      ).not.toHaveProperty('urls');
    } finally {
      await test.close();
    }
  });
  it('changes only the link origin across a restart and preserves online content and authorization', async () => {
    const test = await setup({
      subscriptionOrigin: 'https://old-share.example.net',
    });
    let restarted: Awaited<ReturnType<typeof createUnifiedServer>> | undefined;
    let stopped = false;
    try {
      const published = await test.confirm((await test.preview()).id);
      const path = requirePath(published.body);
      const before = await (await fetch(test.origin + path)).text();
      await test.close();
      stopped = true;
      restarted = await createUnifiedServer({
        configDirectory: test.config,
        dataDirectory: test.data,
        adminToken: test.adminToken,
        subscriptionOrigin: 'https://new-share.example.net',
      });
      await new Promise<void>((done) =>
        restarted!.listen(0, '127.0.0.1', done),
      );
      const address = restarted.address();
      if (!address || typeof address === 'string')
        throw new Error('missing address');
      const origin = 'http://127.0.0.1:' + String(address.port);
      const listed = await fetch(
        origin + '/api/links?profileId=' + test.profile.id,
        { headers: { authorization: 'Bearer ' + test.adminToken } },
      );
      const body = (await listed.json()) as {
        links: { path: string; url: string }[];
      };
      expect(body.links[0]!.path).toBe(path);
      expect(body.links[0]!.url).toBe('https://new-share.example.net' + path);
      expect(await (await fetch(origin + path)).text()).toBe(before);
    } finally {
      if (restarted)
        await new Promise<void>((done) => restarted!.close(() => done()));
      if (!stopped) await test.close();
    }
  });
  it('can detach an unavailable URL source using its matching encrypted snapshot while leaving online content unchanged', async () => {
    const test = await setup();
    try {
      const published = await test.confirm((await test.preview()).id);
      const path = requirePath(published.body);
      const before = await (await fetch(test.origin + path)).text();
      const source = {
        id: 'base-nodes',
        name: 'unavailable',
        priority: 100,
        type: 'url' as const,
        url: 'https://127.0.0.1/unavailable',
      };
      test.document.sources = [source];
      await writeFile(
        join(test.config, 'subweave.yaml'),
        stringify(test.document),
      );
      const runtime = await openLocalRuntime(test.data);
      try {
        await runtime.snapshots.put({
          id: 'delete-fixture',
          sourceId: source.id,
          fetchedAt: new Date().toISOString(),
          requestedUrl: source.url,
          finalUrl: source.url,
          contentHash: 'fixture',
          content: template,
        });
      } finally {
        runtime.snapshots.close();
        runtime.database.close();
      }
      // Direct fixture changes require reading the new ETag before sending a command.
      const state = await test.request('/api/composition');
      // The setup command helper has an old ETag after our fixture edit; prove
      // stale writes are rejected, then use the existing root credential safely.
      expect(
        (
          await test.command({
            action: 'delete-source',
            sourceId: source.id,
            detach: true,
          })
        ).status,
      ).toBe(412);
      const token = (
        await readFile(join(test.data, 'admin.token'), 'utf8')
      ).trim();
      const deleted = await fetch(test.origin + '/api/composition', {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + token,
          'content-type': 'application/json',
          'if-match': state.headers.get('etag')!,
        },
        body: JSON.stringify({
          action: 'delete-source',
          sourceId: source.id,
          detach: true,
        }),
      });
      expect(deleted.status).toBe(200);
      const document = JSON.parse(
        ((await deleted.json()) as { documentJson: string }).documentJson,
      ) as ProjectDocument;
      expect(document.sources).toEqual([]);
      expect(
        document.profiles.find((p) => p.id === test.profile.id)!.nodeSelection!
          .nodeIds,
      ).toEqual([]);
      expect(await (await fetch(test.origin + path)).text()).toBe(before);
    } finally {
      await test.close();
    }
  });
  it('reports duplicate node tags without deleting raw rows or leaking credentials, and recalculates after changes', async () => {
    const test = await setup();
    try {
      const source = {
        id: 'external',
        name: '外部',
        type: 'url' as const,
        priority: -1000,
        url: 'https://127.0.0.1/fixture',
        conflictPolicy: 'ip' as const,
      };
      test.document.sources.push(source);
      test.document.profiles
        .find((profile) => profile.common)!
        .sourceIds!.values.push(source.id);
      await writeFile(
        join(test.config, 'subweave.yaml'),
        stringify(test.document),
      );
      const runtime = await openLocalRuntime(test.data);
      try {
        await runtime.snapshots.put({
          id: 'fixture',
          sourceId: source.id,
          fetchedAt: new Date().toISOString(),
          finalUrl: source.url,
          requestedUrl: source.url,
          contentHash: 'fixture',
          content:
            'proxies: [{name: Duplicate, type: ss, server: one.example.com, port: 8443, cipher: aes-128-gcm, password: do-not-expose}]',
        });
      } finally {
        runtime.snapshots.close();
        runtime.database.close();
      }
      const response = await test.request('/api/sources/status');
      const body = await response.text();
      expect(response.status).toBe(200);
      expect(body).not.toContain('do-not-expose');
      const status = JSON.parse(body) as {
        sources: { id: string; nodes: { id: string }[] }[];
        nodeConflicts: { nodeId: string; winnerNames: string[] }[];
      };
      expect(
        status.sources.find((item) => item.id === source.id)?.nodes,
      ).toHaveLength(1);
      expect(status.nodeConflicts).toHaveLength(1);
      expect(status.nodeConflicts[0]?.winnerNames).toEqual(['one']);
      const owned = test.document.sources[0]!;
      owned.disabledNodeIds = [nodeCatalog(template, owned.id)[0]!.id];
      await writeFile(
        join(test.config, 'subweave.yaml'),
        stringify(test.document),
      );
      const next = (await (
        await test.request('/api/sources/status')
      ).json()) as { nodeConflicts: unknown[] };
      expect(next.nodeConflicts).toEqual([]);
    } finally {
      await test.close();
    }
  });
  it('reports a committed publication separately from failed first-link creation', async () => {
    const test = await setup();
    try {
      const candidate = await test.preview();
      const database = new DatabaseSync(join(test.data, 'subweave.sqlite'));
      try {
        database.exec(
          "CREATE TRIGGER fail_new_link BEFORE INSERT ON distribution_tokens BEGIN SELECT RAISE(ABORT, 'link failure fixture'); END;",
        );
      } finally {
        database.close();
      }
      const confirmed = await test.confirm(candidate.id);
      expect(confirmed.response.status).toBe(200);
      expect(confirmed.body.releaseId).toBeTruthy();
      expect(confirmed.body.warnings?.join()).toContain('链接');
      const pubs = (await (await test.request('/api/publications')).json()) as {
        publications: { activeReleaseId: string | null }[];
      };
      expect(pubs.publications[0]?.activeReleaseId).toBe(
        confirmed.body.releaseId,
      );
      const repairDatabase = new DatabaseSync(
        join(test.data, 'subweave.sqlite'),
      );
      try {
        repairDatabase.exec('DROP TRIGGER fail_new_link');
      } finally {
        repairDatabase.close();
      }
      const link = await test.request('/api/links', {
        profileId: test.profile.id,
        targets: ['mihomo'],
      });
      expect(link.status).toBe(201);
      const created = (await link.json()) as { path: string };
      expect((await fetch(test.origin + created.path)).status).toBe(200);
    } finally {
      await test.close();
    }
  });
  it('explicitly reports partial deletion and permits safe retry after final rename failure', async () => {
    const test = await setup({ autoRefresh: true, failFinalCommit: true });
    try {
      const first = await test.confirm((await test.preview()).id);
      const command = {
        action: 'delete-subscription',
        scope: 'subscription',
        profileId: test.profile.id,
        confirmStopped: true,
      };
      const partial = await test.command(command);
      expect(partial.status).toBe(409);
      const body = (await partial.json()) as {
        onlineStateChanged?: boolean;
        error?: string;
      };
      expect(body.onlineStateChanged).toBe(true);
      expect(body.error).toContain('草稿删除未完成');
      expect((await test.request('/api/tasks/refresh', {})).status).toBe(200);
      expect((await fetch(test.origin + requirePath(first.body))).status).toBe(
        404,
      );
      expect(
        (await readdir(test.config)).filter((name) =>
          name.startsWith('.subweave-'),
        ),
      ).toHaveLength(0);
      expect((await test.command(command)).status).toBe(200);
      const database = new DatabaseSync(join(test.data, 'subweave.sqlite'), {
        readOnly: true,
      });
      try {
        const row = database
          .prepare(
            'SELECT previous_release_id FROM publication_pointers WHERE publication_id = ?',
          )
          .get(test.profile.publicationId ?? test.document.publicationId);
        expect(row).toBeUndefined();
      } finally {
        database.close();
      }
      expect((await fetch(test.origin + requirePath(first.body))).status).toBe(
        404,
      );
    } finally {
      await test.close();
    }
  });
  it('keeps online content and credentials when deletion cannot stage its draft write', async () => {
    const test = await setup({ autoRefresh: true });
    try {
      const confirmed = await test.confirm((await test.preview()).id);
      const path = requirePath(confirmed.body);
      await writeFile(
        join(test.data, 'project-revisions'),
        'failure fixture: not a directory',
      );
      const removed = await test.command({
        action: 'delete-subscription',
        scope: 'subscription',
        profileId: test.profile.id,
        confirmStopped: true,
      });
      expect(removed.ok).toBe(false);
      expect((await fetch(test.origin + path)).status).toBe(200);
      expect(
        parse(
          await readFile(join(test.config, 'subweave.yaml'), 'utf8'),
        ) as ProjectDocument,
      ).toHaveProperty('profiles');
      const pubs = (await (await test.request('/api/publications')).json()) as {
        publications: { refreshing: boolean }[];
      };
      expect(pubs.publications[0]?.refreshing).toBe(true);
    } finally {
      await test.close();
    }
  });
  it('rolls back the deletion if token removal fails', async () => {
    const test = await setup({ autoRefresh: true });
    try {
      const confirmed = await test.confirm((await test.preview()).id);
      const database = new DatabaseSync(join(test.data, 'subweave.sqlite'));
      try {
        database.exec(
          "CREATE TRIGGER fail_revoke BEFORE DELETE ON distribution_tokens BEGIN SELECT RAISE(ABORT, 'failure fixture'); END;",
        );
      } finally {
        database.close();
      }
      const removed = await test.command({
        action: 'delete-subscription',
        scope: 'subscription',
        profileId: test.profile.id,
        confirmStopped: true,
      });
      expect(removed.ok).toBe(false);
      expect(
        (await fetch(test.origin + requirePath(confirmed.body))).status,
      ).toBe(200);
      const pubs = (await (await test.request('/api/publications')).json()) as {
        publications: { refreshing: boolean }[];
      };
      expect(pubs.publications[0]?.refreshing).toBe(true);
    } finally {
      await test.close();
    }
  });
  it('allows emergency stop but not recovery of an orphaned legacy publication', async () => {
    const test = await setup();
    try {
      const first = await test.confirm((await test.preview()).id);
      const publicationId =
        test.profile.publicationId ?? test.document.publicationId;
      test.document.profiles = test.document.profiles.filter((p) => p.common);
      test.document.defaultProfile = test.document.commonProfileId!;
      await writeFile(
        join(test.config, 'subweave.yaml'),
        stringify(test.document),
      );
      const status = async (): Promise<unknown> =>
        (
          await test.request('/api/publications?publicationId=' + publicationId)
        ).json();
      expect(await status()).toMatchObject({
        publications: [{ id: publicationId }],
        history: [],
      });
      expect(
        (
          await test.request('/api/publications', {
            publicationId,
            expectedReleaseId: first.body.releaseId,
            releaseId: null,
          })
        ).status,
      ).toBe(200);
      expect(await status()).toEqual({ publications: [], history: [] });
      expect(
        (
          await test.request('/api/publications', {
            publicationId,
            expectedReleaseId: null,
            releaseId: first.body.releaseId,
          })
        ).status,
      ).toBe(409);
      expect((await fetch(test.origin + requirePath(first.body))).status).toBe(
        404,
      );
    } finally {
      await test.close();
    }
  });
  it('invalidates a candidate after stopping and restoring the same release', async () => {
    const test = await setup({ autoRefresh: true });
    try {
      const first = await test.confirm((await test.preview()).id);
      const candidate = await test.preview();
      const publicationId =
        test.profile.publicationId ?? test.document.publicationId;
      expect(
        (
          await test.request('/api/publications', {
            publicationId,
            expectedReleaseId: first.body.releaseId,
            releaseId: null,
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await test.request('/api/publications', {
            publicationId,
            expectedReleaseId: null,
            releaseId: first.body.releaseId,
          })
        ).status,
      ).toBe(200);
      const stale = await test.confirm(candidate.id);
      expect(stale.response.ok).toBe(false);
      const pubs = (await (await test.request('/api/publications')).json()) as {
        publications: { refreshing: boolean }[];
      };
      expect(pubs.publications[0]?.refreshing).toBe(false);
    } finally {
      await test.close();
    }
  });
  it('allows one confirmation only when unchanged-output requests arrive concurrently', async () => {
    const test = await setup();
    try {
      await test.confirm((await test.preview()).id);
      const candidate = await test.preview();
      await Promise.all(
        Array.from({ length: 4 }, async () =>
          (await test.request('/api/composition')).text(),
        ),
      );
      const confirmed = await Promise.all(
        Array.from({ length: 4 }, () => test.confirm(candidate.id)),
      );
      expect(confirmed.filter((item) => item.response.ok)).toHaveLength(1);
    } finally {
      await test.close();
    }
  });
  it('atomically cancels refresh approval when deleting an auto-updating output', async () => {
    const test = await setup({ autoRefresh: true });
    try {
      const confirmed = await test.confirm((await test.preview()).id);
      expect(confirmed.response.status).toBe(200);
      const removed = await test.command({
        action: 'delete-subscription',
        scope: 'subscription',
        profileId: test.profile.id,
        confirmStopped: true,
      });
      expect(removed.status).toBe(200);
      expect((await test.request('/api/tasks/refresh', {})).status).toBe(200);
      const publications = (await (
        await test.request('/api/publications')
      ).json()) as {
        publications: { activeReleaseId: string | null; refreshing: boolean }[];
      };
      expect(publications.publications).toEqual([]);
      expect(
        (await fetch(test.origin + requirePath(confirmed.body))).status,
      ).toBe(404);
    } finally {
      await test.close();
    }
  });
  it('keeps configuration repair available when one inheritance chain is broken', async () => {
    const test = await setup();
    try {
      const broken = structuredClone(test.document);
      broken.profiles.find((item) => item.common)!.extends = [test.profile.id];
      await writeFile(join(test.config, 'subweave.yaml'), stringify(broken));
      const response = await test.request('/api/composition');
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        content: string;
        resolvedJson: string;
        resolutionErrors: { profileId: string }[];
      };
      expect(body.content).toContain('commonProfileId');
      expect(JSON.parse(body.resolvedJson)).toEqual({});
      expect(body.resolutionErrors).toHaveLength(2);
      expect((await test.request('/api/backups')).status).toBe(200);
    } finally {
      await test.close();
    }
  });
  it('isolates a damaged remote cache from healthy source metadata', async () => {
    const test = await setup();
    try {
      test.document.sources.push({
        id: 'bad-cache',
        name: 'Damaged',
        priority: 1,
        type: 'url',
        url: 'https://example.com/subscription',
      });
      await writeFile(
        join(test.config, 'subweave.yaml'),
        stringify(test.document),
      );
      const database = new DatabaseSync(join(test.data, 'subweave.sqlite'));
      try {
        database
          .prepare(
            'INSERT INTO source_snapshots (source_id, snapshot_id, envelope) VALUES (?, ?, ?)',
          )
          .run('bad-cache', 'test', '{}');
      } finally {
        database.close();
      }
      const response = await test.request('/api/sources/status');
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        sources: { id: string; nodes: unknown[] | null; error?: string }[];
      };
      expect(
        body.sources.find((item) => item.id === 'base-nodes')?.nodes,
      ).toHaveLength(2);
      expect(
        body.sources.find((item) => item.id === 'bad-cache'),
      ).toMatchObject({
        nodes: null,
      });
      expect(
        body.sources.find((item) => item.id === 'bad-cache')?.error,
      ).toContain('缓存无法读取');
    } finally {
      await test.close();
    }
  });
  it('rejects oversized projects without changing the saved configuration', async () => {
    const test = await setup();
    try {
      const before = await readFile(join(test.config, 'subweave.yaml'), 'utf8');
      const response = await test.request(
        '/api/project',
        { content: ' '.repeat(8 * 1024 * 1024 + 1) },
        'PUT',
      );
      expect(response.status).toBe(400);
      expect(await response.text()).toContain('8 MiB');
      expect(await readFile(join(test.config, 'subweave.yaml'), 'utf8')).toBe(
        before,
      );
    } finally {
      await test.close();
    }
  });
  it('publishes exactly the checked source snapshot and rejects reusing a candidate', async () => {
    const test = await setup({ file: true });
    try {
      const preview = await test.preview();
      await writeFile(
        join(test.config, 'nodes.yaml'),
        template.replace('fake-one', 'unapproved-new-secret'),
      );
      const confirmed = await test.confirm(preview.id);
      expect(confirmed.response.status).toBe(200);
      expect(confirmed.body.path).toBeTruthy();
      const response = await fetch(test.origin + requirePath(confirmed.body));
      expect(response.status).toBe(200);
      const content = await response.text();
      expect(content).toContain('fake-one');
      expect(content).not.toContain('unapproved-new-secret');
      expect((await test.confirm(preview.id)).response.status).toBe(400);
    } finally {
      await test.close();
    }
  });

  it('blocks stale checked drafts without changing the existing online result', async () => {
    const test = await setup();
    try {
      const first = await test.confirm((await test.preview()).id);
      const before = await (
        await fetch(test.origin + requirePath(first.body))
      ).text();
      const preview = await test.preview();
      const saved = await test.command({
        action: 'save-client-setting',
        key: 'mixed-port',
        mode: 'override',
        value: 8899,
      });
      expect(saved.status).toBe(200);
      expect((await test.confirm(preview.id)).response.status).toBe(412);
      expect(
        await (await fetch(test.origin + requirePath(first.body))).text(),
      ).toBe(before);
    } finally {
      await test.close();
    }
  });

  it('persists recoverable encrypted links and enforces format, publication and revocation boundaries', async () => {
    const test = await setup();
    try {
      await test.confirm((await test.preview()).id);
      const created = await test.request('/api/links', {
        profileId: test.profile.id,
        targets: ['mihomo'],
        note: '仅配置',
      });
      expect(created.status).toBe(201);
      const link = (await created.json()) as { id: string; path: string };
      expect((await fetch(test.origin + link.path)).status).toBe(200);
      expect(
        (await fetch(test.origin + link.path + '?format=uri')).status,
      ).toBe(404);
      expect((await fetch(test.origin + link.path + '/another')).status).toBe(
        404,
      );
      const links = (await (
        await test.request(`/api/links?profileId=${test.profile.id}`)
      ).json()) as { links: { id: string; path?: string }[] };
      expect(links.links.find((item) => item.id === link.id)?.path).toBe(
        link.path,
      );
      const token = link.path.split('/')[2];
      expect(token).toBeTruthy();
      expect(link.path).toMatch(/^\/s\/[A-Za-z0-9_-]+$/u);
      const downloaded = await fetch(test.origin + link.path);
      expect(downloaded.headers.get('content-disposition')).toBe(
        'attachment; filename="clash.yaml"',
      );
      expect(downloaded.headers.get('x-subweave-release')).toBeNull();
      const files = await readFile(join(test.data, 'subweave.sqlite'));
      expect(files.includes(Buffer.from(token!))).toBe(false);
      const etag =
        (await fetch(test.origin + link.path)).headers.get('etag') ?? '';
      expect(
        (
          await test.request(
            `/api/tokens/${link.id}?profileId=${test.profile.id}`,
            undefined,
            'DELETE',
          )
        ).status,
      ).toBe(200);
      const revoked = await fetch(test.origin + link.path, {
        headers: { 'if-none-match': etag },
      });
      expect(revoked.status).toBe(404);
      expect(revoked.headers.get('cache-control')).toBe('no-store');
    } finally {
      await test.close();
    }
  });

  it('allows URI-only outputs without requiring unrelated route or policy dependencies', async () => {
    const test = await setup({ nodeOnly: true });
    try {
      const preview = await test.preview();
      expect(preview.outputs.map((item) => item.target)).toEqual(['uri']);
      const confirmed = await test.confirm(preview.id);
      expect(confirmed.response.status).toBe(200);
      const response = await fetch(test.origin + requirePath(confirmed.body));
      expect(response.status).toBe(200);
      const content = await response.text();
      expect(content.split('\n').filter(Boolean)).toHaveLength(2);
      expect(content).not.toContain('DOMAIN');
    } finally {
      await test.close();
    }
  });

  it('retains identical files used by a second subscription, then removes the last copy', async () => {
    const test = await setup();
    try {
      const first = await test.confirm((await test.preview()).id);
      const copy = await test.command({
        action: 'create-subscription',
        name: 'copy',
        copyFrom: test.profile.id,
      });
      const { selectedProfileId } = (await copy.json()) as {
        selectedProfileId: string;
      };
      expect(selectedProfileId).toBeTruthy();
      const preview = await test.request('/api/preview', {
        profileId: selectedProfileId,
      });
      const second = await test.confirm(
        ((await preview.json()) as { id: string }).id,
      );
      const secondPath = requirePath(second.body);
      const download = () => fetch(test.origin + secondPath);
      expect(await (await download()).text()).toBe(
        await (await fetch(test.origin + requirePath(first.body))).text(),
      );
      const remove = (profileId: string) =>
        test.command({
          action: 'delete-subscription',
          scope: 'subscription',
          profileId,
          confirmStopped: true,
        });
      const pending = await test.preview();
      expect((await remove(test.profile.id)).status).toBe(200);
      expect((await test.confirm(pending.id)).response.ok).toBe(false);
      expect((await download()).status).toBe(200);
      const publicationId =
        test.profile.publicationId ?? test.document.publicationId;
      const status = await test.request(
        '/api/publications?publicationId=' + publicationId,
      );
      expect(await status.json()).toMatchObject({ history: [] });
      for (const releaseId of [null, first.body.releaseId])
        expect(
          (
            await test.request('/api/publications', {
              publicationId,
              expectedReleaseId: null,
              releaseId,
            })
          ).ok,
        ).toBe(false);
      expect((await remove(selectedProfileId)).status).toBe(200);
      const db = new DatabaseSync(join(test.data, 'subweave.sqlite'), {
        readOnly: true,
      });
      try {
        for (const table of [
          'distribution_tokens',
          'approved_projects',
          'publication_pointers',
          'releases',
          'pending_artifact_cleanup',
        ])
          expect(db.prepare('SELECT 1 FROM ' + table).get()).toBeUndefined();
      } finally {
        db.close();
      }
      expect(
        (
          await readdir(join(test.data, 'artifacts'), {
            recursive: true,
            withFileTypes: true,
          })
        ).filter((file) => file.isFile()),
      ).toEqual([]);
    } finally {
      await test.close();
    }
  });
  it('deletes only the chosen subscription and revokes its links while retaining common resources', async () => {
    const test = await setup();
    try {
      const confirmed = await test.confirm((await test.preview()).id);
      const removed = await test.command({
        action: 'delete-subscription',
        scope: 'subscription',
        profileId: test.profile.id,
        confirmStopped: true,
      });
      expect(removed.status).toBe(200);
      const state = (await removed.json()) as { documentJson: string };
      const document = JSON.parse(state.documentJson) as ProjectDocument;
      expect(document.profiles).toHaveLength(1);
      expect(document.profiles[0]?.common).toBe(true);
      expect(document.sources).toHaveLength(1);
      expect(
        (await fetch(test.origin + requirePath(confirmed.body))).status,
      ).toBe(404);
      expect(
        parse(await readFile(join(test.config, 'subweave.yaml'), 'utf8')),
      ).toHaveProperty('commonProfileId');
    } finally {
      await test.close();
    }
  });
});
