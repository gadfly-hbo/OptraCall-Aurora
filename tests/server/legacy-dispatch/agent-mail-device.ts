import {watchExecution} from './channel-checks.ts';
import {accessService} from './agent-mail-access.ts';
import type {Access} from '../../../src/shared/agent-mail-access.ts';
import {advance,retainProject,developmentTask,projectDetail} from './agent-mail-engineering.ts';
import {projectGit} from './agent-mail-engineering-git.ts';
import type {Approval} from '../../../src/shared/agent-mail-development.ts';
import {taskTools} from './agent-mail-task-tools.ts';
import {randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import type {MailContact,MailThread} from '../../../src/shared/agent-mail.ts';
import type {PrepareHandoffInput} from '../../../src/shared/collaboration-contracts.ts';
import type {MailRecords} from '../../../src/server/agent-mail-store.ts';
import {connectionFrom,githubChannel,type MarketConnection} from './market-github.ts';
import {ensure,uuid,digest} from '../../../src/server/market-protocol.ts';
import {deviceFile} from '../../../src/server/agent-mail-private.ts';
import {address,messageText,now,same,requireMail} from '../../../src/server/agent-mail-message.ts';
import {MailTransportError,type MailTransport} from './agent-mail-transport.ts';
import {deviceKey,fingerprint,sealGrant,verifyGrant,sealResult,verifyResult,type DeviceKey} from './agent-mail-signature.ts';
import {miniRunner} from './agent-mail-runner.ts';
import {macMiniDefaults,macMiniIdentity} from './agent-mail-runner-mac.ts';
import {recoverMini,releaseRecoveredMini,type MiniRecoveryRef} from './agent-mail-recovery.ts';
import {runAuthorized} from './agent-mail-execute.ts';
import type {marketStore} from '../../../src/server/market-store.ts';

import {queueSince,scanQueue,reminderTitle as title,eligibleTime,type Reminder,type QueueEntry} from './agent-mail-queue.ts';
import {compareJobs,schedule,validPlan,legacyWindow,type Schedule} from '../../../src/server/agent-mail-schedule.ts';

type Tool='codex'|'qoder';
type Peer={v:1;market:string;login:string;email:string;key:string};
type Pair={role:'book'|'mini';peer:Peer;sender:string;at:number};
type Options={access?:Access;schedule?:unknown;self?:string;peer?:string|null;contact:string;rev:number;tool:Tool|null;execute:boolean;receive:boolean};
type Timeout={entry:QueueEntry;draft:string|null};
type Out={aliases?:string[];access?:Access;schedule?:Schedule;contact:MailContact;tool:Tool|null;execute:boolean;receive:boolean;job:string;operation:string;
 notice:string;confirmed:number;sender:string;issuer:string;thread?:MailThread;closed?:boolean};
type Local={checkedAt?:string;queue?:QueueEntry[];current?:QueueEntry;timeouts?:Timeout[];recovery?:MiniRecoveryRef;identity?:Partial<Record<Tool,string>>;failed?:boolean;scope:string;key?:DeviceKey;pair?:Pair;enabled:Record<Tool,number>;paused:boolean;last:string|null;
 message:string;out:Out[];seen:Record<string,string>;deferred?:Record<string,number>};
const code=(p:Peer)=>Buffer.from(JSON.stringify(p)).toString('base64url');
const deadline=(o:Out)=>o.schedule?.expiresAt??o.confirmed+legacyWindow;
const summary=({grant:g,title,pending}:QueueEntry)=>({id:g.authorizationId,title,tool:g.tool,priority:g.plan?.priority??'normal',confirmedAt:g.confirmedAt,
 expiresAt:g.expiresAt,minutes:g.plan?.runMinutes??30,pending:!!pending});
export function mailDevice(root:string,scope:string,env:NodeJS.ProcessEnv,m:ReturnType<typeof marketStore>,records:MailRecords,
 transport:MailTransport,from:()=>string|null,account:()=>Promise<string>){
 type Next=Parameters<typeof compareJobs>[0];
 let direct:()=>Next|undefined=()=>undefined,blocked=()=>false;
 function mailNext(){
  const pair=active();
  if(pair?.role==='mini'&&!state.paused)return state.queue?.find(x=>!x.pending&&eligibleTime(x.grant,pair.at,state.enabled))?.grant;
 }
 const file=deviceFile<Local>(root,'devices'),initial=file.get();
 const state:Local=initial?.scope===scope?initial:{scope,enabled:{codex:0,qoder:0},last:null,paused:false,message:'',out:[],seen:{}};
 const save=()=>file.set(state);
 let route:MarketConnection|null=null;
 try{route=connectionFrom(env);}catch{/* Market configuration is independent of direct mail. */}
 const ch=route?githubChannel(route):null;
 const identity=route?digest(JSON.stringify(route)):'';
 const running=new AbortController();
 let checking=false,publishing=false,executing=false;
 let register:((enabled:boolean)=>Promise<void>)|undefined;
 const monitorEnabled=()=>active()?.role==='mini'&&!!(state.enabled.codex||state.enabled.qoder);
 async function connect(wake:(enabled:boolean)=>Promise<void>){
  register=wake;
  for(const tool of ['codex','qoder'] as const)if(state.enabled[tool])checkIdentity(tool);
  try{await wake(monitorEnabled());}
  catch{state.failed=true;state.enabled={codex:0,qoder:0};state.message='当前桌面会话无法启动接单检查，请重新启用。';save();}
 }
 function checkIdentity(name:Tool){
  try{if(state.identity?.[name]===macMiniIdentity(name))return true;}catch{/* account no longer available */}
  state.enabled[name]=0;
  state.failed=true;state.message='工具账号状态已变化，请核对登录与费用后重新启用。';save();
  return false;
 }
 function active(){
  const p=state.pair;
  return p&&p.sender===from()&&p.peer.market===identity?p:undefined;
 }
 const access=accessService(root,transport,()=>{
  const p=active();
  if(p&&state.key&&!running.signal.aborted)return {role:p.role,from:p.sender,to:p.peer.email,since:p.at,key:state.key,peer:p.peer.key,route:identity};
 },()=> (['codex','qoder'] as const).filter(t=>!!state.enabled[t]),
  ()=>digest(JSON.stringify(['tools-v3.1',state.enabled,state.identity])));
 const tool=(name:unknown):name is Tool=>name==='codex'||name==='qoder';
 function self():string{
  const email=from();
  return email&&state.key&&route?code({v:1,market:identity,key:state.key.publicKey,email,login:route.login}):'';
 }
 function view(){
  const p=active(),{enabled,last}=state;
  const mini=p?.role==='mini';
  const rights=access.view();
  if(rights?.updates)rights.updates=rights.updates.flatMap(({id,proof,phase,message,at})=>{
   const out=state.out.find(o=>o.notice===id&&o.access?.development&&o.access.share&&o.execute&&o.thread&&p?.role==='book'&&o.issuer===p.peer.key&&o.sender===from());
   return out?[{id,proof,phase,message,at,job:out.job}]:[];
  });
  if(rights)rights.pending=rights.pending.flatMap(q=>{
   const o=state.out.find(x=>x.notice===q.notice&&eligible(x)&&x.access);
   if(!o||!o.tool)return [];
   const v=m.view(o.job);
   if(!v.current?.started||v.current.active!==o.thread?.handoffId||v.events.at(-1)?.event.kind!=='start')return [];
   return [{...q,tool:o.tool,title:v.events.find(r=>r.event.operation===o.operation)?.event.message??'本单',share:o.access?.share===true}];
  });
  return {access:rights,checkedAt:mini?state.checkedAt:undefined,queue:mini?state.queue?.filter(x=>eligibleTime(x.grant,p.at,enabled)).map(summary)??[]:[],
   current:mini&&state.current?{...summary(state.current),pending:!executing}:null,
   timeouts:mini?state.timeouts?.map(t=>({...summary(t.entry),draft:!!t.draft}))??[]:[],
   failed:!!state.failed,self:self(),peer:p?code(p.peer):null,peerLogin:p?.peer.login??null,role:p?.role??null,
   enabled:{codex:!!p&&!!enabled.codex,qoder:!!p&&!!enabled.qoder},paused:state.paused,last,login:route?.login??'',
   email:p?.peer.email??null,notice:transport.delay?.(true)?.notice||state.message||(route?'检查后交换配对码，首次自动接单关闭。':'未配置市场，邮件直发仍可使用。')};
 }
 function draft(id:unknown){
  const match=state.timeouts?.find(x=>x.entry.grant.authorizationId===id);
  ensure(active()?.role==='mini'&&match?.draft&&uuid(id));
  const path=join(root,'agent-mail-runner',digest(id),'stage.json'),s=lstatSync(path);
  ensure(realpathSync(path)===path&&s.isFile()&&s.nlink===1&&s.uid===process.getuid?.()&&!(s.mode&0o077)&&s.size<980000);
  const raw=readFileSync(path);
  ensure(digest(raw)===match.draft);
  return JSON.parse(raw.toString('utf8'));
 }
 async function disconnect(){
  requireMail(!state.recovery&&!executing,'仍有执行或待核占用，请先核实停妥。');
  delete state.checkedAt;delete state.queue;delete state.timeouts;delete state.current;
  state.enabled={codex:0,qoder:0};state.paused=false;state.last=null;delete state.pair;delete state.key;delete state.identity;delete state.recovery;
  for(const item of state.out)if(item.contact.key==='mini')item.closed=true;
  state.message='已解除本机配对，旧授权不再生效。';save();await register?.(false);
 }
 async function configure(x:Record<string,unknown>){
  if(['advanceProject','pollProject','inspectFile','requestFile','pollFile','decideFile','sendFile','link','addSource','toggleSource','catalog','refreshAccess','decide','pollAccess'].includes(String(x.action))){
   const pair=active();
   requireMail(pair&&x.self===self()&&x.peer===code(pair.peer),'配对已变化，请重读。');
   if(x.action==='pollProject'){
    const o=state.out.find(o=>o.notice===x.notice&&o.job===x.job&&o.access?.development&&o.access.share&&o.execute);
    ensure(pair.role==='book'&&o?.thread&&o.issuer===pair.peer.key&&o.sender===from());
    await access.pollProject(o.notice);return;
   }
   if(x.action==='advanceProject'){
    ensure(pair.role==='mini'&&state.key&&ch&&!executing&&!state.recovery);
    await advance(root,ch,access,state.key,pair.peer.key,String(x.selection),String(x.proof),String(x.phase),x.approval as Approval,
     g=>ensure(!running.signal.aborted&&active()===pair&&state.enabled[g.tool]>0&&state.enabled[g.tool]<=g.confirmedAt&&checkIdentity(g.tool)));
    return;
   }
   if(['inspectFile','requestFile','pollFile','decideFile','sendFile'].includes(String(x.action))){
    ensure(ch);
    if(pair.role==='book'){
     const o=state.out.find(o=>o.notice===x.notice&&o.job===x.job&&o.access?.compute&&!o.access.share&&o.issuer===pair.peer.key);
     ensure(o&&o.thread&&o.sender===from());
     if(x.action==='decideFile')ensure(access.view()?.releases?.some(r=>r.offer.request===x.selection&&r.offer.notice===o.notice));
    }else ensure(!executing&&!state.recovery);
    await access.release(ch,x);return;
   }
   if(x.action==='catalog'){
    ensure(pair.role==='mini');
    for(const name of ['codex','qoder'] as const)if(state.enabled[name]){
     const at=Date.now();
     try{
      ensure(checkIdentity(name));
      macMiniDefaults(name,()=>{},{guard(){},tools:[]}).verify({job:randomUUID(),authorizationId:randomUUID(),tool:name,confirmedAt:at,expiresAt:at+legacyWindow});
     }catch{requireMail(false,'请核对工具安装、调度组件与登录身份，或先停用不可用的工具。');}
    }
   }
   if(x.action==='decide'){
    const q=view().access?.pending.find(e=>e.request===x.selection);
    ensure(q&&ch);
    await m.refresh(ch,q.job);
    requireMail(view().access?.pending.some(e=>e.request===x.selection),'申请已失效，请核对原任务。');
   }
   if(x.action==='pollAccess'){
    const out=state.out.find(o=>o.job===x.job&&o.access&&eligible(o));
    ensure(out&&pair.role==='book');
    await access.requests(out.job,out.notice,out.confirmed);return;
   }
   await access.command(x);return;
  }
  if(['enable','pause','unpair'].includes(String(x.action))){
   requireMail(state.pair&&x.self===self()&&x.peer===code(state.pair.peer),'配对已变化，请重新核对设备。');
  }
  if(x.action==='unpair')return disconnect();
  ensure(ch&&route);
  const p=active();
  if(x.action==='pause'){
   ensure(p?.role==='mini'&&typeof x.enabled==='boolean');state.paused=x.enabled;
   state.message=x.enabled?'暂停接新，在途任务仍受监管。':'已恢复接单。';save();return;
  }
  if(x.action==='enable'){
   ensure(p?.role==='mini'&&tool(x.tool)&&typeof x.enabled==='boolean');
   if(x.enabled){
    ensure(x.confirmedBudget===true);
    const approved=macMiniIdentity(x.tool);
    await account();await ch.verify();
    const at=Date.now();
    macMiniDefaults(x.tool,()=>{}).verify({job:randomUUID(),authorizationId:randomUUID(),tool:x.tool,confirmedAt:at,expiresAt:at+legacyWindow});
    ensure(register);await register(true);
    try{
     ensure(!running.signal.aborted&&active()===p&&approved===macMiniIdentity(x.tool));
     (state.identity??={})[x.tool]=approved;
    }catch(error){if(!monitorEnabled())await register(false);throw error;}
   }else if(state.identity)delete state.identity[x.tool];
   state.enabled[x.tool]=x.enabled?Date.now():0;
   state.message=x.enabled?'运行期间检查新提醒，仅接受此后签发的授权。':'已关闭该工具。';save();
   if(!monitorEnabled())await register?.(false);
   return;
  }
  ensure(x.action==='pair'||x.action==='check');
  const email=await account();await ch.verify();
  if(x.action==='pair'){
   ensure(!state.pair&&state.key&&typeof x.peer==='string'&&x.peer.length<2048&&(x.role==='mini'||x.role==='book'));
   const other=JSON.parse(Buffer.from(x.peer,'base64url').toString()) as Peer;
   ensure(Object.keys(other).sort().join(',')==='email,key,login,market,v'&&code(other)===x.peer&&other.v===1&&
    other.market===identity&&other.login===route.login&&address(other.email)===other.email&&!same(other.email,email)
    &&fingerprint(other.key)!==fingerprint(state.key.publicKey));
   requireMail(!records.contacts().some(q=>q.enabled&&same(q.email,other.email)),'请先停用占用设备地址的普通联系人。');
   state.pair={role:x.role,peer:other,sender:email,at:Date.now()};
   state.message='配对已登记，两端须分别核对。';
  }else{
   if(!state.key)state.key=deviceKey();
   state.message='已核对市场与发件身份。';
   if(!checking&&p?.role==='mini'&&state.recovery){
    checking=true;
    try{if(!await reconcileMini(p,state.recovery))return;}finally{checking=false;}
   }
  }
  state.failed=false;state.last=now();save();
 }
 function eligible(o:Out){
  const p=active();
  return !o.closed&&o.sender===from()&&(o.contact.key==='mini'?
   p?.role==='book'&&p.peer.key===o.issuer&&p.peer.email===o.contact.email:
   records.contacts().some(c=>c.key===o.contact.key&&c.rev===o.contact.rev&&c.enabled));
 }
 function authorizeSeal(a:Record<string,unknown>){
  const o=state.out.find(item=>item.operation===a.operation&&item.job===a.job);
  return !!o&&o.execute&&o.contact.key==='mini'&&eligible(o)&&!running.signal.aborted&&
   o.notice===a.authorizationId&&o.tool===a.tool&&o.confirmed===a.confirmedAt&&deadline(o)===a.expiresAt&&
   (o.schedule?a.v===(o.access?3:2)&&validPlan(a.plan)&&o.schedule.plan.priority===a.plan.priority&&o.schedule.plan.runMinutes===a.plan.runMinutes&&o.schedule.plan.access===a.plan.access:a.v===1)&&
   !!state.key&&fingerprint(state.key.publicKey)===a.issuer&&fingerprint(o.issuer)===a.device;
 }
 async function notify(o:Out,retry=false){
  ensure(ch);
  const v=await m.refresh(ch,o.job);
  const row=v.events.find(x=>x.event.operation===o.operation);
  if(!row)return;
  const valid=(latest:typeof v)=>ensure(eligible(o)&&!running.signal.aborted&&Date.now()<deadline(o)&&latest.current?.active===row.event.handoff&&
    latest.current.head===row.sha&&!latest.current.worker&&!latest.current.stopping&&['publish','replace'].includes(row.event.kind));
  valid(v);
  ensure(await ch.lookup(o.contact.github)===row.event.target);
  const notice:Reminder={v:1,notice:o.notice,job:o.job,handoff:row.event.handoff,head:row.sha,target:o.tool??'manual',expiresAt:deadline(o)};
  const body=JSON.stringify(notice);
  const t=o.thread??{key:o.notice,contact:o.contact,mode:'notice',handoffId:notice.handoff,code:o.notice,sync:false,lastSync:null,status:'提醒待核',entries:[]};
  if(!retry&&t.entries.length)return;
  if(retry)ensure(t.entries[0]?.status==='failed'&&t.entries[0].body===body);
  const e:MailThread['entries'][number]={key:o.notice,subject:title(o.notice),body,from:o.sender,kind:'市场提醒',at:now(),status:'unknown',
   reason:'提交结果待核，不能重复发送。',actions:['resolve'],files:[]};
  t.entries=[e];o.thread=t;save();
  try{
   await transport.send({to:o.contact.email,subject:e.subject,body,files:[]},async()=>{
    valid(await m.refresh(ch,o.job));
   });
   e.status='sent';e.reason='市场已发布，邮件已提交。送达和领取单独核对。';e.actions=[];t.status='提醒已提交';
  }catch(err){
   if(err instanceof MailTransportError&&err.notSubmitted){e.status='failed';e.reason='市场已发布，邮件未提交。';e.actions=['retry'];t.status='提醒未提交';}
  }
  save();
 }
 async function publish(input:PrepareHandoffInput,mode:'open'|'directed',opts:Options){
  ensure(ch&&route&&mode==='directed'&&!publishing&&uuid(input.operationId)&&uuid(input.id)&&opts&&typeof opts.execute==='boolean'&&typeof opts.receive==='boolean');
  publishing=true;
  try{
   const confirmed=Date.now(),sender=await account();
   const p=active(),mini=opts.contact==='mini';
   if(mini)requireMail(p?.role==='book'&&tool(opts.tool)&&opts.rev===0&&state.key&&
    opts.self===self()&&opts.peer===code(p.peer),'配对已变化，请重新选择设备并核对授权。');
   else ensure(!opts.execute&&!opts.receive&&opts.tool===null);
   const person=mini&&p?{key:'mini',name:'Mac mini · '+opts.tool,email:p.peer.email,github:p.peer.login,type:'agent' as const,enabled:true,preferred:false,rev:0}
    :records.contacts().find(c=>c.key===opts.contact&&c.rev===opts.rev&&c.enabled);
   ensure(person&&person.github&&same(person.github,input.recipient)&&(!opts.receive||opts.execute));
   const old=state.out.find(x=>x.operation===input.operationId);
   if(old){ensure(old.job===input.id);return m.view(old.job);}
   const notice=randomUUID();
   let timing=opts.execute&&opts.schedule!==undefined?schedule(opts.schedule,confirmed,m.view(input.id).priority):undefined;
   ensure(opts.execute||opts.schedule===undefined);
   if(opts.access!==undefined){
    ensure(opts.execute&&timing&&mini&&opts.tool&&(!opts.receive||opts.access.share));
    if(opts.access.development){
     const project=access.view()?.catalog.resources.find(r=>r.project&&opts.access!.resources.includes(r.id))?.project;
     ensure(project&&project.repo!==route.repo);await projectGit(project.repo).verify(project);
     ensure(active()===p);
    }
    const sealed=access.issue(opts.access,notice,input.id,opts.tool);
    timing={...timing,plan:{...timing.plan,access:sealed}};
   }
   const grant=opts.execute?sealGrant(state.key!,p!.peer.key,route,opts.tool!,confirmed,notice,timing):undefined;
   const o:Out={...(opts.access?{access:opts.access,aliases:access.view()!.catalog.resources
     .filter(x=>opts.access!.resources.includes(x.id)).map(x=>x.label)}:{}),sender,contact:person,issuer:mini?p!.peer.key:'',tool:opts.tool,execute:opts.execute,receive:opts.receive,
    job:input.id,operation:input.operationId,confirmed,notice,...(timing?{schedule:timing}:{})};
   state.out.push(o);save();
   const result=await m.publish(ch,input,mode,grant,authorizeSeal);
   if(result.events.some(x=>x.event.operation===o.operation)){
    try{await notify(o);}catch{state.message='发布已核实，提醒资格或发件结果待核。';save();}
   }
   return result;
  }finally{publishing=false;}
 }
 async function reconcile(o:Out,action:string){
  const t=o.thread,e=t?.entries[0];
  ensure(t&&e&&from()===o.sender);await account();
  if(action==='retry'){ensure(e.status==='failed');return notify(o,true);}
  ensure(action==='resolve'&&e.status==='unknown');
  const rows=(await transport.list('sent',Date.parse(e.at)-60000)).filter(r=>r.subject===e.subject);
  ensure(rows.length===1);
  const mail=await transport.read(rows[0]!.id);
  ensure(mail.from===o.sender&&mail.to.length===1&&mail.to[0]===o.contact.email&&!mail.attachments.length&&messageText(mail)===e.body);
  e.status='sent';e.actions=[];e.reason='已找到准确的发件记录。';t.status='提醒已提交';save();
 }
 async function receive(o:Out){
  ensure(ch&&route);
  const p=active();ensure(eligible(o)&&p&&state.key&&o.execute);
  const v=await m.refresh(ch,o.job),h=o.thread!.handoffId;
  if(!v.current||v.current.active!==h||v.current.stopping||v.current.offer){o.closed=true;save();return;}
  if(!v.current.worker&&Date.now()>=deadline(o)){o.closed=true;save();return;}
  if(o.access&&!o.access.development&&v.current.started&&v.events.at(-1)?.event.kind==='start')await access.requests(o.job,o.notice,o.confirmed);
  if(o.receive&&o.access?.development&&v.events.at(-1)?.event.kind==='blocked'&&
    v.events.at(-1)?.event.message.includes('工程候选待独立复核')&&v.current.until>Date.now())return;
  if(!o.receive||v.events.at(-1)?.event.kind==='blocked'&&(!!o.access||v.events.at(-1)?.event.message.includes('执行超时，进程已退出'))){
   if(v.events.some(x=>x.event.handoff===h&&['deliver','blocked'].includes(x.event.kind))){o.closed=true;save();}
   return;
  }
  if(!v.current.worker)return;
  const source=v.events.find(r=>r.event.operation===o.operation);
  ensure(source&&source.event.handoff===h);
  for(const row of v.events){
   if(row.event.handoff!==h||row.event.kind!=='deliver'||v.received.some(x=>x.operation_id===row.event.operation))continue;
   const grant=verifyGrant(await ch.download(source),source,route,state.key.publicKey,p.peer.key);
   ensure(grant.authorizationId===o.notice);
   const data=await ch.download(row);
   verifyResult(data,row,v.events,grant,p.peer.key);
   await m.receive(ch,o.job,row.event.operation,{head:v.current.head,
    valid:()=>eligible(o)&&active()===p&&o.execute&&o.receive&&!running.signal.aborted});
   if(JSON.parse(data).kind==='final'){o.closed=true;save();return;}
  }
 }
 async function reconcileMini(p:Pair,ref:MiniRecoveryRef){
  const key=state.key;
  ensure(ch&&key&&p===active()&&ref===state.recovery&&state.seen[ref.authorizationId]);
  const result=await recoverMini(ch,root,ref,p.peer.key,key.publicKey);
  ensure(!running.signal.aborted&&p===active()&&state.key===key&&ref===state.recovery);
  state.message=result.message;
  if(result.status==='unknown'||!releaseRecoveredMini(result)){
   if(result.status!=='unknown')state.message='已核实原任务状态，本机占用归属或释放回执待核对，保留占用。';
   state.failed=true;save();
   return false;
  }
  if(result.project&&deviceFile(root,'engineering-'+ref.authorizationId).get()){
   retainProject(root,ref.authorizationId,ref.job,result.project.head,access.projects(),result.project);
   if(result.status==='blocked')state.message='已恢复本机工程记录，请核对原候选。';
  }
  state.seen[ref.authorizationId]=result.status;
  if(state.current&&result.timeout)rememberTimeout(state.current,result.draft??null);
  delete state.current;
  delete state.recovery;save();
  return true;
 }
 function rememberTimeout(entry:QueueEntry,draft:string|null){
  (state.timeouts??=[]).unshift({entry,draft});
 }
 async function run(p:Pair){
  const key=state.key;
  ensure(ch&&route&&key);
  const stale=()=>running.signal.aborted||active()!==p||state.paused||state.key!==key;
  const scan=async()=>{
   const began=now();
   const cache={...state,deferred:{...state.deferred}};
   const {queue,failed,incomplete}=await scanQueue({ch,transport,issuer:p.peer.key,receiver:key.publicKey,
    since:p.at,enabled:state.enabled,sender:p.sender,other:p.peer.email,stale},cache);
   if(stale())return;
   state.deferred=cache.deferred;state.queue=queue;state.failed=failed;
   if(!failed&&!incomplete)state.checkedAt=state.last=began;
   save();
   if(incomplete)return;
   return queue.find(item=>!item.pending&&eligibleTime(item.grant,p.at,state.enabled));
  };
  const entry=await scan();
  if(!entry){ensure(!state.failed);return;}
  if(blocked())return;
  const other=direct();if(other&&compareJobs(other,entry.grant)<0)return;
  const {grant}=entry,notice=grant.authorizationId;
  const policy=()=>ensure(active()===p&&state.key===key&&state.enabled[grant.tool]>0&&state.enabled[grant.tool]<=grant.confirmedAt&&
    p.at<=grant.confirmedAt&&!running.signal.aborted&&checkIdentity(grant.tool));
  if(stale())return;
  const reserve=()=>{
   ensure(!stale()&&!blocked());policy();
   state.queue=state.queue!.filter(x=>x.grant.authorizationId!==notice);
   state.recovery={job:grant.job,head:grant.head,authorizationId:notice};
   state.seen[notice]='核实中';state.current=entry;state.message='正在核对本次领取与启动。';save();
  };

  const stopDiscovery=watchExecution(()=>!stale()&&!!state.current,async()=>{
   await account();
   if(!stale())await scan();
  },()=>{state.failed=true;});
  executing=true;
  try{
   policy();
   const dir=join(root,'agent-mail-runner');
   mkdirSync(dir,{recursive:true,mode:0o700});
   let delegated:ReturnType<typeof taskTools>|ReturnType<typeof developmentTask>|undefined;
   if(grant.plan?.access){
    try{
     const rights=access.resolve(grant.plan.access,notice,grant.job,grant.tool);
     delegated=rights.choice.development?developmentTask(root,grant,rights,policy):taskTools(root,notice,rights,policy);
    }
    catch{
     state.seen[notice]='未领取';
     state.queue=state.queue!.filter(x=>x.grant.authorizationId!==notice);
     state.message='资源授权已失效，未领取。请同步目录并由发单人重新授权。';
     return;
    }
   }
   const adapter=macMiniDefaults(grant.tool,()=>{policy();delegated?.session.guard();},delegated?.session);
   const runner=miniRunner(dir,{[grant.tool]:delegated?{...adapter,instructions:delegated.instructions+
    (grant.tool==='codex'?'\nCodex 调用方式：在 functions.exec 内通过提供的 tools.mcp__aurora__工具名 调用。'+
     '仅可用这些工具：'+delegated.session.tools.map(t=>'tools.mcp__aurora__'+t.name).join('、')+
     (delegated.session.tools.some(t=>t.name==='search_public')?'。首先 text(await tools.mcp__aurora__search_public({})); 然后用 read_page 读取实际结果，参数为 {index:序号}。':''):''),
    process:delegated.process}:adapter});
   const result=await runAuthorized(ch,join(root,'agent-mail-market'),runner,grant,async()=>policy(),running.signal,
    (raw,claim,start,end)=>sealResult(key,notice,grant.handoff,raw,claim,start,end,grant.plan),kind=>{
     if(kind==='claim')ensure(!state.paused);
     if(kind==='deliver'||kind==='progress')delegated?.session.guard();
     policy();
    },reserve,claimed=>{
     if(state.recovery){
      delete state.recovery;delete state.current;
      state.seen[notice]=claimed?'blocked':'未领取';
     }
    },delegated?.status);
   if(result.status==='blocked'&&result.head&&result.message.startsWith('成果已保留在 Mac mini')&&delegated&&'calculated' in delegated)
    access.retained({job:grant.job,head:result.head,tool:grant.tool,notice});
   if(delegated&&'retain' in delegated&&result.head){
    if(result.status==='delivered')delegated.retain(result.head,access.projects(),result);
    else if(result.status==='blocked'&&'timing' in result&&result.timing)delegated.retain(result.head,access.projects(),result.timing);
   }
   if('timeout'in result&&result.timeout)rememberTimeout(entry,result.draft??null);
   delete state.recovery;delete state.current;
   state.seen[notice]=result.status;state.message=result.status==='delivered'?(result.kind==='stage'?'阶段成果已提交，尚无最终交付。':'已通过市场交付，等待发单人验收。'):result.message;
  }catch{
   if(!state.recovery){
    if(state.seen[notice]==='blocked'){
     state.message='已领取，未启动。请发单人请求停止并核实回执。';
     return;
    }
    if(state.seen[notice]==='未领取'){
     state.message='领取前条件变化，未提交领取。请核对原任务，必要时重新授权。';
     return;
    }
    // No claim submitted. Persist the cooldown across restarts so other eligible jobs can run.
    if(!stale()){entry.pending=true;entry.retryAt=Date.now()+120000;}
    throw Error('MINI_RECHECK');
   }
   state.seen[notice]='待核';state.message='自动执行未确认，暂停重复启动，请核对原市场记录。';
  }finally{
   executing=false;const drained=stopDiscovery();
   try{save();}finally{await drained;}
  }
 }
 const since=()=>monitorEnabled()?queueSince(active()!.at,state.checkedAt):Infinity;
 async function tick(remote=true){
  if(!ch||checking||publishing||running.signal.aborted)return;
  const p=active(),jobs=state.out.filter(o=>eligible(o)&&(!o.thread&&deadline(o)>Date.now()||o.execute&&o.thread));
  const monitor=(remote||state.queue?.length||state.recovery)&&p?.role==='mini'&&(!state.paused||!!state.recovery)&&(state.enabled.codex||state.enabled.qoder);
  if(!monitor&&!jobs.length)return;
  checking=true;
  try{
   await account();
   if(monitor&&p){
    if(state.recovery){if(!await reconcileMini(p,state.recovery))return;}
    else await run(p);
   }
   let incomplete=false;
   for(const o of jobs){
    if(!eligible(o)||running.signal.aborted)continue;
    try{if(!o.thread)await notify(o);else await receive(o);}catch{incomplete=true;}
   }
   ensure(!incomplete);
   state.failed=!!state.recovery||!!state.queue?.some(x=>x.pending);
   if(!state.failed)state.last=now();
   save();
  }catch{state.failed=true;state.message='本次检查未完成，保留原授权与历史，恢复连接后补查。';save();}
  finally{checking=false;}
 }
 function threads(task:string):MailThread[]{
  const candidates=state.out.filter(o=>o.job===task);
  if(!candidates.length)return [];
  const {events,current,intent}=m.view(task);
  return candidates.map(o=>{
   const row=events.find(x=>x.event.operation===o.operation);
   const maySend=eligible(o)&&Date.now()<deadline(o);
   const pending=!row&&(intent?.operation===o.operation||publishing);
   const valid=maySend&&(pending||!!row&&['publish','replace'].includes(row.event.kind)&&current?.active===row.event.handoff&&
    current.head===row.sha&&!current.worker&&!current.stopping);
   const t=o.thread;
   const handoffId=t?.handoffId??row?.event.handoff??null;
   const activeRound=handoffId===current?.active;
   const last=events.findLast(x=>x.event.handoff===handoffId);
   const timed=last?.event.kind==='blocked'&&last.event.message.includes('执行超时，进程已退出');
   const stage=timed||o.access&&last?.event.kind==='blocked'?last!.event.message:!row?'等待核对市场发布回执':last?.event.kind==='deliver'?'已交付，请核对接收与验收记录':!activeRound?'原交接已结束或替换':current?.stopping?'等待停妥回执，暂不能重新外发':
    current?.worker&&!current.started&&Date.now()>=deadline(o)?'已领取但未启动，已过启动期限，请请求停止并核实回执。':
    current?.worker?'已领取，请核对市场进展':Date.now()>=deadline(o)?'启动有效期已过，请先更新市场进展，确认未领取再撤回重发。':'尚无领取回执';
   const hosting=o.execute?{hosting:{...(o.access?{access:o.access,aliases:o.aliases??[],authorization:o.notice}:{}),expiresAt:deadline(o),minutes:o.schedule?.plan.runMinutes??30,priority:o.schedule?.plan.priority??'normal',stage,timed}}:{};
   if(!t)return {key:o.notice,contact:o.contact,mode:'notice',handoffId,code:o.notice,sync:false,...hosting,
    lastSync:null,status:!valid?'提醒已失效 · 未提交':pending?'待核发布结果 · 未发送':'提醒待发送',entries:[]};
   const e=t.entries[0];
   if(e?.status==='failed'&&!valid)return {...t,...hosting,status:'提醒已失效 · 未提交',entries:[{...e,actions:[]}]};
   return {...t,...hosting};
  });
 }
 return {registered:access.registered,previousCounts:access.previousCounts,mailNext,unsettled:()=>!!(checking||publishing||executing||state.current||state.recovery),
  setDirect:(get:typeof direct,hold:()=>boolean)=>{direct=get;blocked=hold;},view,projectDetail:(id:unknown,proof:unknown)=>projectDetail(root,access,id,proof),report:access.report,draft,configure,tick,since,connect,monitorEnabled,publish,authorizeSeal,disconnect,threads,close:()=>running.abort(),
  reserved:()=>state.pair?[state.pair.peer.email]:[],
  async action(task:string,id:string,action:string){
   const item=state.out.find(o=>o.job===task&&o.notice===id);
   if(!item)return false;
   await reconcile(item,action);return true;
  }};
}
