import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setImmediate as turn} from 'node:timers/promises';
import {mailChecks,watchExecution} from './legacy-dispatch/channel-checks.ts';

function gatePromise(){
 let resolve!:()=>void;
 const promise=new Promise<void>(ok=>{resolve=ok;});
 return {resolve,promise};
}

test('B05 maintenance coalesces due checks, ordinary reads do not block, shutdown cancels only pending checks',async()=>{
 let maintenance=true,busy=false,runs=0;
 const gate=gatePromise();
 const checks=mailChecks(()=>maintenance?'maintenance':busy?'mail':null,async()=>{runs++;await gate.promise;});
 checks.wake(60_000);checks.wake(120_000);assert.equal(runs,0);
 maintenance=false;checks.resume();assert.equal(runs,1);
 checks.wake(121_000);checks.resume();assert.equal(runs,1);
 busy=true;checks.wake(180_000);gate.resolve();await turn();
 assert.equal(runs,1);
 busy=false;checks.resume();assert.equal(runs,2);
 await turn();
 maintenance=true;checks.wake(240_000);await checks.stop();
 maintenance=false;checks.resume();checks.wake(300_000);assert.equal(runs,2);
});

test('B05 while A executes only discovery may run, B waits for A without overlap',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const started=gatePromise(),end=gatePromise();
 let scans=0,running=true,dispatches=0;
 const queue:string[]=[];
 const stop=watchExecution(()=>running,async()=>{
  scans++;started.resolve();await end.promise;
  if(running)queue.push('B');
 },()=>assert.fail('scan failed'));
 const checks=mailChecks(()=>null,async()=>{
  dispatches++;
  if(dispatches===1)await end.promise;
 });
 checks.wake(0);
 t.mock.timers.tick(60_000);await started.promise;
 checks.wake(60_000);t.mock.timers.tick(60_000);
 assert.equal(dispatches,1);assert.equal(scans,1);
 end.resolve();await turn();
 assert.deepEqual(queue,['B']);assert.equal(dispatches,2);
 running=false;await stop();await checks.stop();
 t.mock.timers.tick(60_000);assert.equal(scans,1);
});

test('B05 closing during a scan waits for the actual read and never starts another check',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const gate=gatePromise();
 let scans=0,closed=false;
 const stop=watchExecution(()=>true,async()=>{scans++;await gate.promise;},()=>assert.fail());
 t.mock.timers.tick(60_000);
 const drained=stop().then(()=>{closed=true;});
 t.mock.timers.tick(120_000);
 await turn();assert.equal(closed,false);assert.equal(scans,1);
 gate.resolve();await drained;assert.equal(closed,true);
});
