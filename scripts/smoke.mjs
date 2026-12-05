import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const dataDir = await mkdtemp(join(tmpdir(), 'aurora-build-smoke-'));
const children = new Set();

async function start() {
  const child = spawn(process.execPath, [resolve('dist/server/main.mjs')], {
    env: { ...process.env, AURORA_DATA_DIR: dataDir, AURORA_PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.add(child);
  let output = '';
  let error = '';
  child.stderr.on('data', (chunk) => { error += chunk.toString(); });
  const exited = new Promise((resolveExit, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => { children.delete(child); resolveExit({ code, signal }); });
  });
  const origin = await new Promise((resolveOrigin, reject) => {
    const timeout = setTimeout(() => { child.kill('SIGTERM'); reject(new Error('Built host did not become ready within 10 seconds.')); }, 10_000);
    child.once('error', (reason) => { clearTimeout(timeout); reject(reason); });
    child.once('exit', () => { clearTimeout(timeout); reject(new Error(`Built host exited before ready: ${error.slice(0, 500)}`)); });
    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
      for (const line of output.split('\n').slice(0, -1)) {
        try {
          const event = JSON.parse(line);
          if (event.event === 'listening' && /^http:\/\/127\.0\.0\.1:\d+$/.test(event.origin)) {
            clearTimeout(timeout); resolveOrigin(event.origin);
          }
        } catch { /* startup output is not a readiness event */ }
      }
    });
  });
  return { child, origin, exited };
}

async function stop(server) {
  server.child.kill('SIGTERM');
  let timer;
  try {
    const stopped = await Promise.race([
      server.exited,
      new Promise((_, reject) => {
        timer = setTimeout(() => { server.child.kill('SIGKILL'); reject(new Error('Built host did not stop normally.')); }, 5_000);
        timer.unref();
      }),
    ]);
    assert.equal(stopped.code, 0);
  } finally { clearTimeout(timer); }
}

try {
  const first = await start();
  const health = await fetch(first.origin + '/api/health').then((r) => { assert.equal(r.status, 200); return r.json(); });
  assert.equal(health.contract, 'aurora.health/1');
  assert.equal(health.integrations.pi.state, 'not_connected');
  assert.equal(health.integrations.semantica.state, 'not_connected');
  const workspace = await fetch(first.origin + '/api/workspace').then((r) => r.json());
  assert.equal(workspace.contract, 'aurora.workspace/1');
  await stop(first);
  const second = await start();
  const reopened = await fetch(second.origin + '/api/workspace').then((r) => r.json());
  assert.equal(reopened.workspace.id, workspace.workspace.id);
  await stop(second);
  console.log('Built CLI startup, real HTTP, graceful SIGTERM and persisted workspace reopening passed.');
} finally {
  const stopped = [...children].map((child) => new Promise((resolveExit) => {
    child.once('exit', resolveExit);
    child.kill('SIGKILL');
  }));
  await Promise.all(stopped);
  await rm(dataDir, { recursive: true, force: true });
}
