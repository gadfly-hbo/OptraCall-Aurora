import {createHash} from 'node:crypto';
import {runSemanticWorker} from './semantic-worker.ts';
import type {MemoryRef} from './business-memory.ts';

type Candidate=MemoryRef&{terms:string[]};
// Coverage is relative to this call's authorized input, never the whole library.
type Result={complete:boolean;state:'ready'|'not_connected'|'unavailable'|'stale';matches:MemoryRef[];related:MemoryRef[]};

// Non-authoritative, bounded ephemeral projection. Never put personal rows in
// the formal knowledge cache or send full reports to the worker.
export async function rankMemory(candidates:Candidate[],q:string,current:(r:MemoryRef)=>boolean,
 python=process.env.AURORA_SEMANTICA_PYTHON,signal=new AbortController().signal):Promise<Result>{
 signal.throwIfAborted();
 if(!python||!candidates.length)return {complete:false,state:'not_connected',matches:[],related:[]};
 const input=candidates.slice(0,32);
 if(!input.every(current))return {complete:false,state:'stale',matches:[],related:[]};
 const complete=input.length===candidates.length&&input.every(x=>x.terms.length<=7&&x.terms.every(t=>t.length<=160));
 const ids=new Map<string,MemoryRef>();
 const rows=input.map(({id,version,terms})=>{
  const key=createHash('sha256').update(JSON.stringify([id,version])).digest('hex');
  ids.set(key,{id,version});
  return {key,fields:{memory:terms.slice(0,7).map(s=>s.slice(0,160))},sources:[]};
 });
 try{
  const data=await runSemanticWorker(python,JSON.stringify({rows,allowed:[...ids.keys()],q,snapshot:null}),signal) as
   {version:string;matches:{key:string;basis:string;term:string}[]};
  signal.throwIfAborted();
  if(!input.every(current))return {complete:false,state:'stale',matches:[],related:[]};
  if(data.version!=='0.7.0'||!Array.isArray(data.matches)||data.matches.length>rows.length)throw Error();
  const matches:MemoryRef[]=[],related:MemoryRef[]=[];
  const norm=(s:string)=>s.normalize('NFKC').toLowerCase().trim();
  const query=norm(q);
  for(const hit of data.matches){
   const ref=ids.get(hit.key);
   if(!ref||matches.includes(ref)||related.includes(ref)||hit.basis!=='memory'||!rows.find(r=>r.key===hit.key)?.fields.memory.includes(hit.term))throw Error();
   // Either side of a substring match can omit a negation or condition.
   const term=norm(hit.term);
   // Check equality on the original authorized field. A projected prefix
   // may have dropped a condition or a negation after the length limit.
   const original=input.find(x=>x.id===ref.id&&x.version===ref.version);
   if(query&&term===query&&original?.terms.slice(0,7).some(x=>norm(x)===query))matches.push(ref);
   else if(term&&query&&(query.includes(term)||term.includes(query)))related.push(ref);
   else throw Error();
  }
  return {complete,state:'ready',matches,related};
 }catch{
  signal.throwIfAborted();
  if(!input.every(current))return {complete:false,state:'stale',matches:[],related:[]};
  return {complete:false,state:'unavailable',matches:[],related:[]};
 }
}
