/** 单实例后台任务；并发手动请求复用同一次执行，失败不会形成紧密重试。 */
export interface TaskStatus {
  enabled: boolean;
  running: boolean;
  lastTrigger: 'manual' | 'scheduled' | null;
  intervalSeconds: number;
  consecutiveFailures: number;
  lastStartedAt: string | null;
  lastFinishedAt: string | null;
  lastSucceededAt: string | null;
  nextRunAt: string | null;
  outcome: 'never' | 'success' | 'failed';
}

export function taskInterval(
  value: string | undefined,
  fallback = 3600,
): number {
  if (value === undefined || value === '') return fallback;
  if (!/^\d+$/u.test(value)) throw new Error('任务间隔必须为秒数，0 表示禁用');
  const seconds = Number(value);
  if (seconds !== 0 && (seconds < 60 || seconds > 604800))
    throw new Error('任务间隔必须为 60–604800 秒，或 0');
  return seconds;
}

export interface TaskSchedule {
  refresh: number | null;
  backup: number | null;
}

export function parseSchedule(value: unknown): TaskSchedule {
  const interval = (seconds: unknown) => {
    if (seconds === null) return null;
    if (typeof seconds !== 'number' || !Number.isInteger(seconds))
      throw new Error('任务间隔必须为整数秒');
    return taskInterval(String(seconds));
  };
  if (
    !value ||
    typeof value !== 'object' ||
    !('refresh' in value) ||
    !('backup' in value)
  )
    throw new Error('请同时指定刷新和备份周期');
  return { refresh: interval(value.refresh), backup: interval(value.backup) };
}

export function createTask(
  intervalSeconds: number,
  operation: () => Promise<boolean>,
  random = Math.random,
) {
  const state: TaskStatus = {
    enabled: intervalSeconds > 0,
    intervalSeconds,
    running: false,
    lastTrigger: null,
    consecutiveFailures: 0,
    lastStartedAt: null,
    lastFinishedAt: null,
    lastSucceededAt: null,
    nextRunAt: null,
    outcome: 'never',
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let flight: Promise<TaskStatus> | undefined;
  let started = false;
  let stopped = false;
  const status = (): TaskStatus => ({ ...state });
  const schedule = () => {
    if (!started || stopped || !state.enabled) return;
    const delay = state.consecutiveFailures
      ? Math.min(
          state.intervalSeconds,
          60 * 2 ** Math.min(state.consecutiveFailures - 1, 12),
        )
      : state.intervalSeconds;
    const milliseconds = Math.ceil(delay * 1000 * (1 + random() * 0.1));
    state.nextRunAt = new Date(Date.now() + milliseconds).toISOString();
    timer = setTimeout(() => {
      void run('scheduled');
    }, milliseconds);
    timer.unref();
  };
  const run = (
    trigger: 'manual' | 'scheduled' = 'manual',
  ): Promise<TaskStatus> => {
    if (flight) return flight;
    if (stopped) return Promise.resolve(status());
    clearTimeout(timer);
    state.running = true;
    state.lastTrigger = trigger;
    state.nextRunAt = null;
    state.lastStartedAt = new Date().toISOString();
    flight = (async () => {
      // 先让出一个微任务，保证同步抛错也不会在赋值前清空 flight。
      await Promise.resolve();
      let ok = false;
      try {
        ok = await operation();
      } catch {
        /* 不将含订阅秘密的异常放进状态。 */
      }
      state.running = false;
      state.lastFinishedAt = new Date().toISOString();
      state.outcome = ok ? 'success' : 'failed';
      if (ok) {
        state.lastSucceededAt = state.lastFinishedAt;
        state.consecutiveFailures = 0;
      } else state.consecutiveFailures++;
      flight = undefined;
      schedule();
      return status();
    })();
    return flight;
  };
  return {
    status,
    run,
    setIntervalSeconds(seconds: number) {
      if (stopped || state.intervalSeconds === seconds) return;
      clearTimeout(timer);
      state.nextRunAt = null;
      state.intervalSeconds = seconds;
      state.enabled = seconds > 0;
      if (!flight) schedule();
    },
    start() {
      if (started || stopped) return;
      started = true;
      schedule();
    },
    async stop() {
      stopped = true;
      clearTimeout(timer);
      state.nextRunAt = null;
      await flight;
    },
  };
}
