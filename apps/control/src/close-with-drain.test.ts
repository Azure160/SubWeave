import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { closeWithDrain } from './close-with-drain.js';

it('stops accepting work immediately but delays all close callbacks until drain completes', async () => {
  const server = createServer();
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let began = false,
    drained = false,
    notified = false;
  closeWithDrain(
    server,
    async () => {
      await gate;
      drained = true;
    },
    () => {
      began = true;
    },
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const closedEvent = once(server, 'close');
  const finished = new Promise<void>((resolve) =>
    server.close(() => {
      notified = true;
      resolve();
    }),
  );
  const second = new Promise<void>((resolve) => server.close(() => resolve()));
  await closedEvent;
  expect(began).toBe(true);
  expect(notified).toBe(false);
  release?.();
  await Promise.all([finished, second]);
  expect(drained).toBe(true);
  expect(notified).toBe(true);
});
