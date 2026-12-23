import {execFileSync,spawn,type ChildProcessWithoutNullStreams} from 'node:child_process';
import {closeSync,ftruncateSync,lstatSync,mkdtempSync,openSync,readFileSync,realpathSync,rmdirSync,statfsSync,unlinkSync} from 'node:fs';
import {totalmem} from 'node:os';
import {join} from 'node:path';
import {digest,ensure} from '../../../src/server/market-protocol.ts';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import {inspectDirectory} from './agent-mail-resources.ts';
import type {Compute} from '../../../src/shared/agent-mail-access.ts';

const gib=1024**3;
export function requireCapacity(freeDisk:number,memory:number,percentage:number){
 ensure(freeDisk>=8*gib&&percentage<=100&&percentage*memory/100>=6*gib);
}
export function verifyGuest(dir:string,expected:string|null){
 ensure(process.platform==='darwin'&&process.arch==='arm64');
 const identity=inspectDirectory(dir);
 function file(name:string,max:number){
  const path=join(dir,name),s=lstatSync(path);
  ensure(realpathSync(path)===path&&s.isFile()&&s.nlink===1&&s.uid===process.getuid?.()&&!(s.mode&0o077)&&s.size<=max);
  return readFileSync(path);
 }
 const raw=file('manifest.json',1024),hash=identity+'-'+digest(raw);
 if(expected!==null)ensure(hash===expected);
 const manifest=parseStrictJson(raw) as Record<string,string>;
 for(const name of ['guest','Image','root.gz'])ensure(digest(file(name,100*1024**2))===manifest[name]);
 return hash;
}

export type GuestResult={code:number;output:string;file:string};
export function guest(dir:string,identity:string,engine:Compute['engine'],inputs:string[],guard:()=>void){
 let child:ChildProcessWithoutNullStreams|undefined,ended:Promise<void>|undefined;
 let answer:((x:unknown)=>void)|undefined,fail:((err:Error)=>void)|undefined;
 let pending='',clean=true,bad=false,closed=false,offline=false,count=0;
 const error=()=>Error('GUEST_UNAVAILABLE');
 function halt(){
  bad=true;fail?.(error());answer=undefined;fail=undefined;
  if(child&&child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');
 }
 function line(data:string){
  if(data==='AURORA_OFF'){offline=true;return;}
  if(!data.startsWith('AURORA '))return;
  try{
   const value=parseStrictJson(Buffer.from(data.slice(7)));
   ensure(answer);
   answer(value);answer=undefined;fail=undefined;
  }catch{halt();}
 }
 async function exchange(payload:unknown,seconds:number){
  guard();ensure(child&&!bad&&!closed&&!answer);
  const timer=setTimeout(halt,seconds*1000);
  try{
   const value=await new Promise<unknown>((ok,no)=>{
    answer=ok;fail=no;
    if(payload!==undefined)child!.stdin.write(JSON.stringify(payload)+'\n');
   });
   guard();return value;
  }finally{clearTimeout(timer);}
 }
 async function start(){
  guard();verifyGuest(dir,identity);
  const fs=statfsSync(dir);
  const percentage=Number(execFileSync('/usr/bin/memory_pressure',['-Q'],{encoding:'utf8',timeout:2000,env:{LC_ALL:'C'}}).match(/free percentage: (\d+)%/)?.[1]);
  requireCapacity(fs.bavail*fs.bsize,totalmem(),percentage);
  const tmp=mkdtempSync(join(dir,'job-')),disk=join(tmp,'task.raw');
  try{
   const fd=openSync(disk,'wx',0o600);
   try{ftruncateSync(fd,5*gib);}finally{closeSync(fd);}
   child=spawn(join(dir,'guest'),[disk],{cwd:dir,env:{PATH:'/usr/bin:/bin'},stdio:'pipe'});
  }catch(e){if(lstatSync(disk,{throwIfNoEntry:false}))unlinkSync(disk);rmdirSync(tmp);throw e;}
  const cp=child;
  ended=new Promise<void>(resolve=>{
   cp.once('close',code=>{
    if(!closed||code!==0||!offline){if(!bad)clean=false;halt();}
    try{unlinkSync(disk);rmdirSync(tmp);}catch{clean=false;}
    resolve();
   });
  });
  cp.on('error',halt);cp.stdin.on('error',halt);cp.stderr.resume();
  cp.stdout.setEncoding('utf8').on('data',(chunk:string)=>{
   pending+=chunk;
   if(pending.length>1200000){halt();return;}
   let n;
   while((n=pending.indexOf('\n'))>=0){
    const row=pending.slice(0,n);pending=pending.slice(n+1);line(row.trimEnd());
   }
  });
  ensure(await exchange(undefined,25)==='ready');
  ensure(await exchange({inputs,engine},5)==='mounted');
 }
 async function run(code:string,file:string,signal:AbortSignal):Promise<GuestResult>{
  ensure(!closed&&!bad&&++count<=32&&!answer&&typeof code==='string'&&code.trim()&&Buffer.byteLength(code)<=24000&&!code.includes('\0'));
  ensure(['','result.xlsx','report.md','chart.png','result.csv'].includes(file));
  signal.throwIfAborted();signal.addEventListener('abort',halt,{once:true});
  const watch=setInterval(()=>{try{guard();}catch{halt();}},250);
  try{
   if(!child)await start();
   const v=await exchange({code,file},52) as GuestResult;
   ensure(v&&Number.isInteger(v.code)&&typeof v.output==='string'&&typeof v.file==='string'&&Buffer.byteLength(v.output)<=32768);
   return v;
  }catch(e){halt();await ended;throw e;}
  finally{clearInterval(watch);signal.removeEventListener('abort',halt);}
 }
 async function close(){
  if(closed)return ended;
  closed=true;
  if(child&&!bad)child.stdin.end('"stop"\n');
  const timer=setTimeout(halt,5000);
  try{await ended;}finally{clearTimeout(timer);}
  ensure(clean);
 }
 return {run,close};
}
