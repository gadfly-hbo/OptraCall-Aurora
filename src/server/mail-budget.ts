import {existsSync,lstatSync,mkdirSync,realpathSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const minute=60000,hour=60*minute,day=24*hour;
const defaults={minute:6,hour:120,day:40};
type State={calls:number[];sends:number[];caps:typeof defaults;until:number;level:number;probe:number;limited:number};
export type Delay={notice:string;until:number;provider:boolean;suspended?:boolean};

// One conservative envelope per OS login, including workspace switches and
// handover to the standalone receiver. Charge CLI launches, not estimated HTTP.
export function mailBudget(dir=join(homedir(),'Library/Application Support/Aurora-Mail-Owners'),now=Date.now){
 const path=join(dir,'requests.sqlite');
 function transaction<T>(change:(s:State,at:number)=>T,write=true){
  mkdirSync(dir,{recursive:true,mode:0o700});
  const d=lstatSync(dir);
  if(!d.isDirectory()||d.uid!==process.getuid?.()||d.mode&0o077||
    realpathSync(dir)!==dir&&realpathSync(dir)!==join(realpathSync(homedir()),'Library/Application Support/Aurora-Mail-Owners'))throw Error('private directory');
  if(existsSync(path)){
   const f=lstatSync(path);
   if(!f.isFile()||f.nlink!==1||f.uid!==d.uid||f.mode&0o022)throw Error('private file');
  }
  const db=new DatabaseSync(path,{timeout:1000});
  try{
   db.exec('BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS quota(id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
   const row=db.prepare('SELECT value FROM quota WHERE id=1').get(),at=now();
   const s:State=row?JSON.parse(String(row.value)):{calls:[],sends:[],caps:defaults,until:0,level:0,probe:0,limited:0};
   s.calls=s.calls.filter(x=>x>at-hour);
   s.sends=s.sends.filter(x=>x>at-day);
   const result=change(s,at);
   if(write)db.prepare('INSERT OR REPLACE INTO quota VALUES (1,?)').run(JSON.stringify(s));
   db.exec('COMMIT');
   return result;
  }finally{db.close();}
 }
 function wait(s:State,at:number,send=false,manual=false){
  // After a saturated minute leave room for a whole identity/list/read
  // round, rather than repeatedly spending the first two released slots.
  const bound=(times:number[],n:number,window:number)=>{
   // A stored zero never permits automatic traffic. After the whole
   // affected window only an explicit user recheck may query +me once.
   if(!n)return manual&&window!==day?(s.calls.at(-1)??0)+window:at+window;
   if(times.length<n||times[times.length-n]!<=at-window)return 0;
   return times[window===minute?times.length-1:times.length-n]!+window;
  };
  return Math.max(s.until,s.probe,bound(s.calls,s.caps.minute,minute),bound(s.calls,s.caps.hour,hour),
   send?bound(s.sends,s.caps.day,day):0);
 }
 function status(send=false,automatic=false,manual=false):Delay|undefined{
  if(!existsSync(path))return;
  try{
   return transaction((s,at)=>{
    if(automatic&&(s.caps.minute<4||s.caps.hour<4))return {
     suspended:true,provider:false,until:0,
     notice:'腾讯邮箱额度不足以安全完成一轮收发，已暂停自动检查。额度提高后请点「检查连接」。'
    };
    const until=wait(s,at,send,manual);
    if(until<=at)return;
    const provider=s.until>0;
    const reason=provider?'腾讯邮箱限流，正在冷却':'本机邮件额度已用完';
    return {provider,until,notice:reason+'，预计 '+new Date(until).toLocaleString('zh-CN')+' 后恢复检查。无需重新授权。'};
   },false);
  }catch{return {until:now()+minute,provider:false,notice:'暂时无法核对邮件额度，已暂停请求。请检查本机存储。'};}
 }
 function take(kind:'manual'|'identity'|'query'|'send'|'login'){
  return transaction((s,at)=>{
   // A failed identity probe can mean the user has never logged in.
   // After its lease expires, one interactive login may recover that account.
   if(wait(s,at,kind==='send',kind==='manual')>at||s.until&&kind!=='identity'&&kind!=='manual'&&!(kind==='login'&&s.probe))return false;
   if(s.until)s.probe=at+minute;
   s.calls.push(at);
   if(kind==='send')s.sends.push(at);
   return true;
  });
 }
 function identity(limits:unknown){
  transaction((s,at)=>{
   const cap=(key:string,max:number,ratio:number)=>{
    const raw=(limits as Record<string,unknown>|null)?.[key];
    if(raw===undefined)return max;
    const n=Number(raw);
    return Number.isSafeInteger(n)&&n>=0?Math.min(max,n?Math.max(1,Math.floor(n*ratio)):0):max;
   };
   if(limits)s.caps={minute:cap('requests_per_minute',6,.6),hour:cap('requests_per_hour',120,.6),day:cap('daily_send_quota',40,.8)};
   if(s.probe&&s.until<=at)s.until=s.probe=0;
   if(at-s.limited>2*hour)s.level=0;
  });
 }
 function limit(seconds?:number){
  transaction((s,at)=>{
   const delay=seconds&&Number.isSafeInteger(seconds)&&seconds>0&&seconds<1e9?seconds*1000:[5,15,30,65][s.level]!*minute;
   if(s.until<=at)s.level=Math.min(s.level+1,3);
   s.until=Math.max(s.until,at+delay);s.probe=0;s.limited=at;
  });
 }
 return {take,identity,limit,status,schedule:(send=false)=>status(send,true)};
}
