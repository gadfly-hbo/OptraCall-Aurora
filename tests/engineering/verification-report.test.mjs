import test from 'node:test';
import assert from 'node:assert/strict';
import {report} from '../../scripts/verification/report.mjs';

const t = Date.parse('2026-12-30T23:59:30Z') / 1000;
const job = {id:1, name:'build', created:t, start:t+2, end:t+12, result:'success', steps:[['build','success',8]]};
const first = {number:1, start:t, end:t+22, result:'failure', jobs:[job,
  {...job,id:2,end:t+21,result:'failure'}]};
const retry = {number:2,start:t+40,end:t+60,result:'cancelled',jobs:[
  {...job,id:3,created:t+40},
  {...job,id:4,created:t+40,start:t+43,end:t+59,result:'cancelled',timeout:true}]};
const run = {id:10,created:t,event:'push',branch:'main',head:'a',tested:'a',attempts:[first,retry]};

test('parallel executions, copied success with new id, duplicate row and cross-day partial retry',()=>{
  const r=report([run,run],'2026-12-30');
  assert.equal(r.runs,1);
  assert.equal(r.jobs,3);
  assert.equal(r.reused,1);
  assert.equal(r.runner,45);
  assert.equal(r.rerun,16);
  assert.equal(r.crossDay,1);
  assert.equal(r.queue.total,7);
  assert.deepEqual(r.wall,{n:2,total:42,p50:20,p90:22});
  assert.equal(r.firstFailureRate,1);
  assert.deepEqual(r.outcomes,{failure:1,cancelled:1});
  assert.equal(r.timeouts,1);
  assert.equal(r.steps.build.total,24);
  assert.equal(report([run],'2026-12-31').runs,0);
  assert.deepEqual(report([{...run,attempts:[retry,first]}]),report([run]));
});

test('no assumed zero for missing durations, empty set, or unresolved copy',()=>{
  assert.equal(report([]).wall.p90,null);
  assert.equal(report([]).rerunShare,null);
  const r=report([{...run,attempts:[{...first,end:null,jobs:[{...job,end:null}]}]}]);
  assert.equal(r.missingJobTime,1);
  assert.equal(r.wall.n,0);
  assert.equal(r.rerunShare,null);
  assert.equal(report([{...run,attempts:[{...first,jobs:[]},retry]}]).unknownCopies,1);
});

test('job IDs are unique, same name and timestamps alone never deduplicate',()=>{
  const input=jobs=>[{...run,attempts:[{...first,jobs}]}];
  assert.equal(report(input([job,job,{...job,id:2}])).runner,20);
  assert.throws(()=>report(input([job,{...job,end:t+13}])),/conflict/);
  assert.throws(()=>report([run,{...run,head:'b'}]),/conflict/);
});

test('match branch and PR by branch AND head while retaining distinct tested identities',()=>{
  const branch={...run,id:11,branch:'codex/x'};
  const pr={...branch,id:12,event:'pull_request',base:'b',tested:'c'};
  const r=report([run,branch,pr,{...pr,id:13,head:'d'}].map(row=>({...row,attempts:row.attempts.map(a=>({...a,
    jobs:a.jobs.map(j=>({...j,id:10*row.id+j.id}))}))})));
  assert.deepEqual(r.events,{main:1,branch:1,pull_request:2});
  assert.equal(r.pairedPRs,1);
  assert.equal(r.pairedBranchFirst,29);
  assert.equal(r.runner,180);
});

test('frozen CLI export reproduces independently counted real executions and checkout identities',async()=>{
  const {execFileSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const cli=fileURLToPath(new URL('../../scripts/verification/report.mjs',import.meta.url));
  const file=fileURLToPath(new URL('../../openspec/changes/verification-v1/runs.ndjson',import.meta.url));
  const all=JSON.parse(execFileSync(process.execPath,[cli,file]));
  assert.deepEqual([all.runs,all.attempts,all.jobs,all.reused,all.pairedPRs,all.missingPRIdentity],
    [71,84,155,13,23,0]);
  assert.deepEqual(all.successWall,{n:57,total:81785,p50:1390,p90:1737});
  const r=JSON.parse(execFileSync(process.execPath,[cli,file,'2026-12-30']));
  assert.deepEqual([r.runner,r.rerun,r.jobs,r.timeouts,r.crossDay],[50307,11865,57,2,3]);
  assert.equal(r.firstSuccessful26.steps['Run npm run test:browser'].total,16890);
});

test('missing timestamps do not turn an incomplete copied row into added compute',()=>{
  const partial={...retry,jobs:[{...retry.jobs[0],start:null}]};
  const r=report([{...run,attempts:[first,partial]}]);
  assert.equal(r.rerunShare,null);
  assert.equal(r.runner,29);
  assert.equal(r.missingJobTime+r.unknownCopies,1);
});

test('copied success may retain its old creation time, or lose both anchors',()=>{
  const copied={...job,id:3};
  const measure=(start,created)=>report([{...run,attempts:[first,
    {...retry,start,jobs:[{...copied,created},retry.jobs[1]]}]}]);
  const retained=measure(retry.start,job.created);
  assert.equal(retained.reused,1);
  assert.equal(retained.runner,45);
  const unknown=measure(null,null);
  assert.equal(unknown.runner,45);
  assert.equal(unknown.unknownCopies,1);
  assert.equal(unknown.rerunShare,null);
  assert.equal(measure(null,retry.start).reused,1);
});
