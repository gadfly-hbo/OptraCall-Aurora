import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {deviceFile} from '../../src/server/agent-mail-private.ts';
import {mailDevice} from './legacy-dispatch/agent-mail-device.ts';
import {deviceKey} from './legacy-dispatch/agent-mail-signature.ts';
import {digest} from '../../src/server/market-protocol.ts';

test('A02 a stale window cannot grant a new pair access under the same market login',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-mail-pair-')));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const sender='book@example.org',scope='test',login='owner';
 const route={repo:'owner/test',publisher:7,login,repositoryId:'R_test',anchor:'a'.repeat(40)};
 const peer={v:1,market:digest(JSON.stringify(route)),login,email:'mini@example.org',key:deviceKey().publicKey};
 let publishes=0;
 const host=()=>{
  deviceFile(root,'devices').set({scope,key:deviceKey(),pair:{role:'book',peer,sender,at:Date.now()},
   enabled:{codex:0,qoder:0},paused:false,message:'',last:null,out:[],seen:{}});
  return mailDevice(root,scope,{AURORA_MARKET_CONNECTION:JSON.stringify(route)},
   {publish:async()=>{publishes++;return {events:[]};}} as unknown as Parameters<typeof mailDevice>[3],
   {} as Parameters<typeof mailDevice>[4],{} as Parameters<typeof mailDevice>[5],()=>sender,async()=>sender);
 };
 const old=host().view();
 peer.key=deviceKey().publicKey;
 const current=host(),d=current.view();
 const submit=(self:string,peer:string|null)=>{
  const x={contact:'mini',rev:0,tool:'codex' as const,execute:true,receive:true,self,peer};
  const task={id:randomUUID(),operationId:randomUUID(),recipient:login};
  return current.publish(task as Parameters<typeof current.publish>[0],'directed',x);
 };
 await assert.rejects(submit(old.self,old.peer));
 await assert.rejects(submit(d.self,old.peer));
 await assert.rejects(submit(old.self,d.peer));
 await assert.rejects(current.configure({action:'unpair',self:old.self,peer:old.peer}));
 assert.equal(publishes,0);
 await submit(d.self,d.peer);
 assert.equal(publishes,1);
});

test('A04 malformed mail cannot starve later notices, mark their grant as seen or starve retries after reopening',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-mail-inbox-')));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const sender='mini@example.org',scope='test',login='owner';
 const route={repo:'owner/test',publisher:7,login,repositoryId:'R_test',anchor:'a'.repeat(40)};
 const peer={v:1,market:digest(JSON.stringify(route)),login,email:'book@example.org',key:deviceKey().publicKey};
 deviceFile(root,'devices').set({scope,key:deviceKey(),pair:{role:'mini',peer,sender,at:Date.now()},
  enabled:{codex:Date.now(),qoder:0},paused:false,message:'',last:null,out:[],seen:{}});
 const title='【Aurora 市场提醒】'+randomUUID();
 const rows=Array.from({length:51},(_,i)=>({id:String(i),subject:title}));
 const fetched:string[]=[];
 const host=()=>mailDevice(root,scope,{AURORA_MARKET_CONNECTION:JSON.stringify(route)},
  {} as Parameters<typeof mailDevice>[3],{} as Parameters<typeof mailDevice>[4],
  {async list(){return rows;},async read(id:string){
   fetched.push(id);
   if(id==='0')throw Error('temporary');
   return {subject:title,from:'wrong@example.org',to:[sender],attachments:[]};
  }} as unknown as Parameters<typeof mailDevice>[5],()=>sender,async()=>sender);
 const first=host();await first.tick();
 assert.equal(first.view().failed,true);
 assert.ok(fetched.length<=50);
 await host().tick();
 assert.ok(fetched.includes('50'));
 assert.equal(fetched.filter(id=>id==='1').length,1);
 const state=deviceFile<{seen:object}>(root,'devices').get()!;
 assert.deepEqual(state.seen,{});
});

test('M06–07 show pending and expired reminders, preserve unknown reconciliation without reviving send',t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-notice-')));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const sender='book@example.org',scope='test',job=randomUUID(),operation=randomUUID(),handoff=randomUUID();
 const contact={key:randomUUID(),rev:1,type:'person',enabled:true,email:'mate@example.org'};
 const event={operation,handoff,kind:'publish'},sha='a'.repeat(40);
 const current={head:sha,active:handoff,worker:0,stopping:false};
 const m={view:()=>({current,events:[{event,sha}]})};
 function read(status?:'unknown'|'failed'|'sent'){
  const thread=status?{status:'原始状态',entries:[{status,actions:status==='unknown'?['resolve']:status==='failed'?['retry']:[]}]}:undefined;
  const out=[{job,sender,contact,notice:randomUUID(),operation,confirmed:Date.now(),thread}];
  deviceFile(root,'devices').set({scope,out,enabled:{codex:0,qoder:0},paused:false,message:'',last:null,seen:{}});
  const host=mailDevice(root,scope,{},m as unknown as Parameters<typeof mailDevice>[3],
   {contacts:()=>[contact]} as unknown as Parameters<typeof mailDevice>[4],{} as Parameters<typeof mailDevice>[5],()=>sender,async()=>sender);
  assert.equal(host.threads(randomUUID()).length,0);
  return host.threads(job)[0]!;
 }
 assert.match(read().status,/待发送/);
 assert.deepEqual(read('failed').entries[0]!.actions,['retry']);
 current.worker=7;
 assert.match(read().status,/失效/);
 assert.deepEqual(read('failed').entries[0]!.actions,[]);
 assert.deepEqual(read('unknown').entries[0]!.actions,['resolve']);
 assert.equal(read('sent').entries[0]!.status,'sent');
});
