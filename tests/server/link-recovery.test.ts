import fs from 'node:fs';
import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {dirname,join} from 'node:path';
import {chmodSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,realpathSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {startLocalHost} from '../../src/server/local-host.ts';
import {linkCall} from '../../src/server/link-channel.ts';

function fixture(t:TestContext){
 const root=realpathSync(mkdtempSync('/tmp/lr-')),linkDir=join(root,'links'),path=join(linkDir,'link.sock');
 mkdirSync(linkDir,{mode:0o700});
 const cleanup:(()=>Promise<unknown>)[]=[];
 t.after(async()=>{for(const end of cleanup.reverse())await end();rmSync(root,{recursive:true,force:true})});
 const options=(name:string)=>({dataDir:join(root,name),linkDir,port:0,modelEnvironment:{},cloudEnvironment:{}});
 async function local(name='primary'){
  const host=await startLocalHost(options(name));
  cleanup.push(()=>host.close());
  return host;
 }
 async function child(name='primary'){
  const p=spawn(process.execPath,['--input-type=module','-e',`
   import {startLocalHost} from './src/server/local-host.ts';
   const host=await startLocalHost(JSON.parse(process.argv[1]));
   process.send(host.origin);
   process.on('disconnect',()=>host.close());
  `,JSON.stringify(options(name))],{stdio:['ignore','ignore','inherit','ipc']});
  const exit=once(p,'exit');
  cleanup.push(async()=>{if(p.connected)p.disconnect();await exit});
  const origin=await Promise.race([once(p,'message').then(([s])=>String(s)),exit.then(()=>{throw Error('Host failed')})]);
  return {origin,kill:async()=>{p.kill('SIGKILL');assert.equal((await exit)[1],'SIGKILL')}};
 }
 const inode=()=>lstatSync(path,{bigint:true}).ino;
 const quarantined=()=>readdirSync(linkDir).filter(n=>n.startsWith('stale-'));
 return {local,child,path,linkDir,inode,quarantined};
}
function manage({origin}:{origin:string},retry=false,from=origin){
 return fetch(origin+'/api/personal-link'+(retry?'/recheck':''),{method:'POST',
  headers:{origin:from,'content-type':'application/json','x-aurora-link':'1'},body:retry?null:'{"op":"manage"}'});
}

test('SIGKILL leaves a real socket. A fresh Host recovers exactly once and clean restart does not quarantine',async t=>{
 const f=fixture(t),old=await f.child();
 assert.equal((await manage(old)).status,200);
 const id=f.inode();
 await old.kill();
 assert.equal(f.inode(),id);
 await assert.rejects(linkCall(f.linkDir,{}),{code:'ECONNREFUSED'});
 const next=await f.local();
 assert.equal((await fetch(next.origin+'/api/health')).status,200);
 assert.equal((await manage(next)).status,200);
 assert.notEqual(f.inode(),id);
 assert.equal(f.quarantined().length,1);
 assert.equal(lstatSync(join(f.linkDir,f.quarantined()[0]!,'link.sock'),{bigint:true}).ino,id);
 await next.close();
 assert.ok(!existsSync(f.path));
 assert.equal((await manage(await f.local())).status,200);
 assert.equal(f.quarantined().length,1);
});

test('two processes race for the stale endpoint, one wins, the other needs explicit same-origin retry',async t=>{
 const f=fixture(t);
 await (await f.child()).kill();
 const pair=await Promise.all([f.child('one'),f.child('two')]);
 const results=await Promise.all(pair.map(async p=>(await manage(p)).status));
 assert.deepEqual([...results].sort(),[200,503]);
 const winner=pair[results.indexOf(200)]!,loser=pair[results.indexOf(503)]!,id=f.inode();
 assert.equal((await manage(loser,true)).status,503);
 assert.equal(f.inode(),id);
 assert.equal((await manage(winner)).status,200);
 await winner.kill();
 assert.equal((await manage(loser,true,'https://example.invalid')).status,403);
 assert.equal((await manage(loser)).status,503);
 assert.equal(f.inode(),id);
 const retries=await Promise.all(Array.from({length:6},()=>manage(loser,true)));
 assert.ok(retries.every(r=>r.status===204));
 assert.equal((await manage(loser)).status,200);
 assert.equal(f.quarantined().length,2);
});

test('unrelated live listener and unsafe paths remain untouched, only manual retry can bind',async t=>{
 const f=fixture(t),active=createServer(s=>s.destroy());
 active.listen(f.path);
 await once(active,'listening');
 t.after(()=>{if(active.listening)active.close()});
 const id=f.inode(),host=await f.local();
 assert.equal((await manage(host)).headers.get('x-aurora-link-state'),'LINK_BUSY');
 assert.equal(f.inode(),id);
 await new Promise<void>(resolve=>active.close(()=>resolve()));
 const file=join(f.linkDir,'ordinary');
 writeFileSync(file,'untouched');
 for(const prepare of [()=>writeFileSync(f.path,'keep'),()=>symlinkSync(file,f.path)]){
  prepare();
  const original=f.inode();
  assert.equal((await manage(host,true)).status,503);
  assert.equal((await manage(host)).headers.get('x-aurora-link-state'),'LINK_UNSAFE');
  assert.equal(f.inode(),original);
  unlinkSync(f.path);
 }
 chmodSync(f.linkDir,0o755);
 assert.equal((await manage(host,true)).status,503);
 chmodSync(f.linkDir,0o700);
 assert.equal((await manage(host)).status,503);
 assert.equal((await manage(host,true)).status,204);
 assert.equal(f.quarantined().length,0);
});

test('simultaneous in-process Host cannot release the active lease or take over by polling',async t=>{
 const f=fixture(t),a=await f.local(),id=f.inode(),b=await f.local('other');
 assert.equal((await manage(b,true)).status,503);
 await b.close();
 assert.equal(f.inode(),id);
 const c=await f.child('last');
 assert.equal((await manage(c)).headers.get('x-aurora-link-state'),'LINK_BUSY');
 await a.close();
 assert.equal((await manage(c)).status,503);
 assert.equal((await manage(c,true)).status,204);
 assert.equal(f.quarantined().length,0);
});

test('guard against insecure mode, lock substitution and object replacement between probes',async t=>{
 const f=fixture(t);
 await (await f.child()).kill();
 chmodSync(f.path,0o777);
 const id=f.inode(),host=await f.local();
 assert.equal((await manage(host)).status,503);
 assert.equal(f.inode(),id);
 chmodSync(f.path,0o700);
 const {listenLink}=await import('../../src/server/link-listener.ts');
 for(const replace of [join(f.linkDir,'listener.sqlite'),f.path]){
  const server=createServer();
  const first=once(server,'listening');
  const failed=assert.rejects(listenLink(f.linkDir,server),/LINK_UNSAFE/);
  await first;
  assert.equal(dirname(dirname(String(server.address()))),f.linkDir);
  await new Promise<void>(resolve=>setImmediate(resolve));
  unlinkSync(replace);
  writeFileSync(replace,'',{mode:0o600});
  const current=f.inode();
  await failed;
  assert.equal(f.inode(),current);
  assert.equal(f.quarantined().length,0);
 }
});

test('a new occupant at second bind survives, no retry loop or lost evidence',async t=>{
 const f=fixture(t);
 await (await f.child()).kill();
 const id=f.inode(),server=createServer();
 const {listenLink}=await import('../../src/server/link-listener.ts');
 const publish=fs.linkSync;
 let calls=0;
 t.mock.method(fs,'linkSync',(...args:Parameters<typeof publish>)=>{
  if(++calls===2)writeFileSync(f.path,'keep',{flag:'wx'});
  return publish(...args);
 });
 await assert.rejects(listenLink(f.linkDir,server),{code:'EEXIST'});
 assert.equal(calls,2);
 assert.ok(lstatSync(f.path).isFile());
 assert.equal(lstatSync(join(f.linkDir,f.quarantined()[0]!,'link.sock'),{bigint:true}).ino,id);
});

test('unsafe link directory, symlinked lease and hard-linked socket do not permit takeover',async t=>{
 const f=fixture(t);
 await (await f.child()).kill();
 const {linkSync,renameSync}=await import('node:fs');
 const id=f.inode(),alias=join(f.linkDir,'alias'),lock=join(f.linkDir,'listener.sqlite');
 linkSync(f.path,alias);
 const host=await f.local();
 assert.equal((await manage(host)).status,503);
 unlinkSync(alias);
 renameSync(lock,alias);
 symlinkSync(alias,lock);
 assert.equal((await manage(host,true)).status,503);
 unlinkSync(lock);
 renameSync(alias,lock);
 renameSync(f.linkDir,f.linkDir+'-original');
 symlinkSync(f.linkDir+'-original',f.linkDir);
 assert.equal((await manage(host,true)).status,503);
 assert.equal(f.inode(),id);
 assert.equal(f.quarantined().length,0);
});

test('closing an old listener never removes a replacement file',async t=>{
 const f=fixture(t);
 const h=await f.local();
 const {renameSync}=await import('node:fs');
 renameSync(f.path,f.path+'.old');
 writeFileSync(f.path,'keep',{flag:'wx'});
 const id=f.inode();
 await h.close();
 assert.equal(f.inode(),id);
});

test('a bound relative socket which has not yet started listening is still owned',async t=>{
 const f=fixture(t);
 const child=spawn('python3',['-I','-u','-c',`import os, socket
s=socket.socket(socket.AF_UNIX)
s.bind('LINK.SOCK' if os.path.isdir('../LINKS') else 'link.sock')
print('bound')
input()`],{cwd:f.linkDir});
 const exit=once(child,'exit');
 t.after(async()=>{child.stdin.end('\n');await exit});
 await Promise.race([once(child.stdout,'data'),exit.then(()=>{throw Error('bind failed')})]);
 const id=f.inode();
 const host=await f.local();
 assert.equal((await manage(host)).headers.get('x-aurora-link-state'),'LINK_UNKNOWN');
 assert.equal(f.inode(),id);
 assert.equal(f.quarantined().length,0);
});

test('renamed non-listening foreign holder and unidentified old socket are preserved',async t=>{
 const f=fixture(t);
 const child=spawn('python3',['-I','-u','-c',`import os, socket
s=socket.socket(socket.AF_UNIX)
s.bind('unrelated.sock')
os.rename('unrelated.sock','link.sock')
print('bound')
input()`],{cwd:f.linkDir});
 const exit=once(child,'exit');
 try{
  await Promise.race([once(child.stdout,'data'),exit.then(()=>{throw Error('bind failed')})]);
  const id=f.inode();
  const host=await f.local();
  assert.equal((await manage(host)).status,503);
  assert.equal(f.inode(),id);
  child.stdin.end('\n');await exit;
  assert.equal((await manage(host,true)).status,503);
  assert.equal(f.inode(),id);
  assert.equal(f.quarantined().length,0);
 }finally{if(!child.stdin.writableEnded)child.stdin.end('\n');await exit}
});

test('recheck racing shutdown drains the attempt and permits a clean subsequent boot',async t=>{
 const f=fixture(t),a=await f.child(),b=await f.local('second');
 assert.equal((await manage(b)).status,503);
 await a.kill();
 const initial=new Set(readdirSync(f.linkDir));
 const retry=manage(b,true);
 const deadline=Date.now()+3000;
 while(!readdirSync(f.linkDir).some(n=>n.startsWith('.')&&!initial.has(n))){
  assert.ok(Date.now()<deadline,'expected guarded recheck');
  await new Promise<void>(resolve=>setTimeout(resolve,2));
 }
 await b.close();
 assert.equal((await retry).status,503);
 assert.ok(!existsSync(f.path));
 const fresh=await f.local();
 assert.equal((await manage(fresh)).status,200);
});
