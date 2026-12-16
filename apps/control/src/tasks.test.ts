import { afterEach, expect, it, vi } from 'vitest';

import { createTask, taskInterval } from './tasks.js';

afterEach(() => vi.useRealTimers());

it('validates intervals and allows disabled scheduling', () => {
  expect(taskInterval(undefined)).toBe(3600);
  expect(taskInterval('0')).toBe(0);
  for (const value of ['-1', '1', '1e3', 'Infinity', '604801'])
    expect(() => taskInterval(value)).toThrow();
});

it('coalesces manual requests, backs off and recovers', async () => {
  vi.useFakeTimers();
  let finish: (ok: boolean) => void = () => undefined;
  const operation = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
  );
  const task = createTask(3600, operation, () => 0);
  task.start();
  const first = task.run();
  expect(task.run()).toBe(first);
  expect(task.status().running).toBe(true);
  await Promise.resolve();
  finish(false);
  await first;
  expect(task.status().consecutiveFailures).toBe(1);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(operation).toHaveBeenCalledTimes(2);
  finish(true);
  await Promise.resolve();
  expect(task.status().outcome).toBe('success');
  expect(task.status().consecutiveFailures).toBe(0);
  await task.stop();
  await vi.advanceTimersByTimeAsync(3600_000);
  expect(operation).toHaveBeenCalledTimes(2);
});

it('disabled tasks still support manual execution and sanitize errors', async () => {
  const task = createTask(0, () => Promise.reject(new Error('secret-url')));
  task.start();
  expect((await task.run()).outcome).toBe('failed');
  expect(JSON.stringify(task.status())).not.toContain('secret');
  expect(task.status().nextRunAt).toBeNull();
  await task.stop();
});
