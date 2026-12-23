import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {connect} from 'node:net';
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {mailWake} from './legacy-dispatch/agent-mail-launch.ts';

function setup(t:TestContext){
 const base=mkdtempSync(join(realpathSync(tmpdir()),'mail-test-'));
 const root=join(base,'资料和敏感路径'.repeat(8));
 mkdirSync(root);
 const calls:string[][]=[];
 let count=0,fail='';
 const make=()=>mailWake(root,()=>{count++;},async args=>{
  calls.push(args);
  if(args[0]===fail)throw Error('simulated error');
 });
 const service=make();
 t.after(async()=>{fail='';await service.close();rmSync(base,{recursive:true,force:true});});
 return {root,calls,service,make,get count(){return count;},fail(op:string){fail=op;}};
}
function job(args:string[]){
 assert(args,"expected launchctl bootstrap");
 assert.equal(args.length,3);
 assert.deepEqual(args.slice(0,2),['bootstrap','gui/'+process.getuid!()]);
 const path=args[2]!,dir=dirname(path);
 assert.equal(lstatSync(dir).mode&0o777,0o700);
 assert.equal(lstatSync(path).mode&0o777,0o600);
 const xml=readFileSync(path,'utf8');
 if(process.platform==='darwin')execFileSync('/usr/bin/plutil',['-lint',path]);
 assert.match(xml,/<key>StartInterval<\/key>\s*<integer>60<\/integer>/);
 assert.match(xml,/<key>LimitLoadToSessionType<\/key>\s*<string>Aqua<\/string>/);
 assert.doesNotMatch(xml,/RunAtLoad|KeepAlive|https?:\/\/127|敏感路径|Authorization|main\.mjs|\.command/);
 const label=xml.match(/<key>Label<\/key>\s*<string>([^<]+)<\/string>/)![1]!;
 const raw=xml.match(/<key>ProgramArguments<\/key>\s*<array>([\s\S]+?)<\/array>/)![1]!;
 const argv=Array.from(raw.matchAll(/<string>([^<]*)<\/string>/g),m=>m[1]!.replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&amp;','&'));
 assert.deepEqual(argv.slice(0,3),['/usr/bin/env','-i',process.execPath]);
 const socket=argv.at(-1)!;
 assert(Buffer.byteLength(socket)<104);
 assert.equal(dirname(socket),dir);
 assert(lstatSync(socket).isSocket());
 return {path,dir,socket,xml,stop:['bootout',args[1]+'/'+label],signal:()=>promisify(execFile)(argv[0]!,argv.slice(1),{timeout:5000})};
}

test('no launch until enabled, concurrent enables create one ephemeral GUI timer and only an empty signal wakes Host',async t=>{
 const f=setup(t);
 await f.service.close();
 assert.deepEqual(f.calls,[]);
 await Promise.all([f.service.start(),f.service.start()]);
 assert.equal(f.calls.length,1);
 const x=job(f.calls[0]!);
 assert.equal(f.count,0);
 await new Promise<void>((ok,bad)=>{
  const s=connect(x.socket,()=>s.end('ignored instruction'));
  s.on('error',bad).on('close',()=>ok());
 });
 assert.equal(f.count,0);
 await x.signal();assert.equal(f.count,1);
 const peer=connect(x.socket);
 peer.on('error',()=>{});
 await new Promise<void>(ok=>peer.once('connect',()=>ok()));
 await Promise.all([f.service.close(),f.service.close()]);
 assert.deepEqual(f.calls.slice(1),[x.stop]);
 assert(!existsSync(x.dir));
 await x.signal();assert.equal(f.count,1);
});

test('failed registration unwinds, failed bootout keeps recovery marker but removes listener',async t=>{
 const f=setup(t);
 f.fail('bootstrap');
 await assert.rejects(f.service.start());
 assert.deepEqual(f.calls.map(c=>c[0]),['bootstrap','bootout']);
 assert(!existsSync(dirname(f.calls[0]![2]!)));
 f.fail('bootout');await f.service.start();
 const x=job(f.calls[2]!);
 await assert.rejects(f.service.close());
 assert(!existsSync(x.socket)&&existsSync(x.path));
 await x.signal();assert.equal(f.count,0);
 f.fail('');
 await f.make().close();
 assert.deepEqual(f.calls.at(-1),x.stop);
 assert(!existsSync(x.dir));
});

test('restart retires stale timer before new registration and rejects redirected temporary directory',async t=>{
 const f=setup(t);
 await f.service.start();
 const x=job(f.calls[0]!);
 await f.service.close();
 mkdirSync(x.dir,{mode:0o700});writeFileSync(x.path,x.xml,{mode:0o600});
 await f.service.start();
 assert.deepEqual(f.calls[2],x.stop);
 const y=job(f.calls[3]!);
 assert.notEqual(x.socket,y.socket);
 await x.signal();assert.equal(f.count,0);
 await f.service.close();
 symlinkSync(f.root,x.dir);
 try{
  await assert.rejects(f.service.start());
  assert.equal(f.calls.length,5);
  assert(lstatSync(x.dir).isSymbolicLink());
 }finally{rmSync(x.dir);}
});
