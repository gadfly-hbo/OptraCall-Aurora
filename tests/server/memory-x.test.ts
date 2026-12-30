import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cpSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {digest} from '../../src/server/assistant-sources.ts';
import {assistantAccess} from '../../src/server/assistant-tools.ts';

function fixture(t:TestContext,expectedOutcome?:string){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-x-')));
 let s=openWorkspaceStore(dir);
 t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true})});
 const actor={kind:'local' as const,id:'local:701',name:'本人'},w=s.workspace.id;
 let api=s.forActor(actor);
 const op=()=>({workspaceId:w,operationId:randomUUID()});
 api.modelSettings.save({...op(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 const a=api.createCase({...op(),name:'区域合作',...(expectedOutcome?{expectedOutcome}:{})});
 const base=()=>({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision});
 const record=(content='只对本季试点承担差额')=>api.caseRecords.write({...base(),action:'create',kind:'decision',content,detail:'实绩待核',person:'本人',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
 const processor=digest('isolated');
 const enable=(requests=4)=>api.assistant.policy.save(api.assistant.policy.read().revision,{type:'continuity',requests,assist:true,workspace:true,modelRevision:1},processor);
 return {contents:s.contentsForActor(actor),get api(){return api},get policy(){return api.assistant.policy},get host(){return {...assistantAccess(api),processor:()=>'isolated'}},w,a,record,processor,enable,op,
  withdraw(id:string){api.caseRecords.write({...base(),action:'withdraw',recordId:id,expectedVersion:1,reason:'更正'})},
  clone(){
   const target=realpathSync(mkdtempSync(join(tmpdir(),'aurora-pair-')));
   s.close();
   cpSync(dir,target,{recursive:true});
   s=openWorkspaceStore(dir);api=s.forActor(actor);
   const copy=openWorkspaceStore(target);
   t.after(()=>{copy.close();rmSync(target,{recursive:true,force:true});});
   const other=copy.forActor(actor);
   return {api:other,policy:other.assistant.policy,host:{...assistantAccess(other),processor:()=>'isolated'}};
  },
  reopen(){s.close();s=openWorkspaceStore(dir);api=s.forActor(actor)}};
}
test('N01/03/08/09 核对许可不授权学习，普通创建无工作，提交未通知重开可续，原子限量',t=>{
 const f=fixture(t);
 f.policy.save(0,{type:'checks',requests:2,first:true,follow:false,draft:false},f.processor);
 f.record('以前的决定');
 assert.equal(f.policy.nextWork(f.processor),undefined);
 f.enable(1);
 f.api.createTask({...f.op(),caseId:f.a.id,name:'渠道续约'});
 assert.equal(f.policy.nextWork(f.processor),undefined);
 const id=f.record().id;
 f.reopen();
 const entry=f.policy.nextWork(f.processor)!;
 assert.ok(entry.keys[0]?.includes(id));
 assert.equal(f.policy.nextWork('other'),undefined);
 f.policy.charge(entry,f.processor);
 assert.throws(()=>f.policy.charge(entry,f.processor));
 assert.equal(f.policy.read().checks?.requests,2);
 f.policy.reply(entry,f.processor);
 f.policy.complete(entry,f.processor);
 f.reopen();
 assert.equal(f.policy.nextWork(f.processor),undefined);
 assert.equal(f.api.assistant.list().length,0);
});

import {processWork} from '../../src/server/pi/memory-work.ts';
test('N02/N03 无助手离页后按来源形成有界经验。原轮与后台均无伪造消息。撤回立刻限制',async t=>{
 const f=fixture(t);
 f.enable();
 const rec=f.record();
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  assert.deepEqual(v.tools.map(x=>x.name),['aurora_case_insight','aurora_derive_method']);
  v.before();v.after(200);
  const key=JSON.parse(v.input).changes[0].key;
  await v.tools[1]!.run({key,boundary:'仅限试点',method:'先核对差额承担期限',target:''});
  v.before();v.after(200);
 });
 f.reopen();
 const hit=f.policy.insights('差额','',[])[0]!;
 assert.equal(JSON.parse(hit.text).inference.boundary,'仅限试点');
 assert.equal(f.policy.nextWork(f.processor),undefined);
 assert.equal(f.api.assistant.list().length,0);
 f.withdraw(rec.id);
 assert.equal(f.policy.currentMemory(hit.key),false);
});
test('N09 在途失联不能自动重发，撤权后不得回写',async t=>{
 const f=fixture(t);f.enable();f.record();
 const work=f.policy.nextWork(f.processor)!;
 f.policy.charge(work,f.processor);
 f.reopen();
 assert.equal(f.policy.nextWork(f.processor),undefined);
 const separate=f.record('另一次独立决定');
 const next=f.policy.nextWork(f.processor)!;
 assert.equal(next.keys.length,1);
 assert.ok(next.keys[0]?.includes(separate.id));
 f.policy.charge(next,f.processor);
 assert.ok(f.policy.history().some(x=>x.operation===work.id&&x.state==='提交待核对'));
 f.policy.reply(work,f.processor);
 assert.equal(f.policy.read().continuity?.pending,next.id);
 assert.throws(()=>f.policy.reply(work,f.processor));
 f.policy.reply(next,f.processor);
 f.policy.complete(next,f.processor);
 assert.equal(f.policy.read().continuity?.requests,2);
 f.policy.save(f.policy.read().revision,{type:'revoke'},f.processor);
 assert.throws(()=>f.policy.complete(work,f.processor));
});
test('N07 不同决定合并处理，期间新增另办，无增量可以不留',async t=>{
 const f=fixture(t);f.enable();f.record();f.record('费用另行评估');
 const work=f.policy.nextWork(f.processor)!;
 assert.equal(work.keys.length,2);
 await processWork(f.host,f.w,work,async v=>{
  v.before();f.record('仅限第二季度');v.after(200);
 });
 assert.equal(f.policy.nextWork(f.processor)?.keys.length,1);
 assert.equal(f.policy.insights('费用','',[]).length,0);
});
import {taskHelp} from '../../src/server/pi/memory-work.ts';
test('N04 原任务显式关联立即可用，只有同名不显示，撤回不再提供',async t=>{
 const f=fixture(t);f.enable();const rec=f.record();
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  await v.tools[1]!.run({key:work.keys[0]!,method:'核对实际承担方',boundary:'仅限试点'});
 });
 for(const link of [false,true]){
  const task=f.api.createTask({...f.op(),caseId:f.a.id,name:'续约',
   initialBrief:{body:'确认本期条款',providedBy:'',references:link?[{kind:'decision',workspaceId:f.w,caseId:f.a.id,recordId:rec.id,version:1}]:[]}});
  const help=()=>taskHelp(f.host,f.w,task.id,task.revision);
  assert.equal(help()?.method,link?'核对实际承担方':undefined);
  if(link){f.withdraw(rec.id);assert.equal(help(),undefined);}
 }
 assert.equal(f.policy.read().continuity?.requests,3);
});
test('N09 停止后迟到回执仅核销已发请求，未派发部分恢复前重核',t=>{
 const f=fixture(t);f.enable();f.record();
 const work=f.policy.nextWork(f.processor)!;
 f.policy.charge(work,f.processor);
 f.policy.save(f.policy.read().revision,{type:'pause'},f.processor);
 f.policy.reply(work,f.processor);
 assert.throws(()=>f.policy.complete(work,f.processor));
 assert.equal(f.policy.nextWork(f.processor),undefined);
 f.policy.save(f.policy.read().revision,{type:'resume'},f.processor);
 assert.equal(f.policy.nextWork(f.processor)?.id,work.id);
 assert.equal(f.policy.read().continuity?.requests,3);
});
test('N10 在途撤回阻断后续提交，无告警授权不妨碍生效',async t=>{
 const f=fixture(t);f.enable();const rec=f.record();
 const work=f.policy.nextWork(f.processor)!;
 await assert.rejects(processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  await v.tools[1]!.run({key:work.keys[0]!,method:'核对承担方',boundary:'仅试点'});
  f.withdraw(rec.id);
 }));
 assert.equal(f.policy.insights('承担','',[]).length,0);
});
test('N04 真实 HTTP 与界面同用 task-help 的 object，不对保留字段放宽校验',async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const {userInfo}=await import('node:os');
 const dataDir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-x-http-')));
 const host=await startLocalHost({dataDir,port:0});
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const actorId='local:'+userInfo().uid,workspaceId=host.workspace.id;
 const call=(d:object)=>fetch(host.origin+'/api/assistant/task-help',{method:'POST',headers:{origin:host.origin,'content-type':'application/json','x-aurora-request':'1'},
 body:JSON.stringify({workspaceId,actorId,conversation:'',revision:1,...d})});
 assert.equal((await call({id:randomUUID()})).status,400);
 const r=await call({object:randomUUID()});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{});
});

import {createHash} from 'node:crypto';
test('Learn from authorized outcome directly, reach another Case via its actual material',async t=>{
 const f=fixture(t);f.enable();
 const {api,op,w}=f;
 const {contents}=f;
 const task=api.createTask({...op(),name:'结算',caseId:f.a.id,initialBrief:{body:'原要求',references:[],providedBy:''}});
 const bytes=Buffer.from('序'+'文'.repeat(2400)+'每季各店共享额度，核查各店本季已用');
 const c=(await contents.save({...op(),name:'正文.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
  title:'试营方案',kind:'final',summary:'试营',done:'原要求',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:c.id,required:true}],replaces:null});
 await api.acceptance.write({...op(),taskId:task.id,deliveryId:received.delivery.id,version:1,expectedRevision:received.item.revision,
  expectedCollaborationRevision:0,decision:'accepted',note:'仅采本季结果',completeTask:true,previousReviewId:null,correctionReason:null,
  stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,w,work,async v=>{v.before();v.after(200);
  assert.match(v.input,/原要求/);assert.match(v.input,/仅采本季结果/);
  const method={key:work.keys[0]!,method:'核查各店本季已用',boundary:'每季各店共享额度',quote:'每季各店共享额度'};
  await assert.rejects(v.tools[1]!.run(method));
  await v.tools[2]!.run({key:method.key});
  await v.tools[1]!.run(method);});
 assert.equal(f.policy.insights('共享额度','',[]).length,1);
 const other=api.createCase({...op(),name:'新季度续约'});
 const reference=api.knowledge.sources.directory(w,{kind:'delivery'}).items[0]!.reference;
 assert.equal(reference.kind,'delivery');
 const copy=await api.createTaskWithMaterials({...op(),name:'续约',caseId:other.id,initialBrief:{body:'核对分摊协议',providedBy:'',references:[],materials:[{reference,range:{kind:'full'}}]}});
 assert.equal(taskHelp(f.host,w,copy.id,copy.revision)?.method,'核查各店本季已用');
 const read=await api.materials.read(w,reference,{kind:'full'});
 const start=read.snapshot.body!.indexOf('每季各店');
 assert.ok(start>=0);
 const decision=await api.caseRecords.writeWithMaterials({...op(),caseId:f.a.id,expectedRevision:api.get('case',w,f.a.id).revision,
  action:'create',kind:'decision',content:'本次只采用交付中关于额度的部分',person:'本人',detail:'仅用于比较',factAt:'2026-12-01T00:00:00Z',
  materials:[{reference,range:{kind:'excerpt',start,end:start+8}}]});
 const selection=f.policy.nextWork(f.processor)!;
 let sent=false;
 await processWork(f.host,w,selection,async v=>{
  assert.match(v.input,/每季各店共享额度/);
  assert.doesNotMatch(JSON.stringify(JSON.parse(v.input).changes),/文文|核查各店/);
  assert.match(v.input,/仅用于比较/);
  v.before();v.after(200);sent=true;
  const record=(quote:string)=>v.tools[0]!.run({key:selection.keys[0]!,kind:'observation',quote});
  await record('仅用于比较');
  await assert.rejects(record('每季各店共享额度'));
  await v.tools[1]!.run({key:selection.keys[0]!,method:'核适用范围',boundary:'仅限本次比较'});
 });
 assert.ok(sent);
 assert.ok(f.policy.currentMemory(selection.keys[0]!));
 assert.ok(!f.policy.currentMemory(selection.keys[0]!,[work.keys[0]!]));
 f.withdraw(decision.records[0]!.id);
 assert.equal(f.policy.insights('核适用范围','',[]).length,0);
 assert.ok(f.policy.currentMemory(work.keys[0]!));
});
test('multi-origin withdrawal', async t=>{
 const f=fixture(t);f.enable();const a=f.record('协议：加盟门店共用季度额度。'),b=f.record('协议：额度为五万。');
 const work=f.policy.nextWork(f.processor)!;
 const main=work.keys.find(k=>k.includes(a.id))!;
 await processWork(f.host,f.w,work,async v=>{
  assert.equal(JSON.parse(v.input).changes.length,2);

  v.before();v.after(200);
  await v.tools[1]!.run({key:main,method:'按共用的五万上限核查各店本季已用',boundary:'仅限加盟门店'});
 });
 const task=f.api.createTask({...f.op(),caseId:f.a.id,name:'续约',initialBrief:{body:'核对季度额度',providedBy:'',references:[a,b].map(rec=>({kind:'decision',workspaceId:f.w,caseId:f.a.id,recordId:rec.id,version:1}))}});
 const check=()=>taskHelp(f.host,f.w,task.id,task.revision);
 assert.ok(check()?.method.includes('五万'));
 f.withdraw(b.id);

 assert.ok(!check()?.method.includes('五万'));
});
test('N06 同一依据有新证据时按明确关系接续，停止任一必要依据不再使用，其他任务不串用',async t=>{
 const f=fixture(t);f.enable();
 const rec=f.record('各店本月共用上限'),other=f.record('会议周三');
 async function learn(method:string,bases:string){
  const work=f.policy.nextWork(f.processor)!;
  await processWork(f.host,f.w,work,async v=>{
   v.before();v.after(200);
   await v.tools[1]!.run({key:JSON.parse(v.input).changes[0].key,method,boundary:'本月',bases});
  });
 }
 await learn('按当月合计占用核算','');
 f.withdraw(other.id);
 const base=f.policy.insights('合计','',[])[0]!;
 const delta=f.record('已核对当月全部明细，剩余一万');
 await learn('当月可用余额一万',base.key);
 const make=(caseId:string)=>f.api.createTask({...f.op(),caseId,name:'月内采购',initialBrief:{body:'安排支出',providedBy:'',
  references:[{kind:'decision',workspaceId:f.w,caseId:f.a.id,recordId:rec.id,version:1}]}});
 const current=make(f.a.id);
 const changed=f.api.createTask({...f.op(),caseId:f.a.id,name:'新方案',initialBrief:{body:'新约取消封顶。',providedBy:'',
  references:[{kind:'decision',workspaceId:f.w,caseId:f.a.id,recordId:rec.id,version:1}]}});
 // Inspection is by exact reference. Date and contract changes are interpreted by the Agent on request.
 assert.equal(taskHelp(f.host,f.w,changed.id,changed.revision)?.method,'当月可用余额一万');
 const help=()=>taskHelp(f.host,f.w,current.id,current.revision);
 assert.equal(help()?.method,'当月可用余额一万');
 f.withdraw(delta.id);
 assert.equal(help()?.method,'按当月合计占用核算');
 f.withdraw(rec.id);
 assert.equal(help(),undefined);
});
test('N02/N04/N10 跨案共享同一协议，未验只作线索，撤回立即阻断',async t=>{
 const f=fixture(t);const agreement=f.record('各店每季合用同一额度');
 f.enable();
 const reference={kind:'case_record' as const,workspaceId:f.w,caseId:f.a.id,recordId:agreement.id,version:1};
 const materials=[{reference,range:{kind:'full' as const}}];
 const {api,op,w}=f;
 const {contents}=f;
 const task=await api.createTaskWithMaterials({...op(),name:'结算',caseId:f.a.id,initialBrief:{body:'原要求',materials,references:[],providedBy:''}});
 const bytes=Buffer.from('序'+'文'.repeat(2400)+'每季各店共享额度，核查各店本季已用');
 const c=(await contents.save({...op(),name:'正文.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
  title:'试营方案',kind:'final',summary:'试营',done:'原要求',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:c.id,required:true}],replaces:null});
 const pending=f.policy.nextWork(f.processor)!;
 assert.ok(pending);
 await processWork(f.host,w,pending,async v=>{
  assert.match(v.input,/未验收/);
  v.before();v.after(200);
  const key=pending.keys[0]!;
  await assert.rejects(v.tools[0]!.run({key,kind:'observation',quote:'文'}));
  await v.tools[0]!.run({key,kind:'observation',quote:'序文'});
 });
 assert.equal(f.policy.insights('结算','',[]).length,0);
 await api.acceptance.write({...op(),taskId:task.id,deliveryId:received.delivery.id,version:1,expectedRevision:received.item.revision,
  expectedCollaborationRevision:0,decision:'accepted',note:'',completeTask:true,previousReviewId:null,correctionReason:null,
  stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,w,work,async v=>{v.before();v.after(200);
  const method={key:work.keys[0]!,method:'核查各店本季已用',boundary:'每季各店共享额度',quote:'每季各店共享额度'};
  await assert.rejects(v.tools[1]!.run(method));
  await v.tools[2]!.run({key:method.key});
  assert.match(v.input,/各店每季合用同一额度/);await v.tools[1]!.run(method);});
 assert.ok(f.policy.insights('共享额度','',[]).length);
 const other=api.createCase({...op(),name:'新季度续约'});
 const copy=await api.createTaskWithMaterials({...op(),name:'续约',caseId:other.id,initialBrief:{body:'核对分摊协议',providedBy:'',references:[],materials:[{reference,range:{kind:'full'}}]}});
 assert.equal(taskHelp(f.host,w,copy.id,copy.revision)?.method,'核查各店本季已用');
 await api.briefs.saveMaterialDraft({...op(),id:copy.id,baseVersion:1,baseTaskRevision:copy.revision,expectedDraftRevision:0,
  body:'核对分摊协议',references:[],materials,reason:'',providedBy:''});
 assert.ok(taskHelp(f.host,w,copy.id,copy.revision),'inspection after opening an unchanged draft');
 const c1=randomUUID(),thread1=api.assistant.create(c1,{kind:'task',part:'writing',object:copy.id,version:1});
 const turn1=api.assistant.edit(c1,thread1.revision,{input:'帮我看看这次方案',scope:thread1.scope});
 const first=await collectSources(f.host,w,turn1);
 assert.ok(first.background.some(x=>x.text.includes('核查各店本季已用')));
 assert.ok(first.background.some(x=>x.text.includes('各店每季合用同一额度')&&first.use(x)?.includes('引用')));
 const unrelated=api.createTask({...op(),name:'续约',caseId:other.id,initialBrief:{body:'核对分摊协议',providedBy:'',references:[]}});
 assert.equal(taskHelp(f.host,w,unrelated.id,unrelated.revision),undefined);
 const base=taskHelp(f.host,w,copy.id,copy.revision)!.key;
 const revise=async(content:string)=>{
  api.caseRecords.write({...op(),caseId:other.id,expectedRevision:api.get('case',w,other.id).revision,
   action:'create',kind:'feedback',content,detail:'共享额度',factAt:'2026-12-02T00:00:00Z'});
  const work=f.policy.nextWork(f.processor)!;
  await processWork(f.host,w,work,async v=>{
   v.before();v.after(200);
   const prior=taskHelp(f.host,w,copy.id,copy.revision)!.key;
   await v.tools[1]!.run({key:work.keys[0]!,method:content,boundary:'本期',bases:prior});
  });
  assert.equal(taskHelp(f.host,w,copy.id,copy.revision)?.method,content);
 };
 await revise('共享额度扣除已知门店占用后至多三万');
 await revise('共享额度合计已用四万，余一万');
 const third=api.createCase({...op(),name:'另一区'});
 const next=await api.createTaskWithMaterials({...op(),caseId:third.id,name:'续约',initialBrief:{body:'额度',providedBy:'',references:[],materials}});
 assert.equal(taskHelp(f.host,w,next.id,next.revision)?.key,base);
 const latest=taskHelp(f.host,w,copy.id,copy.revision)!.key;
 f.policy.save(f.policy.read().revision,{type:'memory',action:'stop',key:latest,qualification:''},f.processor);
 const fallback=taskHelp(f.host,w,copy.id,copy.revision);
 assert.ok(!fallback?.method.includes('三万'));
 assert.equal(taskHelp(f.host,w,next.id,next.revision)?.key,base);
 f.withdraw(agreement.id);
 assert.equal(taskHelp(f.host,w,copy.id,copy.revision),undefined);
});
test('N02 长反馈可按段补读，未读尾部不得当作依据，普通目录长度上限不变',async t=>{
 const f=fixture(t);f.enable();
 const quote='现场按箱核重';
 f.record('甲'.repeat(3200)+quote);
 const work=f.policy.nextWork(f.processor)!;
 const key=work.keys[0]!;
 assert.equal(f.policy.recalled(key,[]),undefined);
 let called=false;
 await processWork(f.host,f.w,work,async v=>{
  called=true;
  assert.ok(!v.input.includes(quote));
  v.before();v.after(200);
  const save=()=>v.tools[0]!.run({kind:'observation',key,quote});
  await assert.rejects(save());
  const part=await v.tools.find(x=>x.name==='aurora_search_sources')!.run({key});
  assert.ok(String(part).includes(quote));
  await save();
 });
 assert.ok(called);
 assert.ok(f.policy.insights('核重','',[]).length);
});

for(const allow of [false,true]){
 test('N10 同正文换交付，验收前后遵守删除后再学选择 '+allow,async t=>{
  const f=fixture(t);f.enable(12);
  const {api,w,op,contents}=f;
  const receive=async(body:string)=>{
   const task=api.createTask({...op(),name:'复核',caseId:f.a.id,initialBrief:{body:'核实',references:[],providedBy:''}});
   const b=Buffer.from(body);
   const file=await contents.save({...op(),name:'复核.md',sizeBytes:b.length,mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
    sha256:createHash('sha256').update(b).digest('hex')},b);
   const r=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
    title:'交回',kind:'final',summary:'复核',done:'核实',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
    basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:file.content.id,required:true}],replaces:null});
   return ()=>api.acceptance.write({...op(),taskId:task.id,deliveryId:r.delivery.id,version:1,expectedRevision:r.item.revision,
    expectedCollaborationRevision:0,decision:'accepted',note:'',completeTask:true,previousReviewId:null,correctionReason:null,
    stateEffect:'keep',supplementAndSend:false,opinions:[]});
  };
  const handle=async()=>{
   let sent=false;
   const work=f.policy.nextWork(f.processor)!;
   await processWork(f.host,w,work,async v=>{
    sent=true;v.before();v.after(200);
    await v.tools[0]!.run({key:work.keys[0]!,kind:'observation',quote:'额度'});
   });
   return sent;
  };
  const body='已核本期额度';
  await (await receive(body))();
  assert.ok(await handle());
  const read=()=>f.policy.insights('额度','',[]);
  api.memory.control(w,randomUUID(),{action:'delete',id:read()[0]!.key.split(':')[2]!,expected:1,...(allow?{relearn:'allow' as const}:{})});
  const accept=await receive(body);
  assert.equal(await handle(),allow);
  assert.equal(read().length,0);
  await accept();
  assert.equal(await handle(),allow);
  assert.equal(read().length,allow?1:0);
  await (await receive('新一期独立额度'))();
  assert.ok(await handle());
 });
}

import {memoryWorker} from '../../src/server/pi/memory-work.ts';
test('N03 前台释放后首轮因依据撤回失效，同期已到的下一业务变化无需用户再次唤醒',async t=>{
 const f=fixture(t);f.enable();
 const old=f.record('首案旧约');
 let count=0;
 type Guard={verify():void;before():void;after(n:number):void};
 const sessions={
  bind(_id:unknown,_resume:boolean,guard:Guard){return guard},
  port:{async start(g:Guard){
   count++;
   g.before();
   if(count===1){
    f.withdraw(old.id);
    f.record('新签协议');
    worker.wake();
   }
   g.after(200);
   g.verify();
  }}
 };
 const worker=memoryWorker(f.host,f.w,sessions as unknown as Parameters<typeof memoryWorker>[2]);
 t.after(()=>worker.close());
 await worker.prioritize(async()=>{});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(count,2);
 assert.equal(f.policy.nextWork(f.processor),undefined);
 assert.equal(f.policy.read().continuity?.requests,2);
});
test('N10 原位帮助变更流只发失效信号，撤权时不必换页或让用户刷新',async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const {userInfo}=await import('node:os');
 const dataDir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-signal-')));
 const store=openWorkspaceStore(dataDir),actorId='local:'+userInfo().uid;
 const w=store.workspace.id,api=store.forActor({kind:'local',id:actorId,name:userInfo().username});
 const policy=api.assistant.policy;
 policy.save(0,{type:'continuity',workspace:true,assist:true,requests:0,modelRevision:1},digest('isolated'));
 store.close();
 const host=await startLocalHost({dataDir,port:0});
 const controller=new AbortController();
 t.after(async()=>{controller.abort();await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const post=(path:string,d:object={})=>fetch(host.origin+'/api/assistant/'+path,{method:'POST',
  headers:{origin:host.origin,'content-type':'application/json','x-aurora-request':'1'},signal:controller.signal,
  body:JSON.stringify({workspaceId:w,actorId,conversation:'',...d})});
 assert.equal((await post('task-watch',{actorId:'other'})).status,403);
 const response=await post('task-watch');
 assert.equal(response.status,200);
 const reader=response.body!.getReader();
 const signal=async()=>new TextDecoder().decode((await reader.read()).value);
 assert.equal(await signal(),'1\n');
 const r=await post('policy-save',{revision:1,change:{type:'revoke'}});
 assert.equal(r.status,200);
 assert.equal(await signal(),'1\n');
 await reader.cancel();
 assert.equal((await post('task-watch')).status,204);
});
test('N09 单改核对用途不能用过期页面余额重新充值',t=>{
 const f=fixture(t);f.enable(3);f.record();
 const work=f.policy.nextWork(f.processor)!;
 f.policy.charge(work,f.processor);f.policy.reply(work,f.processor);
 f.policy.complete(work,f.processor);
 f.policy.save(f.policy.read().revision,{type:'continuity',requests:3,keepBudget:true,assist:true,workspace:true,review:true,modelRevision:1},f.processor);
 assert.equal(f.policy.read().continuity?.requests,2);
 assert.equal(f.policy.nextWork(f.processor),undefined);
});

test('N04.03 / N09.03 同一交接前起点，只隔离方法，原件和处理许可不变，零调用',async t=>{
 const f=fixture(t);f.enable();
 const agreement=f.record('同一协议，本季各店共用额度');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  await v.tools[1]!.run({key:work.keys[0]!,method:'签前核清各店本季已用',boundary:'共用额度'});
 });
 const method=f.policy.insights('签前','',[])[0]!.key;
 f.policy.save(f.policy.read().revision,{type:'continuity',workspace:true,requests:0,assist:true,modelRevision:1},f.processor);
 const original=f.policy.recalled(work.keys[0]!,[]);
 assert.ok(original);
 const rights=f.policy.read();
 const proposal={...f.op(),name:'下季续约',caseId:f.a.id,initialBrief:{body:'全年对半',providedBy:'',
  references:[{kind:'decision' as const,workspaceId:f.w,caseId:f.a.id,recordId:agreement.id,version:1}]}};
 const control=f.clone();
 const compare=(side:ReturnType<typeof f.clone>)=>{
  assert.deepEqual(side.policy.read(),rights);
  assert.deepEqual(side.policy.recalled(work.keys[0]!,[]),original);
  const task=side.api.createTask(proposal);
  assert.equal(side.policy.nextWork(f.processor),undefined);
  assert.equal(side.api.assistant.list().length,0);
  return taskHelp(side.host,f.w,task.id,task.revision)?.method;
 };
 const [,,id]=method.split(':');
 control.api.memory.control(f.w,randomUUID(),{action:'stop',id:id!,expected:1});
 assert.equal(compare(control),undefined);
 assert.equal(compare(f),'签前核清各店本季已用');
 assert.equal(f.policy.read().continuity?.requests,0);
});

import {collectSources} from '../../src/server/assistant-sources.ts';
test('Y1/03,06 first business request carries exact draft and a method linked through the selected decision',async t=>{
 const f=fixture(t);f.enable();
 const r=f.record('区域协议第七条');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  await v.tools[1]!.run({key:work.keys[0]!,method:'复查缓冲期限',boundary:'仅适用首期'});
 });
 const task=f.api.createTask({...f.op(),name:'续办',caseId:f.a.id,initialBrief:{body:'日期改为周三',providedBy:'',
  references:[{kind:'decision',workspaceId:f.w,caseId:f.a.id,recordId:r.id,version:1}]}});
 assert.equal(f.api.assistant.list().length,0);
 const c=randomUUID(),first=f.api.assistant.create(c,{kind:'task',object:task.id,version:1,part:'writing'});
 const thread=f.api.assistant.edit(c,1,{input:'帮我看看这份方案',scope:first.scope});
 const read=()=>collectSources(f.host,f.w,thread);
 const ctx=await read();
 assert.ok(ctx.background.some(x=>x.text.includes('日期改为周三')));
 assert.ok(ctx.background.some(x=>x.text.includes('复查缓冲期限')));
 const draftIndex=ctx.background.findIndex(x=>x.key.startsWith('brief:'));
 assert.ok(draftIndex>=0);
 assert.match(ctx.background[draftIndex+1]!.text,/复查缓冲期限/);
 assert.equal(ctx.background.filter(x=>x.text.includes('复查缓冲期限')).length,1);
 const method=f.policy.insights('缓冲','',[])[0]!.key;
 f.api.memory.control(f.w,randomUUID(),{action:'stop',id:method.split(':')[2]!,expected:1});
 assert.ok(!(await read()).background.some(x=>x.text.includes('复查缓冲期限')));
});
test('Y1/05 actual non-chat reference changes, unrelated title match stays unaffected',async t=>{
 const f=fixture(t);f.enable();
 const r=f.record('区域协议');
 const w=f.w;
 const create=(linked:boolean)=>f.api.createTask({...f.op(),name:'区域协议',caseId:f.a.id,initialBrief:{body:'续办',providedBy:'',
  references:linked?[{kind:'decision',workspaceId:w,caseId:f.a.id,recordId:r.id,version:1}]:[]}});
 const used=create(true);create(false);
 assert.equal(f.policy.changes().length,0);
 f.withdraw(r.id);
 assert.deepEqual(f.policy.changes().map(x=>x.id),[used.id]);
 assert.equal(f.policy.changes(['task:'+used.id]).length,0);
 assert.equal(f.api.assistant.list().length,0);
 for(const value of [true,false]){
  if(!value)f.policy.save(f.policy.read().revision,{type:'discovery',value},f.processor);
  for(const part of [undefined,'brief','writing'] as const){
   const first=f.api.assistant.create(randomUUID(),{kind:'task',object:used.id,version:1,...(part?{part}:{})});
   const ctx=await collectSources(f.host,w,first);
   assert.ok(!ctx.eligible.some(x=>x.key==='record:'+r.id+':1'||x.key==='brief:'+used.id+':1'),String(part)+' '+value);
  }
 }
});

test('Y2 only the selected fragment accompanies the outcome, not unselected text or other tasks',async t=>{
 const f=fixture(t),{api,w,op,contents}=f;
 const doc=f.record('前段隐藏中段使用尾段隐藏');
 const reference={kind:'case_record' as const,workspaceId:w,caseId:f.a.id,recordId:doc.id,version:1};
 const preview=await api.materials.read(w,reference,{kind:'full'});
 const start=[...preview.snapshot.body!.split('中段使用')[0]!].length;
 const materials=[{reference,range:{kind:'excerpt' as const,start,end:start+4}}];
 f.enable();
 const task=await api.createTaskWithMaterials({...op(),name:'结算',caseId:f.a.id,initialBrief:{body:'原要求',materials,references:[{kind:'input',workspaceId:w,id:randomUUID(),title:'补充要求',note:'核实季末余额',url:''}],providedBy:''}});
 const bytes=Buffer.from('序'+'文'.repeat(2400)+'每季各店共享额度，核查各店本季已用');
 const c=(await contents.save({...op(),name:'正文.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
  title:'试营方案',kind:'final',summary:'试营',done:'原要求',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:c.id,required:true}],replaces:null});

 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,w,work,async v=>{
  assert.match(v.input,/中段使用/);assert.match(v.input,/核实季末余额/);
  assert.doesNotMatch(v.input,/前段隐藏|尾段隐藏/);
  v.before();v.after(200);
 });
 assert.equal(f.policy.read().continuity?.requests,3);
 f.withdraw(doc.id);
 assert.equal(f.policy.outcomeRight(work.keys[0]!,[],true),undefined);
});
for(const allow of [true,false])test('Y3 delete by exact version while retaining original, relearn '+allow,async t=>{
 const f=fixture(t);f.enable();const rec=f.record('交接前核时效');
 const p=f.policy,work=p.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);await v.tools[1]!.run({key:work.keys[0]!,method:'查明交接期限',boundary:'首次交接'});
 });
 const key=p.ownerMemories()[0]!.key;
 const change={type:'memory' as const,action:'delete' as const,key,qualification:'',relearn:allow?'allow' as const:'block' as const};
 assert.throws(()=>p.save(p.read().revision,{...change,key:key+'1'},''));
 p.save(p.read().revision,change,'');
 assert.equal(p.ownerMemories(true).length,0);
 assert.equal(f.api.caseRecords.view(f.w,f.a.id).records[0]?.id,rec.id);
 assert.throws(()=>p.save(p.read().revision,change,''));
});

test('Z2 N02.06 N07.04 explicit page selection authorizes neither the whole pending delivery nor other purposes',async t=>{
 const f=fixture(t);f.enable();
 const {api,op,w}=f;
 const {contents}=f;
 const task=api.createTask({...op(),name:'结算',caseId:f.a.id,initialBrief:{body:'原要求',references:[],providedBy:''}});
 const bytes=Buffer.from('序'+'文'.repeat(2400)+'每季各店共享额度，核查各店本季已用');
 const c=(await contents.save({...op(),name:'正文.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
  title:'试营方案',kind:'final',summary:'试营',done:'原要求',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:c.id,required:true}],replaces:null});

 const reference=api.knowledge.sources.directory(w,{kind:'delivery'}).items[0]!.reference;
 const base=()=>({...op(),caseId:f.a.id,expectedRevision:api.get('case',w,f.a.id).revision,kind:'decision' as const,person:'本人',factAt:'2026-12-01T00:00:00Z'});
 assert.equal(reference.kind,'delivery');
 const selected=await api.caseRecords.writeWithMaterials({...base(),action:'create',content:'只采用比较页',detail:'本次比较',
  materials:[{reference,range:{kind:'excerpt',start:2401,end:2409}}]});
 const work=f.policy.nextWork(f.processor)!;
 const key=work.keys[0]!;
 assert.ok(f.policy.currentMemory(key));
 const outcome='memory:outcome:delivery:'+task.id+':'+received.delivery.id+':1';
 assert.equal(f.policy.currentMemory(outcome),false);
 assert.equal(f.policy.currentMemory(key,[outcome]),false);
 let called=false;
 await processWork(f.host,w,work,async v=>{
  assert.match(v.input,/每季各店共享额度/);assert.doesNotMatch(v.input,/文文|核查各店/);
  called=true;v.before();v.after(200);
 });
 assert.ok(called);
 const other=f.record('总量仍用原决定');
 api.caseRecords.write({...base(),action:'replace',content:'改用下一期，未收正文',detail:'仅本次比较',reason:'重新选择',recordId:selected.records[0]!.id,expectedVersion:1});
 assert.equal(f.policy.currentMemory(key),false);
 assert.ok(f.policy.currentMemory(['memory',f.a.id,other.id,1].join(':')));
});

import {taskHelps} from '../../src/server/pi/memory-work.ts';
for(const correct of [false,true,'cancel'] as const)test('Z4 N10.04 one scoped omission survives reload, is bound to one send and not its successor; correct='+correct,async t=>{
 const f=fixture(t);f.enable();
 const r=f.record('协议依据');
 const task=f.api.createTask({...f.op(),name:'续办',caseId:f.a.id,initialBrief:{body:'适用新日期',providedBy:'',
  references:[{kind:'decision',workspaceId:f.w,caseId:f.a.id,recordId:r.id,version:1}]}});
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  for(const method of ['甲方承担差额','比较返工成本'])await v.tools[1]!.run({key:work.keys[0]!,method,boundary:'仅首期'});
 });
 const list=()=>taskHelps(f.host,f.w,task.id,task.revision)!;
 assert.equal(list().length,2);
 let [a,b]=list();
 const omit=(value:boolean)=>f.policy.save(f.policy.read().revision,{type:'omitOnce',task:task.id,version:task.revision,key:a!.key,omit:value},f.processor);
 omit(true);omit(false);assert.equal(list().some(x=>x.omitted),false);
 const epoch=f.policy.read().epoch;omit(true);f.reopen();assert.equal(f.policy.read().epoch,epoch);
 if(correct){
  const old=a!;
  f.policy.save(f.policy.read().revision,{type:'memory',key:old.key,action:'correct',qualification:'仅本季度首单'},f.processor);
  f.reopen();
  a=list().find(x=>x.method===old.method);
  assert.ok(a?.omitted);assert.notEqual(a.key,old.key);
  assert.equal(list().filter(x=>x.omitted).length,1);
  if(correct==='cancel'){
   omit(false);assert.equal(list().some(x=>x.omitted),false);
   assert.deepEqual(f.policy.omissions(task.id),[]);
   return;
  }
 }
 const c=randomUUID(),first=f.api.assistant.create(c,{kind:'task',object:task.id,version:1,part:'writing'});
 const thread=f.api.assistant.edit(c,1,{input:'帮我看看',scope:first.scope});
 const read=()=>collectSources(f.host,f.w,thread);
 const ctx=await read();
 assert.ok(!ctx.eligible.some(x=>x.key===a!.key));
 assert.ok(ctx.eligible.some(x=>x.key===b!.key));
 assert.equal(list().filter(x=>x.omitted).length,1);
 const operation=randomUUID();
 f.api.assistant.begin(c,thread.revision,operation,f.api.modelSettings.read()!,ctx.digest,{},{
  restart:true,privateTurn:false,omitted:ctx.omitted!});
 assert.ok(!ctx.eligible.some(x=>x.key===a!.key));
 const replay=await collectSources(f.host,f.w,thread,f.api.assistant.omissions(c).get(operation));
 replay.verifyAccess();assert.equal(replay.digest,ctx.digest);
 assert.ok(!replay.eligible.some(x=>x.key===a!.key));
 assert.ok((await read()).eligible.some(x=>x.key===a!.key));
 assert.equal(list().filter(x=>x.omitted).length,0);
});
for(const state of ['known','later','resolved'] as const)test('Z4 N11.03-05/07 opt-in risk, shared receipt '+state,async t=>{
 const f=fixture(t),{api,w}=f;
 f.policy.save(0,{type:'continuity',risk:true,requests:6,workspace:true,assist:false,modelRevision:1},f.processor);
 const r=f.record('旧款项数值');
 const task=api.createTask({...f.op(),name:'签约',dueDate:new Date().toLocaleDateString('sv-SE'),caseId:f.a.id,
  initialBrief:{body:'按决定办理',providedBy:'',references:[{kind:'decision',workspaceId:w,caseId:f.a.id,recordId:r.id,version:1}]}});
 const first=f.policy.nextWork(f.processor)!;f.policy.complete(first,f.processor);
 api.caseRecords.write({...f.op(),caseId:f.a.id,expectedRevision:api.get('case',w,f.a.id).revision,action:'withdraw',recordId:r.id,expectedVersion:1,reason:'明日签约将造成重大超付'});
 const work=f.policy.nextWork(f.processor)!;
 const hub=()=>f.api.workspaceHub(w).attention.filter(x=>x.source.kind==='memory_change');
 assert.deepEqual(hub(),[]);
 assert.equal(f.policy.currentMemory(first.keys[0]!),false);
 await processWork(f.host,w,work,async v=>{
  assert.doesNotMatch(v.input,/旧款项数值/);
  const stamp=JSON.parse(v.input).risks[0].stamp;
  v.before();v.after(200);
  await assert.rejects(v.tools[0]!.run({stamp,evidence:'臆测损失'}));
  await v.tools[0]!.run({stamp,evidence:'明日签约将造成重大超付'});
 });
 assert.equal(hub().length,1);
 const stamp=f.policy.alerts(task.id)[0]!.stamp;
 assert.equal(hub()[0]!.id,'memory-change:'+stamp);
 f.reopen();
 assert.equal(hub()[0]!.id,'memory-change:'+stamp);
 f.policy.save(f.policy.read().revision,{type:'riskResponse',task:task.id,stamp,state},f.processor);
 f.reopen();
 assert.deepEqual(hub(),[]);
 assert.equal(f.policy.alerts(task.id).length,0);
 assert.ok(f.policy.history().some(x=>x.passages.some(y=>y.includes(state))));
 assert.equal(f.policy.nextWork(f.processor),undefined);
});
test('Z4 resolving one reference does not suppress an independent second loss in the same task',async t=>{
 const f=fixture(t);
 const refs=[f.record('甲方协议'),f.record('乙方协议')];
 f.policy.save(0,{type:'continuity',risk:true,requests:6,workspace:true,assist:false,modelRevision:1},f.processor);
 const task=f.api.createTask({...f.op(),name:'两笔付款',dueDate:new Date().toLocaleDateString('sv-SE'),caseId:f.a.id,
  initialBrief:{body:'按协议分账',providedBy:'',references:refs.map(r=>({kind:'decision' as const,workspaceId:f.w,caseId:f.a.id,recordId:r.id,version:1}))}});
 for(const r of refs){
  const evidence=r.content+'临近付款将有重大损失';
  f.api.caseRecords.write({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,
   action:'withdraw',recordId:r.id,expectedVersion:1,reason:evidence});
  const work=f.policy.nextWork(f.processor)!;
  await processWork(f.host,f.w,work,async v=>{
   const stamp=JSON.parse(v.input).risks[0].stamp;
   v.before();v.after(200);await v.tools[0]!.run({stamp,evidence});
  });
  const [alert]=f.policy.alerts(task.id);
  assert.equal(alert?.evidence,evidence);
  f.policy.save(f.policy.read().revision,{type:'riskResponse',task:task.id,stamp:alert!.stamp,state:'resolved'},f.processor);
  assert.deepEqual(f.policy.alerts(task.id),[]);
 }
});

test('Z2 signed decision consumes only the selected late material receipt without second upload',async t=>{
 const f=fixture(t);f.enable();
 const {api,op,w}=f;
 const {contents}=f;
 const task=api.createTask({...op(),name:'结算',caseId:f.a.id,initialBrief:{body:'原要求',references:[],providedBy:''}});
 const bytes=Buffer.from('序'+'文'.repeat(2400)+'每季各店共享额度，核查各店本季已用');
 const c=(await contents.save({...op(),name:'正文.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const total=Buffer.from('早期汇总，不得作为比较页');
 const original=(await contents.save({...op(),name:'汇总.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:total.length,sha256:createHash('sha256').update(total).digest('hex')},total)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
  title:'试营方案',kind:'final',summary:'试营',done:'原要求',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:original.id,required:true},{kind:'missing',name:'比较页.md',required:true,expected:{sha256:createHash('sha256').update(bytes).digest('hex'),sizeBytes:bytes.length}}],replaces:null});

 assert.equal(api.knowledge.sources.directory(w,{kind:'delivery'}).items.length,1);
 const input={...op(),taskId:task.id,expectedRevision:received.item.revision,deliveryId:received.delivery.id,version:1,
  materialId:received.delivery.materials[1]!.id,contentId:c.id,reason:'交回本次比较页'};
 await api.deliveries.repair(input);
 await api.deliveries.repair(input);
 const reference=api.knowledge.sources.directory(w,{kind:'delivery'}).items.find(x=>x.reference.kind==='delivery'&&x.reference.materialId===input.materialId)!.reference;
 const base=()=>({...op(),caseId:f.a.id,expectedRevision:api.get('case',w,f.a.id).revision,kind:'decision' as const,person:'本人',factAt:'2026-12-01T00:00:00Z'});
 assert.equal(reference.kind,'delivery');assert.ok(reference.receiptId);
 await api.caseRecords.writeWithMaterials({...base(),action:'create',content:'只采用比较页',detail:'本次比较',
  materials:[{reference,range:{kind:'excerpt',start:2401,end:2409}}]});
 const work=f.policy.nextWork(f.processor)!;
 const key=work.keys[0]!;
 assert.ok(f.policy.currentMemory(key));
 const outcome='memory:outcome:delivery:'+task.id+':'+received.delivery.id+':1';
 assert.equal(f.policy.currentMemory(outcome),false);
 assert.equal(f.policy.currentMemory(key,[outcome]),false);
 let called=false;
 await processWork(f.host,w,work,async v=>{
  assert.match(v.input,/每季各店共享额度/);assert.doesNotMatch(v.input,/文文|核查各店|早期汇总/);
  called=true;v.before();v.after(200);
 });
 assert.ok(called);
});

for(const late of ['inStore','late','replaced'] as const)test('Z2 named task file requires no second selection, '+late,async t=>{
 const f=fixture(t);f.enable();
 const {api,op,w}=f;
 const {contents}=f;
 const task=api.createTask({...op(),name:'结算',caseId:f.a.id,initialBrief:{body:'原要求',references:[],providedBy:''}});
 const bytes=Buffer.from('序'+'文'.repeat(2400)+'每季各店共享额度，核查各店本季已用');
 const c=(await contents.save({...op(),name:'V3比较页.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const total=Buffer.from('早期汇总，不得作为比较页');
 const original=(await contents.save({...op(),name:'汇总.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:total.length,sha256:createHash('sha256').update(total).digest('hex')},total)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
  title:'试营方案',kind:'final',summary:'试营',done:'原要求',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:original.id,required:true},{kind:'missing',name:'V3比较页.md',required:true,expected:{sha256:createHash('sha256').update(bytes).digest('hex'),sizeBytes:bytes.length}}],replaces:null});

 assert.equal(api.knowledge.sources.directory(w,{kind:'delivery'}).items.length,1);
 const input={...op(),taskId:task.id,expectedRevision:received.item.revision,deliveryId:received.delivery.id,version:1,
  materialId:received.delivery.materials[1]!.id,contentId:c.id,reason:'交回本次比较页'};

 if(late==='inStore')await api.deliveries.repair(input);
 if(late==='inStore'){
  for(const content of ['只采用结算任务的试营方案 新V3比较页.md','结算任务改用 V4比较页.md，不再使用 V3比较页.md。']){
   const unrelated=f.record(content);
   assert.equal(f.policy.named(['memory',f.a.id,unrelated.id,1].join(':')),undefined);
   f.policy.complete(f.policy.nextWork(f.processor)!,f.processor);
  }
 }
 const record=f.record('只采用结算任务的试营方案 V3比较页.md，作为本次比较依据。');
 const key=['memory',f.a.id,record.id,1].join(':');
 if(late!=='inStore'){
  const initial=f.policy.nextWork(f.processor)!;
  assert.equal(f.policy.named(key),undefined);
  f.policy.complete(initial,f.processor);
  if(late==='replaced'){
   api.caseRecords.write({...op(),caseId:f.a.id,expectedRevision:api.get('case',w,f.a.id).revision,action:'replace',
    kind:'decision',recordId:record.id,expectedVersion:1,content:'改用结算任务的试营方案 V4比较页.md',person:'本人',detail:'本次比较',factAt:'2026-12-02T00:00:00Z',reason:'改选'});
   f.policy.complete(f.policy.nextWork(f.processor)!,f.processor);
  }
  await api.deliveries.repair(input);
 }
 f.reopen();
 const work=f.policy.nextWork(f.processor);
 if(late==='replaced'){
  assert.ok(!work?.keys.includes(key));assert.equal(f.policy.named(key),undefined);return;
 }
 assert.ok(work?.keys.includes(key));
 assert.equal(f.policy.named(key)?.reference.contentId,c.id);
 let invoked=false;
 await processWork(f.host,w,work!,async v=>{
  invoked=true;
  v.before();v.after(200);
  assert.match(v.input,/V3比较页/);
  assert.doesNotMatch(v.input,/早期汇总/);
  const read=v.tools.find(x=>x.name==='aurora_search_sources')!;
  let body=v.input;
  for(let i=0;i<3&&!body.includes('共享额度');i++)body+=await read.run({key});
  assert.match(body,/共享额度/);
  await v.tools[1]!.run({key,method:'复查已用支出',boundary:'比较用途'});
 });
 assert.ok(invoked);
 assert.equal(f.policy.insights('复查已用支出','',[]).length,1);
 assert.equal(f.policy.insights('复查已用支出','',['task:'+task.id]).length,0);
 assert.equal(f.api.assistant.list().length,0);
});

import {storedZip} from '../../src/server/dispatch-package.ts';
function slides(){
 const xml=(name:string,body:string)=>({name,data:Buffer.from(body)});
 const ids=[3,1,4,2];
 return storedZip([
  xml('ppt/presentation.xml','<p:presentation><p:sldIdLst>'+ids.map(i=>'<p:sldId id="'+(256+i)+'" r:id="rId'+i+'"/>').join('')+'</p:sldIdLst></p:presentation>'),
  xml('ppt/_rels/presentation.xml.rels','<Relationships>'+ids.map(i=>'<Relationship Id="rId'+i+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide'+i+'.xml"/>').join('')+'</Relationships>'),
  ...ids.map((i,n)=>xml('ppt/slides/slide'+i+'.xml','<p:sld><a:p><a:r><a:t>'+['未选总数','各渠道实际触达','未选推断','周末样本'][n]+'</a:t></a:r></a:p></p:sld>'))]);
}
for(const late of [false,true])test('AA2 N02.06/07 version and exact slides in presentation order, late='+late,async t=>{
 const f=fixture(t);f.enable(16);
 const {api,op,w,contents}=f;
 const task=api.createTask({...op(),name:'渠道分析',caseId:f.a.id,initialBrief:{body:'比较渠道',references:[],providedBy:''}});
 const bytes=slides(),name='渠道报告V3.pptx',sha256=createHash('sha256').update(bytes).digest('hex');
 const file=(await contents.save({...op(),name,mediaType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
 representation:{kind:'original_bytes'},sizeBytes:bytes.length,sha256},bytes)).content;
 const summary=Buffer.from('渠道分析附件');
 const original=(await contents.save({...op(),name:'摘要.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:summary.length,sha256:createHash('sha256').update(summary).digest('hex')},summary)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,title:'渠道分析',kind:'final',summary:'比较',done:'比较',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
 basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:original.id,required:true},late?{kind:'missing',name,required:true,expected:{sha256,sizeBytes:bytes.length}}:{kind:'file',contentId:file.id,required:true}],replaces:null});
 if(!late)for(const text of ['渠道分析不再采用第三版第2、4页作比较','渠道分析采用第三版第2、4页的标题作比较','渠道分析采用《第二份报告》第三版第2、4页作比较','华东渠道分析采用第三版第2、4页作比较','渠道分析采用第三版第2至4页作比较']){
  const skipped=f.record(text);
  assert.equal(f.policy.named(['memory',f.a.id,skipped.id,1].join(':')),undefined,text);
  f.policy.complete(f.policy.nextWork(f.processor)!,f.processor);
 }
 if(!late){
  const reversed=f.record('渠道分析保留 V1 总量，采用 V3 第2、4页作比较');
  assert.deepEqual(f.policy.named(['memory',f.a.id,reversed.id,1].join(':'))?.pages,[2,4]);
  f.policy.complete(f.policy.nextWork(f.processor)!,f.processor);
 }
 const record=f.record(late?'渠道分析采用第三版第2、4页作比较，第一版保留总量':'渠道分析采用《渠道报告V3.pptx》第2、4页作比较');
 const key=['memory',f.a.id,record.id,1].join(':');
 if(late){
  assert.equal(f.policy.named(key),undefined);
  for(let j=0;j<6;j++){const work=f.policy.nextWork(f.processor);if(!work)break;f.policy.complete(work,f.processor)}
  await api.deliveries.repair({...op(),taskId:task.id,expectedRevision:received.item.revision,deliveryId:received.delivery.id,version:1,
    materialId:received.delivery.materials[1]!.id,contentId:file.id,reason:'原件回流'});
 }
 assert.ok(f.policy.named(key));
 let seen=0;
 for(let j=0;j<5;j++){
  const work=f.policy.nextWork(f.processor);if(!work)break;
  if(work.keys.includes(key))await processWork(f.host,w,work,async v=>{
   assert.match(v.input,/各渠道实际触达/);assert.match(v.input,/周末样本/);
   assert.doesNotMatch(v.input,/未选总数|未选推断/);seen++;v.before();v.after(200);
  });
  else f.policy.complete(work,f.processor);
 }
 assert.equal(seen,1);
 if(late){
  f.record('渠道分析第四版仅另存，不取代此前决定');
  f.record('渠道分析总量改用第四版，取代此前决定，比较用途不变');
  assert.deepEqual(f.policy.named(key)?.pages,[2,4]);
  f.record('渠道分析比较已改用第四版第2、4页，取代此前决定');
  assert.equal(f.policy.named(key),undefined);
 }
});

test('AA5 N01/07/08 独立任务十次改稿、重放与重启，无额外后台工作',async t=>{
 const f=fixture(t);
 f.enable();
 const input={...f.op(),name:'独立复核',initialBrief:{body:'审阅材料',references:[],providedBy:''}};
 const {id}=f.api.createTask(input);
 assert.equal(f.api.createTask(input).id,id);
 for(let i=1;i<=10;i++){
  const b=f.api.briefs.view(f.w,id);
  const change={...f.op(),id,expectedDraftRevision:b.draft?.revision??0,baseVersion:b.current!.version,
   baseTaskRevision:b.item.revision,body:'材料核对 '+i,references:[],reason:'完善草稿',providedBy:''};
  f.api.briefs.saveDraft(change);
  assert.equal(f.policy.nextWork(f.processor),undefined);
 }
 f.reopen();
 assert.equal(f.api.briefs.view(f.w,id).draft?.body,'材料核对 10');
 await new Promise(r=>setTimeout(r,100));
 assert.equal(f.policy.nextWork(f.processor),undefined);
 assert.equal(f.api.assistant.list().length,0);
});
test('AA5 N03/07/08/09 两项决定与同号回执，恢复、处理方更换及回写不自触发',async t=>{
 const f=fixture(t);
 f.enable(1);
 const create={...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,
  action:'create' as const,kind:'decision' as const,content:'本季先观察',detail:'结算待核',person:'本人',factAt:'2026-12-01T00:00:00Z'};
 const one=f.api.caseRecords.write(create).records[0]!;
 assert.equal(f.api.caseRecords.write(create).records[0]!.id,one.id);
 const two=f.record('续约还要核查结算日期');
 f.reopen();
 assert.equal(f.policy.nextWork(digest('other')),undefined);
 const work=f.policy.nextWork(f.processor)!;
 assert.equal(work.keys.length,2);
 for(const item of [one,two])assert.ok(work.keys.some(k=>k.includes(item.id)));
 await processWork(f.host,f.w,work,async v=>{v.before();v.after(200)});
 assert.equal(f.policy.nextWork(f.processor),undefined);
 f.reopen();
 assert.equal(f.policy.nextWork(f.processor),undefined);
 assert.equal(f.api.assistant.list().length,0);
});

async function firstBrief(f:ReturnType<typeof fixture>,id:string){
 const c=randomUUID(),thread=f.api.assistant.create(c,{kind:'task',part:'writing',object:id,version:1});
 return collectSources(f.host,f.w,f.api.assistant.edit(c,thread.revision,{input:'帮我核对目前的工作要求',scope:thread.scope}));
}

for(const original of ['按门店拆分','只交汇总'])test('收敛 N02 退回合读原约、实际交件和意见，不冒充已验收 '+original,async t=>{
 const f=fixture(t);f.enable(8);
 const {op,w,api}=f;
 const task=api.createTask({...op(),name:'核算报告',caseId:f.a.id,initialBrief:{body:original,providedBy:'',references:[]}});
 const bytes=Buffer.from('当季总量为八百件，范围为所有门店。');
 const file=(await f.contents.save({...op(),name:'总量.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const r=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
  title:'交件',kind:'final',summary:'汇总',done:'数据',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:file.id,required:true}],replaces:null});
 const review={taskId:task.id,deliveryId:r.delivery.id,version:1,expectedCollaborationRevision:0,completeTask:false,stateEffect:'keep' as const,supplementAndSend:false,opinions:[]};
 const back=await api.acceptance.write({...op(),...review,expectedRevision:r.item.revision,decision:'supplement',note:'补上每个门店的数量',previousReviewId:null,correctionReason:null});
 const work=f.policy.nextWork(f.processor)!;
 let called=false;
 await processWork(f.host,w,work,async v=>{
  called=true;
  const change=JSON.parse(v.input).changes[0];
  assert.equal(change.body,bytes.toString());assert.ok(change.detail.includes(original));
  assert.match(change.detail,/补上每个门店的数量/);assert.match(change.detail,/退回/);
  v.before();v.after(200);
  await v.tools[0]!.run({key:change.key,kind:'observation',quote:'当季总量为八百件'});
 });
 assert.ok(called,'退回不得静默跳过');
 const base='memory:outcome:delivery:'+task.id+':'+r.delivery.id+':1';
 assert.equal(f.policy.currentMemory(base),false);
 assert.ok(!f.policy.fact({kind:'delivery',taskId:task.id,record:r.delivery.id,version:1}));
 assert.match(f.policy.insights('核算报告','',[])[0]!.text,/supplement/);
 assert.equal(f.policy.insights('核算报告','',[base]).length,0);
 const ctx=await firstBrief(f,task.id);
 const given=ctx.background.map(x=>x.text).join(' ');
 assert.ok(given.includes(original)&&given.includes('八百件')&&given.includes('补上每个门店的数量'));
 await api.acceptance.write({...op(),...review,expectedRevision:api.get('task',w,task.id).revision,decision:'accepted',note:'确认汇总',
  previousReviewId:back.record.id,correctionReason:'复查后采纳汇总'});
 assert.ok(f.policy.currentMemory(base));
 assert.ok(!f.policy.currentMemory(work.keys[0]!));
 assert.equal(f.policy.insights('核算报告','',[]).length,0);
});

test('收敛 N02 同源断行不重复派发或丢失经验，数字变化重新办理',async t=>{
 const f=fixture(t);f.enable(8);
 const factAt='2026-12-04T00:00:00Z';
 const base=()=>({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,detail:'核对记录',factAt});
 const content='本季按月核算，上限为20万元。';
 const a=f.api.caseRecords.write({...base(),action:'create',kind:'feedback',content}).records[0]!;
 const edit=(expectedVersion:number,text:string)=>f.api.caseRecords.write({...base(),action:'correct',recordId:a.id,expectedVersion,reason:'修订',content:text});
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);await v.tools[0]!.run({key:work.keys[0]!,kind:'observation',quote:content});
 });
 edit(1,'本季按月核算，\n上限为20万元。');
 edit(2,content);
 assert.equal(f.policy.nextWork(f.processor),undefined);
 f.reopen();
 assert.equal(f.policy.insights('核算','',[]).length,1);
 assert.equal(f.policy.read().continuity?.requests,7);
 edit(3,'本季按月核算，\n上限为20万元。');
 assert.equal(f.policy.nextWork(f.processor),undefined);
 edit(4,'本季按月核算，\n上限为25万元。');
 assert.ok(f.policy.nextWork(f.processor)?.keys[0]?.endsWith(':5'));
 assert.equal(f.policy.insights('核算','',[]).length,0);
});

for(const parent of ['商城退款','区域合作',''])test('收敛 N04 同名不能主动带出无关旧约，有权探索不受限 '+parent,async t=>{
 const f=fixture(t);f.enable();
 f.record('核对渠道联营承担费用上限为七万');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);await v.tools[1]!.run({key:work.keys[0]!,method:'先核对联营费用',boundary:'限渠道联营'});
 });
 const other=parent?f.api.createCase({...f.op(),name:parent}):null;
 const task=f.api.createTask({...f.op(),...(other?{caseId:other.id}:{}),name:'区域合作',initialBrief:{body:'独立商城仅依订单退款',providedBy:'',references:[]}});
 const ctx=await firstBrief(f,task.id);
 assert.doesNotMatch(JSON.stringify(ctx.background),/联营|七万/);
 const hits=await ctx.expand('联营',0);
 assert.match(JSON.stringify(hits),/七万/);
});

test('收敛 有未决问题时普通观察不需填写结果字段，实绩必须有问题和有据范围',async t=>{
 const f=fixture(t);f.enable();
 f.record('区域合作仍需核清退款时间');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);await v.tools[0]!.run({key:work.keys[0]!,kind:'question',quote:'退款时间'});
 });
 f.api.caseRecords.write({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,action:'create',
  kind:'feedback',content:'区域合作退款时间为三日，仅限本月',detail:'回款',factAt:'2026-12-05T00:00:00Z'});
 const next=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,next,async v=>{
  v.before();v.after(200);
  const keep=v.tools[0]!,key=next.keys[0]!,quote='退款时间为三日',target=JSON.parse(v.input).related[0].key;
  assert.deepEqual(Object.keys(keep.fields).sort(),['key','kind','quote']);
  await keep.run({kind:'observation',key,quote});
  await assert.rejects(keep.run({kind:'observation',key,quote,target}));
  const result=v.tools.find(x=>x.fields.target)!;
  await assert.rejects(result.run({key,quote,target,condition:'所有时间'}));
  await assert.rejects(result.run({key,quote,target:'无关',condition:'仅限本月'}));
  await result.run({key,quote,target,condition:'仅限本月'});
 });
 assert.ok(f.policy.insights('退款时间','',[]).some(x=>JSON.parse(x.text).kind==='finding'));
});

test('收敛 N02 实际交接退回、已传达、补件验收各自留证',async t=>{
 const f=fixture(t);f.enable(12);
 const {op,w,api}=f;
 const task=api.createTask({...op(),name:'核算',caseId:f.a.id,initialBrief:{body:'提供各区数量\n【内部背景】预算需内部审批',providedBy:'',references:[{kind:'input',workspaceId:w,id:randomUUID(),title:'内部草稿',note:'内部审批模板',url:''}]}});
 const id=task.id;
 const state=()=>{
  const v=api.collaboration.view(w,id);
  return {...op(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};
 };
 const h=await api.collaboration.prepare({...state(),id,omitBackground:true,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'合成经办',
  visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 const handoffId=h.handoff!.id;
 for(const kind of ['sent','accepted','started'] as const)await api.collaboration.fact({...state(),id,handoffId,kind,evidence:'合成回执',
  occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 async function receive(body:string,prior?:{deliveryId:string;gap:string}){
  const bytes=Buffer.from(body);
  const file=(await f.contents.save({...op(),name:'报告.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
   sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
  return api.deliveries.receive({...state(),taskId:id,title:'交件',kind:'final',summary:'汇总',done:'数据',notDone:'',evidence:'',limits:'',
   source:{author:null,occurredAt:null},basis:{kind:'handoff',handoffId},materials:[{kind:'body',contentId:file.id,required:true}],
   ...(prior?{replaces:{deliveryId:prior.deliveryId,version:1},respondsTo:prior.gap}:{replaces:null})});
 }
 const first=await receive('第一稿只有汇总，总计交付了三百件。');
 const base={taskId:id,completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep' as const,supplementAndSend:false,opinions:[]};
 const review=await api.acceptance.write({...base,...state(),deliveryId:first.delivery.id,version:1,decision:'supplement',note:'请补各区数'});
 const gapId=review.gap!.id;
 api.acceptance.communicate({...op(),taskId:id,expectedRevision:api.get('task',w,id).revision,gapId,kind:'sent',evidence:'合成传达',occurredAt:null});
 const prior=f.policy.nextWork(f.processor)!;
 let seen='';
 await processWork(f.host,w,prior,async v=>{seen=v.input;v.before();v.after(200)});
 assert.doesNotMatch(seen,/内部审批/);assert.match(seen,/提供各区数量/);assert.match(seen,/请补各区数/);assert.match(seen,/sent/);
 const last=await receive('补件东区一百件，西区两百件，合计三百件。',{deliveryId:first.delivery.id,gap:gapId});
 await api.acceptance.write({...base,...state(),deliveryId:last.delivery.id,version:last.delivery.version,decision:'accepted',note:'已收到分区数'});
 // Business facts must be available before (or without) any new insight.
 const firstUse=await firstBrief(f,id);
 const accepted=firstUse.background.find(x=>x.key.startsWith('memory:outcome:delivery:'+id+':')&&x.key.endsWith(':2'));
 assert.match(accepted?.title??'',/已验收/);
 assert.equal(accepted?.text,'补件东区一百件，西区两百件，合计三百件。');
 assert.ok(!firstUse.background.some(x=>x.key.includes(':supplement:')));
 let final='';
 const next=f.policy.nextWork(f.processor)!;
 await processWork(f.host,w,next,async v=>{final=v.input;v.before();v.after(200)});
 assert.match(final,/补件东区/);assert.match(final,/已收到分区数/);
 assert.match(final,/请补各区数/);assert.match(final,/第一稿只有汇总/);
 assert.equal(f.policy.learningStatus(f.processor).backlog,'caughtUp');
 assert.equal(f.policy.nextWork(f.processor),undefined);
});

test('收敛 后台同名异案不带旧约，只有决定时不提供实绩工具',async t=>{
 const f=fixture(t);f.enable();
 f.record('渠道联营承担费用上限为七万');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  await v.tools[0]!.run({key:work.keys[0]!,kind:'question',quote:'费用上限'});
 });
 const other=f.api.createCase({...f.op(),name:'区域合作'});
 f.api.caseRecords.write({...f.op(),caseId:other.id,expectedRevision:other.revision,action:'create',kind:'decision',
  content:'独立商城仅依订单退款',detail:'本月',person:'本人',factAt:'2026-12-01T00:00:00Z'});
 await processWork(f.host,f.w,f.policy.nextWork(f.processor)!,async v=>{
  assert.doesNotMatch(v.input,/联营|费用上限/);
  v.before();v.after(200);
 });
 f.record('渠道联营费用上限仍在比较');
 await processWork(f.host,f.w,f.policy.nextWork(f.processor)!,async v=>{
  assert.match(v.input,/费用上限/);
  assert.equal(v.tools.some(x=>x.fields.target),false);
  v.before();v.after(200);
 });
});

test('收敛 同批首版尚未办理、段落结构和用途改变均保留学习机会',async t=>{
 const f=fixture(t);f.enable(8);
 const base=()=>({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,factAt:'2026-12-06T00:00:00Z'});
 const content='业务试点，按季度核对。',detail='初审';
 const a=f.api.caseRecords.write({...base(),action:'create',kind:'feedback',content,detail}).records[0]!;
 const edit=(expectedVersion:number,text:string,scope:string)=>f.api.caseRecords.write({...base(),action:'correct',recordId:a.id,expectedVersion,reason:'修订',content:text,detail:scope});
 async function check(version:number){
  const work=f.policy.nextWork(f.processor)!;
  let actual:string[]=[];
  await processWork(f.host,f.w,work,async v=>{
   actual=JSON.parse(v.input).changes.map((c:{key:string})=>c.key);
   v.before();v.after(200);
  });
  assert.deepEqual(actual,['memory:'+f.a.id+':'+a.id+':'+version]);
 }
 edit(1,'业务试点，\n按季度核对。',detail);await check(2);
 edit(2,'业务试点，\n\n按季度核对。',detail);await check(3);
 edit(3,content,'正式核算');await check(4);
 edit(4,'业务试点，\n按季度核对。','另一用途');await check(5);
});

test('收敛 后台工具声明只列能反馈的来源，问题与结果实证不能串用',async t=>{
 const f=fixture(t);f.enable(6);
 f.record('账期与退货频率待查');
 const prior=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,prior,async v=>{
  v.before();v.after(200);
  await v.tools[0]!.run({key:prior.keys[0]!,kind:'question',quote:'退货频率'});
 });
 const decision=f.record('只比较退货频率');
 const result=f.api.caseRecords.write({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,action:'create',
  kind:'feedback',content:'退货频率较低，限北区',detail:'月报',factAt:'2026-12-05T00:00:00Z'}).records.find(r=>r.kind==='feedback')!;
 const next=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,next,async v=>{
  const tool=v.tools.find(x=>x.fields.target)!;
  assert.deepEqual(tool.allowed!.key,['memory:'+f.a.id+':'+result.id+':1']);
  v.before();v.after(200);
  await assert.rejects(tool.run({key:'memory:'+f.a.id+':'+decision.id+':1',target:tool.allowed!.target![0]!,quote:'退货频率',condition:'比较'}));
 });
});

test('收敛 A初稿、B独立业务、A断行跨窗口，不丢A首次学习',async t=>{
 const f=fixture(t);f.enable(8);
 const base=()=>({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,detail:'月报',factAt:'2026-12-01T00:00:00Z'});
 const a=f.api.caseRecords.write({...base(),action:'create',kind:'feedback',content:'本季变更，按季度核算。'}).records[0]!;
 const b=f.api.createCase({...f.op(),name:'渠道计划'});
 f.api.caseRecords.write({...f.op(),caseId:b.id,expectedRevision:b.revision,action:'create',kind:'decision',
  content:'改为年度签约',detail:'本月',person:'本人',factAt:'2026-12-01T00:00:00Z'});
 f.api.caseRecords.write({...base(),action:'correct',recordId:a.id,expectedVersion:1,reason:'断行',content:'本季变更，\n按季度核算。'});
 const bodies:string[]=[];
 for(let n=0;n<4;n++){
  const work=f.policy.nextWork(f.processor);
  if(!work)break;
  await processWork(f.host,f.w,work,async v=>{bodies.push(JSON.parse(v.input).changes[0].body);v.before();v.after(200);});
 }
 assert.deepEqual(bodies,['改为年度签约','本季变更，\n按季度核算。']);
 assert.equal(f.policy.nextWork(f.processor),undefined);
});

async function checkedHandoff(f:ReturnType<typeof fixture>,supplied:boolean){
 const {op,w,api}=f;
 const ref=f.record('各部门共用年度上限');
 const reference={kind:'case_record' as const,workspaceId:w,caseId:f.a.id,recordId:ref.id,version:1};
 const full=(await api.materials.read(w,reference,{kind:'full'})).snapshot.body!;
 const start=full.indexOf('共用年度');
 const materials=[{reference,range:{kind:'excerpt' as const,start,end:start+4}}];
 f.enable(30);
 const task=await api.createTaskWithMaterials({...op(),name:'核算',caseId:f.a.id,initialBrief:{body:'按协议核算',providedBy:'',references:[],materials}});
 const selected=api.briefs.view(w,task.id).current!.materials![0]!;
 const id=task.id;
 const state=()=>{
  const v=api.collaboration.view(w,id);
  return {...op(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};
 };
 const h=await api.collaboration.prepare({...state(),id,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'合成经办',
  visibility:'restricted',publicSummary:'',referenceKeys:supplied?[selected.key]:[],contentIds:[],requirementsConfirmed:true,note:''});
 const handoffId=h.handoff!.id;
 for(const kind of ['sent','accepted','started'] as const)await api.collaboration.fact({...state(),id,handoffId,kind,evidence:'合成回执',
  occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 async function receive(body:string){
  const bytes=Buffer.from(body);
  const file=(await f.contents.save({...op(),name:'报告.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
   sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
  return api.deliveries.receive({...state(),taskId:id,title:'交件',kind:'final',summary:'汇总',done:'数据',notDone:'',evidence:'',limits:'',
   source:{author:null,occurredAt:null},basis:{kind:'handoff',handoffId},materials:[{kind:'body',contentId:file.id,required:true}],
   replaces:null});
 }
 const first=await receive('第一稿只有汇总，总计交付了三百件。');
 const base={taskId:id,completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep' as const,supplementAndSend:false,opinions:[]};

 const accept=async()=>api.acceptance.write({...base,...state(),deliveryId:first.delivery.id,version:1,decision:'accepted',note:'采用'});
 const thread=api.assistant.create(randomUUID(),{kind:'task',object:id,part:'check',record:first.delivery.id,version:1});
 return {id,accept,thread,ref,selected};
}

for(const supplied of [false,true])test('R6 核对只可读实际交接中的有效选段 '+supplied,async t=>{
 const f=fixture(t);
 const {thread,ref,selected}=await checkedHandoff(f,supplied);
 const scope=await collectSources(f.host,f.w,thread);
 const text=JSON.stringify(scope.eligible);
 assert.match(text,/三百件/);
 assert.equal(text.includes('共用年度'),supplied);
 assert.doesNotMatch(text,/各部门|年度上限/);
 if(!supplied)return;
 scope.verifyAccess();
 const excluded=await collectSources(f.host,f.w,{...thread,scope:{...thread.scope,exclude:['material:'+selected.key]}});
 assert.doesNotMatch(JSON.stringify(excluded.eligible),/共用年度/);
 f.withdraw(ref.id);
 assert.throws(scope.verifyAccess);
 assert.doesNotMatch(JSON.stringify((await collectSources(f.host,f.w,thread)).eligible),/共用年度/);
});

test('R6 在途验收淘汰未验稿，先于后到的其他业务处理验收，保留其他工作',async t=>{
 const f=fixture(t);
 const {accept}=await checkedHandoff(f,true);
 const work=f.policy.nextWork(f.processor)!;
 assert.equal(work.receipt,true);
 await assert.rejects(processWork(f.host,f.w,work,async v=>{
  v.before();await accept();v.after(200);
  await v.tools[0]!.run({key:work.keys[0]!,kind:'observation',quote:'三百件'});
 }),/INVALID_INPUT/);
 assert.equal(f.policy.insights('三百件','',[]).length,0);
 const other=f.record('新项目已启动');
 const next=f.policy.nextWork(f.processor)!;
 assert.deepEqual(next.keys,work.keys);
 assert.ok(!next.receipt);
 await processWork(f.host,f.w,next,async v=>{
  assert.match(v.input,/已验收的交付正文/);
  v.before();v.after(200);
  await v.tools[0]!.run({key:next.keys[0]!,kind:'observation',quote:'三百件'});
 });
 assert.equal(f.policy.insights('三百件','',[]).length,1);
 const rest=f.policy.nextWork(f.processor)!;
 assert.ok(rest.keys[0]!.includes(other.id));
 await processWork(f.host,f.w,rest,async v=>{v.before();v.after(200)});
 assert.equal(f.policy.nextWork(f.processor),undefined);
});

test('R6 按目标取回的同一条记录被排除后，交接选段不可复现',async t=>{
 const f=fixture(t,'渠道续约');
 const {id,thread,ref}=await checkedHandoff(f,true);
 const base='memory:'+f.a.id+':'+ref.id+':1';
 const blocked=f.policy.recall('渠道续约','',[]).find(k=>k.key.startsWith(base+'@goal-'))!.key;;
 const grant={mode:'workspace' as const,business:true,knowledge:true,memory:true,future:true,excluded:[blocked]};
 f.policy.save(f.policy.read().revision,{type:'grant',grant,operation:randomUUID(),range:'',modelRevision:1},f.processor,'task:'+id);
 const sc=await collectSources(f.host,f.w,thread);
 sc.verifyAccess();
 assert.equal(f.policy.currentMemory(base),false);
 assert.equal(JSON.stringify(sc.eligible).includes('共用年度'),false);
});

test('KM2 · 学习状态读取无推进，后窗办结仍保留前窗未决，迟到只结算原号',t=>{
 const f=fixture(t);f.enable(3);f.record();
 const first=f.policy.nextWork(f.processor)!;
 f.policy.charge(first,f.processor);
 f.record('另一项独立决定');
 const before=f.policy.read();
 const status=()=>f.policy.learningStatus(f.processor);
 assert.equal(status().pending,1);
 assert.equal(status().backlog,'unprocessed');
 assert.deepEqual(f.policy.read(),before);
 const second=f.policy.nextWork(f.processor)!;
 f.policy.charge(second,f.processor);
 f.policy.reply(second,f.processor);
 f.policy.complete(second,f.processor);
 f.reopen();
 assert.equal(status().pending,1);
 assert.equal(status().requests,1);
 assert.equal(status().backlog,'caughtUp');
 f.policy.reply(first,f.processor);
 assert.equal(status().pending,0);
 assert.equal(status().sent,2);
 assert.equal(status().revised,0);
 assert.equal(f.policy.nextWork(f.processor),undefined);
});

test('专项 · 无助手学习保留适用例外和重核条件，同一结论不按重复提交增信',async t=>{
 const f=fixture(t);f.enable();
 const r=f.record('只按本期启用日计算。暂停期不计，变更时重新对账。');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  const key=JSON.parse(v.input).changes[0].key;
  const derive=v.tools.find(x=>x.name==='aurora_derive_method')!;
  const args={key,method:'核算启用日',boundary:'限本期',counter:'暂停期不计',revisit:'变更时重新对账'};
  await derive.run(args);await derive.run(args);
 });
 f.reopen();
 const hits=f.policy.insights('暂停期','',[]);
 assert.equal(hits.length,1);
 const method=JSON.parse(hits[0]!.text).inference;
 assert.equal(method.counter,'暂停期不计');
 assert.equal(method.revisit,'变更时重新对账');
 assert.equal(f.api.assistant.list().length,0);
 f.withdraw(r.id);
 assert.equal(f.policy.insights('暂停期','',[]).length,0);
});

test('C1 已读说明独立定位。拒绝跨字段、重复与不可见后缀，续读后可摘',async t=>{
 const f=fixture(t);f.enable();
 const detail='共同依据，上季度漏算在途物料导致超额。'+'甲'.repeat(800)+'例外只限同季';
 const rec=f.api.caseRecords.write({...f.op(),caseId:f.a.id,expectedRevision:f.a.revision,action:'create',kind:'decision',
  content:'共同依据，先确认未结订单',detail,person:'本人',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  const {key,detail:shown}=JSON.parse(v.input).changes[0];
  assert.equal(shown,detail.slice(0,800));
  const save=(quote:string)=>v.tools[0]!.run({key,kind:'observation',quote});
  await save('先确认未结订单');
  await save('上季度漏算在途物料导致超额');
  for(const q of ['共同依据','未结订单共同','例外只限同季','甲甲'])await assert.rejects(save(q));
  const more=await v.tools.find(x=>x.name==='aurora_search_sources')!.run({key});
  assert.equal(JSON.parse(String(more)).field,'detail');
  await save('例外只限同季');
 });
 f.reopen();
 const hits=f.policy.insights('超额','',[]);
 assert.ok(hits.some(h=>JSON.parse(h.text).quote==='上季度漏算在途物料导致超额'));
 assert.ok(f.policy.insights('同季','',[]).some(h=>JSON.parse(h.text).quote==='例外只限同季'));
 f.withdraw(rec.id);
 assert.equal(f.policy.currentMemory(hits[0]!.key),false);
});

test('R1 无案号迟到反馈从有权原件找回问题，不以同名 Case 代替内容',async t=>{
 const f=fixture(t);f.enable(8);
 const record=f.record('经销商海潮，协议 HX2026，甲区试点。是否在约定日期结清？');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  await v.tools[0]!.run({key:work.keys[0]!,kind:'question',quote:'是否在约定日期结清？'});
 });
 const other=f.api.createCase({...f.op(),name:'归档'});
 async function feedback(content:string){
  f.api.caseRecords.write({...f.op(),caseId:other.id,expectedRevision:f.api.get('case',f.w,other.id).revision,
   action:'create',kind:'feedback',content,detail:'到账凭证',factAt:'2026-12-07T00:00:00Z'});
  const next=f.policy.nextWork(f.processor)!;
  let data:any;
  await processWork(f.host,f.w,next,async v=>{v.before();v.after(200);data=JSON.parse(v.input);});
  return data.related;
 }
 const hit=await feedback('海潮 HX2026 已足额付款。');
 assert.equal(hit.length,1);
 assert.equal(hit[0].data.quote,'是否在约定日期结清？');
 assert.match(hit[0].data.original.observation,/甲区试点/);
 assert.deepEqual(await feedback('乙区试点，经销商惊涛，协议 HX1999 已付款'),[]);
 assert.deepEqual(await feedback('区域合作办公室设备领用结束'),[]);
 f.withdraw(record.id);
 await processWork(f.host,f.w,f.policy.nextWork(f.processor)!,async()=>assert.fail('撤回本身不应派发'));
 assert.deepEqual(await feedback('海潮 HX2026 本期对账完成'),[]);
});

test('R2 一份实绩分别回应问题，跨季更正后仅剩当前依据，撤销不复活，保留独立结清',async t=>{
 const f=fixture(t);f.enable(10);
 const {w}=f;
 const base=()=>({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',w,f.a.id).revision});
 const learn=async(run:(v:Parameters<Parameters<typeof processWork>[3]>[0],key:string)=>Promise<void>)=>{
  const next=f.policy.nextWork(f.processor)!;
  await processWork(f.host,w,next,async v=>{v.before();v.after(200);await run(v,next.keys[0]!);});
 };
 f.record('东岸 HX2026。季度续约达到目标？是否按期结清？');
 await learn(async(v,key)=>{
  for(const quote of ['季度续约达到目标？','是否按期结清？'])
   await v.tools[0]!.run({key,kind:'question',quote});
 });
 const subject=(text:string)=>f.policy.insights(text,'',[]).find(x=>JSON.parse(x.text).quote===text)!.key;
 const goal=subject('季度续约达到目标？'),paid=subject('是否按期结清？');
 const state=(key:string)=>JSON.parse(f.policy.insight(key,[])!.text).progress;
 const factAt='2026-03-31T12:00:00Z';
 const content='东岸 HX2026 一季度 10家试点 续约率 目标80%，实绩8家。当期货款全部付清。';
 const row=f.api.caseRecords.write({...base(),action:'create',kind:'feedback',factAt,content,detail:'凭据'}).records.find(x=>x.content===content)!;
 const scope={target:goal,population:'10家试点',measure:'续约率',baseline:'目标80%',window:'一季度'};
 await learn(async(v,key)=>{
  await v.tools.find(x=>x.name==='aurora_record_finding')!.run({key,target:paid,quote:'全部付清',condition:'当期货款'});
  const compare=v.tools.find(x=>x.name==='aurora_compare_result')!;
  assert.ok(compare);
  const data={key,...scope,quote:'实绩8家',position:'support'};
  for(const change of [{baseline:'90%'},{target:'虚构问题'},{position:'confirmed'}])
   await assert.rejects(compare.run({...data,...change}));
  await compare.run(data);
 });
 assert.equal(state(goal)[0].supports,1);
 assert.equal(state(goal)[0].evidence[0].quote,'实绩8家');
 assert.equal(Date.parse(state(goal)[0].evidence[0].effective),Date.parse(factAt));
 assert.ok(Date.parse(state(goal)[0].evidence[0].known)>Date.parse(factAt));
 assert.equal(state(paid)[0].finding,'全部付清');
 // Keep an independent settlement receipt before the combined statement changes.
 f.api.caseRecords.write({...base(),action:'create',kind:'feedback',factAt,content:'东岸 HX2026 当期货款已足额到账',detail:'银行'});
 await learn(async(v,key)=>{
  await v.tools.find(x=>x.name==='aurora_record_finding')!.run({key,target:paid,quote:'已足额到账',condition:'当期货款'});
 });
 f.api.caseRecords.write({...base(),action:'correct',recordId:row.id,expectedVersion:1,reason:'一户四月续约',
  factAt,content:'东岸 HX2026 一季度 10家试点 续约率 目标80%，实绩7家。',detail:'跨季更正'});
 await learn(async(v,key)=>{
  await v.tools.find(x=>x.name==='aurora_compare_result')!.run({key,...scope,quote:'实绩7家',position:'counter'});
 });
 f.reopen();
 assert.equal(state(goal)[0].supports,0);
 assert.equal(state(goal)[0].counters,1);
 assert.equal(state(goal)[0].evidence[0].quote,'实绩7家');
 f.api.caseRecords.write({...base(),action:'create',kind:'feedback',factAt,content:'东岸 HX2026 对账',detail:'核对'});
 await assert.rejects(learn(async v=>{
  assert.ok(v.input.includes('实绩7家'));
  f.api.caseRecords.write({...base(),action:'inactivate',recordId:row.id,expectedVersion:2,reason:'等待复核'});
  assert.throws(()=>v.before(),/INVALID_INPUT/);
 }),/INVALID_INPUT/);
 assert.deepEqual(state(goal),[]);
 assert.deepEqual(state(paid).map((x:any)=>x.finding),['已足额到账']);
});

test('R2 混合反馈的时间和归属分别核对，错协议不能形成局部答复',async t=>{
 const f=fixture(t);f.enable(8);
 f.record('海潮 HX2026 是否如期付款？');
 const start=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,start,async v=>{
  v.before();v.after(200);
  await v.tools[0]!.run({key:start.keys[0]!,kind:'question',quote:'是否如期付款？'});
 });
 for(const code of ['HX1999','HX2026','海潮 HX2026 尚未到账，海潮 HX1999']){
  f.api.caseRecords.write({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,
   action:'create',kind:'feedback',content:code+' 如期付款',detail:'当月',factAt:'2026-03-01T00:00:00Z'});
 }
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  const {changes,related}=JSON.parse(v.input);
  assert.equal(changes.length,3);
  const target=related[0].key,tool=v.tools.find(t=>t.name==='aurora_record_finding')!;
  const args={quote:'如期付款',condition:'当月',target};
  await assert.rejects(tool.run({...args,key:changes[0].key}));
  await assert.rejects(tool.run({...args,key:changes[2].key,quote:'海潮 HX1999 如期付款'}));
  await assert.rejects(tool.run({...args,key:changes[2].key}));
  await tool.run({...args,key:changes[1].key});
  assert.equal(Date.parse(changes[1].effective),Date.parse('2026-03-01T00:00:00Z'));
  assert.ok(Date.parse(changes[1].known)>Date.parse(changes[1].effective));
 });
});

test('R3 另一个协议仍可比较有条件方法，旧问题不串案，撤回共同依据后独立经验保留',async t=>{
 const f=fixture(t);f.enable(10);
 const seed=f.record('海潮 HX2026 以实际续约日核对一季度续约率。仅限到期门店。续约率达标吗？');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  const key=work.keys[0]!;
  await v.tools[0]!.run({kind:'question',quote:'续约率达标吗？',key});
  await v.tools.find(x=>x.name==='aurora_derive_method')!.run({key,method:'按到期名单排除跨季续约',boundary:'仅季度到期合同',counter:'滚动续约另核'});
 });
 const b=f.api.createCase({...f.op(),name:'第二波试点'});
 f.api.caseRecords.write({...f.op(),action:'create',kind:'feedback',caseId:b.id,expectedRevision:b.revision,
  factAt:'2026-11-30T00:00:00Z',content:'HX2099 南区季度到期合同续约率按到期名单核算。滚动续约另设观察期。',detail:'仅南区'});
 await processWork(f.host,f.w,f.policy.nextWork(f.processor)!,async v=>{
  v.before();v.after(200);
  const {changes,related}=JSON.parse(v.input);
  assert.ok(related.some((x:any)=>x.data.inference?.counter==='滚动续约另核'));
  assert.ok(!related.some((x:any)=>x.data.kind==='question'));
  const method=v.tools.find(x=>x.name==='aurora_derive_method')!;
  const key=changes[0].key;
  await method.run({key,method:'核到期名单，核签约实际季度',boundary:'季度到期',counter:'滚动合同另计',bases:related[0].key});
  await method.run({key,method:'单列滚动合同观察期',boundary:'南区',bases:''});
 });
 const methods=()=>f.policy.insights('合同','',[]).map(r=>JSON.parse(r.text).inference?.method);
 assert.ok(methods().includes('核到期名单，核签约实际季度'));
 const findBase=async(split=false)=>{
  const c=randomUUID(),other=f.api.createCase({...f.op(),name:'新业务'});
  const a=f.api.assistant.create(c,{kind:'case',object:other.id,version:other.revision});
  // Force the parent onto a different slice without changing Core rights.
  const host=f.host;
  const access=split?{...host,assistant:{...host.assistant,policy:{...f.policy,
   discoverable:(...args:Parameters<typeof f.policy.discoverable>)=>f.policy.discoverable(...args)
    .filter(x=>!x.text.includes('滚动续约另核'))}}}:host;
  const ctx=await collectSources(access,f.w,f.api.assistant.edit(c,1,{input:'另一期怎么核？',scope:a.scope}));
  const found=await ctx.expand('核签约',0);
  return found?.page.some(x=>x.text.includes('滚动续约另核'));
 };
 if(process.env.AURORA_SEMANTICA_PYTHON){
  assert.ok(!f.policy.insights('核签约','',[],true).some(x=>x.text.includes('滚动续约另核')));
  assert.equal(await findBase(),true);
  assert.equal(await findBase(true),true);
 }
 f.withdraw(seed.id);
 f.reopen();
 assert.deepEqual(methods(),['单列滚动合同观察期']);
 if(process.env.AURORA_SEMANTICA_PYTHON)assert.equal(await findBase(),false);
});

test('R2 问题已限定协议时，原件旁及的另一协议不能召回或回答该问题',async t=>{
 const f=fixture(t);f.enable(8);
 const quote='海潮 HX2026 是否如期付款？';
 f.record(quote+'另案 HX1999 已结束。');
 const start=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,start,async v=>{
  v.before();v.after(200);
  await v.tools[0]!.run({key:start.keys[0]!,kind:'question',quote});
 });
 const add=(code:string)=>f.api.caseRecords.write({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision,
  action:'create',kind:'feedback',content:'海潮 '+code+' 如期付款',detail:'当月',factAt:'2026-03-01T00:00:00Z'});
 add('HX1999');
 await processWork(f.host,f.w,f.policy.nextWork(f.processor)!,async v=>{
  v.before();v.after(200);
  assert.equal(JSON.parse(v.input).related.length,0);
 });
 add('HX1999');add('HX2026');
 await processWork(f.host,f.w,f.policy.nextWork(f.processor)!,async v=>{
  v.before();v.after(200);
  const {changes,related}=JSON.parse(v.input);
  const tool=v.tools.find(t=>t.name==='aurora_record_finding')!;
  const args={quote:'如期付款',condition:'当月',target:related[0].key};
  await assert.rejects(tool.run({...args,key:changes[0].key}));
  await tool.run({...args,key:changes[1].key});
 });
});

test('S2 重复口径只在唯一已读实绩选段中定位，保留旧原文拒绝边界',async t=>{
 const f=fixture(t);f.enable(8);
 f.record('海潮 HX2026 一季度10家试点，续约率能否达到目标80%？');
 const first=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,first,async v=>{
  v.before();v.after(200);
  await v.tools[0]!.run({key:first.keys[0]!,kind:'question',quote:'续约率能否达到目标80%？'});
 });
 const base=()=>({...f.op(),caseId:f.a.id,expectedRevision:f.api.get('case',f.w,f.a.id).revision});
 const factAt='2026-03-31T12:00:00Z';
 const start='海潮 HX2026 一季度 10家试点 续约率 目标80%，已按2%执行，同时增加上门服务。';
 const quote='一户4月才续约，更正一季度实际续约7家，续约率为70%。';
 const row=f.api.caseRecords.write({...base(),action:'create',kind:'feedback',factAt,content:start+'一季度已续约8家。',detail:'季度初稿'}).records[0]!;
 const initial=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,initial,async v=>{v.before();v.after(200);});
 f.api.caseRecords.write({...base(),action:'correct',recordId:row.id,expectedVersion:1,reason:'剔除跨季',factAt,content:start+quote,detail:'重核'});
 const work=f.policy.nextWork(f.processor)!;
 const target=f.policy.insights('续约率','',[])[0]!.key;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  const run=v.tools.find(x=>x.name==='aurora_compare_result')!.run;
  const args={key:work.keys[0]!,target,population:'海潮 HX2026 一季度 10家试点',measure:'续约率',baseline:'目标80%',window:'一季度',quote,position:'counter'};
  await assert.rejects(run({...args,quote:'实际续约7家'}));
  await assert.rejects(run({...args,quote:start+quote}));
  await assert.rejects(run({...args,quote:'续约率'}));
  await assert.rejects(run({...args,quote:quote+'重核'}));
  await run(args);
 });
 f.reopen();
 const progress=()=>JSON.parse(f.policy.insight(target,[])!.text).progress;
 assert.equal(progress()[0].counters,1);
 assert.equal(progress()[0].evidence[0].quote,quote);
 assert.equal(progress()[0].evidence[0].source,work.keys[0]);
 f.api.caseRecords.write({...base(),action:'inactivate',recordId:row.id,expectedVersion:2,reason:'撤回'});
 assert.deepEqual(progress(),[]);
});

test('S3 后台仅余一次遇前台，释放后并发唤醒只预留一次，未决不重放',async t=>{
 const f=fixture(t);f.enable(1);f.record('本季限试点');
 let sent=0;
 const sessions={
  bind(_id:unknown,_resume:boolean,guard:{before():void}){return guard},
  port:{async start(g:{before():void}){
   g.before();sent++;
   worker.wake();
   throw Error('receipt unavailable');
  }}
 };
 const worker=memoryWorker(f.host,f.w,sessions as unknown as Parameters<typeof memoryWorker>[2]);
 t.after(()=>worker.close());
 const idle=()=>new Promise(resolve=>setImmediate(resolve));
 await worker.prioritize(async()=>{
  worker.wake();worker.wake();await idle();
  assert.equal(sent,0);
  assert.equal(f.policy.read().continuity?.requests,1);
 });
 await idle();worker.wake();await idle();
 assert.equal(sent,1);
 f.reopen();
 assert.equal(f.policy.learningStatus(f.processor).pending,1);
 assert.equal(f.policy.read().continuity?.requests,0);
 assert.equal(f.policy.nextWork(f.processor),undefined);
});

async function seasonal(t:TestContext){
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-02T12:00:00Z')});
 const f=fixture(t);f.enable(12);
 const r=f.record('积压货品由供方购回，曾产生大额损失。');
 const work=f.policy.nextWork(f.processor)!;
 await processWork(f.host,f.w,work,async v=>{
  v.before();v.after(200);
  await v.tools[1]!.run({key:work.keys[0]!,method:'先核回购条件再备货',boundary:'限供方承担余货',counter:'买断除外',revisit:'换约时再看'});
 });
 t.mock.timers.setTime(Date.parse('2029-12-02T12:00:00Z'));
 f.reopen();
 const other=f.api.createCase({...f.op(),name:'新渠道'});
 return {f,r,read:(input:string)=>{
  const c=randomUUID(),a=f.api.assistant.create(c,{kind:'case',object:other.id,version:other.revision});
  return collectSources(f.host,f.w,f.api.assistant.edit(c,1,{input,scope:a.scope}));
 }};
}
test('K15 独立范围不取决于文字命中，按现权重建，撤回不复活',async t=>{
 const {f,r}=await seasonal(t);
 assert.equal(f.policy.insights('新店陈列','',[]).length,0);
 const [hit]=f.policy.discoverable('',[],0,8);
 assert.equal(JSON.parse(hit!.text).inference.counter,'买断除外');
 assert.deepEqual(f.policy.discoverable('',[hit!.key],0,8),[]);
 assert.deepEqual(f.policy.discoverable('',[JSON.parse(hit!.text).source],0,8),[]);
 assert.deepEqual(f.policy.discoverable('',[],1,8),[]);
 assert.equal(f.api.assistant.list().length,0);
 f.withdraw(r.id);f.reopen();
 assert.deepEqual(f.policy.discoverable('',[],0,8),[]);
});
test('K15 跨案旧例仅有泛词与案名不占首包，条件重现可从冷恢复',async t=>{
 const {read}=await seasonal(t);
 const incidental=await read('区域合作的货品照片在哪里？');
 assert.ok(!incidental.background.some(x=>x.text.includes('回购条件')||x.text.includes('积压货品')));
 const short=await read('区域货品照片？');
 assert.ok(!short.background.some(x=>x.text.includes('积压货品')));
 const related=await read('现有积压货品由供方购回，如何备货？');
 assert.ok(related.background.some(x=>x.text.includes('回购条件')));
});

test('K15 A 空回，获准原件条件仍可找到方法，取回前重核', {skip:!process.env.AURORA_SEMANTICA_PYTHON},async t=>{
 const {f,r,read}=await seasonal(t);
 const ctx=await read('本次新渠道如何安排？');
 assert.equal(f.policy.insights('实绩待核','',[]).length,0);
 const result=await ctx.expand('实绩待核',0);
 assert.ok(result?.page.some(x=>x.text.includes('回购条件')));
 assert.equal(result?.discovery?.state,'ready');
 const second=ctx.expand('实绩待核',0);
 f.withdraw(r.id);
 await assert.rejects(second);
});

test('K15 同权分片超过旧名单上限，能沿有向依据查回，移除中转不借道', {skip:!process.env.AURORA_SEMANTICA_PYTHON},async()=>{
 const {discoverMemory}=await import('../../src/server/memory-projection.ts');
 const pool=Array.from({length:40},(_,i)=>({id:'v'+i,version:1,terms:[i===38?'当季余额由供方承接':'普通结算'],sources:i===38?['v39']:[]}));
 const g=await discoverMemory(pool,'供方承接',()=>true);
 assert.deepEqual(g.related.map(x=>x.id),['v38']);
 assert.deepEqual(g.links,[{id:'v39',from:'v38'}]);
 const cut=await discoverMemory(pool.filter(x=>x.id!=='v38'),'供方承接',()=>true);
 assert.deepEqual(cut.links,[]);
 assert.deepEqual(cut.related,[]);
 const stop=AbortSignal.abort();
 await assert.rejects(discoverMemory(pool,'供方承接',()=>true,stop));
});

test('K43 已办后暂停，另案新增条件在决定的说明中，无需打扰或重复写',async t=>{
 const {f}=await seasonal(t);
 assert.equal(f.policy.nextWork(f.processor),undefined);
 const a=f.api.createCase({...f.op(),name:'春季排期'});
 f.api.caseRecords.write({...f.op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'decision',
  content:'维持每月复核',detail:'换约时再看',person:'本人',factAt:'2029-11-29T00:00:00Z'});
 const work=f.policy.nextWork(f.processor)!;
 const before=f.policy.ownerMemories(true).length;
 await processWork(f.host,f.w,work,async v=>{
  const {changes,related,requestsAtStart}=JSON.parse(v.input);
  assert.equal(requestsAtStart,f.policy.read().continuity!.requests);
  assert.equal(changes.length,1);
  assert.ok(related.some((r:{data:{inference?:{revisit?:string}}})=>r.data.inference?.revisit==='换约时再看'));
  v.before();v.after(200);
 });
 f.reopen();
 assert.equal(f.policy.ownerMemories(true).length,before);
 assert.equal(f.policy.nextWork(f.processor),undefined);
 assert.equal(f.api.assistant.list().length,0);
});

test('07 monthly authority does not inherit the old request throttle, can pause and never resets the cursor on plan change',t=>{
 const f=fixture(t);
 f.enable(1);f.record();
 const change={type:'continuity' as const,monthly:300000,requests:0,assist:false,workspace:true,modelRevision:1};
 assert.equal(f.policy.read().continuity?.requests,1);
 f.policy.save(f.policy.read().revision,change,f.processor);
 const work=f.policy.nextWork(f.processor)!;
 assert.ok(work);assert.equal(f.policy.read().continuity?.monthly,300000);
 f.policy.save(f.policy.read().revision,{type:'learningPause',value:true},f.processor);
 assert(!f.policy.nextWork(f.processor));
 f.policy.save(f.policy.read().revision,{...change,monthly:1000000},f.processor);
 assert(!f.policy.nextWork(f.processor));
 f.policy.save(f.policy.read().revision,{type:'learningPause',value:false},f.processor);
 assert.deepEqual(f.policy.nextWork(f.processor)?.keys,work.keys);
});

test('05/06 folder learning starts with a manifest, never follows links or sends a second call for a moved copy',async t=>{
 const {createBusiness}=await import('../../src/server/business.ts');
 const {writeFileSync,renameSync,symlinkSync}=await import('node:fs');
 const f=fixture(t),home=realpathSync(mkdtempSync(join(tmpdir(),'catalog-')));
 const area=createBusiness(home,join(home,'db'),f.w,f.api);
 t.after(()=>{area.close();rmSync(home,{recursive:true,force:true})});
 area.folders.sync();
 const folder=join(area.folders.folder(f.w),'空间资料');
 writeFileSync(join(folder,'old.txt'),'历史口径');
 writeFileSync(join(home,'secret.txt'),'不属于空间');
 symlinkSync(join(home,'secret.txt'),join(folder,'link.txt'));
 f.policy.save(0,{type:'continuity',monthly:1000000,workspace:true,requests:0,assist:false,modelRevision:1},f.processor);
 const files=area.materials;
 assert.equal(await files.scan(f.processor),false);
 assert.equal(files.entries().length,1);
 writeFileSync(join(folder,'new.txt'),'仅参加回访的会员纳入分母。');
 assert(await files.scan(f.processor));
 const batch=files.batch(f.processor)!;
 const item=batch.changed[0]!;
 assert.equal(batch.changed.length,1);
 const read=batch.tools[0]!,learn=batch.tools[1]!;
 await assert.rejects(learn.run({key:item.key,quote:'会员',note:'未读'}));
 const original=await read.run({key:item.key,offset:'0',page:'1'});
 assert.match(original,/纳入分母/);
 await learn.run({key:item.key,quote:'仅参加回访的会员纳入分母。',note:'分母须限定已回访会员'});
 batch.start();batch.finish();
 renameSync(join(folder,'new.txt'),join(folder,'moved.txt'));
 writeFileSync(join(folder,'copy.txt'),'仅参加回访的会员纳入分母。');
 assert.equal(await files.scan(f.processor),false);
 assert.equal(files.entries().find(x=>x.key===item.key)?.note,'分母须限定已回访会员');
 const learned=files.entries().find(x=>x.key===item.key)!;
 assert(files.source(item.key).startsWith(folder+'/'));
 assert.throws(()=>files.source('../outside'));

 assert.deepEqual(learned.at,{page:1,start:0,size:learned.quote.length});
 files.correct(item.key,learned.note,'仅适用于本季回访');
 assert.throws(()=>files.correct(item.key,learned.note,'旧版本不可覆盖'));
 writeFileSync(join(folder,'moved.txt'),'最新修订');
 assert(await files.scan(f.processor));
 writeFileSync(join(folder,'unsupported.bin'),'opaque');
 assert(await files.scan(f.processor));
 const unread=files.batch(f.processor)!;
 const opaque=unread.changed.find(m=>m.name.endsWith('.bin'))!;
 unread.start();assert.match(await unread.tools[0]!.run({key:opaque.key,offset:'0',page:'1'}),/未知/);
 unread.finish();
 assert.equal(files.entries().find(m=>m.key===opaque.key)?.status,'unreadable');
 const next=files.batch(f.processor)!;
 f.policy.save(f.policy.read().revision,{type:'learningPause',value:true},f.processor);
 assert.throws(()=>next.verify());
 await assert.rejects(next.tools[0]!.run({key:item.key,offset:'0',page:'1'}));
});

test('03 custom root moves user subtrees once, rejects private and nested paths and resolves future arrivals by task identity',async t=>{
 const {createBusiness}=await import('../../src/server/business.ts');
 const {writeFileSync,readFileSync}=await import('node:fs');
 const f=fixture(t),home=realpathSync(mkdtempSync(join(tmpdir(),'custom-')));
 const area=createBusiness(home,join(home,'db'),f.w,f.api);
 t.after(()=>{area.close();rmSync(home,{recursive:true,force:true})});
 const x=area.folders;
 x.sync();
 const original=x.folder(f.w);
 assert.throws(()=>x.setRoot(join(home,'db')));
 assert.throws(()=>x.setRoot(join(original,'nested')));
 writeFileSync(join(original,'空间资料','memo.txt'),'mine');
 x.setRoot(join(home,'custom'));x.sync();x.sync();
 assert.equal(readFileSync(join(x.folder(f.w),'空间资料','memo.txt'),'utf8'),'mine');
 assert.equal(x.folder(f.w),join(home,'custom',f.api.workspaceSettings.read(f.w).workspace.name));
});

test('04/06 an actual Case association offers new context once, renamed copies do not, future arrivals follow the task',async t=>{
 const {createBusiness}=await import('../../src/server/business.ts');
 const {readFileSync,renameSync}=await import('node:fs');
 const f=fixture(t),home=realpathSync(mkdtempSync(join(tmpdir(),'link-learning-')));
 const area=createBusiness(home,join(home,'db'),f.w,f.api);
 t.after(()=>{area.close();rmSync(home,{recursive:true,force:true})});
 const task=f.api.createTask({...f.op(),name:'独立工作'});
 const x=area.folders,files=area.materials;
 x.sync();
 x.copy(task.id,'first.txt',Buffer.from('旧报告'));
 f.policy.save(0,{type:'continuity',monthly:1000000,workspace:true,requests:0,assist:false,modelRevision:1},f.processor);
 assert(!await files.scan(f.processor));
 f.api.tasks.associate({...f.op(),id:task.id,expectedRevision:task.revision,caseId:f.a.id,expectedCaseRevision:f.a.revision});
 x.sync();
 assert(await files.scan(f.processor));
 const context=files.batch(f.processor)!;
 assert.equal(context.changed[0]!.context,f.a.name);
 context.start();context.finish();
 const path=join(x.folder(f.a.id),task.name);
 renameSync(join(path,'first.txt'),join(path,'other.txt'));
 assert(!await files.scan(f.processor));
 x.copy(task.id,'second.txt',Buffer.from('修订'));
 assert.equal(readFileSync(join(path,'second.txt'),'utf8'),'修订');
 assert(await files.scan(f.processor));
 const fresh=files.batch(f.processor)!;
 assert.equal(fresh.changed.length,1);
 files.exclude(fresh.changed[0]!.key);
 assert.throws(()=>files.source(fresh.changed[0]!.key));
 assert.throws(()=>fresh.verify());
 assert(!await files.scan(f.processor));
});

test('05 local-only attachment remains restricted by content after deletion and replacement, skip and defer require explicit action',async t=>{
 const {createBusiness}=await import('../../src/server/business.ts');
 const {writeFileSync,unlinkSync}=await import('node:fs');
 const f=fixture(t),home=realpathSync(mkdtempSync(join(tmpdir(),'scope-')));
 const area=createBusiness(home,join(home,'db'),f.w,f.api);
 t.after(()=>{area.close();rmSync(home,{recursive:true,force:true})});
 const task=f.api.createTask({...f.op(),name:'受限任务'});
 const x=area.folders,files=area.materials;
 x.sync();
 f.policy.save(0,{type:'continuity',monthly:1000000,workspace:true,requests:0,assist:false,modelRevision:1},f.processor);
 assert(!await files.scan(f.processor));
 x.copy(task.id,'first.txt',Buffer.from('私有报告'));
 const original=join(x.folder(task.id),'first.txt'),shared=join(x.folder(f.w),'空间资料');
 f.policy.save(f.policy.read().revision,{type:'limit',key:'task:'+task.id,limit:{mode:'local',outbound:true}},f.processor);
 writeFileSync(join(shared,'other.txt'),'私有报告');
 unlinkSync(original);
 assert(!await files.scan(f.processor));assert.equal(files.entries().length,0);
 writeFileSync(original,'不同报告');
 assert.equal(x.status(task.id).copies.length,0);
 for(const n of ['a','b','c'])writeFileSync(join(shared,n+'.txt'),n);
 assert(await files.scan(f.processor));
 const batch=files.batch(f.processor)!;
 assert.equal(batch.changed.length,3);
 batch.start();
 const action=batch.tools.find(t=>t.name==='aurora_workspace_disposition')!;
 await action.run({key:batch.changed[0]!.key,decision:'defer'});
 await action.run({key:batch.changed[1]!.key,decision:'skip'});
 batch.finish();
 assert.deepEqual(files.entries().map(x=>x.status).sort(),['deferred','skipped','unselected']);
 assert(!await files.scan(f.processor));
});
