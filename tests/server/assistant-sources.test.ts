import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {collectSources} from '../../src/server/assistant-sources.ts';

test('A02/07 precise current task, excluded saved version, missing reference and scope boundary',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-scope-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:102',name:'用户'},w=store.workspace.id;
 const api=store.forActor(actor),base=()=>({workspaceId:w,operationId:randomUUID()});
 const c=api.createCase({...base(),name:'讨论目标'});
 const home=api.assistant.create(randomUUID(),{kind:'workspace',object:w,version:1});
 const key='focus:'+c.id;
 const pinned=await collectSources(api,w,{...home,scope:{...home.scope,include:[key]}});
 assert.equal(pinned.allowed.find(x=>x.key===key)?.level,'summary');
 assert(pinned.allowed.find(x=>x.key===key)?.text.includes('讨论目标'));
 assert(!(await collectSources(api,w,home)).allowed.some(x=>x.key===key));
 const task=api.createTask({...base(),caseId:c.id,name:'具体任务',initialBrief:{body:'保存版唯一文本',references:[],providedBy:''}});
 api.createTask({...base(),name:'未明确选择的另一项'});
 const thread=api.assistant.create(randomUUID(),{kind:'task',object:task.id,version:task.revision});
 const source=await collectSources(api,w,thread);
 assert.equal(source.title,task.name);
 const progress=source.allowed.find(x=>x.key==='progress:'+task.id);
 assert(progress&&JSON.parse(progress.text).remote==='未请求外部服务'&&JSON.parse(progress.text).current===null);
 assert(!JSON.stringify(source.allowed).includes('未明确选择'));
 const brief=source.allowed.find(x=>x.text.includes('保存版唯一文本'));assert(brief);
 const next=await collectSources(api,w,{...thread,scope:{exclude:[brief.key],include:['knowledge:'+randomUUID()+':4'],temporary:'仅本对话'}});
 assert.notEqual(source.digest,next.digest);
 assert(!JSON.stringify(next.allowed).includes('保存版唯一文本'));
 assert(next.allowed.some(x=>x.text==='仅本对话'));
 assert(next.allowed.some(x=>x.level==='missing'));
 assert(!JSON.stringify(next.catalog).includes('保存版唯一文本'));
 assert(!JSON.stringify(next.catalog).includes('仅本对话'));
 const parentOff=await collectSources(api,w,{...thread,scope:{exclude:['task:'+task.id],include:[],temporary:'仅本次'}});
 assert(parentOff.eligible.some(s=>s.key==='temporary'));
 assert(!parentOff.eligible.some(s=>s.key.includes(task.id)||s.text.includes('保存版唯一文本')));
 const newly=api.tasks.update({...base(),id:task.id,expectedRevision:task.revision,name:'另一窗口改了标题'});
 assert(newly.revision>task.revision);
 const after=await collectSources(api,w,thread);
 assert.notEqual(after.digest,source.digest);
 assert.equal(after.stale,true);
 const collab=api.collaboration;
 const sent=await collab.prepare({...base(),id:task.id,expectedRevision:newly.revision,
  expectedCollaborationRevision:collab.view(w,task.id).revision,expectedBriefVersion:1,
  kind:'initial',predecessorId:null,recipient:'合成接收人',visibility:'restricted',publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 const before=collab.view(w,task.id);
 await collab.fact({...base(),id:task.id,handoffId:sent.handoff!.id,expectedRevision:before.item.revision,
  expectedCollaborationRevision:before.revision,kind:'sent',evidence:'仅人工登记',occurredAt:null,
  materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 const latest=await collectSources(api,w,{...thread,target:{...thread.target,version:collab.view(w,task.id).item.revision}});
 const recorded=JSON.parse(latest.allowed.find(x=>x.key===progress.key)!.text);
 assert.equal(recorded.current.external,'sent');
 assert.equal(recorded.current.handoffId,sent.handoff!.id);
 assert(recorded.current.lastRecordedAt);assert.equal(recorded.remote,'未请求外部服务');
 await assert.rejects(collectSources(api,w,{...thread,target:{kind:'workspace',object:randomUUID(),version:1}}));
 await assert.rejects(collectSources(api,w,{...thread,target:{kind:'task',object:task.id,version:1,part:'delivery'}}));
});

test('B3 既有工作空间许可下新案获得本人旧决定，原案纠正会切断旧上下文',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-memory-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true})});
 const w=store.workspace.id,api=store.forActor({kind:'local',id:'local:101',name:'本人'});
 const op=()=>({workspaceId:w,operationId:randomUUID()});
 const a=api.createCase({...op(),name:'甲渠道结算'}),b=api.createCase({...op(),name:'乙渠道结算'});
 const write=()=>({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision});
 const prior=api.caseRecords.write({...write(),action:'create',kind:'decision',content:'核对共享额度 180 元',
  detail:'当时的合同',person:'本人',factAt:'2026-12-04T10:30:00+08:00'}).records[0]!;
 const thread=api.assistant.create(randomUUID(),{kind:'case',object:b.id,version:b.revision});
 const {digest}=await import('../../src/server/assistant-sources.ts');
 const host={...api,processor:()=>'isolated'};
 const get=()=>collectSources(host,w,thread);
 const hit=(s:Awaited<ReturnType<typeof get>>)=>s.eligible.find(x=>x.key.startsWith('memory:'));
 assert.equal(hit(await get()),undefined);
 api.assistant.policy.save(0,{type:'grant',grant:{mode:'workspace',business:true,knowledge:false,future:true},
  operation:randomUUID(),range:'',modelRevision:1},digest('isolated'),'case:'+b.id,[]);
 const context=await get();
 assert.match(hit(context)?.text??'',/180 元/);
 assert.equal(hit(await collectSources({...host,processor:()=>'other'},w,thread)),undefined);
 assert.equal(hit(await collectSources(host,w,{...thread,scope:{...thread.scope,exclude:['case:'+a.id]}})),undefined);
 api.caseRecords.write({...write(),action:'correct',recordId:prior.id,expectedVersion:1,content:'改按季度额度',
  detail:prior.detail,person:prior.person,factAt:prior.factAt,reason:'核对合同'});
 assert.throws(()=>context.verifyAccess(),/REVISION_CONFLICT/);
 assert.match(hit(await get())?.text??'',/季度额度/);
 api.assistant.policy.save(1,{type:'pause'},digest('isolated'));
 assert.equal(hit(await get()),undefined);
});
