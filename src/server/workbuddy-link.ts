import {publicVersion,type Peer} from '../shared/runtime-version.ts';
import {download} from './workbuddy-personal-board.ts';
import {linkedAssist} from './workbuddy-run.ts';
import {execFile} from 'node:child_process';
import {linkActions,roundActions,mailActions} from '../shared/personal-link.ts';
import {dirname,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {linkCall,localFile} from './link-channel.ts';
import {cardEpoch} from './workbuddy-install.ts';

const capabilities=[...linkActions,...roundActions,...mailActions,'outbox','planning','submitLocal','methodUse','viewStatus','runtimeVersion'];
type Saved={install:string;key:string;linked:boolean;token:string;task?:string;pending?:Record<string,{id:string;operation:string}>};
type Input=Record<string,unknown>;

// Only the Apps view gets the connection selector. Never serialize the credential into MCP.
export function buddyLink(base:string,install:string,version?:string){
 const client=randomUUID(),assist=linkedAssist(base);
 const dir=join(dirname(base),'.aurora-link');
 const file=localFile<Saved>(base,'personal-link.json');
 function state(){
  const x=file.read();
  if(x&&x.install===install){
   if(typeof x.key!=='string'||typeof x.linked!=='boolean'||!x.token)throw Error('STALE_VIEW');
   return x;
  }
 }
 function panel(conversation='',live=()=>true){
  const card=cardEpoch(base),session=randomUUID();
  let learn=false;
  let runtimeEpoch:string|undefined;
  let unavailable:Peer={state:'unknown'};
  async function peer():Promise<Peer|undefined>{
   check();
   const saved=state();
   if(!saved?.linked)return;
   if(!runtimeEpoch)return unavailable;
   const out:Input=await linkCall(dir,{op:'runtimeVersion',epoch:runtimeEpoch,install,client,session,
    capabilities,key:saved.key,protocol:1}).catch(()=>({error:'OFFLINE'}));
   check();
   if(out.error)return linkError(out.error);
   const label=publicVersion(out.version);
   return label?{state:'active',version:label}:{state:'unknown'};
  }
  function linkError(error:unknown):Peer{
   return {state:error==='REVOKED'?'revoked':error==='PAUSED'?'paused':error==='OFFLINE'?'offline':'unknown'};
  }
  let token=state()?.token;
  function checkMode(){
   if(token!==state()?.token)throw Error('STALE_VIEW');
  }
  function check(){
   checkMode();
   if(!live()||card!==cardEpoch(base))throw Error('STALE_VIEW');
  }
  async function link(input:Input){
   check();
   const {part,stamp,...action}=JSON.parse(String(input.body)) as Input;
   if(action.op==='outbox'&&action.step==='freeze')action.stamp=stamp;
   if(part!==undefined&&(!['read','list','methods','usage','overview','caseIndex','planStatus','replyDraft','collectMail','original'].includes(String(action.op))||
    typeof part!=='number'||!Number.isSafeInteger(part)||part<1||typeof stamp!=='string'))throw Error('INVALID_INPUT');
   const op=action.op;
   // Only share a service label on an already negotiated card, never on pairing.
   const share=op==='open'&&runtimeEpoch!==undefined&&action.epoch===runtimeEpoch;
   if(op==='runtimeVersion'||'runtimeBuild' in action)throw Error('FORBIDDEN');
   if(op==='open'||op==='request'||op==='personal'||op==='switch'){
    runtimeEpoch=undefined;unavailable={state:'unknown'};
   }
   if(op==='provided')throw Error('FORBIDDEN');
   let x=state();
   if(op==='request'||op==='personal'||op==='switch'){
    if(op==='request'){
     if(x){
      const existing=await linkCall(dir,{op:'open',install,client,session,capabilities,key:x.key,protocol:1}).catch(()=>({error:'OFFLINE'}));
      check();
      if(existing.error!=='REVOKED')return {...existing,linked:x.linked,paired:true,task:x.task,pending:x.pending};
     }
     x={install,key:randomUUID(),linked:true,token:randomUUID()};
    }
    if(!x)throw Error('STALE_VIEW');
    token=randomUUID();
    x={...x,linked:op!=='personal',token};
    file.save(x);
    if(op!=='request')return {linked:x.linked};
   }
   if(!x?.linked){
    const invitation=x?{}:await linkCall(dir,{op:'invitation',install,protocol:1}).catch(()=>({}));
    check();return {linked:false,paired:!!x,...invitation};
   }
   const remote=(a:Input)=>linkCall(dir,{...a,...(share&&a.op==='open'?{runtimeBuild:version}:{}),install,client,session,capabilities,key:x!.key,protocol:1});
   if(op==='downloadLocal'){
    const f=await remote({...action,op:'original'});
    check();
    if(typeof f.name!=='string'||typeof f.data!=='string')throw Error('MATERIAL_UNAVAILABLE');
    return download(base,{name:f.name,bytes:f.data});
   }
   if(op==='downloadReply'){
    const draft=await remote({...action,op:'replyDraft'});
    check();
    const f=draft.file as {name:string;data:string}|undefined;
    if(!f)throw Error('MATERIAL_UNAVAILABLE');
    return download(base,{name:f.name,bytes:f.data});
   }
   const write=op==='submitLocal'||op==='reply'||op==='append'||op==='attach'||op==='take'||op==='submit';
   if(write){
    if(typeof action.id!=='string'||typeof action.operation!=='string'||!/^[-0-9a-f]{36}$/.test(action.id)||!/^[-0-9a-f]{36}$/.test(action.operation))throw Error('INVALID_INPUT');
    if(x.pending?.[action.id])throw Error('PENDING_REVIEW');
    x.pending={...x.pending,[action.id]:{id:action.id,operation:action.operation}};
    x.task=action.id;
    file.save(x);
   }
   let result;
   if(['authorizeMail','collectMail','stopMail','prepareRun','peekRun','claimRun'].includes(String(op))){
    // A background card can miss the 90s view refresh during a 10min run.
    // Renew only the read session, never the run, grant, or a business write.
    const read=async()=>{
     const query={op:'read',id:action.id,epoch:action.epoch};
     const task=await remote(query);
     if(task.error!=='STALE'||typeof query.epoch!=='string')return task;
     check();
     const active=await remote({op:'open'});
     check();
     if(active.error||active.epoch!==query.epoch)return task;
     return remote(query);
    };
    result=await assist.panel(action,conversation,read,{
     check,open:url=>new Promise<void>((ok,fail)=>execFile('/usr/bin/open',[url],err=>err?fail(Error('UNAVAILABLE')):ok()))
    },learn?remote:undefined,session);
   }else try{result=await remote(action)}
   catch{
    check();
    if(op==='open')unavailable={state:'offline'};
    return {error:write?'UNKNOWN':'OFFLINE',linked:true};
   }
   check();
   if(op==='open'||op==='request'){
    unavailable=linkError(result.error);
    if(typeof result.epoch==='string'&&Array.isArray(result.capabilities)&&result.capabilities.includes('runtimeVersion'))runtimeEpoch=result.epoch;
    learn=Array.isArray(result.capabilities)&&result.capabilities.includes('methodUse');
    const {task,pending}=state()!;
    return {...result,linked:true,task,pending};
   }
   const latest=state()!;
   if((write&&result.error&&result.error!=='STORAGE_UNKNOWN'||op==='result'&&['committed','rejected'].includes(String(result.state)))&&latest.pending?.[String(action.id)]?.operation===action.operation&&latest.pending){
    delete latest.pending[String(action.id)];file.save(latest);
   }
   if(op==='read'&&!result.error&&latest.task!==result.id){
    latest.task=String(result.id);file.save(latest);
   }
   // Re-read each large frame under the same authority. No cached body can outlive revocation.
   if(!result.error&&['read','list','methods','usage','overview','caseIndex','planStatus','replyDraft','collectMail','original'].includes(String(op))){
    const body=JSON.stringify(result);
    if(part!==undefined||body.length>12000){
     const digest=createHash('sha256').update(body).digest('hex');
     if(part!==undefined&&stamp!==digest)return {error:'STALE'};
     const offset=Number(part??0)*12000;
     return {piece:body.slice(offset,offset+12000),stamp:digest,more:body.length>offset+12000};
    }
   }
   return result;
  }
  return {check,checkMode,link,peer};
 }
 return {panel,model:assist.model,linked:()=>state()?.linked===true};
}
