import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test,type TestContext} from 'node:test';
import {recoverMini,releaseRecoveredMini} from './legacy-dispatch/agent-mail-recovery.ts';
import {miniRunner} from './legacy-dispatch/agent-mail-runner.ts';
import {deviceKey,sealGrant,sealResult} from './legacy-dispatch/agent-mail-signature.ts';
import {marketAgent} from './legacy-dispatch/market-agent.ts';
import {contract,digest,type MarketEvent,type SignedEvent} from '../../src/server/market-protocol.ts';
import type {Handoff} from '../../src/shared/collaboration-contracts.ts';

const write=(path:string,value:object)=>writeFileSync(path,JSON.stringify(value),{mode:0o600});
function snapshot(root:string){
 return readdirSync(root,{recursive:true,encoding:'utf8'}).sort().map(path=>{
  const name=join(root,path),s=lstatSync(name);
  return [path,s.ino,s.mtimeMs,s.isFile()?digest(readFileSync(name)):null];
 });
}
async function fixture(t:TestContext,end:'deliver'|'blocked'|'stopped'='deliver',owned=false){
 const root=mkdtempSync(join(realpathSync(tmpdir()),'recovery-'));
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 const book=deviceKey(),mini=deviceKey(),job=randomUUID(),authorizationId=randomUUID(),handoff=randomUUID();
 const head='b'.repeat(40),tool=end==='blocked'?'qoder':'codex',ref={authorizationId,job,head};
 const connection={repo:'test/private',publisher:31,login:'test',repositoryId:'R_test',anchor:'a'.repeat(40)};
 const confirmedAt=Date.now()-2*86400000,startedAt=confirmedAt+3000,endedAt=startedAt+5000;
 const base={title:'核对',version:1,body:'3+2',references:[],materials:[],files:[]};
 const h={id:handoff,taskId:job,visibility:'restricted',recipient:'test',
  snapshot:{task:{id:job,name:base.title},brief:{version:1,body:base.body},references:[],contents:[]}} as unknown as Handoff;
 const event:MarketEvent={contract,job,handoff,kind:'publish',operation:randomUUID(),attempt:0,target:31,message:base.title,digest:digest(JSON.stringify(base))};
 const request=sealGrant(book,mini.publicKey,connection,tool,confirmedAt,authorizationId).seal(h,JSON.stringify(base),event,connection.anchor);
 let now=confirmedAt+1000,result='';
 const stamp=()=>new Date(Math.floor(now/1000)*1000).toISOString();
 const rows:SignedEvent[]=[{sha:head,verified:true,parent:connection.anchor,actor:31,login:'test',at:stamp(),event:{...event,digest:digest(request)}}];
 const read={
  connection,async verify(){},async activation(){return confirmedAt-1000;},
  async read(id:string){assert.equal(id,job);return structuredClone(rows);},
  async download(row:SignedEvent){return row.sha===head?request:result;}
 };
 const ch={...read,async jobs():Promise<string[]>{throw Error('no list');},
  async append(event:MarketEvent,parent:string,data?:string,check?:()=>void){
   check?.();assert.equal(parent,rows.at(-1)!.sha);
   const sha=digest(event.operation).slice(0,40);
   rows.push({sha,parent,actor:31,login:'test',verified:true,at:stamp(),event});
   if(data)result=data;
   if(event.kind===end)throw Error('lost acknowledgement');
   return sha;
  }};
 const market=join(root,'agent-mail-market'),dir=join(market,digest(JSON.stringify(connection)),job);
 const agent=marketAgent(ch,market,()=>now,raw=>sealResult(mini,authorizationId,handoff,raw,rows[1]!.sha,startedAt,endedAt));
 const claim=await agent.act(tool,'claim',job,head);
 now+=1000;
 const start=await agent.act(tool,'start',job,claim.head);
 const runner=join(root,'agent-mail-runner'),slot=join(runner,digest(authorizationId));
 mkdirSync(runner,{mode:0o700});
 const grant={job,tool,authorizationId,confirmedAt,expiresAt:confirmedAt+7200000} as const;
 const stub={verify(){},async open():Promise<never>{throw Error('unexpected launch');}};
 const local=miniRunner(runner,{codex:stub,qoder:stub});
 if(owned){
  const clock=t.mock.method(Date,'now',()=>confirmedAt);
  try{local.reserve(grant);}finally{clock.mock.restore();}
 }else{
  for(const d of [slot,join(runner,'active')])mkdirSync(d,{mode:0o700});
  write(join(slot,'reserved.json'),grant);
 }
 write(join(slot,'launch.json'),{job,head:start.head,digest:digest(request),at:startedAt-1});
 write(join(slot,'started.json'),{startedAt,pid:process.pid});
 write(join(slot,'exit.json'),{status:end==='deliver'?'exited':'stopped',startedAt,endedAt});
 now=endedAt+1000;
 if(end==='deliver'){
  await agent.act(tool,'progress',job,start.head,'执行已结束，正在核对交付');
  write(join(start.output!,'delivery.json'),{title:'结果',summary:'合成',kind:'stage',body:'结果为 5',files:[]});
 }else if(end==='stopped'){
  await ch.append({...event,operation:randomUUID(),kind:'stop',target:null,digest:null,attempt:1,message:'停止'},start.head);
 }
 await assert.rejects(agent.act(tool,end,job,rows.at(-1)!.sha),/UNKNOWN/);
 const recover=()=>recoverMini(read,root,ref,book.publicKey,mini.publicKey);
 return {root,ref,dir,slot,read,rows,recover,local,grant,active:join(runner,'active')};
}

test('A09 lost deliver acknowledgement resolves from signed stage and original local receipts without changing any files',async t=>{
 const f=await fixture(t),before=snapshot(f.root);
 const result=await f.recover();
 assert.equal(result.status,'delivered');assert.match(result.message,/阶段/);
 assert.deepEqual(snapshot(f.root),before);
});
test('A09 a locally confirmed process exit and matching latest blocked or stopped receipt survive a lost acknowledgement',async t=>{
 for(const kind of ['blocked','stopped'] as const){
  const f=await fixture(t,kind),before=snapshot(f.root);
  const recovered=await f.recover();
  assert.equal(recovered.status,kind);
  assert.match(recovered.message,kind==='blocked'?/受阻/:/停止/);
  assert.deepEqual(snapshot(f.root),before);
 }
});

test('A09 stops short of known status if any local original, ownership, process or prefix proof is missing or changed',async t=>{
 const f=await fixture(t),{dir,slot,rows}=f;
 const request=join(dir,'input-'+f.ref.head,'request.json');
 const paths=[request,join(dir,'history','2'),...rows.slice(1).map(r=>join(dir,r.parent+'.json')),
  ...['reserved','launch','started','exit'].map(k=>join(slot,k+'.json'))];
 for(const path of paths){
  const data=readFileSync(path);
  rmSync(path);
  const before=snapshot(f.root),result=await f.recover();
  assert.equal(result.status,'unknown',path);assert.deepEqual(snapshot(f.root),before);
  writeFileSync(path,data,{mode:0o600});
 }
 const exit=join(slot,'exit.json'),saved=JSON.parse(readFileSync(exit,'utf8'));
 for(const fields of [{status:'unknown'},{status:'stopped'},{startedAt:saved.startedAt-1},{endedAt:saved.endedAt-1}]){
  write(exit,{...saved,...fields});assert.equal((await f.recover()).status,'unknown');
 }
 write(exit,saved);
 const claim=join(dir,f.ref.head+'.json'),intent=JSON.parse(readFileSync(claim,'utf8'));
 write(claim,{...intent,agent:'qoder'});assert.equal((await f.recover()).status,'unknown');
 write(claim,intent);
 assert.equal((await f.recover()).status,'delivered');
 mkdirSync(join(slot,'work'),{mode:0o700});assert.equal((await f.recover()).status,'unknown');
});
test('A09 mismatched grant, unsigned chain, expired lease, incomplete claim/start, unacknowledged stop and changed tip stay unknown',async t=>{
 const f=await fixture(t,'stopped'),{ref,rows,read}=f,original={...ref};
 for(const failed of [{authorizationId:randomUUID()},{head:'d'.repeat(40)},{job:randomUUID()}]){
  Object.assign(ref,failed);assert.equal((await f.recover()).status,'unknown');Object.assign(ref,original);
 }
 const prior=read.read;
 for(let count=1;count<rows.length;count++){
  read.read=async()=>rows.slice(0,count);assert.equal((await f.recover()).status,'unknown');
 }
 read.read=prior;rows[1]!.verified=false;assert.equal((await f.recover()).status,'unknown');
 rows[1]!.verified=true;assert.equal((await f.recover()).status,'stopped');
 const b=await fixture(t,'blocked');
 b.rows.at(-1)!.at=new Date().toISOString();
 assert.equal((await b.recover()).status,'unknown');
 const d=await fixture(t),download=d.read.download;
 d.read.download=async row=>{
  if(row.event.kind==='deliver')d.rows.push({...row,parent:row.sha,sha:'e'.repeat(40),
   event:{...row.event,kind:'stop',operation:randomUUID(),message:'停止',digest:null}});
  return download(row);
 };
 assert.equal((await d.recover()).status,'unknown');
});
test('A09 delivery matching the local intent and market digest still needs the paired Mini signature',async t=>{
 const f=await fixture(t),row=f.rows.at(-1)!,download=f.read.download;
 const data=JSON.parse(await download(row));data.mailResult.signature='a'.repeat(86);
 const forged=JSON.stringify(data);row.event.digest=digest(forged);
 write(join(f.dir,row.parent+'.json'),{agent:'codex',event:row.event,data:forged});
 f.read.download=async r=>r.sha===row.sha?forged:download(r);
 assert.equal((await f.recover()).status,'unknown');
});

test('A09 explicit release after a lost acknowledgement frees only this slot and keeps replay and receipt evidence',async t=>{
 for(const end of ['deliver','blocked','stopped'] as const){
  const f=await fixture(t,end,true),before=snapshot(f.root),original=lstatSync(f.active);
  const result=await f.recover();assert.deepEqual(snapshot(f.root),before);
  const confirmedAt=Date.now(),fresh={...f.grant,confirmedAt,expiresAt:confirmedAt+7200000};
  const other={...fresh,job:randomUUID(),authorizationId:randomUUID()};
  assert.throws(()=>f.local.reserve(other),/BUSY/);
  assert(!releaseRecoveredMini({...result}));
  assert(releaseRecoveredMini(result));
  assert.equal(lstatSync(join(f.slot,'released-lock')).ino,original.ino);
  const receipt=JSON.parse(readFileSync(join(f.slot,'released.json'),'utf8'));
  assert.equal(receipt.head,f.rows.at(-1)!.sha);assert.equal(receipt.status,result.status);
  assert.throws(()=>f.local.reserve(fresh),/REPLAY/);
  const successor=f.local.reserve(other),owner=snapshot(f.root);
  assert(!releaseRecoveredMini(result));
  assert(releaseRecoveredMini(await f.recover()));
  assert.deepEqual(snapshot(f.root),owner);
  successor.release();
 }
});
test('A09 unverifiable legacy ownership, changed exit, a replaced owner and unknown outcomes never unlock',async t=>{
 const old=await fixture(t),before=snapshot(old.root);
 assert(!releaseRecoveredMini(await old.recover()));assert.deepEqual(snapshot(old.root),before);
 const f=await fixture(t,'blocked',true),verified=await f.recover();
 const exit=join(f.slot,'exit.json'),data=JSON.parse(readFileSync(exit,'utf8'));
 write(exit,{...data,status:'unknown'});
 const pending=snapshot(f.root);
 assert(!releaseRecoveredMini(verified));assert(!releaseRecoveredMini(await f.recover()));
 assert.deepEqual(snapshot(f.root),pending);
 write(exit,data);
 const verifiedAgain=await f.recover();
 renameSync(f.active,join(f.root,'previous'));
 const confirmedAt=Date.now();
 const next=f.local.reserve({...f.grant,authorizationId:randomUUID(),confirmedAt,expiresAt:confirmedAt+7200000});
 const current=snapshot(f.root);
 assert(!releaseRecoveredMini(verifiedAgain));assert(!releaseRecoveredMini(await f.recover()));
 assert.deepEqual(snapshot(f.root),current);next.release();
});
test('A09 racing reconciliations and a crash after writing release evidence cannot move a new owner',async t=>{
 const f=await fixture(t,'deliver',true);
 const receipt=join(f.slot,'released.json');
 write(receipt,{at:Date.now()});
 const proof=readFileSync(receipt);
 const [first,second]=await Promise.all([f.recover(),f.recover()]);
 assert(releaseRecoveredMini(first));
 assert.deepEqual(readFileSync(receipt),proof);
 const confirmedAt=Date.now();
 const next=f.local.reserve({...f.grant,authorizationId:randomUUID(),confirmedAt,expiresAt:confirmedAt+7200000});
 const before=snapshot(f.root);
 assert(releaseRecoveredMini(second));
 assert.deepEqual(snapshot(f.root),before);next.release();
});
test('A09 stale read-back or conflicting durable release proof fails closed without replacing evidence',async t=>{
 const f=await fixture(t,'stopped',true),result=await f.recover();
 await new Promise<void>(resolve=>setImmediate(resolve));
 assert(!releaseRecoveredMini(result));
 write(join(f.slot,'released.json'),{at:Date.now(),head:'b'.repeat(40),status:'blocked'});
 const before=snapshot(f.root);
 assert(!releaseRecoveredMini(await f.recover()));assert.deepEqual(snapshot(f.root),before);
});
