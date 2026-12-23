import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {inventory} from './dispatch-inventory.mjs';

test('A16 inventory reads stable identities only, never initializes, opens a sender or exports content',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-inventory-')));
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 assert.throws(()=>inventory(root));
 const store=openWorkspaceStore(root),workspaceId=store.workspace.id,actor={id:'local:test',kind:'local',name:'private-actor'};
 const m=store.forActor(actor);
 const task=m.createTask({workspaceId,name:'private-title',operationId:randomUUID(),initialBrief:{body:'private-body',references:[],providedBy:''}});
 const {handoff}=await m.collaboration.prepare({workspaceId,id:task.id,operationId:randomUUID(),expectedRevision:task.revision,
  expectedCollaborationRevision:0,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'private-person',
  visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 store.close();
 const file=join(root,'aurora.sqlite'),db=new DatabaseSync(file);
 try{
  for(const entries of [[],[{key:randomUUID(),status:'unknown',body:'private-message'}]]){
   db.prepare("INSERT INTO agent_mail_records VALUES(?,?,'thread',?,?,?)").run(workspaceId,actor.id,randomUUID(),task.id,
    JSON.stringify({handoffId:handoff.id,mode:'direct',entries}));
  }
 }finally{db.close();}
 writeFileSync(join(root,'agent-mail-sender'),'unreadable-synthetic');
 const before=readFileSync(file),first=inventory(root);
 assert.deepEqual(first,inventory(root));assert.deepEqual(readFileSync(file),before);
 assert.equal(first.counts.handoffs,1);assert.equal(first.counts.thread,2);
 assert.deepEqual(first.entries.map(x=>x.state).sort(),['unknown','unverified']);
 assert.equal(first.files[0].sender,true);
 assert(first.entries.every(x=>x.task===first.handoffs[0].task&&x.handoff===first.handoffs[0].handoff));
 for(const raw of ['private-',task.id,handoff.id,workspaceId,actor.id])assert(!JSON.stringify(first).includes(raw));
});
