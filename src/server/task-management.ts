import {unsettledSubmission} from './channel-eligibility.ts';
import {deliveryTableExists} from './delivery-schema.ts';
import {SELF_COMPLETION_EVENTS} from './self-completion-schema.ts';
import type {CaseStrategy} from '../shared/case-strategy-contracts.ts';
import {hasCollaborationTrace,collaborationTableExists} from './collaboration-commands.ts';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync,SQLInputValue } from 'node:sqlite';
import type { TaskManagementCommands,TaskReference,TaskParent,TaskSourceView,TaskSourceRecord } from '../shared/task-contracts.ts';
import type { CaseRoot,ProjectRoot,TaskRoot,ManagementRoot,LocalActor,RootOwner,RootEvent,Priority,CreateTaskInput } from '../shared/root-contracts.ts';
import type { CaseRecordCommands,CaseRecordReceipt } from '../shared/case-record-contracts.ts';
import type { ProjectRecordCommands,ProjectRecordReceipt } from '../shared/project-record-contracts.ts';
import type { RootErrorCode } from './root-commands.ts';

interface Port {
 strategyCreated(t:TaskRoot,input:{strategyId?:string|null;expectedCaseRevision?:number;expectedStrategyRevision?:number|null},op:string):CaseStrategy|null;
 sourceHistory(ref:TaskReference):TaskSourceRecord[];
 workspaceId:string;actor:LocalActor;scope(workspace:unknown):void;getTask(id:string):TaskRoot;getCase(id:string):CaseRoot;getProject(id:string):ProjectRoot;
 updateTask(before:TaskRoot,fields:Record<string,SQLInputValue>):TaskRoot;
 operation<T extends ManagementRoot|CaseRecordReceipt|ProjectRecordReceipt>(id:string,input:object,action:()=>T):T;
 fail(code:RootErrorCode,current?:ManagementRoot):never;caseRecords:CaseRecordCommands;projectRecords:ProjectRecordCommands;
 text(value:unknown,max?:number,empty?:boolean):string;uuid(value:unknown):string;date(value:unknown):string|null;owner(value:unknown):RootOwner|null;priority(value:unknown):Priority;canonical(value:unknown):string;
}
export function createTaskManagement(db:DatabaseSync,p:Port):TaskManagementCommands & {
 created(task:TaskRoot,input:CreateTaskInput):void;qualifyCorrection(task:TaskRoot,reason?:string):void;
 renamed(before:TaskRoot,after:TaskRoot,operationId:string,reason?:string):void;
} {
 const w=p.workspaceId;
 function keys(input:unknown,allowed:string[]):asserts input is Record<string,unknown>{if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!allowed.includes(k)))p.fail('INVALID_INPUT');}
 function baseline(input:{workspaceId:string;id:string;expectedRevision:number}){p.scope(input.workspaceId);if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1)p.fail('INVALID_INPUT');const task=p.getTask(p.uuid(input.id));if(task.revision!==input.expectedRevision)p.fail('REVISION_CONFLICT',task);return task;}
 function newWork(t:TaskRoot){if(t.caseId&&p.getCase(t.caseId).status==='closed')p.fail('PARENT_CLOSED');}
 function parent<T>(get:()=>T):TaskParent<T>{try{return {state:'ready',item:get()};}catch(e){return {state:e&&typeof e==='object'&&'code' in e&&e.code==='NOT_FOUND'?'missing':'unavailable',item:null};}}
 // Historical association is metadata. In-flight submissions still own the
 // task revision until reconciled. A missing origin never grants local execution.
 function canAssociate(t:TaskRoot){
  return t.caseId===null&&t.workspaceId===w&&t.projectId===null&&
   !!db.prepare("SELECT 1 FROM root_events WHERE workspace_id=? AND kind='task' AND subject_id=? AND task_id=? AND action='created' AND case_id IS NULL").get(w,t.id,t.id)&&
   !unsettledSubmission(db,w,t.id)&&!db.prepare("SELECT 1 FROM market_intents WHERE workspace_id=? AND task_id=? AND state IN ('pending','unknown')").get(w,t.id);
 }
 function never(t:TaskRoot){return !hasCollaborationTrace(db,w,t.id)&&['draft','ready','terminated'].includes(t.status)&&!!db.prepare('SELECT 1 FROM task_origins WHERE workspace_id=? AND task_id=?').get(w,t.id);}
 function qualifyCorrection(t:TaskRoot,reason?:string){let correction=['done','terminated'].includes(t.status);try{newWork(t);}catch{correction=true;}if(correction&&!reason?.trim())p.fail('INVALID_INPUT');}
 function event(before:TaskRoot,after:TaskRoot,operationId:string,action:RootEvent['action'],changes:RootEvent['changes'],reason?:string,occurrenceCaseId=before.caseId){db.prepare('INSERT INTO task_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'task',after.id,occurrenceCaseId,before.projectId,after.id,after.revision,action,p.actor.id,p.actor.name,operationId,JSON.stringify(changes),after.updatedAt,reason??null);}
 function refs(id:string):TaskReference[]{
  const extra=db.prepare('SELECT * FROM task_case_agreement_refs WHERE workspace_id=? AND task_id=?').get(w,id);
  const a=db.prepare('SELECT * FROM task_decision_refs WHERE workspace_id=? AND task_id=?').get(w,id),b=db.prepare('SELECT * FROM task_agreement_refs WHERE workspace_id=? AND task_id=?').get(w,id);
  return [...(extra?[{kind:'case_agreement' as const,workspaceId:w,caseId:String(extra.case_id),recordId:String(extra.record_id),version:Number(extra.version)}]:[]),...(a?[{kind:'decision' as const,workspaceId:w,caseId:String(a.case_id),recordId:String(a.record_id),version:Number(a.version)}]:[]),...(b?[{kind:'agreement' as const,workspaceId:w,caseId:String(b.case_id),projectId:String(b.project_id),recordId:String(b.record_id),version:Number(b.version)}]:[])];
 }
 function source(ref:TaskReference):TaskSourceView{
  try{const versions=p.sourceHistory(ref);
   const record=versions.find(r=>r.version===ref.version&&r.kind===(ref.kind==='case_agreement'?'agreement':ref.kind))??null;const latest=versions.reduce((a,b)=>a.version>b.version?a:b);
   return {ref,state:record?'ready':'missing',record,latestVersion:latest.version,currentState:latest.state};
  }catch(e){return {ref,state:e&&typeof e==='object'&&'code' in e&&e.code==='NOT_FOUND'?'missing':'unavailable',record:null,latestVersion:null,currentState:null};}
 }
 function lifecycle(input:Parameters<TaskManagementCommands['terminate']>[0],action:'terminate'|'restore'){
  keys(input,['workspaceId','operationId','id','expectedRevision','reason']);p.scope(input.workspaceId);const reason=p.text(input.reason,5000).trim();
  return p.operation(input.operationId,{action:'task-'+action,input},()=>{const before=baseline(input);if(!never(before)||!(action==='terminate'?['draft','ready'].includes(before.status):before.status==='terminated'))p.fail('INVALID_STATE');if(action==='restore')newWork(before);const after=p.updateTask(before,{status:action==='terminate'?'terminated':'draft'});event(before,after,input.operationId,action==='terminate'?'task_terminated':'task_restored',{status:{before:before.status,after:after.status}},reason);return after;});
 }
 return {
  created(task,input){
   const followup=input.followupOf===undefined||input.followupOf===null?null:p.uuid(input.followupOf);
   if(followup){const previous=p.getTask(followup);if(previous.caseId!==task.caseId||previous.status!=='done')p.fail('INVALID_STATE');}
   const selected=input.references??[];if(!Array.isArray(selected)||selected.length>3)p.fail('INVALID_INPUT');const seen=new Set<string>();
   for(const ref of selected){keys(ref,['kind','workspaceId','caseId','recordId','version','projectId']);if(ref.kind!=='decision'&&ref.kind!=='agreement'&&ref.kind!=='case_agreement')p.fail('INVALID_INPUT');keys(ref,['kind','workspaceId','caseId','recordId','version',...(ref.kind==='agreement'?['projectId']:[])]);if(ref.workspaceId!==w||ref.caseId!==task.caseId)p.fail('FORBIDDEN');p.uuid(ref.recordId);if(ref.kind==='agreement')p.uuid(ref.projectId);if(!Number.isSafeInteger(ref.version)||ref.version<1||seen.has(ref.kind))p.fail('INVALID_INPUT');seen.add(ref.kind);
    if(ref.kind==='agreement')p.fail('PROJECT_RETIRED');
    const view=source(ref);if(view.state!=='ready')p.fail(view.state==='missing'?'NOT_FOUND':'INVALID_STATE');
    if(ref.kind==='decision')db.prepare('INSERT INTO task_decision_refs VALUES (?,?,?,?,?)').run(w,task.id,task.caseId,ref.recordId,ref.version);
    else if(ref.kind==='case_agreement')db.prepare('INSERT INTO task_case_agreement_refs VALUES(?,?,?,?,?)').run(w,task.id,task.caseId,ref.recordId,ref.version);

   }
   db.prepare('INSERT INTO task_origins VALUES (?,?,?,?)').run(w,task.id,task.caseId,followup);
  },
  qualifyCorrection,
  renamed(before,after,id,reason){event(before,after,id,'renamed',{name:{before:before.name,after:after.name}},reason);},
  detail(workspace,id){p.scope(workspace);const item=p.getTask(p.uuid(id)),hasReview=!!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='professional_review_sources'").get();if(!hasReview&&Number(db.prepare('PRAGMA user_version').get()?.user_version)>=16)throw Error('Review source history unavailable');const review=hasReview?db.prepare('SELECT * FROM professional_review_sources WHERE workspace_id=? AND review_task_id=?').get(w,item.id):null;return {...(review?{professionalReviewOf:{taskId:String(review.task_id),deliveryId:String(review.delivery_id),version:Number(review.version)}}:{}),contract:'aurora.task-detail/1',item,canAssociate:canAssociate(item),parent:item.caseId?parent(()=>p.getCase(item.caseId!)):{state:'none',item:null},project:item.projectId?parent(()=>{const project=p.getProject(item.projectId!);if(project.caseId!==item.caseId)p.fail('FORBIDDEN');return project;}):null,references:refs(item.id).map(source),followupOf:db.prepare('SELECT followup_of FROM task_origins WHERE workspace_id=? AND task_id=?').get(w,item.id)?.followup_of as string|null??null,externalHistory:hasCollaborationTrace(db,w,item.id)?'recorded':never(item)?'never':'unknown',externalConnection:Number(db.prepare('PRAGMA user_version').get()?.user_version)>=31&&db.prepare('SELECT 1 FROM market_receipts WHERE workspace_id=? AND task_id=? LIMIT 1').get(w,id)?'market_snapshot':'not_connected',
   executor:collaborationTableExists(db)?db.prepare(`SELECT COALESCE((SELECT json_extract(payload_json,'$.github.login') FROM collaboration_facts f
    WHERE f.workspace_id=c.workspace_id AND f.task_id=c.task_id AND f.handoff_id=c.adopted_handoff_id AND f.kind IN ('accepted','adopted') ORDER BY revision DESC LIMIT 1),h.recipient) recipient FROM collaboration_heads c JOIN handoffs h ON h.workspace_id=c.workspace_id AND h.id=c.adopted_handoff_id WHERE c.workspace_id=? AND c.task_id=?`).get(w,item.id)?.recipient as string??null:null};},
  update(input){
   const fields=['name','owner','summary','purpose','dueDate','priority'];keys(input,['workspaceId','operationId','id','expectedRevision','reason',...fields]);p.scope(input.workspaceId);
   const values:Record<string,unknown>={};for(const key of fields){if(!Object.hasOwn(input,key))continue;const v=(input as unknown as Record<string,unknown>)[key];values[key]=key==='owner'?p.owner(v):key==='dueDate'?p.date(v):key==='priority'?p.priority(v):p.text(v,key==='name'?200:20000,key!=='name');if(key==='name')values[key]=String(values[key]).trim();}
   const reason=input.reason===undefined?undefined:p.text(input.reason,5000).trim();
   return p.operation(input.operationId,{action:'task-update',input},()=>{const before=baseline(input),changes:RootEvent['changes']={},updates:Record<string,SQLInputValue>={};const columns:Record<string,string>={name:'name',owner:'owner_json',summary:'summary',purpose:'purpose',dueDate:'due_date',priority:'priority'};
    for(const [key,value] of Object.entries(values)){const old=(before as unknown as Record<string,unknown>)[key];if(p.canonical(value)===p.canonical(old))continue;changes[key]={before:old,after:value};updates[columns[key]!]=key==='owner'&&value!==null?JSON.stringify(value):value as SQLInputValue;}
    if(!Object.keys(updates).length)return before;qualifyCorrection(before,reason);const after=p.updateTask(before,updates);event(before,after,input.operationId,'updated',changes,reason);return after;});
  },
  associate(input){
   keys(input,['workspaceId','operationId','id','expectedRevision','caseId','expectedCaseRevision','strategyId','expectedStrategyRevision']);p.scope(input.workspaceId);p.uuid(input.caseId);
   if(!Number.isSafeInteger(input.expectedCaseRevision)||input.expectedCaseRevision<1)p.fail('INVALID_INPUT');
   return p.operation(input.operationId,{action:'task-associate',input},()=>{
    const before=baseline(input);
    if(!canAssociate(before))p.fail('INVALID_STATE');
    const c=p.getCase(input.caseId);if(c.revision!==input.expectedCaseRevision)p.fail('REVISION_CONFLICT');if(c.status==='closed'&&(input.strategyId!=null||input.expectedStrategyRevision!=null))p.fail('PARENT_CLOSED');
    const after=p.updateTask(before,{case_id:c.id});
    const selectedStrategy=c.status==='closed'?null:p.strategyCreated(after,input,input.operationId);event(before,after,input.operationId,'task_organized',{caseId:{before:null,after:c.id},...(selectedStrategy?{strategy:{before:null,after:{caseId:c.id,strategyId:selectedStrategy.id,version:selectedStrategy.revision}}}:{})},undefined,c.id);return after;
   });
  },
  organize(input){keys(input,['workspaceId','operationId','id','expectedRevision','projectId']);p.scope(input.workspaceId);if(input.projectId!==null)p.uuid(input.projectId);
   return p.operation(input.operationId,{action:'task-organize',input},()=>p.fail('PROJECT_RETIRED'));},
  terminate:input=>lifecycle(input,'terminate'),restore:input=>lifecycle(input,'restore'),
  history(workspace,id,cursor){p.scope(workspace);const item=p.getTask(p.uuid(id));if(cursor)p.uuid(cursor);
   const hasAcceptance=!!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='acceptance_events'").get();const hasDelivery=deliveryTableExists(db);
   const hasSelf=!!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='task_self_completions' AND type='table'").get();
   const rows=db.prepare(`SELECT *,NULL AS reason FROM root_events WHERE workspace_id=? AND task_id=? UNION ALL SELECT * FROM task_events WHERE workspace_id=? AND task_id=? UNION ALL SELECT * FROM brief_events WHERE workspace_id=? AND task_id=? ${collaborationTableExists(db)?'UNION ALL SELECT * FROM collaboration_events WHERE workspace_id=? AND task_id=?':''} ${hasDelivery?'UNION ALL SELECT * FROM delivery_events WHERE workspace_id=? AND task_id=?':''} ${hasAcceptance?'UNION ALL SELECT * FROM acceptance_events WHERE workspace_id=? AND task_id=?':''} ${hasSelf?'UNION ALL '+SELF_COMPLETION_EVENTS+' WHERE workspace_id=? AND task_id=?':''} ORDER BY revision DESC,id DESC`).all(w,item.id,w,item.id,w,item.id,...(collaborationTableExists(db)?[w,item.id]:[]),...(hasDelivery?[w,item.id]:[]),...(hasAcceptance?[w,item.id]:[]),...(hasSelf?[w,item.id]:[]));
   const start=cursor?rows.findIndex(r=>r.id===cursor)+1:0;if(cursor&&start===0)p.fail('NOT_FOUND');const selected=rows.slice(start,start+50);
   const events=selected.map<RootEvent>(r=>({id:String(r.id),workspaceId:w,kind:'task',subjectId:item.id,caseId:r.case_id as string|null,projectId:r.project_id as string|null,taskId:item.id,revision:Number(r.revision),action:r.action as RootEvent['action'],actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},operationId:String(r.operation_id),occurredAt:String(r.occurred_at),changes:JSON.parse(String(r.changes_json)),...(r.reason===null?{}:{reason:String(r.reason)})}));
   return {contract:'aurora.task-history/1',item,events,next:start+selected.length<rows.length?events.at(-1)!.id:null};
  },
 };
}
