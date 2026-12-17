import {closeSync,lstatSync,mkdirSync,openSync,readSync,realpathSync,symlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {connect,type Socket} from 'node:net';
import {homedir} from 'node:os';
import {join} from 'node:path';
import type {MiniAuthorization,MiniTool} from './agent-mail-runner.ts';

type Tool=MiniAuthorization['tool'];
type Policy={
 executable:string;sha256:string;authFile:string;machineId?:string;
 hosts:readonly string[];model?:string;verify:MiniTool['verify'];
};

// CONNECT-only. The CLI performs TLS verification. No headers, tokens or responses are logged.
async function tunnel(hosts:readonly string[]){
 const allow=new Set(hosts.map(h=>h+':443'));
 const sockets=new Set<Socket>();
 function track(socket:Socket){
  sockets.add(socket);
  socket.on('error',()=>socket.destroy()).once('close',()=>sockets.delete(socket));
 }
 const server=createServer((_,res)=>res.writeHead(403).end());
 server.on('connection',track);
 server.on('connect',(req,client,head)=>{
  if(!req.url||!allow.has(req.url)||sockets.size>24)return client.destroy();
  const remote=connect(443,req.url.slice(0,-4));
  track(remote);
  client.once('close',()=>remote.destroy());remote.once('close',()=>client.destroy());
  remote.setTimeout(90000,()=>remote.destroy());
  remote.once('connect',()=>{
   client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
   if(head.length)remote.write(head);
   client.pipe(remote).pipe(client);
  });
 });
 await new Promise<void>((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',()=>ok());});
 const address=server.address();
 if(!address||typeof address==='string')throw Error('MINI_PROXY');
 return {port:address.port,async close(){
  for(const socket of sockets)socket.destroy();
  await new Promise<void>((ok,bad)=>server.close(error=>error?bad(error):ok()));
 }};
}

function profile(port:number,tool:Tool){
 // Paths are data parameters, never interpolated into policy code.
 // Codex synchronizes macOS managed policy before authentication. No Keychain or preference writes.
 const preferences=tool==='codex'?`(allow mach-lookup (global-name "com.apple.cfprefsd.daemon") (global-name "com.apple.cfprefsd.agent"))
(allow user-preference-read (preference-domain "com.openai.codex"))
(allow ipc-posix-shm-read* (ipc-posix-name-prefix "apple.cfprefs."))`:'';
 return `(version 1)
(deny default)
(import "dyld-support.sb")
(allow process-exec (literal (param "exe")))
(allow sysctl-read mach-bootstrap)
(allow mach-register (local-name-prefix ""))
(allow file-read* file-map-executable (subpath "/usr/lib") (subpath "/System/Library") (literal (param "exe")))
(allow file-read* (literal "/private/etc/ssl/cert.pem"))
(allow file-read* (subpath "/usr/share") (subpath "/private/var/db/timezone") (literal "/private/etc/localtime")
 (literal "/dev/urandom") (literal "/dev/random") (literal (param "auth")) (subpath (param "work")))
(allow file-read-metadata (literal "/tmp") (literal "/var") (literal "/etc") (path-ancestors (param "work"))
 (path-ancestors (param "exe")) (path-ancestors (param "auth")))
${preferences}
${tool==='qoder'?'(allow file-read* (literal (param "machine")))':''}
(allow file-read* file-write-data (literal "/dev/zero") (literal "/dev/null"))
(allow file-write* (subpath (param "home")) (subpath (param "tmp")))
(allow network-outbound (remote tcp "localhost:${port}"))`;
}

function flags(tool:Tool,home:string,model?:string){
 const selection=model?['--model',model]:[];
 if(tool==='qoder')return ['--config-dir',join(home,'.qoder-cn'),'--permission-mode','dont_ask','--tools','',
  '--strict-mcp-config','--no-session-persistence','--output-format','text',...selection,'--print'];
 return ['--no-daemon','-a','never','exec','--sandbox','read-only','--skip-git-repo-check','--ignore-user-config',
  '--ephemeral','--color','never','-c','web_search="disabled"','-c','cli_auth_credentials_store="file"',
  '-c','forced_login_method="chatgpt"',
  ...['apps','plugins','multi_agent','shell_tool','shell_snapshot','view_image','browser_use','computer_use',
   'in_app_browser','in_app_local_automation','hooks','remote_plugin','skill_mcp_dependency_install','skill_search',
   'tool_suggest','image_generation','multi_agent_v2','code_mode.enabled','code_mode_host','system_proxy_fallback',
   'unbounded_connection_retries'].flatMap(f=>['-c','features.'+f+'=false']),
  ...selection,'-'];
}
function verifyBinary(file:string,sha:string){
 const s=lstatSync(file);
 if(!s.isFile()||(s.mode&0o022)||realpathSync(file)!==file)throw Error('MINI_BINARY');
 const fd=openSync(file,'r');
 try{
  const buf=Buffer.alloc(262144),hash=createHash('sha256');
  for(let n;(n=readSync(fd,buf))>0;)hash.update(buf.subarray(0,n));
  if(hash.digest('hex')!==sha)throw Error('MINI_BINARY');
 }finally{closeSync(fd);}
}
function identity(file:string){
 try{
  const s=lstatSync(file,{bigint:true});
  if(s.isFile()&&s.nlink===1n&&s.uid===BigInt(process.getuid?.()??-1)&&s.size>0n&&realpathSync(file)===file)
   return [s.dev,s.ino,s.uid,s.gid,s.mode,s.size,s.birthtimeNs,s.mtimeNs,s.ctimeNs].join(':');
 }catch{/* Do not expose login paths. */}
 throw Error('MINI_LOGIN');
}

// Host construction only. No command, path, environment or allowlist from market messages.
export function macMiniTool(tool:Tool,policy:Policy):MiniTool{
 const {executable,sha256,authFile,machineId,model,verify}=policy,hosts=[...policy.hosts];
 let checked:string|undefined;
 function ready(){
  if(process.platform!=='darwin'||!hosts.length||tool==='qoder'&&!machineId)throw Error('MINI_DISABLED');
  identity(authFile);if(machineId)identity(machineId);
  const s=lstatSync(executable,{bigint:true});
  const version=[s.dev,s.ino,s.size,s.ctimeNs].join(':');
  if(checked!==version){verifyBinary(executable,sha256);checked=version;}
 }
 return {
  verify(grant){
   if(grant.tool!==tool||verify(grant)!==undefined)throw Error('MINI_DISABLED');
   ready();
  },
  async open(work){
   const home=join(work,'home'),config=join(home,tool==='codex'?'.codex':'.qoder-cn/.auth');
   mkdirSync(config,{recursive:true,mode:0o700});
   symlinkSync(authFile,join(config,tool==='codex'?'auth.json':'user'));
   if(machineId)symlinkSync(machineId,join(config,'machine_id'));
   const gate=await tunnel(hosts);
   const args=['-Dexe='+executable,'-Dwork='+work,'-Dhome='+home,'-Dtmp='+join(work,'tmp'),'-Dauth='+authFile];
   if(machineId)args.push('-Dmachine='+machineId);
   args.push('-p',profile(gate.port,tool),executable,...flags(tool,home,model));
   return {executable:'/usr/bin/sandbox-exec',args,proxy:'http://127.0.0.1:'+gate.port,close:gate.close};
  }
 };
}

function loginFiles(tool:Tool,home:string){
 if(tool==='codex')return {authFile:join(home,'.codex/auth.json')};
 if(tool==='qoder')return {authFile:join(home,'.qoder-cn/.auth/user'),machineId:join(home,'.qoder-cn/.auth/machine_id')};
 throw Error('MINI_LOGIN');
}

// Metadata only. A normal read may change atime and must not invalidate the user's confirmation.
export function macMiniIdentity(tool:Tool):string{
 const {authFile,machineId}=loginFiles(tool,homedir());
 return createHash('sha256').update([tool,identity(authFile),machineId?identity(machineId):''].join('|')).digest('hex');
}

export function macMiniDefaults(tool:Tool,verify:MiniTool['verify']):MiniTool{
 const home=homedir(),login=loginFiles(tool,home);
 return macMiniTool(tool,tool==='codex'?{
  executable:'/opt/homebrew/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex',
  sha256:'fc8d77cf7585aded2b9bc487dad29c4ee2f066123e4e76dd3b17653a8322ce42',
  ...login,hosts:['chatgpt.com'],verify,
 }:{
  executable:join(home,'.qoder-cn/bin/qoderclicn/qoderclicn-1.1.108'),
  sha256:'598a13000a0c5aba043ed6fb320369ec6009a0e18bd381985066b3b04f3d7999',
  ...login,hosts:['gateway.qoder.com.cn','openapi.qoder.com.cn'],verify,
 });
}
