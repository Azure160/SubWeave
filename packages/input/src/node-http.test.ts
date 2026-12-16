import { createServer } from 'node:http';
import { expect, it } from 'vitest';
import { NodeSafeHttpTransport } from './node-http.js';
it('falls back across audited address families without resolving the request hostname again', async () => {
  const server = createServer((_request, response) =>
    response.end('pinned-ok'),
  );
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('address');
    const transport = new NodeSafeHttpTransport();
    const response = await transport.execute(
      {
        url: new URL(`http://does-not-exist.invalid:${String(address.port)}/`),
        headers: {},
        signal: AbortSignal.timeout(3000),
      },
      ['::1', '127.0.0.1'],
    );
    const parts: Uint8Array[] = [];
    for await (const part of response.body) parts.push(part);
    expect(Buffer.concat(parts).toString('utf8')).toBe('pinned-ok');
    expect(response.status).toBe(200);
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
  }
});
