import {localBusiness} from './business.ts';
import {type SelectedHeader,decodeOriginal,gmailOriginal,qqOriginal} from './dispatch-original.ts';
import {randomUUID} from 'node:crypto';
import {ImapFlow} from 'imapflow';
import type {ReplyCheck,ReplyDecision,ReplyHint} from '../shared/dispatch.ts';
import type {RootCommands} from './root-commands.ts';
import type {accounts} from './dispatch-accounts.ts';
import type {GoogleDesktop} from './dispatch-gmail.ts';
import {qqOptions} from './dispatch-qq.ts';
import {gmailHints,qqHints,type Round,type Header,type Scan} from './dispatch-inbox.ts';
import {hash} from './dispatch-files.ts';

function fingerprint(h:Header){
 return hash(JSON.stringify([...(h.sent?[true]:[]),h.key,h.messageId,h.at,h.from,h.to,h.subject,h.references,h.thread,h.junk,h.automatic]));
}
export function associate(rounds:Round[],headers:Header[],known=new Set(rounds.map(r=>r.messageId))):ReplyHint[]{
 const items:ReplyHint[]=[];
 const byKey=new Map<string,Header>(),conflicts=new Set<string>();
 for(const h of headers){
  const prior=byKey.get(h.key);
  if(prior&&(fingerprint(prior)!==fingerprint(h)||prior.source?.kind==='gmail'&&h.source?.kind==='gmail'&&prior.source.id!==h.source.id))conflicts.add(h.key);
  byKey.set(h.key,h);
 }
 const messages=[...byKey.values()];
 const seen=new Set<string>(),duplicates=new Set<string>();
 for(const h of messages){
  if(seen.has(h.messageId))duplicates.add(h.messageId);
  seen.add(h.messageId);
 }
 // Only use a Sent copy returned in the existing account scan, bound to
 // the service submission id. Never learn a new original id from a reply.
 const originals=new Map<Round,Header|null>();
 for(const r of rounds){
  // QQ can rewrite Message-ID. A matching sent copy explains the
  // discrepancy but cannot silently supersede the dispatch ledger.
  const qq=messages.filter(m=>m.source?.kind==='qq'&&m.sent&&m.subject===r.subject);
  if(qq.length){
   const m=qq[0]!;
   originals.set(r,qq.length===1&&m.key&&!conflicts.has(m.key)&&m.messageId&&!duplicates.has(m.messageId)&&
    (m.messageId===r.messageId||!known.has(m.messageId))&&!m.junk&&!m.automatic&&m.from===r.from.toLowerCase()&&
    m.to.length===1&&m.to[0]===r.to.toLowerCase()&&Date.parse(m.at)>=Date.parse(r.at)-60000?m:null);
   continue;
  }
  if(!r.serviceId)continue;
  const service=(m:Header)=>m.source?.kind==='gmail'&&m.source.id===r.serviceId;
  // Overlapping batches can observe different labels for the same provider
  // record. Preserve every conflict before collapsing rows by stable key.
  const evidence=headers.filter(service);
  if(evidence.some(m=>m.sent)&&evidence.some(m=>conflicts.has(m.key)||!m.sent)){
   originals.set(r,null);continue;
  }
  const copies=messages.filter(m=>service(m)&&m.sent);
  if(!copies.length)continue;
  const m=copies[0]!;
  originals.set(r,copies.length===1&&m.key&&!conflicts.has(m.key)&&m.messageId&&!duplicates.has(m.messageId)&&
   (!known.has(m.messageId)||m.messageId===r.messageId)&&!m.junk&&!m.automatic&&m.from===r.from.toLowerCase()&&
   m.to.length===1&&m.to[0]===r.to.toLowerCase()&&m.subject===r.subject&&m.thread===r.thread&&
   Date.parse(m.at)>=Date.parse(r.at)-60000?m:null);
 }
 for(const h of messages){
  if(h.sent)continue;
  const subject=h.subject.replace(/^(?:(?:re|回复|答复)[:：]\s*)+/iu,'');
  const candidates=rounds.filter(r=>h.to.includes(r.from.toLowerCase())&&h.from!==r.from.toLowerCase()&&
   (h.references.includes(r.messageId)||!!r.thread&&h.thread===r.thread||h.subject.toUpperCase().includes(r.operation.slice(0,8).toUpperCase())));
  for(const r of candidates){
   const original=originals.get(r);
   const exact=!!original&&h.references.includes(original.messageId);
   const rewritten=original?.source?.kind==='qq'&&original.messageId!==r.messageId;
   const conflict=r.closed?'原轮次已结束，请核对历史记录':h.automatic?/^(?:mailer-daemon|postmaster)@/iu.test(h.from)?'疑似退信，请核对原邮箱':'自动通知或转发':candidates.length!==1||new Set(h.references).size>1?'涉及多个轮次':
    h.references.some(ref=>known.has(ref)&&ref!==r.messageId)?'涉及多个轮次':
    !h.key||conflicts.has(h.key)?'原信标识冲突，请在邮箱核对':
    !h.messageId||known.has(h.messageId)||duplicates.has(h.messageId)?'原信标识缺失或重复':
    h.from!==r.to.toLowerCase()||h.to.length!==1?'收发地址变化':
    original===null||original&&(Date.parse(h.at)<Date.parse(original.at)||h.references.length&&!exact)?'已发原件与引用冲突':
    !Number.isFinite(Date.parse(h.at))||!Number.isFinite(Date.parse(r.at))?'收发时间待核':
    Date.parse(h.at)<Date.parse(r.at)?'时间早于发出':subject!==r.subject?'主题或版次变化':
    r.thread&&h.thread&&h.thread!==r.thread?'会话不一致':'';
   const reason=conflict||(h.junk?'垃圾邮件，需独立核实':
    r.thread&&!h.thread&&!exact?'会话不一致':
    rewritten?'QQ 已发标识与派发记录不同，请本人核对':
    !exact&&!h.references.includes(r.messageId)&&(!r.thread||r.thread!==h.thread)?'原信引用不足':'');
   items.push({key:hash(r.account+':'+h.key),task:r.task,operation:r.operation,at:h.at,from:h.from,
    blocked:!!conflict,comparison:{sentAt:r.at,to:r.to,server:original===null?'conflict':!original?'missing':original.messageId===r.messageId?'same':'different',
     reference:exact?'sent':h.references.includes(r.messageId)?'ledger':h.references.length?'other':'none'},
    originalSubject:r.subject,recipient:r.from,subject:h.subject.slice(0,500),junk:h.junk,matched:!reason,reason:reason||(exact?'双方、版次与服务已发原件相符':'双方、版次与原信线索相符')});
  }
 }
 return items;
}
type Credential=Awaited<ReturnType<ReturnType<typeof accounts>['credential']>>;
async function connection({entry,secret,google}:Credential,client:GoogleDesktop,valid:()=>void){
 if(entry.provider==='gmail'){
  const grant=await google(client,true);
  valid();
  if(!grant.read)throw Error('REAUTHORIZE');
  return grant.accessToken;
 }
 const imap=new ImapFlow(qqOptions(entry.email,secret).imap);
 imap.on('error',()=>imap.close());
 return imap;
}
async function lookup(cred:Credential,rounds:Round[],client:GoogleDesktop,valid:()=>void,signal:AbortSignal,includeSent:boolean){
 valid();
 const port=await connection(cred,client,valid);
 if(typeof port==='string')return gmailHints(port,rounds,fetch,valid,signal);
 const close=()=>port.close();
 signal.addEventListener('abort',close,{once:true});
 try{return await qqHints(port,rounds,valid,includeSent);}
 finally{signal.removeEventListener('abort',close);}
}
async function fetchOriginal(cred:Credential,h:SelectedHeader,client:GoogleDesktop,valid:()=>void){
 const port=await connection(cred,client,valid);
 return typeof port==='string'?gmailOriginal(h,port):qqOriginal(h,port);
}
type Result=ReplyCheck['results'][number];
export function replies(root:RootCommands,book:ReturnType<typeof accounts>,client:GoogleDesktop,scan:typeof lookup=lookup,read:typeof fetchOriginal=fetchOriginal){
 const pending=new Map<string,{operations:Set<string>;scan:Promise<Scan>;controller:AbortController;readers:number}>();
 const area=localBusiness.get(root.assistant.policy);
 const records=root.dispatchDirectory;
 const selections=new Map<string,{item:ReplyHint;h:Header;round:Round;expires:number;revision:number}>();
 function project(workspace:string,item:ReplyHint,h:Header,moved:boolean):ReplyHint{
  if(item.blocked)return item;
  const last=records.latestReview(workspace,item.key);
  if(!last)return moved?{...item,matched:false,reason:'疑似跨目录或标识变化，请核对已收原信'}:item;
  if(last.fingerprint!==fingerprint(h))return {...item,blocked:true,matched:false,reason:'原信标识冲突，请在邮箱核对'};
  const {revision,action,at,reason,roundId}=last;
  const matched=action==='link'&&roundId===item.operation&&last.task===item.task;
  return {...item,matched,review:{revision,action,roundId,at,reason},
   reason:action==='exclude'?'已排除':matched?'已人工核实并关联':'已关联其他轮次'};
 }
 function purge(){
  for(const [key,value] of selections)if(value.expires<=Date.now())selections.delete(key);
  while(selections.size>256)selections.delete(selections.keys().next().value!);
 }
 function targets(w:string,id?:string){
  const groups=new Map<string,Round[]>();
  for(const task of id?[id]:records.sentTasks(w)){
   const view=root.collaboration.view(w,task);
   if(!id&&['done','terminated'].includes(view.item.status))continue;
   for(const {intent:i,outcome:o,registered} of records.sends(w,task)){
    if(!registered||o?.state!=='accepted')continue;
    const handoff=view.handoffs.find(h=>h.id===i.operationId);
    if(!handoff||!id&&['declined','expired','stopped','withdrawn','superseded'].includes(handoff.state.external))continue;
    const rounds=groups.get(i.account)??[];
    rounds.push({...(o.reference&&!o.manual?{serviceId:o.reference}:{}),
     closed:['done','terminated'].includes(view.item.status)||['declined','expired','stopped','withdrawn','superseded'].includes(handoff.state.external),
     account:i.account,task,operation:i.operationId,from:i.from,to:i.to,at:i.at,subject:i.subject,messageId:i.messageId,thread:o.thread??''});
    groups.set(i.account,rounds);
   }
  }
  return groups;
 }
 async function check(workspaceId:string,id?:string,signal?:AbortSignal,includeSent=false):Promise<ReplyCheck>{
  const at=new Date().toISOString(),results:Result[]=[];
  purge();
  const groups=targets(workspaceId,id);
  if(id)for(const [key,value] of selections)if(value.round.task===id)selections.delete(key);
  for(const [account,rounds] of groups){
   signal?.throwIfAborted();
   const {revision,accounts}=book.read();
   const original=accounts.find(a=>a.id===account&&a.active&&a.read&&rounds.every(r=>r.from===a.email));
   const scope=original?.provider==='gmail'?'Gmail 常规与垃圾邮件，不含已删除':original?'QQ 收件箱和垃圾邮件':'未查询';
   const result:Result={email:rounds[0]!.from,scope,state:'authorization',items:[]};
   results.push(result);
   if(!original)continue;
   const validate=()=>{if(book.read().revision!==revision)throw Error('REAUTHORIZE');};
   const prefix=account+':'+revision+':'+includeSent+':';
   const key=prefix+hash(JSON.stringify([workspaceId,rounds.map(r=>r.operation).sort()]));
   try{
    // A simultaneous task check can reuse the containing mailbox scan.
    // Only this request's own rounds participate in the response.
    let current=pending.get(key);
    if(current?.controller.signal.aborted)current=undefined;
    if(!current&&id)current=[...pending.entries()].find(([k,group])=>
     k.startsWith(prefix)&&!group.controller.signal.aborted&&rounds.every(r=>group.operations.has(r.operation)))?.[1];
    if(!current){
     const controller=new AbortController();
     const active=()=>{controller.signal.throwIfAborted();validate();};
     const job=(async()=>{
      const credential=await book.credential({workspaceId,expectedRevision:revision,operationId:randomUUID()},account);
      active();
      if(!credential.entry.read)throw Error('REAUTHORIZE');
      const items:Header[]=[];
      const coverage=new Set<string>();
      let partial=false;
      for(let i=0;i<rounds.length;i+=8){
       active();
       const batch=await scan(credential,rounds.slice(i,i+8),client,active,controller.signal,includeSent);
       if(batch.scope)coverage.add(batch.scope);
       items.push(...batch.items);partial||=batch.partial;
      }
      return {items,partial,scope:[...coverage].join('；')};
     })().finally(()=>{if(pending.get(key)?.controller===controller)pending.delete(key);});
     current={operations:new Set(rounds.map(r=>r.operation)),scan:job,controller,readers:0};
     pending.set(key,current);
    }
    const group=current;
    group.readers++;
    const leave=()=>{if(!--group.readers)group.controller.abort();};
    signal?.addEventListener('abort',leave,{once:true});
    let found:Scan;
    try{found=await group.scan;}
    finally{
     signal?.removeEventListener('abort',leave);
     if(!signal?.aborted)group.readers--;
    }
    signal?.throwIfAborted();
    validate();
    if(found.scope)result.scope=found.scope;
    const byKey=new Map(found.items.map(h=>[hash(account+':'+h.key),h]));
    const moved=records.priorMessages(workspaceId,account);
    result.items=associate(rounds,found.items,records.knownMessageIds(workspaceId)).map(item=>{
     const h=byKey.get(item.key)!;
     const round=rounds.find(r=>r.operation===item.operation)!;
     if(id||area)selections.set(item.key+item.operation,{item,h,round,expires:Date.now()+600000,revision});
     return project(workspaceId,item,h,moved(h.messageId,item.key));
    });
    purge();
    result.state=found.partial?'partial':'checked';
    if(area&&!found.partial)for(const item of result.items){
     signal?.throwIfAborted();
     await collect(workspaceId,item);
    }
   }catch(e){
    signal?.throwIfAborted();
    const code=e instanceof Error?e.message:'';
    if(code==='RATE_LIMIT'&&e instanceof Error&&'retryAt' in e&&typeof e.retryAt==='string'&&Number.isFinite(Date.parse(e.retryAt))){
     result.retryAt=new Date(e.retryAt).toISOString();
    }
    result.state=code==='RATE_LIMIT'?'limited':['IDENTITY_MISMATCH','SEND_DENIED','REAUTHORIZE','REVISION_CONFLICT'].includes(code)||
     !!(e&&typeof e==='object'&&'authenticationFailed' in e&&e.authenticationFailed)?'authorization':'failed';
   }
  }
  return {at,results};
 }
 function choose(workspace:string,task:string,operation:string,key:string){
  purge();
  const chosen=selections.get(key+operation);
  if(!chosen||chosen.round.task!==task||chosen.round.operation!==operation||chosen.item.key!==key||
   book.read().revision!==chosen.revision)throw Error('CHECK_ORIGINAL');
  const rounds=targets(workspace,task).get(chosen.round.account)??[];
  if(!rounds.some(r=>r.operation===operation&&!r.closed))throw Error('CHECK_ORIGINAL');
  return chosen;
 }
 function review(task:string,input:ReplyDecision){
  const {item,h}=choose(input.workspaceId,task,input.roundId,input.key);
  if(input.action==='link'&&(item.blocked||h.automatic||h.to.length!==1||!h.messageId))throw Error('CHECK_ORIGINAL');
  const last=records.latestReview(input.workspaceId,input.key);
  if(last&&last.fingerprint!==fingerprint(h))throw Error('CHECK_ORIGINAL');
  records.review(input,task,fingerprint(h),hash(h.messageId));
  return project(input.workspaceId,item,h,false);
 }
 async function receive(workspaceId:string,task:string,operation:string,key:string){
  const chosen=choose(workspaceId,task,operation,key);
  const {h,round,revision,item}=chosen;
  const hint=project(workspaceId,item,h,records.priorMessages(workspaceId,round.account)(h.messageId,item.key));
  if(!hint.matched||h.automatic)throw Error('CHECK_ORIGINAL');
  const selected:SelectedHeader=hint.review?{...h,independentlyVerified:true}:h;
  const validate=()=>{
   if(choose(workspaceId,task,operation,key)!==chosen||Date.now()>=chosen.expires||book.read().revision!==revision||
    records.latestReview(workspaceId,key)?.revision!==hint.review?.revision)throw Error('REAUTHORIZE');
  };
  validate();
  const cred=await book.credential({workspaceId,expectedRevision:revision,operationId:randomUUID()},round.account);
  if(!cred.entry.read||cred.entry.email!==round.from)throw Error('REAUTHORIZE');
  validate();
  const raw=await read(cred,selected,client,validate);
  validate();
  const value=await decodeOriginal(selected,raw);
  validate();
  return {raw,selected,value,validate};
 }
 // Matching is rechecked on the complete message before any bytes reach disk.
 // Retaining evidence does not register a delivery or alter the task.
 async function collect(workspace:string,item:ReplyHint){
  if(!area||!item.matched||item.blocked)return;
  const {task,operation,key}=item;
  try{
   const prior=saved(workspace,task).find(a=>a.key===key);
   if(prior){
    if(prior.operation!==operation)throw Error('CONFLICT');
    const value=await stored(workspace,task,key);
    if(value.identityConflict)throw Error('CONFLICT');
    item.archived=true;item.files=value.files.map(f=>f.sha256);return;
   }
   const {raw,selected,value,validate}=await receive(workspace,task,operation,key);
   if(!value.files.length)return;
   const version=root.collaboration.handoff(workspace,task,operation).handoff.snapshot.brief.version;
   await records.archive.save(workspace,task,operation,key,version,selected,raw,value,validate);
   item.archived=true;item.files=value.files.map(f=>f.sha256);
   if(!await area.download(task,key,value.digest))throw Error('PENDING');
  }catch{item.reason+=' · 附件保存待核对';}
 }
 async function original(workspace:string,task:string,round:string,key:string){
  return (await receive(workspace,task,round,key)).value;
 }
 const {saved,stored,part}=records.archive;
 async function save(workspace:string,task:string,round:string,key:string,digest:string){
  const archived=saved(workspace,task).find(a=>a.key===key);
  if(archived){
   if(archived.operation!==round||archived.digest!==digest)throw Error('CHECK_ORIGINAL');
   return stored(workspace,task,key);
  }
  const {raw,selected,value,validate}=await receive(workspace,task,round,key);
  if(value.digest!==digest)throw Error('CHECK_ORIGINAL');
  const version=root.collaboration.handoff(workspace,task,round).handoff.snapshot.brief.version;
  return records.archive.save(workspace,task,round,key,version,selected,raw,value,validate);
 }
 return {check,collect,original,review,save,saved,stored,part};
}
