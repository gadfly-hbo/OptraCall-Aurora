import type {IncomingMessage,ServerResponse} from 'node:http';
import type {RootCommands} from './root-commands.ts';
import {RootCommandError} from './root-commands.ts';
import {ContentError} from './content-errors.ts';
import {parseStrictJson} from './json-input.ts';
import {parseKnowledgeSourceRef,KnowledgeInputError} from '../shared/knowledge-input.ts';
import type {KnowledgeSourceQuery} from '../shared/knowledge-source-contracts.ts';

export async function handleKnowledgeSourceRequest(r:IncomingMessage,res:ServerResponse,c:Pick<RootCommands['knowledge']['sources'],'read'|'directory'>,w:string):Promise<boolean>{
 const path=r.url?.split('?')[0];if(path!=='/api/knowledge/sources'&&path!=='/api/knowledge/source')return false;
 const controller=new AbortController(),abort=()=>controller.abort(),close=()=>{if(!res.writableFinished)abort();};r.once('aborted',abort);res.once('close',close);
 const json=(status:number,value:unknown)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
 try{
  if(r.method!=='GET'){json(405,{contract:'aurora.error/1',error:{code:'METHOD_NOT_ALLOWED',message:'Knowledge sources are read-only.'}});return true;}
  const params=new URLSearchParams(r.url?.split('?')[1]);if(new Set(params.keys()).size!==params.size)throw new KnowledgeInputError();
  if(path==='/api/knowledge/source'){
   if(params.size!==1||!params.has('ref')||params.get('ref')!.length>4096)throw new KnowledgeInputError();
   let ref;try{ref=parseKnowledgeSourceRef(parseStrictJson(Buffer.from(params.get('ref')!,'utf8')));}catch{throw new KnowledgeInputError();}
   json(200,await c.read(w,ref,controller.signal));
  }else{
   if([...params.keys()].some(k=>!['kind','q','offset','limit'].includes(k)))throw new KnowledgeInputError();
   const q:Partial<KnowledgeSourceQuery>={};if(params.has('kind'))q.kind=params.get('kind')! as KnowledgeSourceQuery['kind'];if(params.has('q'))q.q=params.get('q')!;
   for(const key of ['offset','limit'] as const)if(params.has(key)){if(!/^(0|[1-9][0-9]*)$/u.test(params.get(key)!))throw new KnowledgeInputError();q[key]=Number(params.get(key));}
   json(200,c.directory(w,q));
  }
 }catch(e){
  const code=e instanceof KnowledgeInputError?'INVALID_INPUT':e instanceof RootCommandError||e instanceof ContentError?e.code:'INTERNAL_ERROR';
  const status=({INVALID_INPUT:400,FORBIDDEN:403,NOT_FOUND:404,CONTENT_MISSING:404,STORAGE_UNKNOWN:503,ABORTED:408,INVALID_STATE:409,REVISION_CONFLICT:409} as Record<string,number>)[code]??500;
  if(!res.headersSent&&!res.destroyed)json(status,{contract:'aurora.error/1',error:{code,message:'The exact knowledge source could not be read.'}});r.resume();
 }finally{r.off('aborted',abort);res.off('close',close);}
 return true;
}
