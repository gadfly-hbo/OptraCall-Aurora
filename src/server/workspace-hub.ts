import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor,CaseRoot,TaskRoot} from '../shared/root-contracts.ts';import type {WorkspaceHub,AttentionItem} from '../shared/workspace-hub-contracts.ts';
import type {CollaborationCommands} from '../shared/collaboration-contracts.ts';import type {DeliveryCommands} from '../shared/delivery-contracts.ts';import type {AcceptanceCommands} from '../shared/acceptance-contracts.ts';
import {workspaceMaterialChanges} from './workspace-material-changes.ts';import {readWorkspaceActivity} from './workspace-activity.ts';
import {readPolicy} from './assistant-policy.ts';
import {memoryChanges} from './memory-impact.ts';
import {projectProvision} from './cloud/provision-projection.ts';
interface Port {cases():CaseRoot[];tasks():TaskRoot[];collaboration:CollaborationCommands;deliveries:DeliveryCommands;acceptance:AcceptanceCommands;fail(code:'STORAGE_UNKNOWN'):never}
/** One synchronous SQLite read snapshot; only metadata is projected, never incoming body reception. */
export function readWorkspaceHub(db:DatabaseSync,w:string,actor:LocalActor,p:Port):WorkspaceHub {
 const own=!db.isTransaction;if(own)db.exec('BEGIN');try{
  const cases=p.cases(),tasks=p.tasks(),attention:AttentionItem[]=[],incomplete:WorkspaceHub['incomplete']=[],readAt=new Date().toISOString();
  const failed=(scope:string,objectId:string|null)=>{if(!incomplete.some(r=>r.scope===scope&&r.objectId===objectId))incomplete.push({scope,objectId});};
  // Project into the existing personal attention stream. Its stable id
  // retains read/later/hidden preferences. No polling, mail or new task.
  const changes=new Map<string,ReturnType<typeof memoryChanges>[number]>();
  const next=new Date(readAt);next.setDate(next.getDate()+1);
  const tomorrow=next.toLocaleDateString('sv-SE');
  const imminent=(t:TaskRoot)=>t.priority==='high'&&!!t.dueDate&&t.dueDate<=tomorrow&&t.status!=='done'&&t.status!=='terminated';
  if(tasks.some(imminent))try{
   const policy=readPolicy(db,w,actor.id);
   if(policy.tips)for(const c of memoryChanges(db,w,actor.id,policy,[]))if(c.state!=='replaced')changes.set(c.id,c);
  }catch{failed('material-changes',null);}
  for(const task of tasks){
   const mine=task.owner?task.owner.kind==='local'&&task.owner.id===actor.id:task.creator.id===actor.id,urgent=task.priority==='high',base={objectKind:'task' as const,objectId:task.id,objectName:task.name,taskId:task.id,caseId:task.caseId,mine,urgent};
   const change=changes.get(task.id);
   if(mine&&change&&imminent(task)){
    const key='memory-change:'+change.stamp;
    attention.push({...base,id:key,type:'knowledge',title:'在办任务的依据已变化',
     reason:change.state==='replacementDraft'?'替代稿尚未正式采用':'受影响部分缺少有效依据',
     nextStep:'继续办理时以有效依据为准',path:'/tasks/'+task.id,recordedAt:change.at,
     factAt:null,actor,source:{kind:'memory_change',id:key}});
   }
   try{
    const v=p.collaboration.view(w,task.id);if(v.priorHistoryUnknown)failed('collaboration-history',task.id);
    const current=v.handoffs.find(h=>h.id===v.currentHandoffId),adopted=v.handoffs.find(h=>h.id===v.adoptedHandoffId),last=v.handoffs.findLast(h=>h.state.external!=='prepared'),relevant=[...new Map([current,adopted,...(!current&&!adopted&&last?[last]:[])].filter(h=>h!==undefined).map(h=>[h!.id,h!])).values()];
    // A stop can return a Task to ready with a real unanswered question (ML01).
    // Only a replacement assignment or explicit adoption retires the old scope.
    const applicable=new Set(relevant.filter(h=>h.state.external!=='superseded').map(h=>h.id));
    for(const proposal of v.handoffs){
     if(proposal.kind==='update'&&proposal.predecessorId===current?.id&&
        ['sent','received'].includes(proposal.state.external))applicable.add(proposal.id);
    }
    for(const request of v.requests)if(request.kind==='clarification'&&applicable.has(request.handoffId)&&request.waitingFor==='local'&&['prepared','sent'].includes(request.state))attention.push({...base,id:'request:'+request.id,type:'clarification',title:'有待本地答复的澄清',reason:request.message,nextStep:'阅读原交接并答复',path:`/tasks/${task.id}?tab=dispatch&request=${request.id}`,recordedAt:request.updatedAt,factAt:null,actor:request.actor,source:{kind:'collaboration_request',id:request.id}});
    for(const handoff of relevant){
     const terminal=['declined','expired','stopped','withdrawn','superseded'].includes(handoff.state.external),blocked=!terminal&&handoff.state.blocked,failure=['declined','expired'].includes(handoff.state.external);
     if(!blocked&&!failure)continue;
     const origin=new Set([handoff.id]);
     if(blocked)for(const f of v.facts.slice().reverse())if(origin.has(f.handoffId)&&f.github?.inheritedFrom)origin.add(f.github.inheritedFrom);
     const fact=v.facts.findLast(f=>origin.has(f.handoffId)&&f.applied&&(blocked?f.kind==='blocked':['declined','expired'].includes(f.kind)));if(!fact){failed('collaboration-fact',task.id);continue;}
     attention.push({...base,id:'collaboration:'+fact.id,type:'blocked',title:blocked?'协作存在已登记阻塞':'协作承接未完成',reason:fact.evidence||'已登记的人工协作事实；不推定外部当前在线状态。',nextStep:'核对原协作事实与下一步',path:`/tasks/${task.id}?tab=dispatch&fact=${fact.id}`,recordedAt:fact.recordedAt,factAt:fact.occurredAt,actor:fact.actor,source:{kind:'collaboration_fact',id:fact.id}});
    }
   }catch{failed('collaboration',task.id);}
   try{
    for(const d of p.deliveries.list(w,task.id).deliveries){
     if(d.review===undefined){failed('acceptance',task.id);continue;}
     if(!d.review&&!d.supersededBy)attention.push({...base,id:`review:${d.id}:${d.version}`,type:'review',title:'已接收交付待验收',reason:d.title,nextStep:'阅读准确原件并记录验收',path:`/tasks/${task.id}?tab=delivery&delivery=${d.id}&version=${d.version}`,recordedAt:d.recordedAt,factAt:d.source.occurredAt,actor:d.actor,source:{kind:'delivery',id:d.id,deliveryId:d.id,version:d.version}});
     else if(d.review&&d.review.decision!=='accepted'&&!d.supersededBy){const a=p.acceptance.view(w,task.id,d.id,d.version);for(const gap of a.gaps)if(gap.reviewId===a.current?.id&&!a.communications.some(x=>x.gapId===gap.id&&x.kind==='sent')&&!a.responses.some(x=>x.gapId===gap.id))attention.push({...base,id:'gap:'+gap.id,type:'clarification',title:'原要求内补充尚未登记传达',reason:gap.note,nextStep:'核对原缺口并登记实际传达',path:`/tasks/${task.id}?tab=delivery&delivery=${d.id}&version=${d.version}`,recordedAt:gap.recordedAt,factAt:null,actor:gap.actor,source:{kind:'delivery_gap',id:gap.id,deliveryId:d.id,version:d.version}});}
    }
   }catch{failed('deliveries',task.id);}
  }
  const caseLinks:WorkspaceHub['caseLinks']=cases.map(c=>({caseId:c.id,taskIds:[],complete:true})),links=new Map(caseLinks.map(c=>[c.caseId,c])),taskIds=new Set(tasks.map(t=>t.id));
  try{for(const row of db.prepare("SELECT r.case_id,r.task_id FROM case_task_reference_events r WHERE r.workspace_id=? AND r.action='add' AND NOT EXISTS(SELECT 1 FROM case_task_reference_events x WHERE x.workspace_id=r.workspace_id AND x.case_id=r.case_id AND x.task_id=r.task_id AND x.case_revision>r.case_revision) ORDER BY r.case_id,r.task_id").all(w)){const link=links.get(String(row.case_id));if(!link)continue;const taskId=String(row.task_id);link.taskIds.push(taskId);if(!taskIds.has(taskId)){link.complete=false;failed('case-links',link.caseId);}}}catch{caseLinks.forEach(c=>{c.complete=false;});failed('case-links',null);}
  try{attention.push(...workspaceMaterialChanges(db,w,actor,cases,tasks,(scope,id)=>failed(scope,id)));}catch{failed('material-changes',null);}
  let activity:WorkspaceHub['activity']=[];try{activity=readWorkspaceActivity(db,w);}catch{failed('activity',null);}
  try{
   const {reminders,events}=projectProvision(db,w,actor);
   attention.push(...reminders);
   if(events.length)activity=[...activity,...events].sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt)||a.id.localeCompare(b.id)).slice(0,5);
  }catch{failed('provision',null);failed('activity',null);}
  attention.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.recordedAt.localeCompare(a.recordedAt)||a.id.localeCompare(b.id));
  const attentionComplete=!incomplete.some(i=>!['activity','case-links'].includes(i.scope));
  const value:WorkspaceHub={contract:'aurora.workspace-hub/1',workspaceId:w,actor,readAt,cases,tasks,caseLinks,attention,attentionComplete,activity,incomplete,remote:{state:'not_connected',lastRefresh:null},metrics:{unfinishedCases:cases.filter(c=>c.status!=='closed').length,toSendTasks:tasks.filter(t=>t.status==='ready').length,externalTasks:tasks.filter(t=>['queued','running'].includes(t.status)).length,needsMine:attentionComplete?attention.filter(i=>i.mine).length:null,unitNeeds:'reminders',personalPreferences:'not_applied'}};
  if(own)db.exec('COMMIT');return value;
 }catch(error){if(own&&db.isTransaction)try{db.exec('ROLLBACK');}catch{try{db.close();}catch{/* Preserve the original unknown storage outcome. */}p.fail('STORAGE_UNKNOWN');}throw error;}
}
