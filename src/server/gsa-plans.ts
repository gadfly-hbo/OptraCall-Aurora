import type {Thread,Turn,Exchange} from '../shared/assistant.ts';
import type {PlanningPort} from './gsa-preview.ts';
import {RootCommandError} from './root-commands.ts';
import type {CasePlans,FormalNode,Duty,DutyChange} from '../shared/gsa.ts';
import type {AssistantAccess} from './assistant-tools.ts';
import type {Decisions} from './gsa-decisions.ts';
import {planAccessStamp} from './gsa-preview.ts';
import {collectSources} from './assistant-sources.ts';

type Transcript=(t:Thread,turns:Turn[])=>Promise<Exchange[]>;

// Read historical versions through their original authorization. Never put the
// private discussion into the shared Case, mail index or discovery projection.
export async function readPlans(api:AssistantAccess,w:string,store:Decisions,caseId:string,talk:string,history:Transcript):Promise<CasePlans>{
 const out:CasePlans={items:[],restricted:false};
 const plans=store.history(caseId,()=>true),checks:(()=>void)[]=[];
 if(!plans.length)return out;
 const view=api.strategies.view(w,caseId),goal=api.goals.caseView(w,caseId).definition;
 const tasks=new Map([...view.tasks.map(x=>x.item),...view.references.flatMap(x=>x.task.item?[x.task.item]:[])].map(t=>[t.id,t]));
 function current(n:typeof plans[number]['nodes'][number]):FormalNode['current']{
  if(n.kind==='goal')return goal?{title:goal.name,version:goal.version,due:'',status:''}:null;
  if(n.kind==='strategy'){
   const s=view.strategies.find(x=>x.id===n.id);
   return s?{title:s.name,version:s.version,due:'',status:s.state}:null;
  }
  const t=tasks.get(n.id);
  return t?{title:t.name,version:t.revision,due:t.dueDate??'',status:t.status}:null;
 }
 for(const row of plans){
  try{
   const {conversation:c,draftId,id,at,version,caseName}=row;
   const stamp=planAccessStamp(api,c),content=store.original(id,stamp);
   if(!content){out.restricted=true;continue}
   const thread=api.assistant.read(c),turns=api.assistant.turns(c).filter(t=>t.state==='done'&&t.range===row.range);
   const reads=turns.flatMap(t=>t.sources);
   const keys=new Set([...row.sources,...reads.map(s=>s.key)]);
   const ctx=await collectSources(api,w,thread,undefined,{conversation:c,draftId,content,keys});
   const eligible=new Map(ctx.eligible.map(s=>[s.key,s]));
   if(ctx.locked||!turns.length||row.sources.some(k=>!eligible.has(k)&&!(k.startsWith('goal:')&&ctx.maySelectGoal(k)))||
      reads.some(s=>!eligible.has(s.key)||!['case','strategy','task','focus','goal'].includes(s.key.split(':')[0]!)&&eligible.get(s.key)?.digest!==s.digest)){
    out.restricted=true;continue;
   }
   const check=()=>{
    ctx.verifyAccess();
    if(planAccessStamp(api,c)!==stamp||store.byDraft(draftId)!==id)throw Error('STALE');
   };
   check();
   const discussion=id===talk?(await history(thread,api.assistant.turns(c)))
    .filter(x=>turns.some(t=>t.operationId===x.operationId)).map(({question,answer})=>({question,answer})):undefined;
   check();checks.push(check);
   const sources=[...keys].flatMap(key=>{
    const s=eligible.get(key);
    return s?[{title:s.title,link:key.startsWith('knowledge:')?s.link:''}]:[];
   });
   const nodes=row.nodes.map(n=>({
    nodeId:n.nodeId,id:n.id,kind:n.kind,effect:n.effect,parent:n.parent,version:n.version,title:n.title,basis:n.basis,
    dependencies:n.dependencies,mode:n.mode,assignee:n.assignee,recipient:n.recipient,day:n.day,due:n.due,condition:n.condition,current:current(n)
   }));
   out.items.push({id,at,version,caseName,nodes,sources,constraints:content.constraints,questions:content.questions,...(discussion?{discussion}:{})});
  }catch{out.restricted=true}
 }
 for(const check of checks)check();
 if(api.get('case',w,caseId).revision!==view.item.revision)return {items:[],restricted:true};
 return out;
}
export async function planModes(api:AssistantAccess,w:string,store:Decisions,history:Transcript){
 const modes:Record<string,string>={},epoch=api.assistant.policy.read().epoch;
 let restricted=false;
 for(const id of store.submittedCases()){
  const result=await readPlans(api,w,store,id,'',history);
  restricted ||= result.restricted;
  for(const d of result.items)for(const n of d.nodes)
   if(n.kind==='action'&&n.effect==='new'&&n.current)modes[n.id]=n.mode;
 }
 for(const [id,e] of store.duties.log())if(Object.hasOwn(modes,id))modes[id]=e.change.mode;
 for(const id of Object.keys(modes))if(!modes[id])delete modes[id];
 if(epoch!==api.assistant.policy.read().epoch)return {restricted:true,modes:{}};
 return {restricted,modes};
}

function conflict():never{throw new RootCommandError('REVISION_CONFLICT')}
export async function planDuty(api:AssistantAccess,w:string,p:PlanningPort,caseId:string,id:string,history:Transcript,change:DutyChange|null){
 const port=p.duty,store=p.decisions;
 if(!port)conflict();
 async function source(){
  const result=await readPlans(api,w,store,caseId,'',history);
  for(const row of result.items){
   const n=row.nodes.find(x=>x.id===id&&x.effect==='new'&&x.kind==='action'&&x.current);
   if(n)return {n,decision:row.id};
  }
  throw new RootCommandError('FORBIDDEN');
 }
 const {n,decision}=await source();
 function current(){
  const t=api.get('task',w,id),parent=api.get('case',w,caseId);
  if(t.caseId!==caseId)conflict();
  const b=api.briefs.view(w,id),c=api.collaboration.view(w,id),self=port!.self(w,id);
  const prev=store.duties.log().get(id),last=prev?.change.operationId??'',revision=t.revision,version=b.current?.version??0;
  const key=store.duties.key(id,decision,revision,version,last);
  const mode=prev?.change.mode??n.mode,recipient=prev?.change.recipient??n.recipient;
  const prepared=prev?.change.kind==='prepare'&&version===prev.version&&revision===prev.revision;
  const canChange=parent.status!=='closed'&&self.qualification==='known_local'&&self.canComplete&&
   !c.priorHistoryUnknown&&!c.handoffs.length&&!c.requests.length&&!c.facts.length&&!!version;
  const s=b.current,d=b.draft;
  // A saved version retains an exact editor mirror. Only the formal body is checked here.
  const clean=!d||s&&d.baseVersion===version&&d.body===s.body&&d.providedBy===s.providedBy&&!d.reason&&
   JSON.stringify(d.references)===JSON.stringify(s.references)&&JSON.stringify(d.materials??[])===JSON.stringify(s.materials??[]);
  const canPrepare=canChange&&mode==='handoff'&&!prepared&&!!s?.body.trim()&&!!clean;
  const value:Duty={key,mode,recipient,prepared,version,last,canChange,canPrepare};
  return {value,revision,collaboration:c.revision,prev};
 }
 const {value,revision,collaboration,prev}=current();
 if(!change)return value;
 if(value.last===change.operationId){
  if(Object.entries(change).every(([k,v])=>prev!.change[k as keyof DutyChange]===v))return value;
  conflict();
 }
 if(!value.canChange||value.key!==change.key)conflict();
 if(change.kind==='prepare'){
  if(!value.canPrepare)conflict();
  await port.preview({id,workspaceId:w,operationId:change.operationId,expectedRevision:revision,expectedBriefVersion:value.version,
   expectedCollaborationRevision:collaboration,kind:'initial',predecessorId:null,recipient:change.recipient,visibility:'restricted',
   publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
  if((await source()).decision!==decision)conflict();
 }
 store.duties.save(id,decision,revision,value.version,value.last,change,()=>{
  const now=current().value;
  if(now.key!==change.key||!now.canChange||change.kind==='prepare'&&!now.canPrepare)conflict();
 });
 return current().value;
}
