import type {IncomingMessage,ServerResponse} from 'node:http';
import {body,json,RequestError} from './collaboration-http.ts';
import {RootCommandError,type RootCommands} from './root-commands.ts';
import type {AssistantView} from '../shared/assistant.ts';
import {exact} from './gsa-content.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import type {DraftStore} from './gsa-drafts.ts';

export async function draftHttp(request:IncomingMessage,response:ServerResponse,drafts:DraftStore,commands:RootCommands,w:string,
 view:((conversation:string)=>Promise<AssistantView>)|undefined){
 if(request.url!=='/api/gsa/drafts')return false;
 try{
  if(request.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
  const input=await body(request);
  const {action,draftId}=input;
  // The original owner ledger must observe the same visibility and unsent
  // input gates as the discussion, including before the first complete tree.
  if(uuid(draftId)&&(action==='read'||action==='revision'||action==='save'||action==='restore')){
   const before=drafts.read(draftId),item=drafts.bound(before.conversation);
   const boundary=item.history.findLast(h=>h.predecessor)?.revision;
   const version=action==='revision'?input.revision:before.revision;
   // Retargeted drafts retain their origin and the owner's initial consensus,
   // not the derived content of a different discussion.
   if(boundary&&typeof version==='number'&&version<=boundary&&item.history.some(h=>h.author==='agent'&&h.revision<boundary)&&
      (action==='read'&&exact(input,['action','draftId'])||action==='revision'&&exact(input,['action','draftId','revision']))){
    const selected=drafts.read(draftId,version);
    json(response,200,{...selected,content:drafts.read(draftId,1).content,restricted:true,
     ...(action==='read'?{draftId,history:item.history.map(({revision,predecessor})=>({revision,predecessor})),conflicts:[]}: {})});
    return true;
   }
   if(item.history.some(h=>h.author==='agent')){
    const checked=await view?.(before.conversation);
    const live=drafts.read(draftId);
    if(!checked?.planning||checked.planning.restricted||checked.stale||checked.draftRevision!==before.revision||
       live.revision!==before.revision||checked.planning.draftId!==draftId||
       (action==='restore'||action==='save')&&(checked.active||checked.thread.input.trim()||
        checked.turns.some(t=>t.state==='unknown')||commands.assistant.read(before.conversation).revision!==checked.thread.revision))
     throw new RootCommandError('REVISION_CONFLICT');
   }
  }
  if(action==='discard'&&uuid(draftId)){
   // Only the owner's generated discussion requires a second baseline.
   // Preserve replay through the operation ledger after an ACK was lost.
   let prior;
   try{prior=drafts.read(draftId)}catch(e){if(!(e instanceof RootCommandError&&e.code==='NOT_FOUND'))throw e;}
   if(prior&&drafts.bound(prior.conversation).history.some(h=>h.author==='agent')){
    const checked=await view?.(prior.conversation);
    if(!checked?.planning||checked.stale||checked.planning.restricted||checked.planning.draftId!==draftId||
       checked.active||checked.thread.input.trim()||checked.turns.some(t=>t.state==='unknown')||
       checked.thread.revision!==input.threadRevision||commands.assistant.read(prior.conversation).revision!==input.threadRevision||
       checked.draftRevision!==prior.revision)throw new RootCommandError('REVISION_CONFLICT');
   }
  }
  const result=drafts.command(input,target=>{
   const current=commands.get('case',w,target.caseId);
   if(current.revision!==target.version||current.status==='closed')throw new RootCommandError('REVISION_CONFLICT');
  });
  json(response,200,result);
 }catch(error){
  request.resume();
  const code=error instanceof RootCommandError||error instanceof RequestError?error.code:'STORAGE_UNKNOWN';
  json(response,error instanceof RequestError?error.status:code==='INVALID_INPUT'?400:code==='NOT_FOUND'?404:
   code==='STORAGE_UNKNOWN'?503:409,{error:code});
 }
 return true;
}
