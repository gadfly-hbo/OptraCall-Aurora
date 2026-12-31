import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,existsSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('bundled fixture never resolves the source Host, even if its bundle is absent',t=>{
 const dir=mkdtempSync(join(tmpdir(),'verify-host-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const url=new URL('../browser/mail-host.mjs',import.meta.url);
 const code=`
   import {registerHooks} from 'node:module';
   import assert from 'node:assert/strict';
   registerHooks({resolve(name,ctx,next){
     if(name.endsWith('/local-host.ts'))throw Error('unexpected source Host');
     return next(name,ctx);
   }});
   const {mailHost}=await import(${JSON.stringify(url.href)});
   await assert.rejects(mailHost(process.cwd()),/MAIL built Host stopped before ready/);
 `;
 const r=spawnSync(process.execPath,['--input-type=module','-e',code],{
   env:{...process.env,AURORA_BROWSER_BUNDLED:'1'},encoding:'utf8',cwd:dir,timeout:15000});
 assert.ifError(r.error);
 assert.equal(r.status,0,r.stderr);
});

test('source mode still starts a real ephemeral Host without a bundled child',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'verify-source-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const prior=process.env.AURORA_BROWSER_BUNDLED;
 try{
  process.env.AURORA_BROWSER_BUNDLED='0';
  const {mailHost}=await import('../browser/mail-host.mjs');
  const host=await mailHost(dir);
  try{
   assert.ok(host.workspace.id);
   assert.equal((await fetch(host.origin+'/api/health')).status,200);
  }finally{await host.close()}
 }finally{
  if(prior===undefined)delete process.env.AURORA_BROWSER_BUNDLED;
  else process.env.AURORA_BROWSER_BUNDLED=prior;
 }
});

test('a failed launch still closes the Host and removes only its synthetic root',async()=>{
 const {mailBrowser}=await import('../browser/mail-browser.mjs');
 let cleanup,dir,closed=false;
 const t={after(fn){cleanup=fn}};
 await assert.rejects(mailBrowser(t,'verify-broken-',()=>{},{
   async start(path){dir=path;return {async close(){closed=true;throw Error('close failed')}}},
   async open(){throw Error('launch failed')}
 }),/launch failed/);
 assert.ok(existsSync(dir));
 await assert.rejects(cleanup(),/close failed/);
 assert.ok(closed);
 assert.equal(existsSync(dir),false);
});

test('a failing test body cannot hide cleanup failures in the real reporter',t=>{
 const dir=mkdtempSync(join(tmpdir(),'verify-diagnostics-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'broken.test.mjs');
 const url=new URL('../browser/mail-browser.mjs',import.meta.url);
 writeFileSync(path,`
  import {test} from 'node:test';
  import {mailBrowser} from ${JSON.stringify(url.href)};
  test('combined failure',async t=>{
   await mailBrowser(t,'verify-fault-',()=>{throw Error('private observation')},{
    async start(){return {async close(){throw Error('private host')}}},
    async open(){return {async close(){throw Error('private browser')}}}
   });
   throw Error('primary failure');
  });
 `);
 const env={...process.env,AURORA_VERIFY_REUSE:'0'};
 delete env.NODE_TEST_CONTEXT;
 for(const args of [['--test',path],['scripts/verification/browser-reporter.mjs',join(dir,'events'),path]]){
  const r=spawnSync(process.execPath,args,{env,encoding:'utf8',timeout:20000});
  assert.ifError(r.error);
  assert.equal(r.status,1);
  const log=r.stdout+r.stderr;
  assert.match(log,/primary failure/);
  for(const step of ['releaseBrowser','stopHost','checkObservations']){
   assert.ok(log.includes('fixture cleanup failed: '+step),log);
  }
  assert.doesNotMatch(log,/private (host|browser|observation)/);
 }
});
