import {randomUUID} from 'node:crypto';
import type {DatabaseSync,SQLInputValue,SQLOutputValue} from 'node:sqlite';
import type {TaskRoot,CaseRoot,LocalActor} from '../shared/root-contracts.ts';
import type {SelfCompletionCommands,SelfCompletionRecord,SelfCompletionView} from '../shared/self-completion-contracts.ts';
import type {RootStoredResult,RootErrorCode} from './root-commands.ts';
import {hasCollaborationTrace} from './collaboration-commands.ts';
interface Port {
 workspaceId:string;actor:LocalActor;scope(w:unknown):void;uuid(v:unknown):string;text(v:unknown,max?:number,empty?:boolean):string;
 fail(c:RootErrorCode,current?:TaskRoot):never;getTask(id:string):TaskRoot;getCase(id:string):CaseRoot;tasks():TaskRoot[];
 updateTask(before:TaskRoot,fields:Record<string,SQLInputValue>):TaskRoot;
 operation<T extends RootStoredResult>(id:string,input:object,f:()=>T):T;
}
export function createSelfCompletionCommands(db:DatabaseSync,p:Port):SelfCompletionCommands {
 const w=p.workspaceId;
 function history(id:string):SelfCompletionRecord[]{return db.prepare('SELECT * FROM task_self_completions WHERE workspace_id=? AND task_id=? ORDER BY task_revision DESC').all(w,id).map((r:Record<string,SQLOutputValue>)=>({
  id:String(r.id),workspaceId:w,taskId:id,caseId:r.case_id as string|null,projectId:r.project_id as string|null,taskRevision:Number(r.task_revision),action:r.action as 'complete'|'correct',originalStatus:r.original_status as 'draft'|'ready',note:r.note as string|null,reason:r.reason as string|null,correctsId:r.corrects_id as string|null,actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},recordedAt:String(r.recorded_at),operationId:String(r.operation_id),
 }));}
 function qualification(t:TaskRoot):SelfCompletionView['qualification'] {
  if(!db.prepare('SELECT 1 FROM task_origins WHERE workspace_id=? AND task_id=?').get(w,t.id))return 'history_unknown';
  if(hasCollaborationTrace(db,w,t.id)||db.prepare('SELECT 1 FROM handoffs WHERE workspace_id=? AND task_id=?').get(w,t.id))return 'external_trace';
  if(t.caseId){try{if(p.getCase(t.caseId).status==='closed')return 'parent_closed';}catch{return 'parent_unavailable';}}
  return 'known_local';
 }
 function snapshot<T>(read:()=>T):T {const own=!db.isTransaction;if(own)db.exec('BEGIN');try{const value=read();if(own)db.exec('COMMIT');return value;}catch(e){if(own&&db.isTransaction){try{db.exec('ROLLBACK');}catch{try{db.close();}catch{}p.fail('STORAGE_UNKNOWN');}}throw e;}}
 function readable(space:string,id:string){p.scope(space);return p.getTask(p.uuid(id));}
 return {
  view(space,id){return snapshot(()=>{const item=readable(space,id),rows=history(item.id),current=rows[0]?.action==='complete'?rows[0]:null,q=qualification(item),known=q==='known_local'||q==='parent_closed';return {
   contract:'aurora.self-completion/1',item,current,history:rows,qualification:q,canComplete:known&&['draft','ready'].includes(item.status)&&current===null,canCorrect:q==='known_local'&&item.status==='done'&&current!==null,
  };});},
  write(input){
   const common=['workspaceId','operationId','taskId','expectedRevision','action'];
   if(!input||typeof input!=='object'||Array.isArray(input)||!['complete','correct'].includes(input.action)||Object.keys(input).some(k=>![...common,...(input.action==='complete'?['note']:['completionId','reason'])].includes(k)))p.fail('INVALID_INPUT');
   p.scope(input.workspaceId);p.uuid(input.taskId);p.uuid(input.operationId);
   if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1)p.fail('INVALID_INPUT');
   const note=input.action==='complete'?p.text(input.note,20000).trim():null,reason=input.action==='correct'?p.text(input.reason,5000).trim():null;
   if(input.action==='correct')p.uuid(input.completionId);
   return p.operation(input.operationId,{action:'task-self-completion',input},()=>{
    const before=p.getTask(input.taskId);if(before.revision!==input.expectedRevision)p.fail('REVISION_CONFLICT',before);
    const q=qualification(before);if(!['known_local','parent_closed'].includes(q))p.fail('INVALID_STATE',before);
    const rows=history(before.id),old=rows[0]?.action==='complete'?rows[0]:null;
    if(input.action==='complete'&&(!['draft','ready'].includes(before.status)||old))p.fail('INVALID_STATE',before);
    if(input.action==='correct'){
     if(before.status!=='done'||!old||old.id!==input.completionId)p.fail('INVALID_STATE',before);
     if(q==='parent_closed')p.fail('PARENT_CLOSED',before);
    }
    const originalStatus=input.action==='complete'?before.status as 'draft'|'ready':old!.originalStatus;
    const after=p.updateTask(before,{status:input.action==='complete'?'done':originalStatus}),id=randomUUID();
    const changes={status:{before:before.status,after:after.status},selfCompletion:{before:old?{recordId:old.id}:null,after:{recordId:id,action:input.action,correctsId:input.action==='correct'?old!.id:null}}};
    db.prepare('INSERT INTO task_self_completions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,w,after.id,before.caseId,before.projectId,after.revision,input.action,originalStatus,note,reason,input.action==='correct'?old!.id:null,p.actor.id,p.actor.name,after.updatedAt,input.operationId,JSON.stringify(changes));
    return {contract:'aurora.self-completion-mutation/1',workspaceId:w,operationId:input.operationId,item:after,record:history(after.id)[0]!};
   });
  },
  caseFacts(space,id){return snapshot(()=>{p.scope(space);p.getCase(p.uuid(id));return {contract:'aurora.case-self-completions/1',workspaceId:w,caseId:id,items:p.tasks().filter(t=>t.caseId===id).flatMap(task=>{const rows=history(task.id);return rows.filter(r=>r.action==='complete').map(record=>({task,record,correction:rows.find(r=>r.correctsId===record.id)??null}));})};});},
 };
}
