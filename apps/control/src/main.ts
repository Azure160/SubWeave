#!/usr/bin/env node
import { createControlServer } from './server.js';

function value(name: string, fallback?: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const projectPath = value('project');
const adminToken = process.env.SUBWEAVE_ADMIN_TOKEN;
const host = value('host', '127.0.0.1') ?? '127.0.0.1';
const port = Number(value('port', '8788'));
const dataDirectory = value('data-dir', '.subweave') ?? '.subweave';

if (!projectPath) throw new Error('--project is required');
if (!adminToken || Buffer.byteLength(adminToken, 'utf8') < 32)
  throw new Error('SUBWEAVE_ADMIN_TOKEN must contain at least 32 bytes');
if (!Number.isInteger(port) || port < 1 || port > 65_535)
  throw new Error('--port must be between 1 and 65535');

const server = createControlServer({ projectPath, dataDirectory, adminToken });
server.listen(port, host, () => {
  process.stdout.write(
    `SubWeave control plane listening on http://${host}:${String(port)}\n`,
  );
});
const stop = (): void => {
  server.close();
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
