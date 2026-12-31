import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';

const ci=parse(readFileSync('.github/workflows/ci.yml','utf8'));
const {quick,node25,node26,a,b,gate}=ci.jobs;
test('push feedback is disjoint from required checks and manual full validation',()=>{
  assert.deepEqual(ci.on.push.branches,['main','codex/**']);
  assert.ok('workflow_dispatch' in ci.on && 'pull_request' in ci.on);
  assert.equal(quick.if,"github.event_name == 'push' && github.ref != 'refs/heads/main'");
  for(const job of [node25,node26,a,b])assert.equal(job.if,"github.event_name != 'push' || github.ref == 'refs/heads/main'");
  assert.deepEqual(ci.permissions,{contents:'read'});
  assert.deepEqual([node25,node26,a,b].map(j=>j.env.NODE_VERSION),['25.9.0','26.14.0','26.14.0','26.14.0']);
  assert.equal(node25.name,'check (Node 25.9.0)');
  assert.equal(gate.name,'check (Node 26.14.0)');
  assert.ok(quick.steps.some(s=>s.run==='node scripts/verification/quick.mjs'));
});

test('fixed runs never compete for a pending slot, even for the same SHA',()=>{
  const group=ci.concurrency.group;
  assert.match(group,/github\.run_attempt == 1 && github\.event_name == 'pull_request' && format\('pr-\{0\}', github\.event\.number\)/);
  assert.match(group,/github\.run_attempt == 1 && github\.event_name == 'push' && github\.ref != 'refs\/heads\/main' && format\('branch-\{0\}', github\.ref\)/);
  assert.ok(group.endsWith("|| format('fixed-{0}-{1}', github.sha, github.run_id) }}"));
  assert.equal(ci.concurrency['cancel-in-progress'],true);
});

test('high audit gates installs and expensive work on every path',()=>{
  for(const job of [node25,node26,a,b,quick]){
    const steps=job.steps;
    const audit=steps.findIndex(s=>s.run==='npm audit --audit-level=high');
    assert.ok(audit>0 && audit<steps.findIndex(s=>s.run==='npm ci'));
    assert.ok(!steps[audit].if && !steps[audit]['continue-on-error']);
    assert.ok(!job['continue-on-error']);
    assert.equal(job['runs-on'],'ubuntu-24.04');
  }
  for(const job of [node25,node26,a,b]){
    assert.ok(job.steps.some(s=>s.run?.includes('dev-version.mjs --main')));
    assert.ok(job.steps.some(s=>s.run==='npm run check'));
    assert.ok(job.steps.some(s=>s.run?.includes('semantica/setup.sh')));
  }
});

test('two isolated real browser jobs and both integrations feed the mandatory gate',()=>{
  assert.deepEqual(gate.needs,['node25','node26','a','b']);
  assert.ok(gate.if.includes('!cancelled()'));
  assert.deepEqual([a.env.VERIFY_ROLE,b.env.VERIFY_ROLE],['a','b']);
  assert.equal(node26.env.VERIFY_ROLE,'node26');
  for(const job of [a,b,node26]){
    assert.ok(job.outputs.receipt.includes('steps.result.outputs.receipt'));
    const result=job.steps.find(s=>s.id==='result');
    assert.equal(result.run,'node scripts/verification/browser.mjs');
    assert.equal(result.env.AURORA_BROWSER_EXECUTABLE,'/usr/bin/google-chrome');
    assert.equal(result.env.AURORA_BROWSER_BUNDLED,'1');
    assert.ok(job.steps.some(s=>s.run==='npm run build'));
    assert.ok(job.steps.some(s=>s.run?.includes('fonts-noto-cjk')));
  }
  const aggregate=gate.steps.find(s=>s.run==='node scripts/verification/browser.mjs gate');
  assert.ok(aggregate.env.VERIFY_JOBS.includes('toJSON(needs)'));
});

test('local quick propagates failures and stops before later tasks',async()=>{
  const {spawnSync}=await import('node:child_process');
  const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const bin=mkdtempSync(join(tmpdir(),'quick-stop-'));
  try {
    writeFileSync(join(bin,'npm'),'#!/bin/sh\necho "$@"\nexit 19\n',{mode:0o700});
    const result=spawnSync(process.execPath,['scripts/verification/quick.mjs'],{
      encoding:'utf8',env:{...process.env,PATH:bin+':'+process.env.PATH}});
    assert.equal(result.status,19);
    assert.match(result.stdout,/run typecheck/);
    assert.doesNotMatch(result.stdout,/check:boundaries/);
  } finally { rmSync(bin,{recursive:true,force:true}); }
});

test('first failure, cancellation, explicit timeout and later success stay separate',async()=>{
  const {report}=await import('../../scripts/verification/report.mjs');
  const attempts=['failure','cancelled','cancelled','failure','success'].map((result,i)=>({
    number:i+1,start:10*i,end:10*i+9,result,jobs:[{
      name:'x',id:i+1,created:10*i,start:10*i+1,end:10*i+8,result,
      timeout:i===2,reason:i===1?'concurrency':null,
      steps:[[i===3?'Run npm audit --audit-level=high':'Run npm run test:browser',result,6]]
    }]
  }));
  const issues=report([{created:0,event:'push',branch:'main',id:101,attempts}]).issues;
  assert.deepEqual(issues.map(x=>[x.attempt,x.stage]),[[1,'browser'],[2,'concurrency'],[3,'timeout'],[4,'audit']]);
  assert.equal(issues[0].job,1);
  assert.ok(issues.every(x=>x.run===101 && x.retryApproved===false));
});

test('skipped matrix placeholders are visible but never consume runner or queue time',async()=>{
  const {report}=await import('../../scripts/verification/report.mjs');
  const skipped={id:2,name:'matrix',created:0,start:1,end:0,result:'skipped',steps:[]};
  const quick={id:1,name:'quick',created:0,start:2,end:41,result:'success',steps:[]};
  const measure=jobs=>report([{created:0,event:'push',branch:'codex/x',id:101,
    attempts:[{number:1,start:0,end:42,result:'success',jobs}]}]);
  const r=measure([quick,skipped,{...skipped,id:3,end:12}]);
  assert.deepEqual([r.jobs,r.skippedJobs,r.missingJobTime,r.runner,r.queue.total,r.rerunShare],[1,2,0,39,2,0]);
  const empty=measure([skipped]);
  assert.equal(empty.issues[0].stage,'missing');
  assert.equal(empty.successWall.n,0);
});

test('pending cancellation with no job and fast path errors retain their stage',async()=>{
  const {report}=await import('../../scripts/verification/report.mjs');
  const jobs=['Run node scripts/verification/quick.mjs','Verify main development numbers at the pushed commit']
    .map((name,i)=>({id:i+1,name:'test',start:20,end:21,created:20,result:'failure',steps:[[name,'failure',1]]}));
  const r=report([{id:1,created:0,event:'push',branch:'main',attempts:[
    {number:1,start:0,end:10,result:'cancelled',jobs:[]},
    {number:2,start:20,end:22,result:'failure',jobs}]}]);
  assert.deepEqual(r.issues.map(x=>x.stage),['cancelled','quick','version']);
  assert.equal(r.emptyAttempts,1);
});
