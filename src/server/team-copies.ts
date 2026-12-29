import {closeSync,constants,fstatSync,fsyncSync,lstatSync,mkdirSync,openSync,readdirSync,readFileSync,realpathSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {uuid} from '../shared/cloud-knowledge.ts';
import {regular,syncPath} from './workspace-generation.ts';

// One authorized local copy per receipt. Never part of an exported SQLite
// backup. A restored receipt alone cannot reconstruct it from personal data.
export function teamCopies(root:string){
 const dir=join(root,'team-copies');
 let timer:NodeJS.Timeout|undefined,next=Infinity;
 function checkDirectory(){
  const d=lstatSync(dir);
  if(!d.isDirectory()||realpathSync(dir)!==dir||d.uid!==process.getuid!()||(d.mode&0o077))throw Error('Unsafe copy directory');
 }
 function path(ref:string,end:number){
  if(!uuid(ref)||!Number.isSafeInteger(end)||end<=0)throw Error('Invalid copy');
  checkDirectory();
  return join(dir,ref+'.'+end);
 }
 function status(ref:string,end:number){
  try{
   const file=path(ref,end);
   if(!lstatSync(file,{throwIfNoEntry:false}))return 'absent';
   const info=regular(file);
   return info.uid===process.getuid!()&&!(info.mode&0o077)?'present':'unknown';
  }catch{return 'unknown';}
 }
 function discard(ref:string,end:number){
  const state=status(ref,end);
  if(state==='absent')return true;
  if(state!=='present')return false;
  try{unlinkSync(path(ref,end));syncPath(dir);return status(ref,end)==='absent';}
  catch{return false;}
 }
 function close(){
  clearTimeout(timer);timer=undefined;next=Infinity;
 }
 function schedule(at:number){
  if(at>=next)return;
  close();next=at;
  timer=setTimeout(sweep,Math.max(1,Math.min(2147483647,at-Date.now())));
  timer.unref();
 }
 function sweep(){
  close();
  try{
   if(!lstatSync(dir,{throwIfNoEntry:false}))return;
   const now=Date.now();
   checkDirectory();
   // Include interrupted writes even if their transaction never committed.
   // The filename is for disposal only. It cannot authorize any read.
   for(const name of readdirSync(dir)){
    const [ref,deadline]=name.split('.');
    const end=Number(deadline);
    if(!uuid(ref)||!Number.isSafeInteger(end)||end<=0||name!==ref+'.'+end)continue;
    if(end>now)schedule(end);
    else if(!discard(ref,end))schedule(now+60000);
   }
  }catch{schedule(Date.now()+60000);}
 }
 function put(ref:string,end:number,body:string){
  if(!lstatSync(dir,{throwIfNoEntry:false})){
   mkdirSync(dir,{mode:0o700});syncPath(root);
  }
  const fd=openSync(path(ref,end),'wx',0o600);
  schedule(end);
  try{
   try{writeFileSync(fd,body);fsyncSync(fd);}finally{closeSync(fd);}
   syncPath(dir);
  }catch(error){discard(ref,end);throw error;}
 }
 function read(ref:string,end:number){
  if(status(ref,end)!=='present')return;
  try{
   const fd=openSync(path(ref,end),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   try{
    const s=fstatSync(fd);
    if(!s.isFile()||s.nlink!==1||s.size>32768)return;
    return readFileSync(fd,'utf8');
   }finally{closeSync(fd);}
  }catch{return;}
 }
 return {put,read,discard,sweep,status,close};
}
