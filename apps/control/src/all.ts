#!/usr/bin/env node
import { request as httpRequest } from 'node:http';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { join } from 'node:path';

import { createDistributionServer } from '@subweave/cli/server';

import {
  createControlServer,
  editorAssets,
  type ControlServerOptions,
} from './server.js';
import { closeWithDrain } from './close-with-drain.js';

export interface UnifiedServerOptions {
  readonly configDirectory: string;
  readonly dataDirectory: string;
  readonly adminToken: string;
  readonly allowedOrigins?: readonly string[];
  readonly subscriptionOrigin?: string;
  readonly prepareDraft?: ControlServerOptions['prepareDraft'];
}

async function listenInternal(server: Server): Promise<number> {
  await new Promise<void>((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolvePromise);
  });
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('internal server did not expose a TCP port');
  return address.port;
}

function proxy(
  request: IncomingMessage,
  response: ServerResponse,
  port: number,
  path: string,
): void {
  const upstream = httpRequest(
    {
      host: '127.0.0.1',
      port,
      method: request.method,
      path,
      headers: { ...request.headers },
    },
    (upstreamResponse) => {
      response.writeHead(
        upstreamResponse.statusCode ?? 502,
        upstreamResponse.headers,
      );
      upstreamResponse.pipe(response);
    },
  );
  upstream.on('error', () => {
    if (!response.headersSent) response.writeHead(502);
    response.end();
  });
  request.pipe(upstream);
  request.once('aborted', () => upstream.destroy());
  response.once('close', () => upstream.destroy());
}

export async function createUnifiedServer(
  options: UnifiedServerOptions,
): Promise<Server> {
  const projectPath = join(options.configDirectory, 'subweave.yaml');
  const control = createControlServer({
    projectPath,
    dataDirectory: options.dataDirectory,
    adminToken: options.adminToken,
    ...(options.subscriptionOrigin !== undefined
      ? { subscriptionOrigin: options.subscriptionOrigin }
      : {}),
    ...(options.allowedOrigins
      ? { allowedOrigins: options.allowedOrigins }
      : {}),
    ...(options.prepareDraft ? { prepareDraft: options.prepareDraft } : {}),
  });
  const distribution = await createDistributionServer(options.dataDirectory);
  const controlPort = await listenInternal(control);
  const distributionPort = await listenInternal(distribution);

  const gateway = createServer((request, response) => {
    let url: URL;
    try {
      url = new URL(request.url ?? '/', 'http://subweave.invalid');
    } catch {
      response.writeHead(400, { 'cache-control': 'no-store' }).end();
      return;
    }
    if (url.pathname === '/') {
      response
        .writeHead(302, {
          location: '/admin/',
          'cache-control': 'no-store',
          'referrer-policy': 'no-referrer',
        })
        .end();
      return;
    }
    if (url.pathname === '/admin' || url.pathname === '/admin/') {
      proxy(request, response, controlPort, '/');
      return;
    }
    if (url.pathname.startsWith('/admin/')) {
      proxy(
        request,
        response,
        controlPort,
        `${url.pathname.slice('/admin'.length)}${url.search}`,
      );
      return;
    }
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname === '/mcp' ||
      url.pathname === '/app.css' ||
      url.pathname === '/app.js' ||
      url.pathname === '/workspace.js' ||
      url.pathname === '/nodes.js' ||
      url.pathname === '/sources.js' ||
      editorAssets.has(url.pathname) ||
      url.pathname === '/forms.js'
    ) {
      proxy(request, response, controlPort, request.url ?? '/');
      return;
    }
    proxy(request, response, distributionPort, request.url ?? '/');
  });
  closeWithDrain(gateway, async () => {
    await Promise.all(
      [control, distribution].map(
        (server) =>
          new Promise<void>((resolve, reject) => {
            server.close((error) => {
              if (error) reject(error);
              else resolve();
            });
          }),
      ),
    );
  });
  return gateway;
}
