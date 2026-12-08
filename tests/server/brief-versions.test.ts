import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {startLocalHost} from '../../src/server/local-host.ts';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {RootCommandError} from '../../src/server/root-commands.ts';
import {DatabaseSync} from 'node:sqlite';
import type {BriefSelection} from '../../src/shared/brief-contracts.ts';

const actor={kind:'local' as const,id:'brief-author',name:'合成说明书作者'};
const code=(expected:string)=>(e:unknown)=>e instanceof RootCommandError&&e.code===expected;
function fixture(t:{after(fn:()=>void):void}){
 const dir=mkdtempSync(join(tmpdir(),'aurora-brief-')),store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const c=store.forActor(actor),w=store.workspace.id,op=()=>({workspaceId:w,operationId:randomUUID()});
 const a=c.createCase({...op(),name:'准确来源事项'}),p=c.createProject({...op(),caseId:a.id,name:'准确来源项目'}),task=c.createTask({...op(),caseId:a.id,projectId:p.id,name:'准确版本任务'});
 const view=()=>c.briefs.view(w,task.id);
 function draft(body:string,references:BriefSelection[]=[],reason='') {const v=view();return c.briefs.saveDraft({...op(),id:task.id,expectedDraftRevision:v.draft?.revision??0,baseTaskRevision:v.item.revision,baseVersion:v.current?.version??0,body,references,reason,providedBy:''});}
 function save(){const v=view();return c.briefs.save({...op(),id:task.id,expectedRevision:v.item.revision,expectedVersion:v.current?.version??0,draftRevision:v.draft!.revision});}
 return {dir,store,c,w,op,a,p,task,view,draft,save};
}

test('BV03/04/05: private CAS drafts, no-op metadata, refs-only versions and immutable originals',t=>{
 const {dir,store,c,w,task,op,view,draft,save}=fixture(t),initial=view();
 draft('原文');const input={...op(),id:task.id,expectedDraftRevision:0,baseTaskRevision:1,baseVersion:1,body:'另一个窗口',references:[],reason:'',providedBy:''};
 assert.throws(()=>c.briefs.saveDraft(input),code('REVISION_CONFLICT'));assert.equal(view().draft!.body,'原文');
 assert.equal(store.forActor({...actor,id:'another-actor'}).briefs.view(w,task.id).draft,null);
 const committed=save();assert.equal(committed.current!.version,2);const old=committed.current;
 const transition=c.tasks.history(w,task.id).events.find(e=>e.operationId===committed.operationId)!;
 assert.deepEqual(transition.changes.status,{before:'draft',after:'ready'});
 assert.equal(c.events(w,task.caseId!).find(e=>e.id===transition.id)!.action,'brief_saved');
 draft('原文',[],'仅补说明');const noop=save();assert.equal(noop.changed,false);assert.deepEqual(noop.current,old);assert.equal(noop.item.revision,2);
 const inputRef={kind:'input' as const,workspaceId:w,id:randomUUID(),title:'临时材料',note:'仅此说明，不冒充文件正文',url:'https://example.com/source'};
 draft('原文',[inputRef],'准确选材变化');const changed=save();assert.equal(changed.current!.version,3);assert.equal(changed.current!.reason,'准确选材变化');assert.equal(changed.current!.references[0]!.coverage,'metadata');
 assert.deepEqual(c.briefs.version(w,task.id,2).version,old);assert.deepEqual(initial.current!.references,[]);
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));try{
  assert.throws(()=>db.exec("UPDATE brief_versions SET body='覆盖历史'"),/immutable Brief history/);
  assert.throws(()=>db.exec('DELETE FROM brief_versions'),/immutable Brief history/);
  assert.throws(()=>db.exec('DELETE FROM brief_events'),/immutable Brief history/);
  assert.throws(()=>db.exec('UPDATE brief_documents SET current_version=1'),/Brief head advances/);
 }finally{db.close();}
});

test('BV05/09: Task and saved-version baselines guard stale drafts; ended parents require explicit correction',t=>{
 const {c,w,a,p,task,op,view,draft,save}=fixture(t);draft('保留的旧基准');
 c.tasks.update({...op(),id:task.id,expectedRevision:1,name:'属性修订'});
 assert.throws(save,code('REVISION_CONFLICT'));assert.equal(view().draft!.body,'保留的旧基准');assert.equal(view().current!.version,1);
 draft('明确核对后保留全文');assert.equal(save().current!.version,2);
 c.closeRoot('project',{...op(),id:p.id,expectedRevision:c.get('project',w,p.id).revision,reason:'结束本轮',outcome:'completed'});
 c.closeRoot('case',{...op(),id:a.id,expectedRevision:c.get('case',w,a.id).revision,reason:'结束事项',outcome:'completed'});
 draft('遗留要求事实纠正');assert.throws(save,code('INVALID_INPUT'));assert.equal(view().current!.version,2);assert.equal(view().draft!.body,'遗留要求事实纠正');
 draft('遗留要求事实纠正',[],'明确纠正原要求，不开始新一轮');assert.equal(save().current!.version,3);assert.equal(c.get('case',w,a.id).status,'closed');
});

test('BV07: source versions and metadata are exact; forged scope, unknown versions, HTML URLs and duplicate refs rejected',t=>{
 const {c,w,a,p,task,op,view,draft,save}=fixture(t);
 const agreement=c.projectRecords.write({...op(),projectId:p.id,expectedRevision:p.revision,expectedRound:p.round,action:'save_agreement',expectedVersion:0,content:'原准确约定'}).record;
 const ref={kind:'agreement' as const,workspaceId:w,caseId:a.id,projectId:p.id,recordId:agreement.id,version:1};
 draft('正文',[ref]);const first=save().current!;
 c.projectRecords.write({...op(),projectId:p.id,expectedRevision:c.get('project',w,p.id).revision,expectedRound:p.round,action:'save_agreement',expectedVersion:1,content:'新的约定，不回填旧版'});
 assert.deepEqual(view().current,first);assert.equal(first.references[0]!.kind,'agreement');assert.equal((first.references[0] as any).metadata.recordedAt,agreement.recordedAt);
 for(const bad of [{...ref,workspaceId:randomUUID()},{...ref,caseId:randomUUID()},{...ref,version:99}])assert.throws(()=>draft('不应保存',[bad]),code(bad.version===99?'NOT_FOUND':'FORBIDDEN'));
 assert.throws(()=>draft('不应保存',[ref,ref]),code('INVALID_INPUT'));
 assert.throws(()=>draft('不应保存',[{kind:'input',workspaceId:w,id:randomUUID(),title:'恶意链接',note:'',url:'javascript:alert(1)'}]),code('INVALID_INPUT'));
 assert.equal(view().current!.version,2);assert.deepEqual(c.briefs.version(w,task.id,2).version.references,first.references);
});

test('BV04: atomic rollback and lost COMMIT ACK preserve exact operation and freeze all write capabilities',t=>{
 const {dir,store,c,w,task,op,view,draft}=fixture(t);draft('一次保存的完整正文');const before=view();
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));db.exec("CREATE TRIGGER synthetic_brief_failure BEFORE INSERT ON brief_versions WHEN NEW.version=2 BEGIN SELECT RAISE(ABORT,'synthetic disk failure'); END");db.close();
 const input={...op(),id:task.id,expectedRevision:1,expectedVersion:1,draftRevision:before.draft!.revision};
 assert.throws(()=>c.briefs.save(input),/synthetic disk failure/);assert.deepEqual(view(),before);assert.equal(c.operationResult(w,input.operationId),null);
 const writable=new DatabaseSync(join(dir,'aurora.sqlite'));writable.exec('DROP TRIGGER synthetic_brief_failure');writable.close();
 const exec=DatabaseSync.prototype.exec;let inject=true;
 DatabaseSync.prototype.exec=function(sql:string){const r=exec.call(this,sql);if(inject&&sql==='COMMIT'){inject=false;throw Error('synthetic lost Brief ACK');}return r;};
 try{assert.throws(()=>c.briefs.save(input),code('STORAGE_UNKNOWN'));assert.throws(view,code('STORAGE_UNKNOWN'));}finally{DatabaseSync.prototype.exec=exec;}
 store.close();const reopened=openWorkspaceStore(dir);t.after(()=>reopened.close());const recovered=reopened.forActor(actor),receipt=recovered.operationResult(w,input.operationId);
 assert.deepEqual(recovered.briefs.save(input),receipt);assert.equal(recovered.briefs.view(w,task.id).current!.version,2);
});

test('BV02/07: initial full Markdown and selections form v1 atomically with the new Task',t=>{
 const {c,w,a,op}=fixture(t);const input={...op(),caseId:a.id,name:'全文首存',initialBrief:{body:'# 自定义首版\n\n不从 Case 自动复制正文',references:[{kind:'input' as const,workspaceId:w,id:randomUUID(),title:'明确选材',note:'临时说明',url:''}],providedBy:'外部提供者'}};
 const task=c.createTask(input),saved=c.briefs.view(w,task.id).current!;assert.equal(saved.body,input.initialBrief.body);assert.equal(saved.version,1);assert.equal(saved.providedBy,'外部提供者');assert.equal(saved.references.length,1);assert.deepEqual(c.createTask(input),task);
 const count=c.list('task',w).length;assert.throws(()=>c.createTask({...input,operationId:randomUUID(),initialBrief:{...input.initialBrief,references:[{...input.initialBrief.references[0]!,workspaceId:randomUUID()}]}}),code('FORBIDDEN'));assert.equal(c.list('task',w).length,count);
});

test('BV02/03/04: real HTTP incomplete v1, private draft, immutable explicit save and restart receipt',async t=>{
 const dataDir=mkdtempSync(join(tmpdir(),'aurora-brief-http-'));let host=await startLocalHost({dataDir,port:0});
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const w=host.workspace.id;
 async function request(path:string,data?:object){const r=await fetch(host.origin+path,data?{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(data)}:{});return {status:r.status,body:await r.json() as any};}
 const caseRoot=(await request('/api/cases',{workspaceId:w,operationId:randomUUID(),name:'说明书合成事项'})).body.item;
 const task=(await request('/api/tasks',{workspaceId:w,operationId:randomUUID(),caseId:caseRoot.id,name:'保持独立身份的任务'})).body.item;
 const first=await request(`/api/tasks/${task.id}/brief`);assert.equal(first.status,200);assert.equal(first.body.current.version,1);assert.equal(first.body.current.body,'');assert.deepEqual(first.body.current.references,[]);
 const body='# 自定义问题\n\n- 原样保留第一段\n- 第二段 🧭\n\n| 检查 | 状态 |\n| --- | --- |\n| 证据 | 待核 |';
 const savedDraft=await request(`/api/tasks/${task.id}/brief/draft`,{workspaceId:w,operationId:randomUUID(),expectedDraftRevision:0,baseVersion:1,baseTaskRevision:1,body,references:[],reason:'这次新保存的说明',providedBy:'合成外部全文提供者'});
 assert.equal(savedDraft.status,200);assert.equal(savedDraft.body.draft.revision,1);assert.equal(savedDraft.body.item.revision,1);
 const beforeSave=(await request(`/api/tasks/${task.id}/brief`)).body;assert.equal(beforeSave.current.version,1);assert.equal(beforeSave.current.body,'');assert.equal(beforeSave.draft.body,body);
 const input={workspaceId:w,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,draftRevision:1};
 const committed=await request(`/api/tasks/${task.id}/brief/save`,input);assert.equal(committed.status,200);assert.equal(committed.body.current.version,2);assert.equal(committed.body.current.body,body);assert.equal(committed.body.current.reason,'这次新保存的说明');assert.equal(committed.body.current.providedBy,'合成外部全文提供者');assert.equal(committed.body.item.id,task.id);assert.equal(committed.body.item.status,'ready');
 const original=(await request(`/api/tasks/${task.id}/brief/versions/1`)).body;assert.equal(original.version.body,'');assert.equal(original.version.reason,'');
 await host.close();host=await startLocalHost({dataDir,port:0});const reopened=(await request(`/api/tasks/${task.id}/brief`)).body;assert.equal(reopened.current.version,2);assert.equal(reopened.current.body,body);assert.equal(reopened.item.workspaceId,w);assert.deepEqual((await request(`/api/tasks/${task.id}/brief/save`,input)).body,committed.body);
 const history=await request(`/api/tasks/${task.id}/brief/versions`);assert.equal(history.status,200);assert.deepEqual(history.body.versions.map((v:any)=>v.version),[2,1]);assert.equal(history.body.next,null);assert.equal(history.body.versions[0].body,undefined);
});

test('BV02: exact schema6 upgrade retains every row and receipt; legacy Task has no invented Brief',async t=>{
 const {dir,c,w,a,p,task,op}=fixture(t);c.tasks.update({...op(),id:task.id,expectedRevision:1,summary:'旧任务摘要不冒充说明书'});
 const {WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA}=await import('../../src/server/root-schema.ts');const {CASE_RECORD_SCHEMA}=await import('../../src/server/case-record-schema.ts');const {PROJECT_RECORD_SCHEMA}=await import('../../src/server/project-record-schema.ts');const {TASK_SCHEMA}=await import('../../src/server/task-schema.ts');
 const oldDir=mkdtempSync(join(tmpdir(),'aurora-brief-v6-'));t.after(()=>rmSync(oldDir,{recursive:true,force:true}));const old=new DatabaseSync(join(oldDir,'aurora.sqlite')),source=new DatabaseSync(join(dir,'aurora.sqlite'));
 old.exec([WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA,CASE_RECORD_SCHEMA,PROJECT_RECORD_SCHEMA,TASK_SCHEMA].join(';'));
 const tables=old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all().map(x=>String(x.name)),before:Record<string,unknown>={};
 for(const table of tables){const rows=source.prepare(`SELECT * FROM ${table}`).all();before[table]=JSON.parse(JSON.stringify(rows));for(const row of rows){const keys=Object.keys(row);old.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`).run(...Object.values(row));}}
 source.close();old.exec('PRAGMA application_id=1096110657;PRAGMA user_version=6');old.close();const upgraded=openWorkspaceStore(oldDir);t.after(()=>upgraded.close());const u=upgraded.forActor(actor),view=u.briefs.view(w,task.id);assert.equal(view.current,null);assert.equal(view.draft,null);assert.equal(view.item.summary,'旧任务摘要不冒充说明书');
 const verify=new DatabaseSync(join(oldDir,'aurora.sqlite'));try{for(const table of tables)assert.deepEqual(JSON.parse(JSON.stringify(verify.prepare(`SELECT * FROM ${table}`).all())),before[table],table);for(const table of ['brief_documents','brief_drafts','brief_versions','brief_events'])assert.equal(verify.prepare(`SELECT count(*) n FROM ${table}`).get()!.n,0);assert.equal(verify.prepare('PRAGMA user_version').get()!.user_version,10);}finally{verify.close();}
 const draft=u.briefs.saveDraft({...op(),id:task.id,expectedDraftRevision:0,baseTaskRevision:view.item.revision,baseVersion:0,body:'明确首次新存',references:[],reason:'',providedBy:''});const saved=u.briefs.save({...op(),id:task.id,expectedRevision:view.item.revision,expectedVersion:0,draftRevision:draft.draft!.revision});assert.equal(saved.current!.version,1);assert.equal(saved.current!.body,'明确首次新存');assert.equal(saved.current!.actor.id,actor.id);
});

test('BV10 HTTP: accurate agreement usage comes from immutable saved manifests, including old versions after moving Task',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-brief-usage-')),host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});const w=host.workspace.id;
 async function post(path:string,input:object){const response=await fetch(host.origin+path,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify({workspaceId:w,operationId:randomUUID(),...input})});assert.equal(response.ok,true);return response.json() as Promise<any>;}
 const a=(await post('/api/cases',{name:'用例事项'})).item,p=(await post('/api/projects',{name:'用例项目',caseId:a.id})).item;
 const agreement=(await post(`/api/projects/${p.id}/records`,{action:'save_agreement',expectedRevision:1,expectedRound:1,expectedVersion:0,content:'原准确约定'})).record;
 const task=(await post('/api/tasks',{name:'使用原准确约定的任务',caseId:a.id,projectId:p.id,references:[{kind:'agreement',workspaceId:w,caseId:a.id,projectId:p.id,recordId:agreement.id,version:1}]})).item;
 await post(`/api/tasks/${task.id}/organize`,{expectedRevision:1,projectId:null});
 const response=await fetch(host.origin+`/api/projects/${p.id}/brief-uses?recordId=${agreement.id}&version=1`);assert.equal(response.status,200);const usage=await response.json() as any;assert.equal(usage.tasks.length,1);assert.equal(usage.tasks[0].task.id,task.id);assert.equal(usage.tasks[0].task.projectId,null);assert.deepEqual(usage.tasks[0].versions,[1]);
 const empty=await fetch(host.origin+`/api/projects/${p.id}/brief-uses?recordId=${agreement.id}&version=2`);assert.equal(empty.status,404,'unknown agreement version is not an empty usage set');
});

test('BV07/08: a previously verified missing source is retained exactly; a new unverified reference cannot be introduced',t=>{
 const {c,w,a,p,task,op,view,draft,save}=fixture(t),saved=c.projectRecords.write({...op(),projectId:p.id,expectedRevision:1,expectedRound:1,action:'save_agreement',expectedVersion:0,content:'原约定'}).record;
 const ref={kind:'agreement' as const,workspaceId:w,caseId:a.id,projectId:p.id,recordId:saved.id,version:1};draft('原稿',[ref]);const first=save();
 const history=c.projectRecords.history;c.projectRecords.history=()=>{throw new RootCommandError('NOT_FOUND');};
 try{draft('新正文，既有来源暂失读但不删除',[ref]);const second=save();assert.deepEqual(second.current!.references,first.current!.references);assert.throws(()=>draft('不可借缺失引入未核新ref',[{...ref,version:99}]),code('NOT_FOUND'));assert.equal(view().current!.version,3);}finally{c.projectRecords.history=history;}
});

test('BV08: version pagination is complete, strictly descending and read-only; every exact older version remains available',t=>{
 const {c,w,task,view,draft,save}=fixture(t);for(let i=0;i<25;i++){draft(`第${i+1}次不同正文`);save();}const before=view(),first=c.briefs.history(w,task.id),second=c.briefs.history(w,task.id,first.next!);assert.equal(first.versions.length,20);assert.equal(second.versions.length,6);assert.equal(second.next,null);assert.deepEqual([...first.versions,...second.versions].map(x=>x.version),Array.from({length:26},(_,i)=>26-i));assert.equal(c.briefs.version(w,task.id,2).version.body,'第1次不同正文');assert.deepEqual(view(),before);
});

test('BV09: Brief saves preserve all external or ended states; controlled root-state fixtures do not invent external facts',t=>{
 const {dir,c,w,task,view,draft,save}=fixture(t);for(const status of ['queued','running','review','changes','done','terminated']){
  const db=new DatabaseSync(join(dir,'aurora.sqlite'));try{db.prepare('UPDATE tasks SET status=? WHERE id=?').run(status,task.id);}finally{db.close();}
  draft(`仅更正准确说明书 ${status}`,[],'原要求内事实纠正，不开启新一轮');const receipt=save();assert.equal(receipt.item.status,status);assert.equal(c.tasks.detail(w,task.id).externalConnection,'not_connected');assert.equal(c.tasks.history(w,task.id).events.some(e=>['dispatch','accepted','started'].includes(e.action)),false);
 }
});

test('BV04 HTTP capacity: 200k CJK characters persist exactly; oversized JSON and malformed Unicode preserve the private draft',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-brief-long-')),host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});const w=host.workspace.id;
 async function post(path:string,payload:object){const response=await fetch(host.origin+path,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify({workspaceId:w,operationId:randomUUID(),...payload})});return{status:response.status,body:await response.json() as any};}
 const a=(await post('/api/cases',{name:'长文真实HTTP'})).body.item,task=(await post('/api/tasks',{name:'完整长文',caseId:a.id})).body.item,path=`/api/tasks/${task.id}/brief/draft`,input={expectedDraftRevision:0,baseTaskRevision:1,baseVersion:1,body:'原'.repeat(200000),references:[],reason:'',providedBy:''};
 const first=await post(path,input);assert.equal(first.status,200);assert.equal(first.body.draft.body.length,200000);assert.equal(first.body.draft.body,input.body);
 const invalid=await post(path,{...input,expectedDraftRevision:1,body:'\ud800'});assert.equal(invalid.status,400);
 const large=await post(path,{...input,expectedDraftRevision:1,body:'\0'.repeat(200000)});assert.equal(large.status,413);assert.equal(large.body.error.code,'BODY_TOO_LARGE');const after=await(await fetch(host.origin+`/api/tasks/${task.id}/brief`)).json() as any;assert.equal(after.draft.revision,1);assert.equal(after.draft.body.length,200000);assert.equal(after.current.version,1);
});
