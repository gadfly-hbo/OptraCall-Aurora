import {test} from 'node:test';
import assert from 'node:assert/strict';
import {interactionBudget} from '../../src/server/gsa-budget.ts';
import type {Usage} from '../../src/shared/assistant.ts';

const bound=273536,usage={input:700,cacheRead:200,cacheWrite:100,output:17};
function setup(limit=300000,failAt=0){
 const rows:NonNullable<Usage['interaction']>[]=[];
 const b=interactionBudget(limit,(_,row)=>{if(rows.push(row)===failAt)throw Error('DISK');});
 const start=(id='r')=>{
  b.reserve(bound,true);b.after(200);
  b.stream({type:'response.created',response:{id,model:'gpt-6-luna'}});
 };
 const done=(id='r',total=1017)=>b.stream({type:'response.completed',response:{id,status:'completed',model:'gpt-6-luna',
  usage:{total_tokens:total,input_tokens:1000,output_tokens:17,input_tokens_details:{cached_tokens:200,cache_write_tokens:100}}}});
 return {b,start,done,rows};
}

test('O2 settle once, preserve historical gross reservations, no seventh request',()=>{
 const {b,start,done,rows}=setup();
 for(let i=1;i<=6;i++){
  const id='r'+i;
  start(id);done(id);done(id);b.end(usage,'toolUse',id);b.end(usage,'toolUse',id);
  assert.equal(rows.length,3*i);assert.equal(rows.at(-1)?.reserved,bound*i);
  assert.equal(rows.at(-1)?.settled,i*1017);assert.equal(rows.at(-1)?.held,0);
 }
 assert.throws(()=>b.reserve(bound,true),/REQUEST_LIMIT/);
 assert.equal(rows.length,18);
});

test('O2 no ambiguous, failed or incomplete callback can release a reservation',()=>{
 for(const f of ['missing','late','double','conflict','unpaired','wrong','negative','fraction','unsafe','abort','over','zero','out-of-order','duplicate-http','write','reentrant']){
  const {b,start,done,rows}=setup(1000000,f==='write'?3:0);
  assert.throws(()=>{
   if(f==='out-of-order')b.after(200);
   start();
   if(f==='duplicate-http')b.after(200);
   if(f==='missing')b.complete();
   if(f==='unpaired')b.end(usage,'stop','r');
   if(f==='reentrant')b.reserve(bound,true);
   done('r',f==='over'?bound+1:1017);
   if(f==='conflict')done('r',1);
   const invalid:Record<string,number>={negative:-1,fraction:0.5,unsafe:Number.MAX_SAFE_INTEGER+1,zero:0};
   const bad=invalid[f];
   b.end({...usage,input:bad??700},f==='abort'?'aborted':'toolUse',f==='wrong'?'q':'r');
   if(f==='late'){start('q');b.end(usage,'stop','r');}
   if(f==='double')b.end({...usage,output:100},'toolUse','r');
  },/UNSETTLED/,f);
  const n=rows.length;assert.throws(()=>b.reserve(bound,true),/UNSETTLED/,f);assert.equal(rows.length,n);
 }
});
test('O2 unknown bounds and non-eligible routes stay conservative',()=>{
 for(const v of [undefined,0,-1,1.1,Infinity]){
  const {b,rows}=setup();assert.throws(()=>b.reserve(v,false),/UNBOUNDED/);assert.equal(rows.length,0);
 }
 const {b,rows}=setup();b.reserve(bound,false);b.after(200);b.end(usage,'toolUse','r');
 assert.throws(()=>b.reserve(bound,false),/GSA_LIMIT/);assert.equal(rows.at(-1)?.held,bound);
});

test('O2 write reentry cannot see credit or dispatch during settlement',()=>{
 let writes=0;
 const b=interactionBudget(300000,(_,row)=>{
  writes++;
  if(row.tokens)assert.throws(()=>b.reserve(bound,true),/UNSETTLED/);
 });
 b.reserve(bound,true);b.after(200);
 const response={id:'r',model:'gpt-6-luna'};
 b.stream({type:'response.created',response});
 b.stream({type:'response.completed',response:{...response,status:'completed',
  usage:{input_tokens:1,input_tokens_details:{cached_tokens:0},output_tokens:1,total_tokens:2}}});
 assert.throws(()=>b.end({input:1,output:1,cacheRead:0,cacheWrite:0},'toolUse','r'),/UNSETTLED/);
 assert.throws(()=>b.reserve(bound,true),/UNSETTLED/);assert.equal(writes,3);
});
