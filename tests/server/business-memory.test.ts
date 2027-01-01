import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {copyFileSync,readdirSync,mkdirSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {protectOperations} from '../../src/server/backup-snapshot.ts';

function fixture(t:TestContext){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'memory-')));
 let store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true})});
 const w=store.workspace.id,owner={kind:'local' as const,id:'local:701',name:'本人'};
 const api=store.forActor(owner),other=store.forActor({...owner,id:'local:702'});
 const task=api.createTask({workspaceId:w,operationId:key(),name:'甲组'});
 const taskId=task.id;
 function reopen(){store.close();store=openWorkspaceStore(dir);return store.forActor(owner).memory}
 return {dir,w,api,other,taskId,reopen,m:api.memory};
}

test('B2 schema 36 protects newer restrictions even when restore has the same original',t=>{
 const {dir,w,m,taskId}=fixture(t);
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 t.after(()=>db.close());
 assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,38);
 const id=key();
 m.save(w,key(),{id,expected:0,kind:'observation',taskId,text:'180 元'});
 const copy=join(dir,'prior.sqlite');
 db.prepare('VACUUM INTO ?').run(copy);
 const prior=new DatabaseSync(copy);
 t.after(()=>prior.close());
 protectOperations(db,prior);
 m.control(w,key(),{id,expected:1,action:'stop'});
 assert.throws(()=>protectOperations(db,prior),/OPERATIONS_CHANGED/);
});

test('B2 撤回一项金额，重开无模型、旧稿依赖失效、独立方法保留、跨主体和重试保护',t=>{
 const {w,api,other,taskId,m,reopen}=fixture(t);
 assert.ok(m,'missing Core memory');
 // A valid operation ID may itself contain the amount's digits.
 const id=key(),op='00000180-0000-4000-8000-000000000000',method=key(),draft=key(),ref={id,version:1};
 const input={id,expected:0,kind:'observation' as const,taskId,text:'差额 180 元'};
 const receipt=m.save(w,op,input);
 assert.deepEqual(api.operationResult(w,op),receipt);
 assert.deepEqual(JSON.parse(JSON.stringify(receipt)),{contract:'aurora.memory/1',operationId:op});
 assert.equal(other.memory.read(w,ref),undefined);
 assert.equal(other.operationResult(w,op),null);
 assert.throws(()=>m.read(key(),ref));
 assert.throws(()=>m.save(w,op,{...input,text:'变更'}),/OPERATION_CONFLICT/);
 m.save(w,key(),{...input,id:method,kind:'method',text:'先对账'});
 const summary={...input,id:draft,kind:'situation' as const,links:[{...ref,relation:'use' as const,part:'第二段'}]};
 m.save(w,key(),summary);
 assert.equal(m.impact(w,ref)[0]?.id,draft);
 assert.equal(m.read(w,{id:draft,version:1})?.text,input.text);
 m.save(w,key(),{...input,expected:1,text:'差额待核'});
 assert.throws(()=>m.save(w,key(),{...summary,id:key()}),/REVISION_CONFLICT/);
 assert.throws(()=>m.control(w,key(),{id,expected:1,action:'stop'}),/REVISION_CONFLICT/);
 assert.equal(m.read(w,ref),undefined);
 assert.equal(m.read(w,ref,{history:true})?.text,input.text);
 m.control(w,key(),{id,expected:2,action:'stop'});
 assert.deepEqual(m.save(w,op,input),receipt);
 const next=reopen();
 assert.equal(next.read(w,ref,{history:true}),undefined);
 assert.equal(next.read(w,{id:draft,version:1}),undefined);
 assert.equal(next.read(w,{id:method,version:1})?.text,'先对账');
 assert.equal(next.search(w,'差额').length,0);
});

test('B2 旧空间 35 原位升级，退出重试和原号回查，缺失保护行则拒开',t=>{
 const {w,api,m,dir,taskId}=fixture(t);
 const id=key(),operationId=key();
 const input={id,expected:0,kind:'question' as const,text:'哪一段仍待核？',taskId};
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 const before=join(dir,'migration');
 mkdirSync(before,{mode:0o700});
 db.prepare('VACUUM INTO ?').run(join(before,'aurora.sqlite'));
 const prior=new DatabaseSync(join(before,'aurora.sqlite'));
 prior.exec('DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;DROP TABLE memory_links; DROP TABLE memory_versions; PRAGMA user_version=35');
 prior.close();
 const upgraded=openWorkspaceStore(before);
 assert.equal(upgraded.workspace.id,w);
 upgraded.close();
 const archive=join(before,'backups',readdirSync(join(before,'backups')).find(n=>n.startsWith('case-transfer-schema35-'))!,'aurora.sqlite');
 const saved=new DatabaseSync(archive,{readOnly:true});
 assert.equal(saved.prepare('PRAGMA user_version').get()?.user_version,35);
 // Reopen a separate copy, never overwrite current protection with the archive.
 const replay=join(dir,'isolated-rollback');
 mkdirSync(replay,{mode:0o700});
 copyFileSync(archive,join(replay,'aurora.sqlite'));
 const isolated=openWorkspaceStore(replay);
 assert.equal(isolated.workspace.id,w);
 isolated.close();
 const receipt=m.save(w,operationId,input);
 assert.deepEqual(api.operationResult(w,operationId),receipt);
 assert.throws(()=>protectOperations(db,saved),/OPERATIONS_CHANGED/);
 saved.close();
 db.exec('PRAGMA foreign_keys=OFF; DELETE FROM memory_versions');
 db.close();
 assert.throws(()=>openWorkspaceStore(dir),/integrity/);
});

test('B2 本人约定、独立问题、同次排除、补写时撤权及无权删除恢复',t=>{
 const {w,m,taskId,reopen}=fixture(t),id=key();
 const input={id,kind:'method' as const,expected:0,text:'核对共享额度',personal:true as const};
 assert.throws(()=>m.save(w,key(),input),/FORBIDDEN/);
 const intent={...input,author:'owner' as const},op=key();
 m.save(w,op,intent);
 assert.equal(m.search(w,'额度',{exclude:[id]}).length,0);
 assert.equal(m.search(w,'额度').length,1);
 const question={id:key(),expected:0,kind:'question' as const,taskId,text:'还缺什么？',links:[{id,version:1,relation:'evidence' as const,part:'第一项'}]};
 assert.throws(()=>m.save(w,key(),question,{allowed:item=>item.id!==id}),/REVISION_CONFLICT/);
 m.save(w,key(),question);
 const next=reopen();
 assert.equal(next.save(w,op,intent).operationId,op);
 next.control(w,key(),{id,expected:1,action:'delete'});
 assert.throws(()=>next.control(w,key(),{id,expected:2,action:'restore'}),/FORBIDDEN/);
 assert.equal(next.read(w,{id:question.id,version:1},{history:true}),undefined);
});

test('复核回归 归档不撤权，修订不能洗掉来源，停用记录缺字段拒开',t=>{
 const {w,dir,m,taskId}=fixture(t),id=key(),other=key();
 const input={id,taskId,expected:0,text:'180',kind:'observation' as const};
 m.save(w,key(),input);
 const draft={...input,id:other};
 m.save(w,key(),{...draft,links:[{id,version:1,relation:'evidence',part:'第一节'}]});
 m.control(w,key(),{id,expected:1,action:'archive'});
 assert.equal(m.read(w,{id:other,version:1})?.text,'180');
 m.control(w,key(),{id,expected:2,action:'stop'});
 assert.throws(()=>m.save(w,key(),{...draft,expected:1},{exclude:[id]}),/FORBIDDEN|REVISION_CONFLICT/);
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 db.exec("UPDATE memory_versions SET data=json_remove(data,'$.blocked') WHERE version=3");
 db.close();
 assert.throws(()=>openWorkspaceStore(dir),/integrity/);
});

test('B3 衍生图只返回原资格内的版本，未接入或撤权时不回放旧图',async()=>{
 const {rankMemory}=await import('../../src/server/memory-projection.ts');
 const item={id:key(),version:1,terms:['渠道结算','加盟店']};
 const no=await rankMemory([item],'渠道结算',()=>true,'');
 assert.equal(no.state,'not_connected');
 assert.equal(no.matches.length,0);
 const python=process.env.AURORA_SEMANTICA_PYTHON;
 const cancelled=AbortSignal.abort();
 await assert.rejects(rankMemory([item],'渠道结算',()=>true,python,cancelled));
 if(python){
  const found=await rankMemory([item],'渠道结算',()=>true,python);
  assert.equal(found.state,'ready');
  assert.deepEqual(found.matches,[{id:item.id,version:1}]);
  let checks=0;
  const revoked=await rankMemory([item],'渠道结算',()=>++checks===1,python);
  assert.equal(revoked.state,'stale');
  assert.deepEqual(revoked.matches,[]);
 }
});

test('B4 同源转述不增证据，范围和观察窗口不同保留差异，纠正撤销原支持',t=>{
 const {w,m,taskId}=fixture(t),id=key(),question={id,version:1};
 m.save(w,key(),{id,taskId,kind:'question',expected:0,text:'渠道能否扩大？',status:'waiting'});
 const scope={population:'加盟店',measure:'实收',baseline:'去年同期',window:'上半年'};
 function outcome(observation:string,position:'support'|'counter',population='加盟店'){
  const item=key();
  m.save(w,key(),{id:item,expected:0,taskId,text:'实绩',kind:'outcome',links:[{...question,relation:'answer',part:'实收'}],
   evidence:{...scope,population,observation,position}});
  return item;
 }
 const original=key(),other=key();
 outcome(original,'support');outcome(original,'support');outcome(key(),'counter','直营店');
 const counter=outcome(other,'counter');
 assert.deepEqual(m.evaluate(w,question,scope),{supports:1,counters:1,unmatched:1,state:'contested'});
 m.control(w,key(),{id:counter,expected:1,action:'stop'});
 assert.deepEqual(m.evaluate(w,question,scope),{supports:1,counters:0,unmatched:1,state:'partial'});
 assert.equal(m.read(w,question)?.status,'waiting');
});

test('B4 删除后不允许从相同成果另起标题重建，独立成果仍可记忆',t=>{
 const {w,m,api}=fixture(t);
 function complete(){
  const task=api.createTask({workspaceId:w,operationId:key(),name:'季度对账'});
  const {record}=api.selfCompletions.write({workspaceId:w,operationId:key(),taskId:task.id,expectedRevision:task.revision,action:'complete',note:'合成观察'});
  return {kind:'self' as const,taskId:task.id,record:record.id,version:record.taskRevision};
 }
 const origin=complete(),id=key(),first={id,taskId:origin.taskId,origin,expected:0,kind:'observation' as const,text:'核查对账'};
 m.save(w,key(),first);
 m.control(w,key(),{id,expected:1,action:'delete'});
 assert.throws(()=>m.save(w,key(),{...first,id:key(),text:'重命名'}),/FORBIDDEN/);
 const another=complete();
 m.save(w,key(),{...first,id:key(),taskId:another.taskId,origin:another});
});

test('B5 先删子项再删父项仍保留子项同源限制',t=>{
 const {w,m,taskId}=fixture(t);
 const parent={id:key(),taskId,kind:'observation' as const,text:'甲',expected:0};
 const child={id:key(),taskId,kind:'outcome' as const,text:'乙',expected:0,evidence:{
  observation:key(),population:'一组',measure:'口径',baseline:'去年',window:'本季',position:'support' as const}};
 m.save(w,key(),parent);
 m.save(w,key(),{...child,links:[{id:parent.id,version:1,relation:'evidence',part:'对照'}]});
 for(const {id} of [child,parent]){
  m.control(w,key(),{id,expected:1,action:'delete'});
  assert.throws(()=>m.save(w,key(),{...child,id:key()}),/FORBIDDEN/);
 }
});

test('B5 Core 关系写入失败与原业务同回滚，原号重试只建立一次',async t=>{
 const {dir,w,api,m}=fixture(t);
 const operationId=key(),input={workspaceId:w,operationId,name:'原子写入'};
 const ref={id:key(),version:1};
 const create=()=>m.withBackground(w,operationId,{items:[],background:ref},false,async()=>api.createTask(input));
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 t.after(()=>db.close());
 db.exec("CREATE TRIGGER fail_usage BEFORE INSERT ON memory_versions BEGIN SELECT RAISE(ABORT,'memory write failed'); END");
 await assert.rejects(create(),/memory write failed/);
 assert.equal(api.operationResult(w,operationId),null);
 assert.equal(api.list('task',w).filter(x=>x.name===input.name).length,0);
 db.exec('DROP TRIGGER fail_usage');
 const task=await create();
 assert.equal((await create()).id,task.id);
 assert.equal(m.lessonUses(w).filter(x=>x.id===task.id).length,1);
 await assert.rejects(m.withBackground(w,operationId,{items:[],background:{id:key(),version:1}},false,
  async()=>api.createTask(input)),/OPERATION_CONFLICT/);
});

test('KM2 · 投影某个版本失效即中止，包括组件失败期间撤权',async()=>{
 const {rankMemory}=await import('../../src/server/memory-projection.ts');
 const candidates=['核对','改选'].map(term=>({id:key(),version:1,terms:[term]}));
 const offline='/missing-semantic-engine';
 const prior=await rankMemory(candidates,'核对',x=>x===candidates[0],offline);
 assert.equal(prior.state,'stale');
 let count=0;
 const during=await rankMemory(candidates,'核对',()=>++count<=2,offline);
 assert.equal(during.state,'stale');
 assert.equal((await rankMemory(candidates,'核对',()=>true,offline)).state,'unavailable');
});

test('专项 · 语义投影不把截掉限制的前缀算作完全相等，明确披露覆盖不足',async t=>{
 const python=process.env.AURORA_SEMANTICA_PYTHON;
 if(!python)return t.skip('需已核验的官方组件');
 const {rankMemory}=await import('../../src/server/memory-projection.ts');
 const prefix='内场计数'.repeat(40);
 const pool=Array.from({length:35},(_,i)=>({id:key(),version:1,terms:[i===0?prefix+'仅在试点生效':i===34?prefix:'其他依据'+i]}));
 const r=await rankMemory(pool,prefix,()=>true,python);
 assert.equal(r.state,'ready');
 assert.deepEqual(r.matches,[]);
 assert.equal(r.related.length,1);
 assert.equal(r.complete,false);
});
