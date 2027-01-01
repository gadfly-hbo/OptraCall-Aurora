import type {IncomingMessage,ServerResponse} from 'node:http';
import {body,json,RequestError} from './collaboration-http.ts';
import {RootCommandError,type RootCommands} from './root-commands.ts';
import type {AssistantView} from '../shared/assistant.ts';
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
  // input gates as the discussion when working on an assistant-authored tree.
  if(uuid(draftId)&&(action==='read'||action==='revision'||action==='save'||action==='restore')){
   const before=drafts.read(draftId),item=drafts.bound(before.conversation);
   if(item.history.some(h=>h.pending||h.author==='agent'&&h.changed.some(k=>k.includes('.')))){
    const checked=await view?.(before.conversation);
    const live=drafts.read(draftId);
    if(!checked?.planning||checked.planning.restricted||checked.stale||checked.draftRevision!==before.revision||
       live.revision!==before.revision||checked.planning.draftId!==draftId||
       (action==='restore'||action==='save')&&(checked.active||checked.thread.input.trim()||
        checked.turns.at(-1)?.state!=='done'||commands.assistant.read(before.conversation).revision!==checked.thread.revision))
     throw new RootCommandError('REVISION_CONFLICT');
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
