import type {AttentionItem,AttentionType,WorkspaceHub} from '../shared/workspace-hub-contracts.ts';import type {MailDirectory} from '../shared/mail-contracts.ts';import type {WorkspacePersonal} from './workspace-personal.ts';import {emptyReminder} from './workspace-personal.ts';
export interface AttentionQuery {scope:'mine'|'all';type:'all'|AttentionType;view:'active'|'later'|'hidden';sort:'urgency'|'time';caseId?:string;taskId?:string;relatedTaskIds?:string[]}
export const defaultAttentionQuery:AttentionQuery={scope:'mine',type:'all',view:'active',sort:'urgency'};
export function reminderPreference(p:WorkspacePersonal|null,id:string){return p&&Object.hasOwn(p.notifications,id)?p.notifications[id]!:emptyReminder();}
export function reminderVisible(p:WorkspacePersonal|null,id:string,now:number){const meta=reminderPreference(p,id);return !meta.hidden&&(meta.snoozedUntil===null||Date.parse(meta.snoozedUntil)<=now);}
/** Used by drawer, bell, Case/Task panels, metrics and needs-me filters; read never resolves business. */
export function selectWorkspaceAttention(items:AttentionItem[],personal:WorkspacePersonal|null,q:AttentionQuery=defaultAttentionQuery,now=Date.now()):AttentionItem[]{return items.filter(i=>{
 if(q.scope==='mine'&&!i.mine||q.type!=='all'&&i.type!==q.type||q.taskId&&i.taskId!==q.taskId||q.caseId&&i.caseId!==q.caseId&&!(i.taskId&&q.relatedTaskIds?.includes(i.taskId)))return false;
 const pref=reminderPreference(personal,i.id),later=pref.snoozedUntil!==null&&Date.parse(pref.snoozedUntil)>now;
 return q.view==='hidden'?pref.hidden:q.view==='later'?!pref.hidden&&later:!pref.hidden&&!later;
 }).sort((a,b)=>(q.sort==='urgency'?Number(b.urgent)-Number(a.urgent):0)||b.recordedAt.localeCompare(a.recordedAt)||a.id.localeCompare(b.id));}
export function personalizeMailbox(box:MailDirectory,personal:WorkspacePersonal|null,now=Date.now()):MailDirectory {return {...box,threads:box.threads.map(t=>!t.attention?t:{...t,attention:{...t.attention,state:personal?t.attention.state:'partial',visibleMineIds:t.attention.mineIds.filter(id=>reminderVisible(personal,id,now))}})};}
export function attentionUnread(items:AttentionItem[],personal:WorkspacePersonal|null,now=Date.now(),scope:Pick<AttentionQuery,'caseId'|'taskId'|'relatedTaskIds'>={}):number{return selectWorkspaceAttention(items,personal,{...defaultAttentionQuery,...scope},now).filter(i=>!reminderPreference(personal,i.id).readAt).length;}
export function snoozeDeadline(period:'hour'|'tomorrow'|'week',now=new Date()):string {const next=new Date(now);if(period==='hour')next.setTime(next.getTime()+3600000);else if(period==='tomorrow'){next.setDate(next.getDate()+1);next.setHours(9,0,0,0);}else next.setDate(next.getDate()+7);return next.toISOString();}
/** Resolve related Tasks from this source snapshot on each read; an old open drawer cannot revive a removed Case reference. */
export function scopedWorkspaceAttention(hub:WorkspaceHub|null,personal:WorkspacePersonal|null,q:AttentionQuery=defaultAttentionQuery,now=Date.now()):{items:AttentionItem[];complete:boolean}{
 const link=q.caseId?hub?.caseLinks.find(c=>c.caseId===q.caseId):null,query=q.caseId?{...q,relatedTaskIds:link?.taskIds??[]}:q;
 let complete=!!hub&&hub.attentionComplete;
 if(hub&&(q.caseId||q.taskId)){const relevant=new Set(q.taskId?[q.taskId]:[q.caseId!,...hub.tasks.filter(t=>t.caseId===q.caseId).map(t=>t.id),...(link?.taskIds??[])]);complete=!(hub.incomplete.some(f=>!['activity','case-links'].includes(f.scope)&&(f.objectId===null||relevant.has(f.objectId))))&&(q.caseId?link?.complete===true:hub.tasks.some(t=>t.id===q.taskId));}
 return {items:selectWorkspaceAttention(hub?.attention??[],personal,query,now),complete};
}
