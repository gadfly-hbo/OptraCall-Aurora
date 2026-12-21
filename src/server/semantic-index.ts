import {assertCurrent,collect,hash,hits,keyFor,Limit,maxBytes,project,recheck,type SemanticAccess} from './semantic-input.ts';
import type {SemanticDeclaration} from '../shared/semantic-contracts.ts';
import {ContentError} from './content-errors.ts';
import {randomUUID} from 'node:crypto';
import {lstatSync,writeFileSync,readFileSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import type {KnowledgeQuery} from '../shared/knowledge-contracts.ts';
import {knowledgeObject,parseKnowledgeQuery,knowledgeId,knowledgeInteger} from '../shared/knowledge-input.ts';
import type {SemanticResult,SemanticState} from '../shared/semantic-contracts.ts';
import {RootCommandError} from './root-commands.ts';
import {runSemanticWorker} from './semantic-worker.ts';

interface Options extends SemanticAccess {dir:string;python:string|undefined}
function cached(path:string,watermark:string){
 const stat=lstatSync(path,{throwIfNoEntry:false});
 if(!stat)return 'missing';
 if(!stat.isFile()||stat.nlink!==1||stat.size>16*1024*1024)throw Error('invalid index');
 const data=JSON.parse(readFileSync(path,'utf8'));
 if(typeof data.snapshot!=='string'||typeof data.builtAt!=='string'||new Date(data.builtAt).toISOString()!==data.builtAt||
    data.digest!==hash(JSON.stringify([data.watermark,data.builtAt,data.snapshot])))throw Error('damaged index');
 return data.watermark===watermark?{snapshot:data.snapshot,builtAt:data.builtAt as string}:'stale';
}
function commit(path:string,watermark:string,snapshot:string){
 if(Buffer.byteLength(snapshot)>maxBytes)throw new Limit();
 const builtAt=new Date().toISOString(),temp=path+'.'+randomUUID();
 try{writeFileSync(temp,JSON.stringify({watermark,builtAt,snapshot,digest:hash(JSON.stringify([watermark,builtAt,snapshot]))}),{flag:'wx',mode:0o600});
 renameSync(temp,path);}finally{rmSync(temp,{force:true});}
 return builtAt;
}
function parse(value:unknown,w:string){
 if(knowledgeObject(value)&&(value.action==='status'||value.action==='rebuild'&&value.target!==undefined)&&Object.keys(value).every(k=>['action','workspaceId','target'].includes(k))){
  let target:string|undefined;
  if(value.target!==undefined){
   const t=value.target;
   if(!knowledgeObject(t)||Object.keys(t).length!==3||!knowledgeId(t.id)||!knowledgeInteger(t.version,1)||typeof t.fingerprint!=='string'||!/^[a-f0-9]{64}$/u.test(t.fingerprint))throw new RootCommandError('INVALID_INPUT');
   target=keyFor(w,t.id,t.version,t.fingerprint);
  }
  if(value.workspaceId!==w)throw new RootCommandError('FORBIDDEN');
  return {target,query:parseKnowledgeQuery(),check:true,history:false,rebuild:value.action==='rebuild',pin:undefined};
 }
 if(!knowledgeObject(value)||Object.keys(value).some(k=>!['workspaceId','action','query','history','watermark'].includes(k))||
    (value.action!=='search'&&value.action!=='rebuild')||!knowledgeObject(value.query)||
    value.history!==undefined&&typeof value.history!=='boolean'||value.watermark!==undefined&&typeof value.watermark!=='string')throw new RootCommandError('INVALID_INPUT');
 if(value.workspaceId!==w)throw new RootCommandError('FORBIDDEN');
 let query:KnowledgeQuery;
 try{query=parseKnowledgeQuery(value.query);}catch{throw new RootCommandError('INVALID_INPUT');}
 if(!query.q||query.offset&&!value.watermark)throw new RootCommandError('INVALID_INPUT');
 return {target:undefined,query,check:false,history:value.history===true,rebuild:value.action==='rebuild',pin:value.watermark};
}
export function createSemanticIndex(options:Options){
 const {dir,python,...access}=options,{w,actor}=access;
 const path=join(dir,'semantic-'+hash(JSON.stringify([w,actor]))+'.json');
 let closing=false,active:AbortController|null=null,work:Promise<SemanticResult>|null=null,connected=false;
 const status=(state:SemanticState):SemanticResult=>({contract:'aurora.semantic/1',workspaceId:w,state,totalReadable:null,builtAt:null,builtBy:null,version:null,watermark:null,items:[],total:null,nextOffset:null});
 async function execute(input:ReturnType<typeof parse>,signal:AbortSignal):Promise<SemanticResult>{
  const {query,history,pin,rebuild}=input;
  const {target}=input;
  if(!python&&!target)return status('not_connected');
  try{
   assertCurrent(access,signal);
   const view=collect(access,query,history);
   if(target&&!view.entries.has(target)&&!view.retired.has(target))throw new RootCommandError('REVISION_CONFLICT');
   const missing=(state:SemanticDeclaration['state'],reason:string):SemanticDeclaration=>({state,reason,files:[],warnings:[]});
   const {watermark,declarations}=await project(view,access,signal);
   // Even an offline or uncached status can return source text after asynchronous reads.
   if(!recheck(view,access,query,history,signal))return status('stale');
   function describe(result:SemanticResult){
    if(!target)return result;
    const declaration=declarations.get(target)?.detail??(view.retired.has(target)?missing('retired','此知识已停用。'):missing('not_requested','本版没有直接接收可用的包声明。'));
    if(result.state==='ready'&&declaration.state==='pending')return {...result,declaration:{...declaration,state:'ready' as const,
     reason:declaration.omitted?.length?'已纳入可用对象，部分可选关系未纳入索引。':'本版声明已纳入当前本地索引。'}};
    return {...result,declaration};
   }
   if(!python)return describe(status('not_connected'));
   const cache=rebuild?null:cached(path,watermark);
   if(typeof cache==='string')return describe(status(cache));
   const cursor=hash(JSON.stringify([watermark,view.allowed,history,{...query,offset:0}]));
   if(pin!==undefined&&cursor!==pin)return status('stale');
   const response=await runSemanticWorker(python,JSON.stringify({rows:view.rows,allowed:view.allowed,q:query.q,snapshot:cache?.snapshot??null}),signal);
   if(!knowledgeObject(response))throw Error('invalid worker result');
   if(response.error==='limit')throw new Limit();
   if(response.version!=='0.7.0'||(rebuild?typeof response.snapshot!=='string':response.snapshot!==null))throw Error('wrong runtime');
   assertCurrent(access,signal);
   const fresh=collect(access,query,history);
   if(fresh.guard!==view.guard)return status('stale');
   // Without package declarations the synchronous guard covers the entire input.
   if(fresh.bindings.size){
    const rechecked=await project(fresh,access,signal);
    if(rechecked.watermark!==watermark||!recheck(fresh,access,query,history,signal))return status('stale');
   }
   const items=hits(response.matches,fresh),end=query.offset+query.limit;
   const builtAt=rebuild?commit(path,watermark,response.snapshot as string):cache!.builtAt;
   connected=true;
   const incomplete=[...declarations].some(([key,{detail}])=>(input.check||fresh.allowed.includes(key))&&(!!detail.omitted?.length||['blocked','failed','unsupported'].includes(detail.state)));
   const ready={...status('ready'),incomplete,builtAt,builtBy:actor,version:'0.7.0' as const};
   if(input.check)return describe(ready);
   return {...ready,totalReadable:fresh.totalReadable,watermark:cursor,total:items.length,items:items.slice(query.offset,end),nextOffset:end<items.length?end:null};
  }catch(error){
   if(signal.aborted)throw new ContentError('ABORTED');
   if(error instanceof RootCommandError&&(error.code==='FORBIDDEN'||error.code==='REVISION_CONFLICT'))throw error;
   connected=false;
   return status(error instanceof Limit?'limit':'failed');
  }
 }
 return {
  get connected(){return connected;},
  async run(value:unknown,abort?:AbortSignal){
   const input=parse(value,w);
   if(closing||abort?.aborted)throw new ContentError('ABORTED');
   if(active)return status('busy');
   const ctrl=new AbortController(),cancel=()=>ctrl.abort();
   active=ctrl;abort?.addEventListener('abort',cancel,{once:true});
   try{work=execute(input,ctrl.signal);return await work;}
   finally{active=null;work=null;abort?.removeEventListener('abort',cancel);}
  },
  async close(){closing=true;connected=false;active?.abort();await work?.catch(()=>{});}
 };
}
