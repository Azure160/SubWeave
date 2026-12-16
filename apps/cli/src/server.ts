import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';

import {
  distributeAuthorized,
  decodeSubscriptionPath,
} from '@subweave/release';
import { outputTargetKey } from '@subweave/application';

import { openLocalRuntime } from './runtime.js';

function targetFromRequest(
  pathTarget: string | undefined,
  queryTarget: string | null,
): string | undefined {
  const requested = (queryTarget ?? pathTarget ?? 'mihomo').replace(
    /\.(?:ya?ml|txt)$/u,
    '',
  );
  return outputTargetKey(requested);
}

export async function createDistributionServer(
  dataDirectory: string,
): Promise<Server> {
  const runtime = await openLocalRuntime(dataDirectory);
  const server = createServer((request, response) => {
    void handleRequest(request, response);
  });
  async function handleRequest(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    response.setHeader('referrer-policy', 'no-referrer');
    response.setHeader('x-content-type-options', 'nosniff');
    response.setHeader('cache-control', 'no-store');
    response.setHeader('x-robots-tag', 'noindex, nofollow');
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const url = new URL(request.url ?? '/', 'http://subweave.invalid');
      if (url.pathname === '/healthz') {
        response
          .writeHead(200, {
            'cache-control': 'no-store',
            'content-type': 'application/json; charset=utf-8',
          })
          .end(request.method === 'HEAD' ? undefined : '{"status":"ok"}');
        return;
      }
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts[0] !== 's' || ![2, 3, 4].includes(parts.length)) {
        response.writeHead(404).end();
        return;
      }
      const opaque =
        parts.length === 2
          ? decodeSubscriptionPath(parts[1] ?? '', runtime.pepper)
          : undefined;
      const publicationId =
        opaque?.publicationId ?? (parts.length > 2 ? parts[1] : undefined);
      const token = opaque?.token ?? parts[2];
      const target =
        opaque?.target ??
        targetFromRequest(
          parts[3],
          url.searchParams.get('format') ?? url.searchParams.get('target'),
        );
      const queryTarget =
        url.searchParams.get('format') ?? url.searchParams.get('target');
      if (
        !publicationId ||
        !token ||
        !target ||
        (opaque &&
          queryTarget !== null &&
          targetFromRequest(undefined, queryTarget) !== opaque.target)
      ) {
        response.writeHead(404).end();
        return;
      }
      const result = await distributeAuthorized(
        {
          publicationId,
          token,
          target,
          method: request.method,
          now: new Date().toISOString(),
          ...(request.headers['if-none-match']
            ? { ifNoneMatch: request.headers['if-none-match'] }
            : {}),
        },
        runtime.database,
        [runtime.artifacts],
        runtime.database,
        runtime.pepper,
      );
      if (!result.ok) {
        const unavailable = result.diagnostics.some(
          ({ code }) => code === 'DISTRIBUTION_ARTIFACT_UNAVAILABLE',
        );
        response.writeHead(unavailable ? 503 : 404).end();
        return;
      }
      for (const [name, value] of Object.entries(result.value.headers))
        response.setHeader(name, value);
      response.removeHeader('x-subweave-release');
      response.setHeader(
        'content-disposition',
        'attachment; filename="clash.yaml"',
      );
      response.writeHead(result.value.status);
      response.end(request.method === 'HEAD' ? undefined : result.value.body);
    } catch {
      response.writeHead(400).end();
    }
  }
  server.on('close', () => {
    runtime.snapshots.close();
    runtime.database.close();
  });
  return server;
}
