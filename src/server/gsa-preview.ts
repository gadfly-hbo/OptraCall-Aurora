import {randomUUID} from 'node:crypto';
import {reviewTree,type Impact,type Picks,type PreviewTask} from '../shared/gsa.ts';
import {workDay} from '../shared/daily.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {RootCommandError} from './root-commands.ts';
import type {AssistantAccess} from './assistant-tools.ts';
import type {collectSources} from './assistant-sources.ts';
import {digest} from './assistant-source-key.ts';
import {object} from './gsa-content.ts';

type Context=Awaited<ReturnType<typeof collectSources>>;
function invalid():never{throw new RootCommandError('INVALID_INPUT')}
function conflict():never{throw new RootCommandError('REVISION_CONFLICT')}
const name=(s:string)=>s.trim().normalize('NFKC').toLowerCase();

// Bind disclosure rights independently of mutable titles, dates and Case revisions.
export function planAccessStamp(api:AssistantAccess,c:string){
 const thread=api.assistant.read(c),p=api.assistant.policy.read();
 return digest([thread.target,thread.scope,p.epoch,api.processor?.(),api.modelSettings.read()?.revision]);
}
export interface PlanningPort {
 duty?:{self:import('../shared/self-completion-contracts.ts').SelfCompletionCommands['view'];
  preview:import('../shared/collaboration-contracts.ts').CollaborationCommands['preview']};
 decisions:import('./gsa-decisions.ts').Decisions;
 goals:Pick<import('../shared/goal-contracts.ts').GoalCommands,'list'|'state'>;
}

// The handler belongs to one local actor and generation. Retain only fingerprints,
// never an extra copy of a private draft, source, or planning conversation.
export function previewStore(api:AssistantAccess,w:string,port?:PlanningPort){
 const active=new Map<string,{key:string;basis:string;selection:string;until:number}>();
 function drop(c:string,key:unknown){
  if(!uuid(key))invalid();
  if(active.get(c)?.key===key)active.delete(c);
  return {dropped:true};
 }
 function preview(ctx:Context,revision:number,key:unknown,input:unknown):Impact{
  const d=ctx.gsa;
  if(!d?.reviewing||d.project(ctx.digest)||ctx.stale||ctx.locked)conflict();
  const c=d.conversation,target=d.target,tree=reviewTree(d.content.nodes!);
  const old=active.get(c),now=Date.now(),today=workDay();
  if(!object(input)||typeof key!=='string')invalid();
  if(key&&(!old||old.key!==key||old.until<=now)||!key&&Object.keys(input).length)conflict();
  const picks:Picks={},taken=new Set<string>();
  const choose=(id:string,options:{id:string}[])=>{
   if(!Object.hasOwn(input,id))return options.length?'':'new';
   const value=input[id];
   if(typeof value!=='string'||!options.length||value!=='new'&&(!options.some(o=>o.id===value)||taken.has(value)))invalid();
   if(value!=='new')taken.add(value);
   picks[id]=value;return value;
  };
  const rights=new Map(ctx.eligible.map(s=>[s.key,s]));
  const base=target?api.strategies.view(w,target.caseId):null;
  const linked=target?api.goals.caseView(w,target.caseId):null;
  if(target&&(!base||base.item.revision!==target.version||base.item.status==='closed'||linked?.item.revision!==target.version||
     !rights.has('case:'+target.caseId)))conflict();
  const definition=linked?.definition;
  // Local selector only. These options are not sources for the conversation.
  const alternatives=definition||!port?[]:port.goals.list(w).filter(g=>{
   if(!ctx.maySelectGoal('goal:'+g.id+':'+g.version))return false;
   const item=port.goals.state(w,g.id);
   return item.tracking==='active'&&!item.archived&&item.currentVersion===g.version;
  }).map(({id,name,version,criterion})=>({id,name,version,criterion}));
  const goalNode=tree.goal.nodeId;
  const selectedGoal=Object.hasOwn(input,goalNode)?choose(goalNode,alternatives):'new';
  const original={id:definition?.id??null,name:definition?.name??tree.goal.title,
   version:definition?.version??null,criterion:definition?.criterion??tree.goal.brief};
  const goal=alternatives.find(g=>g.id===selectedGoal)??original;
  const previous=target&&port?port.decisions.latest(target.caseId):null;
  const counts={new:0,reuse:0,reference:0,scheduled:0,unscheduled:0,pending:0};
  const strategies=tree.groups.map(({strategy:s})=>{
   const candidates=(base?.strategies??[]).filter(x=>x.state==='active'&&name(x.name)===name(s.title)&&
    rights.has('strategy:'+x.id+':'+x.version)).map(({id,name,version,revision,body})=>({id,name,version,revision,body}));
   const pick=choose(s.nodeId,candidates);
   if(!pick)counts.pending++;
   return {nodeId:s.nodeId,title:s.title,pick,candidates};
  });
  const hints=new Map<string,Map<string,string>>();
  for(const row of d.history){
   // A later change to the work itself supersedes the comparison. A date or
   // assignee adjustment alone must not silence the duplicate warning.
   for(const path of row.changed){
    const [node,field]=path.split('.');
    if(!field||['title','brief','parent','deliverable','acceptance'].includes(field))hints.delete(node!);
   }
   for(const hint of row.matches??[]){
    if(row.range!==ctx.digest||rights.get(hint.key)?.level!=='summary')conflict();
    const group=hints.get(hint.nodeId)??new Map<string,string>();
    group.set(hint.key,hint.reason);hints.set(hint.nodeId,group);
   }
  }
  const tasks=ctx.eligible.filter(s=>s.level==='summary'&&s.key.startsWith('task:')).map(s=>{
   const x=api.get('task',w,s.key.slice(5));
   if(JSON.parse(s.text).revision!==x.revision)conflict();
   return {key:s.key,x,title:name(x.name)};
  });
  const actions:Impact['actions']=d.content.nodes!.filter(n=>n.kind==='action').map(n=>{
   if(n.materials?.some(k=>rights.get(k)?.level!=='full'))conflict();
   const candidates:PreviewTask[]=[],title=name(n.title),same=hints.get(n.nodeId);
   for(const {key,x,title:current} of tasks){
    const reason=same?.get(key)??'';
    if(title!==current&&!reason)continue;
    const hand=api.collaboration.view(w,x.id);
    if(hand.item.revision!==x.revision)conflict();
    candidates.push({id:x.id,name:x.name,caseId:x.caseId,revision:x.revision,status:x.status,summary:x.summary,purpose:x.purpose,
     reason,sent:hand.handoffs.some(h=>h.state.send==='sent'),referenced:!!base?.references.some(r=>r.reference.taskId===x.id)});
   }
   const pick=choose(n.nodeId,candidates),selected=candidates.find(x=>x.id===pick);
   const effect=!pick?'pending':!selected?'new':target&&selected.caseId===target.caseId?'reuse':'reference';
   counts[effect]++;
   if(effect==='new')counts[n.day?'scheduled':'unscheduled']++;
   return {nodeId:n.nodeId,pick,effect,candidates};
  });
  if(Object.keys(picks).length!==Object.keys(input).length)invalid();
  const destination=base?{id:base.item.id,name:base.item.name,revision:base.item.revision}:null;
  const basis=digest([d.ownerBinding,d.revision,revision,ctx.digest,today,d.content,destination,original,alternatives,previous,
   strategies.map(s=>s.candidates),actions.map(a=>a.candidates)]);
  if(key&&old?.basis!==basis)conflict();
  const selection=digest(picks);
  const ticket=key&&old?.selection===selection?old:{key:randomUUID(),basis,selection,until:now+15*60_000};
  for(const [id,value] of active)if(value.until<=now)active.delete(id);
  active.set(c,ticket);
  const needsDate=d.content.nodes!.some(n=>actions.some(a=>a.nodeId===n.nodeId&&a.effect==='new')&&
   [n.day,n.due].some(date=>date&&date<today));
  return {goalNode,alternatives,needsDate,key:ticket.key,draftId:d.draftId,revision:d.revision,target:destination,goal,strategies,actions,picks,counts};
 }
 async function submit(ctx:Context,v:Impact,operationId:string,request:string,idle:()=>boolean){
  if(!port||v.counts.pending||!ctx.gsa||v.needsDate)conflict();
  const conversation=ctx.gsa.conversation;
  const chosen=v.goalNode&&v.picks[v.goalNode];
  const goal=!v.goal.id?'create':chosen?'current':'linked';
  const picks={...v.picks};
  if(v.goalNode)delete picks[v.goalNode];
  const {alternatives,goalNode,needsDate,...impact}=v;
  const keys=new Set(ctx.gsa.content.nodes!.flatMap(n=>v.actions.some(a=>n.nodeId===a.nodeId&&a.effect==='new')?n.materials??[]:[]));
  const materials=[...keys].map(key=>{
   const [,id,number]=key.split(':'),version=Number(number);
   if(!id||!ctx.eligible.some(s=>s.key===key&&s.level==='full'))conflict();
   return {kind:'knowledge' as const,workspaceId:w,id,version,fingerprint:api.knowledge.version(w,id,version).version.fingerprint};
  });
  const {decisions}=port;
  const plan=await decisions.prepare({conversation,operationId,range:ctx.digest,impact:{...impact,picks},goal,materials,request,accessStamp:planAccessStamp(api,conversation),
   previous:v.target?decisions.latest(v.target.id):null},()=>{
    ctx.verifyAccess();
    const ticket=active.get(conversation);
    return ticket?.key===v.key&&ticket.until>Date.now()&&idle();
   });
  plan.commit();
  active.delete(conversation);
  return decisions.submission(v.draftId,operationId,request)??conflict();
 }
 return {preview,drop,submit};
}
