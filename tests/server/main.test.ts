import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const mainUrl = new URL('../../src/server/main.ts', import.meta.url);

test('importing CLI is inert and invalid configuration reports a safe fixed error', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'aurora-cli-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dataDir = join(root, 'not-created-on-import');
  const imported = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(mainUrl.href)})`], {
    env: { ...process.env, AURORA_DATA_DIR: dataDir, AURORA_PORT: '0' }, encoding: 'utf8', timeout: 5_000,
  });
  assert.equal(imported.status, 0, imported.stderr);
  assert.equal(imported.stdout, '');
  assert.equal(existsSync(dataDir), false);

  const invalid = spawnSync(process.execPath, [fileURLToPath(mainUrl)], {
    env: { ...process.env, AURORA_DATA_DIR: 'private-relative-path', AURORA_PORT: '0' }, encoding: 'utf8', timeout: 5_000,
  });
  assert.equal(invalid.status, 1);
  const error = JSON.parse(invalid.stderr.trim());
  assert.equal(error.code, 'HOST_START_FAILED');
  assert.ok(!invalid.stderr.includes('private-relative-path'));
  assert.ok(!invalid.stderr.includes('Error:'));
});

test('CLI emits JSON listening receipt and exits cleanly after SIGTERM', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'aurora-signal-'));
  const child = spawn(process.execPath, [fileURLToPath(mainUrl)], {
    env: { ...process.env, AURORA_DATA_DIR: dataDir, AURORA_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => {
    if (child.exitCode === null) child.kill('SIGKILL');
    rmSync(dataDir, { recursive: true, force: true });
  });
  let stdout = '';
  let stderr = '';
  child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
  const exit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  const receipt = await new Promise<{ event: string; origin: string }>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('CLI did not report listening')), 5_000);
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
      if (stdout.includes('\n')) {
        clearTimeout(timeout);
        try { resolve(JSON.parse(stdout.split('\n')[0]!)); } catch (error) { reject(error); }
      }
    });
    child.once('exit', () => { clearTimeout(timeout); reject(new Error(`CLI exited before listening: ${stderr}`)); });
  });
  assert.equal(receipt.event, 'listening');
  const health = await fetch(`${receipt.origin}/api/health`);
  assert.equal(health.status, 200);
  child.kill('SIGTERM');
  const result = await exit;
  assert.deepEqual(result, { code: 0, signal: null });
  assert.match(stdout, /"event":"stopped"/);
  assert.equal(stderr, '');
});
