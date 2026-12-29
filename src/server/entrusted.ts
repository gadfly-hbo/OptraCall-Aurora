import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {ImportOrigin} from '../shared/dispatch.ts';
import type {Assignment,Entrusted,EntrustedInput,Letter} from '../shared/entrusted.ts';
import {feedbackFor} from './decision-notice.ts';
import {address,hash} from './dispatch-files.ts';
import {assertOutboundText} from './dispatch-package.ts';
import {substantiveBody} from './delivery-body.ts';
import {runOperation} from './reliable-operations.ts';
import {CollaborationError} from './collaboration-errors.ts';

function need(ok:unknown):asserts ok{if(!ok)throw new CollaborationError('HANDOFF_CONFLICT');}
function text(s:unknown,max:number){
 need(typeof s==='string'&&s.trim()&&s.length<=max&&!/[\0\u202a-\u202e\u2066-\u2069]/u.test(s));
 return s.trim();
}
function selected(l:Letter):Assignment{
 need(l&&['inbox','spam','unknown'].includes(l.folder));
 const from=address(l.from).toLowerCase(),to=address(l.to).toLowerCase(),subject=text(l.subject,600);
 const match=/^〔协作 ([A-F0-9]{8})〕(.+) · v([1-9]\d{0,8})$/u.exec(subject);
 need(!/^(?:postmaster|mailer-daemon)@/iu.test(from));
 need(match&&from!==to&&!/[\p{C}]/u.test(subject));
 const code=match[1]!,version=Number(match[3]),requirements=text(l.requirements,12000);
 const letter={from,to,subject,folder:l.folder,requirements};
 return {key:hash(JSON.stringify(['mail',from,to,code,version])),code,version,letter,task:'',
  digest:hash(JSON.stringify([subject,requirements]))};
}

// These records describe the receiver's own actions only. They have no
// sender-side task id, delivery authority, model session or outbound transport.
export function entrusted(db:DatabaseSync,w:string,actor:LocalActor){
 const contract='aurora.entrusted/1';
 const scope=`FROM root_operations WHERE workspace_id=? AND actor_id=?
  AND json_extract(result_json,'$.contract')='aurora.entrusted/1'`;
 function read(key:string){
  const row=db.prepare("SELECT result_json "+scope+" AND json_extract(result_json,'$.key')=? ORDER BY rowid DESC LIMIT 1").get(w,actor.id,key);
  return row?JSON.parse(String(row.result_json)) as Entrusted:null;
 }
 function apply(origin:Assignment,a:EntrustedInput,guard?:()=>void,sender?:string):Entrusted{
  function current():Entrusted{
   const old=read(origin.key);
   if(old){need(old.digest===origin.digest&&old.task===origin.task);return old;}
   return {...origin,contract,revision:0,stage:'draft',kind:'take',body:'',edition:0,gap:''};
  }
  const {step,checked,operation,revision}=a;
  const senderInfo=sender&&/^[^@\s]+@[^@\s]+[.][^@\s]+$/u.test(sender)?{sender}:{};
  if(step==='inspect')return {...current(),...senderInfo};
  need(typeof operation==='string'&&typeof step==='string'&&checked===true);
  const body=a.body??'',gap=a.gap??'';
  return runOperation(db,w,actor,operation,{contract,origin,step,revision,checked,body,gap,
   ...(step==='feedback'?{from:a.from??'',to:a.to??''}:{})},()=>{
   guard?.();
   const prior=current();
   need(prior.revision===revision);
   const next={...prior,...senderInfo,revision:prior.revision+1};
   if(step==='feedback'){
    need(prior.stage==='recorded'&&prior.kind==='result'&&!prior.verdict&&!gap);
    // Manual attestation only. Never treat copied text as provider authentication.
    need(address(text(a.from,254)).toLowerCase()===(origin.letter?.from??sender?.toLowerCase()));
    if(origin.letter)need(address(text(a.to,254)).toLowerCase()===origin.letter.to);
    const feedback=feedbackFor(prior,text(body,2200));
    need(feedback);
    Object.assign(next,feedback);
    if(feedback.verdict==='要求补交'){next.gap=feedback.opinion;next.stage='working';}
   }else if(step==='record'){
    need(prior.stage==='pending'&&!body&&!gap);
    next.stage='recorded';
   }else if(step==='result'){
    need(prior.stage==='working'&&!gap);
    next.body=text(body,12000);
    assertOutboundText(next.body);
    need(substantiveBody(next.body)&&next.body!==prior.body);
    delete next.verdict;delete next.opinion;
    next.kind='result';next.stage='pending';next.edition++;
   }else if(step==='supplement'){
    need(prior.kind==='result'&&prior.stage==='recorded'&&!prior.verdict&&!body);
    next.gap=text(gap,2000);next.stage='working';
   }else{
    need((prior.stage==='draft'||prior.stage==='recorded'&&prior.kind==='question')&&!gap);
    if(step==='take'){
     need(!body);next.kind='take';next.stage='working';next.body='';
    }else{
     need(step==='question'||step==='decline');
     next.kind=step;next.stage='pending';next.body=text(body,2000);assertOutboundText(next.body);
    }
   }
   return next;
  },code=>{if(code==='STORAGE_UNKNOWN')throw Error(code);throw new CollaborationError('HANDOFF_CONFLICT')});
 }
 return {
  imported(task:string,source:ImportOrigin,a:EntrustedInput,guard:()=>void){
   const {code,version,digest}=source;
   need(code&&version);
   return apply({key:hash(JSON.stringify(['import',source.source,code,version])),task,code,version,digest,letter:null},a,guard,source.source);
  },
  personal(a:Record<string,unknown>){
   if(a.step==='list'){
    const rows=db.prepare(`SELECT result_json FROM root_operations WHERE rowid IN (
     SELECT max(rowid) ${scope}
     AND json_type(result_json,'$.letter')='object' GROUP BY json_extract(result_json,'$.key')
    ) ORDER BY rowid DESC`).all(w,actor.id);
    return rows.map(row=>{
     const {key,letter,stage,kind,verdict}=JSON.parse(String(row.result_json)) as Entrusted;
     return {key,subject:letter!.subject,from:letter!.from,stage,kind,...(verdict?{verdict}:{})};
    });
   }
   if(a.letter){
    need(a.key===undefined);
    return apply(selected(a.letter as Letter),a);
   }
   need(typeof a.key==='string');
   const old=read(a.key);
   need(old?.letter);
   return apply(selected(old.letter),a);
  }
 };
}
