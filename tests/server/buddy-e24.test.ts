import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {startLocalHost} from '../../src/server/local-host.ts';
import {buddyLink} from '../../src/server/workbuddy-link.ts';

for(const scenario of ['return','revoke','pause','change','expire'] as const){
 test('E24 linked run after idle session: '+scenario,async t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'e24-'))),base=join(root,'buddy');
  mkdirSync(base,{mode:0o700});
  const host=await startLocalHost({dataDir:join(root,'work'),linkDir:join(root,'.aurora-link'),port:0});
  t.after(async()=>{await host.close();rmSync(root,{recursive:true,force:true})});
  const w=host.workspace.id;
  const id=host.management.createTask({workspaceId:w,operationId:randomUUID(),name:'报价',initialBrief:{body:'比较总成本',references:[],providedBy:''}}).id;
  const owner=async(a:object)=>await (await fetch(host.origin+'/api/personal-link',{method:'POST',headers:{origin:host.origin,'content-type':'application/json','x-aurora-link':'1'},body:JSON.stringify(a)})).json() as any;
  const bridge=buddyLink(base,randomUUID()),card=bridge.panel('current');
  const call=async(a:object)=>await card.link({body:JSON.stringify(a)}) as any;
  const {request}=await call({op:'request'});
  const scope={kind:'task',id,methods:[],submitLocal:true};
  assert.ok((await owner({op:'approve',request,scope})).ok);
  const {agent,epoch}=await call({op:'open'});
  const {round}=await call({op:'read',id,epoch});
  const ref={id,epoch,guard:round.guard};
  const {materials}=await call({...ref,op:'prepareRun'});
  // Capture only the browser launch. Exercise the real one-use confirmation and socket.
  let page:URL|undefined;
  const open=t.mock.method(childProcess,'execFile',(cmd:string,args:string[],done:()=>void)=>{
   assert.equal(cmd,'/usr/bin/open');page=new URL(args[0]!);done();
  });
  syncBuiltinESMExports();
  const authorize=async()=>{
   try{return await call({...ref,op:'authorizeMail',selected:[],materials})}
   finally{open.mock.restore();syncBuiltinESMExports()}
  };
  const grant=await authorize();
  assert.ok(page);
  const approval=await fetch(page.origin+'/local',{method:'POST',headers:{origin:page.origin,authorization:'Bearer '+page.hash.slice(1),'content-type':'application/json'},body:JSON.stringify({action:'confirm',note:''})});
  assert.ok(approval.ok);
  const input={...ref,request:grant.request};
  const {mark}=await call({...input,op:'claimRun'});
  assert.ok(mark);
  const model={conversation:'current',turn:'one',model:true};
  const result=await bridge.model(model,{op:'execute',mark});
  assert.ok('body' in result);assert.equal(result.body,'比较总成本');
  const advance=Date.now()+(scenario==='expire'?601000:110000);
  t.mock.method(Date,'now',()=>advance);
  const deliver={op:'deliver',mark,body:'本轮比较'};
  if(scenario==='revoke'||scenario==='change'||scenario==='pause')assert.ok((await owner({op:scenario,agent,epoch,...(scenario==='change'?{scope}:{})})).ok);
  assert.equal((await call({op:'read',id,epoch})).error,scenario==='revoke'?'REVOKED':scenario==='pause'?'PAUSED':'STALE');
  if(scenario!=='return'){
   await assert.rejects(bridge.model(model,deliver));
  }else{
   await assert.rejects(bridge.model({...model,conversation:'other'},deliver));
   assert.ok((await bridge.model(model,deliver)).saved);
   await assert.rejects(bridge.model(model,deliver));
   assert.equal((await call({...input,op:'collectMail'})).candidate.body,deliver.body);
   assert.equal((await call({...input,op:'peekRun'})).state,'candidate');
  }
  assert.equal(host.management.deliveries.list(w,id).deliveries.length,0);
 });
}
