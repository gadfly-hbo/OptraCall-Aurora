import type {AssistantAccess} from '../assistant-tools.ts';
import {assistantHandler} from './assistant.ts';
import {createManagementSessions,sessionKey} from './management.ts';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {body,json,RequestError} from '../collaboration-http.ts';
import {RootCommandError,type RootCommands} from '../root-commands.ts';
import type {CheckState,ModelAttempt,ModelOperation,ModelView,SaveModel} from '../../shared/model-settings.ts';
import {createDomain} from './domain.ts';
import {hostRoutes} from './routes.ts';
import {nativeManager,listRoutes,openRuntime,type BoundModel} from './sdk.ts';

const states:Record<string,Exclude<CheckState,'unknown'>>={
 BALANCE:'balance',ORGANIZATION:'organization',SUMMARY:'summary',PARAMETER:'parameter',AUTH:'auth',MODEL:'model',CREDENTIAL:'credential',NETWORK:'network',QUOTA:'quota',CANCELLED:'cancelled'
};
export function createPiHost(dataDir:string,workspaceId:string,actorId:string,settings:RootCommands['modelSettings'],env:NodeJS.ProcessEnv,commands?:AssistantAccess,planning?:import('../gsa-preview.ts').PlanningPort){
 const routes=hostRoutes(env);
 function capture():BoundModel{
  const saved=settings.read();
  const connection=routes.find(r=>r.provider===saved?.provider&&r.route===saved.route);
  if(!saved||!connection)throw Error('MODEL');
  const {provider,model,revision}=saved;
  return {provider,model,revision,connection,credential:connection.credential.read(provider,connection.baseUrl)};
 }
 const management=createManagementSessions(dataDir,workspaceId,actorId,capture);
 function processor(){
  const saved=settings.read();
  if(!saved)return '';
  const route=routes.find(r=>r.provider===saved.provider&&r.route===saved.route);
  if(!route)return '';
  // Only the digest enters the scope. A custom endpoint may change across restarts.
  return JSON.stringify([dataDir,saved.route,saved.provider,saved.model,saved.revision,route?.baseUrl]);
 }
 const assistant=commands&&assistantHandler({...commands,location(){
  const saved=settings.read(),r=routes.find(x=>x.route===saved?.route&&x.provider===saved.provider);
  if(!r)return '处理位置待配置';
  const url=new URL(r.baseUrl);
  return (['127.0.0.1','localhost','[::1]'].includes(url.hostname)?'本机服务 · ':'网络服务 · ')+url.host;
 },processor},workspaceId,actorId,management,planning);
 const checks=createDomain<string,BoundModel>({key:x=>x,capture,open:(_owner,config,ctx)=>openRuntime(config,ctx)});
 const ref=checks.ref(JSON.stringify([workspaceId,actorId]));
 let verified:string|undefined;
 async function view():Promise<ModelView>{
  const choices=await listRoutes(routes);
  const saved=settings.read(),active=checks.active(ref);
  return {contract:'aurora.model-view/1',workspaceId,actorId,routes:choices,saved,
   latest:saved?settings.latest(saved.revision):null,active:active?settings.attempt(active):null};
 }
 async function check(input:ModelOperation){
  const {operationId}=input;
  if(checks.port.busy(ref)&&!settings.attempt(operationId))throw new RequestError(409,'BUSY');
  const {dispatch}=settings.begin(input);
  if(!dispatch)return settings.attempt(operationId);
  verified=undefined;
  let usage:ModelAttempt['usage'];
  let state:Exclude<CheckState,'unknown'>;
  try{
   const result=await checks.port.start(ref,operationId,'OK');
   usage=result.usage;
   state=result.text.trim()==='OK'?'verified':'failed';
  }catch(error){
   if(error instanceof Error&&error.message==='CLEANUP_FAILED')throw new RequestError(503,'CLEANUP_FAILED');
   state=error instanceof Error?states[error.message]??'failed':'failed';
  }
  const result=settings.finish(operationId,state,usage);
  if(result.state==='verified')verified=operationId;
  return result;
 }
 async function handle(req:IncomingMessage,res:ServerResponse){
  if(assistant&&await assistant(req,res))return true;
  const path='/api/workspace/model';
  if(!req.url?.startsWith(path))return false;
  const action=req.url.slice(path.length);
  try{
   if(req.method==='GET'&&!action)json(res,200,await view());
   else if(req.method==='GET'&&/^\/attempt\/[a-f0-9-]{36}$/u.test(action)){
    const attempt=settings.attempt(action.slice(9));
    if(!attempt)throw new RequestError(404,'NOT_FOUND');
    json(res,200,attempt);
   }else if(req.method==='POST'){
    const data=await body(req);
    const input=data as unknown as ModelOperation;
    if(input.workspaceId!==workspaceId||input.actorId!==actorId||typeof input.operationId!=='string')throw new RequestError(400,'INVALID_INPUT');
    if(action==='/save'){
     const save=input as SaveModel;
     const route=(await listRoutes(routes)).find(x=>x.provider===save.provider&&x.route===save.route);
     if(!route?.models.some(m=>m.id===save.model))throw new RequestError(400,'INVALID_INPUT');
     json(res,200,settings.save(save));
    }else if(action==='/check')json(res,200,await check(input));
    else if(action==='/stop'){
     if(Object.keys(data).sort().join()!=='actorId,expectedRevision,operationId,workspaceId'||
        settings.attempt(input.operationId)?.revision!==input.expectedRevision||
        !await checks.port.stop(ref,input.operationId))throw new RequestError(409,'NOT_ACTIVE');
     json(res,200,settings.attempt(input.operationId));
    }else throw new RequestError(404,'NOT_FOUND');
   }else throw new RequestError(405,'METHOD_NOT_ALLOWED');
  }catch(error){
   const code=error instanceof RootCommandError||error instanceof RequestError?error.code:'STORAGE_UNKNOWN';
   const status=error instanceof RequestError?error.status:code==='INVALID_INPUT'?400:code.endsWith('_CONFLICT')?409:503;
   if(!res.headersSent&&!res.destroyed)json(res,status,{contract:'aurora.error/1',error:{code,message:'Model operation unavailable.'}});
   req.resume();
  }
  return true;
 }
 return {handle,management,processor,draftView:assistant?.draftView,received:assistant?.received,changed:assistant?.changed,wake:assistant?.worker.wake,backup:{sessionKey,async validate(dir:string,id:string,file:string){await nativeManager(dir,id,file);}},async close(){
  assistant?.disconnect();
  assistant?.worker.close();
  const result=await Promise.allSettled([checks.close(),management.close()]);
  if(result.some(r=>r.status==='rejected'))throw Error('CLEANUP_FAILED');
 },get connected(){
  if(!verified)return false;
  const saved=settings.read();
  return !!saved&&settings.latest(saved.revision)?.operationId===verified&&
   routes.some(r=>r.route===saved.route&&r.provider===saved.provider&&r.credential.available());
 }};
}
export {teamService} from './team-agent.ts';
