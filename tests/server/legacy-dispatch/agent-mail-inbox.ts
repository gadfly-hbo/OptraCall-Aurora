import {replyMeanings} from '../../../src/shared/agent-mail.ts';
import {randomUUID} from 'node:crypto';
import type {RootCommands} from '../../../src/server/root-commands.ts';
import type {ContentCommands} from '../../../src/shared/content-contracts.ts';
import type {ManualFactKind} from '../../../src/shared/collaboration-contracts.ts';
import type {DeliveryMaterialInput} from '../../../src/shared/delivery-contracts.ts';
import {MailTransportError,type MailTransport,type MailMessage} from './agent-mail-transport.ts';
import type {Thread,Entry,MailRecords} from '../../../src/server/agent-mail-store.ts';
import {mailSubject,containsResult,classify,file,hash,directText,newReplyText,now,requireMail,safeName,same} from '../../../src/server/agent-mail-message.ts';

export function mailInbox(w:string,r:RootCommands,contents:ContentCommands,records:MailRecords,transport:MailTransport){
 const c=r.collaboration;
 const base=(t:Thread,key:string)=>{
  const v=c.view(w,t.task);
  return {workspaceId:w,id:t.task,operationId:key,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId:t.handoffId!};
 };
 function current(t:Thread){
  const v=c.view(w,t.task);
  requireMail(t.handoffId&&v.currentHandoffId===t.handoffId&&!['done','terminated'].includes(v.item.status),'这不是有效的当前委托。请按原轮核对。');
  return c.handoff(w,t.task,t.handoffId).state;
 }
 async function fact(t:Thread,e:Entry,kind:ManualFactKind,reason:string){
  const dispatched=kind==='sent';
  const input={...base(t,e.key),kind,evidence:(t.code+' · '+e.kind+' · '+reason).slice(0,4900),materialsProvided:dispatched,occurredAt:e.at||null,rightsDisposition:'',priorStateBasis:''};
  const receipt=await (dispatched?r.mailCollaboration.mailFact(input):c.fact(input));
  requireMail(c.view(w,t.task).facts.some(f=>f.id===receipt.recordId&&f.applied),'仅登记为历史，当前进度没有改变。请核对原记录。');
 }
 function gap(t:Thread,e:Entry){
  requireMail(e.deliveryId&&e.version);
  const a=r.acceptance.view(w,t.task,e.deliveryId,e.version);
  const gaps=a.gaps.filter(g=>g.reviewId===a.current?.id&&g.basis.handoffId===t.handoffId&&!a.responses.some(x=>x.gapId===g.id));
  requireMail(a.current?.decision==='supplement'&&gaps.length===1,'请先在原交付记录一个明确的补充要求。');
  return gaps[0]!;
 }
 async function register(t:Thread,e:Entry){
  requireMail(e.status==='sent');
  if(e===t.entries[0]&&t.mode==='direct'){
   const h=c.handoff(w,t.task,t.handoffId!);
   if(!c.view(w,t.task).facts.some(f=>f.handoffId===h.handoff.id&&f.kind==='sent'&&f.applied))
    await fact(t,e,'sent','本机邮箱已提交，尚无送达证明');
   t.status='已提交 · 待承接';
  }else if(e.replyFor){
   const source=t.entries.find(x=>x.key===e.replyFor)!;
   if(e.gap){
    r.acceptance.communicate({workspaceId:w,taskId:t.task,operationId:e.key,expectedRevision:base(t,e.key).expectedRevision,gapId:e.gap,kind:'sent',evidence:t.code+' · 已提交补充要求，送达待核',occurredAt:e.at});
    t.status='待补交';
   }else if(source.requestId){
    const {handoffId:_,...update}=base(t,e.key);
    c.updateRequest({...update,requestId:source.requestId,action:'answer',response:e.body,occurredAt:e.at});
    t.status='已答复';
   }
  }else if(e.kind==='请求停止'){
   const s=current(t);
   c.request({...base(t,e.key),kind:s.accepted?'stop':'withdraw',message:e.body,waitingFor:'external',sent:true});
   t.status='已请求停止 · 待对方确认';
  }else t.status='已提交 · 送达未知';
  e.recorded=true;e.actions=[];e.reason='发件服务已提交，送达未知。';
  records.put(t);
 }
 async function save(name:string,b:Buffer,body=false){
  return (await contents.save({workspaceId:w,operationId:randomUUID(),name,sizeBytes:b.length,sha256:hash(b),
   mediaType:body?'text/plain':'application/octet-stream',representation:body?{kind:'text',coverage:'full'}:{kind:'original_bytes'}},b)).content.id;
 }
 async function receive(t:Thread,m:MailMessage,repair?:Entry){
  const text=directText(m),at=m.time===null?'':new Date(m.time).toISOString();
  const original=[m.from,m.to,m.subject,m.messageId,text,m.attachments];
  const legacy=hash(JSON.stringify(original));
  const fingerprint=hash(JSON.stringify([...original,m.time,m.replyTo,m.references,m.body,m.bodyFormat,!!m.copied,!!m.automatic]));
  if(repair)requireMail(m.id===repair.sourceId&&(repair.fingerprint===fingerprint||!repair.reply&&repair.fingerprint===legacy),'原信或附件清单变化，不能补收。');
  const previous=t.entries.find(e=>e.sourceId===m.id||m.messageId&&e.rfc===m.messageId);
  if(previous?.fingerprint!==undefined&&previous.fingerprint!==fingerprint&&(previous.reply||previous.fingerprint!==legacy)){
   previous.reason='相同邮件标识的内容不一致，已隔离。';previous.actions=[];records.put(t);return;
  }
  if(previous&&!repair)return;
  if(repair)requireMail(previous===repair&&repair.actions.includes('recover'));
  if(mailSubject(m.subject,t.entries[0]!.subject)==='bounce'){
   requireMail(!repair);
   t.entries.push({key:randomUUID(),sourceId:m.id,...(m.messageId?{rfc:m.messageId}:{}),fingerprint,
    kind:'疑似退信',at,registered:now(),from:m.from,subject:m.subject,body:'',files:[],status:'check',
    reason:'请在原邮箱核实退信与送达情况。保留原提交，不自动重发。',actions:['exclude']});
   records.put(t);return;
  }
  const fresh=newReplyText(text??'');
  const ambiguous=fresh!==(text??'').trim();
  const marked=classify(text??'');
  const natural=classify(fresh)==='未分类'&&!/【(?:承接|婉拒|进展|提问|阶段交付|交付|补交)】/u.test(fresh);
  const kind=natural?'普通回信':ambiguous?'引文待核':marked,deliver=['交付','阶段交付','补交'].includes(kind);
  const e:Entry=repair??{key:randomUUID(),sourceId:m.id,...(m.messageId?{rfc:m.messageId}:{}),fingerprint,kind,at,registered:now(),from:m.from,subject:m.subject,body:text??'',files:[],status:'check',reason:'',actions:[]};
  if(!repair)t.entries.push(e);
  const valid=!m.copied&&!m.automatic&&m.time!==null&&!/^\s*(?:自动回[复覆]|外出自动|auto(?:matic)?[ -]?reply|out of office|undeliverable|delivery status notification)/iu.test(fresh)&&
   m.references.every(x=>typeof x==='string'&&x.length<=512)&&text!==null&&text.length<=100000&&!/[\0\p{Cs}]/u.test(text)&&same(m.from,t.contact.email)&&m.to.length===1&&same(m.to[0]!,t.sender)
   &&(!m.replyTo||same(m.replyTo,t.contact.email))&&m.time>=Date.parse(t.entries[0]!.at)-60000&&m.time<=Date.now()+60000
   &&m.attachments.length<=50&&m.attachments.every(x=>safeName(x.name)&&x.size>0)&&m.attachments.reduce((n,x)=>n+x.size,0)<=20*1024**2;
  e.actions=['exclude'];
  if(!valid){
   e.reason='收发身份、自动回复、时间、格式或附件未通过检查，已隔离，不能登记。';
   e.body='';records.put(t);return;
  }
  if(natural){
   e.reply={text:fresh,references:m.references,attachments:m.attachments.map(({name,size})=>({name,size}))};
   if((!fresh&&!m.attachments.length)||/\n\s*>[^\n]*\n(?!\s*>)(?=.*\S)/.test(text)){
    e.reason='无法分离本次回复，请查看原信后独立核实。';records.put(t);return;
   }
   if(!repair&&m.attachments.length){
    e.status='partial';e.actions=['recover','exclude'];e.reason='请先核对原信、身份及附件权限，再收取原件。';records.put(t);return;
   }
  }
  if(deliver||natural&&m.attachments.length){
   delete e.deferredDownload;e.status='partial';e.actions=['recover','exclude'];e.reason='附件未完整保存，请补收。';records.put(t);
   for(const a of m.attachments.slice(e.files.length)){
    let b;
    try{b=Buffer.from(await transport.download(m.id,a.id));}
    catch(err){
     if(err instanceof MailTransportError&&err.code==='throttled'){e.deferredDownload=true;e.reason='等待邮件额度后补收附件。';}
     throw err;
    }
    requireMail(b.length===a.size,'附件字节长度不一致。');
    const item=file(a.name,b,null);item.contentId=await save(a.name,b);e.files.push(item);records.put(t);
   }
  }
  e.status='check';e.reason='邮箱未提供可信身份与完整引用链，请独立核对原信与对方后登记。';
  e.actions=natural?['confirm','exclude']:ambiguous||kind==='未分类'||!deliver&&m.attachments.length?['exclude']:['confirm','exclude'];
  records.put(t);
 }
 // Only ids of rows completed in this interrupted traversal. The next
 // independent sync verifies duplicate fingerprints again.
 const interrupted=new Map<string,Set<string>>();
 async function sync(t:Thread,repair?:Entry){
  const start=Date.now(),done=interrupted.get(t.key)??new Set<string>();
  try{
   if(repair){
    requireMail(repair.sourceId&&repair.status==='partial');
    await receive(t,await transport.read(repair.sourceId),repair);delete t.failure;return;
   }
   const after=Date.parse(t.lastSync??t.entries[0]!.at)-300000;
   const rows=await transport.list('inbox',Math.max(0,after));
   const matches=rows.filter(x=>mailSubject(x.subject,t.entries[0]!.subject));
   requireMail(matches.length<=150,'往来数量超过本次上限，请核对邮箱。');
   for(const row of matches.reverse()){
    if(done.has(row.id))continue;
    const m=await transport.read(row.id);
    requireMail(m.id===row.id&&m.subject===row.subject);
    const partial=t.entries.find(e=>e.sourceId===m.id&&e.status==='partial'&&e.actions.includes('recover')&&e.deferredDownload&&!e.reply);
    await receive(t,m,partial);
    done.add(m.id);
   }
   interrupted.delete(t.key);
   t.lastSync=new Date(start).toISOString();delete t.failure;
  }catch(err){
   if(err instanceof MailTransportError&&err.code==='throttled'){
    if(!repair&&done.size)interrupted.set(t.key,done);
    t.failure=transport.delay?.()?.notice??'邮件额度暂不可用，本次收取尚未完成。';
   }else t.failure='本次收取不完整，请检查邮箱连接并重新收取。';
  }
  finally{records.put(t);}
 }
 async function confirm(t:Thread,original:Entry,why:string,meaning?:string,start?:boolean,bodyVerified?:boolean){
  const e={...original};
  requireMail(start===undefined||start===true&&e.reply&&meaning==='进展');
  if(e.reply){
   requireMail(meaning&&replyMeanings.some(x=>x===meaning)&&e.kind==='普通回信','请先核对这封信的含义。');
   requireMail(e.reply.text||['阶段交付','交付','补交'].includes(meaning),'请先核实明确的回复正文。');
   e.kind=meaning;
  }else requireMail(meaning===undefined||meaning===e.kind);
  const v=c.view(w,t.task),h=c.handoff(w,t.task,t.handoffId!);
  const adopting=h.handoff.kind==='update'&&v.currentHandoffId===h.handoff.predecessorId;
  if(adopting)requireMail(e.kind==='承接'&&h.state.send==='sent'&&!['done','terminated'].includes(v.item.status)&&
   !v.handoffs.some(other=>other.sequence>h.handoff.sequence&&other.state.send==='sent'),'请先核对是否明确采用本版。');
  const state=adopting?h.state:current(t);
  const key=e.key;
  requireMail(e.status==='check'&&e.actions.includes('confirm')&&why.trim()&&why.length<=1000);
  requireMail(!e.at||!state.lastOccurredAt||e.at>=state.lastOccurredAt,'事件早于当前进度，请核对原信后按历史登记。');
  const body=e.reply?.text??e.body.slice(e.kind.length+2).trim(),evidence=why+'\n'+body;
  if(e.kind==='承接'||e.kind==='婉拒'){
   requireMail(!state.accepted&&!state.started,'该轮已承接，停止须单独核实。');
   await fact(t,e,adopting?'adopted':e.kind==='承接'?'accepted':'declined',evidence);
   t.status=e.kind==='承接'?'已承接 · 待开始':'已婉拒';if(e.kind==='婉拒')t.sync=false;
  }else if(e.kind==='提问'){
   requireMail(body&&body.length<=5000);
   e.requestId=c.request({...base(t,key),kind:'clarification',message:body,sent:true,waitingFor:'local'}).recordId;
   t.status='待答复';
  }else if(e.kind==='进展'){
   requireMail(body&&state.accepted,'请先核对承接记录与进展正文。');
   const started=!state.started&&(e.reply?start===true:/^已开始/u.test(body));
   await fact(t,e,started?'started':'progress',evidence);t.status=started||state.started?'执行中':'已有进展';
  }else{
   requireMail(state.accepted&&['交付','补交','阶段交付'].includes(e.kind)&&c.view(w,t.task).adoptedHandoffId===t.handoffId,'请先核实承接及采用版本。');
   requireMail(e.files.length||containsResult(body,true),'只有通知、路径或链接，请补充实际成果正文或原件。');
   requireMail(!e.reply||e.files.length||bodyVerified===true,'请核实正文包含实际成果。');
   const materials:DeliveryMaterialInput[]=[];
   if(body)materials.push({kind:'body',contentId:await save('交付正文.txt',Buffer.from(body),true),required:true});
   for(const item of e.files)materials.push({kind:'file',contentId:item.contentId!,required:true});
   const requests=t.entries.filter(x=>x.gap&&x.recorded&&!t.entries.some(y=>y.gap===x.gap&&y.kind==='补交'&&y.status==='applied'));
   const supplement=e.kind==='补交';
   requireMail(supplement?requests.length===1:!requests.length,'请核对补交与原要求的唯一对应关系。');
   const req=requests[0],orig=req?t.entries.find(x=>x.key===req.replyFor):undefined;
   if(supplement)requireMail(orig&&gap(t,orig).id===req?.gap&&e.at&&e.at>=req.at);
   const stage=e.kind==='阶段交付';
   const {handoffId:_,id:__,...input}=base(t,key);
   const result=await r.deliveries.receive({...input,taskId:t.task,title:'邮件'+e.kind+' · '+t.code,kind:stage?'stage':'final',summary:body.slice(0,18000),done:'',notDone:'',limits:'',evidence:why,source:{author:e.from,occurredAt:e.at||null},
    basis:{kind:'handoff',handoffId:t.handoffId!},materials,replaces:orig?{deliveryId:orig.deliveryId!,version:orig.version!}:null,...(req?{respondsTo:req.gap!}:{})},{channelReceipt:true});
   if(req)e.gap=req.gap!;
   e.deliveryId=result.delivery.id;e.version=result.delivery.version;t.status=stage?'阶段成果已收':'待验收';
  }
  e.status='applied';e.actions=e.requestId||e.deliveryId&&e.kind!=='阶段交付'?['reply']:[];
  e.reason='人工核对 · '+why;e.disposition=now();Object.assign(original,e);records.put(t);
 }
 return {sync,confirm,register,gap,current};
}
