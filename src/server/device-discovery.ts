import {execFileSync,spawn} from 'node:child_process';
import {randomBytes,X509Certificate} from 'node:crypto';
import {connect as tcp,isIPv4} from 'node:net';
import {networkInterfaces} from 'node:os';
import {connect} from 'node:tls';
import type {Endpoint} from './device-link.ts';
import {digest,ensure} from './market-protocol.ts';

export type Network={name:string;ip:string;mask:string;signature?:string};
const privateV4=(ip:string)=>typeof ip==='string'&&isIPv4(ip)&&/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip);
const num=(ip:string)=>ip.split('.').reduce((n,v)=>n*256+Number(v),0);
export function onNetwork(net:Network,ip:string){
 if(!/^en\d+$/.test(net.name)||!privateV4(net.ip)||!privateV4(ip)||!isIPv4(net.mask))return false;
 const mask=num(net.mask),x=num(ip),host=x&~mask;
 return mask>=0xff000000&&(num(net.ip)&mask)===(x&mask)&&host!==0&&host!==~mask;
}
export function physical(){
 return Object.entries(networkInterfaces()).flatMap(([name,rows])=>(rows??[]).flatMap(a=>{
  const n={name,ip:a.address,mask:a.netmask};
  return !a.internal&&onNetwork(n,n.ip)?[n]:[];
 }));
}
// Only a digest of macOS's network signature is kept. An en number and a
// common private subnet can be identical on unrelated networks.
export function signature(raw:string,name:string){
 for(const entry of raw.split(/^<dictionary> \{/m)){
  if(entry.match(/^  InterfaceName : (\S+)$/m)?.[1]!==name)continue;
  const id=entry.match(/^  NetworkSignature : (.+)$/m)?.[1]?.trim();
  if(id)return digest(id);
 }
}
export function sameNetwork(a:Network,b:Network){
 return !!a.signature&&a.signature===b.signature&&a.name===b.name&&a.mask===b.mask&&onNetwork(a,b.ip);
}
function readSignature(name:string){
 const query=(input:string)=>execFileSync('/usr/sbin/scutil',{input,encoding:'utf8',timeout:800,stdio:['pipe','pipe','ignore']});
 try{
  const keys=query('list State:/Network/Service/.*/IPv4\n').match(/State:\/Network\/Service\/[a-fA-F0-9-]+\/IPv4\b/g);
  if(keys?.length)return signature(query(keys.map(key=>'show '+key+'\n').join('')),name);
 }catch{/* Never substitute an interface name for the signature. */}
}
export function identify(n:Network){
 const id=readSignature(n.name);
 if(!id)throw Error('暂时无法核实当前局域网。请检查网络连接，或改用私网。');
 return {...n,signature:id};
}
export function trusted(n?:Network){
 if(!n?.signature)return;
 const link=physical().find(x=>x.name===n.name&&x.mask===n.mask&&onNetwork(x,n.ip));
 if(!link)return;
 const id=readSignature(link.name);
 if(id&&sameNetwork(n,{...link,signature:id}))return {...link,signature:id};
}
export function paths(to:Endpoint,lan:string|undefined,n:Network|undefined){
 const result:Endpoint[]=[];
 if(n&&lan&&onNetwork(n,lan))result.push({...to,ip:lan});
 if(/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(to.ip)&&isIPv4(to.ip))result.push(to);
 return result;
}
const service='_aurora-dv._tcp',local='local.';
const labelPattern=/^Aurora-[0-9a-f]{16}$/;
export const temporary=()=>'Aurora-'+randomBytes(8).toString('hex');
export function advertised(raw:string){
 const set=new Set<string>();
 for(const line of raw.split('\n')){
  const m=line.match(/\b(Add|Rmv)\s+\w+\s+\d+\s+local\.\s+_aurora-dv\._tcp\.\s+(Aurora-[a-f0-9]{16})\s*$/);
  if(m)m[1]==='Add'?set.add(m[2]!):set.delete(m[2]!);
 }
 return [...set].slice(0,8);
}
export function endpoint(net:Network,label:string,srv:string,addr:string){
 ensure(labelPattern.test(label));
 const dest=label+'.local.';
 if(!/^\s*v=1\s*$/m.test(srv))throw Error('设备协议版本不兼容，请更新两端 Aurora。');
 const port=Number(srv.split(' can be reached at '+dest+':')[1]?.match(/^(\d+)\s/)?.[1]);
 const ip=addr.split('\n').find(l=>l.includes(' Add ')&&l.includes(dest))?.split(dest)[1]?.trim().split(/\s+/)[0];
 ensure(port>=1024&&port<=65535&&ip&&onNetwork(net,ip));
 return {ip,port};
}
function command(n:Network,args:string[]){
 ensure(trusted(n)?.ip===n.ip);
 return spawn('/usr/bin/dns-sd',['-i',n.name,...args],{stdio:['ignore','pipe','ignore'],env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});
}
export function broadcast(n:Network,label:string,port:number,failed:()=>void){
 ensure(labelPattern.test(label));
 const p=command(n,['-P',label,service,local,String(port),label+'.local.',n.ip,'v=1']);
 let closed=false,active=false;
 function stop(){closed=true;p.kill();}
 function reject(){if(!closed){stop();failed();}}
 p.stdout.on('data',b=>{if(String(b).includes('registered and active'))active=true;});
 p.once('error',reject);p.once('exit',reject);
 setTimeout(()=>{if(!active)reject();},4500).unref();
 return stop;
}
async function lookup(n:Network,args:string[],delay:number){
 return new Promise<string>((ok,bad)=>{
  const p=command(n,args);
  let value='';
  const timer=setTimeout(()=>{p.kill();ok(value);},delay);
  p.stdout.on('data',b=>{value+=String(b);if(/PolicyDenied|NotPermitted|NoAuth/.test(value)||value.length>65536)p.kill();});
  function reject(){clearTimeout(timer);bad(Error('无法使用本地发现，请在系统设置的隐私与安全性中核对本地网络访问权限。'));}
  p.once('error',reject);p.once('exit',reject);
 });
}
export async function discover(n:Network){
 const names=advertised(await lookup(n,['-B',service,local],2100));
 if(!names.length)throw Error('查找超时。请确认对方已开启 5 分钟发现，双方在同一局域网，且路由器没有开启设备隔离。');
 const results=await Promise.allSettled(names.map(async label=>{
  const [srv,addr]=await Promise.all([lookup(n,['-L',label,service,local],1700),lookup(n,['-G','v4',label+'.local.'],1700)]);
  return {label,...endpoint(n,label,srv,addr)};
 }));
 const found=results.flatMap(x=>x.status==='fulfilled'?[x.value]:[]);
 if(!found.length)throw Error(results.some(r=>r.status==='rejected'&&String(r.reason).includes('版本'))?
  '未发现协议版本兼容的设备。':'已发现设备但无法解析地址，请检查局域网隔离设置、本地网络权限或改用一次性邀请。');
 return found;
}
export function lanFailure(error:unknown){
 const code=error&&typeof error==='object'&&'code' in error?error.code:undefined;
 switch(code){
  case 'EACCES':case 'EPERM':
   return Error('请在系统设置的隐私与安全性中核对本地网络访问权限。');
  case 'ECONNREFUSED':
   return Error('接单端未接受连接，请确认 Aurora 正在运行并重新创建邀请。');
  case 'EHOSTUNREACH':case 'EHOSTDOWN':case 'ENETUNREACH':case 'ETIMEDOUT':case 'ABORT_ERR':
   return Error('局域网无法直连。请确认两台设备可以互访，检查访客网络或设备隔离设置。');
  default:return error;
 }
}

// No client key, request or user data until a candidate is selected. This certificate
// is a pairing proposal only. Both users must still confirm the same transcript.
export function candidate(n:Network,ip:string,port:number){
 ensure(trusted(n)&&onNetwork(n,ip));
 return new Promise<string>((ok,bad)=>{
  const socket=connect({socket:tcp({host:ip,port,localAddress:n.ip}),minVersion:'TLSv1.3',rejectUnauthorized:false});
  const timer=setTimeout(()=>{socket.destroy();bad(Error('设备无响应，请检查网络隔离设置。'));},4000);
  socket.once('error',e=>{clearTimeout(timer);bad(lanFailure(e));});
  socket.once('secureConnect',()=>{
   try{ok(new X509Certificate(socket.getPeerCertificate().raw).toString());}catch(e){bad(e);}
   finally{clearTimeout(timer);socket.destroy();}
  });
 });
}
