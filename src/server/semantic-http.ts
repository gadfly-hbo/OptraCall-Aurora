import type {IncomingMessage,ServerResponse} from 'node:http';
import {body,json,RequestError} from './collaboration-http.ts';
import {ContentError} from './content-errors.ts';
import {RootCommandError} from './root-commands.ts';
import type {createSemanticIndex} from './semantic-index.ts';

export async function handleSemanticRequest(r:IncomingMessage,res:ServerResponse,index:ReturnType<typeof createSemanticIndex>){
 if(r.url?.split('?')[0]!=='/api/knowledge/semantic')return false;
 const controller=new AbortController(),abort=()=>controller.abort(),close=()=>{if(!res.writableFinished)abort();};
 r.once('aborted',abort);res.once('close',close);
 try{
  if(r.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
  if(r.url.includes('?'))throw new RequestError(400,'INVALID_INPUT');
  const result=await index.run(await body(r),controller.signal);
  if(!res.destroyed)json(res,200,result);
 }catch(error){
  const code=error instanceof RequestError||error instanceof ContentError||error instanceof RootCommandError?error.code:'INTERNAL_ERROR';
  const status=error instanceof RequestError?error.status:code==='FORBIDDEN'?403:code==='REVISION_CONFLICT'?409:code==='INVALID_INPUT'?400:503;
  if(!res.destroyed&&!res.headersSent)json(res,status,{contract:'aurora.error/1',error:{code,message:'Semantic lookup unavailable.'}});
  r.resume();
 }finally{r.off('aborted',abort);res.off('close',close);}
 return true;
}
