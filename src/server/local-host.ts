import {deviceHost} from './device-host.ts';
import {backupHttp,backupRoute} from './backup-http.ts';
import {mailWake} from './agent-mail-launch.ts';
import {agentMailHost} from './agent-mail-http.ts';
import type {MailTransport} from './agent-mail-transport.ts';
import {activate,generation,regular} from './workspace-generation.ts';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {lstatSync} from 'node:fs';
import {marketHost} from './market-http.ts';
import {cloudHost} from './cloud/host.ts';
import {createPiHost} from './pi/host.ts';
import {createSemanticIndex} from './semantic-index.ts';
import {handleSemanticRequest} from './semantic-http.ts';
import {handleKnowledgeManagementRequest} from './knowledge-management-http.ts';
import {createKnowledgePackageHttp} from './knowledge-package-http.ts';
import {handleAcceptanceRequest} from './acceptance-http.ts';
import {handleKnowledgeSourceRequest} from './knowledge-source-http.ts';
import {handleDeliveryRequest} from './delivery-http.ts';
import {handleCollaborationRequest} from './collaboration-http.ts';
import {handleContentRequest} from './content-http.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { userInfo } from 'node:os';
import { API_ROUTES } from '../shared/contracts.ts';
import type { ApiErrorCode, ApiErrorResponse, HealthResponse, WorkspaceInfo, WorkspaceResponse } from '../shared/contracts.ts';
import { validateDataDirectory, validatePort } from './config.ts';
import { openWorkspaceStore } from './storage.ts';
import { SCHEMA_VERSION } from './root-schema.ts';
import type { RootCommands } from './root-commands.ts';
import { handleManagementRequest } from './management-http.ts';
import { serveProductUi } from './ui-assets.ts';

declare const __AURORA_BUILD_COMMIT__: string;

export interface LocalHost {
  readonly origin: string;
  readonly workspace: WorkspaceInfo;
  /** Host-bound capability; HTTP exposes only explicitly supported management commands. */
  readonly management: RootCommands;
  readonly contents:ContentCommands;
  close(): Promise<void>;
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

export async function startLocalHost(options: { dataDir: string; port?: number; mailTransport?:MailTransport; host?: '127.0.0.1'; cloudEnvironment?:NodeJS.ProcessEnv; modelEnvironment?:NodeJS.ProcessEnv }): Promise<LocalHost> {
  const dataDir = validateDataDirectory(options.dataDir);
  const port = validatePort(options.port ?? 4319);
  if (options.host !== undefined && options.host !== '127.0.0.1') throw new Error('Aurora local host must bind to 127.0.0.1.');
  const localUser = userInfo();
  const actor = { kind: 'local' as const, id: `local:${localUser.uid}`, name: localUser.username };
  function mount(path:string){
   const store=openWorkspaceStore(path);
   try{
    const dataDir=store.dataDir;
    const management = store.forActor(actor);
    const cloud=cloudHost(management,store.workspace.id,actor.id,options.cloudEnvironment??process.env);
    const pi=createPiHost(dataDir,store.workspace.id,actor.id,management.modelSettings,options.modelEnvironment??process.env,management);
    const receptions=store.receptionsForActor(actor);
    const semantic=createSemanticIndex({receptions,dir:dataDir,w:store.workspace.id,actor:actor.id,knowledge:management.knowledge,python:process.env.AURORA_SEMANTICA_PYTHON});
    const contents=store.contentsForActor(actor);
    const packages=store.packagesForActor(actor),handlePackages=createKnowledgePackageHttp(packages,store.workspace.id,receptions);
    const mail=agentMailHost(management,contents,store.mailForActor(actor),store.workspace.id,actor.id,store.rootDir,store.dataDir,options.cloudEnvironment??process.env,options.mailTransport);
    const market=marketHost(management.market,store.workspace.id,actor.id,options.cloudEnvironment??process.env,dataDir,mail);
    const devices=deviceHost(store.rootDir,store.dataDir,store.workspace.id,management,contents,mail);
    return {store,management,mail,devices,market,cloud,pi,semantic,contents,handlePackages};
   }catch(error){store.close();throw error;}
  }
  let runtime=mount(dataDir);
  const root=runtime.store.rootDir;
  // Different ports must not keep competing writable Hosts across a restore.
  function leaseRoot(){
   const path=join(root,'host-lease.sqlite');
   if(lstatSync(path,{throwIfNoEntry:false}))regular(path);
   const lease=new DatabaseSync(path);
   try{
    lease.exec('BEGIN IMMEDIATE');
    if(generation(root).dir!==runtime.store.dataDir)throw Error('Reload the restored workspace');
    return lease;
   }catch(error){lease.close();throw error;}
  }
  let lease:DatabaseSync;
  try{lease=leaseRoot();}catch(error){runtime.store.close();throw error;}
  const backup=backupHttp(root);
  let requests=0,exclusive=false,stopping=false;
  let token=generation(root).token;
  function switchTo(path:string,id:string){
   if(stopping||requests!==1||runtime.devices.busy())throw Error('Busy');
   const next=mount(path),old=runtime;
   let durable:boolean;
   try{
    if(next.store.workspace.id!==old.store.workspace.id)throw Error('Workspace changed');
    durable=activate(root,old.store.dataDir,id);
   }catch(error){next.store.close();throw error;}
   old.mail.close();void old.devices.close();runtime=next;runtime.devices.start();token=id;
   void runtime.mail.connect(schedule);
   void Promise.allSettled([old.semantic.close(),old.pi.close()]).then(results=>{
    if(results.some(r=>r.status==='rejected'))console.warn('Prior workspace cleanup incomplete.');
   });
   try{old.store.close();}catch{console.warn('Prior workspace handle retained.');}
   return durable;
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
      const {store,management,market,cloud,pi,semantic,contents,handlePackages}=runtime;
      const isBackup=request.url?.startsWith(backupRoute);
      if(stopping||exclusive||isBackup&&requests>0){
        sendError(response,503,'INTERNAL_ERROR','Workspace busy.');request.resume();return;
      }
      if(request.method!=='GET'&&(request.headers['x-aurora-generation']??'')!==token){
        sendError(response,409,'INTERNAL_ERROR','Reload the restored workspace.');request.resume();return;
      }
      entered=true;requests++;
      if(isBackup){
        ownsBackup=exclusive=true;
        if(!store.available)throw Error('Storage unavailable');
        await backup(request,response,{dir:store.dataDir,actor,w:store.workspace.id,pi:pi.backup,switchTo});
        return;
      }
      if(await runtime.devices.handle(request,response))return;
      if(await runtime.mail.handle(request,response))return;
      if(await market(request,response))return;
      if(await cloud.handle(request,response))return;
      if(await pi.handle(request,response))return;
      if(await handleSemanticRequest(request,response,semantic))return;
      if(await handleContentRequest(request,response,{contents,workspace:store.workspace}))return;
      if(await handlePackages(request,response))return;
      if(await handleAcceptanceRequest(request,response,management,store.workspace.id))return;
      if(await handleDeliveryRequest(request,response,management,store.workspace.id))return;
      if(await handleKnowledgeSourceRequest(request,response,management,store.workspace.id))return;
      if(await handleCollaborationRequest(request,response,{collaboration:management.collaboration,workspace:store.workspace}))return;
      if(await handleKnowledgeManagementRequest(request,response,management,store.workspace.id))return;
      if (await handleManagementRequest(request, response, { commands: management, workspace: store.workspace, actor })) return;
      if (request.method !== 'GET') {
        response.setHeader('Allow', 'GET');
        sendError(response, 405, 'METHOD_NOT_ALLOWED', 'Only GET is supported.');
        request.resume();
        return;
      }
      const pathname = request.url?.split('?', 1)[0];
      if (pathname === API_ROUTES.health) {
        if (store.available) sendJson(response, 200, {
          ...health, integrations: {...health.integrations,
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
      if(entered)requests--;
      if(ownsBackup)exclusive=false;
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
  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => reject(error);
      server.once('error', onError);
      server.listen(port, '127.0.0.1', () => {
        server.off('error', onError);
        resolve();
      });
    });
  } catch (error) {
    runtime.store.close();lease.close();
    throw error;
  }
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    runtime.store.close();lease.close();
    throw new Error('Aurora local host did not bind.');
  }
  allowedHosts.add(`127.0.0.1:${address.port}`);
  allowedHosts.add(`localhost:${address.port}`);
  let background=Promise.resolve();
  let lastWake=0;
  function wake(){
    if(stopping||requests||exclusive||performance.now()-lastWake<30000&&lastWake>0)return;
    lastWake=performance.now();
    requests++;
    background=runtime.mail.tick().catch(()=>{}).finally(()=>{requests--;});
  }
  const agent=mailWake(root,wake);
  async function schedule(enabled:boolean){
    if(enabled&&!stopping)await agent.start();else await agent.close();
  }
  runtime.devices.start();
  await runtime.mail.connect(schedule);
  const mailTimer=setInterval(()=>{if(!runtime.mail.monitorEnabled())wake();},60000);
  mailTimer.unref();
  let closing: Promise<void> | undefined;
  return {
    origin: `http://127.0.0.1:${address.port}`,
    get workspace() {return runtime.store.workspace;},
    get management(){return runtime.management;},
    get contents(){return runtime.contents;},
    close() {
      stopping=true;clearInterval(mailTimer);runtime.mail.close();
      const {store,semantic,pi}=runtime;
      closing ??= new Promise<void>((resolve, reject) => {
        // Normal responses drain first; incomplete/cancelled clients cannot pin shutdown.
        const timeout = setTimeout(() => {
          for (const socket of sockets) socket.destroy();
        }, 1_000);
        timeout.unref();
        const drained=Promise.allSettled([semantic.close(),pi.close(),background,agent.close(),runtime.devices.close()]);
        server.close(async (error) => {
          clearTimeout(timeout);
          try {
            const results=await drained;
            try{store.close();}finally{lease.close();}
            if(results.some(r=>r.status==='rejected'))reject(Error('Host cleanup failed.'));
            else if (error) reject(error);
            else resolve();
          } catch (storageError) {
            reject(storageError);
          }
        });
        server.closeIdleConnections();
      });
      return closing;
    },
  };
}
