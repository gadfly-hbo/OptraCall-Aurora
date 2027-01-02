import {beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {patchContent,reviewChange,validContent} from '../../src/server/gsa-content.ts';
import {suggestion} from '../../src/server/gsa-merge.ts';
import {actionDates} from '../../src/server/gsa-work.ts';
import {briefForAction} from '../../src/shared/gsa.ts';

beforeEach(t=>{
 assert('mock' in t);
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-02T12:00:00Z')});
});
const initial={intent:'门店试点',constraints:['触达需审批'],questions:[]};
const base={title:'核查',assignee:'本人',brief:'工作要求',due:''};
const outline={goal:'核对',strategies:[{title:'试点',actions:[
 {...base,mode:'self',dayOffset:1,key:'groups'},
 {...base,title:'拟定分组',mode:'handoff',recipient:'运营',dayOffset:2,due:'2028-03-05',after:['groups'],deliverable:'方案',acceptance:'按组核查'},
 {...base,title:'执行核对',mode:'handoff',condition:'审批与试点后',key:'receipt'},
 {...base,title:'复盘',mode:'self',condition:'次月快照可用后',after:['receipt']}
]}]};
const plan=()=>patchContent(initial,actionDates({outline},'2028-02-28'));
test('T07 A13 civil days, leap year, changing zone, deadlines and unresolved conditions',()=>{
 const original=process.env.TZ;
 try{
  process.env.TZ='Asia/Shanghai';
  const draft=plan(),[,,a,b,c,d]=draft.nodes!;
  process.env.TZ='America/Los_Angeles';
  assert.equal(validContent(draft),true);
  assert.deepEqual([a!.day,b!.day,c!.day,d!.day],['2028-02-29','2028-03-01',undefined,undefined]);
  assert.equal(b!.due,'2028-03-05');assert.deepEqual(b!.dependencies,[a!.nodeId]);
  assert.deepEqual(d!.dependencies,[c!.nodeId]);assert.equal(d!.condition,'次月快照可用后');
  assert.deepEqual(actionDates({edit:{dayOffset:1,dueOffset:3}},'2027-12-31'),{edit:{day:'2028-01-01',due:'2028-01-03'}});
  for(const patch of [{dayOffset:1.5},{dayOffset:1,day:'2028-01-01'},{dueOffset:-1}])
   assert.throws(()=>actionDates({edit:patch},'2027-01-31'));
 }finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original}
});
test('T07 A05/06/12 owner scope, no private note, exact materials, stable dependencies and protected fields',()=>{
 const draft=plan(),[g,,a,b]=draft.nodes!;
 const key='knowledge:'+randomUUID()+':1';
 const edit=(work:object,allowed=new Set<string>())=>reviewChange(draft,{type:'edit',nodeId:b!.nodeId,title:b!.title,parent:b!.parent,brief:b!.brief,work},false,allowed);
 const item=edit({condition:'私人意见',recipient:'李经理',materials:[key],scope:'task'},new Set([key]));
 const brief=briefForAction(item.nodes![3]!);
 assert.equal(brief.draftOnly,false);assert.equal(brief.body,'工作要求\n\n交付要求：方案\n验收方法：按组核查');
 assert.equal(briefForAction(b!).providedBy,'');
 assert.equal(briefForAction(b!).draftOnly,true);assert.equal(item.nodes![3]!.assignee,'本人');
 for(const work of [{day:'2027-02-29'},{due:'tomorrow'},{dependencies:[g!.nodeId]},{dependencies:[randomUUID()]},{dependencies:[b!.nodeId]},
  {dependencies:[a!.nodeId,a!.nodeId]},{mode:'self'},{scope:'task',acceptance:''},{materials:[key]},{scope:'public'},{providedBy:'人'.repeat(201)},{sent:true}])assert.throws(()=>edit(work));
 assert.throws(()=>patchContent(draft,{edit:{nodeId:a!.nodeId,dependencies:[b!.nodeId]}}));
 for(const change of [{scope:'task'},{materials:[key]},{day:'后天'},{due:'2028-02-31'}])
  assert.throws(()=>patchContent(draft,{edit:{nodeId:b!.nodeId,...change}}));
 const decision=suggestion(item,item,[b!.nodeId+'.recipient'],{edit:{nodeId:b!.nodeId,recipient:'运营'}},false);
 assert.equal(decision.options[0]?.field,'recipient');assert.deepEqual(decision.content,item);
 assert.throws(()=>patchContent(initial,{outline:{...outline,strategies:[{title:'试点',actions:[{...base,after:['missing']}]}]}}));
});

test('T07 rejects a newly entered past day or deadline, not an aged snapshot or unrelated change',()=>{
 const d=plan(),a=d.nodes![2]!;
 a.day='2020-02-29';a.due='2020-03-02';
 assert.equal(validContent(d),true);
 const edit=(work:object)=>reviewChange(d,{type:'edit',nodeId:a.nodeId,title:'修改名称',parent:a.parent,brief:a.brief,work},false);
 assert.equal(edit({}).nodes![2]!.day,a.day);
 for(const k of ['day','due']){
  assert.throws(()=>edit({[k]:'2020-02-28'}),/INVALID_INPUT/);
  assert.throws(()=>patchContent(d,{edit:{nodeId:a.nodeId,[k]:'2020-02-28'}}),/INVALID_INPUT/);
 }
});
test('T07 malformed proposal with mode and a null brief reports a definite validation error',()=>{
 assert.throws(()=>patchContent(initial,{outline:{goal:'检查',strategies:[{title:'复核',actions:[{...base,mode:'self',brief:null}]}]}}),/INVALID_INPUT/);
});

test('T16 03/18 one suggestion may revise distinct existing nodes, all or nothing',()=>{
 const current=plan(),[goal,,a,b]=current.nodes!,snapshot=structuredClone(current);
 const x={nodeId:a!.nodeId,title:'核对范围'},y={nodeId:b!.nodeId,brief:'仅补差异'};
 const valid=actionDates({edit:[x,{...y,dayOffset:1}],questions:['范围待核']},'2028-04-01');
 const result=suggestion(current,current,[],valid,false);
 assert.equal(result.content.nodes![2]!.title,x.title);assert.equal(result.content.nodes![3]!.brief,y.brief);
 assert.equal(result.content.nodes![3]!.day,'2028-04-02');
 assert.deepEqual(result.content.constraints,initial.constraints);
 assert.equal(result.options.length,0);assert.deepEqual(result.content.questions,['范围待核']);
 for(const bad of [{edit:[]},{edit:[x,x]},{edit:[x,{...y,nodeId:randomUUID()}]},
  {edit:[x,{...y,authorized:true}]},{edit:[x,{...y,title:''}]},{edit:[x,{...y,dependencies:[b!.nodeId]}]},
  {edit:[x,{...y,nodeId:goal!.nodeId}]},{edit:[x,y],constraints:[]},{edit:[x,y],choices:[x,y]},
  {edit:[x,y],matches:[]},{edit:[x,y],add:{...base,kind:'action',parent:b!.parent}},
  {edit:[x,{...y,scope:'task'}]},{edit:[x,{...y,materials:[]}]}])
  assert.throws(()=>suggestion(current,current,[],bad,true),/INVALID_INPUT/);
 assert.throws(()=>suggestion(current,current,[b!.nodeId+'.brief'],{edit:[x,y]},false));
 assert.throws(()=>patchContent(current,valid));
 assert.deepEqual(current,snapshot);
});

test('T16 06 a single proposed addition keeps the original validation and manual fields',()=>{
 const current=plan(),a=current.nodes![2]!;
 const item={kind:'action',parent:a.parent,title:'补验台账',mode:'self',dayOffset:1};
 const apply=(add:unknown)=>suggestion(current,current,[a.nodeId+'.assignee'],actionDates({add},'2028-04-01'),false);
 const added=apply([item]).content;
 assert.equal(added.nodes!.length,current.nodes!.length+1);
 assert.equal(added.nodes!.at(-1)!.day,'2028-04-02');
 assert.deepEqual(added.nodes!.slice(0,-1),current.nodes);
 for(const bad of [[],[item,item],[null],[{...item,scope:'task'}],[{...item,parent:randomUUID()}],[{...item,authorized:true}]])
  assert.throws(()=>apply(bad),/INVALID_INPUT/);
 assert.throws(()=>patchContent(current,{add:[item]}));
});

test('T16 06 singleton edit requires the same owner choice, even with a wrapper',()=>{
 const current=plan(),a=current.nodes![2]!;
 const edit={nodeId:a.nodeId,assignee:'拟议负责人'};
 const propose=(value:unknown)=>suggestion(current,current,[a.nodeId+'.assignee'],actionDates({edit:value},'2028-04-01'),false);
 const result=propose([edit]);
 assert.deepEqual(result,propose(edit));
 assert.equal(result.options.length,1);
 assert.deepEqual(result.content,current);
 assert.throws(()=>propose([[edit]]));
 assert.throws(()=>propose([edit,{nodeId:current.nodes![3]!.nodeId,title:'附带修改'}]));
});

test('O4 batch limit and conflicts at the end cannot leave a partially changed plan',()=>{
 const value=patchContent(initial,{outline:{goal:'归档',strategies:[{title:'分类',
  actions:Array.from({length:21},(_,i)=>({...base,title:'记录'+i}))}]}});
 const snapshot=structuredClone(value),rows=value.nodes!.slice(2);
 const edits=rows.map((n,i)=>({nodeId:n.nodeId,title:'调整'+i}));
 const revise=(edit:object[],manual:string[]=[])=>suggestion(value,value,manual,{edit},false);
 const legal=edits.slice(0,20);
 assert.equal(revise(legal).content.nodes![21]!.title,'调整19');
 assert.throws(()=>revise(edits));
 assert.throws(()=>revise(legal,[edits[19]!.nodeId+'.title']));
 assert.throws(()=>revise([{...edits[0],dependencies:[rows[1]!.nodeId]},{...edits[1],dependencies:[rows[0]!.nodeId]}]));
 assert.deepEqual(value,snapshot);
 const twin=structuredClone(value);twin.nodes![21]!.title=twin.nodes![20]!.title;
 assert.throws(()=>suggestion(twin,twin,[],{edit:legal},false));
});

test('O5 independent plan and deadline bind to the turn day without changing legacy snapshots',()=>{
 const single={title:'联系',due:''};
 assert(validContent({...initial,single}));
 const patch=actionDates({single:{title:'联系',dayOffset:1,dueOffset:6}},'2027-01-02');
 assert.deepEqual(patchContent(initial,patch).single,{title:'联系',day:'2027-01-03',due:'2027-01-08'});
 assert.deepEqual(patchContent(initial,actionDates({single:{title:'联系',dayOffset:1}},'2027-01-31')).single,{...single,day:'2027-02-01'});
 for(const day of [1,null,'2099-02-29','tomorrow'])assert(!validContent({...initial,single:{...single,day:day as string}}));
 assert.throws(()=>actionDates({single:{...single,dayOffset:1,day:''}},'2027-01-02'));
});
