import {mailPump,shareQueries} from './mail-pump.ts';
import {receiverOwner} from './mailbox-owner.ts';
import {nativeMail} from './mail-native.ts';
import {createHmac,randomUUID} from 'node:crypto';
import {deviceFile} from '../../../src/server/agent-mail-private.ts';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {legacyMarketStore} from '../legacy-market-store.ts';
import type {ContentCommands} from '../../../src/shared/content-contracts.ts';
import {sameMailRecipient,type MailCommand,type MailDraft,type MailView,type MailPreview} from '../../../src/shared/agent-mail.ts';
import type {Entry,MailRecords,Thread} from '../../../src/server/agent-mail-store.ts';
import {body,json,RequestError} from '../../../src/server/collaboration-http.ts';
import {createMailTransport,MailTransportError,type MailTransport} from './agent-mail-transport.ts';
import {hash,requireMail,same,MailError,invitation,now,bundle,messageText,temporaryRecipient} from '../../../src/server/agent-mail-message.ts';
import {mailInbox} from './agent-mail-inbox.ts';
import {uuid} from '../../../src/server/market-protocol.ts';
import {mailDevice} from './agent-mail-device.ts';

type Bound={scope:string;email:string|null;workspace:string};
export function agentMailHost(r:ReturnType<ReturnType<typeof legacyMarketStore>['forActor']>,contents:ContentCommands,records:MailRecords,w:string,actor:string,root:string,dir:string,env:NodeJS.ProcessEnv,injected?:MailTransport){
 const key=randomUUID(),scope=hash(JSON.stringify([w,actor,dir]));
 const binding=deviceFile<Bound>(root,'sender');
 const bound=binding.get(),workspace=bound?.scope===scope&&bound.email?bound.workspace:env.AURORA_MAIL_WORKSPACE??'default';
 let from=bound?.scope===scope?bound.email:null;
 const {mail:transport,round}=shareQueries(injected??createMailTransport(workspace));
 const inbox=mailInbox(w,r,contents,records,transport);
 const c=r.collaboration;
 const device=mailDevice(root,scope,env,r.market,records,transport,()=>from,account);
 let busy=false,notice='',closed=false;
 let notify=()=>{};
 const pump=mailPump(transport,()=>notify());
 const owner=injected?undefined:receiverOwner('完整端',workspace);
 let occupied='';
 function claim(){
  if(!from||closed)return false;
  try{owner?.acquire(from);occupied='';return true;}
  catch(error){occupied=error instanceof MailError?error.message:'无法确认本机邮箱占用状态，监听已暂停。';return false;}
 }
 const native=nativeMail(root,scope,w,r,contents,transport,()=>occupied?null:from,account,()=>notify());
 device.setDirect(native.next,native.unsettled);
 function threads(){return records.threads().filter(t=>t.mode==='direct'&&t.sync&&t.entries[0]?.recorded&&valid(t));}
 function listen(){
  pump.listen(!closed&&!!from&&claim()&&(native.enabled()||device.monitorEnabled()||threads().length>0),native.supervise());
 }
 function valid(t:Thread){
  if(t.contact.rev===0)return t.mode==='direct'&&t.generation===scope&&from===t.sender&&
   sameMailRecipient(temporaryRecipient(t.contact.email),t.contact)&&!same(t.sender,t.contact.email)&&
   !device.reserved().some(x=>same(x,t.contact.email))&&!records.contacts().some(q=>same(q.email,t.contact.email)&&!q.enabled);
  const person=records.contacts().find(q=>q.key===t.contact.key);
  return t.generation===scope&&from===t.sender&&person?.enabled&&sameMailRecipient(person,t.contact);
 }
 async function account(){
  requireMail(from&&await transport.me()===from,'邮箱未连接或身份已变化，请在外部协作中重新检查。');
  return from;
 }
 function status(t:Thread){
  if(t.failure)return t.failure;
  const last=t.entries.findLast(e=>e.deliveryId&&e.version&&e.kind!=='阶段交付');
  if(last){
   const {current,item}=r.acceptance.view(w,t.task,last.deliveryId!,last.version!);
   if(current?.decision==='accepted')return item.status==='done'?'验收通过 · 已完成':'验收通过 · 尚未完成';
   if(current?.decision==='rejected')return '验收未通过';
   if(current?.decision==='supplement'&&t.status==='待验收')return '要求补充 · 待通知';
  }
  if(t.mode==='invite'&&!valid(t)&&t.entries[0]?.status==='failed')return '邀请已失效 · 未提交';
  return t.status;
 }
 function verifyFollowup(t:Thread,e:Entry){
  inbox.current(t);
  if(!e.replyFor)return;
  const source=t.entries.find(x=>x.key===e.replyFor);
  requireMail(source);
  if(e.gap){
   const gap=inbox.gap(t,source);
   requireMail(gap.id===e.gap&&gap.note.trim()&&['请按原要求补充，回复请以【补交】开头。','请直接回复原邮件并附上补充成果。'].some(line=>e.body===line+'\n'+gap.note.trim()),
    '原补充要求已变化，请核对当前结论。');
  }else{
   const q=c.view(w,t.task).requests.find(x=>x.id===source.requestId);
   requireMail(q&&q.handoffId===t.handoffId&&q.kind==='clarification'&&q.waitingFor==='local'&&q.state==='sent','原问题已处理，请核对最新记录。');
  }
 }
 function actions(t:Thread,e:Entry):Entry['actions']{
  if(!valid(t))return e.actions.filter(a=>a==='exclude'||a==='cancel'||a==='resolve'&&from===t.sender);
  if(e.replyFor&&e.actions.includes('retry'))try{verifyFollowup(t,e);}catch{return [];}
  if(e.deliveryId&&e.actions.includes('reply')){
   const v=c.view(w,t.task);
   if(['done','terminated'].includes(v.item.status)||t.handoffId!==v.adoptedHandoffId)return [];
   const {current}=r.acceptance.view(w,t.task,e.deliveryId,e.version!);
   if(!current)return ['reply'];
   if(current.decision==='supplement')try{inbox.gap(t,e);return ['gap'];}catch{return [];}
   return [];
  }
  return e.actions;
 }
 function view(task?:string):MailView{
  if(task)c.view(w,task);
  const threads=task?records.threads(task):[];
  return {contacts:records.contacts(),from,notice:transport.delay?.(true)?.notice||notice||threads.find(t=>t.failure)?.failure||'',threads:threads.map(t=>({
   key:t.key,mode:t.mode,handoffId:t.handoffId,code:t.code,contact:t.contact,sync:!!valid(t)&&t.sync,lastSync:t.lastSync,
   status:status(t),entries:t.entries.map(e=>({key:e.key,kind:e.kind,at:e.at,from:e.from,subject:e.subject,body:e.body,
    status:e.status,reason:e.reason,files:e.files,
    ...(e.sourceId?{sourceId:e.sourceId,rfc:e.rfc,reply:e.reply,fingerprint:e.fingerprint,disposition:e.disposition}:{}),
    actions:actions(t,e),
    ...(e.deliveryId?{deliveryId:e.deliveryId,version:e.version!}:{})}))
  })).concat(task?device.threads(task):[])};
 }
 async function preview(id:string,d:MailDraft){
  const once=d.mode==='direct'&&d.contact===''&&d.rev===0&&d.input;
  const person=once?temporaryRecipient(once.recipient):records.contacts().find(x=>x.key===d.contact&&x.rev===d.rev&&x.enabled);
  requireMail(person&&from&&typeof d.sync==='boolean'&&['direct','invite'].includes(d.mode),'请先检查发件邮箱和收件人。');
  requireMail(!same(person.email,from)&&!device.reserved().some(x=>same(x,person.email)),'不能发送给本人或设备保留地址。');
  const existing=once&&records.contacts().find(x=>same(x.email,person.email));
  requireMail(!existing||existing.enabled&&once&&once.kind==='update','此地址已登记，请选择或恢复原联系人。');
  const v=c.view(w,id),version=r.briefs.view(w,id).current?.version??0;
  const direct=d.mode==='direct';
  requireMail(!['terminated','done'].includes(v.item.status));
  const sign=(obj:unknown)=>createHmac('sha256',key).update(JSON.stringify(obj)).digest('hex');
  const code=(direct?'EM-':'IN-')+sign([id,d,from,version]).slice(0,18).toUpperCase();
  const to=person.email;
  let env:Omit<MailPreview,'token'>,data:{name:string;bytes:Buffer}[]=[];
  if(direct){
   const i=d.input;
   requireMail(i&&i.id===id&&i.workspaceId===w&&i.visibility==='restricted'&&i.recipient===to&&!d.line);
   if(i.kind==='update'){
    const prior=records.threads(id).find(t=>t.mode==='direct'&&t.handoffId===i.predecessorId);
    requireMail(prior&&valid(prior)&&sameMailRecipient(prior.contact,person),'新版要求只能交给原协作对象。');
   }
   const pre=await c.preview(i),b=await bundle(w,contents,pre.snapshot,code);
   data=b.data;
   env={to,from,subject:`【任务委托 · ${code} · v${version}】`,body:b.body,files:b.files,warnings:pre.warnings};
  }else{
   requireMail(!d.input&&!d.sync);
   env={to,from,subject:'Aurora 协作邀请 · '+code,body:invitation(d.line),files:[],warnings:[]};
  }
  const token=sign([id,d,v.item.revision,v.revision,version,env,existing||null]);
  return {version,code,person,preview:{...env,token},data};
 }
 async function submit(t:Thread,e:Entry,data:{name:string;bytes:Buffer}[],verify=()=>{}){
  e.status='unknown';e.actions=['resolve'];e.reason='请求已登记，结果待核。请勿重复发送。';records.put(t);
  try{
   await transport.send({to:t.contact.email,subject:e.subject,body:e.body,files:data},verify);
  }catch(err){
   const failed=err instanceof MailTransportError&&err.notSubmitted;
   if(failed){e.status='failed';e.reason='确认未提交，请核对发件身份、附件与授权。';e.actions=t.entries[0]===e?['retry','cancel']:['retry'];}
   t.status=failed?'未提交':'提交结果待核';records.put(t);return;
  }
  e.status='sent';e.reason='已提交，任务登记待核。';records.put(t);
  await inbox.register(t,e);
 }
 function outgoing(kind:string,subject:string,body:string):Entry{
  return {kind,subject,body,at:now(),key:randomUUID(),from:from!,files:[],actions:['resolve'],status:'unknown',reason:'请核对发件结果。'};
 }
 async function dispatch(id:string,d:MailDraft,token:string|undefined){
  await account();
  const {preview:p,data,version,code,person}=await preview(id,d);
  requireMail(token&&p.token===token,'版本、内容或收件人已变，请重新预览。');
  const direct=d.mode==='direct';
  requireMail(!records.threads(id).some(t=>t.entries[0]?.status!=='excluded'&&(t.code===code||!direct&&t.mode==='invite'&&t.version===version&&same(t.contact.email,p.to))),'此版本已联系该对象，请查看原记录。');
  const e=outgoing(direct?'邮件委托':'仅邀请',p.subject,p.body);e.files=p.files;
  const t:Thread={task:id,key:randomUUID(),sender:p.from,version,generation:scope,mode:d.mode,contact:person,handoffId:null,code,
   sync:direct&&d.sync,lastSync:null,status:'待核对提交结果',entries:[e]};
  if(direct){
   requireMail(!r.market.view(id).intent,'存在未核定的市场操作。');
   const result=await r.mailCollaboration.prepareMail(d.input!,h=>{t.handoffId=h.id;records.put(t);});
   requireMail(t.handoffId&&result.handoff?.id===t.handoffId,'此操作已处理，请重新打开。');
   let verify;
   try{verify=await r.mailCollaboration.verifyMarket(result.handoff);}catch{
    e.status='failed';e.actions=['retry','cancel'];e.reason='材料或权限已变化，未提交。';t.status='未提交';records.put(t);return;
   }
   await submit(t,e,data,verify);
  }else await submit(t,e,data);
 }
 // Keep only a verified prefix for this Host. Re-read the envelope and match
 // the entire attachment manifest before reusing it across quota windows.
 const checked=new Map<string,{fingerprint:string;count:number}>();
 async function resolve(t:Thread,e:Entry){
  if(e.status!=='sent'){
   const rows=(await transport.list('sent',Date.parse(e.at)-60000)).filter(x=>x.subject===e.subject);
   const found=[];
   for(const row of rows){
    const m=await transport.read(row.id);
    if(m.subject!==e.subject||m.from!==e.from||m.to.length!==1||!same(m.to[0]!,t.contact.email)||messageText(m)!==e.body.replace(/\r\n?/g,'\n')||m.attachments.length!==e.files.length)continue;
    const fingerprint=hash(JSON.stringify([t.key,row.id,m,e.files]));
    const prior=checked.get(e.key);
    let count=prior?.fingerprint===fingerprint?prior.count:0;
    checked.delete(e.key);
    try{
     for(;count<m.attachments.length;count++){
      const a=m.attachments[count]!,f=e.files[count]!;
      requireMail(a.name===f.name&&a.size===f.size&&hash(Buffer.from(await transport.download(row.id,a.id)))===f.sha256,'发件原件不一致，请人工核对。');
     }
    }catch(error){
     if(error instanceof MailTransportError&&error.code==='throttled'&&count){
      checked.set(e.key,{fingerprint,count});
      if(checked.size>16)checked.delete(checked.keys().next().value!);
     }
     throw error;
    }
    found.push(row.id);
   }
   requireMail(found.length===1,'发件记录缺失或不唯一，仍待核，不能重发。');
   e.status='sent';records.put(t);
  }
  await inbox.register(t,e);
 }
 async function command(id:string|undefined,x:MailCommand){
  notice='';
  if(x.action==='check'||x.action==='disconnect'){
   const next=x.action==='check'?await transport.me(true):null;
   if(from!==next)requireMail(!native.pending(),'请先停止并核对在途邮件委托，再更换或断开邮箱。');
   if(from&&from!==next){checked.clear();await device.disconnect();native.revoke();pump.listen(false);owner?.release();occupied='';}
   if(from!==next)for(const t of records.threads())if(t.sync)records.put({...t,sync:false});
   binding.set({scope,workspace,email:next});from=next;
   listen();
   notice=from?'已核对本机身份、发信和收信授权，实际送达与回信格式需另行确认。':'本机已断开，自动同步已停。';return;
  }
  if(x.action==='save'){records.save(x.value,device.reserved());return;}
  requireMail(id);
  if(x.action==='preview')return (await preview(id,x.draft)).preview;
  if(x.action==='send')return dispatch(id,x.draft,x.token);
  requireMail('thread'in x);
  if(await device.action(id,x.thread,x.action))return;
  const t=records.threads(id).find(t=>t.key===x.thread);
  requireMail(t&&t.task===id);
  const e=t.entries.find(v=>v.key===x.entry),why=typeof x.message==='string'?x.message.trim():'';
  if(x.action==='cancel'){
   requireMail(why&&why.length<=1000&&e&&e===t.entries[0]&&e.status==='failed'&&e.actions.includes('cancel'));
   e.status='excluded';e.recorded=true;e.actions=[];e.reason=why;t.status='已取消 · 未发出';t.sync=false;records.put(t);return;
  }
  if(x.action==='resolve'){
   requireMail(from===t.sender&&e&&e.actions.includes('resolve'));
   await account();return resolve(t,e);
  }
  if(x.action==='exclude'){
   requireMail(why&&why.length<=1000&&e&&e.actions.includes('exclude'),'请写明排除依据。');
   e.reason=why;e.actions=[];e.status='excluded';records.put(t);return;
  }
  requireMail(valid(t),'请核对原收发邮箱、联系人状态与当前工作空间。');
  if(x.action==='confirm'){
   requireMail(e&&(!e.reply||x.fingerprint===e.fingerprint),'原信已变化，请重新核对。');
   return inbox.confirm(t,e,why,x.meaning,x.start,x.bodyVerified);
  }
  if(x.action==='toggle'){
   requireMail(typeof x.enabled==='boolean'&&t.mode==='direct'&&t.entries[0]?.status==='sent'&&t.entries[0]?.recorded);
   t.sync=x.enabled;records.put(t);return;
  }
  await account();
  if(x.action==='sync'||x.action==='recover'){
   requireMail(t.mode==='direct'&&t.entries[0]?.status==='sent'&&t.entries[0].recorded&&(x.action==='sync'||e?.status==='partial'&&e.actions.includes('recover')&&(!e.reply||x.fingerprint===e.fingerprint)));
   return inbox.sync(t,x.action==='recover'?e:undefined);
  }

  if(x.action==='retry'){
   requireMail(e?.status==='failed'&&e.actions.includes('retry')&&t.version===r.briefs.view(w,id).current?.version);
   if(t.handoffId&&e===t.entries[0]){
    const h=c.handoff(w,id,t.handoffId).handoff,b=await bundle(w,contents,h.snapshot,t.code,false,e.body);
    requireMail(b.body===e.body&&JSON.stringify(b.files)===JSON.stringify(e.files));
    return submit(t,e,b.data,await r.mailCollaboration.verifyMarket(h));
   }
   if(t.handoffId){
    verifyFollowup(t,e);
    return submit(t,e,[],()=>verifyFollowup(t,e));
   }
   return submit(t,e,[]);
  }
  requireMail((x.action==='reply'||x.action==='stop')&&why&&why.length<=4000&&t.mode==='direct','请填写实际回复或停止原因。');
  inbox.current(t);
  const stop=x.action==='stop';
  requireMail(!t.entries.some(q=>stop?q.kind==='请求停止':q.replyFor===x.entry),'已存在原提交，请核对原记录。');
  const reply=outgoing(stop?'请求停止':'答复','Re: '+t.entries[0]!.subject,stop?'请停止本次委托并回复确认，说明原件处置情况。\n'+why:why);
  if(!stop){
   requireMail(e&&e.actions.includes('reply'));
   reply.replyFor=e.key;
   if(e.deliveryId){
    const gap=inbox.gap(t,e);requireMail(gap.note.trim()===why,'补充要求与验收记录不一致。');
    reply.gap=gap.id;reply.kind='退回补充';reply.body='请直接回复原邮件并附上补充成果。\n'+why;
   }
   e.actions=[];
  }
  verifyFollowup(t,reply);
  t.entries.push(reply);return submit(t,reply,[],()=>verifyFollowup(t,reply));
 }
 async function exclusive<T>(fn:()=>Promise<T>){
  requireMail(!busy,'邮箱正在处理另一项操作，请稍后重试。');
  busy=true;try{return await fn();}finally{busy=false;}
 }
 async function handle(req:IncomingMessage,res:ServerResponse){
  const match=/^\/api\/(?:tasks\/([\da-f-]{36})\/)?agent-mail$/.exec(req.url??'');
  const devices=req.url==='/api/agent-mail/device';
  const autonomous=req.url==='/api/agent-mail/native';
  if(!match&&!devices&&!autonomous)return false;
  try{
   if(autonomous){
    if(req.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
    const raw=await body(req,1000000);
    requireMail(raw.workspaceId===w&&uuid(raw.operationId));
    if(raw.action==='bind'&&raw.contact!==undefined){
     const c=records.contacts().find(c=>c.key===raw.contact&&c.rev===raw.rev);
     requireMail(c&&typeof raw.code==='string'&&same(c.email,JSON.parse(raw.code).email),'联系人已改变，请重新核对原地址。');
    }
    if(from&&raw.binding!=='local'&&raw.action!=='view')requireMail(claim(),occupied);
    const result=raw.action==='view'?await native.command(raw):await exclusive(()=>native.command(raw));
    listen();json(res,200,occupied?{...result,notice:occupied}:result);return true;
   }
   const task=match?.[1];
   if(req.method==='GET')json(res,200,devices?device.view():view(task));
   else{
    if(req.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
    const raw=await body(req);requireMail(raw.workspaceId===w&&uuid(raw.operationId));
    if(devices&&raw.action==='projectDetail'){json(res,200,device.projectDetail(raw.selection,raw.proof));return true;}
    if(devices&&raw.action==='report'){json(res,200,device.report(raw.selection));return true;}
    if(devices&&raw.action==='draft'){json(res,200,device.draft(raw.selection));return true;}
    if(devices){await exclusive(()=>device.configure(raw));listen();json(res,200,device.view());return true;}
    const result=await exclusive(()=>command(task,raw as unknown as MailCommand));
    listen();json(res,200,result??view(task));
   }
  }catch(err){
   const message=err instanceof MailError?err.message:err instanceof MailTransportError?
    err.code==='throttled'?transport.delay?.(true)?.notice||'腾讯邮箱请求受限，已暂停检查，请稍后重试。无需重新授权。':
    err.missing==='send'?'已确认收信授权，缺少发信授权。请重新授权后检查。':
    err.missing==='read'?'已确认发信授权，缺少收信授权。请重新授权后检查。':
    err.code==='auth'?'无法确认发信与收信授权，请重新登录专用邮箱后检查。':
    err.code==='unconfigured'?'未配置受支持的腾讯专用邮箱工具或工作区。请核对配置后重新检查。':
    '暂时无法核对腾讯专用邮箱，请检查网络和登录状态后重试。':
    '当前操作未完成，请重新读取原记录，检查保存版本与选材。';
   json(res,err instanceof RequestError?err.status:400,{error:{code:err instanceof RequestError?err.code:'MAIL_UNAVAILABLE',message}});
  }
  return true;
 }
 async function tick(){
  if(busy)return;
  listen();
  const due=pump.due(),direct=due?threads():[];
  const since=Math.min(native.since(),device.since(),...direct.map(t=>Math.max(0,Date.parse(t.lastSync??t.entries[0]!.at)-300000)));
  try{
   await round(since,async()=>{
    await exclusive(()=>native.tick(from?device.mailNext():undefined,!occupied&&pump.remote(due,native)));
    if(!from||occupied||closed||transport.delay?.())return;
    await device.tick(due);
    if(!direct.length||closed||transport.delay?.())return;
    await exclusive(async()=>{
     for(const t of threads()){
      try{await account();await inbox.sync(t);}
      catch{t.failure=transport.delay?.()?.notice??'邮箱连接失效，请重新检查。';records.put(t);}
     }
    });
   });
  }finally{listen();}
 }
 return {pendingNative:()=>native.pending()||native.localPending(),nativeBusy:native.busy,setWake:(fn:()=>void)=>{notify=fn;listen();},registered:device.registered,previousCounts:device.previousCounts,handle,tick,busy:()=>busy,unsettled:()=>native.unsettled()||device.unsettled(),authorizeSeal:device.authorizeSeal,connect:device.connect,monitorEnabled:device.monitorEnabled,close:()=>{closed=true;listen();native.close();device.close();if(!native.unsettled())owner?.release();},publish:(...args:Parameters<typeof device.publish>)=>exclusive(()=>device.publish(...args))};
}
