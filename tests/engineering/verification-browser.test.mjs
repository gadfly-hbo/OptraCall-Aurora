import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,verify,collect} from '../../scripts/verification/browser.mjs';

const files=['new.test.mjs','slow.test.mjs','medium.test.mjs'];
const baseline={'slow.test.mjs':{ms:90,min:2},'medium.test.mjs':{ms:60,min:1}};
const build={commit:'a'.repeat(40),tree:'b'.repeat(40),lockSha256:'c'.repeat(64),artifactSha256:'d'.repeat(64),node:'v26.14.0'};
const rows=(file,n)=>({file,tests:n,passed:n,failed:0,cancelled:0,skipped:0,todo:0});
const job=receipt=>({result:'success',outputs:{receipt:JSON.stringify(receipt)}});
function fixture(){
  return {node25:{result:'success'},node26:job(build),
    a:job({build,shard:'a',files:[rows('slow.test.mjs',2)]}),
    b:job({build,shard:'b',files:[rows('medium.test.mjs',1),rows('new.test.mjs',1)]})};
}
const check=jobs=>verify(jobs,build,files,baseline);
test('longest first, new files included, stable partition, actual complete results',()=>{
  assert.deepEqual(plan(files,baseline),{a:['slow.test.mjs'],b:['medium.test.mjs','new.test.mjs']});
  assert.deepEqual(plan(files.toReversed(),baseline),plan(files,baseline));
  assert.equal(check(fixture()),4);
  assert.throws(()=>plan(files.slice(0,2),baseline));
  assert.throws(()=>plan([...files,files[0]],baseline));
  assert.throws(()=>plan(['one.test.mjs'],{}));
});
test('missing / failed / cancelled / skipped dependencies and malformed output block the gate',()=>{
  for(const id of ['a','b','node25','node26']){
    for(const state of ['failure','cancelled','skipped',null]){
      const jobs=fixture();
      jobs[id].result=state;
      assert.throws(()=>check(jobs));
    }
    const jobs=fixture();delete jobs[id];assert.throws(()=>check(jobs));
  }
  for(const receipt of ['',undefined,'{}','{']){
    const jobs=fixture();jobs.a.outputs.receipt=receipt;assert.throws(()=>check(jobs));
  }
});
test('wrong version, build, shard, empty, omitted, duplicated or incomplete tests fail closed',()=>{
  for(const change of [
    r=>r.shard='a',r=>r.files=[],r=>r.files.pop(),r=>r.files[1]=r.files[0],
    r=>r.files[0].file='other.test.mjs',r=>r.files[1].passed=0,
    r=>r.files[1].tests=0,r=>r.files[0].tests=1.2,r=>r.files[1].tests=-1,
    ...['cancelled','failed','skipped','todo'].map(key=>r=>r.files[0][key]=1),
    ...Object.keys(build).map(key=>r=>r.build[key]='different')
  ]){
    const jobs=fixture(),receipt=JSON.parse(jobs.b.outputs.receipt);
    change(receipt);jobs.b=job(receipt);assert.throws(()=>check(jobs));
  }
  const jobs=fixture();jobs.a=job({build,shard:'a',files:[rows('slow.test.mjs',1)]});
  assert.throws(()=>check(jobs));
  assert.throws(()=>verify(fixture(),{...build,commit:'e'.repeat(40)},files,baseline));
});
test('native event stream needs a final passing summary, unique cases and file counts',()=>{
  const events=[
    {type:'case',file:'one.test.mjs',name:'x'},
    {type:'file',success:true,...rows('one.test.mjs',1)},
    {type:'end',success:true,...rows(undefined,1)}
  ];
  assert.deepEqual(collect(events),[rows('one.test.mjs',1)]);
  for(const bad of [[],events.slice(1),events.slice(0,-1),[events[0],...events],
    [events[0],events[1],events[1],events[2]],[events[0],events[1],{...events[2],skipped:1}]]){
    assert.throws(()=>collect(bad));
  }
});

test('missing native success or a failed summary cannot pass',()=>{
  const events=[{type:'case',file:'new.test.mjs',name:'t'},
    {type:'file',...rows('new.test.mjs',1),success:true},
    {type:'end',...rows(undefined,1),success:true}];
  for(const i of [1,2])for(const success of [false,undefined,null]){
    const copy=structuredClone(events);
    copy[i].success=success;
    assert.throws(()=>collect(copy));
  }
});

test('distinguish the new gate, integration and real browser jobs in frozen reports',async()=>{
  const {report}=await import('../../scripts/verification/report.mjs');
  const jobs=['browser A','browser B','integration (Node 26.14.0)','check (Node 26.14.0)']
    .map((name,i)=>({id:i+1,name,start:1,end:5,created:0,result:'failure',
      steps:[['Run node scripts/verification/browser.mjs'+(i===3?' gate':''),'failure',3]]}));
  const r=report([{id:1,created:0,event:'push',branch:'main',attempts:[
    {number:1,start:0,end:6,result:'failure',jobs}]}]);
  assert.deepEqual(r.issues.map(x=>x.stage),['browser','browser','build','gate']);
});

test('native runner preserves slow-first order, reports skips and exits nonzero on a real failure',async()=>{
  const {spawnSync}=await import('node:child_process');
  const {mkdtempSync,realpathSync,writeFileSync,readFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {join,basename}=await import('node:path');
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'ordered-')));
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  try{
    const files=['z.test.mjs','a.test.mjs'].map(f=>join(dir,f));
    const stream=join(dir,'events');
    const run=body=>{
      writeFileSync(files[0],"import test from 'node:test';test('slow',()=>console.log('evidence'));");
      writeFileSync(files[1],"import test from 'node:test';"+body);
      return spawnSync(process.execPath,['scripts/verification/browser-reporter.mjs',stream,...files],{env,encoding:'utf8'});
    };
    const events=()=>readFileSync(stream,'utf8').trim().split('\n').map(JSON.parse);
    const good=run("test('fast',()=>{});");
    assert.equal(good.status,0,good.stderr);
    assert.match(good.stdout,/evidence/);
    assert.deepEqual(collect(events()).map(row=>basename(row.file)),['z.test.mjs','a.test.mjs']);
    run("test.skip('skipped',()=>{});");
    const skipped=events();
    assert.equal(skipped.at(-1).skipped,1);
    assert.throws(()=>collect(skipped));
    const suite=method=>"test('runs',()=>{});test.describe"+method+"('group',()=>test('child',()=>{}));";
    for(const method of ['.skip','.todo']){
      const blocked=run(suite(method));
      assert.equal(blocked.status,1,method);
      const records=events();
      assert.throws(()=>collect(records));
    }
    assert.equal(run(suite('')).status,0);
    assert.equal(collect(events()).reduce((n,r)=>n+r.tests,0),3);
    const failed=run("test('bad',()=>{throw Error('blocked')});");
    assert.equal(failed.status,1);
    assert.match(failed.stdout,/blocked/);
    assert.equal(events().at(-1).failed,1);
  }finally{rmSync(dir,{recursive:true,force:true})}
});
