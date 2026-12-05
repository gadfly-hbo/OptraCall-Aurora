import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.ts';
import { startLocalHost } from './local-host.ts';

export async function runLocalHost(): Promise<void> {
  const host = await startLocalHost(loadConfig());
  let stopping = false;
  const stop = (): void => {
    if (stopping) return;
    stopping = true;
    void host.close().then(() => {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      process.stdout.write(`${JSON.stringify({ event: 'stopped' })}\n`);
    }).catch(() => {
      process.stderr.write(`${JSON.stringify({ event: 'error', code: 'HOST_STOP_FAILED', message: 'Aurora local host could not close normally.' })}\n`);
      process.exitCode = 1;
    });
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.stdout.write(`${JSON.stringify({ event: 'listening', origin: host.origin })}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  void runLocalHost().catch(() => {
    process.stderr.write(`${JSON.stringify({ event: 'error', code: 'HOST_START_FAILED', message: 'Aurora local host could not start. Check configuration, storage, and port availability.' })}\n`);
    process.exitCode = 1;
  });
}
