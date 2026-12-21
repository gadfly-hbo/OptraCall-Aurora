import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {test} from 'node:test';
import {buildWorkBuddy} from '../../scripts/build-workbuddy.mjs';

import {PassThrough} from 'node:stream';
import {setImmediate as tick} from 'node:timers/promises';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,renameSync,symlinkSync,writeFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {serveWorkBuddy,openWorkBuddy,emptyKnowledgeSnapshot} from '../../src/server/workbuddy-host.ts';
import {activate} from '../../src/server/workspace-generation.ts';
import {deviceDirectory} from '../../src/server/device-eligibility.ts';

function directory(t){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'wb-b-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
}
const init={protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'WorkBuddy',version:'5.13.2'}};
const frame=(method,id,params={})=>JSON.stringify({jsonrpc:'2.0',method,id,params})+'\n';
const hello=frame('initialize',1,init)+frame('notifications/initialized');
const tool='aurora_connection_status';
test('WB-B isolated entry answers only after handshake, without a workspace',async t=>{
 const dir=directory(t);
 await buildWorkBuddy(dir);
 const entry=join(dir,'dist/server/workbuddy.mjs');
 const config=(await import(pathToFileURL(entry))).workBuddyRegistration();
 assert.deepEqual(config,{mcpServers:{aurora:{type:'stdio',command:process.execPath,args:['--no-warnings',entry]}}});
 const child=spawnSync(config.mcpServers.aurora.command,config.mcpServers.aurora.args,{cwd:dir,env:{HOME:dir},encoding:'utf8',timeout:10000,
  input:frame('tools/list',0)+hello+frame('tools/list',2)+frame('tools/call',3,{name:tool,arguments:{}})});
 assert.equal(child.status,0,child.stderr);
 assert.deepEqual(readdirSync(dir).sort(),['contracts','dist']);
 const rows=child.stdout.trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));
 assert.deepEqual(rows.map(r=>r.id),[0,1,2,3]);
 assert.ok(rows[0].error);
 assert.equal(rows[1].result.protocolVersion,init.protocolVersion);
 assert.deepEqual(rows[2].result.tools.map(x=>x.name),[tool]);
 assert.match(rows[3].result.content[0].text,/已连接/);
});

function session(t){
 const input=new PassThrough(),output=new PassThrough(),rows=[];
 output.on('data',s=>rows.push(JSON.parse(s)));
 const host=serveWorkBuddy(input,output);
 t.after(async()=>{input.end();await host.done;});
 async function send(message){input.write(message);await tick();}
 return {input,output,rows,host,send};
}
async function connected(t){
 const wire=session(t);
 await wire.send(hello);
 assert.equal(wire.host.state(),'connected');
 return wire;
}
async function independent(root){
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 return startLocalHost({dataDir:root,port:0,cloudEnvironment:{},modelEnvironment:{}});
}

test('WB-B initialization, repair, local confirmation, cancellation and replay are distinct',async t=>{
 const root=join(directory(t),'new');
 const {host,send,rows}=session(t);
 const choose=()=>host.choose(root,'new');
 assert.throws(choose);
 await send(frame('initialize',0,{...init,protocolVersion:'future'})+frame('notifications/initialized'));
 assert.ok(rows[0].error);
 assert.equal(host.state(),'waiting');
 await send(frame('initialize',1,init));
 assert.equal(host.state(),'negotiating');
 assert.throws(choose);
 await send(frame('notifications/initialized'));
 const canceled=choose();
 canceled.cancel();
 assert.throws(canceled.confirm);
 const stale=choose();
 await host.revoke();
 assert.throws(stale.confirm);
 const old=choose(),fresh=choose();
 assert.throws(old.confirm);
 assert.equal(existsSync(root),false);
 const local=fresh.confirm();
 assert.throws(fresh.confirm);
 assert.deepEqual(Object.keys(local).sort(),['knowledgeVersion','task','workspaceId']);
 assert.throws(()=>host.choose(root,'existing'));
 await host.revoke();
 assert.throws(choose);
 assert.equal(host.choose(root,'existing').workspaceId,local.workspaceId);
});

test('WB-B local resume never grants MCP business data or actions, even for same-name accounts',async t=>{
 const root=directory(t),a=openWorkBuddy(root),workspaceId=a.workspace.id;
 const op=()=>({workspaceId,operationId:randomUUID()});
 const task=a.createTask({...op(),name:'仅本人可见的同名任务'});
 const id=randomUUID();
 const k=await a.confirmKnowledge({...op(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'仅本机标题',body:'受限条件正文'},reason:''});
 await a.close();
 const {host,rows,send}=await connected(t);
 const call=(name,args)=>frame('tools/call',4,{name,arguments:args});
 await send(call(tool,{}));
 const ref=host.choose(root,'existing').confirm();
 assert.equal(ref.task(task.id).name,task.name);
 assert.equal(ref.knowledgeVersion(id,1).version.fingerprint,k.version.fingerprint);
 const fake={root,workspaceId,user:'person',account:'A',approved:true,task:task.id};
 await send(call(tool,{})+call(tool,fake)+call('task',fake)+call('knowledgeVersion',fake)+call('accept',fake)
  +frame('resources/read',5,{uri:root})+frame('tools/call',6,{name:tool,account:'B'})
  +frame('initialize',7,{...init,account:'B'}));
 assert.deepEqual(rows[2],rows[1]);
 assert.equal(rows.length,10);
 for(const r of rows.slice(3))assert.ok(r.error);
 for(const s of [root,workspaceId,id,task.name,task.id,'仅本机标题','受限条件正文',k.version.fingerprint]){
  assert.ok(!JSON.stringify(rows).includes(s));
 }
 const releasing=host.revoke();
 assert.throws(()=>ref.task(task.id));
 await releasing;
 const next=host.choose(root,'existing').confirm();
 assert.throws(()=>ref.knowledgeVersion(id,1));
 host.accountChanged();
 assert.throws(()=>next.task(task.id));
 await host.done;
 const other=await connected(t);
 await other.send(call('task',fake));
 assert.ok(other.rows.at(-1).error);
 const pending=other.host.choose(root,'existing');
 other.input.end();
 await other.host.done;
 assert.throws(pending.confirm);
 await openWorkBuddy(root).close();
});

for(const first of ['independent','workbuddy'])test('WB-B single writer and release in both directions, first '+first,async t=>{
 const root=directory(t);
 const prior=first==='independent'?await independent(root):openWorkBuddy(root);
 const workspaceId=prior.workspace.id;
 let released=false;
 const task=(prior.management??prior).createTask({workspaceId,name:'南京调研',operationId:randomUUID()});
 try{
  const {host,input}=await connected(t);
  const choose=()=>host.choose(root,'existing');
  assert.throws(choose,/正在使用/);
  await prior.close();released=true;
  const before=readFileSync(join(root,'aurora.sqlite')),files=readdirSync(root);
  const decline=choose();
  decline.cancel();
  assert.deepEqual(readdirSync(root),files);
  assert.deepEqual(readFileSync(join(root,'aurora.sqlite')),before);
  const choice=choose();
  const desktop=await independent(root);
  let later;
  try{
   assert.equal(desktop.workspace.id,workspaceId);
   assert.equal(desktop.management.get('task',workspaceId,task.id).name,task.name);
   assert.throws(choice.confirm,/正在使用/);
   later=desktop.management.createTask({workspaceId,name:'交接前新增',operationId:randomUUID()});
  }finally{await desktop.close();}
  assert.throws(choice.confirm);
  const view=choose().confirm();
  assert.equal(view.workspaceId,workspaceId);
  assert.equal(view.task(later.id).name,later.name);
  await assert.rejects(independent(root),/locked/);
  input.end();await host.done;
  assert.throws(()=>view.task(later.id));
  const again=await independent(root);
  try{assert.equal(again.management.get('task',workspaceId,later.id).name,later.name);}
  finally{await again.close();}
 }finally{if(!released)await prior.close();}
});

test('WB-B reject generation change during approval, then reselect a valid restored workspace',async t=>{
 const root=directory(t),a=openWorkBuddy(root),w=a.workspace.id;
 await a.close();
 const {host}=await connected(t);
 const old=host.choose(root,'existing'),token=randomUUID(),dir=join(root,'restored-'+token);
 mkdirSync(dir,{mode:0o700});copyFileSync(join(root,'aurora.sqlite'),join(dir,'aurora.sqlite'));
 activate(root,root,token);
 assert.throws(old.confirm,/更换/);
 assert.throws(()=>host.choose(dir,'existing'));
 assert.equal(host.choose(root,'existing').confirm().workspaceId,w);
 await host.revoke();
});

for(const cause of ['missing','alias','journal','maintenance','mail','pending','wrong-marker','old-schema','copy']){
 test('WB-B preserve interrupted or changed selection: '+cause,async t=>{
  const root=directory(t),a=openWorkBuddy(root),w=a.workspace.id;
  await a.close();
  const {host}=await connected(t);
  const choice=host.choose(root,'existing'),file=join(root,'aurora.sqlite');
  if(cause==='missing')renameSync(file,file+'.old');
  if(cause==='alias'){renameSync(file,file+'.old');symlinkSync(file+'.old',file);}
  if(cause==='journal')writeFileSync(join(root,'host-lease.sqlite-journal'),'do not touch');
  if(cause==='maintenance')mkdirSync(join(root,'launcher','operation.lock'),{recursive:true});
  if(cause==='mail')writeFileSync(join(root,'agent-mail-devices'),JSON.stringify({current:{}}),{mode:0o600});
  if(cause==='pending'){
   const dir=deviceDirectory(root,root,w);
   mkdirSync(dir,{mode:0o700});
   const db=new DatabaseSync(join(dir,'private.sqlite'));
   try{db.exec(`CREATE TABLE records(k TEXT PRIMARY KEY,v TEXT NOT NULL);
    INSERT INTO records VALUES('job','{"status":"running","acked":false}')`);}
   finally{db.close();}
  }
  if(cause==='wrong-marker')writeFileSync(join(root,'workbuddy-workspace'),randomUUID());
  if(cause==='old-schema'){
   const db=new DatabaseSync(file);
   try{db.exec('PRAGMA user_version=34');}finally{db.close();}
  }
  if(cause==='copy'){renameSync(file,file+'.old');copyFileSync(file+'.old',file);}
  const before=readdirSync(root),data=existsSync(file)&&readFileSync(file);
  assert.throws(choice.confirm);
  assert.deepEqual(readdirSync(root),before);
  assert.deepEqual(existsSync(file)&&readFileSync(file),data);
  if(cause==='journal')assert.equal(readFileSync(join(root,'host-lease.sqlite-journal'),'utf8'),'do not touch');
 });
}

test('WB-B an unexpected transport error stays observable and releases the original workspace',async t=>{
 const root=join(directory(t),'workspace'),input=new PassThrough(),output=new PassThrough();
 const host=serveWorkBuddy(input,output);
 input.write(hello);await tick();
 const local=host.choose(root,'new').confirm();
 input.destroy(Error('transport lost'));
 await assert.rejects(host.done,/transport lost/);
 assert.throws(()=>local.task(randomUUID()));
 await openWorkBuddy(root).close();
});

test('WB-B reject malformed or oversized frames without reflecting host data',async t=>{
 const {host,send,rows}=await connected(t);
 await send('private-fragment\n'+frame('tools/call',3,{name:tool,arguments:null})+frame('tools/call',4,{name:tool,arguments:[]}));
 assert.deepEqual(rows.slice(1).map(r=>r.error.code),[-32700,-32602,-32602]);
 assert.ok(!JSON.stringify(rows).includes('private-fragment'));
 await send('x'.repeat(65537));
 await host.done;
 assert.equal(host.state(),'closed');
});

test('WB-B a new space cannot resolve to an existing one or adopt a directory created during approval',async t=>{
 const dir=directory(t),root=join(dir,'existing'),a=openWorkBuddy(root);
 await a.close();
 const {host}=await connected(t);
 assert.throws(()=>host.choose(dir+'/absent/../existing','new').confirm());
 const target=join(dir,'new');
 const choice=host.choose(target,'new');
 mkdirSync(target,{mode:0o700});
 assert.throws(choice.confirm);
 assert.deepEqual(readdirSync(target),[]);
 assert.equal(host.choose(root,'existing').confirm().workspaceId,a.workspace.id);
});

test('WB-B new spaces cannot damage an occupied parent or a space opened during confirmation',async t=>{
 const root=directory(t);
 const {host}=await connected(t);
 const pending=host.choose(join(root,'new'),'new');
 const a=openWorkBuddy(root);
 const before=readdirSync(root);
 try{
  assert.throws(pending.confirm);
  assert.throws(()=>openWorkBuddy(join(root,'absent','nested')));
  assert.throws(()=>host.choose(join(root,'contents','nested'),'new'));
  assert.deepEqual(readdirSync(root),before);
 }finally{await host.revoke();await a.close();}
 await openWorkBuddy(root).close();
});

test('WB06-04 local view keeps only host-configured absolute semantic runtime and rejects tool overrides',async t=>{
 const {proposal,requestLocalView}=await import('../../src/server/workbuddy-panel.ts');
 const {default:cp}=await import('node:child_process');
 const {syncBuiltinESMExports}=await import('node:module');
 const {EventEmitter}=await import('node:events');
 const original=process.env;
 const intent={mode:'desk',ref:randomUUID(),text:'',date:''};
 assert.equal(proposal({...intent,AURORA_SEMANTICA_PYTHON:'/untrusted'},true),undefined);
 const launch=t.mock.method(cp,'spawn',()=>{
  const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),unref(){}});
  queueMicrotask(()=>child.emit('spawn'));
  return child;
 });
 syncBuiltinESMExports();
 try{
  for(const python of ['/opt/semantic/bin/python','relative/python',undefined]){
   process.env={HOME:original.HOME,PATH:'/untrusted',WB_UNRELATED:'omit'};
   if(python)process.env.AURORA_SEMANTICA_PYTHON=python;
   await requestLocalView(intent);
   const [,args,{env}]=launch.mock.calls.at(-1).arguments;
   assert.ok(args.includes('--local-view'));
   assert.equal(env.PATH,'/usr/bin:/bin');
   assert.equal(env.WB_UNRELATED,undefined);
   assert.equal(env.AURORA_SEMANTICA_PYTHON,python?.startsWith('/')?python:undefined);
  }
 }finally{
  process.env=original;
  launch.mock.restore();
  syncBuiltinESMExports();
 }
});
