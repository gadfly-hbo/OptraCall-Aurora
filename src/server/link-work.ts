import {linkedMethods} from './link-methods.ts';
import {linkedLocal} from './linked-local.ts';
import {linkPlans} from './link-plan.ts';
import {buddyOutbox} from './buddy-outbox.ts';
import {address} from './dispatch-files.ts';
import {linkedRound} from './linked-round.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {LinkScope,Method,MethodKey,Note} from '../shared/personal-link.ts';
import {runOperation} from './reliable-operations.ts';
import type {RootCommands} from './root-commands.ts';

export type Input=Record<string,unknown>;
export function requireLink(value:unknown,reason='FORBIDDEN'):asserts value{
 if(!value)throw Error(reason);
}
export function fields(input:Input,names:string){
 const allowed=names.split(' ');
 requireLink(Object.keys(input).every(k=>allowed.includes(k)),'INVALID_INPUT');
}
export function uid(v:unknown):asserts v is string{
 requireLink(typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v),'INVALID_INPUT');
}
const contract='aurora.link-entry/1';
type Entry={contract:typeof contract;rejected?:string;task:string;agent:string;revision:number;at:string;note?:Note;method?:MethodKey&{fingerprint:string}};

// The append-only operation receipt is the entry. One transaction, including on retries.
export function linkWork(db:DatabaseSync,w:string,actor:LocalActor,r:RootCommands,contents:ContentCommands){
 const local=linkedLocal(db,w,actor,r,contents);
 const rounds=linkedRound(db,w,actor,r,contents);
 function getMethod(id:string,version:number,pinned=false,desktop=false):Method|undefined{
  const {state,restricted,item}=r.knowledge.management.view(w,id,version);
  if(restricted||state.archived||state.retired||state.outboundBlocked||!pinned&&item.currentVersion!==version)return;
  const {snapshot,fingerprint}=r.knowledge.version(w,id,version).version;
  if(snapshot.category!=='方法知识')return;
  return {id,version,name:snapshot.name,summary:snapshot.summary,fingerprint,...(desktop?{scope:snapshot.scope}:{})};
 }
 function methods(scope?:LinkScope,pinned=false){
  if(scope)return scope.methods.flatMap(m=>getMethod(m.id,m.version,pinned)??[]);
  const out:Method[]=[];
  for(let offset:number|null=0;offset!==null;){
   const page=r.knowledge.directory(w,{category:'方法知识',offset,limit:50});
   for(const k of page.items){
    const method=getMethod(k.id,k.currentVersion,false,true);
    if(method)out.push(method);
   }
   offset=page.nextOffset;
  }
  return out;
 }
 function scopeFor(input:unknown,previous?:LinkScope):LinkScope{
  requireLink(input&&typeof input==='object');
  fields(input as Input,'kind id methods recipient outgoing createInCase submitLocal');
  const {kind,id,methods:selected}=input as LinkScope;
  if(kind==='all')requireLink(id==='');
  else{requireLink(kind==='case'||kind==='task');uid(id);r.get(kind,w,id)}
  requireLink(Array.isArray(selected)&&selected.length<=100);
  const recipient=(input as LinkScope).recipient;
  const outgoing=(input as LinkScope).outgoing;
  requireLink(outgoing===undefined||outgoing===true&&!!recipient);
  const {createInCase,submitLocal}=input as LinkScope;
  requireLink(createInCase===undefined||createInCase===true&&kind==='case');
  requireLink(submitLocal===undefined||submitLocal===true);
  return {kind,id,...(submitLocal?{submitLocal}:{}),...(createInCase?{createInCase}:{}),...(outgoing?{outgoing}:{}),...(recipient===undefined?{}:{recipient:address(recipient).toLowerCase()}),methods:selected.map(m=>{
   uid(m.id);requireLink(getMethod(m.id,m.version,previous?.methods.some(k=>k.id===m.id&&k.version===m.version)));return {id:m.id,version:m.version};
  })};
 }
 function permitted(scope:LinkScope|undefined,t:{id:string;caseId:string|null}){
  return !scope||scope.kind==='all'||(scope.kind==='task'?scope.id===t.id:scope.id===t.caseId);
 }
 function choice({id,caseId,code,name,status,revision}:{id:string;caseId:string|null;code:string;name:string;status:string;revision:number}){
  const parent=caseId?r.get('case',w,caseId):null;
  return {id,caseId,code,name,status,taskRevision:revision,group:parent?.name??'',groupCode:parent?.code??''};
 }
 function entries(id:string){
  return db.prepare("SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.task')=? ORDER BY rowid")
   .all(w,actor.id,contract,id).map(row=>JSON.parse(String(row.result_json)) as Entry);
 }
 function visibleRefs(rows:Entry[],scope?:LinkScope){
  return rows.flatMap(e=>{
   const k=e.method;
   if(!k||scope&&!scope.methods.some(m=>m.id===k.id&&m.version===k.version))return [];
   const m=getMethod(k.id,k.version,true);
   return m?.fingerprint===k.fingerprint?[m]:[];
  });
 }
 function references(id:string,scope?:LinkScope){
  return visibleRefs(entries(id),scope);
 }
 // A provision is not an endorsement. Only an explicit adoption on the exact
 // submission can be related to the current decision on that delivery.
 function usage(task:string,m:Method){
  const rows=db.prepare(`SELECT json_extract(result_json,'$.deliveryOperation') delivery
   FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.task')=?
    AND json_extract(result_json,'$.contract') IN ('aurora.link-local/1','aurora.link-provided/1')
    AND EXISTS(SELECT 1 FROM json_each(result_json,'$.methods') WHERE value=?)`).all(w,actor.id,task,m.fingerprint);
  const adopted=rows.filter(x=>x.delivery);
  if(!adopted.length)return rows.length?'provided':'referenced';
  const source=r.knowledge.version(w,m.id,m.version).version.snapshot.outcomes?.some(o=>o.taskId===task);
  if(!source&&adopted.some(x=>db.prepare(`SELECT 1 FROM delivery_versions d
   WHERE d.workspace_id=? AND d.task_id=? AND d.operation_id=?
   AND NOT EXISTS(SELECT 1 FROM delivery_versions n WHERE n.workspace_id=d.workspace_id AND n.task_id=d.task_id AND n.replaces_id=d.delivery_id AND n.replaces_version=d.version)
   AND (SELECT decision FROM delivery_reviews v WHERE v.workspace_id=d.workspace_id AND v.task_id=d.task_id AND v.delivery_id=d.delivery_id AND v.version=d.version ORDER BY task_revision DESC LIMIT 1)='accepted'`).get(w,task,String(x.delivery))))return 'accepted';
  return 'adopted';
 }
 // A completed task alone does not prove acceptance of a particular delivery.
 function outcome(id:string,agent:string,recipient:string){
  const v=r.collaboration.view(w,id),round=v.currentHandoffId;
  if(!round||v.adoptedHandoffId!==round)return;
  if(v.nativeMail){
   const own=db.prepare(`SELECT 1 FROM root_operations WHERE workspace_id=? AND actor_id=?
    AND json_extract(result_json,'$.contract')='aurora.buddy-dispatch/1' AND json_extract(result_json,'$.task')=?
    AND json_extract(result_json,'$.round')=? AND json_extract(result_json,'$.agent')=? AND json_extract(result_json,'$.from')=?`)
    .get(w,actor.id,id,round,agent,recipient);
   if(!own)return;
  }else{
   const sent=r.dispatchDirectory.sends(w,id,round)[0];
   if(!sent?.registered||sent.outcome?.state!=='accepted')return;
   const {relay,to}=sent.intent;
   if(relay?relay.agent!==agent||relay.recipient!==recipient:to.toLowerCase()!==recipient)return;
  }
  const rows=r.deliveries.list(w,id).deliveries.filter(d=>d.handoffId===round&&!d.supersededBy&&d.kind==='final');
  if(rows.length!==1)return;
  const d=rows[0]!,decision=r.acceptance.view(w,id,d.id,d.version).current?.decision;
  const text=decision==='accepted'?(v.item.status==='done'?'已通过并完成':'本份已通过'):
   decision==='supplement'?'需要补交':decision==='rejected'?'未通过':'待本人验收';
  return text+' · 交付 V'+d.version+' · 详情见独立端';
 }
 function removed(scope:LinkScope,next:LinkScope,prior:string[]=[]){
  const unseen=new Set(prior);
  for(const t of r.list('task',w)){
   if(!permitted(next,t)){unseen.delete(t.id);continue}
   if(permitted(scope,t)&&references(t.id,scope).some(v=>!next.methods.some(m=>m.id===v.id&&m.version===v.version)))unseen.add(t.id);
  }
  return [...unseen];
 }
 function execute(a:Input,check:()=>void,agent:string,scope?:LinkScope,native=true,removedFrom:string[]=[],history=false){
  check();
  const allowedChoice=(task:Parameters<typeof choice>[0])=>choice(scope?.kind==='task'?{...task,caseId:null}:task);
  if(a.op==='locate'){
   fields(a,'op from to subject folder');
   requireLink(native&&scope?.recipient);
   const matches=r.list('task',w).filter(t=>permitted(scope,t)&&rounds.matches(t.id,agent,scope.recipient!,a));
   return matches.length===1?{match:matches[0]!.id}:matches.length?{ambiguous:true}:{};
  }
  if(a.op==='list'){
   fields(a,'op q offset');
   const q=a.q??'';requireLink(typeof q==='string'&&q.length<=100);
   const offset=a.offset??0;requireLink(typeof offset==='number'&&Number.isSafeInteger(offset)&&offset>=0);
   const tasks=r.list('task',w).filter(t=>permitted(scope,t)&&t.name.includes(q.trim()));
   const limit=scope?50:tasks.length;
   return {tasks:tasks.slice(offset,offset+limit).map(allowedChoice),next:offset+limit<tasks.length?offset+limit:null};
  }
  const {id,op,operation,revision}=a;uid(id);
  if(op==='usage'){
   fields(a,'op id version');
   const version=a.version;
   requireLink(typeof version==='number'&&(!scope||scope.methods.some(m=>m.id===id&&m.version===version)));
   const method=getMethod(id,version,true);requireLink(method);
   const ids=new Set(db.prepare("SELECT json_extract(result_json,'$.task') task FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.method.id')=? AND json_extract(result_json,'$.method.version')=? AND json_extract(result_json,'$.method.fingerprint')=?")
    .all(w,actor.id,contract,id,version,method.fingerprint).map(row=>String(row.task)));
   return {tasks:r.list('task',w).filter(t=>permitted(scope,t)&&ids.has(t.id)).map(t=>({...allowedChoice(t),use:usage(t.id,method)}))};
  }
  const task=r.get('task',w,id);
  requireLink(permitted(scope,task));
  if(op==='methods'){
   fields(a,'op id');
   const active=methods(scope);
   const historical=history?methods(scope,true).filter(x=>!active.some(m=>m.fingerprint===x.fingerprint)):[];
   return {methods:active,...(historical.length?{historical}:{})};
  }
  if(op==='read'){
   fields(a,'op id');
   const rows=entries(id),brief=r.briefs.view(w,id).current;
   const notes=rows.flatMap(e=>e.note??[]);
   const recent=scope?undefined:db.prepare("SELECT id,result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.task')=? ORDER BY rowid DESC LIMIT 10")
    .all(w,actor.id,contract,id).map(row=>{
     const e=JSON.parse(String(row.result_json)) as Entry;
     return {operation:String(row.id),from:e.agent==='desktop'?'独立端':'Buddy',at:e.at,state:e.rejected?'rejected':'committed'};
    });
   const refs=visibleRefs(rows,scope);
   const round=(scope?.recipient?rounds.inspect(id,agent,scope.recipient,native):undefined)??
    (scope?.submitLocal?local.inspect(id,agent):undefined);
   const result=!round&&scope?.outgoing&&scope.recipient?outcome(id,agent,scope.recipient):undefined;
   const unavailable=rows.some(e=>e.method&&(!scope||removedFrom.includes(id)||scope.methods.some(m=>m.id===e.method!.id&&m.version===e.method!.version))&&!refs.some(m=>m.fingerprint===e.method!.fingerprint));
   return {...allowedChoice(task),...(unavailable?{unavailable:true}:{}),...(round?{round}:{}),...(result?{outcome:result}:{}),recent,brief:brief?.body??'',version:brief?.version??0,notes,refs,revision:notes.length,refRevision:refs.length};
  }
  uid(operation);
  if(op==='result'){
   fields(a,'op id operation');
   const result=scope?.submitLocal&&local.prior(id,agent,operation)||scope?.recipient&&rounds.prior(operation,agent,id,scope.recipient);
   if(result)return result;
   const row=db.prepare('SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,actor.id,operation);
   const e=row&&JSON.parse(String(row.result_json)) as Entry;
   return e?.contract===contract&&e.task===id&&(!scope||e.agent===agent)?e.rejected?{state:'rejected'}:{state:'committed',kind:e.note?'note':'method'}:{state:'unknown'};
  }
  requireLink(op==='append'||op==='attach');
  fields(a,op==='append'?'op id operation revision text briefVersion':'op id operation revision method version');
  requireLink(Number.isSafeInteger(revision),'INVALID_INPUT');
  let method:Method|undefined;
  if(op==='attach'){
   uid(a.method);
   requireLink(typeof a.version==='number'&&(!scope||scope.methods.some(k=>k.id===a.method&&k.version===a.version)));
   method=getMethod(a.method,a.version);requireLink(method);
  }else requireLink(typeof a.text==='string'&&a.text.trim()&&a.text.length<=600,'INVALID_INPUT');
  const receipt=runOperation<Entry>(db,w,actor,operation,{action:'personal-link',agent,input:a},()=>{
   const rows=entries(id).filter(e=>!e.rejected&&!!e.method===!!method);
   const at=new Date().toISOString();
   const duplicate=method&&rows.some(e=>e.method?.id===method!.id&&e.method.version===method!.version);
   const count=method?visibleRefs(rows,scope).length:rows.length;
   check();
   if(a.briefVersion!==undefined)requireLink(Number.isSafeInteger(a.briefVersion)&&a.briefVersion===r.briefs.view(w,id).current?.version,'REVISION_CONFLICT');
   if(duplicate||count!==revision)return {contract,task:id,agent,at,revision:Number(revision),rejected:duplicate?'ALREADY_LINKED':'REVISION_CONFLICT'};
   return {contract,task:id,agent,at,revision:Number(revision)+1,...(method?
    {method:{id:method.id,version:method.version,fingerprint:method.fingerprint}}:
    {note:{...(typeof a.briefVersion==='number'?{briefVersion:a.briefVersion}:{}),text:String(a.text).trim(),from:scope?'Buddy':'独立端',at}})};
  },code=>{throw Error(code)});
  check();
  if(receipt.rejected)throw Error(receipt.rejected);
  return {state:'committed',revision:receipt.revision,record:operation,from:scope?'Buddy':'独立端',at:receipt.at};
 }
 function handle(a:Input,check:()=>void,agent:string,scope:LinkScope){
  check();uid(a.id);uid(a.operation);
  fields(a,'op id operation round revision collaboration version'+(a.op==='submit'?' body file gap deliveryId deliveryVersion':
   a.op==='take'?' letter':' record delivery previous decision evidence'));
  requireLink(scope.recipient&&permitted(scope,r.get('task',w,a.id)));
  return rounds.write(a,a.id,agent,scope.recipient,check);
 }
 function covers(next:LinkScope,previous:LinkScope){
  if(previous.submitLocal&&!next.submitLocal)return false;
  if(previous.createInCase&&(!next.createInCase||previous.id!==next.id))return false;
  if(previous.outgoing&&!next.outgoing)return false;
  if(previous.recipient&&next.recipient!==previous.recipient)return false;
  if(!previous.methods.every(p=>next.methods.some(n=>n.id===p.id&&n.version===p.version)))return false;
  if(next.kind==='all'||next.kind===previous.kind&&next.id===previous.id)return true;
  return previous.kind==='task'&&next.kind==='case'&&r.get('task',w,previous.id).caseId===next.id;
 }
 function cases(){return r.list('case',w).map(({id,name,code,revision})=>({id,name,code,revision}))}
 function recipientEpochs(id:string,agents:{scope:LinkScope;epoch:string}[]){
  const task=r.get('task',w,id);
  return Object.fromEntries(agents.flatMap(({scope,epoch})=>scope.recipient&&permitted(scope,task)?[[scope.recipient,epoch]]:[]));
 }
 function outbox(a:Input,agent:string,scope:LinkScope,check:()=>void){
  uid(a.id);
  requireLink(scope.outgoing&&scope.recipient&&permitted(scope,r.get('task',w,a.id)));
  return buddyOutbox(db,w,actor,r,contents)(a,agent,check,scope.recipient);
 }
 async function direct(a:Input,check:()=>void,agent:string,scope:LinkScope){
  check();uid(a.id);
  requireLink(scope.submitLocal&&permitted(scope,r.get('task',w,a.id)));
  if(a.op==='original'){
   fields(a,'op id record delivery material');
   uid(a.record);uid(a.material);requireLink(typeof a.delivery==='number');
   return local.original(a.id,a.record,a.delivery,a.material,check);
  }
  function validate(){
   check();
   if(a.methods===undefined)return;
   const methods=a.methods;
   requireLink(Array.isArray(methods)&&methods.length>0&&new Set(methods).size===methods.length);
   const refs=references(String(a.id),scope);
   requireLink(methods.every(f=>refs.some(x=>x.fingerprint===f)),'STALE');
  }
  if(a.op==='provided'){
   fields(a,'op id operation methods revision collaboration version gap deliveryId deliveryVersion');
   const id=a.id;uid(a.operation);validate();
   const x=local.inspect(id,agent);
   requireLink(a.methods&&x?.model&&['working','supplement'].includes(x.state)&&Object.entries(x.guard).every(([k,v])=>a[k]===v),'STALE');
   runOperation(db,w,actor,a.operation,{action:'linked-provided',agent,input:a},()=>({contract:'aurora.link-provided/1',task:id,agent,methods:a.methods}),code=>{throw Error(code)});
   return {ok:true};
  }
  fields(a,'op id operation revision collaboration version gap deliveryId deliveryVersion body file methods');
  uid(a.operation);
  return local.submit(a,a.id,agent,a.operation,validate);
 }
 const lessons=linkedMethods(db,w,actor,r,getMethod,references,(a,check)=>execute(a,check,'desktop'));
 return {lessons,removed,direct,plans:linkPlans(db,w,actor,r,methods,execute),outbox,scopeFor,methods,execute,covers,cases,handle,recipientEpochs};
}
