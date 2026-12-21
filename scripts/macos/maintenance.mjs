// Private, single-use rendezvous under the existing launcher operation lock.
// No network control endpoint. Only one side can rename the request.
import {readFileSync,writeFileSync,renameSync,unlinkSync,lstatSync,realpathSync,watchFile,unwatchFile} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {processIdentityEnvironment} from './guards.mjs';

const present=path=>lstatSync(path,{throwIfNoEntry:false});
function read(path){
 const st=lstatSync(path);
 if(!st.isFile()||st.nlink!==1||st.uid!==process.getuid()||(st.mode&0o077)||st.size>65536||realpathSync(path)!==path)throw Error('Unsafe maintenance record.');
 return JSON.parse(readFileSync(path,'utf8'));
}
const save=(path,data)=>writeFileSync(path,JSON.stringify(data),{mode:0o600,flag:'wx',flush:true});

export function observeUpdates(lock,token,repo,host){
 const request=join(lock,'request'),handoff=join(lock,'handoff');
 let pending,timer;
 function cancel(){
  clearInterval(timer);
  pending?.gate?.resume();
  pending=undefined;
 }
 function verified(owner){
  const ps=execFileSync('/bin/ps',['-ww','-p',String(owner.pid),'-o','lstart=','-o','command='],
   {encoding:'utf8',env:processIdentityEnvironment(),timeout:2000}).trim();
  return ps===owner.snapshot&&ps.endsWith(join(repo,'scripts/macos/launcher.mjs')+' update');
 }
 function check(){
  try{
   if(!present(request))return cancel();
   const q=read(request),owner=read(join(lock,'owner.json'));
   if(typeof q.id!=='string'||q.token!==token||owner.repo!==repo||q.pid!==owner.pid||q.id!==owner.id||!Number.isSafeInteger(q.until)||
      Date.now()>=q.until||!Number.isInteger(owner.pid)||owner.pid<2)return cancel();
   if(!pending||pending.id!==q.id){
    cancel();
    if(!verified(owner))return;
    pending={id:q.id};
    timer=setInterval(check,250);
   }
   process.kill(owner.pid,0);
   // An exclusive operation can finish without changing the request file.
   if(!pending.gate){
    try{pending.gate=host.beginUpdate();}catch{return;}
   }
   if(!pending.gate.ready())return;
   if(!verified(owner)||read(request).id!==q.id||Date.now()>=q.until)return cancel();
   // No await between the final admission check, claim and irrevocable close.
   renameSync(request,handoff);
   unwatchFile(request,check);clearInterval(timer);
   host.finishUpdate().then(()=>save(join(lock,'drained'),{id:q.id,token})).catch(()=>{process.exitCode=1;});
  }catch{cancel();}
 }
 watchFile(request,{persistent:false,interval:250},check);
}

export async function waitForHandoff(lock,instance,id,observe){
 if(instance.maintenance!==1)throw Error('Running version cannot prove a safe handoff. Original Host preserved.');
 const request=join(lock,'request'),handoff=join(lock,'handoff'),until=Date.now()+120000;
 let cancelled=false;
 const abort=()=>{cancelled=true;};
 process.on('SIGINT',abort);process.on('SIGTERM',abort);
 try{
  save(request,{id,pid:process.pid,token:instance.token,until});
  while(!present(handoff)){
   if(cancelled||Date.now()>=until||!observe()){
    try{renameSync(request,join(lock,'cancelled'));}
    catch(error){if(error.code==='ENOENT'&&present(handoff))break;throw error;}
    unlinkSync(join(lock,'cancelled'));
    throw Error('Maintenance cancelled or timed out before handoff. No update applied.');
   }
   await delay(100);
  }
  const receipt=read(handoff);
  if(receipt.id!==id||receipt.token!==instance.token)throw Error('Unverified handoff.');
  for(let i=0;i<100;i++){
   if(!observe()){
    const proof=read(join(lock,'drained'));
    if(proof.id!==id||proof.token!==instance.token)throw Error('Unverified drain.');
    unlinkSync(join(lock,'drained'));
    return;
   }
   await delay(100);
  }
  throw Error('Shutdown unconfirmed. No update applied.');
 }finally{
  process.off('SIGINT',abort);process.off('SIGTERM',abort);
 }
}
