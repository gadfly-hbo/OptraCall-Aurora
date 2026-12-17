import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import type {MailContact,MailThread} from '../shared/agent-mail.ts';
import type {PrepareHandoffInput} from '../shared/collaboration-contracts.ts';
import type {MailRecords} from './agent-mail-store.ts';
import {connectionFrom,githubChannel,type MarketConnection} from './market-github.ts';
import {ensure,uuid,digest,replayMarket} from './market-protocol.ts';
import {deviceFile} from './agent-mail-private.ts';
import {address,messageText,now,same,requireMail} from './agent-mail-message.ts';
import {MailTransportError,type MailTransport} from './agent-mail-transport.ts';
import {deviceKey,fingerprint,sealGrant,verifyGrant,sealResult,verifyResult,type DeviceKey} from './agent-mail-signature.ts';
import {miniRunner} from './agent-mail-runner.ts';
import {macMiniDefaults,macMiniIdentity} from './agent-mail-runner-mac.ts';
import {recoverMini,releaseRecoveredMini,type MiniRecoveryRef} from './agent-mail-recovery.ts';
import {runAuthorized} from './agent-mail-execute.ts';
import type {RootCommands} from './root-commands.ts';

type Tool='codex'|'qoder';
type Peer={v:1;market:string;login:string;email:string;key:string};
type Pair={role:'book'|'mini';peer:Peer;sender:string;at:number};
type Options={self?:string;peer?:string|null;contact:string;rev:number;tool:Tool|null;execute:boolean;receive:boolean};
type Reminder={v:1;notice:string;job:string;handoff:string;head:string;target:Tool|'manual';expiresAt:number};
type Out={contact:MailContact;tool:Tool|null;execute:boolean;receive:boolean;job:string;operation:string;
 notice:string;confirmed:number;sender:string;issuer:string;thread?:MailThread;closed?:boolean};
type Local={recovery?:MiniRecoveryRef;identity?:Partial<Record<Tool,string>>;failed?:boolean;scope:string;key?:DeviceKey;pair?:Pair;enabled:Record<Tool,number>;paused:boolean;last:string|null;
 message:string;out:Out[];seen:Record<string,string>;deferred?:Record<string,number>};
const code=(p:Peer)=>Buffer.from(JSON.stringify(p)).toString('base64url');
const title=(id:string)=>'【Aurora 市场提醒】'+id;
const lifetime=7200000;
export function mailDevice(root:string,scope:string,env:NodeJS.ProcessEnv,m:RootCommands['market'],records:MailRecords,
 transport:MailTransport,from:()=>string|null,account:()=>Promise<string>){
 const file=deviceFile<Local>(root,'devices'),initial=file.get();
 const state:Local=initial?.scope===scope?initial:{scope,enabled:{codex:0,qoder:0},last:null,paused:false,message:'',out:[],seen:{}};
 const save=()=>file.set(state);
 let route:MarketConnection|null=null;
 try{route=connectionFrom(env);}catch{/* Market configuration is independent of direct mail. */}
 const ch=route?githubChannel(route):null;
 const identity=route?digest(JSON.stringify(route)):'';
 const running=new AbortController();
 let checking=false,publishing=false;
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
 const tool=(name:unknown):name is Tool=>name==='codex'||name==='qoder';
 function self():string{
  const email=from();
  return email&&state.key&&route?code({v:1,market:identity,key:state.key.publicKey,email,login:route.login}):'';
 }
 function view(){
  const p=active(),{enabled,last}=state;
  return {failed:!!state.failed,self:self(),peer:p?code(p.peer):null,peerLogin:p?.peer.login??null,role:p?.role??null,
   enabled:{codex:!!p&&!!enabled.codex,qoder:!!p&&!!enabled.qoder},paused:state.paused,last,login:route?.login??'',
   email:p?.peer.email??null,notice:state.message||(route?'检查后交换配对码，首次自动接单关闭。':'未配置市场，邮件直发仍可使用。')};
 }
 async function disconnect(){
  state.enabled={codex:0,qoder:0};state.paused=false;state.last=null;delete state.pair;delete state.key;delete state.identity;delete state.recovery;
  for(const item of state.out)if(item.contact.key==='mini')item.closed=true;
  state.message='已解除本机配对，旧授权不再生效。';save();await register?.(false);
 }
 async function configure(x:Record<string,unknown>){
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
    macMiniDefaults(x.tool,()=>{}).verify({job:randomUUID(),authorizationId:randomUUID(),tool:x.tool,confirmedAt:at,expiresAt:at+lifetime});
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
   o.notice===a.authorizationId&&o.tool===a.tool&&o.confirmed===a.confirmedAt&&
   !!state.key&&fingerprint(state.key.publicKey)===a.issuer&&fingerprint(o.issuer)===a.device;
 }
 async function notify(o:Out,retry=false){
  ensure(ch);
  const v=await m.refresh(ch,o.job);
  const row=v.events.find(x=>x.event.operation===o.operation);
  if(!row)return;
  const valid=(latest:typeof v)=>ensure(eligible(o)&&!running.signal.aborted&&Date.now()<o.confirmed+lifetime&&latest.current?.active===row.event.handoff&&
    latest.current.head===row.sha&&!latest.current.worker&&!latest.current.stopping&&['publish','replace'].includes(row.event.kind));
  valid(v);
  ensure(await ch.lookup(o.contact.github)===row.event.target);
  const notice:Reminder={v:1,notice:o.notice,job:o.job,handoff:row.event.handoff,head:row.sha,target:o.tool??'manual',expiresAt:o.confirmed+lifetime};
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
   const grant=opts.execute?sealGrant(state.key!,p!.peer.key,route,opts.tool!,confirmed,notice):undefined;
   const o:Out={sender,contact:person,issuer:mini?p!.peer.key:'',tool:opts.tool,execute:opts.execute,receive:opts.receive,
    job:input.id,operation:input.operationId,confirmed,notice};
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
  const p=active();ensure(eligible(o)&&p&&state.key&&o.execute&&o.receive);
  const v=await m.refresh(ch,o.job),h=o.thread!.handoffId;
  if(!v.current||v.current.active!==h||v.current.stopping||v.current.offer||!v.current.worker)return;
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
  state.seen[ref.authorizationId]=result.status;
  delete state.recovery;save();
  return true;
 }
 async function run(p:Pair){
  ensure(ch&&route&&state.key);
  const key=state.key;
  const rows=await transport.list('inbox',Math.max(p.at-60000,Date.now()-lifetime-60000));
  const candidates=rows.filter(row=>row.subject.startsWith(title(''))&&uuid(row.subject.slice(title('').length)));
  // A bad message may borrow the subject of a real notice. Quarantine only its
  // provider ID. Keep transient errors retryable without starving the rest.
  const pending=new Set(candidates.map(row=>digest(row.id)));
  const deferred=state.deferred??={};
  for(const id of Object.keys(deferred))if(!pending.has(id))delete deferred[id];
  let remaining=50,failed=false;
  for(const row of candidates){
   const notice=row.subject.slice(title('').length);
   const id=digest(row.id);
   if(state.seen[notice]||running.signal.aborted||state.paused||active()!==p)continue;
   if((deferred[id]??0)>Date.now()){
    if(deferred[id]!==Number.MAX_SAFE_INTEGER)failed=true;
    continue;
   }
   if(!remaining--)break;
   try{
   deferred[id]=Number.MAX_SAFE_INTEGER;
   const letter=await transport.read(row.id);
   if(letter.subject!==row.subject||letter.attachments.length||letter.from!==p.peer.email||letter.to.length!==1||letter.to[0]!==p.sender)continue;
   const text=messageText(letter);if(!text||text.length>800)continue;
   let n:Reminder;try{n=JSON.parse(text) as Reminder;}catch{continue;}
   if(!n||Object.keys(n).sort().join(',')!=='expiresAt,handoff,head,job,notice,target,v'||n.v!==1||n.notice!==notice||!uuid(n.job)||
     !uuid(n.handoff)||!tool(n.target)||!state.enabled[n.target]||!Number.isSafeInteger(n.expiresAt)||n.expiresAt<=Date.now()||
     !/^[a-f0-9]{40}$/.test(n.head))continue;
   const events=await ch.read(n.job),latest=events.at(-1);
   if(!latest||latest.sha!==n.head||latest.event.handoff!==n.handoff)continue;
   const view=replayMarket(n.job,route.publisher,route.anchor,events);
   if(view.head!==n.head||view.active!==n.handoff||view.worker||view.target!==route.publisher)continue;
   const data=await ch.download(latest);
   if(!Object.hasOwn(JSON.parse(data),'mailAuthorization'))continue;
   const grant=verifyGrant(data,latest,route,p.peer.key,key.publicKey);
   ensure(grant.expiresAt===n.expiresAt&&grant.authorizationId===notice&&grant.tool===n.target);
   const policy=()=>ensure(active()===p&&state.key===key&&state.enabled[grant.tool]>0&&state.enabled[grant.tool]<=grant.confirmedAt&&
     p.at<=grant.confirmedAt&&!running.signal.aborted&&checkIdentity(grant.tool));
   if(state.paused||state.enabled[grant.tool]>grant.confirmedAt||p.at>grant.confirmedAt)continue;
   policy();
   const dir=join(root,'agent-mail-runner');
   mkdirSync(dir,{recursive:true,mode:0o700});
   const runner=miniRunner(dir,{[grant.tool]:macMiniDefaults(grant.tool,policy)});
   state.recovery={job:grant.job,head:grant.head,authorizationId:notice};
   state.seen[notice]='核实中';state.message='正在核对本次领取与启动。';save();
   try{
    const result=await runAuthorized(ch,join(root,'agent-mail-market'),runner,grant,async()=>policy(),running.signal,
     (raw,claim,start,end)=>sealResult(key,notice,n.handoff,raw,claim,start,end),policy);
    delete state.recovery;
    state.seen[notice]=result.status;state.message=result.status==='delivered'?(result.kind==='stage'?'阶段成果已提交，尚无最终交付。':'已通过市场交付，等待发单人验收。'):result.message;
   }catch{state.seen[notice]='待核';state.message='自动执行未确认，暂停重复启动，请核对原市场记录。';}
   save();return;
   }catch(error){
    if(state.seen[notice])throw error;
    deferred[id]=Date.now()+120000;failed=true;
   }
  }
  ensure(!failed);
 }
 async function tick(){
  if(!ch||checking||publishing||running.signal.aborted)return;
  const p=active(),jobs=state.out.filter(o=>eligible(o)&&(!o.thread&&o.confirmed+lifetime>Date.now()||o.receive&&o.thread));
  const monitor=p?.role==='mini'&&(!state.paused||!!state.recovery)&&(state.enabled.codex||state.enabled.qoder);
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
   state.failed=false;state.last=now();save();
  }catch{state.failed=true;state.message='本次检查未完成，保留原授权与历史，恢复连接后补查。';save();}
  finally{checking=false;}
 }
 function threads(task:string):MailThread[]{
  const candidates=state.out.filter(o=>o.job===task);
  if(!candidates.length)return [];
  const {events,current,intent}=m.view(task);
  return candidates.map(o=>{
   const row=events.find(x=>x.event.operation===o.operation);
   const maySend=eligible(o)&&Date.now()<o.confirmed+lifetime;
   const pending=!row&&(intent?.operation===o.operation||publishing);
   const valid=maySend&&(pending||!!row&&['publish','replace'].includes(row.event.kind)&&current?.active===row.event.handoff&&
    current.head===row.sha&&!current.worker&&!current.stopping);
   const t=o.thread;
   if(!t)return {key:o.notice,contact:o.contact,mode:'notice',handoffId:row?.event.handoff??null,code:o.notice,sync:false,
    lastSync:null,status:!valid?'提醒已失效 · 未提交':pending?'待核发布结果 · 未发送':'提醒待发送',entries:[]};
   const e=t.entries[0];
   if(e?.status==='failed'&&!valid)return {...t,status:'提醒已失效 · 未提交',entries:[{...e,actions:[]}]};
   return t;
  });
 }
 return {view,configure,tick,connect,monitorEnabled,publish,authorizeSeal,disconnect,threads,close:()=>running.abort(),
  reserved:()=>state.pair?[state.pair.peer.email]:[],
  async action(task:string,id:string,action:string){
   const item=state.out.find(o=>o.job===task&&o.notice===id);
   if(!item)return false;
   await reconcile(item,action);return true;
  }};
}
