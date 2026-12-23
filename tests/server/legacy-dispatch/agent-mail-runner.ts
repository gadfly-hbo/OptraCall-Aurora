import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,realpathSync,mkdirSync,rmdirSync,readdirSync,renameSync,writeFileSync,constants,openSync,fstatSync,closeSync,readSync,rmSync} from 'node:fs';
import {join} from 'node:path';

import {stageDraft} from './agent-mail-execute.ts';
import {budget,validWindow,type Plan} from '../../../src/server/agent-mail-schedule.ts';
export type MiniAuthorization=Readonly<{
 job:string;tool:'codex'|'qoder';authorizationId:string;confirmedAt:number;expiresAt:number;plan?:Plan;
}>;
export type MiniStart=Readonly<{job:string;head:string;until:number;input:string;digest:string}>;
export type MiniCommand={
 executable:string;args:string[];proxy?:string;session?:string;bind?:(live:()=>boolean)=>void;close:()=>Promise<void>;
};
export type MiniResult={status:'exited'|'stopped'|'unknown';startedAt:number;endedAt:number;text?:string;reason?:string;draft?:string};
export type MiniTool={
 started?:()=>void;
 instructions?:string;
 process?:(text:string)=>string|null;
 open:(work:string)=>Promise<MiniCommand>;
 verify:(grant:MiniAuthorization)=>void;
};

const digest=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
function privateDir(path:string){
 const s=lstatSync(path);
 if(!s.isDirectory()||s.uid!==process.getuid?.()||(s.mode&0o077)||realpathSync(path)!==path)throw Error('MINI_DIR');
 return s;
}
function fresh(path:string,code:string){
 try{mkdirSync(path,{mode:0o700});}catch(error){
  if((error as NodeJS.ErrnoException).code==='EEXIST')throw Error(code);
  throw error;
 }
}
function record(dir:string,name:string,value:object){
 writeFileSync(join(dir,name+'.json'),JSON.stringify(value),{mode:0o600,flag:'wx',flush:true});
}
function windowOpen(a:MiniAuthorization){
 const now=Date.now();
 return Number.isSafeInteger(a.confirmedAt)&&a.confirmedAt>0&&a.confirmedAt<=now&&
  validWindow(a.confirmedAt,a.expiresAt,a.plan)&&now<a.expiresAt;
}

// One private, local, non-restored directory per Mini. A crashed owner blocks both tools.
export function miniRunner(root:string,tools:Partial<Record<MiniAuthorization['tool'],MiniTool>>={}){
 function reserve(grant:MiniAuthorization){
  const {job,tool,authorizationId,confirmedAt,expiresAt}=grant;
  const auth=Object.freeze({job,tool,authorizationId,confirmedAt,expiresAt,...(grant.plan?{plan:Object.freeze({...grant.plan})}:{})});
  const adapter=(tool==='codex'||tool==='qoder')&&Object.hasOwn(tools,tool)?tools[tool]:undefined;
  if(!adapter||!job||!authorizationId||auth.plan?.access&&(!adapter.process||!adapter.instructions))throw Error('MINI_DISABLED');
  function verify(){
   try{if(adapter!.verify(auth)!==undefined)throw Error();}catch{throw Error('MINI_DISABLED');}
   if(!windowOpen(auth))throw Error('MINI_WINDOW');
  }
  verify();privateDir(root);
  const lock=join(root,'active'),dir=join(root,digest(authorizationId));
  fresh(lock,'MINI_BUSY');
  const {dev,ino}=privateDir(lock),marker=randomUUID();
  try{fresh(dir,'MINI_REPLAY');}catch(error){rmdirSync(lock);throw error;}
  fresh(join(lock,marker),'MINI_BUSY');
  record(dir,'owner',{job,authorizationId,dev,ino,marker});
  record(dir,'reserved',auth);
  let state:'ready'|'running'|'done'|'unknown'|'released'='ready';
  function release(unstartedClaim?:string){
   if(unstartedClaim&&state!=='ready')throw Error('MINI_BUSY');
   if(state!=='ready'&&state!=='done')throw Error('MINI_BUSY');
   const current=privateDir(lock);
   if(dev!==current.dev||ino!==current.ino||readdirSync(lock).join()!==marker)throw Error('MINI_BUSY');
   privateDir(join(lock,marker));
   // This nonempty destination prevents a racing recovery from renaming a successor.
   record(dir,'released',{at:Date.now(),...(unstartedClaim?{unstartedClaim}:{})});
   renameSync(lock,join(dir,'released-lock'));state='released';
  }
  async function run(start:MiniStart,watch:()=>Promise<number>,signal:AbortSignal):Promise<MiniResult>{
   if(state!=='ready')throw Error('MINI_REPLAY');
   state='running';
   const {head,input,digest:sha,until}=start;
   let command:MiniCommand|undefined,created=false,settled=true;
   const work=join(dir,'work');
   try{
    verify();
    if(start.job!==job||!/^[a-f0-9]{40}$/.test(head)||!lease(until)||signal.aborted)throw Error('MINI_START');
    privateDir(input);
    const request=readRequest(join(input,'request.json'),sha);
    const raw=adapter!.instructions?Buffer.concat([Buffer.from(adapter!.instructions+'\n本单内容如下。\n'),request]):request;
    fresh(work,'MINI_REPLAY');created=true;
    for(const name of ['home','tmp','input'])fresh(join(work,name),'MINI_REPLAY');
    writeFileSync(join(work,'input/request.json'),raw,{mode:0o400,flag:'wx'});
    command=await adapter!.open(work);
    const current=await checkLease(watch);
    if(!lease(current)||!lease(until)||signal.aborted)throw Error('MINI_START');
    const launch={job,head,digest:sha,at:Date.now()};
    record(dir,'launch',launch);
    let result:MiniResult;
    try{
     verify();
     result=await supervise(command,dir,work,raw,signal,current,watch,auth,()=>adapter!.verify(auth),()=>{settled=false;},adapter!.started);
    }catch(error){
     // Positive evidence only while we know spawn has never been called.
     if(settled){
      settled=false;record(dir,'withheld',launch);settled=true;
     }
     throw error;
    }
    if(adapter!.process&&result.status==='exited'){
     const {startedAt,endedAt}=result;
     try{
      if(signal.aborted||!result.text||!lease(await checkLease(watch))||signal.aborted)throw Error('STOPPED');
      const text=adapter!.process(result.text);
      result=text?{status:'exited',text,startedAt,endedAt}:{status:'stopped',reason:'local',startedAt,endedAt};
     }catch{result={status:'stopped',reason:'tool-proof',startedAt,endedAt};}
    }
    const {status,startedAt,endedAt}=result;
    record(dir,'exit',{status,startedAt,endedAt,reason:result.reason,...(result.draft?{draft:result.draft}:{})});
    settled=status!=='unknown';
    return result;
   }finally{
    try{
     await command?.close();
     if(settled&&created)rmSync(work,{recursive:true});
     state=settled?'done':'unknown';
    }catch{state='unknown';throw Error('MINI_UNKNOWN');}
   }
  }
  return {run,release,settled:()=>state==='ready'||state==='done'};
 }
 return {reserve};
}

const lease=(until:number)=>Number.isSafeInteger(until)&&until>Date.now()+120000;
const outputContract='仅在有真实成果时声明交付。纯文本第一行仅写【交付】或【阶段交付】，下一行起给出完整成果正文，标记只写一次。'+
 '带文件时只输出一个完整 JSON 对象，不加标记、代码围栏或说明。contract 固定为 aurora.delivery/1，kind 为 stage 或 final，'+
 '另含 title、summary、body 和 files 数组，每件仅含 name、base64、sha256、sizeBytes。'+
 '需要澄清时第一行仅写【提问】，第二行仅写要转达给发单人的问题，限单行，最多 500 字，勿含凭据或附件。'+
 '其他无法完成情形只说明情况，不使用交付标记或交付对象。';
function readRequest(path:string,sha:string){
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const s=fstatSync(fd);
  if(!s.isFile()||s.uid!==process.getuid?.()||s.nlink!==1||!s.size||s.size>=980000)throw Error('MINI_INPUT');
  const raw=Buffer.alloc(s.size);
  if(readSync(fd,raw)!==s.size||digest(raw)!==sha)throw Error('MINI_INPUT');
  const {title,version,body,references,materials,files}=JSON.parse(raw.toString('utf8'));
  return Buffer.from(JSON.stringify({title,version,body,references,materials,files,outputContract}));
 }finally{closeSync(fd);}
}


async function checkLease(watch:()=>Promise<number>){
 let timeout:NodeJS.Timeout|undefined;
 try{
  return await Promise.race([watch(),new Promise<never>((_,bad)=>{
   timeout=setTimeout(()=>bad(Error('MINI_OFFLINE')),15000);
  })]);
 }finally{clearTimeout(timeout);}
}

// Only registered adapters with a no-escape sandbox may launch. Never signal a recovered PID.
function groupGone(pid:number){
 try{process.kill(-pid,0);return false;}
 catch(error){return (error as NodeJS.ErrnoException).code==='ESRCH';}
}
async function supervise(command:MiniCommand,dir:string,work:string,raw:Buffer,signal:AbortSignal,
 until:number,watch:()=>Promise<number>,auth:MiniAuthorization,check:()=>void,beforeSpawn:()=>void,onStart?:()=>void):Promise<MiniResult>{
 const home=join(work,'home'),proxy=command.proxy;
 const env={PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8',HOME:home,CODEX_HOME:join(home,'.codex'),TMPDIR:join(work,'tmp'),
  ...(command.session!==undefined?{NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',
   ...(command.session?{AURORA_TOOL_SESSION:command.session}:{})}:{}),
  ...(proxy?{SSL_CERT_FILE:'/private/etc/ssl/cert.pem',...(auth.tool==='codex'?{CODEX_CA_CERTIFICATE:'/private/etc/ssl/cert.pem'}:{}),HTTP_PROXY:proxy,HTTPS_PROXY:proxy,http_proxy:proxy,https_proxy:proxy}:{})};
 const startedAt=Date.now(),tick=performance.now();
 if(signal.aborted||!windowOpen(auth)||!lease(until))throw Error('MINI_START');
 beforeSpawn();
 const child=spawn(command.executable,command.args,{cwd:work,env,detached:true,stdio:['pipe','pipe','pipe']});
 // Never retain the CLI diagnostic stream, prompts, private paths, or login output.
 let reason='tool-exit';
 child.stderr.on('data',(b:Buffer)=>{
  const chunk=b.toString('utf8');
  if(/certificate|tls handshake|trust anchor/i.test(chunk))reason='certificate';
  else if(/not logged|authentication failed|unauthorized|expired token|401 |login required/i.test(chunk))reason='login';
  else if(/quota exceeded|usage limit|rate limit/i.test(chunk))reason='quota';
  else if(/permission denied|operation not permitted/i.test(chunk))reason='sandbox';
  else if(reason==='tool-exit'&&/timed? out|connection refused|connection reset|disconnected|network error/i.test(chunk))reason='network';
 });
 const pid=child.pid;
 const chunks:Buffer[]=[];
 let stopped=false,bytes=0,closed=false,exit:number|null=null;
 const timedOut=()=>Date.now()-startedAt>=budget(auth.plan)||performance.now()-tick>=budget(auth.plan);
 const live=()=>lease(until)&&!signal.aborted&&Date.now()>=startedAt&&!timedOut();
 command.bind?.(()=>!closed&&!revoked&&!stopped&&live());
 let finish!:()=>void,killTimeout:NodeJS.Timeout|undefined;
 const done=new Promise<void>(resolve=>{finish=resolve;});
 function stop(){
  if(stopped||closed)return;
  stopped=true;
  if(pid)try{process.kill(-pid,'SIGKILL');}catch{/* Verify the group below. */}
  killTimeout=setTimeout(finish,3000);
 }
 signal.addEventListener('abort',stop,{once:true});
 child.once('error',stop);
 child.stdin.on('error',stop);
 child.stdout.on('error',stop);
 child.stderr.on('error',stop);
 child.stdout.on('data',(chunk:Buffer)=>{
  bytes+=chunk.length;
  if(bytes>=980000)stop();else chunks.push(chunk);
 });
 child.once('spawn',()=>{
  if(!pid||!live()||!windowOpen(auth))return stop();
  try{record(dir,'started',{startedAt,pid});onStart?.();child.stdin.end(raw);}catch{stop();}
 });
 child.once('exit',()=>{if(pid&&!groupGone(pid))stop();});
 child.once('close',code=>{closed=true;exit=code;finish();});
 let refreshing:Promise<void>|undefined,next=performance.now()+5000,revoked=false;
 const timer=setInterval(()=>{
  if(!live())return stop();
  if(refreshing||stopped||performance.now()<next)return;
  refreshing=checkLease(watch).then(freshUntil=>{
   if(!lease(freshUntil)||check()!==undefined)throw Error('MINI_LEASE');
   until=freshUntil;
  }).catch(()=>{revoked=true;stop();}).finally(()=>{next=performance.now()+5000;refreshing=undefined;});
 },200);
 await done;
 clearInterval(timer);clearTimeout(killTimeout);
 signal.removeEventListener('abort',stop);
 await refreshing;
 if(!closed){child.stdout.destroy();child.stderr.destroy();child.stdin.destroy();child.unref();}
 if(pid)for(let i=0;i<40&&!groupGone(pid);i++)await new Promise(r=>setTimeout(r,25));
 const endedAt=Date.now();
 if(!closed||!pid||!groupGone(pid))return {status:'unknown',startedAt,endedAt};
 if(!stopped&&exit===0&&live()&&!revoked){
  try{
   const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
   if(text.trim()&&!text.includes('\0'))return {status:'exited',startedAt,endedAt,text};
  }catch{/* An invalid response is never a delivery. */}
 }
 if(timedOut()&&!signal.aborted&&!revoked&&lease(until)&&endedAt>=startedAt){
  const draft=bytes<980000?stageDraft(Buffer.concat(chunks)):undefined;
  if(draft)record(dir,'stage',draft);
  return {status:'stopped',startedAt,endedAt,reason:'timeout',...(draft?{draft:digest(JSON.stringify(draft))}:{})};
 }
 return {status:'stopped',startedAt,endedAt,reason:revoked?'lease':stopped?'cancelled':reason};
}
