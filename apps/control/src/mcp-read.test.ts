import { describe, expect, it, vi } from 'vitest';
import {
  createCommonConfiguration,
  importBaseConfiguration,
  nodeCatalog,
} from '@subweave/project';
import {
  compactCompositionResult,
  compactPreviewResult,
  readMcpState,
  validReadArguments,
} from './mcp-read.js';

const template =
  'proxies: [{name: one, type: ss, server: one.example.com, port: 443, cipher: aes-128-gcm, password: private-fixture}]\nproxy-groups: [{name: Main, type: select, proxies: [one]}]\nrules: ["DOMAIN,one.example,DIRECT", "DOMAIN,two.example,DIRECT", "DOMAIN,three.example,DIRECT", "MATCH,Main"]\n';
function fixture() {
  const document = createCommonConfiguration(
    importBaseConfiguration(template).document,
  );
  const state = {
    status: 200,
    etag: '"draft-1"',
    body: { documentJson: JSON.stringify(document), resolutionErrors: [] },
  };
  const invoke = vi.fn(async (method: string, path: string) => {
    await Promise.resolve();
    expect(method).toBe('GET');
    expect(path).toBe('/api/composition');
    return state;
  });
  return { document, state, invoke };
}
const body = (result: { body: unknown }) =>
  result.body as {
    total: number;
    nextOffset: number | null;
    items: Record<string, unknown>[];
  };

describe('MCP bounded read and compact receipts', () => {
  it('validates bounds, unsupported fields and resource-specific filters', () => {
    expect(
      validReadArguments({ resource: 'nodes', limit: 100, offset: 0 }),
    ).toBe(true);
    for (const input of [
      undefined,
      [],
      { resource: 'shell' },
      { resource: 'rules', limit: 101 },
      { resource: 'nodes', offset: -1 },
      { resource: 'rules', limit: '10' },
      { resource: 'overview', id: 'ignored' },
      { resource: 'policies', sourceId: 'ignored' },
      { resource: 'nodes', groupId: 'ignored' },
      { resource: 'rules', query: 'x'.repeat(257) },
      { resource: 'sources', path: '/secret' },
    ])
      expect(validReadArguments(input)).toBe(false);
  });

  it('returns a small overview, not the full project or inline credentials', async () => {
    const test = fixture();
    const result = await readMcpState({ resource: 'overview' }, test.invoke);
    expect(result.etag).toBe(test.state.etag);
    expect(JSON.stringify(result)).not.toContain('private-fixture');
    expect(JSON.stringify(result)).not.toContain('documentJson');
    expect(JSON.stringify(result)).toContain('staticRules');
    expect(
      body(await readMcpState({ resource: 'sources' }, test.invoke)).items[0],
    ).not.toHaveProperty('content');
  });

  it('paginates rules in original order and makes static/dynamic boundaries explicit', async () => {
    const test = fixture();
    const groupId = test.document.trafficRuleGroups[0]!.id;
    const first = await readMcpState(
      { resource: 'rules', groupId, limit: 2 },
      test.invoke,
    );
    expect(body(first).items.map((item) => item.value)).toEqual([
      'one.example',
      'two.example',
    ]);
    expect(body(first).nextOffset).toBe(2);
    const last = await readMcpState(
      { resource: 'rules', groupId, offset: 2, limit: 2 },
      test.invoke,
    );
    expect(body(last).items.map((item) => item.value)).toEqual([
      'three.example',
    ]);
    expect(body(last).nextOffset).toBeNull();
    expect(first.body).toHaveProperty(
      'revision',
      (last.body as { revision: string }).revision,
    );
    expect(
      body(
        await readMcpState(
          { resource: 'rules', groupId, query: 'TWO.EXAMPLE' },
          test.invoke,
        ),
      ).total,
    ).toBe(1);
    expect(
      (
        await readMcpState(
          { resource: 'rules', groupId: 'missing' },
          test.invoke,
        )
      ).status,
    ).toBe(404);
    expect(
      body(await readMcpState({ resource: 'rule-groups' }, test.invoke))
        .items[0],
    ).not.toHaveProperty('rules');
  });

  it('keeps nodes credential-free, applies aliases/tags and retains duplicate and unloaded state', async () => {
    const test = fixture();
    const node = nodeCatalog(template, 'base-nodes')[0]!;
    test.document.sources[0]!.nodeNames = { [node.id]: 'local alias' };
    test.document.sources[0]!.nodeTags = { [node.id]: ['owned'] };
    test.document.sources[0]!.disabledNodeIds = [node.id];
    test.state.body.documentJson = JSON.stringify(test.document);
    const invoke = vi.fn(async (method: string, path: string) => {
      await Promise.resolve();
      expect(method).toBe('GET');
      if (path === '/api/composition') return test.state;
      expect(path).toBe('/api/sources/status');
      return {
        status: 200,
        etag: null,
        body: {
          sources: [
            { id: 'base-nodes', name: 'base', nodes: [node] },
            { id: 'unloaded', name: 'not fetched', nodes: null },
          ],
          nodeConflicts: [{ nodeId: node.id, winnerNames: ['winner'] }],
        },
      };
    });
    const result = await readMcpState(
      { resource: 'nodes', sourceId: 'base-nodes' },
      invoke,
    );
    expect(body(result).items[0]).toMatchObject({
      name: 'local alias',
      originalName: 'one',
      enabled: false,
      tags: ['owned'],
      conflict: { winnerNames: ['winner'] },
      ignoredByConflict: true,
    });
    expect(JSON.stringify(result)).not.toContain('private-fixture');
    expect(
      (await readMcpState({ resource: 'nodes', sourceId: 'missing' }, invoke))
        .status,
    ).toBe(404);
    const all = await readMcpState({ resource: 'nodes' }, invoke);
    expect(all.body).toHaveProperty('unavailableSources', [
      { id: 'unloaded', name: 'not fetched' },
    ]);
  });

  it('rejects cross-request ETag changes and never performs a write', async () => {
    const test = fixture();
    let reads = 0;
    const invoke = vi.fn(async (method: string, path: string) => {
      await Promise.resolve();
      expect(method).toBe('GET');
      if (path === '/api/sources/status')
        return {
          status: 200,
          etag: null,
          body: { sources: [], nodeConflicts: [] },
        };
      return { ...test.state, etag: reads++ === 0 ? '"one"' : '"two"' };
    });
    expect((await readMcpState({ resource: 'nodes' }, invoke)).status).toBe(
      412,
    );
  });

  it('changes the pagination revision when cached nodes change without a draft edit', async () => {
    const test = fixture();
    let name = 'before';
    const invoke = async (_method: string, path: string) => {
      await Promise.resolve();
      return path === '/api/composition'
        ? test.state
        : {
            status: 200,
            etag: null,
            body: {
              sources: [{ id: 'base-nodes', nodes: [{ id: 'fixture', name }] }],
            },
          };
    };
    const first = await readMcpState({ resource: 'nodes', limit: 1 }, invoke);
    name = 'after';
    const second = await readMcpState({ resource: 'nodes', limit: 1 }, invoke);
    expect(first.etag).toBe(second.etag);
    expect((first.body as { revision: string }).revision).not.toBe(
      (second.body as { revision: string }).revision,
    );
  });

  it('does not bypass API scopes or mask authorization errors', async () => {
    const denied = { status: 403, etag: null, body: { error: 'scope denied' } };
    const invoke = vi.fn(() => Promise.resolve(denied));
    expect(await readMcpState({ resource: 'overview' }, invoke)).toEqual(
      denied,
    );
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('returns selected settings and subscriptions without claiming they are compiled output', async () => {
    const test = fixture();
    test.document.profiles.find((profile) => profile.common)!.settings = {
      ipv6: false,
    };
    test.state.body.documentJson = JSON.stringify(test.document);
    expect(
      body(
        await readMcpState({ resource: 'settings', id: 'ipv6' }, test.invoke),
      ).items,
    ).toEqual([{ id: 'ipv6', value: false }]);
    expect(
      body(
        await readMcpState(
          { resource: 'subscriptions', limit: 1 },
          test.invoke,
        ),
      ).total,
    ).toBe(1);
    expect(
      (
        await readMcpState(
          { resource: 'settings', profileId: 'missing' },
          test.invoke,
        )
      ).status,
    ).toBe(404);
  });

  it('preserves all diagnostics, ETag and selection IDs in compact edit receipts', () => {
    const input = {
      status: 200,
      etag: '"saved"',
      body: {
        content: 'large',
        documentJson: 'large',
        resolvedJson: 'large',
        catalog: Array.from({ length: 200 }, (_, id) => ({ id })),
        selectedProfileId: 'new',
        report: { message: 'saved' },
        resolutionErrors: [{ message: 'retain' }],
        diagnostics: [{ code: 'retain' }],
      },
    };
    const compact = compactCompositionResult(input);
    expect(compact.etag).toBe(input.etag);
    expect(compact.body).toMatchObject({
      compact: true,
      selectedProfileId: 'new',
      report: input.body.report,
      diagnostics: input.body.diagnostics,
      resolutionErrors: input.body.resolutionErrors,
      catalogCount: 200,
    });
    expect((compact.body as { catalog: unknown[] }).catalog).toHaveLength(100);
    expect(compact.body).not.toHaveProperty('documentJson');
    expect(input.body).toHaveProperty('documentJson');
    const failure = {
      status: 412,
      etag: null,
      body: { error: 'conflict', diagnostics: [{ code: 'keep' }] },
    };
    expect(compactCompositionResult(failure).body).toMatchObject(failure.body);
  });

  it('summarizes the exact frozen candidate without exposing its credentials or changing its identity', () => {
    const original = {
      status: 200,
      etag: '"same"',
      body: {
        id: 'frozen',
        nodeCount: 1,
        changes: ['review'],
        diagnostics: [{ code: 'keep' }],
        outputs: [{ target: 'mihomo', content: 'password: must-not-echo\n' }],
      },
    };
    const compact = compactPreviewResult(original);
    expect(compact.etag).toBe(original.etag);
    expect(compact.body).toMatchObject({
      id: 'frozen',
      nodeCount: 1,
      changes: ['review'],
      diagnostics: original.body.diagnostics,
      outputs: [
        {
          target: 'mihomo',
          contentOmitted: true,
          bytes: Buffer.byteLength(original.body.outputs[0]!.content),
        },
      ],
    });
    expect(JSON.stringify(compact)).not.toContain('must-not-echo');
    expect(
      (compact.body as { outputs: { sha256: string }[] }).outputs[0]!.sha256,
    ).toMatch(/^[a-f0-9]{64}$/u);
    expect(original.body.outputs[0]).toHaveProperty('content');
  });
});
