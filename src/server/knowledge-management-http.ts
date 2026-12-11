import type {IncomingMessage,ServerResponse} from 'node:http';import type {RootCommands} from './root-commands.ts';import {RootCommandError} from './root-commands.ts';
import type {KnowledgeManagementInput} from '../shared/knowledge-management-contracts.ts';
import {body,json,RequestError} from './collaboration-http.ts';
export async function handleKnowledgeManagementRequest(r:IncomingMessage,res:ServerResponse,c:RootCommands,w:string):Promise<boolean>{
 const path=r.url?.split('?')[0]??'',m=/^\/api\/knowledge\/([0-9a-f-]{36})\/(management(?:\/events)?|manage|references\/([1-9][0-9]*))$/u.exec(path);if(!m)return false;
 const controller=new AbortController(),abort=()=>controller.abort(),close=()=>{if(!res.writableFinished)abort();};r.once('aborted',abort);res.once('close',close);
 try{
  const id=m[1]!,action=m[2]!,query=new URLSearchParams(r.url?.split('?')[1]);if(new Set(query.keys()).size!==query.size)throw new RequestError(400,'INVALID_INPUT');
  const integer=(key:string,zero=false)=>{const value=query.get(key);if(value===null)return undefined;if(!(zero?/^(0|[1-9][0-9]*)$/u:/^[1-9][0-9]*$/u).test(value))throw new RequestError(400,'INVALID_INPUT');return Number(value);};
  if(r.method==='GET'&&action==='management'){if(query.size)throw new RequestError(400,'INVALID_INPUT');json(res,200,c.knowledge.management.view(w,id));}
  else if(r.method==='GET'&&action==='management/events'){if([...query.keys()].some(k=>k!=='before'))throw new RequestError(400,'INVALID_INPUT');json(res,200,c.knowledge.management.history(w,id,integer('before')));}
  else if(r.method==='GET'&&action.startsWith('references/')){if([...query.keys()].some(k=>k!=='offset'))throw new RequestError(400,'INVALID_INPUT');json(res,200,c.knowledge.management.references(w,id,Number(m[3]),integer('offset',true)));}
  else if(r.method==='POST'&&action==='manage'){if(query.size)throw new RequestError(400,'INVALID_INPUT');const input=await body(r);if('id'in input)throw new RequestError(400,'INVALID_INPUT');json(res,200,c.knowledge.management.write({...input,id} as unknown as KnowledgeManagementInput,controller.signal));}
  else throw new RequestError(405,'METHOD_NOT_ALLOWED');
 }catch(e){const code=e instanceof RootCommandError||e instanceof RequestError?e.code:'INTERNAL_ERROR',status=e instanceof RequestError?e.status:e instanceof RootCommandError?({INVALID_INPUT:400,FORBIDDEN:403,NOT_FOUND:404,STORAGE_UNKNOWN:503} as Record<string,number>)[e.code]??409:500;if(!res.headersSent&&!res.destroyed)json(res,status,{contract:'aurora.error/1',error:{code,message:'Knowledge management request could not be completed.'}});r.resume();}
 finally{r.off('aborted',abort);res.off('close',close);}return true;
}
