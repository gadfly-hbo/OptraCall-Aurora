import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir,userInfo} from 'node:os';
import {join} from 'node:path';
import {localDesk} from '../../src/server/workbuddy-desk.ts';

async function fixture(t){
 const base=realpathSync(mkdtempSync(join(tmpdir(),'wb-e-')));
 t.after(()=>rmSync(base,{recursive:true,force:true}));
 const start=async()=>{
  const call=localDesk(base,{ref:randomUUID(),mode:'desk',text:'',date:''});
  const {workspaceId:w}=await call({action:'enter'});
  const run=(op,args={},key=randomUUID())=>call({action:'work',op,key,...args});
  return {w,call,run};
 };
 const {run,w,call}=await start();
 const task=async id=>{const v=await run('taskView',{id});return {id,rev:v.item.revision,collab:v.chat.revision,version:v.current.version,draft:v.draft?.revision??0};};
 const draft=(name,body,extra={})=>run('kSave',{name,body,scope:'门店',...extra});
 const confirm=async d=>{
  const {stamp}=await run('kCompare',d);
  return run('kConfirm',{...d,stamp});
 };
 const detail=k=>run('kView',{id:k.id,version:k.version});
 return {start,run,w,call,task,draft,confirm,detail,base};
}

test('WB-E private draft, stale writers, unchanged content, V3 references and V4/V5 revocation',async t=>{
 const {start,run,call,draft,confirm,detail,task}=await fixture(t);
 const d=await draft('选址标准','初版');
 const second=await start();
 assert.equal((await second.run('kDraft',d)).snapshot.body,'初版');
 assert.equal((await call({action:'refresh'})).assets.length,0);
 assert.equal((await run('kSearch',{q:'初版'})).items.length,0);
 const e=await draft('选址标准','门店口径',{...d});
 await assert.rejects(second.run('kSave',{...d,name:'抢写',body:'覆盖'}),/REVISION_CONFLICT/);
 const one=await confirm(e);
 assert.equal(one.version,1);
 assert.equal((await run('kList')).drafts.length,0);
 const revise=async(prev,body)=>confirm(await draft('选址标准',body,{target:prev}));
 const same=await revise(one,'门店口径');
 assert.equal(same.version,1);
 const v3=await revise(await revise(one,'第二版'),'第三版分时客流');
 assert.equal(v3.version,3);
 const ref=(await detail(v3)).reference;
 const {id}=await run('kTask',{reference:ref,name:'杭州旧任务',range:{kind:'excerpt',start:0,end:3}});
 assert.equal((await detail(v3)).usage.counts.tasks,0);
 const before=await run('taskView',{id});
 assert.equal(before.draft.materials[0].reference.version,3);
 await run('publish',{...await task(id),materials:[{reference:ref,range:{kind:'excerpt',start:0,end:3}}],body:'核对样本'});
 assert.equal((await detail(v3)).usage.counts.tasks,1);
 const v4=await revise(v3,'第四版'),ref4=(await detail(v4)).reference;
 await call({action:'allowLocal',assets:[ref4]});
 assert.equal((await call({action:'refresh'})).allowed.length,1);
 assert.equal((await call({action:'discoverLocal',taskId:id}))[0].version,4);
 const five=await revise(v4,'第五版');
 assert.deepEqual((await call({action:'refresh'})).allowed,[]);
 assert.deepEqual(await call({action:'discoverLocal',taskId:id}),[]);
 assert.equal((await run('taskView',{id})).current.materials[0].reference.version,3);
 assert.equal((await detail(v3)).usage.counts.tasks,1);
 const {reference}=await detail(five);
 await call({action:'allowLocal',assets:[reference]});
 await call({action:'allowLocal',assets:[]});
 assert.deepEqual((await call({action:'refresh'})).allowed,[]);
 assert.deepEqual(await call({action:'discoverLocal',taskId:id}),[]);
 await run('kManage',{...five,change:'retire',note:'新规则替代'});
 await assert.rejects(run('kTask',{reference,name:'越界新增',range:{kind:'metadata'}}));
 await assert.rejects(run('publish',{...await task(id),materials:[{reference:ref,range:{kind:'metadata'}}],body:'新引用'}));
 assert.equal((await detail(v3)).snapshot.body,'第三版分时客流');
});

test('WB-E report, source inheritance, immutable original and operation replay',async t=>{
 const {run,draft,confirm,detail,task}=await fixture(t);
 const k=await confirm(await draft('内部来源','仅本机'));
 const ref=(await detail(k)).reference;
 const {tasks:[id]}=await run('group',{name:'选址',rows:[{name:'研究',linked:true}]});
 await run('publish',{...await task(id),body:'交付研究',materials:[{reference:ref,range:{kind:'full'}}]});
 const r=await run('report',{...await task(id),title:'门店客流',source:'本人',text:'工作日分时统计'});
 const from={kind:'report',taskId:id,...r};
 const seed=await run('kSeed',{from});
 assert.equal(seed.body,'工作日分时统计');
 const d=await draft('新方法','重写的方法',{from});
 const {stamp}=await run('kCompare',d);
 const key=randomUUID(),m=await run('kConfirm',{...d,stamp},key);
 assert.deepEqual(await run('kConfirm',{...d,stamp},key),m);
 assert.equal((await run('taskView',{id})).self.canComplete,true);
 assert.equal((await detail(m)).origin.reportId,r.reportId);
 const child=await confirm(await draft('另存','新正文',{from:{kind:'knowledge',...m}}));
 await run('kManage',{...k,change:'restrict'});
 assert.equal((await detail(child)).limited,true);
 const childRef=(await detail(child)).reference;
 const {id:other}=await run('kTask',{reference:childRef,name:'仅本机草稿',range:{kind:'metadata'}});
 await run('publish',{...await task(other),body:'核对',materials:[{reference:childRef,range:{kind:'metadata'}}]});
 await assert.rejects(run('preview',{...await task(other),recipient:'乙',keys:[]}),/OUTBOUND_BLOCKED/);
 await assert.rejects(run('kTask',{name:'外发',reference:(await detail(child)).reference,range:{kind:'full'},external:true}));
 await assert.rejects(callModel());
 function callModel(){return run('kGrantModel',{id:k.id});}
 const x=await run('kSearch',{q:'新方法'});
 assert.ok(x.items.some(i=>i.id===m.id));
});


test('WB-E independent Host opens, backs up, restores and confirms the exact space draft with report originals',async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const {knowledgeNotebook}=await import('../../src/server/knowledge-notebook.ts');
 const {reports}=await import('../../src/server/space-reports.ts');
 const {base,run,task,draft,w,start}=await fixture(t);
 const {tasks:[id]}=await run('group',{name:'共用',rows:[{name:'早班',linked:true}]});
 const r=await run('report',{...await task(id),title:'客流',source:'本人',text:'早班记录',file:{name:'原件.bin',bytes:'AP8='}});
 const d=await draft('保存的草稿','早班观察方法',{from:{kind:'report',taskId:id,...r}});
 const owner='local:'+userInfo().uid;
 const host=await startLocalHost({dataDir:join(base,'space'),port:0,modelEnvironment:{},cloudEnvironment:{}});
 try{
  const book=()=>knowledgeNotebook(host.management,host.contents,w,owner);
  const before=await book().read(d.draftId,d.revision);
  assert.equal(before.input.snapshot.body,'早班观察方法');
  await assert.rejects(knowledgeNotebook(host.management,host.contents,w,'another').read(d.draftId,d.revision));
  const personal={contract:'aurora.personal/1',workspaceId:w,actorId:owner,revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'};
  async function transfer(action,file,headers={}){
   const result=await fetch(host.origin+'/api/workspace/backup/'+action,{method:'POST',headers:{Origin:host.origin,
    'X-Aurora-Request':'1','Content-Type':file?'application/octet-stream':'application/json',...headers},body:file??JSON.stringify(personal)});
   assert.equal(result.status,200,action);return result;
  }
  const archive=Buffer.from(await (await transfer('export')).arrayBuffer());
  const preview=await (await transfer('preview',archive)).json();
  assert.equal(preview.incoming.contents,4);
  await transfer('restore',archive,{'X-Aurora-Preview':preview.token,'X-Aurora-Confirm':'replace'});
  assert.deepEqual(await book().read(d.draftId,d.revision),before);
  assert.equal((await reports(host.contents,w,owner).get(id,r.version,r.reportId)).text,'早班记录');
  const receipt=await host.management.knowledge.confirm(before.input);
  assert.equal(receipt.version.snapshot.originals.length,2);
  assert.equal((await book().list()).drafts.length,0);
 }finally{await host.close();}
 await assert.rejects(run('kList'));
 const again=await start();
 const saved=(await again.call({action:'refresh'})).assets[0];
 const confirmed=await again.run('kView',{id:saved.id,version:1});
 assert.equal(confirmed.origin.reportId,r.reportId);
 assert.equal((await again.run('kOriginal',{id:saved.id,version:1,contentId:confirmed.snapshot.originals[1].id})).bytes,'AP8=');
});

test('WB-E aliases via real index when configured and keyword-only lookup offline',async t=>{
 const {run,draft,confirm}=await fixture(t);
 const item=await confirm(await draft('周转口径','库存与周转',{aliases:'周转频率'}));
 const found=await run('kSearch',{q:'周转频率',semantic:true});
 if(process.env.AURORA_SEMANTICA_PYTHON){
  assert.equal(found.semantic,'ready');
  assert.ok(found.items.some(x=>x.id===item.id));
 }else assert.equal(found.semantic,'not_connected');
 assert.equal((await run('kSearch',{q:'库存'})).items[0].id,item.id);
});

test('WB-E effective completion can be used without inventing a delivery, correction blocks stale adoption',async t=>{
 const {run,draft,confirm,task,detail}=await fixture(t);
 const {tasks:[id]}=await run('group',{name:'分析',rows:[{name:'汇总',linked:true}]});
 const parent=await confirm(await draft('原始资料','正式依据'));
 const {reference}=await detail(parent);
 await run('publish',{...await task(id),body:'原始要求',materials:[{reference,range:{kind:'full'}}]});
 await run('self',{...await task(id),note:'汇总方法'});
 const record=(await run('taskView',{id})).self.current;
 const from={kind:'self',taskId:id,record:record.id,version:record.taskRevision};
 const d=await draft('汇总','方法',{from});
 const before=await run('kCompare',d);
 assert.equal(before.limited,false);
 await run('kManage',{...parent,change:'restrict'});
 assert.equal((await run('kCompare',d)).limited,true);
 await assert.rejects(run('kConfirm',{...d,stamp:before.stamp}),/REVISION_CONFLICT/);
 const m=await confirm(d);
 assert.equal((await detail(m)).limited,true);
 assert.equal((await detail(m)).snapshot.outcomes[0].kind,'self');
 await run('undoSelf',{...await task(id),completion:record.id,reason:'缺数据'});
 assert.equal((await detail(m)).limited,true);
 await assert.rejects(run('kSeed',{from}));
});

test('WB-E unparsed files stay original-only until authored, no swapped file or stale overwrite',async t=>{
 const {run,draft,confirm,detail}=await fixture(t);
 const file={name:'同名.bin',bytes:'AP8='};
 const raw=await draft('合同扫描件','',{from:{kind:'file'},file});
 const saved=await run('kDraft',raw);
 assert.equal(saved.snapshot.body,'');
 assert.equal(saved.originals.length,1);
 await assert.rejects(run('kCompare',raw));
 const written=await draft('合同扫描件','仅本人核对的段落',{...raw});
 const alternate=await draft('异地核对','另一份解释',{...raw,fork:true});
 assert.notEqual(alternate.draftId,raw.draftId);
 const ready=await confirm(written);
 const fileId=(await detail(ready)).snapshot.originals[0].id;
 assert.equal((await run('kOriginal',{...ready,contentId:fileId})).bytes,file.bytes);
 const other=await confirm(await draft('另一份','无关',{from:{kind:'file'},file:{...file,bytes:'AQI='}}));
 await assert.rejects(run('kOriginal',{...ready,contentId:(await detail(other)).snapshot.originals[0].id}));
 const quote=await draft('片段','用户选段',{from:{kind:'dialog'}});
 const quoted=await confirm(await draft('片段','个人理解',{...quote}));
 assert.equal((await detail(quoted)).snapshot.originals.length,1);
});

test('WB-E only effective accepted delivery can seed a method, preserves acceptance facts',async t=>{
 const {run,task,draft,confirm,detail}=await fixture(t);
 const {tasks:[id]}=await run('group',{name:'选址',rows:[{name:'成本',linked:true}]});
 await run('publish',{...await task(id),body:'交付测算并核对',materials:[]});
 const req={...await task(id),recipient:'财务',keys:[]};
 const hand=await run('prepare',{...req,stamp:(await run('preview',req)).stamp});
 for(const kind of ['sent','received','accepted','started'])await run('fact',{...await task(id),...hand,kind,evidence:'合成'});
 const delivery=await run('receive',{...await task(id),...hand,title:'计算结果',text:'测算过程',source:'财务'});
 const from={kind:'delivery',taskId:id,...delivery};
 await assert.rejects(run('kSeed',{from}));
 await run('review',{...await task(id),...delivery,decision:'accepted',note:'核对无误',complete:false});
 const before=await task(id);
 const method=await confirm(await draft('税费方法','测算说明',{from}));
 const saved=await detail(method);
 assert.equal(saved.snapshot.outcomes[0].record,delivery.deliveryId);
 assert.equal(saved.snapshot.sources[0].reference.version,delivery.version);
 assert.deepEqual(await task(id),before);
});

test('WB-E agreement retains its exact sources after revision, restricts derivatives and handoff',async t=>{
 const {base,run,task,draft,confirm,detail,w,call}=await fixture(t);
 const old={id:randomUUID(),version:1};
 const parent=await confirm(await draft('内部依据','原始依据'));
 const {reference}=await detail(parent);
 const {id:caseId,tasks:[id]}=await run('group',{name:'约定',rows:[{name:'核实',linked:true}]});
 const {openWorkspaceStore}=await import('../../src/server/storage.ts');
 const store=openWorkspaceStore(join(base,'space'));
 try{
  const c=store.forActor({kind:'local',id:'local:'+userInfo().uid,name:userInfo().username});
  const save=(expectedVersion,materials)=>c.casePlanning.writeWithMaterials({workspaceId:w,operationId:randomUUID(),caseId,
   expectedRevision:c.get('case',w,caseId).revision,expectedRound:1,action:'save_agreement',expectedVersion,
   content:expectedVersion?'第二版':'原始依据',materials});
  const {record}=await save(0,[{reference,range:{kind:'full'}}]);
  const {emptyKnowledgeSnapshot}=await import('../../src/shared/knowledge-contracts.ts');
  await c.knowledge.confirm({workspaceId:w,id:old.id,operationId:randomUUID(),expectedVersion:0,expectedRevision:0,
   baseVersion:0,reason:'',snapshot:{...emptyKnowledgeSnapshot(),name:'存量知识',body:'原始依据',
    materials:[{reference:{kind:'case_planning',workspaceId:w,caseId,recordId:record.id,version:1},range:{kind:'full'}}]}});
  await save(1,[]);
 }finally{store.close();}
 const agreement=(await run('caseView',{id:caseId})).agreement;
 assert.equal(agreement.version,2);
 const ref={kind:'case_planning',workspaceId:w,caseId,recordId:agreement.id,version:1};
 await run('publish',{...await task(id),body:'核实数据',materials:[{reference:ref,range:{kind:'full'}}]});
 const oldRef=(await detail(old)).reference;
 await call({action:'allowLocal',assets:[oldRef]});
 const selected=(await run('taskView',{id})).current.materials[0];
 const preview=async()=>run('preview',{...await task(id),recipient:'合成',keys:[selected.key]});
 assert.match((await preview()).snapshot.materials[0].body,/原始依据/);
 const r=await run('report',{...await task(id),title:'报告',text:'原始依据',source:'本人'});
 const d=await draft('提炼','新说明',{from:{kind:'report',taskId:id,...r}});
 const before=await run('kCompare',d);
 await run('kManage',{...parent,change:'restrict'});
 await assert.rejects(preview(),/OUTBOUND_BLOCKED/);
 assert.equal((await detail(old)).limited,true);
 assert.equal((await run('kSearch',{q:'存量知识'})).items.find(x=>x.id===old.id).limited,true);
 assert.deepEqual(await call({action:'discoverLocal',taskId:id}),[]);
 await assert.rejects(call({action:'allowLocal',assets:[oldRef]}),/FORBIDDEN/);
 const copy=await confirm(await draft('另存存量','改写',{from:{kind:'knowledge',...old}}));
 assert.equal((await detail(copy)).limited,true);
 await assert.rejects(call({action:'allowLocal',assets:[(await detail(copy)).reference]}),/FORBIDDEN/);
 await assert.rejects(run('kConfirm',{...d,stamp:before.stamp}),/REVISION_CONFLICT/);
 assert.equal((await run('kCompare',d)).limited,true);
 const result=await detail(await confirm(d));
 assert.equal(result.limited,true);
 assert.equal(result.snapshot.sources[0].reference.id,parent.id);
});

test('WB-E independent starts, explicit two-version discovery and withdrawal',async t=>{
 const {call,draft,confirm,detail,start}=await fixture(t);
 const first=await call({action:'refresh'});
 assert.deepEqual([first.tasks.length,first.cases.length,first.assets.length],[0,0,0]);
 const task=await call({action:'note',name:'南京调研',date:'',key:randomUUID()});
 const a=await confirm(await draft('南京调研','客流数据'));
 const b=await confirm(await draft('公开说明','来源范围'));
 const again=await start(),view=await again.call({action:'refresh'});
 assert.deepEqual([view.tasks.length,view.cases.length,view.assets.length],[1,0,2]);
 assert.equal(view.tasks[0].caseId,null);
 assert.equal((await detail(a)).usage.counts.tasks,0);
 const discover=()=>again.call({action:'discoverLocal',taskId:task.id});
 await again.run('kSearch',{q:'客流数据'});
 assert.deepEqual(await discover(),[]);
 await call({action:'allowLocal',assets:[(await detail(a)).reference,(await detail(b)).reference]});
 const chosen=await discover();
 assert.deepEqual(chosen.map(x=>x.id),[a.id,b.id]);
 assert.equal(chosen[0].match,'南京');
 await confirm(await draft('另一个资料','不自动选入'));
 assert.equal((await discover()).length,2);
 await call({action:'allowLocal',assets:[]});
 assert.deepEqual(await discover(),[]);
 assert.equal((await detail(a)).usage.counts.tasks,0);
});

test('WB-E built optional semantic entry resolves its schemas and the pinned worker',async t=>{
 const {buildWorkBuddy}=await import('../../scripts/build-workbuddy.mjs');
 const {pathToFileURL}=await import('node:url');
 const {readFileSync}=await import('node:fs');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'wb-e-build-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 await buildWorkBuddy(dir);
 const mod=await import(pathToFileURL(join(dir,'dist/server/semantica/index.mjs')));
 assert.equal(typeof mod.createSemanticIndex,'function');
 assert.deepEqual(readFileSync(join(dir,'dist/scripts/semantica/worker.py')),readFileSync('scripts/semantica/worker.py'));
});
