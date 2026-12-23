import {toolServer,type ToolSession,type ToolEndpoint} from "./agent-mail-tools.ts";
import {existsSync,writeFileSync,closeSync,lstatSync,mkdirSync,openSync,readSync,realpathSync,symlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {connect,type Socket} from 'node:net';
import {homedir} from 'node:os';
import {join} from 'node:path';
import type {MiniAuthorization,MiniTool} from './agent-mail-runner.ts';

type TaskToolNames=string[];
type Tool=MiniAuthorization['tool'];
type Policy={
 session?:ToolSession|undefined;executable:string;sha256:string;authFile:string;machineId?:string;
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

function profile(port:number,tool:Tool,endpoint?:ToolEndpoint){
 // Paths are data parameters, never interpolated into policy code.
 // Codex synchronizes macOS managed policy before authentication. No Keychain or preference writes.
 const helper=tool==='codex'&&endpoint?`(allow process-fork)
(allow process-exec file-read* file-map-executable (literal (param "helper")))`:'';
 const preferences=tool==='codex'?`(allow mach-lookup (global-name "com.apple.cfprefsd.daemon") (global-name "com.apple.cfprefsd.agent"))
(allow user-preference-read (preference-domain "com.openai.codex"))
(allow ipc-posix-shm-read* (ipc-posix-name-prefix "apple.cfprefs."))`:'';
 return `(version 1)
(deny default)
(import "dyld-support.sb")
(allow process-exec (literal (param "exe")))
${helper}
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
(allow network-outbound (remote tcp "localhost:${port}"))
${endpoint?'(allow network-outbound (remote tcp "localhost:'+new URL(endpoint.url).port+'"))':''}`;
}

function flags(tool:Tool,home:string,model?:string,endpoint?:ToolEndpoint,tools?:TaskToolNames){
 const selection=model?['--model',model]:[];
 if(endpoint&&tool==='qoder'){
  const config=join(home,'aurora-mcp.json');
  writeFileSync(config,JSON.stringify({mcpServers:{aurora:{type:'http',url:endpoint.url,headers:{Authorization:'Bearer '+endpoint.token}}}}),{mode:0o600,flag:'wx'});
  return ['--config-dir',join(home,'.qoder-cn'),'--permission-mode','dont_ask','--tools','','--strict-mcp-config',
   '--mcp-config',config,'--allowed-mcp-server-names','aurora',...tools!.flatMap(name=>['--allowed-tools','mcp__aurora__'+name]),
   '--no-session-persistence','--output-format','text',...selection,'--print'];
 }
 if(tool==='qoder')return ['--config-dir',join(home,'.qoder-cn'),'--permission-mode','dont_ask','--tools','',
  '--strict-mcp-config','--no-session-persistence','--output-format','text',...selection,'--print'];
 return ['--no-daemon','-a','never','exec','--sandbox','read-only','--skip-git-repo-check','--ignore-user-config',
  '--ephemeral','--color','never','-c','web_search="disabled"','-c','cli_auth_credentials_store="file"',
  '-c','forced_login_method="chatgpt"',
  ...['apps','plugins','multi_agent','shell_tool','shell_snapshot','view_image','browser_use','computer_use',
   'in_app_browser','in_app_local_automation','hooks','remote_plugin','skill_mcp_dependency_install','skill_search',
   'tool_suggest','image_generation','multi_agent_v2','code_mode.enabled','system_proxy_fallback',
   'unbounded_connection_retries'].flatMap(f=>['-c','features.'+f+'=false']),
  '-c','features.code_mode_host='+String(!!endpoint),
  ...(endpoint?['-c','mcp_servers.aurora.url='+JSON.stringify(endpoint.url),'-c','mcp_servers.aurora.bearer_token_env_var="AURORA_TOOL_SESSION"',
   '-c','mcp_servers.aurora.required=true','-c','mcp_servers.aurora.tool_timeout_sec=600','-c','mcp_servers.aurora.enabled_tools='+JSON.stringify(tools),
   ...tools!.flatMap(name=>['-c','mcp_servers.aurora.tools.'+name+'.approval_mode="approve"'])]:[]),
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
 // Current Codex models use the official stdio tool dispatcher even for a single MCP tool.
 // No shell, browser, external plugin or general command executable is added to the sandbox.
 const book=sha256==='f4a74117b8142cda581c95ff753abf4508b5636d89682c1ed77e4a9249af8963';
 const helper=tool==='codex'&&policy.session?executable+'-code-mode-host':null;
 let checked:string|undefined,helperChecked:string|undefined;
 function checkHelper(){
  if(!helper)return;
  const stat=lstatSync(helper,{bigint:true});
  const version=[stat.dev,stat.ino,stat.size,stat.ctimeNs].join(':');
  if(version!==helperChecked){
   verifyBinary(helper,book?'3eca39bb7f93315fab6b0dec2334381c0f50a2ccda113ec482fb815f16072a5c':'32c165500689c61b4946197406870fb8f61cff113c7215fe1dbca0d66fd403e2');
   helperChecked=version;
  }
 }
 function ready(){
  if(process.platform!=='darwin'||!hosts.length||tool==='qoder'&&!machineId)throw Error('MINI_DISABLED');
  checkHelper();identity(authFile);if(machineId)identity(machineId);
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
   checkHelper();
   const home=join(work,'home'),config=join(home,tool==='codex'?'.codex':'.qoder-cn/.auth');
   mkdirSync(config,{recursive:true,mode:0o700});
   symlinkSync(authFile,join(config,tool==='codex'?'auth.json':'user'));
   if(machineId)symlinkSync(machineId,join(config,'machine_id'));
   const gate=await tunnel(hosts);
   let endpoint:ToolEndpoint|undefined;
   try{
   let current=()=>false;
   const session=policy.session;
   if(session)endpoint=await toolServer(session.tools,()=>{
    if(!current())throw Error('MINI_LEASE');
    session.guard();
   },session.trace);
   const args=['-Dexe='+executable,'-Dwork='+work,'-Dhome='+home,'-Dtmp='+join(work,'tmp'),'-Dauth='+authFile];
   if(helper)args.push('-Dhelper='+helper);
   if(machineId)args.push('-Dmachine='+machineId);
   args.push('-p',profile(gate.port,tool,endpoint),executable,...flags(tool,home,model,endpoint,policy.session?.tools.map(t=>t.name)).filter(arg=>!book||arg!=='--no-daemon'));
   return {executable:'/usr/bin/sandbox-exec',args,proxy:'http://127.0.0.1:'+gate.port,...(endpoint?{bind:(fn:()=>boolean)=>{current=fn;},session:tool==='codex'?endpoint.token:''}:{}),
    async close(){try{await endpoint?.close();}finally{try{await session?.close?.();}finally{await gate.close();}}}};
   }catch(error){await endpoint?.close();await gate.close();throw error;}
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

export function macMiniDefaults(tool:Tool,verify:MiniTool['verify'],session?:ToolSession):MiniTool{
 const home=homedir(),login=loginFiles(tool,home);
 // Approved arm64 distributions only. Keep existing installations pinned if present.
 const suffix='lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
 if(tool==='codex'&&!existsSync(join('/opt/homebrew',suffix)))return macMiniTool(tool,{
  executable:join(home,'Dev/Env/homebrew',suffix),sha256:'f4a74117b8142cda581c95ff753abf4508b5636d89682c1ed77e4a9249af8963',
  ...login,session,hosts:['chatgpt.com'],verify,
 });
 if(tool==='qoder'&&!existsSync(join(home,'.qoder-cn/bin/qoderclicn/qoderclicn-1.1.108')))return macMiniTool(tool,{
  executable:join(home,'.qoder-cn/bin/qoderclicn/qoderclicn-1.1.113'),sha256:'a212b5af87b2b33dbd50cbd561099d43e579fdab9413c475352cc254084d3707',
  ...login,session,hosts:['gateway.qoder.com.cn','openapi.qoder.com.cn'],verify,
 });
 return macMiniTool(tool,tool==='codex'?{
  executable:'/opt/homebrew/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex',
  sha256:'fc8d77cf7585aded2b9bc487dad29c4ee2f066123e4e76dd3b17653a8322ce42',
  ...login,session,hosts:['chatgpt.com'],verify,
 }:{
  executable:join(home,'.qoder-cn/bin/qoderclicn/qoderclicn-1.1.108'),
  sha256:'598a13000a0c5aba043ed6fb320369ec6009a0e18bd381985066b3b04f3d7999',
  ...login,session,hosts:['gateway.qoder.com.cn','openapi.qoder.com.cn'],verify,
 });
}
