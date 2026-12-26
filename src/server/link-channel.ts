import {connect} from 'node:net';
import {lstatSync,mkdirSync,readFileSync,realpathSync,renameSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {userInfo} from 'node:os';
import {join} from 'node:path';
import {regular,syncPath} from './workspace-generation.ts';
import {parseStrictJson} from './json-input.ts';

export function privateDir(dir:string,create=false){
 if(create&&!lstatSync(dir,{throwIfNoEntry:false}))mkdirSync(dir,{mode:0o700});
 const st=lstatSync(dir);
 if(!st.isDirectory()||realpathSync(dir)!==dir||st.uid!==userInfo().uid||st.mode&0o077)throw Error('UNSAFE');
}
export function localFile<T>(dir:string,name:string){
 const path=join(dir,name);
 return {
  read():T|undefined{
   privateDir(dir);
   if(!lstatSync(path,{throwIfNoEntry:false}))return;
   const st=regular(path);
   if(st.uid!==userInfo().uid||st.mode&0o077||st.size>1024*1024)throw Error('UNSAFE');
   return parseStrictJson(readFileSync(path)) as T;
  },
  save(value:T){
   privateDir(dir);
   const temp=join(dir,'.'+randomUUID());
   writeFileSync(temp,JSON.stringify(value),{flag:'wx',mode:0o600,flush:true});
   renameSync(temp,path);syncPath(dir);
  }
 };
}
export function linkCall(dir:string,input:object):Promise<Record<string,unknown>>{
 return new Promise((resolve,reject)=>{
  privateDir(dir);
  const path=join(dir,'link.sock'),s=lstatSync(path);
  if(!s.isSocket()||s.uid!==userInfo().uid)throw Error('OFFLINE');
  const peer=connect(path);
  const chunks:Buffer[]=[];let total=0;
  peer.setTimeout(5000,()=>peer.destroy(Error('TIMEOUT')));
  peer.on('error',reject);
  peer.on('connect',()=>peer.end(JSON.stringify(input)));
  peer.on('data',(d:Buffer)=>{
   if((total+=d.length)>4*1024*1024)peer.destroy(Error('TOO_LARGE'));
   else chunks.push(d);
  });
  peer.on('end',()=>{
   try{resolve(parseStrictJson(Buffer.concat(chunks)) as Record<string,unknown>)}
   catch{reject(Error('OFFLINE'))}
  });
 });
}
