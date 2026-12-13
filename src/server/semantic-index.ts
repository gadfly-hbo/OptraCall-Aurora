import {ContentError} from './content-errors.ts';
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,writeFileSync,readFileSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import type {KnowledgeCommands,KnowledgeQuery} from '../shared/knowledge-contracts.ts';
import {knowledgeObject,parseKnowledgeQuery} from '../shared/knowledge-input.ts';
import type {SemanticBasis,SemanticHit,SemanticRef,SemanticResult,SemanticState} from '../shared/semantic-contracts.ts';
import {semanticBases} from '../shared/semantic-contracts.ts';
import {RootCommandError} from './root-commands.ts';
import {runSemanticWorker} from './semantic-worker.ts';

interface Options {dir:string;w:string;actor:string;knowledge:KnowledgeCommands;python:string|undefined}
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const keyFor=(w:string,id:string,n:number,fp:string)=>hash(JSON.stringify([w,id,n,fp]));
const maxBytes=8*1024*1024;
class Limit extends Error{}
function words(s:string){return s.split(/[、，,;；\n]/u).map(x=>x.trim()).filter(Boolean);}
function collect({w,actor,knowledge:k}:Options,q:KnowledgeQuery,history:boolean){
 const entries=new Map<string,Omit<SemanticHit,'basis'|'from'|'term'>>();
 const rows=[];
 let offset:number|null=0,bytes=0,totalReadable=0;
 while(offset!==null){
  const page=k.search(w,{archive:'all',offset,limit:100});
  totalReadable=page.totalReadable;
  if(page.matchedVersions>512)throw new Limit();
  for(const item of page.items){
   if(item.management.retired)continue;
   const {id,version:n,fingerprint}=item,key=keyFor(w,id,n,fingerprint);
   const detail=k.version(w,id,n),v=detail.version,s=v.snapshot;
   if(v.fingerprint!==fingerprint)throw Error('version changed');
   const fields={concepts:words(s.semantics.concepts),aliases:words(s.semantics.aliases),entities:words(s.semantics.entities),
    tags:s.tags,name:[s.name],scope:[s.scope],conditions:[s.conditions],summary:[s.summary]};
   const sources=(s.sources??[]).flatMap(({reference:r})=>r.kind==='knowledge'&&r.workspaceId===w?[keyFor(w,r.id,r.version,r.fingerprint)]:[]);
   const row={key,fields,sources,archived:item.management.archived};
   bytes+=Buffer.byteLength(JSON.stringify(row));if(bytes>maxBytes)throw new Limit();
   rows.push(row);
   const start=Array.from(s.body.slice(0,362));
   entries.set(key,{id,currentVersion:detail.item.currentVersion,owner:s.owner,category:s.category,summary:s.summary,archived:item.management.archived,version:n,fingerprint,name:s.name,source:s.source,scope:s.scope,conditions:s.conditions,recordedAt:v.recordedAt,
    validFrom:s.validFrom,validUntil:s.validUntil,excerpt:start.slice(0,180).join(''),truncated:start.length>180});
  }
  offset=page.nextOffset;
 }
 // Ask the same directory to scope and order results before any term or path is matched.
 const allowed:string[]=[];
 offset=0;
 while(offset!==null){
  const filter:KnowledgeQuery={...q,q:'',body:false,offset,limit:100};
  const page=history?k.search(w,filter):k.directory(w,filter);
  for(const item of page.items){
   const key=keyFor(w,item.id,'version' in item?item.version:item.currentVersion,item.fingerprint);
   if(entries.has(key))allowed.push(key);
  }
  offset=page.nextOffset;
 }
 const watermark=hash(JSON.stringify(['sem-1',w,actor,rows]));
 return {rows,entries,allowed,watermark,totalReadable};
}
function original(item:SemanticRef):SemanticRef{
 return {id:item.id,version:item.version,fingerprint:item.fingerprint,name:item.name};
}
function hits(raw:unknown,view:ReturnType<typeof collect>):SemanticHit[]{
 if(!Array.isArray(raw)||raw.length>view.allowed.length)throw Error('invalid result');
 const visible=new Set(view.allowed),seen=new Set<string>();
 return raw.map(row=>{
  if(!knowledgeObject(row)||typeof row.key!=='string'||!visible.has(row.key)||seen.has(row.key)||
   typeof row.basis!=='string'||!Object.hasOwn(semanticBases,row.basis))throw Error('unverified hit');
  seen.add(row.key);
  const item=view.entries.get(row.key)!;
  if(row.basis==='source'){
   if(typeof row.from!=='string'||!visible.has(row.from)||!view.rows.some(s=>s.key===row.from&&s.sources.includes(row.key as string)))throw Error('unverified edge');
   return {...item,basis:'source',term:'',from:original(view.entries.get(row.from)!)};
  }
  const field=row.basis as Exclude<SemanticBasis,'source'>;
  if(typeof row.term!=='string'||!view.rows.find(r=>r.key===row.key)?.fields[field].includes(row.term))throw Error('unverified term');
  return {...item,basis:field,term:row.term,from:null};
 });
}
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
 if(knowledgeObject(value)&&value.action==='status'&&Object.keys(value).length===2&&Object.hasOwn(value,'workspaceId')){
  if(value.workspaceId!==w)throw new RootCommandError('FORBIDDEN');
  return {query:parseKnowledgeQuery(),check:true,history:false,rebuild:false,pin:undefined};
 }
 if(!knowledgeObject(value)||Object.keys(value).some(k=>!['workspaceId','action','query','history','watermark'].includes(k))||
    (value.action!=='search'&&value.action!=='rebuild')||!knowledgeObject(value.query)||
    value.history!==undefined&&typeof value.history!=='boolean'||value.watermark!==undefined&&typeof value.watermark!=='string')throw new RootCommandError('INVALID_INPUT');
 if(value.workspaceId!==w)throw new RootCommandError('FORBIDDEN');
 let query:KnowledgeQuery;
 try{query=parseKnowledgeQuery(value.query);}catch{throw new RootCommandError('INVALID_INPUT');}
 if(!query.q||query.offset&&!value.watermark)throw new RootCommandError('INVALID_INPUT');
 return {query,check:false,history:value.history===true,rebuild:value.action==='rebuild',pin:value.watermark};
}
export function createSemanticIndex(options:Options){
 const {dir,w,actor,python}=options,path=join(dir,'semantic-'+hash(JSON.stringify([w,actor]))+'.json');
 let closing=false,active:AbortController|null=null,work:Promise<SemanticResult>|null=null,connected=false;
 const status=(state:SemanticState):SemanticResult=>({contract:'aurora.semantic/1',workspaceId:w,state,totalReadable:null,builtAt:null,builtBy:null,version:null,watermark:null,items:[],total:null,nextOffset:null});
 async function execute(input:ReturnType<typeof parse>,signal:AbortSignal):Promise<SemanticResult>{
  const {query,history,pin,rebuild}=input;
  if(!python)return status('not_connected');
  try{
   const view=collect(options,query,history);
   const cache=rebuild?null:cached(path,view.watermark);
   if(typeof cache==='string')return status(cache);
   const cursor=hash(JSON.stringify([view.watermark,view.allowed,history,{...query,offset:0}]));
   if(pin!==undefined&&cursor!==pin)return status('stale');
   const response=await runSemanticWorker(python,JSON.stringify({rows:view.rows,allowed:view.allowed,q:query.q,snapshot:cache?.snapshot??null}),signal);
   if(!knowledgeObject(response))throw Error('invalid worker result');
   if(response.error==='limit')throw new Limit();
   if(response.version!=='0.7.0'||(rebuild?typeof response.snapshot!=='string':response.snapshot!==null))throw Error('wrong runtime');
   const fresh=collect(options,query,history);
   if(fresh.watermark!==view.watermark||JSON.stringify(fresh.allowed)!==JSON.stringify(view.allowed))return status('stale');
   const items=hits(response.matches,fresh),end=query.offset+query.limit;
   if(signal.aborted)throw new ContentError('ABORTED');
   const builtAt=rebuild?commit(path,view.watermark,response.snapshot as string):cache!.builtAt;
   connected=true;
   const ready={...status('ready'),builtAt,builtBy:actor,version:'0.7.0' as const};
   if(input.check)return ready;
   return {...ready,totalReadable:fresh.totalReadable,watermark:cursor,total:items.length,items:items.slice(query.offset,end),nextOffset:end<items.length?end:null};
  }catch(error){
   if(signal.aborted)throw new ContentError('ABORTED');
   if(error instanceof RootCommandError&&error.code==='FORBIDDEN')throw error;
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
  async close(){closing=true;active?.abort();await work?.catch(()=>{});}
 };
}
