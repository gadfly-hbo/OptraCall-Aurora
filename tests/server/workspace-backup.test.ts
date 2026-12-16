import {useLegacyPreferences} from './pre-market-preferences.ts';
import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {openCloud} from '../../src/server/cloud/service.ts';
import {sessionKey} from '../../src/server/pi/management.ts';
import {mkdirSync,realpathSync,mkdtempSync,rmSync,writeFileSync,readFileSync,symlinkSync,unlinkSync} from 'node:fs';
import {tmpdir,userInfo} from 'node:os';
import {join} from 'node:path';
import {startLocalHost} from '../../src/server/local-host.ts';

async function fixture(t:TestContext,cloudEnvironment:NodeJS.ProcessEnv={}){
 const dataDir=mkdtempSync(join(tmpdir(),'aurora-backup-'));
 const options={dataDir,port:0,cloudEnvironment,modelEnvironment:{}};
 let host=await startLocalHost(options);
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const w=host.workspace.id;
 function add(name:string){return host.management.createCase({workspaceId:w,name,operationId:randomUUID()});}
 const personal={contract:'aurora.personal/1',workspaceId:w,actorId:'local:'+userInfo().uid,revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'};
 function post(action:string,file?:Uint8Array,headers:Record<string,string>={}){
  return fetch(host.origin+'/api/workspace/backup/'+action,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1',
   'Content-Type':file?'application/octet-stream':'application/json',...headers},body:file?new Uint8Array(file):JSON.stringify(personal)});
 }
 async function download(){
  const r=await post('export');assert.equal(r.status,200);return Buffer.from(await r.arrayBuffer());
 }
 async function preview(file:Uint8Array){
  const r=await post('preview',file);assert.equal(r.status,200);return r.json();
 }
 function confirm(file:Uint8Array,token:string){return post('restore',file,{'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'});}
 return {dataDir,w,add,post,download,preview,confirm,get host(){return host;},async reopen(){await host.close();host=await startLocalHost(options);}};
}
test('BACKUP exact bytes, atomic replacement, explicit confirmation, stale preview and restart',async t=>{
 const f=await fixture(t),original=f.add('旧版');
 const bytes=Buffer.from([0,255,0,32,4]);
 const saved=await f.host.contents.save({workspaceId:f.w,operationId:randomUUID(),name:'原件.bin',sizeBytes:bytes.length,
  sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'application/octet-stream',representation:{kind:'original_bytes'}},bytes);
 writeFileSync(join(f.dataDir,'unrelated.config'),'synthetic-excluded');
 const file=await f.download();assert.ok(file.includes(bytes));assert.ok(!file.includes('synthetic-excluded'));
 const later=f.add('恢复后不保留');
 const first=await f.preview(file);
 assert.equal(first.current.cases,2);assert.equal(first.incoming.cases,1);assert.equal(first.incoming.bytes,5);
 assert.equal((await f.post('restore',file,{'X-Aurora-Preview':first.token})).ok,false);
 f.add('并发写入');
 assert.equal((await f.confirm(file,first.token)).status,409);
 assert.deepEqual(f.host.management.get('case',f.w,later.id),later);
 const next=await f.preview(file);
 const applied=await f.confirm(file,next.token);assert.equal(applied.status,200);
 assert.equal((await applied.json()).token,next.token);
 assert.throws(()=>f.host.management.get('case',f.w,later.id));
 assert.equal((await f.confirm(file,next.token)).ok,false);
 await f.reopen();
 assert.deepEqual(f.host.management.get('case',f.w,original.id),original);
 assert.deepEqual(Buffer.from((await f.host.contents.read(f.w,saved.content.id)).bytes),bytes);
 assert.equal(f.host.contents.operation(f.w,saved.operationId)?.contentId,saved.content.id);
 const state=await fetch(f.host.origin+'/api/workspace/backup/status').then(r=>r.json());
 assert.equal(state.token,next.token);assert.equal(state.personal.intro,'seen');
});
test('BACKUP rejects another workspace, truncation, changes, tail, wrong Origin and unexpected links',async t=>{
 const a=await fixture(t),b=await fixture(t),item=a.add('不能覆盖');
 const file=await a.download(),bad=Buffer.from(file);bad[bad.length-1]=bad.at(-1)!^1;
 for(const data of [bad,file.subarray(0,-1),Buffer.concat([file,Buffer.of(0)]),Buffer.from('{}'),await b.download()]){
  assert.equal((await a.post('preview',data)).ok,false);
 }
 assert.equal((await a.post('export',undefined,{Origin:b.host.origin})).status,403);
 const {token}=await a.preview(file);
 assert.equal((await a.confirm(bad,token)).ok,false);
 const path=join(a.dataDir,'aurora-active');
 symlinkSync(join(b.dataDir,'aurora.sqlite'),path);
 assert.equal((await a.confirm(file,token)).ok,false);
 unlinkSync(path);
 assert.deepEqual(a.host.management.get('case',a.w,item.id),item);
 assert.ok(readFileSync(join(b.dataDir,'aurora.sqlite')).length>0);
});

test('BACKUP cloud receipts remain historical, secrets stay outside, original unknown retained without replay',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-backup-scope-')));
 const cloud=openCloud(dir),address=await cloud.listen(0),file=join(dir,'ref');
 t.after(async()=>{await cloud.close();rmSync(dir,{recursive:true,force:true});});
 const identity={account:'synthetic',space:'east',grant:'example'},secret=createHash('sha256').update(randomUUID()).digest('hex');
 writeFileSync(file,secret,{mode:0o600});
 cloud.grant({...identity,hash:createHash('sha256').update(secret).digest('hex')});
 const f=await fixture(t,{AURORA_CLOUD_CONNECTIONS:JSON.stringify([{...identity,address,file}])});
 const url=f.host.origin+'/api/workspace/cloud';
 const view=await fetch(url).then(r=>r.json());
 const before=await f.download();
 for(const [expectedRevision,action] of ['save','verify'].entries()){
  const r=await fetch(url,{method:'POST',headers:{Origin:f.host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},
   body:JSON.stringify({workspaceId:f.w,actorId:view.actorId,action,expectedRevision,target:view.routes[0].key,operationId:randomUUID(),...(expectedRevision?{}:{name:'测试'})})});
  assert.equal(r.status,200);
 }
 assert.equal((await fetch(url).then(r=>r.json())).verifiedNow,true);
 assert.equal((await f.post('preview',before)).status,409);
 const settings=f.host.management.modelSettings,operationId=randomUUID();
 const model=settings.save({workspaceId:f.w,actorId:view.actorId,provider:'openai',model:'gpt-6-luna',route:'official',expectedRevision:0,operationId:randomUUID()});
 settings.begin({workspaceId:f.w,actorId:view.actorId,operationId,expectedRevision:model.revision});
 const bytes=await f.download();assert.ok(!bytes.includes(secret)&&!bytes.includes(file));
 const check=await f.preview(bytes);assert.equal(check.incoming.pending,1);
 cloud.revoke(identity.grant);
 assert.equal((await f.confirm(bytes,check.token)).status,200);
 const state=await fetch(url).then(r=>r.json());
 assert.equal(state.verifiedNow,false);assert.equal(state.current.state,'verified');
 assert.equal(f.host.management.modelSettings.attempt(operationId)?.state,'unknown');
 assert.equal(f.host.management.modelSettings.attempt(operationId)?.operationId,operationId);
});

test('BACKUP actual SDK native messages and drafts reopen in the new generation, missing histories counted',async t=>{
 const f=await fixture(t),workspaceId=f.w,actorId='local:'+userInfo().uid;
 const api=f.host.management.assistant;
 const model=f.host.management.modelSettings.save({workspaceId,actorId,provider:'openai',model:'gpt-6-luna',route:'official',expectedRevision:0,operationId:randomUUID()});
 const target={kind:'workspace' as const,object:workspaceId,version:1};
 const conversation=randomUUID(),missing=randomUUID(),op=randomUUID();
 for(const id of [conversation,missing]){
  const thread=api.create(id,target),request=id===conversation?op:randomUUID();
  const draft=api.edit(id,thread.revision,{input:'原问题',scope:thread.scope});
  api.begin(id,draft.revision,request,model);api.finish(id,request,'done');
 }
 const thread=api.read(conversation);api.edit(conversation,thread.revision,{input:'下一轮问题',scope:thread.scope});
 const dir=join(realpathSync(f.dataDir),'pi-sessions',sessionKey(workspaceId,actorId,{...target,conversation}));
 mkdirSync(dir,{recursive:true,mode:0o700});
 const {SessionManager}=await import('@earendil-works/pi-coding-agent');
 const manager=SessionManager.create(dir,dir,{id:conversation});
 manager.appendCustomEntry('aurora.request',{operation:op});
 manager.appendMessage({role:'user',content:'原问题',timestamp:Date.now()});
 manager.appendMessage({role:'assistant',content:[{type:'text',text:'原回答'}],timestamp:Date.now(),api:'openai-completions',
  provider:'synthetic',model:'synthetic',stopReason:'stop',usage:{input:1,output:1,cacheRead:0,cacheWrite:0,totalTokens:2,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}}});
 const bytes=await f.download();
 unlinkSync(manager.getSessionFile()!);
 const check=await f.preview(bytes);assert.equal(check.current.unavailable,2);assert.equal(check.incoming.sessions,1);assert.equal(check.incoming.unavailable,1);
 assert.equal((await f.confirm(bytes,check.token)).status,200);
 await f.reopen();
 assert.equal(f.host.management.assistant.read(conversation).input,'下一轮问题');
 const view=await fetch(f.host.origin+'/api/assistant/view',{method:'POST',headers:{Origin:f.host.origin,'Content-Type':'application/json','X-Aurora-Request':'1','X-Aurora-Generation':check.token},body:JSON.stringify({workspaceId,actorId,conversation})}).then(r=>r.json());
 assert.equal(view.historyUnavailable,false);assert.equal(view.exchanges[0].answer,'原回答');
});

test('BACKUP KC46 package transport, body, exact versions, mapping and receipts survive restore',async t=>{
 const {f,workspaceId,actor,store,input,bytes,source}=await receptionFixture(t,'normal-minimal');
 const r=await store.receptionsForActor(actor).receive(input,{kind:'zip',bytes});
 store.close();
 const local=r.items[0]!.knowledge.local!,v=f.host.management.knowledge.version(workspaceId,local.id,1);
 const file=await f.download();assert.ok(file.includes(bytes));
 const check=await f.preview(file);assert.equal(check.incoming.receipts,1);
 assert.equal((await f.confirm(file,check.token)).status,200);
 await f.reopen();
 const reopened=openWorkspaceStore(f.dataDir);
 try{
  assert.deepEqual(reopened.receptionsForActor(actor).operation(workspaceId,input.operationId)?.receipt,r);
  assert.deepEqual(f.host.management.knowledge.version(workspaceId,local.id,1),v);
  const db=new DatabaseSync(join(reopened.dataDir,'aurora.sqlite'),{readOnly:true});
  try{
   const row=db.prepare('SELECT id FROM stored_contents WHERE sha256=?').get(source.sha256);
   assert.deepEqual(Buffer.from((await f.host.contents.read(workspaceId,String(row!.id))).bytes),bytes);
  }finally{db.close();}
 }finally{reopened.close();}
});

test('BACKUP lost payload blocks unsafe export but intact backup repairs it; second Host and bad references denied',async t=>{
 const f=await fixture(t),bytes=Buffer.from('合成原件');
 await assert.rejects(startLocalHost({dataDir:f.dataDir,port:0}));
 const saved=await f.host.contents.save({workspaceId:f.w,operationId:randomUUID(),name:'原件.bin',sizeBytes:bytes.length,
  sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'application/octet-stream',representation:{kind:'original_bytes'}},bytes);
 const file=await f.download();
 const manifestSize=file.readUInt32BE(8);
 const manifest=JSON.parse(file.subarray(44,44+manifestSize).toString());
 const offset=44+manifestSize,end=offset+manifest.files[0].size;
 const path=join(f.dataDir,'bad-reference.sqlite');
 writeFileSync(path,file.subarray(offset,end));
 const db=new DatabaseSync(path);
 db.exec('PRAGMA foreign_keys=OFF');
 const trigger=db.prepare("SELECT name,sql FROM sqlite_schema WHERE tbl_name='root_operations' AND type='trigger' AND sql LIKE '%BEFORE DELETE%'").get()!;
 db.exec('DROP TRIGGER '+trigger.name);
 db.prepare('DELETE FROM root_operations WHERE id=?').run(saved.operationId);
 db.exec(String(trigger.sql));
 db.close();
 const modified=readFileSync(path);
 manifest.files[0].size=modified.length;manifest.files[0].sha=createHash('sha256').update(modified).digest('hex');
 const header=Buffer.from(file.subarray(0,44)),m=Buffer.from(JSON.stringify(manifest));
 header.writeUInt32BE(m.length,8);createHash('sha256').update(m).digest().copy(header,12);
 assert.equal((await f.post('preview',Buffer.concat([header,m,modified,file.subarray(end)]))).ok,false);
 unlinkSync(join(f.dataDir,'contents',saved.content.id,'payload'));
 assert.equal((await f.post('export')).ok,false);
 const check=await f.preview(file);
 assert.equal(check.current.damaged,1);
 assert.equal((await f.confirm(file,check.token)).status,200);
 assert.deepEqual(Buffer.from((await f.host.contents.read(f.w,saved.content.id)).bytes),bytes);
});

test('BACKUP refuses to erase delivery history or later communication on an existing acceptance gap',async t=>{
 const f=await fixture(t),root=f.host.management;
 const op=()=>({workspaceId:f.w,operationId:randomUUID()});
 const task=root.createTask({...op(),name:'核对访谈',initialBrief:{body:'核对',references:[],providedBy:''}});
 const data=Buffer.from('原件');
 const {content}=await f.host.contents.save({...op(),name:'记录.md',sizeBytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),
  mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}},data);
 const before=await f.download();
 const {item,delivery}=await root.deliveries.receive({...op(),taskId:task.id,expectedRevision:task.revision,expectedCollaborationRevision:0,
  title:'访谈记录',kind:'final',summary:'',done:'',notDone:'',evidence:'',limits:'',source:{author:'外部提交人',occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:content.id,required:true}],replaces:null});
 const older=await f.post('preview',before);
 const review=await root.acceptance.write({...op(),taskId:task.id,deliveryId:delivery.id,version:1,expectedRevision:item.revision,
  expectedCollaborationRevision:0,decision:'supplement',note:'缺少范围',completeTask:false,previousReviewId:null,correctionReason:null,
  stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const prior=await f.download();
 const target={taskId:task.id,gapId:review.gap!.id,occurredAt:null};
 const sent=root.acceptance.communicate({...op(),...target,expectedRevision:review.item.revision,kind:'sent',evidence:'已人工通知补交'});
 root.acceptance.communicate({...op(),...target,expectedRevision:sent.item.revision,kind:'reply',evidence:'已答复'});
 assert.deepEqual([older.status,(await f.post('preview',prior)).status],[409,409]);
 const latest=await f.download(),check=await f.preview(latest);
 assert.equal((await f.confirm(latest,check.token)).status,200);
 await f.reopen();
 assert.deepEqual(f.host.management.acceptance.view(f.w,task.id,delivery.id,1).communications.map(c=>c.kind),['sent','reply']);
 assert.deepEqual(f.host.management.operationResult(f.w,sent.operationId),sent);
});

async function receptionFixture(t:TestContext,name:string){
 const f=await fixture(t),workspaceId=f.w,actor={kind:'local' as const,id:'local:'+userInfo().uid,name:userInfo().username};
 const bytes=readFileSync(new URL(`../fixtures/knowledge-delivery-packages/archives/${name}.zip`,import.meta.url));
 const source={kind:'zip' as const,name:'normal.zip',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 const store=openWorkspaceStore(f.dataDir);
 const pre=await store.packagesForActor(actor).inspect({workspaceId,source},{kind:'zip',bytes});
 const input:import('../../src/shared/knowledge-reception-contracts.ts').KnowledgeReceptionInput={
  workspaceId,operationId:randomUUID(),intent:'receive_knowledge',originOperationId:null,
  material:{workspaceId,operationId:randomUUID(),intent:'save_materials',source,inspectionDigest:pre.inspectionDigest,selectedPaths:['manifest.json',...pre.inspection.files.map(f=>f.path)]},
  items:pre.inspection.items.map(({index})=>{
   const d=pre.inspection.declaration!.items[index]!;
   return {index,external:{namespace:d.item!.namespace,item_id:d.item!.item_id,item_version:d.item!.item_version,fingerprint:d.fingerprint!},
    action:'new',id:randomUUID(),baseline:null,scope:'body_declarations',relation:'original',snapshot:null,reason:''};
  })
 };
 return {f,workspaceId,actor,store,input,bytes,source};
}

import {createKnowledgeReception} from '../../src/server/knowledge-reception.ts';
import {createKnowledgeReceptionClient} from '../../src/client/knowledge-reception-api.ts';
test('KC6 cancelled batch restores partial exact progress without replay, then resumes only on request',async t=>{
 const {f,workspaceId:w,actor,store,input,bytes}=await receptionFixture(t,'normal-three');
 const db=new DatabaseSync(join(store.dataDir,'aurora.sqlite')),stop=new AbortController();
 const knowledge=store.forActor(actor).knowledge;
 const command=createKnowledgeReception(db,w,actor,store.packagesForActor(actor),{...knowledge,async confirm(value,signal){
  const saved=await knowledge.confirm(value,signal);
  stop.abort();
  return saved;
 }});
 try{
  await assert.rejects(command.receive(input,{kind:'zip',bytes},stop.signal),{name:'AbortError'});
  assert.equal(knowledge.directory(w).totalReadable,1);
  assert.throws(()=>store.receptionsForActor({...actor,id:'other'}).operation(w,input.operationId),/FORBIDDEN/);
  await assert.rejects(command.receive({...input,items:input.items.slice(1)},null),/OPERATION_CONFLICT/);
 }finally{db.close();store.close();}
 const read=()=>createKnowledgeReceptionClient((path,init)=>fetch(f.host.origin+path,init)).operation(w,input.operationId);
 async function rejectMismatches(original:Awaited<ReturnType<typeof read>>){
  for(const field of ['version','scope','drop declarations']){
   const copy=structuredClone(original);
   const item=(copy.receipt??copy.progress)!.items[0]!;
   if(field==='version'){
    item.knowledge.local!.version=7;
    item.sourceMapping!.local.version=7;
   }else item.actualScope=field==='scope'?['body']:['body','declared_metadata','exact_source'];
   const client=createKnowledgeReceptionClient(async()=>Response.json(copy));
   await assert.rejects(client.operation(w,input.operationId),/INVALID_RESPONSE/);
   if(copy.receipt&&field!=='drop declarations'){
    const post=createKnowledgeReceptionClient(async()=>Response.json(copy.receipt));
    await assert.rejects(post.receive(input,null),/OUTCOME_UNKNOWN/);
   }
  }
 }
 const before=await read();
 await rejectMismatches(before);
 assert.equal(before.receipt,null);
 assert.equal(before.progress?.items.length,1);
 const first=before.progress!.items[0]!;
 assert.equal(first.knowledge.local?.id,input.items[0]!.id);
 assert.equal(first.knowledge.state,'accepted');
 assert.equal(before.materials?.status,'completed');
 for(const change of ['wrong request','foreign index','wrong local','wrong material','duplicate']){
  const bad=structuredClone(before),item=bad.progress!.items[0]!;
  if(change==='wrong request')bad.input.items[1]!.id=randomUUID();
  if(change==='foreign index')item.index=2;
  if(change==='wrong local')item.knowledge.local!.id=randomUUID();
  if(change==='wrong material')item.materials=[];
  if(change==='duplicate')bad.progress!.items.push(item);
  await assert.rejects(createKnowledgeReceptionClient(async()=>Response.json(bad)).operation(w,input.operationId));
 }
 const file=await f.download(),check=await f.preview(file);
 assert(file.includes(bytes));
 assert.equal((await f.confirm(file,check.token)).status,200);
 await f.reopen();
 assert.deepEqual(await read(),before);
 assert.equal(f.host.management.knowledge.directory(w).totalReadable,1);
 const restored=openWorkspaceStore(f.dataDir);
 try{
  const r=await restored.receptionsForActor(actor).resume(w,input.operationId);
  assert.deepEqual(r.items.map(i=>i.knowledge.state),['accepted','accepted','accepted']);
  assert.deepEqual(r.items[0],first);
  const complete=await read();
  assert.deepEqual(complete.receipt,r);
  await rejectMismatches(complete);
  assert.equal(f.host.management.knowledge.directory(w).totalReadable,3);
 }finally{restored.close();}
});

test('MARKET restores an exact schema 32 backup with original preferences and receipt before migration',async t=>{
 const f=await fixture(t);
 const actorId='local:'+userInfo().uid;
 const request={workspaceId:f.w,actorId,operationId:randomUUID(),expectedRevision:0,assistant:'本地',recipient:'资料组',channel:'manual'};
 const save=()=>fetch(f.host.origin+'/api/workspace/local-settings',{method:'POST',headers:{Origin:f.host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(request)});
 const original=await (await save()).json();assert.equal(original.channel,'manual');
 const file=await f.download(),offset=44+file.readUInt32BE(8);
 const manifest=JSON.parse(file.subarray(44,offset).toString());
 const end=offset+manifest.files[0].size,path=join(f.dataDir,'old.sqlite');
 writeFileSync(path,file.subarray(offset,end));
 const db=new DatabaseSync(path);
 useLegacyPreferences(db);
 db.exec('PRAGMA user_version=32;');
 db.close();
 const data=readFileSync(path);
 manifest.files[0].size=data.length;manifest.files[0].sha=createHash('sha256').update(data).digest('hex');
 const archive=(schema:number)=>{
  const header=Buffer.from(file.subarray(0,44)),m=Buffer.from(JSON.stringify({...manifest,schema}));
  header.writeUInt32BE(m.length,8);createHash('sha256').update(m).digest().copy(header,12);
  return Buffer.concat([header,m,data,file.subarray(end)]);
 };
 assert.equal((await f.post('preview',archive(33))).ok,false);
 const prior=archive(32),preview=await f.preview(prior);
 assert.equal(preview.schema,32);assert.equal((await f.confirm(prior,preview.token)).status,200);
 await f.reopen();
 assert.deepEqual((await fetch(f.host.origin+'/api/operations/'+request.operationId).then(r=>r.json())).item,original);
 const value=await fetch(f.host.origin+'/api/workspace/local-settings').then(r=>r.json());
 assert.equal(value.channel,'manual');assert.equal(value.revision,1);
 assert.equal((await fetch(f.host.origin+'/api/health').then(r=>r.json())).storage.schemaVersion,33);
});
