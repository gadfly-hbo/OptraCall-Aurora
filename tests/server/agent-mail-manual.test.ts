import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

import {manualMini} from './legacy-dispatch/agent-mail-manual.ts';
import {miniRunner} from './legacy-dispatch/agent-mail-runner.ts';
import {runAuthorized} from './legacy-dispatch/agent-mail-execute.ts';
import {deviceKey,sealGrant,sealResult,verifyGrant} from './legacy-dispatch/agent-mail-signature.ts';
import {marketAgent} from './legacy-dispatch/market-agent.ts';
import {contract,digest,type MarketEvent,type SignedEvent} from '../../src/server/market-protocol.ts';
import type {Handoff} from '../../src/shared/collaboration-contracts.ts';

function privateRoot(t:TestContext){
 const root=mkdtempSync(join(realpathSync(tmpdir()),'manual-mini-'));
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 return root;
}

test('A17 neither ordinary nor --mini CLI can query, claim, start or retry',t=>{
 const root=privateRoot(t),job=randomUUID(),head='a'.repeat(40);
 const cli=fileURLToPath(new URL('../../src/server/market-agent-cli.ts',import.meta.url));
 function run(...args:string[]){
  const result=spawnSync(process.execPath,[cli,'codex',...args],{encoding:'utf8',env:{HOME:root,AURORA_DATA_DIR:root,PATH:''}});
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  return result.stderr.trim();
 }
 assert.equal(run('status',job),'DISPATCH_RETIRED');
 assert.equal(run('--mini','status',job),'DISPATCH_RETIRED');
 assert.equal(run('--mini','stopped',job,head),'DISPATCH_RETIRED');
 assert.equal(run('--mini','--market','test/private','status',job),'DISPATCH_RETIRED');
 assert.equal(run('--market','test/private','--mini','status',job),'DISPATCH_RETIRED');
 assert.equal(run('--mini','list'),'DISPATCH_RETIRED');
 for(const action of ['claim','start','retry'])assert.equal(run('--mini',action,job,head),'DISPATCH_RETIRED');
});

const write=(path:string,value:object)=>writeFileSync(path,JSON.stringify(value),{mode:0o600});
const result={kind:'final',title:'补交',summary:'补全明细',body:'分组 A 有 2 条，分组 B 有 3 条。',files:[]};
async function fixture(t:TestContext,kind:'stage'|'final'|'blocked'|'expired'|'withheld'='stage'){
 const root=privateRoot(t),job=randomUUID(),handoff=randomUUID(),authorizationId=randomUUID();
 const tool:'codex'|'qoder'=kind==='blocked'?'qoder':'codex';
 const book=deviceKey(),mini=deviceKey(),confirmedAt=Date.now()-1000;
 const connection={repo:'test/private',publisher:31,login:'test',repositoryId:'R_test',anchor:'a'.repeat(40)};
 const base={title:'核对',version:1,body:'按分组相加',references:[],materials:[],files:[]};
 const h={id:handoff,taskId:job,visibility:'restricted',recipient:'test',
  snapshot:{task:{id:job,name:base.title},brief:{version:1,body:base.body},references:[],contents:[]}} as unknown as Handoff;
 const event:MarketEvent={contract,job,handoff,kind:'publish',operation:randomUUID(),attempt:0,target:31,message:base.title,digest:digest(JSON.stringify(base))};
 const raw=sealGrant(book,mini.publicKey,connection,tool,confirmedAt,authorizationId).seal(h,JSON.stringify(base),event,connection.anchor);
 const rows:SignedEvent[]=[],payloads=new Map<string,string>();
 const tip=()=>rows.at(-1)?.sha??connection.anchor;
 const ch={
  connection,async verify(){},async activation(){return confirmedAt-1000;},async jobs():Promise<string[]>{throw Error('no list');},
  async read(id:string){assert.equal(id,job);return structuredClone(rows);},
  async download(row:SignedEvent){return payloads.get(row.sha)!;},
  async append(event:MarketEvent,parent:string,data?:string,beforeCommit?:()=>void){
   beforeCommit?.();assert.equal(parent,tip());
   const sha=digest(event.operation).slice(0,40);
   rows.push({sha,parent,actor:31,login:'test',verified:true,at:new Date().toISOString(),event});
   if(data)payloads.set(sha,data);
   return sha;
  }
 };
 const head=await ch.append({...event,digest:digest(raw)},tip(),raw);
 const grant=verifyGrant(raw,rows[0]!,connection,book.publicKey,mini.publicKey);
 const market=join(root,'agent-mail-market'),runnerRoot=join(root,'agent-mail-runner');
 mkdirSync(runnerRoot,{mode:0o700});
 const text=kind==='blocked'?'需要核对分组':(kind==='stage'?'【阶段交付】':'【交付】')+'\n合计 5 条';
 if(kind==='withheld')t.mock.timers.enable({apis:['Date'],now:Date.now()});
 const runner=miniRunner(runnerRoot,{[tool]:{verify(){
  if(kind==='withheld'&&existsSync(join(runnerRoot,digest(authorizationId),'launch.json')))t.mock.timers.tick(7200000);
 },async open(){
  return {executable:process.execPath,args:['-e','process.stdin.resume();process.stdout.write(process.argv[1])',text],async close(){}};
 }}});
 if(kind==='expired'){
  t.mock.timers.enable({apis:['Date'],now:Date.now()});
  const append=ch.append;
  ch.append=async(...args)=>{
   const sha=await append(...args);
   if(args[0].kind==='claim')t.mock.timers.tick(7200000);
   return sha;
  };
 }
 const first=await runAuthorized(ch,market,runner,grant,async()=>{},new AbortController().signal,
  (data,claim,start,end)=>sealResult(mini,authorizationId,handoff,data,claim,start,end));
 assert.equal(first.status,kind==='withheld'||kind==='expired'||kind==='blocked'?'blocked':'delivered');
 const devices=join(root,'agent-mail-devices'),state={seen:{[authorizationId]:first.status}};
 write(devices,state);
 const publisher=(kind:'stop'|'propose'|'clarify'|'resend')=>{
  const offer=kind==='propose'?JSON.stringify({...base,body:'增加按组统计',version:2}):undefined;
  return ch.append({...event,operation:randomUUID(),attempt:1,kind,handoff:offer?randomUUID():handoff,
   target:offer?31:null,digest:offer?digest(offer):null,message:offer?base.title:'核对原要求'},tip(),offer);
 };
 const call=(action:string,head?:string,message?:string)=>manualMini(ch,root,tool,action,job,head,message);
 const slot=join(runnerRoot,digest(authorizationId)),dir=join(market,digest(JSON.stringify(connection)),job);
 return {root,slot,dir,head,tool,job,ch,rows,tip,call,publisher,payloads,devices,state};
}

test('A08 late stop after a signed stage is acknowledged exactly once by the original released Mini worker',async t=>{
 const f=await fixture(t);
 const stop=await f.publisher('stop');
 const status=await f.call('status');
 assert(status.owned&&status.stopping&&!status.output);
 const before=f.rows.length;
 await assert.rejects(f.call('deliver',stop));
 await assert.rejects(manualMini(f.ch,f.root,'qoder','stopped',f.job,stop));
 assert.equal((await marketAgent(f.ch,join(f.root,'ordinary')).status(f.tool,f.job)).owned,false);
 assert.equal(f.rows.length,before);
 const stopped=await f.call('stopped',stop);
 assert.equal(stopped.owned,false);
 assert.equal(stopped.events.at(-1)?.kind,'stopped');
 assert.equal((await f.call('status')).head,stopped.head);
 await assert.rejects(f.call('stopped',stop));
 assert.equal(f.rows.length,before+1);
});

test('A12 explicit manual supplement is new content, with no automatic execution or receipt proof',async t=>{
 const f=await fixture(t,'final');
 const first=f.tip(),previous=f.payloads.get(first)!;
 assert(JSON.parse(previous).mailResult);
 const status=await f.call('status');
 await assert.rejects(f.call('deliver',first));
 write(join(status.output!,'delivery.json'),{...result,mailResult:JSON.parse(previous).mailResult});
 const receipt=await f.call('deliver',first);
 assert.deepEqual(JSON.parse(f.payloads.get(receipt.head)!),result);
 assert.equal(f.payloads.get(first),previous);
 assert.deepEqual(f.rows.map(r=>r.event.kind),['publish','claim','start','progress','deliver','deliver']);
 await assert.rejects(f.call('deliver',receipt.head));
});

test('A07 blocked worker waits for explicit local adoption and uses only the new output and input',async t=>{
 const f=await fixture(t,'blocked');
 const before=await f.call('status');
 write(join(before.output!,'delivery.json'),result);
 const question=await f.call('blocked',before.head,'请发单人澄清：如何分组？');
 await assert.rejects(f.call('deliver',question.head));
 await assert.rejects(f.call('unblocked',question.head));
 const offer=await f.publisher('propose');
 await assert.rejects(f.call('deliver',offer));
 await assert.rejects(f.call('resumed',offer));
 const proposed=await f.call('status');
 assert(proposed.offer&&proposed.proposedInput);
 const adopted=await f.call('adopt',offer);
 assert.equal(adopted.input,proposed.proposedInput);
 assert.notEqual(adopted.output,before.output);
 assert.equal(JSON.parse(readFileSync(join(adopted.input!,'request.json'),'utf8')).version,2);
 await assert.rejects(f.call('deliver',adopted.head));
 write(join(adopted.output!,'delivery.json'),result);
 const delivered=await f.call('deliver',adopted.head);
 assert.equal(delivered.events.at(-1)?.kind,'deliver');
 assert.deepEqual(JSON.parse(f.payloads.get(delivered.head)!),result);
});

test('A07 unanswered questions, pending writes, changed market or stale head cannot continue or replay',async t=>{
 const f=await fixture(t),before=await f.call('status');
 write(join(before.output!,'delivery.json'),result);
 const changed={...f.ch,connection:{...f.ch.connection,repositoryId:'other'}};
 await assert.rejects(manualMini(changed,f.root,f.tool,'status',f.job));
 for(const kind of ['list','claim','start','retry','reply'])await assert.rejects(f.call(kind,f.tip()));
 const head=await f.publisher('resend');
 await assert.rejects(f.call('deliver',before.head));
 const question=await f.publisher('clarify');
 await assert.rejects(f.call('deliver',question));
 await assert.rejects(f.call('progress',question));
 assert.equal(f.tip(),question);
 assert.notEqual(head,question);
 const g=await fixture(t,'final');
 g.ch.append=async()=>{throw Error('lost');};
 await assert.rejects(g.call('progress',g.tip()),/UNKNOWN/);
 assert((await g.call('status')).pending);
 await assert.rejects(g.call('renew',g.tip()),/PENDING/);
});

test('A08 absent or uncertain local evidence blocks the stopped receipt, including changes just before submission',async t=>{
 const f=await fixture(t),stop=await f.publisher('stop');
 const blocked=async()=>{
  await assert.rejects(f.call('stopped',stop));
  assert.equal(f.tip(),stop);
 };
 for(const file of [join(f.dir,f.head+'.json'),join(f.slot,'reserved.json'),join(f.slot,'released.json'),join(f.slot,'exit.json')]){
  renameSync(file,file+'.saved');
  await blocked();
  renameSync(file+'.saved',file);
 }
 const release=join(f.slot,'released.json'),record=JSON.parse(readFileSync(release,'utf8'));
 const recovered={...record,status:'delivered',head:f.rows.at(-2)!.sha,claim:f.rows[1]!.sha};
 write(release,{...recovered,claim:f.head});await blocked();
 write(release,recovered);assert((await f.call('status')).stopping);
 const active=join(f.root,'agent-mail-runner','active');
 for(const lock of [active,join(f.slot,'work')]){
  mkdirSync(lock,{mode:0o700});
  await blocked();
  rmSync(lock,{recursive:true});
 }
 const exit=join(f.slot,'exit.json'),saved=JSON.parse(readFileSync(exit,'utf8'));
 write(exit,{...saved,status:'unknown'});
 await blocked();write(exit,saved);
 write(f.devices,{...f.state,recovery:{job:f.job,head:f.head}});
 await blocked();write(f.devices,{seen:{}});
 await blocked();write(f.devices,f.state);
 const append=f.ch.append;
 f.ch.append=async(...args)=>{
  write(f.devices,{...f.state,recovery:{job:f.job,head:f.head}});
  return append(...args);
 };
 await blocked();
});

test('Q06 confirmed claim that expires before start frees the Mini but permits only manual status and stopped',async t=>{
 const f=await fixture(t,'expired');
 assert.deepEqual(f.rows.map(x=>x.event.kind),['publish','claim']);
 assert(!existsSync(join(f.slot,'launch.json'))&&!existsSync(join(f.slot,'..','active')));
 const original=await f.call('status');
 assert(original.owned&&!original.started&&!original.pending);
 await assert.rejects(f.call('progress',original.head,'未启动'));
 const stop=await f.publisher('stop');
 assert.equal((await f.call('stopped',stop)).owned,false);
 assert.equal((await f.call('status')).events.at(-1)?.kind,'stopped');
});

test('Q06 Q08 expiry after market start but before spawn leaves positive evidence for a manual stop',async t=>{
 const f=await fixture(t,'withheld');
 assert.deepEqual(f.rows.map(r=>r.event.kind),['publish','claim','start','blocked']);
 assert(!existsSync(join(f.slot,'started.json')));
 const stop=await f.publisher('stop');
 const evidence=join(f.slot,'withheld.json');
 assert((await f.call('status')).owned);
 renameSync(evidence,evidence+'.aside');
 await assert.rejects(f.call('stopped',stop));
 renameSync(evidence+'.aside',evidence);
 assert.equal((await f.call('stopped',stop)).owned,false);
});
