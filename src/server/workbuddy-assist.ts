import {createHash,randomUUID} from 'node:crypto';
import type {openWorkBuddy} from './workbuddy-runtime.ts';
import type {Proposal} from './workbuddy-panel.ts';
import type {WorkLog} from './workbuddy-cases.ts';

type Input=Record<string,unknown>;
type Host=ReturnType<typeof openWorkBuddy>;
type Brief={id:string;rev:number;version:number;draft:number;collab:number};
type Job={key:string;id:string;version:number;until:number;stamp:string;reviewOnly:boolean;state:'waiting'|'ready'|'unknown';text?:string};
type Receipt={report?:{reportId:string;version:number};knowledge?:{draftId:string;revision:number};complete?:boolean;follow?:boolean;failed?:'report'|'knowledge'|'complete'|'follow';error?:string};
type Bundle={id:string;offer?:string;closed?:boolean;caseId:string|null;round:number;baseline:Brief;digest:string;
 wants:{knowledge:boolean;complete:boolean;follow:boolean};keys:{knowledge:string;complete:string;follow:string};receipt:Receipt};
export type Assistance={attention?:string[];jobs?:Record<string,Job>;bundles?:Record<string,Bundle>;work?:WorkLog;
 reminders?:Record<string,string>;offers?:Record<string,string>};
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(x);
function check(ok:unknown,code='REVISION_CONFLICT'):asserts ok{if(!ok)throw Error(code);}
function baseline(a:Input):Brief{
 check(uuid(a.id)&&[a.rev,a.version,a.draft,a.collab].every(Number.isSafeInteger),'INVALID_INPUT');
 return {id:a.id,rev:Number(a.rev),version:Number(a.version),draft:Number(a.draft),collab:Number(a.collab)};
}
export function today(){
 const now=new Date();
 return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
export function reminderKey(id:string,node:string,round:number,version:number){
 return [id,node,round,version].join('.');
}

// Called only inside localDesk's verified actor, generation and workspace lease.
// A reply code can locate one candidate. It cannot read, accept or save anything.
export function assistance(host:Host,state:Assistance,save:()=>void,intent:Proposal){
 const jobs=state.jobs??={},bundles=state.bundles??={},log=state.work??={};
 const expired=Object.values(jobs).filter(j=>j.until<=Date.now());
 for(const j of expired)delete jobs[j.id];
 if(expired.length)save();
 const work=(op:string,args:Input,key:string=randomUUID())=>host.work({...args,op,key},log,save);
 const proof=async(id:string)=>await work('briefProof',{id}) as Brief&{stamp:string;materialsHash:string;caseId:string|null};
 function overview(){
  const pending=Object.values(jobs).map(({id,key,state,version})=>({id,key,state,version}));
  const progress=Object.entries(bundles).filter(([,b])=>!b.closed).map(([key,b])=>{
   const failed=b.receipt.report?(['knowledge','complete','follow'] as const).find(k=>b.wants[k]&&!b.receipt[k]):'report';
   return {key,id:b.id,...b.receipt,failed};
  });
  return {pending,progress,offer:state.offers?.[intent.ref]};
 }
 async function assist(a:Input){
  const {id,op,key}=a;
  check(uuid(id),'INVALID_INPUT');
  const job=jobs[id];
  if(op==='stop'||op==='drop'){
   check(job&&job.key===key);
   if(op==='drop')delete jobs[id];
   else {job.state='unknown';delete job.text;}
   save();return {state:op==='stop'?'unknown':'closed'};
  }
  const current=await proof(id);
  if(op==='start'){
   check(!job&&Object.keys(jobs).length<32,'OPERATION_CONFLICT');
   check(hash(baseline(a))===hash(baseline(current)));
   const unbound=a.proposal===true;
   if(unbound){
    check(intent.mode==='draft'&&!intent.reply&&intent.text&&!state.offers?.[intent.ref],'OPERATION_CONFLICT');
   }
   const j:Job={id,key:randomUUID(),reviewOnly:unbound||hash(a.materials??[])!==current.materialsHash,until:Date.now()+600000,stamp:current.stamp,version:current.version,state:'waiting'};
   if(unbound){
    j.state='ready';j.text=intent.text;
    (state.offers??={})[intent.ref]=j.key;
   }
   jobs[id]=j;save();return j;
  }
  check(job&&job.key===key);
  const conflict=job.reviewOnly||job.stamp!==current.stamp;
  if(op==='inspect')return {...job,conflict,current:current.version,review:current.stamp};
  if(op==='receive'){
   const fromPanel=intent.mode==='draft'&&a.text===undefined;
   const text=fromPanel?intent.text:a.text;
   check(typeof text==='string'&&text.trim()&&text.length<=12000,'INVALID_INPUT');
   check(!fromPanel||intent.reply===job.key);
   if(job.state==='ready'&&job.text===text)return {state:job.state,conflict};
   check(job.state==='waiting');
   job.text=text;job.state='ready';save();
   return {state:job.state,conflict};
  }
  check(job.state==='ready'&&job.text);
  if(op==='publish'){
   check(!conflict&&hash(a.materials??[])===current.materialsHash&&a.body===job.text&&hash(baseline(a))===hash(baseline(current)));
   const result=await work('publish',{...baseline(a),body:job.text,materials:a.materials,reason:a.reason??''},job.key);
   delete jobs[id];save();return result;
  }
  check(op==='take'&&(!conflict||a.merge===true));
  check(a.stamp===current.stamp);
  delete jobs[id];save();return {text:job.text};
 }

 // Record each dependency independently. No original bytes or request body in
 // the batch ledger. A lost response is looked up before any further action.
 async function bundle(a:Input){
  const {id,key}=a;
  check(uuid(key)&&uuid(id),'INVALID_INPUT');
  const start=a.action==='bundle';
  let b=bundles[key];
  if(!b){
   const fromCard=a.fromCard===true;
   check(start&&(!fromCard||(intent.mode==='report'&&(!intent.missing||a.file))),'MATERIAL_UNAVAILABLE');
   const current=await proof(id);
   check(hash(baseline(a))===hash(baseline(current)));
   if(fromCard){
    check(!state.offers?.[intent.ref],'OPERATION_CONFLICT');
    (state.offers??={})[intent.ref]=key;
   }
   const wants={knowledge:a.knowledge===true,complete:a.complete===true,follow:a.follow===true};
   check(!wants.follow||(current.caseId&&host.desk().detail({kind:'case',id:current.caseId}).kind==='case'&&Number.isSafeInteger(a.round)));
   b=bundles[key]={id,...(fromCard?{offer:intent.ref}:{}),baseline:baseline(a),caseId:current.caseId,round:Number(a.round??0),wants,
    keys:{knowledge:randomUUID(),complete:randomUUID(),follow:randomUUID()},digest:hash(a),receipt:{}};
   save();
  }
  check(!b.closed&&b.id===id&&(!start||b.digest===hash(a)),'OPERATION_CONFLICT');
  const r=b.receipt;
  if(start&&r.report)return r;
  delete r.error;delete r.failed;
  if(!r.report){
   r.report=await work('findReport',{id,request:key}) as NonNullable<Receipt['report']>;
   if(!r.report&&start){
    check(!b.offer||state.offers?.[b.offer]===key,'OPERATION_CONFLICT');
    try{
     r.report=await work('report',{...b.baseline,title:a.title,text:a.text,file:a.file,source:a.source,reportVersion:a.reportVersion},key) as NonNullable<Receipt['report']>;
    }catch(e){
     r.failed='report';save();throw e;
    }
   }
   if(!r.report){
    r.failed='report';
    b.closed=true;
    if(b.offer&&state.offers?.[b.offer]===key)delete state.offers[b.offer];
    save();return r;
   }
   save();
  }
  if(a.action==='checkBundle')return r;
  const report=await work('reportView',{id,...r.report}) as {title:string;text:string};
  for(const step of ['knowledge','complete','follow'] as const){
   if(!b.wants[step]||r[step])continue;
   try{
    if(step==='knowledge'){
     r.knowledge=await work('kSave',{name:report.title,body:report.text,from:{kind:'report',taskId:id,...r.report}},b.keys[step]) as NonNullable<Receipt['knowledge']>;
    }else if(step==='complete'){
     await work('self',{...b.baseline,note:'已登记阶段报告 · '+report.title},b.keys[step]);r.complete=true;
    }else{
     check(b.caseId&&host.task(id).caseId===b.caseId&&typeof a.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(a.date)&&
      Number.isFinite(Date.parse(a.date))&&new Date(a.date+'T00:00:00Z').toISOString().slice(0,10)===a.date,'INVALID_INPUT');
     const parent=host.desk().detail({kind:'case',id:b.caseId});
     check(parent.kind==='case'&&'round'in parent&&parent.round===b.round&&parent.status!=='closed');
     await work('node',{id:b.caseId,rev:parent.revision,round:b.round,text:report.title,date:a.date},b.keys.follow);
     r.follow=true;
    }
    save();
   }catch(e){
    r.failed=step;r.error=e instanceof Error&&e.message==='INVALID_INPUT'?'INVALID_INPUT':'CHECK_REQUIRED';
    save();break;
   }
  }
  return r;
 }
 async function reminder(a:Input){
  check(uuid(a.id)&&uuid(a.node)&&['read','later','clear'].includes(String(a.choice)));
  const v=await work('caseView',{id:a.id}) as {nodes:{id:string;caseRound:number;version:number;state:string}[]};
  const node=v.nodes.find(n=>n.id===a.node&&n.caseRound===a.round&&n.version===a.version&&n.state==='pending');
  check(node);
  const key=reminderKey(a.id,node.id,node.caseRound,node.version);
  const map=state.reminders??={};
  if(a.choice==='later'&&state.attention)state.attention=state.attention.filter(x=>x!==key);
  if(a.choice==='clear')delete map[key];
  else map[key]=a.choice==='read'?'read':String(Date.now()+3600000);
  save();return {};
 }
 return {assist,overview,bundle,reminder};
}
