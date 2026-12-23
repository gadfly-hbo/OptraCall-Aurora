import {acceptableEvidence} from '../shared/delivery-verification.ts';
import {randomUUID} from 'node:crypto';
import type {DatabaseSync,SQLInputValue,SQLOutputValue} from 'node:sqlite';
import type {TaskRoot,CaseRoot,LocalActor,CreateTaskInput} from '../shared/root-contracts.ts';
import type {AcceptanceCommands,AcceptanceInput,AcceptanceRecord,AcceptanceReceipt,AcceptanceView,ReviewSource,ReviewOpinion,GapRecord,GapCommunication,GapCommunicationInput,GapCommunicationReceipt} from '../shared/acceptance-contracts.ts';
import type {DeliveryCommands,DeliveryDetail,DeliveryBasis} from '../shared/delivery-contracts.ts';
import type {CollaborationCommands} from '../shared/collaboration-contracts.ts';
import type {BriefCommands} from '../shared/brief-contracts.ts';
import type {ContentCommands,StoredContent} from '../shared/content-contracts.ts';
import type {TaskReference,TaskSourceRecord} from '../shared/task-contracts.ts';
import type {RootStoredResult,RootErrorCode} from './root-commands.ts';
import {checkContentSignal} from './content-errors.ts';
import {resolveAccurateReferences} from './accurate-references.ts';
type Row=Record<string,SQLOutputValue>;
interface Port {
 assignedByMail(task:string,handoff:string):boolean;
 workspaceId:string;actor:LocalActor;scope(w:unknown):void;uuid(v:unknown):string;text(v:unknown,max?:number,empty?:boolean):string;canonical(v:unknown):string;
 fail(c:RootErrorCode,current?:TaskRoot):never;getTask(id:string):TaskRoot;getCase(id:string):CaseRoot;updateTask(t:TaskRoot,fields:Record<string,SQLInputValue>):TaskRoot;
 deliveries:DeliveryCommands;collaboration:CollaborationCommands;briefs:BriefCommands;contents?:ContentCommands;sourceHistory(ref:TaskReference):TaskSourceRecord[];
 operation<T extends RootStoredResult>(id:string,input:object,f:()=>T):T;
}
type HostAcceptance=Omit<AcceptanceCommands,'write'>&{
 write(input:AcceptanceInput,options?:{signal?:AbortSignal;beforeCommit?:()=>void}):Promise<AcceptanceReceipt>;
};
export function createAcceptanceCommands(db:DatabaseSync,p:Port):HostAcceptance {
 const w=p.workspaceId;
 function keys(i:unknown,allowed:string[]){if(!i||typeof i!=='object'||Array.isArray(i)||Object.keys(i).some(k=>!allowed.includes(k)))p.fail('INVALID_INPUT');}
 function integer(n:unknown,min=1){if(!Number.isSafeInteger(n)||Number(n)<min)p.fail('INVALID_INPUT');return Number(n);}
 function source(space:string,s:ReviewSource){p.scope(space);p.uuid(s.taskId);p.uuid(s.deliveryId);integer(s.version);const t=p.getTask(s.taskId);if(!db.prepare('SELECT 1 FROM delivery_versions WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=?').get(w,t.id,s.deliveryId,s.version))p.fail('NOT_FOUND');return t;}
 function baseline(i:{workspaceId:string;taskId:string;expectedRevision:number;expectedCollaborationRevision?:number}){p.scope(i.workspaceId);const t=p.getTask(p.uuid(i.taskId));if(t.revision!==integer(i.expectedRevision))p.fail('REVISION_CONFLICT',t);if(i.expectedCollaborationRevision!==undefined&&p.collaboration.view(w,t.id).revision!==integer(i.expectedCollaborationRevision,0))p.fail('REVISION_CONFLICT',t);return t;}
 function replay<T extends RootStoredResult>(input:{workspaceId:string;operationId:string;taskId:string},action:string):T|null{p.scope(input.workspaceId);p.uuid(input.operationId);p.uuid(input.taskId);if(!db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId))return null;return p.operation(input.operationId,{action,input},()=>p.fail('INVALID_STATE')) as T;}
 function snapshot<T>(f:()=>T):T{const own=!db.isTransaction;if(own)db.exec('BEGIN');try{const v=f();if(own)db.exec('COMMIT');return v;}catch(e){if(own&&db.isTransaction){try{db.exec('ROLLBACK');}catch{try{db.close();}catch{}p.fail('STORAGE_UNKNOWN');}}throw e;}}
 function opinions(id:string):ReviewOpinion[]{return db.prepare('SELECT * FROM review_opinions WHERE review_id=? ORDER BY ordinal').all(id).map(r=>({taskId:String(r.task_id),deliveryId:r.delivery_id as string|null,version:r.version===null?null:Number(r.version),selfCompletionId:r.self_completion_id as string|null}));}
 function record(r:Row):AcceptanceRecord{return {id:String(r.id),workspaceId:w,taskId:String(r.task_id),deliveryId:String(r.delivery_id),version:Number(r.version),taskRevision:Number(r.task_revision),decision:r.decision as AcceptanceRecord['decision'],note:String(r.note),completeTask:!!r.complete_task,correctsId:r.corrects_id as string|null,correctionReason:r.correction_reason as string|null,stateEffect:r.state_effect as 'keep'|'reopen',beforeStatus:r.before_status as TaskRoot['status'],afterStatus:r.after_status as TaskRoot['status'],basis:JSON.parse(String(r.basis_json)) as DeliveryBasis,verifiedMaterials:JSON.parse(String(r.verified_json)) as AcceptanceRecord['verifiedMaterials'],actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},recordedAt:String(r.recorded_at),operationId:String(r.operation_id),opinions:opinions(String(r.id))};}
 function gap(r:Row):GapRecord{return {id:String(r.id),workspaceId:w,taskId:String(r.task_id),deliveryId:String(r.delivery_id),version:Number(r.version),reviewId:String(r.review_id),note:String(r.note),basis:JSON.parse(String(r.basis_json)) as DeliveryBasis,actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},recordedAt:String(r.recorded_at)};}
 function communication(r:Row):GapCommunication{return {id:String(r.id),gapId:String(r.gap_id),taskRevision:Number(r.task_revision),kind:r.kind as GapCommunication['kind'],evidence:String(r.evidence),occurredAt:r.occurred_at as string|null,actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},recordedAt:String(r.recorded_at),operationId:String(r.operation_id)};}
 function view(space:string,s:ReviewSource):AcceptanceView{return snapshot(()=>{const item=source(space,s),history=db.prepare('SELECT * FROM delivery_reviews WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? ORDER BY task_revision DESC').all(w,s.taskId,s.deliveryId,s.version).map(record),gaps=db.prepare('SELECT * FROM delivery_gaps WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? ORDER BY recorded_at,id').all(w,s.taskId,s.deliveryId,s.version).map(gap);return {contract:'aurora.acceptance/1',workspaceId:w,item,delivery:{deliveryId:s.deliveryId,version:s.version},current:history[0]??null,history,gaps,communications:gaps.flatMap(g=>db.prepare('SELECT * FROM gap_communications WHERE workspace_id=? AND task_id=? AND gap_id=? ORDER BY task_revision,id').all(w,s.taskId,g.id).map(communication)),responses:gaps.flatMap(g=>db.prepare('SELECT * FROM gap_responses WHERE workspace_id=? AND task_id=? AND gap_id=?').all(w,s.taskId,g.id).map(r=>({gapId:g.id,taskId:s.taskId,deliveryId:String(r.delivery_id),version:Number(r.version),operationId:String(r.operation_id)}))),reviewTasks:db.prepare('SELECT * FROM professional_review_sources WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=?').all(w,s.taskId,s.deliveryId,s.version).map(r=>({taskId:s.taskId,deliveryId:s.deliveryId,version:s.version,reviewTaskId:String(r.review_task_id),operationId:String(r.operation_id)}))};});}
 function mailEligible(d:DeliveryDetail,t:TaskRoot){
  const h=d.delivery.basis.handoffId;
  if(!h)return true;
  const assigned=p.assignedByMail(t.id,h);
  return !assigned||!d.supersededBy&&d.delivery.kind==='final'&&p.collaboration.view(w,t.id).adoptedHandoffId===h&&
   !!db.prepare('SELECT 1 FROM task_origins WHERE workspace_id=? AND task_id=?').get(w,t.id);
 }
 function completionReason(d:DeliveryDetail,t:TaskRoot):string{
  if(!acceptableEvidence(d))return '关键原件缺失或不可读';if(d.supersededBy)return '此份已被新版替换';if(d.delivery.kind!=='final')return '阶段成果只记录本份结论';if(['done','terminated'].includes(t.status))return 'Task 已结束，不能重复完成或自动重开';
  if(!db.prepare('SELECT 1 FROM task_origins WHERE workspace_id=? AND task_id=?').get(w,t.id))return '原任务历史资格未知';
  const c=p.collaboration.view(w,t.id),b=d.delivery.basis;
  if(b.kind==='handoff')return c.adoptedHandoffId===b.handoffId?'':'历史交接不能完成当前 Task';
  if(c.adoptedHandoffId!==null)return '本地核对未绑定当前外部采用，只记录本份';
  return p.briefs.view(w,t.id).current?.version===b.brief.version?'':'历史本地保存版不能完成当前 Task';
 }
 function canReopen(t:TaskRoot,s:ReviewSource){if(t.status!=='done')return false;if(t.caseId&&p.getCase(t.caseId).status==='closed')return false;const last=db.prepare("SELECT * FROM delivery_reviews WHERE workspace_id=? AND task_id=? AND before_status<>after_status ORDER BY task_revision DESC LIMIT 1").get(w,t.id);return !!last&&last.delivery_id===s.deliveryId&&Number(last.version)===s.version&&last.after_status==='done'&&!!last.complete_task;}
 function event(before:TaskRoot,after:TaskRoot,op:string,action:'delivery_reviewed'|'review_corrected'|'gap_communicated'|'review_task_created',data:object,reason:string){db.prepare('INSERT INTO acceptance_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'task',after.id,before.caseId,before.projectId,after.id,after.revision,action,p.actor.id,p.actor.name,op,JSON.stringify({status:{before:before.status,after:after.status},acceptance:{before:null,after:data}}),after.updatedAt,reason);}
 function appendCommunication(t:TaskRoot,g:GapRecord,op:string,kind:GapCommunication['kind'],evidence:string,occurredAt:string|null,recordedAt:string){const id=randomUUID();db.prepare('INSERT INTO gap_communications VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,w,t.id,g.id,t.revision,kind,evidence,occurredAt,p.actor.id,p.actor.name,recordedAt,op);return communication(db.prepare('SELECT * FROM gap_communications WHERE id=?').get(id)!);}
 async function verifyBasis(d:DeliveryDetail,signal?:AbortSignal){const b=d.delivery.basis;
  const resolved=resolveAccurateReferences(d.item,b.brief.references,b.references.map(r=>r.key),{workspaceId:w,sourceHistory:p.sourceHistory,forbidden:()=>p.fail('FORBIDDEN'),invalid:()=>p.fail('INVALID_STATE')});
  if(p.canonical(resolved)!==p.canonical(b.references))p.fail('INVALID_STATE');
  const metadata:StoredContent[]=[];for(const c of b.contents){checkContentSignal(signal);if(!p.contents)p.fail('INVALID_STATE');const read=await p.contents.read(w,c.id,signal?{signal}:{});if(p.canonical(read.content)!==p.canonical(c))p.fail('INVALID_STATE');metadata.push(read.content);}return metadata;
 }
 function validateOpinion(s:ReviewSource,o:ReviewOpinion){keys(o,['taskId','deliveryId','version','selfCompletionId']);p.uuid(o.taskId);p.getTask(o.taskId);const linked=db.prepare('SELECT 1 FROM professional_review_sources WHERE workspace_id=? AND review_task_id=? AND task_id=? AND delivery_id=? AND version=?').get(w,o.taskId,s.taskId,s.deliveryId,s.version);if(!linked)p.fail('INVALID_INPUT');
  if(o.deliveryId!==null){if(o.selfCompletionId!==null)p.fail('INVALID_INPUT');p.uuid(o.deliveryId);integer(o.version);source(w,{taskId:o.taskId,deliveryId:o.deliveryId,version:o.version!});}
  else {if(o.version!==null)p.fail('INVALID_INPUT');p.uuid(o.selfCompletionId);const f=db.prepare("SELECT * FROM task_self_completions WHERE workspace_id=? AND task_id=? AND id=? AND action='complete'").get(w,o.taskId,o.selfCompletionId!);if(!f||db.prepare('SELECT 1 FROM task_self_completions WHERE workspace_id=? AND task_id=? AND corrects_id=?').get(w,o.taskId,o.selfCompletionId!))p.fail('INVALID_STATE');}
 }
 return {
  view(space,taskId,deliveryId,version){return view(space,{taskId,deliveryId,version});},
  async context(space,taskId,deliveryId,version,options={}){const detail=await p.deliveries.detail(space,taskId,deliveryId,version,options);let basisState:'ready'|'forbidden'|'unavailable'='ready';try{await verifyBasis(detail,options.signal);}catch(e){if(options.signal?.aborted||e&&typeof e==='object'&&'code'in e&&e.code==='STORAGE_UNKNOWN')throw e;basisState=e&&typeof e==='object'&&'code'in e&&e.code==='FORBIDDEN'?'forbidden':'unavailable';}const result=view(space,{taskId,deliveryId,version});if(result.item.revision!==detail.item.revision)p.fail('REVISION_CONFLICT',result.item);const canAccept=acceptableEvidence(detail)&&basisState==='ready'&&mailEligible(detail,result.item),reason=canAccept?completionReason(detail,result.item):'关键原件或准确依据暂不可核，不能通过或完成';return {...result,detail,canAccept,basisState,canComplete:reason==='',completionReason:reason,canReopen:canReopen(result.item,{taskId,deliveryId,version})};},
  async write(value,options={}){
   keys(value,['workspaceId','operationId','taskId','deliveryId','version','expectedRevision','expectedCollaborationRevision','decision','note','completeTask','previousReviewId','correctionReason','stateEffect','supplementAndSend','opinions']);
   p.scope(value.workspaceId);p.uuid(value.operationId);p.uuid(value.taskId);p.uuid(value.deliveryId);integer(value.version);integer(value.expectedRevision);integer(value.expectedCollaborationRevision,0);
   if(!['accepted','supplement','rejected'].includes(value.decision)||typeof value.completeTask!=='boolean'||typeof value.supplementAndSend!=='boolean'||!['keep','reopen'].includes(value.stateEffect)||!Array.isArray(value.opinions)||value.opinions.length>20)p.fail('INVALID_INPUT');
   p.text(value.note,20000,value.decision==='accepted');if(value.decision!=='accepted'&&!value.note.trim()||value.completeTask&&value.decision!=='accepted'||value.supplementAndSend&&value.decision!=='supplement')p.fail('INVALID_INPUT');
   if(value.previousReviewId!==null){p.uuid(value.previousReviewId);p.text(value.correctionReason,5000);}else if(value.correctionReason!==null||value.stateEffect!=='keep')p.fail('INVALID_INPUT');
   if(new Set(value.opinions.map(o=>p.canonical(o))).size!==value.opinions.length)p.fail('INVALID_INPUT');
   const i=structuredClone(value),old=replay<AcceptanceReceipt>(i,'delivery-acceptance');if(old)return old;baseline(i);const detail=await p.deliveries.detail(w,i.taskId,i.deliveryId,i.version,options),initial=view(w,i),initialCurrent=initial.current?.id??null;
   if(initialCurrent!==i.previousReviewId)p.fail('REVISION_CONFLICT',initial.item);
   const checked=i.decision==='accepted'?await verifyBasis(detail,options.signal):[];if(i.decision==='accepted'&&!acceptableEvidence(detail))p.fail('INVALID_STATE');
   const opinionDetails:DeliveryDetail[]=[];for(const o of i.opinions){validateOpinion(i,o);if(o.deliveryId!==null){const read=await p.deliveries.detail(w,o.taskId,o.deliveryId,o.version!,options);if(!read.completeOriginal)p.fail('INVALID_STATE');opinionDetails.push(read);}}
   checkContentSignal(options.signal);
   return p.operation(i.operationId,{action:'delivery-acceptance',input:i},()=>{
    options.beforeCommit?.();
    const before=baseline(i),now=view(w,i);if(now.current?.id!==initial.current?.id)p.fail('REVISION_CONFLICT',before);
    if(i.decision==='accepted'&&!mailEligible(detail,before)||i.completeTask&&completionReason(detail,before)!=='')p.fail('INVALID_STATE',before);
    if(i.stateEffect==='reopen'&&(!i.previousReviewId||!canReopen(before,i)||i.completeTask))p.fail(before.caseId&&p.getCase(before.caseId).status==='closed'?'PARENT_CLOSED':'INVALID_STATE',before);
    for(const m of [...checked,...detail.materials.flatMap(m=>m.content?[m.content]:[]),...opinionDetails.flatMap(d=>d.materials.flatMap(m=>m.content?[m.content]:[]))])if(!p.contents||p.canonical(p.contents.get(w,m.id))!==p.canonical(m))p.fail('REVISION_CONFLICT',before);
    for(const o of i.opinions)validateOpinion(i,o);
    if(i.decision==='accepted'){const b=detail.delivery.basis,resolved=resolveAccurateReferences(before,b.brief.references,b.references.map(r=>r.key),{workspaceId:w,sourceHistory:p.sourceHistory,forbidden:()=>p.fail('FORBIDDEN'),invalid:()=>p.fail('INVALID_STATE')});if(p.canonical(resolved)!==p.canonical(b.references))p.fail('REVISION_CONFLICT',before);}
    for(const d of opinionDetails)if(p.getTask(d.item.id).revision!==d.item.revision)p.fail('REVISION_CONFLICT',before);
    // Material bindings also append Task revisions, so baseline above freezes their preflight.
    const active=detail.delivery.kind==='final'&&completionReason({...detail,completeOriginal:true},before)==='',closed=before.caseId!==null&&p.getCase(before.caseId).status==='closed';
    const status=i.completeTask?'done':i.stateEffect==='reopen'?(i.decision==='accepted'?'review':'changes'):!['done','terminated'].includes(before.status)&&!closed&&active&&i.decision!=='accepted'?'changes':before.status;
    const after=p.updateTask(before,{status}),id=randomUUID(),at=after.updatedAt;
    db.prepare('INSERT INTO delivery_reviews VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,w,before.id,i.deliveryId,i.version,after.revision,i.decision,i.note,i.completeTask?1:0,i.previousReviewId,i.correctionReason,i.stateEffect,before.status,after.status,JSON.stringify(detail.delivery.basis),JSON.stringify(detail.materials.map(m=>({id:m.material.id,contentId:m.content?.id??null,state:m.state}))),p.actor.id,p.actor.name,at,i.operationId);
    for(const [ordinal,o] of i.opinions.entries())db.prepare('INSERT INTO review_opinions VALUES(?,?,?,?,?,?,?)').run(id,ordinal,w,o.taskId,o.deliveryId,o.version,o.selfCompletionId);
    let g:GapRecord|null=null,transmission:GapCommunication|null=null;
    if(i.decision==='supplement'){const gid=randomUUID();db.prepare('INSERT INTO delivery_gaps VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(gid,w,before.id,i.deliveryId,i.version,id,i.note,JSON.stringify(detail.delivery.basis),p.actor.id,p.actor.name,at);g=gap(db.prepare('SELECT * FROM delivery_gaps WHERE id=?').get(gid)!);if(i.supplementAndSend){if(detail.delivery.basis.kind!=='handoff')p.fail('INVALID_STATE');transmission=appendCommunication(after,g,i.operationId,'sent','用户明确登记已按原交接向同一执行者人工传达此缺口；外部发生时间未知',null,at);}}
    event(before,after,i.operationId,i.previousReviewId?'review_corrected':'delivery_reviewed',{reviewId:id,deliveryId:i.deliveryId,version:i.version,decision:i.decision,correctsId:i.previousReviewId,gapId:g?.id??null},i.correctionReason??i.note);
    return {contract:'aurora.acceptance-mutation/1',workspaceId:w,operationId:i.operationId,taskId:before.id,item:after,record:record(db.prepare('SELECT * FROM delivery_reviews WHERE id=?').get(id)!),gap:g,communication:transmission};
   });
  },
  communicate(value){keys(value,['workspaceId','operationId','taskId','expectedRevision','gapId','kind','evidence','occurredAt']);p.uuid(value.gapId);p.text(value.evidence,20000);if(!['copied','sent','reply'].includes(value.kind)||value.occurredAt!==null&&(typeof value.occurredAt!=='string'||!Number.isFinite(Date.parse(value.occurredAt))||new Date(value.occurredAt).toISOString()!==value.occurredAt))p.fail('INVALID_INPUT');const i=structuredClone(value),old=replay<GapCommunicationReceipt>(i,'gap-communication');if(old)return old;
   return p.operation(i.operationId,{action:'gap-communication',input:i},()=>{const before=baseline(i),row=db.prepare('SELECT * FROM delivery_gaps WHERE workspace_id=? AND task_id=? AND id=?').get(w,before.id,i.gapId);if(!row)p.fail('NOT_FOUND');const g=gap(row),after=p.updateTask(before,{}),c=appendCommunication(after,g,i.operationId,i.kind,i.evidence,i.occurredAt,after.updatedAt);event(before,after,i.operationId,'gap_communicated',{gapId:g.id,communicationId:c.id,kind:i.kind,deliveryId:g.deliveryId,version:g.version},i.evidence);return {contract:'aurora.gap-communication/1',workspaceId:w,operationId:i.operationId,taskId:before.id,item:after,communication:c};});
  },
  prepareReview(space,s){const item=source(space,s),d=p.deliveries.list(w,s.taskId).deliveries.find(d=>d.id===s.deliveryId&&d.version===s.version)!;const original=db.prepare('SELECT basis_json FROM delivery_versions WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=?').get(w,s.taskId,s.deliveryId,s.version)!;const basis=JSON.parse(String(original.basis_json)) as DeliveryBasis;return {contract:'aurora.professional-review-draft/1',workspaceId:w,source:{...s},sourceRevision:item.revision,name:('审阅：'+d.title).slice(0,200),body:`请对以下准确交付提供专业审阅意见，指出原要求内的问题与证据。此草稿不代表已执行审阅或通过验收。\n\n原 Task：${item.code} ${item.name}\n交付：${d.title} · v${d.version}\n原件定位：/tasks/${item.id}?tab=delivery&delivery=${s.deliveryId}&version=${s.version}\n\n原要求 · 说明书 v${basis.brief.version}\n${basis.brief.body.length>180000?'（以下为原要求节选；完整准确原文请从上方原件定位阅读）\n'+basis.brief.body.slice(0,180000):basis.brief.body}`};},
  createdReview(task,input:CreateTaskInput){const s=input.reviewOf;if(!s)return;keys(s,['taskId','deliveryId','version','expectedRevision']);const before=source(w,s);if(before.revision!==integer(s.expectedRevision))p.fail('REVISION_CONFLICT',before);if(task.id===before.id)p.fail('INVALID_INPUT');db.prepare('INSERT INTO professional_review_sources VALUES(?,?,?,?,?,?)').run(w,task.id,before.id,s.deliveryId,s.version,input.operationId);const after=p.updateTask(before,{});event(before,after,input.operationId,'review_task_created',{reviewTaskId:task.id,deliveryId:s.deliveryId,version:s.version},'显式创建专业审阅任务；尚未执行或验收');},
  validateResponse(taskId,gapId,basis,replaces){p.uuid(gapId);const row=db.prepare('SELECT * FROM delivery_gaps WHERE workspace_id=? AND task_id=? AND id=?').get(w,taskId,gapId);if(!row)p.fail('NOT_FOUND');const g=gap(row),semantic=(b:DeliveryBasis)=>({kind:b.kind,handoffId:b.handoffId,brief:b.brief,references:b.references,contents:b.contents});if(p.canonical(semantic(g.basis))!==p.canonical(semantic(basis)))p.fail('INVALID_STATE');if(replaces){if(replaces.deliveryId!==g.deliveryId)p.fail('INVALID_STATE');const target=p.deliveries.metadata(w,taskId,replaces.deliveryId,replaces.version);if(p.canonical(semantic(target.basis))!==p.canonical(semantic(g.basis)))p.fail('INVALID_STATE');}},
  receivedResponse(taskId,gapId,deliveryId,version,op){db.prepare('INSERT INTO gap_responses VALUES(?,?,?,?,?,?)').run(w,taskId,gapId,deliveryId,version,op);},
 };
}
