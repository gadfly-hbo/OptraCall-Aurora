import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mailBudget} from './legacy-dispatch/mail-budget.ts';
import {mailPump,shareQueries} from './legacy-dispatch/mail-pump.ts';
import type {MailTransport} from './legacy-dispatch/agent-mail-transport.ts';

function clock(t:import('node:test').TestContext){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'mail-limit-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 let time=1700000000000;
 const now=()=>time;
 return {now,open:()=>mailBudget(dir,now),advance:(ms:number)=>{time+=ms;}};
}
test('Q3 one rolling allowance across helper, Host, restart, minute, hour and day',t=>{
 const c=clock(t),a=c.open(),b=c.open();
 for(let i=0;i<20;i++){
  for(let k=0;k<6;k++)assert.ok((k%2?a:b).take('query'));
  assert.equal(b.take('query'),false);
  c.advance(60000);
 }
 assert.equal(c.open().take('query'),false);
 c.advance(40*60000);
 for(let j=0;j<40;j++){assert.ok(a.take('send'));c.advance(60000);}
 assert.equal(b.take('send'),false);
 assert.ok(b.take('query'));
 c.advance(86400000);
 a.identity({requests_per_minute:2,requests_per_hour:20,daily_send_quota:1});
 assert.ok(b.take('send'));
 assert.equal(a.take('query'),false);
 c.advance(60000);
 assert.equal(b.take('send'),false);
});
test('Q4 durable escalation, Retry-After, only one recovery probe',t=>{
 const c=clock(t),a=c.open();
 for(const minutes of [5,15,30,65,65]){
  a.limit();
  assert.equal(c.open().status()?.until,c.now()+minutes*60000);
  assert.equal(a.take('identity'),false);
  c.advance(minutes*60000);
  assert.equal(a.take('query'),false);
  assert.ok(c.open().take('identity'));
  assert.equal(a.take('identity'),false);
 }
 a.limit(123);
 c.advance(123000);
 assert.ok(a.take('identity'));
 a.identity(undefined);
 assert.ok(a.take('query'));
});
test('Q1/Q2 one subscription and one inbox snapshot across channels, 24h idle, burst and trailing event',async t=>{
 const c=clock(t);
 let lists=0,ids=0,watches=0,signals=0,event=()=>{};
 const raw={me:async()=>{ids++;return 'a@example.org';},list:async(_:string,since:number)=>{
  assert.equal(since,50);lists++;return [];
 },watch:async(signal:AbortSignal,fn:()=>void)=>{
  watches++;event=fn;await new Promise<void>(ok=>signal.addEventListener('abort',()=>ok()));
 }} as unknown as MailTransport;
 const {mail,round}=shareQueries(raw);
 const pump=mailPump(mail,()=>signals++,c.now);
 const tick=async()=>{
  pump.listen(true);
  if(pump.due())await round(50,async()=>{
   await Promise.all([mail.me(),mail.me()]);
   await mail.list('inbox',90);await mail.list('inbox',50);
  });
 };
 for(let i=0;i<1440;i++){await tick();c.advance(60000);}
 assert.deepEqual([watches,ids,lists],[1,96,96]);
 for(let i=0;i<100;i++)event();
 await tick();event();await tick();await tick();
 assert.equal(lists,98);
 assert.ok(signals<=4);
 pump.listen(false);
});

test('Q1 a running receiver still checks for stop without a push and without send credits',t=>{
 const c=clock(t);
 let readBlocked=false;
 const raw={delay:(send=false)=>readBlocked||send?{until:c.now()+60000,notice:'wait',provider:false}:undefined} as MailTransport;
 const p=mailPump(raw,()=>{},c.now);
 p.listen(true);
 const core={work:()=>false,supervise:()=>true};
 assert(p.remote(p.due(),core));
 c.advance(1500);assert(!p.remote(p.due(),core));
 c.advance(58500);assert(p.remote(p.due(),core));
 c.advance(60000);readBlocked=true;assert(!p.remote(p.due(),core));
 p.listen(false);
});

test('Q3 when a safe exchange cannot fit, background access stops until manual recheck',t=>{
 const c=clock(t),a=c.open();
 for(const requests_per_minute of [2,5]){
  a.identity({requests_per_minute});
  assert.match(c.open().schedule()?.notice??'',/不足.*暂停自动检查/);
  c.advance(3600000);
  assert.equal(a.schedule()?.suspended,true);
  assert.ok(a.take('identity'));
  a.identity({requests_per_minute:10});
  assert.equal(a.schedule(),undefined);
 }
});

test('Q3 explicit zero stops automatic access, only user confirmation can probe after that window',t=>{
 for(const [key,window] of [['requests_per_minute',60000],['requests_per_hour',3600000]] as const){
  const c=clock(t),a=c.open();
  assert(a.take('identity'));
  a.identity({[key]:0});
  assert.equal(a.take('manual'),false);
  c.advance(window);
  assert.equal(a.take('identity'),false);
  assert.equal(a.take('query'),false);
  assert.equal(a.schedule()?.suspended,true);
  assert(c.open().take('manual'));
  assert.equal(a.take('manual'),false);
  a.identity({[key]:10});
  assert.ok(c.open().take('query'));
 }
});

test('PL02 interactive login can recover after an unauthenticated identity probe, respecting all limits',t=>{
 const c=clock(t),a=c.open();
 a.limit(300);
 c.advance(299999);assert(!a.take('login'));
 c.advance(1);assert(!a.take('login'));
 assert(a.take('manual'));assert(!a.take('login'));
 c.advance(60000);assert(a.take('login'));assert(!c.open().take('login'));
 a.identity(undefined);
 assert(a.take('manual'));
 a.identity({requests_per_minute:0});
 c.advance(61000);assert(!a.take('login'));
});
