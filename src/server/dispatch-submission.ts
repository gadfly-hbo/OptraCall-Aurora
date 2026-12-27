import {gapMail} from './dispatch-gap.ts';
import {dispatchText,mailCode} from './dispatch-package.ts';
import {randomUUID} from 'node:crypto';
import type {EmailConfirmation,EmailIntent,EmailOutcome,EmailPreview,EmailSelection,EmailStatus} from '../shared/dispatch.ts';
import type {RootCommands} from './root-commands.ts';
import type {accounts} from './dispatch-accounts.ts';
import type {GoogleDesktop} from './dispatch-gmail.ts';
import {address,hash} from './dispatch-files.ts';
import {deliverDispatch} from './dispatch-deliver.ts';
import {composeDispatch} from './dispatch-mime.ts';
import {canonical} from './reliable-operations.ts';
import {uuid} from '../shared/cloud-knowledge.ts';

function check(ok:unknown,code='PREVIEW_EXPIRED'):asserts ok{if(!ok)throw Error(code);}
interface Draft{relay?:EmailIntent['relay'];selection:EmailSelection;preview:EmailPreview;fingerprint:string;expires:number;mime:Awaited<ReturnType<typeof composeDispatch>>}
export function submission(root:RootCommands,book:ReturnType<typeof accounts>,client:GoogleDesktop,reserved:(to:string)=>boolean,deliver=deliverDispatch,allowsMail?:(id:string,to:string,epoch:string)=>boolean){
 const records=root.dispatchDirectory,dispatch=root.mailCollaboration.dispatch;
 const drafts=new Map<string,Draft>(),active=new Set<string>();
 function clear(id:string){drafts.delete(id);}
 function allowed(to:string){
  return !book.read().accounts.some(a=>a.email.toLowerCase()===to)&&!reserved(to)&&
   !records.contacts().some(c=>!c.enabled&&c.email.toLowerCase()===to);
 }
 function recipient(s:EmailSelection){
  const to=address(s.to).toLowerCase();
  if(s.localEpoch!==undefined)check(uuid(s.localEpoch)&&allowsMail?.(s.packet.id,to,s.localEpoch));
  const info=book.read();
  const sender=info.accounts.find(a=>a.id===s.account&&a.active);
  check(sender&&s.accountRevision===info.revision,'REAUTHORIZE');
  check(allowed(to),'RECIPIENT');
  check(!records.limited(sender.id),'RATE_LIMIT');
  const input=s.packet;
  if(input.kind==='update'){
   const before=root.collaboration.handoff(input.workspaceId,input.id,input.predecessorId!);
   check(before.handoff.recipient.toLowerCase()===to,'RECIPIENT');
   const previous=records.sends(input.workspaceId,input.id,input.predecessorId!)[0];
   check(!previous||previous.intent.account===sender.id,'REAUTHORIZE');
  }
  return {to,from:sender.email};
 }
 function purge(){
  for(const [id,d] of drafts)if(d.expires<=Date.now())clear(id);
 }
 async function preview(value:EmailSelection,signal?:AbortSignal,relay?:EmailIntent['relay']){
  const selection=structuredClone(value),i=selection.packet;
  check(i?.format==='markdown'&&i.returnTo===''&&uuid(i.operationId)&&uuid(selection.account));
  const {from,to}=recipient(selection);
  const {record,originals,warnings,verify}=await dispatch.emailPacket(i,signal);
  const {snapshot,text:document}=record;
  const subject='〔协作 '+mailCode(i.operationId)+'〕'+snapshot.task.name+' · v'+snapshot.brief.version;
  const text=dispatchText(record);
  const files=[{name:'任务说明书 v'+snapshot.brief.version+'.md',data:Buffer.from(document)},
   ...snapshot.contents.map((c,n)=>({name:c.name,data:Buffer.from(originals[n]!)}))];
  const mime=await composeDispatch({from,to,subject,text,files,operationId:i.operationId});
  verify();recipient(selection);signal?.throwIfAborted();
  const token=randomUUID();
  const preview:EmailPreview={...(record.dueDate?{dueDate:record.dueDate}:{}),token,operationId:i.operationId,from,to,subject,text,document,files:files.map(f=>({name:f.name,size:f.data.length})),warnings};
  purge();
  while(drafts.size>=4)clear(drafts.keys().next().value!);
  drafts.set(token,{selection,preview,mime,...(relay?{relay}:{}),fingerprint:hash(canonical({document,snapshot})),expires:Date.now()+300000});
  return preview;
 }
 function cancel(i:EmailConfirmation){
  const d=drafts.get(i.token);
  if(d&&d.selection.packet.id===i.id&&d.selection.packet.workspaceId===i.workspaceId&&d.preview.operationId===i.operationId)clear(i.token);
 }
 function states(w:string,id:string,op?:string):EmailStatus[]{
  root.collaboration.view(w,id);
  return records.sends(w,id,op).map(({intent,outcome,registered})=>{
   const {operationId,subject,from,to}=intent;
   return {operationId,subject,from,to,account:intent.account,registered,manual:!!outcome?.manual,at:outcome?.at??intent.at,
    state:outcome?.state??(active.has(operationId)?'pending':'unknown'),
    ...(outcome?.nonSubmissionEvidence?{nonSubmissionEvidence:outcome.nonSubmissionEvidence}:{}),
    ...(outcome?.reference?{reference:outcome.reference}:{}),...(outcome?.retrySeconds!==undefined?{retrySeconds:outcome.retrySeconds}:{})};
  });
 }
 function recover(w:string,id:string,op:string){
  const row=records.sends(w,id,op)[0];check(row);
  if(!row.registered&&row.outcome?.state==='accepted')dispatch.registerEmail(row.intent,row.outcome);
  return states(w,id,op)[0]!;
 }
 async function confirm(input:EmailConfirmation,signal?:AbortSignal):Promise<EmailStatus>{
  const {workspaceId:w,id,operationId,token}=input;
  check(uuid(token)&&uuid(operationId)&&uuid(id));purge();
  const old=records.sends(w,id,operationId)[0];
  if(old){check(old.intent.tokenDigest===hash(token));return states(w,id,operationId)[0]!;}
  const draft=drafts.get(token);
  check(draft&&draft.selection.packet.id===id&&draft.selection.packet.operationId===operationId&&draft.selection.packet.workspaceId===w);
  clear(token);
  const {selection:s,preview:p,mime}=draft;
  recipient(s);
  const {entry,secret,google}=await book.credential({workspaceId:w,expectedRevision:s.accountRevision,operationId},s.account);
  const credential=entry.provider==='gmail'?(await google(client,false)).accessToken:secret;
  const {record,verify}=await dispatch.emailPacket(s.packet,signal);
  check(hash(canonical({document:record.text,snapshot:record.snapshot}))===draft.fingerprint);
  const intent:EmailIntent={...(draft.relay?{relay:draft.relay}:{}),contract:'aurora.dispatch-send/1',taskId:id,operationId,account:entry.id,grant:entry.grant,from:p.from,to:p.to,subject:p.subject,
   packet:record,at:new Date().toISOString(),messageId:mime.messageId,sha256:mime.sha256,outcomeId:randomUUID(),proofId:randomUUID(),factId:randomUUID(),tokenDigest:hash(token)};
  records.submit(intent,()=>{
   verify();signal?.throwIfAborted();check(draft.expires>Date.now());recipient(s);
   const current=records.read().accounts.find(a=>a.id===entry.id);
   check(current?.grant===entry.grant&&current.email===p.from);
  });
  active.add(operationId);
  try{
   const result=await deliver({provider:entry.provider,secret:credential,from:p.from,to:p.to,raw:mime.raw,sha256:mime.sha256}).catch(()=>({state:'unknown' as const}));
   const outcome:EmailOutcome={contract:'aurora.dispatch-result/1',operationId,at:new Date().toISOString(),...result};
   records.finish(intent,outcome);
   if(outcome.state==='accepted'){
    try{dispatch.registerEmail(intent,outcome);}catch{/* The durable receipt remains available for explicit recovery. */}
   }
   return states(w,id,operationId)[0]!;
  }finally{active.delete(operationId);}
 }
 function received(w:string,id:string,op:string,verified:boolean){
  check(verified===true&&uuid(op)&&!active.has(op));
  const row=records.sends(w,id,op)[0];
  check(row&&(!row.outcome||row.outcome.state==='unknown'||row.outcome.manual&&row.outcome.state==='accepted'));
  records.reconcile(row.intent);
  return recover(w,id,op);
 }
 function notSubmitted(w:string,id:string,op:string,verified:boolean,evidence:string){
  check(verified===true&&uuid(op)&&!active.has(op)&&typeof evidence==='string'&&evidence.trim()&&
   evidence.length<=500&&!/[\p{Cc}]/u.test(evidence));
  const row=records.sends(w,id,op)[0];
  check(row&&!row.registered&&(!row.outcome||row.outcome.state==='unknown'||row.outcome.nonSubmissionEvidence===evidence.trim()));
  records.reconcile(row.intent,evidence.trim());
  return states(w,id,op)[0]!;
 }
 return {allowed,preview,confirm,cancel,states,recover,received,notSubmitted,gap:gapMail(root,book,client,reserved,deliver)};
}
