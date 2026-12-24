import type {TaskDetail} from './task-contracts.ts';
import type {LocalActor} from './root-contracts.ts';
import type {WorkspaceInfo} from './contracts.ts';

export const mailFolders = ['inbox','drafts','sent','all','archive'] as const;
export type MailFolder = typeof mailFolders[number];
export interface MailThread {
 mail?:'held'|'failed'|'sent'|'unknown';
 daily?:import('./daily.ts').DailyFacts;
 attention?:{state:'ready'|'partial';allIds:string[];mineIds:string[];visibleMineIds?:string[]};
 task:TaskDetail;
 collaboration:'ready'|'unknown'|'unavailable';
 recipient:string|null;
 blocked:boolean;
 waitingLocal:boolean;
 acceptance?:{state:'ready';reviewed:number;gaps:number}|{state:'unavailable';reviewed:null;gaps:null};
 deliveries?:{state:'ready';count:number}|{state:'unavailable';count:null};
}
export interface MailDirectory {
 contract:'aurora.mail/1';workspace:WorkspaceInfo;actor:LocalActor;threads:MailThread[];
}
export interface MailQuery {folder:MailFolder;caseId:string;query:string;needs:boolean;delivered?:boolean}
export function inMailFolder(t:MailThread,folder:MailFolder):boolean {
 const s=t.task.item.status;
 return folder==='all'||folder==='drafts'&&['draft','ready'].includes(s)
  ||folder==='sent'&&['queued','running'].includes(s)||folder==='archive'&&['done','terminated'].includes(s)
  ||folder==='inbox'&&(['review','changes'].includes(s)||!['done','terminated'].includes(s)&&(t.blocked||t.waitingLocal));
}
export function needsMail(t:MailThread):boolean{return t.attention?(t.attention.visibleMineIds??t.attention.mineIds).length>0:inMailFolder(t,'inbox');}
/** One query for cards, counts and drill-down. Unknown collaboration remains explicit. */
export function queryMail(threads:MailThread[],q:MailQuery):{rows:MailThread[];complete:boolean} {
 const needle=q.query.trim().toLocaleLowerCase();
 const all=[...new Map(threads.map(t=>[t.task.item.id,t])).values()];
 const scope=all.filter(t=>(!q.caseId||(q.caseId==='none'?t.task.item.caseId===null:t.task.item.caseId===q.caseId))
  &&(!needle||[t.task.item.code,t.task.item.name,t.task.item.summary,t.task.item.owner?.name,t.recipient,t.task.parent.state==='ready'?t.task.parent.item.name:''].join(' ').toLocaleLowerCase().includes(needle)));
 const complete=(!q.delivered||!scope.some(t=>inMailFolder(t,q.folder)&&t.deliveries?.state!=='ready'))&&(q.folder!=='inbox'||!scope.some(t=>t.collaboration!=='ready'&&!['done','terminated'].includes(t.task.item.status)))&&(!q.needs||!scope.some(t=>t.attention?t.attention.state!=='ready':t.collaboration!=='ready'&&!['done','terminated'].includes(t.task.item.status)));
 return {rows:scope.filter(t=>inMailFolder(t,q.folder)&&(!q.delivered||!!t.deliveries?.count)&&(!q.needs||needsMail(t)))
  .sort((a,b)=>b.task.item.updatedAt.localeCompare(a.task.item.updatedAt)||a.task.item.id.localeCompare(b.task.item.id)),complete};
}
