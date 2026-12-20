import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir,userInfo} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test,type TestContext} from 'node:test';
import {startLocalHost,bindRestricted} from '../../src/server/local-host.ts';
import {managementAccess} from '../../src/server/management-http.ts';
import {HostGrant,type ReadGrant,type DecisionGrant} from '../../src/server/core-access.ts';
import {requestDigest} from '../../src/server/reliable-operations.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import type {AcceptanceInput} from '../../src/shared/acceptance-contracts.ts';

const denied={ok:false,code:'FORBIDDEN'};
async function fixture(t:TestContext){
 const dataDir=mkdtempSync(join(tmpdir(),'aurora-b02-'));
 const host=await startLocalHost({dataDir,port:0,modelEnvironment:{},cloudEnvironment:{}});
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const r=host.management,w=host.workspace.id;
 const actor={kind:'local' as const,id:'local:'+userInfo().uid,name:userInfo().username};
 const base={actorId:actor.id,workspaceId:w,generation:'',product:'synthetic' as const,account:'account',delegate:'agent',expiresAt:Date.now()+60000};
 function task(name:string,caseId?:string){
  return r.createTask({workspaceId:w,operationId:randomUUID(),name,...(caseId?{caseId}:{}),
   initialBrief:{body:'私有说明书',references:[],providedBy:''}});
 }
 async function knowledge(name:string){
  const x=await r.knowledge.confirm({workspaceId:w,id:randomUUID(),operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,
   snapshot:{...emptyKnowledgeSnapshot(),name,body:'受限正文',source:'私人来源'},reason:''});
  return {id:x.id,version:x.version.version,fingerprint:x.version.fingerprint,revision:x.item.revision,operationId:x.operationId};
 }
 return {dataDir,host,r,w,actor,base,task,knowledge};
}

test('B02 management HTTP receives only its runtime methods, limited reads use ID and revision',async t=>{
 const {host,r,w,base,task}=await fixture(t),http=managementAccess(r);
 assert.notEqual(http,r);
 for(const k of ['assistant','market','modelSettings','provision','mailCollaboration','cloud','acceptance','createTask'])assert.ok(!(k in http));
 assert.ok(!('sources' in http.knowledge));
 assert.deepEqual(Object.keys(http.knowledge.management),['view']);
 const a=http.createCase({workspaceId:w,operationId:randomUUID(),name:'同名'}),one=task('同名',a.id),two=task('同名');
 const grant:ReadGrant={...base,purpose:'read',objects:[a,one].map(({kind,id,revision})=>({kind,id,revision})),knowledge:[]};
 const call=bindRestricted(host,new HostGrant(grant));
 assert.deepEqual(Object.keys(call).sort(),['material','object','receipt','search']);
 assert.deepEqual(await call.object('task',one.id),{ok:true,value:{id:one.id,kind:'task',revision:one.revision,name:one.name}});
 assert.deepEqual(await call.object('case',a.id),{ok:true,value:{id:a.id,kind:'case',revision:a.revision,name:a.name}});
 assert.deepEqual(await call.object('task',two.id),denied);
 assert.deepEqual(await call.object('task',a.id),denied);
 assert.deepEqual(await call.receipt(a.id),denied);
 await host.close();
 assert.deepEqual(await call.object('task',one.id),denied);
});

test('B02 only visible titles count, no original, stale fingerprint, hidden metadata or unrestricted receipt',async t=>{
 const {host,r,w,base,knowledge}=await fixture(t);
 const a=await knowledge('同名依据'),b=await knowledge('同名依据'),other=await knowledge('不可见标题');
 const grant:ReadGrant={...base,purpose:'read',objects:[],knowledge:[a,{...b,fingerprint:a.fingerprint+'x'}]};
 const call=bindRestricted(host,new HostGrant(grant));
 const visible={id:a.id,version:1,title:'同名依据'};
 assert.deepEqual(await call.search('依据'),{ok:true,value:{count:1,items:[visible]}});
 assert.deepEqual(await call.search('不可见'),{ok:true,value:{count:0,items:[]}});
 assert.deepEqual(await call.material(a.id),{ok:true,value:visible});
 for(const key of [other.id,b.id,'../aurora.sqlite',randomUUID()])assert.deepEqual(await call.material(key),denied);
 assert.deepEqual(await call.receipt(other.operationId),denied);
 assert.deepEqual(await call.receipt(a.operationId),{ok:true,value:{state:'committed',id:a.id,version:1}});
 r.knowledge.management.write({workspaceId:w,id:a.id,operationId:randomUUID(),action:'retire',text:'停用',expectedRevision:1,expectedVersion:1,baseVersion:1});
 assert.deepEqual(await call.material(a.id),denied);
 assert.deepEqual(await call.receipt(a.operationId),denied);
 assert.deepEqual(await call.search('依据'),{ok:true,value:{count:0,items:[]}});
 assert.ok(JSON.stringify(r.operationResult(w,a.operationId)).includes('受限正文'));
});

test('B02 current authority rechecked after material I/O, wrong subject, scope or purpose cannot inherit it',async t=>{
 const {host,base,knowledge}=await fixture(t),a=await knowledge('合法标题');
 const grant:ReadGrant={...base,purpose:'read',objects:[],knowledge:[a]};
 for(const change of [{account:'new'},{delegate:'other'},{actorId:'other'},{workspaceId:randomUUID()},{generation:randomUUID()},{product:'other'},{expiresAt:0},{knowledge:[]},null]){
  const current=new HostGrant(grant);
  const call=bindRestricted(host,current);
  const result=call.material(a.id);
  current.replace(change?{...grant,...change} as ReadGrant:null);
  assert.deepEqual(await result,denied);
  assert.deepEqual(await call.receipt(a.operationId),denied);
 }
 for(const purpose of ['model','discover','outbound']){
  const call=bindRestricted(host,new HostGrant({...grant,purpose} as unknown as ReadGrant));
  assert.deepEqual(await call.material(a.id),denied);
 }
});

async function review(t:TestContext){
 const f=await fixture(t),{host,w,r,base}=f,task=f.task('准确验收');
 const bytes=Buffer.from('禁止返回的实际成果');
 const {content}=await host.contents.save({workspaceId:w,operationId:randomUUID(),name:'内部文件.md',
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/markdown',
  representation:{kind:'text',coverage:'full'}},bytes);
 async function deliver(replaces:{deliveryId:string;version:number}|null){
  const c=r.collaboration.view(w,task.id);
  return r.deliveries.receive({workspaceId:w,operationId:randomUUID(),taskId:task.id,expectedRevision:c.item.revision,
   expectedCollaborationRevision:c.revision,title:'内部成果',kind:'final',summary:'',done:'',notDone:'',evidence:'',limits:'',
   source:{author:'外部作者',occurredAt:null},basis:{kind:'local-assessment',briefVersion:1},
   materials:[{kind:'body',contentId:content.id,required:true}],replaces});
 }
 const {delivery}=await deliver(null),c=r.collaboration.view(w,task.id);
 const input:AcceptanceInput={workspaceId:w,taskId:task.id,operationId:randomUUID(),deliveryId:delivery.id,version:delivery.version,
  expectedRevision:c.item.revision,expectedCollaborationRevision:c.revision,decision:'accepted',note:'本人内部记录',
  completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]};
 const grant:DecisionGrant={...base,purpose:'acceptance',source:'person',input};
 const events=()=>r.acceptance.view(w,input.taskId,input.deliveryId,input.version).history;
 return {...f,grant,input,events,deliver};
}

test('B02 person-only acceptance uses the original request, changes once and reprojects the receipt',async t=>{
 const {dataDir,host,r,w,actor,grant,input,events}=await review(t);
 for(const source of ['question','quotation','agent']){
  const unverified=bindRestricted(host,new HostGrant({...grant,source} as DecisionGrant));
  assert.deepEqual(await unverified.decide(input),denied);
 }
 assert.equal(events().length,0);
 const active=new HostGrant(grant);
 const call=bindRestricted(host,active);
 assert.deepEqual(Object.keys(call).sort(),['decide','receipt']);
 const {operationId,taskId,deliveryId,version,decision}=input;
 assert.deepEqual(call.receipt(operationId),{ok:true,value:{state:'unconfirmed'}});
 const expected={ok:true,value:{state:'committed',taskId,deliveryId,version,decision}};
 assert.deepEqual(await call.decide(input),expected);
 assert.deepEqual(call.receipt(operationId),expected);
 assert.deepEqual(await call.decide({...input}),expected);
 assert.deepEqual(await call.decide({...input,note:'相同编号不同内容'}),{ok:false,code:'OPERATION_CONFLICT'});
 const other={...grant,input:{...input,note:'不同的本人决定'}};
 assert.deepEqual(bindRestricted(host,new HostGrant(other)).receipt(operationId),{ok:false,code:'OPERATION_CONFLICT'});
 const stale={...input,operationId:randomUUID(),decision:'supplement' as const};
 assert.deepEqual(await bindRestricted(host,new HostGrant({...grant,input:stale})).decide(stale),{ok:false,code:'REVISION_CONFLICT'});
 for(const change of [{account:'other'},{actorId:'other'},{product:'other'},{delegate:'other'},{expiresAt:0},null]){
  active.replace(change?{...grant,...change} as DecisionGrant:null);
  assert.deepEqual(call.receipt(operationId),denied);
  assert.deepEqual(await call.decide(input),denied);
 }
 assert.equal(events().length,1);
 const original=r.operationResult(w,operationId);
 assert.ok(JSON.stringify(original).includes(input.note));
 assert.deepEqual(await r.acceptance.write(input),original);
 const db=new DatabaseSync(join(dataDir,'aurora.sqlite'),{readOnly:true});
 try{
  const rows=db.prepare('SELECT request_digest FROM root_operations WHERE id=?').all(operationId);
  assert.equal(rows.length,1);
  assert.equal(rows[0]!.request_digest,requestDigest(w,actor,{action:'delivery-acceptance',input}));
 }finally{db.close();}
 const response=await fetch(host.origin+'/api/operations/'+operationId);
 assert.deepEqual((await response.json()).item,original);
});

test('B02 revoke during actual delivery verification blocks commit and stale delivery approval cannot transfer',async t=>{
 const {host,grant,input,events,deliver,r,w}=await review(t);
 const current=new HostGrant(grant);
 const call=bindRestricted(host,current);
 const work=call.decide(input);
 current.replace(null);
 assert.deepEqual(await work,denied);
 assert.equal(events().length,0);
 assert.equal(r.operationResult(w,input.operationId),null);
 const changed=await deliver({deliveryId:input.deliveryId,version:input.version});
 const revised={...grant,input:{...input,expectedRevision:changed.item.revision,expectedCollaborationRevision:r.collaboration.view(w,input.taskId).revision}};
 current.replace(revised);
 const old=bindRestricted(host,current);
 assert.deepEqual(await old.decide(revised.input),denied);
 assert.equal(events().length,0);
});

test('B02 a real restore invalidates the issued decision and receipt, original operation still resolves',async t=>{
 const {host,w,actor,grant,input}=await review(t),call=bindRestricted(host,new HostGrant(grant));
 assert.ok((await call.decide(input)).ok);
 const original=host.management.operationResult(w,input.operationId);
 const post=(action:string,bytes?:Uint8Array,headers:Record<string,string>={})=>
  fetch(host.origin+'/api/workspace/backup/'+action,{method:'POST',headers:{Origin:host.origin,
   'X-Aurora-Request':'1','Content-Type':bytes?'application/octet-stream':'application/json',...headers},
   body:bytes?new Uint8Array(bytes):JSON.stringify({contract:'aurora.personal/1',workspaceId:w,actorId:actor.id,
    revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'})});
 const exported=await post('export');
 assert.equal(exported.status,200);
 const file=new Uint8Array(await exported.arrayBuffer()),preview=await post('preview',file);
 assert.equal(preview.status,200);
 const {token}=await preview.json();
 assert.equal((await post('restore',file,{'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'})).status,200);
 assert.deepEqual(call.receipt(input.operationId),denied);
 assert.deepEqual(await call.decide(input),denied);
 assert.deepEqual(bindRestricted(host,new HostGrant(grant)).receipt(input.operationId),denied);
 assert.deepEqual(host.management.operationResult(w,input.operationId),original);
 assert.equal(host.management.acceptance.view(w,input.taskId,input.deliveryId,input.version).history.length,1);
});

test('B02 a later version never inherits read scope, including delayed results and historical receipts',async t=>{
 const {host,base,w,r,knowledge}=await fixture(t),a=await knowledge('同名知识');
 const grant:ReadGrant={...base,purpose:'read',knowledge:[a],objects:[]};
 const call=bindRestricted(host,new HostGrant(grant));
 await r.knowledge.confirm({workspaceId:w,operationId:randomUUID(),id:a.id,expectedRevision:1,expectedVersion:1,
  baseVersion:1,snapshot:{...emptyKnowledgeSnapshot(),name:'同名知识',body:'新版未授权正文'},reason:'新版'});
 assert.deepEqual(await call.material(a.id),denied);
 assert.deepEqual(call.receipt(a.operationId),denied);
 assert.deepEqual(call.search('同名'),{ok:true,value:{count:0,items:[]}});
 assert.equal(r.knowledge.history(w,a.id).versions.length,2);
});

test('B02 denial after commit masks result, original actor can reconcile without resubmitting',async t=>{
 const {host,r,w,grant,input,events}=await review(t);
 class Live extends HostGrant<DecisionGrant>{
  override get issued(){if(events().length)this.replace(null);return super.issued;}
 }
 const call=bindRestricted(host,new Live(grant));
 assert.deepEqual(await call.decide(input),denied);
 assert.equal(events().length,1);
 assert.deepEqual(call.receipt(input.operationId),denied);
 assert.deepEqual(await call.decide(input),denied);
 assert.equal(events().length,1);
 assert.ok(r.operationResult(w,input.operationId));
});

test('B02 revocation before async rejection conceals even the revision status',async t=>{
 const {host,grant,input,events}=await review(t);
 const stale={...input,expectedRevision:input.expectedRevision-1};
 const active=new HostGrant({...grant,input:stale});
 const call=bindRestricted(host,active);
 assert.deepEqual(await call.decide(stale),{ok:false,code:'REVISION_CONFLICT'});
 const pending=call.decide(stale);
 active.replace(null);
 assert.deepEqual(await pending,denied);
 assert.equal(events().length,0);
});

test('B02 account round trip and regrant never reactivate prior reads, pending decisions or receipts',async t=>{
 const {host,grant,input,events,base,task}=await review(t);
 const {id,revision}=task('同名');
 const read:ReadGrant={...base,purpose:'read',objects:[{kind:'task',id,revision}],knowledge:[]};
 const access=new HostGrant(read),reader=bindRestricted(host,access);
 assert.ok(reader.object('task',id).ok);
 access.replace(null);
 assert.throws(()=>bindRestricted(host,access),{code:'FORBIDDEN'});
 access.replace(structuredClone(read));
 assert.deepEqual(reader.object('task',id),denied);
 assert.ok(bindRestricted(host,access).object('task',id).ok);
 const active=new HostGrant(grant),old=bindRestricted(host,active);
 const pending=old.decide(input);
 active.replace({...grant,account:'other'});
 active.replace(grant);
 assert.deepEqual(await pending,denied);
 assert.equal(events().length,0);
 const fresh=bindRestricted(host,active);
 assert.ok((await fresh.decide(input)).ok);
 active.replace(null);
 active.replace(grant);
 assert.deepEqual(fresh.receipt(input.operationId),denied);
 assert.deepEqual(await old.decide(input),denied);
 assert.ok(bindRestricted(host,active).receipt(input.operationId).ok);
 assert.equal(events().length,1);
});
