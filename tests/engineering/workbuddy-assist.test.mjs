import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID as uuid} from 'node:crypto';
import {localDesk} from '../../src/server/workbuddy-desk.ts';
import {proposal} from '../../src/server/workbuddy-panel.ts';

async function fixture(t){
 const base=realpathSync(mkdtempSync(join(tmpdir(),'wb-f-')));
 t.after(()=>rmSync(base,{recursive:true,force:true}));
 async function open(offer={mode:'desk'}){
  const call=localDesk(base,{text:'',date:'',ref:uuid(),...offer});
  await call({action:'enter'});
  return call;
 }
 const call=await open();
 const work=(op,args,key=uuid())=>call({action:'work',op,key,...args});
 const group=name=>work('group',{name,rows:[{name:'库存复核',linked:true}]});
 const east=await group('东仓'),west=await group('西仓');
 const id=east.tasks[0],other=west.tasks[0];
 const view=(id0=id)=>work('taskView',{id:id0});
 async function bind(){
  const v=await view();return {id,rev:v.item.revision,collab:v.chat.revision,version:v.current?.version??0,draft:v.draft?.revision??0};
 }
 const as=(op,extra={})=>call({action:'assist',op,id,...extra});
 const start=async()=>as('start',{...await bind(),materials:[],body:''});
 return {call,work,open,view,id,other,east,as,start,bind};
}

test('WB-F only inbound public proposals, no approval, identifiers or fabricated files',()=>{
 const reply=uuid(),text='用公开内容起草'.repeat(200);
 const p=proposal({mode:'draft',reply,text},false);
 assert.equal(p.text,text);assert.equal(p.reply,reply);
 assert.deepEqual(proposal(p,true),p);
 for(const bad of [{id:uuid()},{approved:true},{file:'x'},{reply:'伪造'},{text:'x'.repeat(12001)}])
  assert.equal(proposal({mode:'draft',reply,text,...bad},false),undefined);
 assert.equal(proposal({mode:'find',reply,text:'x'},false),undefined);
 assert.equal(proposal({mode:'report',text:'',missing:true},false).missing,true);
});

test('WB-F matching reply, permission withdrawal, second window, stop and late arrival',async t=>{
 const {id,other,view,as,start,open,call}=await fixture(t);
 const before=await view(other),a=await start();
 const receiver=await open({mode:'draft',reply:a.key,text:'真实候选示例'});
 await assert.rejects(receiver({action:'assist',op:'receive',id:other,key:a.key}));
 await receiver({action:'assist',op:'receive',id,key:a.key});
 assert.equal((await as('inspect',{key:a.key})).text,'真实候选示例');
 assert.deepEqual(await view(other),before);
 assert.equal((await view()).current.body,'');
 await as('drop',{key:a.key});
 await assert.rejects(receiver({action:'assist',op:'receive',id,key:a.key}));
 const b=await start();
 const late=await open({mode:'draft',reply:b.key,text:'迟到'});
 await as('stop',{key:b.key});
 await assert.rejects(late({action:'assist',op:'receive',key:b.key,id}));
 assert.equal((await as('inspect',{key:b.key})).state,'unknown');
 await as('drop',{key:b.key});
 const c=await start();
 await as('receive',{key:c.key,text:'保留的建议'});
 await call({action:'allowLocal',assets:[]});
 await assert.rejects(as('take',{key:c.key}));
 const stale=await start(),now=Date.now;
 try{
  Date.now=()=>now()+601000;
  await assert.rejects(as('receive',{key:stale.key,text:'迟到'}));
  assert.equal((await call({action:'refresh'})).pending.length,0);
 }finally{Date.now=now;}
 assert.equal((await view()).current.body,'');
});

test('WB-F fresh adoption and lost acknowledgement readback never replay a save',async t=>{
 const {id,view,as,start,bind,call,work}=await fixture(t);
 const a=await start();
 await as('receive',{key:a.key,text:'建议一'});
 const req={...await bind(),body:'建议一',materials:[],key:a.key};
 await as('publish',req);
 const found=await call({action:'receipt',key:a.key});
 assert.equal(found.state,'saved');assert.equal(found.id,id);
 assert.equal((await view()).current.version,2);
 const b=await start();
 await as('receive',{key:b.key,text:'建议二'});
 await work('publish',{...await bind(),body:'独立端人工修订',materials:[]});
 assert.equal((await as('inspect',{key:b.key})).conflict,true);
 await assert.rejects(as('publish',{...await bind(),key:b.key,materials:[],body:'建议二'}));
 assert.equal((await view()).current.body,'独立端人工修订');
 assert.equal((await call({action:'receipt',key:uuid()})).state,'unknown');
});

test('WB-F partial report bundle, exact retry only creates the missing follow-up, read is not done',async t=>{
 const {view,id,other,east,call,open,work,bind}=await fixture(t);
 const key=uuid(),before=await view(other);
 const request={action:'bundle',...await bind(),key,title:'库存回执',text:'已点验原文',source:'本人',reportVersion:0,
  knowledge:true,complete:true,follow:true,date:'2027-02-30',round:1};
 const partial=await call(request);
 assert.equal(partial.report.version,1);assert.ok(partial.knowledge.draftId);assert.equal(partial.complete,true);
 assert.equal(partial.failed,'follow');
 const resume=await open();
 const final=await resume({action:'resumeBundle',key,id,date:'2026-01-02'});
 assert.ok(final.follow);assert.equal(final.failed,undefined);
 assert.deepEqual(await resume({action:'resumeBundle',key,id,date:'2026-01-02'}),final);
 assert.equal((await view()).reports.length,1);
 assert.equal((await work('kList')).drafts.length,1);
 assert.deepEqual(await view(other),before);
 const group=()=>work('caseView',{id:east.id});
 const v=await group();assert.equal(v.nodes.length,1);
 const node=v.nodes[0];
 const seen={action:'reminder',id:east.id,node:node.id,round:1,version:node.version,choice:'read'};
 await resume({action:'enter'});
 assert.equal((await call({action:'enter'})).notify,false);
 await call({...seen,choice:'later'});
 assert.equal((await resume({action:'refresh'})).due.length,0);
 const now=Date.now;
 try{
  Date.now=()=>now()+3700000;
  assert.equal((await resume({action:'enter'})).notify,true);
  assert.equal((await resume({action:'enter'})).notify,false);
 }finally{Date.now=now;}
 await call(seen);
 assert.equal((await group()).nodes[0].state,'pending');
 assert.equal((await resume({action:'refresh'})).due.length,0);
 await work('nodeDone',{id:east.id,node:node.id,round:1,version:node.version,rev:v.item.revision});
 await assert.rejects(resume(seen));
});

test('WB-F changed selections and one-shot unbound cards require review before adoption',async t=>{
 const {as,bind,id,open,other,work}=await fixture(t);
 const saved=await bind();
 const j=await as('start',{...saved,materials:[{reference:{},range:{}}]});
 await as('receive',{key:j.key,text:'新建议'});
 assert.equal((await as('inspect',{key:j.key})).conflict,true);
 await assert.rejects(as('publish',{...saved,key:j.key,body:'新建议',materials:[]}));
 await as('drop',{key:j.key});
 const panel=await open({mode:'draft',text:'会话建议'});
 const a=await panel({action:'assist',op:'start',...saved,proposal:true});
 assert.equal((await as('inspect',{key:a.key})).conflict,true);
 await assert.rejects(as('publish',{...saved,key:a.key,body:'会话建议',materials:[]}));
 const b=await work('briefProof',{id:other});
 await assert.rejects(panel({action:'assist',op:'start',...b,proposal:true}),/OPERATION_CONFLICT/);
 assert.equal((await panel({action:'refresh'})).pending[0].id,id);
});

test('WB-F report retries require original evidence, identical keys cannot change inputs',async t=>{
 const {open,bind,id,view}=await fixture(t);
 const panel=await open({mode:'report',text:'合成原文'});
 const key=uuid(),request={action:'bundle',key,fromCard:true,...await bind(),reportVersion:0,title:'复核',source:'本人',text:''};
 await assert.rejects(panel(request));
 const r=await panel({action:'resumeBundle',key,id});
 assert.equal(r.failed,'report');
 assert.equal((await view()).reports.length,0);
 await assert.rejects(panel({...request,text:'换原文'}));
 assert.equal((await panel({action:'refresh'})).progress.length,0);
 await panel({...request,key:uuid(),text:'合成原文'});
 await assert.rejects(panel({...request,key:uuid(),reportVersion:1,text:'抢写'}),/OPERATION_CONFLICT/);
 assert.equal((await view()).reports.length,1);
});
