import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import {
  createCommonConfiguration,
  importBaseConfiguration,
  nodeCatalog,
  type ProjectDocument,
} from '@subweave/project';
import { createUnifiedServer } from './all.js';
import { ensureLocalInstallation } from './initialize.js';
import { EDIT_CATALOG } from './edit-catalog.js';

interface Envelope<T> {
  status: number;
  etag: string | null;
  body: T;
}
interface Composition {
  documentJson: string;
  selectedProfileId?: string;
  importPreview?: { digest: string };
}
const fixture =
  'proxies: [{name: first, type: ss, server: first.example.com, port: 443, cipher: aes-128-gcm, password: fixture-only}]\nproxy-groups: [{name: Main, type: select, proxies: [first]}]\nrules: ["MATCH,Main"]\n';

describe('official MCP client management workflow', () => {
  it('discovers commands and manages drafts, multiple subscriptions, release CAS, links, backups and keys entirely through MCP', async () => {
    const root = await mkdtemp(join(tmpdir(), 'subweave-mcp-workflow-'));
    const config = join(root, 'config'),
      data = join(root, 'data');
    const installation = await ensureLocalInstallation(config, data);
    await writeFile(
      installation.projectPath,
      stringify(
        createCommonConfiguration(importBaseConfiguration(fixture).document),
      ),
    );
    const server = await createUnifiedServer({
      configDirectory: config,
      dataDirectory: data,
      adminToken: installation.adminToken,
      subscriptionOrigin: 'https://share.example.net',
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('missing address');
    const origin = 'http://127.0.0.1:' + String(address.port);
    // One host-local bootstrap grant. All subsequent management goes through MCP.
    const created = await fetch(origin + '/api/access/keys', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + installation.adminToken,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        name: 'isolated MCP acceptance',
        kind: 'api',
        scopes: ['read', 'write', 'publish', 'security'],
      }),
    });
    expect(created.status).toBe(201);
    const credential = (await created.json()) as { secret: string };
    const client = new Client({
      name: 'subweave-acceptance',
      version: '1.0.0',
    });
    const transport = new StreamableHTTPClientTransport(
      new URL(origin + '/mcp'),
      {
        requestInit: {
          headers: { authorization: 'Bearer ' + credential.secret },
        },
      },
    );
    let etag: string | undefined;
    const api = async <T = Record<string, unknown>>(
      method: string,
      path: string,
      body?: Record<string, unknown>,
      expected = 200,
      match = etag,
    ) => {
      const result = await client.callTool({
        name: 'subweave_api_request',
        arguments: {
          method,
          path,
          ...(body ? { body } : {}),
          ...(match ? { etag: match } : {}),
        },
      });
      const text = result.content.find((item) => item.type === 'text');
      if (!text) throw new Error('missing MCP response');
      const envelope = JSON.parse(text.text) as Envelope<T>;
      expect(envelope.status, method + ' ' + path + ': ' + text.text).toBe(
        expected,
      );
      expect(result.isError ?? false).toBe(expected >= 400);
      if (envelope.etag) etag = envelope.etag;
      return envelope.body;
    };
    let document: ProjectDocument;
    const edit = async (body: Record<string, unknown>) => {
      const result = await api<Composition>('POST', '/api/composition', body);
      document = JSON.parse(result.documentJson) as ProjectDocument;
      return result;
    };
    try {
      await client.connect(transport);
      await client.ping();
      expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          'subweave_api_catalog',
          'subweave_edit_catalog',
          'subweave_api_request',
          'subweave_read',
        ]),
      );
      const catalog = await client.callTool({
        name: 'subweave_edit_catalog',
        arguments: { action: 'save-subscription' },
      });
      expect(JSON.stringify(catalog)).toContain('followSourceIds');
      await expect(
        client.callTool({
          name: 'subweave_edit_catalog',
          arguments: { action: 'not-a-command' },
        }),
      ).rejects.toThrow();
      for (const resource of [
        'overview',
        'sources',
        'nodes',
        'policies',
        'rule-groups',
        'rules',
        'settings',
        'subscriptions',
      ]) {
        const page = await client.callTool({
          name: 'subweave_read',
          arguments: { resource, limit: 1 },
        });
        expect(page.isError ?? false).toBe(false);
        const text = page.content.find((item) => item.type === 'text');
        expect(text).toBeDefined();
        const envelope = JSON.parse(text!.text) as Envelope<{
          items?: unknown[];
        }>;
        expect(envelope.status).toBe(200);
        expect(envelope.etag).toBeTruthy();
        expect(envelope.body.items?.length ?? 0).toBeLessThanOrEqual(1);
        expect(JSON.stringify(envelope.body)).not.toContain('fixture-only');
        etag = envelope.etag ?? etag;
      }
      await expect(
        client.callTool({
          name: 'subweave_read',
          arguments: { resource: 'nodes', limit: 101 },
        }),
      ).rejects.toThrow();
      const receipt = await client.callTool({
        name: 'subweave_api_request',
        arguments: {
          method: 'POST',
          path: '/api/composition',
          compact: true,
          etag,
          body: {
            action: 'save-client-setting',
            key: 'mixed-port',
            mode: 'override',
            value: 7890,
          },
        },
      });
      expect(receipt.isError ?? false).toBe(false);
      const receiptText = receipt.content.find((item) => item.type === 'text');
      const saved = JSON.parse(receiptText!.text) as Envelope<{
        compact: boolean;
        documentJson?: string;
      }>;
      expect(saved.body.compact).toBe(true);
      expect(saved.body).not.toHaveProperty('documentJson');
      etag = saved.etag ?? etag;
      await api('GET', '/api/auth/me');
      await api('GET', '/api/catalog');
      await api('GET', '/api/schema');
      document = JSON.parse(
        (await api<Composition>('GET', '/api/composition')).documentJson,
      ) as ProjectDocument;
      const originalId = document.profiles.find((p) => !p.common)!.id;
      const firstId = nodeCatalog(fixture, 'base-nodes')[0]!.id;
      await edit({ action: 'create-local-source', name: '手动维护组' });
      const personal = document.sources.find((s) => s.name === '手动维护组')!;
      await edit({
        action: 'add-personal-nodes',
        sourceId: personal.id,
        proxy: {
          name: 'manual',
          type: 'ss',
          server: 'manual.example.com',
          port: 8443,
          cipher: 'aes-128-gcm',
          password: 'fixture-only',
        },
      });
      const updated = document.sources.find((s) => s.id === personal.id)!;
      if (updated.type !== 'inline') throw new Error('missing personal source');
      const manualId = nodeCatalog(updated.content, personal.id)[0]!.id;
      await edit({
        action: 'inspect-node',
        sourceId: personal.id,
        nodeId: manualId,
      });
      await edit({
        action: 'save-node-metadata',
        sourceId: personal.id,
        nodeId: manualId,
        name: '改名',
        tags: ['自有'],
      });
      await edit({
        action: 'toggle-node',
        sourceId: personal.id,
        nodeId: manualId,
        enabled: false,
      });
      await edit({
        action: 'toggle-node',
        sourceId: personal.id,
        nodeId: manualId,
        enabled: true,
      });
      await edit({
        action: 'save-node',
        sourceId: personal.id,
        nodeId: manualId,
        proxy: {
          name: 'manual-edited',
          type: 'ss',
          server: 'manual.example.com',
          port: 8443,
          cipher: 'aes-128-gcm',
          password: 'fixture-only',
        },
      });
      await edit({
        action: 'save-policy-group',
        group: {
          name: 'MCP组',
          type: 'select',
          sourceIds: [personal.id],
          builtIns: ['DIRECT'],
          emptyFallback: 'DIRECT',
        },
      });
      const policyId = document.policyGroups.find(
        (group) => group.name === 'MCP组',
      )!.id;
      await edit({
        action: 'source-default',
        sourceId: personal.id,
        groupId: policyId,
      });
      await edit({
        action: 'node-policy',
        sourceId: personal.id,
        nodeId: manualId,
        groupId: policyId,
      });
      await edit({
        action: 'save-rule-group',
        name: 'MCP规则',
        rules: 'DOMAIN,example.org,DIRECT\nDOMAIN-SUFFIX,example.net,DIRECT',
        origin: 'custom',
      });
      const rulesId = document.trafficRuleGroups.find(
        (group) => group.name === 'MCP规则',
      )!.id;
      await edit({
        action: 'save-rule-entry',
        id: rulesId,
        rules: 'DOMAIN,example.edu,DIRECT',
      });
      const entryId = document.trafficRuleGroups
        .find((g) => g.id === rulesId)!
        .rules.at(-1)!.id;
      await edit({
        action: 'move-rule-entry',
        id: rulesId,
        ruleId: entryId,
        delta: -1,
      });
      await edit({ action: 'delete-rule-entry', id: rulesId, ruleId: entryId });
      await edit({
        action: 'save-client-setting',
        key: 'mixed-port',
        mode: 'override',
        value: 7890,
      });
      await edit({ action: 'save-routing-fallback', target: 'DIRECT' });
      const importBody = {
        name: '追加模板',
        kind: 'parts',
        template: fixture,
        nodes: true,
        rules: false,
        policies: false,
        settingKeys: [],
        prefix: '模板 · ',
      };
      const inspected = await edit({ ...importBody, action: 'preview-import' });
      await edit({
        ...importBody,
        action: 'apply-import',
        digest: inspected.importPreview!.digest,
      });
      await api('GET', '/api/sources/status');
      const originalRules = JSON.stringify(document.trafficRuleGroups);
      const output = await edit({
        action: 'create-subscription',
        name: '只含基础节点',
        sourceIds: ['base-nodes'],
        nodeIds: [firstId],
      });
      const profileId = output.selectedProfileId!;
      expect(profileId).not.toBe(originalId);
      await edit({
        action: 'save-subscription',
        scope: 'subscription',
        profileId,
        name: '只含基础节点',
        sourceIds: ['base-nodes'],
        nodeIds: [firstId],
        outputs: ['mihomo'],
        autoRefresh: false,
      });
      expect(JSON.stringify(document.trafficRuleGroups)).toBe(originalRules);
      await edit({
        action: 'save-subscription-node-name',
        scope: 'subscription',
        profileId,
        nodeId: firstId,
        name: 'MCP 本订阅名称',
      });
      const named = await client.callTool({
        name: 'subweave_read',
        arguments: { resource: 'nodes', profileId, id: firstId },
      });
      const namedText = named.content.find((item) => item.type === 'text');
      expect(namedText?.text).toContain('MCP 本订阅名称');
      expect(
        document.profiles.find((item) => item.id === originalId)
          ?.nodeNameOverrides?.[firstId],
      ).toBeUndefined();
      await edit({
        action: 'save-subscription-node-name',
        scope: 'subscription',
        profileId,
        nodeId: firstId,
        name: '',
      });
      const stale = etag;
      await edit({
        action: 'save-client-setting',
        key: 'ipv6',
        mode: 'override',
        value: false,
      });
      await api(
        'POST',
        '/api/composition',
        {
          action: 'save-client-setting',
          key: 'ipv6',
          mode: 'override',
          value: true,
        },
        412,
        stale,
      );
      const summaryResult = await client.callTool({
        name: 'subweave_api_request',
        arguments: {
          method: 'POST',
          path: '/api/preview',
          compact: true,
          etag,
          body: { profileId },
        },
      });
      expect(summaryResult.isError ?? false).toBe(false);
      const summaryText = summaryResult.content.find(
        (item) => item.type === 'text',
      );
      const summary = JSON.parse(summaryText!.text) as Envelope<{
        id: string;
        outputs: { sha256: string; content?: string }[];
      }>;
      expect(summary.body.id).toBeTruthy();
      expect(summary.body.outputs[0]!.sha256).toMatch(/^[a-f0-9]{64}$/u);
      expect(summary.body.outputs[0]).not.toHaveProperty('content');
      const preview = await api<{
        id: string;
        outputs: { target: string; content: string }[];
      }>('POST', '/api/preview', { profileId });
      expect(preview.outputs[0]!.content).toContain('first');
      expect(preview.outputs[0]!.content).not.toContain('manual-edited');
      const published = await api<{
        path: string;
        url: string;
        releaseId: string;
      }>('POST', '/api/confirm', { candidateId: preview.id });
      expect(published.path).toMatch(/^\/s\/[A-Za-z0-9_-]+$/u);
      expect(published.url).toBe('https://share.example.net' + published.path);
      const download = await fetch(origin + published.path);
      expect(download.status).toBe(200);
      expect(download.headers.get('content-disposition')).toContain(
        'clash.yaml',
      );
      const links = await api<{
        id: string;
        paths: { mihomo: string };
        urls: { mihomo: string };
      }>(
        'POST',
        '/api/links',
        { profileId, targets: ['mihomo'], note: 'MCP验收' },
        201,
      );
      expect(links.urls.mihomo).toBe(
        'https://share.example.net' + links.paths.mihomo,
      );
      const sharedLinks = await api<{
        links: { id: string; urls: { mihomo: string } }[];
      }>('GET', '/api/links?profileId=' + profileId);
      expect(
        sharedLinks.links.find((link) => link.id === links.id)?.urls.mihomo,
      ).toBe(links.urls.mihomo);
      const state = await api<{
        publications: { id: string; activeReleaseId: string | null }[];
      }>('GET', '/api/publications');
      const publication = state.publications.find(
        (p) => p.activeReleaseId === published.releaseId,
      )!;
      expect(publication).toBeDefined();
      await api('GET', '/api/publications?publicationId=' + publication.id);
      await api(
        'POST',
        '/api/publications',
        {
          publicationId: publication.id,
          expectedReleaseId: 'stale',
          releaseId: null,
        },
        409,
      );
      await api('POST', '/api/publications', {
        publicationId: publication.id,
        expectedReleaseId: published.releaseId,
        releaseId: null,
      });
      expect((await fetch(origin + published.path)).ok).toBe(false);
      await api('POST', '/api/publications', {
        publicationId: publication.id,
        expectedReleaseId: null,
        releaseId: published.releaseId,
      });
      expect((await fetch(origin + published.path)).status).toBe(200);
      await api(
        'DELETE',
        '/api/tokens/' + links.id + '?profileId=' + profileId,
      );
      expect((await fetch(origin + links.paths.mihomo)).ok).toBe(false);
      await api('GET', '/api/tasks');
      await api('POST', '/api/backups', {}, 201);
      await api('GET', '/api/backups');
      const readKey = await api<{ id: string; secret: string }>(
        'POST',
        '/api/access/keys',
        { kind: 'api', name: '待撤销', scopes: ['read'] },
        201,
      );
      await api('GET', '/api/access/keys');
      await api('DELETE', '/api/access/keys/' + readKey.id);
      expect(
        (
          await fetch(origin + '/mcp', {
            method: 'POST',
            headers: {
              authorization: 'Bearer ' + readKey.secret,
              'content-type': 'application/json',
            },
            body: '{}',
          })
        ).status,
      ).toBe(401);
      await api('POST', '/api/publications', {
        publicationId: publication.id,
        expectedReleaseId: published.releaseId,
        releaseId: null,
      });
      await edit({
        action: 'delete-subscription',
        scope: 'subscription',
        profileId,
        confirmStopped: true,
      });
      expect(document.profiles.some((p) => p.id === profileId)).toBe(false);
      await edit({
        action: 'node-policy',
        sourceId: personal.id,
        nodeId: manualId,
        groupId: '',
      });
      await edit({
        action: 'source-default',
        sourceId: personal.id,
        groupId: '',
      });
      await edit({ action: 'delete-policy-group', id: policyId });
      await edit({
        action: 'delete-node',
        sourceId: personal.id,
        nodeId: manualId,
        detach: true,
      });
      await edit({
        action: 'save-source',
        sourceId: personal.id,
        name: '已维护的本地来源',
        prefix: '本地 · ',
      });
      await edit({
        action: 'source-order',
        ids: document.sources.map((source) => source.id),
      });
      await edit({
        action: 'delete-source',
        sourceId: personal.id,
        detach: true,
      });
      expect(document.sources.some((source) => source.id === personal.id)).toBe(
        false,
      );
      const project = await api<{ content: string }>('GET', '/api/project');
      expect(project.content).toContain('mixed-port');
    } finally {
      await client.close();
      await new Promise<void>((done) => server.close(() => done()));
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);

  it('keeps every UI composition action discoverable instead of requiring agents to guess', async () => {
    const ui = (
      await Promise.all(
        ['composer-ui.ts', 'workspace-ui.ts', 'source-ui.ts', 'node-ui.ts'].map(
          (file) => readFile(new URL('./' + file, import.meta.url), 'utf8'),
        ),
      )
    ).join('\n');
    const names = [
      ...ui.matchAll(/(?:action:\s*|command\(\s*)'([^']+)'/gu),
    ].map((match) => match[1]!);
    // UI also has isolated legacy advanced actions whose validated full-project API is documented separately.
    const legacy = new Set([
      'import-common',
      'import-material',
      'extract-material-rules',
      'save-version-outputs',
      'import-base',
      'archive-version',
      'delete-version',
      'create-version',
      'rename-version',
      'save-version',
    ]);
    for (const name of new Set(names))
      if (!legacy.has(name))
        expect(
          Object.hasOwn(EDIT_CATALOG.operations, name),
          'missing action: ' + name,
        ).toBe(true);
  });
});
