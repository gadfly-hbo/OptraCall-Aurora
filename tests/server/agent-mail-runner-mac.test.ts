import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {mkdtempSync,realpathSync,mkdirSync,writeFileSync,rmSync,readFileSync,symlinkSync,linkSync,renameSync,utimesSync} from 'node:fs';
import {join} from 'node:path';
import {homedir,tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {macMiniIdentity,macMiniTool} from './legacy-dispatch/agent-mail-runner-mac.ts';

test('macOS default deny isolates synthetic login, stdin, child commands and sibling files',{skip:process.platform!=='darwin'},async t=>{
 const root=mkdtempSync(join(realpathSync(tmpdir()),'mini-mac-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const authFile=join(root,'login'),work=join(root,'work'),other=join(root,'forbidden');
 writeFileSync(authFile,'fixture',{mode:0o600});writeFileSync(other,'not shared');
 mkdirSync(work);for(const name of ['tmp','home','input'])mkdirSync(join(work,name));
 writeFileSync(join(work,'input','request.json'),'sample');
 const executable=realpathSync('/bin/bash');
 const sha256=createHash('sha256').update(readFileSync(executable)).digest('hex');
 const tool=macMiniTool('codex',{executable,sha256,authFile,hosts:['example.invalid'],verify(){}});
 const command=await tool.open(work);
 t.after(()=>command.close());
 assert.equal(command.executable,'/usr/bin/sandbox-exec');
 const at=command.args.lastIndexOf(executable);assert(at>0);
 const run=spawnSync(command.executable,[...command.args.slice(0,at+1),'-c',`
  IFS= read -r auth < home/.codex/auth.json || [ "$auth" = fixture ] || exit 2
  if printf "" < "$1"; then exit 3; fi
  if printf "" > input/request.json; then exit 4; fi
  if printf "" > home/.codex/auth.json; then exit 5; fi
  echo ok
  if /usr/bin/true; then exit 6; fi
 `,'probe',other],{cwd:work,env:{PATH:'/usr/bin:/bin',HOME:join(work,'home')},encoding:'utf8'});
 assert.match(run.stderr,/fork: Operation not permitted/);assert.notEqual(run.status,0);assert.equal(run.stdout.trim(),'ok');
 assert.equal(readFileSync(authFile,'utf8'),'fixture');
});

test('sandbox can reach only the assigned loopback port and tunnel refuses other hosts',{skip:process.platform!=='darwin'},async t=>{
 const {createServer}=await import('node:net');
 const {execFile}=await import('node:child_process');
 const {promisify}=await import('node:util');
 const root=mkdtempSync(join(realpathSync(tmpdir()),'mini-net-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const authFile=join(root,'login'),work=join(root,'work');
 writeFileSync(authFile,'fixture',{mode:0o600});mkdirSync(work);
 for(const name of ['tmp','home','input'])mkdirSync(join(work,name));
 const other=createServer(socket=>socket.destroy());
 await new Promise<void>(ok=>other.listen(0,'127.0.0.1',ok));
 t.after(()=>{other.close();});
 const address=other.address();assert(address&&typeof address==='object');
 const executable=realpathSync(process.execPath);
 const tool=macMiniTool('codex',{executable,sha256:'',authFile,hosts:['example.invalid'],verify(){}});
 const command=await tool.open(work);t.after(()=>command.close());
 const at=command.args.lastIndexOf(executable);assert(at>0&&command.proxy);
 const result=await promisify(execFile)(command.executable,[...command.args.slice(0,at+1),'-e',`
  const net=require('node:net');
  const direct=net.connect(${address.port},'127.0.0.1');
  direct.once('connect',()=>process.exit(2));
  direct.on('error',error=>console.log('direct',error.code));
  const proxy=net.connect(${new URL(command.proxy).port},'127.0.0.1');
  proxy.once('connect',()=>{
   console.log('proxied');
   proxy.write('CONNECT 127.0.0.1:${address.port} HTTP/1.1\\r\\nHost: 127.0.0.1\\r\\n\\r\\n');
  });
  proxy.on('data',()=>process.exit(3));
  proxy.on('close',()=>console.log('blocked'));
 `],{cwd:work,timeout:4500,env:{PATH:'/usr/bin:/bin',HOME:join(work,'home')}});
 assert.match(result.stdout,/direct EPERM/);assert.match(result.stdout,/proxied/);assert.match(result.stdout,/blocked/);
});

test('macOS CLI presets lock out extra tools and keep Codex preferences isolated',{skip:process.platform!=='darwin'},async t=>{
 const root=mkdtempSync(join(realpathSync(tmpdir()),'mini-flags-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const authFile=join(root,'fixture'),machineId=join(root,'machine');
 writeFileSync(authFile,'{}');writeFileSync(machineId,'synthetic');
 for(const name of ['codex','qoder'] as const){
  const work=join(root,name);mkdirSync(work);
  const command=await macMiniTool(name,{executable:'/bin/false',sha256:'',authFile,
   ...(name==='qoder'?{machineId}:{}),hosts:['example.invalid'],verify(){}}).open(work);
  try{
   const profile=command.args[command.args.indexOf('-p')+1]!;
   const args=command.args.slice(command.args.lastIndexOf('/bin/false')+1);
   assert(!profile.includes('allow process-fork'));
   assert(profile.includes('(literal "/private/etc/ssl/cert.pem")')&&!profile.includes('(subpath "/private/etc/ssl")'));
   if(name==='qoder'){
    assert(!profile.includes('cfprefsd'));
    assert(args.includes('--tools')&&args[args.indexOf('--tools')+1]==='');
    assert(args.includes('--strict-mcp-config')&&args.includes('--no-session-persistence')&&args.includes('dont_ask'));
   }else{
    assert(profile.includes('com.apple.cfprefsd.agent')&&profile.includes('com.apple.cfprefsd.daemon'));
    assert(profile.includes('apple.cfprefs.')&&!profile.includes('user-preference-write'));
    assert(args.includes('web_search="disabled"')&&args.includes('forced_login_method="chatgpt"'));
    for(const f of ['shell_tool','multi_agent_v2','plugins','hooks','browser_use','computer_use','code_mode_host',
     'image_generation','remote_plugin','system_proxy_fallback','skill_mcp_dependency_install']){
     assert(args.includes('features.'+f+'=false'),f);
    }
   }
  }finally{await command.close();}
 }
});

function syntheticLogin(t:TestContext){
 const home=mkdtempSync(join(realpathSync(tmpdir()),'mini-login-')),previous=process.env.HOME;
 t.after(()=>{
  if(previous===undefined)delete process.env.HOME;else process.env.HOME=previous;
  rmSync(home,{recursive:true,force:true});
 });
 process.env.HOME=home;
 assert.equal(homedir(),home);
 mkdirSync(join(home,'.codex'));mkdirSync(join(home,'.qoder-cn/.auth'),{recursive:true});
 const codex=join(home,'.codex/auth.json'),user=join(home,'.qoder-cn/.auth/user'),machine=join(home,'.qoder-cn/.auth/machine_id');
 for(const file of [codex,user,machine])writeFileSync(file,'synthetic',{mode:0o600});
 return {home,codex,user,machine};
}

test('A06 empty login files disable the tool before launch',{skip:process.platform!=='darwin'},t=>{
 const {home,codex}=syntheticLogin(t);
 writeFileSync(codex,'');
 const executable=join(home,'dummy');
 writeFileSync(executable,'fixture',{mode:0o600});
 const sha256=createHash('sha256').update('fixture').digest('hex');
 const tool=macMiniTool('codex',{executable,sha256,authFile:codex,hosts:['example.invalid'],verify(){}});
 assert.throws(()=>tool.verify({tool:'codex',job:'fixture',authorizationId:'fixture',confirmedAt:1,expiresAt:7200001}),/MINI_LOGIN/);
});

test('A06 identity detects replacement and same-size changes independently for both tools',t=>{
 const {codex,user,machine}=syntheticLogin(t);
 const c=macMiniIdentity('codex'),q=macMiniIdentity('qoder');
 assert.match(c,/^[0-9a-f]{64}$/);assert.match(q,/^[0-9a-f]{64}$/);
 assert.equal(macMiniIdentity('codex'),c);assert.equal(macMiniIdentity('qoder'),q);
 writeFileSync(codex+'.new','synthetic',{mode:0o600});renameSync(codex+'.new',codex);
 assert.notEqual(macMiniIdentity('codex'),c);assert.equal(macMiniIdentity('qoder'),q);
 writeFileSync(user,'different');utimesSync(user,1,1);
 const changed=macMiniIdentity('qoder');assert.notEqual(changed,q);
 writeFileSync(machine+'.new','synthetic',{mode:0o600});renameSync(machine+'.new',machine);
 assert.notEqual(macMiniIdentity('qoder'),changed);
});

test('A06 identity fails closed for missing, empty, foreign, linked and non-file inputs',t=>{
 const {home,codex,user,machine}=syntheticLogin(t);
 rmSync(machine);assert.throws(()=>macMiniIdentity('qoder'),/MINI_LOGIN/);
 writeFileSync(machine,'');assert.throws(()=>macMiniIdentity('qoder'),/MINI_LOGIN/);
 writeFileSync(machine,'fixture');linkSync(user,join(home,'alias'));
 assert.throws(()=>macMiniIdentity('qoder'),/MINI_LOGIN/);
 rmSync(codex);symlinkSync(machine,codex);assert.throws(()=>macMiniIdentity('codex'),/MINI_LOGIN/);
 rmSync(codex);mkdirSync(codex);assert.throws(()=>macMiniIdentity('codex'),/MINI_LOGIN/);
 rmSync(codex,{recursive:true});writeFileSync(codex,'fixture');
 const posix=process as {getuid:()=>number},uid=posix.getuid();
 t.mock.method(posix,'getuid',()=>uid+1);
 assert.throws(()=>macMiniIdentity('codex'),/MINI_LOGIN/);
});

test('P53 Codex enhanced session fails closed without its exact bundled helper',{skip:process.platform!=='darwin'},async t=>{
 const work=mkdtempSync(join(realpathSync(tmpdir()),'mini-host-'));
 t.after(()=>rmSync(work,{recursive:true,force:true}));
 const authFile=join(work,'fixture');writeFileSync(authFile,'{}');
 const adapter=macMiniTool('codex',{executable:'/bin/false',sha256:'',authFile,hosts:['example.invalid'],verify(){},
  session:{guard(){},tools:[]}});
 await assert.rejects(async()=>{
  const cmd=await adapter.open(work);
  await cmd.close();
 });
});
