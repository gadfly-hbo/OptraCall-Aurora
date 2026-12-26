// Synthetic only. Measure Core without assistant history, SDK sessions or a server.
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openCoreStore} from '../../../src/server/core-storage.ts';

const actor={kind:'local',id:'local:501',name:'合成'};
const quantile=(values,p)=>values.toSorted((a,b)=>a-b)[Math.ceil(values.length*p)-1];
function stats(ms){return {samples:ms.length,p50:quantile(ms,.5),p95:quantile(ms,.95)}}
for(const count of [100,1000,10000]){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-memory-load-')));
 let store=openCoreStore(dir);
 const w=store.workspace.id,api=store.forActor(actor),times=[],queries=[],file=join(dir,'aurora.sqlite');
 const ids=[];
 let payloadBytes=0,readBytes=0;
 try{
  const base=statSync(file).size;
  for(let n=0;n<count;n++){
   const id=key(),caseId=api.createCase({workspaceId:w,operationId:key(),name:'合成渠道 '+n}).id;
   const input={id,expected:0,caseId,kind:'observation',text:'合成观测 '+n,
    links:n?[{id:ids[0],version:1,part:'合成依据',relation:'evidence'}]:[]};
   ids.push(id);
   const start=performance.now();
   api.memory.save(w,key(),input);
   times.push(performance.now()-start);
   payloadBytes+=Buffer.byteLength(JSON.stringify(input));
  }
  store.close();
  const cold=performance.now();
  store=openCoreStore(dir);
  const coldMs=performance.now()-cold,m=store.forActor(actor).memory;
  for(let n=0;n<21;n++){
   const start=performance.now(),items=m.search(w,'合成观测 0');
   queries.push(performance.now()-start);
   assert.equal(items.length,1);
   readBytes+=Buffer.byteLength(JSON.stringify(items));
  }
  const latest={id:ids.at(-1),version:1};
  assert.ok(m.read(w,latest));
  const prior=statSync(file).size,start=performance.now();
  const op=key(),stop={id:ids[0],action:'stop',expected:1};
  m.control(w,op,stop);
  const stopMs=performance.now()-start;
  assert.equal(m.control(w,op,stop).operationId,op);
  assert.equal(m.read(w,latest),undefined);
  assert.equal(m.search(w,'合成观测').length,0);
  console.log(JSON.stringify({count,coldMs,writeMs:stats(times),lookupMs:stats(queries),stopMs,base,prior,
   sizeAfter:statSync(file).size,payloadBytes,readBytes,unit:'API JSON bytes, SQLite file size; not physical IO'}));
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
}
