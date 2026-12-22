import {mailboxOwner} from './mailbox-owner.ts';
import {mailBudget,type Delay} from './mail-budget.ts';
import {launcherSetting} from './launcher-setting.ts';
import {execFile,spawn} from 'node:child_process';
import {constants} from 'node:fs';
import {lstat, mkdir, mkdtemp, open, readdir, realpath, rm, writeFile} from 'node:fs/promises';
import {homedir, tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';

export function productMailWorkspace(dataDir:string,env:NodeJS.ProcessEnv){
 const name=env.AURORA_MAIL_WORKSPACE??launcherSetting(dataDir,'mail-workspace')?.trim()??'default';
 return name==='default'||name==='codex'?name:'invalid';
}

export interface MailMessage {
 copied?:boolean;
 id:string; from:string; to:string[]; subject:string; body:string; bodyFormat?:string; time:number|null;
 attachments:{id:string; name:string; size:number}[];
 messageId:string|null; references:string[]; replyTo:string|null; automatic?:boolean;
}

export interface MailTransport {
 delay?(send?:boolean):Delay|undefined;
 watch?(signal:AbortSignal,wake:()=>void):Promise<void>;
 me(manual?:boolean):Promise<string>;
 send(x:{to:string; subject:string; body:string; files:{name:string;bytes:Uint8Array}[]; replyTo?:string},beforeSend?:()=>void|Promise<void>):Promise<void>;
 list(dir:'inbox'|'sent', after:number):Promise<{id:string;subject:string;time?:number|null}[]>;
 read(id:string):Promise<MailMessage>;
 download(id:string, attachmentId:string):Promise<Uint8Array>;
}

type Failure = 'throttled'|'unconfigured'|'auth'|'offline'|'incomplete'|'unsafe'|'limit'|'unknown';
export class MailTransportError extends Error {
 readonly code: Failure;
 readonly notSubmitted: boolean;
 readonly missing:'send'|'read'|'both'|undefined;
 constructor(code: Failure, notSubmitted = false,missing?:'send'|'read'|'both') {
  super(code);
  this.code = code;
  this.missing=missing;
  this.notSubmitted = notSubmitted;
 }
}

type Row = Record<string,unknown>;
function ensure(condition: unknown, code: Failure = 'incomplete'): asserts condition {
 if (!condition) throw new MailTransportError(code);
}
function row(value:unknown):Row {
 ensure(value && typeof value === 'object' && !Array.isArray(value));
 return value as Row;
}
export function address(value:unknown) {
 ensure(typeof value === 'string' && value.length <= 254 && /^[\w.!#$%&'*+/=?^_|~-]{1,64}@[a-z\d.-]+$/i.test(value), 'unsafe');
 const [local,domain] = value.split('@');
 ensure(!/^\.|\.\.|\.$/.test(local!) && domain!.includes('.') &&
  domain!.split('.').every(label => label && label.length <= 63 && !/^-|-$/.test(label)), 'unsafe');
 return value;
}

function idOf(value:unknown,kind:'msg'|'att') {
 ensure(typeof value === 'string' && value.startsWith(kind+'_') && /^[\w-]{5,512}$/.test(value),'unsafe');
 return value;
}
const localFileBytes = 25 * 1024 * 1024;
function filename(name:unknown) {
 ensure(typeof name === 'string' && name && name === name.trim() && Buffer.byteLength(name) <= 255 &&
  !/^[.-]|[\/\\:\p{Cc}\p{Cf}\p{Cs}]|\.$/u.test(name),'unsafe');
 return name;
}
function size(value:unknown) {
 const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
 ensure(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0);
 return n;
}
function checkLimits(files:{bytes:Uint8Array}[],constraints:unknown) {
 if (!files.length) return;
 const limits = row(constraints);
 const single = size(limits.max_attachment_size_bytes);
 const total = size(limits.max_total_attachments_size_bytes);
 ensure(files.length <= size(limits.max_attachment_count) &&
  files.every(f => f.bytes.byteLength <= single) &&
  files.reduce((sum,f) => sum + f.bytes.byteLength,0) <= total,'limit');
}

const exec = promisify(execFile);
const version = '1.0.19';

// Run the exact platform executable shipped with the official CLI. A timeout
// must stop the mail process itself, not leave the npm launcher’s child alive.
const mailBinary=()=>join(homedir(),'Library/Application Support/OptraCall-Aurora-Tools','agent-mail-'+version,
  'node_modules/@tencent-qqmail','agently-cli-'+process.platform+'-'+process.arch,'bin/agently-cli');

export async function mailLogin(workspace:string){
 ensure(workspace==='default'||workspace==='codex');
 const slot=mailboxOwner('接单助手');
 slot.acquire('workspace:'+workspace);
 try{await transportFor(workspace).login();}
 finally{slot.release();}
}
export function createMailTransport(workspace='default'):MailTransport {
 return transportFor(workspace);
}
function transportFor(workspace:string):MailTransport&{login:()=>Promise<void>}{
 const home=homedir(),binary=mailBinary();
 const budget=mailBudget();
 let stopWatch:(()=>void)|undefined;
 // Commands can return one pretty-printed envelope. Watch output can mix
 // diagnostics and events with a multi-line error, split at any byte.
 function rejected(value:unknown){
  const result=value as {ok?:boolean;error?:{code?:unknown;retry_after?:unknown;retry_after_seconds?:unknown}}|null;
  const e=result?.error;
  if(result?.ok===true||!e||Number(e.code)!==429)return false;
  budget.limit(Number(e.retry_after??e.retry_after_seconds));
  stopWatch?.();return true;
 }
 // Track structure even after dropping an oversized event, so a nested
 // field can never become a top-level error. Chunks need not end at lines.
 function frames(event?:()=>void){
  let depth=0,quoted=false,escape=false,skip=false,large=false,pending='';
  return (chunk:string)=>{
   for(const c of chunk){
    if(!depth){
     if(c==='\n'){skip=false;continue;}
     if(skip||/\s/.test(c))continue;
     if(c!=='{'&&c!=='['){skip=true;continue;}
    }
    if(pending.length>=65536){pending='';large=true;}
    if(!large)pending+=c;
    if(quoted){
     if(escape)escape=false;
     else if(c==='\\')escape=true;
     else if(c==='"')quoted=false;
    }else if(c==='"')quoted=true;
    else if(c==='{'||c==='[')depth++;
    else if(c==='}'||c===']'){
     if(--depth)continue;
     const raw=pending;
     pending='';
     if(large){large=false;event?.();continue;}
     let value;
     try{value=JSON.parse(raw);}catch{continue;}
     if(rejected(value))return true;
     event?.();
    }
   }
   return false;
  };
 }
 function throttled(text:unknown){
  if(typeof text!=='string'||!text)return false;
  let value;
  try{value=JSON.parse(text);}catch{return frames()(text);}
  return rejected(value);
 }
 async function isolated<T>(action:(cwd:string)=>Promise<T>,manual=false):Promise<T> {
  try {
   ensure(workspace==='default'||workspace==='codex','unconfigured');
   ensure(!budget.status(false,false,manual),'throttled');
   const cwd = await mkdtemp(join(tmpdir(),'aurora-mail-'));
   try {
    const info = await lstat(binary).catch(() => null);
    ensure(info?.isFile() && info.uid === process.getuid?.() && !(info.mode & 0o022) &&
     await realpath(binary) === join(await realpath(home),binary.slice(home.length)), 'unconfigured');
    ensure((await run(cwd,['--version'])).trim() === 'agently-cli version '+version,'unconfigured');
    return await action(cwd);
   } finally {
    await rm(cwd,{recursive:true,force:true});
   }
  } catch (err) {
   if (err instanceof MailTransportError) throw err;
   throw new MailTransportError('offline');
  }
 }
 async function run(cwd:string,args:string[],launch?:()=>void,manual=false) {
  const local=args[0]==='--version';
  if(!local)ensure(budget.take(args[0]==='+me'?manual?'manual':'identity':args[0]==='auth'?'login':launch?'send':'query'),'throttled');
  launch?.();
  let stdout,stderr;
  try {
   ({stdout,stderr}=await exec(binary,args,{cwd,env:{HOME:home,AGENTLY_WORKSPACE:workspace,AGENTLY_CLI_NO_UPDATE_NOTIFIER:'1',AGENTLY_DISABLE_TELEMETRY:'1',PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'},
    timeout:args[0]==='auth'?180_000:30_000, killSignal:'SIGKILL', maxBuffer:8*1024*1024}));
  } catch(error) {
   const e=error as {stdout?:string;stderr?:string};
   if(!local&&(throttled(e.stdout)||throttled(e.stderr)))throw new MailTransportError('throttled');
   throw new MailTransportError('offline');
  }
  if(!local&&(throttled(stdout)||throttled(stderr)))throw new MailTransportError('throttled');
  return stdout;
 }
 async function data(cwd:string,args:string[],manual=false) {
  const result = row(JSON.parse(await run(cwd,args,undefined,manual)));
  ensure(result.ok === true,'offline');
  return row(result.data);
 }
 async function account(cwd:string,manual=false) {
  const {aliases,constraints,scopes,rate_limits} = await data(cwd,['+me'],manual);
  const sends=Array.isArray(scopes)&&scopes.includes('mail:send');
  const reads=Array.isArray(scopes)&&scopes.includes('mail:read');
  if(!sends||!reads)throw new MailTransportError('auth',true,sends?'read':reads?'send':'both');
  ensure(Array.isArray(aliases));
  const senders = aliases.map(row).filter(a => a.is_primary === true);
  ensure(senders.length === 1,'unconfigured');
  const email=address(senders[0]!.email);
  budget.identity(rate_limits);
  return {email,constraints};
 }
 // Retain only the last manifest for downloads, never a mailbox or message body.
 let manifest:Pick<MailMessage,'id'|'attachments'> | undefined;
 async function readMessage(cwd:string,id:string):Promise<MailMessage> {
  manifest = undefined;
  const x = await data(cwd,['message','+read','--id',idOf(id,'msg')]);
  ensure(x.message_id === id && typeof x.subject === 'string' && typeof x.body === 'string' &&
   Array.isArray(x.to) && Array.isArray(x.attachments));
  const attachments = x.attachments.map(item => {
   const a = row(item);
   const bytes = size(a.size);
   ensure(bytes <= localFileBytes,'limit');
   return {id:idOf(a.attachment_id,'att'),name:filename(a.filename),size:bytes};
  });
  ensure(new Set(attachments.map(a=>a.id)).size === attachments.length &&
   (x.attachment_count === undefined || size(x.attachment_count) === attachments.length) &&
   (x.has_attachments === undefined || x.has_attachments === (attachments.length > 0)));
  const time = typeof x.created_at === 'string' ? Date.parse(x.created_at) : NaN;
  const from = address(row(x.from).email);
  const to = x.to.map(t=>address(row(t).email));
  manifest = {id,attachments:structuredClone(attachments)};
  return {id,from,to,...([x.cc,x.bcc].some(v=>v!=null&&(!Array.isArray(v)||v.length))?{copied:true}:{}),
   ...(x.auto_reply===true||x.auto_submitted&&x.auto_submitted!=='no'?{automatic:true}:{}),subject:x.subject,body:x.body,
   ...(typeof x.body_format === 'string' ? {bodyFormat:x.body_format} : {}),
   time:Number.isFinite(time) ? time : null,attachments,
   messageId:typeof x.rfc_message_id === 'string' && x.rfc_message_id ? x.rfc_message_id : null,
   // The 1.0.19 read schema exposes neither reply-chain headers nor Reply-To.
   references:[],replyTo:null};
 }
 // Resume only an interrupted traversal, in memory and for the same
 // primary and folder. No consumer sees rows before the final cursor.
 type Pages={after:number;start:number;seen:Set<string>;summaries:Map<string,string>;times:Map<string,number>;cursor:string[]};
 const pending=new Map<string,Pages>();
 let sender:string | undefined;
 return {
  login:()=>isolated(async cwd=>{await run(cwd,['auth','login']);budget.identity(undefined);}),
  delay:budget.schedule,
  async watch(signal,wake){
   await isolated(async cwd=>{
    if(signal.aborted)return;
    ensure(budget.take('query'),'throttled');
    const child=spawn(binary,['message','+watch','--msg-format','event'],{cwd,signal,
     env:{HOME:home,AGENTLY_WORKSPACE:workspace,AGENTLY_CLI_NO_UPDATE_NOTIFIER:'1',AGENTLY_DISABLE_TELEMETRY:'1',PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'},
     stdio:['ignore','pipe','pipe']});
    stopWatch=()=>{child.kill();wake();};
    let limited=false;
    for(const stream of [child.stdout,child.stderr]){
     const accept=frames(stream===child.stdout?wake:undefined);
     stream.setEncoding('utf8').on('data',(chunk:string)=>{
      if(limited)return;
      try{limited=accept(chunk);}catch{limited=true;stopWatch?.();}
     });
    }
    await new Promise<void>(resolve=>{child.on('error',()=>{});child.once('close',()=>resolve());});
    stopWatch=undefined;
   });
  },
  me(manual=false) {
   return isolated(async cwd => {
    const email=(await account(cwd,manual)).email;
    if(email!==sender){manifest=undefined;pending.clear();}
    sender=email;
    return sender;
   },manual);
  },
  async send({to,subject,body,files,replyTo},beforeSend) {
   let called = false;
   try {
    address(to);
    // +reply does not expose the target in its confirmation, so it cannot bind the approved address.
    ensure(replyTo === undefined && subject.trim() && !/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(subject) &&
     body.trim() && !/[\0\p{Cs}]/u.test(body),'unsafe');
    ensure(Buffer.byteLength(subject) <= 4096 && Buffer.byteLength(body) <= 1024*1024,'limit');
    ensure(!budget.status(true),'throttled');
    const expected = sender;
    const copies = files.map(({name,bytes})=>{
     ensure(bytes instanceof Uint8Array && bytes.byteLength <= localFileBytes,'limit');
     return {name:filename(name),bytes:Buffer.from(bytes)};
    });
    await isolated(async cwd => {
     const {email,constraints} = await account(cwd);
     checkLimits(copies,constraints);
     ensure(!expected || expected === email,'auth');
     const args = ['message','+send','--to',to,'--subject',subject,'--body-file','./body.txt','--body-format','plain','--confirmed'];
     const privateFile = {mode:0o600,flag:'wx'};
     await writeFile(join(cwd,'body.txt'),body,privateFile);
     for (const [i,file] of copies.entries()) {
      const dir = 'file-'+i;
      await mkdir(join(cwd,dir),{mode:0o700});
      await writeFile(join(cwd,dir,file.name),file.bytes,privateFile);
      args.push('--attachment','./'+dir+'/'+file.name);
     }
     const ready=beforeSend?.();
     if(ready)await ready;
     const response = row(JSON.parse(await run(cwd,args,()=>{called=true;})));
     const receipt = response.data === undefined ? response : row(response.data);
     ensure(receipt.queued === true && [response,receipt].every(r =>
      (r.ok === undefined || r.ok === true) && (r.queued === undefined || r.queued === true) &&
      !r.error && !r.confirmation_required && !r.confirmation_token),'unknown');
    });
   } catch (err) {
    if (called) throw new MailTransportError('unknown');
    throw err instanceof MailTransportError ? new MailTransportError(err.code,true,err.missing) : new MailTransportError('unsafe',true);
   }
  },
  list(dir,after) {
   return isolated(async cwd => {
    ensure((dir === 'inbox' || dir === 'sent') && Number.isSafeInteger(after) && after >= 0,'unsafe');
    const previous=pending.get(dir);
    pending.delete(dir);
    const state:Pages=previous&&previous.after<=after?previous:
     {after,start:Date.now(),seen:new Set(),summaries:new Map(),times:new Map(),cursor:[]};
    const {seen,summaries,times}=state;
    for (;;) {
     const since = new Date(state.after).toISOString().replace(/\.\d{3}Z$/,'Z');
     let page;
     try{page=await data(cwd,['message','+list','--dir',dir,'--after',since,'--limit','50',...state.cursor]);}
     catch(err){
      if(err instanceof MailTransportError&&err.code==='throttled')pending.set(dir,state);
      throw err;
     }
     ensure(Array.isArray(page.data));
     for (const item of page.data) {
      const {message_id,subject,created_at} = row(item);
      const id = idOf(message_id,'msg');
      ensure(typeof subject === 'string' && (!summaries.has(id) || summaries.get(id) === subject));
      summaries.set(id,subject);
      if(typeof created_at==='string'&&Number.isFinite(Date.parse(created_at)))times.set(id,Date.parse(created_at));
     }
     const {has_more,next_cursor} = row(page.pagination);
     if(has_more===false){
      // Longer interruptions can exceed the caller's five-minute overlap.
      if(Date.now()-state.start>240000){
       state.after=Math.max(after,state.start-60000);state.start=Date.now();state.cursor=[];
       continue;
      }
      return Array.from(summaries,([id,subject])=>({id,subject,...(times.has(id)?{time:times.get(id)!}:{})}))
       .filter(x=>x.time===undefined||x.time>=after);
     }
     // A capped, looping or broken cursor is an incomplete sync, never an empty inbox.
     ensure(has_more === true && typeof next_cursor === 'string' && next_cursor &&
      next_cursor.length <= 4096 && !seen.has(next_cursor) && seen.size < 99);
     seen.add(next_cursor);
     state.cursor = ['--cursor',next_cursor];
    }
   });
  },
  read(id) { return isolated(cwd=>readMessage(cwd,id)); },
  download(id,attachmentId) {
   return isolated(async cwd => {
    idOf(attachmentId,'att');
    const source = manifest?.id === id ? manifest : await readMessage(cwd,id);
    const file = source.attachments.find(a=>a.id === attachmentId);
    ensure(file,'unsafe');
    const result = row(JSON.parse(await run(cwd,['attachment','+download','--msg',id,'--att',file.id,'--output','.'])));
    const receipt = result.data === undefined ? result : row(result.data);
    ensure(result.ok !== false && receipt.filename === file.name && size(receipt.size) === file.size);
    // Never open a path supplied by the sender or the command's saved_to field.
    const entries = await readdir(cwd);
    const name = entries[0];
    ensure(entries.length === 1 && name && name.normalize() === file.name.normalize(),'unsafe');
    const handle = await open(join(cwd,name),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try {
     const info = await handle.stat();
     ensure(info.isFile() && info.nlink === 1 && info.size === file.size,'unsafe');
     const bytes = await handle.readFile();
     ensure(bytes.length === file.size);
     return bytes;
    } finally { await handle.close(); }
   });
  },
 };
}
