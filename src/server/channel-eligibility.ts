import type {DatabaseSync} from 'node:sqlite';
import type {Thread} from './agent-mail-store.ts';

// Query persisted eligibility at the point of use, regardless of channel availability.
export function channelEligibility(db:DatabaseSync,w:string){
 function market(id:string,h:string){
  return Number(db.prepare('PRAGMA user_version').get()?.user_version)>=31&&!!db.prepare("SELECT 1 FROM market_intents WHERE workspace_id=? AND task_id=? AND (handoff_id=? OR state IN ('pending','unknown'))").get(w,id,h);
 }
 function assignedByMail(id:string,h:string){
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='agent_mail_records'").get())return false;
  return !!db.prepare("SELECT 1 FROM agent_mail_records WHERE workspace_id=? AND task_id=? AND ((kind='thread' AND json_extract(payload,'$.handoffId')=?) OR (kind='seal' AND json_extract(payload,'$.mailAuthorization.handoff')=?))").get(w,id,h,h);
 }
 return {market,assignedByMail,guardDispatch:(task:string,authorized?:string)=>guardMailDispatch(db,w,task,authorized)};
}

// A crash can leave an address without a recorded dispatch. The original
// thread must first be reconciled before any other channel can take over.
function guardMailDispatch(db:DatabaseSync,w:string,task:string,authorized?:string){
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='agent_mail_records'").get())return;
 const rows=db.prepare("SELECT payload FROM agent_mail_records WHERE workspace_id=? AND task_id=? AND kind='thread'").all(w,task);
 for(const {payload} of rows){
  const t=JSON.parse(String(payload)) as Thread;
  if(t.mode==='direct'&&t.entries[0]?.key!==authorized&&!t.entries[0]?.recorded)
   throw new Error('MAIL_IN_FLIGHT');
 }
}
