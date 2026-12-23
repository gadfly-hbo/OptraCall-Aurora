import {execFile} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {lstatSync,mkdirSync,readdirSync,realpathSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {createServer,type Server,type Socket} from 'node:net';
import {join} from 'node:path';
import {promisify} from 'node:util';

const run=promisify(execFile);
async function launchctl(args:string[]){
 try{
  await run('/bin/launchctl',args,{timeout:10000,killSignal:'SIGKILL',env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});
 }catch(err){
  // A logout or reboot can remove a GUI job before the old marker is retired.
  const failure=err as {code?:number;stderr?:string};
  if(args[0]==='bootout'&&(failure.code===3||failure.code===113)&&
   /No such process|Could not find service/.test(failure.stderr??''))return;
  throw Error('MAIL_WAKE_LAUNCHCTL');
 }
}

// The agent's entire capability is an empty connection. It cannot start Aurora,
// read messages, pass a command, or resume a previous instance's socket.
const signal='const s=require("node:net").connect(process.argv[1],()=>s.end());s.on("error",()=>{});s.setTimeout(2000,()=>s.destroy());';
function plist(label:string,path:string){
 const args=['/usr/bin/env','-i',process.execPath,'--input-type=commonjs','-e',signal,path];
 const strings=args.map(a=>'<string>'+a.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</string>');
 return ['<?xml version="1.0" encoding="UTF-8"?>','<plist version="1.0"><dict>',
  '<key>Label</key><string>'+label+'</string>',
  '<key>LimitLoadToSessionType</key><string>Aqua</string>',
  '<key>StartInterval</key><integer>60</integer>',
  '<key>ProgramArguments</key><array>',...strings,'</array>','</dict></plist>'].join('\n');
}

// Called only by the Host holding the workspace lease. No LoginItems or ~/Library
// files. The short directory name is also the marker for crash cleanup.
export function mailWake(root:string,wake:()=>void,control=process.platform==='darwin'?launchctl:undefined){
 const uid=process.getuid?.(),domain='gui/'+uid;
 const id=createHash('sha256').update(JSON.stringify([uid,root])).digest('hex').slice(0,32);
 const label='com.optracall.aurora.mail.'+id;
 const dir=join(process.platform==='darwin'?'/private/tmp':'/tmp','aurora-mail-'+id);
 const file=label+'.plist',path=join(dir,file);
 const peers=new Set<Socket>();
 let server:Server|undefined,active=false,pending=Promise.resolve();
 function serialize(action:()=>Promise<void>){
  const done=pending.then(action);
  pending=done.catch(()=>{});
  return done;
 }
 async function close(){
  active=false;
  const listener=server;server=undefined;
  for(const socket of peers)socket.destroy();
  if(listener?.listening)await new Promise<void>((ok,bad)=>listener.close(e=>e?bad(e):ok()));
  if(!control)return;
  const info=lstatSync(dir,{throwIfNoEntry:false});
  if(!info)return;
  if(!info.isDirectory()||info.uid!==uid||(info.mode&0o077)||realpathSync(dir)!==dir)throw Error('MAIL_WAKE_DIR');
  const names=readdirSync(dir);
  for(const name of names){
   const item=lstatSync(join(dir,name));
   if(item.uid!==uid||item.nlink!==1||!(name===file?item.isFile():/^[a-f0-9]{24}$/.test(name)&&item.isSocket()))throw Error('MAIL_WAKE_FILE');
  }
  if(names.includes(file))await control(['bootout',domain+'/'+label]);
  for(const name of names)unlinkSync(join(dir,name));
  rmdirSync(dir);
 }
 async function start(){
  if(active)return;
  if(!control||uid===undefined)throw Error('MAIL_WAKE_UNSUPPORTED');
  await close();
  mkdirSync(dir,{mode:0o700});
  try{
   const endpoint=join(dir,randomBytes(12).toString('hex'));
   const listener=createServer(socket=>{
    peers.add(socket);
    socket.setTimeout(2000,()=>socket.destroy());
    socket.on('error',()=>socket.destroy()).once('close',()=>peers.delete(socket));
    socket.once('data',()=>socket.destroy());
    socket.once('end',()=>{
     if(active&&server===listener&&socket.bytesRead===0)wake();
    });
   });
   server=listener;
   listener.maxConnections=4;
   await new Promise<void>((ok,bad)=>{
    listener.once('error',bad);
    listener.listen(endpoint,()=>ok());
   });
   listener.unref();
   writeFileSync(path,plist(label,endpoint),{flag:'wx',mode:0o600,flush:true});
   await control(['bootstrap',domain,path]);
   active=true;
  }catch(error){await close();throw error;}
 }
 return {start:()=>serialize(start),close:()=>serialize(close)};
}
