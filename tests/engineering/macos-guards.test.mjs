import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyCI, matchesProcess } from '../../scripts/macos/guards.mjs';
const sha = 'a'.repeat(40);
const run = { head_sha: sha, head_branch: 'main', event: 'push', path: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success' };
const jobs = ['25.9.0', '26.14.0'].map(v => ({ name: `check (Node ${v})`, status: 'completed', conclusion: 'success' }));
test('only exact main push CI and both successful matrix jobs authorize adoption', () => {
  assert.equal(verifyCI(run, jobs, sha), true);
  for (const patch of [{head_sha:'b'.repeat(40)}, {head_branch:'codex/test'}, {event:'pull_request'}, {conclusion:'failure'}, {status:'in_progress'}, {path:'.github/workflows/other.yml'}]) {
    assert.equal(verifyCI({...run,...patch}, jobs, sha), false);
  }
  assert.equal(verifyCI(run, jobs.slice(1), sha), false);
  assert.equal(verifyCI(run, [{...jobs[0], conclusion:'skipped'}, jobs[1]], sha), false);
});
test('PID is insufficient: process command, token and start time must match', () => {
  const record = { pid: 123, token: 'unique-token', worker: '/repo/scripts/macos/instance.mjs', snapshot: 'Sat Dec 5 10:00:00 2026 /node /repo/scripts/macos/instance.mjs unique-token' };
  assert.equal(matchesProcess(record, record.snapshot), true);
  assert.equal(matchesProcess(record, record.snapshot.replace('10:00:00','11:00:00')), false);
  assert.equal(matchesProcess(record, '/node old-product.js'), false);
  assert.equal(matchesProcess({...record, token:'other'}, record.snapshot), false);
});

test('setup success proves its owned process group has exited', async t => {
  const {runSetup}=await import('../../scripts/macos/setup-process.mjs');
  const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const root=mkdtempSync(join(tmpdir(),'aurora-setup-group-'));mkdirSync(join(root,'scripts'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(join(root,'scripts/codex-setup.sh'),'#!/bin/bash\nexit 0\n');
  let pid;await runSetup(root,value=>{pid=value;},2000);
  assert.ok(Number.isInteger(pid));assert.throws(()=>process.kill(-pid,0),{code:'ESRCH'});
});
