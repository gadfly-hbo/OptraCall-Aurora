import type {WorkspaceHub} from '../shared/workspace-hub-contracts.ts';
import {managementValidation as v} from './management-api.ts';import {taskRoot} from './task-validation.ts';import {parseMaterialReference} from '../shared/material-input.ts';
const actor=(x:unknown)=>v.record(x)&&x.kind==='local'&&v.str(x.id)&&!!x.id&&v.owner(x);
const text=(x:unknown):x is string=>v.str(x)&&x.length>0;
function objectPath(kind:string,id:string,path:unknown):boolean {if(!v.str(path)||path.length>2500)return false;const [base,query]=path.split('?'),q=new URLSearchParams(query);return kind==='knowledge'?base==='/knowledge'&&q.get('asset')===id&&/^[1-9][0-9]*$/u.test(q.get('version')??''):kind==='goal'?base==='/goals'&&q.get('goal')===id:base===`/${kind==='case'?'cases':kind==='task'?'tasks':'projects'}/${id}`;}
export function workspaceHub(value:unknown,w:string,actorId:string):value is WorkspaceHub {
 if(!v.record(value)||value.contract!=='aurora.workspace-hub/1'||value.workspaceId!==w||!actor(value.actor)||!v.record(value.actor)||value.actor.id!==actorId||!v.instant(value.readAt)||!Array.isArray(value.cases)||!Array.isArray(value.tasks)||!Array.isArray(value.attention)||!Array.isArray(value.activity)||value.activity.length>5||!Array.isArray(value.incomplete)||typeof value.attentionComplete!=='boolean'||!v.record(value.remote)||value.remote.state!=='not_connected'||value.remote.lastRefresh!==null||!v.record(value.metrics))return false;
 const cases=value.cases,tasks=value.tasks,items=value.attention,incomplete=value.incomplete,m=value.metrics;
 if(!cases.every(c=>v.root(c)&&c.kind==='case'&&c.workspaceId===w)||!tasks.every(t=>taskRoot(t)&&t.workspaceId===w)||new Set(cases.map(c=>c.id)).size!==cases.length||new Set(tasks.map(t=>t.id)).size!==tasks.length)return false;
 if(!incomplete.every(i=>v.record(i)&&text(i.scope)&&(i.objectId===null||v.id(i.objectId)))||value.attentionComplete===incomplete.some(i=>i.scope!=='activity')||new Set(items.map(i=>v.record(i)?i.id:'')).size!==items.length)return false;
 if(!items.every(i=>{
  if(!v.record(i)||!text(i.id)||i.id.length>=1000||!['review','clarification','blocked','knowledge','sync','remote'].includes(String(i.type))||!['task','case','knowledge','goal'].includes(String(i.objectKind))||!v.id(i.objectId)||!text(i.title)||!v.str(i.reason)||!text(i.nextStep)||!v.str(i.objectName)||!objectPath(String(i.objectKind),i.objectId,i.path)||!(i.taskId===null||v.id(i.taskId))||!(i.caseId===null||v.id(i.caseId))||typeof i.mine!=='boolean'||typeof i.urgent!=='boolean'||!v.instant(i.recordedAt)||!(i.factAt===null||v.instant(i.factAt))||!actor(i.actor)||!v.record(i.source)||!text(i.source.kind)||!text(i.source.id))return false;
  if(i.objectKind==='task'){const task=tasks.find(t=>t.id===i.objectId);if(!task||i.taskId!==task.id||i.caseId!==task.caseId||i.mine!==(task.owner?task.owner.kind==='local'&&task.owner.id===actorId:task.creator.id===actorId))return false;}
  else if(i.taskId!==null||i.objectKind==='case'&&(i.caseId!==i.objectId||!cases.some(c=>c.id===i.objectId))||['knowledge','goal'].includes(String(i.objectKind))&&i.caseId!==null)return false;
  const s=i.source;if(s.version!==undefined&&(!v.integer(s.version)||s.version<1)||s.currentVersion!==undefined&&s.currentVersion!==null&&(!v.integer(s.currentVersion)||s.currentVersion<1)||s.deliveryId!==undefined&&!v.id(s.deliveryId))return false;
  if(s.kind==='delivery'&&(!v.id(s.id)||s.deliveryId!==s.id||s.version===undefined))return false;
  if(s.reference!==undefined)try{if(parseMaterialReference(s.reference).workspaceId!==w)return false;}catch{return false;}
  return true;
 }))return false;
 return value.activity.every(i=>v.record(i)&&text(i.id)&&text(i.action)&&['task','case','project','knowledge','goal'].includes(String(i.objectKind))&&v.id(i.objectId)&&v.str(i.title)&&objectPath(String(i.objectKind),i.objectId,i.path)&&actor(i.actor)&&v.instant(i.recordedAt)&&i.source==='local_business_record')
  &&m.unfinishedCases===cases.filter(c=>c.status!=='closed').length&&m.toSendTasks===tasks.filter(t=>t.status==='ready').length&&m.externalTasks===tasks.filter(t=>['queued','running'].includes(t.status)).length&&m.needsMine===(value.attentionComplete?items.filter(i=>i.mine).length:null)&&m.unitNeeds==='reminders'&&m.personalPreferences==='not_applied';
}
