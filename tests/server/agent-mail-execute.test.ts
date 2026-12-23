import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,realpathSync,mkdirSync,rmSync,writeFileSync,readdirSync,existsSync,linkSync,symlinkSync,readFileSync} from 'node:fs';
import {miniRunner} from './legacy-dispatch/agent-mail-runner.ts';
import {contract,digest,type MarketEvent,type SignedEvent} from '../../src/server/market-protocol.ts';
import {deviceKey,fingerprint,sealResult,verifyResult} from './legacy-dispatch/agent-mail-signature.ts';
import {runAuthorized} from './legacy-dispatch/agent-mail-execute.ts';

function fixture(t:TestContext,text='【交付】\n结果是 5'){
 const root=mkdtempSync(join(realpathSync(tmpdir()),'execute-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const work=join(root,'mini');mkdirSync(work,{mode:0o700});
 const chRoot=join(root,'market'),job=randomUUID(),handoff=randomUUID(),head='1'.repeat(40);
 const anchor='a'.repeat(40),confirmedAt=Date.now(),signal=new AbortController().signal;
 const raw=JSON.stringify({title:'算数',version:1,body:'3+2',references:[],materials:[],files:[],mailAuthorization:'host-only'});
 const a={tool:'codex' as const,head,job,handoff,authorizationId:randomUUID(),digest:digest(raw),confirmedAt,expiresAt:confirmedAt+7200000};
 const rows:SignedEvent[]=[{sha:head,parent:anchor,verified:true,actor:31,login:'test',at:new Date().toISOString(),
  event:{contract,job,handoff,kind:'publish',operation:randomUUID(),attempt:0,target:31,message:'算数',digest:a.digest}}];
 const sent:string[]=[];
 const ch={
  connection:{publisher:31,anchor,login:'test',repo:'test/market',repositoryId:'test'},
  async verify(){},async activation(){return confirmedAt-60000;},async jobs():Promise<string[]>{throw Error('NO_LIST');},
  async read(id:string){assert.equal(id,job);return structuredClone(rows);},
  async download(row:SignedEvent){assert.equal(row.sha,head);return raw;},
  async append(event:MarketEvent,parent:string,data?:string,beforeCommit?:()=>void){
   beforeCommit?.();
   const sha=digest(event.operation).slice(0,40);
   assert.equal(parent,rows.at(-1)?.sha);
   rows.push({event,parent,sha,actor:31,login:'test',verified:true,at:new Date().toISOString()});
   if(data)sent.push(data);
   return sha;
  }
 };
 const response=join(root,'synthetic-output');
 writeFileSync(response,text);
 let opens=0;
 const tool={verify(){},async open(){
  opens++;
  return {executable:process.execPath,args:['-e',`
   const input=require('fs').readFileSync(0,'utf8');
   if(input.includes('host-only')||JSON.parse(input).body!=='3+2')process.exit(2);
   process.stdout.write(require('fs').readFileSync(process.argv[1]));
  `,response],async close(){}};
 }};
 const runner=miniRunner(work,{codex:tool,qoder:tool});
 const sign=(data:string,claim:string,startedAt:number,endedAt:number)=>{
  assert.equal(claim,rows[1]!.sha);assert(startedAt>=confirmedAt&&endedAt>=startedAt);
  return JSON.stringify({...JSON.parse(data),proof:'synthetic'});
 };
 return {ch,rows,a,runner,tool,signal,sign,sent,chRoot,opens:()=>opens};
}
test('A05–A10 verified directed single job starts once and seals exact final text with claim and interval',async t=>{
 const f=fixture(t);
 const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
 assert.equal(result.status,'delivered');assert.equal(result.head,f.rows.at(-1)!.sha);
 assert.deepEqual(f.rows.map(r=>r.event.kind),['publish','claim','start','progress','deliver']);
 const data=JSON.parse(f.sent[0]!);
 assert.equal(data.body,'结果是 5');assert.equal(data.kind,'final');assert.deepEqual(data.files,[]);
 assert.equal(data.proof,'synthetic');assert.equal(digest(f.sent[0]!),f.rows.at(-1)!.event.digest);
 await assert.rejects(runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign));
 assert.equal(f.opens(),1);assert.equal(f.sent.length,1);
});

test('invalid activation, target, history, digest and source bytes never claim',async t=>{
 for(const issue of ['early','open','other','signature','grant','download','revoked']){
  const f=fixture(t),row=f.rows[0]!;
  if(issue==='early')f.ch.activation=async()=>Date.now()+100000;
  if(issue==='open')row.event.target=null;
  if(issue==='other')row.event.target=32;
  if(issue==='signature')row.verified=false;
  if(issue==='grant')f.a.digest='f'.repeat(64);
  if(issue==='download')f.ch.download=async()=>'[]';
  const check=async()=>{if(issue==='revoked')throw Error('revoked');};
  await assert.rejects(runAuthorized(f.ch,f.chRoot,f.runner,f.a,check,f.signal,f.sign));
  assert.equal(f.rows.length,1);assert.equal(f.opens(),0);
 }
});
test('market stop observed just before spawn is acknowledged only after local cleanup',async t=>{
 const f=fixture(t),open=f.tool.open;
 f.tool.open=async()=>{
  const prepared=await open();
  const prior=f.rows.at(-1)!;
  await f.ch.append({...prior.event,kind:'stop',operation:randomUUID(),message:'撤销'},prior.sha);
  return prepared;
 };
 const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
 assert.equal(result.status,'stopped');
 assert.deepEqual(f.rows.map(r=>r.event.kind),['publish','claim','start','stop','stopped']);
 assert.equal(f.sent.length,0);
});
test('A08 failed process and oversized signed bodies only record a block',async t=>{
 for(const invalid of ['exit','size','changed']){
  const f=fixture(t);
  if(invalid==='exit')f.tool.open=async()=>({executable:process.execPath,args:['-e','process.exit(2)'],async close(){}});
  const sign=invalid==='size'?()=>JSON.stringify({proof:'z'.repeat(980000)}):()=>JSON.stringify({body:'wrong'});
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,sign);
  assert.equal(result.status,'blocked');
  assert.equal(f.rows.at(-1)!.event.kind,'blocked');assert.equal(f.sent.length,0);
 }
});
test('A09 lost acknowledgment after claim, start or delivery never replays, no phantom block',async t=>{
 for(const lost of ['claim','start','deliver']){
  const f=fixture(t),append=f.ch.append;
  f.ch.append=async(...args)=>{
   const sha=await append(...args);
   if(args[0].kind===lost)throw Error('offline');
   return sha;
  };
  await assert.rejects(runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign),/UNKNOWN/);
  await assert.rejects(runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign));
  assert.equal(f.rows.at(-1)!.event.kind,lost);assert.equal(f.opens(),lost==='deliver'?1:0);
  assert.equal(f.sent.length,lost==='deliver'?1:0);
  assert.throws(()=>f.runner.reserve({...f.a,authorizationId:randomUUID()}),/BUSY/);
 }
});

function attachment(name:string,bytes:Buffer){
 return {name,base64:bytes.toString('base64'),sha256:digest(bytes),sizeBytes:bytes.length};
}
const packet={contract:'aurora.delivery/1',title:'核算',summary:'首轮校验',kind:'stage',body:'阶段记录',
 files:[attachment('首批.csv',Buffer.from('编号,金额\n1,5')),attachment('sample.bin',Buffer.from([0,255,13,10]))]};
test('A10 explicit stage and final packages sign the original bytes in manifest order',async t=>{
 for(const kind of ['stage','final']){
  const f=fixture(t,JSON.stringify({...packet,kind})+'\n');
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
  assert.equal(result.status,'delivered');assert.equal(result.kind,kind);
  const data=JSON.parse(f.sent[0]!);
  assert.deepEqual(data,{title:'核算',summary:'首轮校验',kind,body:'阶段记录',files:packet.files,proof:'synthetic'});
  assert.equal(digest(f.sent[0]!),f.rows.at(-1)!.event.digest);
 }
});
test('A10 other plain text and JSON remain byte-for-byte final text',async t=>{
 for(const text of ['说明中提到 aurora.delivery/1 和暂停。\r\n','{"contract":"other/1","answer":42}\n']){
  const f=fixture(t,'【交付】\n'+text);
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
  assert.equal(result.status,'delivered');
  const sent=JSON.parse(f.sent[0]!);assert.equal(sent.kind,'final');assert.equal(sent.body,text);assert.deepEqual(sent.files,[]);
 }
});

function outputOf(f:ReturnType<typeof fixture>){
 return join(f.chRoot,digest(JSON.stringify(f.ch.connection)),f.a.job,'output-'+f.a.head);
}
test('A10 malformed envelopes, extra authority, invalid or incomplete attachments never reach signing',async t=>{
 const raw=JSON.stringify(packet),file=packet.files[0]!;
 const encode=(patch:object)=>JSON.stringify({...packet,...patch});
 const badFile=(patch:object)=>encode({files:[{...file,...patch}]});
 for(const [label,text] of Object.entries({
  padded:encode({contract:' aurora.delivery/1'}),omitted:encode({contract:undefined}),
  invalidVersion:encode({contract:'aurora.delivery/2'}),nested:JSON.stringify({wrapper:packet}),partial:raw.slice(0,-1),
  mixed:raw+'\nother',duplicate:raw.replace('"title":','"ti\\u0074le":"fake","title":'),
  fakeGrant:encode({mailAuthorization:{tool:'qoder'}}),fakeProof:encode({mailResult:{}}),nestedProof:badFile({claim:'invalid'}),
  missing:badFile({base64:undefined}),corrupt:badFile({sha256:'0'.repeat(64)}),size:badFile({sizeBytes:999}),
  padding:badFile({base64:file.base64+'='}),reserved:badFile({name:'Delivery.JSON'}),path:badFile({name:'../outside'}),
  windowsPath:badFile({name:'C:\\outside'}),
  mixedCase:encode({files:[file,{...file,name:file.name.toUpperCase()}]}),
  duplicateName:encode({files:[{...file,name:'e\u0301.csv'},{...file,name:'é.csv'}]}),
  count:encode({files:Array.from({length:65},(_,i)=>({...file,name:'a'+i}))}),
  oversized:encode({files:[attachment('x',Buffer.alloc(700001))]}),invalidKind:encode({kind:'progress'}),
  emptyBody:encode({body:' '}),missingList:encode({files:undefined})
 })){
  const f=fixture(t,text);
  let signs=0;
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,(...args)=>{signs++;return f.sign(...args);});
  assert.equal(result.status,'blocked',label);assert.equal(signs,0,label);assert.equal(f.sent.length,0,label);
  assert.deepEqual(readdirSync(outputOf(f)),[],label);
 }
});
test('A10 byte and file limits are inclusive, and unlisted leftovers stay local',async t=>{
 const files=Array.from({length:64},(_,i)=>attachment('x'+i,Buffer.alloc(i===0?700000:0)));
 const f=fixture(t,JSON.stringify({...packet,kind:'final',files}));
 const open=f.tool.open;
 f.tool.open=async()=>{writeFileSync(join(outputOf(f),'private'),'never send');return open();};
 const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
 assert.equal(result.status,'delivered');assert.equal(JSON.parse(f.sent[0]!).files.length,64);
 assert(!f.sent[0]!.includes('private'));
});
test('A10 changing a materialized attachment before sealing blocks delivery',async t=>{
 const f=fixture(t,JSON.stringify(packet)),download=f.ch.download;
 f.ch.download=async row=>{
  if(existsSync(join(outputOf(f),'delivery.json')))writeFileSync(join(outputOf(f),'sample.bin'),'changed');
  return download(row);
 };
 const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
 assert.equal(result.status,'blocked');assert.equal(f.sent.length,0);
});

test('A10 device signatures verify the stage and attachment bytes exactly',async t=>{
 const f=fixture(t,JSON.stringify(packet)),key=deviceKey();
 const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,
  (raw,claim,start,end)=>sealResult(key,f.a.authorizationId,f.a.handoff,raw,claim,start,end));
 assert.equal(result.status,'delivered');assert.equal(result.kind,'stage');
 verifyResult(f.sent[0]!,f.rows.at(-1)!,f.rows,{...f.a,device:fingerprint(key.publicKey),publisher:31,root:f.ch.connection.anchor},key.publicKey);
});
test('A07 outstanding clarification and signed pause preserve the reason and prevent delivery',async t=>{
 for(const kind of ['clarify','paused'] as const){
  const f=fixture(t,JSON.stringify(packet)),open=f.tool.open;
  f.tool.open=async()=>{
   const p=await open(),last=f.rows.at(-1)!;
   await f.ch.append({...last.event,kind,operation:randomUUID(),message:'请核对'},last.sha);
   return p;
  };
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
  assert.equal(result.status,'blocked');assert.equal(f.sent.length,0);
  const receipt=f.rows.at(-1)!.event;
  assert.equal(receipt.kind,'blocked');assert.match(receipt.message,kind==='clarify'?/澄清/:/暂停/);
 }
});

test('A10 declared files cannot overwrite links and signed packages must stay below 980000 bytes',async t=>{
 for(const mode of ['hardlink','symlink','limit']){
  const f=fixture(t,JSON.stringify(packet)),open=f.tool.open;
  const target=join(f.chRoot,'..','held');
  writeFileSync(target,'retained');
  f.tool.open=async()=>{
   if(mode!=='limit')(mode==='hardlink'?linkSync:symlinkSync)(target,join(outputOf(f),'sample.bin'));
   return open();
  };
  let signs=0;
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,raw=>{
   signs++;
   const body=JSON.parse(raw),empty=JSON.stringify({...body,proof:''});
   return JSON.stringify({...body,proof:'a'.repeat(980000-Buffer.byteLength(empty))});
  });
  assert.equal(result.status,'blocked');assert.equal(f.sent.length,0);assert.equal(signs,Number(mode==='limit'));
  assert.equal(readFileSync(target,'utf8'),'retained');
 }
});

test('A10 only the first explicit delivery line is stripped, preserving all body bytes',async t=>{
 const body='  第一点\r\n\r\n第二点  \n';
 for(const [line,kind] of [['【阶段交付】\r\n','stage'],['【交付】\n','final']] as const){
  const f=fixture(t,line+body);
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
  assert.equal(result.status,'delivered');assert.equal(result.kind,kind);
  const data=JSON.parse(f.sent[0]!);
  assert.equal(data.body,body);assert.equal(data.kind,kind);
 }
});
test('A10 unmarked output, progress, questions, refusal and mixed markers cannot be signed',async t=>{
 for(const text of ['已开始处理，稍后提交。','需要澄清。','无法完成。','{"answer":5}',
  '【进展】\n核对中','【提问】\n哪个版本？','【婉拒】\n超出范围','说明\n【交付】\n结果',
  '【交付】结果','【阶段交付】\n \r\n','【交付】\n【进展】核对中',
  '【交付】\n正文\n【交付】\n重复','【阶段交付】\n【交付】\n正文',
  '【交付】\n结果见附件。','【交付】\nhttps://example.org/file',
  '【交付】\n进度：核对中',JSON.stringify({...packet,body:'【提问】哪个版本？'})]){
  const f=fixture(t,text);
  let signs=0;
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,(...args)=>{signs++;return f.sign(...args);});
  assert.equal(result.status,'blocked',text);assert.equal(signs,0);
  assert.equal(f.sent.length,0);assert.deepEqual(readdirSync(outputOf(f)),[]);
 }
});

test('A08 disabling the selected tool while the conditional write is waiting prevents commit',async t=>{
 for(const boundary of ['claim','start','deliver']){
  const f=fixture(t),append=f.ch.append;
  let disabled=false;
  f.ch.append=async (...args)=>{
   if(args[0].kind===boundary)disabled=true;
   return append(...args);
  };
  const guard=()=>{if(disabled)throw Error('revoked');};
  let unclaimed=false;
  await assert.rejects(runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>guard(),f.signal,f.sign,guard,undefined,claimed=>{unclaimed=!claimed;}));
  assert.equal(unclaimed,boundary==='claim');
  assert(!f.rows.some(x=>x.event.kind===boundary));
 }
});

test('A07 forward only an explicitly addressed single question in a blocked receipt, never as a delivery',async t=>{
 for(const body of ['请确认统计截止日？','a'.repeat(501),'请确认\n其他内容','【交付】不是问题','\u202e请确认']){
  const f=fixture(t,'【提问】\n'+body);
  const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
  assert.equal(result.status,'blocked');assert.equal(f.sent.length,0);
  const last=f.rows.at(-1)!.event;
  assert.equal(last.kind,'blocked');
  assert.equal(last.message.includes(body),body==='请确认统计截止日？');
  assert(!f.rows.some(r=>r.event.kind==='reply'));
 }
});
test('A07 a newly proposed version ends the old run without downloading or adopting the new request',async t=>{
 const f=fixture(t),open=f.tool.open;
 f.tool.open=async()=>{
  const p=await open(),last=f.rows.at(-1)!;
  await f.ch.append({...last.event,kind:'propose',target:31,handoff:randomUUID(),
   operation:randomUUID(),digest:'a'.repeat(64),message:'新版本'},last.sha);
  return p;
 };
 const result=await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign);
 assert.equal(result.status,'blocked');assert.equal(f.sent.length,0);
 assert.equal(f.rows.at(-1)!.event.handoff,f.a.handoff);
 assert.match(f.rows.at(-1)!.event.message,/新版/);
 assert(!f.rows.some(r=>r.event.kind==='adopt'));
});

test('Q05 no reservation for a revoked or expired head during the final read',async t=>{
 for(const mode of ['expired','taken','paused']){
  const f=fixture(t);
  let reserved=false;
  const read=f.ch.read;
  f.ch.read=async id=>{
   const rows=await read(id);
   if(mode==='expired')t.mock.timers.enable({apis:['Date'],now:f.a.expiresAt});
   if(mode==='taken')rows[0]!.sha='b'.repeat(40);
   return rows;
  };
  await assert.rejects(runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign,undefined,()=>{
   if(mode==='paused')throw Error('paused');reserved=true;
  }));
  t.mock.timers.reset();
  assert(!reserved);assert.equal(f.rows.length,1);assert.equal(f.opens(),0);
 }
});

test('Q07 Q08 timeout produces a block, no signed delivery or draft upload and no replay',async t=>{
 // Pin the clock before creating the publish event. Claim must never predate it.
 t.mock.timers.enable({apis:['Date'],now:Date.now()});
 const f=fixture(t);
 const marker=join(f.chRoot,'ready');
 const open=f.tool.open;
 f.tool.open=async()=>{
  const cmd=await open();
  cmd.args[1]+='require("fs").writeFileSync('+JSON.stringify(marker)+',"ready");setTimeout(()=>{},15000)';
  return cmd;
 };
 const grant={...f.a,plan:{priority:'high' as const,runMinutes:60}};
 const go=()=>runAuthorized(f.ch,f.chRoot,f.runner,grant,async()=>{},f.signal,f.sign);
 const result=go();
 for(let n=0;n<250&&!existsSync(marker);n++)await new Promise(r=>setTimeout(r,20));
 assert(existsSync(marker));t.mock.timers.tick(3600000);
 const receipt=await result;
 assert.equal(receipt.status,'blocked');assert.match(receipt.message,/执行超时.*没有可保留/);
 assert.deepEqual(f.rows.map(x=>x.event.kind),['publish','claim','start','blocked']);
 assert.deepEqual(f.sent,[]);
 await assert.rejects(go());assert.equal(f.opens(),1);
});

test('Q05 losing a verified head race frees the slot, a pause before claim leaves the original available',async t=>{
 for(const pause of [false,true]){
  const f=fixture(t),append=f.ch.append;
  f.ch.append=async(...args)=>{
   if(!pause&&args[0].kind==='claim'){
    args[3]?.();
    await append({...args[0],operation:randomUUID()},args[1]);throw Error('conflict');
   }
   return append(...args);
  };
  await assert.rejects(runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign,()=>{
   if(pause)throw Error('paused');
  }));
  assert.equal(f.opens(),0);
  f.runner.reserve({...f.a,authorizationId:randomUUID()}).release();
  if(pause)assert.equal((await runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign)).status,'delivered');
 }
});

test('Q05 expiry at reservation or tool refusal cannot strand a recovery marker before claim',async t=>{
 for(const fail of ['expiry','disabled']){
  const f=fixture(t);
  t.mock.timers.enable({apis:['Date'],now:Date.now()});
  let saved=false,cleared=false;
  if(fail==='disabled')f.tool.verify=()=>{throw Error('disabled');};
  await assert.rejects(runAuthorized(f.ch,f.chRoot,f.runner,f.a,async()=>{},f.signal,f.sign,undefined,()=>{
   saved=true;
   if(fail==='expiry')t.mock.timers.tick(7200000);
  },()=>{cleared=true;}));
  assert(!saved||cleared);assert.equal(f.opens(),0);assert.equal(f.rows.length,1);
  t.mock.timers.reset();
  f.tool.verify=()=>{}; // Both tools share this fixture adapter.
  f.runner.reserve({...f.a,tool:'qoder',authorizationId:randomUUID()}).release();
 }
});
