import {lstatSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {requireMail} from './agent-mail-message.ts';
import {regular,syncPath} from './workspace-generation.ts';
// Device settings and capabilities live outside every portable backup.
export function deviceFile<T>(root:string,name:string){
 const path=join(root,'agent-mail-'+name);
 return {
  get():T|undefined{
   if(!lstatSync(path,{throwIfNoEntry:false}))return;
   const st=regular(path);
   requireMail(st.uid===process.getuid?.()&&!(st.mode&0o077)&&st.size<1048576);
   return JSON.parse(readFileSync(path,'utf8')) as T;
  },
  set(value:T){
   const tmp=path+'.'+randomUUID();
   const bytes=JSON.stringify(value);
   requireMail(Buffer.byteLength(bytes)<1048576,'设备记录已满，请保留现场并检查记录。');
   writeFileSync(tmp,bytes,{flag:'wx',mode:0o600,flush:true});
   renameSync(tmp,path);syncPath(root);
  }
 };
}
