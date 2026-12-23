import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {openWorkspaceStore} from '../../src/server/storage.ts';

function fixture(t:TestContext,body='交付成果，验收原件。'){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-packet-')));
 const actor={kind:'local' as const,id:'local:test',name:'内部负责人'};
 let store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const workspaceId=store.workspace.id,r=()=>store.forActor(actor);
 const task=r().createTask({workspaceId,operationId:randomUUID(),name:'开发小游戏',initialBrief:{body,references:[],providedBy:'内部来源'}});
 const id=task.id,view=()=>r().collaboration.view(workspaceId,id);
 const base=()=>({workspaceId,id,operationId:randomUUID(),expectedRevision:view().item.revision,expectedCollaborationRevision:view().revision});
 const input=()=>({...base(),expectedBriefVersion:r().briefs.view(workspaceId,id).current!.version,
  kind:'initial' as const,predecessorId:null,referenceKeys:[] as string[],contentIds:[] as string[],note:'',returnTo:'',omitBackground:false,format:'copy' as const});
 const api=()=>r().mailCollaboration.dispatch;
 function revise(body:string){
  const b=r().briefs.view(workspaceId,id);
  const d=r().briefs.saveDraft({workspaceId,id,operationId:randomUUID(),expectedDraftRevision:b.draft?.revision??0,baseVersion:b.current!.version,
   baseTaskRevision:b.item.revision,body,references:[],reason:'私有修订',providedBy:''});
  r().briefs.save({workspaceId,id,operationId:randomUUID(),expectedRevision:b.item.revision,expectedVersion:b.current!.version,draftRevision:d.draft!.revision});
 }
 async function attach(name:string){
  const bytes=Buffer.from('hello\r\n');
  return (await store.contentsForActor(actor).save({workspaceId,operationId:randomUUID(),name,sizeBytes:bytes.length,
   sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/plain',representation:{kind:'original_bytes'}},bytes)).content;
 }
 return {r,view,input,base,api,revise,attach,workspaceId,id,reopen(){store.close();store=openWorkspaceStore(dir);}};
}

test('A07 manual preparation needs no recipient, survives restart and registers exactly v3 after v4 once',async t=>{
 const f=fixture(t);
 f.revise('版本二');f.revise('第三版验收原件');
 const i=f.input(),before=f.view(),api=f.api();
 const draft=await api.document(i);
 assert.equal(api.list(f.workspaceId,f.id).length,0);
 const packet=await api.prepare(i);
 assert.equal(packet.text,draft.text);assert.match(packet.text,/第三版验收原件/);assert.doesNotMatch(packet.text,/内部负责人|内部来源|私有修订/);
 assert.deepEqual(f.view(),before);
 assert.deepEqual(await api.prepare(i),packet);
 f.revise('第四版不能覆盖旧包');f.reopen();
 assert.equal(f.api().list(f.workspaceId,f.id).length,1);
 await assert.rejects(f.api().prepare(i),/REVISION_CONFLICT/);
 const reg={...f.base(),packetId:i.operationId,recipient:'自己 · Mac mini',occurredAt:new Date().toISOString(),files:[]};
 const result=await f.api().register(reg);
 assert.equal(result.handoff?.snapshot.brief.version,3);
 assert.equal(f.view().currentHandoffId,i.operationId);
 assert.deepEqual(await f.api().register(reg),result);
 assert.equal(f.view().facts.length,1);
 assert.equal(f.view().facts[0]?.kind,'sent');
 assert.equal(f.r().briefs.view(f.workspaceId,f.id).current?.version,4);
 await assert.rejects(f.api().register({...reg,...f.base()}),/HANDOFF_CONFLICT|ACTIVE_EXECUTOR/);
});

test('A05–07 internal sections, required files, missing real attachments and conflict remain distinct',async t=>{
 const f=fixture(t,'交付并验收\n【内部背景】绝不分享\n必需文件：资料.txt');
 const i=f.input(),file=await f.attach('资料.txt');
 await assert.rejects(f.api().prepare(i),/OUTBOUND_BLOCKED/);
 i.omitBackground=true;
 await assert.rejects(f.api().prepare(i),/MATERIAL_UNAVAILABLE/);
 i.contentIds=[file.id];
 const exported=await f.api().prepare({...i,format:'zip'});
 assert.ok(exported.zip);assert.doesNotMatch(exported.text,/绝不分享/);
 const reg={...f.base(),packetId:i.operationId,recipient:'测试',occurredAt:new Date().toISOString(),files:[]};
 await assert.rejects(f.api().register({...reg,files:[randomUUID()]}),/INVALID_INPUT/);
 const h=await f.api().register(reg);
 assert.equal(h.handoff?.snapshot.contents.length,1);
 assert.equal(f.view().facts[0]?.materialsProvided,false);
 assert.match(f.view().facts[0]!.evidence,/资料.txt/);
});

test('A08 isolated preview, original bytes, duplicate after restart, changed packet never overwrites',async t=>{
 const f=fixture(t),api=f.api(),original=await f.attach('原件.txt');
 const packet=await api.prepare({...f.input(),format:'zip',contentIds:[original.id]});
 const request={workspaceId:f.workspaceId,kind:'zip' as const,data:packet.zip!,source:'',code:'',version:''};
 const preview=await api.importPacket(request);
 assert.equal(preview.text,packet.text);assert.equal(preview.taskId,null);
 assert.equal(preview.files[0]?.sha256,original.sha256);
 await assert.rejects(api.importPacket({...request,confirm:'0'.repeat(64)}));
 assert.equal((await api.importPacket(request)).taskId,null);
 const accepted=await api.importPacket({...request,confirm:preview.digest});
 const id=accepted.taskId!;
 assert.notEqual(id,f.id);
 f.reopen();
 assert.equal((await f.api().importPacket({...request,confirm:preview.digest})).taskId,id);
 const b=f.r().briefs.view(f.workspaceId,id);
 assert.equal(b.item.status,'draft');assert.equal(b.current!.body,'');assert.equal(b.draft!.body,packet.text);
 assert.equal(b.draft!.references.length,1);assert.equal(f.r().collaboration.view(f.workspaceId,id).handoffs.length,0);
 const source=f.api().source(f.workspaceId,id)!;
 assert.equal(source.code,packet.operationId);assert.equal(source.files[0]?.sha256,original.sha256);
 const changed={...request,kind:'markdown' as const,data:Buffer.from(packet.text+'\n新版').toString('base64')};
 const other=await f.api().importPacket(changed);
 assert.equal(other.conflict,true);assert.equal(other.taskId,null);
 assert.notEqual((await f.api().importPacket({...changed,confirm:other.digest})).taskId,id);
 assert.equal(f.r().briefs.view(f.workspaceId,id).draft!.body,packet.text);
});
test('A08 reject damaged, escaping, linked, disguised and excessive inputs before confirmation',async t=>{
 const f=fixture(t),api=f.api(),original=await f.attach('safe.txt');
 const packet=await api.prepare({...f.input(),format:'zip',contentIds:[original.id]});
 const input={workspaceId:f.workspaceId,kind:'zip' as const,data:packet.zip!,source:'',code:'',version:''};
 const bytes=Buffer.from(packet.zip!,'base64');
 for(const [offset,replacement] of [[bytes.indexOf('hello'),'HELLO'],[bytes.lastIndexOf('safe.txt'),'../a.txt'],[bytes.lastIndexOf('PK\x01\x02')+38,'link'],[8,'X']] as const){
  assert.ok(offset>0);
  const copy=Buffer.from(bytes);copy.write(replacement,offset);
  await assert.rejects(api.importPacket({...input,data:copy.toString('base64')}));
 }
 for(const text of ['','#!/bin/sh\necho test','<script>alert(1)</script>','a'.repeat(200001),'\0PK']){
  await assert.rejects(api.importPacket({...input,kind:'markdown',data:Buffer.from(text).toString('base64')}));
 }
 const plain={...input,kind:'markdown' as const,source:'来信',code:'A1',version:'3',data:Buffer.from('普通说明书').toString('base64')};
 const preview=await api.importPacket(plain);
 assert.equal(preview.code,'A1');assert.equal(preview.version,3);
 await assert.rejects(api.importPacket({...plain,source:'另一来信',confirm:preview.digest}));
 const controller=new AbortController();controller.abort();
 await assert.rejects(api.importPacket({...plain,confirm:preview.digest},controller.signal));
 assert.equal((await api.importPacket(plain)).taskId,null);
});

for(const format of ['copy','markdown','zip'] as const)test('A07 SF01 T02 '+format+' is preparation only until transfer is recorded',async t=>{
 const f=fixture(t),{workspaceId:w,id}=f;
 const input={...f.input(),format};
 await f.api().prepare(input);f.reopen();
 const r=f.r();
 assert.equal(r.tasks.detail(w,id).canAssociate,true);
 assert.equal(r.selfCompletions.view(w,id).qualification,'known_local');
 assert.equal(f.view().handoffs.length,0);
 await f.api().register({...f.base(),packetId:input.operationId,recipient:'合作方',occurredAt:new Date().toISOString(),files:[]});
 assert.equal(r.tasks.detail(w,id).canAssociate,false);
 assert.equal(r.selfCompletions.view(w,id).qualification,'external_trace');
 assert.throws(()=>r.selfCompletions.write({workspaceId:w,taskId:id,operationId:randomUUID(),expectedRevision:f.view().item.revision,action:'complete',note:'已有委托'}));
});
for(const action of ['associate','complete'] as const)test('A07 '+action+' remains available after copy and prevents a stale transfer',async t=>{
 const f=fixture(t),{workspaceId:w,id}=f;
 const p={...f.input(),format:'copy' as const};
 await f.api().prepare(p);
 const r=f.r(),expectedRevision=f.view().item.revision;
 if(action==='associate'){
  const c=r.createCase({workspaceId:w,operationId:randomUUID(),name:'本地整理'});
  r.tasks.associate({workspaceId:w,id,expectedRevision,caseId:c.id,expectedCaseRevision:c.revision,operationId:randomUUID()});
  assert.equal(f.view().item.caseId,c.id);
 }else{
  r.selfCompletions.write({workspaceId:w,taskId:id,operationId:randomUUID(),expectedRevision,action:'complete',note:'本地办结'});
  assert.equal(f.view().item.status,'done');
 }
 f.reopen();
 await assert.rejects(f.api().register({...f.base(),packetId:p.operationId,recipient:'旧包',occurredAt:new Date().toISOString(),files:[]}));
 assert.equal(f.view().handoffs.length,0);assert.equal(f.view().facts.length,0);
});

test('A15 a stop request does not authorize reassignment, confirmed stop preserves both rounds',async t=>{
 const f=fixture(t),a=f.input(),first=a.operationId;
 const register=(packetId:string,recipient:string)=>f.api().register({...f.base(),packetId,files:[],recipient,occurredAt:new Date().toISOString()});
 await f.api().prepare(a);await register(first,'原承接人');
 const fact=(kind:'accepted'|'stopped',rightsDisposition='')=>f.r().collaboration.fact({...f.base(),kind,handoffId:first,
  evidence:'与原承接人核对',rightsDisposition,materialsProvided:false,occurredAt:null,priorStateBasis:''});
 await fact('accepted');
 const next=()=>({...f.input(),kind:'reassign' as const,predecessorId:first});
 await assert.rejects(f.api().prepare(next()),/ACTIVE_EXECUTOR/);
 f.r().collaboration.request({...f.base(),kind:'stop',handoffId:first,message:'请暂停并确认停妥',waitingFor:'external',sent:true});
 f.reopen();
 await assert.rejects(f.api().prepare(next()),/ACTIVE_EXECUTOR/);
 await assert.rejects(fact('stopped'),/INVALID_INPUT/);
 assert.equal(f.view().currentHandoffId,first);
 await fact('stopped','确认停止，旧权限已撤销');
 const b=next();await f.api().prepare(b);await register(b.operationId,'另一位承接人');
 f.reopen();
 assert.equal(f.view().currentHandoffId,b.operationId);assert.equal(f.view().adoptedHandoffId,null);
 assert.equal(f.view().handoffs[0]?.state.external,'stopped');assert.equal(f.view().handoffs[1]?.predecessorId,first);
 assert.deepEqual(f.view().facts.map(x=>x.kind),['sent','accepted','stopped','sent']);
});

test('A15 a proposal loses adoption authority once the original executor confirms stopping',async t=>{
 const f=fixture(t);
 const initial=f.input(),first=initial.operationId;
 const register=(packetId:string)=>f.api().register({...f.base(),packetId,recipient:'原承接人',files:[],occurredAt:new Date().toISOString()});
 await f.api().prepare(initial);await register(first);
 f.revise('交付修订，验收修订版。');
 const update={...f.input(),kind:'update' as const,predecessorId:first};
 await f.api().prepare(update);await register(update.operationId);
 const fact=(handoffId:string,kind:'adopted'|'stopped')=>f.r().collaboration.fact({...f.base(),kind,handoffId,
  evidence:'独立确认记录',rightsDisposition:kind==='stopped'?'原承接人确认停止，本轮权限撤回':'',materialsProvided:false,occurredAt:null,priorStateBasis:''});
 await fact(first,'stopped');f.reopen();
 const stopped=f.view();
 assert.equal(stopped.currentHandoffId,null);
 await assert.rejects(fact(update.operationId,'adopted'),/HANDOFF_CONFLICT|ACTIVE_EXECUTOR/);
 assert.deepEqual(f.view(),stopped);
});

test('A07 first manual feedback registers an exact transfer and a separate confirmed fact atomically, with original replay',async t=>{
 const f=fixture(t),a=f.input();await f.api().prepare(a);
 const registration={...f.base(),packetId:a.operationId,recipient:'本人 · Mac mini',files:[],occurredAt:new Date().toISOString(),
  feedback:{kind:'accepted' as const,evidence:'收到本人确认，明日交付。'}};
 const before=f.view();
 await assert.rejects(f.api().register({...registration,feedback:{...registration.feedback,evidence:'   '}}),/INVALID_INPUT/);
 assert.deepEqual(f.view(),before);
 await assert.rejects(f.api().register({...registration,feedback:{...registration.feedback,kind:'adopted'}}),/HANDOFF_CONFLICT/);
 assert.deepEqual(f.view(),before);
 const result=await f.api().register(registration);
 f.reopen();assert.deepEqual(await f.api().register(registration),result);
 const view=f.view();assert.deepEqual(view.facts.map(x=>x.kind),['sent','accepted']);
 assert.equal(view.adoptedHandoffId,a.operationId);assert.equal(view.currentHandoffId,a.operationId);
 assert.equal(view.facts[1]?.evidence,registration.feedback.evidence);
 assert.equal(view.facts[1]?.occurredAt,null);
 assert.equal(view.facts[1]?.revision,view.facts[0]!.revision+1);
 assert.equal(result.revision,view.revision);assert.equal(result.item.revision,view.item.revision);
 await assert.rejects(f.api().register({...registration,feedback:{...registration.feedback,evidence:'不同依据'}}),/OPERATION_CONFLICT/);
});
