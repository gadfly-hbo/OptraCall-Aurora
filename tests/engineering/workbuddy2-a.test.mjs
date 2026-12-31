import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,realpathSync,existsSync,rmSync,renameSync,appendFileSync,symlinkSync,readdirSync} from 'node:fs';
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {buildPackage} from '../../scripts/package-workbuddy.mjs';
import {installer} from '../../src/server/workbuddy-install.ts';
import {DatabaseSync} from 'node:sqlite';
import {openWorkBuddy,reviewWorkBuddySpace} from '../../src/server/workbuddy-runtime.ts';
import {inspectWorkBuddySpace} from '../../src/server/workbuddy-workspace.ts';

function directory(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb2-a-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 return home;
}
async function connect(home,config,resolve){
 const {command,args}=config.mcpServers.aurora_personal;
 const child=spawn(command,args,{cwd:home,...(resolve?{stdio:['pipe','pipe','pipe','ipc']}:{}),env:{HOME:home,PATH:'/usr/bin:/bin',AURORA_DATA_DIR:join(home,'other')}});
 if(resolve)child.on("message",req=>child.send(resolve(req)));
 const input=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const exited=once(child,'exit');
 let serial=0;
 async function ask(method,params={}){
  const id=++serial;
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  const line=await input.next();
  assert.ok(!line.done,'unexpected disconnect');
  const frame=JSON.parse(line.value);assert.equal(frame.id,id);return frame;
 }
 const init=await ask('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{extensions:{'io.modelcontextprotocol/ui':{}}}});
 child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
 const tools=(await ask('tools/list')).result.tools;
 const open=async()=> (await ask('tools/call',{name:'aurora_panel',arguments:{}})).result._meta.view;
 const call=async(view,action,data={})=>{
  const response=await ask('tools/call',{name:'aurora_personal',arguments:{view,action,...data}});
  if(response.error||response.result.isError)throw Error(response.result?.content[0].text||'rejected');
  return response.result._meta.data;
 };
 return {init,tools,ask,call,open,async close(){child.stdin.end();assert.equal((await exited)[0],0)}};
}

test('WB2-A default package: clean install, no sibling access, three starts, stale cards, maintenance and reinstall', {timeout:60000},async t=>{
 const home=directory(t),base=join(home,'.aurora-workbuddy-personal'),source=join(home,'候选 包');
 const old=join(home,'.aurora-workbuddy'),other=join(home,'other');
 mkdirSync(old);writeFileSync(join(old,'space'),'legacy');
 await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
 const meta=JSON.parse(readFileSync(join(source,'package.json')));
 assert.equal(meta.format,2);
 const skill='dist/skills/aurora-decisions/SKILL.md';
 assert.deepEqual(Object.keys(meta.files).filter(f=>f.endsWith('/SKILL.md')),[skill]);
 assert.deepEqual(readFileSync(join(source,skill)),readFileSync('src/workbuddy/decision-SKILL.md'));
 assert.match(readFileSync(join(source,skill),'utf8'),/name: aurora-decisions[\s\S]+aurora_decision\b/);
 const guide=readFileSync(join(source,skill),'utf8');
 assert.match(guide.split('---')[1],/建任务/);
 assert.match(guide,/aurora_work[^。]*reuse/);
 assert.match(guide,/不[用建][^。]*宿主[^。]*计划/);
 assert.equal(Object.keys(meta.files).some(f=>f.includes('worker.py')||f.endsWith('/desk.js')),false);
 const manage=await installer(source,base);
 const skills=join(home,'.workbuddy','skills'),target=join(skills,'aurora-decisions','SKILL.md');
 mkdirSync(join(skills,'aurora-workbuddy'),{recursive:true});
 const first=manage('install');
 assert.equal(first.skill,'ready');
 assert.equal(first.legacy,true);
 assert.deepEqual(readFileSync(target),readFileSync(join(source,skill)));
 assert.equal(first.state,'waiting');
 assert.equal(existsSync(join(base,'space')),false);
 const {command,args}=first.config.mcpServers.aurora_personal;
 for(const [protocolVersion,hint] of [['unknown','protocol'],['2025-11-25','panel']]){
  const child=spawn(command,args,{cwd:home,env:{HOME:home,PATH:'/usr/bin:/bin'}});
  const done=once(child,'exit');
  child.stdin.end([
   {id:1,method:'initialize',params:{protocolVersion,clientInfo:{name:'test',version:'1'},capabilities:{}}},
   {method:'notifications/initialized'},{id:2,method:'tools/list'}
  ].map(r=>JSON.stringify({...r,jsonrpc:'2.0'})).join('\n')+'\n');
  const replies=[];
  for await(const line of createInterface({input:child.stdout}))replies.push(JSON.parse(line));
  assert.equal((await done)[0],0);
  assert.equal(manage('status').hint,hint);
  if(hint==='protocol')assert.ok(replies[1].error);
  else assert.deepEqual(replies[1].result.tools.map(t=>t.name),['aurora_connection_status']);
  assert.equal(existsSync(join(base,'space')),false);
 }
 let client=await connect(home,first.config);
 t.after(async()=>{if(client)await client.close()});
 assert.equal(client.init.result.serverInfo.version,'2.0.0');
 const panelPath=join(base,'app/dist/workbuddy/panel.html');
 const savedPanel=readFileSync(panelPath,'utf8');
 const readPanel=()=>client.ask('resources/read',{uri:'ui://aurora/personal.html'});
 assert.equal((await readPanel()).result.contents[0].text,savedPanel);
 appendFileSync(panelPath,'<!-- changed during this connection -->');
 try{assert.equal((await readPanel()).error?.code,-32603)}
 finally{writeFileSync(panelPath,savedPanel)}
 assert.equal((await readPanel()).result.contents[0].text,savedPanel);
 assert.equal(manage('status').state,'connected');
 assert.deepEqual(client.tools.map(x=>x.name),['aurora_connection_status','aurora_panel','aurora_decision','aurora_work','aurora_personal']);
 assert.deepEqual(client.tools.at(-1)._meta.ui.visibility,['app']);
 const lookup=client.tools.find(x=>x.name==='aurora_decision');
 assert.equal(lookup.annotations.readOnlyHint,true);
 const decide=args=>client.ask('tools/call',{name:lookup.name,arguments:args,
  _meta:{'workbuddy.ai/conversationId':'one','workbuddy.ai/requestId':'one'}});
 const personal={scope:'personal',topic:'选址'};
 for(const invalid of [{topic:'选址'},{...personal,scope:'unknown'},{...personal,op:'record',name:'不写'}])
  assert.ok((await decide(invalid)).error);
 assert.ok((await client.ask('tools/call',{name:'aurora_work',arguments:{op:'decision',name:'选址'}})).error);
 assert.equal(JSON.parse((await decide({scope:'general',topic:'选址'})).result.content[0].text).skipped,true);
 assert.ok((await client.ask('tools/call',{name:lookup.name,arguments:personal})).error);
 assert.equal(existsSync(join(base,'space')),false);
 const view=await client.open();
 assert.equal(existsSync(join(base,'space')),false);
 assert.deepEqual((await client.call(view,'list')).tasks,[]);
 await assert.rejects(client.call(view,'task',{name:'bad',root:other,key:randomUUID()}));
 await assert.rejects(client.call(view,'task',{name:'bad',actor:'intruder',key:randomUUID()}));
 const query=await client.ask('tools/call',{name:'aurora_panel',arguments:{question:'选址有什么风险？'}});
 assert.ok(query.error);
 assert.deepEqual((await client.call(view,'list')).tasks,[]);
 assert.deepEqual(JSON.parse((await decide(personal)).result.content[0].text).items,[]);
 const key=randomUUID();
 const input={name:'离线记事',key};
 await client.call(view,'task',input);
 await client.call(view,'task',input);
 await assert.rejects(client.call(view,'task',{...input,name:'篡改'}));
 await client.call(view,'case',{name:'杭州',key:randomUUID()});
 await client.call(view,'knowledge',{name:'口径',body:'实测',key:randomUUID()});
 const check=async ref=>{
  const listed=await client.call(ref,'list');
  assert.deepEqual(listed.tasks.map(x=>x.name),['离线记事']);
  assert.deepEqual(listed.cases.map(x=>x.name),['杭州']);
  assert.deepEqual(listed.knowledge.map(x=>x.name),['口径']);
 };
 await check(view);
 assert.equal(existsSync(other),false);
 const original=openWorkBuddy(other);
 try{
  for(const op of ['upgrade','remove'])assert.throws(()=>manage(op),/INSTALL_BUSY/);
  await client.close();client=undefined;
  assert.equal(manage('status').hint,'connected');
  const initialSkill=readFileSync(target,'utf8');
  const changeSkill=content=>{
   writeFileSync(join(source,skill),content);
   meta.files[skill]=createHash('sha256').update(content).digest('hex');
   writeFileSync(join(source,'package.json'),JSON.stringify(meta));
  };
  changeSkill(initialSkill+'\n新版本');
  assert.equal(manage('upgrade').rollback,true);
  assert.match(readFileSync(target,'utf8'),/新版本/);
  appendFileSync(join(source,'dist/workbuddy/panel.html'),'fault');
  assert.throws(()=>manage('upgrade'),/PACKAGE_INVALID/);
  assert.equal(manage('rollback').state,'waiting');
  assert.equal(readFileSync(target,'utf8'),initialSkill);
  changeSkill(initialSkill);
  assert.equal(manage('remove').state,'new');
  assert.ok(!existsSync(target));
  assert.ok(existsSync(join(skills,'aurora-workbuddy')));
  assert.equal(readFileSync(join(old,'space'),'utf8'),'legacy');
  assert.throws(()=>manage('install'),/PACKAGE_INVALID/);
  const panel='dist/workbuddy/panel.html';
  writeFileSync(join(source,panel),readFileSync(join(source,panel)).subarray(0,-5));
  const next=manage('install');
  appendFileSync(target,'自定义');
  assert.equal(manage('status').skill,'conflict');
  manage('upgrade');
  manage('remove');
  assert.match(readFileSync(target,'utf8'),/自定义/);
  assert.equal(manage('install').skill,'conflict');
  assert.match(readFileSync(target,'utf8'),/自定义/);
  client=await connect(home,manage('status').config);
  await assert.rejects(client.call(view,'task',{key:randomUUID(),name:'旧面板'}));
  const now=await client.open();await check(now);
  await client.call(now,'task',input);await check(now);
  assert.ok(original.workspace.id);
 }finally{await original.close()}
});

test('WB2-A occupied or unrecognized personal root is never initialized as an empty replacement',async t=>{
 const {personalSession}=await import('../../src/server/workbuddy-personal-space.ts');
 const base=directory(t),root=join(base,'space'),other=join(base,'other');
 mkdirSync(other);symlinkSync(other,root);
 await assert.rejects(personalSession(base)({action:'list'}));
 assert.deepEqual(readdirSync(other),[]);
 renameSync(root,join(base,'unsafe'));
 const use=personalSession(base);
 await use({action:'list'});
 const held=inspectWorkBuddySpace(root);
 try{await assert.rejects(use({action:'backup'}))}finally{held.lease.close()}
 const file=join(root,'aurora.sqlite');
 renameSync(file,file+'.old');
 await assert.rejects(use({action:'list'}));
 assert.ok(!existsSync(file));
 renameSync(file+'.old',file);
 const bad=new DatabaseSync(file);
 bad.exec('PRAGMA user_version=99999');bad.close();
 const before=readFileSync(file);
 await assert.rejects(use({action:'task',key:randomUUID(),name:'不可用'}));
 assert.deepEqual(readFileSync(file),before);
 renameSync(root,root+'.old');
 await assert.rejects(personalSession(base)({action:'list'}));
 assert.ok(!existsSync(root));
});

test('WB2-A local archive preserves exact source, original bytes, late-write protection and previous generation',async t=>{
 const {personalSession}=await import('../../src/server/workbuddy-personal-space.ts');
 const {generation}=await import('../../src/server/workspace-generation.ts');
 const base=directory(t),root=join(base,'space');
 const call=personalSession(base);
 const create={action:'case',name:'独立维护',key:randomUUID()};
 await call(create);
 const d=await call({action:'knowledge',name:'观察笔记',body:'周末样本',key:randomUUID()});
 const read={action:'read',id:d.draftId,revision:1};
 assert.equal((await call(read)).body,'周末样本');
 const {id}=await call({action:'task',name:'现场报告',key:randomUUID()});
 const host=reviewWorkBuddySpace(root).open();
 const work=(op,args={})=>host.work({op,key:randomUUID(),...args},{},()=>{});
 let reference,report;
 try{
  const note=await work('kSave',{name:'统计标准',body:'本地原文'});
  const {stamp}=await work('kCompare',note);
  const k=await work('kConfirm',{...note,stamp});
  reference=(await work('kView',{id:k.id,version:k.version})).reference;
  const task=async()=>{
   const v=await work('taskView',{id});
   return {id,rev:v.item.revision,collab:v.chat.revision,version:v.current.version,draft:v.draft?.revision??0};
  };
  await work('publish',{...await task(),materials:[{reference,range:{kind:'full'}}],body:'核验现场'});
  report=await work('report',{...await task(),title:'现场报告',source:'本人',text:'分时段',file:{name:'记录.bin',bytes:'AP8='}});
  assert.equal((await work('taskView',{id})).self.canComplete,true);
 }finally{await host.close()}
 const {backup}=await call({action:'backup'});
 const before=await call({action:'preview',backup});
 assert.equal(before.incoming.knowledge,1);
 assert.ok(before.incoming.contents>1);
 const other=personalSession(base);
 await other({action:'task',name:'预览后的操作',key:randomUUID()});
 await assert.rejects(call({action:'restore',confirm:before.confirm}),/STALE/);
 // New tasks include an initial formal brief. Core must retain that version,
 // even after a new preview. A fresh archive can be restored.
 await assert.rejects(call({action:'preview',backup}),/OPERATIONS_CHANGED/);
 const current=await call({action:'backup'});
 const disk=await call({action:'preview',backup:current.backup});
 const low=t.mock.method(fs,'statfsSync',()=>({bsize:4096,bavail:0}));
 syncBuiltinESMExports();
 try{
  await assert.rejects(call({action:'restore',confirm:disk.confirm}),/NO_SPACE/);
  await assert.rejects(call({action:'preview',backup:current.backup}),/NO_SPACE/);
  await assert.rejects(call({action:'backup'}),/NO_SPACE/);
  assert.equal(generation(root).dir,root);
 }finally{low.mock.restore();syncBuiltinESMExports()}
 const preview=await call({action:'preview',backup:current.backup});
 assert.equal(preview.current.tasks,2);
 assert.equal(preview.incoming.tasks,2);
 await assert.rejects(other({action:'restore',confirm:preview.confirm}),/STALE/);
 const result=await call({action:'restore',confirm:preview.confirm});
 assert.equal(result.durable,true);
 await assert.rejects(other({action:'task',name:'旧面板',key:randomUUID()}),/STALE_VIEW/);
 const again=personalSession(base);
 await again(create);
 const list=await again({action:'list'});
 assert.equal(list.cases.length,1);
 assert.equal(list.tasks.length,2);
 assert.equal((await again(read)).body,'周末样本');
 assert.equal((await again({action:'preview',backup:result.protection})).incoming.tasks,2);
 const restored=reviewWorkBuddySpace(root).open();
 try{
  const v=await restored.work({op:'taskView',key:randomUUID(),id},{},()=>{});
  assert.deepEqual(v.current.materials[0].reference,reference);
  assert.equal(v.reports[0].reportId,report.reportId);
 }finally{await restored.close()}
 const contents=join(generation(root).dir,'contents');
 assert.ok(readdirSync(contents).some(f=>readFileSync(join(contents,f,'payload')).toString('base64')==='AP8='));
 renameSync(join(root,'aurora-active'),join(root,'lost'));
 await assert.rejects(personalSession(base)({action:'list'}),/SPACE_CHANGED/);
});

test('WB2-A corrupt, foreign and incomplete backups cannot change the active record',async t=>{
 const {personalSession}=await import('../../src/server/workbuddy-personal-space.ts');
 const base=directory(t),call=personalSession(base);
 await call({action:'task',name:'不应被改动',key:randomUUID()});
 for(const fault of ['wrong product','missing','corrupt']){
  const {backup}=await call({action:'backup'});
  const dir=join(base,'backups',backup),file=join(dir,'records.aurora');
  const {confirm}=await call({action:'preview',backup});
  if(fault==='missing')renameSync(file,file+'.bad');
  if(fault==='corrupt')appendFileSync(file,'x');
  if(fault==='wrong product'){
   const path=join(dir,'manifest.json'),m=JSON.parse(readFileSync(path));
   writeFileSync(path,JSON.stringify({...m,product:'other'}));
  }
  await assert.rejects(call({action:'restore',confirm}));
  await assert.rejects(call({action:'preview',backup}));
  assert.equal((await call({action:'list'})).tasks[0].name,'不应被改动');
  assert.equal(existsSync(join(base,'space','aurora-active')),false);
 }
});

test('WB2-A first-launch collision, interrupted program switch, occupied update and independent clear',async t=>{
 const home=directory(t),base=join(home,'.aurora-workbuddy-personal'),source=join(home,'package');
 const {personalSession}=await import('../../src/server/workbuddy-personal-space.ts');
 const {serveLocalPage}=await import('../../src/server/workbuddy-http.ts');
 const foreign=join(home,'other');
 const sibling=openWorkBuddy(foreign);
 t.after(()=>sibling.close());
 const inputs=await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
 assert.deepEqual(inputs.filter(x=>/node_modules\/(?:@earendil-works|@mariozechner|react)|src\/client\/|src\/server\/(?:pi\/|local-host\.|storage\.|workbuddy-portability\.|model-settings\.|channel-host\.|device-host\.)/.test(x)),[]);
 const manage=await installer(source,base);
 manage('install');
 const use=personalSession(base);
 await use({action:'task',key:randomUUID(),name:'待保护'});
 const root=join(base,'space');
 const held=inspectWorkBuddySpace(root);
 try{assert.throws(()=>manage('upgrade'),/INSTALL_BUSY/)}finally{held.lease.close()}
 const writer=reviewWorkBuddySpace(root).open();
 const op={op:'kSave',key:randomUUID(),name:'升级中的笔记',body:'写入不可打断'};
 const pending=writer.work(op,{},()=>{});
 const closing=writer.close();
 assert.throws(()=>manage('upgrade'),/INSTALL_BUSY/);
 const receipt=await pending;await closing;
 assert.equal((await use({action:'read',id:receipt.draftId,revision:1})).body,op.body);
 renameSync(join(base,'app'),join(base,'switching'));
 assert.equal(manage('status').state,'waiting');
 assert.ok(existsSync(join(base,'app/node')));
 assert.throws(()=>manage('clear'));
 const backup=await use({action:'backup'});
 const preview=await use({action:'preview',backup:backup.backup});
 await use({action:'restore',confirm:preview.confirm});
 const state=manage('remove');
 assert.ok(state.clearKey);
 assert.throws(()=>manage('clear','wrong'));
 assert.ok(existsSync(root));
 const page=await serveLocalPage(manage);
 try{
  const u=new URL(page.url);
  const response=await fetch(u.origin+'/local',{method:'POST',body:JSON.stringify({action:'clear',confirm:state.clearKey}),headers:{origin:'https://other.invalid','content-type':'application/json'}});
  assert.equal(response.status,403);
 }finally{page.close()}
 for(const dir of [root,join(root,'contents',readdirSync(join(root,'contents'))[0]),join(base,'backups',backup.backup)]){
  const unowned=join(dir,'foreign');
  mkdirSync(unowned);writeFileSync(join(unowned,'original'),'keep');
  assert.throws(()=>manage('clear',manage('status').clearKey));
  assert.equal(readFileSync(join(unowned,'original'),'utf8'),'keep');
  assert.ok(existsSync(join(base,'backups',backup.backup)));
  renameSync(unowned,join(home,randomUUID()));
 }
 assert.equal(manage('clear',manage('status').clearKey).state,'new');
 assert.ok(!existsSync(root));
 assert.ok(existsSync(join(foreign,'aurora.sqlite')));
 assert.ok(sibling.workspace.id);
});

test('WB2-A clear accepts only owned records while the Core lease is held',async t=>{
 const home=directory(t),base=join(home,'profile'),root=join(base,'space');
 const {personalSession}=await import('../../src/server/workbuddy-personal-space.ts');
 const use=personalSession(base);
 await use({action:'knowledge',key:randomUUID(),name:'个人笔记',body:'合成正文'});
 const {backup}=await use({action:'backup'});
 const {confirm}=await use({action:'preview',backup});
 await use({action:'restore',confirm});
 const manage=await installer(home,base);
 const journal=join(root,'host-lease.sqlite-journal');
 writeFileSync(journal,'foreign');
 const clear=()=>manage('clear',manage('status').clearKey);
 assert.throws(clear);
 assert.equal(readFileSync(journal,'utf8'),'foreign');
 renameSync(journal,join(home,'not-ours'));
 const foreign=join(root,'loose-file');
 writeFileSync(foreign,'foreign');
 assert.throws(clear);
 assert.equal(readFileSync(foreign,'utf8'),'foreign');
 renameSync(foreign,join(home,'preserved'));
 assert.equal(clear().state,'new');
 assert.equal(existsSync(root),false);
});

test('WB04 / WB09 · packaged personal transport returns a full long draft and survives oversize input',{timeout:60000},async t=>{
 const home=directory(t),source=join(home,'包'),base=join(home,'.aurora-workbuddy-personal');
 await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
 const manage=await installer(source,base),first=manage('install');
 assert.equal(first.skill,'missing');
 mkdirSync(join(home,'.workbuddy'));
 assert.equal(manage('skill').skill,'ready');
 const client=await connect(home,first.config);
 t.after(()=>client.close());
 const ask=(turn,op,args={})=>client.ask('tools/call',{name:'aurora_work',arguments:{op,...args},
  _meta:{'workbuddy.ai/conversationId':'long','workbuddy.ai/requestId':turn}});
 const result=r=>JSON.parse(r.result.content[0].text);
 const {id}=result(await ask('a','record',{name:'长稿'}));
 assert.equal(result(await ask('b','continue')).task.id,id);
 const body='甲\n"乙'.repeat(50000);
 assert.ok(result(await ask('b','submit',{body})).saved);
 assert.equal(result(await ask('c','continue')).task.body,body);
 assert.ok((await ask('c','submit',{body:body+'多'})).result.isError);
 assert.ok(result(await ask('c','submit',{body})).saved);
 assert.ok((await ask('d','submit',{body:'x'.repeat(1600000)})).error);
 assert.equal(result(await ask('e','status')).id,id);
 const panel=await client.ask('tools/call',{name:'aurora_panel',arguments:{},
  _meta:{'workbuddy.ai/conversationId':'long','workbuddy.ai/requestId':'open'}});
 const view=panel.result._meta.view;
 const {backup}=await client.call(view,'backup');
 const {confirm}=await client.call(view,'preview',{backup});
 await client.call(view,'restore',{confirm});
 const late=await ask('open','record',{name:'旧面板迟到登记'});
 assert.equal(late.result.content[0].text,'STALE_VIEW');
 assert.equal((await client.call(await client.open(),'list')).tasks.length,1);
});

test('续办 1 · 安装入口只取父进程的逐轮委托，缺失不转交用户',async t=>{
 const home=directory(t),source=join(home,'候选'),base=join(home,'.aurora-workbuddy-personal');
 await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
 const config=(await installer(source,base))('install').config;
 const agreement={operation:randomUUID(),year:new Date().getFullYear(),quote:'今年续约看净收入'};
 let allow=true;
 const client=await connect(home,config,({nonce,binding})=>({nonce,proof:allow?{...binding,agreement}:null}));
 t.after(()=>client.close());
 const view=await client.open();
 await client.call(view,'list');
 const call=async (turn,args)=> (await client.ask('tools/call',{name:'aurora_work',arguments:args,
  _meta:{'workbuddy.ai/conversationId':'a','workbuddy.ai/requestId':turn,agreement}})).result.content[0].text;
 const x=JSON.parse(await call('a',{op:'learn'}));
 assert.equal(x.version,1);
 assert.equal(JSON.parse(await call('a',{op:'learn'})).id,x.id);
 allow=false;
 assert.doesNotMatch(await call('b',{op:'learn'}),/指定任务|"version"/);
 assert.equal((await client.call(view,'list')).tasks.length,0);
});

test('S1 standard update retains personal data, original connector and just the granted task and method', {timeout:60000},async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const {emptyKnowledgeSnapshot}=await import('../../src/shared/knowledge-contracts.ts');
 const home=directory(t),base=join(home,'.aurora-workbuddy-personal'),source=join(home,'bundle');
 const host=await startLocalHost({dataDir:join(home,'desktop'),linkDir:join(home,'.aurora-link'),port:0});
 const admin=async input=>{
  const r=await fetch(host.origin+'/api/personal-link',{method:'POST',headers:{origin:host.origin,'content-type':'application/json','x-aurora-link':'1'},body:JSON.stringify(input)});
  assert.equal(r.status,200);return r.json();
 };
 let client;
 try{
  const workspaceId=host.workspace.id;
  const create=name=>host.management.createTask({name,workspaceId,operationId:randomUUID()});
  const task=create('授权任务'),other=create('未授权任务');
  const method=await host.management.knowledge.confirm({workspaceId,id:randomUUID(),operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,
   snapshot:{...emptyKnowledgeSnapshot(),name:'示例方法',category:'方法知识',summary:'报价合计',body:'不共享正文'},reason:''});
  const scope={kind:'task',id:task.id,methods:[{id:method.id,version:1}]};
  await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
  const manage=await installer(source,base),config=manage('install').config;
  client=await connect(home,config);
  let view=await client.open();
  await client.call(view,'task',{name:'个人任务',key:randomUUID()});
  await client.call(view,'knowledge',{name:'个人知识',body:'原稿',key:randomUUID()});
  const personal=await client.call(view,'list');
  const link=body=>client.call(view,'link',{body:JSON.stringify(body)});
  const {request}=await link({op:'request'});
  assert.ok((await admin({op:'approve',request,scope})).ok);
  const first=await link({op:'open'});
  assert.ok(first.agent);
  const grant=await admin({op:'manage'});
  assert.deepEqual(grant.agents[0].scope,scope);
  const binding=join(base,'personal-link.json'),db=join(base,'space/aurora.sqlite');
  const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
  const saved=[db,binding].map(digest);
  assert.throws(()=>manage('upgrade'),/INSTALL_BUSY/);
  await client.close();client=undefined;
  assert.deepEqual(manage('upgrade').config,config);
  assert.deepEqual([db,binding].map(digest),saved);
  client=await connect(home,config);view=await client.open();
  const {agent,epoch}=await link({op:'open'});
  assert.equal(agent,first.agent);
  assert.deepEqual(await admin({op:'manage'}),grant);
  assert.deepEqual((await link({op:'list',epoch})).tasks.map(x=>x.id),[task.id]);
  assert.ok((await link({op:'read',epoch,id:other.id})).error);
  const methods=await link({op:'methods',epoch,id:task.id});
  assert.deepEqual(methods.methods.map(({id,version})=>({id,version})),scope.methods);
  assert.doesNotMatch(JSON.stringify(methods),/不共享正文/);
  await link({op:'personal'});
  view=await client.open();
  assert.deepEqual(await client.call(view,'list'),personal);
 }finally{await client?.close();await host.close()}
});

test('S1 only retires recognized predecessors and refuses a foreign previous installation', {timeout:60000},async t=>{
 const home=directory(t),base=join(home,'.aurora-workbuddy-personal'),source=join(home,'bundle');
 await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
 const manage=await installer(source,base);
 const config=manage('install').config;
 manage('upgrade');
 const prev=join(base,'previous'),app=join(base,'app'),ticket=join(prev,'installation');
 const id=readFileSync(ticket),cards=readFileSync(join(base,'cards'));
 writeFileSync(ticket,randomUUID());
 assert.equal(manage('status').rollback,false);
 assert.throws(()=>manage('upgrade'),/PACKAGE_INVALID/);
 assert.throws(()=>manage('rollback'),/PACKAGE_INVALID/);
 assert.deepEqual(readFileSync(join(base,'cards')),cards);
 writeFileSync(ticket,id);
 const manifest=join(prev,'package.json'),original=readFileSync(manifest);
 for(const change of [{format:1},{name:'other'},{arch:'other'},{platform:'other'},
  {schema:35},{schema:999},{schema:'36'},{schema:null}]){
  writeFileSync(manifest,JSON.stringify({...JSON.parse(original),...change}));
  assert.equal(manage('status').rollback,false);
  for(const op of ['upgrade','rollback'])assert.throws(()=>manage(op),/PACKAGE_INVALID/);
  assert.deepEqual(readFileSync(join(base,'cards')),cards);
 }
 writeFileSync(manifest,original);
 renameSync(prev,join(base,'switching'));
 assert.equal(manage('status').rollback,true);
 assert.deepEqual(manage('rollback').config,config);
 assert.deepEqual(readFileSync(join(app,'installation')),id);
});

test('S1 predecessor window is bounded by both the first paired release and the target',async()=>{
 const {earlierBuddySchema}=await import('../../src/server/workbuddy-workspace.ts');
 for(const schema of [35,36.5,37,38,'36',null])assert.equal(earlierBuddySchema(schema,37),false);
 assert.equal(earlierBuddySchema(36,37),true);
 assert.equal(earlierBuddySchema(36,38),true);
});
