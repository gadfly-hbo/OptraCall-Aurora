import {noticeHeader} from './decision-notice.ts';
import {assertOutboundText} from './dispatch-package.ts';
import {randomUUID} from 'node:crypto';
import type {AcceptanceView} from '../shared/acceptance-contracts.ts';
import type {RootCommands} from './root-commands.ts';
import type {accounts} from './dispatch-accounts.ts';
import type {deliverDispatch} from './dispatch-deliver.ts';
import type {GoogleDesktop} from './dispatch-gmail.ts';
import {hash} from './dispatch-files.ts';
import {composeDispatch} from './dispatch-mime.ts';
import {canonical} from './reliable-operations.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import type {EmailOutcome,GapTarget,GapSend,GapStatus,NoticeSend,RequestSend} from '../shared/dispatch.ts';

export type GapIntent=({contract:'aurora.dispatch-gap/1';gapId:string}|{contract:'aurora.dispatch-request/1';requestId:string})&{
 operationId:string;outcomeId:string;taskId:string;
 message?:string;account:string;target:GapTarget;messageId:string;at:string;requestHash:string;sha256:string;
}
function check(ok:unknown,code='PREVIEW_EXPIRED'):asserts ok{if(!ok)throw Error(code);}

// A decision is already stored. Only a fresh explicit request can communicate it.
// Never take an address from inbound mail. A saved, verified response can
// supply the delivered Message-ID when a provider rewrites the submitted ID.
export function gapMail(root:RootCommands,book:ReturnType<typeof accounts>,client:GoogleDesktop,reserved:(to:string)=>boolean,deliver:typeof deliverDispatch){
 const records=root.dispatchDirectory;
 function routeFor(w:string,id:string,round:string,requestId?:string,reviewed?:{operationId:string}):GapTarget|null{
  check(uuid(id)&&uuid(round));
  const view=root.collaboration.view(w,id),source=records.sends(w,id,round)[0];
  if(!source?.registered||source.outcome?.state!=='accepted'||view.currentHandoffId!==round||
   !requestId&&(view.adoptedHandoffId!==round||records.linked(id,round)||view.item.status==='terminated'||!reviewed&&view.item.status==='done'))return null;
  const h=view.handoffs.find(x=>x.id===round);
  if(!h||!['sent','received','accepted','running'].includes(h.state.external))return null;
  const request=requestId&&view.requests.find(r=>r.id===requestId&&r.handoffId===round);
  if(requestId){
   if(!request||request.state!=='prepared'||request.email&&request.email.state!=='rejected'||
    request.kind==='stop'&&!h.state.accepted||request.kind==='withdraw'&&h.state.accepted||
    request.kind==='clarification'&&['done','terminated'].includes(view.item.status))return null;
  }else if(!h.state.accepted)return null;
  if(view.requests.some(r=>r.id!==requestId&&r.handoffId===round&&r.kind!=='clarification'&&['prepared','sent'].includes(r.state)))return null;
  const {from,to,account,subject}=source.intent;
  const accounts=book.read().accounts;
  if(h.recipient!==to||accounts.some(a=>a.email.toLowerCase()===to.toLowerCase())||!accounts.some(a=>a.id===account&&a.active&&a.email===from)||reserved(to)||
   records.contacts().some(c=>!c.enabled&&c.email.toLowerCase()===to.toLowerCase()))return null;
  const route={round,from,to,subject:'Re: '+subject};
  const original=reviewed&&records.archive.deliveryMail(id,reviewed.operationId);
  // A later message on the same thread may refer to an unrelated delivery.
  if(reviewed&&!original)return route;
  for(const e of records.archive.threadItems(w,id,round)){
   if(original&&(original.key!==e.key||original.digest!==e.digest||original.roundId!==round))continue;
   const review=records.latestReview(w,e.key),m=e.header;
   if(review&&(review.action!=='link'||review.task!==id||review.roundId!==round))continue;
   if(m.automatic||m.from!==to.toLowerCase()||m.to.length!==1||m.to[0]!==from.toLowerCase()||
    m.subject!==route.subject||!m.messageId||m.junk&&!review||source.outcome.thread&&m.thread!==source.outcome.thread)return null;
   if(!review&&!source.outcome.thread&&!m.references.includes(source.intent.messageId))return null;
   return {...route,reply:{key:e.key,digest:e.digest,at:m.at,revision:review?.revision??0}};
  }
  return original?null:route;
 }
 function target(w:string,id:string,round:string){return routeFor(w,id,round);}
 function requestTarget(w:string,id:string,key:string){
  check(uuid(key)&&uuid(id));
  const req=root.collaboration.view(w,id).requests.find(r=>r.id===key);
  return req?routeFor(w,id,req.handoffId,key):null;
 }
 function status(w:string,id:string,gapId:string,request=false):GapStatus|null{
  const last=records.gapResult(w,id,gapId,request);
  if(!last)return null;
  const {intent,outcome}=last;
  return {operationId:intent.operationId,state:outcome?.state??'unknown',at:outcome?.at??intent.at,
   to:intent.target.to,...(outcome?.retrySeconds!==undefined?{retrySeconds:outcome.retrySeconds}:{})};
 }
 // A correction changes the decision id, not the external delivery. An
 // earlier pending/accepted message still owns this delivery's send slot.
 function priorNotice(w:string,id:string,view:AcceptanceView){
  for(const r of view.history.slice(1)){
   const key=view.gaps.find(g=>g.reviewId===r.id)?.id??r.id;
   const prior=status(w,id,key);
   if(prior&&prior.state!=='rejected')return prior;
  }
  return null;
 }
 // Supplement messages and the original gap form share one transmission lock.
 function decision(w:string,id:string,reviewId:string){
  check(uuid(reviewId));
  const all=root.deliveries.list(w,id).deliveries;
  const d=all.find(x=>x.review?.id===reviewId&&!x.supersededBy);
  if(!d?.handoffId||records.linked(id,d.handoffId))return null;
  const view=root.acceptance.view(w,id,d.id,d.version),review=view.current;
  const source=records.sends(w,id,d.handoffId)[0];
  if(!source?.registered||!review||review.id!==reviewId)return null;
  const gap=view.gaps.find(g=>g.reviewId===reviewId);
  const key=gap?.id??reviewId;
  const ambiguous=all.some(x=>x.handoffId===d.handoffId&&x.id!==d.id&&x.version===d.version);
  const earlier=priorNotice(w,id,view);
  const communicated=view.communications.some(c=>c.kind!=='copied');
  const delivery=root.deliveries.metadata(w,id,d.id,d.version);
  const target=earlier||ambiguous||communicated||review.decision==='supplement'&&!gap?null:routeFor(w,id,d.handoffId,undefined,delivery);
  return {key,header:noticeHeader(source.intent.subject,review),target,earlier:!!earlier,status:earlier??status(w,id,key)};
 }
 async function send(input:GapSend|NoticeSend|RequestSend,signal?:AbortSignal){
  const i=structuredClone(input);
  const {workspaceId:w,id,operationId,previous,note}=i,request='requestId' in i;
  const notice='reviewId' in i;
  const gapId=request?i.requestId:notice?(decision(w,id,i.reviewId)?.key??''):i.gapId;
  check(uuid(w)&&uuid(id)&&uuid(operationId)&&uuid(gapId)&&
   (request||notice||uuid(i.deliveryId)&&Number.isSafeInteger(i.version)&&i.version>0)&&
   (previous===null||uuid(previous))&&typeof note==='string'&&note.trim()&&note.length<=(request?5000:4000)&&uuid(i.target?.round));
  // The review note remains immutable. Only the wording of this transmission may differ.
  if(notice)check(typeof i.message==='string'&&!/[\0\u202a-\u202e\u2066-\u2069]/u.test(i.message)&&i.message.length<=2000&&!/协作 .* · 要求 V/u.test(i.message)&&
   (!note.endsWith('要求补交')||i.message.trim()));
  const message=notice?note+(i.message.trim()?'\n'+i.message.trim():''):'message' in i?i.message:note;
  check(typeof message==='string'&&message.trim()&&message.length<=(request?5000:4000)&&(!request||message===note));
  assertOutboundText(message);
  const requestHash=hash(canonical(i));
  const prior=records.gapResult(w,id,gapId,request);
  if(prior?.intent.operationId===operationId){
   check(prior.intent.requestHash===requestHash);
   return status(w,id,gapId,request)!;
  }
  function verify(){
   signal?.throwIfAborted();
   const last=status(w,id,gapId,request);
   check(last?last.operationId===previous&&last.state==='rejected':previous===null,'MAIL_IN_FLIGHT');
   let route:GapTarget|null=null;
   if(notice){
    const current=decision(w,id,i.reviewId);
    check(current?.target&&current.key===gapId&&current.header===note);
    route=current.target;
   }else if(request){
    const r=root.collaboration.view(w,id).requests.find(x=>x.id===gapId);
    check(r&&r.handoffId===i.target.round&&r.message===note);
   }else{
    const {deliveryId,version}=i;
    const review=root.acceptance.view(w,id,deliveryId,version);
    const gap=review.gaps.find(g=>g.id===gapId&&g.reviewId===review.current?.id);
    check(!priorNotice(w,id,review)&&gap&&gap.note===note&&gap.basis.handoffId===i.target.round&&
     !review.responses.some(r=>r.gapId===gapId)&&!review.communications.some(r=>r.kind!=='copied'));
    check(root.deliveries.list(w,id).deliveries.some(d=>d.id===deliveryId&&d.version===version&&!d.supersededBy));
   }
   if(!notice)route=routeFor(w,id,i.target.round,request?gapId:undefined);
   check(route&&canonical(route)===canonical(i.target));
   const source=records.sends(w,id,route.round)[0]!;
   check(!records.limited(source.intent.account),'RATE_LIMIT');
   return source;
  }
  const {intent:original,outcome}=verify();
  const anchor=i.target.reply;
  let reply={parent:original.messageId,references:[] as string[]};
  if(anchor){
   const mail=await records.archive.threadMessage(w,id,anchor.key,anchor.digest);
   const redirects=mail.headers.filter(h=>h.key==='reply-to');
   check(!redirects.length||redirects.length===1&&mail.replyTo?.length===1&&
    mail.replyTo[0]?.address?.toLowerCase()===original.to.toLowerCase(),'RECIPIENT');
   // Never reflect an arbitrary chain. Retain only the immediate, unambiguous
   // reference corroborated by this round or its explicit association.
   const parent=mail.inReplyTo;
   check(mail.messageId&&parent&&mail.headers.filter(h=>h.key==='in-reply-to').length===1&&
    (parent===original.messageId||anchor.revision>0||outcome?.thread));
   reply={parent:mail.messageId,references:[parent]};
  }
  const {entry,secret,google}=await book.credential({workspaceId:w,operationId,expectedRevision:book.read().revision},original.account);
  const credential=entry.provider==='gmail'?(await google(client,false)).accessToken:secret;
  const {from,to,subject}=i.target;
  const mime=await composeDispatch({operationId,from,to,subject,text:message,files:[],reply});
  const intent:GapIntent={...(request?{contract:'aurora.dispatch-request/1' as const,requestId:gapId}:{contract:'aurora.dispatch-gap/1' as const,gapId}),
   operationId,outcomeId:randomUUID(),taskId:id,...(message!==note?{message}:{}),
   target:i.target,account:entry.id,at:new Date().toISOString(),messageId:mime.messageId,requestHash,sha256:mime.sha256};
  records.beginGap(intent,()=>{
   verify();
   check(records.read().accounts.some(a=>a.id===entry.id&&a.grant===entry.grant),'REAUTHORIZE');
  });
  const result=await deliver({provider:entry.provider,from,to,secret:credential,raw:mime.raw,sha256:mime.sha256,
   ...(entry.provider==='gmail'&&outcome?.thread?{thread:outcome.thread}:{})}).catch(()=>({state:'unknown' as const}));
  const receipt:EmailOutcome={contract:'aurora.dispatch-result/1',operationId,at:new Date().toISOString(),...result};
  records.finishGap(intent,receipt);
  return status(w,id,gapId,request)!;
 }
 return {target,requestTarget,status,send,decision};
}
