import {legacyMailFixture} from './legacy-mail-fixture.ts';
import {MailTransportError} from './legacy-dispatch/agent-mail-transport.ts';
import {deviceKey,sealGrant} from './legacy-dispatch/agent-mail-signature.ts';
import type {MailMessage,MailTransport} from './legacy-dispatch/agent-mail-transport.ts';
import type {Thread} from '../../src/server/agent-mail-store.ts';
import {useLegacyPreferences} from './pre-market-preferences.ts';
import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {legacyMarketStore} from './legacy-market-store.ts';
import {openCloud} from '../../src/server/cloud/service.ts';
import {sessionKey} from '../../src/server/pi/management.ts';
import {mkdirSync,realpathSync,mkdtempSync,rmSync,writeFileSync,readFileSync,symlinkSync,unlinkSync} from 'node:fs';
import {tmpdir,userInfo} from 'node:os';
import {join} from 'node:path';
import {startLocalHost} from '../../src/server/local-host.ts';

async function fixture(t:TestContext,cloudEnvironment:NodeJS.ProcessEnv={},mailTransport?:MailTransport){
 const dataDir=mkdtempSync(join(tmpdir(),'aurora-backup-'));
 const options={dataDir,port:0,cloudEnvironment,modelEnvironment:{}};
 let host=await startLocalHost(options);
 const legacy=mailTransport?await legacyMailFixture({dataDir,mailTransport}):undefined;
 t.after(async()=>{await legacy?.close();await host.close();rmSync(dataDir,{recursive:true,force:true});});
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
 return {dataDir,legacy,w,personal,add,post,download,preview,confirm,get host(){return host;},async reopen(){await host.close();host=await startLocalHost(options);}};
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
 assert.equal((await fetch(f.host.origin+'/api/health').then(r=>r.json())).storage.schemaVersion,38);
});

function mailArchive(file:Buffer,path:string,sql:string,schema=38){
 const offset=44+file.readUInt32BE(8);
 const manifest=JSON.parse(file.subarray(44,offset).toString());
 const end=offset+manifest.files[0].size;
 writeFileSync(path,file.subarray(offset,end));
 const db=new DatabaseSync(path);
 try {db.exec(sql);} finally {db.close();}
 const data=readFileSync(path);
 manifest.schema=schema;
 manifest.files[0].size=data.length;manifest.files[0].sha=createHash('sha256').update(data).digest('hex');
 const header=Buffer.from(file.subarray(0,44)),m=Buffer.from(JSON.stringify(manifest));
 header.writeUInt32BE(m.length,8);createHash('sha256').update(m).digest().copy(header,12);
 return Buffer.concat([header,m,data,file.subarray(end)]);
}

test('Agent Mail restores an exact pre-mail archive and refuses it once mail history exists',async t=>{
 const f=await fixture(t),item=f.add('迁移前保留的记录');
 const prior=mailArchive(await f.download(),join(f.dataDir,'pre-mail.sqlite'),'DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;DROP TABLE memory_links;DROP TABLE memory_versions;DROP TABLE IF EXISTS assistant_preferences;DROP TABLE IF EXISTS assistant_usage;DROP TABLE agent_mail_records;PRAGMA user_version=33;',33);
 const preview=await f.preview(prior);
 assert.equal(preview.schema,33);
 assert.equal((await f.confirm(prior,preview.token)).status,200);
 await f.reopen();
 assert.deepEqual(f.host.management.get('case',f.w,item.id),item);
 const active=new DatabaseSync(join(f.dataDir,'restored-'+preview.token,'aurora.sqlite'));
 try {
  assert.equal(active.prepare('PRAGMA user_version').get()!.user_version,38);
  const key=randomUUID();
  active.prepare("INSERT INTO agent_mail_records VALUES(?,?,'contact',?,NULL,?)").run(f.w,'local:'+userInfo().uid,key,JSON.stringify({key}));
 } finally { active.close(); }
 assert.equal((await f.post('preview',prior)).status,409);
});

async function mailFixture(t:TestContext,lost=false,cancelledInvite=false){
 const inbox:MailMessage[]=[],from='host@example.org',to='peer@example.net';
 let subject='',sends=0;
 const f=await fixture(t,{},{
  async me(){return from;},async list(dir){return dir==='inbox'?inbox:[];},
  async send(x){subject=x.subject;sends++;if(cancelledInvite&&sends===1)throw new MailTransportError('offline',true);if(lost)throw Error('lost');},
  async read(id){return inbox.find(m=>m.id===id)!;},async download(){return Buffer.from('A,2');}
 });
 const {id:task}=f.host.management.createTask({workspaceId:f.w,operationId:randomUUID(),caseId:null,name:'核对回执',initialBrief:{body:'交付数量，核对合成总计。',references:[],providedBy:'合成'}});
 const before=await f.download();
 async function mail(x:object){
  const origin=f.legacy!.origin;
  const r=await fetch(origin+'/api/tasks/'+task+'/agent-mail',{method:'POST',
   headers:{Origin:origin,'X-Aurora-Request':'1','Content-Type':'application/json'},
   body:JSON.stringify({workspaceId:f.w,operationId:randomUUID(),...x})});
  assert.equal(r.status,200);return r.json();
 }
 const value={key:'',name:'收件人',email:to,github:'',enabled:true,preferred:false,type:'person',rev:0};
 const c=(await mail({action:'save',value})).contacts[0];
 await mail({action:'check'});
 const bytes=Buffer.from('核对材料');
 const {content}=await f.host.contents.save({workspaceId:f.w,operationId:randomUUID(),name:'原件.txt',sizeBytes:bytes.length,
  sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/plain',representation:{kind:'original_bytes'}},bytes);
 const v=f.host.management.collaboration.view(f.w,task);
 const draft={mode:'direct',contact:c.key,rev:c.rev,sync:false,line:'',input:{workspaceId:f.w,id:task,operationId:randomUUID(),
  expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,expectedBriefVersion:1,kind:'initial',predecessorId:null,
  recipient:to,visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[content.id],requirementsConfirmed:true,note:''}};
 if(cancelledInvite){
  const invite={mode:'invite',contact:c.key,rev:c.rev,sync:false,line:'欢迎协作'};
  const send=async()=>mail({action:'send',draft:invite,token:(await mail({action:'preview',draft:invite})).token});
  const old=(await send()).threads[0];
  assert.equal(old.entries[0].status,'failed');
  await mail({action:'cancel',thread:old.key,entry:old.entries[0].key,message:'确认尚未发出'});
  const next=await send();assert.equal(next.threads.length,2);
 }
 const {token}=await mail({action:'preview',draft});
 const key=(await mail({action:'send',draft,token})).threads[0].key;
 async function receive(body:string,attach=false){
  inbox.push({id:randomUUID(),from:to,to:[from],subject:'Re: '+subject,time:Date.now(),body,messageId:null,references:[],replyTo:null,
   attachments:attach?[{id:'file',name:'结果.csv',size:3}]:[]});
  const entry=(await mail({action:'sync',thread:key})).threads[0].entries.at(-1);
  await mail({action:'confirm',entry:entry.key,thread:key,message:'合成测试独立核对'});
 }
 return {f,task,before,key,receive,sends:()=>sends};
}

test('Agent Mail backup keeps owner and operation history, including pending results',async t=>{
 const {f,task,before,key}=await mailFixture(t,true);
 const actor='local:'+userInfo().uid;
 const db=new DatabaseSync(join(f.dataDir,'aurora.sqlite'));
 try {
  const initial=JSON.parse(String(db.prepare("SELECT payload FROM agent_mail_records WHERE kind='thread'").get()!.payload)) as Thread;
  assert.equal(initial.entries[0]!.status,'unknown');
  const exact=await f.download();
  assert.equal((await f.preview(exact)).schema,38);
  assert.equal((await f.post('preview',before)).status,409);
  db.prepare("UPDATE agent_mail_records SET payload=? WHERE kind='thread'").run(JSON.stringify({...initial,status:'结果待人工核对'}));
  assert.equal((await f.post('preview',exact)).status,409);
  db.exec("UPDATE agent_mail_records SET actor='local:other' WHERE kind='thread'");
  assert.equal((await f.post('export')).status,422);
  for(const payload of ['[]','bad',JSON.stringify({key,task:randomUUID()}),JSON.stringify({task,key:randomUUID()})]) {
   db.prepare("UPDATE agent_mail_records SET actor=?,payload=? WHERE kind='thread'").run(actor,payload);
   assert.equal((await f.post('export')).status,422);
  }
 } finally { db.close(); }
});

test('Agent Mail validates the original handoff, recipient, applied result, file and allowed actions before restore',async t=>{
 const {f,task,receive,sends}=await mailFixture(t);
 await receive('【承接】');await receive('【交付】合成结果',true);
 const prior=await f.download();
 const forged=mailArchive(prior,join(f.dataDir,'forged.sqlite'),"UPDATE agent_mail_records SET payload=json_set(payload,'$.autoReceive',1) WHERE kind='thread'");
 assert.equal((await f.post('preview',forged)).status,422);
 const db=new DatabaseSync(join(f.dataDir,'aurora.sqlite'));
 try {
  const raw=String(db.prepare("SELECT payload FROM agent_mail_records WHERE kind='thread'").get()!.payload);
  const write=db.prepare("UPDATE agent_mail_records SET payload=? WHERE kind='thread'");
  const changes:((v:Thread)=>void)[]=[
   v=>{Object.assign(v.entries[0]!,{recorded:'confirmed'});},v=>{v.handoffId=randomUUID();},v=>{v.contact.email='other@example.org';},v=>{v.version++;},
   v=>{v.entries[0]!.files[0]!.text='改稿';},v=>{v.entries[0]!.files.pop();},v=>{v.entries[2]!.deliveryId=randomUUID();},
   v=>{v.entries[2]!.files[0]!.contentId=randomUUID();},v=>{v.entries[2]!.files[0]!.name='../file';},
   v=>{v.entries[1]!.kind='婉拒';v.entries[1]!.body='【婉拒】';},v=>{v.entries[2]!.body='【交付】伪造正文';},v=>{v.entries[2]!.files=[];},v=>{v.entries[2]!.actions=['retry'];},
   v=>{Object.assign(v,{autoReceive:true});},v=>{Object.assign(v.contact,{privateKey:'synthetic'});},
  ];
  for(const change of changes){
   const value=JSON.parse(raw) as Thread;
   change(value);write.run(JSON.stringify(value));
   const r=await f.post('export');await r.arrayBuffer();assert.equal(r.status,422);
  }
  write.run(raw);
 } finally {db.close();}
 const preview=await f.preview(prior);
 assert.equal((await f.confirm(prior,preview.token)).status,200);
 for(const restart of [false,true]){
  if(restart)await f.reopen();
  const url=f.host.origin+'/api/tasks/'+task+'/agent-mail';
  const history=await (await fetch(url)).json();
  assert.equal(history.from,null);assert.equal(history.threads[0].sync,false);
  assert.equal(history.threads[0].entries.length,3);
  for(const entry of history.threads[0].entries)assert.deepEqual(entry.actions,[]);
  const replay=await fetch(url,{method:'POST',headers:{Origin:f.host.origin,'X-Aurora-Generation':preview.token,'X-Aurora-Request':'1','Content-Type':'application/json'},
   body:JSON.stringify({workspaceId:f.w,operationId:randomUUID(),action:'sync',thread:history.threads[0].key})});
  assert.equal(replay.status,410);assert.equal(sends(),1);
 }
});

test('Agent Mail keeps explicitly cancelled unsent invitations alongside the subsequent contact',async t=>{
 const {f,sends}=await mailFixture(t,false,true);
 const prior=await f.download();
 assert.equal((await f.preview(prior)).schema,38);
 assert.equal(sends(),3);
});

test('Agent Mail rejects a changed authorization despite a syntactically valid signature and keeps a genuine historical package',async t=>{
 const f=await fixture(t),r=f.host.management;
 const task=r.createTask({workspaceId:f.w,operationId:randomUUID(),caseId:null,name:'定向委托',initialBrief:{body:'验收与交付',references:[],providedBy:''}});
 const route={publisher:1,anchor:'a'.repeat(40),repositoryId:'ID',repo:'owner/private',login:'owner'};
 const legacy=legacyMarketStore(f.dataDir);
 const writer=legacy.forActor({kind:'local',id:'local:'+userInfo().uid,name:userInfo().username});
 const pending=await writer.market.publish({
  connection:route,async verify(){throw Error('offline');},async lookup(){return 1;},async read(){return [];},
  async append(){throw Error('unexpected');},async download(){throw Error('unexpected');},
 },{workspaceId:f.w,id:task.id,operationId:randomUUID(),expectedRevision:task.revision,expectedBriefVersion:1,
  expectedCollaborationRevision:0,kind:'initial',predecessorId:null,recipient:'owner',visibility:'restricted',publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''},'directed',
  sealGrant(deviceKey(),deviceKey().publicKey,route,'codex',Date.now(),randomUUID())).finally(()=>legacy.close());
 assert.equal(pending.intent?.state,'pending');
 assert.equal((await f.preview(await f.download())).schema,38);
 const db=new DatabaseSync(join(f.dataDir,'aurora.sqlite'));
 try{
  db.exec("UPDATE agent_mail_records SET payload=json_set(payload,'$.mailAuthorization.tool','qoder') WHERE kind='seal'");
  const r=await f.post('export');await r.arrayBuffer();
  assert.equal(r.status,422);
 }finally{db.close();}
});

test('B07a failed generation preparation retains the original writer across subsequent restores',async t=>{
 const f=await fixture(t),original=f.add('原记录'),file=await f.download();
 const {token}=await f.preview(file),target=join(f.dataDir,'restored-'+token);
 mkdirSync(target);
 writeFileSync(join(target,'unknown'),'keep');
 assert.equal((await f.confirm(file,token)).status,422);
 assert.equal(readFileSync(join(target,'unknown'),'utf8'),'keep');
 assert.deepEqual(f.host.management.get('case',f.w,original.id),original);
 f.add('继续办理');
 let current='';
 for(let i=0;i<2;i++){
  const headers={'X-Aurora-Generation':current};
  const preview=await f.post('preview',file,headers);
  assert.equal(preview.status,200);
  const next=(await preview.json()).token;
  assert.equal((await f.post('restore',file,{...headers,'X-Aurora-Preview':next,'X-Aurora-Confirm':'replace'})).status,200);
  current=next;
  assert.equal(readFileSync(join(f.dataDir,'aurora-active'),'utf8'),current);
  await assert.rejects(startLocalHost({dataDir:f.dataDir,port:0}),/locked/);
  await assert.rejects(startLocalHost({dataDir:join(f.dataDir,'restored-'+current),port:0}),/generation/i);
  assert.deepEqual(f.host.management.get('case',f.w,original.id),original);
 }
 await f.reopen();
 assert.deepEqual(f.host.management.get('case',f.w,original.id),original);
});
test('W2 pre-policy backup cannot undo revocation, exact settings and notes restore with the workspace',async t=>{
 const f=await fixture(t),actorId='local:'+userInfo().uid;
 const task=f.host.management.createTask({workspaceId:f.w,operationId:randomUUID(),name:'回访'});
 const old=mailArchive(await f.download(),join(f.dataDir,'v34.sqlite'),'DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;DROP TABLE memory_links;DROP TABLE memory_versions;DROP TABLE assistant_preferences;DROP TABLE assistant_usage;PRAGMA user_version=34;',34);
 assert.equal((await f.preview(old)).schema,34);
 let generation='';
 const policy=async(data:object={})=>{
  const r=await fetch(f.host.origin+'/api/assistant/'+('change' in data?'policy-save':'policy'),{method:'POST',
   headers:{Origin:f.host.origin,'X-Aurora-Request':'1','Content-Type':'application/json','X-Aurora-Generation':generation},
   body:JSON.stringify({workspaceId:f.w,actorId,conversation:'',...data})});
  assert.equal(r.status,200);return r.json();
 };
 await policy({revision:0,change:{type:'note',task:task.id,text:'本人稿'}});
 await policy({revision:1,change:{type:'revoke'}});
 assert.equal((await f.post('preview',old)).status,409);
 const current=await f.download(),preview=await f.preview(current);
 assert((await f.confirm(current,preview.token)).ok);
 await f.reopen();
 generation=preview.token;
 const restored=await policy();
 assert.equal(restored.state,'revoked');assert.equal(restored.notes[task.id],'本人稿');
});

test('W7 restoring an older backup protects saved drafts, formal versions and changed personal notes across restart',async t=>{
 const f=await fixture(t),op=()=>({workspaceId:f.w,operationId:randomUUID()});
 const {briefs,assistant}=f.host.management;
 const task=f.host.management.createTask({...op(),name:'同一份投资测算'});
 const first=await f.download(),preview=await f.preview(first);
 const guard=async(bytes:Uint8Array)=>{
  const response=await f.post('preview',bytes);
  assert.equal(response.status,409);
  assert.equal((await response.json()).error,'OPERATIONS_CHANGED');
 };
 briefs.saveDraft({...op(),id:task.id,baseTaskRevision:task.revision,baseVersion:1,expectedDraftRevision:0,
  body:'保留手写测算',references:[],reason:'',providedBy:''});
 assert.equal((await f.confirm(first,preview.token)).status,409);
 await guard(first);
 const draft=briefs.view(f.w,task.id).draft!;
 assert.equal(draft.body,'保留手写测算');
 const edited=await f.download();
 await f.preview(edited);
 briefs.save({...op(),id:task.id,expectedRevision:task.revision,expectedVersion:1,draftRevision:draft.revision});
 await guard(first);await guard(edited);
 const c=randomUUID(),thread=assistant.create(c,{kind:'workspace',object:f.w,version:1});
 const formal=await f.download();
 const next=assistant.edit(c,thread.revision,{input:'本人输入',scope:thread.scope});
 await guard(formal);
 const note=await f.download();
 assistant.edit(c,next.revision,{input:next.input,scope:{...next.scope,temporary:'另存于临时资料'}});
 await guard(note);
 const latest=await f.download(),checked=await f.preview(latest);
 assert.equal((await f.confirm(latest,checked.token)).status,200);
 await f.reopen();
 const view=f.host.management.briefs.view(f.w,task.id);
 assert.equal(view.current?.version,2);assert.equal(view.current.body,'保留手写测算');
 assert.equal(f.host.management.assistant.read(c).scope.temporary,'另存于临时资料');
});

test('A14 backup and restore keep the exact external verification without turning it into local content',async t=>{
 const f=await fixture(t),workspaceId=f.w,r=f.host.management;
 const id=r.createTask({workspaceId,operationId:randomUUID(),name:'开发交付',initialBrief:{body:'交付 PR、准确版本及说明。',references:[],providedBy:''}}).id;
 const edit=()=>{const v=r.collaboration.view(workspaceId,id);return {workspaceId,id,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};};
 const h=(await r.collaboration.prepare({...edit(),expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'合成开发者',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''})).handoff!;
 for(const kind of ['sent','accepted'] as const)await r.collaboration.fact({...edit(),handoffId:h.id,kind,evidence:'合成确认',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 const {expectedRevision,expectedCollaborationRevision}=edit(),url='https://github.com/example/puzzle/pull/18';
 const result=await r.deliveries.receive({workspaceId,taskId:id,operationId:randomUUID(),expectedRevision,expectedCollaborationRevision,
  title:'外部版本',kind:'final',summary:'',done:'',notDone:'',evidence:'',limits:'',source:{author:'合成开发者',occurredAt:null},replaces:null,
  basis:{kind:'handoff',handoffId:h.id},materials:[{kind:'link',name:'PR',required:false,url}],
  external:{url,revision:'b'.repeat(40),description:'提交运行说明与代码',evidence:'已复核运行测试',accessible:true,permitted:true}});
 const file=await f.download(),preview=await f.preview(file);
 assert.equal((await f.confirm(file,preview.token)).status,200);
 await f.reopen();
 const context=await f.host.management.acceptance.context(workspaceId,id,result.delivery.id,1);
 assert.deepEqual(context.detail.delivery.basis.external,result.delivery.basis.external);
 assert.equal(context.detail.completeOriginal,false);assert.equal(context.detail.acceptanceBasis,'external');assert.equal(context.canComplete,true);
});

for(const scenario of ['unknown','waiting','active','submitted','done','stopped','invite'] as const){
 test('A16 independent Host restores old mail, never contacts the sender and preserves '+scenario,async t=>{
  const {f,task,receive,sends}=await mailFixture(t,scenario==='unknown',scenario==='invite');
  const w=f.w;
  const view=()=>f.host.management.collaboration.view(w,task);
  const version=()=>({workspaceId:w,operationId:randomUUID(),expectedRevision:view().item.revision,expectedCollaborationRevision:view().revision});
  if(['active','submitted','done','stopped'].includes(scenario))await receive('【承接】');
  if(scenario==='submitted'||scenario==='done')await receive('【交付】合成交付',true);
  if(scenario==='done'){
   const [d]=f.host.management.deliveries.list(w,task).deliveries;
   assert.ok(d);
   await f.host.management.acceptance.write({...version(),taskId:task,deliveryId:d.id,version:1,decision:'accepted',
    note:'逐件核对原结果',completeTask:true,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
   assert.equal(view().item.status,'done');
  }
  const record=(kind:'stopped'|'accepted'|'started')=>f.host.management.collaboration.fact({...version(),id:task,
   handoffId:view().currentHandoffId!,kind,evidence:'核对原委托与对方书面反馈',occurredAt:null,materialsProvided:false,
   rightsDisposition:kind==='stopped'?'已停妥并解除访问权限':'',priorStateBasis:'原邮件及对方独立确认'});
  if(scenario==='stopped'){
   await record('stopped');
   assert.equal(view().currentHandoffId,null);
  }
  const previous=view(),total=sends();
  const archive=await f.download(),preview=await f.preview(archive);
  assert.equal((await f.confirm(archive,preview.token)).status,200);
  await f.reopen();
  assert.deepEqual(view(),previous);
  const history=async()=>{
   const origin=f.host.origin,path=origin+'/api/tasks/'+task+'/agent-mail';
   const read=await fetch(path);
   assert.equal(read.status,200);
   assert.equal((await fetch(path,{method:'POST',headers:{Origin:origin,'X-Aurora-Generation':preview.token,'X-Aurora-Request':'1','Content-Type':'application/json'},
    body:JSON.stringify({action:'sync',workspaceId:w,operationId:randomUUID()})})).status,410);
   return (await read.json()).threads;
  };
  const threads=await history();
  assert.ok(threads.length);
  if(scenario==='unknown'){
   assert.equal(threads[0].entries[0].status,'unknown');
   assert.equal(view().currentHandoffId,null);
  }else if(scenario==='waiting'){
   await record('accepted');
   assert.equal(view().adoptedHandoffId,previous.currentHandoffId);
   assert.equal(view().facts.at(-1)?.source,'manual');
  }else if(scenario==='active'){
   await record('started');
   assert.equal(view().item.status,'running');
   await record('stopped');assert.equal(view().currentHandoffId,null);
  }else if(scenario==='invite'){
   assert.ok(threads.some((x:{mode:string})=>x.mode==='invite'));
   for(const x of threads)if(x.mode==='invite')assert.equal(x.entries[0].files.length,0);
  }else if(scenario==='submitted'||scenario==='done'){
   const [d]=f.host.management.deliveries.list(w,task).deliveries;
   assert.ok(d);
   const ctx=await f.host.management.acceptance.context(w,task,d.id,1);
   assert.equal(ctx.detail.completeOriginal,true);
   assert.equal(ctx.canComplete,scenario==='submitted');
  }
  const end=view();
  await f.reopen();
  assert.deepEqual(view(),end);assert.deepEqual(await history(),threads);
  assert.equal(sends(),total);
 });
}

test('B4 独立端预览之后删除，拒旧档并成功还原保护后的档案',async t=>{
 const f=await fixture(t),caseId=f.add('结算').id,id=randomUUID(),op=randomUUID();
 const m=f.host.management.memory;
 m.save(f.w,op,{id,expected:0,kind:'method',caseId,text:'合成撤回金额'});
 const old=await f.download(),preview=await f.preview(old);
 m.control(f.w,randomUUID(),{id,expected:1,action:'delete'});
 assert.equal((await f.confirm(old,preview.token)).ok,false);
 assert.equal((await f.post('preview',old)).ok,false);
 const current=await f.download(),next=await f.preview(current);
 assert.equal((await f.confirm(current,next.token)).status,200);
 await f.reopen();
 assert.equal(f.host.management.memory.search(f.w,'撤回金额').length,0);
 assert.deepEqual(f.host.management.operationResult(f.w,op),{contract:'aurora.memory/1',operationId:op});
});

test('续办 6 · 35 存量切换、重开和回退，旧办理拒写，限制不倒退',async t=>{
 const f=await fixture(t),caseId=f.add('转换前').id;
 const archive=await f.download();
 const old=mailArchive(archive,join(f.dataDir,'old-35.sqlite'),'DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;DROP TABLE memory_links;DROP TABLE memory_versions;PRAGMA user_version=35;',35);
 const previous=f.host.management;
 const preview=await f.preview(old);
 assert.equal(preview.schema,35);
 assert.ok((await f.confirm(old,preview.token)).ok);
 await f.reopen();
 const w=f.w;
 assert.throws(()=>previous.createCase({workspaceId:w,operationId:randomUUID(),name:'过期'}));
 assert.equal(f.host.management.get('case',w,caseId).name,'转换前');
 const restore=async(file:Buffer,token:string)=>{
  const h={'X-Aurora-Generation':token};
  const a=await f.post('preview',file,h);
  assert.equal(a.status,200);
  const next=await a.json();
  assert.equal((await f.post('restore',file,{...h,'X-Aurora-Preview':next.token,'X-Aurora-Confirm':'replace'})).status,200);
  await f.reopen();return next.token;
 };
 const token=await restore(archive,preview.token);
 const m=f.host.management.memory,id=randomUUID();
 m.save(w,randomUUID(),{id,caseId,kind:'observation',expected:0,text:'受限样本'});
 m.control(w,randomUUID(),{id,action:'stop',expected:1});
 const h={'X-Aurora-Generation':token};
 assert.equal((await f.post('preview',old,h)).ok,false);
 const current=await f.post('export',undefined,h);
 assert.equal(current.status,200);
 await restore(Buffer.from(await current.arrayBuffer()),token);
 assert.equal(f.host.management.memory.search(w,'受限样本').length,0);
 assert.equal(f.host.management.get('case',w,caseId).name,'转换前');
});

async function draftCall(f:Awaited<ReturnType<typeof fixture>>,x:object,generation='',status=200){
 const r=await fetch(f.host.origin+'/api/gsa/drafts',{method:'POST',headers:{Origin:f.host.origin,'X-Aurora-Request':'1',
  'Content-Type':'application/json','X-Aurora-Generation':generation},body:JSON.stringify(x)});
 const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));return body;
}

test('04 GSA round trip, retry, wrong scope, corrupt archive and generation fence',async t=>{
 const f=await fixture(t),c=f.add('已有案');
 const content={intent:'  单店召回\n不能丢原话。 ',constraints:['四个客群'],questions:['投入？']};
 const request={action:'create',operationId:randomUUID(),target:{caseId:c.id,version:c.revision},content};
 await draftCall(f,{...request,actorId:'local:1234'},'',400);
 const created=await draftCall(f,request),{draftId}=created;
 assert.deepEqual(await draftCall(f,request),created);
 await draftCall(f,{...request,content:{...content,intent:'不同'}},'',409);
 const read={action:'read',draftId};
 assert.deepEqual((await draftCall(f,read)).content,content);
 const save={action:'save',draftId,expectedRevision:1,operationId:randomUUID(),patch:{constraints:['四个客群','名单交运营']}};
 assert.equal((await draftCall(f,save)).revision,2);
 assert.equal((await draftCall(f,save)).revision,2);
 assert.equal((await draftCall(f,{...save,operationId:randomUUID()})).status,'conflict');
 const first=await draftCall(f,read);
 assert.deepEqual(first.content,{...content,constraints:save.patch.constraints});
 assert.equal(first.conflicts.length,1);
 assert.equal(first.history[1].author,'owner');
 assert.deepEqual(first.history[1].changed,['constraints']);
 const file=await f.download();
 for(const [i,sql] of [
  "UPDATE gsa_drafts SET actor_id='local:222'",
  "UPDATE gsa_drafts SET target='null'",
  "PRAGMA foreign_keys=OFF; DELETE FROM gsa_revisions WHERE revision=1",
  "UPDATE gsa_revisions SET content='{}' WHERE revision=1",
  "UPDATE gsa_conflicts SET digest='broken'"
 ].entries()){
  const changed=mailArchive(file,join(f.dataDir,'bad-draft-'+i),sql);
  assert.notEqual((await f.post('preview',changed)).status,200);
 }
 const token=(await f.preview(file)).token;
 assert.equal((await f.confirm(file,token)).status,200);
 await draftCall(f,read,'',409);
 assert.deepEqual((await draftCall(f,read,token)).content,first.content);
 await f.reopen();
 assert.equal((await draftCall(f,{action:'list'},token)).drafts[0].draftId,draftId);
 assert.equal((await draftCall(f,{action:'restore',draftId,expectedRevision:2,from:1,operationId:randomUUID()},token)).revision,3);
 assert.deepEqual((await draftCall(f,read,token)).content,content);
 await draftCall(f,{action:'discard',draftId,expectedRevision:3,operationId:randomUUID()},token);
 await draftCall(f,read,token,404);
 assert.equal((await draftCall(f,{action:'list'},token)).drafts.length,0);
 assert.equal((await (await fetch(f.host.origin+'/api/tasks')).json()).tasks.length,0);
});

test('04 actual v36 layout restores without drafts and upgrades without changing existing Case',async t=>{
 const f=await fixture(t),c=f.add('旧案');
 const v36=mailArchive(await f.download(),join(f.dataDir,'old-36.sqlite'),
  'DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts; DROP TABLE gsa_revisions; DROP TABLE gsa_drafts; PRAGMA user_version=36',36);
 const preview=await f.preview(v36);assert.equal(preview.schema,36);
 assert.equal((await f.confirm(v36,preview.token)).status,200);
 await f.reopen();
 assert.equal(f.host.management.get('case',f.w,c.id).name,'旧案');
 assert.equal((await draftCall(f,{action:'list'},preview.token)).drafts.length,0);
 assert.equal((await (await fetch(f.host.origin+'/api/health')).json()).storage.schemaVersion,38);
});

test('04 backup cannot drop newer drafts, revisions, conflicts, or undo discard',async t=>{
 const f=await fixture(t),empty=await f.download();
 const content={intent:'试行',constraints:['触达前我审批'],questions:[]};
 const {draftId}=await draftCall(f,{action:'create',target:null,content,operationId:randomUUID()});
 const refused=async(file:Buffer)=>{
  const r=await f.post('preview',file);
  assert.equal(r.status,409);assert.equal((await r.json()).error,'OPERATIONS_CHANGED');
 };
 await refused(empty);
 const first=await f.download();
 const save={action:'save',draftId,expectedRevision:1,patch:{questions:['时间？']}};
 await draftCall(f,{...save,operationId:randomUUID()});await refused(first);
 const second=await f.download();
 await draftCall(f,{...save,operationId:randomUUID()});await refused(second);
 const pending=await f.download();
 await draftCall(f,{action:'discard',draftId,expectedRevision:2,operationId:randomUUID()});
 await refused(pending);await refused(first);
 const exact=await f.download(),token=(await f.preview(exact)).token;
 assert.equal((await f.confirm(exact,token)).status,200);
 await draftCall(f,{action:'read',draftId},token,404);
});

test('04 a changed or closed Case fences existing drafts',async t=>{
 const f=await fixture(t),c=f.add('变更后禁止写入');
 const content={intent:'核查',constraints:[],questions:[]};
 const {draftId}=await draftCall(f,{action:'create',target:{caseId:c.id,version:c.revision},content,operationId:randomUUID()});
 const save={action:'save',draftId,patch:{questions:['截止？']}};
 await draftCall(f,{...save,expectedRevision:1,operationId:randomUUID()});
 f.host.management.closeRoot('case',{workspaceId:f.w,id:c.id,expectedRevision:c.revision,operationId:randomUUID(),outcome:'completed',reason:'已结束'});
 await draftCall(f,{...save,expectedRevision:2,operationId:randomUUID()},'',409);
 await draftCall(f,{action:'restore',draftId,expectedRevision:2,from:1,operationId:randomUUID()},'',409);
 assert.equal((await draftCall(f,{action:'read',draftId})).revision,2);
});

test('T11 v37 personal archive retains draft after restore and v38 upgrade',async t=>{
 const f=await fixture(t),content={intent:'旧版合成资料',constraints:[],questions:[]};
 const {draftId}=await draftCall(f,{action:'create',operationId:randomUUID(),target:null,content});
 const old=mailArchive(await f.download(),join(f.dataDir,'old-37.sqlite'),
  'DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;PRAGMA user_version=37',37);
 const v=await f.preview(old);assert.equal(v.schema,37);
 assert.equal((await f.confirm(old,v.token)).status,200);
 await f.reopen();
 assert.deepEqual((await draftCall(f,{action:'read',draftId},v.token)).content,content);
 assert.equal((await (await fetch(f.host.origin+'/api/health')).json()).storage.schemaVersion,38);
});

test('T11 v38 export and activation keep sealed history and never execute an intention',async t=>{
 const {gsaDrafts}=await import('../../src/server/gsa-drafts.ts');
 const {gsaDecisions}=await import('../../src/server/gsa-decisions.ts');
 const {previewStore}=await import('../../src/server/gsa-preview.ts');
 const f=await fixture(t),w=f.w,actor={kind:'local' as const,id:'local:'+userInfo().uid,name:'合成操作者'};
 const id=randomUUID(),s=randomUUID(),a=randomUUID(),conversation=randomUUID(),operationId=randomUUID();
 const db=new DatabaseSync(join(f.dataDir,'aurora.sqlite'));
 try{
  const drafts=gsaDrafts(db,{workspaceId:w,actorId:actor.id,generation:''},()=>'',actor);
  const fields={brief:'口径',assignee:'',due:'',dependencies:[]};
  const draftId=drafts.create(conversation,null,{intent:'合成',constraints:[],questions:[],nodes:[
   {...fields,nodeId:id,kind:'goal',title:'目标',parent:null},
   {...fields,nodeId:s,kind:'strategy',title:'策略',parent:id},
   {...fields,nodeId:a,kind:'action',title:'核实',parent:s,mode:'self',day:'2099-02-03'}]});
  drafts.generate(conversation,1,'scope');
  const view=previewStore(f.host.management as unknown as Parameters<typeof previewStore>[0],w);
  const ctx={gsa:drafts.bound(conversation),eligible:[],digest:'scope'} as unknown as Parameters<typeof view.preview>[0];
  const impact=view.preview(ctx,1,'',{});
  assert.equal(impact.draftId,draftId);
  const plan=gsaDecisions(db,w,actor,'',()=>'');
  const prepared=await plan.prepare({conversation,range:'scope',operationId,impact,materials:[],previous:null,goal:'create'},()=>true);
  prepared.commit();
 }finally{db.close()}
 // T15 A moved item stays at the chosen date. Only its own intent may be restored.
 const task=f.host.management.list('task',w)[0]!.id,action='self:'+operationId+':'+a;
 const days=[{date:'2099-03-07',items:[{task,action}]}];
 Object.assign(f.personal,{days});
 const data=await f.download();
 for(const invalid of [{task:randomUUID(),action},{task,action:'prepare:'+operationId+':'+a},{task,action:'self:'+randomUUID()+':'+a}]){
  Object.assign(f.personal,{days:[{date:'2099-03-07',items:[invalid]}]});
  const rejected=await f.post('export');await rejected.arrayBuffer();assert.equal(rejected.status,422);
 }
 Object.assign(f.personal,{days});
 for(const table of ['root_events','brief_events','brief_versions']){
  const version=table==='brief_versions',name=table+(version?'_immutable':'_no_delete');
  const source=new DatabaseSync(join(f.dataDir,'aurora.sqlite'),{readOnly:true});
  let ddl:string;
  try{ddl=String(source.prepare('SELECT sql FROM sqlite_schema WHERE name=?').get(name)!.sql);}finally{source.close()}
  const mutation=version?"UPDATE brief_versions SET body='篡改'":"DELETE FROM "+table+" WHERE kind='task'";
  const damaged=mailArchive(data,join(f.dataDir,'missing-'+table),'DROP TRIGGER '+name+';'+mutation+';'+ddl);
  const refused=await f.post('preview',damaged);
  assert.equal(refused.status,422,table);
 }
 const v=await f.preview(data);
 assert.equal(v.schema,38);
 assert.equal((await f.confirm(data,v.token)).status,200);
 await f.reopen();
 const prefs=await fetch(f.host.origin+'/api/workspace/backup/status').then(x=>x.json());
 assert.deepEqual(prefs.personal.days,days);
 const r=f.host.management;
 assert.equal(r.list('task',w).length,1);
 assert.equal(r.collaboration.view(w,r.list('task',w)[0]!.id).handoffs.length,0);
 assert.deepEqual((await draftCall(f,{action:'list'},v.token)).drafts,[]);
 const {generation}=await import('../../src/server/workspace-generation.ts');
 const root=realpathSync(f.dataDir);
 const active=new DatabaseSync(join(generation(root).dir,'aurora.sqlite'),{readOnly:true});
 try{
  const restored=gsaDecisions(active,w,actor,v.token,()=>generation(root).token);
  assert.equal(restored.receipt(operationId)?.caseId,r.list('case',w)[0]!.id);
  assert.equal(restored.history(r.list('case',w)[0]!.id,()=>true)[0]?.intents.length,1);
 }finally{active.close()}
});

test('O5 backup checks single receipt and task, restores old and new drafts, no replay',async t=>{
 const {gsaDrafts}=await import('../../src/server/gsa-drafts.ts');
 const {workDay}=await import('../../src/shared/daily.ts');
 const f=await fixture(t),w=f.w,actor={kind:'local' as const,id:'local:'+userInfo().uid,name:'合成操作者'};
 const c=randomUUID(),db=new DatabaseSync(join(f.dataDir,'aurora.sqlite'));
 const content={intent:'核对',constraints:[],questions:[],single:{title:'单项',due:''}};
 const day='2099-05-08';
 let draftId:string,task:string,old:string;
 try{
  const d=gsaDrafts(db,{workspaceId:w,actorId:actor.id,generation:''},()=>'',actor);
  old=d.create(randomUUID(),null,content);
  draftId=d.create(c,null,{...content,single:{...content.single,day}});
  task=d.confirmSingle(c,1,{draftId,day,due:'',origin:randomUUID(),today:workDay()},()=>{}).receipt.taskId;
 }finally{db.close()}
 const action='solo:'+draftId,days=[{date:day,items:[{task,action}]}];
 for(const item of [{task:randomUUID(),action},{task,action:'solo:'+old}]){
  Object.assign(f.personal,{days:[{date:day,items:[item]}]});
  const rejected=await f.post('export');await rejected.arrayBuffer();assert.equal(rejected.status,422);
 }
 Object.assign(f.personal,{days});
 const data=await f.download(),v=await f.preview(data);
 assert.equal((await f.confirm(data,v.token)).status,200);await f.reopen();
 assert.deepEqual((await draftCall(f,{action:'read',draftId:old},v.token)).content,content);
 assert.deepEqual((await draftCall(f,{action:'read',draftId},v.token)).content.single,{...content.single,day});
 const prefs=await fetch(f.host.origin+'/api/workspace/backup/status').then(x=>x.json());
 assert.deepEqual(prefs.personal.days,days);assert.equal(f.host.management.list('task',w).length,1);
});
