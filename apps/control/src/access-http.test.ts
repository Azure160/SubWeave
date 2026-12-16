import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { describe, expect, it } from 'vitest';
import { createUnifiedServer } from './all.js';
import { ensureLocalInstallation } from './initialize.js';

describe('public management authentication and MCP', () => {
  it('preserves a public HTTPS Host through the unified gateway and rejects a foreign Origin', async () => {
    const root = await mkdtemp(join(tmpdir(), 'subweave-domain-origin-'));
    const installation = await ensureLocalInstallation(
      join(root, 'config'),
      join(root, 'data'),
    );
    const server = await createUnifiedServer({
      configDirectory: join(root, 'config'),
      dataDirectory: join(root, 'data'),
      adminToken: installation.adminToken,
      allowedOrigins: ['https://console.example.com'],
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('address');
    const login = (origin: string, host = 'console.example.com') =>
      new Promise<number>((resolve, reject) => {
        // Native HTTP is intentional: fetch may replace a manually supplied Host.
        const request = httpRequest(
          {
            host: '127.0.0.1',
            port: address.port,
            path: '/api/auth/login',
            method: 'POST',
            headers: { host, origin, 'content-type': 'application/json' },
          },
          (response) => {
            response.resume();
            response.on('end', () => resolve(response.statusCode ?? 0));
          },
        );
        request.on('error', reject);
        request.end(JSON.stringify({ key: installation.adminToken }));
      });
    try {
      expect(await login('https://console.example.com')).toBe(200);
      expect(await login('https://evil.example.com')).toBe(403);
      expect(
        await login('https://console.example.com', 'other.example.com'),
      ).toBe(403);
      expect(await login('http://console.example.com')).toBe(403);
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
      await rm(root, { recursive: true, force: true });
    }
  });
  it('enforces sessions, Origin, API scopes, ETags and the same permissions through MCP', async () => {
    const root = await mkdtemp(join(tmpdir(), 'subweave-access-http-'));
    const installation = await ensureLocalInstallation(
      join(root, 'config'),
      join(root, 'data'),
    );
    const server = await createUnifiedServer({
      configDirectory: join(root, 'config'),
      dataDirectory: join(root, 'data'),
      adminToken: installation.adminToken,
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('address');
    const origin = 'http://127.0.0.1:' + String(address.port);
    const request = (
      path: string,
      credential?: string,
      method = 'GET',
      body?: unknown,
      extra: Record<string, string> = {},
    ) =>
      fetch(origin + path, {
        method,
        headers: {
          'content-type': 'application/json',
          ...(credential ? { authorization: 'Bearer ' + credential } : {}),
          ...extra,
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    const mcp = (credential: string, method: string, params: unknown = {}) =>
      request(
        '/mcp',
        credential,
        'POST',
        { jsonrpc: '2.0', id: 1, method, params },
        {
          accept: 'application/json, text/event-stream',
          'mcp-protocol-version': '2025-11-25',
        },
      );
    try {
      expect((await request('/api/project')).status).toBe(401);
      expect(
        (
          await request(
            '/api/auth/login',
            undefined,
            'POST',
            { key: installation.adminToken },
            { origin: 'https://evil.example' },
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await request(
            '/api/auth/login',
            undefined,
            'POST',
            { key: installation.adminToken },
            {
              origin: 'http://rebind.evil.example',
              host: 'rebind.evil.example',
            },
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await request(
            '/api/auth/login',
            undefined,
            'POST',
            { key: installation.adminToken },
            { origin: 'null' },
          )
        ).status,
      ).toBe(403);
      const login = await request(
        '/api/auth/login',
        undefined,
        'POST',
        { key: installation.adminToken },
        { origin },
      );
      expect(login.status).toBe(200);
      const session = ((await login.json()) as { session: string }).session;
      expect(session).toMatch(/^[A-Za-z0-9_-]{43}$/u);
      expect((await request('/api/auth/me', session)).status).toBe(200);
      const created = await request('/api/access/keys', session, 'POST', {
        name: '只读 AI',
        kind: 'api',
        scopes: ['read'],
      });
      expect(created.status).toBe(201);
      const key = (await created.json()) as { id: string; secret: string };
      const page = await mcp(key.secret, 'tools/call', {
        name: 'subweave_read',
        arguments: { resource: 'overview' },
      });
      expect(page.status).toBe(200);
      const pageResult = (await page.json()) as {
        result: { content: { text: string }[]; isError: boolean };
      };
      expect(pageResult.result.isError).toBe(false);
      expect(
        (JSON.parse(pageResult.result.content[0]!.text) as { status: number })
          .status,
      ).toBe(200);
      const securityOnly = (await (
        await request('/api/access/keys', session, 'POST', {
          name: '只有密钥管理权限',
          kind: 'api',
          scopes: ['security'],
        })
      ).json()) as { secret: string };
      const deniedRead = (await (
        await mcp(securityOnly.secret, 'tools/call', {
          name: 'subweave_read',
          arguments: { resource: 'overview' },
        })
      ).json()) as {
        result: { content: { text: string }[]; isError: boolean };
      };
      expect(deniedRead.result.isError).toBe(true);
      expect(
        (JSON.parse(deniedRead.result.content[0]!.text) as { status: number })
          .status,
      ).toBe(403);
      expect((await request('/api/project', key.secret)).status).toBe(200);
      expect(
        (await request('/api/project', key.secret, 'PUT', { content: '' }))
          .status,
      ).toBe(403);
      expect((await request('/api/access/keys', key.secret)).status).toBe(403);
      expect(
        (
          await request('/api/auth/login', undefined, 'POST', {
            key: key.secret,
          })
        ).status,
      ).toBe(401);
      expect((await mcp(session, 'initialize')).status).toBe(403);
      const init = await mcp(key.secret, 'initialize', {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'test', version: '1' },
      });
      expect(init.status).toBe(200);
      expect(
        ((await init.json()) as { result: { protocolVersion: string } }).result
          .protocolVersion,
      ).toBe('2025-11-25');
      const toolList = (await (await mcp(key.secret, 'tools/list')).json()) as {
        result: { tools: { name: string }[] };
      };
      expect(toolList.result.tools.map((tool) => tool.name)).toContain(
        'subweave_api_request',
      );
      const read = (await (
        await mcp(key.secret, 'tools/call', {
          name: 'subweave_api_request',
          arguments: { method: 'GET', path: '/api/project' },
        })
      ).json()) as {
        result: { isError: boolean; content: { text: string }[] };
      };
      expect(
        (JSON.parse(read.result.content[0]!.text) as { status: number }).status,
      ).toBe(200);
      const write = (await (
        await mcp(key.secret, 'tools/call', {
          name: 'subweave_api_request',
          arguments: {
            method: 'PUT',
            path: '/api/project',
            body: { content: '' },
          },
        })
      ).json()) as {
        result: { isError: boolean; content: { text: string }[] };
      };
      expect(write.result.isError).toBe(true);
      expect(
        (JSON.parse(write.result.content[0]!.text) as { status: number })
          .status,
      ).toBe(403);
      const denied = (await (
        await mcp(key.secret, 'tools/call', {
          name: 'subweave_api_request',
          arguments: { method: 'GET', path: 'https://example.com' },
        })
      ).json()) as { error: { code: number } };
      expect(denied.error.code).toBe(-32602);
      const writer = (await (
        await request('/api/access/keys', session, 'POST', {
          name: '仅草稿',
          kind: 'api',
          scopes: ['read', 'write'],
        })
      ).json()) as { secret: string };
      const project = await request('/api/composition', writer.secret);
      expect(
        (
          await request(
            '/api/composition',
            writer.secret,
            'POST',
            { action: 'delete-subscription', profileId: 'common' },
            { 'if-match': project.headers.get('etag') ?? '' },
          )
        ).status,
      ).toBe(403);
      expect(
        (await request('/api/project', writer.secret, 'PUT', { content: '' }))
          .status,
      ).toBe(412);
      const draftResponse = await request('/api/project', writer.secret);
      const draft = (await draftResponse.json()) as { content: string };
      const writeArgs = {
        name: 'subweave_api_request',
        arguments: {
          method: 'PUT',
          path: '/api/project',
          body: { content: draft.content + '\n# MCP 安全写入回归\n' },
          etag: draftResponse.headers.get('etag'),
        },
      };
      const changed = (await (
        await mcp(writer.secret, 'tools/call', writeArgs)
      ).json()) as { result: { content: { text: string }[] } };
      expect(
        (JSON.parse(changed.result.content[0]!.text) as { status: number })
          .status,
      ).toBe(200);
      const stale = (await (
        await mcp(writer.secret, 'tools/call', writeArgs)
      ).json()) as { result: { content: { text: string }[] } };
      expect(
        (JSON.parse(stale.result.content[0]!.text) as { status: number })
          .status,
      ).toBe(412);
      expect(
        (
          await request('/api/confirm', writer.secret, 'POST', {
            candidateId: 'anything',
          })
        ).status,
      ).toBe(403);
      expect(
        (await request('/api/access/keys/' + key.id, session, 'DELETE')).status,
      ).toBe(200);
      expect((await mcp(key.secret, 'ping')).status).toBe(401);
      expect((await request('/api/auth/logout', session, 'POST')).status).toBe(
        200,
      );
      expect((await request('/api/project', session)).status).toBe(401);
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
      await rm(root, { recursive: true });
    }
  });
});
