import {execFileSync} from 'node:child_process';
import {lstatSync,mkdtempSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {connect,type Server} from 'node:net';
import {userInfo} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {privateDir} from './link-channel.ts';
import {regular} from './workspace-generation.ts';

function check(ok:unknown){
 if(!ok)throw Error('LINK_UNSAFE');
}
function identity(path:string){
 const s=lstatSync(path,{bigint:true});
 return s.dev+':'+s.ino;
}
function socketIdentity(path:string){
 const s=lstatSync(path,{bigint:true});
 check(s.isSocket()&&s.uid===BigInt(userInfo().uid)&&s.nlink===1n&&!(s.mode&0o7022n));
 return [s.dev,s.ino,s.ctimeNs].join(':');
}

// The workspace lease protects a different directory. Hold this one through
// server.close so even Hosts for two data roots cannot race a stale rename.
function acquire(dir:string){
 const file=join(dir,'listener.sqlite');
 try{writeFileSync(file,'',{flag:'wx',mode:0o600})}
 catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e}
 function inspect(){
  const s=regular(file);
  check(s.uid===userInfo().uid&&!(s.mode&0o077)&&!s.size);
  for(const ext of ['-journal','-shm','-wal'])check(!lstatSync(file+ext,{throwIfNoEntry:false}));
  return identity(file);
 }
 const root=identity(dir),id=inspect();
 const db=new DatabaseSync(file);
 try{
  // Lock only. A disk journal would itself survive SIGKILL on macOS.
  db.exec('PRAGMA busy_timeout=150; PRAGMA journal_mode=MEMORY; BEGIN EXCLUSIVE');
  const validate=()=>{
   privateDir(dir);
   check(root===identity(dir)&&id===inspect());
  };
  validate();
  return {validate,release:()=>db.close()};
 }catch(e){
  db.close();
  if((e as {errcode?:number}).errcode===5)throw Error('LINK_BUSY');
  throw e;
 }
}

function refused(path:string){
 return new Promise<void>((resolve,reject)=>{
  const peer=connect(path);
  const stop=()=>{peer.destroy();reject(Error('LINK_BUSY'))};
  peer.setTimeout(350,stop);
  peer.once('connect',stop);
  peer.once('error',e=>{
   if((e as NodeJS.ErrnoException).code==='ECONNREFUSED')resolve();
   else reject(e);
  });
 });
}

// A bound socket that has not started listening yet can also refuse connections.
// Inspect the local kernel table only on the exceptional path. Never log it.
function assertUnheld(path:string){
 let table:string;
 if(process.platform==='darwin'){
  table=execFileSync('/usr/sbin/netstat',['-an','-f','unix'],{encoding:'utf8',timeout:1200,env:{LC_ALL:'C'},stdio:['ignore','pipe','ignore']});
  check(table.includes('Active LOCAL (UNIX) domain sockets'));
 }else if(process.platform==='linux'){
  table=readFileSync('/proc/net/unix','utf8');
  check(table.startsWith('Num'));
 }else throw Error('LINK_UNSAFE');
 if(table.includes(path))throw Error('LINK_BUSY');
}
function bind(server:Server,path:string){
 return new Promise<void>((resolve,reject)=>{
  const ready=()=>{server.off('error',error);resolve()};
  const error=(e:Error)=>{server.off('listening',ready);reject(e)};
  server.once('error',error);
  server.listen(path,ready);
 });
}

export async function listenLink(dir:string,server:Server){
 const path=join(dir,'link.sock');
 privateDir(dir);
 check(Buffer.byteLength(path)<103);
 const lease=acquire(dir);
 try{
  const previous=lstatSync(path,{throwIfNoEntry:false})?socketIdentity(path):undefined;
  try{await bind(server,path)}
  catch(e){
   if(!previous||(e as NodeJS.ErrnoException).code!=='EADDRINUSE')throw e;
   const verify=()=>{lease.validate();check(previous===socketIdentity(path))};
   verify();
   await refused(path);
   await delay(80);
   verify();
   await refused(path);
   assertUnheld(path);
   verify();
   const dest=mkdtempSync(join(dir,'stale-'));
   verify();
   renameSync(path,join(dest,'link.sock'));
   lease.validate();
   await bind(server,path);
  }
  server.once('close',lease.release);
 }catch(e){
  lease.release();
  throw e;
 }
}
