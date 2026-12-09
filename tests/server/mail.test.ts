import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startLocalHost} from '../../src/server/local-host.ts';
import {queryMail} from '../../src/shared/mail-contracts.ts';
import {DatabaseSync} from 'node:sqlite';

test('ML01/06/07: real read-only mailbox shares saved Tasks, exact counts, no reads-as-writes and restart',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-mail-'));let host=await startLocalHost({dataDir:dir,port:0});
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const post=async(path:string,value:object)=>{const r=await fetch(host.origin+path,{method:'POST',headers:{Origin:host.origin,'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify({workspaceId:host.workspace.id,operationId:randomUUID(),...value})});assert.equal(r.ok,true,await r.clone().text());return r.json() as Promise<any>;};
 const a=(await post('/api/cases',{name:'邮件归属Case'})).item;
 const first=(await post('/api/tasks',{name:'独立邮件任务'})).item;
 const second=(await post('/api/tasks',{caseId:a.id,name:'归属Case任务'})).item;
 const archived=(await post('/api/tasks',{name:'历史邮件任务'})).item;
 await post(`/api/tasks/${archived.id}/terminate`,{expectedRevision:archived.revision,reason:'合成终止'});
 const facts=()=>{const db=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});try{return db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row=>[row.name,db.prepare('SELECT * FROM "'+String(row.name).replaceAll('"','""')+'"').all()]);}finally{db.close();}};
 const originalFacts=facts();
 const response=await fetch(host.origin+'/api/mail');assert.equal(response.status,200,'the real mailbox route must exist');
 const box:any=await response.json();assert.equal(box.contract,'aurora.mail/1');assert.equal(box.workspace.id,host.workspace.id);
 assert.deepEqual(new Set(box.threads.map((x:any)=>x.task.item.id)),new Set([first.id,second.id,archived.id]));
 assert.equal(box.threads.find((x:any)=>x.task.item.id===first.id).task.parent.state,'none');
 const before=await fetch(host.origin+'/api/tasks').then(r=>r.json());
 for(let i=0;i<3;i++)assert.equal((await fetch(host.origin+'/api/mail')).status,200);
 assert.deepEqual(facts(),originalFacts,'metadata GET cannot append hidden events, operations, reads or facts');
 assert.deepEqual(await fetch(host.origin+'/api/tasks').then(r=>r.json()),before,'reading never marks a Task read/done or changes revisions');
 assert.equal((await fetch(host.origin+'/api/mail',{method:'POST'})).status,405);
 await host.close();host=await startLocalHost({dataDir:dir,port:0});
 assert.deepEqual(await fetch(host.origin+'/api/mail').then(r=>r.json()),box);
 const built=existsSync(new URL('../../dist/client/index.html',import.meta.url));
 for(const path of ['/','/mail','/cases',`/tasks/${first.id}`]){const r=await fetch(host.origin+path);assert.equal(r.status,built?200:503,path);if(built)assert.match(r.headers.get('content-type')??'',/text\/html/);else assert.equal((await r.json() as any).error.code,'UI_UNAVAILABLE');}
});

test('ML01/03: real manual send, blocking and local clarification project into the same inbox/sent Task once',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-mail-facts-')),host=await startLocalHost({dataDir:dir,port:0});
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const c=host.management,w=host.workspace.id,task=c.createTask({workspaceId:w,operationId:randomUUID(),name:'真实手工协作线程',initialBrief:{body:'准确说明书',references:[],providedBy:''}});
 const v=c.collaboration.view(w,task.id),b=c.briefs.view(w,task.id);
 const prepared=await c.collaboration.prepare({workspaceId:w,id:task.id,operationId:randomUUID(),expectedRevision:task.revision,expectedCollaborationRevision:v.revision,expectedBriefVersion:b.current!.version,kind:'initial',predecessorId:null,recipient:'合成外部伙伴',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 for(const kind of ['sent','accepted','started','blocked'] as const){const next=c.collaboration.view(w,task.id);await c.collaboration.fact({workspaceId:w,id:task.id,operationId:randomUUID(),expectedRevision:next.item.revision,expectedCollaborationRevision:next.revision,handoffId:prepared.handoff!.id,kind,evidence:'合成实物事实',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});}
 const next=c.collaboration.view(w,task.id);c.collaboration.request({workspaceId:w,id:task.id,operationId:randomUUID(),expectedRevision:next.item.revision,expectedCollaborationRevision:next.revision,handoffId:prepared.handoff!.id,kind:'clarification',message:'请本地确认准确口径',waitingFor:'local',sent:false});
 const box:any=await fetch(host.origin+'/api/mail').then(r=>r.json());assert.equal(box.threads.length,1);assert.equal(box.threads[0].blocked,true);assert.equal(box.threads[0].waitingLocal,true);assert.equal(box.threads[0].recipient,'合成外部伙伴');
 const query={folder:'inbox' as const,caseId:'',query:'',needs:false};assert.equal(queryMail(box.threads,query).rows.length,1);assert.equal(queryMail(box.threads,{...query,folder:'sent'}).rows.length,1);
 assert.equal((await fetch(host.origin+'/api/mail?workspaceId=foreign')).status,400);
 const exact=c.collaboration.handoff(w,task.id,prepared.handoff!.id);assert.equal(exact.handoff.snapshot.brief.body,'准确说明书');assert.equal(exact.handoff.snapshot.brief.version,1);
 const active=c.collaboration.view(w,task.id);
 await c.collaboration.fact({workspaceId:w,id:task.id,operationId:randomUUID(),expectedRevision:active.item.revision,expectedCollaborationRevision:active.revision,handoffId:prepared.handoff!.id,kind:'stopped',evidence:'合成已核实外部停止事实',occurredAt:null,materialsProvided:true,rightsDisposition:'已停止并核清旧访问',priorStateBasis:''});
 const ready:any=await fetch(host.origin+'/api/mail').then(r=>r.json());assert.equal(ready.threads[0].task.item.status,'ready');assert.equal(ready.threads[0].waitingLocal,true);assert.equal(queryMail(ready.threads,query).rows.length,1,'returning to ready cannot hide an unanswered real local clarification');
});
