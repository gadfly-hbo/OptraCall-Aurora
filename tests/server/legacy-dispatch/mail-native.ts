import {requiredMailItems} from '../../../src/shared/agent-mail.ts';
import {randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import type {RootCommands} from '../../../src/server/root-commands.ts';
import type {ContentCommands} from '../../../src/shared/content-contracts.ts';
import type {Agent} from '../../../src/shared/devices.ts';
import {outputs,type NativeView,type NativeJob} from '../../../src/shared/mail-native.ts';
import {same,requireMail as check} from '../../../src/server/agent-mail-message.ts';
import {deviceFile} from '../../../src/server/agent-mail-private.ts';
import {deviceKey,signed,type DeviceKey} from './agent-mail-signature.ts';
import {MailTransportError,type MailTransport} from './agent-mail-transport.ts';
import {compareJobs,schedule} from '../../../src/server/agent-mail-schedule.ts';
import {deviceTask,type Order} from './device-task.ts';
import {deviceResult,type Packet} from './device-transfer.ts';
import {inspect,executeReceived as execute} from './device-execute.ts';
import {digest,uuid} from '../../../src/server/market-protocol.ts';
import {cleanText} from './mail-native-tools.ts';
import {card,validateOrder,subject,receive,seal,attachments,type Card,type Event} from './mail-native-wire.ts';

import {openMail,openSubject,orderHash,readOpen,type OpenRef,type Parent} from './open-task.ts';

type Grant={since:number;identity:string;epoch?:string};
type Pair={supportsOpen?:boolean;choice?:Grant&{tool:Agent;revision:string};legacy?:true;nonce?:string;remote?:string;held?:boolean;revision?:number;
 availability?:{at:number;paused:Agent[];delegate?:string};announce?:Event;peer:Card;self:Card;name:string;role:'sender'|'receiver';since:number;grants:Partial<Record<Agent,Grant>>};
type Request={parent?:Parent;settle?:true;packet:Packet;output:string;answer?:string};
type Pending={seq:number;kind:Event['kind'];state:'pending'|'unknown'|'sent'|'failed'};
type Job={localEpoch?:string;receipt?:boolean;open?:OpenRef;lastEvent?:string;seen?:string[];started?:boolean;settles?:string;waiting?:boolean;peer?:string;name?:string;id:string;hash:string;binding:string;task:string;status:string;seq:number;out:Pending[];events:string[];
 updated:number;ops:string[];launched?:boolean;uncertain?:boolean;stage?:boolean;stop?:boolean;question?:string;done?:boolean;sent?:boolean;continued?:boolean};
type State={local?:Pair['grants'];key:DeviceKey;pair?:Pair;pairs?:Pair[];jobs:Job[];seen:string[];cursor:number;cancelled:string[]};
const capabilityLifetime=7*86400000;
function capability(p:Pair){
 const a=p.availability;
 return a&&Date.now()<a.at+capabilityLifetime?a.delegate:undefined;
}
const tools:Agent[]=['codex','qoder'];
const binding=(p:Pair)=>digest(JSON.stringify([p.self,p.peer,p.since,...(p.nonce?[p.nonce]:[])]));
const label={received:'原件已接收',settled:'本轮已结清',hello:'接单确认',availability:'接单状态',order:'已提交',claimed:'已领取',start:'已启动',progress:'业务进展',delivery:'已交付',blocked:'受阻',question:'等待答复',stop:'停止待核',stopped:'已停妥',unknown:'退出待核'};
export function nativeMail(root:string,scope:string,w:string,r:RootCommands,contents:ContentCommands,t:MailTransport,
 from:()=>string|null,account:()=>Promise<string>,wake:()=>void,run=execute,identity=inspect){
 return receiverCore(root,scope,t,from,account,wake,run,identity,{r,w,tasks:deviceTask(w,r,contents,true)});
}

type Origin={r:RootCommands;w:string;tasks:ReturnType<typeof deviceTask>};
export function receiverCore(root:string,scope:string,t:MailTransport,from:()=>string|null,account:()=>Promise<string>,
 wake:()=>void,run:typeof execute,identity:typeof inspect,origin?:Origin){
 const store=deviceFile<State>(root,'native-'+scope);
 const {r,w,tasks}=origin??{} as Origin;
 function load():State{
  const state=store.get();
  if(!state)return {key:deviceKey(),jobs:[],seen:[],cursor:0,cancelled:[]};
  signed(state.key,Buffer.from('native identity check'));
  check(Array.isArray(state.jobs)&&Array.isArray(state.seen)&&Array.isArray(state.cancelled)&&Number.isSafeInteger(state.cursor));
  check(!(state.pair&&state.pairs));
  const links=state.pairs??(state.pair?[state.pair]:[]);
  const keys=new Set<string>(),addresses=new Set<string>();
  for(const p of links){
   if(state.pair||p.legacy)check(!p.nonce&&!p.remote);
   else check(uuid(p.nonce)&&(p.remote===undefined||uuid(p.remote)));
   card(p.self.key,p.self.email);card(p.peer.key,p.peer.email);
   check(p.self.key===state.key.publicKey&&p.peer.key!==p.self.key&&!same(p.self.email,p.peer.email));
   check(!keys.has(p.peer.key)&&!addresses.has(p.peer.email.toLowerCase()));
   keys.add(p.peer.key);addresses.add(p.peer.email.toLowerCase());
   check(typeof p.name==='string'&&p.name.trim()&&Number.isSafeInteger(p.since)&&['sender','receiver'].includes(p.role));
   if(p.choice)check(p.supportsOpen&&p.role==='receiver'&&uuid(p.choice.revision)&&tools.includes(p.choice.tool)&&typeof p.choice.identity==='string'&&Number.isSafeInteger(p.choice.since));
   for(const [tool,g] of Object.entries(p.grants)){
    check(p.role==='receiver'&&tools.includes(tool as Agent)&&typeof g.identity==='string'&&Number.isSafeInteger(g.since));
   }
  }
  for(const [tool,g] of Object.entries(state.local??{})){
   check(!!origin&&tools.includes(tool as Agent)&&uuid(g.epoch)&&typeof g.identity==='string'&&Number.isSafeInteger(g.since));
  }
  for(const j of state.jobs){
   if(j.binding==='local')check(origin&&j.task&&!j.open&&uuid(j.localEpoch));
   if(j.open)check(j.binding!=='local'&&uuid(j.open.capabilityRevision)&&/^[a-f0-9]{64}$/.test(j.open.orderHash));
   check(uuid(j.id)&&typeof j.binding==='string'&&Array.isArray(j.out)&&Array.isArray(j.events)&&Array.isArray(j.ops));
   const q=deviceFile<Request>(root,'am1-'+j.id).get();
   check(q&&q.packet.authorizationId===j.id&&digest(JSON.stringify(q))===j.hash);
  }
  if(state.pair){
   // Save the pre-migration record before the atomic switch, including in-flight authorizations.
   const backup=deviceFile<State>(root,'native-v1-'+scope);
   if(!backup.get())backup.set(state);
   check(JSON.stringify(backup.get())===JSON.stringify(state));
   const original=state.pair;original.legacy=true;
   for(const j of state.jobs)if(j.binding===binding(original)){
    j.name=original.name;j.peer=original.peer.email;
   }
   state.pairs=links;delete state.pair;
   store.set(state);
  }
  return state;
 }
 let state:State;
 try{state=load();}catch{
  const message='自主接单记录未能安全读取或升级。原件保留，请检查设备记录、权限与备份后重启。';
  const blocked=()=>{throw new Error(message);};
  return {command:async(x:Record<string,unknown>):Promise<NativeView>=>{
   check(x.action==='view',message);
   return {self:'',code:'',name:'',peer:'',binding:'',role:'',peers:[],enabled:[],paused:[],jobs:[],notice:message};
  },tick:async()=>{},busy:()=>true,revoke:blocked,next:()=>undefined,pending:()=>true,localPending:()=>true,enabled:()=>false,since:()=>Infinity,work:()=>false,supervise:()=>false,
  unsettled:()=>false,close:()=>{}};
 }
 const pairs=state.pairs??=[];
 const save=()=>store.set(state);
 const request=(id:string)=>deviceFile<Request>(root,'am1-'+id);
 const get=(j:Job)=>request(j.id).get()!;
 const event=(j:Job,n:number)=>deviceFile<Event>(root,'am1-'+j.id+'-'+n);
 let running:{job:Job;controller:AbortController}|undefined,notice='',closed=false;
 const active=()=>pairs.filter(p=>p.self.email===from());
 const resolve=(id:unknown)=>active().find(p=>binding(p)===id);
 const local=(j:Job)=>j.binding==='local';
 const current=(j:Job)=>local(j)?!!origin:!!resolve(j.binding);
 const worker=(j:Job)=>local(j)||!j.task;
 const localGrants=state.local??={};
 const localRevision=()=>digest(JSON.stringify([scope,localGrants]));
 function available(tool:Agent,g?:Grant){
  try{return !!g&&g.identity===identity(tool);}catch{return false;}
 }
 function localState(tool:Agent){
  try{identity(tool);return localGrants[tool]?available(tool,localGrants[tool])?'已启用':'身份已变，待核验':'可启用';}
  catch(error){return error instanceof Error&&error.message==='MINI_LOGIN'?'需登录':(error as NodeJS.ErrnoException).code==='ENOENT'?'未发现':'待核验';}
 }

 const unresolved=(j:Job)=>!j.done||!!j.receipt||!!j.waiting||!!(j.question||j.stage)&&!j.continued||
  !!(j.task&&j.done&&!j.continued&&j.status.startsWith('已交付')&&tasks.gap(j.task,get(j).packet,j.ops[0]))||
  j.out.some(o=>o.state!=='sent'&&!(o.state==='failed'&&o.kind==='order'));
 // Losing the mailbox lock pauses listening. It does not settle earlier orders.
 const pending=(pair?:Pair)=>state.jobs.some(j=>!local(j)&&(pair?j.binding===binding(pair):pairs.some(p=>j.binding===binding(p)))&&unresolved(j));
 const ready=(p:Pair)=>(!p.nonce||!!p.remote)&&(p.role==='receiver'||!!p.availability);
 const revision=(p:Pair)=>digest(JSON.stringify([binding(p),p.revision,p.remote,p.availability]));
 const stamp=(p:Pair,e:Event):Event=>p.nonce?{...e,route:{source:p.nonce,target:p.remote??''}}:e;
 const matches=(p:Pair,e:Event)=>p.nonce?!!p.remote&&e.route?.target===p.nonce&&e.route.source===p.remote:!e.route;
 const busy=(task:string)=>state.jobs.some(j=>j.task===task&&!j.done);
 function valid(p:Pair,tool:Agent,at:number){
  const g=p.grants[tool];
  try{return active().includes(p)&&!!g&&g.since<=at&&identity(tool)===g.identity;}catch{return false;}
 }
 function announce(p:Pair,echo?:string){
  const at=Math.max(Date.now(),(p.availability?.at??0)+1);
  const status={at,paused:tools.filter(k=>!valid(p,k,at)),...(p.choice&&available(p.choice.tool,p.choice)?{delegate:p.choice.revision,validUntil:at+capabilityLifetime}:{})};
  if(p.role==='receiver')p.availability=status;
  const data=JSON.stringify(p.nonce?{...status,role:p.role,protocol:'OT1'}:status);
  const target=echo??p.remote;
  const e:Event={id:randomUUID(),kind:p.nonce&&!target?'hello':'availability',seq:0,data,hash:digest(data)};
  p.announce=p.nonce?{...e,route:{source:p.nonce,target:target??''}}:e;
  save();wake();
 }
 function handshake(p:Pair,e:Event){
  const {at,paused,role,protocol,delegate,validUntil}=JSON.parse(e.data);
  check(digest(e.data)===e.hash&&Number.isSafeInteger(at)&&Array.isArray(paused)&&paused.length<=2&&paused.every(k=>tools.includes(k)));
  if(p.nonce){
   if(!e.route||role!==(p.role==='sender'?'receiver':'sender'))return;
   const {source,target}=e.route;
   if(p.remote&&source!==p.remote)return;
   if(e.kind==='hello'){
    if(!target)announce(p,source);
    return;
   }
   if(target!==p.nonce)return;
   if(protocol==='OT1'&&!p.supportsOpen){
    p.supportsOpen=true;
    if(p.remote)announce(p);
   }
   if(!p.remote){
    p.remote=source;
    // Confirm the other side's fresh challenge even if it bound second.
    announce(p);
   }
  }else if(e.route||e.kind==='hello')return;
  if(p.role==='sender'&&at>(p.availability?.at??0))p.availability={at,paused,...(p.nonce&&protocol==='OT1'&&uuid(delegate)&&validUntil===at+capabilityLifetime&&at<=Date.now()+60000?{delegate}:{})};
 }
 async function publish(p:Pair){
  const e=p.announce;
  if(!e)return;
  // One status snapshot per local change. Do not replay ambiguous submissions.
  const bytes=Buffer.from(seal(state.key,p.self,p.peer,e));
  delete p.announce;save();
  try{
   await t.send({to:p.peer.email,subject:subject(e),body:'Aurora 邮件自主接单 · 工具接单状态更新',
    files:[{name:'aurora-am1.txt',bytes}]},()=>check(!closed&&active().includes(p)));
  }catch(err){
   if(err instanceof MailTransportError&&err.notSubmitted&&err.code==='throttled'){
    p.announce??=e;save();return;
   }
   notice='接单状态通知未核实，对方可能仍看到旧状态。';}
 }
 function log(j:Job,status:string,persist=true){
  j.status=status;j.updated=Date.now();j.events.push(status);if(persist)save();
 }
 function queue(j:Job,kind:Event['kind'],data=''){
  const seq=j.out.length;
  let e:Event={seq,kind,data,id:j.id,hash:j.hash};
  if(!local(j)){
   const p=resolve(j.binding)!;
   e=stamp(p,e);
   if(j.open){
    e.open={...j.open,eventId:randomUUID(),createdAt:kind==='order'?get(j).packet.confirmedAt:Date.now()};
    if(kind==='order')j.open.orderHash=e.open.orderHash=orderHash(p.self,p.peer,e);
    e.hash=j.open.orderHash;
    openMail(state.key,p.self,p.peer,e);
    if(kind==='delivery'||kind==='question')j.lastEvent=e.open.eventId;
   }
  }
  event(j,seq).set(e);
  j.out.push({seq,kind,state:'pending'});
  save();
 }
 function reply(j:Job,kind:Event['kind'],data=''){
  if(local(j)){
   if(kind==='unknown')j.uncertain=true;
   queue(j,kind,data);wake();return;
  }
  if(j.open&&kind==='delivery'&&deviceResult(data).kind==='final')j.receipt=true;
  if(['delivery','blocked','stopped','question'].includes(kind))j.done=true;
  if(kind==='unknown')j.uncertain=true;
  if((kind==='question'||kind==='delivery'&&deviceResult(data).kind!=='final')&&get(j).settle)j.waiting=true;
  log(j,label[kind]+(data&&kind!=='delivery'?' · '+data:''),false);
  queue(j,kind,data);wake();
 }
 function create(p:Pair|undefined,q:Request,task:string,prior?:Job,open?:OpenRef){
  const id=q.packet.authorizationId;
  check(!state.jobs.some(j=>j.id===id)&&outputs.some(v=>v===q.output));
  const j:Job={id,task,...(!p?{localEpoch:localGrants[q.packet.tool]!.epoch!}:{}),...(open?{open}:{}),peer:p?.peer.email??'',name:p?.name??'本机 Agent',hash:digest(JSON.stringify(q)),binding:p?binding(p):'local',seq:0,out:[],events:[],updated:Date.now(),
    status:task?'提交待核':'已排队',ops:Array.from({length:22},()=>randomUUID())};
  if(open&&task&&p){
   const e=stamp(p,{id,seq:0,kind:'order',hash:'',data:JSON.stringify(q),open:{...open,eventId:randomUUID(),createdAt:q.packet.confirmedAt}});
   e.open!.orderHash=orderHash(p.self,p.peer,e);
   openMail(state.key,p.self,p.peer,e);
  }
  const stored=request(id).get();
  if(stored)check(!task&&!open&&digest(JSON.stringify(stored))===j.hash,'该轮次已有原件，不能覆盖。');
  else request(id).set(q);
  state.jobs.push(j);
  if(prior){
   prior.continued=true;
   if((prior.question||prior.stage)&&get(prior).settle)j.settles=prior.id;
  }
  if(task&&p)queue(j,'order',JSON.stringify(q));
  else save();
  return j;
 }
 // Mail can reorder: a continuation must be acknowledged by the receiver
 // before it is safe to release the previous round. A proved non-send also ends it.
 function releasePrevious(j:Job){
  if(!j.settles)return;
  const prior=state.jobs.find(x=>x.id===j.settles&&x.binding===j.binding&&x.task===j.task);
  check(prior&&prior.continued);
  delete j.settles;
  queue(prior,'settled');
 }
 async function sent(j:Job){
  if(!j.task||j.sent)return;
  await tasks.fact(j.task,get(j).packet,'sent',local(j)?'本机 Agent · 已提交至本机队列':'腾讯邮件 · 已核实原委托提交');
  j.sent=true;log(j,'已提交 · 待领取');
 }
 async function flushLocal(j:Job){
  if(j.stop&&!j.sent){
   await tasks.fact(j.task,get(j).packet,'stopped','本机取消，未开始');
   j.done=true;log(j,'已停妥');return;
  }
  if(!j.sent){
   const a=get(j).packet;
   try{(await tasks.verify(j.task,a))();}
   catch{log(j,'说明书或材料发生变化，请停止本轮。');return;}
   await sent(j);
  }
  if(!j.out.length)queue(j,'claimed');
  for(const o of j.out){
   if(o.state==='sent')continue;
   const e=event(j,o.seq).get()!;
   if(await apply(j,e)){o.state='sent';save();}
  }
 }
 // A signed packet can have more attachments than the minute allowance.
 // Resume only the same message and manifest. Recheck signature, destination
 // and digest on every attempt. Never persist these bytes or cache bodies.
 const partial=new Map<string,Map<string,Uint8Array>>();
 async function packet(id:string,a:Pair['self'],b:Pair['peer'],open:boolean,tool:Agent,m?:Awaited<ReturnType<MailTransport['read']>>){
  m??=await t.read(id);
  const key=digest(JSON.stringify([a,b,id,m.from,m.to,m.subject,m.attachments]));
  const bytes=partial.get(key)??new Map<string,Uint8Array>();
  partial.delete(key);
  const transport={...t,async download(msg:string,att:string){
   check(msg===id);
   const data=bytes.get(att)??await t.download(msg,att);
   if(bytes.size<21&&data.byteLength<=1600000)bytes.set(att,data);
   return data;
  }};
  try{return open?await readOpen(transport,m,a,b,tool):await receive(transport,id,a,b,m);}
  catch(err){
   if(err instanceof MailTransportError&&err.code==='throttled'&&bytes.size){
    partial.set(key,bytes);
    if(partial.size>2)partial.delete(partial.keys().next().value!);
   }
   throw err;
  }
 }
 async function flush(p:Pair,j:Job){
  for(const o of j.out){
   if(o.state==='sent'&&(o.kind!=='order'||j.sent))continue;
   const e=event(j,o.seq).get()!;
   const submitted=()=>{
    o.state='sent';
    if(e.kind!=='order'&&o.seq===j.out.length-1&&/^(未提交|提交结果待核|等待邮件额度)/.test(j.status))
     log(j,label[e.kind]+' · 回信已核实',false);
    save();
   };
   if(o.state==='pending'&&e.kind==='order'&&(j.stop||Date.now()>=get(j).packet.expiresAt)){
    o.state='failed';log(j,'已取消或过期 · 未提交');
   }
   if(o.state==='pending'){
    let verify:()=>void;
    try{verify=e.kind==='order'?await tasks.verify(j.task,get(j).packet):()=>{};}
    catch{
     log(j,'发送前版本或选材发生变化，尚未提交。请停止本轮。');continue;
    }
    const mail=e.open?openMail(state.key,p.self,p.peer,e):{subject:subject(e),files:[
      {name:'aurora-am1.txt',bytes:Buffer.from(seal(state.key,p.self,p.peer,e))},...attachments(e)]};
    check(current(j)&&!closed);
    o.state='unknown';save();
    try{
     await t.send({to:p.peer.email,...mail,body:'Aurora 邮件自主接单 · '+label[e.kind]+'。请由原接单程序核对签名与附件。'},()=>{check(current(j)&&!closed);verify();});
     submitted();
    }catch(err){
     if(err instanceof MailTransportError&&err.notSubmitted&&err.code==='throttled'){
      o.state='pending';log(j,'等待邮件额度 · 尚未提交');return;
     }
     if(err instanceof MailTransportError&&err.notSubmitted){o.state='failed';log(j,'未提交 · 请核对邮箱和附件');}
     else log(j,'提交结果待核 · 请勿重发');
    }
   }else if(o.state==='unknown'){
    const hits=await t.list('sent',p.since-60000);
    for(const hit of hits.filter(h=>h.subject===(e.open?openSubject(e.open.eventId):subject(e)))){
     if(e.open){
      const found=await packet(hit.id,p.self,p.peer,true,'codex');
      if(found?.open?.eventId===e.open.eventId&&found.hash===e.hash&&found.kind===e.kind){submitted();break;}
      continue;
     }
     const found=await packet(hit.id,p.self,p.peer,false,'codex');
     if(JSON.stringify(found)===JSON.stringify(e)){submitted();break;}
    }
   }
   if(o.state==='sent'&&e.kind==='order')await sent(j);
   if(o.state==='failed'&&e.kind==='claimed'&&!j.done){
    // No message left the mailbox. End this round at the same sequence,
    // without a false claim or a permanent gap on the sender.
    event(j,o.seq).set({...e,kind:'blocked',data:'领取回信失败，未启动'});
    o.kind='blocked';o.state='pending';j.done=true;
    log(j,'领取回信失败，未启动');wake();return;
   }
   if(o.state==='failed'&&e.kind!=='order')return;
   if(o.state==='failed'&&e.kind==='order'&&!j.done){
    await tasks.fact(j.task,get(j).packet,'stopped','腾讯邮箱确认未提交');j.done=true;releasePrevious(j);save();
   }
  }
 }
 async function apply(j:Job,e:Event){
  if(e.kind==='settled'||j.done||e.hash!==(j.open?.orderHash??j.hash)||e.seq<j.seq)return true;
  if(e.seq!==j.seq)return false;
  const {packet:p,output}=get(j);
  await sent(j);
  if(e.open){
   const first=e.kind==='claimed'&&e.seq===0;
   check(first||['blocked','stopped','unknown'].includes(e.kind)||e.kind==='start'&&e.seq===1||
    j.started&&['delivery','progress','question'].includes(e.kind));
   if(e.kind==='start')j.started=true;
   j.lastEvent=e.open.eventId;
  }
  if(e.kind==='unknown')j.uncertain=true;
  let detail=label[e.kind];
  if(e.kind==='delivery'){
   const out=deviceResult(e.data);
   cleanText(out.body);check(out.files.length===Number(!!output)&&(!output||out.files[0]?.name===output));
   for(const f of out.files)cleanText(Buffer.from(f.base64,'base64').toString('utf8'));
   if(out.kind==='final'){
    await tasks.deliver(j.task,p,e.data,j.ops,local(j));
    if(j.open)queue(j,'received');
   }
   else{
    deviceFile<Event>(root,'am1-stage-'+j.id).set(e);
    await tasks.fact(j.task,p,'progress','阶段稿 · '+out.body.slice(0,4000));
    j.stage=true;
   }
   detail=out.kind==='final'?'已交付 · 待验收':'阶段稿 · 仅进展';j.done=true;
  }else{
   check(e.kind!=='order'&&e.kind!=='stop'&&e.data.length<=1000);
   if(e.data)detail+=' · '+cleanText(e.data);
   const end=e.kind==='stopped'||e.kind==='blocked';
   await tasks.fact(j.task,p,end?'stopped':e.kind==='claimed'?'accepted':e.kind==='start'?'started':'progress',detail);
   if(e.kind==='question'){j.question=e.data;j.done=true;}
   if(end)j.done=true;
  }
  if(j.stop&&(j.stage||j.question)){
   await tasks.fact(j.task,p,'stopped','已请求停止，不再续办');
   j.continued=true;detail='已停妥';
   if(get(j).settle)queue(j,'settled');
  }
  j.seq++;log(j,detail,false);releasePrevious(j);save();return true;
 }
 function accept(p:Pair,e:Event){
  const cancelled=p.nonce?binding(p)+':'+e.id:e.id;
  const old=state.jobs.find(j=>j.id===e.id);
  if(e.kind==='received'){
   if(old?.open&&old.receipt&&old.done&&old.binding===binding(p)&&old.open.orderHash===e.hash){
    delete old.receipt;log(old,'原件已接收');
   }
   return;
  }
  if(e.kind==='settled'){
   if(old?.waiting&&old.binding===binding(p)&&(old.open?.orderHash??old.hash)===e.hash){
    old.waiting=false;log(old,'本轮已结清');
   }
   return;
  }
  if(e.kind==='stop'){
   if(!old){if(!state.cancelled.includes(cancelled)){state.cancelled.push(cancelled);save();}return;}
   if(old.done||old.binding!==binding(p)||!current(old)||(old.open?.orderHash??old.hash)!==e.hash)return;
   stop(old);return;
  }
  if(e.kind!=='order'||old||e.seq!==0||!e.open&&digest(e.data)!==e.hash)return;
  const q=JSON.parse(e.data) as Request,a=q.packet;
  check(a.authorizationId===e.id&&JSON.stringify(q)===e.data);
  check(q.output!==undefined&&(!q.answer||typeof q.answer==='string'&&q.answer.length<=20000));
  const parent=q.parent;
  if(e.open&&parent){
   const previous=state.jobs.find(j=>j.id===parent.orderId&&j.binding===binding(p));
   check(previous?.done&&previous.open?.orderHash===parent.orderHash&&previous.open.round+1===e.open.round&&previous.lastEvent===parent.eventId&&!previous.continued);
   previous.continued=true;delete previous.receipt;
  }
  const j=create(p,q,'',undefined,e.open);
  if(state.cancelled.includes(cancelled)){reply(j,'stopped','先收到撤销，未启动');return;}
  try{
   validateOrder(a,p.since,Date.now());check(authorized(j,a));
  }catch{reply(j,'blocked','已过期、尚未启用或身份变化，未执行');return;}
  queue(j,'claimed');
 }
 function stop(j:Job){
  j.stop=true;
  if(local(j)&&!j.sent){log(j,'停止待核');wake();}
  else if(!worker(j)){log(j,'停止待核',false);queue(j,'stop');}
  else if(running?.job===j){running.controller.abort();log(j,'停止待核');}
  else if(!j.launched&&!j.uncertain)reply(j,'stopped','未启动');
  else{
   // A missing in-memory process after restart does not prove exit. Drain
   // persisted results before deciding whether we lack a terminal receipt.
   log(j,j.uncertain?'退出待核':'停止待核');wake();
  }
 }
 const since=()=>Math.max(Math.min(...active().map(p=>p.since))-60000,state.cursor-300000);
 async function scan(peers:Pair[]){
  const at=Date.now(),rows=await t.list('inbox',since());
  const inbox:{msg:string;p:Pair;e:Event}[]=[];
  const unreadStops=new Set<Pair>();
  let complete=true;
  // Tencent returns newest first. On a tight budget process earlier sequence
  // numbers first, but still block launch for every unread potential stop.
  for(const row of rows.slice().reverse()){
   const open=row.subject.startsWith('Aurora OT1 ');
   if(!open&&!row.subject.startsWith('Aurora AM1 ')||state.seen.includes(row.id))continue;
   let p:Pair|undefined;
   try{
    const m=await t.read(row.id);
    p=peers.find(x=>x.peer.email===m.from);
    if(!p)continue; // A peer may bind after the first confirmation arrived.
    const e=await packet(row.id,p.peer,p.self,open,p.choice?.tool??'codex',m);
    if(e)inbox.push({msg:row.id,p,e});else state.seen.push(row.id);
   }catch{
    complete=false;
    if(open||row.subject.endsWith(' stop'))for(const x of p?[p]:peers)unreadStops.add(x);
   }
  }
  function rank(e:Event){return e.kind==='hello'||e.kind==='availability'?-2:e.kind==='stop'?-1:e.seq;}
  for(const {msg,p,e} of inbox.sort((a,b)=>rank(a.e)-rank(b.e))){
   try{
    if(e.kind==='availability'||e.kind==='hello')handshake(p,e);
    else if(matches(p,e)){
     const prior=state.jobs.find(j=>j.id===e.id);
     if(prior&&(!!prior.open!==!!e.open||e.open&&(prior.open?.orderHash!==e.hash||prior.open.round!==e.open.round||prior.open.capabilityRevision!==e.open.capabilityRevision)))continue;
     if(e.open&&(!p.supportsOpen||state.jobs.some(j=>j.seen?.includes(e.open!.eventId)))){state.seen.push(msg);continue;}
     if(p.role==='receiver')accept(p,e);
     else{
      const j=state.jobs.find(j=>j.id===e.id&&j.binding===binding(p));
      if(j&&!await apply(j,e)){complete=false;continue;}
     }
     if(e.open){
      const row=state.jobs.find(j=>j.id===e.id&&j.binding===binding(p));
      if(row)(row.seen??=[]).push(e.open.eventId);
     }
    }else if(!ready(p)&&e.route?.target===p.nonce){complete=false;continue;}
    state.seen.push(msg);
   }catch{complete=false;}
  }
  state.seen=state.seen.slice(-500);
  if(complete)state.cursor=at;else notice='部分邮件尚未核对完成，将保留原件并补查。';
  save();return unreadStops;
 }
 function nextJob(skip=new Set<Pair>()){
  return state.jobs.filter(j=>current(j)&&!skip.has(resolve(j.binding)!)&&worker(j)&&!j.done&&!j.launched&&!j.stop&&j.out[0]?.state==='sent')
   .map(j=>({j,q:get(j)})).sort((a,b)=>compareJobs(a.q.packet,b.q.packet))[0];
 }
 function permission(j:Job,a:Packet){
  if(local(j))return j.localEpoch===localGrants[a.tool]?.epoch?localGrants[a.tool]:undefined;
  const p=resolve(j.binding);
  if(!j.open)return p?.grants[a.tool];
  if(!p||!capability(p))return;
  return p?.choice?.revision===j.open.capabilityRevision&&p.choice.tool===a.tool?p.choice:undefined;
 }
 function authorized(j:Job,a:Packet){
  const g=permission(j,a);
  return !!g&&g.since<=a.confirmedAt&&available(a.tool,g);
 }
 function launch(next:NonNullable<ReturnType<typeof nextJob>>){
  if(running||closed||state.jobs.some(j=>worker(j)&&!j.done&&j.uncertain)||existsSync(join(root,'agent-mail-runner','active')))return;

  const {j,q}=next,a=q.packet,controller=new AbortController();
  const grant=permission(j,a);
  const allowed=()=>!closed&&!j.stop&&current(j)&&!!grant&&available(a.tool,grant);
  if(!grant||!authorized(j,a)||Date.now()>=a.expiresAt){reply(j,'blocked','授权已失效，未启动');return;}
  j.launched=true;log(j,'准备启动');running={job:j,controller};
  void run(root,q.answer?{...a,body:a.body+"\n本轮澄清："+q.answer}:a,{accounts:{[a.tool]:grant.identity},machine:''},allowed,controller.signal,undefined,{
   output:q.output,started:()=>reply(j,'start'),report:s=>reply(j,'progress',s)
  }).then(x=>{
   if(x.status==='unknown')return reply(j,'unknown');
   if(j.stop)return reply(j,'stopped');
   if(x.quota){
    if(localGrants[a.tool]?.identity===grant.identity)delete localGrants[a.tool];
    for(const link of active()){
     if(link.grants[a.tool]?.identity===grant.identity){delete link.grants[a.tool];announce(link);}
     if(link.choice?.identity===grant.identity){delete link.choice;announce(link);}
    }
    save();
   }
   if(x.status==='finished'&&x.result&&allowed()){
    const out=deviceResult(x.result);cleanText(out.body);
    check(out.files.length===Number(!!q.output)&&(!q.output||out.files[0]?.name===q.output));
    return reply(j,'delivery',x.result);
   }
   if(x.detail.startsWith('【提问】')&&allowed())return reply(j,'question',x.detail.slice(4).trim());
   reply(j,'blocked',x.detail);
  }).catch(()=>reply(j,existsSync(join(root,'agent-mail-runner','active'))?'unknown':'blocked','执行环境待核'))
    .finally(()=>{running=undefined;wake();});
 }
 async function tick(other?:Parameters<typeof compareJobs>[0],remote=true){
  if(closed)return;
  const peers=active();
  notice='';
  for(const tool of tools)if(localGrants[tool]&&!available(tool,localGrants[tool])){delete localGrants[tool];save();}
  for(const j of state.jobs.filter(current)){
   if(local(j)&&(!j.sent&&!j.done||j.out.some(o=>o.state==='pending')||!j.out.length&&!j.done))await flushLocal(j);
   if(worker(j)&&!j.done&&running?.job!==j&&j.launched&&!j.uncertain)reply(j,'unknown');
  }
  let unread=new Set(peers);
  if(remote&&peers.length)try{
   check(await account()===peers[0]!.self.email);
   for(const p of peers){
    if(p.choice&&!p.announce&&p.availability&&Date.now()>=p.availability.at+capabilityLifetime-86400000)announce(p);
    if(p.choice&&!available(p.choice.tool,p.choice)){delete p.choice;announce(p);}
    for(const tool of tools)if(p.grants[tool]&&!valid(p,tool,Date.now())){delete p.grants[tool];announce(p);}
   }
   unread=await scan(peers);
   for(const j of state.jobs.filter(j=>current(j)&&!local(j))){
    try{await flush(resolve(j.binding)!,j);}catch{notice='部分回执尚未核对完成，将保留原件并补查。';}
   }
   for(const p of peers)await publish(p);
  }catch{notice='邮件核对未完成，原记录保留。请检查登录和网络，再核对原件。';}
  const next=nextJob(unread);
  if(next&&(!other||compareJobs(next.q.packet,other)<=0))launch(next);
 }
 function view(task?:string,selected?:Pair):NativeView{
  const peers=active().map(p=>({
   name:p.name,peer:p.peer.email,role:p.role,binding:binding(p),ready:ready(p),held:!!p.held,revision:revision(p),
   pending:state.jobs.filter(j=>j.binding===binding(p)&&unresolved(j)).map(j=>get(j).packet.title),
   delegated:!!capability(p),supportsOpen:!!p.supportsOpen,...(p.choice?{choice:p.choice.tool}:{}),
   paused:p.availability?.paused??[],enabled:tools.filter(k=>valid(p,k,Date.now()))
  }));
  const p=selected??(peers.length===1?active()[0]:undefined),self=from()??'';
  const jobs:NativeJob[]=state.jobs.filter(j=>j.task===(task??'')).map(j=>{
   const {packet:a,output,answer}=get(j);
   const gap=task&&current(j)&&j.done&&!j.continued?tasks.gap(task,a,j.ops[0]):undefined;
   let status=j.waiting?'等待发单人答复或续办':j.status,delivery:NativeJob['delivery'];
   if(task&&j.done&&status.startsWith('已交付')){
    const d=r.deliveries.list(w,task).deliveries.find(x=>r.deliveries.metadata(w,task,x.id,x.version).operationId===j.ops[0]);
    if(d)delivery={id:d.id,version:d.version};
    if(d?.review)status=d.review.decision==='accepted'?'验收通过':d.review.decision==='supplement'?'要求补充':'验收未通过';
   }
   if(j.continued&&!j.stop)status=j.question?'答复已登记':j.stage?'已登记续办':'已登记补交';
   return {...(j.open?{delegated:true}:{}),...(delivery?{delivery}:{}),...(a.follow?{requirement:a.follow.note}:{}),...(answer?{clarification:answer}:{}),binding:j.binding,name:j.name??'历史关系',peer:j.peer??'',key:j.id,task:j.task,title:a.title,version:a.version,tool:j.open&&j.task?'delegate' as const:a.tool,status,events:j.events,output,
    retry:current(j)&&j.out.some(o=>o.state==='failed'&&o.kind!=='order'),updated:j.updated,files:a.files.map(f=>f.name),canStop:current(j)&&(!j.done||!!(j.question||j.stage)&&!j.continued)&&!j.stop,
    ...(gap?{gap:gap.gap,note:gap.note}:{}),...(current(j)&&j.stage&&!j.continued?{stage:true}:{}),...(current(j)&&j.question&&!j.continued?{question:j.question}:{})};
  }).reverse();
  return {peers,...(origin?{local:{revision:localRevision(),enabled:tools.filter(t=>available(t,localGrants[t])),
    states:{codex:localState('codex'),qoder:localState('qoder')}}}:{}),self,code:self&&store.get()?JSON.stringify(card(state.key.publicKey,self)):'',peer:p?.peer.email??'',name:p?.name??'',
   role:p?.role??'',paused:p?.availability?.paused??[],enabled:p?tools.filter(k=>valid(p,k,Date.now())):[],jobs,notice:t.delay?.(true)?.notice||notice,binding:p?binding(p):''};
 }
 function revoke(){
  check(!pending(),'请先核对在途委托。');
  if(running&&!local(running.job))running.controller.abort();
  partial.clear();pairs.splice(0);state.key=deviceKey();state.cursor=0;state.seen=[];save();
 }
 async function command(x:Record<string,unknown>){
  const task=typeof x.task==='string'?x.task:undefined;
  if(!origin)check(!task&&['bind','card','view','delegate','revoke','sync','refresh','rename','stop','retry'].includes(String(x.action))&&(x.action!=='bind'||x.role==='receiver'));
  if(task)r.collaboration.view(w,task);
  if(x.action==='view')return view(task);
  const p=resolve(x.binding);
  const here=!!origin&&x.binding==='local';
  if(x.action==='local'||x.action==='delegate'){
   const tool=x.tool as Agent;
   check(tools.includes(tool)&&typeof x.enabled==='boolean'&&x.confirmed===true);
   check(x.action==='local'?here:p?.role==='receiver'&&p.supportsOpen&&ready(p),'请先完成双方名片与版本确认。');
   if(x.enabled){
    if(!here)await account();
    try{
     const grant={identity:identity(tool),since:Date.now()};
     if(here)localGrants[tool]={...grant,epoch:randomUUID()};
     else p!.choice={...grant,tool,revision:randomUUID()};
    }catch{check(false,'工具版本或登录未核准，请检查本机安装与账号。');}
   }else{
    if(here)delete localGrants[tool];
    else{check(p?.choice?.tool===tool);delete p.choice;}
   }
   for(const j of state.jobs)if(j.binding===x.binding&&!j.done&&running?.job!==j&&(here?get(j).packet.tool===tool:!!j.open))stop(j);
   if(p)announce(p);save();wake();return view(undefined,p);
  }
  if(x.action==='revoke'){
   check(p&&binding(p)===x.binding&&x.confirmed===true&&!pending(p),'请先停止在途任务并核实回执。');
   pairs.splice(pairs.indexOf(p),1);save();return view();
  }
  if(x.action==='enable'&&x.enabled===false){
   const tool=x.tool as Agent;
   check(p&&binding(p)===x.binding&&p.role==='receiver'&&tools.includes(tool));
   delete p.grants[tool];save();
   for(const j of state.jobs)if(!j.open&&j.binding===binding(p)&&!j.done&&running?.job!==j&&get(j).packet.tool===tool)stop(j);
   announce(p);return view(undefined,p);
  }
  if(x.action==='sync'){await tick();return view(task,p);}
  // Local stop and hold must be possible even during provider cooldown.
  // Pending wire events still require a fresh account check in tick and send.
  const email=here||x.action==='stop'||x.action==='hold'?'':await account();
  if(x.action==='card'){save();return view();}
  if(x.action==='bind'){
   check(x.confirmed===true&&typeof x.code==='string'&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=40);
   const raw=JSON.parse(x.code),peer=card(raw.key,raw.email);
   check(email!==peer.email&&peer.key!==state.key.publicKey&&(x.role==='sender'||x.role==='receiver'));
   check(!same(email,peer.email)&&!pairs.some(item=>same(item.peer.email,peer.email)||item.peer.key===peer.key),'邮箱或名片已绑定，请核对原对象。');
   const next:Pair={peer,self:card(state.key.publicKey,email),name:x.name.trim(),role:x.role,since:Date.now(),grants:{},nonce:randomUUID()};
   pairs.push(next);announce(next);return view(undefined,next);
  }
  if(here)check(task&&['send','follow','continue','answer','stop'].includes(String(x.action)));
  else check(p&&binding(p)===x.binding,'收发关系已变化，请先核对邮箱和身份。');
  if(p&&x.action==='refresh'){check(p.nonce||p.role==='receiver','请在接单端重新发送状态。');announce(p);return view(undefined,p);}
  if(p&&(x.action==='hold'||x.action==='rename')){
   if(x.action==='hold'){check(p.role==='sender'&&typeof x.held==='boolean');p.held=x.held;}
   else{check(typeof x.name==='string'&&x.name.trim()&&x.name.length<=40);p.name=x.name.trim();}
   p.revision=(p.revision??0)+1;save();return view(undefined,p);
  }
  if(p&&x.action==='retry'){
   const job=state.jobs.find(j=>j.id===x.job&&j.binding===binding(p)&&j.task===(task??''));
   const failed=job?.out.find(o=>o.state==='failed'&&o.kind!=='order');
   check(job&&failed&&x.confirmed===true);
   failed.state='pending';save();await flush(p,job);return view(task);
  }
  if(p&&x.action==='enable'){
   const tool=x.tool as Agent;
   check(p.role==='receiver'&&tools.includes(tool)&&typeof x.enabled==='boolean');
   if(x.enabled){
    check(x.confirmed===true);
    try{p.grants[tool]={identity:identity(tool),since:Date.now()};}
    catch{check(false,'工具版本或登录未核准，请检查本机安装与账号。');}
   }
   announce(p);return view(undefined,p);
  }
  const prior=state.jobs.find(j=>j.id===x.job&&j.binding===x.binding&&j.task===(task??''));
  if(x.action==='stop'){
   check(prior&&!prior.stop&&prior.task===(task??''));
   if(prior.done){
    check(task&&(prior.question||prior.stage)&&!prior.continued);
    await tasks.fact(task,get(prior).packet,'stopped','本次已退出，不再续办');
    prior.continued=true;prior.stop=true;log(prior,'已停妥',false);
    if(get(prior).settle)queue(prior,'settled');
    save();wake();
   }else{stop(prior);wake();}
   return view(task);
  }
  check(task&&!busy(task)&&(here||p&&p.role==='sender'&&ready(p)&&!p.held),'对象未就绪或有在途任务，请检查接单状态。');
  check(x.revision===(here?localRevision():revision(p!)),'接单对象或工具状态已变化，请重新选择。');
  const raw=x.order as Order&{output:string};
  check(raw&&typeof raw.tool==='string'&&outputs.some(v=>v===raw.output));
  check(x.action==='send'||['answer','continue','follow'].includes(String(x.action)));
  const delegated=String(raw?.tool)==='delegate';
  const selectedRevision=p&&capability(p);
  if(delegated)check(p?.supportsOpen&&selectedRevision,'对方尚未开放自选接单。');
  // The task snapshot adapter needs a concrete Packet. Its tool slot is never exported by OT1.
  const o={...raw,tool:delegated?'codex' as const:raw?.tool};
  check(!o.route&&tools.includes(o.tool));
  if(here){check(!delegated&&available(o.tool,localGrants[o.tool]),'请先核验并启用本机工具。');o.route='local';}
  if(delegated)o.route='delegate';
  check(o?.confirmed===true&&!o.access&&o.task===task);
  check(delegated||!p?.availability?.paused.includes(o.tool),'该工具已暂停，请在接单端启用。');
  if(x.action==='send'){
   check(!x.job);
   const brief=r.briefs.view(w,task).current;
   check(brief?.version===o.version);
   const titles=brief.materials?.filter(m=>o.materials.includes(m.key)).map(m=>m.title.normalize())??[];
   for(const item of requiredMailItems(brief.body))check(item.name&&(item.file?o.files.some(f=>f.name.normalize()===item.name):titles.includes(item.name)),'必需材料未选齐。');
  }
  let row:Job|undefined;
  function order(a:Packet,answer?:string){
   validateOrder(a,p?.since??0,Date.now());
   for(const file of a.files)cleanText(Buffer.from(file.base64,'base64').toString('utf8'));
   cleanText(a.body);cleanText(a.title);if(a.follow)cleanText(a.follow.note);
   const parent=delegated&&prior?.open?{orderId:prior.id,orderHash:prior.open.orderHash,eventId:prior.lastEvent!,note:[a.follow?.note,answer].filter(Boolean).join('\n')||'继续完成本轮任务'}:undefined;
   if(parent)check(parent.note.length<=20000,'补充要求及澄清合计超过限制，请另存新版。');
   const q={...(here?{}:{settle:true as const}),packet:a,output:o.output,...(answer?{answer}:{}),...(parent?{parent}:{})};
   check(Buffer.byteLength(JSON.stringify(q))<880000&&!a.files.some(f=>f.name.toLowerCase()==='aurora-am1.txt'));
   row=create(p,q,task!,x.action==='send'?undefined:prior,delegated?{round:(prior?.open?.round??0)+1,orderHash:'',capabilityRevision:selectedRevision!}:undefined);
  }
  if(x.action==='send'){
   // The common handoff label is capped at 200. The original address stays on the signed route and job.
   if(!p)await tasks.send(o,'本机 Agent',a=>order(a));
   else{
   const full=p.name+' · '+p.peer.email;
   const label=full.length<=186?full:p.name+' · '+p.peer.email.slice(0,62)+'…'+p.peer.email.slice(-48)+' · '+binding(p).slice(0,12);
   await tasks.send(o,label,a=>order(a));
   }
  }
  else{
   check(prior&&prior.task===task&&prior.done&&!prior.continued);
   const original=get(prior),a=original.packet;
   check(!!prior.open===delegated&&o.tool===a.tool&&o.output===original.output);
   if(x.action==='follow'&&typeof x.gap==='string')order(tasks.follow(task,a,x.gap,prior.ops[0]!,o),original.answer);
   else{
    let answer=original.answer;
    if(x.action==='continue')check(prior.stage);
    else{
     check(x.action==='answer'&&prior.question&&typeof x.answer==='string'&&x.answer.trim()&&x.answer.length<=2000);
     answer=(original.answer?original.answer+'\n':'')+prior.question+'\n发单人答复：'+cleanText(x.answer);
     check(answer.length<=20000,'累计澄清内容超过限制，请另存新版。');
    }
    const v=r.collaboration.view(w,task),at=Date.now();
    check(v.currentHandoffId===a.handoff);
    order({...a,job:randomUUID(),authorizationId:randomUUID(),confirmedAt:at,...schedule(o.schedule,at,v.item.priority)},answer);
   }
  }
  check(row);if(p)await flush(p,row);else await flushLocal(row);wake();return view(task);
 }
 const work=()=>active().some(p=>p.announce)||state.jobs.some(j=>current(j)&&!local(j)&&
  (j.out.some(o=>o.state==='pending'||o.state==='unknown')||worker(j)&&!j.done&&!j.launched&&!j.stop));
 return {command,tick,busy,revoke,since,work,supervise:()=>!!running&&!local(running.job),localPending:()=>state.jobs.some(j=>local(j)&&unresolved(j)),next:()=>nextJob()?.q.packet,pending,enabled:()=>active().length>0,unsettled:()=>!!running||state.jobs.some(j=>worker(j)&&!j.done&&j.uncertain),
  close:()=>{closed=true;running?.controller.abort();}};
}
