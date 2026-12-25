import {createHash} from 'node:crypto';
import {runSemanticWorker} from './semantic-worker.ts';
import type {MemoryRef} from './business-memory.ts';

type Candidate=MemoryRef&{terms:string[]};
type Result={state:'ready'|'not_connected'|'unavailable'|'stale';matches:MemoryRef[];related:MemoryRef[]};

// Non-authoritative, bounded ephemeral projection. Never put personal rows in
// the formal knowledge cache or send full reports to the worker.
export async function rankMemory(candidates:Candidate[],q:string,current:(r:MemoryRef)=>boolean,
 python=process.env.AURORA_SEMANTICA_PYTHON,signal=new AbortController().signal):Promise<Result>{
 signal.throwIfAborted();
 if(!python||!candidates.length)return {state:'not_connected',matches:[],related:[]};
 const input=candidates.slice(0,32).filter(current);
 const ids=new Map<string,MemoryRef>();
 const rows=input.map(({id,version,terms})=>{
  const key=createHash('sha256').update(JSON.stringify([id,version])).digest('hex');
  ids.set(key,{id,version});
  return {key,fields:{memory:terms.slice(0,4).map(s=>s.slice(0,160))},sources:[]};
 });
 if(!rows.length)return {state:'stale',matches:[],related:[]};
 try{
  const data=await runSemanticWorker(python,JSON.stringify({rows,allowed:[...ids.keys()],q,snapshot:null}),signal) as
   {version:string;matches:{key:string;basis:string;term:string}[]};
  signal.throwIfAborted();
  if(!input.every(current))return {state:'stale',matches:[],related:[]};
  if(data.version!=='0.7.0'||!Array.isArray(data.matches)||data.matches.length>rows.length)throw Error();
  const matches:MemoryRef[]=[],related:MemoryRef[]=[];
  const norm=(s:string)=>s.normalize('NFKC').toLowerCase().trim();
  const query=norm(q);
  for(const hit of data.matches){
   const ref=ids.get(hit.key);
   if(!ref||matches.includes(ref)||related.includes(ref)||hit.basis!=='memory'||!rows.find(r=>r.key===hit.key)?.fields.memory.includes(hit.term))throw Error();
   // The worker matches substrings in either direction. A shorter term
   // can omit a negation, exception or location. Keep it for comparison.
   if(norm(hit.term).includes(query))matches.push(ref);
   else if(norm(hit.term).length>=2&&query.includes(norm(hit.term)))related.push(ref);
   else throw Error();
  }
  return {state:'ready',matches,related};
 }catch{
  signal.throwIfAborted();
  return {state:'unavailable',matches:[],related:[]};
 }
}
