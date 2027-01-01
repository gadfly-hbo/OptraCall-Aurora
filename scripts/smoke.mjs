import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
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
  assert.equal(health.contract,'aurora.health/1');assert.equal(health.storage.schemaVersion,38);
  assert.equal(health.integrations.pi.state, 'not_connected');
  assert.equal(health.integrations.semantica.state, 'not_connected');
  const workspace = await fetch(first.origin + '/api/workspace').then((r) => r.json());
  assert.equal(workspace.contract, 'aurora.workspace/1');
  const product = await fetch(first.origin + '/mail');
  assert.equal(product.status, 200);
  assert.match(product.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const html = await product.text();
  assert.match(html, /\/assets\/app\.js/);
  const manifest = JSON.parse(await readFile('dist/build.json', 'utf8'));
  assert.equal(health.runtime.commit, manifest.commit);
  assert.equal(health.runtime.version,manifest.identity.version);
  assert.deepEqual(Object.keys(health.runtime).sort(),['commit','version']);
  const endpoint=first.origin+'/api/runtime-version';
  assert.equal((await fetch(endpoint)).status,403);
  const headers={Origin:first.origin,'Content-Type':'application/json','X-Aurora-Request':'1'};
  assert.equal((await fetch(endpoint,{method:'POST',headers,body:'{"release":"forged"}'})).status,400);
  const version=await fetch(endpoint,{method:'POST',headers,body:'{}'});
  assert.equal(version.headers.get('cache-control'),'no-store');
  const detail=await version.json();
  assert.equal(detail.build.id,manifest.identity.buildId);
  assert.equal(detail.build.version,manifest.identity.version);
  assert.equal(detail.peer,undefined);
  assert.doesNotMatch(JSON.stringify(detail),/lockSha256|workspace|installation|node_modules/);
  assert.equal(createHash('sha256').update(html).digest('hex'), manifest.client['index.html']);
  for (const [file, url] of [['app.js', '/assets/app.js'], ['app.css', '/assets/app.css']]) {
    const response = await fetch(first.origin + url); assert.equal(response.status, 200);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.client[file]);
  }
  const created = await fetch(first.origin + '/api/cases', { method: 'POST', headers: { Origin: first.origin, 'Content-Type': 'application/json', 'X-Aurora-Request': '1' },
    body: JSON.stringify({ workspaceId: workspace.workspace.id, operationId: crypto.randomUUID(), name: 'Smoke 合成Case' }),
  });
  assert.equal(created.status, 201);
  const savedCase = (await created.json()).item;
  async function write(path,payload,status=200){const r=await fetch(first.origin+path,{method:'POST',headers:{Origin:first.origin,'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify({workspaceId:workspace.workspace.id,operationId:crypto.randomUUID(),...payload})});assert.equal(r.status,status);return r.json();}
  const agreement=await write(`/api/cases/${savedCase.id}/planning`,{expectedRevision:1,expectedRound:1,action:'save_agreement',expectedVersion:0,content:'Smoke准确Case共同约定'});
  const reference={kind:'case_agreement',workspaceId:workspace.workspace.id,caseId:savedCase.id,recordId:agreement.record.id,version:1};
  const task=await write('/api/tasks',{caseId:savedCase.id,name:'Smoke正式Task',references:[reference],initialBrief:{body:'交付原始结果；验收核对证据。',references:[reference],providedBy:''}},201);
  const retired=await write('/api/projects',{caseId:savedCase.id,name:'不能新建的Project'},409);assert.equal(retired.error.code,'PROJECT_RETIRED');
  await stop(first);
  const second = await start();
  const reopened = await fetch(second.origin + '/api/workspace').then((r) => r.json());
  assert.equal(reopened.workspace.id, workspace.workspace.id);
  const saved = await fetch(second.origin + `/api/cases/${savedCase.id}`).then(response => response.json());
  assert.equal(saved.item.name,'Smoke 合成Case');assert.equal(saved.events.filter(e=>e.action==='agreement_saved').length,1);
  const plans=await fetch(second.origin+`/api/cases/${savedCase.id}/planning`).then(r=>r.json());assert.deepEqual(plans.agreement,agreement.record);
  const brief=await fetch(second.origin+`/api/tasks/${task.item.id}/brief`).then(r=>r.json());assert.equal(brief.current.references[0].kind,'case_agreement');assert.equal(brief.current.references[0].recordId,agreement.record.id);
  await stop(second);
  console.log('Built CLI, exact UI asset hashes/CSP, Case planning/Task exact-reference HTTP persistence, SIGTERM and workspace reopening passed.');
} finally {
  const stopped = [...children].map((child) => new Promise((resolveExit) => {
    child.once('exit', resolveExit);
    child.kill('SIGKILL');
  }));
  await Promise.all(stopped);
  await rm(dataDir, { recursive: true, force: true });
}
