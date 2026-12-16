import { describe, expect, it } from 'vitest';
import { createConsoleCache } from './console-state.js';

describe('last complete console snapshot', () => {
  it('does not mark a periodic validation flight as a pending write', async () => {
    let revision = 'one';
    const cache = createConsoleCache(
      () => Promise.resolve({ revision }),
      () => false,
      0,
    );
    await cache.prime();
    revision = 'two';
    expect((await cache.read()).updating).toBe(false);
    await cache.refresh();
    expect((await cache.read()).snapshot.revision).toBe('two');
    await cache.close();
  });
  it('serves memory immediately while writes are queued, then publishes a complete replacement', async () => {
    let busy = false,
      revision = 'one',
      calls = 0;
    const cache = createConsoleCache(
      () => {
        calls++;
        return Promise.resolve({ revision });
      },
      () => busy,
    );
    await cache.refresh();
    busy = true;
    cache.invalidate();
    revision = 'two';
    expect(await cache.read()).toEqual({
      snapshot: { revision: 'one' },
      updating: true,
    });
    await cache.refresh();
    expect(calls).toBe(1);
    busy = false;
    await cache.refresh();
    expect(await cache.read()).toEqual({
      snapshot: { revision: 'two' },
      updating: false,
    });
    await cache.close();
  });
  it('discards an invalidated in-flight build and keeps the last good state on failure', async () => {
    let finish: ((value: { revision: string }) => void) | undefined;
    let held = false,
      failed = false;
    const cache = createConsoleCache(
      () => {
        if (failed)
          return Promise.reject(
            new Error('private fixture must not be exposed'),
          );
        if (held)
          return new Promise<{ revision: string }>((resolve) => {
            finish = resolve;
          });
        return Promise.resolve({ revision: 'good' });
      },
      () => false,
    );
    await cache.refresh();
    held = true;
    const loading = cache.refresh();
    cache.invalidate();
    finish!({ revision: 'mixed' });
    await loading;
    held = false;
    failed = true;
    await cache.refresh();
    expect((await cache.read()).snapshot.revision).toBe('good');
    await cache.close();
  });
});
