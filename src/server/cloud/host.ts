import type {CheckRelease} from './provision-store.ts';
import {canonicalJson} from '../../shared/canonical-json.ts';
import {record} from '../../shared/cloud-knowledge.ts';
import {provisionHost} from './provision-host.ts';
import {parseStrictJson} from '../json-input.ts';
import {createHash} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {hostCredential} from '../host-credential.ts';
import {isIdentity,type CloudRequest,type CloudRoute,type CloudState,type CloudView} from '../../shared/cloud.ts';
import {RootCommandError,type RootCommands} from '../root-commands.ts';
import {RequestError,body,json} from '../collaboration-http.ts';

interface Route {public:CloudRoute;credential:ReturnType<typeof hostCredential>}
function directory(env:NodeJS.ProcessEnv){
 const routes=new Map<string,Route>(),files=new Set<string>();
 try{
  const list:unknown=parseStrictJson(Buffer.from(env.AURORA_CLOUD_CONNECTIONS??'[]'));
  if(!Array.isArray(list)||list.length>32)throw Error();
  for(const entry of list){
   if(!isIdentity(entry)||!('file' in entry)||!('address' in entry))throw Error();
   const {account,space,grant,address,file}=entry;
   if(typeof file!=='string'||typeof address!=='string'||file===env.AURORA_OPENAI_CREDENTIAL_FILE||
      file===env.AURORA_COMPATIBLE_CREDENTIAL_FILE||address.length>512)throw Error();
   const u=new URL(address);
   if(u.username||u.password||u.search||u.hash||!/^\/(?:[\w-]+\/)*[\w-]*$/u.test(u.pathname)||
      !(u.protocol==='https:'||u.protocol==='http:'&&u.hostname==='127.0.0.1'))throw Error();
   const base=u.href.replace(/\/$/u,'');
   if(base!==address.replace(/\/$/u,''))throw Error();
   const key=createHash('sha256').update(JSON.stringify([base,account,space,grant])).digest('hex');
   if(routes.has(key)||files.has(file))throw Error();
   files.add(file);
   routes.set(key,{public:{account,space,grant,address:base,key},credential:hostCredential(file,key,base)});
  }
 }catch{routes.clear();}
 return routes;
}
async function verify(route:Route):Promise<CloudState>{
 const {address,key,account,space,grant}=route.public;
 let secret:string;
 try{
  secret=route.credential.read(key,address);
  if(!/^[0-9a-f]{64}$/u.test(secret))return 'credential';
 }catch{return 'credential';}
 const abort=new AbortController();
 const timer=setTimeout(()=>abort.abort(),6000);
 try{
  const r=await fetch(address+'/v1/identity',{redirect:'error',signal:abort.signal,cache:'no-store',
   headers:{Authorization:'Bearer '+secret,Accept:'application/json'}});
  if(r.status===401||r.status===403)return 'denied';
  if(r.status!==200||!r.body||r.headers.get('content-type')?.split(';')[0]!=='application/json')return 'unavailable';
  const parts:Uint8Array[]=[];let length=0;
  for await(const bytes of r.body){length+=bytes.length;if(length>2048)return 'unavailable';parts.push(bytes);}
  const data=parseStrictJson(Buffer.concat(parts));
  if(!isIdentity(data)||!('contract' in data)||data.contract!=='aurora.cloud-identity/1')return 'unavailable';
  return data.account===account&&data.space===space&&data.grant===grant?'verified':'mismatch';
 }catch{return 'unavailable';}finally{clearTimeout(timer);abort.abort();}
}
export function cloudHost(commands:RootCommands,workspaceId:string,actorId:string,env:NodeJS.ProcessEnv){
 const routes=directory(env),store=commands.cloud;
 let verifiedRevision=0;
 function view():CloudView{
  const current=store.current();
  return {contract:'aurora.cloud-view/1',workspaceId,actorId,current,
   verifiedNow:!!current&&current.state==='verified'&&current.revision===verifiedRevision,
   routes:[...routes.values()].map(r=>r.public)};
 }
 async function execute(input:CloudRequest){
  const previous=store.original(input);
  if(previous)return previous;
  const prior=store.baseline(input),route=routes.get(input.target);
  if(input.action==='save'&&!route)throw new RequestError(400,'INVALID_INPUT');
  const state=input.action==='disconnect'?'disconnected':input.action==='save'?'saved':route?await verify(route):'credential';
  const receipt=store.record(input,route?.public??prior!.route,state);
  if(['denied','credential','mismatch'].includes(state))commands.provision.forget(receipt.route.key);
  verifiedRevision=receipt.state==='verified'?receipt.revision:0;
  if(verifiedRevision&&commands.provision.history().some(op=>op.route===receipt.route.key&&(op.phase==='unknown'||op.phase==='retry'))){
   await provision.sync(receipt.route.key).catch(()=>{/* Original requests remain visible for manual reconciliation. */});
  }
  return receipt;
 }
 // Explicit receiving-side decisions only. Never take policy from package metadata or browser input.
 const allowed=new Set<string>();
 try{
  const list:unknown=parseStrictJson(Buffer.from(env.AURORA_CLOUD_RELEASES??'[]'));
  if(!Array.isArray(list))throw Error();
  for(const entry of list){
   if(!record(entry)||typeof entry.basis!=='string'||!entry.basis.trim())throw Error();
   const {basis,...bound}=entry;
   allowed.add(canonicalJson(bound));
  }
 }catch{allowed.clear();}
 const checked:CheckRelease=(route,{scope,excerpt,fingerprint,access})=>allowed.has(canonicalJson({
  actorId,route,fingerprint,scope,access,excerptSha256:createHash('sha256').update(excerpt).digest('hex')}));
 const provision=provisionHost(commands.provision,workspaceId,actorId,view,checked,async(key,path,payload,signal)=>{
  const route=routes.get(key);
  if(!route)throw new RequestError(409,'REVISION_CONFLICT');
  const {address}=route.public;
  const revision=store.current()?.revision;
  function invalidate(){
   const current=store.current();
   if(current?.route.key===key&&current.revision===revision){
    verifiedRevision=0;
    commands.provision.forget(key);
   }
  }
  let secret:string;
  try{
   secret=route.credential.read(key,address);
   if(!/^[0-9a-f]{64}$/u.test(secret))throw Error();
  }catch{invalidate();throw new RequestError(403,'FORBIDDEN');}
  const response=await fetch(address+path,{redirect:'error',cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000),
   headers:{Authorization:'Bearer '+secret,Accept:'application/json','Content-Type':'application/json'},
   ...(payload?{method:'POST',body:JSON.stringify(payload)}:{})});
  if(response.status===401||!payload&&response.status===403)invalidate();
  if(!response.body||response.headers.get('content-type')?.split(';')[0]!=='application/json')throw new RequestError(503,'UNAVAILABLE');
  let size=0;const parts:Uint8Array[]=[];
  for await(const chunk of response.body){size+=chunk.length;if(size>8*1024*1024)throw new RequestError(503,'UNAVAILABLE');parts.push(chunk);}
  return {status:response.status,data:parseStrictJson(Buffer.concat(parts))};
 });
 async function handle(req:IncomingMessage,res:ServerResponse){
  if(req.url==='/api/workspace/provision'||req.url==='/api/workspace/preview')return provision.handle(req,res);
  if(req.url!=='/api/workspace/cloud')return false;
  try{
   if(req.method==='GET')json(res,200,view());
   else if(req.method==='POST')json(res,200,await execute(await body(req) as unknown as CloudRequest));
   else throw new RequestError(405,'INVALID_METHOD');
  }catch(e){
   const code=e instanceof RequestError||e instanceof RootCommandError?e.code:'UNAVAILABLE';
   const status=e instanceof RequestError?e.status:code==='FORBIDDEN'?403:code==='INVALID_INPUT'?400:code.endsWith('CONFLICT')?409:503;
   json(res,status,{contract:'aurora.error/1',error:{code,message:'Cloud operation unavailable.'}});
  }
  return true;
 }
 function state():'not_configured'|'configured'|'identity_verified'{
  const {current,verifiedNow}=view();
  return !current||current.state==='disconnected'?'not_configured':verifiedNow?'identity_verified':'configured';
 }
 return {handle,view,state};
}
