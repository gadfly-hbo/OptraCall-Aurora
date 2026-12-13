import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createDomain,type Profile} from '../../src/server/pi/domain.ts';
import {AGENT_SESSION_INTERFACE_VERSION} from '../../src/server/pi/port.ts';

function deferred(){
 let resolve!:()=>void;
 const promise=new Promise<void>(r=>{resolve=r;});
 return {promise,resolve};
}
function fixture(){
 let revision=1;
 const opened:string[]=[],closed:string[]=[];
 const profile:Profile<string>={key:x=>x,capture:()=>({revision,provider:'test',model:'model'}),
  async open(owner,config,ctx){
   opened.push(owner+'-'+config.revision);
   return {async turn(text){
    ctx.emit({type:'tool',name:'read'});
    return {text:text+config.revision};
   },async close(){closed.push(owner);}};
  }};
 return {profile,opened,closed,change(){revision++;}};
}

test('IN02/03 management, connection and third synthetic domain keep identities, busy and subscriptions local',async()=>{
 assert.equal(AGENT_SESSION_INTERFACE_VERSION,3);
 const f=fixture(),[a,b,c]=[createDomain(f.profile),createDomain(f.profile),createDomain(f.profile)] as const;
 assert.deepEqual(Object.keys(a.port).sort(),['busy','start','stop','subscribe','withSession']);
 const x=a.ref('one'),again=a.ref('one'),other=a.ref('two'),y=b.ref('one'),z=c.ref('one');
 assert.deepEqual(JSON.parse(JSON.stringify(x)),{});
 for(const forged of [{},structuredClone(x),y,z])assert.throws(()=>a.port.busy(forged as typeof x),/FORBIDDEN/);
 const events:string[]=[];
 const un=a.port.subscribe(x,e=>events.push(e.progress.type));
 const work=a.port.withSession(x,'a',async lease=>{
  assert.equal(lease.isCurrent(),true);
  const first=lease.turn('before');
  await assert.rejects(lease.turn('overlap'),/BUSY/);
  assert.equal((await first).text,'before1');
  f.change();assert.equal((await lease.turn('after')).text,'after1');return lease;
 });
 assert(a.port.busy(again));assert(!b.port.busy(y));
 await assert.rejects(a.port.start(again,'b','busy'),/BUSY/);
 await Promise.all([b.port.start(y,'b','ok'),c.port.start(z,'c','ok'),a.port.start(other,'d','ok')]);
 const lease=await work;
 assert(!lease.isCurrent());await assert.rejects(lease.turn('late'),/CLOSED/);
 assert.equal(events.filter(x=>x==='tool').length,2);un();
 assert.equal((await a.port.start(x,'next','fresh')).text,'fresh2');
 await Promise.all([a.close(),b.close(),c.close()]);assert.equal(f.opened.length,f.closed.length);
 await assert.rejects(a.port.start(x,'late','after close'),/CLOSED/);
});

test('IN03/07 stop while opening rejects late dispatch, drains before releasing and preserves unrelated ownership',async()=>{
 const f=fixture(),ready=deferred(),wait=deferred();
 const domain=createDomain({...f.profile,async open(owner,config,ctx){
  ready.resolve();await wait.promise;return f.profile.open(owner,config,ctx);
 }});
 const ref=domain.ref('one'),events:string[]=[];
 domain.port.subscribe(ref,e=>events.push(e.progress.type));
 const run=domain.port.start(ref,'original','never');
 await ready.promise;
 assert.equal(await domain.port.stop(ref,'foreign'),false);
 const stopping=domain.port.stop(ref,'original');
 assert(domain.port.busy(ref));wait.resolve();
 await assert.rejects(run,/CANCELLED/);assert.equal(await stopping,true);
 assert(!domain.port.busy(ref));assert(!events.includes('tool'));assert.deepEqual(f.closed,['one']);
 assert.equal((await domain.port.start(ref,'new','ok')).text,'ok1');
 await domain.close();
});

test('IN03 failed cleanup quarantines owner until Host retries and all pending activity has drained',async()=>{
 const f=fixture();let failed=true;
 const domain=createDomain({...f.profile,async open(owner,config,ctx){
  const s=await f.profile.open(owner,config,ctx);
  return {...s,async close(){if(failed)throw Error('sensitive detail');await s.close();}};
 }});
 const ref=domain.ref('one');
 await assert.rejects(domain.port.start(ref,'op','ok'),/CLEANUP_FAILED/);
 assert(domain.port.busy(ref));await assert.rejects(domain.port.start(ref,'op2','again'),/BUSY/);
 failed=false;await domain.close();assert(!domain.port.busy(ref));
 assert.equal(f.opened.length,1);assert.equal(f.closed.length,1);
});

test('IN03 stop invalidates dispatch immediately and waits for native drain, suppressing late events',async()=>{
 const f=fixture(),started=deferred(),drain=deferred(),cancel=deferred();
 const domain=createDomain({...f.profile,async open(_owner,_config,ctx){
  return {async turn(){
   ctx.signal.addEventListener('abort',()=>cancel.resolve(),{once:true});
   started.resolve();await cancel.promise;ctx.emit({type:'text',text:'late'});
   await drain.promise;return {text:'late'};
  },async close(){f.closed.push('done');}};
 }});
 const ref=domain.ref('one'),events:string[]=[];
 domain.port.subscribe(ref,e=>events.push(e.progress.type));
 const run=domain.port.start(ref,'flight','go');
 await started.promise;
 const stopping=domain.port.stop(ref,'flight');
 await cancel.promise;
 assert(domain.port.busy(ref));assert.deepEqual(f.closed,[]);
 drain.resolve();await assert.rejects(run,/CANCELLED/);assert.equal(await stopping,true);
 assert.deepEqual(events,['preparing']);assert.deepEqual(f.closed,['done']);
 await domain.close();
});

test('IN06 subscribers cannot corrupt events or cause new dispatch after cancellation',async()=>{
 const f=fixture(),domain=createDomain(f.profile),ref=domain.ref('one');
 const events:string[]=[];
 domain.port.subscribe(ref,e=>{if(e.progress.type==='tool')e.progress.name='mutated';});
 domain.port.subscribe(ref,e=>{if(e.progress.type==='tool')events.push(e.progress.name);});
 await domain.port.start(ref,'first','run');
 assert.deepEqual(events,['read']);
 domain.port.subscribe(ref,e=>{if(e.progress.type==='preparing')void domain.port.stop(ref,e.requestId);});
 domain.port.subscribe(ref,e=>events.push(e.progress.type));
 await assert.rejects(domain.port.start(ref,'next','run'),/CANCELLED/);
 assert.deepEqual(events,['read']);assert.equal(f.opened.length,1);await domain.close();
});

test('IN03 overlapping shutdown retries failed resources only once and does not replay turns',async()=>{
 const f=fixture(),drain=deferred();let count=0;
 const domain=createDomain({...f.profile,async open(owner,config,ctx){
  const s=await f.profile.open(owner,config,ctx);
  return {...s,async close(){if(++count===1)throw Error();await drain.promise;await s.close();}};
 }});
 const ref=domain.ref('one');
 await assert.rejects(domain.port.start(ref,'op','go'),/CLEANUP_FAILED/);
 const both=Promise.all([domain.close(),domain.close()]);drain.resolve();await both;
 assert.equal(count,2);assert.equal(f.opened.length,1);assert.deepEqual(f.closed,['one']);
});

test('IN03 parent cancellation revokes next dispatch and drains owned nested operation without stopping unrelated work',async()=>{
 const f=fixture(),inside=deferred(),release=deferred();
 const child=createDomain({...f.profile,async open(owner,config,ctx){
  if(owner==='free')return f.profile.open(owner,config,ctx);
  return {async turn(){inside.resolve();await release.promise;return {text:'late'};},async close(){f.closed.push(owner);}};
 }});
 const owned=child.ref('owned');
 const parent=createDomain({...f.profile,async open(owner,config,ctx){
  const nested=ctx.requestId+'-child';
  let stopping:Promise<boolean>|undefined;
  ctx.signal.addEventListener('abort',()=>{stopping=child.port.stop(owned,nested);},{once:true});
  return {async turn(){return child.port.start(owned,nested,'child');},async close(){await stopping;f.closed.push(owner);}};
 }});
 const ref=parent.ref('top');
 const turn=parent.port.withSession(ref,'original',async lease=>{
  await lease.turn('parent');
  assert.fail('cannot dispatch after cancellation');
 });
 await inside.promise;const stopped=parent.port.stop(ref,'original');
 assert(child.port.busy(owned)&&parent.port.busy(ref));
 assert.equal((await child.port.start(child.ref('free'),'else','independent')).text,'independent1');
 release.resolve();await assert.rejects(turn,/CANCELLED/);assert(await stopped);
 assert.deepEqual(f.closed,['free','owned','top']);
 await Promise.all([parent.close(),child.close()]);
});

test('IN03 shutdown reports first drain failure and never retries it until a separate close',async()=>{
 const ready=deferred(),f=fixture();let closes=0;
 const domain=createDomain({...f.profile,async open(_owner,_config,ctx){
  return {async turn(){ready.resolve();await new Promise<void>(r=>ctx.signal.addEventListener('abort',()=>r(),{once:true}));return {text:'late'};},
   async close(){if(++closes===1)throw Error('first');}};
 }});
 const ref=domain.ref('one'),work=domain.port.start(ref,'stop','run');
 await ready.promise;
 await Promise.all([assert.rejects(domain.close(),/CLEANUP_FAILED/),assert.rejects(work,/CLEANUP_FAILED/)]);
 assert.equal(closes,1);assert(domain.port.busy(ref));await domain.close();assert.equal(closes,2);assert(!domain.port.busy(ref));
});
