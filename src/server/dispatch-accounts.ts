import {refreshGoogle,type GoogleDesktop} from './dispatch-gmail.ts';
import type {GapIntent} from './dispatch-gap.ts';
import {replyArchive} from './dispatch-archive.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {EmailIntent,EmailOutcome,ReplyDecision,ReplyReview} from '../shared/dispatch.ts';
import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {AccountView,AccountEdit,Provider,Contact} from '../shared/dispatch-accounts.ts';
import type {mailVault} from './dispatch-vault.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {address,hash} from './dispatch-files.ts';
import {runOperation} from './reliable-operations.ts';

type Entry={id:string;provider:Provider;email:string;identity:string;generation:string;grant:string;read:boolean;suspended?:true};
type Event={action:'add'|'remove'|'default'|'restrict';entry:Entry;primary:string|null};
type Authorization=Pick<Entry,'email'|'identity'|'read'>&{secret:string};
type Owner={workspaceId:string;actor:LocalActor;scope(w:unknown):void;fail(code:'INVALID_INPUT'|'OPERATION_CONFLICT'|'STORAGE_UNKNOWN'):never};
const contract='aurora.dispatch-accounts/1';
function ensure(ok:unknown,code='INVALID_INPUT'):asserts ok{if(!ok)throw Error(code);}

// A single delta per operation. Never store authorization values, including
// hashes of the user-entered code, in workspace receipts or request digests.
export function dispatchDirectory(db:DatabaseSync,p:Owner,contents:ContentCommands|undefined,legacy:()=>Contact[]){
 const {workspaceId:w,actor}=p;
 function read(){
  p.scope(w);
  const rows=db.prepare("SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')=? ORDER BY rowid").all(w,actor.id,contract);
  const accounts=new Map<string,Entry>();
  let primary:string|null=null;
  for(const row of rows){
   const event=JSON.parse(String(row.result_json)) as Event;
   if(event.action==='remove')accounts.delete(event.entry.id);
   else accounts.set(event.entry.id,event.entry);
   primary=event.primary;
  }
  return {accounts:[...accounts.values()],primary,revision:rows.length};
 }
 function check(input:AccountEdit){
  p.scope(input.workspaceId);ensure(uuid(input.operationId));
  const state=read();
  ensure(state.revision===input.expectedRevision,'REVISION_CONFLICT');
  return state;
 }
 function change(input:AccountEdit,event:Event){
  return runOperation(db,w,actor,input.operationId,{action:contract,revision:input.expectedRevision,event},()=>{
   check(input);
   return {contract,...event,revision:input.expectedRevision+1};
  },p.fail);
 }
 function reserve(input:AccountEdit,provider:Provider,id:string|null){
  check(input);
  const request={action:'mail.authorize',provider,id,revision:input.expectedRevision};
  const intent=runOperation(db,w,actor,input.operationId,request,()=>({contract:'aurora.dispatch-authorization/1',grant:randomUUID()}),p.fail);
  return intent.grant;
 }
 function contacts(){
  p.scope(w);
  const items=new Map(legacy().map(c=>[c.key,c]));
  const rows=db.prepare("SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')='aurora.dispatch-contact/1' ORDER BY rowid").all(w,actor.id);
  for(const row of rows){
   const {value}=JSON.parse(String(row.result_json)) as {value:Contact};
   items.set(value.key,value);
  }
  return [...items.values()];
 }
 function saveContact(input:{workspaceId:string;operationId:string;value:Contact}){
  p.scope(input.workspaceId);
  const {value:v,operationId}=input;
  ensure(v&&Object.keys(v).sort().join()==='email,enabled,key,name,note,rev'&&typeof v.name==='string'&&v.name.trim()&&v.name.length<=80&&
   typeof v.note==='string'&&v.note.length<=500&&!/[\p{C}]/u.test(v.name+v.note)&&typeof v.enabled==='boolean'&&Number.isSafeInteger(v.rev)&&
   (uuid(v.key)||v.key===''&&v.rev===0));
  const email=address(v.email);
  return runOperation(db,w,actor,operationId,{action:'dispatch-contact',value:v},()=>{
   const all=contacts(),old=all.find(c=>c.key===v.key);
   ensure(!v.key||old&&v.rev===old.rev,'REVISION_CONFLICT');
   ensure(!all.some(c=>c.key!==v.key&&c.email.toLowerCase()===email.toLowerCase()),'CONTACT_EXISTS');
   ensure(!v.enabled||!read().accounts.some(a=>a.email.toLowerCase()===email.toLowerCase()),'SELF');
   const value={key:v.key||randomUUID(),rev:v.rev+1,email,name:v.name.trim(),note:v.note.trim(),enabled:v.enabled};
   return {contract:'aurora.dispatch-contact/1',value};
  },p.fail).value;
 }
 function sentTasks(workspace:string){
  p.scope(workspace);
  return db.prepare(`SELECT DISTINCT json_extract(result_json,'$.taskId') task FROM root_operations
   WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')='aurora.dispatch-send/1'`).all(w,actor.id).map(row=>String(row.task));
 }
 function sends(workspace:string,task:string,id?:string){
  p.scope(workspace);ensure(uuid(task)&&(!id||uuid(id)));
  return submissionRows(db,w,actor.id,task,id);
 }
 function submit(intent:EmailIntent,verify:()=>void){
  p.scope(intent.packet.input.workspaceId);
  beginGapOrSend(intent,verify);
 }
 function finish(intent:EmailIntent,outcome:EmailOutcome){
  p.scope(intent.packet.input.workspaceId);
  return finishGapOrSend(intent,outcome);
 }
 function reconcile(intent:EmailIntent,evidence?:string){
  p.scope(intent.packet.input.workspaceId);
  const outcome:EmailOutcome={contract:'aurora.dispatch-result/1',state:evidence?'rejected':'accepted',manual:true,operationId:intent.operationId,
   at:new Date().toISOString(),...(evidence?{nonSubmissionEvidence:evidence}:{})};
  const decision=evidence?{action:'dispatch-confirm-rejected',original:intent.operationId,evidence}:{action:'dispatch-confirm-received',original:intent.operationId};
  return runOperation(db,w,actor,intent.proofId,decision,()=>{
   const row=sends(w,intent.taskId,intent.operationId)[0];
   ensure(row&&!row.registered&&(!row.outcome||row.outcome.state==='unknown'),'CHECK_RESULT');
   return outcome;
  },p.fail);
 }
 const reviewContract='aurora.dispatch-reply-review/1';
 type Decision=ReplyReview&{contract:string;key:string;fingerprint:string;messageHash?:string;task:string;previous:string|null;operationId:string};
 function latestReview(workspace:string,key:string):Decision|null{
  p.scope(workspace);
  const row=db.prepare(`SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=?
   AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.key')=? ORDER BY rowid DESC LIMIT 1`)
   .get(w,actor.id,reviewContract,key);
  return row?JSON.parse(String(row.result_json)):null;
 }
 // A provider UID identifies an item only within its folder and validity period.
 // A prior decision or archived original under another key needs fresh review.
 function priorMessages(workspace:string,account:string){
  p.scope(workspace);
  const seen=new Map<string,Set<string>>();
  const rows=db.prepare(`SELECT json_extract(r.result_json,'$.key') k,json_extract(r.result_json,'$.messageHash') digest,
   json_extract(r.result_json,'$.header.messageId') mid FROM root_operations r JOIN root_operations s
   ON s.id=coalesce(json_extract(r.result_json,'$.roundId'),json_extract(r.result_json,'$.round'))
   AND s.actor_id=r.actor_id AND s.workspace_id=r.workspace_id
   WHERE r.workspace_id=? AND r.actor_id=? AND json_extract(r.result_json,'$.contract') IN (?,'aurora.dispatch-original/1')
   AND json_extract(s.result_json,'$.contract')='aurora.dispatch-send/1' AND json_extract(s.result_json,'$.account')=?`).all(w,actor.id,reviewContract,account);
  for(const row of rows){
   if(!row.digest&&!row.mid)continue;
   const digest=row.digest?String(row.digest):hash(String(row.mid));
   if(!seen.has(digest))seen.set(digest,new Set());
   seen.get(digest)!.add(String(row.k));
  }
  return (mid:string,key:string)=>{
   const keys=mid&&seen.get(hash(mid));
   return !!keys&&(!keys.has(key)||keys.size>1);
  };
 }
 function review(input:ReplyDecision,task:string,fingerprint:string,messageHash:string){
  p.scope(input.workspaceId);
  ensure(uuid(input.operationId)&&uuid(input.roundId)&&uuid(task)&&/^[a-f0-9]{64}$/u.test(input.key)&&
   Number.isSafeInteger(input.expectedRevision)&&input.expectedRevision>=0&&typeof input.verified==='boolean'&&
   (input.action==='exclude'||input.action==='link'&&input.verified)&&typeof input.reason==='string'&&
   input.reason.length<=200&&!/[\p{C}]/u.test(input.reason));
  return runOperation(db,w,actor,input.operationId,{action:reviewContract,input,task,fingerprint},():Decision=>{
   const last=latestReview(w,input.key);
   ensure((last?.revision??0)===input.expectedRevision,'REVISION_CONFLICT');
   ensure(!last||last.fingerprint===fingerprint&&input.reason.trim()&&
    (last.action!==input.action||last.roundId!==input.roundId),'CHECK_ORIGINAL');
   const send=sends(w,task,input.roundId)[0];
   ensure(send?.registered&&send.outcome?.state==='accepted','CHECK_ORIGINAL');
   return {contract:reviewContract,key:input.key,fingerprint,messageHash,task,previous:last?.operationId??null,
    operationId:input.operationId,revision:input.expectedRevision+1,action:input.action,roundId:input.roundId,
    at:new Date().toISOString(),reason:input.reason.trim()};
  },p.fail);
 }
 function gapResult(workspace:string,task:string,gap:string,request=false){
  p.scope(workspace);ensure(uuid(task)&&uuid(gap));
  const row=db.prepare(`SELECT i.id,i.result_json intent,o.result_json outcome FROM root_operations i
    LEFT JOIN root_operations o ON o.workspace_id=i.workspace_id AND o.actor_id=i.actor_id AND o.id=json_extract(i.result_json,'$.outcomeId')
    WHERE i.workspace_id=? AND i.actor_id=? AND json_extract(i.result_json,'$.contract')=?
     AND json_extract(i.result_json,'$.taskId')=? AND json_extract(i.result_json,?)=? ORDER BY i.rowid DESC LIMIT 1`)
   .get(w,actor.id,request?'aurora.dispatch-request/1':'aurora.dispatch-gap/1',task,request?'$.requestId':'$.gapId',gap);
  if(!row)return null;
  const intent=JSON.parse(String(row.intent)) as GapIntent;
  const outcome=row.outcome?JSON.parse(String(row.outcome)) as EmailOutcome:null;
  ensure(row.id===intent.operationId&&(!outcome||outcome.contract==='aurora.dispatch-result/1'&&outcome.operationId===intent.operationId),'CHECK_RESULT');
  return {intent,outcome};
 }
 function beginGapOrSend(intent:GapIntent|EmailIntent,verify:()=>void){
  let fresh=false;
  runOperation(db,w,actor,intent.operationId,{action:intent.contract,intent},()=>{verify();fresh=true;return intent;},p.fail);
  ensure(fresh,'CHECK_RESULT');
 }
 function finishGapOrSend(intent:GapIntent|EmailIntent,outcome:EmailOutcome){
  return runOperation(db,w,actor,intent.outcomeId,{action:outcome.contract,outcome},()=>outcome,p.fail);
 }
 function limited(account:string){
  p.scope(w);
  return !!db.prepare(`SELECT 1 FROM root_operations i JOIN root_operations o ON o.id=json_extract(i.result_json,'$.outcomeId')
    AND i.actor_id=o.actor_id AND i.workspace_id=o.workspace_id
    WHERE i.workspace_id=? AND i.actor_id=? AND json_extract(i.result_json,'$.contract') IN ('aurora.dispatch-send/1','aurora.dispatch-gap/1','aurora.dispatch-request/1')
     AND json_extract(i.result_json,'$.account')=? AND json_extract(o.result_json,'$.state')='rejected'
     AND unixepoch(json_extract(o.result_json,'$.at'),'subsec')+json_extract(o.result_json,'$.retrySeconds')>? LIMIT 1`).get(w,actor.id,account,Date.now()/1000);
 }
 return {gapResult,beginGap:beginGapOrSend,finishGap:finishGapOrSend,archive:replyArchive(db,p,contents),latestReview,priorMessages,review,check,read,change,reserve,contacts,saveContact,sentTasks,sends,submit,finish,reconcile,limited};
}
type Directory=ReturnType<typeof dispatchDirectory>;
export function accounts(records:Directory,generation:string,vault:ReturnType<typeof mailVault>){
 function active(entry:Entry){return entry.generation===generation&&!entry.suspended;}
 function read():AccountView{
  const state=records.read();
  return {revision:state.revision,accounts:state.accounts.map(item=>({
   id:item.id,provider:item.provider,email:item.email,active:active(item),read:active(item)&&item.read,primary:active(item)&&item.id===state.primary,
  }))};
 }
 function find(input:AccountEdit,id:string){
  const current=records.check(input),entry=current.accounts.find(e=>e.id===id);
  ensure(entry,'ACCOUNT_UNKNOWN');
  return {current,entry};
 }
 async function remove(entry:Entry){
  if(entry.generation===generation)try{await vault.remove(entry.id,entry.grant);}catch{throw Error('CLEANUP_REQUIRED');}
 }
 async function connect(input:AccountEdit,provider:Provider,id:string|null,authorize:()=>Promise<Authorization>,signal?:AbortSignal){
  const state=records.check(input),old=id?find(input,id).entry:null;
  ensure(!old||old.provider===provider,'IDENTITY_MISMATCH');
  const grant=records.reserve(input,provider,id);
  signal?.throwIfAborted();
  const auth=await authorize();
  signal?.throwIfAborted();records.check(input);
  const email=address(auth.email).toLowerCase(),identity=auth.identity;
  ensure(identity&&identity.length<=255&&typeof auth.read==='boolean');
  ensure(!old||old.identity===identity&&old.email===email,'IDENTITY_MISMATCH');
  ensure(!state.accounts.some(a=>a.id!==id&&(a.email===email||a.provider===provider&&a.identity===identity)),'ACCOUNT_EXISTS');
  const entry:Entry={id:old?.id??randomUUID(),grant,provider,email,identity,generation,read:auth.read};
  const primary=state.accounts.find(a=>active(a)&&a.id===state.primary)?.id??entry.id;
  await vault.add(entry.id,grant,auth.secret);
  try{
   ensure(await vault.get(entry.id,grant)===auth.secret,'VAULT_UNAVAILABLE');
   signal?.throwIfAborted();
   records.change({...input,operationId:grant},{action:'add',entry,primary});
  }catch(e){
   if(!(e&&typeof e==='object'&&'code' in e&&e.code==='STORAGE_UNKNOWN'))await remove(entry);
   throw e;
  }
  if(old)await remove(old);
  return read();
 }
 function primary(input:AccountEdit,id:string){
  const {entry}=find(input,id);ensure(active(entry),'REAUTHORIZE');
  records.change(input,{action:'default',entry,primary:id});
  return read();
 }
 async function disconnect(input:AccountEdit,id:string){
  const {current,entry}=find(input,id);
  const primary=current.primary===id?current.accounts.find(a=>a.id!==id&&active(a))?.id??null:current.primary;
  records.change(input,{action:'remove',entry,primary});
  await remove(entry);
  return read();
 }
 async function credential(input:AccountEdit,id:string){
  const {entry}=find(input,id);ensure(active(entry),'REAUTHORIZE');
  // A delayed failure cannot disable a replacement grant. Keep the vault
  // entry for explicit disconnection/reconnection, never for another identity.
  function restrict(scope:'all'|'read'){
   const state=records.read(),live=state.accounts.find(a=>a.id===id);
   if(!live||live.grant!==entry.grant||!active(live)||scope==='read'&&!live.read)return;
   const primary=scope==='all'&&state.primary===id?state.accounts.find(a=>a.id!==id&&active(a))?.id??null:state.primary;
   records.change({...input,expectedRevision:state.revision,operationId:randomUUID()},
    {action:'restrict',entry:scope==='all'?{...live,suspended:true}:{...live,read:false},primary});
  }
  const secret=await vault.get(id,entry.grant);
  records.check(input);
  if(!secret){restrict('all');throw Error('REAUTHORIZE');}
  async function google(client:GoogleDesktop,read:boolean,request:typeof fetch=fetch){
   ensure(entry.provider==='gmail'&&(!read||entry.read)&&secret,'REAUTHORIZE');
   records.check(input);
   try{
    const grant=await refreshGoogle(client,{subject:entry.identity,email:entry.email,read,refreshToken:secret,accessToken:''},request);
    records.check(input);
    if(read&&!grant.read)restrict('read');
    return grant;
   }catch(e){
    if(e instanceof Error&&['REAUTHORIZE','SEND_DENIED','IDENTITY_MISMATCH'].includes(e.message))restrict('all');
    throw e;
   }
  }
  return {entry,secret,google,restrict};
 }
 return {read,connect,primary,disconnect,credential};
}


// One read for the whole mailbox. Never expose message contents or recipients on task rows.
function submissionRows(db:DatabaseSync,w:string,actorId:string,task?:string,id?:string){
  const rows=db.prepare(`SELECT i.id,i.result_json intent,coalesce(o2.result_json,o.result_json) outcome,
    EXISTS(SELECT 1 FROM collaboration_facts f WHERE f.workspace_id=i.workspace_id AND f.task_id=json_extract(i.result_json,'$.taskId') AND f.handoff_id=i.id AND
     f.operation_id=json_extract(i.result_json,'$.factId')) registered
    FROM root_operations i LEFT JOIN root_operations o ON o.workspace_id=i.workspace_id AND o.actor_id=i.actor_id
     AND o.id=json_extract(i.result_json,'$.outcomeId')
    LEFT JOIN root_operations o2 ON o2.workspace_id=i.workspace_id AND o2.actor_id=i.actor_id
     AND o2.id=json_extract(i.result_json,'$.proofId') AND json_extract(o2.result_json,'$.manual')=1
     AND (o.id IS NULL OR json_extract(o.result_json,'$.state')='unknown')
     AND (json_extract(o2.result_json,'$.state')='accepted' OR
       (json_extract(o2.result_json,'$.state')='rejected' AND length(trim(json_extract(o2.result_json,'$.nonSubmissionEvidence'))) BETWEEN 1 AND 500))
    WHERE i.workspace_id=? AND i.actor_id=? AND json_extract(i.result_json,'$.contract')='aurora.dispatch-send/1'
     AND (? IS NULL OR json_extract(i.result_json,'$.taskId')=?) AND (? IS NULL OR i.id=?) ORDER BY i.rowid DESC`).all(w,actorId,task??null,task??null,id??null,id??null);
  return rows.map(row=>{
   const intent=JSON.parse(String(row.intent)) as EmailIntent;
   const outcome=row.outcome?JSON.parse(String(row.outcome)) as EmailOutcome:null;
   ensure(row.id===intent.operationId&&(!task||intent.taskId===task)&&(!outcome||outcome.contract==='aurora.dispatch-result/1'&&outcome.operationId===intent.operationId),'CHECK_RESULT');
   return {intent,outcome,registered:!!row.registered};
  });
}
export function mailSignals(db:DatabaseSync,workspace:string,actor:string){
 const signals=new Map<string,'held'|'failed'|'sent'>();
 for(const {intent,outcome,registered} of submissionRows(db,workspace,actor)){
  if(!signals.has(intent.taskId))signals.set(intent.taskId,outcome?.state==='rejected'?'failed':registered&&outcome?.state==='accepted'?'sent':'held');
 }
 return signals;
}
