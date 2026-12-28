import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {LinkScope,Method} from '../shared/personal-link.ts';
import type {RootCommands} from './root-commands.ts';
import {requestDigest,runOperation} from './reliable-operations.ts';
import {fields,requireLink,uid,type Input} from './link-work.ts';

type Grant={agent:string;epoch:string;range:string;scope:LinkScope};
type Row={line:string;name:string;body:string;date:string;strategy:string;strategyRev:number|null;method?:Method};
const contract='aurora.link-plan/1';
type Plan={contract:typeof contract;agent:string;range:string;id:string;revision:number;operation:string;
 digest:string;expires:number;rows:(Row&{create:string;attach:string})[]};
const fail=(code:string):never=>{throw Error(code)};
const text=(s:unknown,max:number)=>{
 requireLink(typeof s==='string'&&s.trim()&&s.length<=max&&!s.includes('\0'),'INVALID_INPUT');
 return s.trim();
};

// The connector may only stage a preview. The local owner page decides once.
// Each row has distinct server-assigned task and reference operation IDs.
export function linkPlans(db:DatabaseSync,w:string,actor:LocalActor,r:RootCommands,
 methods:(s:LinkScope)=>Method[],attach:(input:Input,check:()=>void,agent:string,scope:LinkScope)=>unknown){
 const previews=new Map<string,{epoch:string;plan:Plan}>();
 function stored(operation:string){
  const row=db.prepare('SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,actor.id,operation);
  if(row)return JSON.parse(String(row.result_json));
 }
 function find(operation:unknown){
  uid(operation);
  const saved=stored(operation);
  if(saved)requireLink(saved.contract===contract,'OPERATION_CONFLICT');
  const transient=previews.get(operation);
  const plan:Plan|undefined=saved??transient?.plan;
  requireLink(plan,'EXPIRED');
  return {plan,confirmed:!!saved,epoch:transient?.epoch};
 }
 function overview(id:string,scope:LinkScope){
  requireLink(scope.kind==='all'||scope.kind==='case'&&scope.id===id);
  const {item:{name,code,revision,status},definition:g}=r.goals.caseView(w,id);
  const strategies=r.strategies.view(w,id).strategies.filter(s=>s.state==='active').map(({id,name,revision,version})=>({id,name,revision,version}));
  const allowed=scope.kind==='case'&&scope.createInCase===true&&status!=='closed';
  return {item:{id,name,code,revision,status},strategies,allowed,methods:allowed?methods(scope):[],
   goal:g&&{id:g.id,version:g.version,name:g.name,criterion:g.criterion}};
 }
 function preview(a:Input,grant:Grant){
  fields(a,'op id operation revision rows');
  const {scope,agent,range,epoch}=grant,{id,operation,rows,revision}=a;
  uid(id);uid(operation);
  const view=overview(id,scope);
  requireLink(view.allowed);
  requireLink(view.item.revision===revision,'REVISION_CONFLICT');
  requireLink(Array.isArray(rows)&&rows.length>0&&rows.length<=12,'INVALID_INPUT');
  const seen=new Set<string>();
  const input=rows.map((v:Input):Row=>{
   fields(v,'line name body date strategy strategyRev method');
   const {line,date='',strategy='',strategyRev=null}=v;uid(line);
   requireLink(!seen.has(line),'INVALID_INPUT');seen.add(line);
   requireLink(typeof date==='string'&&(!date||/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date)),'INVALID_INPUT');
   requireLink(typeof strategy==='string'&&(strategy?typeof strategyRev==='number'&&view.strategies.some(s=>s.id===strategy&&s.revision===strategyRev):strategyRev===null),'REVISION_CONFLICT');
   const method=view.methods.find(m=>m.fingerprint===v.method);
   requireLink(v.method===undefined||method,'REVISION_CONFLICT');
   return {line,name:text(v.name,200),body:text(v.body,12000),date,strategy,strategyRev:typeof strategyRev==='number'?strategyRev:null,...(method?{method}:{})};
  });
  const digest=requestDigest(w,actor,{contract,id,operation,revision,agent,range,input,goal:view.goal});
  const old=previews.get(operation)?.plan??stored(operation);
  if(old){
   requireLink(old.contract===contract&&old.digest===digest,'OPERATION_CONFLICT');
   const draft=previews.get(operation);
   requireLink(!draft||draft.epoch===epoch&&draft.plan.expires>Date.now(),'EXPIRED');
  }
  else{
   for(const [k,v] of previews)if(v.plan.expires<=Date.now())previews.delete(k);
   requireLink(previews.size<64,'BUSY');
   const plan:Plan={contract,id,operation,revision,agent,range,digest,expires:Date.now()+600000,
    rows:input.map(row=>({...row,create:randomUUID(),attach:randomUUID()}))};
   previews.set(operation,{epoch,plan});
  }
  return {operation,digest};
 }
 function status(a:Input,g:Grant,check:()=>void,owner:boolean){
  const commit=owner&&a.op==='confirmPlan';
  fields(a,commit?'op id operation digest':'op id operation');
  const {plan:p,confirmed,epoch}=find(a.operation);
  const {id,operation,agent,range,digest,revision}=p;
  requireLink(g.agent===agent&&g.range===range&&a.id===id&&g.scope.kind==='case'&&g.scope.id===id&&g.scope.createInCase);
  requireLink(confirmed||epoch===g.epoch&&p.expires>Date.now(),'EXPIRED');
  if(a.op==='discardPlan'){
   requireLink(!confirmed,'REVISION_CONFLICT');
   previews.delete(operation);
   return {discarded:true};
  }
  const view=overview(id,g.scope);
  const tasks=r.list('task',w).filter(t=>t.caseId===id);
  const stale=!view.allowed||view.item.revision!==revision;
  if(commit){
   requireLink(p.rows.every(({method,create})=>!method||stored(create)||view.methods.some(m=>m.id===method.id&&m.version===method.version&&m.fingerprint===method.fingerprint)),'REVISION_CONFLICT');
   requireLink(digest===a.digest,'OPERATION_CONFLICT');
   requireLink(!stale,'REVISION_CONFLICT');
   check();
   runOperation(db,w,actor,operation,{contract,digest},()=>p,fail);
   previews.delete(operation);
  }
  let stop=false;
  const lines=p.rows.map(({create,attach:ref,method,...row})=>{
   const existing=stored(create);
   const duplicate=tasks.some(t=>t.name===row.name&&t.id!==existing?.id)||p.rows.some(v=>v.line!==row.line&&v.name===row.name);
   const permitted=method&&view.methods.find(m=>m.id===method.id&&m.version===method.version&&m.fingerprint===method.fingerprint);
   const result={...row,strategyName:view.strategies.find(s=>s.id===row.strategy)?.name,duplicate,...(permitted?{method:permitted}:{}),methodUnavailable:!!method&&!permitted};
   let taskId:string|undefined=existing?.id;
   if(existing)requireLink(existing.kind==='task'&&tasks.some(t=>t.id===taskId));
   try{
    if(!taskId&&commit&&!stop&&!result.methodUnavailable){
     check();
     taskId=r.createTask({workspaceId:w,caseId:id,operationId:create,name:row.name,expectedCaseRevision:revision,
      ...(row.date?{dueDate:row.date}:{}),...(row.strategy?{strategyId:row.strategy,expectedStrategyRevision:row.strategyRev!}:{}),
      initialBrief:{body:row.body,references:[],providedBy:''}}).id;
    }
    if(!taskId)return {...result,state:result.methodUnavailable?'blocked':'pending'};
    if(method&&!stored(ref)&&commit&&!stop&&permitted){
     attach({op:'attach',id:taskId,operation:ref,method:method.id,version:method.version,revision:0},check,agent,g.scope);
    }
    const entry=method&&stored(ref);
    return {...result,taskId,code:r.get('task',w,taskId).code,version:1,
     state:method&&!entry?.method?'reference':'committed'};
   }catch(e){
    check();
    const unknown=(e instanceof Error&&('code' in e?e.code:e.message)==='STORAGE_UNKNOWN')||!db.isOpen;
    stop=unknown;
    return {...result,taskId,state:unknown?'unknown':taskId?'reference':'failed'};
   }
  });
  check();
  return {operation,digest,lines,confirmed:confirmed||commit,stale,expires:p.expires,goal:view.goal};
 }
 function handle(a:Input,g:Grant,check:()=>void,owner=false){
  check();uid(a.id);
  if(a.op==='overview'){
   fields(a,'op id');
   const view=overview(a.id,g.scope);
   const recent=view.allowed?db.prepare("SELECT id FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.range')=? AND json_extract(result_json,'$.id')=? ORDER BY rowid DESC LIMIT 1").get(w,actor.id,contract,g.range,a.id):null;
   return {...view,recent:recent?.id};
  }
  if(a.op==='previewPlan')return preview(a,g);
  requireLink(a.op==='planStatus'||a.op==='discardPlan'||owner&&a.op==='confirmPlan');
  return status(a,g,check,owner);
 }
 return {handle,agentFor:(op:unknown)=>find(op).plan.agent};
}
