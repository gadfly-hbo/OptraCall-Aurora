import {isPage,isQuery} from '../../shared/cloud-read.ts';
import {identifier} from '../../shared/cloud.ts';
import {runSemanticWorker} from '../semantic-worker.ts';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {RequestError,body,json} from '../collaboration-http.ts';
import {RootCommandError,type RootCommands} from '../root-commands.ts';
import type {CloudIdentity,CloudView} from '../../shared/cloud.ts';
import {exact,record,uuid,isAck,isCatalogue,validPlan,type ProvisionView,type ProvisionOperation} from '../../shared/cloud-knowledge.ts';
import {checksum} from './publications.ts';

import type {CheckRelease} from './provision-store.ts';
type Remote=(key:string,path:string,payload?:object,signal?:AbortSignal)=>Promise<{status:number;data:unknown}>;
const conflict=()=>new RequestError(409,'REVISION_CONFLICT');
const invalid=()=>new RequestError(400,'INVALID_INPUT');
export function provisionHost(store:RootCommands['provision'],w:string,a:string,connection:()=>CloudView,checked:CheckRelease,remote:Remote){
 const active=new Set<string>();
 let checkedRevision=0;
 const path='/v1/knowledge/'+w;
 function current(){
  const v=connection();
  return {verified:v.verifiedNow,route:v.current&&v.current.state!=='disconnected'?v.current.route:null,revision:v.current?.revision??0};
 }
 function view():ProvisionView{
  const {verified,route,revision}=current();
  const operations=store.history(),catalogue=route?store.catalogue(route.key):null;
  const expired=catalogue?.publications.some(p=>p.active.length&&p.access.expiresAt&&Date.parse(p.access.expiresAt)<=Date.now());
  return {contract:'aurora.provision/1',workspaceId:w,actorId:a,route:route?.key??null,verified,
   stale:!!expired||!verified||!catalogue||revision!==checkedRevision||operations.some(o=>o.route===route?.key&&
    (o.phase==='unknown'||o.phase==='retry'||(o.receipt?.sequence??0)>(catalogue?.sequence??0))),
   catalogue,operations,inFlight:[...active]};
 }
 function authorize(key:string){
  const {verified,route,revision}=current();
  if(!route||!verified||route.key!==key)throw conflict();
  const {account,space,grant}=route;
  return {revision,identity:{account,space,grant}};
 }
 function same(p:CloudIdentity,identity:CloudIdentity){return checksum(p)===checksum(identity);}
 async function refresh(key:string){
  const {revision,identity}=authorize(key);
  const {status,data}=await remote(key,path);
  if(status!==200||!isCatalogue(data)||data.workspaceId!==w||!same(data.identity,identity))throw new RequestError(503,'UNAVAILABLE');
  if(authorize(key).revision!==revision)throw conflict();
  for(const op of store.history()){
   if(op.route!==key||!op.receipt)continue;
   if(op.receipt.sequence>data.sequence)throw conflict();
   if(op.selection.action==='publish'){
    const s=op.selection,row=data.publications.find(p=>p.id===op.operationId);
    if(!row||row.assetId!==op.assetId||row.fingerprint!==s.fingerprint||row.version!==s.version||
     row.scope!==s.scope||checksum(row.access)!==checksum(s.access)||row.actorId!==op.receipt.actorId)throw conflict();
   }else for(const expected of op.selection.expected){
    const row=data.publications.find(p=>p.id===expected.id);
    if(!row||row.assetId!==op.assetId||expected.subjects.some(id=>!row.withdrawn.includes(id)))throw conflict();
   }
  }
  store.update(key,data);checkedRevision=revision;
 }
 function accept(op:ProvisionOperation,value:unknown,identity:CloudIdentity){
  if(!isAck(value)||value.workspaceId!==w||!same(value.identity,identity)||value.actorId!==checksum([w,a])||
     value.action!==op.action||value.assetId!==op.assetId||value.operationId!==op.operationId||value.digest!==op.digest||
     op.action==='publish'&&(value.affected.length!==1||value.affected[0]!==op.operationId))return;
  if(op.selection.action==='withdraw'&&checksum(op.selection.expected.map(r=>r.id))!==checksum(value.affected))return;
  store.mark(op,'confirmed','',value);
 }
 async function processOne(op:ProvisionOperation,queryOnly=false){
  const key=op.route,{identity}=authorize(key),id=op.operationId;
  if(active.has(id))throw conflict();
  active.add(id);
  try{
   if(op.phase==='unknown'||op.phase==='retry'){
    const {status,data}=await remote(key,path+'/'+id);
    if(status!==200||!record(data)||data.contract!=='aurora.original-publication/1'||data.workspaceId!==w||
     data.operationId!==id||!record(data.identity)||checksum(data.identity)!==checksum(identity))return;
    if(data.item!==null){accept(op,data.item,identity);return;}
    if(op.phase==='unknown'){store.mark(op,'retry','原服务尚未查到结果，只能使用同一操作重试。');return;}
    if(queryOnly)return;
    authorize(key);
   }
   if(op.phase!=='queued'&&op.phase!=='blocked'&&op.phase!=='retry')throw conflict();
   const history=store.history();
   if(op.dependency&&history.slice(history.findIndex(x=>x.operationId===id)+1).some(x=>
     x.assetId===op.assetId&&x.route===key&&['queued','unknown','blocked','retry'].includes(x.phase))){
    store.mark(op,'blocked','先核对同一知识的前一项操作。');return;
   }
   let change;
   try{change=store.prepare(op,checked);}catch(e){
    if(!(e instanceof RootCommandError))throw e;
    store.mark(op,op.phase==='retry'?'unknown':'blocked','原版、来源、授权或交接资格变化，请核对。');return;
   }
   if(!same(change.identity,identity))throw conflict();
   const sent=store.mark(op,'unknown','已尝试发送，请先核对原结果。');
   const {status,data}=await remote(key,'/v1/knowledge',change);
   if(status===200)accept(sent,data,identity);
   else if(record(data)&&data.error==='REJECTED'&&[403,400,409].includes(status))
    store.mark(sent,'failed',status===409?'授权顺序或范围已变化，请重新准备。':'服务拒绝该范围或主体，请核对。');
  }finally{active.delete(id);}
 }
 async function sync(key:string){
  const {revision}=authorize(key);
  for(const op of store.history().reverse()){
   if(op.route===key&&(op.phase==='unknown'||op.phase==='retry')&&!active.has(op.operationId))await processOne(op,true);
  }
  try{await refresh(key);}catch(e){if(current().revision===revision)checkedRevision=0;throw e;}
 }
 async function index(op:ProvisionOperation){
  const key=op.route,{identity,revision}=authorize(key);
  const publicationId=op.operationId;
  if(op.phase!=='confirmed'||op.action!=='publish'||active.has(publicationId))throw conflict();
  const current=store.catalogue(key)?.publications.find(row=>row.id===publicationId);
  if(!current?.active.length)throw conflict();
  const python=process.env.AURORA_SEMANTICA_PYTHON;
  if(!python)throw new RequestError(503,'UNAVAILABLE');
  active.add(publicationId);
  try{
   const change=store.prepare(op,checked);
   if(change.action!=='publish'||checksum(change.item)!==current.digest)throw conflict();
   const {name,conditions,terms}=change.item;
   const rows=[{key:publicationId,fields:{released:[name,conditions,...terms]},sources:[]}];
   const projection=await runSemanticWorker(python,JSON.stringify({release:true,rows,snapshot:null}),new AbortController().signal);
   if(authorize(key).revision!==revision)throw conflict();
   store.prepare(op,checked);
   const {status,data}=await remote(key,'/v1/knowledge/index',
    {workspaceId:w,identity,publicationId,watermark:current.digest,projection});
   if(status!==200||!record(data)||data.publicationId!==publicationId||data.watermark!==current.digest||data.version!=='0.7.0')throw conflict();
   await refresh(key);
  }finally{active.delete(publicationId);}
 }
 async function act(x:Record<string,unknown>){
  if(x.workspaceId!==w||x.actorId!==a||typeof x.route!=='string')throw new RequestError(403,'FORBIDDEN');
  const key=x.route;
  if(validPlan(x)){
   const {route}=current();
   if(!route||route.key!==key)throw conflict();
   if(!store.catalogue(key))throw new RequestError(403,'FORBIDDEN');
   store.enqueue(x,route,checked);return;
  }
  if(x.action==='sync'&&exact(x,'workspaceId actorId action route'))return sync(key);
  if(!exact(x,'workspaceId actorId action route operationId')||!uuid(x.operationId))throw invalid();
  const op=store.get(x.operationId);
  if(op.route!==key)throw conflict();
  if(x.action==='index')return index(op);
  if(x.action==='cancel'){
   if(!['queued','blocked'].includes(op.phase))throw conflict();
   store.mark(op,'cancelled');return;
  }
  if(x.action!=='continue')throw invalid();
  await processOne(op);
  try{await refresh(key);}catch{checkedRevision=0;}
 }
 async function handle(req:IncomingMessage,res:ServerResponse){
  try{
   if(req.url==='/api/workspace/preview'){
    if(req.method!=='POST')throw new RequestError(405,'INVALID_METHOD');
    const input=await body(req,32768);
    if(input.workspaceId!==w||input.actorId!==a||typeof input.route!=='string'||!isQuery(input.query)||
       input.subject!==null&&!identifier(input.subject))throw invalid();
    const {route,query,subject}=input,first=authorize(route);
    const signal=new AbortController();
    res.once('close',()=>signal.abort());
    const {status,data}=await remote(route,'/v1/preview',{workspaceId:w,subject,query},signal.signal);
    if(authorize(route).revision!==first.revision)throw conflict();
    if(status!==200||!record(data)||checksum(data.identity)!==checksum(first.identity)||!isPage(data.page)||
       data.page.workspaceId!==w||data.page.subject!==subject||!Array.isArray(data.tools)||
       data.tools.join(',')!=='knowledge_search,knowledge_resolve,knowledge_read,knowledge_relations')throw new RequestError(503,'UNAVAILABLE');
    const known=store.catalogue(route);
    if(data.page.rows.some(row=>!known?.publications.some(p=>p.id===row.publicationId&&p.assetId===row.assetId&&p.version===row.version&&
     p.scope===row.scope&&p.digest===row.watermark&&(subject===null||p.access.subjects.includes(subject))&&
     (!query.assetId||query.assetId===p.assetId)&&(!query.publicationId||query.publicationId===p.id&&query.version===p.version))))throw conflict();
    json(res,200,data.page);return;
   }
   if(req.method==='POST')await act(await body(req,2097152));
   else if(req.method!=='GET')throw new RequestError(405,'INVALID_METHOD');
   json(res,200,view());
  }catch(e){
   const code=e instanceof RequestError||e instanceof RootCommandError?e.code:'UNAVAILABLE';
   const status=e instanceof RequestError?e.status:code==='FORBIDDEN'?403:code==='INVALID_INPUT'?400:
    code==='NOT_FOUND'?404:code.endsWith('CONFLICT')||code==='INVALID_STATE'?409:503;
   json(res,status,{contract:'aurora.error/1',error:{code,message:'Knowledge operation unavailable.'}});
  }
  return true;
 }
 return {handle,sync};
}
