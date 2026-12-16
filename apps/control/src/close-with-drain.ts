import type { Server } from 'node:http';

/** Keep Node's close callback pending until owned asynchronous work is drained. */
export function closeWithDrain(
  server: Server,
  finish: () => Promise<void>,
  begin?: () => void,
): void {
  const close = server.close.bind(server);
  let closing: Promise<Error | undefined> | undefined;
  server.close = (callback?: (error?: Error) => void) => {
    if (!closing) {
      begin?.();
      closing = new Promise<Error | undefined>((resolve) => {
        close((error) => resolve(error));
      }).then(async (error) => {
        await finish();
        return error;
      });
    }
    if (callback)
      void closing.then(callback, (error: unknown) =>
        callback(error instanceof Error ? error : new Error('关闭服务失败')),
      );
    else void closing.catch(() => undefined);
    return server;
  };
}
