import {createHash} from 'node:crypto';
import type {KnowledgeCommands,KnowledgeQuery} from '../shared/knowledge-contracts.ts';
import {knowledgeObject} from '../shared/knowledge-input.ts';
import {semanticBases,type SemanticBasis,type SemanticHit,type SemanticRef} from '../shared/semantic-contracts.ts';
import {RootCommandError} from './root-commands.ts';
import type {KnowledgeReceptionCommands} from './knowledge-reception.ts';
import {projectDeclarations,type DeclarationEntry,type DeclarationGraph} from './knowledge-declarations.ts';

export interface SemanticAccess {
 w:string;
 actor:string;
 knowledge:Pick<KnowledgeCommands,'search'|'directory'|'version'>&{sources:Pick<KnowledgeCommands['sources'],'verify'>};
 receptions?:Pick<KnowledgeReceptionCommands,'declaredSource'|'readDeclarations'>;
 current?:()=>boolean;
}
export function assertCurrent(access:SemanticAccess,signal:AbortSignal){
 signal.throwIfAborted();
 if(access.current&&!access.current())throw new RootCommandError('FORBIDDEN');
}
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const keyFor=(w:string,id:string,n:number,fp:string)=>hash(JSON.stringify([w,id,n,fp]));
const maxBytes=8*1024*1024;
class Limit extends Error{}
function words(s:string){return s.split(/[、，,;；\n]/u).map(x=>x.trim()).filter(Boolean);}
function collect({w,actor,knowledge:k,receptions}:SemanticAccess,q:KnowledgeQuery,history:boolean){
 const entries=new Map<string,Omit<SemanticHit,'basis'|'from'|'term'>>();
 const rows=[],revisions:number[]=[];
 const bindings=new Map<string,NonNullable<ReturnType<KnowledgeReceptionCommands['declaredSource']>>>();
 const retired=new Set<string>();
 let offset:number|null=0,bytes=0,totalReadable=0;
 while(offset!==null){
  const page=k.search(w,{archive:'all',offset,limit:100});
  totalReadable=page.totalReadable;
  if(page.matchedVersions>512)throw new Limit();
  if(page.workspaceId!==w)throw new RootCommandError('FORBIDDEN');
  for(const item of page.items){
   const {id,version:n,fingerprint}=item,key=keyFor(w,id,n,fingerprint);
   if(item.management.retired){retired.add(key);continue;}
   const detail=k.version(w,id,n),v=detail.version,s=v.snapshot;
   if(detail.item.workspaceId!==w||detail.item.id!==id||detail.item.currentVersion<n||
      v.workspaceId!==w||v.id!==id||v.version!==n||v.fingerprint!==fingerprint)throw new RootCommandError('REVISION_CONFLICT');
   revisions.push(detail.item.revision);
   if(receptions&&s.sources?.some(x=>x.reference.kind==='package')){
    const b=receptions.declaredSource(v);
    if(b)bindings.set(key,b);
   }
   const fields={declarations:[] as string[],concepts:words(s.semantics.concepts),aliases:words(s.semantics.aliases),entities:words(s.semantics.entities),
    tags:s.tags,name:[s.name],scope:[s.scope],conditions:[s.conditions],summary:[s.summary]};
   const sources=(s.sources??[]).flatMap(({reference:r})=>r.kind==='knowledge'&&r.workspaceId===w?[keyFor(w,r.id,r.version,r.fingerprint)]:[]);
   const row={key,fields,sources,graph:null as DeclarationGraph|null,archived:item.management.archived};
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
  if(page.workspaceId!==w)throw new RootCommandError('FORBIDDEN');
  for(const item of page.items){
   const key=keyFor(w,item.id,'version' in item?item.version:item.currentVersion,item.fingerprint);
   if(entries.has(key))allowed.push(key);
  }
  offset=page.nextOffset;
 }
 const watermark=hash(JSON.stringify(['sem-1',w,actor,rows]));
 // Keep the local revision guard out of the persistent index format.
 const guard=hash(JSON.stringify([watermark,revisions,allowed,totalReadable,[...retired],[...bindings].map(([key,b])=>[key,b.fingerprint])]));
 return {rows,entries,allowed,watermark,totalReadable,bindings,retired,guard};
}
type View=ReturnType<typeof collect>;
function recheck(view:View,access:SemanticAccess,q:KnowledgeQuery,history:boolean,signal:AbortSignal){
 assertCurrent(access,signal);
 return collect(access,q,history).guard===view.guard;
}
async function project(view:View,options:SemanticAccess,signal:AbortSignal){
 const declarations=new Map<string,DeclarationEntry>();
 let bytes=0;
 for(const [key,binding] of view.bindings){
  assertCurrent(options,signal);
  const detail=await options.receptions!.readDeclarations(binding,signal);
  assertCurrent(options,signal);
  bytes+=Buffer.byteLength(JSON.stringify(detail));
  if(bytes>maxBytes)throw new Limit();
  declarations.set(key,{binding,detail});
 }
 for(const {binding,detail} of declarations.values()){
  if(detail.files.length)options.knowledge.sources.verify(options.w,binding.source);
 }
 const graphs=projectDeclarations(declarations);
 for(const row of view.rows){
  const graph=graphs.get(row.key);
  if(!graph)continue;
  const d=declarations.get(row.key)!.detail;
  row.graph=graph;
  row.fields.declarations=d.files.flatMap(f=>(f.objects??[]).flatMap(o=>[o.name,...o.aliases??[],o.definition,o.business_meaning].filter((x):x is string=>!!x)));
 }
 if(Buffer.byteLength(JSON.stringify(view.rows))>maxBytes)throw new Limit();
 const watermark=hash(JSON.stringify(['kc5-1',view.watermark,view.rows,[...declarations].map(([k,v])=>[k,v.detail.state])]));
 // Preserve legacy watermarks. Only pass edges with two readable endpoints to Python.
 for(const row of view.rows)row.sources=row.sources.filter(key=>view.entries.has(key));
 return {watermark,declarations};
}
function original(item:SemanticRef):SemanticRef{
 return {id:item.id,version:item.version,fingerprint:item.fingerprint,name:item.name};
}
function hits(raw:unknown,view:View):SemanticHit[]{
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
export {hash,keyFor,maxBytes,Limit,collect,project,recheck,hits};
