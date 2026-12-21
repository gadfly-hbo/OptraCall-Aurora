import {requiredMailItems} from '../shared/agent-mail.ts';
import {randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import type {RootCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {Agent} from '../shared/devices.ts';
import {outputs,type NativeView,type NativeJob} from '../shared/mail-native.ts';
import {requireMail as check} from './agent-mail-message.ts';
import {deviceFile} from './agent-mail-private.ts';
import {deviceKey,type DeviceKey} from './agent-mail-signature.ts';
import {MailTransportError,type MailTransport} from './agent-mail-transport.ts';
import {compareJobs,schedule} from './agent-mail-schedule.ts';
import {deviceTask,type Order} from './device-task.ts';
import {deviceResult,type Packet} from './device-transfer.ts';
import {inspect,execute} from './device-execute.ts';
import {digest} from './market-protocol.ts';
import {cleanText} from './mail-native-tools.ts';
import {card,validateOrder,subject,receive,seal,attachments,type Card,type Event} from './mail-native-wire.ts';

type Grant={since:number;identity:string};
type Pair={availability?:{at:number;paused:Agent[]};announce?:Event;peer:Card;self:Card;name:string;role:'sender'|'receiver';since:number;grants:Partial<Record<Agent,Grant>>};
type Request={packet:Packet;output:string;answer?:string};
type Pending={seq:number;kind:Event['kind'];state:'pending'|'unknown'|'sent'|'failed'};
type Job={id:string;hash:string;binding:string;task:string;status:string;seq:number;out:Pending[];events:string[];
 updated:number;ops:string[];launched?:boolean;uncertain?:boolean;stage?:boolean;stop?:boolean;question?:string;done?:boolean;sent?:boolean;continued?:boolean};
type State={key:DeviceKey;pair?:Pair;jobs:Job[];seen:string[];cursor:number;cancelled:string[]};
const tools:Agent[]=['codex','qoder'];
const binding=(p:Pair)=>digest(JSON.stringify([p.self,p.peer,p.since]));
const label={availability:'接单状态',order:'已提交',claimed:'已领取',start:'已启动',progress:'业务进展',delivery:'已交付',blocked:'受阻',question:'等待答复',stop:'停止待核',stopped:'已停妥',unknown:'退出待核'};
export function nativeMail(root:string,scope:string,w:string,r:RootCommands,contents:ContentCommands,t:MailTransport,
 from:()=>string|null,account:()=>Promise<string>,wake:()=>void,run=execute,identity=inspect){
 const store=deviceFile<State>(root,'native-'+scope),tasks=deviceTask(w,r,contents,true);
 const state:State=store.get()??{key:deviceKey(),jobs:[],seen:[],cursor:0,cancelled:[]};
 const save=()=>store.set(state);
 const request=(id:string)=>deviceFile<Request>(root,'am1-'+id);
 const get=(j:Job)=>request(j.id).get()!;
 const event=(j:Job,n:number)=>deviceFile<Event>(root,'am1-'+j.id+'-'+n);
 let running:{job:Job;controller:AbortController}|undefined,notice='',closed=false;
 const active=()=>state.pair?.self.email===from()?state.pair:undefined;
 const current=(j:Job)=>!!active()&&j.binding===binding(active()!);
 const pending=()=>state.jobs.some(j=>current(j)&&(!j.done||!!(j.question||j.stage)&&!j.continued||
  j.out.some(o=>o.state!=='sent'&&!(o.state==='failed'&&o.kind==='order'))));
 const busy=(task:string)=>state.jobs.some(j=>j.task===task&&!j.done);
 function valid(p:Pair,tool:Agent,at:number){
  const g=p.grants[tool];
  try{return active()===p&&!!g&&g.since<=at&&identity(tool)===g.identity;}catch{return false;}
 }
 function announce(p:Pair){
  const at=Math.max(Date.now(),(p.availability?.at??0)+1);
  p.availability={at,paused:tools.filter(k=>!valid(p,k,at))};
  const data=JSON.stringify(p.availability);
  p.announce={id:randomUUID(),kind:'availability',seq:0,data,hash:digest(data)};
  save();wake();
 }
 async function publish(p:Pair){
  const e=p.announce;
  if(!e)return;
  // One status snapshot per local change. Do not replay ambiguous submissions.
  const bytes=Buffer.from(seal(state.key,p.self,p.peer,e));
  delete p.announce;save();
  try{
   await t.send({to:p.peer.email,subject:subject(e),body:'Aurora 邮件自主接单 · 工具接单状态更新',
    files:[{name:'aurora-am1.txt',bytes}]},()=>check(!closed&&active()===p));
  }catch{notice='接单状态通知未核实，对方可能仍看到旧状态。';}
 }
 function log(j:Job,status:string,persist=true){
  j.status=status;j.updated=Date.now();j.events.push(status);if(persist)save();
 }
 function queue(j:Job,kind:Event['kind'],data=''){
  const seq=j.out.length;
  const e={seq,kind,data,id:j.id,hash:j.hash};
  event(j,seq).set(e);
  j.out.push({seq,kind,state:'pending'});
  save();
 }
 function reply(j:Job,kind:Event['kind'],data=''){
  if(['delivery','blocked','stopped','question'].includes(kind))j.done=true;
  if(kind==='unknown')j.uncertain=true;
  log(j,label[kind]+(data&&kind!=='delivery'?' · '+data:''),false);
  queue(j,kind,data);wake();
 }
 function create(p:Pair,q:Request,task:string){
  const id=q.packet.authorizationId;
  check(!state.jobs.some(j=>j.id===id)&&outputs.some(v=>v===q.output));
  const j:Job={id,task,hash:digest(JSON.stringify(q)),binding:binding(p),seq:0,out:[],events:[],updated:Date.now(),
    status:task?'提交待核':'已排队',ops:Array.from({length:22},()=>randomUUID())};
  request(id).set(q);state.jobs.push(j);
  if(task)queue(j,'order',JSON.stringify(q));
  return j;
 }
 async function sent(j:Job){
  if(!j.task||j.sent)return;
  await tasks.fact(j.task,get(j).packet,'sent','腾讯邮件 · 已核实原委托提交');
  j.sent=true;log(j,'已提交 · 待领取');
 }
 async function flush(p:Pair,j:Job){
  for(const o of j.out){
   if(o.state==='sent'&&(o.kind!=='order'||j.sent))continue;
   const e=event(j,o.seq).get()!;
   const submitted=()=>{
    o.state='sent';
    if(e.kind!=='order'&&o.seq===j.out.length-1&&/^(未提交|提交结果待核)/.test(j.status))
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
    const bytes=Buffer.from(seal(state.key,p.self,p.peer,e));
    const files=attachments(e);
    check(current(j)&&!closed);
    o.state='unknown';save();
    try{
     await t.send({to:p.peer.email,subject:subject(e),body:'Aurora 邮件自主接单 · '+label[e.kind]+'。请由原接单程序核对签名与附件。',
      files:[{name:'aurora-am1.txt',bytes},...files]},()=>{check(current(j)&&!closed);verify();});
     submitted();
    }catch(err){
     if(err instanceof MailTransportError&&err.notSubmitted){o.state='failed';log(j,'未提交 · 请核对邮箱和附件');}
     else log(j,'提交结果待核 · 请勿重发');
    }
   }else if(o.state==='unknown'){
    const hits=await t.list('sent',p.since-60000);
    for(const hit of hits.filter(h=>h.subject===subject(e))){
     const found=await receive(t,hit.id,p.self,p.peer);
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
    await tasks.fact(j.task,get(j).packet,'stopped','腾讯邮箱确认未提交');j.done=true;save();
   }
  }
 }
 async function apply(j:Job,e:Event){
  if(j.done||e.hash!==j.hash||e.seq<j.seq)return true;
  if(e.seq!==j.seq)return false;
  const {packet:p,output}=get(j);
  await sent(j);
  let detail=label[e.kind];
  if(e.kind==='delivery'){
   const out=deviceResult(e.data);
   cleanText(out.body);check(out.files.length===Number(!!output)&&(!output||out.files[0]?.name===output));
   for(const f of out.files)cleanText(Buffer.from(f.base64,'base64').toString('utf8'));
   if(out.kind==='final')await tasks.deliver(j.task,p,e.data,j.ops);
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
  j.seq++;log(j,detail);return true;
 }
 function accept(p:Pair,e:Event){
  const old=state.jobs.find(j=>j.id===e.id);
  if(e.kind==='stop'){
   if(!old){if(!state.cancelled.includes(e.id)){state.cancelled.push(e.id);save();}return;}
   if(old.done||!current(old)||old.hash!==e.hash)return;
   stop(old);return;
  }
  if(e.kind!=='order'||old||e.seq!==0||digest(e.data)!==e.hash)return;
  const q=JSON.parse(e.data) as Request,a=q.packet;
  check(a.authorizationId===e.id&&JSON.stringify(q)===e.data);
  check(q.output!==undefined&&(!q.answer||typeof q.answer==='string'&&q.answer.length<=20000));
  const j=create(p,q,'');
  if(state.cancelled.includes(j.id)){reply(j,'stopped','先收到撤销，未启动');return;}
  try{
   validateOrder(a,p.since,Date.now());check(valid(p,a.tool,a.confirmedAt));
  }catch{reply(j,'blocked','已过期、尚未启用或身份变化，未执行');return;}
  queue(j,'claimed');
 }
 function stop(j:Job){
  j.stop=true;
  if(j.task){log(j,'停止待核',false);queue(j,'stop');}
  else if(running?.job===j){running.controller.abort();log(j,'停止待核');}
  else if(!j.uncertain)reply(j,'stopped','未启动');
 }
 async function scan(p:Pair){
  const at=Date.now(),rows=await t.list('inbox',Math.max(p.since-60000,state.cursor-300000));
  const inbox:{msg:string;e:Event}[]=[];
  let complete=true,stopUnread=false;
  for(const row of rows){
   if(!row.subject.startsWith('Aurora AM1 ')||state.seen.includes(row.id))continue;
   try{
    const e=await receive(t,row.id,p.peer,p.self);
    if(e)inbox.push({msg:row.id,e});else state.seen.push(row.id);
   }catch{
    complete=false;
    if(row.subject.endsWith(' stop'))stopUnread=true;
   }
  }
  for(const {msg,e} of inbox.sort((a,b)=>Number(b.e.kind==='stop')-Number(a.e.kind==='stop')||a.e.seq-b.e.seq)){
   try{
    if(p.role==='receiver')accept(p,e);
    else if(e.kind==='availability'){
     const {at,paused}=JSON.parse(e.data);
     check(digest(e.data)===e.hash&&Number.isSafeInteger(at)&&Array.isArray(paused)&&paused.length<=2&&paused.every(k=>tools.includes(k)));
     if(at>(p.availability?.at??0))p.availability={at,paused};
    }else{
     const j=state.jobs.find(j=>j.id===e.id&&current(j));
     if(j&&!await apply(j,e)){complete=false;continue;}
    }
    state.seen.push(msg);
   }catch{complete=false;}
  }
  state.seen=state.seen.slice(-500);
  if(complete)state.cursor=at;else notice='部分邮件尚未核对完成，将保留原件并补查。';
  save();return !stopUnread;
 }
 function nextJob(){
  return state.jobs.filter(j=>current(j)&&!j.task&&!j.done&&!j.launched&&!j.stop&&j.out[0]?.state==='sent')
   .map(j=>({j,q:get(j)})).sort((a,b)=>compareJobs(a.q.packet,b.q.packet))[0];
 }
 function launch(p:Pair){
  if(running||closed||state.jobs.some(j=>!j.task&&!j.done&&j.uncertain)||existsSync(join(root,'agent-mail-runner','active')))return;
  const next=nextJob();
  if(!next)return;
  const {j,q}=next,a=q.packet,controller=new AbortController();
  const grant=p.grants[a.tool];
  const allowed=()=>!closed&&!j.stop&&active()===p&&!!grant&&grant.since<=a.confirmedAt&&grant.identity===identity(a.tool);
  if(!grant||!valid(p,a.tool,a.confirmedAt)||Date.now()>=a.expiresAt){reply(j,'blocked','授权已失效，未启动');return;}
  j.launched=true;log(j,'准备启动');running={job:j,controller};
  void run(root,q.answer?{...a,body:a.body+"\n本轮澄清："+q.answer}:a,{accounts:{[a.tool]:grant.identity},machine:''},allowed,controller.signal,undefined,{
   output:q.output,started:()=>reply(j,'start'),report:s=>reply(j,'progress',s)
  }).then(x=>{
   if(x.status==='unknown')return reply(j,'unknown');
   if(j.stop)return reply(j,'stopped');
   if(x.quota&&p.grants[a.tool]===grant){delete p.grants[a.tool];announce(p);}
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
 async function tick(other?:Parameters<typeof compareJobs>[0]){
  const p=active();if(!p||closed)return;
  notice='';
  try{
   check(await account()===p.self.email);
   for(const j of state.jobs.filter(current)){
    if(!j.task&&!j.done&&running?.job!==j&&j.launched&&!j.uncertain)reply(j,'unknown');
   }
   const ready=await scan(p);
   for(const j of state.jobs.filter(current)){
    try{await flush(p,j);}catch{notice='部分回执尚未核对完成，将保留原件并补查。';}
   }
   await publish(p);
   const next=nextJob();
   if(ready&&p.role==='receiver'&&next&&(!other||compareJobs(next.q.packet,other)<=0))launch(p);
  }catch{notice='邮件核对未完成，原记录保留。请检查登录和网络，再核对原件。';}
 }
 function view(task?:string):NativeView{
  const p=active(),self=from()??'';
  const jobs:NativeJob[]=state.jobs.filter(j=>j.task===(task??'')).map(j=>{
   const {packet:a,output,answer}=get(j);
   const gap=task&&current(j)&&j.done&&!j.continued?tasks.gap(task,a,j.ops[0]):undefined;
   let status=j.status,delivery:NativeJob['delivery'];
   if(task&&j.done&&status.startsWith('已交付')){
    const d=r.deliveries.list(w,task).deliveries.find(x=>r.deliveries.metadata(w,task,x.id,x.version).operationId===j.ops[0]);
    if(d)delivery={id:d.id,version:d.version};
    if(d?.review)status=d.review.decision==='accepted'?'验收通过':d.review.decision==='supplement'?'要求补充':'验收未通过';
   }
   if(j.continued&&!j.stop)status=j.question?'答复已登记':j.stage?'已登记续办':'已登记补交';
   return {...(delivery?{delivery}:{}),...(a.follow?{requirement:a.follow.note}:{}),...(answer?{clarification:answer}:{}),key:j.id,task:j.task,title:a.title,version:a.version,tool:a.tool,status,events:j.events,output,
    retry:current(j)&&j.out.some(o=>o.state==='failed'&&o.kind!=='order'),updated:j.updated,files:a.files.map(f=>f.name),canStop:current(j)&&(!j.done||!!(j.question||j.stage)&&!j.continued)&&!j.stop,
    ...(gap?{gap:gap.gap,note:gap.note}:{}),...(current(j)&&j.stage&&!j.continued?{stage:true}:{}),...(current(j)&&j.question&&!j.continued?{question:j.question}:{})};
  }).reverse();
  return {self,code:self&&store.get()?JSON.stringify(card(state.key.publicKey,self)):'',peer:p?.peer.email??'',name:p?.name??'',
   role:p?.role??'',paused:p?.availability?.paused??[],enabled:p?tools.filter(k=>valid(p,k,Date.now())):[],jobs,notice,binding:p?binding(p):''};
 }
 function revoke(){
  if(running)running.controller.abort();
  delete state.pair;state.key=deviceKey();state.cursor=0;state.seen=[];save();
 }
 async function command(x:Record<string,unknown>){
  const task=typeof x.task==='string'?x.task:undefined;
  if(task)r.collaboration.view(w,task);
  if(x.action==='view')return view(task);
  const p=active();
  if(x.action==='revoke'){
   check(p&&binding(p)===x.binding&&x.confirmed===true&&!pending(),'请先停止在途任务并核实回执。');revoke();return view();
  }
  if(x.action==='enable'&&x.enabled===false){
   const tool=x.tool as Agent;
   check(p&&binding(p)===x.binding&&p.role==='receiver'&&tools.includes(tool));
   delete p.grants[tool];save();
   for(const j of state.jobs)if(current(j)&&!j.done&&running?.job!==j&&get(j).packet.tool===tool)stop(j);
   announce(p);return view();
  }
  const email=await account();
  if(x.action==='card'){save();return view();}
  if(x.action==='bind'){
   check(!state.pair&&x.confirmed===true&&typeof x.code==='string'&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=40);
   const raw=JSON.parse(x.code),peer=card(raw.key,raw.email);
   check(email!==peer.email&&peer.key!==state.key.publicKey&&(x.role==='sender'||x.role==='receiver'));
   state.pair={peer,self:card(state.key.publicKey,email),name:x.name.trim(),role:x.role,since:Date.now(),grants:{}};
   save();return view();
  }
  check(p&&binding(p)===x.binding,'收发关系已变化，请先核对邮箱和身份。');
  if(x.action==='sync'){await tick();return view(task);}
  if(x.action==='retry'){
   const job=state.jobs.find(j=>j.id===x.job&&current(j)&&j.task===(task??''));
   const failed=job?.out.find(o=>o.state==='failed'&&o.kind!=='order');
   check(job&&failed&&x.confirmed===true);
   failed.state='pending';save();await flush(p,job);return view(task);
  }
  if(x.action==='enable'){
   const tool=x.tool as Agent;
   check(p.role==='receiver'&&tools.includes(tool)&&typeof x.enabled==='boolean');
   if(x.enabled){
    check(x.confirmed===true);
    try{p.grants[tool]={identity:identity(tool),since:Date.now()};}
    catch{check(false,'工具版本或登录未核准，请检查本机安装与账号。');}
   }
   announce(p);return view();
  }
  const prior=state.jobs.find(j=>j.id===x.job&&current(j));
  if(x.action==='stop'){
   check(prior&&!prior.stop&&prior.task===(task??''));
   if(prior.done){
    check(task&&(prior.question||prior.stage)&&!prior.continued);
    await tasks.fact(task,get(prior).packet,'stopped','本次已退出，不再续办');
    prior.continued=true;prior.stop=true;log(prior,'已停妥');
   }else{stop(prior);wake();}
   return view(task);
  }
  check(task&&p.role==='sender'&&!busy(task));
  const o=x.order as Order&{output:string};
  check(o?.confirmed===true&&!o.access&&o.task===task);
  check(!p.availability?.paused.includes(o.tool),'该工具已暂停，请在接单端启用。');
  if(x.action==='send'){
   const brief=r.briefs.view(w,task).current;
   check(brief?.version===o.version);
   const titles=brief.materials?.filter(m=>o.materials.includes(m.key)).map(m=>m.title.normalize())??[];
   for(const item of requiredMailItems(brief.body))check(item.name&&(item.file?o.files.some(f=>f.name.normalize()===item.name):titles.includes(item.name)),'必需材料未选齐。');
  }
  let row:Job|undefined;
  function order(a:Packet,answer?:string){
   validateOrder(a,p!.since,Date.now());
   for(const file of a.files)cleanText(Buffer.from(file.base64,'base64').toString('utf8'));
   cleanText(a.body);cleanText(a.title);if(a.follow)cleanText(a.follow.note);
   const q={packet:a,output:o.output,...(answer?{answer}:{})};
   check(Buffer.byteLength(JSON.stringify(q))<880000&&!a.files.some(f=>f.name.toLowerCase()==='aurora-am1.txt'));
   row=create(p!,q,task!);
  }
  if(x.action==='send')await tasks.send(o,p.name+' · '+p.peer.email,a=>order(a));
  else{
   check(prior&&prior.task===task&&prior.done&&!prior.continued);
   const original=get(prior),a=original.packet;
   check(o.tool===a.tool&&o.output===original.output);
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
   prior.continued=true;save();
  }
  check(row);await flush(p,row);wake();return view(task);
 }
 return {command,tick,busy,revoke,next:()=>nextJob()?.q.packet,pending,enabled:()=>!!active(),unsettled:()=>!!running||state.jobs.some(j=>!j.task&&!j.done&&j.uncertain),
  close:()=>{closed=true;running?.controller.abort();}};
}
