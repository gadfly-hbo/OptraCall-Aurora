import {linkedOwner,linkedSubmission,sameOriginal} from './linked-round.ts';
import {boundExternal,validExternal} from '../shared/delivery-verification.ts';
import {substantiveBody} from './delivery-body.ts';
import {representationIsFull} from '../shared/content-contracts.ts';
import {randomUUID} from 'node:crypto';
import type {DatabaseSync,SQLInputValue,SQLOutputValue} from 'node:sqlite';
import type {LocalActor,TaskRoot,CaseRoot} from '../shared/root-contracts.ts';
import type {BriefCommands} from '../shared/brief-contracts.ts';
import type {CollaborationCommands} from '../shared/collaboration-contracts.ts';
import {handoffReferenceKey} from '../shared/collaboration-contracts.ts';
import type {ContentCommands,StoredContent} from '../shared/content-contracts.ts';
import type {CaseStrategyCommands} from '../shared/case-strategy-contracts.ts';
import type {TaskReference,TaskSourceRecord} from '../shared/task-contracts.ts';
import type {DeliveryCommands,DeliveryReceiveInput,DeliveryVersion,DeliveryMaterial,DeliveryBasis,DeliveryDetail,DeliveryReceipt,DeliveryRepairInput,DeliveryMaterialState,DeliverySelectedMaterial} from '../shared/delivery-contracts.ts';
import type {RootStoredResult,RootErrorCode} from './root-commands.ts';
import {checkContentSignal} from './content-errors.ts';
import {resolveAccurateReferences} from './accurate-references.ts';
type Row=Record<string,SQLOutputValue>;
interface Port {
 validateResponse(taskId:string,gapId:string,basis:DeliveryBasis,replaces:DeliveryReceiveInput['replaces']):void;receivedResponse(taskId:string,gapId:string,deliveryId:string,version:number,op:string):void;
 workspaceId:string;actor:LocalActor;scope(w:unknown):void;uuid(v:unknown):string;text(v:unknown,max?:number,empty?:boolean):string;
 fail(code:RootErrorCode,current?:TaskRoot):never;canonical(v:unknown):string;
 getTask(id:string):TaskRoot;getCase(id:string):CaseRoot;updateTask(before:TaskRoot,fields:Record<string,SQLInputValue>):TaskRoot;
 tasks():TaskRoot[];strategies:CaseStrategyCommands;sourceHistory(ref:TaskReference):TaskSourceRecord[];briefs:BriefCommands;collaboration:CollaborationCommands;contents?:ContentCommands;
 operation<T extends RootStoredResult>(id:string,input:object,write:()=>T):T;
}
export function createDeliveryCommands(db:DatabaseSync,p:Port):DeliveryCommands & {observeReceipts(callback:(r:DeliveryReceipt)=>void):void} {
 let received:((r:DeliveryReceipt)=>void)|undefined;
 const w=p.workspaceId;
 function keys(v:unknown,allowed:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))p.fail('INVALID_INPUT');}
 function integer(v:unknown,min=1){if(!Number.isSafeInteger(v)||Number(v)<min)p.fail('INVALID_INPUT');return Number(v);}
 function nullableText(v:unknown,max:number){return v===null?null:p.text(v,max).trim();}
 function time(v:unknown){if(v===null)return null;if(typeof v!=='string'||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)p.fail('INVALID_INPUT');return v;}
 function scope(space:string,id:string){p.scope(space);return p.getTask(p.uuid(id));}
 function snapshot<T>(read:()=>T):T{const own=!db.isTransaction;if(own)db.exec('BEGIN');try{const v=read();if(own)db.exec('COMMIT');return v;}catch(e){if(own&&db.isTransaction){try{db.exec('ROLLBACK');}catch{try{db.close();}catch{}p.fail('STORAGE_UNKNOWN');}}throw e;}}
 function baseline(i:{workspaceId:string;taskId:string;expectedRevision:number},collaboration?:number){const t=scope(i.workspaceId,i.taskId);integer(i.expectedRevision);if(t.revision!==i.expectedRevision)p.fail('REVISION_CONFLICT',t);if(collaboration!==undefined&&p.collaboration.view(w,t.id).revision!==integer(collaboration,0))p.fail('REVISION_CONFLICT',t);if(t.caseId)p.getCase(t.caseId);return t;}
 function replay(input:DeliveryReceiveInput|DeliveryRepairInput,action:'receive'|'repair'):DeliveryReceipt|null{
  p.scope(input.workspaceId);p.uuid(input.taskId);p.uuid(input.operationId);
  if(!db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId))return null;
  return p.operation(input.operationId,{action:'delivery-'+action,input},()=>p.fail('INVALID_STATE')) as DeliveryReceipt;
 }
 function response(taskId:string,id:string,n:number){if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='gap_responses'").get()){if(Number(db.prepare('PRAGMA user_version').get()?.user_version)>=16)throw Error('Gap response history unavailable');return undefined;}const rows=db.prepare('SELECT g.id,g.delivery_id,g.version FROM gap_responses r JOIN delivery_gaps g ON g.workspace_id=r.workspace_id AND g.task_id=r.task_id AND g.id=r.gap_id WHERE r.workspace_id=? AND r.task_id=? AND r.delivery_id=? AND r.version=?').all(w,taskId,id,n);if(rows.length>1)throw Error('Ambiguous response source');const row=rows[0];return row?{gapId:String(row.id),deliveryId:String(row.delivery_id),version:Number(row.version)}:null;}
 function review(taskId:string,id:string,n:number){if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='delivery_reviews' AND type='table'").get()){if(Number(db.prepare('PRAGMA user_version').get()?.user_version)>=16)throw Error('Acceptance history unavailable');return undefined;}const r=db.prepare('SELECT * FROM delivery_reviews WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? ORDER BY task_revision DESC LIMIT 1').get(w,taskId,id,n);return r?{id:String(r.id),decision:r.decision as 'accepted'|'supplement'|'rejected',corrected:r.corrects_id!==null,completeTask:!!r.complete_task,stateEffect:r.state_effect as 'keep'|'reopen',actor:{kind:'local' as const,id:String(r.actor_id),name:String(r.actor_name)},recordedAt:String(r.recorded_at),gapCount:Number(db.prepare('SELECT count(*) n FROM delivery_gaps WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=?').get(w,taskId,id,n)!.n)}:null;}
 function material(r:Row):DeliveryMaterial{return {id:String(r.id),kind:r.kind as DeliveryMaterial['kind'],name:String(r.name),required:!!r.required,url:r.url as string|null,originalContentId:r.original_content_id as string|null,expected:r.expected_sha256===null?null:{sha256:String(r.expected_sha256),sizeBytes:Number(r.expected_size)}};}
 function version(taskId:string,id:string,n:number):DeliveryVersion{
  p.uuid(id);integer(n);const r=db.prepare('SELECT * FROM delivery_versions WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=?').get(w,taskId,id,n);if(!r)p.fail('NOT_FOUND');
  const delivery:DeliveryVersion={id,workspaceId:w,taskId,caseId:r.case_id as string|null,projectId:r.project_id as string|null,version:n,taskRevision:Number(r.task_revision),kind:r.kind as 'stage'|'final',title:String(r.title),summary:String(r.summary),done:String(r.done),notDone:String(r.not_done),evidence:String(r.evidence),limits:String(r.limits),source:{author:r.source_author as string|null,occurredAt:r.source_occurred_at as string|null},basis:JSON.parse(String(r.basis_json)) as DeliveryBasis,replaces:r.replaces_id===null?null:{deliveryId:String(r.replaces_id),version:Number(r.replaces_version)},actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},recordedAt:String(r.recorded_at),operationId:String(r.operation_id),materials:db.prepare('SELECT * FROM delivery_materials WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? ORDER BY ordinal').all(w,taskId,id,n).map(material)};
  if(!boundExternal(delivery))p.fail('INVALID_STATE');
  return delivery;
 }
 function superseded(taskId:string,id:string,n:number){return db.prepare('SELECT 1 FROM delivery_versions WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=?').get(w,taskId,id,n+1)?{deliveryId:id,version:n+1}:null;}
 function binding(taskId:string,id:string,n:number,m:DeliveryMaterial){const row=db.prepare('SELECT * FROM delivery_material_receipts WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? AND material_id=? ORDER BY task_revision DESC LIMIT 1').get(w,taskId,id,n,m.id);return {contentId:row?String(row.content_id):m.originalContentId,expected:row?{sha256:String(row.sha256),sizeBytes:Number(row.size_bytes)}:m.expected};}
 function basis(t:TaskRoot,choice:DeliveryReceiveInput['basis']):DeliveryBasis{
  keys(choice,['kind','handoffId','briefVersion']);
  if(choice.kind==='handoff'){
   keys(choice,['kind','handoffId']);p.uuid(choice.handoffId);const v=p.collaboration.view(w,t.id),h=p.collaboration.handoff(w,t.id,choice.handoffId).handoff,adopted=v.facts.findLast(f=>f.handoffId===h.id&&f.applied&&(f.kind==='adopted'||f.kind==='accepted'&&f.source!=='email'));
   if(!adopted)p.fail('INVALID_STATE');return {kind:'handoff',handoffId:h.id,adoptionFactId:adopted.id,brief:h.snapshot.brief,references:h.snapshot.references,contents:h.snapshot.contents};
  }
  if(choice.kind!=='local-assessment')p.fail('INVALID_INPUT');keys(choice,['kind','briefVersion']);integer(choice.briefVersion);
  const b=p.briefs.version(w,t.id,choice.briefVersion).version;if(!b.body.trim())p.fail('INVALID_STATE');
  const references=resolveAccurateReferences(t,b.references,b.references.map(handoffReferenceKey),{workspaceId:w,sourceHistory:p.sourceHistory,forbidden:()=>p.fail('FORBIDDEN'),invalid:()=>p.fail('INVALID_INPUT')});
  return {kind:'local-assessment',handoffId:null,adoptionFactId:null,brief:b,references,contents:[]};
 }
 function parse(value:DeliveryReceiveInput):DeliveryReceiveInput{
  keys(value,['workspaceId','operationId','taskId','expectedRevision','expectedCollaborationRevision','title','kind','summary','done','notDone','evidence','limits','source','basis','materials','replaces','respondsTo','external']);p.scope(value.workspaceId);p.uuid(value.operationId);p.uuid(value.taskId);integer(value.expectedRevision);integer(value.expectedCollaborationRevision,0);
  p.text(value.title,200);for(const k of ['summary','done','notDone','evidence','limits'] as const)p.text(value[k],20000,true);if(!['stage','final'].includes(value.kind))p.fail('INVALID_INPUT');keys(value.source,['author','occurredAt']);nullableText(value.source.author,200);time(value.source.occurredAt);
  if(value.replaces!==null){keys(value.replaces,['deliveryId','version']);p.uuid(value.replaces.deliveryId);integer(value.replaces.version);}
  if(!Array.isArray(value.materials)||value.materials.length===0||value.materials.length>100)p.fail('INVALID_INPUT');
  const seen=new Set<string>();let bodies=0;
  for(const m of value.materials){if(!m||!['body','file','link','missing'].includes(m.kind)||typeof m.required!=='boolean')p.fail('INVALID_INPUT');
   if(m.kind==='body'||m.kind==='file'){keys(m,['kind','contentId','required']);p.uuid(m.contentId);if(seen.has(m.contentId))p.fail('INVALID_INPUT');seen.add(m.contentId);if(m.kind==='body'&&++bodies>1)p.fail('INVALID_INPUT');}
   else if(m.kind==='link'){keys(m,['kind','name','url','required']);p.text(m.name,255);p.text(m.url,5000);try{if(!['http:','https:'].includes(new URL(m.url).protocol)||m.required)p.fail('INVALID_INPUT');}catch{p.fail('INVALID_INPUT');}}
   else {keys(m,['kind','name','required','expected']);p.text(m.name,255);if(m.expected!==null){keys(m.expected,['sha256','sizeBytes']);if(typeof m.expected.sha256!=='string'||!/^[0-9a-f]{64}$/u.test(m.expected.sha256))p.fail('INVALID_INPUT');integer(m.expected.sizeBytes,0);}}
  }
  if(value.external!==undefined){
   if(!validExternal(value.external)||value.basis?.kind!=='handoff'||
    value.materials.filter(m=>m.kind==='link'&&m.url===value.external!.url).length!==1)p.fail('INVALID_INPUT');
  }else if(!value.materials.some(m=>m.kind==='body'||m.kind==='file'))p.fail('INVALID_INPUT');return structuredClone(value);
 }
 function getContent(id:string):StoredContent{if(!p.contents)p.fail('INVALID_STATE');return p.contents.get(w,id);}
 function selectedMaterial(space:string,taskId:string,id:string,n:number,materialId:string):DeliverySelectedMaterial{
  return snapshot(()=>{
   scope(space,taskId);p.uuid(materialId);const delivery=version(taskId,id,n),m=delivery.materials.find(m=>m.id===materialId);if(!m||m.kind==='link')p.fail('NOT_FOUND');
   const target=binding(taskId,id,n,m);if(!target.contentId)p.fail('NOT_FOUND');const content=getContent(target.contentId);
   if(target.expected&&(target.expected.sha256!==content.sha256||target.expected.sizeBytes!==content.sizeBytes))p.fail('INVALID_STATE');
   const receipt=db.prepare('SELECT * FROM delivery_material_receipts WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? AND material_id=? ORDER BY task_revision DESC LIMIT 1').get(w,taskId,id,n,materialId);
   return {delivery,material:m,content,receipt:receipt?{id:String(receipt.id),contentId:String(receipt.content_id),actor:{kind:'local',id:String(receipt.actor_id),name:String(receipt.actor_name)},recordedAt:String(receipt.recorded_at),operationId:String(receipt.operation_id)}:null};
  });
 }
 async function readMaterial(m:DeliveryMaterial,id:string|null,signal?:AbortSignal,expected=m.expected):Promise<{state:DeliveryMaterialState;text:string|null}>{
  checkContentSignal(signal);if(m.kind==='link')return {state:{material:m,content:null,state:'link'},text:null};if(!id)return {state:{material:m,content:null,state:'missing'},text:null};
  try{if(!p.contents)p.fail('INVALID_STATE');const {content,bytes}=await p.contents.read(w,id,signal?{signal}:{});checkContentSignal(signal);if(expected&&(content.sha256!==expected.sha256||content.sizeBytes!==expected.sizeBytes))p.fail('INVALID_STATE');let text:string|null=null;
   if(m.kind==='body'){if(content.representation.kind!=='text')p.fail('INVALID_INPUT');text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(!text.trim())p.fail('INVALID_INPUT');}
   return {state:{material:m,content,state:'ready'},text};
  }catch(e){if(signal?.aborted||e&&typeof e==='object'&&'code'in e&&['ABORTED','STORAGE_UNKNOWN'].includes(String(e.code)))throw e;const code=e&&typeof e==='object'&&'code'in e?String(e.code):'';return {state:{material:m,content:null,state:code==='FORBIDDEN'?'forbidden':['CONTENT_MISSING','NOT_FOUND','CONTENT_NOT_READY'].includes(code)?'missing':'unavailable'},text:null};}
 }
 function event(before:TaskRoot,after:TaskRoot,operationId:string,action:'delivery_received'|'delivery_repaired',identity:{deliveryId:string;version:number;materialId?:string},reason:string){db.prepare('INSERT INTO delivery_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'task',after.id,before.caseId,before.projectId,after.id,after.revision,action,p.actor.id,p.actor.name,operationId,JSON.stringify({status:{before:before.status,after:after.status},delivery:{before:null,after:identity}}),after.updatedAt,reason);}
 return {
  observeReceipts(callback){received=callback;},
  selectedMaterial,
  async readSelectedMaterial(space,taskId,id,n,materialId,signal){
   checkContentSignal(signal);const before=selectedMaterial(space,taskId,id,n,materialId);if(!p.contents)p.fail('INVALID_STATE');
   const result=await p.contents.read(w,before.content.id,signal?{signal}:undefined);checkContentSignal(signal);
   if(p.canonical(result.content)!==p.canonical(before.content))p.fail('INVALID_STATE');
   const after=selectedMaterial(space,taskId,id,n,materialId);if(p.canonical(before)!==p.canonical(after))p.fail('REVISION_CONFLICT');
   return {selection:before,bytes:result.bytes};
  },
  metadata(space,taskId,id,n){return snapshot(()=>{scope(space,taskId);return version(taskId,id,n);});},
  caseFacts(space,id){return snapshot(()=>{p.scope(space);p.getCase(p.uuid(id));const v=p.strategies.view(space,id),tasks=new Map(p.tasks().filter(t=>t.caseId===id).map(task=>[task.id,{task,relation:'primary' as 'primary'|'reference'}]));for(const ref of v.references)if(ref.task.state==='ready'&&!tasks.has(ref.task.item.id))tasks.set(ref.task.item.id,{task:ref.task.item,relation:'reference'});return {contract:'aurora.case-deliveries/1',workspaceId:w,caseId:id,unavailableReferences:v.references.filter(r=>r.task.state!=='ready').map(r=>({taskId:r.reference.taskId,state:r.task.state as 'missing'|'forbidden'|'unavailable'})),items:[...tasks.values()].map(row=>{try{return {...row,state:'ready' as const,deliveries:this.list(space,row.task.id).deliveries};}catch{return {...row,state:'unavailable' as const,deliveries:null};}})};});},
  list(space,id){return snapshot(()=>{const item=scope(space,id);return {contract:'aurora.deliveries/1',workspaceId:w,item,deliveries:db.prepare('SELECT * FROM delivery_versions WHERE workspace_id=? AND task_id=? ORDER BY recorded_at DESC,delivery_id,version DESC').all(w,item.id).map(r=>({response:response(item.id,String(r.delivery_id),Number(r.version)),review:review(item.id,String(r.delivery_id),Number(r.version)),id:String(r.delivery_id),workspaceId:w,taskId:item.id,version:Number(r.version),kind:r.kind as 'stage'|'final',title:String(r.title),summary:String(r.summary),basisKind:r.basis_kind as DeliveryBasis['kind'],handoffId:r.handoff_id as string|null,briefVersion:Number(r.brief_version),source:{author:r.source_author as string|null,occurredAt:r.source_occurred_at as string|null},actor:{kind:'local' as const,id:String(r.actor_id),name:String(r.actor_name)},recordedAt:String(r.recorded_at),supersededBy:superseded(item.id,String(r.delivery_id),Number(r.version)),materialCount:Number(db.prepare('SELECT count(*) n FROM delivery_materials WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=?').get(w,item.id,r.delivery_id!,r.version!)!.n),replaces:r.replaces_id===null?null:{deliveryId:String(r.replaces_id),version:Number(r.replaces_version)}}))};});},
  async detail(space,taskId,id,n,options={}){
   const captured=snapshot(()=>{const item=scope(space,taskId),delivery=version(item.id,id,n),v=p.collaboration.view(w,item.id);return {item,delivery,response:response(item.id,id,n),supersededBy:superseded(item.id,id,n),pointers:delivery.materials.map(m=>binding(item.id,id,n,m)),current:v.adoptedHandoffId};});
   const materials:DeliveryMaterialState[]=[];let body:DeliveryDetail['body']=null;
   for(const [index,m] of captured.delivery.materials.entries()){const read=await readMaterial(m,captured.pointers[index]!.contentId,options.signal,captured.pointers[index]!.expected);materials.push(read.state);if(read.text!==null&&read.state.content)body={materialId:m.id,contentId:read.state.content.id,text:read.text};}
   checkContentSignal(options.signal);p.scope(space);const stored=materials.filter(m=>m.material.kind!=='link'),ready=stored.filter(m=>m.state==='ready'),critical=stored.filter(m=>m.material.required),fullBody=captured.delivery.basis.kind!=='handoff'||!!body&&substantiveBody(body.text);
   if(body&&!fullBody)body.noticeOnly=true;
   const full=ready.some(m=>(m.material.kind!=='body'||fullBody)&&representationIsFull(m.content!.representation));
   const requiredReady=critical.every(m=>(m.material.kind!=='body'||fullBody)&&m.state==='ready'&&m.content!==null&&representationIsFull(m.content.representation));
   const external=captured.delivery.basis.external&&requiredReady;
   const {delivery}=captured,round=delivery.basis.handoffId;
   const live=round&&round===captured.current&&delivery.kind==='final'?p.collaboration.view(w,taskId):undefined;
   const linked=round&&live?.currentHandoffId===round&&live.adoptedHandoffId===round&&
    p.briefs.view(w,taskId).current?.version===delivery.basis.brief.version&&linkedSubmission(db,w,taskId,round,delivery);
   return {...(linked?{linkedSubmission:true as const}:{}),...(external?{acceptanceBasis:full?'mixed' as const:'external' as const}:{}),contract:'aurora.delivery/1',response:captured.response,workspaceId:w,item:captured.item,delivery:captured.delivery,materials,body,integrity:ready.length===0?'unavailable':ready.length===stored.length?'complete':'partial',completeOriginal:full&&requiredReady,supersededBy:captured.supersededBy,relation:captured.delivery.basis.kind==='local-assessment'?'local-assessment':captured.delivery.basis.handoffId===captured.current?'current':'historical'};
  },
  async receive(value,options={}){
   const i=parse(value),previous=replay(i,'receive');if(previous)return previous;const before=baseline(i,i.expectedCollaborationRevision),frozen=basis(before,i.basis),materials:DeliveryMaterial[]=[],prepared=new Map<string,StoredContent>();let readable=0;
   for(const input of i.materials){checkContentSignal(options.signal);if(input.kind==='body'||input.kind==='file'){const c=getContent(input.contentId);if(input.kind==='body'&&c.representation.kind!=='text')p.fail('INVALID_INPUT');prepared.set(c.id,c);const m:DeliveryMaterial={id:randomUUID(),kind:input.kind,name:c.name,required:input.required,url:null,originalContentId:c.id,expected:{sha256:c.sha256,sizeBytes:c.sizeBytes}},read=await readMaterial(m,c.id,options.signal);if(read.state.state==='forbidden')p.fail('FORBIDDEN');if(input.kind==='body'&&i.basis.kind==='handoff'&&read.text!==null&&representationIsFull(c.representation)&&!substantiveBody(read.text))p.fail('INVALID_INPUT');if(read.state.state==='ready')readable++;materials.push(m);}
    else materials.push({id:randomUUID(),kind:input.kind,name:input.name.trim(),required:input.required,url:input.kind==='link'?input.url:null,originalContentId:null,expected:input.kind==='missing'?input.expected:null});}
   if(!readable&&!i.external)p.fail('INVALID_STATE');checkContentSignal(options.signal);
   const receipt=p.operation<DeliveryReceipt>(i.operationId,{action:'delivery-receive',input:i},()=>{
    options.beforeCommit?.();
    const current=baseline(i,i.expectedCollaborationRevision);if(p.canonical(basis(current,i.basis))!==p.canonical(frozen))p.fail('REVISION_CONFLICT',current);for(const [id,metadata] of prepared)if(p.canonical(getContent(id))!==p.canonical(metadata))p.fail('REVISION_CONFLICT',current);
    // A verified reply for a linked final submission adds evidence to that
    // delivery. A conflicting original requires review, never a second final.
    if(frozen.handoffId&&i.kind==='final'&&linkedOwner(db,w,current.id,frozen.handoffId)){
     const rows=db.prepare(`SELECT delivery_id,max(version) version FROM delivery_versions WHERE workspace_id=? AND task_id=?
      AND handoff_id=? AND kind='final' GROUP BY delivery_id LIMIT 2`).all(w,current.id,frozen.handoffId);
     if(rows.length>1)p.fail('REVISION_CONFLICT',current);
     const row=rows[0];
     if(row&&(!i.replaces||i.replaces.version!==row.version)){
      const prior=version(current.id,String(row.delivery_id),Number(row.version));
      const reply=response(current.id,prior.id,prior.version);
      if(!options.channelReceipt||prior.basis.brief.version!==frozen.brief.version||superseded(current.id,prior.id,prior.version)||
       (i.respondsTo!==undefined||i.replaces)&&(!reply||reply.gapId!==i.respondsTo||
        reply.deliveryId!==i.replaces?.deliveryId||reply.version!==i.replaces.version)||
       !sameOriginal(prior.materials,materials))p.fail('REVISION_CONFLICT',current);
      return {contract:'aurora.delivery-mutation/1',workspaceId:w,operationId:i.operationId,taskId:current.id,item:current,
       action:'receive',repair:null,delivery:prior,changed:false};
     }
     if(row&&i.replaces?.deliveryId!==row.delivery_id)p.fail('REVISION_CONFLICT',current);
    }
    if(i.respondsTo!==undefined)p.validateResponse(current.id,i.respondsTo,frozen,i.replaces);
    let id:string=randomUUID(),n=1;if(i.replaces){const old=version(current.id,i.replaces.deliveryId,i.replaces.version),latest=Number(db.prepare('SELECT max(version) n FROM delivery_versions WHERE workspace_id=? AND task_id=? AND delivery_id=?').get(w,current.id,old.id)!.n);if(latest!==old.version)p.fail('REVISION_CONFLICT',current);id=old.id;n=integer(latest+1);}else db.prepare('INSERT INTO deliveries VALUES(?,?,?,?)').run(id,w,current.id,new Date().toISOString());
    const active=frozen.kind==='local-assessment'?p.briefs.view(w,current.id).current?.version===frozen.brief.version:p.collaboration.view(w,current.id).adoptedHandoffId===frozen.handoffId,review=i.kind==='final'&&active&&!['done','terminated'].includes(current.status),after=p.updateTask(current,review?{status:'review'}:{}),at=after.updatedAt;
    db.prepare(`INSERT INTO delivery_versions(workspace_id,task_id,delivery_id,version,case_id,project_id,task_revision,kind,title,summary,done,not_done,evidence,limits,source_author,source_occurred_at,basis_kind,handoff_id,adoption_fact_id,brief_id,brief_version,basis_json,replaces_id,replaces_version,actor_id,actor_name,recorded_at,operation_id) VALUES(${Array(28).fill('?').join(',')})`).run(w,current.id,id,n,current.caseId,current.projectId,after.revision,i.kind,i.title.trim(),i.summary,i.done,i.notDone,i.evidence,i.limits,i.source.author,i.source.occurredAt,frozen.kind,frozen.handoffId,frozen.adoptionFactId,frozen.brief.id,frozen.brief.version,JSON.stringify(i.external?{...frozen,external:{...i.external,verifiedBy:p.actor,verifiedAt:at}}:frozen),i.replaces?.deliveryId??null,i.replaces?.version??null,p.actor.id,p.actor.name,at,i.operationId);
    const insert=db.prepare('INSERT INTO delivery_materials VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)');for(const [index,m] of materials.entries())insert.run(m.id,w,current.id,id,n,index,m.kind,m.name,Number(m.required),m.url,m.originalContentId,m.expected?.sha256??null,m.expected?.sizeBytes??null);
    if(i.respondsTo!==undefined)p.receivedResponse(current.id,i.respondsTo,id,n,i.operationId);
    event(current,after,i.operationId,'delivery_received',{deliveryId:id,version:n},'接收并核对本地交付材料，验收结论另记');return {contract:'aurora.delivery-mutation/1',workspaceId:w,operationId:i.operationId,taskId:after.id,item:after,action:'receive',response:i.respondsTo?{gapId:i.respondsTo}:null,repair:null,delivery:version(after.id,id,n),changed:true};
   });
   // Not on replay, repair, ordinary import, polling or restore. A failed model
   // request cannot roll back the receipt or turn it into an unknown write.
   if(receipt.changed&&options.channelReceipt&&receipt.delivery.basis.adoptionFactId&&receipt.delivery.actor.id===p.actor.id)
    received?.(receipt);
   return receipt;
  },
  async repair(value,options={}){
   keys(value,['workspaceId','operationId','taskId','expectedRevision','deliveryId','version','materialId','contentId','reason']);p.scope(value.workspaceId);for(const id of [value.operationId,value.taskId,value.deliveryId,value.materialId,value.contentId])p.uuid(id);integer(value.expectedRevision);integer(value.version);p.text(value.reason,5000);const i=structuredClone(value),original=replay(i,'repair');if(original)return original;
   baseline(i);const d=version(i.taskId,i.deliveryId,i.version),m=d.materials.find(m=>m.id===i.materialId);if(!m||m.kind==='link')p.fail('INVALID_INPUT');const target=binding(i.taskId,d.id,d.version,m),c=getContent(i.contentId),expected=target.expected;if(m.originalContentId&&p.canonical(getContent(m.originalContentId).representation)!==p.canonical(c.representation))p.fail('INVALID_STATE');
   if(expected&&(expected.sha256!==c.sha256||expected.sizeBytes!==c.sizeBytes))p.fail('INVALID_STATE');const checked=await readMaterial(m,c.id,options.signal);if(checked.state.state!=='ready')p.fail(checked.state.state==='forbidden'?'FORBIDDEN':'INVALID_STATE');checkContentSignal(options.signal);
   return p.operation(i.operationId,{action:'delivery-repair',input:i},()=>{const before=baseline(i),now=binding(i.taskId,d.id,d.version,m);if(p.canonical(now)!==p.canonical(target)||p.canonical(getContent(c.id))!==p.canonical(c))p.fail('REVISION_CONFLICT',before);if(now.contentId===c.id)return {contract:'aurora.delivery-mutation/1',workspaceId:w,operationId:i.operationId,taskId:before.id,item:before,action:'repair',repair:{materialId:i.materialId,contentId:i.contentId,reason:i.reason.trim()},delivery:d,changed:false};const after=p.updateTask(before,{});db.prepare('INSERT INTO delivery_material_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,before.id,d.id,d.version,m.id,c.id,c.sha256,c.sizeBytes,after.revision,i.reason.trim(),p.actor.id,p.actor.name,after.updatedAt,i.operationId);event(before,after,i.operationId,'delivery_repaired',{deliveryId:d.id,version:d.version,materialId:m.id},i.reason.trim());return {contract:'aurora.delivery-mutation/1',workspaceId:w,operationId:i.operationId,taskId:after.id,item:after,action:'repair',repair:{materialId:i.materialId,contentId:i.contentId,reason:i.reason.trim()},delivery:version(after.id,d.id,d.version),changed:true};});
  },
 };
}
