import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rollup,sandboxPlan,decodeProduct} from './legacy-dispatch/agent-mail-sandbox.ts';
import {randomUUID} from 'node:crypto';
import {conflict,type Access,type Catalog} from '../../src/shared/agent-mail-access.ts';

const source=randomUUID(),output=randomUUID(),vm=randomUUID();
const catalog:Catalog={serial:2,at:Date.now(),tools:['qoder'],resources:([['dataset',source],['output',output],['guest',vm]] as const).map(([kind,id])=>({kind,id,enabled:true,label:kind,revision:randomUUID()}))};
const access:Access={mode:'analysis',serial:2,resources:[source,output,vm],share:false,confirmed:true,query:'',compute:{engine:'python',visibility:'aggregate',local:true}};
test('S61 exact scope, environment and output required and no silent upgrade',()=>{
 assert.equal(conflict(catalog,access,'qoder'),'');
 for(const resources of [[vm,source],[output,source],[vm,output],[source,source,output,vm]])assert(conflict(catalog,{...access,resources},'qoder'));
 assert(conflict(catalog,{...access,query:'leak'},'qoder'));
 assert.throws(()=>sandboxPlan({...access,compute:{...access.compute!,ram:8}} as Access));
 assert.throws(()=>sandboxPlan({...access,compute:{...access.compute!,engine:'host'}} as unknown as Access));
 assert.throws(()=>sandboxPlan({...access,compute:{...access.compute!,visibility:'local'},share:true}));
 assert.throws(()=>sandboxPlan({...access,compute:{...access.compute!,local:false}} as unknown as Access));
});
test('S62 missing or changed runtime refuses a job before reading inputs',async()=>{
 const {verifyGuest}=await import('./legacy-dispatch/agent-mail-guest.ts');
 assert.throws(()=>verifyGuest('/missing/guest',null));
});
test('S65 predeclared store counts only, minimum ten per store, no extra fields or identifying labels',()=>{
 const raw='store,purchased\n'+['A','B','C','D'].map((s,n)=>Array.from({length:10},(_,i)=>s+','+Number(i<=n)).join('\n')).join('\n');
 assert.deepEqual(rollup(raw),[['A',10,1,10],['B',10,2,20],['C',10,3,30],['D',10,4,40],['total',40,10,25]]);
 for(const x of [raw.slice(0,-4),raw+',raw',raw.replace('A,','other,'),raw.replace('A,1','A,2'),raw.replace('purchased','name')])assert.throws(()=>rollup(x));
});
test('S64 S66 invalid, oversized, executable, partial and ambiguous exports fail',async()=>{
 assert.equal((await decodeProduct('report.md','QQ==')).toString(),'A');
 for(const name of ['../report.md','result.xlsm','report.md.exe','/report.md','..','x.html'])await assert.rejects(decodeProduct(name,'QQ=='));
 for(const value of ['','Q','QQ=','QQ==\n',Buffer.alloc(600001).toString('base64')])await assert.rejects(decodeProduct('report.md',value));
});

import {fileProof,checkRelease} from './legacy-dispatch/agent-mail-release.ts';
import {digest} from '../../src/server/market-protocol.ts';
test('S67 only the reviewed file, pair, original destination and audience before expiry',()=>{
 const q={final:false,parent:'a'.repeat(40),job:randomUUID(),head:'a'.repeat(40),tool:'codex' as const,notice:randomUUID(),request:randomUUID(),until:Date.now()+90000,
  sha:digest('A'),size:1,type:'md',audience:'owner/test · @one',sequence:1};
 const approval={proof:fileProof(q),allow:true};
 checkRelease(q,approval,q.audience,Buffer.from('A'));
 for(const bad of [{notice:randomUUID()},{head:'b'.repeat(40)},{parent:'b'.repeat(40)},{job:randomUUID()},{sequence:2},{size:2},{type:'png'},{until:0}]){
  assert.throws(()=>checkRelease({...q,...bad},approval,q.audience,Buffer.from('A')));
 }
 assert.throws(()=>checkRelease(q,{...approval,allow:false},q.audience,Buffer.from('A')));
 assert.throws(()=>checkRelease(q,approval,'owner/test · @another',Buffer.from('A')));
 assert.throws(()=>checkRelease(q,approval,q.audience,Buffer.from('B')));
});

test('S66 reject truncated workbook and chart headers even with the expected magic bytes',async()=>{
 for(const [name,h] of [['result.xlsx','504b0304'],['chart.png','89504e470d0a1a0a']] as const)
  await assert.rejects(async()=>decodeProduct(name,Buffer.from(h,'hex').toString('base64')));
});

test('S65 model access never authorizes script outputs for automatic publication',()=>{
 const x:Access={...access,compute:{engine:'python',visibility:'model',local:true},share:true};
 assert.throws(()=>sandboxPlan(x));
});

test('S64 guest capacity checks fail closed before allocation',async()=>{
 const {requireCapacity}=await import('./legacy-dispatch/agent-mail-guest.ts');
 const g=1024**3;
 requireCapacity(8*g,16*g,38);
 for(const supplied of [[8*g-1,16*g,50],[8*g,16*g,37],[8*g,4*g,100],[8*g,16*g,NaN],[8*g,16*g,101]] as const)
  assert.throws(()=>requireCapacity(supplied[0],supplied[1],supplied[2]));
});
test('S65 compare all earlier approved groups and totals for small differences across revisions',async()=>{
 const {checkDifferences}=await import('./legacy-dispatch/agent-mail-sandbox.ts');
 const first=[10,1,15,3,20,5,25,7,70,16];
 const other=first.map(n=>n+20);
 checkDifferences([first],other);checkDifferences([first,other],first);
 for(const change of [1,9,-1,-9]){
  const next=[...first];next[3]!+=change;
  assert.throws(()=>checkDifferences([first,other],next));
  assert.throws(()=>checkDifferences([first,other],[...first.slice(0,9),16+change]));
 }
});

test('S65 a refused disclosure cannot provide a report to either destination or be retried',async()=>{
 const {totalsGate}=await import('./legacy-dispatch/agent-mail-sandbox.ts');
 const raw='store,purchased\n'+['A','B','C','D'].map(s=>(s+',0\n').repeat(10)).join('');
 const refused=totalsGate(raw,()=>{throw Error('denied');});
 assert.throws(()=>refused.read(),/denied/);
 assert.throws(()=>refused.read(),/MARKET_CONFLICT/);
 assert.throws(()=>refused.exportRows());
 const allowed=totalsGate(raw,()=>{});
 assert.throws(()=>allowed.exportRows());
 assert.deepEqual(allowed.read(),rollup(raw));
 assert.deepEqual(allowed.exportRows(),rollup(raw));
 assert.throws(()=>allowed.read());
});
