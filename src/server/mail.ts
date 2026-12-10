import type {RootCommands} from './root-commands.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {WorkspaceInfo} from '../shared/contracts.ts';
import type {MailDirectory,MailThread} from '../shared/mail-contracts.ts';

/** Read projection only: no new ledger, receipts, original bytes or external operations. */
export function readMailbox(c:RootCommands,workspace:WorkspaceInfo,actor:LocalActor):MailDirectory {
 const threads:MailThread[]=c.list('task',workspace.id).map(item=>{
  const task=c.tasks.detail(workspace.id,item.id);let deliveries:MailThread['deliveries'];try{deliveries={state:'ready',count:c.deliveries.list(workspace.id,item.id).deliveries.length};}catch{deliveries={state:'unavailable',count:null};}
  try {
   const v=c.collaboration.view(workspace.id,item.id);
   const current=v.handoffs.find(h=>h.id===v.currentHandoffId)??v.handoffs.find(h=>h.id===v.adoptedHandoffId)??v.handoffs.at(-1);
   return {task,deliveries,collaboration:v.priorHistoryUnknown?'unknown':'ready',recipient:current?.recipient??null,blocked:!!current?.state.blocked,
    waitingLocal:v.requests.some(r=>r.waitingFor==='local'&&(r.state==='prepared'||r.state==='sent'))};
  }catch {
   return {task,deliveries,collaboration:'unavailable',recipient:null,blocked:false,waitingLocal:false};
  }
 });
 return {contract:'aurora.mail/1',workspace,actor,threads};
}
