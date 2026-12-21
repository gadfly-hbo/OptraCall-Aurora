import {lanFailure,onNetwork,trusted,type Network} from './device-discovery.ts';
import {execFileSync} from 'node:child_process';
import {X509Certificate,randomUUID} from 'node:crypto';
import {readFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {isIPv4} from 'node:net';
import {createServer,request} from 'node:https';
import type {TLSSocket} from 'node:tls';
import type {IncomingMessage} from 'node:http';
import {parseStrictJson} from './json-input.ts';
import {ensure,digest} from './market-protocol.ts';

export type Identity={key:string;cert:string};
export type Endpoint={ip:string;port:number;cert:string};
export function privateIP(ip:string){
 return typeof ip==='string'&&isIPv4(ip)&&ip.startsWith('100.')&&Number(ip.split('.')[1])>=64&&Number(ip.split('.')[1])<=127;
}
export function localIP(){
 const all=Object.values(networkInterfaces()).flat().filter(a=>a&&privateIP(a.address));
 if(all.length!==1)throw Error('请先连接 Tailscale 私网，再重试。');
 return all[0]!.address;
}
export function identity(dir:string){
 const path=join(dir,randomUUID());
 try{
  const cert=execFileSync('/usr/bin/openssl',['req','-x509','-newkey','rsa:2048','-sha256','-nodes','-days','730',
   '-keyout',path,'-subj','/CN=aurora.local'],{stdio:['ignore','pipe','ignore'],timeout:8000}).toString();
  return {cert,key:readFileSync(path,'utf8')};
 }finally{try{unlinkSync(path);}catch{/* no key created */}}
}
export const pin=(cert:string)=>digest(new X509Certificate(cert).raw);
async function read(q:IncomingMessage,limit:number){
 const chunks:Buffer[]=[];let size=0;
 for await(const data of q){size+=data.length;ensure(size<=limit);chunks.push(data);}
 return parseStrictJson(Buffer.concat(chunks)) as Record<string,unknown>;
}
// TLS proves possession of the client key. The application pins the exact leaf, including
// during first contact where the only permitted request consumes a one-use invitation.
export async function listen(id:Identity,ip:string,port:number,known:(key:string)=>boolean,
 handle:(key:string,x:Record<string,unknown>)=>object,net?:Network){
 ensure(net?trusted(net)?.ip===ip:privateIP(ip));
 const server=createServer({...id,minVersion:'TLSv1.3',requestCert:true,rejectUnauthorized:false,
   handshakeTimeout:4000,requestTimeout:8000,headersTimeout:5000,maxHeaderSize:2048},async(q,r)=>{
  r.setHeader('Connection','close');
  try{
   const remote=q.socket.remoteAddress??'';
   ensure((net?trusted(net)?.ip===ip&&onNetwork(net,remote):privateIP(remote))&&q.method==='POST'&&q.url==='/direct/1');
   const raw=(q.socket as TLSSocket).getPeerCertificate().raw;
   ensure(raw?.length);
   const key=digest(raw);
   const data=await read(q,known(key)?310000:2048);
   ensure(data&&typeof data==='object'&&(known(key)||data.action==='pair'));
   r.end(JSON.stringify(handle(key,data)));
  }catch{r.writeHead(403);r.end('{}');}
 });
 server.maxConnections=12;server.setTimeout(9000,s=>s.destroy());
 await new Promise<void>((ok,bad)=>{server.once('error',bad);server.listen(port,ip,ok);});
 const addr=server.address();ensure(addr&&typeof addr==='object'&&addr.address===ip);
 return {ip,port:addr.port,close(){server.close();server.closeAllConnections();}};
}
export async function call(id:Identity,to:Endpoint,message:object,net?:Network){
 const {ip,port,cert}=to;
 const lan=trusted(net);
 ensure((privateIP(ip)||lan&&onNetwork(lan,ip))&&Number.isInteger(port)&&port>=1024&&port<=65535&&typeof cert==='string'&&cert.length<4096);
 const fingerprint=pin(cert);
 return new Promise<Record<string,unknown>>((ok,bad)=>{
  const q=request({...id,method:'POST',path:'/direct/1',host:ip,port,localAddress:privateIP(ip)?localIP():lan!.ip,agent:false,
   minVersion:'TLSv1.3',ca:cert,servername:'aurora.local',rejectUnauthorized:true,signal:AbortSignal.timeout(6000),
   checkServerIdentity:(_,peer)=>digest(peer.raw)===fingerprint?undefined:Error('身份不符')},r=>{
    if(r.statusCode!==200){r.resume();bad(Error('请核对授权、配对与本轮材料。'));return;}
    read(r,1300000).then(ok,bad);
   });
  q.on('error',e=>bad(privateIP(ip)?e:lanFailure(e)));q.end(JSON.stringify(message));
 });
}
