import type {RootCommands} from './root-commands.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {WorkspaceInfo} from '../shared/contracts.ts';
import type {MailDirectory,MailThread} from '../shared/mail-contracts.ts';

/** Read projection only: no new ledger, receipts, original bytes or external operations. */
export function readMailbox(c:RootCommands,workspace:WorkspaceInfo,actor:LocalActor):MailDirectory {
 const threads:MailThread[]=c.list('task',workspace.id).map(item=>{
  const task=c.tasks.detail(workspace.id,item.id);let deliveries:MailThread['deliveries'],acceptance:MailThread['acceptance'];try{const rows=c.deliveries.list(workspace.id,item.id).deliveries;deliveries={state:'ready',count:rows.length};acceptance=rows.some(d=>d.review===undefined)?{state:'unavailable',reviewed:null,gaps:null}:{state:'ready',reviewed:rows.filter(d=>d.review).length,gaps:rows.reduce((n,d)=>n+(d.review?.gapCount??0),0)};}catch{deliveries={state:'unavailable',count:null};acceptance={state:'unavailable',reviewed:null,gaps:null};}
  try {
   const v=c.collaboration.view(workspace.id,item.id);
   const current=v.handoffs.find(h=>h.id===v.currentHandoffId)??v.handoffs.find(h=>h.id===v.adoptedHandoffId)??v.handoffs.at(-1);
   return {task,deliveries,acceptance,collaboration:v.priorHistoryUnknown?'unknown':'ready',recipient:current?.recipient??null,blocked:!!current?.state.blocked,
    waitingLocal:v.requests.some(r=>r.waitingFor==='local'&&(r.state==='prepared'||r.state==='sent'))};
  }catch {
   return {task,deliveries,acceptance,collaboration:'unavailable',recipient:null,blocked:false,waitingLocal:false};
  }
 });
 return {contract:'aurora.mail/1',workspace,actor,threads};
}
