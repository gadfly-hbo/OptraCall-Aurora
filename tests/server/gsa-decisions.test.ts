import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {hasExpectedSchema} from '../../src/server/root-schema.ts';
import {gsaDrafts,rebindDrafts} from '../../src/server/gsa-drafts.ts';
import {verifyDatabase,protectOperations} from '../../src/server/backup-snapshot.ts';

const actor={kind:'local' as const,id:'local:911',name:'合成人'};
function temporary(t:TestContext){
 const dir=mkdtempSync(join(tmpdir(),'aurora-decisions-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
}
test('T11 v37 populated draft and case survive interruption, rollback copy and upgrade',t=>{
 const dir=temporary(t),path=join(dir,'aurora.sqlite'),store=openWorkspaceStore(dir),w=store.workspace.id;
 const input={workspaceId:w,operationId:key(),name:'旧案'},item=store.forActor(actor).createCase(input);
 store.close();
 const db=new DatabaseSync(path),owner={workspaceId:w,actorId:actor.id,generation:''};
 assert(hasExpectedSchema(db,38));
 const initial={intent:'旧稿',constraints:[],questions:[]};
 const id=gsaDrafts(db,owner,()=>'').create(key(),null,initial);
 db.exec('DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;PRAGMA user_version=37');
 verifyDatabase(db,w,actor,37);
 assert(hasExpectedSchema(db,37));db.close();
 const exec=DatabaseSync.prototype.exec;
 let cut=false;
 DatabaseSync.prototype.exec=function(sql:string){
  if(!cut&&this.location()!==null&&sql.includes('CREATE TABLE gsa_bindings')){
   cut=true;exec.call(this,sql.slice(0,sql.indexOf('CREATE TABLE gsa_bindings')));throw Error('migration interrupted');
  }
  exec.call(this,sql);
 };
 try{assert.throws(()=>openWorkspaceStore(dir),/Unable to initialize/);}finally{DatabaseSync.prototype.exec=exec;}
 assert(cut);
 const backup=readdirSync(join(dir,'backups')).find(f=>f.startsWith('case-transfer-schema37-')&&!f.endsWith('partial'));
 assert(backup);
 for(const name of [path,join(dir,'backups',backup,'aurora.sqlite')]){
  const copy=new DatabaseSync(name,{readOnly:true});
  try{verifyDatabase(copy,w,actor,37);assert.deepEqual(gsaDrafts(copy,owner,()=>'').read(id).content,initial);}finally{copy.close()}
 }
 const next=openWorkspaceStore(dir);
 try{assert.deepEqual(next.forActor(actor).createCase(input),item);}finally{next.close()}
 const upgraded=new DatabaseSync(path,{readOnly:true});
 try{
  verifyDatabase(upgraded,w,actor,38);
  assert.deepEqual(gsaDrafts(upgraded,owner,()=>'').read(id).content,initial);
 }finally{upgraded.close()}
});

import {gsaDecisions,validDecisionStore} from '../../src/server/gsa-decisions.ts';
import {previewStore} from '../../src/server/gsa-preview.ts';
import type {PlanNode,Content} from '../../src/shared/gsa.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
function setup(t:TestContext){
 const dir=temporary(t),path=join(dir,'aurora.sqlite'),store=openWorkspaceStore(dir),w=store.workspace.id;
 const db=new DatabaseSync(path),api=store.forActor(actor),generation={value:''};
 t.after(()=>{db.close();store.close()});
 const base=()=>({workspaceId:w,operationId:key()});
 const drafts=gsaDrafts(db,{workspaceId:w,actorId:actor.id,generation:''},()=>generation.value,actor);
 const bind=(as=actor)=>gsaDecisions(db,w,as,generation.value,()=>generation.value);
 const plans=bind();
 function node(kind:PlanNode['kind'],parent:PlanNode|null,title:string):PlanNode{
  return {kind,nodeId:key(),parent:parent?.nodeId??null,title,brief:'说明'+title,dependencies:[],due:'',assignee:''};
 }
 const g=node('goal',null,'核对执行'),s=node('strategy',g,'试点'),a=node('action',s,'本人核查'),b=node('action',s,'收集回执');
 a.mode='self';a.day='2091-11-02';a.scope='task';a.deliverable='统计表';a.acceptance='核对行数';a.due='2091-11-09';
 b.mode='handoff';b.day='2091-11-03';b.recipient='拟接收人';b.dependencies=[a.nodeId];b.condition='审批后';b.deliverable='执行回执';b.acceptance='逐项核实';
 b.brief='私人意见仅限我本人';b.providedBy='合成提供人';
 const content:Content={intent:'不外送讨论',constraints:['只核实'],questions:[],nodes:[g,s,a,b]};
 function start(caseId?:string,material?:{id:string;version:number;fingerprint:string},cross?:{id:string;revision:number}){
  const conversation=key(),target=caseId?{caseId,version:api.get('case',w,caseId).revision}:null;
  const id=drafts.create(conversation,target,content);
  drafts.generate(conversation,1,'scope');
  const live=drafts.bound(conversation),v=previewStore(api as unknown as Parameters<typeof previewStore>[0],w);
  const refs=material?[{kind:'knowledge' as const,workspaceId:w,...material}]:[];
  const eligible=[{key:'case:'+caseId},...refs.map(x=>({key:'knowledge:'+x.id+':'+x.version,level:'full'}))];
  const ctx={gsa:live,digest:'scope',eligible:[...eligible,...(cross?[{key:'task:'+cross.id,level:'summary',text:JSON.stringify({revision:cross.revision})}]:[])]} as unknown as Parameters<typeof v.preview>[0];
  const first=v.preview(ctx,1,'',{});
  const impact=cross?v.preview(ctx,1,first.key,{[a.nodeId]:cross.id}):first;
  return {draftId:id,input:{operationId:key(),conversation,range:'scope',impact,previous:caseId?plans.latest(caseId):null,
   goal:caseId?'linked' as const:'create' as const,materials:refs}};
 }
 return {dir,db,path,w,api,base,drafts,generation,plans,bind,start,content,g,s,a,b,store};
}
test('08/12 私人副本、正式正文、材料原版、节点和两项本人意向与终态同事务',async t=>{
 const {w,db,plans,base,start,api,bind,drafts,a,b}=setup(t);
 const id=key(),k=await api.knowledge.confirm({...base(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'合成来源',body:'原文不外送'},reason:''});
 b.materials=a.materials=['knowledge:'+id+':1'];
 const {input,draftId}=start(undefined,{id,version:1,fingerprint:k.version.fingerprint});
 const write=await plans.prepare(input,()=>true),out=write.commit();
 const one=out.bindings.find(n=>n.nodeId===a.nodeId)!.id,two=out.bindings.find(n=>n.nodeId===b.nodeId)!.id;
 const visible=api.briefs.view(w,one),personal=api.briefs.view(w,two);
 assert(visible.current?.body.includes(a.acceptance!));assert.equal(visible.current!.materials?.length,1);
 assert.equal(personal.current?.body,'');assert.equal(personal.current?.version,1);assert(!personal.current?.materials?.length);
 assert(personal.draft?.body.includes(b.brief));assert.equal(personal.draft?.materials?.length,1);assert.equal(personal.draft?.providedBy,b.providedBy);
 assert.equal(api.collaboration.view(w,two).handoffs.length,0);
 assert.deepEqual(plans.receipt(input.operationId),out);
 assert.equal(plans.byDraft(draftId),input.operationId);
 assert.throws(()=>drafts.read(draftId),/NOT_FOUND/);
 assert.throws(()=>drafts.discard(draftId,2),/NOT_FOUND/);
 assert.deepEqual(drafts.command({action:'list'},()=>{}),{drafts:[]});
 const history=plans.history(out.caseId,()=>true);
 assert.equal(history.length,1);assert.equal(history[0]!.version,1);
 assert.deepEqual(history[0]!.intents.map(i=>[i.taskId,i.action,i.day]),[[one,'self',a.day],[two,'prepare',b.day]]);
 assert.equal(history[0]!.nodes.length,4);assert(!JSON.stringify(history).includes(b.brief));
 assert(!JSON.stringify([out,history]).includes('不外送讨论'));
 assert(!JSON.stringify([out,history]).includes('原文不外送'));
 const other=bind({...actor,id:'local:222'});
 assert.equal(other.receipt(out.operationId),null);assert.deepEqual(other.history(out.caseId,()=>true),[]);
 assert.equal(other.byDraft(draftId),null);
 assert.deepEqual(plans.history(out.caseId,()=>false),[]);
 assert(validDecisionStore(db,w));verifyDatabase(db,w,actor);
});
test('15 历史改名改期后不漂移，追加前序只能消费一次，按任务倒查来源',async t=>{
 const {w,db,plans,base,start,api,a,s}=setup(t);
 const out=(await plans.prepare(start().input,()=>true)).commit();
 const original=plans.history(out.caseId,()=>true);
 const task=out.bindings.find(n=>n.nodeId===a.nodeId)!,st=out.bindings.find(n=>n.nodeId===s.nodeId)!;
 api.tasks.update({...base(),id:task.id,expectedRevision:task.revision,name:'现名',dueDate:'2091-11-10'});
 api.strategies.write({...base(),action:'edit',caseId:out.caseId,expectedCaseRevision:out.caseRevision,strategyId:st.id,
  expectedStrategyRevision:st.revision,name:'现策略',body:'新范围'});
 assert.deepEqual(plans.forTask(task.id,()=>true),original);
 const node=original[0]!.nodes.find(n=>n.id===task.id)!;
 assert.equal(node.title,a.title);assert.equal(node.due,a.due);
 assert.equal(api.get('task',w,task.id).name,'现名');
 const {input}=start(out.caseId);
 await assert.rejects(plans.prepare({...input,previous:null},()=>true),/REVISION_CONFLICT/);
 const appended=(await plans.prepare(input,()=>true)).commit();
 const rows=plans.history(out.caseId,()=>true);
 assert.equal(rows[0]!.version,2);assert.equal(rows[0]!.previous,out.operationId);
 assert.equal(rows[0]!.roundId,original[0]!.roundId);
 assert.deepEqual(rows[1],original[0]);assert.deepEqual(plans.forTask(task.id,()=>true),original);
 assert.equal(appended.caseId,out.caseId);assert(validDecisionStore(db,w));
});
test('17 旧窗口、撤权、异号同稿、掉电及恢复代际不允许重建',async t=>{
 const {w,db,plans,start,drafts,api,bind,generation}=setup(t);
 const {draftId,input}=start();
 let allowed=true;
 const p=await plans.prepare(input,()=>allowed);
 const duplicate=await plans.prepare({...input,operationId:key()},()=>true);
 allowed=false;assert.throws(()=>p.commit(),/FORBIDDEN|REVISION_CONFLICT/);allowed=true;
 for(const table of ['gsa_decisions','gsa_bindings','gsa_intents']){
  db.exec("CREATE TEMP TRIGGER stop_write BEFORE INSERT ON "+table+" BEGIN SELECT RAISE(ABORT,'stop'); END");
  assert.throws(()=>p.commit(),/stop/);db.exec('DROP TRIGGER stop_write');
  assert.equal(api.list('case',w).length,0);assert.equal(plans.receipt(input.operationId),null);
  assert.equal(drafts.read(draftId).revision,2);
 }
 const out=p.commit();
 assert.throws(()=>duplicate.commit(),/REVISION_CONFLICT|NOT_FOUND/);
 assert.equal(api.list('case',w).length,1);
 const token=key();rebindDrafts(db,w,actor.id,token);generation.value=token;
 assert.throws(()=>plans.receipt(out.operationId),/REVISION_CONFLICT/);
 assert.throws(()=>p.commit(),/REVISION_CONFLICT/);
 assert.deepEqual(bind().receipt(out.operationId),out);
 assert.equal(api.list('task',w).length,2);
 verifyDatabase(db,w,actor);
});
test('T11 归档拒绝伪造映射及缺失的本人意向，导入旧档不可抹除决定',async t=>{
 const {w,db,plans,start}=setup(t);
 const {input}=start();
 const previous=join(temporary(t),'before.sqlite');
 db.prepare('VACUUM INTO ?').run(previous);
 const copy=new DatabaseSync(previous,{readOnly:true});t.after(()=>copy.close());
 const px=await plans.prepare(input,()=>true);
 px.commit();
 assert.throws(()=>protectOperations(db,copy),/OPERATIONS_CHANGED/);
 for(const [table,tamper] of [['gsa_bindings',"UPDATE gsa_bindings SET revision=999"],['gsa_intents',"UPDATE gsa_intents SET day='2099-01-01'"],['gsa_decisions',"UPDATE gsa_decisions SET version=10"]] as const){
  db.exec('SAVEPOINT tamper');
  const sql=String(db.prepare('SELECT sql FROM sqlite_schema WHERE name=?').get(table+'_immutable')!.sql);
  db.exec('DROP TRIGGER '+table+'_immutable;'+tamper+';'+sql);
  assert(!validDecisionStore(db,w));
  assert.throws(()=>verifyDatabase(db,w,actor));
  db.exec('ROLLBACK TO tamper; RELEASE tamper');
 }
 assert.throws(()=>verifyDatabase(db,w,{...actor,id:'local:222'}));
});

test('10 只读参考保持原始去向和原期限，不产生安排或暗改原案',async t=>{
 const {plans,start,api,w,a,db}=setup(t);
 const initial=(await plans.prepare(start().input,()=>true)).commit();
 const one=initial.bindings.find(n=>n.nodeId===a.nodeId)!;
 const old=api.get('task',w,one.id);
 a.due='2091-11-19';
 const ref=(await plans.prepare(start(undefined,undefined,old).input,()=>true)).commit();
 const rows=plans.history(ref.caseId,()=>true);
 assert.equal(rows[0]!.intents.length,1);
 assert.equal(rows[0]!.nodes.find(n=>n.id===old.id)!.effect,'reference');
 assert.equal(plans.forTask(old.id,()=>true)[0]!.id,initial.operationId);
 assert.deepEqual(api.get('task',w,old.id),old);
 assert(validDecisionStore(db,w));
});
test('17 审阅后篡改稿件和过期来源在锁内中止',async t=>{
 const {plans,start,drafts,api,w,content,b}=setup(t);
 const {draftId,input}=start();
 const p=await plans.prepare(input,()=>true);
 b.title='新的说明';
 drafts.save(draftId,2,content);
 assert.throws(()=>p.commit(),/REVISION_CONFLICT/);
 assert.equal(api.list('case',w).length,0);
});

test('T11 候选一反例，新增根、说明书事件与准确 V1 不能删除或改写',async t=>{
 const {db,w,plans,start,b}=setup(t);
 const out=(await plans.prepare(start().input,()=>true)).commit();
 const task=out.bindings.find(x=>x.nodeId===b.nodeId)!;
 for(const [table,trigger,sql] of [
  ['root_events','no_delete',"DELETE FROM root_events WHERE kind='case' AND subject_id=?"],
  ['root_events','no_delete','DELETE FROM root_events WHERE task_id=?'],
  ['brief_events','no_delete','DELETE FROM brief_events WHERE task_id=?'],
  ['brief_versions','immutable',"UPDATE brief_versions SET body='已改' WHERE document_id IN (SELECT id FROM brief_documents WHERE task_id=?)"],
  ['brief_events','immutable',"UPDATE brief_events SET changes_json='{}' WHERE task_id=?"]
 ] as const){
  db.exec('SAVEPOINT defect');
  const name=table+'_'+trigger;
  const ddl=String(db.prepare('SELECT sql FROM sqlite_schema WHERE name=?').get(name)!.sql);
  db.exec('DROP TRIGGER '+name);
  assert.equal(db.prepare(sql).run(sql.includes('subject_id')?out.caseId:task.id).changes,1);
  db.exec(ddl);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert(hasExpectedSchema(db,38));
  assert.equal(validDecisionStore(db,w),false,sql);
  assert.throws(()=>verifyDatabase(db,w,actor));
  db.exec('ROLLBACK TO defect; RELEASE defect');
 }
 assert(validDecisionStore(db,w));
});
