import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {realpathSync,mkdtempSync,rmSync,writeFileSync,readFileSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {contract,digest,type MarketEvent,type SignedEvent} from '../../src/server/market-protocol.ts';
import {marketAgent} from '../../src/server/market-agent.ts';

function fixture(t:import('node:test').TestContext){
 const root=mkdtempSync(join(realpathSync(tmpdir()),'agent-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const job=randomUUID(),anchor='1'.repeat(40),handoff=randomUUID();
 const rows:SignedEvent[]=[],payloads=new Map<string,string>();
 let now=Date.now();
 const time=()=>now,since=now-60000;
 const ch={
  connection:{publisher:31,repositoryId:'R_abc',repo:'test/market',anchor,login:'example'},
  async verify(){},async activation(){return since;},async jobs(){return [job];},
  async read(){return structuredClone(rows);},async download(r:SignedEvent){return payloads.get(r.sha)!;},
  async append(event:MarketEvent,parent:string,data?:string){
   assert.equal(parent,rows.at(-1)?.sha??anchor);
   const sha=digest(event.operation).slice(0,40);
   rows.push({event,actor:31,login:'example',at:new Date(now).toISOString(),sha,parent,verified:true});
   if(data)payloads.set(sha,data);
   return sha;
  },
 };
 const source=JSON.stringify({title:'sample',version:1,body:'compute',references:[],materials:[],
  files:[{name:'input.txt',sizeBytes:1,base64:'NQ==',sha256:digest('5')}]});
 const publish=(target:number|null=null)=>ch.append({contract,job,operation:randomUUID(),handoff,kind:'publish',attempt:0,target,message:'sample',digest:digest(source)},anchor,source);
 const agent=(name='one')=>marketAgent(ch,join(root,name),time);
 return {root,job,rows,agent,ch,publish,payloads,source,advance:(ms=86400001)=>{now+=ms;}};
}
test('agent discovery checks activation, active target and signature',async t=>{
 const f=fixture(t),a=f.agent();const head=await f.publish(31);
 assert.deepEqual((await a.list()).map(x=>x.head),[head]);
 const row=f.rows[0]!;row.event.target=95;assert.deepEqual(await a.list(),[]);
 row.event.target=null;row.at=new Date(0).toISOString();assert.deepEqual(await a.list(),[]);
 row.at=new Date().toISOString();row.verified=false;await assert.rejects(a.list());
});
test('agent claims once and resumes the exact operation after lost acknowledgment',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const first=f.ch.append;let lost=true;
 f.ch.append=async(...args)=>{const sha=await first(...args);if(lost){lost=false;throw Error('offline');}return sha;};
 await assert.rejects(a.act('codex','claim',f.job,head),/UNKNOWN/);
 const own=await f.agent().status('codex',f.job);
 assert(own.owned);assert.equal(f.rows.length,2);assert.deepEqual(await a.list(),[]);
 assert.equal((await a.status('qoder',f.job)).owned,false);
 await assert.rejects(f.agent('other').act('codex','start',f.job,own.head));
 await assert.rejects(a.act('codex','claim',f.job,head));
 await a.act('codex','start',f.job,own.head);
 assert.equal(f.rows.length,3);
});
test('agent rejects wrong target, stale head and changed package before writing',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish(41);
 await assert.rejects(a.act('qoder','claim',f.job,head));
 f.rows[0]!.event.target=null;
 await assert.rejects(a.act('qoder','claim',f.job,'3'.repeat(40)));
 f.payloads.set(head,'{}');
 await assert.rejects(a.act('qoder','claim',f.job,head));
 assert.equal(f.rows.length,1);
});
test('agent confirms pinned input and explicit original files, tracks execution, lease and stop',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const claim=await a.act('qoder','claim',f.job,head);
 assert.equal(readFileSync(join(claim.input!,'file-1'),'utf8'),'5');
 assert.equal(readFileSync(join(claim.input!,'request.json'),'utf8'),f.source);
 let s=await a.act('qoder','start',f.job,claim.head);
 for(const step of ['progress','blocked','unblocked','paused','resumed','renew'] as const){
  s=await a.act('qoder',step,f.job,s.head,'sample');
 }
 const stop=await f.ch.append({...f.rows.at(-1)!.event,operation:randomUUID(),kind:'stop'},s.head);
 await assert.rejects(a.act('qoder','progress',f.job,stop,'late'));
 const stopped=await a.act('qoder','stopped',f.job,stop,'stopped');
 assert.equal(stopped.owned,false);assert(!stopped.input);
 const history=await a.issueHistory('qoder',f.job,f.rows[0]!.event.handoff);
 assert.equal(history.active,false);assert.equal(history.receipts.at(-1)?.event.kind,'stopped');
 assert.equal((await a.issueHistory('codex',f.job,f.rows[0]!.event.handoff)).receipts.length,0);
});
test('agent refuses expired lease and corrupted file within a signed package',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const bad=f.source.replace('NQ==','Ng==');
 f.rows[0]!.event.digest=digest(bad);f.payloads.set(head,bad);
 await assert.rejects(a.act('qoder','claim',f.job,head));
 f.payloads.set(head,f.source);f.rows[0]!.event.digest=digest(f.source);
 const v=await a.act('qoder','claim',f.job,head);
 f.advance();await assert.rejects(a.act('qoder','start',f.job,v.head));
});
test('agent retries only the exact pending intent at the original parent',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const append=f.ch.append;f.ch.append=async()=>{throw Error('not sent');};
 await assert.rejects(a.act('codex','claim',f.job,head),/UNKNOWN/);
 f.ch.append=append;const original=(await a.status('codex',f.job)).pending!;
 await assert.rejects(a.act('codex','claim',f.job,head),/PENDING/);
 await assert.rejects(a.act('codex','retry',f.job,head,randomUUID()));
 await a.act('codex','retry',f.job,head,original.operation);
 assert.equal(f.rows.at(-1)?.event.operation,original.operation);
});
test('agent uploads only nominated originals, protects unknown delivery and refuses cross-job links',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const v=await a.act('codex','claim',f.job,head);
 const {output,head:start}=await a.act('codex','start',f.job,v.head);
 const result=join(output!,'delivery.json');
 const file=join(output!,'ok.txt');
 const specify=(files:string[])=>writeFileSync(result,JSON.stringify({title:'result',kind:'final',summary:'ok',body:'5',files}));
 writeFileSync(file,'5');symlinkSync(file,join(output!,'link'));writeFileSync(join(output!,'exclude.txt'),'omit');
 for(const files of [['link'],['../ok.txt'],['ok.txt','ok.txt'],['delivery.json']]){
  specify(files);await assert.rejects(a.act('codex','deliver',f.job,start));
 }
 specify(['ok.txt']);
 const append=f.ch.append;f.ch.append=async()=>{throw Error('offline');};
 await assert.rejects(a.act('codex','deliver',f.job,start),/UNKNOWN/);
 const pending=(await a.status('codex',f.job)).pending!;
 writeFileSync(file,'different');f.ch.append=append;
 const done=await a.act('codex','retry',f.job,start,pending.operation);
 const sent=JSON.parse(f.payloads.get(done.head)!);
 assert.deepEqual(sent.files,[{name:'ok.txt',sha256:digest('5'),base64:'NQ==',sizeBytes:1}]);
 writeFileSync(file,'5'); await assert.rejects(a.act('codex','deliver',f.job,done.head));
});
test('agent explicitly adopts new requirements in a fresh folder',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const v=await a.act('codex','claim',f.job,head);
 const s=await a.act('codex','start',f.job,v.head);
 const next=f.source.replace('compute','changed');
 const offer=await f.ch.append({...f.rows[0]!.event,attempt:1,target:31,handoff:randomUUID(),kind:'propose',operation:randomUUID(),digest:digest(next)},s.head,next);
 await assert.rejects(a.act('codex','deliver',f.job,offer));
 const adopted=await a.act('codex','adopt',f.job,offer);
 await a.act('codex','progress',f.job,adopted.head,'new version only');
 const history=await a.issueHistory('codex',f.job,f.rows[0]!.event.handoff);
 assert.equal(history.active,false);
 assert.deepEqual(history.receipts.map(r=>r.event.kind),['claim','start','adopt']);
 assert.deepEqual((await a.issueHistory('codex',f.job,f.rows.at(-1)!.event.handoff)).receipts.map(r=>r.event.kind),['progress']);
 assert.notEqual(adopted.output,s.output);assert.equal(readFileSync(join(adopted.input!,'request.json'),'utf8'),next);
});
test('agent will not continue on rolled-back history or race a changed head',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const own=await a.act('codex','claim',f.job,head);
 const current=await a.act('codex','start',f.job,own.head);
 await assert.rejects(a.act('codex','progress',f.job,own.head));
 assert(current.started);f.rows.pop();
 await assert.rejects(a.status('codex',f.job));
});
test('agent CLI refuses unsupported commands and unavailable routes without account output',async()=>{
 const {spawnSync}=await import('node:child_process');
 for(const args of [['guest','list'],['codex','publish'],['codex','list']]){
  const result=spawnSync(process.execPath,['src/server/market-agent-cli.ts',...args],{env:{AURORA_MARKET_CONNECTION:''},encoding:'utf8'});
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');assert.match(result.stderr,/^(USAGE|NOT_CONFIGURED)\n$/);
 }
});
test('near-limit escaped delivery survives unknown write and reopens from the journal',async t=>{
 const f=fixture(t),a=f.agent(),v=await a.act('codex','claim',f.job,await f.publish());
 const start=await a.act('codex','start',f.job,v.head);
 writeFileSync(join(start.output!,'delivery.json'),JSON.stringify({title:'full',kind:'final',summary:'',body:'"'.repeat(390000),files:[]}));
 f.ch.append=async()=>{throw Error('unconfirmed');};
 await assert.rejects(a.act('codex','deliver',f.job,start.head),/UNKNOWN/);
 assert.equal((await a.status('codex',f.job)).pending?.kind,'deliver');
});

test('agent reserves time before signed expiry, even for a pending renew',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const v=await a.act('codex','claim',f.job,head);
 f.ch.append=async()=>{throw Error('offline');};
 await assert.rejects(a.act('codex','renew',f.job,v.head),/UNKNOWN/);
 f.advance(86400000-500);
 const pending=(await a.status('codex',f.job)).pending!;
 await assert.rejects(a.act('codex','retry',f.job,v.head,pending.operation),/LEASE_ENDING/);
 assert.equal(f.rows.length,2);
});
test('late validation rejects a write after slow material retrieval',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const v=await a.act('codex','claim',f.job,head),download=f.ch.download;
 f.ch.download=async r=>{f.advance(86400000-500);return download(r);};
 await assert.rejects(a.act('codex','start',f.job,v.head),/LEASE_ENDING/);
 assert.equal(f.rows.length,2);
});
test('agent refuses delivery content the publisher could reject or decode differently',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const v=await a.act('codex','claim',f.job,head);
 const s=await a.act('codex','start',f.job,v.head);
 const bad='bad\x7f.txt';writeFileSync(join(s.output!,bad),'ok');
 for(const invalid of [{body:'\ufeffbody'},{body:'\ud800'},{summary:'\udfff'},{title:'\udfff'},{title:'\0x'},{files:[bad]}]){
  writeFileSync(join(s.output!,'delivery.json'),JSON.stringify({title:'ok',kind:'final',body:'ok',summary:'ok',files:[],...invalid}));
  await assert.rejects(a.act('codex','deliver',f.job,s.head),/MARKET_CONFLICT/);
  assert.equal(f.rows.length,3);
 }
});

test('agent rechecks lease after the channel resolves its exact ref',async t=>{
 const f=fixture(t),a=f.agent(),head=await f.publish();
 const v=await a.act('codex','claim',f.job,head);
 const channel:import('../../src/server/market-github.ts').AgentChannel=f.ch;
 channel.append=async(_event,_parent,_data,guard)=>{
  f.advance(86400000-500);guard?.();throw Error('would have sent');
 };
 await assert.rejects(a.act('codex','renew',f.job,v.head),/LEASE_ENDING/);
 assert.equal(f.rows.length,2);
});

test('worker identity is independent of the signed publisher and cannot steal a directed ticket',async t=>{
 const f=fixture(t),head=await f.publish(72);
 const external=(id:number)=>{
  const worker={...f.ch,actor:{id,login:'worker-'+id},async append(...args:Parameters<typeof f.ch.append>){
   const sha=await f.ch.append(...args);const row=f.rows.at(-1)!;row.actor=id;row.login='worker-'+id;return sha;
  }};
  return marketAgent(worker,join(tRoot,'external'));
 };
 const tRoot=realpathSync(mkdtempSync(join(tmpdir(),'market-identity-')));
 t.after(()=>rmSync(tRoot,{recursive:true,force:true}));
 assert.deepEqual(await external(71).list(),[]);
 await assert.rejects(external(71).act('codex','claim',f.job,head));
 const a=external(72);assert.equal((await a.list()).length,1);
 const claim=await a.act('codex','claim',f.job,head);
 assert.equal(claim.owned,true);assert.equal(f.rows[1]!.actor,72);
 await assert.rejects(external(71).act('codex','start',f.job,claim.head));
 await a.act('codex','start',f.job,claim.head);
});

test('a job-scoped app may only take the named signed directed offer',async t=>{
 const f=fixture(t),head=await f.publish();
 const ch:import('../../src/server/market-github.ts').AgentChannel=f.ch;
 ch.scopedJob=f.job;
 const w=f.agent();
 assert.deepEqual(await w.list(),[]);
 await assert.rejects(w.act('external','claim',f.job,head));
 f.rows[0]!.event.target=31;
 ch.scopedJob=randomUUID();
 await assert.rejects(w.act('external','claim',f.job,head));
 ch.scopedJob=f.job;
 assert.equal((await w.act('external','claim',f.job,head)).owned,true);
});

import {releaseFile,type Exportable} from '../../src/server/agent-mail-release.ts';
import type {FileRelease} from '../../src/shared/agent-mail-access.ts';

test('S67 missed first expiry, refusal, release, acknowledgment loss and reopen do not revive the worker',async t=>{
 const f=fixture(t),a=f.agent('agent-mail-market'),job=f.job;
 const claim=await a.act('codex','claim',job,await f.publish(31));
 const start=await a.act('codex','start',job,claim.head);
 const {head}=await a.act('codex','blocked',job,start.head,'local');
 const notice=randomUUID(),report:Exportable={id:randomUUID(),notice,name:'result.md',target:randomUUID(),size:1,
  stage:true,sha:digest('A'),at:new Date().toISOString(),retained:{tool:'codex',job,head,notice}};
 const mini:FileRelease[]=[],book:FileRelease[]=[],mail=new Map<string,object>();
 let lostDecision=false;
 let audience='private · @owner',value='A';
 const ch={...f.ch,async audience(){return audience;},async append(event:MarketEvent,parent:string,data?:string,before?:()=>void){
  before?.();return f.ch.append(event,parent,data);
 }};
 const command=(rows:FileRelease[],action:string,choice:Record<string,unknown>={})=>releaseFile(f.root,ch,{
  book:rows===book,rows,reports:rows===book?[]:[report],guard(){},save(){},bytes:()=>Buffer.from(value),
  async send(k,id,v){mail.set(k+id,structuredClone(v));if(lostDecision&&k==='oneDecision')throw Error('lost decision');},async read<T>(k:string,id:string){return structuredClone(mail.get(k+id)) as T;}
 },{action,job,notice,...choice});
 async function request(){
  await command(mini,'inspectFile',{selection:report.id});
  const selection=mini.at(-1)!.offer.request;
  await command(mini,'requestFile',{selection,confirmed:true});return selection;
 }
 await request();mini[0]!.offer.until=0;
 const first=await request();
 await command(book,'pollFile');assert.equal(book[0]?.offer.sequence,2);
 await command(book,'decideFile',{selection:first,allow:false});
 await command(mini,'sendFile',{selection:first});assert.equal(mini.at(-1)?.state,'declined');
 const selection=await request();await command(book,'pollFile');lostDecision=true;
 await assert.rejects(command(book,'decideFile',{selection,allow:true}),/lost decision/);
 assert.equal(book.at(-1)?.state,'approving');
 value='B';await assert.rejects(command(mini,'sendFile',{selection}));
 value='A';audience+=' @new';await assert.rejects(command(mini,'sendFile',{selection}));
 audience='private · @owner';assert.equal(f.rows.at(-1)?.sha,head);
 const append=ch.append;ch.append=async(...args)=>{await append(...args);throw Error('lost');};
 await assert.rejects(command(mini,'sendFile',{selection}));assert.equal(mini.at(-1)?.state,'sending');
 const receipt=f.rows.at(-1)!,original=structuredClone(receipt);
 receipt.event.digest=digest('wrong');
 await assert.rejects(command(mini,'sendFile',{selection}));
 await assert.rejects(command(book,'pollFile'));
 receipt.event.digest=original.event.digest;
 const data=f.payloads.get(receipt.sha)!;
 f.payloads.set(receipt.sha,'wrong');
 await assert.rejects(command(mini,'sendFile',{selection}));
 f.payloads.set(receipt.sha,data);
 receipt.parent='b'.repeat(40);await assert.rejects(command(mini,'sendFile',{selection}));
 receipt.parent=original.parent;
 assert.equal(mini.at(-1)?.state,'sending');
 await command(structuredClone(mini),'sendFile',{selection});
 await command(mini,'sendFile',{selection});
 assert.equal(mini.at(-1)?.state,'sent');
 assert.deepEqual(f.rows.map(r=>r.event.kind),['publish','claim','start','blocked','deliver']);
 const body=JSON.parse(f.payloads.get(f.rows.at(-1)!.sha)!);
 assert.equal(body.files.length,1);assert.equal(body.files[0].base64,'QQ==');
 ch.append=append;lostDecision=false;report.sha=digest('B');value='B';
 const second=await request();await command(book,'pollFile');
 assert.equal(book.at(-2)?.state,'sent');assert.equal(book.at(-1)?.offer.request,second);
 await command(book,'decideFile',{selection:second,allow:true});
 await command(mini,'sendFile',{selection:second});
 mail.clear();await command(book,'pollFile');
 assert.equal(book.at(-1)?.state,'sent');assert.equal(f.rows.length,6);
});
