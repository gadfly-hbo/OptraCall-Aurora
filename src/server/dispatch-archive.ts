import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {ReplyFeedback,ReplyOriginal,SavedReply} from '../shared/dispatch.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {canonical,runOperation} from './reliable-operations.ts';
import {file,hash} from './dispatch-files.ts';
import {decodeOriginal,type SelectedHeader} from './dispatch-original.ts';
import {readDispatch} from './dispatch-mime.ts';

type Owner={workspaceId:string;actor:LocalActor;scope(w:unknown):void;fail(code:'INVALID_INPUT'|'OPERATION_CONFLICT'|'STORAGE_UNKNOWN'):never};
const contract='aurora.dispatch-original/1';
type Entry={
 contract:typeof contract;task:string;round:string;briefVersion:number;key:string;digest:string;at:string;
 header:SelectedHeader;raw:string;parts:string[];
};
function ensure(ok:unknown):asserts ok{if(!ok)throw Error('CHECK_ORIGINAL');}

// Only an explicit archive action retains the complete original. The mail
// headers and the write identities are private to this workspace and actor.
// Content operations already provide immutable, bounded bytes and recovery.
export function replyArchive(db:DatabaseSync,p:Owner,port:ContentCommands|undefined){
 const {workspaceId:w,actor}=p;
 function contents(){ensure(port);return port;}
 const active=new Map<string,Promise<ReplyOriginal>>();
 function rows(workspace:string,task:string,key?:string){
  p.scope(workspace);
  ensure(uuid(task)&&(!key||/^[a-f0-9]{64}$/u.test(key)));
  const entries=db.prepare(`SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=?
   AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.task')=?
   AND (? IS NULL OR json_extract(result_json,'$.key')=?) ORDER BY rowid DESC`).all(w,actor.id,contract,task,key??null,key??null);
  return entries.map(row=>JSON.parse(String(row.result_json)) as Entry);
 }
 function saved(workspace:string,task:string):SavedReply[]{
  return rows(workspace,task).filter(e=>contents().operation(w,e.raw)?.receipt).map(e=>({
   key:e.key,operation:e.round,subject:e.header.subject,from:e.header.from,at:e.header.at,digest:e.digest,
  }));
 }
 function find(workspace:string,task:string,key:string){
  const e=rows(workspace,task,key)[0];ensure(e&&key===e.key&&task===e.task);
  return e;
 }
 function threadItems(workspace:string,task:string,round:string){
  return rows(workspace,task).filter(e=>e.round===round&&contents().operation(w,e.raw)?.receipt?.content.sha256===e.digest)
   .sort((a,b)=>Date.parse(b.header.at)-Date.parse(a.header.at));
 }
 async function threadMessage(workspace:string,task:string,key:string,digest:string){
  const e=find(workspace,task,key);ensure(e.digest===digest);
  const message=await readDispatch(await open(e));
  ensure(message.messageId===e.header.messageId&&message.from?.address?.toLowerCase()===e.header.from&&
   message.to?.length===1&&message.to[0]?.address?.toLowerCase()===e.header.to[0]&&message.subject===e.header.subject);
  return message;
 }
 function single(id:string,work:()=>Promise<ReplyOriginal>){
  const other=active.get(id);
  if(other)return other;
  const current=work().finally(()=>active.delete(id));
  active.set(id,current);return current;
 }
 async function open(e:Entry){
  const receipt=contents().operation(w,e.raw)?.receipt;
  ensure(receipt&&receipt.content.sha256===e.digest);
  const {bytes}=await contents().read(w,receipt.content.id);
  ensure(hash(Buffer.from(bytes))===e.digest);
  return Buffer.from(bytes);
 }
 async function stored(workspace:string,task:string,key:string){
  const e=find(workspace,task,key);
  const value=await decodeOriginal(e.header,await open(e));
  for(const part of value.files){
   const id=e.parts[part.part-1];ensure(id);
   const receipt=contents().operation(w,id)?.receipt;
   if(!receipt)continue;
   const content=receipt.content;
   ensure(content.sizeBytes===part.size&&content.sha256===part.sha256&&content.name===part.name);
   part.contentId=content.id;
  }
  value.briefVersion=e.briefVersion;
  const proofRecord=attachment(e);
  if(proofRecord){
   if(proofRecord.task===task&&proofRecord.roundId===e.round&&proofRecord.key===key&&proofRecord.digest===e.digest)value.attached=true;
   else value.identityConflict=true;
  }
  const decision=feedbackFor(key);
  if(decision){
   const {action}=decision.input;
   const last=action==='final'||action==='stage'?decision.delivery:action==='accepted'?decision.adopt??decision.accept:decision.fact;
   if(last&&db.prepare('SELECT 1 FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,actor.id,last)){
    value.registered=action;
    if(decision.input.response)value.supplement=true;
   }
  }
  return value;
 }
 async function save(workspace:string,task:string,round:string,key:string,briefVersion:number,header:SelectedHeader,bytes:Buffer,value:ReplyOriginal,validate:()=>void){
  p.scope(workspace);
  ensure(uuid(round)&&hash(bytes)===value.digest);
  const {source:_,...h}=header;
  const id=randomUUID();
  const prior=rows(w,task,key)[0];
  const entry=prior??runOperation(db,w,actor,id,{action:contract,task,round,key,digest:value.digest},():Entry=>{
   validate();
   ensure(!rows(w,task,key).length);
   return {contract,task,round,key,briefVersion,digest:value.digest,at:new Date().toISOString(),header:h,
    raw:randomUUID(),parts:value.files.map(()=>randomUUID())};
  },p.fail);
  ensure(entry.digest===value.digest&&entry.round===round);
  return single(entry.raw,async()=>{
   validate();
   if(!contents().operation(w,entry.raw)?.receipt)await contents().save({
    workspaceId:w,operationId:entry.raw,name:'回信原件.bin',sizeBytes:bytes.length,sha256:entry.digest,
    mediaType:'application/octet-stream',representation:{kind:'original_bytes'},
   },bytes);
   return stored(w,task,key);
  });
 }
 async function part(workspace:string,task:string,key:string,number:number,digest:string){
  const entry=find(workspace,task,key);
  ensure(Number.isSafeInteger(number)&&number>=1&&entry.digest===digest);
  const id=entry.parts[number-1];ensure(id);
  return single(id,async()=>{
   const raw=await open(entry);
   const part=(await readDispatch(raw)).attachments[number-1];
   ensure(part?.filename&&part.content instanceof ArrayBuffer);
   const bytes=Buffer.from(part.content),checked=file(part.filename,bytes,null);
   if(!contents().operation(w,id)?.receipt)await contents().save({
    workspaceId:w,operationId:id,name:checked.name,sizeBytes:bytes.length,sha256:checked.sha256,
    mediaType:'application/octet-stream',representation:{kind:'original_bytes'},
   },bytes);
   return stored(w,task,key);
  });
 }
 // A receipt fixes the exact mail, interpretation, and operation IDs before
 // any business facts change. Retries replay the same steps after a restart.
 const intent='aurora.dispatch-feedback/1';
 type Plan={contract:string;task:string;input:ReplyFeedback;identity:string;revision:number;collaboration:number;
  accept:string|null;adopt:string|null;fact:string;body:string;delivery:string};
 function feedbackFor(key:string):Plan|null{
  const row=db.prepare(`SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=?
   AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.input.key')=? LIMIT 1`)
   .get(w,actor.id,intent,key);
  return row?JSON.parse(String(row.result_json)):null;
 }
 function plan(task:string,input:ReplyFeedback,base:()=>Pick<Plan,'revision'|'collaboration'|'accept'|'adopt'>){
  const e=find(input.workspaceId,task,input.key);
  ensure(e.round===input.roundId&&e.digest===input.digest&&input.verified);
  ensure(!attachment(e));
  const identity=hash(JSON.stringify([e.header.messageId,e.header.from,e.header.to]));
  const row=db.prepare(`SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=?
   AND json_extract(result_json,'$.contract')=? AND (json_extract(result_json,'$.identity')=?
    OR json_extract(result_json,'$.input.key')=? OR json_extract(result_json,'$.input.digest')=?) LIMIT 1`)
   .get(w,actor.id,intent,identity,e.key,e.digest);
  if(row){
   const prior=JSON.parse(String(row.result_json)) as Plan;
   ensure(prior.task===task&&prior.input.key===input.key&&prior.input.roundId===input.roundId&&prior.input.digest===input.digest&&
    prior.input.action===input.action&&prior.input.body===input.body&&
    canonical(prior.input.response??null)===canonical(input.response??null)&&canonical(prior.input.external??null)===canonical(input.external??null));
   return prior;
  }
  return runOperation(db,w,actor,randomUUID(),{action:intent,task,input},():Plan=>({
   ...base(),contract:intent,identity,task,input,body:randomUUID(),fact:randomUUID(),delivery:randomUUID(),
  }),p.fail);
 }
 async function body(operationId:string,text:string){
  const bytes=Buffer.from(text);
  return (await contents().save({workspaceId:w,operationId,name:'回信正文.txt',sizeBytes:bytes.length,
   sha256:hash(bytes),mediaType:'text/plain',representation:{kind:'text',coverage:'full'}},bytes)).content.id;
 }
 // An owner annotation on the archived MIME. No delivery, review or
 // handoff mutation. Serialize against feedback for this exact message.
 async function checkBytes(workspace:string,id:string,digest:string){
  p.scope(workspace);
  const data=Buffer.from((await contents().read(w,id)).bytes);
  ensure(hash(data)===digest);
  return data;
 }
 const proof='aurora.reply-evidence/1';
 function attachment(e:Entry){
  const row=db.prepare(`SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=?
   AND json_extract(result_json,'$.contract')=? AND (json_extract(result_json,'$.key')=?
    OR json_extract(result_json,'$.digest')=? OR json_extract(result_json,'$.identity')=?) LIMIT 1`)
   .get(w,actor.id,proof,e.key,e.digest,hash(e.header.messageId));
  return row&&JSON.parse(String(row.result_json)) as {stamp:string;task:string;roundId:string;key:string;digest:string};
 }
 function evidence(workspace:string,task:string,key:string,data:{stamp:string;roundId:string;digest:string;id:string;version:number;kind:string},save:boolean,validate:()=>void){
  const e=find(workspace,task,key);
  ensure(e.round===data.roundId&&e.digest===data.digest);
  const prior=attachment(e);
  if(prior){ensure(prior.stamp===data.stamp);return true;}
  if(!save)return false;
  return runOperation(db,w,actor,randomUUID(),{action:proof,task,key,data},()=>{
   validate();
   const identity=hash(JSON.stringify([e.header.messageId,e.header.from,e.header.to]));
   ensure(!attachment(e)&&!db.prepare(`SELECT 1 FROM root_operations WHERE workspace_id=? AND actor_id=?
    AND json_extract(result_json,'$.contract')=? AND (json_extract(result_json,'$.identity')=?
    OR json_extract(result_json,'$.input.key')=? OR json_extract(result_json,'$.input.digest')=?) LIMIT 1`)
    .get(w,actor.id,intent,identity,key,e.digest));
   return {contract:proof,task,key,...data,identity:hash(e.header.messageId)};
  },p.fail).stamp===data.stamp;
 }
 function deliveryMail(task:string,delivery:string){
  const row=db.prepare(`SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=?
   AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.task')=?
   AND json_extract(result_json,'$.delivery')=? LIMIT 1`).get(w,actor.id,intent,task,delivery);
  return row?(JSON.parse(String(row.result_json)) as Plan).input:null;
 }
 return {saved,stored,save,part,plan,body,deliveryMail,threadItems,threadMessage,checkBytes,evidence};
}
