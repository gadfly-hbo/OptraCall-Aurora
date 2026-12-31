import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';

const {jobs}=parse(readFileSync('.github/workflows/ci.yml','utf8'));
test('cost controls apply to check and receipt steps only and never share a cache between jobs',()=>{
  for(const [id,job] of Object.entries(jobs)){
    const run=job.steps.find(s=>s.run==='npm run check');
    if(!run)continue;
    assert.equal(run.env.NODE_COMPILE_CACHE,'${{ runner.temp }}/compile-${{ github.job }}-${{ github.run_attempt }}');
    const browser=job.steps.find(s=>s.id==='result');
    assert.equal(browser.env.AURORA_VERIFY_REUSE,"${{ (env.VERIFY_ROLE == 'a' || env.VERIFY_ROLE == 'b') && '1' || '0' }}");
    assert.equal(browser.env.NODE_COMPILE_CACHE,run.env.NODE_COMPILE_CACHE);
    assert.equal(job.env.NODE_COMPILE_CACHE,undefined,id);
  }
  for(const job of Object.values(jobs)){
    assert.ok(job.steps[0].uses.startsWith('actions/checkout@'));
    assert.equal(job.steps[0].with?.['sparse-checkout'],undefined);
  }
});
test('per-file browser rejects overlap, leaked contexts, disconnects and changed launch options',async()=>{
  const {fileBrowser}=await import('../browser/file-browser.mjs');
  let starts=0,stops=0,connected=true,contexts=[];
  const instance={isConnected:()=>connected,contexts:()=>contexts,close:async()=>{stops++}};
  const pool=fileBrowser(async()=>{starts++;return instance},true);
  const a=await pool.open({headless:true});
  await assert.rejects(pool.open({headless:true}),/overlap/);
  contexts=[{async close(){contexts=[]}}];
  await pool.release(a);
  assert.deepEqual(contexts,[]);
  await assert.rejects(pool.open({headless:false}),/options/);
  const b=await pool.open({headless:true});
  assert.equal(starts,1);
  contexts=[{async close(){}}];
  await assert.rejects(pool.release(b),/context/);
  await assert.rejects(pool.open({headless:true}));
  await pool.stop();
  assert.equal(stops,1);
  contexts=[];
  const dead=fileBrowser(async()=>instance,true);
  const c=await dead.open({});
  connected=false;
  await assert.rejects(dead.release(c),/disconnect/);
  await assert.rejects(dead.open({}));
  await dead.stop();
});
test('fresh fallback launches once per fixture and propagates failure',async()=>{
  const {fileBrowser}=await import('../browser/file-browser.mjs');
  let launches=0,stops=0;
  const fresh=fileBrowser(async()=>{if(++launches===3)throw Error('launch');return {close:async()=>stops++}},false);
  for(let i=0;i<2;i++)await fresh.release(await fresh.open({}));
  await assert.rejects(fresh.open({}),/launch/);
  await fresh.stop();
  assert.deepEqual([launches,stops],[3,2]);
});

test('original inventory includes additions and rejects missing or repeated paths',async()=>{
  const {schedule}=await import('../../scripts/verification/engineering.mjs');
  const slow='tests/engineering/workbuddy2-e.test.mjs';
  const a='tests/client/a.test.ts',b='tests/server/b.test.ts',fresh='tests/server/new.test.ts';
  const next='tests/engineering/workbuddy2-e-followup.test.mjs';
  const all=[a,b,slow,fresh,next];
  assert.deepEqual(schedule(all,all),[slow,next,a,b,fresh]);
  assert.throws(()=>schedule([a,b,slow,next],all));
  assert.throws(()=>schedule([a,b,slow,slow,next],all));
  assert.throws(()=>schedule([],[]));
  assert.match(JSON.parse(readFileSync('package.json')).scripts.test,/engineering\.mjs tests\/server\/\*\.test\.ts tests\/client\/\*\.test\.ts tests\/engineering\/\*\.test\.mjs$/);
});
test('actual native runner starts long file first, keeps separate processes and propagates failures',async t=>{
  const {spawnSync}=await import('node:child_process');
  const {mkdtempSync,writeFileSync,mkdirSync,rmSync}=await import('node:fs');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const cwd=mkdtempSync(join(tmpdir(),'order-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const files=['tests/client/a.test.ts','tests/engineering/workbuddy2-e.test.mjs','tests/engineering/workbuddy2-e-followup.test.mjs','tests/server/b.test.ts'];
  for(const file of files){
    mkdirSync(join(cwd,file,'..'),{recursive:true});
    writeFileSync(join(cwd,file),`import test from 'node:test';test('fixture',()=>console.log('executed',process.pid));`);
  }
  const env={...process.env};
  delete env.NODE_TEST_CONTEXT;
  const run=(args=files)=>spawnSync(process.execPath,[process.cwd()+'/scripts/verification/engineering.mjs',...args],{cwd,encoding:'utf8',env});
  const ok=run();
  assert.equal(ok.status,0,ok.stdout+ok.stderr);
  assert.equal(new Set(Array.from(ok.stdout.matchAll(/executed (\d+)/g),m=>m[1])).size,4);
  assert.match(ok.stdout,/first tests\/engineering\/workbuddy2-e.test.mjs/);
  assert.notEqual(run(files.slice(1)).status,0);
  writeFileSync(join(cwd,files[0]),"import test from 'node:test';test('bad',()=>{throw Error('broken')})");
  const bad=run();
  assert.notEqual(bad.status,0);
  assert.match(bad.stdout,/broken/);
});

test('local receipt refuses the old counts without the isolation probe',async()=>{
  const {execute,matching}=await import('../../scripts/verification/local.mjs');
  const src={commit:'b'.repeat(40),tree:'a'.repeat(40),dirty:false};
  const candidate={...src,artifactSha256:'c'.repeat(64)};
  const details={semantica:{semantica:'0.7.0',python:'3.12.14'},candidate,
    browser:{...candidate,files:77,passed:544,tests:544,skipped:0,failed:0,cancelled:0,todo:0}};
  assert.equal(matching(execute('full',()=>src,k=>details[k]),src,'full'),false);
});

test('a disconnect or failed observation cannot strand other fixture resources',async()=>{
  const {fileBrowser,afterFixture}=await import('../browser/file-browser.mjs');
  const calls=[];
  let connected=true,finish;
  const browser={isConnected:()=>connected,contexts:()=>[],close:async()=>{}};
  const pool=fileBrowser(async()=>browser,true);
  const t={after(fn){finish=fn}};
  let active;
  afterFixture(t,
    ()=>{throw Error('observation')},()=>pool.release(active),
    async()=>{calls.push('Host');throw Error('Host')},
    ()=>calls.push('provider'),()=>calls.push('directory'));
  active=await pool.open({});
  connected=false;
  await assert.rejects(finish(),error=>{
    assert.deepEqual(error.errors.map(e=>e.message),['observation','browser disconnected','Host']);
    return true;
  });
  assert.deepEqual(calls,['Host','provider','directory']);
  await pool.stop();
});
