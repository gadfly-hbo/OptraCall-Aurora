import {useLegacyPreferences} from './pre-market-preferences.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {openCloud} from '../../src/server/cloud/service.ts';
import {startLocalHost} from '../../src/server/local-host.ts';
import {hasExpectedSchema} from '../../src/server/root-schema.ts';

test('CLOUD0 authenticates an exact scoped identity independently, persists membership and revokes only one grant',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-cloud-')));
 let service=openCloud(dir);
 t.after(async()=>{await service.close();rmSync(dir,{recursive:true,force:true});});
 const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
 const grant={account:'sample',space:'north',grant:'first',hash};
 service.grant(grant);
 assert.throws(()=>service.grant({...grant,space:'south'}));
 let url=await service.listen(0);
 const query=(key?:string)=>fetch(url+'/v1/identity',{headers:key?{Authorization:'Bearer '+key}:{}});
 assert.equal((await query()).status,401);
 assert.equal((await query(randomBytes(32).toString('hex'))).status,401);
 const me=await (await query(token)).json();
 assert.deepEqual(me,{contract:'aurora.cloud-identity/1',account:'sample',space:'north',grant:'first'});
 assert(!readFileSync(join(dir,'cloud.sqlite')).includes(token));
 await service.close();service=openCloud(dir);url=await service.listen(0);
 assert.deepEqual(await (await query(token)).json(),me);
 service.revoke('first');assert.equal((await query(token)).status,401);
 assert.throws(()=>service.grant(grant));
});

test('CLOUD0 rejects a credential reference shared across addresses or identities',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-cloud-scopes-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const ref={account:'demo',space:'one',grant:'example',address:'https://a.invalid',file:join(dir,'test')};
 writeFileSync(ref.file,randomBytes(32).toString('hex'),{mode:0o600});
 for(const changed of [{address:'https://b.invalid'},{space:'two',grant:'second'}]){
  const host=await startLocalHost({dataDir:join(dir,'workspace'),port:0,cloudEnvironment:{
   AURORA_CLOUD_CONNECTIONS:JSON.stringify([ref,{...ref,...changed}])}});
  try{
   const view=await (await fetch(host.origin+'/api/workspace/cloud')).json();
   assert.equal(view.routes.length,0);
  }finally{await host.close();}
 }
});

test('CLOUD0 save offline, verify, replay exact ACK, protect owner and revision, fail closed on restart/wrong space and disconnect',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-cloud-host-')));
 const cloud=openCloud(dir),address=await cloud.listen(0),file=join(dir,'reference');
 const secret=randomBytes(32).toString('hex');
 writeFileSync(file,secret,{mode:0o600});
 const first={account:'synthetic',space:'east',grant:'first'};
 cloud.grant({...first,hash:createHash('sha256').update(secret).digest('hex')});
 const separate=join(dir,'separate'),other=randomBytes(32).toString('hex');
 writeFileSync(separate,other,{mode:0o600});
 cloud.grant({...first,grant:'second',hash:createHash('sha256').update(other).digest('hex')});
 const dataDir=join(dir,'workspace');
 const opts={dataDir,port:0,cloudEnvironment:{AURORA_CLOUD_CONNECTIONS:JSON.stringify([
  {...first,address,file},{...first,space:'west',grant:'second',address,file:separate}])}};
 let host=await startLocalHost(opts);
 t.after(async()=>{await host.close();await cloud.close();rmSync(dir,{recursive:true,force:true});});
 const read=async()=>{const r=await fetch(host.origin+'/api/workspace/cloud');const body=await r.text();
  assert(!body.includes(secret)&&!body.includes(file));return JSON.parse(body);};
 const issue=(data:object)=>fetch(host.origin+'/api/workspace/cloud',{method:'POST',
  headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(data)});
 const view=await read(),[east,west]=view.routes;
 const make=(action:string,expectedRevision:number,target=east.key)=>({workspaceId:view.workspaceId,actorId:view.actorId,action,expectedRevision,operationId:randomUUID(),target});
 const save={...make('save',0),name:'测试连接'};
 assert.equal((await issue({...save,address})).status,400);
 assert.equal((await issue({...save,actorId:'not-owner'})).status,403);
 assert.equal((await issue({...save,target:'unknown'})).status,400);
 assert.equal((await issue(save)).status,200);
 assert.equal((await read()).current.state,'saved');
 assert.equal((await issue({...save,operationId:randomUUID()})).status,409);
 const verify=make('verify',1);
 const ok=await (await issue(verify)).json();assert.equal(ok.state,'verified');
 assert.equal((await read()).verifiedNow,true);
 await host.close();host=await startLocalHost(opts);
 assert.equal((await read()).verifiedNow,false);
 assert.deepEqual(await (await issue(verify)).json(),ok);
 assert.equal((await read()).verifiedNow,false);
 const swap={...make('save',2,west.key),name:'西区'};
 assert.equal((await issue(swap)).status,409);
 assert.equal((await issue({...swap,previous:east.key})).status,200);
 assert.equal((await (await issue(make('verify',3,west.key))).json()).state,'mismatch');
 assert.equal((await issue({...make('disconnect',4,west.key),previous:west.key})).status,200);
 assert.equal((await read()).current.state,'disconnected');
 assert.equal((await issue(make('verify',5,west.key))).status,409);
 assert.equal((await issue({...save,operationId:randomUUID(),expectedRevision:5})).status,200);
 assert.equal((await (await issue(make('verify',6))).json()).state,'verified');
 cloud.revoke('first');
 assert.equal((await (await issue(make('verify',7))).json()).state,'denied');
 assert.equal((await read()).verifiedNow,false);
 const db=new DatabaseSync(join(dataDir,'aurora.sqlite'),{readOnly:true});
 try{assert(hasExpectedSchema(db,34));for(const row of db.prepare('SELECT * FROM root_operations').all()){
  const s=JSON.stringify(row);assert(!s.includes(secret)&&!s.includes(file));
 }}finally{db.close();}
});

test('CLOUD0 malformed identity, redirect, revoked local access and late ACK cannot rebind or publish',async t=>{
 const {createServer}=await import('node:http');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-identity-failure-'))),file=join(dir,'token');
 writeFileSync(file,randomBytes(32).toString('hex'),{mode:0o600});
 const who={account:'demo',space:'operations',grant:'first'};
 let calls=0,foreign=0,ready!:()=>void,release!:()=>void;
 const pending=new Promise<void>(r=>ready=r),finish=new Promise<void>(r=>release=r);
 const service=createServer(async(req,res)=>{
  if(req.url!=='/v1/identity'){foreign++;res.end();return;}
  calls++;
  if(calls===1){res.writeHead(307,{Location:'/other'});res.end();return;}
  res.setHeader('Content-Type','application/json');
  const result=JSON.stringify({contract:'aurora.cloud-identity/1',...who});
  if(calls===2){res.end('{"space":"wrong",'+result.slice(1));return;}
  ready();await finish;res.end(result);
 });
 await new Promise<void>(resolve=>service.listen(0,'127.0.0.1',resolve));
 const addr=service.address();assert(addr&&typeof addr==='object');
 const address='http://127.0.0.1:'+addr.port;
 const host=await startLocalHost({dataDir:join(dir,'workspace'),port:0,cloudEnvironment:{
  AURORA_CLOUD_CONNECTIONS:JSON.stringify([{file,address,...who}])}});
 t.after(async()=>{release();await host.close();service.closeAllConnections();service.close();rmSync(dir,{recursive:true,force:true});});
 const url=host.origin+'/api/workspace/cloud',get=()=>fetch(url).then(r=>r.json());
 const {workspaceId,actorId,routes:[{key:target}]}=await get();
 function post(action:string,expectedRevision:number,extra:object={}){
  return fetch(url,{method:'POST',headers:{Origin:host.origin,'Content-Type':'application/json','X-Aurora-Request':'1'},
   body:JSON.stringify({workspaceId,actorId,target,operationId:randomUUID(),action,expectedRevision,...extra})});
 }
 assert.equal((await post('save',0,{name:'合成'})).status,200);assert.equal(calls,0);
 assert.equal((await (await post('verify',1)).json()).state,'unavailable');assert.equal(foreign,0);
 assert.equal((await (await post('verify',2)).json()).state,'unavailable');
 const late=post('verify',3);await pending;
 try{assert.equal((await post('disconnect',3,{previous:target})).status,200);}finally{release();}
 assert.equal((await late).status,409);assert.equal((await get()).current.state,'disconnected');
 assert.equal((await post('verify',4)).status,409);assert.equal(calls,3);
});

test('CLOUD0 migration 28 preserves existing workspace, original requests and assistant schema',async t=>{
 const {openWorkspaceStore}=await import('../../src/server/storage.ts');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-28-')));
 let store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:1',name:'管理者'},workspaceId=store.workspace.id,operationId=randomUUID();
 const c=store.forActor(actor).createCase({workspaceId,operationId,name:'保留原件'});
 store.close();
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 useLegacyPreferences(db);
 db.exec('DROP TABLE knowledge_outbound_events;DROP TABLE market_receipts;DROP TABLE market_intents;DROP TABLE cloud_catalogues;DROP TABLE cloud_knowledge;DROP TABLE cloud_connections;PRAGMA user_version=28');
 assert(hasExpectedSchema(db,28));db.close();
 store=openWorkspaceStore(dir);
 const api=store.forActor(actor);assert.deepEqual(api.operationResult(workspaceId,operationId),c);
 assert.equal(api.cloud.current(),null);assert.deepEqual(api.assistant.list(),[]);
});
