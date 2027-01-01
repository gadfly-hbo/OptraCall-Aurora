import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor,CreateTaskInput} from '../shared/root-contracts.ts';
import type {GoalConfirm} from '../shared/goal-management-contracts.ts';
import type {KnowledgeSourceRef} from '../shared/knowledge-source-contracts.ts';
import type {CaseStrategy} from '../shared/case-strategy-contracts.ts';
import {briefForAction,complete,type Content,type Impact,type PlanNode} from '../shared/gsa.ts';
import {workDay} from '../shared/daily.ts';
import {realDate} from '../shared/calendar.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {createRootCommands,prepareComposition,RootCommandError} from './root-commands.ts';
import {validContent} from './gsa-content.ts';
import {digest} from './assistant-source-key.ts';

type KnowledgeRef=Extract<KnowledgeSourceRef,{kind:'knowledge'}>;
/** Host-only. Derived from the reviewed draft and live preview, never parsed from a client plan. */
export interface ObjectPlan {
 operationId:string;
 authorization?:string;
 content:Content;
 impact:Impact;
 goal:'create'|'current'|'linked';
 definition?:{purpose:string;scope:string;period:string;caliber:string;sources:KnowledgeRef[]};
 materials:KnowledgeRef[];
}
export interface ObjectBinding {
 nodeId:string;kind:PlanNode['kind'];id:string;version:number;revision:number;
 effect:'new'|'reuse'|'reference';operationId:string|null;
}
export interface ObjectReceipt {
 contract:'aurora.gsa-objects/1';decisionDigest?:string;operationId:string;caseId:string;caseRevision:number;bindings:ObjectBinding[];
}
function invalid():never{throw new RootCommandError('INVALID_INPUT')}
function conflict():never{throw new RootCommandError('REVISION_CONFLICT')}
function child(op:string,role:string,node:string){
 const h=digest(['gsa-objects/1',op,role,node]);
 return [h.slice(0,8),h.slice(8,12),'4'+h.slice(13,16),'8'+h.slice(17,20),h.slice(20,32)].join('-');
}
function compile(w:string,x:ObjectPlan){
 const {operationId,content,impact:v}=x;
 if(!uuid(operationId)||!uuid(v.draftId)||!uuid(v.key)||!Number.isSafeInteger(v.revision)||v.revision<1||
    !validContent(content)||!complete(content)||!['create','current','linked'].includes(x.goal))invalid();
 const nodes=content.nodes!,g=nodes.find(n=>n.kind==='goal')!;
 const strategies=nodes.filter(n=>n.kind==='strategy'),actions=nodes.filter(n=>n.kind==='action');
 const main=v.goal,create=x.goal==='create';
 if(!actions.length||strategies.length!==v.strategies.length||actions.length!==v.actions.length||
    nodes.some(n=>n.title.trim().length>200)||x.goal==='linked'&&!v.target)invalid();
 if(create?(main.id!==null||main.version!==null||main.name!==g.title||main.criterion!==g.brief||!g.brief.trim()):
    (!uuid(main.id)||!Number.isSafeInteger(main.version)||main.version!<1))invalid();
 const request=(role:string,id:string)=>({workspaceId:w,operationId:child(operationId,role,id)});
 const info=x.definition;
 if(info&&!create)invalid();
 const allowed=new Set(x.materials.map(m=>digest(m)));
 if(info?.sources.some(m=>!allowed.has(digest(m))))throw new RootCommandError('FORBIDDEN');
 const goal:GoalConfirm|undefined=create?{
  ...request('goal',g.nodeId),action:'create',name:g.title,purpose:info?.purpose??g.title,criterion:g.brief,
  scope:info?.scope??'',period:info?.period??'',reason:'',
  details:{kind:'qualitative',direction:null,target:null,unit:'',owner:'',caliber:info?.caliber??g.brief,source:'',confirmedBy:'',confirmedAt:null,sources:info?.sources??[]}
 }:undefined;
 const children=goal?[goal.operationId]:[];
 const dest=!v.target?request('case',g.nodeId):x.goal!=='linked'?request('link',g.nodeId):null;
 if(dest)children.push(dest.operationId);
 const taken=new Set<string>(),decided=new Set<string>();
 function choice<T extends {id:string}>(node:PlanNode,row:{nodeId:string;pick:string;candidates:T[]}){
  if(row.nodeId!==node.nodeId||!row.pick)invalid();
  if(row.candidates.length){
   if(!Object.hasOwn(v.picks,node.nodeId)||v.picks[node.nodeId]!==row.pick)invalid();
   decided.add(node.nodeId);
  }
  if(row.pick==='new')return null;
  const matches=row.candidates.filter(c=>c.id===row.pick);
  if(!uuid(row.pick)||matches.length!==1||taken.has(row.pick))invalid();
  taken.add(row.pick);
  return matches[0]!;
 }
 const groups=strategies.map((node,i)=>{
  const row=v.strategies[i]!,old=choice(node,row);
  if(row.title!==node.title||old&&!v.target)invalid();
  const op=old?null:request('strategy',node.nodeId);
  if(op)children.push(op.operationId);
  return {node,old,op};
 });
 const tasks:CreateTaskInput[]=[],today=workDay();
 const refs=new Map(x.materials.map(ref=>['knowledge:'+ref.id+':'+ref.version,ref]));
 if(refs.size!==x.materials.length||x.materials.some(ref=>ref.kind!=='knowledge'||ref.workspaceId!==w))invalid();
 const counts={new:0,reference:0,reuse:0,scheduled:0,unscheduled:0,pending:0};
 const entries=actions.map((node,i)=>{
  const row=v.actions[i]!,old=choice(node,row);
  const effect=!old?'new':v.target&&old.caseId===v.target.id?'reuse':'reference';
  if(effect!==row.effect||node.dependencies.some(id=>!actions.some(a=>a.nodeId===id)))invalid();
  counts[effect]++;
  const op=!old?request('task',node.nodeId):effect==='reference'&&!old.referenced?request('reference',node.nodeId):null;
  if(op)children.push(op.operationId);
  if(!old){
   if([node.due,node.day].some(date=>date&&!realDate(date)))invalid();
   counts[node.day?'scheduled':'unscheduled']++;
   const materials=(node.materials??[]).map(k=>({reference:refs.get(k)??invalid(),range:{kind:'full' as const}}));
   tasks.push({...op!,name:node.title,dueDate:node.due||null,
    initialBrief:{...briefForAction(node),references:[],materials}});
  }
  return {node,old,effect,op} as const;
 });
 if(decided.size!==Object.keys(v.picks).length||digest(counts)!==digest(v.counts))invalid();
 return {g,groups,entries,dest,today,plan:{operationId,request:{intent:digest(x)},children,...(goal?{goal}:{}),tasks}};
}

// T11 can persist indexes in the same transaction. This port is absent from RootCommands and Agent tools.
export async function preparePlanObjects(db:DatabaseSync,w:string,owner:LocalActor,input:ObjectPlan,permitted:()=>boolean){
 const x=structuredClone(input),v=x.impact,{g,groups,entries,dest,today,plan}=compile(w,x);
 const actor=structuredClone(owner),r=createRootCommands(db,w,actor);
 function check(){
  if(permitted()!==true)throw new RootCommandError('FORBIDDEN');
  if(workDay()!==today||entries.some(({old,node})=>!old&&[node.due,node.day].some(date=>date&&date<today)))conflict();
  const view=v.target?r.strategies.view(w,v.target.id):null;
  const linked=v.target?r.goals.caseView(w,v.target.id).definition:null;
  if(view&&(view.item.revision!==v.target!.revision||view.item.name!==v.target!.name||view.item.status==='closed'))conflict();
  if(!!linked!==(x.goal==='linked'))conflict();
  if(x.goal!=='create'){
   const goal=linked??r.goals.version(w,v.goal.id!,v.goal.version!,true);
   if(goal.id!==v.goal.id||goal.version!==v.goal.version||goal.name!==v.goal.name||goal.criterion!==v.goal.criterion)conflict();
  }
  const existing=new Map<string,CaseStrategy>();
  for(const {node,old} of groups)if(old){
   const s=view?.strategies.find(s=>s.id===old.id);
   if(!s||s.state!=='active'||s.version!==old.version||s.revision!==old.revision||s.name!==old.name||s.body!==old.body)conflict();
   existing.set(node.nodeId,s);
  }
  for(const {old} of entries)if(old){
   const t=r.get('task',w,old.id),h=r.collaboration.view(w,t.id);
   if(t.caseId!==old.caseId||t.revision!==old.revision||t.name!==old.name||t.status!==old.status||
    t.summary!==old.summary||t.purpose!==old.purpose||h.item.revision!==t.revision||
    old.sent!==h.handoffs.some(x=>x.state.send==='sent')||old.referenced!==!!view?.references.some(x=>x.reference.taskId===t.id))conflict();
  }
  return {view,existing};
 }
 if(db.isTransaction)invalid();
 if(!r.operationResult(w,x.operationId))check();
 const prepared=await prepareComposition(db,w,actor,plan);
 function commit(record?:(receipt:ObjectReceipt)=>void|string):ObjectReceipt{
  return prepared.commit(tx=>{
   const {view,existing}=check(),bindings:ObjectBinding[]=[];
   const goal=plan.goal?tx.confirmGoal().definition:r.goals.version(w,v.goal.id!,v.goal.version!,x.goal==='current');
   bindings.push({nodeId:g.nodeId,kind:'goal',id:goal.id,version:goal.version,revision:goal.revision,
    effect:plan.goal?'new':'reuse',operationId:plan.goal?.operationId??null});
   let item=view?.item??tx.createCase({...dest!,name:v.goal.name,mainGoal:{goalId:goal.id,version:goal.version,requireCurrent:true}});
   if(view&&dest)item=tx.linkGoal({...dest,caseId:item.id,expectedRevision:item.revision,unboundOnly:true,goalId:goal.id,version:goal.version}).item;
   for(const {node,op} of groups){
    if(op){
     const saved=tx.strategy({...op,action:'create',caseId:item.id,expectedCaseRevision:item.revision,name:node.title,body:node.brief});
     item=saved.item;
     existing.set(node.nodeId,saved.strategy);
    }
    const s=existing.get(node.nodeId)!;
    bindings.push({nodeId:node.nodeId,kind:'strategy',id:s.id,revision:s.revision,version:s.version,
     effect:op?'new':'reuse',operationId:op?.operationId??null});
   }
   for(const {node,old,op,effect} of entries){
    const s=existing.get(node.parent!)!;
    const t=old??tx.createTask(op!.operationId,{caseId:item.id,expectedCaseRevision:item.revision,strategyId:s.id,expectedStrategyRevision:s.revision});
    if(old&&op)item=tx.reference({...op,caseId:item.id,expectedCaseRevision:item.revision,taskId:t.id,action:'add'}).item;
    // Existing tasks may grant summary access only. Never load their body or personal copy.
    const version=Number(db.prepare('SELECT current_version FROM brief_documents WHERE workspace_id=? AND task_id=?').get(w,t.id)?.current_version??0);
    bindings.push({nodeId:node.nodeId,kind:'action',id:t.id,version,revision:t.revision,effect,operationId:op?.operationId??null});
   }
   const receipt:ObjectReceipt={contract:'aurora.gsa-objects/1',operationId:x.operationId,caseId:item.id,caseRevision:item.revision,bindings};
   const hash=record?.(structuredClone(receipt));
   if(hash!==undefined){
    if(typeof hash!=='string'||!/^[0-9a-f]{64}$/.test(hash))invalid();
    receipt.decisionDigest=hash;
   }
   return receipt;
  });
 }
 return {commit};
}
