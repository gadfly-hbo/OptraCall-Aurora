import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import type {TestContext} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {createRootCommands} from '../../src/server/root-commands.ts';
import {createContentCommands} from '../../src/server/content-commands.ts';
import {WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA,hasExpectedSchema} from '../../src/server/root-schema.ts';
import {CASE_RECORD_SCHEMA} from '../../src/server/case-record-schema.ts';
import {PROJECT_RECORD_SCHEMA} from '../../src/server/project-record-schema.ts';
import {TASK_SCHEMA} from '../../src/server/task-schema.ts';
import {BRIEF_SCHEMA} from '../../src/server/brief-schema.ts';
import {CONTENT_SCHEMA} from '../../src/server/content-schema.ts';
import {COLLABORATION_SCHEMA} from '../../src/server/collaboration-schema.ts';
import {handoffReferenceKey} from '../../src/shared/collaboration-contracts.ts';

const retainedArtifacts=process.env.AURORA_TASK_ALIGN_ARTIFACTS;
const artifacts=retainedArtifacts??mkdtempSync(join(tmpdir(),'aurora-task-align-schema-'));
after(()=>{if(!retainedArtifacts)rmSync(artifacts,{recursive:true,force:true});});
const actor={kind:'local' as const,id:'synthetic:schema10',name:'合成迁移操作者'};
function directory(){mkdirSync(artifacts,{recursive:true});return mkdtempSync(join(artifacts,'fixture-'));}
function legacy(dir:string,version=9){
 const db=new DatabaseSync(join(dir,'aurora.sqlite')),w=randomUUID();
 db.exec(WORKSPACE_SCHEMA);db.prepare('INSERT INTO workspaces VALUES(1,?,?,?)').run(w,'合成Aurora','2026-12-08T00:00:00.000Z');
 if(version>=2)db.exec(ROOT_SCHEMA);if(version>=3)db.exec(CASE_PROJECT_SCHEMA);if(version>=4)db.exec(CASE_RECORD_SCHEMA);if(version>=5)db.exec(PROJECT_RECORD_SCHEMA);if(version>=6)db.exec(TASK_SCHEMA);if(version>=7)db.exec(BRIEF_SCHEMA);if(version>=8)db.exec(CONTENT_SCHEMA);if(version>=9)db.exec(COLLABORATION_SCHEMA);
 db.exec(`PRAGMA application_id=1096110657;PRAGMA user_version=${version};PRAGMA foreign_keys=ON`);
 return {db,w};
}
function rows(db:DatabaseSync){return Object.fromEntries(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name").all().map(r=>{
 const name=String(r.name),columns=db.prepare(`PRAGMA table_info(${name})`).all(),pk=columns.filter(c=>Number(c.pk)>0).sort((a,b)=>Number(a.pk)-Number(b.pk)).map(c=>String(c.name));
 return [name,db.prepare(`SELECT * FROM ${name} ORDER BY ${pk.join(',')}`).all()];
}));}
function insertTask(db:DatabaseSync,w:string,caseId:string|null=null,projectId:string|null=null){
 const id=randomUUID();db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,w,`T-${id}`,id,actor.id,actor.name,null,1,'2026-12-08T00:00:00.000Z','2026-12-08T00:00:00.000Z',caseId,projectId,'','',null,'normal','draft');return id;
}
function operation(db:DatabaseSync,w:string){const id=randomUUID();db.prepare('INSERT INTO root_operations VALUES(?,?,?,?,?,?)').run(id,w,actor.id,'0'.repeat(64),'{"original":"原回执\\r\\n"}','2026-12-08T00:00:00.000Z');return id;}
function event(db:DatabaseSync,table:string,w:string,task:string,op:string,caseId:string|null=null,projectId:string|null=null){
 const prefix=[randomUUID(),w,'task',task,caseId,projectId,task,1],tail=[actor.id,actor.name,op,'{"original":"未关联Case"}','2026-12-08T00:00:00.000Z'];
 if(table==='root_events')db.prepare('INSERT INTO root_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...prefix,'created',...tail);
 else db.prepare(`INSERT INTO ${table} VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...prefix,table==='task_events'?'updated':table==='brief_events'?'brief_saved':'collaboration_changed',...tail,null);
}

test('NA01/03 schema10: nullable Task birth and immutable occurrence-time records survive first Case binding',t=>{
 const dir=directory(),store=openWorkspaceStore(dir);t.after(()=>store.close());const w=store.workspace.id,c=store.forActor(actor),a=c.createCase({workspaceId:w,operationId:randomUUID(),name:'首次归属'}),b=c.createCase({workspaceId:w,operationId:randomUUID(),name:'其他Case'}),db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>db.close());db.exec('PRAGMA foreign_keys=ON');
 const task=insertTask(db,w),op=operation(db,w),doc=randomUUID();
 db.prepare('INSERT INTO task_origins VALUES(?,?,?,?)').run(w,task,null,null);
 db.exec('BEGIN');db.prepare('INSERT INTO brief_documents VALUES(?,?,?,?,?)').run(doc,w,task,null,1);db.prepare('INSERT INTO brief_versions VALUES(?,?,?,?,?,?,?,?,?,?)').run(w,doc,1,'原文\r\n', '[]','','','2026-12-08T00:00:00.000Z',actor.id,actor.name);db.exec('COMMIT');
 db.prepare('INSERT INTO brief_drafts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,task,null,actor.id,actor.name,1,1,1,'未提交稿\r\n','[]','','','2026-12-08T00:00:00.000Z');
 for(const table of ['root_events','task_events','brief_events','collaboration_events'])event(db,table,w,task,op);
 const before=rows(db);db.prepare('UPDATE tasks SET case_id=?,revision=revision+1 WHERE id=? AND revision=1').run(a.id,task);
 for(const table of ['root_events','task_events','brief_events','collaboration_events','task_origins','brief_documents','brief_drafts'])assert.deepEqual(rows(db)[table],before[table],table);
 assert.throws(()=>db.prepare('UPDATE tasks SET case_id=? WHERE id=?').run(b.id,task),/immutable/);assert.throws(()=>db.prepare('UPDATE tasks SET case_id=NULL WHERE id=?').run(task),/immutable/);
 assert.throws(()=>db.prepare('UPDATE brief_documents SET case_id=? WHERE task_id=?').run(a.id,task),/immutable/);assert.throws(()=>db.prepare('UPDATE root_events SET case_id=? WHERE task_id=?').run(a.id,task),/immutable/);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);assert.equal(hasExpectedSchema(db,10),true);
});

test('NA04/05 schema10: stable Task FKs reject null-bypass, orphan, cross-workspace and forged root kinds',t=>{
 const dir=directory(),store=openWorkspaceStore(dir);t.after(()=>store.close());const w=store.workspace.id,c=store.forActor(actor),a=c.createCase({workspaceId:w,operationId:randomUUID(),name:'父Case'}),b=c.createCase({workspaceId:w,operationId:randomUUID(),name:'另Case'}),p=c.createProject({workspaceId:w,operationId:randomUUID(),name:'原Project',caseId:a.id}),db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>db.close());db.exec('PRAGMA foreign_keys=ON');
 assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,10);const task=insertTask(db,w),op=operation(db,w);
 assert.throws(()=>insertTask(db,w,null,p.id),/CHECK/);assert.throws(()=>insertTask(db,w,b.id,p.id),/FOREIGN KEY/);
 assert.throws(()=>event(db,'task_events',w,randomUUID(),op),/FOREIGN KEY/);assert.throws(()=>event(db,'brief_events',randomUUID(),task,op),/FOREIGN KEY/);assert.throws(()=>event(db,'root_events',w,task,op,null,randomUUID()),/CHECK|FOREIGN KEY/);
 assert.throws(()=>db.prepare('INSERT INTO task_origins VALUES(?,?,?,?)').run(w,task,null,randomUUID()),/FOREIGN KEY/);
 const prefix=[randomUUID(),w,'case',a.id,null,null,null,1,'created',actor.id,actor.name,op,'{}','2026-12-08T00:00:00.000Z'];
 assert.throws(()=>db.prepare('INSERT INTO root_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...prefix),/CHECK/);
 assert.throws(()=>db.prepare('INSERT INTO root_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'project',p.id,a.id,null,null,1,'created',actor.id,actor.name,op,'{}','2026-12-08T00:00:00.000Z'),/CHECK/);
 assert.throws(()=>db.prepare('INSERT INTO root_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'task',task,null,null,null,1,'created',actor.id,actor.name,op,'{}','2026-12-08T00:00:00.000Z'),/CHECK/);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

async function populatedLegacy(t:TestContext){
 const dir=directory();for(const name of ['contents','staging','native','derived'])mkdirSync(join(dir,name));const {db,w}=legacy(dir),contents=createContentCommands(db,w,actor,dir),c=createRootCommands(db,w,actor,contents),base=()=>({workspaceId:w,operationId:randomUUID(),name:'合成原对象'}),a=c.createCase(base()),p=c.createProject({...base(),caseId:a.id});
 const agreement=c.projectRecords.write({workspaceId:w,operationId:randomUUID(),projectId:p.id,expectedRevision:p.revision,expectedRound:1,action:'save_agreement',expectedVersion:0,content:'不可替换的原约定\r\n'}).record;
 const references=[{kind:'agreement' as const,workspaceId:w,caseId:a.id,projectId:p.id,recordId:agreement.id,version:1}];
 const task=c.createTask({...base(),caseId:a.id,projectId:p.id,initialBrief:{body:'交付原始结果\r\n验收原件证据\r\n',references,providedBy:'原提供者'}}),b=c.briefs.view(w,task.id),draft=c.briefs.saveDraft({workspaceId:w,operationId:randomUUID(),id:task.id,expectedDraftRevision:0,baseVersion:1,baseTaskRevision:1,body:b.current!.body+'未提交稿',references,reason:'',providedBy:'原提供者'});
 const bytes=Buffer.from('原文件\r\n\0'),file=await contents.save({workspaceId:w,operationId:randomUUID(),name:'原件.bin',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'application/octet-stream',representation:{kind:'original_bytes'}},bytes),v=c.collaboration.view(w,task.id);
 const handoff=(await c.collaboration.prepare({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'原人工对象',visibility:'restricted',publicSummary:'',referenceKeys:b.current!.references.map(handoffReferenceKey),contentIds:[file.content.id],requirementsConfirmed:true,note:'原快照'})).handoff!;
 const prepared=c.collaboration.view(w,task.id);await c.collaboration.fact({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:prepared.item.revision,expectedCollaborationRevision:prepared.revision,handoffId:handoff.id,kind:'sent',evidence:'合成人工发送事实',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 const sent=c.collaboration.view(w,task.id);c.collaboration.request({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:sent.item.revision,expectedCollaborationRevision:sent.revision,handoffId:handoff.id,kind:'clarification',message:'原准确问题',waitingFor:'external',sent:true});
 t.after(()=>{if(db.isOpen)db.close();});return {dir,db,w,task,draft,handoff,file,bytes};
}

test('NA05 schema9→10: every original row, exact Project ref, draft, handoff, receipt and payload survives',async t=>{
 const f=await populatedLegacy(t),before=rows(f.db);assert.equal(hasExpectedSchema(f.db,9),true);f.db.close();const store=openWorkspaceStore(f.dir);t.after(()=>store.close());const db=new DatabaseSync(join(f.dir,'aurora.sqlite'));t.after(()=>{if(db.isOpen)db.close();});assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,10);assert.deepEqual(rows(db),before);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 const r=store.forActor(actor);assert.deepEqual(r.collaboration.handoff(f.w,f.task.id,f.handoff.id).handoff,f.handoff);assert.deepEqual(r.briefs.view(f.w,f.task.id).draft,f.draft.draft);assert.deepEqual(Buffer.from((await store.contentsForActor(actor).read(f.w,f.file.content.id)).bytes),f.bytes);assert.deepEqual(r.operationResult(f.w,f.file.operationId),f.file);
 db.close();store.close();const bytes=readFileSync(join(f.dir,'aurora.sqlite'));openWorkspaceStore(f.dir).close();assert.deepEqual(readFileSync(join(f.dir,'aurora.sqlite')),bytes);
});

test('NA05 schema1–9 signatures remain exact; known upgrades preserve workspace and old rows',t=>{
 for(let version=1;version<=9;version++){const dir=directory(),{db,w}=legacy(dir,version),before=rows(db);assert.equal(hasExpectedSchema(db,version),true);db.close();const store=openWorkspaceStore(dir);assert.equal(store.workspace.id,w);store.close();const check=new DatabaseSync(join(dir,'aurora.sqlite'));try{assert.equal(check.prepare('PRAGMA user_version').get()!.user_version,10);for(const [name,values] of Object.entries(before))assert.deepEqual(rows(check)[name],values);assert.equal(hasExpectedSchema(check,10),true);}finally{check.close();}}
});

test('NA05/06 schema10 rebuild interruption rolls back original schema, rows and file bytes',async t=>{
 const f=await populatedLegacy(t),before=rows(f.db);f.db.close();const bytes=readFileSync(join(f.dir,'aurora.sqlite')),exec=DatabaseSync.prototype.exec;let injected=false;
 DatabaseSync.prototype.exec=function(sql:string){const value=exec.call(this,sql);if(!injected&&/^DROP TABLE (?:main\.)?["`]?tasks["`]?\s*;?$/u.test(sql)){injected=true;throw Error('synthetic interruption after the original tasks table was dropped');}return value;};
 try{assert.throws(()=>openWorkspaceStore(f.dir));}finally{DatabaseSync.prototype.exec=exec;}
 assert.equal(injected,true);assert.deepEqual(readFileSync(join(f.dir,'aurora.sqlite')),bytes);const check=new DatabaseSync(join(f.dir,'aurora.sqlite'));try{assert.equal(check.prepare('PRAGMA user_version').get()!.user_version,9);assert.equal(hasExpectedSchema(check,9),true);assert.deepEqual(rows(check),before);}finally{check.close();}
 const recovered=openWorkspaceStore(f.dir);assert.equal(recovered.workspace.id,f.w);recovered.close();
});

test('NA05 schema9 malicious executable schema and broken references are rejected read-only',t=>{
 for(const damage of ['trigger','orphan'] as const){const dir=directory(),{db,w}=legacy(dir);if(damage==='trigger')db.exec('CREATE TRIGGER unexpected_task_trigger AFTER INSERT ON tasks BEGIN SELECT 1; END');else{db.exec('PRAGMA foreign_keys=OFF');insertTask(db,w,randomUUID());}db.close();const before=readFileSync(join(dir,'aurora.sqlite'));assert.throws(()=>openWorkspaceStore(dir),/schema|integrity/);assert.deepEqual(readFileSync(join(dir,'aurora.sqlite')),before);}
});
