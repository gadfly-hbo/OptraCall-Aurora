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
 messageId:string|null; references:string[]; replyTo:string|null;
}

export interface MailTransport {
 watch?(signal:AbortSignal,wake:()=>void):Promise<void>;
 me():Promise<string>;
 send(x:{to:string; subject:string; body:string; files:{name:string;bytes:Uint8Array}[]; replyTo?:string},beforeSend?:()=>void|Promise<void>):Promise<void>;
 list(dir:'inbox'|'sent', after:number):Promise<{id:string;subject:string}[]>;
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
 const binary=mailBinary(),info=await lstat(binary);
 ensure(info.isFile()&&info.uid===process.getuid?.()&&!(info.mode&0o022)&&await realpath(binary)===binary);
 await exec(binary,['auth','login'],{env:{HOME:homedir(),PATH:'/usr/bin:/bin',AGENTLY_WORKSPACE:workspace,
  AGENTLY_CLI_NO_UPDATE_NOTIFIER:'1',AGENTLY_DISABLE_TELEMETRY:'1'},timeout:180000,killSignal:'SIGKILL'});
}
export function createMailTransport(workspace='default'):MailTransport {
 const home=homedir(),binary=mailBinary();
 let resumeAt=0,delay=60000;
 async function isolated<T>(action:(cwd:string)=>Promise<T>):Promise<T> {
  try {
   ensure(Date.now()>=resumeAt,'throttled');
   ensure(workspace==='default'||workspace==='codex','unconfigured');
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
 async function run(cwd:string,args:string[]) {
  try {
   const {stdout} = await exec(binary,args,{cwd,env:{HOME:home,AGENTLY_WORKSPACE:workspace,AGENTLY_CLI_NO_UPDATE_NOTIFIER:'1',AGENTLY_DISABLE_TELEMETRY:'1',PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'},
    timeout:30_000, killSignal:'SIGKILL', maxBuffer:8*1024*1024});
   if(args[0]!== '--version')delay=60000;
   return stdout;
  } catch(error) {
   let code;
   try{code=JSON.parse((error as {stdout:string}).stdout).error.code;}catch{/* No provider diagnostics leave this adapter. */}
   if(Number(code)===429){
    resumeAt=Date.now()+delay;delay=Math.min(900000,delay*2);
    throw new MailTransportError('throttled');
   }
   throw new MailTransportError('offline');
  }
 }
 async function data(cwd:string,args:string[]) {
  const result = row(JSON.parse(await run(cwd,args)));
  ensure(result.ok === true,'offline');
  return row(result.data);
 }
 async function account(cwd:string) {
  const {aliases,constraints,scopes} = await data(cwd,['+me']);
  const sends=Array.isArray(scopes)&&scopes.includes('mail:send');
  const reads=Array.isArray(scopes)&&scopes.includes('mail:read');
  if(!sends||!reads)throw new MailTransportError('auth',true,sends?'read':reads?'send':'both');
  ensure(Array.isArray(aliases));
  const senders = aliases.map(row).filter(a => a.is_primary === true);
  ensure(senders.length === 1,'unconfigured');
  return {email:address(senders[0]!.email),constraints};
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
  return {id,from,to,...([x.cc,x.bcc].some(v=>v!=null&&(!Array.isArray(v)||v.length))?{copied:true}:{}),subject:x.subject,body:x.body,
   ...(typeof x.body_format === 'string' ? {bodyFormat:x.body_format} : {}),
   time:Number.isFinite(time) ? time : null,attachments,
   messageId:typeof x.rfc_message_id === 'string' && x.rfc_message_id ? x.rfc_message_id : null,
   // The 1.0.19 read schema exposes neither reply-chain headers nor Reply-To.
   references:[],replyTo:null};
 }
 let sender:string | undefined;
 return {
  async watch(signal,wake){
   await isolated(async cwd=>{
    if(signal.aborted)return;
    const child=spawn(binary,['message','+watch','--msg-format','event'],{cwd,signal,
     env:{HOME:home,AGENTLY_WORKSPACE:workspace,AGENTLY_CLI_NO_UPDATE_NOTIFIER:'1',AGENTLY_DISABLE_TELEMETRY:'1',PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'},
     stdio:['ignore','pipe','ignore']});
    child.stdout.on('data',(b:Buffer)=>{if(b.includes(123))wake();});
    await new Promise<void>(resolve=>{child.on('error',()=>{});child.once('close',()=>resolve());});
   });
  },
  me() {
   return isolated(async cwd => {
    sender = (await account(cwd)).email;
    return sender;
   });
  },
  async send({to,subject,body,files,replyTo},beforeSend) {
   let called = false;
   try {
    address(to);
    // +reply does not expose the target in its confirmation, so it cannot bind the approved address.
    ensure(replyTo === undefined && subject.trim() && !/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(subject) &&
     body.trim() && !/[\0\p{Cs}]/u.test(body),'unsafe');
    ensure(Buffer.byteLength(subject) <= 4096 && Buffer.byteLength(body) <= 1024*1024,'limit');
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
     called = true;
     const response = row(JSON.parse(await run(cwd,args)));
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
    const since = new Date(after).toISOString().replace(/\.\d{3}Z$/,'Z');
    const args = ['message','+list','--dir',dir,'--after',since,'--limit','50'];
    const seen = new Set<string>();
    const summaries = new Map<string,string>();
    let cursor:string[] = [];
    for (;;) {
     const page = await data(cwd,[...args,...cursor]);
     ensure(Array.isArray(page.data));
     for (const item of page.data) {
      const {message_id,subject} = row(item);
      const id = idOf(message_id,'msg');
      ensure(typeof subject === 'string' && (!summaries.has(id) || summaries.get(id) === subject));
      summaries.set(id,subject);
     }
     const {has_more,next_cursor} = row(page.pagination);
     if (has_more === false) return Array.from(summaries,([id,subject])=>({id,subject}));
     // A capped, looping or broken cursor is an incomplete sync, never an empty inbox.
     ensure(has_more === true && typeof next_cursor === 'string' && next_cursor &&
      next_cursor.length <= 4096 && !seen.has(next_cursor) && seen.size < 99);
     seen.add(next_cursor);
     cursor = ['--cursor',next_cursor];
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
