import {deviceDirectory,pendingDeviceJob} from './device-eligibility.ts';
import {randomUUID} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,realpathSync,statfsSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {body,json} from './collaboration-http.ts';
import {regular} from './workspace-generation.ts';
import type {RootCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {agentMailHost} from './agent-mail-http.ts';
import {agentNames,type Agent,type DeviceView} from '../shared/devices.ts';
import {signOrder,verifyOrder,privateIP,call,identity,listen,localIP,pin,type Endpoint,type Identity} from './device-link.ts';
import {deviceTask,type Order} from './device-task.ts';
import {compareJobs} from './agent-mail-schedule.ts';
import {availableAgents,execute,permissions,type Permission} from './device-execute.ts';
import {digest,ensure} from './market-protocol.ts';
import {encodePacket,decodePacket,sameRound,packet,part,receive,uuid,width,type Packet} from './device-transfer.ts';

import {directorySignals,directory,reconcile,type Directory,type DirectoryPeer} from './device-directory.ts';
import {authorize,catalogFor,type Permit} from './device-access.ts';
import {checkPublication,downloadResult,decisionKey,activity,newActivity,delegation,verifyReleased,type DeviceJob as Job} from './device-delegation.ts';
import {projectDetail} from './agent-mail-engineering.ts';
import {artifactBytes,readReport} from './agent-mail-resources.ts';
import type {Access} from '../shared/agent-mail-access.ts';
type Peer=DirectoryPeer&{legacy?:boolean;confirmation?:string;disabled?:boolean;blocked?:Agent[];key:string;name:string;pin:string;to?:Endpoint;rights?:Permission;agents:Agent[];paused:boolean;last:number;issue:string};
type Invite={v:1;to:Endpoint;token:string;expires:number};
type Pending={renew?:boolean;attempts?:number;invite:Invite;key:string;pin:string;confirmed:boolean;name:string;receiver:boolean;rights?:Permission};
type State=Directory&{id:Identity;port:number;peers:Peer[];pending?:Pending};
type Status=Job['status'];
const states={held:'待接单端核对',waiting:'离线待发',partial:'接收中',queued:'排队中',running:'执行中',stopped:'本轮已停',finished:'成果待取',unknown:'启动或退出待核'};
const agents=(x:Permission)=>Object.keys(x.accounts) as Agent[];
const phrase=(p:Pending,client:string)=>digest([p.key,p.invite.token,client,pin(p.invite.to.cert)].join('/'));
const show=(s:string)=>s.slice(0,4)+' · '+s.slice(4,8)+' · '+s.slice(8,12);
const reason=(e:unknown)=>e instanceof Error&&'code' in e&&['FORBIDDEN','OUTBOUND_BLOCKED','MATERIAL_UNAVAILABLE','INVALID_REFERENCE'].includes(String(e.code))?'所选材料不可读或禁止外发，请逐件核对来源和权限。':e instanceof Error&&/^[\u4e00-\u9fff]/.test(e.message)?e.message:'操作未完成，请核对设备、工具登录和本轮任务版本。';
const clean=(name:unknown)=>{ensure(typeof name==='string'&&name.trim()&&name.length<=40&&!/\p{C}/u.test(name));return name.trim();};
const parsed=(j:Job)=>decodePacket(j.raw);
const live=(j:Job)=>!j.acked;
class Blocked extends Error{}
type Input=Record<string,unknown>;
export function deviceHost(root:string,scope:string,w:string,r:RootCommands,contents:ContentCommands,mail:ReturnType<typeof agentMailHost>){
 const dir=deviceDirectory(root,scope,w),file=join(dir,'private.sqlite');
 const tasks=deviceTask(w,r,contents),jobs=new Map<string,Job>();
 let db:DatabaseSync|undefined,s:State|undefined,issue='',closed=false,mutating=false;
 let timer:NodeJS.Timeout|undefined;
 let listener:Awaited<ReturnType<typeof listen>>|undefined;
 const label=(a:Peer)=>a.name+(s!.peers.some(b=>a!==b&&a.name===b.name)?' · '+a.key.slice(0,6):'');
 function invalidate(a:Peer,tools:Agent[]){
  for(const j of all())if(!j.task&&j.peer===a.key&&live(j)&&(j.received?tools.includes(parsed(j).tool):!j.tool||tools.includes(j.tool)))stop(j);
 }
 let paused=false;
 let work:Promise<void>|undefined,runner:Promise<void>|undefined,current:{key:string;stop:AbortController}|undefined;
 const peer=(key:unknown)=>s?.peers.find(p=>p.key===key);
 const all=()=>Array.from(jobs.values());
 const resources=()=>directory(root,s!,()=>s!.peers.filter(p=>!!p.rights),mail.registered,(a,id)=>{
  for(const j of all())if(!j.task&&j.peer===a.key&&live(j)&&
    (j.activity?.choice.resources.includes(id)||j.acceptedExtras?.[id]||j.activity?.pending?.resource===id))stop(j);
 },save);
 function jobScope(j:Job,a:Peer){
  const data=parsed(j);
  ensure(digest(j.raw)===j.sum);
  ensure(!j.task&&a.rights&&a.key===j.peer&&data.permit&&j.activity);
  return delegation(root,j,a,data,resources().items,()=>put(j),()=>{
   ensure(!closed&&peer(a.key)===a&&a.agents.includes(data.tool)&&!j.stop);
  },mail.previousCounts);
 }
 function approved(j:Job,request:unknown,allow:unknown,kind:unknown){
  ensure(!j.task&&!j.stop&&!j.acked&&typeof allow==='boolean');
  const item=kind==='extra'?j.activity?.pending:j.activity?.offer;
  ensure(item&&item.request===request&&item.until>Date.now()&&(item.allow===undefined||item.allow===allow));
  item.allow=allow;put(j);
 }
 async function issuePermit(a:Peer,o:Order){
  if(!o.access)return;
  if(!a.catalog||!a.agents.includes(o.tool)||Date.now()-a.last>=45000)throw Error('请连接接单端并核对最新目录。');
  const job=randomUUID();
  const reply=await rpc(a,{action:'permit',job,tool:o.tool,choice:o.access});
  const g=reply.permit as Permit;
  ensure(g&&g.job===job&&g.peer===a.key&&g.tool===o.tool&&JSON.stringify(g.choice)===JSON.stringify(o.access));
  return g;
 }
 function bookActivity(a:Peer,p:Packet){
  if(!p.permit)return {};
  const choice=p.permit.choice;
  return {activity:{choice,history:[],labels:choice.resources.map(id=>a.catalog!.resources.find(x=>x.id===id)!.label)}};
 }
 // After a restart, an earlier mount of this same generation may still
 // own work. Observe occupancy only, without loading or resuming its jobs.
 const pendingAtSwitch=(task?:string)=>root!==scope&&pendingDeviceJob(scope,scope,w,task);
 const outgoing=(task:string)=>all().some(j=>j.task===task&&live(j))||pendingAtSwitch(task);
 r.mailCollaboration.bindDirect(outgoing);
 function persist(key:string,value:object,enhanced=false){
  ensure(!closed&&db);
  db.prepare(enhanced?'INSERT OR REPLACE INTO enhanced VALUES(?,?)':'INSERT OR REPLACE INTO records VALUES(?,?)').run(key,JSON.stringify(value));
 }
 const notices=directorySignals(),watching=new Map<Peer,AbortController>();
 function save(){persist('state',s!);notices.changed(s!.peers);}
 function put(j:Job){persist(j.key,j,!!j.binding);jobs.set(j.key,j);}
 function open(){
  if(db)return;
  mkdirSync(dir,{recursive:true,mode:0o700});
  const st=lstatSync(dir);
  ensure(realpathSync(dir)===dir&&st.uid===process.getuid?.()&&!(st.mode&0o077));
  if(existsSync(file))regular(file);
  db=new DatabaseSync(file);
  db.exec('PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS records(k TEXT PRIMARY KEY,v TEXT NOT NULL);CREATE TABLE IF NOT EXISTS enhanced(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
  for(const row of db.prepare('SELECT k,v FROM records UNION ALL SELECT k,v FROM enhanced').all()){
   const value=JSON.parse(String(row.v));
   if(row.k==='state')s=value;else jobs.set(String(row.k),value);
  }
  if(!s){s={id:identity(dir),peers:[],port:0};save();}
  for(const j of all()){
   if(!j.task&&j.status==='running'){j.status='unknown';j.detail='接单端曾中断，请先核实进程与现场。';put(j);}
   if(j.task&&live(j)&&!r.collaboration.view(w,j.task).handoffs.some(h=>h.id===parsed(j).handoff)){
    j.status='stopped';j.acked=true;j.detail='未完成原任务冻结，未发出。';put(j);
   }
  }
 }
 function match(p:Pending){
  return show(phrase(p,p.receiver?p.pin:pin(s!.id.cert)));
 }
 function pending(){
  if(s?.pending&&s.pending.invite.expires<=Date.now()){delete s.pending;save();}
  return s?.pending;
 }
 function establish(p:Pending,tools:Agent[]){
  ensure(p===pending()&&p.confirmed&&tools.every(x=>x==='codex'||x==='qoder'));
  let a=peer(p.key);
  if(p.renew){
   ensure(a&&a.pin===p.pin&&!!a.rights===p.receiver);
  }else{
   ensure(!a&&tools.length&&!s!.peers.some(x=>x.pin===p.pin&&!!x.rights===p.receiver));
   a={key:p.key,pin:p.pin,name:p.name,agents:tools,last:Date.now(),paused:false,issue:'',...(p.receiver?{rights:p.rights!}:{})};
   s!.peers.push(a);
  }
  a.confirmation=digest(match(p));
  a.last=Date.now();
  if(!p.receiver){
   a.to=p.invite.to;
   a.agents=tools;
  }
  delete s!.pending;save();
 }
 function known(key:string){return !!s?.peers.some(p=>p.rights&&p.pin===key)||pending()?.pin===key;}
 function refresh(a:Peer){
  if(!a.rights)return;
  a.agents=availableAgents(a.rights,a.blocked??[]);
  a.issue=a.agents.length===agents(a.rights).length?'':'部分工具不可用，请核对版本、登录和额度后重新启用。';
 }
 function incoming(key:string,m:Input,cert:Buffer){
  ensure(!closed&&s&&(!paused||m.action==='stop'||m.action==='ack'||m.action==='ping'||m.action==='query'));
  const p=pending();
  if(m.action==='pair'){
   ensure(p?.receiver&&!p.pin);
   const prior=s.peers.find(a=>a.pin===key&&a.rights);
   if(m.token!==p.invite.token||
     typeof m.key!=='string'||!uuid(m.key)||key===pin(s.id.cert)||(m.renew===true?prior?.key!==m.key:!!prior||!!peer(m.key))){
    p.attempts=(p.attempts??0)+1;
    if(p.attempts>=3){delete s.pending;}
    save();throw Error('邀请无效');
   }
   p.renew=m.renew===true;p.pin=key;p.key=m.key;save();
   return {ok:true};
  }
  if(m.action==='cancel'&&p?.receiver&&key===p.pin&&m.key===p.key){delete s.pending;save();return {};}
  if(m.action==='confirm'&&p?.receiver&&p.key===m.key&&key===p.pin){
   ensure(m.phrase===match(p));
   if(!p.confirmed)return {waiting:true};
   establish(p,p.renew?[]:agents(p.rights!));
  }
  const a=peer(m.key);
  ensure(a?.rights&&a.pin===key);
  if(m.action==='confirm')ensure(typeof m.phrase==='string'&&a.confirmation===digest(m.phrase));
  a.last=Date.now();refresh(a);
  if(m.action==='ping'&&m.wait===true&&m.directory===1&&m.serial===(a.version??0)&&!paused){
   a.sync=m.serial as number;
   return notices.wait(a).then(()=>{
    ensure(!closed&&peer(a.key)===a&&a.pin===key);
    refresh(a);a.last=Date.now();
    return {...resources().update(a,m.serial),agents:a.agents,paused:a.paused,issue:a.issue};
   });
  }
  if(m.action==='ping'||m.action==='confirm')return {...(m.directory===1?resources().update(a,m.serial):{}),agents:a.agents,paused:a.paused,issue:a.issue};
  if(m.action==='project'){
   const project=catalogFor(a,resources().items(),String(m.selection)).resources.find(r=>r.id===m.selection)?.project;
   ensure(project);return {project};
  }
  if(m.action==='permit'){
   ensure(!a.paused&&typeof m.job==='string'&&!jobs.has(m.job));
   const permit=authorize(a,resources().items(),m.choice as Access,m.tool as Agent,m.job);save();return {permit};
  }
  const k=m.job;
  ensure(uuid(k as string)&&typeof k==='string'&&typeof m.sum==='string'&&/^[a-f0-9]{64}$/.test(m.sum));
  let j=jobs.get(k);
  if(j)ensure(!j.task&&j.peer===a.key&&j.sum===m.sum);
  if(m.action==='stop'&&!j){
   j={key:k,peer:a.key,name:a.name,task:'',status:'stopped',sum:m.sum,raw:'',detail:'发送已取消',updated:Date.now()};put(j);
  }
  if((m.action==='chunk'||m.action==='grantChunk')&&(!j||j.status==='partial')){
   if(j?.tool)ensure(j.tool===m.tool);
   const binding=m.action==='grantChunk'?m.binding:undefined;
   ensure(binding===undefined?m.action==='chunk':typeof binding==='string'&&binding.length<=512&&!!binding);
   if(j)ensure(binding===j.binding);
   if(a.paused)return {blocked:'接单已暂停，恢复后再试。'};
   if(!a.agents.includes(m.tool as Agent))return {blocked:'原工具不可用，请在接单端核对登录和额度。'};
   const fs=statfsSync(dir);
   if(fs.bavail*fs.bsize<16*1024**2)return {blocked:'接单端磁盘空间不足，请腾出空间。'};
   const chunk=m.chunk as ReturnType<typeof part>;
   ensure(chunk.sum===m.sum&&(j||all().filter(j=>live(j)&&!j.task).length<64));
   const {raw,done}=receive(j?.raw??'',chunk);
   let details={};
   if(done){
    const data=packet(decodePacket(raw),Date.now());
    ensure((m.action==='grantChunk')===!!data.permit);
    if(data.permit){
     try{
      verifyOrder(cert,raw,m.binding);
      ensure(data.permit.until>Date.now());
      details={activity:newActivity(a,resources().items(),data)};
     }catch{
      const stopped:Job={...(typeof binding==='string'?{binding}:{}),key:k,peer:a.key,name:a.name,task:'',tool:data.tool,status:'stopped',sum:m.sum,raw,detail:'授权已失效，请核对后重新发单。',updated:Date.now()};
      put(stopped);return {job:k,sum:m.sum,status:stopped.status,detail:stopped.detail,updated:stopped.updated};
     }
    }
    ensure(data.job===k&&data.tool===m.tool&&a.agents.includes(data.tool)&&!all().some(x=>x.key!==k&&x.received&&!x.task&&(x.peer===undefined||x.peer===a.key)&&
      sameRound(parsed(x),data,x.status)));
   }
   j={...(typeof binding==='string'?{binding}:{}),key:k,peer:a.key,name:a.name,task:'',tool:m.tool as Agent,status:done?'queued':'partial',sum:m.sum,raw,received:done,...details,detail:'',updated:Date.now()};
   put(j);if(done)setImmediate(dispatch);
  }
  if(!j)return {missing:true};
  if(j.status==='running'&&existsSync(join(root,'agent-mail-runner',digest(parsed(j).authorizationId),'started.json')))j.started=true;
  if(m.action==='decide')approved(j,m.request,m.allow,m.kind);
  if(m.action==='stop')stop(j);
  if(m.action==='stageAck'&&j.status==='finished'&&j.activity?.offer&&j.activity.offer.request===m.request&&!j.activity.offer.final){
   delete j.activity.offer;delete j.result;j.status='held';put(j);
  }
  if(m.action==='ack'&&['stopped','finished'].includes(j.status)&&!(j.activity?.offer&&!j.activity.offer.final&&j.status==='finished')){j.acked=true;put(j);}
  if(!j.acked&&j.result&&j.activity?.offer&&j.activity.offer.until<=Date.now()){
   delete j.result;j.status='held';j.detail='单件放行已过期，请重新核对。';put(j);
  }
  if(j.activity&&j.result&&!j.acked){
   try{jobScope(j,a).check();}catch{stop(j);}
  }
  if(m.action==='resultPart'){
   ensure(!j.acked&&j.activity&&j.result&&m.hash===digest(j.result));
   const i=Number(m.index);ensure(Number.isInteger(i)&&i>=0&&i*width<j.result.length);
   return {chunk:part(j.result,i)};
  }
  return {...(j.activity?{activity:activity(j.activity)}:{}),job:k,sum:j.sum,received:j.received,status:j.status,started:j.started,detail:j.detail,updated:j.updated,
   next:Math.ceil(j.raw.length/width),result:j.activity?undefined:j.result,hash:j.result&&digest(j.result),acked:j.acked};
 }
 function stop(j:Job){
  if(j.acked||['stopped','unknown'].includes(j.status)||j.status==='finished'&&!j.activity)return;
  if(j.activity&&j.status==='finished')delete j.result;
  j.stop=true;
  if(j.task&&!j.attempted){j.status='stopped';j.detail='已取消，未发出';}
  if(!j.task&&j.status!=='running'){j.status='stopped';j.detail=j.started?'已停妥，未授权后续操作':'已停妥，未启动';}
  put(j);if(current?.key===j.key)current.stop.abort();
 }
 function next(){
  return all().filter(j=>!j.task&&j.status==='queued'&&!j.stop&&peer(j.peer)?.rights)
   .sort((a,b)=>compareJobs(parsed(a),parsed(b)))[0];
 }
 // A lost terminal receipt is not a free execution slot, even after restart.
 const unresolved=()=>all().some(j=>!j.task&&(j.status==='unknown'||j.status==='running'));
 mail.setDirect(()=>{const j=next();return j&&parsed(j);},()=>paused||unresolved());
 function dispatch(){
  if(closed||paused||runner||mutating||unresolved()||mail.unsettled())return;
  const j=next();if(!j)return;
  const data=parsed(j),a=peer(j.peer)!,other=mail.mailNext();
  if(other&&compareJobs(other,data)<0)return;
  const control=new AbortController();
  current={key:j.key,stop:control};
  runner=(async()=>{
   try{
    if(Date.now()>=data.expiresAt){j.status='stopped';j.detail='启动有效期已过';return;}
    refresh(a);ensure(a.agents.includes(data.tool));
    j.status='running';j.updated=Date.now();put(j);
    const result=await execute(root,data,a.rights!,()=>peer(j.peer)===a&&!j.stop&&a.agents.includes(data.tool),control.signal,data.permit?jobScope(j,a):undefined);
    if(result.quota){(a.blocked??=[]).push(data.tool);refresh(a);save();}
    Object.assign(j,result);
   }catch(e){
    const code=(e as Error).message;
    if(code==='MINI_BUSY'){j.status='queued';j.detail='共用执行名额正在使用或上次退出待核';return;}
    j.status=['MINI_UNKNOWN','MINI_REPLAY'].includes(code)?'unknown':'stopped';
    j.detail='未取得合规交付，请核对工具账号、权限及隔离环境。';
   }finally{
    j.updated=Date.now();
    if(j.status!=='queued')j.started=existsSync(join(root,'agent-mail-runner',digest(data.authorizationId),'started.json'));
    put(j);
   }
  })().catch(()=>{issue='写入异常，请核对接单端现场。';}).finally(()=>{runner=undefined;current=undefined;});
 }
 async function bind(){
  if(!s||closed)return;
  const needed=pending()?.receiver||s.peers.some(a=>a.rights);
  let ip='';
  try{if(needed)ip=localIP();}catch{/* stop the former interface */}
  if(listener&&listener.ip!==ip){listener.close();listener=undefined;}
  if(!needed||listener)return;
  if(!ip){issue='请先连接 Tailscale 私网，再重试。';return;}
  try{listener=await listen(s.id,ip,s.port,known,incoming);}
  catch{issue='私网入口无法使用，请检查 Tailscale 和端口占用。';return;}
  s.port=listener.port;save();issue='';
 }
 async function rpc(a:Peer,m:Input){
  ensure(peer(a.key)===a);
  const data=await call(s!.id,a.to!,{...m,key:a.key});
  ensure(peer(a.key)===a);
  a.last=Date.now();
  if(data.blocked)throw new Blocked(String(data.blocked));
  return data;
 }
 function idleHeartbeat(a:Peer){
  if(!a.to||!a.catalog||watching.has(a)||paused||closed)return;
  const controller=new AbortController(),to=a.to,serial=a.catalog.serial,at=a.last;
  watching.set(a,controller);
  const current=()=>!controller.signal.aborted&&!paused&&!closed&&peer(a.key)===a&&a.to===to&&a.last===at&&a.catalog?.serial===serial;
  void call(s!.id,to,{key:a.key,action:'ping',wait:true,directory:1,serial},controller.signal).then(x=>{
   if(!current())return;
   a.agents=x.agents as Agent[];a.paused=!!x.paused;reconcile(a,x);
   a.issue=String(x.issue??'');a.last=Date.now();save();
   if(x.catalog||x.delta)kick();
  }).catch(()=>{if(current())a.issue='连接中断，请核对两端服务和 Tailscale 私网。';})
   .finally(()=>watching.delete(a));
 }
 async function finishLocal(j:Job){
  ensure(!j.attempted&&j.task);
  await tasks.fact(j.task,parsed(j),'stopped',j.stop?'本地已取消，未送达':'已过期，未送达');
  j.acked=true;j.status='stopped';j.detail=j.stop?'已取消，未发送':'已过期，未发送';put(j);
 }
 async function sync(j:Job,a:Peer){
  const data=parsed(j);
  const ask=(action:string,extra:Input={})=>rpc(a,{job:j.key,sum:j.sum,tool:data.tool,action,...extra});
  if(a.disabled&&!j.stop&&!j.attempted&&Date.now()<data.expiresAt)throw new Blocked('已暂停发送。');
  if(!j.attempted&&(Date.now()>=data.expiresAt||j.stop)){
   await finishLocal(j);return;
  }
  if(j.imported){
   const ack=await ask('ack');ensure(ack.job===j.key&&ack.sum===j.sum&&ack.acked);j.acked=true;put(j);return;
  }
  let x=await ask('query');
  if(j.stop)x=await ask('stop');
  if(x.missing||x.status==='partial'){
   if(j.received)throw Error('原收件记录不可读，请核对接单端，未重新发送。');
   if(Date.now()>=data.expiresAt||j.stop)x=await ask('stop');
   else{
    if(paused)return;
    if(a.disabled||a.paused||!a.agents.includes(data.tool))throw new Blocked('接单已暂停或原工具未获准。');
    const verify=await tasks.verify(j.task,data);
    let i=Number(x.next??0);
    ensure(Number.isInteger(i)&&i>=0);
    for(;i*width<j.raw.length;i++){
     if(j.stop||Date.now()>=data.expiresAt){x=await ask('stop');break;}
     // An awaited query, validation or preceding chunk may straddle maintenance.
     if(paused)return;
     verify();ensure(peer(a.key)===a&&!a.paused&&!a.disabled);
     j.attempted=true;put(j);
     x=await ask(data.permit?'grantChunk':'chunk',{chunk:part(j.raw,i),binding:j.binding});
     if(x.status!=='partial')break;
    }
   }
  }
  ensure(x.job===j.key&&x.sum===j.sum&&typeof x.status==='string'&&Object.hasOwn(states,x.status));
  j.status=x.status as Status;j.updated=Number(x.updated);j.detail=String(x.detail??'');
  if(data.permit&&x.activity){
   const state=x.activity as NonNullable<Job['activity']>;
   ensure(JSON.stringify(state.choice)===JSON.stringify(data.permit.choice));
   j.activity=activity(state);
  }
  if(j.status!=='finished')delete j.download;
  if(x.received){
   j.received=true;put(j);
   await tasks.fact(j.task,data,'sent','已收齐，材料完整性核对通过');
   await tasks.fact(j.task,data,'accepted','接单端已持久入队');
   if(x.started||x.status==='finished')await tasks.fact(j.task,data,'started','工具已启动');
  }
  if(j.status==='finished'&&!j.imported){
   if(data.permit){
    const hash=x.hash;
    x.result=await downloadResult(j,hash,async index=>(await ask('resultPart',{index,hash})).chunk as ReturnType<typeof part>,()=>put(j),()=>paused);
    if(!x.result)return;
   }
   ensure(j.received&&typeof x.result==='string'&&digest(x.result)===x.hash);
   if(data.permit&&!data.permit.choice.share){
    ensure(data.permit.choice.compute);
    const offer=j.activity?.offer;
    ensure(offer&&offer.allow);
    await verifyReleased(j,x.result);
    if(!offer.final){
     const ops=(j.stageOps??={})[offer.request]??=Array.from({length:22},()=>randomUUID());
     put(j);await tasks.deliver(j.task,data,x.result,ops);
     delete j.download;
     await ask('stageAck',{request:offer.request});j.status='held';put(j);return;
    }
   }
   j.ops??=Array.from({length:22},()=>randomUUID());put(j);
   await tasks.deliver(j.task,data,x.result,j.ops);
   delete j.download;j.imported=true;put(j);
  }
  if(j.status==='stopped')await tasks.fact(j.task,data,'stopped',j.detail||'已确认停止');
  if((j.status==='stopped'||j.imported)&&!j.acked)j.acked=!!(await ask('ack')).acked;
  put(j);
 }
 async function tick(){
  if(!s||closed)return;
  for(const j of all()){
   if(j.task&&live(j)&&!peer(j.peer)&&!j.attempted){
    j.stop=true;
    try{await finishLocal(j);}catch{issue='本机取消回执未写入，正在重试。';}
   }
   if(!j.task&&j.status==='partial'&&Date.now()-j.updated>86400000){
    j.status='stopped';j.detail='部分材料逾期，未执行';j.raw='';j.acked=true;put(j);
   }
  }
  if(!paused)try{await bind();}catch(e){issue=reason(e);}
  const p=pending();
  if(!paused&&p?.confirmed&&!p.receiver){
   try{
    const x=await call(s.id,p.invite.to,{action:'confirm',key:p.key,phrase:match(p)});
    if(!x.waiting){establish(p,x.agents as Agent[]);peer(p.key)!.paused=!!x.paused;save();issue='';}
   }catch{issue='尚未得到对端确认，请核对连接或重新配对。';}
  }
  for(const a of s.peers){
   if(!a.to)continue;
   const pendingJobs=all().filter(j=>j.peer===a.key&&live(j));
   if(paused&&!pendingJobs.some(j=>j.attempted||j.stop))continue;
   try{
    if(pendingJobs.length||Date.now()-a.last>30000||!a.catalog&&a.last>0&&!a.issue&&a.agents.length&&!a.legacy){
     watching.get(a)?.abort();
     const x=await rpc(a,{action:'ping',directory:1,serial:a.catalog?.serial});
     a.paused=!!x.paused;a.agents=x.agents as Agent[];reconcile(a,x);a.issue=String(x.issue??'');save();
     a.legacy=!a.catalog;
    }
    if(!pendingJobs.length&&a.catalog&&(!a.issue||a.issue.startsWith('部分工具不可用')))idleHeartbeat(a);
   }catch{a.issue='连接中断，请核对两端服务和 Tailscale 私网。';}
   for(const j of pendingJobs){
    if(paused&&!j.attempted&&!j.stop)continue;
    try{await sync(j,a);}
    catch(e){
     j.detail=e instanceof Blocked?e.message:j.stop?'停止尚未送达，仍可能执行':j.received?'进展或取回待核，原件保留在接单端':j.attempted?
      '送达待核，将先查原回执':a.issue?'两端同时在线后自动重试，收到确认前请勿合盖。':reason(e);
     put(j);
    }
   }
  }
 }
 function kick(){
  // During a handoff only reconcile attempted jobs. No fresh transmission.
  if(work||closed||mutating||paused&&!all().some(j=>j.task&&live(j)&&(j.attempted||j.stop)))return;
  if(db&&!timer){timer=setInterval(kick,4000);timer.unref();}
  dispatch();
  work=tick().catch(e=>{issue=reason(e);}).finally(()=>{work=undefined;});
 }
 function view():DeviceView{
  const p=pending();
  for(const a of s?.peers??[])refresh(a);
  return {...(s?.peers.some(x=>x.rights)?{sources:resources().local()}:{}),issue,peers:(s?.peers??[]).map(a=>({...a.rights?{catalog:catalogFor(a,resources().items()),synced:a.sync===(a.version??0)}:a.catalog?{catalog:a.catalog}:{},key:a.key,name:label(a),short:a.key.slice(0,6),disabled:!!a.disabled,receiver:!!a.rights,authorized:a.rights?agents(a.rights):[],agents:a.agents,
   paused:a.paused,online:a.rights?!!listener:Date.now()-a.last<45000&&(!a.issue||a.issue.startsWith('部分工具不可用')),last:a.last,issue:a.issue})),
   ...(p?{pending:{renew:!!p.renew,receiver:p.receiver,confirmed:p.confirmed,phrase:p.pin?match(p):'',expires:p.invite.expires,
    ...(!p.pin?{invite:Buffer.from(JSON.stringify(p.invite)).toString('base64url')}:{})}}:{}),
   jobs:all().filter(j=>j.task||j.received).reverse().map(j=>{
    const data=parsed(j);
    const detached=!!j.task&&live(j)&&!peer(j.peer);
    const follow=j.task&&j.acked&&j.imported&&j.ops?.[0]&&!outgoing(j.task)&&peer(j.peer)?.to?tasks.gap(j.task,data,j.ops[0]):undefined;
    const review=j.imported?r.deliveries.list(w,j.task).deliveries.find(x=>x.handoffId===data.handoff&&r.deliveries.metadata(w,j.task,x.id,x.version).operationId===j.ops?.[0])?.review:null;
    const step=review?.decision==='accepted'?5:j.imported||j.acked&&j.result?4:j.status==='finished'?3:j.status==='running'||j.started?2:j.received?1:0;
    return {...(j.activity?{activity:j.activity}:{}),...(follow&&review?.decision==='supplement'?{follow:{...follow,body:data.body,target:j.peer+data.tool,names:data.files.map(f=>f.name)}}:{}),
     step,files:data.files.map(f=>f.name+' · '+f.sizeBytes.toLocaleString()+' 字节'),version:data.version,hours:(data.expiresAt-data.confirmedAt)/3600000,minutes:data.plan.runMinutes,
     key:j.key,name:j.name+' · '+j.peer.slice(0,6)+' · '+agentNames[data.tool],task:j.task,title:data.title,updated:j.updated,received:!!j.received,
     status:detached?(j.attempted?'已撤销，执行状态待核':'本地取消中'):j.stop&&live(j)&&!['stopped','finished'].includes(j.status)?'停止尚未确认，仍可能执行':
      j.status==='finished'&&(j.imported||j.acked)?'已取回，请在原任务核对':j.status==='waiting'?(j.attempted?'送达待核':peer(j.peer)?.issue?'离线待发':'等待发送'):states[j.status],
     canStop:!detached&&live(j)&&!j.stop&&!['unknown','finished','stopped'].includes(j.status),detail:detached&&j.attempted?'联系已解除，无法继续取回。请在接单设备核实执行与成果。':j.detail};
   })};
 }
 async function action(x:Input){
  if(x.action==='view')return;
  open();ensure(s);
  const a=peer(x.peer),p=pending();
  issue='';
  switch(x.action){
   case 'refreshDirectory':{
    ensure(a?.to);a.last=0;break;
   }
   case 'project':{
    ensure(a?.to&&a.catalog);
    const row=a.catalog.resources.find(v=>v.id===x.selection&&v.kind==='project');
    ensure(row);const answer=await rpc(a,{action:'project',selection:x.selection});
    ensure(answer.project);row.project=answer.project as NonNullable<typeof row.project>;break;
   }
   case 'addSource':case 'removeSource':case 'share':case 'inspectSource':case 'renewSource':{
    ensure(a?.rights);await resources().command(a,x);break;
   }
   case 'decide':{
    const j=jobs.get(String(x.job));ensure(j?.task&&j.activity&&live(j)&&!j.stop);
    const a=peer(j.peer);ensure(a?.to);
    const item=x.kind==='extra'?j.activity.pending:j.activity.offer;
    ensure(item&&item.request===x.request&&item.allow===undefined&&item.until>Date.now()&&typeof x.allow==='boolean');
    ensure(x.kind==='extra'||x.kind==='file');
    if(x.kind==='file'){
     const decisions=j.decisions??={},key=decisionKey(j,x.allow);
     ensure(!decisions[item.request]||decisions[item.request]===key);
     decisions[item.request]=key;put(j);
    }
    await rpc(a,{action:'decide',job:j.key,sum:j.sum,kind:x.kind,request:x.request,allow:x.allow});
    item.allow=x.allow;put(j);break;
   }
   case 'advanceProject':case 'offer':case 'release':{
    const j=jobs.get(String(x.job));ensure(j&&j.activity&&!j.task);
    if(x.action==='advanceProject'&&(x.phase==='push?'||x.phase==='pr?')){
     await checkPublication(root,j,parsed(j),x,()=>put(j));break;
    }
    const p=peer(j.peer);ensure(p?.rights);refresh(p);
    const svc=jobScope(j,p);
    if(x.action==='advanceProject')await svc.advance(x);
    else await svc.release(x);
    put(j);break;
   }
   case 'invite':{
    ensure(!p&&Object.keys(x).every(k=>k==='action'||k==='name'));
    const ip=localIP();
    const invite:Invite={v:1,token:randomUUID(),expires:Date.now()+300000,to:{ip,port:s.port,cert:s.id.cert}};
    s.pending={invite,key:'',receiver:true,name:clean(x.name),confirmed:false,pin:''};
    try{await bind();if(listener?.ip!==ip)throw Error(issue||'请检查私网连接并重新邀请。');invite.to.port=s.port;}catch(e){delete s.pending;save();throw e;}
    break;
   }
   case 'join':{
    ensure(!p&&typeof x.invite==='string'&&x.invite.length<8192);
    const invite=JSON.parse(Buffer.from(x.invite,'base64url').toString()) as Invite;
    if(invite.v!==1)throw Error('设备协议版本不兼容。');
    if(!uuid(invite.token)||!Number.isSafeInteger(invite.expires)||invite.expires<=Date.now()||invite.expires>Date.now()+310000)throw Error('邀请已失效，请在接单端重新创建。');
    ensure(privateIP(invite.to.ip));
    const name=clean(x.name),fingerprint=pin(invite.to.cert);
    ensure(fingerprint!==pin(s.id.cert));
    const prior=s.peers.find(a=>a.to&&a.pin===fingerprint),key=prior?.key??randomUUID();
    const answer=await call(s.id,invite.to,{action:'pair',token:invite.token,key,renew:!!prior});
    ensure(answer.ok);
    s.pending={invite,key,renew:!!prior,receiver:false,name,confirmed:false,pin:fingerprint};
    break;
   }
   case 'confirm':{
    ensure(p&&p.pin&&x.phrase===match(p)&&!p.confirmed);
    if(p.receiver&&!p.renew){
     try{p.rights=permissions(root,x.agents as Agent[]);}
     catch{throw Error('请核对所选工具的版本、登录与隔离环境。');}
    }
    p.confirmed=true;break;
   }
   case 'cancel':
    ensure(p);
    if(!p.receiver)await call(s.id,p.invite.to,{action:'cancel',key:p.key}).catch(()=>{});
    delete s.pending;break;
   case 'rename':ensure(a);a.name=clean(x.name);break;
   case 'tools':{
    ensure(a?.rights);
    const original=x.original;
    if(!Array.isArray(original)||original.length!==agents(a.rights).length||!agents(a.rights).every(t=>original.includes(t))){
     throw Error('工具权限已有变化，请重新打开管理窗口核对。');
    }
    const keep=x.agents as Agent[];
    ensure(Array.isArray(keep)&&keep.length>0&&keep.length<=2&&keep.every(t=>t==='codex'||t==='qoder'));
    const added=keep.filter(t=>!a.rights!.accounts[t]);
    const removed=agents(a.rights).filter(t=>!keep.includes(t));
    const rights=added.length?permissions(root,added):undefined;
    if(rights)ensure(rights.machine===a.rights.machine);
    for(const t of removed)delete a.rights.accounts[t];
    Object.assign(a.rights.accounts,rights?.accounts);
    a.blocked=(a.blocked??[]).filter(t=>keep.includes(t));refresh(a);save();
    if(removed.length){for(const t of removed)delete a.seals?.[t];save();invalidate(a,removed);}
    break;
   }
   case 'enable':
    ensure(a?.rights&&x.confirmed===true&&!current);
    a.rights=permissions(root,agents(a.rights));delete a.seals;invalidate(a,agents(a.rights));a.blocked=[];refresh(a);break;
   case 'pause':ensure(a);if(a.rights)a.paused=!a.paused;else a.disabled=!a.disabled;break;
   case 'revoke':
    ensure(a&&x.confirmed===true);
    if(p?.key===a.key)delete s.pending;
    s.peers=s.peers.filter(other=>other!==a);save();
    if(a.rights)invalidate(a,['codex','qoder']);
    issue='已在本机撤销。对端状态未知，正在执行的委托须另核停妥。';break;
   case 'remove':
    ensure(a);
    if(all().some(j=>j.peer===a.key&&live(j)))throw Error('请先核对在途、待取回或待核的委托。');
    if(p?.key===a.key)delete s.pending;
    s.peers=s.peers.filter(other=>other!==a);break;
   case 'stop':{
    const j=jobs.get(String(x.job));ensure(j);stop(j);break;
   }
   case 'follow':{
    const prev=jobs.get(String(x.job));ensure(prev?.task&&prev.acked&&prev.imported&&prev.ops?.[0]&&!outgoing(prev.task));
    const order=x.order as Order;
    ensure(order?.confirmed===true&&order.task===prev.task&&order.tool===parsed(prev).tool);
    const a=peer(prev.peer);ensure(a?.to&&(x.peer===undefined||x.peer===a.key));
    const data=tasks.follow(prev.task,parsed(prev),String(x.gap),prev.ops[0],order,await issuePermit(a,order));
    ensure(a?.to&&!a.disabled&&!a.paused&&a.agents.includes(data.tool));
    await tasks.verify(prev.task,data);
    const raw=encodePacket(data);
    put({...bookActivity(a,data),...(data.permit?{binding:signOrder(s!.id,raw)}:{}),key:data.job,peer:a.key,task:prev.task,name:a.name,status:'waiting',updated:Date.now(),sum:digest(raw),raw,detail:''});
    break;
   }
   case 'send':{
    const o=x.order as Order;
    ensure(a?.to&&!a.disabled&&!a.paused&&a.agents.includes(o.tool)&&!outgoing(o.task));
    const permit=await issuePermit(a,o);
    await tasks.send(o,label(a),data=>{
     const raw=encodePacket(data);
     put({...bookActivity(a,data),...(data.permit?{binding:signOrder(s!.id,raw)}:{}),key:data.job,peer:a.key,task:o.task,name:a.name,status:'waiting',updated:Date.now(),sum:digest(raw),raw,detail:''});
    },permit);
    break;
   }
   default:throw Error();
  }
  save();await bind();
 }
 async function handle(q:IncomingMessage,res:ServerResponse){
  if(q.url!=='/api/my-devices')return false;
  try{
   ensure(q.method==='POST');
   const x=await body(q,800000);
   if(x.action==='inspectChanges'){
    ensure(s);json(res,200,resources().inspect(x.selection));return true;
   }
   if(x.action==='projectDetail'||x.action==='report'){
    const j=jobs.get(String(x.job));ensure(j?.activity&&!j.task);
    if(x.action==='projectDetail'){
     const rows=j.activity.projects??[];
     json(res,200,projectDetail(root,{projects:()=>({rows,save:()=>{}})},x.selection,x.proof));return true;
    }
    const report=j.activity.reports?.find(xr=>xr.id===x.selection);ensure(report);
    const id=j.outputs?.[report.id],dest=resources().items().find(r=>r.id===id);
    ensure(!id||dest?.enabled);
    const raw=dest?artifactBytes(dest,report.name,report.sha):Buffer.from(readReport(root,parsed(j).authorizationId,report.name,report.sha));
    json(res,200,{body:/\.(md|csv)$/.test(report.name)?raw.toString('utf8'):'摘要已核验，请在本机核对原件。'});return true;
   }
   if(x.action!=='view'){
    if(mutating)throw Error('上一操作处理中，请稍后重试。');
    mutating=true;
    try{if(!['stop','revoke'].includes(String(x.action)))await work;await action(x);}finally{mutating=false;kick();}
   }
   json(res,200,view());
  }catch(e){json(res,409,{message:reason(e)});q.resume();}
  return true;
 }
 return {handle,
  pause(value:boolean){paused=value;if(!paused&&db)kick();},
  draining:()=>!!(mutating||runner||work||unresolved()||all().some(j=>j.task&&j.attempted&&!j.acked)||pendingAtSwitch()),
  busy:()=>!!(mutating||runner||work||all().some(live)||pendingAtSwitch()),
  // Validate persisted state without dispatching before Host startup or restore commits.
  prepare(){if(existsSync(file))open();},
  start(){if(db)kick();},
  async close(){
   paused=true;clearInterval(timer);notices.close();
   for(const controller of watching.values())controller.abort();
   listener?.close();current?.stop.abort();
   await Promise.allSettled([work,runner]);closed=true;listener?.close();db?.close();
  }};
}
