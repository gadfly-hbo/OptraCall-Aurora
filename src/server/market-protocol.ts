import {createHash} from 'node:crypto';

export const contract='aurora.market/1';
export const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
export const digest=(data:string|Uint8Array)=>createHash('sha256').update(data).digest('hex');
const actions=['publish','replace','propose','cancel','resend','withdraw','stop','clarify','reply','claim','decline','adopt','start','progress','blocked','unblocked','paused','resumed','renew','deliver','stopped'] as const;
export interface MarketEvent{
 contract:typeof contract;job:string;operation:string;handoff:string;kind:typeof actions[number];
 attempt:number;target:number|null;message:string;digest:string|null;replyTo?:string;
}
export interface SignedEvent{
 actor:number;login:string;at:string;sha:string;parent:string;verified:boolean;event:MarketEvent;
}
export function ensure(ok:unknown):asserts ok{if(!ok)throw Error('MARKET_CONFLICT');}
const positive=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>0;
const sha=(v:string)=>typeof v==='string'&&/^[0-9a-f]{40}$/.test(v);
const lease=86400000;
export function validateEvent(e:MarketEvent){
  ensure(e&&e.contract===contract&&uuid(e.job)&&uuid(e.operation)&&uuid(e.handoff));
  ensure(Object.keys(e).sort().join(',')==='attempt,contract,digest,handoff,job,kind,message,operation,'+(e.kind==='reply'?'replyTo,':'')+'target');
  ensure(actions.includes(e.kind)&&typeof e.message==='string'&&e.message.length<=3500);
  const publishing=['publish','replace','propose'].includes(e.kind);
  ensure(publishing||e.kind==='deliver'?typeof e.digest==='string'&&/^[a-f0-9]{64}$/.test(e.digest):e.digest===null);
  ensure(e.target===null||publishing&&positive(e.target));
  ensure(Number.isSafeInteger(e.attempt)&&e.attempt>=0);
  if(e.kind==='reply')ensure(uuid(e.replyTo));
  return publishing;
}
// Each receipt is replayed in parent order. No action derives identity from the submitted document.
export function replayMarket(job:string,publisher:number,base:string,rows:SignedEvent[]){
 ensure(uuid(job)&&positive(publisher)&&sha(base));
 let head=base,active:string|null=null,offer:string|null=null,worker:number|null=null,target:number|null=null;
 let started=false,stopping=false,attempt=0,until=0,last=0;
 const questions=new Map<string,{operation:string;actor:number;handoff:string;message:string}>();
 const operations=new Set<string>(),handoffs=new Set<string>();
 for(const row of rows){
  const {event:e,actor}=row,now=Date.parse(row.at);
  ensure(row.verified===true&&positive(actor)&&typeof row.login==='string'&&row.login.length>0&&row.login.length<=100);
  ensure(sha(row.sha)&&row.parent===head&&row.sha!==head&&Number.isFinite(now)&&now>=last);
  const publishing=validateEvent(e);
  ensure(e.job===job&&!operations.has(e.operation));
  ensure(e.attempt===(e.kind==='claim'?attempt+1:attempt));
  operations.add(e.operation);head=row.sha;last=now;
  // A publisher can close an uncertain operation by winning the same conditional write.
  if(e.kind==='cancel'){ensure(actor===publisher);continue;}
  if(publishing){
   ensure(actor===publisher&&!handoffs.has(e.handoff)&&!stopping);
   handoffs.add(e.handoff);
   if(e.kind==='propose'){
    ensure(active&&worker&&e.target===worker&&!offer&&now<until);
    offer=e.handoff;
   }else{
    ensure(!worker&&(e.kind==='publish'?!active:!!active));
    active=e.handoff;target=e.target;
   }
   continue;
  }
  ensure(e.handoff===(e.kind==='adopt'?offer:active));
  if(e.kind==='claim'){
   ensure(!worker&&(!target||target===actor));worker=actor;attempt++;until=now+lease;
  }else if(e.kind==='decline'||e.kind==='withdraw'){
   ensure(!worker&&(e.kind==='decline'?target===actor:actor===publisher));
   active=target=null;
  }else if(e.kind==='stop'){
   ensure(actor===publisher&&worker&&!stopping&&e.message.trim());stopping=true;
  }else if(e.kind==='stopped'){
   ensure(worker===actor&&stopping&&e.message.trim());
   worker=active=target=offer=null;started=stopping=false;until=0;
  }else if(e.kind==='resend'){
   ensure(actor===publisher&&!stopping);
  }else if(e.kind==='clarify'||e.kind==='reply'){
   ensure((actor===publisher||worker===actor)&&e.message.trim());
   if(e.kind==='clarify')questions.set(e.operation,{operation:e.operation,actor,handoff:e.handoff,message:e.message});
   else{
    ensure(uuid(e.replyTo));
    const question=questions.get(e.replyTo);
    ensure(question&&question.actor!==actor&&question.handoff===active);
    questions.delete(e.replyTo);
   }
  }else{
   ensure(worker===actor&&!stopping&&now<until);
   if(e.kind==='start'){ensure(!started);started=true;}
   if(e.kind==='adopt'){active=offer;offer=null;}
   if(e.kind==='renew')until=now+lease;
   if(e.kind==='deliver')ensure(started&&e.message.trim());
  }
 }
 return {questions:[...questions.values()].filter(q=>q.handoff===active),active,worker,target,attempt,started,stopping,offer,head,until};
}
