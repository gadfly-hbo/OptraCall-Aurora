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
  verifiedRevision=receipt.state==='verified'?receipt.revision:0;
  return receipt;
 }
 async function handle(req:IncomingMessage,res:ServerResponse){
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
