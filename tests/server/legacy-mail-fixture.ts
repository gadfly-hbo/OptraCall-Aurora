// Generate old-format records only in temporary test workspaces. No launcher,
// monitoring, external transport or production route can select this harness.
import {createServer} from 'node:http';
import {realpathSync} from 'node:fs';
import {userInfo} from 'node:os';
import {once} from 'node:events';
import {agentMailHost} from './legacy-dispatch/agent-mail-http.ts';
import {legacyMarketStore} from './legacy-market-store.ts';
import type {MailTransport} from './legacy-dispatch/agent-mail-transport.ts';

export async function legacyMailFixture({dataDir,mailTransport}:{dataDir:string;mailTransport:MailTransport}){
 const store=legacyMarketStore(realpathSync(dataDir)),user=userInfo();
 const actor={id:'local:'+user.uid,kind:'local' as const,name:user.username};
 const management=store.forActor(actor),contents=store.contentsForActor(actor);
 const mail=agentMailHost(management,contents,store.mailForActor(actor),store.workspace.id,actor.id,store.rootDir,store.dataDir,{},mailTransport);
 management.mailCollaboration.bindDirect(mail.nativeBusy);
 let origin='',closed=false;
 const server=createServer(async(req,res)=>{
  if('http://'+req.headers.host===origin&&
    /^\/api\/(?:tasks\/[a-f0-9-]{36}\/)?agent-mail(?:\/device)?$/.test(req.url??'')&&
    (req.method==='GET'||(req.method==='POST'&&req.headers.origin===origin&&req.headers['x-aurora-request']==='1'))&&
    await mail.handle(req,res))return;
  req.resume();res.writeHead(404);res.end();
 });
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 const address=server.address();
 if(!address||typeof address==='string')throw Error('Test server not listening');
 origin='http://127.0.0.1:'+address.port;
 return {workspace:store.workspace,management,contents,origin,async close(){
  if(closed)return;
  closed=true;
  await new Promise<void>(resolve=>server.close(()=>resolve()));
  mail.close();store.close();
 }};
}
