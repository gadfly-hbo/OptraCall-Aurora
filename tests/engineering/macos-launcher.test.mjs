import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:net';
import { createHash, randomUUID } from 'node:crypto';
import { openProductPage } from '../../scripts/macos/open-product.mjs';
const source = fileURLToPath(new URL('../../', import.meta.url));
const run = (cmd,args,options={}) => spawnSync(cmd,args,{encoding:'utf8',timeout:30_000,...options});
async function freePort() {
  const server=createServer(); await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const port=server.address().port; await new Promise(r=>server.close(r)); return port;
}
test('real command entries: isolated persistent Host, concurrency, identity, failed preflight and occupied port', async t => {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-launcher-')));
  const repo=join(root,'repo with spaces'); mkdirSync(repo);
  for (const path of ['scripts','src','contracts','package.json','versions.json','package-lock.json','.gitignore','启动 OptraCall-Aurora.command','停止 OptraCall-Aurora.command','更新并启动 OptraCall-Aurora.command']) cpSync(join(source,path),join(repo,path),{recursive:true});
  writeFileSync(join(repo,'.node-version'),`${process.versions.node}\n`);
  symlinkSync(join(source,'node_modules'),join(repo,'node_modules'),'dir');
  const bin=join(repo,'.local/toolchain',`node-v${process.versions.node}-${process.platform === 'darwin'?'darwin':'linux'}-${process.arch}`,'bin'); mkdirSync(bin,{recursive:true});
  symlinkSync(process.execPath,join(bin,'node'));
  for (const args of [['init','-b','main'],['add','.'],['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture']]) assert.equal(run('git',args,{cwd:repo}).status,0);
  const build=run(process.execPath,['scripts/build.mjs'],{cwd:repo}); assert.equal(build.status,0,build.stderr);
  const port=await freePort(); const data=join(root,'data');
  const nativeOpenLog=join(root,'native-open.txt'),nativeOpen=join(root,'native-open.mjs');
  writeFileSync(nativeOpen,`import childProcess from 'node:child_process';
import {appendFileSync} from 'node:fs';import {syncBuiltinESMExports} from 'node:module';
const original=childProcess.execFile;childProcess.execFile=(file,args,options,callback)=>{
if(file==='/usr/bin/open'){appendFileSync(${JSON.stringify(nativeOpenLog)},JSON.stringify({file,args})+'\\n');callback(null,'','');return {};}
return original(file,args,options,callback);};syncBuiltinESMExports();`);
  const env={...process.env,PATH:'/usr/bin:/bin',AURORA_DATA_DIR:data,AURORA_PORT:String(port),NODE_OPTIONS:`--import=${pathToFileURL(nativeOpen).href}`};
  env.HOME=root;
  delete env.AURORA_OPENAI_CREDENTIAL_FILE;
  const credentials=join(root,'.config','optracall-aurora','credentials');
  mkdirSync(credentials,{recursive:true,mode:0o700});
  const sample=randomUUID();
  writeFileSync(join(credentials,'openai.key'),sample,{mode:0o600});
  const entry=(name,extra={})=>run('/bin/bash',[join(repo,`${name} OptraCall-Aurora.command`)],{cwd:root,env,...extra});
  const receipt=()=>JSON.parse(readFileSync(join(data,'launcher/instance.json'),'utf8'));
  let initialInstance;
  t.after(()=>{
    entry('停止');
    // Fault injection deliberately withholds SIGTERM; retain our known child
    // handle so a failing assertion cannot strand that disposable Host.
    if (initialInstance && run('/bin/ps',['-ww','-p',String(initialInstance.pid),'-o','command=']).stdout.includes(initialInstance.token)) {
      try {process.kill(initialInstance.pid,'SIGTERM');} catch(error) {if(error.code!=='ESRCH')throw error;}
    }
    rmSync(root,{recursive:true,force:true});
  });
  const market={repo:'example/private',publisher:123,login:'example',repositoryId:'XYZ',anchor:'1'.repeat(40)};
  delete env.AURORA_MARKET_CONNECTION;
  mkdirSync(join(data,'launcher'),{recursive:true,mode:0o700});
  writeFileSync(join(data,'launcher/market.json'),JSON.stringify(market),{mode:0o600});
  const first=entry('启动'); assert.equal(first.status,0,first.stdout+first.stderr+(existsSync(join(data,'launcher/host.log'))?readFileSync(join(data,'launcher/host.log'),'utf8'):''));
  const instance=receipt(); assert.equal(instance.repo,repo); assert.equal(instance.port,port);
  initialInstance=instance;
  const workspace=JSON.parse(first.stdout.trim()).workspace;
  const readMarket=async()=>fetch('http://127.0.0.1:'+port+'/api/market').then(r=>r.json());
  assert.deepEqual(await readMarket(),{contract:'aurora.market-connection/1',state:'absent',route:null});
  assert.deepEqual(JSON.parse(readFileSync(join(data,'launcher/market.json'),'utf8')),market);
  const model=await (await fetch(`http://127.0.0.1:${port}/api/workspace/model`)).json();
  assert.equal(model.routes.find(r=>r.route==='official').available,true,'product Host discovers the dedicated reference');
  assert.equal(model.saved,null);
  assert.equal(model.latest,null);
  assert.ok(!JSON.stringify(model).includes(sample)&&!JSON.stringify(model).includes(credentials));
  assert.equal(JSON.parse(first.stdout.trim()).url,`http://127.0.0.1:${port}/`);
  for(let attempt=0;attempt<120&&!readFileSync(join(data,'launcher/host.log'),'utf8').includes('"event":"product_page"');attempt++) await new Promise(r=>setTimeout(r,50));
  const pageEvents=()=>readFileSync(join(data,'launcher/host.log'),'utf8').split('\n').filter(line=>line.includes('"event":"product_page"')).map(JSON.parse);
  assert.equal(pageEvents().length,1);assert.equal(pageEvents()[0].url,`http://127.0.0.1:${port}/`);
  const runProfile=async (args,overrides,available)=>{
    const child=spawn(process.execPath,['dist/server/main.mjs',...args],{cwd:repo,env:{
      ...env,TMPDIR:root,AURORA_DATA_DIR:join(root,'standard'),AURORA_PORT:'0',...overrides,
    },stdio:['ignore','pipe','ignore']});
    const exit=once(child,'exit');
    const lines=createInterface({input:child.stdout});
    const timer=setTimeout(()=>child.kill('SIGTERM'),20000);
    try{
      const {value}=await lines[Symbol.asyncIterator]().next();
      const {origin}=JSON.parse(value);
      assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/u);
      assert.notEqual(origin,`http://127.0.0.1:${port}`);
      const view=await (await fetch(origin+'/api/workspace/model')).json();
      assert.equal(view.routes.length,1);
      assert.equal(view.routes[0].available,available);
      assert.equal(view.saved,null);
      assert.equal(view.latest,null);
      assert.notEqual(view.workspaceId,workspace);
      assert.equal((await (await fetch(origin+'/api/market')).json()).state,'absent');
      return view.workspaceId;
    }finally{
      clearTimeout(timer);
      child.kill('SIGTERM');
      await exit;
    }
  };
  const standard=await runProfile([],{AURORA_MARKET_CONNECTION:'',AURORA_COMPATIBLE_BASE_URL:''},false);
  const trial=()=>runProfile(['--model-trial'],{
    AURORA_DATA_DIR:data,AURORA_PORT:String(port),AURORA_OPENAI_CREDENTIAL_FILE:'',
    AURORA_MARKET_CONNECTION:'invalid',AURORA_COMPATIBLE_MODEL:'sample',
    AURORA_COMPATIBLE_BASE_URL:'https://example.invalid',AURORA_COMPATIBLE_CREDENTIAL_FILE:join(root,'other'),
  },true);
  const fresh=await trial();
  assert.notEqual(fresh,standard);
  assert.notEqual(fresh,await trial());
  assert.equal(receipt().pid,instance.pid);
  const otherPort=await freePort();
  const actualPort=entry('启动',{env:{...env,AURORA_PORT:String(otherPort)}});
  assert.equal(actualPort.status,0,actualPort.stdout);assert.equal(JSON.parse(actualPort.stdout.trim()).browser.url,`http://127.0.0.1:${port}/`);
  assert.equal(pageEvents().length,1,'reopening must not spawn a second worker');
  const failedOpen=await openProductPage(instance,{platform:'darwin',execute:async()=>{throw new Error('synthetic native open failure');}});
  assert.equal(failedOpen.state,'manual');assert.equal(failedOpen.reason,'automatic_open_failed');
  assert.equal((await(await fetch(`http://127.0.0.1:${port}/api/health`)).json()).status,'ok');process.kill(instance.pid,0);
  assert.equal(entry('启动').status,0); assert.equal(receipt().pid,instance.pid);
  const originalReceipt=readFileSync(join(data,'launcher/instance.json'),'utf8');
  const localizedEnv={...env,LANG:'zh_CN.UTF-8',LC_ALL:'zh_CN.UTF-8',LC_TIME:'zh_CN.UTF-8',TZ:'UTC'};
  for (const variant of [localizedEnv,{...env,LC_ALL:'C',TZ:'Pacific/Auckland'},{...env,LC_ALL:'en_US.UTF-8',TZ:'America/Los_Angeles'}]) {
    const repeated=entry('启动',{env:variant});
    assert.equal(repeated.status,0,repeated.stdout+repeated.stderr);
    assert.equal(JSON.parse(repeated.stdout.trim()).pid,instance.pid);
    assert.equal(readFileSync(join(data,'launcher/instance.json'),'utf8'),originalReceipt);
  }
  // A failed observation cannot prove shutdown. Inject only into the temporary
  // command process; keep the real fixture Host alive for a failure-capable check.
  const faultPath=join(root,'ps-fault.mjs');
  writeFileSync(faultPath, `import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
const originalKill=process.kill.bind(process); let signalled=false;
process.kill=(pid,signal)=>{if(signal==='SIGTERM'){signalled=true;return true;}return originalKill(pid,signal);};
const originalExec=childProcess.execFileSync;
childProcess.execFileSync=(file,args,...options)=>{if(signalled && file==='/bin/ps' && args.includes('stat='))throw new Error('controlled ps failure');return originalExec(file,args,...options);};
syncBuiltinESMExports();`);
  const uncertain=entry('停止',{env:{...env,NODE_OPTIONS:`--import=${pathToFileURL(faultPath).href}`}});
  assert.equal(uncertain.status,1,uncertain.stdout); assert.equal(receipt().pid,instance.pid); process.kill(instance.pid,0);
  // A real wrong origin must fail without stopping the running process.
  const rejected=entry('更新并启动'); assert.equal(rejected.status,1); assert.match(rejected.stdout,/origin/); process.kill(instance.pid,0);
  const failedUpdate=JSON.parse(rejected.stdout.trim());
  assert.equal(failedUpdate.currentHead,instance.commit); assert.equal(failedUpdate.running.pid,instance.pid);
  {const stopped=entry('停止',{env:localizedEnv});assert.equal(stopped.status,0,stopped.stdout+stopped.stderr);} {const stopped=entry('停止');assert.equal(stopped.status,0,stopped.stdout+stopped.stderr);}
  const reopened=entry('启动',{env:localizedEnv}); assert.equal(reopened.status,0,reopened.stdout); assert.equal(JSON.parse(reopened.stdout.trim()).workspace,workspace);
  assert.equal(entry('启动').status,0); // a Chinese/UTC creator must match a C/default observer
  {const stopped=entry('停止');assert.equal(stopped.status,0,stopped.stdout+stopped.stderr);}
  const dedicated=join(credentials,'openai.key');
  const alternate=join(credentials,'OpenAI.key');
  for(const [ref,compatible] of [['',dedicated],[join(root,'missing'),existsSync(alternate)?alternate:dedicated]]){
    const overridden=entry('启动',{env:{...env,AURORA_OPENAI_CREDENTIAL_FILE:ref,
      AURORA_COMPATIBLE_MODEL:'sample',AURORA_COMPATIBLE_BASE_URL:'https://example.invalid',
      AURORA_COMPATIBLE_CREDENTIAL_FILE:compatible}});
    assert.equal(overridden.status,0);
    const view=await (await fetch(`http://127.0.0.1:${port}/api/workspace/model`)).json();
    assert.deepEqual(view.routes.map(r=>r.available),[false,false]);
    assert.equal(entry('停止').status,0);
  }
  // Occupied port is not ours and must remain alive after all failed operations.
  const unrelated=spawn(process.execPath,['-e',`require('net').createServer().listen(${port},'127.0.0.1',()=>console.log('ready'))`],{stdio:['ignore','pipe','pipe']});
  t.after(()=>unrelated.kill('SIGTERM'));
  await new Promise((resolve,reject)=>{unrelated.stdout.once('data',resolve);unrelated.once('exit',()=>reject(new Error('unrelated server exited')));});
  assert.equal(entry('启动').status,1); process.kill(unrelated.pid,0);
  writeFileSync(join(data,'launcher/instance.json'),JSON.stringify({...instance,pid:unrelated.pid}));
  const stale=entry('停止'); assert.equal(stale.status,1); assert.match(stale.stdout,/identity/); process.kill(unrelated.pid,0);
  rmSync(join(data,'launcher/instance.json')); unrelated.kill('SIGTERM'); await new Promise(r=>unrelated.once('exit',r));
  // An existing operation lock fails closed and is never removed by a non-owner.
  mkdirSync(join(data,'launcher/operation.lock'));
  assert.equal(entry('启动').status,1); assert.ok(existsSync(join(data,'launcher/operation.lock')));
  const otherOperation=entry('更新并启动'); assert.equal(otherOperation.status,1);
  const otherFailure=JSON.parse(otherOperation.stdout.trim());
  assert.equal(otherFailure.lockPreserved,true); assert.equal(otherFailure.lockDirectory,join(data,'launcher/operation.lock'));
  assert.equal(otherFailure.running.event,'unknown');
  rmSync(join(data,'launcher/operation.lock'),{recursive:true});
  const concurrent=()=>new Promise(resolve=>{
    const child=spawn('/bin/bash',[join(repo,'启动 OptraCall-Aurora.command')],{cwd:root,env}); let output=''; child.stdout.on('data',c=>output+=c); child.on('exit',code=>resolve({code,output}));
  });
  const results=await Promise.all([concurrent(),concurrent()]); assert.ok(results.some(r=>r.code===0),JSON.stringify(results));
  assert.ok(results.every(r=>r.code===0 || /Another Aurora operation/.test(r.output)),JSON.stringify(results));
  assert.equal(entry('启动').status,0); {const stopped=entry('停止');assert.equal(stopped.status,0,stopped.stdout+stopped.stderr);}
  // Exercise failure *after* preflight using local-only Git transport and
  // explicit synthetic CI/npm. These fixtures do not prove real hosted CI.
  const gitExecutable=run('which',['git']).stdout.trim();
  const remote=join(root,'remote.git');
  assert.equal(run(gitExecutable,['clone','--bare',repo,remote]).status,0);
  for(const args of [['remote','add','origin','https://github.com/gadfly-hbo/OptraCall-Aurora.git'],['config',`url.${remote}.insteadOf`,'https://github.com/gadfly-hbo/OptraCall-Aurora.git']]) assert.equal(run(gitExecutable,args,{cwd:repo}).status,0);
  // get-url normally expands insteadOf. Preserve the production remote check
  // while explicitly controlling only this fixture's local Git transport.
  writeFileSync(join(bin,'git'),`#!/bin/sh\nif [ "$3" = remote ] && [ "$4" = get-url ]; then echo https://github.com/gadfly-hbo/OptraCall-Aurora.git; else exec '${gitExecutable}' "$@"; fi\n`,{mode:0o755});
  const syntheticRun={id:1,head_sha:instance.commit,head_branch:'main',event:'push',path:'.github/workflows/ci.yml',status:'completed',conclusion:'success',html_url:'controlled-local-ci-fixture'};
  const syntheticJobs=['25.9.0','26.14.0'].map(v=>({name:`check (Node ${v})`,status:'completed',conclusion:'success'}));
  writeFileSync(join(bin,'gh'),`#!/bin/sh\ncase "$*" in *'/jobs?'*) echo '${JSON.stringify({jobs:syntheticJobs})}' ;; *) echo '${JSON.stringify({workflow_runs:[syntheticRun]})}' ;; esac\n`,{mode:0o755});
  writeFileSync(join(bin,'npm'),'#!/bin/sh\nexit 42\n',{mode:0o755});
  // A live, preflight-approved update may not use SIGTERM to manufacture an idle window.
  assert.equal(entry('启动').status,0);
  const active=receipt(),receiptFile=join(data,'launcher/instance.json');
  const slot=join(data,'agent-mail-runner','active');
  mkdirSync(slot,{recursive:true,mode:0o700});
  try{
    writeFileSync(receiptFile,JSON.stringify({...active,maintenance:undefined}));
    const old=entry('更新并启动');
    assert.equal(old.status,1);assert.match(old.stdout,/cannot prove a safe handoff/);
    process.kill(active.pid,0);
    writeFileSync(receiptFile,JSON.stringify(active));
    const child=spawn(process.execPath,[join(repo,'scripts/macos/launcher.mjs'),'update'],{cwd:repo,env:{...env,PATH:bin+':'+env.PATH}});
    const exit=once(child,'exit');let output='';
    child.stdout.on('data',chunk=>{output+=chunk;});
    const available=async()=>{const r=await fetch('http://127.0.0.1:'+port+'/api/management');await r.arrayBuffer();return r.status;};
    async function until(expected){
      for(let i=0;i<120;i++){
        if(await available()===expected)return;
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      assert.fail('Expected '+expected+' during maintenance '+output);
    }
    try{
      await until(503);
      assert.match(output,/waiting_for_safe_window/);
      assert.equal(receipt().pid,active.pid);
      assert.equal((await fetch('http://127.0.0.1:'+port+'/api/health')).status,200);
    }finally{child.kill('SIGINT');await exit;}
    assert.match(output,/cancelled/);
    await until(200);
    assert.equal(receipt().pid,active.pid);
  }finally{
    rmSync(slot,{recursive:true});
  }
  const setupFailure=entry('更新并启动');
  assert.match(setupFailure.stdout,/"event":"drained"/,setupFailure.stdout); assert.equal(setupFailure.status,1,setupFailure.stdout);
  let failure=JSON.parse(setupFailure.stdout.trim().split('\n').at(-1));
  assert.equal(failure.currentHead,instance.commit); assert.equal(failure.running.event,'stopped'); assert.equal(failure.lockPreserved,true);
  assert.equal(entry('启动').status,1); assert.ok(existsSync(join(data,'launcher/operation.lock')));
  rmSync(join(data,'launcher/operation.lock'),{recursive:true}); // this setup exited42 without children
  // Resume from a confirmed failed installation on the same compatible build.
  // A17. Neither a cold restart nor a live handoff may reconnect the retired channel.
  const checks=join(root,'checks.txt'),observe=join(root,'checks.mjs');
  writeFileSync(observe,`import {channel} from 'node:diagnostics_channel';import {appendFileSync} from 'node:fs';
    channel('aurora.mail.check').subscribe(e=>{
      if(e.phase==='start')appendFileSync(${JSON.stringify(checks)},process.pid+' '+Date.now()+'\\n');
    });`);
  const checked={env:{...env,NODE_OPTIONS:env.NODE_OPTIONS+' --import='+pathToFileURL(observe).href}};
  const restart=entry('启动',checked);
  assert.equal(restart.status,0,restart.stdout);
  assert.equal(JSON.parse(restart.stdout.trim()).workspace,workspace);
  assert.equal(existsSync(checks),false);
  writeFileSync(join(bin,'npm'),'#!/bin/sh\nexit 0\n',{mode:0o755});
  const updated=entry('更新并启动',checked);
  assert.equal(updated.status,0,updated.stdout+updated.stderr);
  assert.match(updated.stdout,/"event":"drained"/);
  const updatedHost=JSON.parse(updated.stdout.trim().split('\n').at(-1));
  assert.equal(updatedHost.workspace,workspace);
  for(let i=0;i<100&&!existsSync(checks);i++)await new Promise(r=>setTimeout(r,40));
  assert.equal(entry('停止').status,0);
  assert.equal(existsSync(checks),false,'unexpected Agent Mail wake');
  const timeoutFault=join(root,'setup-timeout.mjs');
  writeFileSync(timeoutFault,`const original=setTimeout;globalThis.setTimeout=(fn,ms,...args)=>original(fn,ms===600000?200:ms,...args);`);
  const setupChildFile=join(root,'setup-child.pid');
  writeFileSync(join(bin,'npm'),`#!/bin/sh\necho $$ > '${setupChildFile}'\nexec /bin/sleep 30 >/dev/null 2>&1\n`,{mode:0o755});
  const timedOut=entry('更新并启动',{env:{...env,NODE_OPTIONS:`--import=${pathToFileURL(timeoutFault).href}`}});
  assert.equal(timedOut.status,1,timedOut.stdout);
  failure=JSON.parse(timedOut.stdout.trim().split('\n').at(-1));
  assert.equal(failure.lockPreserved,true); assert.equal(failure.running.event,'stopped');
  const lockOwner=JSON.parse(readFileSync(join(data,'launcher/operation.lock/owner.json'),'utf8'));
  assert.equal(lockOwner.repo,repo); assert.equal(lockOwner.setupPID,lockOwner.setupProcessGroup);
  // This is exactly the process group created by our disposable fixture.
  t.after(()=>{try {process.kill(-lockOwner.setupProcessGroup,'SIGTERM');} catch(error) {if(error.code!=='ESRCH')throw error;}});
  process.kill(Number(readFileSync(setupChildFile,'utf8').trim()),0);
  assert.equal(entry('启动').status,1); assert.ok(existsSync(join(data,'launcher/operation.lock')));
});

test('first update from the actual old launcher opens through the new worker without a second click', async t => {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-first-ui-'))),repo=join(root,'repo with spaces'),publisher=join(root,'publisher'),remote=join(root,'remote.git');
  mkdirSync(repo);
  for(const [file,hash] of [['macos-api-launcher.mjs.txt','6b726e2618712d59746b7e536f068578e9241b167bc324eeba1bad73ecf15afe'],['macos-api-instance.mjs.txt','e35948a37a609666c46217abe4ccb73738d6c5daeb1123e06effc8cdb2049d11']]) assert.equal(createHash('sha256').update(readFileSync(join(source,'tests/fixtures',file))).digest('hex'),hash);
  for(const path of ['scripts','src','contracts','package.json','versions.json','package-lock.json','.gitignore','启动 OptraCall-Aurora.command','停止 OptraCall-Aurora.command','更新并启动 OptraCall-Aurora.command']) cpSync(join(source,path),join(repo,path),{recursive:true});
  cpSync(join(source,'tests/fixtures/macos-api-launcher.mjs.txt'),join(repo,'scripts/macos/launcher.mjs'));
  cpSync(join(source,'tests/fixtures/macos-api-instance.mjs.txt'),join(repo,'scripts/macos/instance.mjs'));
  rmSync(join(repo,'scripts/macos/open-product.mjs'));
  writeFileSync(join(repo,'.node-version'),`${process.versions.node}\n`);
  // Prebuild the exact target outside the setup group; this fixture validates
  // adoption, while the permanent setup-group test owns descendant failures.
  writeFileSync(join(repo,'scripts/codex-setup.sh'),`#!/bin/bash\nset -e\n/bin/cp -R '${publisher}/dist/.' dist/\n`);
  symlinkSync(join(source,'node_modules'),join(repo,'node_modules'),'dir');
  const bin=join(repo,'.local/toolchain',`node-v${process.versions.node}-${process.platform==='darwin'?'darwin':'linux'}-${process.arch}`,'bin');mkdirSync(bin,{recursive:true});symlinkSync(process.execPath,join(bin,'node'));
  const port=await freePort(),data=join(root,'data');
  const stub=join(root,'native-open.mjs');writeFileSync(stub,`import cp from 'node:child_process';import{syncBuiltinESMExports}from'node:module';const original=cp.execFile;cp.execFile=(file,args,options,callback)=>{if(file==='/usr/bin/open'){callback(null,'','');return {};}return original(file,args,options,callback);};syncBuiltinESMExports();`);
  const env={...process.env,PATH:'/usr/bin:/bin',AURORA_DATA_DIR:data,AURORA_PORT:String(port),NODE_OPTIONS:`--import=${pathToFileURL(stub).href}`};
  env.HOME=root;
  delete env.AURORA_OPENAI_CREDENTIAL_FILE;
  const entry=name=>run('/bin/bash',[join(repo,`${name} OptraCall-Aurora.command`)],{cwd:root,env});
  t.after(()=>{entry('停止');rmSync(root,{recursive:true,force:true});});
  for(const args of [['init','-b','main'],['add','.'],['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','old API launcher']]) assert.equal(run('git',args,{cwd:repo}).status,0);
  assert.equal(run(process.execPath,['scripts/build.mjs'],{cwd:repo}).status,0);
  const first=entry('启动');assert.equal(first.status,0,first.stdout+first.stderr+(existsSync(join(data,'launcher/host.log'))?readFileSync(join(data,'launcher/host.log'),'utf8'):''));const workspace=JSON.parse(first.stdout.trim()).workspace;
  assert.equal(readFileSync(join(data,'launcher/host.log'),'utf8').includes('"event":"product_page"'),false);
  const realGit=run('which',['git']).stdout.trim();
  assert.equal(run(realGit,['clone','--bare',repo,remote]).status,0);assert.equal(run(realGit,['clone',remote,publisher]).status,0);
  for(const file of ['launcher.mjs','instance.mjs','open-product.mjs']) cpSync(join(source,'scripts/macos',file),join(publisher,'scripts/macos',file));
  assert.equal(run(realGit,['add','.'],{cwd:publisher}).status,0);
  assert.equal(run(realGit,['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','new UI worker'],{cwd:publisher}).status,0);
  const target=run(realGit,['rev-parse','HEAD'],{cwd:publisher}).stdout.trim();assert.equal(run(realGit,['push','origin','main'],{cwd:publisher}).status,0);
  if(!existsSync(join(publisher,'node_modules'))) symlinkSync(join(source,'node_modules'),join(publisher,'node_modules'),'dir');
  const built=run(process.execPath,['scripts/build.mjs'],{cwd:publisher});assert.equal(built.status,0,built.stderr);
  for(const args of [['remote','add','origin','https://github.com/gadfly-hbo/OptraCall-Aurora.git'],['config',`url.${remote}.insteadOf`,'https://github.com/gadfly-hbo/OptraCall-Aurora.git']]) assert.equal(run(realGit,args,{cwd:repo}).status,0);
  writeFileSync(join(bin,'git'),`#!/bin/sh\nif [ "$3" = remote ] && [ "$4" = get-url ]; then echo https://github.com/gadfly-hbo/OptraCall-Aurora.git; else exec '${realGit}' "$@"; fi\n`,{mode:0o755});
  const ci={id:1,head_sha:target,head_branch:'main',event:'push',path:'.github/workflows/ci.yml',status:'completed',conclusion:'success',html_url:'controlled-local-ci-fixture'};
  const jobs=['25.9.0','26.14.0'].map(v=>({name:`check (Node ${v})`,status:'completed',conclusion:'success'}));
  writeFileSync(join(bin,'gh'),`#!/bin/sh\ncase "$*" in *'/jobs?'*) echo '${JSON.stringify({jobs})}' ;; *) echo '${JSON.stringify({workflow_runs:[ci]})}' ;; esac\n`,{mode:0o755});
  // The running update module is the old file; fast-forward replaces its worker on disk.
  const updated=entry('更新并启动');assert.equal(updated.status,0,updated.stdout+updated.stderr);
  const oldRunning=updated.stdout.split('\n').flatMap(line=>{try{return[JSON.parse(line)];}catch{return[];}}).findLast(value=>value.event==='running');
  assert.equal(oldRunning.port,port);assert.equal(oldRunning.url,undefined,'old in-memory launcher keeps its original receipt format');
  const receipt=JSON.parse(readFileSync(join(data,'launcher/instance.json'),'utf8'));assert.equal(receipt.commit,target);
  const health=await(await fetch(`http://127.0.0.1:${port}/api/health`)).json();assert.equal(health.runtime.commit,target);
  const reopened=await(await fetch(`http://127.0.0.1:${port}/api/workspace`)).json();assert.equal(reopened.workspace.id,workspace);
  const events=()=>readFileSync(join(data,'launcher/host.log'),'utf8').split('\n').filter(line=>line.includes('"event":"product_page"')).map(JSON.parse);
  for(let attempt=0;attempt<120&&!events().length;attempt++) await new Promise(r=>setTimeout(r,50));
  assert.equal(events().length,1);assert.equal(events()[0].url,`http://127.0.0.1:${port}/`);
  assert.ok(['requested','manual'].includes(events()[0].state));assert.notEqual(events()[0].reason,'product_unavailable');
  assert.equal(entry('停止').status,0);assert.equal(events().length,1,'stop must not request a page');
});

test('B07b offline update must prove root release, readable schema and settled local execution',async t=>{
  const {takeUpdateLease}=await import('../../scripts/macos/update-lease.mjs');
  const {startLocalHost}=await import('../../src/server/local-host.ts');
  const {deviceDirectory}=await import('../../src/server/device-eligibility.ts');
  const {DatabaseSync}=await import('node:sqlite');
  const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-offline-update-')));
  const host=await startLocalHost({dataDir:root,port:0});
  const w=host.workspace.id;
  t.after(async()=>{await host.close();rmSync(root,{recursive:true,force:true});});
  assert.throws(()=>takeUpdateLease(root),/locked/);
  await host.close();
  const privateDir=deviceDirectory(root,root,w);
  mkdirSync(privateDir,{mode:0o700});
  const file=join(privateDir,'private.sqlite');
  const db=new DatabaseSync(file);
  db.exec('CREATE TABLE records(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
  db.prepare('INSERT INTO records VALUES(?,?)').run('a',JSON.stringify({status:'unknown'}));
  db.close();
  const before=readFileSync(file);
  assert.throws(()=>takeUpdateLease(root),/reconciliation/);
  assert.deepEqual(readFileSync(file),before);
  const settled=new DatabaseSync(file);
  settled.prepare('UPDATE records SET v=?').run(JSON.stringify({status:'stopped',acked:true}));
  settled.close();
  const lease=takeUpdateLease(root);
  try{await assert.rejects(startLocalHost({dataDir:root,port:0}),/locked/);}finally{lease.close();}
  const path=join(root,'aurora.sqlite'),bad=new DatabaseSync(path);
  bad.exec('PRAGMA user_version=4000');bad.close();
  const frozen=readFileSync(path);
  assert.throws(()=>takeUpdateLease(root),/Unsupported/);
  assert.deepEqual(readFileSync(path),frozen);
});
