import fs,{chmodSync,lstatSync,mkdtempSync,renameSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {connect,type Server} from 'node:net';
import {userInfo} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {localFile,privateDir} from './link-channel.ts';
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
 return [s.dev,s.ino,s.birthtimeNs,s.ctimeNs].join(':');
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
 // libuv unlinks its bind path unconditionally on close. Bind to a private
 // throwaway name of the same length, then publish with exclusive link(2).
 // No server, including a losing one, ever auto-unlinks the public name.
 try{
  // A socket bound but not listening (even under a different original
  // name) may refuse connections. Reclaim only our own last publication.
  const receipt=localFile<{socket:string}>(dir,'listener-id.json');
  const saved=receipt.read();
  if(saved!==undefined)check(saved&&typeof saved.socket==='string'&&/^\d+:\d+:\d+:\d+$/.test(saved.socket));
  const previous=lstatSync(path,{throwIfNoEntry:false})?socketIdentity(path):undefined;
  const stage=mkdtempSync(dir+'/.'),local=join(stage,'s');
  try{
   await bind(server,local);
   chmodSync(local,0o700);
   const source=socketIdentity(local);
   function publish(){
    lease.validate();
    check(source===socketIdentity(local));
    fs.linkSync(local,path);
   }
   try{publish()}
   catch(e){
    if(!previous||(e as NodeJS.ErrnoException).code!=='EEXIST')throw e;
    const verify=()=>{lease.validate();check(previous===socketIdentity(path))};
    verify();
    await refused(path);
    await delay(80);
    verify();
    await refused(path);
    if(saved?.socket!==previous)throw Error('LINK_UNKNOWN');
    verify();
    const dest=mkdtempSync(join(dir,'stale-'));
    check(receipt.read()?.socket===previous);
    verify();
    renameSync(path,join(dest,'link.sock'));
    publish();
   }
   const published=identity(local);
   unlinkSync(local);
   lease.validate();
   const socket=socketIdentity(path);
   check(identity(path)===published);
   function retire(){
    try{
     lease.validate();
     if(socketIdentity(path)===socket)unlinkSync(path);
    }catch{/* Path changed or disappeared. Preserve ambiguous state. */}
   }
   try{receipt.save({socket})}
   catch(e){retire();throw e}
   server.once('close',()=>{retire();lease.release()});
  }catch(e){
   if(server.listening)await new Promise<void>(resolve=>server.close(()=>resolve()));
   throw e;
  }finally{
   try{rmdirSync(stage)}catch{/* Never recursively remove an unexpected entry. */}
  }
 }catch(e){
  lease.release();
  throw e;
 }
}
