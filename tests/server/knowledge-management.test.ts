import {useLegacyPreferences} from './pre-market-preferences.ts';
import {test,type TestContext} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {mkdtempSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';import {randomUUID} from 'node:crypto';
import {openWorkspaceStore} from '../../src/server/storage.ts';import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';import type {KnowledgeManagementAction,KnowledgeManagementInput} from '../../src/shared/knowledge-management-contracts.ts';
const actor={kind:'local' as const,id:'synthetic:management-owner',name:'合成实际管理人'};
async function fixture(t:TestContext){const dir=mkdtempSync(join(tmpdir(),'aurora-km-domain-')),s=openWorkspaceStore(dir),w=s.workspace.id,r=s.forActor(actor),input={workspaceId:w,operationId:randomUUID(),id:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:{...emptyKnowledgeSnapshot(),name:'准确知识原版',body:'原正文\r\n及未知来源保持。'},reason:''},first=await r.knowledge.confirm(input);t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});const command=(action:KnowledgeManagementAction,text='')=>({workspaceId:w,id:input.id,operationId:randomUUID(),expectedRevision:r.knowledge.get(w,input.id).revision,expectedVersion:r.knowledge.get(w,input.id).currentVersion,baseVersion:1,action,text});return {dir,s,w,r,input,first,command};}
test('KM01/02 notes and independent archive/retire/restore states keep every original version; nonempty no-state-change explanations are never discarded',async t=>{
 const {r,w,input,first,command}=await fixture(t),m=r.knowledge.management;const note=m.write(command('note',' 原管理说明 '));assert.equal(note.item.revision,2);assert.equal(note.item.currentVersion,1);assert.equal(note.text,'原管理说明');assert.equal(note.event!.actor.id,actor.id);assert.equal(note.event!.version,1);assert.equal(note.event!.recordedAt,note.item.updatedAt);assert.deepEqual(r.knowledge.version(w,input.id,1).version,first.version);
 const noop=m.write(command('unarchive'));assert.equal(noop.changed,false);assert.equal(noop.event,null);assert.deepEqual(noop.item,note.item);
 const explanation=m.write(command('unarchive','状态不变仍明确记一条说明'));assert.equal(explanation.changed,true);assert.equal(explanation.event!.text,'状态不变仍明确记一条说明');assert.equal(explanation.item.currentVersion,1);
 m.write(command('retire','本地不再适用'));m.write(command('archive'));assert.deepEqual(m.view(w,input.id).state,{archived:true,retired:true,retirementNote:'本地不再适用'});m.write(command('unarchive'));assert.equal(m.view(w,input.id).state.retired,true);m.write(command('restore'));assert.deepEqual(m.view(w,input.id).state,{archived:false,retired:false,retirementNote:null});assert.deepEqual(r.knowledge.version(w,input.id,1).version,first.version);assert.equal(r.knowledge.history(w,input.id).versions.length,1);
 for(let i=0;i<23;i++)m.write(command('note','独立跟进'+i));const page=m.history(w,input.id);assert.equal(page.events.length,20);assert(page.next);const older=m.history(w,input.id,page.next!);assert(older.events.length>0);assert(page.events.every(e=>older.events.every(o=>o.revision!==e.revision)));assert.deepEqual([...page.events,...older.events].map(e=>e.revision),[...page.events,...older.events].map(e=>e.revision).sort((a,b)=>b-a));
});
test('KM02/08 same root CAS covers content and management; exact original replay precedes newer state and rejects same-key changed request',async t=>{
 const {r,w,input,command}=await fixture(t),stale=command('archive'),note=command('note','另一窗口说明'),receipt=r.knowledge.management.write(note);assert.throws(()=>r.knowledge.management.write(stale),{code:'REVISION_CONFLICT'});await assert.rejects(r.knowledge.confirm({...input,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...input.snapshot,body:'旧基准不能覆盖'},reason:'旧基准'}),{code:'REVISION_CONFLICT'});
 const changed=await r.knowledge.confirm({...input,operationId:randomUUID(),expectedRevision:2,expectedVersion:1,baseVersion:1,snapshot:{...input.snapshot,body:'明确采用新基准的v2'},reason:'确认v2'});assert.equal(changed.item.revision,3);assert.equal(changed.version.version,2);assert.deepEqual(r.knowledge.management.write(note),receipt);assert.throws(()=>r.knowledge.management.write({...note,text:'同键异文'}),{code:'OPERATION_CONFLICT'});assert.deepEqual(r.operationResult(w,note.operationId),receipt);assert.equal(r.knowledge.management.history(w,input.id).events.length,1);
});
test('KM07/08 event SQL failure rolls back root revision and operation; immutable and parent constraints protect the sole history',async t=>{
 const {r,w,input,dir,command}=await fixture(t),db=new DatabaseSync(join(dir,'aurora.sqlite'));db.exec('PRAGMA foreign_keys=ON');t.after(()=>db.close());const before=r.knowledge.get(w,input.id),request=command('archive');db.exec("CREATE TRIGGER reject_km BEFORE INSERT ON knowledge_management_events BEGIN SELECT RAISE(ABORT,'synthetic event failure');END;");assert.throws(()=>r.knowledge.management.write(request));assert.deepEqual(r.knowledge.get(w,input.id),before);assert.equal(r.operationResult(w,request.operationId),null);assert.equal(r.knowledge.management.history(w,input.id).events.length,0);db.exec('DROP TRIGGER reject_km');const accepted=r.knowledge.management.write(request);assert.equal(accepted.state.archived,true);assert.throws(()=>db.exec('UPDATE knowledge_management_events SET archived=0'),/immutable/);assert.throws(()=>db.exec('DELETE FROM knowledge_management_events'),/immutable/);assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
});
test('KM02/08 COMMIT acknowledgement loss quarantines all resources and restart resolves original management once',async t=>{
 const {r,w,s,dir,input,command}=await fixture(t),request=command('retire','明确停用说明'),exec=DatabaseSync.prototype.exec;let hit=false;DatabaseSync.prototype.exec=function(sql:string){const target=sql==='COMMIT'&&this.isTransaction&&!!this.prepare('SELECT 1 FROM root_operations WHERE id=?').get(request.operationId),out=exec.call(this,sql);if(target&&!hit){hit=true;throw Error('synthetic management COMMIT ACK loss');}return out;};try{assert.throws(()=>r.knowledge.management.write(request),{code:'STORAGE_UNKNOWN'});}finally{DatabaseSync.prototype.exec=exec;}assert(hit);assert.equal(s.available,false);assert.throws(()=>r.knowledge.management.view(w,input.id),{code:'STORAGE_UNKNOWN'});s.close();const again=openWorkspaceStore(dir);try{const commands=again.forActor(actor),original=commands.operationResult(w,request.operationId);assert(original);assert.deepEqual(commands.knowledge.management.write(request),original);assert.equal(commands.knowledge.management.history(w,input.id).events.length,1);assert.equal(commands.knowledge.get(w,input.id).currentVersion,1);}finally{again.close();}
});
test('KM05 actual accepted source links expose exact historical consumer versions and never upgrade them or claim other domains were checked',async t=>{
 const {r,w,input,first}=await fixture(t),ref={kind:'knowledge' as const,workspaceId:w,id:input.id,version:1,fingerprint:first.version.fingerprint},derived={...input,id:randomUUID(),operationId:randomUUID(),snapshot:{...input.snapshot,name:'独立派生知识',sources:[ref]}};const accepted=await r.knowledge.confirm(derived);await r.knowledge.confirm({...derived,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...derived.snapshot,name:'派生的新名称'},reason:'新版本仍保源1'});const usage=r.knowledge.management.references(w,input.id,1);assert.equal(usage.total,2);assert.equal(usage.scope,'local-knowledge-source-links');assert(usage.unknownScope.length);const old=usage.items.find(x=>x.version===1);assert(old&&old.state==='ready');assert.equal(old.name,accepted.version.snapshot.name);assert.equal(old.id,accepted.id);await r.knowledge.confirm({...input,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...input.snapshot,body:'源新版'},reason:'不升级原引用'});assert.equal(r.knowledge.management.references(w,input.id,2).total,0);assert.equal(r.knowledge.management.references(w,input.id,1).total,2);
});
test('KM08 invalid scope, forged actor/time/unknown fields, blank required notes, malformed Unicode and aborted new requests leave no management facts',async t=>{
 const {r,w,input,command}=await fixture(t),base=command('note','合成说明');for(const patch of [{workspaceId:randomUUID()},{actor},{recordedAt:new Date().toISOString()},{action:'delete'},{text:''},{text:'\ud800'},{baseVersion:2},{expectedRevision:0}])assert.throws(()=>r.knowledge.management.write({...base,...patch} as unknown as KnowledgeManagementInput));const signal=new AbortController();signal.abort();assert.throws(()=>r.knowledge.management.write(base,signal.signal));assert.equal(r.knowledge.management.history(w,input.id).events.length,0);assert.equal(r.operationResult(w,base.operationId),null);assert.equal(r.knowledge.get(w,input.id).revision,1);assert.throws(()=>r.knowledge.management.references(randomUUID(),input.id,1),{code:'FORBIDDEN'});
});
test('KM08 schema refuses null retirement reason and Unicode notes retain embedded NUL without truncating bytes',async t=>{
 const {r,w,dir,input,command}=await fixture(t),note=r.knowledge.management.write(command('note','\u0000明确说明😀'));assert.equal(note.text,'\u0000明确说明😀');assert.equal(r.knowledge.management.history(w,input.id).events[0]!.text,note.text);const reason='\u0000停用完整原因😀',retired=r.knowledge.management.write(command('retire',reason));assert.equal(retired.event!.text,reason);assert.equal(retired.state.retirementNote,reason);assert.equal(r.knowledge.management.view(w,input.id).state.retirementNote,reason);assert.equal(r.knowledge.directory(w).items[0]!.management.retirementNote,reason);const db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>db.close());db.exec('PRAGMA foreign_keys=ON;BEGIN');try{db.prepare('UPDATE knowledge_assets SET revision=4 WHERE workspace_id=? AND id=?').run(w,input.id);assert.throws(()=>db.prepare('INSERT INTO knowledge_management_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,input.id,4,1,'retire','停用说明',0,1,null,actor.id,actor.name,new Date().toISOString(),randomUUID()),/CHECK constraint/);}finally{db.exec('ROLLBACK');}assert.equal(r.knowledge.get(w,input.id).revision,3);
});

test('B03 explicit asset policy survives management and content revisions, replay, conflict and reopen',async t=>{
 const {r,w,input,command,dir,s,first}=await fixture(t),m=r.knowledge.management;
 const stale=command('unrestrict'),request=command('restrict'),receipt=m.write(request);
 assert.equal(receipt.state.outboundBlocked,true);
 assert.throws(()=>m.write(stale),{code:'REVISION_CONFLICT'});
 m.write(command('archive'));
 await r.knowledge.confirm({...input,operationId:randomUUID(),expectedRevision:3,expectedVersion:1,baseVersion:1,snapshot:{...input.snapshot,body:'新版'},reason:'新增'});
 assert.equal(m.view(w,input.id).state.outboundBlocked,true);
 assert.deepEqual(r.knowledge.version(w,input.id,1).version,first.version);
 assert.equal(r.knowledge.directory(w,{archive:'all'}).items[0]?.management.outboundBlocked,true);
 const release=command('unrestrict');s.close();
 const again=openWorkspaceStore(dir);try{
  const api=again.forActor(actor).knowledge.management;
  assert.equal(api.view(w,input.id).state.outboundBlocked,true);
  assert.equal(api.write(release).state.outboundBlocked,undefined);
  assert.deepEqual(api.write(request),receipt);
  assert.deepEqual(api.history(w,input.id).events.map(e=>[e.action,!!e.state.outboundBlocked]),[['unrestrict',false],['archive',true],['restrict',true]]);
 }finally{again.close();}
});

test('B03 genuine schema 31 shape upgrades without reinterpreting old notes and refuses rollback of policy',async t=>{
 const {r,s,dir,w,input,command}=await fixture(t);
 const note=r.knowledge.management.write(command('note','内部标记-不外发'));
 s.close();
 const file=join(dir,'aurora.sqlite'),db=new DatabaseSync(file);
 const {hasExpectedSchema}=await import('../../src/server/root-schema.ts');
 useLegacyPreferences(db);
 db.exec('DROP TABLE knowledge_outbound_events;PRAGMA user_version=31');
 assert(hasExpectedSchema(db,31));db.close();
 const upgraded=openWorkspaceStore(dir);t.after(()=>upgraded.close());
 const api=upgraded.forActor(actor),m=api.knowledge.management;
 assert.deepEqual(m.view(w,input.id).item,note.item);
 assert.equal(m.view(w,input.id).state.outboundBlocked,undefined);
 const current=new DatabaseSync(file),old=join(dir,'prior.sqlite');
 t.after(()=>current.close());
 assert(hasExpectedSchema(current,36));
 current.prepare('VACUUM INTO ?').run(old);
 const prior=new DatabaseSync(old);t.after(()=>prior.close());
 const {protectOperations}=await import('../../src/server/backup-snapshot.ts');
 protectOperations(current,prior);
 const request={...input,expectedRevision:2,expectedVersion:1,baseVersion:1,action:'restrict' as const,text:'',operationId:randomUUID()};
 const {snapshot,reason,...policy}=request;
 current.exec("CREATE TRIGGER reject_policy BEFORE INSERT ON knowledge_outbound_events BEGIN SELECT RAISE(ABORT,'test rollback');END;");
 assert.throws(()=>m.write(policy),/test rollback/);
 assert.equal(api.operationResult(w,policy.operationId),null);
 assert.deepEqual(m.view(w,input.id).item,note.item);
 current.exec('DROP TRIGGER reject_policy');
 m.write(policy);
 assert.throws(()=>protectOperations(current,prior),{code:'OPERATIONS_CHANGED'});
 assert.throws(()=>current.exec('DELETE FROM knowledge_outbound_events'),/immutable/);
});
