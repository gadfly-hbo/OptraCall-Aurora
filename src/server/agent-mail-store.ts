import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {sameMailRecipient,type MailContact,type MailThread,type MailEntry} from '../shared/agent-mail.ts';
import {contact,requireMail,same} from './agent-mail-message.ts';
import {uuid} from './market-protocol.ts';
import {runTransaction} from './reliable-operations.ts';

export type Entry=MailEntry&{rfc?:string;sourceId?:string;fingerprint?:string;registered?:string;replyFor?:string;requestId?:string;gap?:string;recorded?:boolean;disposition?:string};
export type Thread=Omit<MailThread,'entries'>&{task:string;sender:string;version:number;generation:string;entries:Entry[];failure?:string};
export function mailRecords(db:DatabaseSync,w:string,actor:string){
 function all<T>(kind:string,task?:string){
  const where='SELECT payload FROM agent_mail_records WHERE workspace_id=? AND actor=? AND kind=?';
  const rows=task?db.prepare(where+' AND task_id=?').all(w,actor,kind,task):db.prepare(where).all(w,actor,kind);
  return rows.map(r=>JSON.parse(String(r.payload)) as T);
 }
 function write(kind:string,item:Thread|MailContact,task:string|null){
  db.prepare(`INSERT INTO agent_mail_records VALUES(?,?,?,?,?,?) ON CONFLICT(workspace_id,actor,kind,id) DO UPDATE SET payload=excluded.payload`)
   .run(w,actor,kind,item.key,task,JSON.stringify(item));
 }
 const contacts=()=>all<MailContact>('contact');
 const threads=(task?:string)=>all<Thread>('thread',task);
 function save(v:MailContact,reserved:string[]){
  const fields=contact(v);
  requireMail(!reserved.some(x=>same(x,fields.email)),'此地址保留给配对设备。');
  runTransaction(db,()=>{
   const list=contacts(),prev=list.find(c=>c.key===v.key);
   requireMail(prev?uuid(v.key)&&prev.rev===v.rev:v.key===''&&v.rev===0,'联系人已变化，请重新打开。');
   requireMail(!list.some(c=>c.key!==v.key&&same(c.email,fields.email)),'该邮箱已添加，请选择或恢复原联系人。');
   if(fields.preferred)for(const c of list)if(c.key!==v.key&&c.preferred)write('contact',{...c,preferred:false,rev:c.rev+1},null);
   write('contact',{...fields,key:prev?.key??randomUUID(),rev:v.rev+1},null);
   if(prev&&(!fields.enabled||!sameMailRecipient(prev,{...v,...fields}))){
    for(const x of threads())if(x.contact.key===v.key&&x.sync)write('thread',{...x,sync:false},x.task);
   }
  },()=>{throw Error('STORAGE_UNKNOWN');});
 }
 return {contacts,save,threads,put:(t:Thread)=>write('thread',t,t.task)};
}
export type MailRecords=ReturnType<typeof mailRecords>;

// A crash can leave an address without a recorded dispatch. The original
// thread must first be reconciled before any other channel can take over.
export function guardMailDispatch(db:DatabaseSync,w:string,task:string,authorized?:string){
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='agent_mail_records'").get())return;
 const rows=db.prepare("SELECT payload FROM agent_mail_records WHERE workspace_id=? AND task_id=? AND kind='thread'").all(w,task);
 for(const {payload} of rows){
  const t=JSON.parse(String(payload)) as Thread;
  if(t.mode==='direct'&&t.entries[0]?.key!==authorized&&!t.entries[0]?.recorded)
   throw new Error('MAIL_IN_FLIGHT');
 }
}
