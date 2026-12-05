import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
  t.after(()=>{entry('停止');rmSync(root,{recursive:true,force:true});});
  const first=entry('启动'); assert.equal(first.status,0,first.stdout+first.stderr);
  const instance=receipt(); assert.equal(instance.repo,repo); assert.equal(instance.port,port);
  const workspace=JSON.parse(first.stdout.trim()).workspace;
  assert.equal(entry('启动').status,0); assert.equal(receipt().pid,instance.pid);
  // A real wrong origin must fail without stopping the running process.
  const rejected=entry('更新并启动'); assert.equal(rejected.status,1); assert.match(rejected.stdout,/origin/); process.kill(instance.pid,0);
  {const stopped=entry('停止');assert.equal(stopped.status,0,stopped.stdout+stopped.stderr);} {const stopped=entry('停止');assert.equal(stopped.status,0,stopped.stdout+stopped.stderr);}
  const reopened=entry('启动'); assert.equal(reopened.status,0,reopened.stdout); assert.equal(JSON.parse(reopened.stdout.trim()).workspace,workspace);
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
  assert.equal(entry('启动').status,1); assert.ok(existsSync(join(data,'launcher/operation.lock'))); rmSync(join(data,'launcher/operation.lock'),{recursive:true});
  const concurrent=()=>new Promise(resolve=>{
    const child=spawn('/bin/bash',[join(repo,'启动 OptraCall-Aurora.command')],{cwd:root,env}); let output=''; child.stdout.on('data',c=>output+=c); child.on('exit',code=>resolve({code,output}));
  });
  const results=await Promise.all([concurrent(),concurrent()]); assert.ok(results.some(r=>r.code===0),JSON.stringify(results));
  assert.ok(results.every(r=>r.code===0 || /Another Aurora operation/.test(r.output)),JSON.stringify(results));
  assert.equal(entry('启动').status,0); {const stopped=entry('停止');assert.equal(stopped.status,0,stopped.stdout+stopped.stderr);}
});
