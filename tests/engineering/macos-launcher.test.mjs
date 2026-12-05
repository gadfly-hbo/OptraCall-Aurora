import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:net';
const source = fileURLToPath(new URL('../../', import.meta.url));
const run = (cmd,args,options={}) => spawnSync(cmd,args,{encoding:'utf8',timeout:30_000,...options});
async function freePort() {
  const server=createServer(); await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const port=server.address().port; await new Promise(r=>server.close(r)); return port;
}
test('real command entries: isolated persistent Host, concurrency, identity, failed preflight and occupied port', async t => {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-launcher-')));
  const repo=join(root,'repo with spaces'); mkdirSync(repo);
  for (const path of ['scripts','src','package.json','.gitignore','启动 OptraCall-Aurora.command','停止 OptraCall-Aurora.command','更新并启动 OptraCall-Aurora.command']) cpSync(join(source,path),join(repo,path),{recursive:true});
  writeFileSync(join(repo,'.node-version'),`${process.versions.node}\n`);
  symlinkSync(join(source,'node_modules'),join(repo,'node_modules'),'dir');
  const bin=join(repo,'.local/toolchain',`node-v${process.versions.node}-${process.platform === 'darwin'?'darwin':'linux'}-${process.arch}`,'bin'); mkdirSync(bin,{recursive:true});
  symlinkSync(process.execPath,join(bin,'node'));
  for (const args of [['init','-b','main'],['add','.'],['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture']]) assert.equal(run('git',args,{cwd:repo}).status,0);
  const build=run(process.execPath,['scripts/build.mjs'],{cwd:repo}); assert.equal(build.status,0,build.stderr);
  const port=await freePort(); const data=join(root,'data');
  const env={...process.env,PATH:'/usr/bin:/bin',AURORA_DATA_DIR:data,AURORA_PORT:String(port)};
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
  const first=entry('启动'); assert.equal(first.status,0,first.stdout+first.stderr);
  const instance=receipt(); assert.equal(instance.repo,repo); assert.equal(instance.port,port);
  initialInstance=instance;
  const workspace=JSON.parse(first.stdout.trim()).workspace;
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
  const setupFailure=entry('更新并启动'); assert.equal(setupFailure.status,1,setupFailure.stdout);
  let failure=JSON.parse(setupFailure.stdout.trim().split('\n').at(-1));
  assert.equal(failure.currentHead,instance.commit); assert.equal(failure.running.event,'stopped'); assert.equal(failure.lockPreserved,true);
  assert.equal(entry('启动').status,1); assert.ok(existsSync(join(data,'launcher/operation.lock')));
  rmSync(join(data,'launcher/operation.lock'),{recursive:true}); // this setup exited42 without children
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
