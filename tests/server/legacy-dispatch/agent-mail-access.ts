import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {available,conflict,type Access,type AccessView,type ProjectUpdate,type Catalog,type Extra,type LocalReport,type ResourceType} from '../../../src/shared/agent-mail-access.ts';
import {announce,exchange,openLetter,resolveKey,sealLetter,type Link} from './agent-mail-link.ts';
import {join} from 'node:path';
import {projectGit} from './agent-mail-engineering-git.ts';
import type {Registration,ProjectReceipt} from '../../../src/shared/agent-mail-development.ts';
import {verifyGuest} from './agent-mail-guest.ts';
import type {FileRelease,Retained} from '../../../src/shared/agent-mail-access.ts';
import type {AgentChannel} from './market-github.ts';
import {releaseFile,type Exportable} from './agent-mail-release.ts';
import {checkDifferences,sandboxPlan} from './agent-mail-sandbox.ts';
import {deviceFile} from '../../../src/server/agent-mail-private.ts';
import {digest,ensure,uuid} from '../../../src/server/market-protocol.ts';
import {messageText,requireMail} from '../../../src/server/agent-mail-message.ts';
import {artifactBytes,registerSource,readReport,describe,type Source} from './agent-mail-resources.ts';
import type {DeviceKey} from './agent-mail-signature.ts';
import type {MailTransport} from './agent-mail-transport.ts';

type Tool='codex'|'qoder';
type Pair=Link&{role:'book'|'mini';from:string;to:string;since:number};
type RecordState={updates?:ProjectUpdate[];projects?:ProjectReceipt[];counts?:number[][];epoch?:string;scope:string;pair:DeviceKey;other?:string;catalog:Catalog;sources:Source[];
 releases?:FileRelease[];reports?:Exportable[];pending:Extra[];handled:string[];history:string[];message:string;requested:boolean};
// A switch of transport must never reset a disclosure budget.
export function recordDisclosure(root:string,prior:number[][],counts:number[]){
 const store=deviceFile<number[][]>(root,'disclosures');
 const rows=store.get()??[];
 for(const row of [...prior,counts]){
  if(rows.some(r=>JSON.stringify(r)===JSON.stringify(row)))continue;
  checkDifferences(rows,row);ensure(rows.length<100);rows.push(row);
 }
 store.set(rows);
}
const day=86400000;
export function validateAccess(c:Catalog,choice:Access,tool:Tool){
 ensure(choice&&Object.keys(choice).sort().join(',')===(choice.compute?'compute,':'')+'confirmed,'+(choice.development?'development,':'')+'mode,query,resources,serial,share'&&
  ['research','custom','analysis','development'].includes(choice.mode)&&choice.confirmed===true&&typeof choice.share==='boolean'&&
  typeof choice.query==='string'&&choice.query===choice.query.trim()&&Array.isArray(choice.resources)&&
  choice.resources.length<=12&&choice.resources.every(uuid));
 if(choice.compute)sandboxPlan(choice);
 const issue=conflict(c,choice,tool);requireMail(!issue,issue);
 const selected=available(c,choice);
 ensure(selected.filter(r=>r.kind==='output').length<=1);
}
export async function registerAccessSource(root:string,x:Record<string,unknown>):Promise<Source>{
 return x.kind==='project'?await (async()=>{
  const input=x.project as Registration;
  const project=await projectGit(input.repo).register(input);
  const label=await registerSource('mdn',x.label as string,'');
  return {...label,kind:'project' as const,project};
 })():x.kind==='guest'?await (async()=>{
  const location=join(root,'agent-mail-guest');
  const {label,id,revision}=await registerSource('mdn',x.label as string,'');
  return {label,id,revision,kind:'guest',enabled:true,files:[],identity:verifyGuest(location,null),location};
 })():await registerSource(x.kind as ResourceType,x.label as string,x.url as string);
}
export function accessService(root:string,transport:MailTransport,active:()=>Pair|undefined,enabled:()=>Tool[],epoch=()=>enabled().join('/')){
 const storage=deviceFile<RecordState>(root,'access');
 let state=storage.get();
 function local(){
  const link=active();ensure(link);
  const scope=digest(JSON.stringify([link.key.publicKey,link.peer,link.since,link.route,link.from,link.to]));
  if(state?.scope!==scope)state={scope,pair:exchange(),sources:[],catalog:{at:0,serial:0,resources:[],tools:[]},
   pending:[],handled:[],history:[],message:'',requested:false};
  const record=state;
  function guard(){
   const p=active();ensure(record===state&&p&&p.key===link!.key&&p.peer===link!.peer&&p.since===link!.since&&p.route===link!.route);
  }
  function save(){guard();storage.set(record);}
  return {link,record,guard,save};
 }
 function view():AccessView|undefined{
  if(!active())return;
  const {record:r,link}=local();
  const changed=link.role==='mini'&&!!r.catalog.at&&r.epoch!==epoch();
  return {updates:r.updates??[],projects:link.role==='mini'?r.projects??[]:[],releases:r.releases??[],reports:r.reports?.map(({notice,target,retained,...meta})=>({...meta,...(retained?{releasable:true}:{})}))??[],catalog:changed?{...r.catalog,at:0,tools:[]}:r.catalog,ready:!!r.other,requested:r.requested,history:r.history,message:changed?'工具或身份已变化，旧目录失效，请重新发布。':r.message,
   pending:r.pending.filter(x=>x.serial===r.catalog.serial&&x.until>Date.now()&&!r.handled.includes(x.request))};
 }
 const topic=(l:Link,kind:string,id:string)=>'Aurora '+kind+' '+digest([l.route,...[l.peer,l.key.publicKey].sort(),id].join('/')).slice(0,32);
 async function send(kind:string,id:string,value?:object){
  const {link,record:r,guard}=local();
  const subject=topic(link,kind,id);
  const hello=announce(link,r.pair);
  const body=value?hello+'.'+sealLetter(link,r.pair,r.other!,subject,value):hello;
  ensure(await transport.me()===link.from);
  await transport.send({subject,to:link.to,body,files:[]},guard);
  guard();
 }
 async function read<T>(kind:string,id='',since=0):Promise<T|undefined>{
  const {link,record:r,guard}=local();
  const subject=topic(link,kind,id);
  const rows=await transport.list('inbox',Math.max(link.since-1000,Date.now()-day,since-1000));
  for(const row of rows.filter(x=>x.subject===subject).slice(0,16)){
   const m=await transport.read(row.id);guard();
   if(m.from!==link.to||m.to.length!==1||m.to[0]!==link.from||m.subject!==subject||m.attachments.length)continue;
   try{
    const parts=messageText(m)?.trim().split('.');
    ensure(parts&&parts.length===(kind==='hello'?1:2));
    const other=resolveKey(link,parts[0]!);
    if(r.other&&other!==r.other)continue;
    if(kind==='hello')return other as T;
    const data=openLetter(link,r.pair,other,subject,parts[1]!);
    r.other=other;
    if(kind==='one'&&(Number((data as {until:number}).until)<=Date.now()||r.releases?.some(v=>v.offer.request===(data as {request:string}).request)))continue;
    return data as T;
   }catch{/* Unauthenticated messages cannot grant privileges. */}
  }
 }
 function log(msg:string){
  const {record:r,save}=local();
  r.history=[new Date().toISOString()+' · '+msg,...r.history].slice(0,50);save();
 }
 async function command(x:Record<string,unknown>){
  const {link,record:r,guard,save}=local();
  const book=link.role==='book';
  if(x.action==='link'){
   ensure(book);r.requested=true;r.message='已准备目录请求，发送状态待核。';save();
   await send('hello','');r.message='已发给配对端，请在 Mini 发布目录后收取。';save();return;
  }
  if(x.action==='addSource'||x.action==='toggleSource'){
   ensure(!book);
   if(x.action==='addSource'){
    requireMail(r.sources.length<24&&!r.sources.some(q=>q.label===x.label),'别名重复或资源已达 24 项。');
    const item=await registerAccessSource(root,x);
    guard();r.sources.push(item);
   }else{
    const item=r.sources.find(q=>q.id===x.selection);ensure(item);
    item.enabled=!item.enabled;item.revision=randomUUID();
   }
   r.catalog={serial:r.catalog.serial+1,at:0,resources:r.sources.map(describe),tools:enabled()};
   r.message='已在本机更新。请发布目录，再由 MacBook 收取。';save();return;
  }
  if(x.action==='catalog'){
   ensure(!book);
   const other=r.other??await read<string>('hello');
   guard();requireMail(other,'尚未收到配对端签名请求，请先在 MacBook 请求目录。');
   r.other=other;r.epoch=epoch();
   r.catalog={serial:r.catalog.serial+1,at:Date.now(),resources:r.sources.map(describe),tools:enabled()};
   r.message='发布状态待核。请先在发单端核实目录版本。';save();
   await send('directory','',r.catalog);r.message='加密目录已提交。发单端需收取新版本。';save();return;
  }
  if(x.action==='refreshAccess'){
   ensure(book&&r.requested);
   const c=await read<Catalog>('directory');guard();
   requireMail(c&&Array.isArray(c.resources)&&c.serial>=r.catalog.serial&&c.at>Date.now()-day,'暂无更新的有效目录，请在 Mini 发布后重试。');
   r.catalog=c;r.message='已核对配对端加密目录。';save();return;
  }
  if(x.action==='decide'){
   ensure(book&&r.other&&typeof x.allow==='boolean');
   const req=r.pending.find(e=>e.request===x.selection);
   ensure(req&&req.until>Date.now()&&!r.handled.includes(req.request)&&req.serial===r.catalog.serial);
   r.handled.push(req.request);r.message='决定提交状态待核，不自动重发。';save();
   await send('decision',req.request,{...req,allow:x.allow});
   r.message='决定已提交，执行以 Mini 的实际核验为准。';log((x.allow?'允许本次':'拒绝')+' · '+req.resource);return;
  }
  throw Error('ACCESS_ACTION');
 }
 function issue(choice:Access,notice:string,job:string,tool:Tool){
  const {link,record:r}=local();ensure(link.role==='book'&&r.other);
  validateAccess(r.catalog,choice,tool);
  return sealLetter(link,r.pair,r.other,'grant/'+notice,{choice,job,tool,at:r.catalog.at});
 }
 function resolve(raw:string,notice:string,job:string,tool:Tool){
  const {link,record:r,guard}=local();ensure(link.role==='mini'&&r.other);
  const obj=openLetter(link,r.pair,r.other,'grant/'+notice,raw) as {choice:Access;job:string;tool:Tool;at:number};
  ensure(obj.job===job&&obj.tool===tool&&obj.at===r.catalog.at);
  const {choice}=obj,serial=r.catalog.serial;
  validateAccess(r.catalog,choice,tool);
  const initial=r.sources.filter(x=>x.enabled&&choice.resources.includes(x.id));
  const canRead=(x:Source)=>choice.mode==='research'||initial.some(q=>['mdn','wiki','web'].includes(q.kind))?
   ['web','mdn','wiki'].includes(x.kind)&&!!(choice.query||x.kind==='web'):['file','folder'].includes(x.kind);
  const extra=choice.compute||choice.development?[]:r.sources.filter(x=>x.enabled&&canRead(x)&&!initial.includes(x));
  function check(){guard();ensure(r.catalog.serial===serial&&r.epoch===epoch()&&enabled().includes(tool)&&Date.now()-r.catalog.at<=day);}
  check();
  const asked=new Set<string>();
  let next=true;
  async function ask(resource:string,reason:string,signal:AbortSignal){
   check();signal.throwIfAborted();ensure(next&&!asked.has(resource)&&extra.some(x=>x.id===resource)&&typeof reason==='string'&&reason.length>0&&reason.length<=160);
   next=false;asked.add(resource);
   const request=randomUUID(),until=Date.now()+90000;
   const req:Extra={job,notice,request,resource,reason,until,serial,sequence:asked.size};
   await send('request',notice+'/'+req.sequence,req);log('已申请扩大范围 · '+resource);
   while(Date.now()<until){
    await wait(5000,undefined,{signal});check();
    const d=await read<Extra&{allow:boolean}>('decision',request,until-95000);
    check();signal.throwIfAborted();
    if(d&&d.sequence===req.sequence&&d.request===request&&d.notice===notice&&d.resource===resource&&d.job===job&&d.serial===serial&&d.until===until&&Date.now()<until){
     next=d.allow===true;
     log((d.allow===true?'本轮获准':'已拒绝')+' · '+resource);return d.allow===true;
    }
   }
   log('追加申请到期，未扩大权限。');return false;
  }
  function retain(name:string,body:string|Buffer,stage:boolean,target=''){
   check();
   const row={id:randomUUID(),name,notice,target,stage,...(choice.compute?{source:'Alpine 3.25.1 · '+choice.compute.engine+' · '+tool+' · r'+serial+' · '+notice.slice(0,8)}:{}),at:new Date().toISOString(),size:Buffer.byteLength(body),sha:digest(body)};
   r.reports=[row,...r.reports??[]].slice(0,100);local().save();
  }
  function disclose(counts:number[]){
   check();ensure(choice.compute?.visibility==='aggregate');
   const history=r.counts??=[];
   checkDifferences(history,counts);
   recordDisclosure(root,history,counts);
   if(!history.some(old=>old.every((n,i)=>n===counts[i]))){
    ensure(history.length<100);
    history.push(counts);
   }
   local().save();
  }
  return {choice,initial,extra,ask,check,log,retain,disclose};
 }
 async function requests(job:string,notice:string,after:number){
  const {link,record:r,guard,save}=local();
  ensure(link.role==='book');
  const previous=r.pending.filter(e=>e.notice===notice);
  if(previous.some(e=>!r.handled.includes(e.request)))return;
  const sequence=1+Math.max(0,...previous.map(e=>e.sequence));
  const q=await read<Extra>('request',notice+'/'+sequence,after);
  guard();
  if(q&&q.sequence===sequence&&!r.pending.some(e=>e.request===q.request)&&q.notice===notice&&q.job===job&&uuid(q.request)&&q.serial===r.catalog.serial&&q.until>Date.now()&&r.catalog.resources.some(x=>x.id===q.resource&&x.enabled)){
   r.pending=[q,...r.pending.filter(e=>e.until>Date.now()-day)].slice(0,128);save();
  }
 }
 function retained(value:Retained){
  const {link,record:r,save}=local();
  ensure(link.role==='mini');
  for(const item of r.reports??[])if(item.notice===value.notice&&item.target)item.retained=value;
  save();
 }
 async function release(ch:AgentChannel,x:Record<string,unknown>){
  const {link,record:r,save,guard}=local();
  await releaseFile(root,ch,{book:link.role==='book',guard,rows:r.releases??=[],reports:r.reports??[],read,send,
   save(message){r.message=message;save();},bytes(row){
    guard();const target=r.sources.find(s=>s.id===row.target);ensure(target);
    return artifactBytes(target,row.name,row.sha);
   }},x);
 }
 function report(id:unknown){
  const {link,record:r}=local();
  const item=r.reports?.find(x=>x.id===id);
  ensure(link.role==='mini'&&item);
  const destination=r.sources.find(x=>x.id===item.target);
  ensure(!item.target||destination?.enabled);
  if(destination&&(!item.name.endsWith('.md')||item.size>120000)){
   const b=artifactBytes(destination,item.name,item.sha);
   return {body:(/\.(md|csv)$/.test(item.name))?b.toString('utf8'):'摘要一致。请在已登记的目录中独立核对文件，勿启用宏或外部链接。'};
  }
  return {body:readReport(root,item.notice,item.name,item.sha,destination)};
 }
 function projects(){
  const {record,save,link}=local();ensure(link.role==='mini');
  return {rows:record.projects??=[],save};
 }
 async function projectUpdate(id:string,proof:string,phase:ProjectReceipt['phase'],message:string){
  const {link}=local();ensure(link.role==='mini'&&uuid(id)&&/^[a-f0-9]{64}$/.test(proof));
  await send('project',id,{id,proof,phase,message,at:Date.now()});
 }
 async function pollProject(id:string){
  const {link,record,save}=local();ensure(link.role==='book'&&uuid(id));
  const item=await read<ProjectUpdate>('project',id);
  if(!item)return;
  const list=record.updates??=[],old=list.find(x=>x.id===id);
  ensure(item.id===id&&/^[a-f0-9]{64}$/.test(item.proof)&&typeof item.message==='string'&&item.message.length<=300&&
   Number.isSafeInteger(item.at)&&item.at>=link.since&&item.at<Date.now()+30000);
  if(old&&(item.at<=old.at||item.proof!==old.proof))return;
  record.updates=[item,...list.filter(x=>x.id!==id)].slice(0,100);save();
 }
 return {registered:()=>active()?.role==='mini'?local().record.sources:[],
  previousCounts:()=>state?.counts??[],projectUpdate,pollProject,projects,view,command,issue,resolve,requests,report,retained,release};
}
