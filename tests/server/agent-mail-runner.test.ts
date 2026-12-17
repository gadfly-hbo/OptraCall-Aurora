import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtempSync,realpathSync,mkdirSync,writeFileSync,rmSync,readFileSync,lstatSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {miniRunner} from '../../src/server/agent-mail-runner.ts';

function fixture(t:TestContext){
 const root=mkdtempSync(join(realpathSync(tmpdir()),'mini-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const confirmedAt=Date.now(),job=randomUUID();
 const grant={job,tool:'codex' as const,authorizationId:randomUUID(),confirmedAt,expiresAt:confirmedAt+7200000};
 const input=join(root,'input'),raw=JSON.stringify({body:'sum',files:[]});
 mkdirSync(input,{mode:0o700});writeFileSync(join(input,'request.json'),raw);
 const start={job,head:'a'.repeat(40),input,digest:createHash('sha256').update(raw).digest('hex'),until:confirmedAt+86400000};
 return {root,grant,start,signal:new AbortController().signal,watch:async()=>start.until};
}

test('A05/A06 unregistered, unconfirmed and expired tools never reserve or dispatch',t=>{
 const {root,grant}=fixture(t);
 assert.throws(()=>miniRunner(root).reserve(grant),/DISABLED/);
});

function synthetic(script='process.stdout.write("ok")'){
 return {verify(){},async open(){return {executable:process.execPath,args:['-e',script],async close(){}};}};
}
test('A05 one durable slot for both tools, validated against confirmation time before claim',t=>{
 const {root,grant}=fixture(t),tools={codex:synthetic(),qoder:synthetic()};
 const first=miniRunner(root,tools),second=miniRunner(root,tools);
 assert.throws(()=>first.reserve({...grant,confirmedAt:grant.confirmedAt-7200001,expiresAt:grant.confirmedAt-1}),/WINDOW/);
 assert.throws(()=>first.reserve({...grant,expiresAt:grant.expiresAt+1}),/WINDOW/);
 assert.throws(()=>first.reserve({...grant,confirmedAt:grant.confirmedAt+10000}),/WINDOW/);
 assert.throws(()=>miniRunner(root,{codex:{...synthetic(),verify(){throw Error('quota');}}}).reserve(grant),/DISABLED/);
 const slot=first.reserve(grant);
 const other={...grant,tool:'qoder' as const,authorizationId:randomUUID()};
 assert.throws(()=>second.reserve(other),/BUSY/);
 slot.release();
 assert.throws(()=>second.reserve(grant),/REPLAY/);
 const next=second.reserve(other);
 assert.throws(()=>slot.release());
 assert.throws(()=>first.reserve({...grant,authorizationId:randomUUID()}),/BUSY/);
 next.release();
});

test('A06 signed request only on stdin, clean environment and one exact start',async t=>{
 const {root,grant,start,signal,watch}=fixture(t);
 const slot=miniRunner(root,{codex:synthetic(`
  const fs=require('fs');
  const raw=fs.readFileSync(0,'utf8');
  if (JSON.parse(raw).body!=='sum'||fs.readFileSync('input/request.json','utf8')!==raw) process.exit(2);
  if ((fs.statSync('input/request.json').mode&0o222)!==0||!process.env.HOME.startsWith(process.cwd()))process.exit(3);
  if (Object.keys(process.env).some(k=>!['LANG','PATH','HOME','TMPDIR','CODEX_HOME','__CF_USER_TEXT_ENCODING'].includes(k)))process.exit(4);
  process.stderr.write('sensitive');
  process.stdout.write('中文成果');
 `)}).reserve(grant);
 const task=slot.run(start,watch,signal);
 assert.throws(()=>slot.release(),/BUSY/);
 await assert.rejects(slot.run(start,watch,signal),/REPLAY/);
 const result=await task;
 assert.equal(result.status,'exited');assert.equal(result.text,'中文成果');
 assert(result.startedAt>=grant.confirmedAt&&result.endedAt>=result.startedAt);
 slot.release();
});

test('A08 cancellation and death of the process group must precede release',async t=>{
 const {root,grant,start,watch}=fixture(t);
 const slot=miniRunner(root,{codex:synthetic(`
  const {spawn}=require('node:child_process');
  const child=spawn(process.execPath,['-e','setTimeout(()=>{},2200)'],{stdio:'ignore'});
  require('fs').writeFileSync('pid',String(child.pid));
  setTimeout(()=>process.stdout.write('late'),1200);
 `)}).reserve(grant);
 const controller=new AbortController();
 const pending=slot.run(start,watch,controller.signal);
 const {readFileSync,existsSync}=await import('node:fs');
 const pidPath=join(root,createHash('sha256').update(grant.authorizationId).digest('hex'),'work/pid');
 for(let i=0;i<100&&!existsSync(pidPath);i++)await new Promise(r=>setTimeout(r,10));
 const pid=Number(readFileSync(pidPath,'utf8'));
 controller.abort();
 const result=await pending;
 assert.equal(result.status,'stopped');assert.equal(result.text,undefined);
 assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
 slot.release();
});

test('A06 expiry during start is not a launch, no login workspace remains',async t=>{
 const {root,grant,start,signal}=fixture(t);
 t.mock.timers.enable({apis:['Date'],now:grant.expiresAt-1});
 const slot=miniRunner(root,{codex:synthetic()}).reserve(grant);
 await assert.rejects(slot.run(start,async()=>{
  t.mock.timers.tick(1);
  return start.until;
 },signal),/WINDOW/);
 const {existsSync}=await import('node:fs');
 assert.equal(existsSync(join(root,createHash('sha256').update(grant.authorizationId).digest('hex'),'work')),false);
 slot.release();
});

test('A06/A08 invalid lease, mismatched job and corrupt input do not launch',async t=>{
 const {root,grant,start,signal,watch}=fixture(t);
 const runner=miniRunner(root,{codex:synthetic()});
 for(const invalid of [{until:Date.now()+120000},{job:randomUUID()},{digest:'0'.repeat(64)}]){
  const slot=runner.reserve({...grant,authorizationId:randomUUID()});
  await assert.rejects(slot.run({...start,...invalid},watch,signal),/MINI_(INPUT|START)/);
  slot.release();
 }
});

test('A08 a short lease and oversized output never yield a usable response',async t=>{
 const {root,grant,start,signal}=fixture(t);
 for(const script of ['setTimeout(()=>process.stdout.write("late"),1200)','process.stdout.write("x".repeat(980000))']){
  const slot=miniRunner(root,{codex:synthetic(script)}).reserve({...grant,authorizationId:randomUUID()});
  const result=await slot.run(start,async()=>Date.now()+120250,signal);
  assert.equal(result.status,'stopped');assert.equal(result.text,undefined);slot.release();
 }
});

test('A09 normal release retains its exact nonempty owner directory and refuses a substituted slot',t=>{
 const {root,grant}=fixture(t),active=join(root,'active'),dir=join(root,createHash('sha256').update(grant.authorizationId).digest('hex'));
 const slot=miniRunner(root,{codex:synthetic()}).reserve(grant);
 const {ino,dev,marker}=JSON.parse(readFileSync(join(dir,'owner.json'),'utf8'));
 assert.equal(lstatSync(active).ino,ino);assert.equal(lstatSync(active).dev,dev);
 const token=lstatSync(join(active,marker)).ino;
 renameSync(join(active,marker),join(active,'other'));
 assert.throws(()=>slot.release(),/BUSY/);
 renameSync(join(active,'other'),join(active,marker));
 slot.release();
 assert.equal(lstatSync(join(dir,'released-lock',marker)).ino,token);
});

test('A09 cleanup failure pins both tools and never replays',async t=>{
 const {root,grant,start,signal,watch}=fixture(t);
 const codex={...synthetic(),async open(){return {...await synthetic().open(),async close(){throw Error('cleanup');}};}};
 const runner=miniRunner(root,{codex,qoder:synthetic()});
 const slot=runner.reserve(grant);
 await assert.rejects(slot.run(start,watch,signal),/UNKNOWN/);
 assert.throws(()=>slot.release(),/BUSY/);
 assert.throws(()=>runner.reserve({...grant,tool:'qoder',authorizationId:randomUUID()}),/BUSY/);
});

test('A10 both CLI processes receive the Host output contract with the unchanged task',async t=>{
 for(const tool of ['codex','qoder'] as const){
  const {root,grant,start,signal,watch}=fixture(t);
  const raw=JSON.stringify({body:'sum',files:[],outputContract:'injected',mailAuthorization:'private'});
  writeFileSync(join(start.input,'request.json'),raw);
  const slot=miniRunner(root,{[tool]:synthetic("process.stdin.pipe(process.stdout)")}).reserve({...grant,tool});
  const result=await slot.run({...start,digest:createHash('sha256').update(raw).digest('hex')},watch,signal);
  assert.equal(result.status,'exited');
  const data=JSON.parse(result.text!);
  assert.equal(data.body,'sum');assert.deepEqual(data.files,[]);
  assert(!result.text!.includes('private')&&!result.text!.includes('injected'));
  for(const token of ['第一行','【交付】','【阶段交付】','aurora.delivery/1','stage','final','sha256','base64',
   '第一行仅写【提问】','第二行仅写要转达给发单人的问题','单行','最多 500 字','勿含凭据或附件']){
   assert(data.outputContract?.includes(token),token);
  }
  slot.release();
 }
});
