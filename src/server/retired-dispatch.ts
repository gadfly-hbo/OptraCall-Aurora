import {createHash} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {MailRecords} from './agent-mail-store.ts';
import type {MailView} from '../shared/agent-mail.ts';
import type {RootCommands} from './root-commands.ts';
import {deviceFile} from './agent-mail-private.ts';
import {json} from './collaboration-http.ts';
import {pendingDeviceJob} from './device-eligibility.ts';

interface OldJob {
 task:string;done?:boolean;receipt?:boolean;waiting?:boolean;uncertain?:boolean;
 continued?:boolean;question?:string;stage?:boolean;out:{state:string;kind:string}[];
}

// Observe the old files in place. Never construct the former receiver, open
// its credential store, issue a cancellation or change a job on startup.
export function dispatchOccupancy(root:string,dir:string,w:string,actor:string){
 const scope=createHash('sha256').update(JSON.stringify([w,actor,dir])).digest('hex');
 return (task?:string)=>{
  try{
   if(pendingDeviceJob(root,dir,w,task))return true;
   for(const base of new Set([root,dir])){
    const devices=deviceFile<{current?:unknown;recovery?:unknown}>(base,'devices').get();
    if(devices!==undefined&&(!devices||typeof devices!=='object'||Array.isArray(devices)))return true;
    if(!task&&(devices?.current||devices?.recovery))return true;
    const native=deviceFile<{jobs:OldJob[]}>(base,'native-'+scope).get();
    if(native===undefined)continue;
    if(!Array.isArray(native.jobs))return true;
    for(const job of native.jobs){
     if(typeof job.task!=='string')return true;
     if(task&&job.task!==task)continue;
     if(job.done!==true||job.receipt||job.waiting||job.uncertain||
        (job.question||job.stage)&&!job.continued||
        job.out.some(o=>o.state!=='sent'&&!(o.kind==='order'&&o.state==='failed')))return true;
    }
   }
   return false;
  }catch{return true;} // A missing proof of release cannot clear a hold.
 };
}

// Old links may read local evidence. Never advertise an execution action,
// bind an account or dispatch a command from an old tab or restored draft.
export function retiredDispatch(records:MailRecords,management:RootCommands,w:string,executionHeld:(id:string)=>boolean){
 return (req:IncomingMessage,res:ServerResponse)=>{
  const path=req.url?.split('?')[0]??'';
  const mail=/^\/api\/(?:tasks\/([a-f0-9-]{36})\/)?agent-mail$/.exec(path);
  const market=/^\/api\/market(?:\/([a-f0-9-]{36}))?$/.exec(path);
  if(!mail&&!market&&!/^\/api\/(?:my-devices|agent-mail|market)(?:\/|$)/.test(path))return false;
  if(req.method==='GET'&&mail){
   const id=mail[1];
   if(id)management.collaboration.view(w,id);
   const view:MailView={...(id?{executionHeld:executionHeld(id)}:{}),contacts:records.contacts(),from:null,notice:'',threads:id?records.threads(id).map(t=>({
    key:t.key,mode:t.mode,handoffId:t.handoffId,contact:t.contact,code:t.code,sync:false,lastSync:t.lastSync,status:t.status,
    entries:t.entries.map(e=>({key:e.key,kind:e.kind,at:e.at,from:e.from,subject:e.subject,body:e.body,
     status:e.status,reason:e.reason,files:e.files,actions:[],
     ...(e.sourceId?{sourceId:e.sourceId,rfc:e.rfc,reply:e.reply,fingerprint:e.fingerprint,disposition:e.disposition}:{}),
     ...(e.deliveryId?{deliveryId:e.deliveryId,version:e.version!}:{})}))
   })):[]};
   json(res,200,view);
  }else if(req.method==='GET'&&market){
   json(res,200,market[1]?management.market.view(market[1]):{contract:'aurora.market-connection/1',route:null,state:'absent'});
  }else{
   req.resume();
   json(res,410,{contract:'aurora.error/1',error:{code:'NOT_FOUND',message:'原外发渠道已停用。请在原任务核对交接记录。'}});
  }
  return true;
 };
}
