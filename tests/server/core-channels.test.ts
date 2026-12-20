import {startLocalHost} from '../../src/server/local-host.ts';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {activate} from '../../src/server/workspace-generation.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {copyFileSync,readFileSync,mkdtempSync,realpathSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openCoreStore} from '../../src/server/core-storage.ts';

test('B05 no channel writers, hidden dispatch arguments or authority over an unacknowledged device job',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-channel-')));
 const store=openCoreStore(root),workspaceId=store.workspace.id;
 t.after(()=>{store.close();rmSync(root,{recursive:true,force:true});});
 const r=store.forActor({kind:'local',id:'fixture',name:'负责人'});
 const task=r.createTask({workspaceId,operationId:randomUUID(),name:'同名',initialBrief:{body:'准备交付',references:[],providedBy:''}});
 const input={workspaceId,operationId:randomUUID(),id:task.id,expectedRevision:task.revision,expectedCollaborationRevision:0,
  expectedBriefVersion:1,kind:'initial' as const,predecessorId:null,recipient:'员工',visibility:'restricted' as const,
  publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''};
 const dir=join(root,'my-devices-'+createHash('sha256').update(JSON.stringify([root,workspaceId])).digest('hex').slice(0,24));
 mkdirSync(dir,{mode:0o700});
 const db=new DatabaseSync(join(dir,'private.sqlite'));
 try{
  db.exec('CREATE TABLE records(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
  db.prepare('INSERT INTO records VALUES(?,?)').run('job',JSON.stringify({task:task.id,status:'unknown'}));
  await assert.rejects(r.collaboration.prepare(input),{code:'ACTIVE_EXECUTOR'});
  assert.equal(r.operationResult(workspaceId,input.operationId),null);
  db.exec("UPDATE records SET v=json_set(v,'$.acked',json('true'))");
  let calls=0;
  await Reflect.apply(r.collaboration.prepare,null,[input,{},()=>calls++,true,true]);
  assert.equal(calls,0);
  assert.equal(r.collaboration.view(workspaceId,task.id).handoffs.length,1);
  assert.equal(r.collaboration.view(workspaceId,task.id).currentHandoffId,null);
 }finally{db.close();}
 assert.ok(!('mailForActor' in store));
 for(const key of ['market','mailCollaboration','provision','cloud'])assert.ok(!(key in r));
 for(const key of ['bindDirect','prepareMail','mailFact','prepareMarket','projectMarket','verifyMarket','prepareDirect','directFact'])assert.ok(!(key in r.collaboration));
});

for(const mode of ['standalone','offline'] as const)test('B05 '+mode+' checks the active generation device ledger after reopening the root',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-reopened-channel-')));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const token=randomUUID(),target=join(root,'restored-'+token);
 const initial=openWorkspaceStore(root),workspaceId=initial.workspace.id;
 initial.close();
 mkdirSync(target,{mode:0o700});
 copyFileSync(join(root,'aurora.sqlite'),join(target,'aurora.sqlite'));
 activate(root,root,token);
 // The Host mounts the target directly on switch. On restart it mounts the root.
 const switched=openWorkspaceStore(target),actor={kind:'local' as const,id:'local:'+process.getuid!(),name:'负责人'};
 const r=switched.forActor(actor);
 const task=r.createTask({workspaceId,operationId:randomUUID(),name:'设备任务',initialBrief:{body:'核对',references:[],providedBy:''}});
 const dir=join(target,'my-devices-'+createHash('sha256').update(JSON.stringify([target,workspaceId])).digest('hex').slice(0,24));
 mkdirSync(dir,{mode:0o700});
 const file=join(dir,'private.sqlite');
 const db=new DatabaseSync(file);
 let handoffId='';
 try{
  db.exec('CREATE TABLE records(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
  await r.mailCollaboration.prepareDirect({workspaceId,id:task.id,operationId:randomUUID(),expectedRevision:task.revision,expectedCollaborationRevision:0,
   expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'合成设备',visibility:'restricted',
   publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''},h=>{
   handoffId=h.id;
   db.prepare('INSERT INTO records VALUES(?,?)').run('job',JSON.stringify({task:task.id,status:'unknown',raw:JSON.stringify({handoff:h.id})}));
  });
 }finally{db.close();switched.close();}
 const before=readFileSync(file);
 const host=mode==='standalone'?await startLocalHost({dataDir:root,port:0,cloudEnvironment:{},modelEnvironment:{}}):openCoreStore(root);
 try{
  const api='management' in host?host.management:host.forActor(actor);
  const prior=api.collaboration.view(workspaceId,task.id),operationId=randomUUID();
  await assert.rejects(api.collaboration.fact({workspaceId,operationId,id:task.id,expectedRevision:prior.item.revision,
   expectedCollaborationRevision:prior.revision,handoffId,kind:'sent',evidence:'人工',occurredAt:null,
   materialsProvided:true,rightsDisposition:'',priorStateBasis:''}),{code:'ACTIVE_EXECUTOR'});
  assert.deepEqual(api.collaboration.view(workspaceId,task.id),prior);
  assert.equal(api.operationResult(workspaceId,operationId),null);
 }finally{await host.close();}
 assert.deepEqual(readFileSync(file),before);
});
