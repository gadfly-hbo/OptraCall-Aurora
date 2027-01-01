import type {IncomingMessage,ServerResponse} from 'node:http';
import {body,json,RequestError} from './collaboration-http.ts';
import {RootCommandError,type RootCommands} from './root-commands.ts';
import type {DraftStore} from './gsa-drafts.ts';

export async function draftHttp(request:IncomingMessage,response:ServerResponse,drafts:DraftStore,commands:RootCommands,w:string){
 if(request.url!=='/api/gsa/drafts')return false;
 try{
  if(request.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
  const result=drafts.command(await body(request),target=>{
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
