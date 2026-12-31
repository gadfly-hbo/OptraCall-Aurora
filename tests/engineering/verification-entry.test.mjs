import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {execute,matching,steps} from '../../scripts/verification/local.mjs';
import {snapshot,overview} from '../../scripts/verification/actions.mjs';
import {verifyCI} from '../../scripts/macos/guards.mjs';
import {plan} from '../../scripts/verification/browser.mjs';

const sha='a'.repeat(40),base='b'.repeat(40),tested='c'.repeat(40);
const source={commit:sha,tree:base,lock:'c'.repeat(64),node:'v26.14.0',platform:'darwin',arch:'arm64',dirty:false};
test('entry contracts preserve rollback commands and never reduce an observed plan',()=>{
  const {scripts}=JSON.parse(readFileSync('package.json'));
  for(const name of ['quick','affected','full','browser','report'])assert.ok(scripts['verify:'+name]);
  assert.equal(scripts['test:browser'],'node --test tests/browser/*.test.mjs');
  assert.match(scripts.check,/npm test .* npm run build .* npm run smoke/);
  assert.deepEqual(steps('affected'),steps('full'));
  assert.deepEqual(steps('full'),['scope','audit','semantica','check','candidate','browser']);
  assert.deepEqual(steps('browser'),['scope','semantica','build','candidate','browser']);
  assert.throws(()=>steps('unknown'));
});
test('first failure survives, later stages stop, changed or dirty identity cannot be reused',()=>{
  const calls=[];
  const fail=execute('full',()=>source,key=>{
    calls.push(key);
    if(key==='audit')throw Error('do not serialize private logs');
  });
  assert.deepEqual(calls,['scope','audit']);
  assert.equal(fail.result,'failure');
  assert.equal(fail.failed,'audit');
  assert.ok(!JSON.stringify(fail).includes('private logs'));
  const ok=execute('quick',()=>source,()=>{});
  assert.equal(matching(ok,source,'quick'),true);
  assert.equal(matching(ok,source,'full'),false);
  assert.equal(matching(fail,source,'full'),false);
  for(const key of Object.keys(source)){
    const changed={...source,[key]:key==='dirty'?true:'changed'};
    assert.equal(matching(ok,changed,'quick'),false);
    let n=0;
    assert.equal(execute('quick',()=>n++?changed:source,()=>{}).result,'failure');
  }
  const dirty={...source,dirty:true};
  assert.equal(matching(execute('quick',()=>dirty,()=>{}),dirty,'quick'),false);
  for(const stages of [[],ok.stages.slice(1),[...ok.stages,...ok.stages],ok.stages.map(s=>({...s,result:'failure'}))]){
    assert.equal(matching({...ok,stages},source,'quick'),false);
  }
});
test('GitHub observation preserves attempts, separate checkout and missing evidence',()=>{
  const run={id:70,event:'pull_request',head_sha:sha,head_branch:'topic',run_attempt:1,created_at:'2026-12-31T10:00:00Z',
    run_started_at:'2026-12-31T10:00:01Z',updated_at:'2026-12-31T10:00:35Z',conclusion:'success'};
  const jobs=[{id:87,run_attempt:1,created_at:run.created_at,started_at:run.run_started_at,completed_at:run.updated_at,
    name:'check (Node 25.9.0)',conclusion:'success',steps:[]}];
  const log='Z event=pull_request ref=refs/pull/70/merge tested='+tested+' head='+sha+' base='+base+'\n';
  const r=snapshot([run],jobs,log);
  assert.deepEqual([r.head,r.tested,r.base,r.pr],[sha,tested,base,70]);
  assert.equal(snapshot([run],jobs,log.replace(sha,base)).tested,null);
  const second={...run,run_attempt:2,conclusion:'failure'};
  assert.throws(()=>snapshot([second],jobs,log));
  const twice=snapshot([run,second],jobs,log);
  assert.equal(twice.attempts.length,2);
  const counts=overview([r,{...r,id:71,attempts:[{...r.attempts[0],jobs:[]}]}]);
  assert.equal(counts.distinctPRs,1);
  assert.equal(counts.missingPRs,19);
  assert.equal(counts.missingMain,10);
  assert.equal(counts.total.runner,34);
  assert.equal(counts.total.emptyAttempts,1);
});
test('report invocation reads the original V1 export and fails with bad input',()=>{
  const call=file=>spawnSync(process.execPath,['scripts/verification/actions.mjs',file],{encoding:'utf8'});
  const r=call('openspec/changes/verification-v1/runs.ndjson');
  assert.equal(r.status,0,r.stderr);
  assert.equal(JSON.parse(r.stdout).total.runner,132217);
  assert.notEqual(call('package.json').status,0);
});
test('parallel consumption rejects partial, failed or duplicate real jobs and keeps historical compatibility',()=>{
  const run={head_sha:sha,head_branch:'main',event:'push',path:'.github/workflows/ci.yml',status:'completed',conclusion:'success'};
  const jobs=['check (Node 25.9.0)','check (Node 26.14.0)','integration (Node 26.14.0)','browser A','browser B']
    .map(name=>({name,status:'completed',conclusion:'success'}));
  assert.equal(verifyCI(run,jobs.slice(0,2),sha),true);
  assert.equal(verifyCI(run,jobs,sha),true);
  assert.equal(verifyCI(run,[jobs[0],{...jobs[1],steps:[{name:'Run node scripts/verification/browser.mjs gate'}]}],sha),false);
  assert.equal(verifyCI({...run,event:'pull_request'},jobs,sha),false);
  for(const j of jobs){
    assert.equal(verifyCI(run,[...jobs,j],sha),false);
    assert.equal(verifyCI(run,jobs.filter(x=>x!==j),sha),false);
    for(const conclusion of ['skipped','cancelled','failure'])
      assert.equal(verifyCI(run,jobs.map(x=>x===j?{...x,conclusion}:x),sha),false);
  }
});
test('measured Linux weights split the longest two files and retain all baseline cases',()=>{
  const baseline=JSON.parse(readFileSync('scripts/verification/browser-baseline.json'));
  const {a,b}=plan(Object.keys(baseline),baseline);
  assert.equal(a[0],'case-project.test.mjs');
  assert.equal(b[0],'standalone-six.test.mjs');
  assert.ok([...a,...b].reduce((n,f)=>n+baseline[f].min,0)>=544);
});

test('a full receipt needs actual semantics, matching build and complete browser counts',()=>{
  const candidate={commit:sha,tree:base,artifactSha256:'d'.repeat(64)};
  const details={semantica:{semantica:'0.7.0',python:'3.12.14'},candidate,
    browser:{...candidate,files:78,passed:545,tests:545,skipped:0,failed:0,cancelled:0,todo:0}};
  const evidence=execute('full',()=>source,key=>details[key]);
  assert.equal(matching(evidence,source,'full'),true);
  for(const bad of [{passed:543},{skipped:1},{artifactSha256:'a'.repeat(64)},{files:0},{tests:0},{todo:1}]){
    const wrong=structuredClone(evidence);
    Object.assign(wrong.stages.at(-1).details,bad);
    assert.equal(matching(wrong,source,'full'),false);
  }
  assert.equal(matching(execute('full',()=>source,()=>{}),source,'full'),false);
});
test('explicit job identities cannot cross runs or main commits',()=>{
  const run={id:4,head_sha:sha,head_branch:'main',event:'push',path:'.github/workflows/ci.yml',status:'completed',conclusion:'success'};
  const jobs=['check (Node 25.9.0)','check (Node 26.14.0)','integration (Node 26.14.0)','browser A','browser B']
    .map(name=>({name,run_id:4,head_sha:sha,status:'completed',conclusion:'success'}));
  assert.equal(verifyCI(run,jobs,sha),true);
  for(const job of jobs)for(const change of [{run_id:42},{head_sha:'0'.repeat(40)},{head_sha:null},{run_id:null}]){
    assert.equal(verifyCI(run,jobs.map(j=>j===job?{...j,...change}:j),sha),false);
  }
});
