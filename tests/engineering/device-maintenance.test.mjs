import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import {randomUUID} from 'node:crypto';
import {setImmediate as turn} from 'node:timers/promises';
import {deviceDirectory} from '../../src/server/device-eligibility.ts';
import {digest} from '../../src/server/market-protocol.ts';

// Intercept only the peer transport. The sender, Host, ledger and chunks are real.
const original=new URL('../../src/server/device-link.ts',import.meta.url);
const link='data:text/javascript,'+encodeURIComponent(`
 export * from '${original.href}';
 export let call;
 export function connect(send){call=send;}
`);
const hooks=registerHooks({resolve(name,ctx,next){
 if(ctx.parentURL?.endsWith('/device-host.ts')&&name==='./device-link.ts')return {shortCircuit:true,url:link};
 return next(name,ctx);
}});
const {startLocalHost}=await import('../../src/server/local-host.ts');
const {connect}=await import(link);
hooks.deregister();

for(const phase of ['ping','query','chunk'])test('B07b pause during '+phase+' holds unsent chunks until resume',{timeout:10000},async t=>{
 const dataDir=mkdtempSync(join(realpathSync(tmpdir()),'aurora-transfer-'));
 let host=await startLocalHost({dataDir,port:0});
 const w=host.workspace.id,peer=randomUUID(),dir=deviceDirectory(dataDir,dataDir,w);
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const task=host.management.createTask({workspaceId:w,operationId:randomUUID(),name:'核对',initialBrief:{body:'数量',references:[],providedBy:''}});
 await host.close();
 mkdirSync(dir,{mode:0o700});
 const db=new DatabaseSync(join(dir,'private.sqlite'));
 db.exec('CREATE TABLE records(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
 db.prepare('INSERT INTO records VALUES(?,?)').run('state',JSON.stringify({peers:[
  {key:peer,agents:['qoder'],to:{ip:'100.64.0.1'},last:Date.now(),name:'书房'}]}));
 db.close();
 const reached=Promise.withResolvers(),reply=Promise.withResolvers(),done=Promise.withResolvers();
 const sent=[];
 let waiting=true;
 connect(async(_id,_to,m)=>{
  if(m.action==='chunk')sent.push(m.chunk.index);
  if(m.action===phase&&waiting){waiting=false;reached.resolve();await reply.promise;}
  if(m.action==='ping')return {agents:['qoder']};
  if(m.action==='query')return sent.length?{status:'partial',next:sent.length}:{missing:true};
  if(m.action==='chunk'&&sent.length===1)return {status:'partial'};
  if(m.action==='chunk')done.resolve();
  throw Error('No further receipt');
 });
 host=await startLocalHost({dataDir,port:0});
 const bytes=Buffer.alloc(60000,65);
 const response=await fetch(host.origin+'/api/my-devices',{method:'POST',headers:{
  Origin:host.origin,'Content-Type':'application/json','X-Aurora-Request':'1'
 },body:JSON.stringify({action:'send',peer,order:{task:task.id,version:1,revision:task.revision,
  collaboration:0,tool:'qoder',materials:[],schedule:{hours:24,runMinutes:120},confirmed:true,
  files:[{name:'a.csv',sizeBytes:bytes.length,sha256:digest(bytes),base64:bytes.toString('base64')}]}})});
 assert.equal(response.status,200,await response.text());
 await reached.promise;
 const update=host.beginUpdate();
 reply.resolve();
 await turn();
 assert.deepEqual(sent,phase==='chunk'?[0]:[]);
 assert.equal(update.ready(),phase!=='chunk');
 update.resume();
 await done.promise;
 assert.deepEqual(sent,[0,1]);
});
