import type { IncomingMessage, ServerResponse } from 'node:http';

import { handleBundleSubscription } from '@subweave/distribution-bundle';

import { bundleEnvironment } from './environment.js';

export default async function handler(
  incoming: IncomingMessage,
  outgoing: ServerResponse,
): Promise<void> {
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming.headers)) {
    if (Array.isArray(value))
      for (const item of value) headers.append(name, item);
    else if (value !== undefined) headers.set(name, value);
  }
  const request = new Request(
    new URL(
      incoming.url ?? '/',
      `https://${incoming.headers.host ?? 'subweave.invalid'}`,
    ),
    { method: incoming.method ?? 'GET', headers },
  );
  let response: Response;
  try {
    response = await handleBundleSubscription(
      request,
      bundleEnvironment(process.env),
    );
  } catch {
    response = new Response(null, { status: 503 });
  }
  outgoing.statusCode = response.status;
  response.headers.forEach((value, name) => outgoing.setHeader(name, value));
  outgoing.end(
    incoming.method === 'HEAD'
      ? undefined
      : Buffer.from(await response.arrayBuffer()),
  );
}
