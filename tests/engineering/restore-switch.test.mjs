import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {randomUUID} from 'node:crypto';
import {existsSync,mkdtempSync,realpathSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir,userInfo} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {unpack} from '../../src/server/backup-archive.ts';
import {activate,generation} from '../../src/server/workspace-generation.ts';
import {mountChannels} from '../../src/server/channel-host.ts';

let fault='';
const hook=registerHooks({resolve(specifier,ctx,next){
 if(ctx.parentURL?.endsWith('/local-host.ts')){
  if(specifier==='./workspace-generation.ts'||specifier==='./channel-host.ts')
   return {url:import.meta.url,shortCircuit:true};
 }
 return next(specifier,ctx);
}});
export {generation};
export {regular} from '../../src/server/workspace-generation.ts';
export function activateWithFault(...args){
 const ok=activate(...args);
 if(fault==='rename')throw Error('Lost rename result');
 if(fault==='unknown'){
  writeFileSync(join(args[0],'aurora-active'),'unreadable');
  throw Error('Pointer unreadable after rename');
 }
 if(fault==='sync')return false;
 return ok;
}
export {activateWithFault as activate};
export function mountWithFault(...args){
 const channels=mountChannels(...args),store=args[0];
 // S09 eliminates reconnection entirely. Exercise the real cleanup failure
 // after publishing, and catch any attempt to bring the former Host back.
 assert.equal('mail' in channels,false);
 assert.equal('market' in channels,false);
 const close=store.close.bind(store);
 store.close=()=>{close();if(fault==='cleanup')throw Error('Prior cleanup failed');};
 return channels;
}
export {mountWithFault as mountChannels};
let startLocalHost;
test.before(async()=>{({startLocalHost}=await import('../../src/server/local-host.ts'));
hook.deregister();});

async function fixture(t){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'restore-switch-')));
 const options={dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{}};
 const h=await startLocalHost(options),w=h.workspace.id,actorId='local:'+userInfo().uid;
 t.after(async()=>{fault='';await h.close();rmSync(dir,{recursive:true,force:true});});
 const url=h.origin+'/api/workspace/backup/';
 const request=(action,data,headers={})=>fetch(url+action,{method:'POST',headers:{Origin:h.origin,'X-Aurora-Request':'1',
  'Content-Type':data?'application/octet-stream':'application/json',...headers},
  body:data??JSON.stringify({contract:'aurora.personal/1',workspaceId:w,actorId,revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'})});
 return {dir,options,h,w,actorId,url,request};
}
for(const point of ['rename','sync','cleanup','retired'])test('B08 preserve actual generation after '+point,async t=>{
 const {dir,options,h,w,url,request}=await fixture(t);
 const snapshot=Buffer.from(await (await request('export')).arrayBuffer());
 h.management.createCase({workspaceId:w,operationId:randomUUID(),name:'留在前目录'});
 const {token}=await (await request('preview',snapshot)).json();
 fault=point;
 const headers={'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'};
 const result=await request('restore',snapshot,headers);
 fault='';
 const active=generation(dir);
 assert.equal(active.token,token);
 if(point==='retired'){
  const stale=await fetch(h.origin+'/api/agent-mail/native',{method:'POST',headers:{Origin:h.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:'{}'});
  assert.equal(stale.status,409);
  const old=await fetch(h.origin+'/api/agent-mail/native',{method:'POST',headers:{Origin:h.origin,'X-Aurora-Generation':token,'X-Aurora-Request':'1','Content-Type':'application/json'},body:'{}'});
  assert.equal(old.status,410);
 }
 assert.equal(existsSync(join(dir,'aurora.sqlite')),true);
 assert.equal((await (await fetch(url+'status')).json()).token,token);
 assert.equal(result.status,200);
 const receipt=await result.json();
 assert.equal(receipt.token,token);
 if(point==='sync'||point==='rename')assert.equal(receipt.durable,false);
 assert.equal((await request('restore',snapshot,headers)).status,409);
 assert.equal(h.management.list('case',w).length,0);
 await h.close();
 const reopened=await startLocalHost(options);
 try{assert.equal(reopened.management.list('case',w).length,0);}finally{await reopened.close();}
});

test('B08 mixed archive without validator is retained and rejected before activation',async t=>{
 const {dir,h,w,actorId,request}=await fixture(t);
 const api=h.management.assistant;
 const id=randomUUID(),thread=api.create(id,{kind:'workspace',object:w,version:1});
 api.edit(id,thread.revision,{input:'保留助手记录',scope:thread.scope});
 const data=await request('export');assert.equal(data.status,200);
 const bytes=Buffer.from(await data.arrayBuffer()),file=join(dir,'original.aurora');
 writeFileSync(file,bytes);
 const target=join(dir,'preview');mkdirSync(target);
 const current=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});
 try{
  await assert.rejects(unpack(file,target,current,{w,actor:{kind:'local',id:actorId,name:'本人'}}),{code:'SESSION_VALIDATOR_REQUIRED'});
 }finally{current.close();}
 assert.deepEqual(readFileSync(file),bytes);
 assert.equal(generation(dir).token,'');
 assert.equal(api.read(id).input,'保留助手记录');
});

test('B08 file substitution, expired preview and superseded confirmations never publish',async t=>{
 const {dir,h,w,request}=await fixture(t);
 const data=Buffer.from(await (await request('export')).arrayBuffer());
 const preview=async()=>(await (await request('preview',data)).json()).token;
 const confirm=(token,file=data)=>request('restore',file,{'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'});
 const first=await preview(),second=await preview();
 assert.equal((await confirm(first)).status,409);
 const other=Buffer.from(data);other[other.length-1]^=1;
 assert.equal((await confirm(second,other)).status,409);
 const now=Date.now;
 try{
  Date.now=()=>now()+901000;
  assert.equal((await confirm(second)).status,409);
 }finally{Date.now=now;}
 assert.equal(generation(dir).token,'');
 assert.equal(h.management.createCase({workspaceId:w,operationId:randomUUID(),name:'仍可办理'}).name,'仍可办理');
});

test('B08 unreadable pointer after publish freezes access and keeps both directories',async t=>{
 const {dir,h,w,url,request}=await fixture(t);
 const data=Buffer.from(await (await request('export')).arrayBuffer());
 h.management.createCase({workspaceId:w,operationId:randomUUID(),name:'旧目录'});
 const {token}=await (await request('preview',data)).json();
 fault='unknown';
 const result=await request('restore',data,{'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'});
 fault='';
 assert.equal(result.ok,false);
 assert.equal((await fetch(url+'status')).status,503);
 assert.equal((await fetch(h.origin+'/api/health')).status,503);
 assert.equal(readFileSync(join(dir,'aurora-active'),'utf8'),'unreadable');
 for(const [root,count] of [[dir,1],[join(dir,'restored-'+token),0]]){
  const db=new DatabaseSync(join(root,'aurora.sqlite'),{readOnly:true});
  try{assert.equal(db.prepare('SELECT count(*) n FROM cases').get().n,count);}finally{db.close();}
 }
});

test('B08 an unverified runner slot cannot be abandoned by restoring an earlier snapshot',async t=>{
 const {dir,h,w,request}=await fixture(t);
 const data=Buffer.from(await (await request('export')).arrayBuffer());
 const {token}=await (await request('preview',data)).json();
 const slot=join(dir,'agent-mail-runner','active');
 mkdirSync(slot,{recursive:true});writeFileSync(join(slot,'owner'),'pending');
 const result=await request('restore',data,{'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'});
 assert.equal(result.status,503);
 assert.equal(generation(dir).token,'');
 assert.equal(readFileSync(join(slot,'owner'),'utf8'),'pending');
 assert.equal(h.management.createCase({workspaceId:w,operationId:randomUUID(),name:'原目录仍可办理'}).name,'原目录仍可办理');
});
