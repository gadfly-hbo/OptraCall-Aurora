import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync,constants} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import * as roots from '../../src/server/root-commands.ts';
import {runTransaction,runOperationInTransaction,isStoragePoisoned} from '../../src/server/reliable-operations.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';

const actor={kind:'local' as const,id:'synthetic:t09',name:'合成负责人'};
const fail=(code:string):never=>{throw Error(code)};
function fixture(t:TestContext){
 const dir=mkdtempSync(join(tmpdir(),'aurora-gsa-composition-'));
 const store=openWorkspaceStore(dir),w=store.workspace.id,path=join(dir,'aurora.sqlite');
 store.close();
 const db=new DatabaseSync(path),r=roots.createRootCommands(db,w,actor);
 t.after(()=>{if(db.isOpen)db.close();rmSync(dir,{recursive:true,force:true})});
 const base=()=>({workspaceId:w,operationId:key()});
 return {dir,path,db,r,w,base};
}
function snapshot(db:DatabaseSync){
 assert.equal(db.isTransaction,false);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(db.prepare('PRAGMA integrity_check').get()!.integrity_check,'ok');
 return db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all()
  .map(row=>[row.name,db.prepare('SELECT * FROM "' +row.name+'"').all()]);
}
test('T09 旧命令不能嵌套，底层同号同请求会命中旧结果，异请求会冲突',t=>{
 const {db,w,r,base}=fixture(t),input={...base(),name:'原案'},before=snapshot(db);
 assert.throws(()=>runTransaction(db,()=>r.createCase(input),fail),/within a transaction/);
 assert.deepEqual(snapshot(db),before);
 const id=key(),request={proof:1};
 const write=(req:object)=>runTransaction(db,()=>runOperationInTransaction(db,w,actor,id,req,()=>input,fail),fail);
 write(request);
 const replay=runTransaction(db,()=>runOperationInTransaction(db,w,actor,id,request,()=>fail('unexpected'),fail),fail);
 assert.deepEqual(replay,input);
 assert.throws(()=>write({proof:2}),/OPERATION_CONFLICT/);
});
async function sample(t:TestContext,where:'goal'|'task'|'both'='both'){
 const f=fixture(t),{r,w,db,base}=f,id=key();
 const v=await r.knowledge.confirm({...base(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'合成依据',body:'只核原文，不复制'},reason:''});
 const reference={kind:'knowledge' as const,workspaceId:w,id,version:1,fingerprint:v.version.fingerprint};
 const goal={...base(),action:'create' as const,name:'复核增量',purpose:'核对试点',criterion:'明确增量',period:'本期',scope:'试点',reason:'',
  details:{kind:'qualitative' as const,direction:null,target:null,unit:'',owner:'',caliber:'',source:'',confirmedBy:'',confirmedAt:null,sources:where==='task'?[]:[reference]}};
 const c={...base(),name:'试点案'},s={...base(),action:'create' as const,name:'策略',body:'对照'};
 const task={...base(),name:'取数',initialBrief:{body:'核实并交付报告',references:[],providedBy:'合成人',
  materials:where==='goal'?[]:[{reference,range:{kind:'full' as const}}]}};
 const plan={operationId:key(),request:{c,s},children:[goal,c,s,task].map(x=>x.operationId),goal,tasks:[task]};
 const prepare=()=>roots.prepareComposition(db,w,actor,plan);
 function write(p:Awaited<ReturnType<typeof prepare>>,cut=0){
  return p.commit(tx=>{
   assert.equal(db.isTransaction,true);
   const g=tx.confirmGoal().definition;if(cut===1)fail('cut');
   const item=tx.createCase({...c,mainGoal:{goalId:g.id,version:g.version,requireCurrent:true}});if(cut===2)fail('cut');
   const st=tx.strategy({...s,caseId:item.id,expectedCaseRevision:item.revision});if(cut===3)fail('cut');
   const result=tx.createTask(task.operationId,{caseId:item.id,expectedCaseRevision:st.item.revision,
    strategyId:st.strategy.id,expectedStrategyRevision:st.strategy.revision});if(cut===4)fail('cut');
   return {goalId:g.id,caseId:item.id,strategyId:st.strategy.id,taskId:result.id};
  });
 }
 return {...f,plan,prepare,write,reference,task};
}
for(const where of ['goal','task'] as const)test('T09 锁外准备后撤权 · '+where,async t=>{
 const {db,w,r,reference,prepare,write}=await sample(t,where);
 const preview=await r.materials.read(w,reference);
 assert.equal(preview.state,'ready');
 const before=snapshot(db);
 let locked=false,reads=0;
 db.setAuthorizer((code,table)=>{
  if(code===constants.SQLITE_READ&&table==='knowledge_versions'){
   if(locked){assert(db.isTransaction);reads++;return constants.SQLITE_DENY;}
  }
  return constants.SQLITE_OK;
 });
 const p=await prepare();
 assert.equal(db.isTransaction,false);
 locked=true;
 assert.throws(()=>write(p),/prohibited|authorized/);
 db.setAuthorizer(null);
 assert(reads>0);
 assert.deepEqual(snapshot(db),before);
});
test('T09 逐步中断、总回执写失败均零残留，丢响应后可按号重开',async t=>{
 const {db,w,r,path,plan,prepare,write}=await sample(t);
 const before=snapshot(db),p=await prepare();
 for(const cut of [1,2,3,4]){assert.throws(()=>write(p,cut),/cut/);assert.deepEqual(snapshot(db),before);}
 db.exec(`CREATE TEMP TRIGGER stop_parent BEFORE INSERT ON root_operations WHEN NEW.id='${plan.operationId}' BEGIN SELECT RAISE(ABORT,'stop parent'); END`);
 assert.throws(()=>write(p),/stop parent/);assert.deepEqual(snapshot(db),before);db.exec('DROP TRIGGER stop_parent');
 const out=write(p);
 assert.equal(r.goals.caseView(w,out.caseId).definition?.id,out.goalId);
 assert.equal(r.strategies.forTask(w,out.taskId).strategy?.id,out.strategyId);
 assert.equal(r.briefs.view(w,out.taskId).current?.materials?.length,1);
 assert.equal(r.list('task',w).length,1);
 assert.equal(db.prepare('SELECT count(*) n FROM root_events').get()!.n,2);
 for(const id of plan.children)assert(r.operationResult(w,id));
 const after=snapshot(db);
 assert.deepEqual(write(p),out);
 assert.deepEqual(snapshot(db),after);
 db.close();
 const reopened=new DatabaseSync(path);t.after(()=>reopened.close());
 const reader=roots.createRootCommands(reopened,w,actor);
 assert.deepEqual(reader.operationResult(w,plan.operationId),out);
 assert.throws(()=>reader.operationResult(key(),plan.operationId),/FORBIDDEN/);
 assert.equal(roots.createRootCommands(reopened,w,{...actor,id:'synthetic:other'}).operationResult(w,plan.operationId),null);
 const again=await roots.prepareComposition(reopened,w,actor,plan);
 assert.deepEqual(again.commit(()=>fail('unexpected replay')),out);
 assert.deepEqual(snapshot(reopened),after);
});

test('T09 既有读取成功后，撤权使原 verify 失败，旧入口仍独立回放',async t=>{
 const {db,r,w,reference,plan,task}=await sample(t);
 const source=await r.knowledge.sources.read(w,reference);
 db.setAuthorizer((code,table)=>code===constants.SQLITE_READ&&table==='knowledge_versions'?constants.SQLITE_DENY:constants.SQLITE_OK);
 assert.throws(()=>r.knowledge.sources.verify(w,source.snapshot),/prohibited|authorized/);
 db.setAuthorizer(null);
 const g=await r.goals.confirm(plan.goal),v=await r.createTaskWithMaterials(task);
 assert.deepEqual(await r.goals.confirm(plan.goal),g);
 assert.deepEqual(await r.createTaskWithMaterials(task),v);
 assert.equal('prepareComposition' in r,false);
 assert.equal('prepareGoal' in r.goals,false);
});
test('T09 不能认领旧子回执，保留的 intent 也不能覆盖',async t=>{
 const {db,w,r,plan,prepare,write}=await sample(t);
 const p=await prepare();
 const saved=await r.goals.confirm(plan.goal),before=snapshot(db);
 assert.throws(()=>write(p),/OPERATION_CONFLICT/);
 assert.deepEqual(snapshot(db),before);
 assert.deepEqual(r.operationResult(w,plan.goal.operationId),saved);
 const other=await sample(t);
 other.db.prepare('INSERT INTO content_intents VALUES (?,?,?,?,?,?,?,?)').run(other.task.operationId,other.w,actor.id,actor.name,'a'.repeat(64),'{}',key(),new Date().toISOString());
 const prior=snapshot(other.db),next=await other.prepare();
 assert.throws(()=>other.write(next),/OPERATION_CONFLICT/);
 assert.deepEqual(snapshot(other.db),prior);
});
test('T09 重号、异输入、跨人、越界操作和异步事务均拒绝',async t=>{
 const {db,w,plan,prepare,write}=await sample(t);
 const p=await prepare(),before=snapshot(db);
 await assert.rejects(roots.prepareComposition(db,w,actor,{...plan,children:[plan.operationId]}),/OPERATION_CONFLICT/);
 await assert.rejects(roots.prepareComposition(db,w,actor,{...plan,children:[...plan.children,plan.children[0]!]}),/OPERATION_CONFLICT/);
 let escaped:()=>unknown=()=>fail('not called');
 assert.throws(()=>p.commit(tx=>{escaped=tx.confirmGoal;tx.confirmGoal();return Promise.resolve({});}),/INVALID_INPUT/);
 assert.throws(()=>runTransaction(db,escaped,fail),/INVALID_STATE/);
 assert.throws(()=>p.commit(()=>({})),/INVALID_STATE/);
 assert.deepEqual(snapshot(db),before);
 write(p);
 const original=snapshot(db);
 for(const [a,req] of [[actor,{...plan,request:{changed:true}}],[{...actor,id:'synthetic:else'},plan]] as const){
  await assert.rejects(async()=>{const next=await roots.prepareComposition(db,w,a,req);write(next);},/OPERATION_CONFLICT/);
 }
 assert.deepEqual(snapshot(db),original);
});
test('T09 回滚失效隔离该连接，重开核原号与全库',async t=>{
 const {db,w,path,r,plan,prepare,write}=await sample(t),p=await prepare(),before=snapshot(db);
 const exec=db.exec.bind(db);
 db.exec=sql=>{if(sql==='ROLLBACK')fail('rollback failed');exec(sql)};
 assert.throws(()=>write(p,4),/STORAGE_UNKNOWN/);
 assert(isStoragePoisoned(db));
 assert.throws(()=>r.operationResult(w,plan.operationId),/STORAGE_UNKNOWN/);
 const fresh=new DatabaseSync(path);t.after(()=>fresh.close());
 assert.equal(roots.createRootCommands(fresh,w,actor).operationResult(w,plan.operationId),null);
 assert.deepEqual(snapshot(fresh),before);
});

test('T09 本人背景与说明书和子请求同进同退，换背景不命中旧回执',async t=>{
 const {db,w,r,plan,write,task}=await sample(t);
 const use={operationId:task.operationId,selection:{items:[],background:{id:key(),version:1}},published:true};
 const input={...plan,backgrounds:[use]};
 const p=await roots.prepareComposition(db,w,actor,input),before=snapshot(db);
 db.exec("CREATE TEMP TRIGGER deny_use BEFORE INSERT ON memory_versions BEGIN SELECT RAISE(ABORT,'no use'); END");
 assert.throws(()=>write(p),/no use/);
 db.exec('DROP TRIGGER deny_use');
 assert.deepEqual(snapshot(db),before);
 const out=write(p);
 const uses=r.memory.lessonUses(w);
 assert.equal(uses.length,1);
 assert.equal(uses[0]!.id,out.taskId);
 assert.deepEqual(uses[0]!.selection,use.selection);
 const st=r.strategies.forTask(w,out.taskId).strategy!;
 const original={...task,caseId:out.caseId,strategyId:st.id,expectedCaseRevision:st.caseRevision,expectedStrategyRevision:st.revision};
 await assert.rejects(r.createTaskWithMaterials(original),/OPERATION_CONFLICT/);
 const result=await r.memory.withBackground(w,use.operationId,use.selection,use.published,()=>r.createTaskWithMaterials(original));
 assert.equal(result.id,out.taskId);
 use.selection.background.id=key();
 const other=await roots.prepareComposition(db,w,actor,input);
 assert.throws(()=>write(other),/OPERATION_CONFLICT/);
 assert.equal(r.memory.lessonUses(w).length,1);
});
test('T09 不能用别的命令占用已准备的操作号或引用无法固定的外部字节',async t=>{
 const {db,w,plan,prepare}=await sample(t);
 const p=await prepare(),before=snapshot(db);
 assert.throws(()=>p.commit(tx=>tx.createCase({workspaceId:w,operationId:plan.goal.operationId,name:'错配'})),/OPERATION_CONFLICT/);
 const ref={kind:'delivery' as const,workspaceId:w,taskId:key(),deliveryId:key(),version:1,materialId:key(),contentId:key(),receiptId:null};
 const goal={...plan.goal,details:{...plan.goal.details,sources:[ref]}};
 await assert.rejects(roots.prepareComposition(db,w,actor,{...plan,goal}),/INVALID_STATE/);
 const task=plan.tasks[0]!;
 await assert.rejects(roots.prepareComposition(db,w,actor,{...plan,tasks:[{...task,initialBrief:{...task.initialBrief,materials:[{reference:ref,range:{kind:'full'}}]}}]}),/INVALID_STATE/);
 assert.deepEqual(snapshot(db),before);
});

test('T09 无异步取材的老入口保留原写入顺序，旧回执不重新取材',async t=>{
 const {db,w,r,plan,task}=await sample(t,'task');
 const created=r.goals.confirm(plan.goal);
 assert(r.operationResult(w,plan.goal.operationId));
 const goal=await created,first=await r.createTaskWithMaterials(task);
 db.setAuthorizer((code,table)=>code===constants.SQLITE_READ&&table==='knowledge_versions'?constants.SQLITE_DENY:constants.SQLITE_OK);
 assert.deepEqual(await r.createTaskWithMaterials(task),first);
 assert.deepEqual(await r.goals.confirm(plan.goal),goal);
});

test('O5 single confirmation rolls back with receipt, binds the version and never makes a decision',async t=>{
 const {db,w,r}=fixture(t),c=key(),origin=key();
 const {gsaDrafts}=await import('../../src/server/gsa-drafts.ts');
 const {workDay}=await import('../../src/shared/daily.ts');
 let generation='';
 const d=gsaDrafts(db,{workspaceId:w,actorId:actor.id,generation},()=>generation,actor);
 const content={intent:'核对',constraints:[],questions:[],single:{title:'核对进度',due:'',day:'2099-03-01'}};
 const id=d.create(c,null,content),input={draftId:id,origin,day:'2099-03-02',due:'2099-03-04',today:workDay()};
 const save=()=>d.confirmSingle(c,1,input,()=>{});
 assert.throws(()=>d.confirmSingle(c,2,input,()=>{}));
 assert.throws(()=>d.confirmSingle(c,1,{...input,today:'1999-01-01'},()=>{}));
 assert.throws(()=>d.confirmSingle(c,1,{...input,day:'1999-01-01'},()=>{}));
 assert.throws(()=>d.confirmSingle(c,1,input,()=>{throw Error('revoked')}),/revoked/);
 generation=key();assert.throws(save);generation='';
 db.exec("CREATE TRIGGER fail_single BEFORE INSERT ON root_operations WHEN json_extract(new.result_json,'$.contract')='aurora.single/1' BEGIN SELECT RAISE(ABORT,'stop');END");
 assert.throws(save);assert.equal(r.list('task',w).length,0);db.exec('DROP TRIGGER fail_single');
 const first=save();assert.equal(first.created,true);assert.equal(first.receipt.day,input.day);
 assert.equal(save().created,false);
 assert.throws(()=>d.confirmSingle(c,1,{...input,origin:key()},()=>{}));
 assert.deepEqual(d.singleReceipt(id),first.receipt);
 const [task]=r.list('task',w);assert.equal(task!.caseId,null);assert.equal(task!.dueDate,input.due);
 assert.equal(r.list('task',w).length,1);assert.equal(r.list('case',w).length,0);
 assert.equal(db.prepare('SELECT count(*) n FROM gsa_decisions').get()!.n,0);
 assert(r.mailbox(w).threads[0]!.daily?.choices.includes('solo:'+id));
});
