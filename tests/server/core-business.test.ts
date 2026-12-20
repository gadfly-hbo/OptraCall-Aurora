import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {verifyDatabase} from '../../src/server/backup-snapshot.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';

test('B03 cross-Case reuse preserves the exact V4 original and receipt across V5, retirement and read-only verification',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-business-'));
 let store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'synthetic:business',name:'负责人'};
 const w=store.workspace.id,id=randomUUID(),op=()=>({workspaceId:w,operationId:randomUUID()});
 const commands=store.forActor(actor);
 async function confirm(version:number){
  const bytes=Buffer.from('原始报告 '+version);
  const {content}=await store.contentsForActor(actor).save({...op(),name:'报告.md',sizeBytes:bytes.length,
   sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}},bytes);
  const previous=version-1;
  const input={...op(),id,expectedRevision:previous,expectedVersion:previous,baseVersion:previous,
   snapshot:{...emptyKnowledgeSnapshot(),name:'选址依据',body:'报告 '+version,originals:[content.id]},reason:'修订'};
  const receipt=await commands.knowledge.confirm(input);
  const reference={workspaceId:w,kind:'knowledge' as const,id,version,fingerprint:receipt.version.fingerprint};
  return {input,receipt,reference,bytes,content};
 }
 async function use(city:string,reference:Awaited<ReturnType<typeof confirm>>['reference']){
  const parent=commands.createCase({...op(),name:city});
  return commands.createTaskWithMaterials({...op(),name:'选址',caseId:parent.id,
   initialBrief:{body:'核对报告',references:[],providedBy:'',materials:[{reference,range:{kind:'full'}}]}});
 }
 for(let i=1;i<4;i++)await confirm(i);
 const v4=await confirm(4),nj=await use('南京',v4.reference);
 const saved=commands.briefs.version(w,nj.id,1);
 const v5=await confirm(5);
 assert.equal(commands.materials.usage(w,v5.reference).counts.tasks,0);
 const hz=await use('杭州',v5.reference);
 assert.deepEqual(await store.forActor(actor).knowledge.confirm(v4.input),v4.receipt);
 await assert.rejects(commands.knowledge.confirm({...v5.input,...op(),snapshot:{...v5.input.snapshot,body:'过期修改'}}),{code:'REVISION_CONFLICT'});
 commands.knowledge.management.write({...op(),id,action:'retire',expectedRevision:5,expectedVersion:5,baseVersion:5,text:'停用'});
 store.close();
 for(const open of [store.forActor,store.contentsForActor]){
  assert.throws(()=>open(actor),{message:'Aurora storage is closed.'});
 }
 for(const open of [store.packagesForActor,store.receptionsForActor]){
  assert.throws(()=>open(actor),{message:'Workspace store is closed.'});
 }
 const snapshot=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});
 try{
  verifyDatabase(snapshot,w,actor);
  assert.equal(snapshot.prepare('SELECT count(*) AS n FROM knowledge_versions').get()!.n,5);
  assert.equal(snapshot.prepare('SELECT total_changes() AS n').get()!.n,0);
 }finally{snapshot.close();}
 store=openWorkspaceStore(dir);
 const read=store.forActor(actor);
 assert.deepEqual(read.briefs.version(w,nj.id,1),saved);
 for(const [task,v] of [[nj,v4],[hz,v5]] as const){
  assert.deepEqual(read.briefs.version(w,task.id,1).version.materials?.[0]?.reference,v.reference);
  assert.deepEqual(read.materials.usage(w,v.reference).items.filter(x=>x.kind==='task').map(x=>x.id),[task.id]);
  assert.deepEqual(read.operationResult(w,v.input.operationId),v.receipt);
  assert.deepEqual(Buffer.from((await read.knowledge.original(w,id,v.reference.version,v.content.id)).bytes),v.bytes);
  await assert.rejects(store.forActor({...actor,id:'other'}).knowledge.original(w,id,v.reference.version,v.content.id),{code:'FORBIDDEN'});
 }
});
