import {linkedOwner} from './linked-round.ts';
import {nativeRound} from './buddy-outbox.ts';
import {unsettledSubmission} from './channel-eligibility.ts';
import {historicalFeedback,packetLimits,type DispatchCommands,type EmailIntent,type EmailOutcome,type ImportOrigin,type PacketInput,type PacketRecord,type RegisterPacket} from '../shared/dispatch.ts';
import {packetText,packetArchive} from './dispatch-package.ts';
import {address} from './dispatch-files.ts';
import {dispatchImporter} from './dispatch-import.ts';
import {requestDigest} from './reliable-operations.ts';
import {restrictedMethod} from './knowledge-impact.ts';
import {handoffBody} from '../shared/handoff-body.ts';
import type {SignedEvent} from './market-protocol.ts';
import {outboundBlocked} from './knowledge-outbound.ts';
import type {MaterialWritePort} from './material-source-types.ts';
import type {MaterialSnapshot} from '../shared/material-contracts.ts';
import type {BriefVersion} from '../shared/brief-contracts.ts';
import {deliveryTableExists} from './delivery-schema.ts';
import {resolveAccurateReferences} from './accurate-references.ts';
import {currentCaseMemory} from './case-memory.ts';
import {readPolicy,adoptedSources,internalDraft} from './assistant-policy.ts';
import type {TaskReference,TaskSourceRecord} from '../shared/task-contracts.ts';
import {randomUUID} from 'node:crypto';
import type {DatabaseSync,SQLOutputValue,SQLInputValue} from 'node:sqlite';
import type {CollaborationCommands,CollaborationInput,CollaborationReceipt,CollaborationView,Handoff,HandoffSnapshot,HandoffState,ManualFact,ManualFactInput,ManualFactKind,PrepareHandoffInput,CollaborationRequest,CollaborationRequestInput,CollaborationRequestUpdate} from '../shared/collaboration-contracts.ts';
import type {BriefCommands,BriefReference} from '../shared/brief-contracts.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {CaseRecordCommands} from '../shared/case-record-contracts.ts';
import type {ProjectRecordCommands} from '../shared/project-record-contracts.ts';
import type {CreateTaskInput,LocalActor,TaskRoot,CaseRoot,ProjectRoot} from '../shared/root-contracts.ts';
import type {RootErrorCode,RootStoredResult} from './root-commands.ts';
import {CollaborationError} from './collaboration-errors.ts';
import {checkContentSignal} from './content-errors.ts';

type Row=Record<string,SQLOutputValue>;
interface Port {
 createImported(input:CreateTaskInput,origin:ImportOrigin):TaskRoot;
 guardDispatch(task:string,authorized?:string):void;
 market(task:string,handoff:string|null):boolean;
 materialSources():MaterialWritePort;
 sourceHistory(ref:TaskReference):TaskSourceRecord[];
 workspaceId:string;actor:LocalActor;scope(value:unknown):void;uuid(value:unknown):string;text(value:unknown,max?:number,empty?:boolean):string;
 canonical(value:unknown):string;fail(code:RootErrorCode,current?:TaskRoot):never;
 getTask(id:string):TaskRoot;getCase(id:string):CaseRoot;getProject(id:string):ProjectRoot;
 updateTask(before:TaskRoot,fields:Record<string,SQLInputValue>):TaskRoot;
 operation<T extends RootStoredResult>(id:string,request:object,action:()=>T):T;
 briefs:BriefCommands;caseRecords:CaseRecordCommands;projectRecords:ProjectRecordCommands;
 contents?:ContentCommands;
}
const facts:ManualFactKind[]=['copied','exported','sent','resend','received','accepted','started','adopted','declined','expired','stopped','withdrawn','progress','question','awaiting_reply','blocked','unblocked','paused','resumed','local_terminated'];
const terminal=(s:HandoffState)=>['declined','expired','stopped','withdrawn','superseded'].includes(s.external);
const externalKinds=['sent','resend','received','accepted','started','adopted','declined','expired','stopped','withdrawn','progress','question','awaiting_reply','blocked','unblocked','paused','resumed'];
const prepareKeys=['omitBackground','workspaceId','operationId','id','expectedRevision','expectedCollaborationRevision','expectedBriefVersion','kind','predecessorId','recipient','visibility','publicSummary','referenceKeys','contentIds','requirementsConfirmed','note'];
const commonKeys=['workspaceId','operationId','id','expectedRevision','expectedCollaborationRevision'];
export function collaborationTableExists(db:DatabaseSync):boolean{return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='handoffs' AND type='table'").get();}
/** Actual collaboration history replaces status-only guesses; preparation/copy is not an external fact. */
export function hasCollaborationTrace(db:DatabaseSync,w:string,id:string):boolean {
 if(deliveryTableExists(db)&&db.prepare('SELECT 1 FROM delivery_versions WHERE workspace_id=? AND task_id=? LIMIT 1').get(w,id))return true;
 if(!deliveryTableExists(db)&&Number(db.prepare('PRAGMA user_version').get()?.user_version)>=15)throw Error('Delivery history unavailable');
 if(!collaborationTableExists(db))return false;
 if(unsettledSubmission(db,w,id))return true;
 if(Number(db.prepare('PRAGMA user_version').get()?.user_version)>=31&&db.prepare("SELECT 1 FROM market_intents WHERE workspace_id=? AND task_id=? AND state IN ('pending','unknown','confirmed')").get(w,id))return true;
 return !!db.prepare("SELECT 1 FROM collaboration_facts WHERE workspace_id=? AND task_id=? AND kind NOT IN ('copied','exported','local_terminated') LIMIT 1").get(w,id)
  ||!!db.prepare("SELECT 1 FROM collaboration_requests WHERE workspace_id=? AND task_id=? LIMIT 1").get(w,id);
}
export function createCollaborationCommands(db:DatabaseSync,p:Port):CollaborationCommands & {
 dispatch:DispatchCommands;
 bindDirect(busy:(task:string)=>boolean):void;
 prepareDirect(value:PrepareHandoffInput,enqueue:(h:Handoff,v:CollaborationView)=>void):Promise<CollaborationReceipt>;
 directFact(value:ManualFactInput):Promise<CollaborationReceipt>;
 prepareMail(value:PrepareHandoffInput,enqueue:(h:Handoff,v:CollaborationView)=>void):Promise<CollaborationReceipt>;
 mailFact(value:ManualFactInput):Promise<CollaborationReceipt>;
 checkHandoffAccess(taskId:string,id:string):void;
 prepareMarket(value:PrepareHandoffInput,options:object,enqueue:(h:Handoff,v:CollaborationView)=>void):Promise<CollaborationReceipt>;
 projectMarket(row:SignedEvent,commit:(at:string)=>void):void;
 verifyMarket(h:Handoff):Promise<()=>void>;
} {
 let busy=(_id:string)=>false;
 const w=p.workspaceId;
 const {market,guardDispatch}=p;
 function error(code:CollaborationError['code']):never{throw new CollaborationError(code);}
 function keys(value:unknown,allowed:string[]){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))p.fail('INVALID_INPUT');}
 function integer(value:unknown,min=0){if(!Number.isSafeInteger(value)||Number(value)<min)p.fail('INVALID_INPUT');return Number(value);}
 function bool(value:unknown){if(typeof value!=='boolean')p.fail('INVALID_INPUT');return value;}
 function choice<T extends string>(value:unknown,allowed:T[]):T{if(typeof value!=='string'||!allowed.includes(value as T))p.fail('INVALID_INPUT');return value as T;}
 function time(value:unknown):string|null {
  if(value===null)return null;if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString()!==value)p.fail('INVALID_INPUT');return value;
 }
 function scope(workspace:string,id:string){p.scope(workspace);return p.getTask(p.uuid(id));}
 function head(id:string){return db.prepare('SELECT * FROM collaboration_heads WHERE workspace_id=? AND task_id=?').get(w,id);}
 function baseline(i:CollaborationInput|PacketInput|RegisterPacket){const t=scope(i.workspaceId,i.id);p.uuid(i.operationId);integer(i.expectedRevision,1);integer(i.expectedCollaborationRevision);if(t.revision!==i.expectedRevision||Number(head(t.id)?.revision??0)!==i.expectedCollaborationRevision)p.fail('REVISION_CONFLICT',t);return t;}
 function newWork(t:TaskRoot){if(['done','terminated'].includes(t.status))p.fail('INVALID_STATE',t);if(t.caseId&&p.getCase(t.caseId).status==='closed')p.fail('PARENT_CLOSED',t);}
 function handoffValue(r:Row):Handoff{return {id:String(r.id),workspaceId:w,taskId:String(r.task_id),caseId:r.case_id as string|null,projectId:r.project_id as string|null,sequence:Number(r.sequence),kind:r.kind as Handoff['kind'],predecessorId:r.predecessor_id as string|null,recipient:String(r.recipient),visibility:r.visibility as Handoff['visibility'],publicSummary:String(r.public_summary),note:String(r.note),snapshot:JSON.parse(String(r.snapshot_json)) as HandoffSnapshot,actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},preparedAt:String(r.prepared_at)};}
 function getHandoff(t:TaskRoot,id:string){const row=db.prepare('SELECT * FROM handoffs WHERE workspace_id=? AND task_id=? AND id=?').get(w,t.id,p.uuid(id));if(!row)p.fail('NOT_FOUND');const handoff=handoffValue(row);for(const material of handoff.snapshot.materials??[]){if(material.reference.workspaceId!==w)p.fail('FORBIDDEN');if(material.reference.kind==='delivery'&&material.body!==null){if(!p.contents)p.fail('FORBIDDEN');p.contents.get(w,material.reference.contentId);}}return handoff;}
 function taskHandoffs(id:string){return db.prepare('SELECT * FROM handoffs WHERE workspace_id=? AND task_id=? ORDER BY sequence').all(w,id).map(handoffValue);}
 function taskFacts(id:string){return db.prepare('SELECT payload_json FROM collaboration_facts WHERE workspace_id=? AND task_id=? ORDER BY revision').all(w,id).map(r=>JSON.parse(String(r.payload_json)) as ManualFact);}
 function states(handoffs:Handoff[],rows:ManualFact[],adoptedId:string|null){
  const map=new Map<string,HandoffState>(handoffs.map(h=>[h.id,{handoffId:h.id,send:'unrecorded',external:'prepared',accepted:false,started:false,blocked:false,paused:false,lastOccurredAt:null,lastRecordedAt:null}]));
  const rank:Record<string,number>={prepared:0,sent:1,received:2,accepted:3,running:4};
  for(const f of rows){const s=map.get(f.handoffId);if(!s||!f.applied)continue;if(externalKinds.includes(f.kind)){s.lastRecordedAt=f.recordedAt;if(f.occurredAt)s.lastOccurredAt=f.occurredAt;}
   if(f.supersedes){const old=map.get(f.supersedes);if(old)old.external='superseded';}
   if(f.kind==='sent'||f.kind==='resend')s.send='sent';
   const stage=f.kind==='sent'||f.kind==='resend'?'sent':f.kind==='received'?'received':f.kind==='accepted'||f.kind==='adopted'?'accepted':f.kind==='started'?'running':null;
   if(stage&&!terminal(s)&&(rank[stage]??0)>(rank[s.external]??0))s.external=stage;
   if(f.github?.inheritedFrom){
    const previous=map.get(f.github.inheritedFrom);
    if(previous){s.paused=previous.paused;s.blocked=previous.blocked;}
   }
   if(f.github?.continued){s.external='running';s.started=true;}
   if(f.kind==='accepted'||f.kind==='adopted')s.accepted=true;if(f.kind==='started')s.started=true;
   if(['declined','expired','stopped','withdrawn'].includes(f.kind))s.external=f.kind as HandoffState['external'];
   if(f.kind==='blocked')s.blocked=true;if(f.kind==='unblocked')s.blocked=false;if(f.kind==='paused')s.paused=true;if(f.kind==='resumed')s.paused=false;
  }
  // Adoption of a same-recipient proposal supersedes requirements, never fabricates a stop.
  // Supersession is an immutable adoption fact, not a property of today's active pointer.
  for(const id of new Set([...rows.filter(f=>f.applied&&f.kind==='adopted').map(f=>f.handoffId),...(adoptedId?[adoptedId]:[])])){
   let adopted=handoffs.find(h=>h.id===id);const seen=new Set<string>();
   while(adopted?.kind==='update'&&adopted.predecessorId&&!seen.has(adopted.id)){seen.add(adopted.id);const old=map.get(adopted.predecessorId);if(old&&!terminal(old))old.external='superseded';adopted=handoffs.find(h=>h.id===adopted!.predecessorId);}
  }
  return map;
 }
 function requests(t:TaskRoot):CollaborationRequest[]{
  const events=db.prepare('SELECT * FROM collaboration_request_events WHERE workspace_id=? AND task_id=? ORDER BY revision').all(w,t.id);
  const rows=db.prepare('SELECT * FROM collaboration_requests WHERE workspace_id=? AND task_id=? ORDER BY created_at,id').all(w,t.id);
  if(!rows.length)return [];
  // Project durable transport receipts separately from manually recorded updates.
  const emails=new Map<string,NonNullable<CollaborationRequest['email']>>();
  for(const row of db.prepare(`SELECT i.result_json intent,o.result_json outcome FROM root_operations i
   LEFT JOIN root_operations o ON o.workspace_id=i.workspace_id AND o.actor_id=i.actor_id AND o.id=json_extract(i.result_json,'$.outcomeId')
   AND json_extract(o.result_json,'$.contract')='aurora.dispatch-result/1' AND json_extract(o.result_json,'$.operationId')=i.id
   WHERE i.workspace_id=? AND json_extract(i.result_json,'$.contract')='aurora.dispatch-request/1'
   AND json_extract(i.result_json,'$.taskId')=? ORDER BY i.rowid`).all(w,t.id)){
   const intent=JSON.parse(String(row.intent)),outcome=row.outcome?JSON.parse(String(row.outcome)):null;
   emails.set(intent.requestId,{operationId:intent.operationId,state:outcome?.state??'unknown',at:outcome?.at??intent.at,to:intent.target.to});
  }
  return rows.map(r=>{
   const email=emails.get(String(r.id));
   const own=events.filter(e=>e.request_id===r.id),last=own.at(-1),action=last?.action;
   return {id:String(r.id),workspaceId:w,taskId:t.id,handoffId:String(r.handoff_id),sequence:Number(r.sequence),kind:r.kind as CollaborationRequest['kind'],message:String(r.message),waitingFor:r.waiting_for as 'local'|'external',actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},createdAt:String(r.created_at),...(email?{email}:{}),state:action==='answer'?'answered':action==='cancel'?'cancelled':action==='sent'||email?.state==='accepted'?'sent':'prepared',response:action==='answer'?String(last!.response):null,updatedAt:String(last?.recorded_at??email?.at??r.created_at),updates:own.map(e=>({id:String(e.id),action:e.action as 'sent'|'cancel'|'answer',response:String(e.response),occurredAt:e.occurred_at as string|null,recordedAt:String(e.recorded_at),actor:{kind:'local' as const,id:String(e.actor_id),name:String(e.actor_name)},source:'manual' as const}))};
  });
 }
 function view(workspace:string,id:string):CollaborationView {
  const item=scope(workspace,id),h=head(item.id),currentHandoffId=h?.current_handoff_id as string|null??null,adoptedHandoffId=h?.adopted_handoff_id as string|null??null,all=taskHandoffs(id),fs=taskFacts(id),st=states(all,fs,adoptedHandoffId);
  return {contract:'aurora.collaboration/1',item,actor:p.actor,revision:Number(h?.revision??0),...(currentHandoffId&&nativeRound(db,w,id,currentHandoffId)?{nativeMail:true}:{}),priorHistoryUnknown:!db.prepare('SELECT 1 FROM task_origins WHERE workspace_id=? AND task_id=?').get(w,id),currentHandoffId,adoptedHandoffId,handoffs:all.map(h=>{const {snapshot,...rest}=h;return {...rest,briefVersion:snapshot.brief.version,state:st.get(h.id)!};}),facts:fs,requests:requests(item)};
 }
 function replay(i:CollaborationInput|RegisterPacket,action:string):CollaborationReceipt|null {
  p.scope(i.workspaceId);p.uuid(i.operationId);if(!db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(i.operationId))return null;
  return p.operation(i.operationId,{action:'collaboration-'+action,input:i},()=>p.fail('INVALID_STATE')) as CollaborationReceipt;
 }
 function change(i:CollaborationInput|RegisterPacket,action:CollaborationReceipt['action'],mutate:(t:TaskRoot,v:CollaborationView,revision:number,at:string)=>{recordId:string;handoff:Handoff|null;fields?:Record<string,SQLInputValue>;description:string;lastRevision?:number},identity:string=action):CollaborationReceipt {
  return p.operation(i.operationId,{action:'collaboration-'+identity,input:i},()=>{
   const before=baseline(i),v=view(w,i.id),firstRevision=v.revision+1,at=new Date().toISOString();
   if(!head(i.id))db.prepare('INSERT INTO collaboration_heads VALUES(?,?,0,NULL,NULL)').run(w,i.id);
   const result=mutate(before,v,firstRevision,at),revision=result.lastRevision??firstRevision;
   const updated=db.prepare('UPDATE collaboration_heads SET revision=? WHERE workspace_id=? AND task_id=? AND revision=?').run(revision,w,i.id,v.revision);
   if(Number(updated.changes)!==1)p.fail('REVISION_CONFLICT',before);
   const after=p.updateTask(before,result.fields??{}),changes:Record<string,{before:unknown;after:unknown}>={collaboration:{before:{revision:v.revision},after:{revision,action,recordId:result.recordId,handoffId:result.handoff?.id??null,label:result.description}}};
   if(before.status!==after.status)changes.status={before:before.status,after:after.status};
   db.prepare('INSERT INTO collaboration_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'task',i.id,before.caseId,before.projectId,i.id,after.revision,'collaboration_changed',p.actor.id,p.actor.name,i.operationId,JSON.stringify(changes),after.updatedAt,result.description);
   return {contract:'aurora.collaboration-mutation/1',operationId:i.operationId,taskId:i.id,item:after,revision,action,handoff:result.handoff,recordId:result.recordId,changed:true};
  });
 }
 function prepareInput(value:PrepareHandoffInput,unnamed=false):PrepareHandoffInput {
  keys(value,prepareKeys);if(value.omitBackground!==undefined)bool(value.omitBackground);p.scope(value.workspaceId);p.uuid(value.operationId);p.uuid(value.id);integer(value.expectedRevision,1);integer(value.expectedCollaborationRevision);integer(value.expectedBriefVersion,1);
  choice(value.kind,['initial','update','reassign']);choice(value.visibility,['restricted','public']);p.text(value.recipient,200,unnamed);p.text(value.publicSummary,20000,true);p.text(value.note,5000,true);bool(value.requirementsConfirmed);
  if(value.predecessorId!==null)p.uuid(value.predecessorId);if(value.kind==='initial'&&value.predecessorId!==null||value.kind!=='initial'&&value.predecessorId===null)p.fail('INVALID_INPUT');
  for(const list of [value.referenceKeys,value.contentIds])if(!Array.isArray(list)||list.length>64||list.some(x=>typeof x!=='string')||new Set(list).size!==list.length)p.fail('INVALID_INPUT');
  for(const id of value.contentIds)p.uuid(id);if(value.visibility==='public'&&!value.publicSummary.trim())p.fail('INVALID_INPUT');if(value.visibility==='restricted'&&value.publicSummary)p.fail('INVALID_INPUT');return structuredClone(value);
 }
 function resolveReferences(t:TaskRoot,refs:BriefReference[],selected:string[]){return resolveAccurateReferences(t,refs,selected,{workspaceId:w,sourceHistory:p.sourceHistory,forbidden:()=>p.fail('FORBIDDEN'),invalid:()=>error('INVALID_REFERENCE')});}
 async function checkedContents(ids:string[],signal?:AbortSignal,originals?:Buffer[]){
  if(ids.length&&!p.contents)error('MATERIAL_UNAVAILABLE');const selected=[];
  for(const id of ids){checkContentSignal(signal);try{const found=await p.contents!.read(w,id,signal?{signal}:{});selected.push(found.content);originals?.push(Buffer.from(found.bytes));}catch(e){if(e&&typeof e==='object'&&'code'in e&&['ABORTED','FORBIDDEN','STORAGE_UNKNOWN'].includes(String(e.code)))throw e;error('MATERIAL_UNAVAILABLE');}}
  checkContentSignal(signal);p.scope(w);return selected;
 }
 function checkOutbound(snapshot:Pick<HandoffSnapshot,'materials'|'contents'>,taskId:string,version?:number){
  const limits=readPolicy(db,w,p.actor.id).limits,item=scope(w,taskId);
  const blocked=(key:string)=>limits[key]?.outbound||limits[key]?.mode==='local';
  if(blocked('task:'+taskId)||item.caseId&&blocked('case:'+item.caseId)||internalDraft(db,w,p.actor.id,taskId))error('OUTBOUND_BLOCKED');
  const check=(id:string,v?:number)=>{if(v&&restrictedMethod(db,w,p.actor.id,id,v,limits)||blocked('knowledge:'+id)||outboundBlocked(db,w,id))error('OUTBOUND_BLOCKED');};
  const original=version?p.briefs.version(w,taskId,version).version:p.briefs.view(w,taskId).current;
  for(const m of original?.materials??[]){
   // Legacy attachment restrictions remain scoped to actual attachments.
   // Personal original limits and tracked derived text remain effective even without a file.
   if(m.reference.kind==='knowledge'&&restrictedMethod(db,w,p.actor.id,m.reference.id,m.reference.version,limits,new Set(),true))error('OUTBOUND_BLOCKED');
   if('caseId' in m.reference&&blocked('case:'+m.reference.caseId))error('OUTBOUND_BLOCKED');
  }
  for(const key of adoptedSources(db,w,p.actor.id,taskId,original?.body)){
   if(key.startsWith('memory:')&&!currentCaseMemory(db,w,p.actor.id,readPolicy(db,w,p.actor.id),key))error('OUTBOUND_BLOCKED');
   if(key.startsWith('knowledge:'))check(key.split(':')[1]!,Number(key.split(':')[2]));
   else if(key.startsWith('task:')){
    const source=scope(w,key.slice(5));
    if(blocked(key)||source.caseId&&blocked('case:'+source.caseId))error('OUTBOUND_BLOCKED');
   }
  }
  // A received delivery and a knowledge original may point to the same stored bytes.
  const files=new Set(snapshot.contents.map(file=>file.id));
  for(const m of snapshot.materials??[]){
   if(m.reference.kind==='knowledge')check(m.reference.id,m.reference.version);
   if(m.reference.kind==='delivery')files.add(m.reference.contentId);
  }
  for(const id of files){
   const rows=db.prepare('SELECT DISTINCT knowledge_id FROM knowledge_version_files WHERE workspace_id=? AND content_id=?').all(w,id);
   for(const row of rows)check(String(row.knowledge_id));
  }
 }
 function wordingWarnings(texts:string[]){
  return texts.some(text=>/内部标记[\s－-]*不外发|禁止外发|不得外发/u.test(text))
   ?['选中内容含不外发字样。这是文字提示，不会自动删改原文。请核对是否允许提供，需要强制限制时在知识管理中设置禁止外发。']:[];
 }
 function semanticWarnings(body:string){const warnings:string[]=[];if(!/交付|产出|提供|成果|deliver|output/iu.test(body))warnings.push('未识别到清楚的交付表达，请核对是否可理解。');if(!/验收|核对|验证|accept|criteria/iu.test(body))warnings.push('未识别到清楚的验收表达，请核对如何判断完成。');return warnings;}
 function outboundBrief(b:BriefVersion,omit=false){
  const {materials,...brief}=b;
  const preview=handoffBody(b.body);
  if(preview.removed.length&&(!omit||!preview.body))error('OUTBOUND_BLOCKED');
  brief.body=preview.body;
  return {...brief,...(materials?.length?{materialManifest:materials.map(m=>({key:m.key,reference:m.reference,title:m.title,versionLabel:m.versionLabel,sourceFingerprint:m.sourceFingerprint,bodySha256:m.bodySha256,sourceBodySha256:m.sourceBodySha256,range:m.range.kind==='summary'?{kind:'summary' as const}:m.range}))}:{})};}
 async function checkedMaterialReferences(b:BriefVersion,keys:string[],signal?:AbortSignal){const selected:MaterialSnapshot[]=[],verify:(()=>void)[]=[],warnings:string[]=[];for(const key of keys){const manifest=b.materials?.find(m=>m.key===key);if(!manifest)error('INVALID_REFERENCE');const q=await p.materialSources().qualify(w,manifest.reference,manifest.range,signal),s=q.preview.snapshot;if(q.preview.state!=='ready'||s.sourceFingerprint!==manifest.sourceFingerprint||s.bodySha256!==manifest.bodySha256||s.sourceBodySha256!==manifest.sourceBodySha256)error('MATERIAL_UNAVAILABLE');selected.push(s);warnings.push(...q.preview.warnings.map(text=>s.title+'：'+text));verify.push(q.verify);}return {selected,warnings,verify(){for(const check of verify)check();}};}
 async function checkedPreview(value:PrepareHandoffInput,options:{signal?:AbortSignal}={},originals?:Buffer[]){
  const i=prepareInput(value,!!originals),t=baseline(i);checkContentSignal(options.signal);newWork(t);
  const b=p.briefs.view(w,t.id).current;if(!b||b.version!==i.expectedBriefVersion)p.fail('REVISION_CONFLICT',t);if(!b.body.trim())p.fail('INVALID_STATE',t);
  if(handoffBody(b.body).removed.some(line=>{
   const text=line.split('【内部背景】').slice(1).join('【内部背景】').trim();
   return i.publicSummary.includes(text)||i.note.includes(text);
  }))error('OUTBOUND_BLOCKED');
  const materials=await checkedMaterialReferences(b,i.referenceKeys.filter(k=>k.startsWith('material:')),options.signal),references=resolveReferences(t,b.references,i.referenceKeys.filter(k=>!k.startsWith('material:'))),contents=await checkedContents(i.contentIds,options.signal,originals);checkContentSignal(options.signal);
  const verify=()=>{materials.verify();checkOutbound({materials:materials.selected,contents},t.id);};
  verify();
  baseline(i);newWork(p.getTask(i.id));if(p.briefs.view(w,i.id).current?.version!==i.expectedBriefVersion)p.fail('REVISION_CONFLICT',p.getTask(i.id));
  return {preflight:{contract:'aurora.handoff-preflight/1' as const,item:t,revision:i.expectedCollaborationRevision,snapshot:{task:{id:t.id,code:t.code,name:t.name,caseId:t.caseId,projectId:t.projectId},brief:outboundBrief(b,i.omitBackground),...(materials.selected.length?{materials:materials.selected}:{}),references,contents},warnings:[...semanticWarnings(b.body),...wordingWarnings([b.body,i.publicSummary,...materials.selected.flatMap(m=>[m.title,m.body??''])]),...materials.warnings]},verify};
 }
 // B05 permits keeping an unsent local draft. Check the persisted ledgers
 // again at every outward-facing boundary, including an older saved draft.
 function guardOutbound(task:string){
  if(busy(task))error('ACTIVE_EXECUTOR');
  guardDispatch(task);
  if(market(task,null))error('HANDOFF_CONFLICT');
 }
 async function preview(value:PrepareHandoffInput,options:{signal?:AbortSignal}={}){
  const {preflight}=await checkedPreview(value,options);
  guardOutbound(preflight.item.id);
  return preflight;
 }
 function insertHandoff(h:Handoff,operationId:string){
   db.prepare('INSERT INTO handoffs VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(h.id,w,h.taskId,h.caseId,h.projectId,h.sequence,h.kind,h.predecessorId,h.snapshot.brief.id,h.snapshot.brief.version,h.recipient,h.visibility,h.publicSummary,h.note,JSON.stringify(h.snapshot),p.actor.id,p.actor.name,h.preparedAt,operationId);
   for(const content of h.snapshot.contents)db.prepare('INSERT INTO handoff_contents VALUES(?,?,?)').run(w,h.id,content.id);
 }
 async function prepare(value:PrepareHandoffInput,options:{signal?:AbortSignal;beforeCommit?:(h:Handoff)=>void}={},enqueue?:(h:Handoff,v:CollaborationView)=>void,mail=false,direct=false){
  const i=prepareInput(value),previous=replay(i,'prepare');if(previous)return previous;
  let checked;try{checked=await checkedPreview(i,options);}catch(e){const original=replay(i,'prepare');if(original)return original;throw e;}const ready=checked.preflight;if(ready.warnings.length&&!i.requirementsConfirmed)error('REQUIREMENTS_CONFIRMATION');checkContentSignal(options.signal);
  return change(i,'prepare',(t,v,_revision,at)=>{
   checkContentSignal(options.signal);checked.verify();newWork(t);const b=p.briefs.view(w,i.id).current;if(b?.version!==i.expectedBriefVersion||p.canonical(b?outboundBrief(b,i.omitBackground):null)!==p.canonical(ready.snapshot.brief))p.fail('REVISION_CONFLICT',t);
   const old=i.predecessorId?getHandoff(t,i.predecessorId):null;
   if(i.kind==='initial'&&v.handoffs.length)error('HANDOFF_CONFLICT');
   if(old&&old.kind==='initial'&&i.kind==='initial')p.fail('INVALID_INPUT');
   if(i.kind==='initial'&&v.currentHandoffId&&v.handoffs.some(h=>h.id===v.currentHandoffId&&!terminal(h.state)))error('ACTIVE_EXECUTOR');
   if(old&&i.kind==='update'){
    if(v.currentHandoffId!==old.id||v.handoffs.find(h=>h.id===old.id)?.recipient!==i.recipient||v.handoffs.find(h=>h.id===old.id)&&terminal(v.handoffs.find(h=>h.id===old.id)!.state))error('HANDOFF_CONFLICT');
    const same=p.canonical({body:old.snapshot.brief.body,references:old.snapshot.references,materials:old.snapshot.materials??[],contents:old.snapshot.contents,visibility:old.visibility,publicSummary:old.publicSummary})===p.canonical({body:b!.body,references:ready.snapshot.references,materials:ready.snapshot.materials??[],contents:ready.snapshot.contents,visibility:i.visibility,publicSummary:i.publicSummary});if(same)error('HANDOFF_CONFLICT');
   }
   const h:Handoff={id:randomUUID(),workspaceId:w,taskId:t.id,caseId:t.caseId,projectId:t.projectId,sequence:v.handoffs.length+1,kind:i.kind,predecessorId:i.predecessorId,recipient:i.recipient.trim(),visibility:i.visibility,publicSummary:i.publicSummary,note:i.note,snapshot:ready.snapshot,actor:p.actor,preparedAt:at};
   insertHandoff(h,i.operationId);
   if(busy(t.id))error('ACTIVE_EXECUTOR');
   guardDispatch(t.id);
   if((mail||direct)&&(prospective(v,h)||market(t.id,h.id)||h.predecessorId&&i.kind==='update'&&market(t.id,h.predecessorId)))error('HANDOFF_CONFLICT');
   enqueue?.(h,v);
   options.beforeCommit?.(h);
   return {recordId:h.id,handoff:h,description:direct?'已固定设备委托，等待收件回执':mail?'已冻结邮件委托，待核提交':enqueue?'已冻结市场请求，尚未核对发布回执':'准备手工交接准确材料，尚未登记发送'};
  });
 }
 function currentState(v:CollaborationView,h:Handoff){const s=v.handoffs.find(r=>r.id===h.id);if(!s)p.fail('NOT_FOUND');return s.state;}
 function prospective(v:CollaborationView,h:Handoff){
  const current=v.handoffs.find(r=>r.id===v.currentHandoffId);
  if(current&&current.id!==h.id&&!terminal(current.state)){
   if(h.kind!=='update'||h.predecessorId!==current.id||h.recipient!==current.recipient)error('ACTIVE_EXECUTOR');
  }
  if(h.kind==='reassign'&&h.predecessorId){const old=v.handoffs.find(r=>r.id===h.predecessorId);if(!old||!terminal(old.state)&&(old.state.send==='sent'||v.facts.some(f=>f.handoffId===old.id&&externalKinds.includes(f.kind))))error('ACTIVE_EXECUTOR');}
  if(v.priorHistoryUnknown&&!v.facts.some(f=>f.applied&&externalKinds.includes(f.kind)&&f.priorStateBasis.trim()))return true;return false;
 }
 async function fact(value:ManualFactInput,options:{signal?:AbortSignal;beforeCommit?:()=>void}={},mail=false,direct=false,email=false){
  keys(value,[...commonKeys,'handoffId','kind','evidence','occurredAt','materialsProvided','rightsDisposition','priorStateBasis','undelivered']);
  if('undelivered' in value&&(value.undelivered!==true||value.kind!=='withdrawn'||value.occurredAt!==null))p.fail('INVALID_INPUT');
  choice(value.kind,facts);p.uuid(value.handoffId);p.text(value.evidence,5000,true);p.text(value.rightsDisposition,5000,true);p.text(value.priorStateBasis,5000,true);time(value.occurredAt);bool(value.materialsProvided);const i=structuredClone(value);
  const old=replay(i,'fact');if(old)return old;const task=baseline(i),h=getHandoff(task,i.handoffId);checkContentSignal(options.signal);
  const materialChecks:(()=>void)[]=[];if(['sent','resend'].includes(i.kind)){if(!i.materialsProvided)p.fail('INVALID_INPUT');await checkedContents(h.snapshot.contents.map(c=>c.id),options.signal);for(const m of h.snapshot.materials??[]){const q=await p.materialSources().qualify(w,m.reference,m.range,options.signal);if(q.preview.snapshot.sourceFingerprint!==m.sourceFingerprint||q.preview.snapshot.bodySha256!==m.bodySha256)error('MATERIAL_UNAVAILABLE');materialChecks.push(q.verify);}}
  return change(i,'fact',(t,v,revision,at)=>{
   checkContentSignal(options.signal);for(const verify of materialChecks)verify();
   if((i.kind==='accepted'||i.kind==='adopted')&&linkedOwner(db,w,t.id,h.id))error('HANDOFF_CONFLICT');
   options.beforeCommit?.();
   return applyFact(i,t,v,revision,at,mail,direct,email);
  });
 }
 function applyFact(i:ManualFactInput,t:TaskRoot,v:CollaborationView,revision:number,at:string,mail:boolean,direct:boolean,email=false){
   const h=getHandoff(t,i.handoffId),state=currentState(v,h),local=['copied','exported','local_terminated'].includes(i.kind);
   if(['sent','resend','copied','exported'].includes(i.kind))checkOutbound(h.snapshot,h.snapshot.task.id,h.snapshot.brief.version);
   const late=!!(i.occurredAt&&state.lastOccurredAt&&i.occurredAt<state.lastOccurredAt),ended=terminal(state),progression=['sent','received','accepted','started','adopted'].includes(i.kind),historical=late||ended&&progression;
   if(!direct&&(busy(t.id)||v.facts.some(f=>f.handoffId===h.id&&f.source==='device')&&['sent','resend','accepted','started'].includes(i.kind))&&!['copied','exported'].includes(i.kind))error('ACTIVE_EXECUTOR');
   if(i.kind==='copied'||i.kind==='exported')guardOutbound(t.id);
   if(!local)guardDispatch(t.id,mail?i.operationId:undefined);
   if(!local&&(market(t.id,h.id)||h.predecessorId&&h.kind==='update'&&market(t.id,h.predecessorId))){
    // Only an already published, current, locally owned round can receive
    // human evidence. Pending operations, unreadable and unsigned rows stay held.
    const original=v.facts.some(f=>f.handoffId===h.id&&f.source==='github'&&f.applied&&f.kind==='sent'&&f.github?.sha);
    if(!original||mail||direct||email||h.actor.id!==p.actor.id||v.currentHandoffId!==h.id||ended||late||
     market(t.id,null)||!i.priorStateBasis.trim()||!historicalFeedback(state,i.kind)||
     v.handoffs.some(x=>x.predecessorId===h.id&&x.state.send==='sent'&&!terminal(x.state)))error('HANDOFF_CONFLICT');
   }
   if(!local&&!i.evidence.trim())p.fail('INVALID_INPUT');
   if(['stopped','withdrawn'].includes(i.kind)&&!i.rightsDisposition.trim())p.fail('INVALID_INPUT');
   if(['declined','expired','withdrawn'].includes(i.kind)&&state.accepted&&!historical)error('HANDOFF_CONFLICT');
   if(i.undelivered){
    const sent=v.facts.filter(f=>f.handoffId===h.id&&f.applied&&externalKinds.includes(f.kind));
    if(v.currentHandoffId!==h.id||state.external!=='sent'||sent.length!==1||sent[0]?.source!=='email'||sent[0].kind!=='sent'||
     v.handoffs.some(other=>other.predecessorId===h.id&&other.state.send==='sent'&&!terminal(other.state)))error('HANDOFF_CONFLICT');
   }
   if(['question','awaiting_reply'].includes(i.kind)&&(state.send!=='sent'||ended||v.currentHandoffId!==h.id))error('HANDOFF_CONFLICT');
   if(i.kind==='resend'&&state.send!=='sent')error('HANDOFF_CONFLICT');
   if(i.kind==='adopted'&&(h.kind!=='update'&&(!email||!state.accepted)||state.send!=='sent'))error('HANDOFF_CONFLICT');
   if(['received','accepted','started'].includes(i.kind)&&state.send!=='sent'&&!historical)error('HANDOFF_CONFLICT');
   if(i.kind==='started'&&!state.accepted&&!historical)error('HANDOFF_CONFLICT');
   let fields:Record<string,SQLInputValue>={},setCurrent=false,setAdopted=false;
   if(progression&&!historical){
    // A late proposal cannot revive a stopped predecessor, even when no one else is active.
    if(h.kind==='update'&&v.currentHandoffId!==h.id&&(!v.currentHandoffId||v.currentHandoffId!==h.predecessorId))error('HANDOFF_CONFLICT');
    const legacyBasis=prospective(v,h);if(legacyBasis&&!i.priorStateBasis.trim())error('HANDOFF_CONFLICT');
    // Only an actually dispatched contract qualifies as original-work follow-up.
    // Auxiliary facts cannot authorize first work; an already adopted round may finish.
    if(state.send!=='sent'||h.kind==='update'&&i.kind==='adopted'&&v.adoptedHandoffId!==h.id)newWork(t);
    if(h.kind==='update'&&i.kind==='started'&&v.adoptedHandoffId!==h.id)error('HANDOFF_CONFLICT');
    if(h.kind==='update'&&i.kind==='accepted')error('HANDOFF_CONFLICT');
    setCurrent=h.kind!=='update'||i.kind==='adopted';setAdopted=i.kind==='accepted'&&!email||i.kind==='adopted';
    if(!['done','terminated'].includes(t.status)&&(h.kind!=='update'||i.kind==='adopted'||v.adoptedHandoffId===h.id))fields.status=i.kind==='started'||state.started?'running':'queued';
   }
   if(['declined','expired','stopped','withdrawn'].includes(i.kind)&&!historical&&v.currentHandoffId===h.id){db.prepare('UPDATE collaboration_heads SET current_handoff_id=NULL,adopted_handoff_id=NULL WHERE workspace_id=? AND task_id=?').run(w,t.id);if(!['done','terminated'].includes(t.status))fields.status='ready';}
   if(i.kind==='local_terminated'){if(!i.evidence.trim()||['done','terminated'].includes(t.status))p.fail('INVALID_STATE');fields={status:'terminated'};}
   const record:ManualFact={id:randomUUID(),workspaceId:w,taskId:t.id,handoffId:h.id,kind:i.kind,...(i.undelivered?{undelivered:true as const}:{}),revision,actor:p.actor,source:email?'email':direct?'device':local?'local-preparation':'manual',evidence:i.evidence,occurredAt:i.occurredAt,recordedAt:at,materialsProvided:i.materialsProvided,rightsDisposition:i.rightsDisposition,priorStateBasis:i.priorStateBasis,applied:!historical};
   db.prepare('INSERT INTO collaboration_facts VALUES(?,?,?,?,?,?,?,?)').run(record.id,w,t.id,h.id,revision,i.kind,JSON.stringify(record),i.operationId);
   if(setCurrent)db.prepare('UPDATE collaboration_heads SET current_handoff_id=? WHERE workspace_id=? AND task_id=?').run(h.id,w,t.id);
   if(setAdopted)db.prepare('UPDATE collaboration_heads SET adopted_handoff_id=? WHERE workspace_id=? AND task_id=?').run(h.id,w,t.id);
   return {recordId:record.id,handoff:h,fields,description:email?(i.kind==='sent'?'邮件已发送 · 待承接':'邮件回信 · '+i.evidence.slice(0,100)):direct?(h.note?.startsWith('邮件自主接单')?'邮件自主接单 · ':'我的设备 · ')+i.evidence.slice(0,100):historical?'保留原轮较早人工事实，当前进展不倒退':i.kind==='local_terminated'?'本地管理终止，未宣称外部已停止':`人工交接记录：${i.kind}`};
 }
 // Local preparation is a durable operation, not a handoff or a send.
 const packetContract='aurora.prepared-packet/1';
 function packetRequest(r:PacketRecord){
  return {action:'dispatch-prepare',input:r.input,snapshot:r.snapshot,text:r.text,dueDate:r.dueDate};
 }
 function readPacket(row:Row,task:string){
  const r=JSON.parse(String(row.result_json)) as PacketRecord;
  if(r.contract!==packetContract||r.taskId!==task||r.input.id!==task||r.input.workspaceId!==w||
   r.snapshot.task.id!==task||r.operationId!==row.id||r.operationId!==r.input.operationId||
   requestDigest(w,p.actor,packetRequest(r))!==row.request_digest)error('HANDOFF_CONFLICT');
  return r;
 }
 function packets(workspace:string,id:string){
  scope(workspace,id);
  const rows=db.prepare("SELECT id,request_digest,result_json FROM root_operations r WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.taskId')=? AND NOT EXISTS(SELECT 1 FROM handoffs h WHERE h.id=r.id) ORDER BY rowid DESC").all(w,p.actor.id,packetContract,id);
  return rows.map(row=>{
   const r=readPacket(row,id);
   return {id:r.operationId,preparedAt:r.preparedAt,version:r.snapshot.brief.version,...(r.input.kind==='update'?{updateOf:r.input.predecessorId!}:{}),format:r.input.format,files:r.snapshot.contents.map(({id,name})=>({id,name}))};
  });
 }
 function packetBoundary(i:PacketInput|RegisterPacket){
  const t=baseline(i);newWork(t);guardOutbound(t.id);
  if(t.projectId&&p.getProject(t.projectId).status==='closed')p.fail('PARENT_CLOSED',t);
  return t;
 }
 function checkRound(v:CollaborationView,i:PacketInput){
  const h=v.handoffs.find(r=>r.id===v.currentHandoffId);
  if(i.kind==='update'){
   if(!h||h.id!==i.predecessorId||terminal(h.state)||market(v.item.id,h.id))error('HANDOFF_CONFLICT');
  }else{
   if(h&&!terminal(h.state)||v.handoffs.some(x=>!terminal(x.state)&&x.state.send==='sent'))error('ACTIVE_EXECUTOR');
   if(i.kind==='initial'?v.handoffs.length>0:v.handoffs.at(-1)?.id!==i.predecessorId)error('HANDOFF_CONFLICT');
  }
 }
 async function packet(value:PacketInput,email:boolean,signal?:AbortSignal){
  keys(value,[...commonKeys,'expectedBriefVersion','kind','predecessorId','referenceKeys','contentIds','note','returnTo','omitBackground','format']);
  const i=structuredClone(value);
  choice(i.format,['markdown','copy','zip']);p.text(i.returnTo,254,true);
  if(i.returnTo)try{i.returnTo=address(i.returnTo);}catch{p.fail('INVALID_INPUT');}
  const {format,returnTo,...data}=i;
  const full:PrepareHandoffInput={...data,recipient:'',visibility:'restricted',publicSummary:'',requirementsConfirmed:false};
  prepareInput(full,true);
  const t=packetBoundary(i);
  checkRound(view(w,t.id),i);
  const verifyDraft=()=>{
   const {draft,current}=p.briefs.view(w,i.id);
   if(draft&&(!current||draft.baseVersion!==current.version||draft.body!==current.body||
    p.canonical(draft.references)!==p.canonical(current.references)||
    p.canonical(draft.materials??[])!==p.canonical(current.materials??[])))error('HANDOFF_CONFLICT');
  };
  verifyDraft();
  if(i.contentIds.length>packetLimits.files||i.contentIds.reduce((n,id)=>n+(p.contents?.get(w,id).sizeBytes??Infinity),0)>packetLimits.bytes)error('MATERIAL_UNAVAILABLE');
  const originals:Buffer[]=[];
  const checked=await checkedPreview(full,signal?{signal}:{},originals);
  const {snapshot,warnings}=checked.preflight;
  if(i.kind==='update'){
   const previous=getHandoff(t,i.predecessorId!).snapshot;
   const requirements=(s:typeof previous)=>p.canonical([s.brief.body,s.references,s.materials??[],s.contents]);
   if(requirements(previous)===requirements(snapshot))error('HANDOFF_CONFLICT');
  }
  const text=packetText(i,snapshot,t.dueDate,email),zip=packetArchive(i,snapshot,text,originals);
  const record:PacketRecord={contract:packetContract,operationId:i.operationId,taskId:i.id,input:i,snapshot,text,dueDate:t.dueDate,preparedAt:new Date().toISOString()};
  function verify(){
   checkContentSignal(signal);packetBoundary(i);verifyDraft();checked.verify();checkRound(view(w,t.id),i);
  }
  verify();
  return {record,originals,verify,warnings,zip};
 }
 async function buildPacket(value:PacketInput,save:boolean,signal?:AbortSignal){
  const {record,verify,warnings,zip}=await packet(value,false,signal);
  const {input:i,text}=record;
  if(save)p.operation(i.operationId,packetRequest(record),()=>{verify();return record;});
  return {operationId:i.operationId,text,warnings,...(zip?{zip}:{})};
 }
 function registerEmail(intent:EmailIntent,outcome:EmailOutcome){
  const {packet:r,taskId,operationId,factId}=intent;
  if(outcome.state!=='accepted'||outcome.operationId!==operationId||r.operationId!==operationId||taskId!==r.taskId)error('HANDOFF_CONFLICT');
  const v=view(w,taskId);
  const data:ManualFactInput={workspaceId:w,id:taskId,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,
   operationId:factId,handoffId:operationId,kind:'sent',materialsProvided:true,occurredAt:outcome.at,
   evidence:(outcome.manual?'人工核实对方收到本次邮件 · ':'邮件已受理 · ')+intent.from+' → '+intent.to+' · '+(outcome.reference??intent.messageId),rightsDisposition:'',priorStateBasis:''};
  return change(data,'fact',(task,state,revision,at)=>{
   checkRound(state,r.input);
   if(task.caseId!==r.snapshot.task.caseId||task.projectId!==r.snapshot.task.projectId)error('HANDOFF_CONFLICT');
   const h:Handoff={id:operationId,workspaceId:w,taskId,caseId:task.caseId,projectId:task.projectId,sequence:state.handoffs.length+1,
    kind:r.input.kind,predecessorId:r.input.predecessorId,recipient:intent.to,visibility:'restricted',publicSummary:'',
    note:r.input.note,snapshot:r.snapshot,actor:p.actor,preparedAt:r.preparedAt};
   insertHandoff(h,factId);
   return applyFact(data,task,view(w,taskId),revision,at,true,false,!outcome.manual);
  },'dispatch-email');
 }
 async function registerPacket(value:RegisterPacket,signal?:AbortSignal){
  keys(value,[...commonKeys,'packetId','recipient','files','occurredAt','feedback']);
  if(value.feedback!==undefined){
   keys(value.feedback,['kind','evidence']);
   choice(value.feedback.kind,['accepted','received','declined','adopted']);
   p.text(value.feedback.evidence,5000);
  }
  const input=structuredClone(value);
  p.uuid(input.packetId);p.text(input.recipient,200);
  if(!time(input.occurredAt)||Date.parse(input.occurredAt)>Date.now()||!Array.isArray(input.files)||
   input.files.length>packetLimits.files||new Set(input.files).size!==input.files.length)p.fail('INVALID_INPUT');
  for(const file of input.files)p.uuid(file);
  const previous=replay(input,'register');if(previous)return previous;
  const t=packetBoundary(input);
  const row=db.prepare('SELECT id,request_digest,result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,p.actor.id,input.packetId);
  if(!row)p.fail('NOT_FOUND');
  const r=readPacket(row,t.id),s=r.snapshot;
  if(s.task.caseId!==t.caseId||s.task.projectId!==t.projectId||Date.parse(input.occurredAt)<Date.parse(r.preparedAt)-60000)error('HANDOFF_CONFLICT');
  if(input.files.some(id=>!s.contents.some(c=>c.id===id)))p.fail('INVALID_INPUT');
  const b=p.briefs.version(w,t.id,s.brief.version).version;
  const material=await checkedMaterialReferences(b,r.input.referenceKeys.filter(k=>k.startsWith('material:')),signal);
  const refs=resolveReferences(t,b.references,r.input.referenceKeys.filter(k=>!k.startsWith('material:')));
  const contents=await checkedContents(r.input.contentIds,signal);
  if(p.canonical(outboundBrief(b,r.input.omitBackground))!==p.canonical(s.brief)||p.canonical(contents)!==p.canonical(s.contents)||
   p.canonical(material.selected)!==p.canonical(s.materials??[])||p.canonical(refs)!==p.canonical(s.references)||
   packetText(r.input,s,r.dueDate)!==r.text)error('MATERIAL_UNAVAILABLE');
  const missing=contents.filter(c=>!input.files.includes(c.id));
  const evidence='人工转交 · '+r.operationId+' · '+input.recipient.trim()+(missing.length?' · 未附：'+missing.map(c=>c.name).join('、'):'');
  const factInput:ManualFactInput={...input,handoffId:r.operationId,kind:'sent',evidence,materialsProvided:!missing.length,rightsDisposition:'',priorStateBasis:''};
  return change(input,'fact',(task,v,revision,at)=>{
   checkContentSignal(signal);packetBoundary(input);material.verify();checkRound(v,r.input);
   if(v.handoffs.some(h=>h.id===r.operationId))error('HANDOFF_CONFLICT');
   const h:Handoff={id:r.operationId,workspaceId:w,taskId:t.id,caseId:t.caseId,projectId:t.projectId,sequence:v.handoffs.length+1,
    kind:r.input.kind,predecessorId:r.input.predecessorId,recipient:input.recipient.trim(),visibility:'restricted',publicSummary:'',
    note:r.input.note,snapshot:s,actor:p.actor,preparedAt:r.preparedAt};
   if(h.kind==='update'&&getHandoff(t,h.predecessorId!).recipient!==h.recipient)error('HANDOFF_CONFLICT');
   insertHandoff(h,input.operationId);
   const sent=applyFact(factInput,task,view(w,t.id),revision,at,false,false);
   if(!input.feedback)return sent;
   // One durable operation, two ordered facts. A rejected second fact rolls back both.
   const {kind,evidence}=input.feedback;
   const reply=applyFact({...factInput,kind,evidence:evidence.trim(),occurredAt:null,materialsProvided:false},
    task,view(w,t.id),revision+1,at,false,false);
   return {...reply,lastRevision:revision+1,fields:{...sent.fields,...reply.fields},description:'已登记人工转交及反馈：'+evidence.trim().slice(0,100)};
  },'register');
 }
 function requestEvent(i:CollaborationRequestUpdate|CollaborationRequestInput,requestId:string,action:'sent'|'cancel'|'answer',response:string,occurredAt:string|null,revision:number,at:string){db.prepare('INSERT INTO collaboration_request_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,i.id,requestId,action,response,occurredAt,at,p.actor.id,p.actor.name,revision,i.operationId);}
 function request(value:CollaborationRequestInput){
  keys(value,[...commonKeys,'handoffId','kind','message','waitingFor','sent']);choice(value.kind,['stop','withdraw','clarification']);choice(value.waitingFor,['local','external']);p.uuid(value.handoffId);p.text(value.message,5000);bool(value.sent);const i=structuredClone(value);
  return change(i,'request',(t,v,revision,at)=>{
   const h=getHandoff(t,i.handoffId),state=currentState(v,h);if(terminal(state)||market(t.id,h.id))error('HANDOFF_CONFLICT');
   if(i.kind==='stop'&&!state.accepted&&!state.started||i.kind==='withdraw'&&(state.accepted||state.started))error('HANDOFF_CONFLICT');
   if(!v.facts.some(f=>f.handoffId===h.id&&externalKinds.includes(f.kind)))error('HANDOFF_CONFLICT');
   if(i.kind!=='clarification'&&v.requests.some(r=>r.handoffId===h.id&&r.kind===i.kind&&r.state!=='answered'&&r.state!=='cancelled'))error('HANDOFF_CONFLICT');
   const id=randomUUID(),sequence=v.requests.filter(r=>r.handoffId===h.id).length+1;
   db.prepare('INSERT INTO collaboration_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,w,t.id,h.id,sequence,i.kind,i.message,i.waitingFor,p.actor.id,p.actor.name,at,i.operationId);
   if(i.sent)requestEvent(i,id,'sent','',null,revision,at);
   return {recordId:id,handoff:h,description:i.sent?'人工登记请求已传达，外部确认单独记录':'准备准确协作请求，尚未登记传达'};
  });
 }
 function updateRequest(value:CollaborationRequestUpdate){
  keys(value,[...commonKeys,'requestId','action','response','occurredAt']);p.uuid(value.requestId);choice(value.action,['sent','cancel','answer']);p.text(value.response,5000,true);time(value.occurredAt);const i=structuredClone(value);
  return change(i,'request-update',(t,v,revision,at)=>{
   const r=v.requests.find(r=>r.id===i.requestId);if(!r)p.fail('NOT_FOUND');const h=getHandoff(t,r.handoffId);
   if(r.email?.state==='unknown'&&(i.action==='cancel'||!i.response.trim())||r.state==='cancelled'||r.state==='answered'||i.action==='cancel'&&r.state!=='prepared'||i.action==='sent'&&r.state!=='prepared')error('HANDOFF_CONFLICT');
   if(i.action==='answer'&&(r.state!=='sent'||!i.response.trim()))p.fail('INVALID_INPUT');
   if(i.action==='sent'&&terminal(currentState(v,h)))error('HANDOFF_CONFLICT');
   requestEvent(i,r.id,i.action,i.response,i.occurredAt,revision,at);
   return {recordId:r.id,handoff:h,description:i.action==='answer'?'人工记录准确协作请求的回复':i.action==='cancel'?'取消尚未传达的原请求':'人工登记原请求已传达，未宣称外部已执行'};
  });
 }
 return {view,preview,prepare,fact,request,updateRequest,
  dispatch:{...dispatchImporter(db,p,id=>newWork(scope(w,id))),feedbackFact:i=>fact(i,{},false,false,true),emailPacket:(input,signal)=>packet(input,true,signal),registerEmail,list:packets,document:(i,s)=>buildPacket(i,false,s),prepare:(i,s)=>buildPacket(i,true,s),register:registerPacket},
  bindDirect:check=>{busy=check;},
  prepareDirect:(v,f)=>prepare(v,{},f,false,true),directFact:v=>fact(v,{},false,true),
  prepareMarket:prepare,
  prepareMail:(v,f)=>prepare(v,{},f,true),mailFact:v=>fact(v,{},true),
  async verifyMarket(h){
   const t=scope(h.workspaceId,h.taskId);newWork(t);
   const checks:(()=>void)[]=[];
   for(const m of h.snapshot.materials??[]){
    const q=await p.materialSources().qualify(w,m.reference,m.range);
    if(q.preview.state!=='ready'||q.preview.snapshot.sourceFingerprint!==m.sourceFingerprint||q.preview.snapshot.bodySha256!==m.bodySha256)error('MATERIAL_UNAVAILABLE');
    checks.push(q.verify);
   }
   const verify=()=>{
    newWork(scope(w,t.id));checkOutbound(h.snapshot,h.snapshot.task.id,h.snapshot.brief.version);
    const current=p.briefs.view(w,t.id).current;
    if(!current||current.version!==h.snapshot.brief.version||p.canonical(resolveReferences(t,current.references,h.snapshot.references.map(r=>r.key)))!==p.canonical(h.snapshot.references))p.fail('REVISION_CONFLICT',t);
    for(const check of checks)check();};
   verify();return verify;
  },
  projectMarket(row,commit){
   const e=row.event,id=e.job,v=view(w,id),h=getHandoff(v.item,e.handoff);
   const types:Partial<Record<typeof e.kind,ManualFactKind>>={publish:'sent',replace:'sent',propose:'sent',resend:'resend',claim:h.kind==='update'?'adopted':'accepted',adopt:'adopted',start:'started',withdraw:'withdrawn',stopped:'stopped',decline:'declined',blocked:'blocked',unblocked:'unblocked',paused:'paused',resumed:'resumed'};
   const kind=types[e.kind]??'progress';
   const offer=e.kind==='stopped'?v.handoffs.findLast(x=>x.kind==='update'&&x.predecessorId===h.id&&x.state.external==='sent'):null;
   const i:ManualFactInput={workspaceId:w,id,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,
    handoffId:h.id,kind,evidence:'GitHub · '+row.login+' (#'+row.actor+') · '+e.kind+' · '+e.message+' · '+row.sha,
    occurredAt:row.at,materialsProvided:kind==='sent',rightsDisposition:'',priorStateBasis:''};
   change(i,'fact',(t,current,revision,at)=>{
    const {operationId}=i;
    const record:ManualFact={id:randomUUID(),workspaceId:w,taskId:id,handoffId:h.id,kind,revision,actor:p.actor,source:'github',recordedAt:at,occurredAt:row.at,
     github:{actor:row.actor,login:row.login,sha:row.sha,kind:e.kind,...(e.kind==='adopt'&&current.adoptedHandoffId?{inheritedFrom:current.adoptedHandoffId}:{}),continued:e.kind==='adopt'&&current.handoffs.some(x=>x.id===current.adoptedHandoffId&&x.state.started)},
     evidence:i.evidence,materialsProvided:i.materialsProvided,rightsDisposition:['stopped','withdraw','decline'].includes(e.kind)?'本轮执行权已结束，原仓成员仍可读取历史资料':'',priorStateBasis:'',applied:true,
     ...(e.kind==='replace'&&current.currentHandoffId?{supersedes:current.currentHandoffId}:offer?{supersedes:offer.id}:{})};
    db.prepare('INSERT INTO collaboration_facts VALUES(?,?,?,?,?,?,?,?)').run(record.id,w,id,h.id,revision,kind,JSON.stringify(record),operationId);
    const ended=['withdraw','stopped','decline'].includes(e.kind),adopt=['claim','adopt'].includes(e.kind);
    const fields:Record<string,SQLInputValue>={};
    if(ended||adopt||['publish','replace'].includes(e.kind)){
     db.prepare('UPDATE collaboration_heads SET current_handoff_id=?,adopted_handoff_id=? WHERE workspace_id=? AND task_id=?').run(ended?null:h.id,adopt?h.id:null,w,id);
    }
    if(!['done','terminated'].includes(t.status)&&(!['review','changes'].includes(t.status)||e.kind==='publish'||e.kind==='adopt')){
     if(ended)fields.status='ready';
     else if(record.github?.continued)fields.status='running';
     else if(['publish','replace','claim','adopt'].includes(e.kind))fields.status='queued';
     else if(e.kind==='start')fields.status='running';
    }
    commit(at);
    return {recordId:record.id,handoff:h,fields,description:'GitHub 任务市场 · '+e.kind+' · '+row.login};
   });
  },
  checkHandoffAccess(taskId,id){getHandoff(scope(w,taskId),id);},
  accepted(workspace,id){const t=scope(workspace,id),h=head(t.id);return h?h.adopted_handoff_id!==null:null;},
  handoff(workspace,id,handoffId){const item=scope(workspace,id),h=getHandoff(item,handoffId),v=view(workspace,id);return {contract:'aurora.handoff/1',item,handoff:h,state:currentState(v,h)};},
  async inspect(workspace,id,handoffId,options={}){const t=scope(workspace,id),h=getHandoff(t,handoffId),result:{contentId:string;state:'ready'|'unavailable'}[]=[];for(const c of h.snapshot.contents){checkContentSignal(options.signal);try{await checkedContents([c.id],options.signal);result.push({contentId:c.id,state:'ready'});}catch(e){if(options.signal?.aborted)throw e;result.push({contentId:c.id,state:'unavailable'});}}return result;},
  markdown(workspace,id,handoffId){
   const t=scope(workspace,id),h=getHandoff(t,handoffId);guardOutbound(t.id);checkOutbound(h.snapshot,h.snapshot.task.id,h.snapshot.brief.version);const lines=[`# ${h.snapshot.task.code} · ${h.snapshot.task.name}`,'',`交接 ${h.sequence} · 已保存说明书 v${h.snapshot.brief.version}`,`接收对象：${h.recipient}`,`范围：${h.visibility==='restricted'?'受限共享，仅本次正文与选材':'仅显式摘要可公开；其余按本次定向材料范围'}`,...(h.publicSummary?['',`公开摘要：${h.publicSummary}`]:[]),'',h.snapshot.brief.body,'','## 本次准确参考资料'];
   if(!h.snapshot.references.length&&!h.snapshot.materials?.length)lines.push('','本次没有选择参考资料。');
   for(const r of h.snapshot.references){const ref=r.reference;lines.push('',ref.kind==='input'?`### ${ref.title}`:`### ${ref.metadata.label} · v${ref.version}`);if(ref.kind==='input')lines.push(ref.note,...(ref.url?[`普通链接（未自动获取正文）：${ref.url}`]:[]));else if(r.record)lines.push(JSON.stringify(r.record,null,2));}
   for(const m of h.snapshot.materials??[]){lines.push('',`### ${m.title} · ${m.versionLabel}`,`提供范围：${m.range.kind==='full'?'完整来源表示':m.range.kind==='excerpt'?'明确节选':m.range.kind==='summary'?'用户摘要（非原完整正文）':'仅元数据'}`,`来源指纹：${m.sourceFingerprint}`,`正文 SHA256：${m.bodySha256??'未提供正文'}`,...(m.body===null?[]:['',m.body]));}
   lines.push('','## 另行提供的选中文件');for(const c of h.snapshot.contents)lines.push(`- ${c.name} · ${c.sizeBytes} bytes · ${c.mediaType} · SHA256 ${c.sha256} · ${c.representation.kind==='text'?c.representation.coverage:'原始bytes'}`);
   lines.push('','此清单不代表附件已实际提供；准备/复制/导出、发送、收到与承接分别记录。');return lines.join('\n');
  },
 };
}
