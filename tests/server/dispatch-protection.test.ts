import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {openCoreStore} from '../../src/server/core-storage.ts';

for(const source of ['pending','unknown','mail','empty-thread','contradictory-receipt'] as const){
 test('dispatch: '+source+' survives reopen and prevents a second outbound transfer only on the same task',async t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'dispatch-protection-')));
  let store=openCoreStore(root);
  t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
  const actor={kind:'local' as const,id:'fixture',name:'负责人'},workspaceId=store.workspace.id;
  const first=store.forActor(actor);
  function create(){
   const task=first.createTask({workspaceId,operationId:randomUUID(),name:'同名',initialBrief:{body:'交付报告',references:[],providedBy:''}});
   return {workspaceId,id:task.id,operationId:randomUUID(),expectedRevision:task.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,
    kind:'initial' as const,predecessorId:null,recipient:'外部人员',visibility:'restricted' as const,publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''};
  }
  const original=create(),other=create(),handoff=(await first.collaboration.prepare(original)).handoff!;
  store.close();
  const db=new DatabaseSync(join(root,'aurora.sqlite'));
  const op=randomUUID(),mail=source!=='pending'&&source!=='unknown';
  try{
   if(mail){
    db.prepare("INSERT INTO agent_mail_records VALUES(?,?,'thread',?,?,?)").run(workspaceId,actor.id,op,original.id,
     JSON.stringify({mode:'direct',handoffId:handoff.id,entries:source==='empty-thread'?[]:[{key:op,status:'unknown',recorded:source==='contradictory-receipt'}]}));
   }else{
    db.prepare("INSERT INTO market_intents VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL)").run(op,workspaceId,original.id,handoff.id,actor.id,'{}','hash','parent','{}',source,new Date().toISOString());
   }
  }finally{db.close();}
  store=openCoreStore(root);
  const c=store.forActor(actor),before=c.collaboration.view(workspaceId,original.id);
  const next={...original,kind:'reassign' as const,recipient:'另一人',predecessorId:handoff.id,operationId:randomUUID(),
   expectedRevision:before.item.revision,expectedCollaborationRevision:before.revision};
  const conflict=mail?/MAIL_IN_FLIGHT/:/HANDOFF_CONFLICT/;
  // History remains available even when the outgoing copy is blocked.
  assert.equal(c.collaboration.handoff(workspaceId,original.id,handoff.id).handoff.id,handoff.id);
  assert.throws(()=>c.collaboration.markdown(workspaceId,original.id,handoff.id),conflict);
  for(const kind of ['copied','exported','sent'] as const){
   const fact={workspaceId,id:original.id,expectedRevision:next.expectedRevision,expectedCollaborationRevision:before.revision,
    operationId:randomUUID(),handoffId:handoff.id,kind,evidence:'转交',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''};
   await assert.rejects(c.collaboration.fact(fact),conflict);
   assert.equal(c.operationResult(workspaceId,fact.operationId),null);
  }
  await assert.rejects(c.collaboration.preview(next),conflict);
  assert.equal(c.operationResult(workspaceId,next.operationId),null);
  assert.deepEqual(c.collaboration.view(workspaceId,original.id),before);
  assert.equal((await c.collaboration.prepare(original)).handoff?.id,handoff.id);
  const unrelated=(await c.collaboration.prepare(other)).handoff!;
  assert.ok(c.collaboration.markdown(workspaceId,other.id,unrelated.id).includes('交付报告'));
  const history=new DatabaseSync(join(root,'aurora.sqlite'));
  try{
   if(mail)history.prepare("UPDATE agent_mail_records SET payload=json_set(payload,'$.entries',json(?)) WHERE id=?").run(JSON.stringify([{key:op,status:'sent',recorded:true}]),op);
   else history.prepare("UPDATE market_intents SET state='cancelled' WHERE operation=?").run(op);
  }finally{history.close();}
  assert.ok(c.collaboration.markdown(workspaceId,original.id,handoff.id).includes('交付报告'));
  assert.ok(await c.collaboration.preview(next));
 });
}
