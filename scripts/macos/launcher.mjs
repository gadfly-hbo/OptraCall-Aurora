import {waitForHandoff} from './maintenance.mjs';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync, unlinkSync, rmdirSync, openSync, closeSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, isAbsolute, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { verifyCI, matchesProcess, processIdentityEnvironment } from './guards.mjs';
import { runSetup } from './setup-process.mjs';
import { openProductPage, productUrl } from './open-product.mjs';
const repo = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '../..'));
const action = process.argv[2];
const operationId=randomUUID();
let locked = false;
let preserveLock = false, ownerUnknown = false;
let lockDir;
const say = value => console.log(JSON.stringify(value));
const git = (...args) => execFileSync('git', ['-C', repo, ...args], {encoding:'utf8', timeout:30_000}).trim();
const readJSON = path => JSON.parse(readFileSync(path, 'utf8'));
function checkStateFile(path) {
  try {
    const info = lstatSync(path);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error('Launcher state/log must be regular files; existing paths preserved.');
  } catch (error) {if (error.code !== 'ENOENT') throw error;}
}
function safeDirectory(path) {
  if (!isAbsolute(path)) throw new Error('Data directory must be absolute.');
  // Only accept system-resolved /tmp and /var aliases, as the storage layer does.
  if (process.platform === 'darwin') {
    for (const alias of ['/tmp', '/var']) if (path === alias || path.startsWith(`${alias}/`)) {
      if (realpathSync(alias) !== `/private${alias}`) throw new Error('Unexpected system directory alias.');
      path = `/private${path}`;
    }
  }
  let current = parse(path).root;
  for (const part of path.slice(current.length).split('/').filter(Boolean)) {
    current = join(current, part);
    if (existsSync(current) || (()=>{try { lstatSync(current); return true; } catch {return false;}})()) {
      const info = lstatSync(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Data/launcher path must contain only real directories.');
    }
  }
  mkdirSync(path, {recursive:true, mode:0o700});
  return path;
}
function alive(pid) { try { process.kill(pid, 0); return true; } catch(error) { if (error.code === 'ESRCH') return false; throw error; } }
function snapshot(pid) { try { return execFileSync('/bin/ps', ['-ww','-p',String(pid),'-o','lstart=','-o','command='], {encoding:'utf8',env:processIdentityEnvironment(),stdio:['ignore','pipe','ignore']}).trim(); } catch {return ''; } }
function processState(pid) {
  try {
    const output = execFileSync('/bin/ps', ['-ww','-p',String(pid),'-o','stat=','-o','lstart=','-o','command='], {encoding:'utf8',env:processIdentityEnvironment(),stdio:['ignore','pipe','ignore']}).trim();
    const match = output.match(/^(\S+)\s+(.+)$/);
    if (match) return {status:match[1], snapshot:match[2]};
  } catch { /* A failed observation is not evidence of exit. */ }
  if (!alive(pid)) return null;
  throw new Error('Process observation failed while PID may still exist; receipt and operation state preserved.');
}
function cleanMain() {
  if (git('remote','get-url','--all','origin') !== 'https://github.com/gadfly-hbo/OptraCall-Aurora.git'
      || git('remote','get-url','--push','--all','origin') !== 'https://github.com/gadfly-hbo/OptraCall-Aurora.git') throw new Error('origin must be the unique Aurora HTTPS remote.');
  if (git('branch','--show-current') !== 'main' || git('status','--porcelain','--untracked-files=all')) throw new Error('Update requires a clean main; local changes were preserved.');
  for (const marker of ['MERGE_HEAD','REBASE_HEAD','CHERRY_PICK_HEAD','rebase-merge','rebase-apply']) {
    if (existsSync(git('rev-parse','--git-path',marker))) throw new Error('An unfinished Git operation was preserved.');
  }
}
function nodePath() {
  const version = readFileSync(join(repo,'.node-version'),'utf8').trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid pinned Node version.');
  const node = join(repo,'.local/toolchain',`node-v${version}-${process.platform === 'darwin' ? 'darwin' : 'linux'}-${process.arch}`,'bin/node');
  if (!existsSync(node) || execFileSync(node,['--version'],{encoding:'utf8'}).trim() !== `v${version}`) throw new Error('Run bash scripts/codex-setup.sh; pinned local Node is missing.');
  return node;
}
let stateDir, dataDir, port;
function record() {
  const path = join(stateDir,'instance.json');
  checkStateFile(path);
  if (!existsSync(path)) return null;
  const value = readJSON(path);
  if (!Number.isInteger(value.pid) || value.pid <= 1) throw new Error('Invalid instance receipt preserved.');
  if (!alive(value.pid) || processState(value.pid)?.status.startsWith('Z')) return null;
  if (!matchesProcess(value,snapshot(value.pid)) || value.repo !== repo || value.dataDir !== dataDir) throw new Error('Live PID identity differs; no process was signalled. Inspect instance.json.');
  return value;
}
async function health(value) {
  const origin = `http://127.0.0.1:${value.port}`;
  const options = {signal:AbortSignal.timeout(2000)};
  const response = await fetch(`${origin}/api/health`, options);
  const body = await response.json();
  const workspaceResponse = await fetch(`${origin}/api/workspace`, {signal:AbortSignal.timeout(2000)});
  const workspace = await workspaceResponse.json();
  if (!response.ok || body.contract !== 'aurora.health/1' || body.service !== 'optracall-aurora-local' || body.status !== 'ok'
      || body.runtime?.commit !== value.commit || !workspaceResponse.ok || workspace.contract !== 'aurora.workspace/1' || !workspace.workspace?.id
      || !matchesProcess(value,snapshot(value.pid))) throw new Error('Host health, version or workspace identity did not verify.');
  return {event:'running', pid:value.pid, commit:value.commit, port:value.port, workspace:workspace.workspace.id, dataDir:value.dataDir, url:productUrl(value.port)};
}
async function stop() {
  const value = record();
  if (!value) { say({event:'already_stopped'}); return; }
  if (!matchesProcess(value,snapshot(value.pid))) throw new Error('Process identity changed; stop refused.');
  process.kill(value.pid,'SIGTERM');
  for (let attempt=0;attempt<100;attempt++) {
    const currentProcess = processState(value.pid);
    if (!currentProcess || currentProcess.status.startsWith('Z')) {
      unlinkSync(join(stateDir,'instance.json'));
      say({event:'stopped',pid:value.pid}); return;
    }
    // macOS may briefly replace an exiting process's command before reaping it.
    // Keep observing under the lock; never signal a changed/reused PID again.
    await delay(100);
  }
  throw new Error('Graceful stop timed out; no force kill. Inspect the preserved Host log.');
}
async function start(handoff=false) {
  const current = record();
  if (current) {const running=await health(current); say({...running,browser:await openProductPage(current)}); return;}
  const manifest = readJSON(join(repo,'dist/build.json'));
  if (manifest.commit !== git('rev-parse','HEAD') || manifest.dirty || git('status','--porcelain','--untracked-files=all')) throw new Error('Build/source identity differs. Use 更新并启动 on clean main; start does not build or install.');
  const digest = createHash('sha256').update(readFileSync(join(repo,'dist/server/main.mjs'))).digest('hex');
  if (digest !== manifest.hostSha256) throw new Error('Built Host checksum mismatch.');
  // Check binding before opening any database. The real Host also enforces binding.
  const { createServer } = await import('node:net');
  await new Promise((resolvePort,reject) => {
    const probe = createServer(); probe.once('error', () => reject(new Error(`Port ${port} is occupied; existing service was left running.`)));
    probe.listen(port,'127.0.0.1',()=>probe.close(resolvePort));
  });
  const token = randomUUID();
  const logPath = join(stateDir,'host.log');
  checkStateFile(logPath);
  const log = openSync(logPath,'a',0o600);
  const child = spawn(nodePath(),[join(repo,'scripts/macos/instance.mjs'),token,repo,stateDir], {
    cwd:repo, detached:true, stdio:handoff?['ignore',log,log,'ipc']:['ignore',log,log],
    env:{...process.env,AURORA_DATA_DIR:dataDir,AURORA_PORT:String(port),AURORA_HOST:'127.0.0.1'},
  });
  closeSync(log);
  let spawnError; child.on('error',error=>{spawnError=error;}); child.unref(); child.channel?.unref();
  for (let attempt=0;attempt<100;attempt++) {
    await delay(100);
    if (spawnError || child.exitCode !== null) throw new Error(`Host failed to start. Inspect ${logPath}; data and receipts preserved.`);
    const current = record();
    if (current?.token === token) {
      let running;
      try {running=await health(current);} catch {continue;}
      if(handoff){
        await new Promise((ok,fail)=>child.send(token,error=>error?fail(error):ok()));
        child.disconnect();
      }
      say(running);return;
    }
  }
  // Only this invocation's positively identified child may be stopped after failed readiness.
  const failedInstance = record();
  if (failedInstance?.token === token) await stop();
  throw new Error(`Host readiness failed. Inspect ${logPath}; adoption was not reported successful.`);
}
function gh(...args) { return JSON.parse(execFileSync('gh',args,{cwd:repo,encoding:'utf8',timeout:30_000,stdio:['ignore','pipe','ignore']})); }
async function update() {
  cleanMain();
  const advertised = git('ls-remote','--exit-code','origin','refs/heads/main').split(/\s+/)[0];
  if (!/^[a-f0-9]{40}$/.test(advertised)) throw new Error('Remote main did not return a full SHA.');
  git('fetch','--no-tags','origin', 'refs/heads/main');
  const target = git('rev-parse','FETCH_HEAD');
  if (target !== advertised) throw new Error('Remote main changed during preflight. Retry explicitly.');
  git('merge-base','--is-ancestor','HEAD',target);
  const api = 'repos/gadfly-hbo/OptraCall-Aurora';
  const runs = gh('api',`${api}/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=${target}&per_page=100`).workflow_runs;
  const run = runs.filter(item=>item.head_sha === target).sort((a,b)=>b.id-a.id)[0];
  if (!run) throw new Error('No actual main push CI exists for target SHA. Running Host preserved.');
  const jobs = gh('api',`${api}/actions/runs/${run.id}/jobs?filter=latest&per_page=100`).jobs;
  if (!verifyCI(run,jobs,target)) throw new Error('Target main push CI/matrix is not successful. Running Host preserved.');
  // Recheck local state after network calls, before any service change.
  cleanMain();
  const {takeUpdateLease}=await import('./update-lease.mjs');
  const instance=record(),handoff=join(lockDir,'handoff');
  if(instance)await health(instance);
  say({event:'update_preflight_passed',target,ci:run.html_url});
  if(instance){
    say({event:'waiting_for_safe_window',pid:instance.pid});
    try{
      await waitForHandoff(lockDir,instance,operationId,()=>{
        const state=processState(instance.pid);
        return !!state&&!state.status.startsWith('Z');
      });
    }catch(error){
      if(existsSync(handoff)||existsSync(join(lockDir,'request')))preserveLock=true;
      throw error;
    }
    unlinkSync(join(stateDir,'instance.json'));
    say({event:'drained',pid:instance.pid});
  }
  let lease;
  try{
    ownerUnknown=true;
    lease=takeUpdateLease(dataDir);
    ownerUnknown=false;
    cleanMain();
    git('merge-base','--is-ancestor','HEAD',target);
    git('merge','--ff-only',target);
    if (git('rev-parse','HEAD') !== target) throw new Error('Adopted HEAD differs from verified SHA.');
    // Failed setup may leave descendants alive. Keep the lock until the exact
    // recorded process group has been inspected, rather than guessing cleanup.
    preserveLock = true;
    await runSetup(repo, setupPID => {
      writeFileSync(join(lockDir,'owner.json'), JSON.stringify({pid:process.pid,repo,snapshot:snapshot(process.pid),phase:'setup',setupPID,setupProcessGroup:setupPID}), {mode:0o600});
    });
    preserveLock = false;
  }finally{
    lease?.close();
    if(instance&&!preserveLock)unlinkSync(handoff);
  }
  await start(Boolean(instance));
}
try {
  if (!['start','stop','update'].includes(action)) throw new Error('Use start, stop or update.');
  const configPath = join(repo,'.local/macos/config.json');
  const config = existsSync(configPath) ? readJSON(configPath) : {};
  const configuredData = process.env.AURORA_DATA_DIR ?? config.dataDir ?? join(homedir(), process.platform === 'darwin' ? 'Library/Application Support/OptraCall-Aurora' : '.local/share/OptraCall-Aurora');
  if (typeof configuredData !== 'string' || !isAbsolute(configuredData)) throw new Error('Data directory must be absolute.');
  const resolvedData = resolve(configuredData);
  if (resolvedData === repo || resolvedData.startsWith(`${repo}/`)) throw new Error('Persistent data must be outside the source repository.');
  dataDir = safeDirectory(resolvedData);
  const portText = String(process.env.AURORA_PORT ?? config.port ?? 4319);
  if (!/^[1-9]\d{0,4}$/.test(portText) || Number(portText)>65535) throw new Error('Launcher port must be 1–65535.');
  port = Number(portText);
  stateDir = safeDirectory(join(dataDir,'launcher'));
  lockDir = join(stateDir,'operation.lock');
  try {mkdirSync(lockDir,{mode:0o700});locked=true;} catch(error) {
    if (error.code === 'EEXIST') throw new Error(`Another Aurora operation is running, or an interrupted lock was preserved: ${lockDir}. Do not remove it until its owner is confirmed stopped.`);
    throw error;
  }
  writeFileSync(join(lockDir,'owner.json'),JSON.stringify({pid:process.pid,repo,id:operationId,snapshot:snapshot(process.pid)}),{mode:0o600});
  if (action==='start') await start();
  else if (action==='stop') await stop();
  else await update();
} catch(error) {
  const failure = {event:'failed',action,message:action==='update' ? `Update/start failed; no automatic rollback or replay. ${error.message}` : error.message};
  if (action === 'update') {
    try {failure.currentHead=git('rev-parse','HEAD');} catch {failure.currentHead='unknown';}
    try {
      const current=stateDir ? record() : null;
      failure.running = current ? await health(current) : {event:locked&&!ownerUnknown ? 'stopped' : 'unknown'};
    } catch {failure.running={event:'unknown'};}
    failure.lockPreserved=preserveLock || Boolean(!locked && lockDir && existsSync(lockDir));
    if (failure.lockPreserved) failure.lockDirectory=lockDir;
  }
  say(failure);
  process.exitCode=1;
} finally {
  if (locked && !preserveLock) {unlinkSync(join(lockDir,'owner.json'));rmdirSync(lockDir);}
}
