import {AsyncLocalStorage} from 'node:async_hooks';
import type {MailTransport} from './agent-mail-transport.ts';

// Only background queries in this exact scan share a snapshot. Interactive
// operations and the final identity check inside send always go to the adapter.
export function shareQueries(raw:MailTransport){
 type Round={since:number;identity?:Promise<string>;rows?:ReturnType<MailTransport['list']>;expires:number};
 const context=new AsyncLocalStorage<Round>();
 const current=()=>{const s=context.getStore();return s&&Date.now()<s.expires?s:undefined;};
 const mail:MailTransport={
  ...(raw.watch?{watch:(signal:AbortSignal,wake:()=>void)=>raw.watch!(signal,wake)}:{}),
  ...(raw.delay?{delay:(send?:boolean)=>raw.delay!(send)}:{}),
  send:(...args)=>raw.send(...args),
  read:id=>raw.read(id),
  download:(id,att)=>raw.download(id,att),
  me(manual){if(manual)return raw.me(true);const s=current();return s?s.identity??=raw.me():raw.me();},
  async list(dir,after){
   const s=current();
   if(!s||dir!=='inbox'||after<s.since)return raw.list(dir,after);
   const rows=await (s.rows??=raw.list('inbox',s.since));
   return rows.filter(r=>r.time==null||r.time>=after);
  },
 };
 async function round<T>(since:number,fn:()=>Promise<T>){
  const s={since,expires:Date.now()+30000};
  try{return await context.run(s,fn);}finally{s.expires=0;}
 }
 return {mail,round};
}

export function mailPump(mail:MailTransport,wake:()=>void,now=Date.now){
 let watcher:AbortController|undefined,enabled=false,dirty=false,backup=0,reconnect=0,attempt=0;
 let timer:NodeJS.Timeout|undefined,stopTimer:NodeJS.Timeout|undefined;
 let stopDue=0;
 function signal(){
  if(enabled&&!dirty){dirty=true;wake();}
 }
 function schedule(at:number){
  clearTimeout(timer);
  timer=setTimeout(()=>{timer=undefined;if(enabled)wake();},Math.min(2147483647,Math.max(1000,at-now())));
  timer.unref();
 }
 function listen(active:boolean,supervise=false){
  clearTimeout(stopTimer);
  stopTimer=undefined;
  if(!active){
   enabled=dirty=false;backup=reconnect=attempt=0;
   clearTimeout(timer);timer=undefined;watcher?.abort();return;
  }
  if(!enabled){enabled=true;signal();}
  const delay=mail.delay?.();
  if(delay){
   if(delay.provider||delay.suspended)watcher?.abort();
   if(delay.suspended){dirty=true;clearTimeout(timer);return;}
   dirty=true;schedule(delay.until);return;
  }
  if(supervise)stopTimer=setTimeout(wake,Math.max(1000,stopDue-now())).unref();
  if(!mail.watch||watcher||now()<reconnect)return;
  const controller=watcher=new AbortController(),started=now();
  void mail.watch(controller.signal,signal).catch(()=>{}).finally(()=>{
   watcher=undefined;
   if(!enabled)return;
   if(now()-started>=60000)attempt=0;
   reconnect=now()+Math.min(900000,30000*2**Math.min(5,attempt++));
   const retry=mail.delay?.();
   if(!retry?.suspended)schedule(Math.max(reconnect,retry?.until??0));
  });
  if(reconnect){dirty=true;reconnect=0;}
 }
 function due(){
  if(!enabled)return false;
  const delay=mail.delay?.();
  if(delay){dirty=true;if(!delay.suspended)schedule(delay.until);return false;}
  if(!dirty&&now()<backup)return false;
  dirty=false;backup=now()+900000;
  return true;
 }
 // Send credits and idle backfill must not delay checking a running
 // worker for a signed stop. Never bypass a provider or query limit.
 function remote(due:boolean,core:{supervise:()=>boolean;work:()=>boolean}){
  if(!enabled||mail.delay?.())return false;
  if(!due&&!(core.supervise()&&now()>=stopDue)&&!(core.work()&&!mail.delay?.(true)))return false;
  stopDue=now()+60000;
  return true;
 }
 return {listen,due,signal,remote,watching:()=>!!watcher&&!watcher.signal.aborted};
}
