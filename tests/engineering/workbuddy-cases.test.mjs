import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localDesk} from '../../src/server/workbuddy-desk.ts';

async function fixture(t) {
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'wb-d-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const open=async()=>{
  const run=localDesk(dir,{mode:'desk',ref:randomUUID(),text:'',date:''});
  await run({action:'enter'});
  return (op,args={},key=randomUUID())=>run({action:'work',op,key,...args});
 };
 const run=await open();
 const group={name:'杭州研究',rows:[{name:'投资测算',linked:true},{name:'客流调研',linked:true},{name:'联系房东',linked:false}]};
 const key=randomUUID(),receipt=await run('group',group,key);
 assert.deepEqual(await run('group',group,key),receipt);
 await assert.rejects(run('group',{...group,name:'重复改写'},key));
 const {id,tasks}=receipt;
 const read=async id=>run('taskView',{id});
 const base=async id=>{const v=await read(id);return {id,rev:v.item.revision,collab:v.chat.revision,version:v.current?.version??0,draft:v.draft?.revision??0};};
 const write=async(id,body,materials=[])=>run('publish',{...await base(id),body,materials,reason:'按要求更新'});
 return {dir,run,open,id,tasks,read,base,write};
}

test('WB-D independent task, first assignment, references, stage original and decision remain separate',async t=>{
 const {run,open,id,tasks:[one,two,solo],base,read,write}=await fixture(t);
 const view=()=>run('caseView',{id});
 assert.equal((await view()).tasks.length,2);
 assert.equal((await read(solo)).item.caseId,null);
 const another=await run('group',{name:'南京',rows:[]});
 await run('reference',{id:another.id,rev:1,task:one});
 assert.equal((await read(one)).item.caseId,id);
 await run('associate',{...await base(solo),parent:id,parentRev:(await view()).item.revision});
 await assert.rejects(run('associate',{...await base(solo),parent:another.id,parentRev:2}));
 await write(two,'交付报告，核对客流');
 const req={...await base(two),title:'客流报告',text:'早间占三成',source:'本人整理'},key=randomUUID();
 await assert.rejects(run('report',{...req,text:''}));
 const receipt=await run('report',req,key),again=await open();
 assert.deepEqual(await again('report',req,key),receipt);
 const item=await again('reportView',{id:two,...receipt});
 assert.equal(item.text,req.text);
 assert.equal(item.contract,'aurora.workbuddy.report/1');
 assert.equal((await read(two)).self.canComplete,true);
 assert.notEqual((await read(two)).item.status,'done');
 await run('self',{...await base(two),note:'已分析'});
 const completed=await read(two);
 assert.equal(completed.item.status,'done');
 assert.equal(completed.deliveries.length,0);
 assert.equal(completed.reports.length,1);
 await run('undoSelf',{...await base(two),completion:completed.self.current.id,reason:'仍需复查'});
 assert.equal((await read(two)).self.history.length,2);
 const record=(op,x)=>view().then(v=>run(op,{id,rev:v.item.revision,...x}));
 await record('decision',{text:'暂缓签约',detail:'降租 15% 后复看',basis:{taskId:two,...receipt}});
 await record('node',{text:'复看租金',date:'2027-01-15',round:1});
 await record('observe',{});
 assert.equal((await view()).item.status,'observing');
 await record('feedback',{text:'对方愿意再谈',detail:'回访房东'});
 const close={reason:'本轮结束',outcome:'terminated',pending:(await view()).tasks.map(t=>t.item.id)};
 await assert.rejects(record('closeCase',{...close,nodes:[]}),/REVISION_CONFLICT/);
 const node=(await view()).nodes[0];
 await record('closeCase',{...close,nodes:[node.id+'@'+node.version]});
 assert.equal((await view()).closures[0].snapshot.milestones[0].name,'复看租金');
 assert.equal((await view()).item.status,'closed');
 await assert.rejects(record('addTask',{name:'越界新增'}));
 await record('reopen',{reason:'收到新方案'});
 assert.equal((await view()).records.length,2);
 assert.equal((await view()).item.round,2);
 await record('nodeDone',{round:2,node:node.id,version:node.version});
 assert.equal((await view()).nodes[0].state,'done');
});

for(const finish of [false,true])test('WB-D preserve adopted brief, supplement V1 then review V2, complete='+finish,async t=>{
 const {run,tasks:[id],base,read,write}=await fixture(t);
 await write(id,'交付测算并核对税费');
 const pre={...await base(id),recipient:'王经理',date:'2027-02-01',keys:[]};
 const preview=await run('preview',pre);
 await assert.rejects(run('prepare',{...pre,stamp:'wrong'}));
 const {handoff}=await run('prepare',{...pre,stamp:preview.stamp});
 const fact=async kind=>run('fact',{...await base(id),kind,handoff,evidence:'合成记录'});
 await assert.rejects(fact('started'));
 await fact('sent');assert.equal((await read(id)).chat.adoptedHandoffId,null);
 await fact('received');await fact('accepted');await fact('started');
 await write(id,'交付新版，增加核对合同');
 const data=await read(id);
 assert.equal(data.current.version,pre.version+1);
 assert.equal(data.chat.handoffs[0].briefVersion,pre.version);
 const incoming=async extra=>run('receive',{...await base(id),handoff,title:'投资测算',text:'结果',source:'王经理',...extra});
 const v1=await incoming({missing:'税费表'});
 const selected=async v=>run('delivery',{id,...v});
 assert.equal((await selected(v1)).detail.completeOriginal,false);
 const old={...await base(id),...v1,decision:'accepted',complete:true};
 await assert.rejects(run('review',old));
 await run('review',{...old,decision:'supplement',complete:false,note:'补齐税费表'});
 const gap=(await selected(v1)).gaps[0];
 const v2=await incoming({text:'补齐税费表',previous:v1,gap:gap.id});
 assert.equal(v2.version,2);
 assert.equal((await selected(v2)).detail.delivery.basis.brief.version,pre.version);
 await assert.rejects(run('review',old));
 await assert.rejects(run('review',{...old,...await base(id)}));
 const yes={...await base(id),...v2,decision:'accepted',complete:finish,note:''};
 const key=randomUUID();
 await run('review',yes,key);await run('review',yes,key);
 assert.equal((await read(id)).item.status==='done',finish);
 assert.equal((await selected(v1)).current.note,'补齐税费表');
 assert.equal((await selected(v2)).history.length,1);
});

test('WB-D separate adoption, reject incomplete stage closure, preserve rejection and block second executor',async t=>{
 const {run,tasks:[id],base,read,write}=await fixture(t);
 const prepare=async recipient=>{
  const pre={...await base(id),recipient,keys:[],file:{name:'附件.txt',bytes:Buffer.from('限定附件').toString('base64')}};
  const preview=await run('preview',pre);
  const receipt=await run('prepare',{...pre,stamp:preview.stamp});
  const h=await run('snapshot',{id,...receipt});
  assert.equal(h.snapshot.contents[0].id,preview.snapshot.contents[0].id);
  return receipt.handoff;
 };
 const fact=async(handoff,kind)=>run('fact',{...await base(id),kind,handoff,evidence:'已核对'});
 await write(id,'交付报价并核对');
 const one=await prepare('甲');
 for(const kind of ['sent','received','accepted','started'])await fact(one,kind);
 await assert.rejects(prepare('乙'),/ACTIVE_EXECUTOR/);
 await write(id,'交付新报价并核对');
 const two=await prepare('甲');
 await fact(two,'sent');await fact(two,'received');
 assert.equal((await read(id)).chat.adoptedHandoffId,one);
 await fact(two,'adopted');
 assert.equal((await read(id)).chat.adoptedHandoffId,two);
 const report=await run('receive',{...await base(id),handoff:two,stage:true,title:'报价',text:'草案',source:'甲'});
 const selected={...await base(id),...report};
 await assert.rejects(run('review',{...selected,decision:'accepted',complete:true}));
 await run('review',{...selected,decision:'rejected',complete:false,note:'报价依据不符'});
 assert.equal((await run('delivery',{id,...report})).current.decision,'rejected');
 assert.notEqual((await read(id)).item.status,'done');
});

test('WB-D exact goal, four source ranges, stale editor and revoked body or export fail closed',async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const {emptyKnowledgeSnapshot}=await import('../../src/shared/knowledge-contracts.ts');
 const {dir,run,tasks:[id],read,base,write}=await fixture(t);
 async function seed(fn){
  const app=await startLocalHost({dataDir:join(dir,'space'),port:0,modelEnvironment:{},cloudEnvironment:{}});
  try{return await fn(app.management,()=>({workspaceId:app.workspace.id,operationId:randomUUID()}));}finally{await app.close();}
 }
 const source=randomUUID();
 const goal=await seed(async(c,op)=>{
  await c.knowledge.confirm({...op(),id:source,expectedRevision:0,expectedVersion:0,baseVersion:0,
   snapshot:{...emptyKnowledgeSnapshot(),name:'依据',body:'正文样本'},reason:''});
  return c.goals.write({...op(),action:'create',name:'目标',purpose:'选址',criterion:'完成核对',scope:'杭州',period:'本季'}).definition;
 });
 const group=await run('group',{name:'目标试验',goal:{goalId:goal.id,version:1},rows:[{name:'核对',owner:'王经理',linked:true}]});
 assert.equal((await run('caseView',group)).goal.id,goal.id);
 assert.equal((await read(group.tasks[0])).self.canComplete,false);
 const reference=(await run('sources')).items[0].reference;
 for(const range of [{kind:'full'},{kind:'excerpt',start:0,end:2},{kind:'summary',text:'摘要'},{kind:'metadata'}]){
  const m=await run('material',{reference,range});
  assert.equal(m.snapshot.range.kind,range.kind);
 }
 const old=await base(id);
 await write(id,'交付样本并核对',[{reference,range:{kind:'full'}}]);
 await assert.rejects(run('editDraft',{...old,body:'覆盖',materials:[]}),/REVISION_CONFLICT/);
 const pre={...await base(id),recipient:'甲',keys:[(await read(id)).current.materials[0].key]};
 const {stamp}=await run('preview',pre);
 const receipt=await run('prepare',{...pre,stamp});
 const sent={...await base(id),...receipt};
 assert.match((await run('export',sent)).text,/正文样本/);
 await seed((c,op)=>c.knowledge.management.write({...op(),id:source,action:'restrict',expectedRevision:1,expectedVersion:1,baseVersion:1,text:''}));
 await assert.rejects(run('export',sent),/OUTBOUND_BLOCKED/);
 await assert.rejects(run('fact',{...sent,kind:'sent',evidence:'提交'}),/OUTBOUND_BLOCKED/);
 await assert.rejects(run('preview',{...sent,recipient:'甲',keys:[]}),/OUTBOUND_BLOCKED/);
});

test('WB-D inspect actual attachments, including handoffs already prepared outside this desk',async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const {createHash}=await import('node:crypto');
 const {dir,run,tasks:[id],base,write}=await fixture(t);
 await write(id,'交付测算并核对');
 const pre={...await base(id),recipient:'甲',keys:[]};
 const bytes=Buffer.from('【内部背景】禁止外发，内部价格');
 const file={name:'公开.txt',bytes:bytes.toString('base64')};
 for(const op of ['preview','prepare']){
  await assert.rejects(run(op,{...pre,file}),/OUTBOUND_BLOCKED/);
  await assert.rejects(run(op,{...pre,file:{...file,name:'报告.pdf'}}),/OUTBOUND_BLOCKED/);
  await assert.rejects(run(op,{...pre,file:{...file,bytes:Buffer.from([255,0,25]).toString('base64')}}),/OUTBOUND_BLOCKED/);
 }
 // Seed a legacy handoff through the original Core to exercise the read side independently.
 const app=await startLocalHost({dataDir:join(dir,'space'),port:0,modelEnvironment:{},cloudEnvironment:{}});
 const workspaceId=app.workspace.id;
 let handoff;
 try{
  const saved=await app.contents.save({workspaceId,operationId:randomUUID(),name:file.name,sizeBytes:bytes.length,
   mediaType:'application/octet-stream',sha256:createHash('sha256').update(bytes).digest('hex'),representation:{kind:'original_bytes'}},bytes);
  const result=await app.management.collaboration.prepare({workspaceId,id,operationId:randomUUID(),expectedRevision:pre.rev,
   expectedCollaborationRevision:pre.collab,expectedBriefVersion:pre.version,kind:'initial',predecessorId:null,
   recipient:'甲',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[saved.content.id],requirementsConfirmed:true,note:''});
  handoff=result.handoff.id;
 }finally{await app.close();}
 const current={...await base(id),handoff};
 await assert.rejects(run('export',current),/OUTBOUND_BLOCKED/);
 for(const kind of ['exported','sent'])await assert.rejects(run('fact',{...current,kind,evidence:'声明'}),/OUTBOUND_BLOCKED/);
});
