import {runtimeVersion,type Running} from './runtime-version.ts';
import {createBusiness,localBusiness} from './business.ts';
import {teamCopies} from './team-copies.ts';
import {teamService} from './pi/host.ts';
import type {TeamAuthority} from './team.ts';
import {startLink} from './link-host.ts';
import {accountHttp} from './dispatch-accounts-http.ts';
import {mountChannels} from './channel-host.ts';
import {restrictedAccess,type HostGrant,type Grant,type ReadGrant,type DecisionGrant} from './core-access.ts';
import {savedReportsHttp} from './saved-reports-http.ts';
import {backupHttp,backupRoute} from './backup-http.ts';
import {draftHttp} from './gsa-http.ts';
import {activate,generation,regular} from './workspace-generation.ts';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {lstatSync,readdirSync} from 'node:fs';
import {assistantAccess} from './assistant-tools.ts';
import {createPiHost} from './pi/host.ts';
import {createSemanticIndex} from './semantic-index.ts';
import {handleSemanticRequest} from './semantic-http.ts';
import {handleKnowledgeManagementRequest} from './knowledge-management-http.ts';
import {createKnowledgePackageHttp} from './knowledge-package-http.ts';
import {handleAcceptanceRequest} from './acceptance-http.ts';
import {handleKnowledgeSourceRequest} from './knowledge-source-http.ts';
import {handleDeliveryRequest} from './delivery-http.ts';
import {body as requestBody,handleCollaborationRequest,RequestError,json} from './collaboration-http.ts';
import {handleContentRequest} from './content-http.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { userInfo } from 'node:os';
import { API_ROUTES } from '../shared/contracts.ts';
import type { ApiErrorCode, ApiErrorResponse, HealthResponse, WorkspaceInfo, WorkspaceResponse } from '../shared/contracts.ts';
import { validateDataDirectory, validatePort } from './config.ts';
import { openWorkspaceStore, prepareWorkspaceRoot } from './storage.ts';
import { SCHEMA_VERSION } from './root-schema.ts';
import type { RootCommands } from './root-commands.ts';
import { handleManagementRequest, managementAccess } from './management-http.ts';
import { serveProductUi } from './ui-assets.ts';

declare const __AURORA_BUILD_COMMIT__: string;

export interface LocalHost {
  readonly origin: string;
  readonly workspace: WorkspaceInfo;
  /** Host-bound capability; HTTP exposes only explicitly supported management commands. */
  readonly management: RootCommands;
  readonly team?:ReturnType<typeof teamService>['bind'];
  readonly teamWork?:Pick<ReturnType<typeof teamService>,'wake'|'idle'>;
  readonly contents:ContentCommands;
  /** Private product launcher only. No HTTP maintenance endpoint. */
  recheckAfterUpdate():void;
  beginUpdate():{ready():boolean;resume():void};
  close(): Promise<void>;
}

// Only trusted composition has a LocalHost. Restricted consumers get the returned methods alone.
const activeHosts=new WeakMap<LocalHost,(authority:HostGrant<Grant>)=>Calls>();
type Calls=ReturnType<typeof restrictedAccess>;
export function bindRestricted(host:LocalHost,authority:HostGrant<ReadGrant>):Extract<Calls,{object:unknown}>;
export function bindRestricted(host:LocalHost,authority:HostGrant<DecisionGrant>):Extract<Calls,{decide:unknown}>;
export function bindRestricted(host:LocalHost,authority:HostGrant<Grant>){
  const active=activeHosts.get(host);
  if(!active)throw Error('Unknown local host.');
  return active(authority);
}

const health: HealthResponse = {
  contract: 'aurora.health/1',
  service: 'optracall-aurora-local',
  status: 'ok',
  runtime: { commit: typeof __AURORA_BUILD_COMMIT__ === 'string' ? __AURORA_BUILD_COMMIT__ : 'development' },
  storage: { state: 'ready', schemaVersion: SCHEMA_VERSION },
  integrations: {
    pi: { targetVersion: '1.10.0', state: 'not_connected' },
    semantica: { targetVersion: '0.7.0', state: 'not_connected' },
    cloudKnowledge: { state: 'not_configured' },
    externalExecution: { state: 'not_configured' },
  },
};

function sendJson(response: ServerResponse, status: number, value: HealthResponse | WorkspaceResponse | ApiErrorResponse): void {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

function sendError(response: ServerResponse, status: number, code: ApiErrorCode, message: string): void {
  sendJson(response, status, { contract: 'aurora.error/1', error: { code, message } });
}

function headerCount(request: IncomingMessage, name: string): number {
  let count = 0;
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    if (request.rawHeaders[index]?.toLowerCase() === name) count += 1;
  }
  return count;
}

export async function startLocalHost(options: { running?:Running; businessHome?:string; team?:TeamAuthority; linkDir?:string; dataDir: string; port?: number; host?: '127.0.0.1'; cloudEnvironment?:NodeJS.ProcessEnv; modelEnvironment?:NodeJS.ProcessEnv }): Promise<LocalHost> {
  const running=options.running;
  const version=runtimeVersion('aurora',running).build?.version;
  const dataDir = validateDataDirectory(options.dataDir);
  const port = validatePort(options.port ?? 4319);
  if (options.host !== undefined && options.host !== '127.0.0.1') throw new Error('Aurora local host must bind to 127.0.0.1.');
  const localUser = userInfo();
  const actor = { kind: 'local' as const, id: `local:${localUser.uid}`, name: localUser.username };
  function mount(path:string,epoch:string){
   const store=openWorkspaceStore(path);
   try{
    const dataDir=store.dataDir;
    const management = store.forActor(actor);
    const drafts=store.draftsForActor(actor,epoch,()=>generation(root).token);
    const business=options.businessHome?createBusiness(options.businessHome,root,store.workspace.id,management):undefined;
    if(business)localBusiness.set(management.assistant.policy,business);
    const pi=createPiHost(dataDir,store.workspace.id,actor.id,management.modelSettings,options.modelEnvironment??process.env,{...assistantAccess(management),drafts},
      {decisions:store.decisionsForActor(actor,epoch,()=>generation(root).token),goals:management.goals,
       duty:{self:management.selfCompletions.view,preview:management.collaboration.preview}});
    management.deliveries.observeReceipts(receipt=>{
     if(ready&&!stopping&&runtime.store===store&&store.available)
      void pi.received?.(receipt).catch(()=>{/* Receipt stands. Never retry automatically. */});
    });
    const receptions=store.receptionsForActor(actor);
    const {search,directory,version,sources}=management.knowledge;
    const semantic=createSemanticIndex({dir:dataDir,w:store.workspace.id,actor:actor.id,python:process.env.AURORA_SEMANTICA_PYTHON,
      current:():boolean=>ready&&!stopping&&runtime.store===store&&store.available,
      knowledge:{search,directory,version,sources:{verify:sources.verify}},
      receptions:{declaredSource:receptions.declaredSource,readDeclarations:receptions.readDeclarations}});
    const contents=store.contentsForActor(actor);
    const packages=store.packagesForActor(actor),handlePackages=createKnowledgePackageHttp(packages,store.workspace.id,receptions);
    const {cloud,legacy,legacyBusy}=mountChannels(store,actor,management,options.cloudEnvironment??process.env);
    const copies=teamCopies(root);
    const team=options.team&&teamService({...store.team,copies},store.workspace.id,
     ():string|null=>ready&&!stopping&&!exclusive&&!maintenance&&runtime.store===store&&store.available?token:null,
     options.team,pi.management,pi.processor,async run=>{
      requests++;try{return await run();}finally{leave();}
     });
    if(team){
     const write=management.acceptance.write;
     management.acceptance.write=async(...args)=>{
      const result=await write(...args);
      team.wake();
      return result;
     };
    }
    const {view,prepareReview,context,write,communicate}=management.acceptance;
    const acceptanceHttp={view,prepareReview,context,write,communicate};
    const deliveryHttp={list:management.deliveries.list,detail:management.deliveries.detail,caseFacts:management.deliveries.caseFacts,receive:management.deliveries.receive,repair:management.deliveries.repair};
    const knowledgeSourceHttp={read:management.knowledge.sources.read,directory:management.knowledge.sources.directory};
    const handleAccounts=accountHttp(management,store.workspace.id,actor.id,dataDir,process.env,store.rootDir,
      (id,to,epoch)=>runtime.store===store&&link?.allowsMail(id,to,epoch)===true);
    return {drafts,business,team,copies,work:store.linkForActor(actor,management),handleAccounts,acceptanceHttp,knowledgeSourceHttp,deliveryHttp,store,management,http:managementAccess(management),legacyBusy,legacy,cloud,pi,semantic,contents,handlePackages};
   }catch(error){store.close();throw error;}
  }
  // A restored generation belongs to its parent, including while it is being prepared.
  if(dataDir.split('/').some(part=>/^restored-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(part))){
    throw Error('Open the workspace root, not a restored generation.');
  }
  const root=prepareWorkspaceRoot(dataDir);
  if(lstatSync(root).uid!==localUser.uid)throw Error('Unverified workspace owner.');
  const leasePath=join(root,'host-lease.sqlite');
  if(lstatSync(leasePath,{throwIfNoEntry:false})&&regular(leasePath).uid!==localUser.uid){
    throw Error('Unverified lease owner.');
  }
  const lease=new DatabaseSync(leasePath);
  let runtime:ReturnType<typeof mount>,token:string;
  try{
    // Same SQLite transaction as prior Hosts. Never infer ownership from a port or unlink a lock.
    lease.exec('BEGIN IMMEDIATE');
    regular(leasePath);
    if(lstatSync(join(root,'launcher','operation.lock','handoff'),{throwIfNoEntry:false}))throw Error('Workspace updating.');
    const active=generation(root);
    token=active.token;
    const file=lstatSync(join(active.dir,'aurora.sqlite'),{throwIfNoEntry:false});
    if(lstatSync(active.dir).uid!==localUser.uid||file&&file.uid!==localUser.uid){
      throw Error('Unverified workspace owner.');
    }
    if(token){
      if(lstatSync(join(active.dir,'host-lease.sqlite'),{throwIfNoEntry:false})){
        throw Error('Unverified generation owner.');
      }
    }else if(!file){
      // The macOS launcher prepares its own operation directory even on first start.
      const initial=new Set(['launcher','.DS_Store','host-lease.sqlite','host-lease.sqlite-journal']);
      // A Host credential may have been provisioned before first launch. Never read its contents here.
      const env=options.modelEnvironment??process.env;
      for(const name of readdirSync(root)){
        if(initial.has(name))continue;
        const path=join(root,name);
        if((path===env.AURORA_OPENAI_CREDENTIAL_FILE||path===env.AURORA_COMPATIBLE_CREDENTIAL_FILE)
          &&regular(path).uid===localUser.uid)continue;
        throw Error('Missing workspace database.');
      }
    }
    runtime=mount(root,token);
    runtime.copies.sweep();
  }catch(error){lease.close();throw error;}
  const backup=backupHttp(root);
  let requests=0,exclusive=false,stopping=false,ready=false;
  let maintenance:symbol|undefined,drained:(()=>void)|undefined;
  function leave(){
   requests--;
   if(!requests)drained?.();
  }
  function runnerFree(){return [root,runtime.store.dataDir].every(dir=>!lstatSync(join(dir,'agent-mail-runner','active'),{throwIfNoEntry:false}));}
  function beginUpdate(){
   if(!ready||stopping||exclusive||maintenance||!runtime.store.available)throw Error('Workspace busy.');
   const ticket=maintenance=Symbol();
   return {
    ready:()=>maintenance===ticket&&!stopping&&!exclusive&&!requests&&runtime.store.available&&
     !runtime.legacyBusy()&&
     runnerFree(),
    resume(){
     if(maintenance!==ticket||stopping)return;
     maintenance=undefined;
    }
   };
  }
  async function retire(old:typeof runtime){
   // A synchronous cleanup failure must not skip the remaining components.
   const results=await Promise.allSettled([
    ()=>old.semantic.close(),()=>old.pi.close()
   ].map(async close=>close()));
   if(results.some(r=>r.status==='rejected'))console.warn('Prior workspace cleanup incomplete.');
   try{old.business?.close();old.store.close();}catch{console.warn('Prior workspace handle retained.');}
  }
  async function switchTo(path:string,id:string){
   if(stopping||requests!==1||runtime.legacyBusy()||!runnerFree())throw new RequestError(503,'BUSY');
   const next=mount(path,id),old=runtime;
   let durable:boolean;
   try{
    if(next.store.workspace.id!==old.store.workspace.id)throw Error('Workspace changed');
    durable=activate(root,old.store.dataDir,id);
   }catch(error){
    let actual:string|undefined;
    try{actual=generation(root).dir;}catch{/* Preserve both directories until verified. */}
    if(actual!==path){
     if(actual!==old.store.dataDir){
      ready=false;
     }
     await retire(next);
     throw error;
    }
    durable=false;
   }
   // Publish authority before retiring the old components. No callback from
   // the previous generation may commit a result into the new one.
   runtime=next;token=id;runtime.business?.folders.sync();
   old.copies.close();next.copies.sweep();
   await retire(old);
   return durable;
  }
  let link:Awaited<ReturnType<typeof startLink>>|undefined;
  let linkOrigin='',opening:Promise<void>|undefined,reason='LINK_UNAVAILABLE';
  function ensureLink(){
    const dir=options.linkDir;
    if(!dir||link||stopping)return;
    return opening??=startLink(dir,()=>{
      if(!ready||stopping||maintenance||exclusive||!runtime.store.available)throw Error('BUSY');
      const workspace=runtime.store.workspace.id;
      return {workspace,generation:token,mail:runtime.handleAccounts,work:runtime.work,label:(kind,id)=>runtime.management.get(kind,workspace,id).name};
    },linkOrigin,version).then(value=>{link=value},e=>{
      reason=e instanceof Error&&['LINK_BUSY','LINK_UNKNOWN'].includes(e.message)?e.message:'LINK_UNSAFE';
    }).finally(()=>{opening=undefined});
  }
  const allowedHosts = new Set<string>();
  const server = createServer(async (request, response) => {
    let entered=false,ownsBackup=false;
    request.on('error', () => { /* A cancelled read owns no business operation to retry. */ });
    try {
      const host = request.headers.host;
      if (headerCount(request, 'host') !== 1 || !host || !allowedHosts.has(host)) {
        sendError(response, 403, 'INVALID_HOST', 'This host is not allowed.');
        request.resume();
        return;
      }
      const origin = request.headers.origin;
      if (headerCount(request, 'origin') > 1 || (origin !== undefined && origin !== `http://${host}`)) {
        sendError(response, 403, 'INVALID_ORIGIN', 'This origin is not allowed.');
        request.resume();
        return;
      }
      const {store,management,cloud,pi,semantic,contents,handlePackages}=runtime;
      const isBackup=request.url?.startsWith(backupRoute);
      const snapshot=request.method==='GET'&&(request.url===API_ROUTES.health||request.url===API_ROUTES.workspace);
      if(!ready||stopping||exclusive||isBackup&&requests>0||maintenance&&!snapshot){
        sendError(response,503,'INTERNAL_ERROR','Workspace busy.');request.resume();return;
      }
      if(request.method!=='GET'&&(request.headers['x-aurora-generation']??'')!==token){
        sendError(response,409,'INTERNAL_ERROR','Reload the restored workspace.');request.resume();return;
      }
      entered=true;requests++;
      if(request.url==='/api/runtime-version'){
        if(request.method!=='POST'){response.writeHead(403).end();request.resume();return}
        try{
          const input=await requestBody(request,64);
          if(Object.keys(input).length){response.writeHead(400).end();return}
        }catch(e){response.writeHead(e instanceof RequestError?e.status:400).end();request.resume();return}
        const detail=runtimeVersion('aurora',running);
        const peer=link?.peer();
        if(peer)detail.peer=peer;
        json(response,200,detail);return;
      }
      if(isBackup){
        ownsBackup=exclusive=true;
        if(!store.available)throw Error('Storage unavailable');
        await backup(request,response,{dir:store.dataDir,actor,w:store.workspace.id,pi:pi.backup,switchTo});
        return;
      }
      if(request.url==='/api/personal-link/recheck'){
        request.resume();
        if(request.method!=='POST'||!origin||request.headers['x-aurora-link']!=='1'||request.headers['content-type']!=='application/json'){
          response.writeHead(403).end();return;
        }
        await ensureLink();
        response.writeHead(link&&!stopping?204:503).end();return;
      }
      if(request.url==='/api/personal-link'){
        if(!link){response.writeHead(503,{'X-Aurora-Link-State':reason}).end();request.resume();return;}
        await link.http(request,response);return;
      }
      if(request.url==='/api/business'&&!runtime.business){request.resume();json(response,404,{});return;}
      if(await runtime.business?.handle(request,response))return;
      if(await runtime.handleAccounts(request,response))return;
      if(runtime.legacy(request,response))return;
      if(await cloud.handle(request,response))return;
      if(await draftHttp(request,response,runtime.drafts,management,store.workspace.id,runtime.pi.draftView))return;
      if(await pi.handle(request,response))return;
      if(await handleSemanticRequest(request,response,semantic))return;
      if(await handleContentRequest(request,response,{contents,workspace:store.workspace}))return;
      if(await handlePackages(request,response))return;
      if(await handleAcceptanceRequest(request,response,runtime.acceptanceHttp,store.workspace.id))return;
      if(await savedReportsHttp(request,response,management,contents,store.workspace.id,actor,store.dataDir))return;
      if(await handleDeliveryRequest(request,response,runtime.deliveryHttp,store.workspace.id))return;
      if(await handleKnowledgeSourceRequest(request,response,runtime.knowledgeSourceHttp,store.workspace.id))return;
      if(await handleCollaborationRequest(request,response,{collaboration:management.collaboration,workspace:store.workspace,dispatch:management.mailCollaboration.dispatch}))return;
      if(await handleKnowledgeManagementRequest(request,response,management.knowledge.management,store.workspace.id))return;
      if (await handleManagementRequest(request, response, { commands: runtime.http, workspace: store.workspace, actor })) return;
      if (request.method !== 'GET') {
        response.setHeader('Allow', 'GET');
        sendError(response, 405, 'METHOD_NOT_ALLOWED', 'Only GET is supported.');
        request.resume();
        return;
      }
      const pathname = request.url?.split('?', 1)[0];
      if (pathname === API_ROUTES.health) {
        if (store.available) sendJson(response, 200, {
          ...health,...(version?{runtime:{commit:running!.identity.commit,version}}:{}), integrations: {...health.integrations,
           cloudKnowledge:{state:cloud.state()},
           pi:{targetVersion:'1.10.0',state:pi.connected?'verified':'not_connected'},
           semantica:{targetVersion:'0.7.0',state:semantic.connected?'verified':'not_connected'}}
        });
        else sendError(response, 503, 'INTERNAL_ERROR', 'The local storage is not available.');
      } else if (pathname === API_ROUTES.workspace) {
        sendJson(response, 200, { contract: 'aurora.workspace/1', workspace: store.workspace });
      } else if (serveProductUi(request, response,token)) {
        return;
      } else {
        sendError(response, 404, 'NOT_FOUND', 'This endpoint is not available.');
      }
    } catch {
      if (!response.headersSent) sendError(response, 500, 'INTERNAL_ERROR', 'The local service could not complete this read.');
      else response.destroy();
    } finally {
      if(entered&&request.method==='POST'&&response.statusCode<400&&!stopping&&!exclusive&&!maintenance&&
        /^\/api\/(?:tasks|cases|workspace|dispatch)(?:\/|$)/u.test(request.url??'')){
        try{
          runtime.business?.folders.sync();
          if(runtime.business&&runtime.management.assistant.policy.read().continuity?.monthly)runtime.pi.wake?.();
        }catch{/* Keep committed operations available. The idle timer retries local sync. */}
      }
      if(entered)leave();
      if(ownsBackup)exclusive=false;
      if(entered&&request.method==='POST'&&response.statusCode<400&&!stopping&&link){
        const path=request.url??'';
        if(/^(?:\/api\/knowledge\/|.*\/(?:restore|policy-save)(?:\/|$))/u.test(path))link.changed('access');
        else if(/^\/api\/(?:tasks|cases|dispatch)\//u.test(path))link.changed();
      }
      if(entered&&request.method==='POST'&&response.statusCode<400&&!stopping&&!exclusive&&!maintenance&&runtime.store.available&&
        /\/(records|self-completions|deliveries|model\/save|review|acceptance|restore)(?:\/|$)/u.test(request.url??''))
       runtime.pi.wake?.();
      if(entered&&request.method==='POST'&&response.statusCode<400&&!stopping&&!exclusive&&!maintenance&&
         /\/(records|self-completions|deliveries|policy-save|model\/save|review|acceptance|restore|brief|collaboration|goals|send|forget)(?:\/|$)/u.test(request.url??''))
       runtime.pi.changed?.();
    }
  });
  server.headersTimeout = 10_000;
  // Large local archives may outlive the default small JSON upload window.
  server.requestTimeout = 120_000;
  server.keepAliveTimeout = 1_000;
  server.maxHeadersCount = 100;
  const sockets = new Set<Socket>();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  server.on('clientError', (_error, socket) => {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    else socket.destroy();
  });
  let ticking=false;
  const timer=options.businessHome?setInterval(async()=>{
    if(ticking||!ready||stopping||exclusive||maintenance||requests||!runtime.business)return;
    ticking=true;requests++;
    try{runtime.business.folders.sync();await runtime.business.retry();if(runtime.management.assistant.policy.read().continuity?.monthly)runtime.pi.wake?.();}
    catch{/* Retain pending copies. */}finally{ticking=false;leave();}
  },30000).unref():undefined;
  let closing:Promise<void>|undefined;
  async function shutdown(){
    stopping=true;clearInterval(timer);
    runtime.pi.changed?.();
    await opening;
    await link?.close();
    const {store,semantic,pi}=runtime;
    // A failed bind owns no listener. A failed assembly must not leave a healthy socket.
    const listener=new Promise<void>((resolve,reject)=>{
      if(!server.listening){resolve();return;}
      const timeout=setTimeout(()=>{for(const socket of sockets)socket.destroy();},1000);
      timeout.unref();
      server.close(error=>{
        clearTimeout(timeout);
        if(error)reject(error);else resolve();
      });
      server.closeIdleConnections();
    });
    try{
      // A disconnected socket can outlive its HTTP response handler or vice versa.
      // Keep the store and root lease until accepted commands have settled.
      const handlers=new Promise<void>(resolve=>{if(requests)drained=resolve;else resolve();});
      const results=await Promise.allSettled([listener,handlers,semantic.close(),pi.close()]);
      if(results.some(r=>r.status==='rejected'))throw Error('Host cleanup failed.');
    }finally{
      try{runtime.business?.close();runtime.copies.close();store.close();}finally{lease.close();}
    }
  }
  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => reject(error);
      server.once('error', onError);
      server.listen(port, '127.0.0.1', () => {
        server.off('error', onError);
        resolve();
      });
    });
    const address=server.address();
    if(!address||typeof address==='string')throw Error('Aurora local host did not bind.');
    allowedHosts.add(`127.0.0.1:${address.port}`);
    allowedHosts.add(`localhost:${address.port}`);
    ready=true;runtime.business?.folders.sync();
    runtime.team?.wake();
    runtime.pi.wake?.();
    linkOrigin='http://127.0.0.1:'+address.port;
    await ensureLink();
    const host:LocalHost={
      origin: `http://127.0.0.1:${address.port}`,
      get workspace(){return runtime.store.workspace;},
      ...(options.team&&{team:(key:object)=>runtime.team!.bind(key),teamWork:{wake:()=>runtime.team!.wake(),idle:()=>runtime.team!.idle()}}),
      get management(){return runtime.management;},
      get contents(){return runtime.contents;},
      beginUpdate,recheckAfterUpdate(){ /* Old launchers may still ping. */ },close(){return closing??=shutdown();},
    };
    const active=()=>ready&&!exclusive&&!maintenance&&!stopping&&runtime.store.available?
      {commands:runtime.management,workspaceId:runtime.store.workspace.id,actorId:actor.id,generation:token}:null;
    async function track<T>(run:()=>Promise<T>){
      requests++;
      try{return await run();}finally{leave();}
    }
    activeHosts.set(host,authority=>{
      const calls=restrictedAccess(active,authority);
      if('material' in calls)return Object.freeze({...calls,material:(id:string)=>track(()=>calls.material(id))});
      return Object.freeze({...calls,decide:(input:Parameters<typeof calls.decide>[0])=>track(()=>calls.decide(input))});
    });
    return host;
  }catch(error){
    try{await shutdown();}catch(cleanup){throw new AggregateError([error,cleanup],'Host startup and cleanup failed.');}
    throw error;
  }
}
