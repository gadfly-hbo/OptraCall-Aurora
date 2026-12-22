import {handoffBody} from '../shared/handoff-body.ts';
import type {DatabaseSync} from 'node:sqlite';
import {isDeepStrictEqual as equal} from 'node:util';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {HandoffSnapshot} from '../shared/collaboration-contracts.ts';
import type {MailContact} from '../shared/agent-mail.ts';
import type {Entry,Thread} from './agent-mail-store.ts';
import {replyMeanings} from '../shared/agent-mail.ts';
import {newReplyText,temporaryRecipient,address,mailSubject,containsResult,bundle,classify,contact,file,invitation,requireMail as ensure,safeName,same} from './agent-mail-message.ts';
import {createContentCommands} from './content-commands.ts';
import {parseStrictJson} from './json-input.ts';
import {marketPackageData,validateMarketSeal,parseMarketConnection,type MarketConnection} from './market-records.ts';
import {digest,uuid,validateEvent,type MarketEvent} from './market-protocol.ts';

const parse=(raw:unknown)=>parseStrictJson(Buffer.from(String(raw)));
const timestamp=(s:unknown)=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const hash=(s:unknown)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function fields(value:object,required:string,optional=''){
 const keys=required.split(' '),allowed=new Set([...keys,...optional.split(' ')]);
 ensure(value&&keys.every(k=>Object.hasOwn(value,k))&&Object.keys(value).every(k=>k&&allowed.has(k)));
}
function person(v:MailContact){
 ensure(uuid(v.key)&&Number.isSafeInteger(v.rev)&&v.rev>0&&equal(v,{...contact(v),key:v.key,rev:v.rev}));
}

function verifyEntry(db:DatabaseSync,w:string,actor:string,t:Thread,e:Entry,previous:Map<string,Entry>){
 fields(e,'key kind at from subject body files status reason actions','deliveryId version rfc sourceId fingerprint registered replyFor requestId gap recorded disposition reply deferredDownload');
 const first=t.entries[0]!,outgoing=e.sourceId===undefined;
 ensure(uuid(e.key)&&!previous.has(e.key)&&typeof e.body==='string'&&typeof e.subject==='string'&&typeof e.reason==='string'&&
  (timestamp(e.at)||!outgoing&&e.at==='')&&Array.isArray(e.actions)&&new Set(e.actions).size===e.actions.length);
 ensure(Array.isArray(e.files)&&e.files.length<=50);
 let size=0;
 for(const f of e.files){
  fields(f,'name size sha256 contentId text');
  ensure(typeof f.name==='string'&&safeName(f.name)&&hash(f.sha256)&&Number.isSafeInteger(f.size)&&f.size>0&&
   (f.text===null||typeof f.text==='string'&&Buffer.byteLength(f.text)===f.size&&digest(f.text)===f.sha256));
  size+=f.size;
  if(f.contentId===null)ensure(e===first&&t.mode==='direct');
  else ensure(uuid(f.contentId)&&db.prepare('SELECT 1 FROM stored_contents WHERE workspace_id=? AND actor_id=? AND id=? AND name=? AND size_bytes=? AND sha256=?')
   .get(w,actor,f.contentId,f.name,f.size,f.sha256));
 }
 ensure(size<=20*1024**2);
 if(outgoing){
  ensure(!e.reply&&!e.deferredDownload);
  ensure((e.recorded===undefined||e.recorded===true)&&e.from===t.sender&&e.body.trim()&&e.body.indexOf('\0')<0&&e.deliveryId===undefined&&e.version===undefined&&
   e.fingerprint===undefined&&e.registered===undefined&&e.rfc===undefined&&e.requestId===undefined&&e.disposition===undefined);
  if(e===first)ensure(!e.replyFor&&!e.gap);
  else{
   ensure(!e.files.length&&e.subject==='Re: '+first.subject&&['请求停止','答复','退回补充'].includes(e.kind));
   const original=e.replyFor&&previous.get(e.replyFor);
   if(e.kind==='请求停止')ensure(!e.replyFor&&!e.gap);
   else if(e.kind==='答复')ensure(original&&original.requestId&&!e.gap);
   else ensure(original&&original.deliveryId&&original.version&&uuid(e.gap)&&db.prepare(
    'SELECT 1 FROM delivery_gaps WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? AND id=?').get(w,t.task,original.deliveryId,original.version,e.gap));
  }
  if(e.recorded===true)ensure((e.status==='sent'||e===first&&e.status==='excluded')&&!e.actions.length);
  else if(e.status==='failed')ensure(equal(e.actions,['retry'])||e===first&&equal(e.actions,['retry','cancel']));
  else ensure((e.status==='unknown'||e.status==='sent')&&equal(e.actions,['resolve']));
  return;
 }
 ensure(t.mode==='direct'&&first.recorded&&first.status==='sent'&&e.recorded===undefined&&e.replyFor===undefined&&
  typeof e.sourceId==='string'&&/^[\w-]{1,512}$/.test(e.sourceId)&&hash(e.fingerprint)&&timestamp(e.registered)&&
  (e.rfc===undefined||typeof e.rfc==='string'&&!/[\p{Cc}\p{Cs}]/u.test(e.rfc))&&
  mailSubject(e.subject,first.subject));
 address(e.from);
 if(e.deferredDownload!==undefined)ensure(e.deferredDownload===true&&['partial','excluded'].includes(e.status));
 if(mailSubject(e.subject,first.subject)==='bounce'||e.kind==='疑似退信'){
  ensure(mailSubject(e.subject,first.subject)==='bounce'&&e.kind==='疑似退信'&&!e.files.length&&e.body===''&&
   (e.status==='check'||e.status==='excluded')&&e.actions.every(a=>a==='exclude'));
 }
 const deliver=['交付','阶段交付','补交'].includes(e.kind);
 if(e.reply){
  fields(e.reply,'text references attachments');
  ensure(e.reply.text===newReplyText(e.body)&&Array.isArray(e.reply.references)&&e.reply.references.every(x=>typeof x==='string')&&
   Array.isArray(e.reply.attachments)&&e.reply.attachments.length<=50&&e.reply.attachments.every(a=>safeName(a.name)&&Number.isSafeInteger(a.size)&&a.size>0)&&
   e.reply.attachments.reduce((n,a)=>n+a.size,0)<=20*1024**2&&e.files.every((f,i)=>f.name===e.reply!.attachments[i]?.name&&f.size===e.reply!.attachments[i]?.size)&&
   (e.status==='applied'?replyMeanings.some(k=>k===e.kind):e.kind==='普通回信'));
  if(e.status==='applied'||e.actions.includes('confirm'))ensure(e.files.length===e.reply.attachments.length);
 }
 ensure(!e.files.length||deliver||e.reply);
 if(e.status==='applied'||e.status==='partial'||e.actions.includes('confirm')){
  ensure(same(e.from,t.contact.email)&&(e.reply||e.kind!=='未分类'&&classify(e.body)===e.kind)&&e.body.length<=100000&&!/[\0\p{Cs}]/u.test(e.body));
 }
 if(e.status!=='applied'){
  ensure(!e.deliveryId&&!e.version&&!e.requestId&&!e.gap&&!e.disposition);
  if(e.status==='check')ensure(e.actions.every(a=>a==='confirm'||a==='exclude'));
  else if(e.status==='partial')ensure((deliver||e.reply)&&e.actions.every(a=>a==='recover'||a==='exclude'));
  else ensure(e.status==='excluded'&&!e.actions.length);
  return;
 }
 ensure(timestamp(e.disposition)&&e.actions.every(a=>a==='reply'&&(e.kind==='提问'||deliver&&e.kind!=='阶段交付')));
 const body=e.reply?.text??e.body.slice(e.kind.length+2).trim();
 if(deliver){
  ensure(e.files.length||containsResult(body,!!e.reply));
  ensure(uuid(e.deliveryId)&&e.version&&!e.requestId&&db.prepare(
   'SELECT 1 FROM delivery_versions WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? AND handoff_id=? AND operation_id=? AND actor_id=? AND kind=?')
   .get(w,t.task,e.deliveryId,e.version,t.handoffId,e.key,actor,e.kind==='阶段交付'?'stage':'final'));
  const actual=db.prepare(`SELECT m.kind,m.original_content_id,m.expected_sha256,m.expected_size,c.actor_id,c.sha256,c.size_bytes
   FROM delivery_materials m LEFT JOIN stored_contents c ON c.workspace_id=m.workspace_id AND c.id=m.original_content_id
   WHERE m.workspace_id=? AND m.task_id=? AND m.delivery_id=? AND m.version=? ORDER BY m.ordinal`).all(w,t.task,e.deliveryId,e.version);
  ensure(actual.length>0&&actual.length===e.files.length+Number(!!body)&&actual.every(m=>
   m.actor_id===actor&&m.sha256===m.expected_sha256&&m.size_bytes===m.expected_size));
  if(body)ensure(actual[0]!.kind==='body'&&actual[0]!.sha256===digest(body)&&actual[0]!.size_bytes===Buffer.byteLength(body));
  ensure(actual.slice(body?1:0).every((m,i)=>m.kind==='file'&&m.original_content_id===e.files[i]!.contentId));
  if(e.kind==='补交')ensure(uuid(e.gap)&&db.prepare('SELECT 1 FROM gap_responses WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? AND gap_id=?')
   .get(w,t.task,e.deliveryId,e.version,e.gap));
  else ensure(!e.gap);
 }else{
  ensure(!e.deliveryId&&!e.version&&!e.gap);
  if(e.kind==='提问')ensure(uuid(e.requestId)&&db.prepare("SELECT 1 FROM collaboration_requests WHERE workspace_id=? AND task_id=? AND handoff_id=? AND id=? AND operation_id=? AND actor_id=? AND message=? AND kind='clarification'")
   .get(w,t.task,t.handoffId,e.requestId,e.key,actor,body));
  else{
   const fact=db.prepare('SELECT kind FROM collaboration_facts WHERE workspace_id=? AND task_id=? AND handoff_id=? AND operation_id=?')
    .get(w,t.task,t.handoffId,e.key);
   const kinds=e.kind==='承接'?['accepted','adopted']:e.kind==='婉拒'?['declined']:e.kind==='进展'?['started','progress']:[];
   ensure(!e.requestId&&fact&&kinds.includes(String(fact.kind)));
  }
 }
}

// The imported database is not a source of device credentials, pairing or permission to execute.
export function verifyMailRecords(db:DatabaseSync,w:string,actor:LocalActor){
 const contacts=new Map<string,MailContact>(),emails=new Set<string>(),used=new Set<string>();
 const target=db.prepare('SELECT 1 FROM tasks WHERE workspace_id=? AND id=?');
 const op=db.prepare('SELECT handoff_id,event,parent,connection FROM market_intents WHERE workspace_id=? AND actor_id=? AND task_id=? AND operation=?');
 const handoff=db.prepare(`SELECT b.body,h.snapshot_json FROM handoffs h
  JOIN brief_documents d ON d.workspace_id=h.workspace_id AND d.id=h.brief_id AND d.task_id=h.task_id
  JOIN brief_versions b ON b.workspace_id=d.workspace_id AND b.document_id=d.id AND b.version=h.brief_version
  WHERE h.workspace_id=? AND h.actor_id=? AND h.task_id=? AND h.id=? AND h.visibility='restricted' AND h.recipient=? AND h.brief_version=?`);
 for(const r of db.prepare("SELECT * FROM agent_mail_records WHERE kind='contact' UNION ALL SELECT * FROM agent_mail_records WHERE kind!='contact'").iterate()){
  ensure(r.workspace_id===w&&r.actor===actor.id&&typeof r.payload==='string'&&uuid(r.id));
  const record=parse(r.payload) as {key:string;task?:string};
  ensure(record?.key===r.id);
  if(r.kind==='contact'){
   const c=record as MailContact;
   person(c);
   ensure(r.task_id===null&&!emails.has(c.email.toLowerCase()));
   contacts.set(c.key,c);emails.add(c.email.toLowerCase());
   continue;
  }
  ensure(record.task===r.task_id&&uuid(r.task_id)&&target.get(w,r.task_id));
  if(r.kind==='seal'){
   const intent=op.get(w,actor.id,r.task_id,r.id);
   ensure(intent);
   const {cancelling,...event}=parse(intent.event) as MarketEvent&{cancelling?:number};
   ensure((cancelling===undefined||cancelling===1)&&validateEvent(event)&&event.handoff===intent.handoff_id);
   const route=parseMarketConnection(String(intent.connection));
   ensure(route&&/^[0-9a-f]{40}$/.test(String(intent.parent)));
   validateMarketSeal(record,event,String(intent.parent),route);
   continue;
  }
  ensure(r.kind==='thread');
  const t=record as Thread;
  fields(t,'key task mode sender version generation contact handoffId code sync lastSync status entries','failure');
  address(t.sender);
  const current=contacts.get(t.contact.key);
  if(t.contact.rev===0)ensure(t.mode==='direct'&&!same(t.contact.email,t.sender)&&equal(t.contact,temporaryRecipient(t.contact.email)));
  else{
   person(t.contact);
   ensure(current&&t.contact.enabled&&(current.rev>t.contact.rev||equal(current,t.contact)));
  }
  ensure(hash(t.generation)&&Number.isSafeInteger(t.version)&&t.version>=0&&typeof t.sync==='boolean'&&
   (t.lastSync===null||timestamp(t.lastSync))&&typeof t.status==='string'&&(t.failure===undefined||typeof t.failure==='string')&&
   Array.isArray(t.entries)&&t.entries.length&&typeof t.code==='string');
  const first=t.entries[0]!;
  ensure(first.sourceId===undefined);
  // A confirmed pre-submit cancellation can be followed by the same invitation.
  if(first.status!=='excluded'){ensure(!used.has(t.code));used.add(t.code);}
  if(t.mode==='invite'){
   const legacy=first.subject==='协作邀请 · '+t.code;
   const segments=first.body.split(legacy?'\n\n':'\n');
   ensure(/^IN-[A-F0-9]{18}$/.test(t.code)&&t.handoffId===null&&!t.sync&&!t.lastSync&&t.entries.length===1&&
    first.kind==='仅邀请'&&!first.files.length&&(legacy||first.subject==='Aurora 协作邀请 · '+t.code)&&
    first.body===invitation(segments.length===(legacy?4:3)?segments[1]!:'',legacy?t.code:undefined));
  }else{
   ensure(t.mode==='direct'&&/^EM-[A-F0-9]{18}$/.test(t.code)&&uuid(t.handoffId)&&!used.has(t.handoffId));
   used.add(t.handoffId);
   const h=handoff.get(w,actor.id,t.task,t.handoffId,t.contact.email,t.version);
   ensure(h&&first.kind==='邮件委托'&&first.subject==='【任务委托 · '+t.code+' · v'+t.version+'】'&&first.files.length>0);
   const s=parse(h.snapshot_json) as HandoffSnapshot;
   ensure(s.task.id===t.task&&s.brief.version===t.version&&(s.brief.body===h.body||s.brief.body===handoffBody(String(h.body)).body)&&s.brief.taskId===t.task);
   if(first.recorded&&first.status==='sent')ensure(db.prepare(
    "SELECT 1 FROM collaboration_facts WHERE workspace_id=? AND task_id=? AND handoff_id=? AND operation_id=? AND kind='sent'")
    .get(w,t.task,t.handoffId,first.key));
  }
  const entries=new Map<string,Entry>();
  for(const e of t.entries){
   verifyEntry(db,w,actor.id,t,e,entries);
   entries.set(e.key,e);
  }
 }
}

export async function verifyMailFiles(dir:string,db:DatabaseSync,w:string,actor:LocalActor){
 if(!db.prepare("SELECT 1 FROM agent_mail_records WHERE kind IN ('thread','seal') LIMIT 1").get())return;
 const contents=createContentCommands(db,w,actor,dir);
 const get=db.prepare("SELECT snapshot_json,recipient FROM handoffs WHERE workspace_id=? AND task_id=? AND id=? AND actor_id=? AND visibility='restricted'");
 function selected(task:string,handoff:string,recipient:string){
  const h=get.get(w,task,handoff,actor.id);
  ensure(h&&same(String(h.recipient),recipient));
  const s=parse(h.snapshot_json) as HandoffSnapshot;
  ensure(s.task.id===task&&s.brief.taskId===task&&Array.isArray(s.contents)&&s.contents.length<=64);
  const ids=new Set(db.prepare('SELECT content_id FROM handoff_contents WHERE workspace_id=? AND handoff_id=?').all(w,handoff).map(r=>r.content_id));
  let size=0;
  for(const item of s.contents){
   ensure(ids.delete(item.id)&&equal(contents.get(w,item.id),item));
   size+=item.sizeBytes;
  }
  ensure(!ids.size&&size<=20*1024**2);
  return s;
 }
 const op=db.prepare('SELECT event,connection FROM market_intents WHERE workspace_id=? AND task_id=? AND operation=?');
 for(const row of db.prepare("SELECT kind,payload FROM agent_mail_records WHERE kind IN ('thread','seal')").iterate()){
  if(row.kind==='seal'){
   const {key,task,mailAuthorization}=parse(row.payload) as {key:string;task:string;mailAuthorization:{digest:string;issuer:string;device:string}};
   const intent=op.get(w,task,key)!;
   const event=parse(intent.event) as MarketEvent,route=parse(intent.connection) as MarketConnection;
   ensure(event.target===route.publisher&&mailAuthorization.issuer!==mailAuthorization.device);
   const snapshot=selected(task,event.handoff,route.login);
   ensure(event.message===snapshot.task.name.slice(0,200));
   const base=await marketPackageData(w,contents,snapshot);
   ensure(digest(base)===mailAuthorization.digest&&digest(JSON.stringify({...JSON.parse(base),mailAuthorization}))===event.digest);
   continue;
  }
  const t=parse(row.payload) as Thread;
  if(t.mode!=='direct')continue;
  const snapshot=selected(t.task,t.handoffId!,t.contact.email);
  const original=await bundle(w,contents,snapshot,t.code,true,t.entries[0]!.body),first=t.entries[0]!;
  ensure(first.body===original.body&&equal(first.files,original.files));
  for(const e of t.entries.slice(1))for(const item of e.files){
   const {bytes}=await contents.read(w,item.contentId!);
   ensure(equal(item,file(item.name,Buffer.from(bytes),item.contentId)));
  }
 }
}
