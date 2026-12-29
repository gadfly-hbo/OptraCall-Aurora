import {createHash} from 'node:crypto';
import {runSemanticWorker} from './semantic-worker.ts';
import type {MemoryRef} from './business-memory.ts';

type Candidate=MemoryRef&{terms:string[];sources?:string[]};
type Link={id:string;from:string};
export const discoveryLimit=64;
export function discoverMemory(rows:Candidate[],query:string,current:()=>boolean,signal=new AbortController().signal){
 return project(rows,query,current,process.env.AURORA_SEMANTICA_PYTHON,signal,true);
}
// Coverage is relative to this call's authorized input, never the whole library.
type Result={complete:boolean;state:'ready'|'not_connected'|'unavailable'|'stale';matches:MemoryRef[];related:MemoryRef[]};

// Non-authoritative, bounded ephemeral projection. Never put personal rows in
// the formal knowledge cache or send full reports to the worker.
export async function rankMemory(candidates:Candidate[],q:string,current:(r:MemoryRef)=>boolean,
 python=process.env.AURORA_SEMANTICA_PYTHON,signal=new AbortController().signal):Promise<Result>{
 const {links,...ranked}=await project(candidates,q,current,python,signal,false);
 return ranked;
}

async function project(candidates:Candidate[],q:string,current:(r:MemoryRef)=>boolean,
 python:string|undefined,signal:AbortSignal,discover:boolean):Promise<Result&{links:Link[]}>{
 const unavailable=(state:Result['state'])=>({state,complete:false,matches:[],related:[],links:[]});
 signal.throwIfAborted();
 if(!python||!candidates.length)return unavailable('not_connected');
 const input=candidates.slice(0,discover?discoveryLimit:32);
 const valid=()=>discover?current(input[0]!):input.every(current);
 if(!valid())return unavailable('stale');
 const maxFields=discover?9:7;
 let complete=input.length===candidates.length&&input.every(x=>x.terms.length<=maxFields&&x.terms.every(t=>t.length<=160));
 const ids=new Map<string,MemoryRef>();
 const keys=new Map<string,string>();
 for(const {id,version} of input){
  const key=createHash('sha256').update(JSON.stringify([id,version])).digest('hex');
  ids.set(key,{id,version});
  keys.set(id,key);
 }
 const rows=input.map(({id,terms,sources})=>{
  const refs=discover?[...new Set(sources??[])]:[];
  if(refs.some(s=>!keys.has(s)))complete=false;
  return {key:keys.get(id)!,fields:{memory:terms.slice(0,maxFields).map(s=>s.slice(0,160))},
   sources:refs.flatMap(s=>keys.has(s)?[keys.get(s)!]:[])};
 });
 try{
  const data=await runSemanticWorker(python,JSON.stringify({rows,allowed:[...ids.keys()],q,snapshot:null}),signal) as
   {version:string;matches:{key:string;basis:string;term:string;from?:string}[]};
  signal.throwIfAborted();
  if(!valid())return unavailable('stale');
  if(data.version!=='0.7.0'||!Array.isArray(data.matches)||data.matches.length>rows.length)throw Error();
  const matches:MemoryRef[]=[],related:MemoryRef[]=[],links:Link[]=[];
  const norm=(s:string)=>s.normalize('NFKC').toLowerCase().trim();
  const query=norm(q);
  for(const hit of data.matches){
   const ref=ids.get(hit.key);
   if(discover&&hit.basis==='source')continue;
   if(!ref||matches.includes(ref)||related.includes(ref)||hit.basis!=='memory'||!rows.find(r=>r.key===hit.key)?.fields.memory.includes(hit.term))throw Error();
   // Either side of a substring match can omit a negation or condition.
   const term=norm(hit.term);
   // Check equality on the original authorized field. A projected prefix
   // may have dropped a condition or a negation after the length limit.
   const original=input.find(x=>x.id===ref.id&&x.version===ref.version);
   if(query&&term===query&&original?.terms.slice(0,maxFields).some(x=>norm(x)===query))matches.push(ref);
   else if(term&&query&&(query.includes(term)||term.includes(query)))related.push(ref);
   else throw Error();
  }
  // PathFinder may follow a declared, authorized edge. Recheck its direction
  // and the direct witness in Core, irrespective of worker output order.
  if(discover)for(const hit of data.matches){
   if(hit.basis!=='source')continue;
   const to=ids.get(hit.key),from=hit.from&&ids.get(hit.from);
   if(!to||!from||![...matches,...related].includes(from)||
    !rows.find(r=>r.key===hit.from)?.sources.includes(hit.key))throw Error();
   links.push({id:to.id,from:from.id});
  }
  return {complete,state:'ready',matches,related,links};
 }catch{
  signal.throwIfAborted();
  return unavailable(valid()?'unavailable':'stale');
 }
}
