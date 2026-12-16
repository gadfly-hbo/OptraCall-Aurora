import {useLegacyPreferences} from './pre-market-preferences.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {openCloud} from '../../src/server/cloud/service.ts';

test('CLOUDK exact publication, realm, operation identity, withdrawal and independent restart',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'k-remote-')));
 let cloud=openCloud(dir),url=await cloud.listen(0);
 t.after(async()=>{await cloud.close();rmSync(dir,{recursive:true,force:true});});
 const identity={account:'test',space:'one',grant:'owner'},workspaceId=randomUUID(),actorId=randomUUID(),assetId=randomUUID();
 const key=randomBytes(32).toString('hex'),other=randomBytes(32).toString('hex');
 const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
 cloud.grant({...identity,hash:hash(key)});
 cloud.grant({...identity,space:'two',grant:'other',hash:hash(other)});
 const directory=(token=key)=>fetch(url+'/v1/knowledge/'+workspaceId,{headers:{Authorization:'Bearer '+token}}).then(r=>r.json());
 const post=(x:object,token=key)=>fetch(url+'/v1/knowledge',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(x)});
 assert.equal((await fetch(url+'/v1/knowledge/'+workspaceId)).status,401);
 assert.deepEqual((await directory()).publications,[]);
 for(const id of ['ally','research'])cloud.subject({...identity,id,name:id,kind:'application'});
 assert.equal((await directory()).subjects.length,2);
 const common={identity,workspaceId,actorId,assetId};
 const item={version:2,fingerprint:hash('full'),name:'版本二',summary:'',scope:'excerpt',body:'原文节选',source:'',conditions:'',terms:[]};
 const access={subjects:['ally','research'],resource:'asset',expiresAt:null,note:''};
 const publish={...common,operationId:randomUUID(),action:'publish',item,access,barrier:0};
 assert.equal((await post(publish,other)).status,403);
 assert.equal((await post({...publish,item:{...item,scope:'metadata'}})).status,400);
 assert.equal((await post({...publish,item:{...item,originals:['private']}})).status,400);
 assert.equal((await post({...publish,access:{...access,subjects:['unknown']}})).status,403);
 assert.equal((await post({...publish,access:{...access,expiresAt:'2001-01-01T00:00:00.000Z'}})).status,403);
 const receipt=await (await post(publish)).json();
 assert.equal(receipt.operationId,publish.operationId);
 assert.deepEqual(await (await post(publish)).json(),receipt);
 assert.equal((await post({...publish,item:{...item,name:'changed'}})).status,409);
 assert.equal((await directory(other)).publications.length,0);
 const id=publish.operationId;
 const withdraw={...common,expected:[{id,subjects:['ally']}],action:'withdraw',operationId:randomUUID(),target:{kind:'grant',publicationId:id,subjects:['ally']}};
 assert.equal((await post(withdraw)).status,200);
 assert.deepEqual(await (await post(publish)).json(),receipt);
 const rows=(await directory()).publications;
 assert.equal(rows.length,1);assert.deepEqual(rows[0].active,['research']);
 assert(!JSON.stringify(rows).includes('原文节选'));
 assert.equal((await post({...publish,operationId:randomUUID()})).status,409);
 await cloud.close();cloud=openCloud(dir);url=await cloud.listen(0);
 const state=await directory();assert.deepEqual(state.publications,rows);
 assert.equal((await post({...publish,operationId:randomUUID(),barrier:state.barriers[assetId]})).status,200);
 const all={...withdraw,operationId:randomUUID(),target:{kind:'version',version:2}};
 assert.equal((await post(all)).status,409);
 const expected=(await directory()).publications.map((p:{id:string;active:string[]})=>({id:p.id,subjects:p.active}));
 assert.equal((await post({...all,expected})).status,200);
 assert.deepEqual((await directory()).publications.map((x:{active:string[]})=>x.active),[[],[]]);
 cloud.revoke(identity.grant);
 assert.equal((await post(publish)).status,401);
});


import {writeFileSync} from 'node:fs';
import {startLocalHost} from '../../src/server/local-host.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';

test('CLOUDK local intent binds original version and realm, survives restart and never sends until requested',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'k-host-'))),file=join(dir,'credential');
 const cloud=openCloud(dir),address=await cloud.listen(0);
 const key=randomBytes(32).toString('hex'),identity={account:'test',space:'one',grant:'manager'};
 writeFileSync(file,key,{mode:0o600});
 cloud.grant({...identity,hash:createHash('sha256').update(key).digest('hex')});
 cloud.subject({...identity,id:'ally',kind:'person',name:'协作者'});
 const {createServer}=await import('node:http');
 let drop=false,lost=false,staleGrant=false,requests=0;
 const relay=createServer(async(req,res)=>{
  const chunks:Buffer[]=[];for await(const chunk of req)chunks.push(chunk);
  const mutate=req.method==='POST';
  if(mutate&&drop){res.destroy();return;}
  const reply=await fetch(address+req.url,{method:req.method!,headers:{Authorization:req.headers.authorization??'','Content-Type':'application/json'},
   ...(mutate?{body:Buffer.concat(chunks)}:{})});
  const bytes=Buffer.from(await reply.arrayBuffer());
  if(mutate&&req.url==='/v1/knowledge'){requests++;if(lost){res.destroy();return;}}
  res.writeHead(reply.status,{'Content-Type':'application/json'});
  if(staleGrant&&!mutate){
   const d=JSON.parse(bytes.toString());
   if(d.publications?.length){
    const p=d.publications[0];p.withdrawn=[];p.active=p.access.subjects;p.index='ready';
    res.end(JSON.stringify(d));return;
   }
  }
  res.end(bytes);
 });
 await new Promise<void>(resolve=>relay.listen(0,'127.0.0.1',resolve));
 const addr=relay.address();assert(addr&&typeof addr==='object');
 t.after(()=>{relay.closeAllConnections();relay.close();});
 const policy={AURORA_CLOUD_RELEASES:'[]'};
 const opts={port:0,dataDir:join(dir,'local'),cloudEnvironment:{...policy,AURORA_CLOUD_CONNECTIONS:JSON.stringify([{...identity,address:'http://127.0.0.1:'+addr.port,file}])}};
 let host=await startLocalHost(opts);
 t.after(async()=>{await host.close();await cloud.close();rmSync(dir,{recursive:true,force:true});});
 const request=(path:string,input?:object)=>fetch(host.origin+'/api/'+path,input?{method:'POST',headers:{
  Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(input)}:{});
 const {workspaceId,actorId,routes:[{key:target}]}=await (await request('workspace/cloud')).json();
 const connect=(action:string,expectedRevision:number)=>request('workspace/cloud',{workspaceId,actorId,target,operationId:randomUUID(),action,expectedRevision,...(action==='save'?{name:'知识云'}:{})});
 const endpoint='workspace/provision';
 const read=async()=>{const r=await request(endpoint);assert.equal(r.status,200);return r.json();};
 const post=(x:object)=>request(endpoint,{workspaceId,actorId,route:target,...x});
 assert.equal((await connect('save',0)).status,200);
 assert.equal((await connect('verify',1)).status,200);
 assert.equal((await post({action:'sync'})).status,200);
 const assetId=randomUUID();
 const confirm=(n:number)=>request('knowledge/'+assetId+'/confirm',{workspaceId,operationId:randomUUID(),expectedRevision:n,expectedVersion:n,baseVersion:n,
  snapshot:{...emptyKnowledgeSnapshot(),name:'样本口径',body:n?'第二版':'第一版正文'},reason:n?'修订':''});
 const first=await (await confirm(0)).json();
 const plan={action:'publish',assetId,operationId:randomUUID(),version:1,fingerprint:first.version.fingerprint,scope:'excerpt',excerpt:'第一版',
  access:{subjects:['ally'],resource:'asset',expiresAt:null,note:''}};
 assert.equal((await post({...plan,excerpt:'伪造内容'})).status,400);
 assert.equal((await post(plan)).status,200);
 assert.equal((await post(plan)).status,200);
 assert.equal((await post({...plan,excerpt:'正文'})).status,409);
 assert.equal((await read()).operations.length,1);
 const hub=()=>request('workspace/hub').then(x=>x.json());
 const filtered=(s:string)=>request('knowledge?provision='+s).then(x=>x.json());
 assert.equal((await filtered('queued')).matched,1);
 const reminder=(await hub()).attention[0];assert.equal(reminder.type,'sync');
 assert.equal(reminder.path,'/knowledge?provisionOp='+plan.operationId);
 assert(!JSON.stringify(reminder).includes('第一版'));
 assert.equal((await confirm(1)).status,200);
 await host.close();host=await startLocalHost(opts);
 const send={action:'continue',operationId:plan.operationId};
 assert.equal((await post(send)).status,409);
 assert.equal((await connect('verify',2)).status,200);
 assert.equal((await read()).operations[0].phase,'queued');
 lost=true;
 assert.equal((await post(send)).status,503);
 assert.equal((await read()).operations[0].phase,'unknown');
 assert.equal((await post({action:'cancel',operationId:plan.operationId})).status,409);
 lost=false;
 assert.equal((await post({action:'sync'})).status,200);
 assert.equal(requests,1);
 const result=await read();
 assert.equal(result.operations[0].phase,'confirmed');
 assert.equal(result.catalogue.publications[0].version,1);
 assert.equal(result.catalogue.publications[0].scope,'excerpt');
 assert.equal((await hub()).attention.length,0);
 assert.equal((await hub()).activity.find((x:{action:string})=>x.action==='cloud_publish').path,reminder.path);
 assert.equal((await filtered('partial')).matched,1);
 assert.equal((await filtered('queued')).matched,0);
 const rebuild={action:'index',operationId:plan.operationId};
 if(process.env.AURORA_SEMANTICA_PYTHON){
  assert.equal((await post(rebuild)).status,200);
  const indexed=await read();
  assert.equal(indexed.catalogue.publications[0].index,'ready');
  assert.equal(indexed.operations.length,1);
 }
 const withdraw={operationId:randomUUID(),action:'withdraw',expected:[{id:plan.operationId,subjects:['ally']}],assetId,target:{kind:'asset'}};
 assert.equal((await post(withdraw)).status,200);
 assert.equal((await post({action:'cancel',operationId:withdraw.operationId})).status,200);
 assert.equal((await read()).operations[0].phase,'cancelled');
 assert.equal((await post({...send,operationId:withdraw.operationId})).status,409);
 const revoke=randomUUID();
 assert.equal((await post({...withdraw,operationId:revoke})).status,200);
 assert.equal((await post({...send,operationId:revoke})).status,200);
 assert.deepEqual((await read()).catalogue.publications[0].active,[]);
 assert.equal((await post(rebuild)).status,409);
 assert.equal((await read()).catalogue.publications[0].index,'retired');
 staleGrant=true;
 assert.equal((await post({action:'sync'})).status,409);
 assert.equal((await read()).stale,true);
 assert.deepEqual((await read()).catalogue.publications[0].active,[]);
 staleGrant=false;assert.equal((await post({action:'sync'})).status,200);
 const op=randomUUID(),resume={...send,operationId:op};
 assert.equal((await post({...plan,operationId:op})).status,200);
 drop=true;assert.equal((await post(resume)).status,503);drop=false;
 assert.equal((await post({action:'sync'})).status,200);
 assert.equal((await read()).operations[0].phase,'retry');
 assert.equal((await post({...resume,action:'cancel'})).status,409);
 assert.equal((await post(resume)).status,200);
 assert.equal((await read()).operations[0].phase,'confirmed');
 const a=randomUUID(),b=randomUUID(),c=randomUUID();
 for(const id of [a,b,c])assert.equal((await post({...plan,operationId:id})).status,200);
 assert.equal((await post({action:'cancel',operationId:b})).status,200);
 assert.equal((await post({...send,operationId:c})).status,200);
 assert.equal((await read()).operations[0].phase,'blocked');
 assert.equal((await post({action:'cancel',operationId:a})).status,200);
 assert.equal((await post({...send,operationId:c})).status,200);
 assert.equal((await read()).operations[0].phase,'confirmed');
 const linkedId=randomUUID();
 const linked=await (await request('knowledge/'+linkedId+'/confirm',{workspaceId,operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'附来源',body:'获准部分和其他资料',source:'来源方说明，不是再发布权利'},reason:''})).json();
 const expiresAt=new Date(Date.now()+3600000).toISOString();
 const approval={fingerprint:linked.version.fingerprint,scope:'excerpt',excerpt:'获准部分',access:{...plan.access,expiresAt}};
 const authorized={...plan,...approval,assetId:linkedId,operationId:randomUUID()};
 assert.equal((await post(authorized)).status,403);
 opts.cloudEnvironment.AURORA_CLOUD_RELEASES=JSON.stringify([{...approval,excerpt:undefined,excerptSha256:createHash('sha256').update(approval.excerpt).digest('hex'),actorId,route:target,basis:'独立接收审核记录 A'}]);
 await host.close();host=await startLocalHost(opts);
 assert.equal((await connect('verify',3)).status,200);
 assert.equal((await post({...authorized,scope:'full',excerpt:''})).status,403);
 assert.equal((await post({...authorized,excerpt:'其他资料'})).status,403);
 assert.equal((await post(authorized)).status,200);
 opts.cloudEnvironment.AURORA_CLOUD_RELEASES='[]';
 await host.close();host=await startLocalHost(opts);
 assert.equal((await connect('verify',4)).status,200);
 assert.equal((await post({...send,operationId:authorized.operationId})).status,200);
 assert.equal((await read()).operations[0].phase,'blocked');
 cloud.revoke(identity.grant);
 assert.equal((await post({action:'sync'})).status,503);
 assert.equal((await read()).verified,false);
 assert.equal((await read()).catalogue,null);
 assert.equal((await post({...plan,operationId:randomUUID()})).status,403);
 assert.equal((await connect('verify',5)).status,200);
 assert.equal((await read()).catalogue,null);
});

test('CLOUDK v29 migration preserves the same cloud identity and no invented operations',async t=>{
 const {openWorkspaceStore}=await import('../../src/server/storage.ts');
 const {DatabaseSync}=await import('node:sqlite');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'k-migrate-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const actor={kind:'local' as const,id:'local:42',name:'sample'};
 let store=openWorkspaceStore(dir);
 const w=store.workspace.id,conn=store.forActor(actor).cloud;
 const route={key:'1'.repeat(64),account:'north',space:'s',grant:'x',address:'https://service.invalid'};
 const saved=conn.record({workspaceId:w,actorId:actor.id,operationId:randomUUID(),action:'save',name:'sample',target:route.key,expectedRevision:0},route,'saved');
 store.close();
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 useLegacyPreferences(db);
 db.exec('DROP TABLE cloud_knowledge; DROP TABLE knowledge_outbound_events;DROP TABLE market_receipts;DROP TABLE market_intents;DROP TABLE cloud_catalogues; PRAGMA user_version=29');db.close();
 store=openWorkspaceStore(dir);
 try{
  const r=store.forActor(actor);
  assert.deepEqual(r.cloud.current(),saved);
  assert.deepEqual(r.provision.history(),[]);
  assert.deepEqual(r.operationResult(w,saved.operationId),saved);
 }finally{store.close();}
});
