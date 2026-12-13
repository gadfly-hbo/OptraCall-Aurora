import type {RootCommands} from './root-commands.ts';
import type {TaskRoot,LocalActor} from '../shared/root-contracts.ts';
import type {WorkspaceInfo} from '../shared/contracts.ts';
import type {MailDirectory,MailThread} from '../shared/mail-contracts.ts';
import type {DatabaseSync} from 'node:sqlite';

/** Read projection only: no new ledger, receipts, original bytes or external operations. */
export function readMailbox(c:Pick<RootCommands,'tasks'|'deliveries'|'collaboration'|'workspaceHub'>&{list(kind:'task',space:string):TaskRoot[];fail(code:'STORAGE_UNKNOWN'):never},workspace:WorkspaceInfo,actor:LocalActor,db:DatabaseSync):MailDirectory {
 const own=!db.isTransaction;if(own)db.exec('BEGIN');try{
 const hub=c.workspaceHub(workspace.id);
 const threads:MailThread[]=c.list('task',workspace.id).map(item=>{
  const items=hub.attention.filter(i=>i.taskId===item.id),attention:NonNullable<MailThread['attention']>={state:hub.incomplete.some(i=>i.scope!=='activity'&&(i.objectId===null||i.objectId===item.id))?'partial':'ready',allIds:items.map(i=>i.id),mineIds:items.filter(i=>i.mine).map(i=>i.id)};
  const task=c.tasks.detail(workspace.id,item.id);let deliveries:MailThread['deliveries'],acceptance:MailThread['acceptance'];try{const rows=c.deliveries.list(workspace.id,item.id).deliveries;deliveries={state:'ready',count:rows.length};acceptance=rows.some(d=>d.review===undefined)?{state:'unavailable',reviewed:null,gaps:null}:{state:'ready',reviewed:rows.filter(d=>d.review).length,gaps:rows.reduce((n,d)=>n+(d.review?.gapCount??0),0)};}catch{deliveries={state:'unavailable',count:null};acceptance={state:'unavailable',reviewed:null,gaps:null};}
  try {
   const v=c.collaboration.view(workspace.id,item.id);
   const current=v.handoffs.find(h=>h.id===v.currentHandoffId)??v.handoffs.find(h=>h.id===v.adoptedHandoffId)??v.handoffs.at(-1);
   return {task,deliveries,acceptance,attention,collaboration:v.priorHistoryUnknown?'unknown':'ready',recipient:task.executor??current?.recipient??null,blocked:items.some(i=>i.source.kind==='collaboration_fact'&&i.type==='blocked'&&v.facts.some(f=>f.id===i.source.id&&f.kind==='blocked')),
    waitingLocal:items.some(i=>i.source.kind==='collaboration_request')};
  }catch {
   return {task,deliveries,acceptance,attention,collaboration:'unavailable',recipient:null,blocked:false,waitingLocal:false};
  }
 });
 const value:MailDirectory={contract:'aurora.mail/1',workspace,actor,threads};if(own)db.exec('COMMIT');return value;
 }catch(error){if(own&&db.isTransaction)try{db.exec('ROLLBACK');}catch{try{db.close();}catch{/* Keep the original source failure. */}c.fail('STORAGE_UNKNOWN');}throw error;}
}
