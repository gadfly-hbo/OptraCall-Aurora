import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key,createHash} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';

test('B2-01 本人经验按原成果可核，忽略与正文分开，纠正和换人后不借旧键取回',t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-old-')));
 let store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true})});
 const workspaceId=store.workspace.id,owner={kind:'local' as const,id:'local:701',name:'本人'};
 const op=()=>({workspaceId,operationId:key()});
 const api=store.forActor(owner);
 function complete(){
  const task=api.createTask({...op(),name:'同名结算'});
  const {record}=api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:task.revision,action:'complete',note:'一次核验'});
  return {kind:'self' as const,taskId:task.id,record:record.id,version:record.taskRevision};
 }
 const origin=complete(),ignored=complete();
 api.assistant.policy.save(0,{type:'experience',origin,text:'  当时核过共用额度  ',ignored:true},'');
 api.assistant.policy.save(1,{type:'experience',origin:ignored,text:'',ignored:true},'');
 store.close();store=openWorkspaceStore(dir);
 const fresh=store.forActor(owner),policy=fresh.assistant.policy;
 const observer=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});
 t.after(()=>observer.close());
 const version=()=>observer.prepare('PRAGMA data_version').get()!.data_version;
 const before=version();
 assert.deepEqual(policy.storedExperience(origin),{origin,text:'  当时核过共用额度  ',ignored:true});
 assert.deepEqual(policy.storedExperience(ignored),{origin:ignored,text:'',ignored:true});
 assert.equal(policy.storedExperience({...origin,version:origin.version+1}),undefined);
 assert.equal(policy.storedExperience({...origin,taskId:ignored.taskId}),undefined);
 assert.equal(store.forActor({...owner,id:'local:702'}).assistant.policy.storedExperience(origin),undefined);
 assert.equal(version(),before);
 assert.equal(policy.read().revision,2);
 assert.equal(policy.assets(0).items.length,0);
 fresh.selfCompletions.write({...op(),taskId:origin.taskId,expectedRevision:origin.version,
  action:'correct',completionId:origin.record,reason:'原结算撤回'});
 assert.equal(policy.storedExperience(origin),undefined);
 assert.equal(policy.storedExperience(ignored)?.ignored,true);
});

test('B2-01 交付经验绑定真实验收的准确版本，不把收件或同名自办当作依据',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-accepted-')));
 const store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true})});
 const workspaceId=store.workspace.id,actor={kind:'local' as const,id:'local:719',name:'本人'};
 const op=()=>({workspaceId,operationId:key()});
 const api=store.forActor(actor);
 const task=api.createTask({...op(),name:'核对渠道',initialBrief:{body:'检查本次结算',references:[],providedBy:''}});
 const bytes=Buffer.from('合成报告正文');
 const {content}=await store.contentsForActor(actor).save({...op(),name:'报告.md',mediaType:'text/markdown',
  representation:{kind:'text',coverage:'full'},sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes);
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:task.revision,
  expectedCollaborationRevision:0,title:'渠道核对',kind:'final',summary:'一次结算',done:'已核对',notDone:'',evidence:'',limits:'',
  source:{author:null,occurredAt:null},basis:{kind:'local-assessment',briefVersion:1},
  materials:[{kind:'body',contentId:content.id,required:true}],replaces:null});
 const origin={kind:'delivery' as const,taskId:task.id,record:received.delivery.id,version:1};
 const change={type:'experience' as const,origin,text:'核对批次',ignored:false};
 const policy=api.assistant.policy;
 assert.throws(()=>policy.save(0,change,''),{code:'INVALID_INPUT'});
 await api.acceptance.write({...op(),taskId:task.id,deliveryId:received.delivery.id,version:1,
  expectedRevision:received.item.revision,expectedCollaborationRevision:0,decision:'accepted',note:'',completeTask:true,
  previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 policy.save(0,change,'');
 assert.deepEqual(policy.storedExperience(origin),{origin,text:change.text,ignored:false});
 assert.equal(policy.storedExperience({...origin,kind:'self'}),undefined);
 assert.equal(policy.storedExperience({...origin,version:2}),undefined);
});

test('B5 个人成果经验只有在持续授权、准确原件与使用范围同时成立时才进入候选',t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'old-memory-')));
 const store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true})});
 const w=store.workspace.id,api=store.forActor({kind:'local',id:'local:711',name:'本人'});
 const op=()=>({workspaceId:w,operationId:key()});
 const task=api.createTask({...op(),name:'甲'});
 const {record}=api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:task.revision,action:'complete',note:'甲'});
 const origin={kind:'self' as const,taskId:task.id,record:record.id,version:record.taskRevision};
 const p=api.assistant.policy;
 p.save(0,{type:'experience',origin,text:'续约核季度共用额度',ignored:true},'');
 assert.equal(p.recall('渠道续约','',[]).length,0);
 p.save(1,{type:'grant',grant:{mode:'workspace',future:true,knowledge:true,business:true},operation:key(),range:'',modelRevision:1},'test','task:'+task.id);
 const first=p.recall('渠道续约','',[])[0]!;
 assert.match(first.text,/共用额度/);
 assert.equal(p.recall('渠道续约','',['task:'+task.id]).length,0);
 p.save(2,{type:'experience',origin,text:'续约按加盟店核对',ignored:true},'');
 assert.equal(p.currentMemory(first.key),false);
 assert.equal(p.recall('进货','',[]).length,0);
 const id=key();
 api.memory.save(w,key(),{id,expected:0,kind:'observation',origin,taskId:task.id,text:'续约按加盟店核对'});
 api.memory.control(w,key(),{id,expected:1,action:'stop'});
 assert.equal(p.recall('渠道续约','',[]).length,0);
 api.memory.control(w,key(),{id,expected:2,action:'delete'});
 assert.equal(p.recall('渠道续约','',[]).length,0);
 assert.equal(p.storedExperience(origin),undefined);
 assert.ok(!JSON.stringify(p.read()).includes('续约按加盟店核对'));
 assert.throws(()=>p.save(p.read().revision,{type:'experience',origin,text:'续约按加盟店核对',ignored:true},''));
});
