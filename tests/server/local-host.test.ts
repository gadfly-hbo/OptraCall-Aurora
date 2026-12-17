import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { startLocalHost } from '../../src/server/local-host.ts';

function isolated(t: { after(fn: () => void): void }): string {
  const directory = mkdtempSync(join(tmpdir(), 'aurora-http-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function rawRequest(origin: string, path: string, headers: Record<string, string> = {}, method = 'GET'): Promise<{ status: number; headers: import('node:http').IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(`${origin}${path}`, { method, headers }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('real HTTP reads initialized metadata and honestly reports disconnected integrations', async (t) => {
  const dataDir = isolated(t);
  const host = await startLocalHost({ dataDir, port: 0 });
  t.after(() => host.close());
  const dbPath = join(dataDir, 'aurora.sqlite');
  const before = createHash('sha256').update(readFileSync(dbPath)).digest('hex');
  const health = await rawRequest(host.origin, '/api/health');
  assert.equal(health.status, 200);
  const body = JSON.parse(health.body);
  assert.deepEqual(body.storage, { state: 'ready', schemaVersion: 34 });
  assert.deepEqual(body.integrations.pi, { targetVersion: '1.10.0', state: 'not_connected' });
  assert.deepEqual(body.integrations.semantica, { targetVersion: '0.7.0', state: 'not_connected' });
  const workspace = await rawRequest(host.origin, '/api/workspace');
  assert.deepEqual(JSON.parse(workspace.body), { contract: 'aurora.workspace/1', workspace: host.workspace });
  assert.equal(createHash('sha256').update(readFileSync(dbPath)).digest('hex'), before, 'GET must not modify database bytes');
  assert.equal(health.headers['access-control-allow-origin'], undefined);
  assert.equal(health.headers['cache-control'], 'no-store');
});

test('Host composes trusted roots, persists them across restart and protects HTTP Task writes', async t => {
  const dataDir = isolated(t);
  const host = await startLocalHost({ dataDir, port: 0 });
  t.after(() => host.close());
  const c = host.management, workspaceId = host.workspace.id;
  const a = c.createCase({ workspaceId, operationId: c.newOperationId(), name: '合成 Host Case' });
  const task = c.createTask({ workspaceId, operationId: c.newOperationId(), name: '合成 Host Task', caseId: a.id });
  assert.equal(task.creator.kind, 'local');
  const forbidden = await rawRequest(host.origin, '/api/tasks', {}, 'POST');
  assert.equal(forbidden.status, 403);
  assert.equal(JSON.parse(forbidden.body).error.code, 'INVALID_ORIGIN');
  const page=await rawRequest(host.origin,'/');
  const built=existsSync(new URL('../../dist/client/index.html',import.meta.url));
  assert.equal(page.status,built?200:503);
  if(built)assert.match(page.headers['content-type']??'',/^text\/html/);
  else assert.equal(JSON.parse(page.body).error.code,'UI_UNAVAILABLE');
  await host.close();
  const reopened = await startLocalHost({ dataDir, port: 0 });
  t.after(() => reopened.close());
  assert.equal(reopened.workspace.id, workspaceId);
  assert.deepEqual(reopened.management.get('task', workspaceId, task.id), task);
  assert.equal(JSON.parse((await rawRequest(reopened.origin, '/api/health')).body).storage.schemaVersion, 34);
});

test('health never reports storage ready after a committed operation becomes UNKNOWN and quarantines storage', async t => {
  const host = await startLocalHost({ dataDir: isolated(t), port: 0 });
  t.after(() => host.close());
  const exec = DatabaseSync.prototype.exec;
  let injected = false;
  DatabaseSync.prototype.exec = function(sql: string) {
    exec.call(this, sql);
    if (sql === 'COMMIT' && !injected) { injected = true; throw new Error('synthetic lost commit acknowledgement'); }
  };
  try {
    assert.throws(() => host.management.createCase({ workspaceId: host.workspace.id, operationId: host.management.newOperationId(), name: '合成未明操作' }), { code: 'STORAGE_UNKNOWN' });
  } finally { DatabaseSync.prototype.exec = exec; }
  const result = await rawRequest(host.origin, '/api/health');
  assert.equal(result.status, 503);
  assert.equal(JSON.parse(result.body).contract, 'aurora.error/1');
  assert.ok(!result.body.includes('ready'));
  assert.ok(!result.body.includes('synthetic'));
});

test('Host and Origin are restricted to the actual loopback host and port', async (t) => {
  const host = await startLocalHost({ dataDir: isolated(t), port: 0 });
  t.after(() => host.close());
  for (const value of ['attacker.example', '127.0.0.1:1', 'localhost:1', '[::1]:4319']) {
    const result = await rawRequest(host.origin, '/api/workspace', { Host: value });
    assert.equal(result.status, 403, `unsafe Host ${value}`);
    assert.equal(JSON.parse(result.body).error.code, 'INVALID_HOST');
    assert.ok(!result.body.includes(host.workspace.id));
  }
  for (const value of ['https://attacker.example', 'null', 'http://127.0.0.1:1', `${host.origin}/`]) {
    const result = await rawRequest(host.origin, '/api/health', { Origin: value });
    assert.equal(result.status, 403, `unsafe Origin ${value}`);
    assert.equal(JSON.parse(result.body).error.code, 'INVALID_ORIGIN');
    assert.equal(result.headers['access-control-allow-origin'], undefined);
  }
  assert.equal((await rawRequest(host.origin, '/api/health', { Origin: host.origin })).status, 200);
});

test('non-GET methods and unimplemented or file-like paths return sanitized JSON errors', async (t) => {
  const dataDir = isolated(t);
  const host = await startLocalHost({ dataDir, port: 0 });
  t.after(() => host.close());
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const result = await rawRequest(host.origin, '/api/workspace', {}, method);
    assert.equal(result.status, 405);
    assert.equal(result.headers.allow, 'GET');
    assert.equal(JSON.parse(result.body).error.code, 'METHOD_NOT_ALLOWED');
  }
  for (const path of ['/not-a-product-route', '/api/tasks/not-a-task-id', '/aurora.sqlite', '/contents/private.md', '/../aurora.sqlite', '/%2e%2e/aurora.sqlite']) {
    const result = await rawRequest(host.origin, path);
    assert.equal(result.status, 404);
    assert.match(result.headers['content-type'] ?? '', /^application\/json/);
    assert.equal(JSON.parse(result.body).error.code, 'NOT_FOUND');
    assert.ok(!result.body.includes(dataDir));
    assert.ok(!result.body.includes('Error:'));
  }
});

test('close is idempotent, releases the listener and preserves workspace identity for restart', async (t) => {
  const dataDir = isolated(t);
  const host = await startLocalHost({ dataDir, port: 0 });
  const original = host.workspace;
  const port = Number(new URL(host.origin).port);
  await rawRequest(host.origin, '/api/health');
  await Promise.all([host.close(), host.close()]);
  const reopened = await startLocalHost({ dataDir, port });
  t.after(() => reopened.close());
  assert.deepEqual(reopened.workspace, original);
  assert.equal((await rawRequest(reopened.origin, '/api/workspace')).status, 200);
});

test('an incomplete cancelled client cannot pin shutdown or change workspace identity', async (t) => {
  const dataDir = isolated(t);
  const host = await startLocalHost({ dataDir, port: 0 });
  const socket = connect(Number(new URL(host.origin).port), '127.0.0.1');
  socket.on('error', () => {});
  await new Promise<void>((resolve) => socket.once('connect', resolve));
  socket.write('GET /api/workspace HTTP/1.1\r\nHost: ');
  try {
    const closing = host.close();
    await Promise.race([
      closing,
      new Promise<never>((_resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('shutdown stayed pinned by an incomplete client')), 2_000);
        timer.unref();
        void closing.finally(() => clearTimeout(timer));
      }),
    ]);
  } finally {
    socket.destroy();
    await host.close();
  }
  const reopened = await startLocalHost({ dataDir, port: 0 });
  t.after(() => reopened.close());
  assert.deepEqual(reopened.workspace, host.workspace);
});

test('failed listener startup releases storage for the next isolated attempt', async (t) => {
  const root = isolated(t);
  const first = await startLocalHost({ dataDir: join(root, 'first'), port: 0 });
  t.after(() => first.close());
  const occupiedPort = Number(new URL(first.origin).port);
  await assert.rejects(startLocalHost({ dataDir: join(root, 'second'), port: occupiedPort }), { code: 'EADDRINUSE' });
  const recovered = await startLocalHost({ dataDir: join(root, 'second'), port: 0 });
  t.after(() => recovered.close());
  assert.equal((await rawRequest(recovered.origin, '/api/health')).status, 200);
});
