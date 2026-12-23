import {closeSync,constants,fstatSync,lstatSync,openSync,readFileSync,readdirSync,realpathSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual as same} from 'node:util';
import {verifyGrant,verifyResult} from './agent-mail-signature.ts';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import type {AgentChannel} from './market-github.ts';
import {digest,ensure,replayMarket,uuid,type SignedEvent} from '../../../src/server/market-protocol.ts';

export type MiniRecoveryRef=Readonly<{authorizationId:string;job:string;head:string}>;
type Reader=Pick<AgentChannel,'connection'|'actor'|'scopedJob'|'verify'|'activation'|'read'|'download'>;
type Recovery={project?:{head:string;startedAt:number;endedAt:number};timeout?:boolean;draft?:string;status:'delivered'|'blocked'|'stopped'|'unknown';message:string};

// Only the exact read-back result can authorize release, synchronously after the Host's policy check.
const releases=new WeakMap<Recovery,()=>void>();
export function releaseRecoveredMini(result:Recovery):boolean{
 const release=releases.get(result);
 if(!release)return false;
 releases.delete(result);
 try{release();return true;}catch{return false;}
}

function directory(root:string,...parts:string[]){
 for(const part of parts){
  root=join(root,part);
  const s=lstatSync(root);
  ensure(s.isDirectory()&&s.uid===process.getuid?.()&&!(s.mode&0o077)&&realpathSync(root)===root);
 }
 return root;
}
function bytes(path:string,max:number){
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const s=fstatSync(fd);
  ensure(s.isFile()&&s.uid===process.getuid?.()&&!(s.mode&0o077)&&s.nlink===1&&s.size<=max);
  const data=readFileSync(fd);ensure(data.length===s.size);return data;
 }finally{closeSync(fd);}
}
const present=(path:string)=>!!lstatSync(path,{throwIfNoEntry:false});
function latest(row:SignedEvent){
 const at=Date.parse(row.at);
 return at%1000===0?at+999:at;
}

// Never call marketAgent.status here. It materializes inputs and extends local history.
export async function recoverMini(ch:Reader,root:string,ref:MiniRecoveryRef,issuer:string,receiver:string):Promise<Recovery>{
 try{
  const {authorizationId,job,head}=ref,{publisher,anchor}=ch.connection;
  ensure(uuid(authorizationId)&&uuid(job)&&/^[a-f0-9]{40}$/.test(head)&&
   (!ch.scopedJob||ch.scopedJob===job)&&(ch.actor?.id??publisher)===publisher);
  const runner=directory(root,'agent-mail-runner'),slot=directory(runner,digest(authorizationId));
  const dir=directory(root,'agent-mail-market',digest(JSON.stringify(ch.connection)),job);
  const history=directory(dir,'history');
  await ch.verify();
  const since=await ch.activation(),rows=await ch.read(job);
  replayMarket(job,publisher,anchor,rows);
  const i=rows.findIndex(r=>r.sha===head),source=rows[i],claim=rows[i+1],start=rows[i+2],last=rows.at(-1);
  ensure(source&&claim&&start&&last&&rows.length>i+3&&Date.parse(rows[0]!.at)>=since&&
   new Set(rows.map(r=>r.sha)).size===rows.length);
  const state=replayMarket(job,publisher,anchor,rows.slice(0,-1));
  const request=await ch.download(source),grant=verifyGrant(request,source,ch.connection,issuer,receiver);
  const {tool,confirmedAt,expiresAt,handoff}=grant;
  ensure(grant.authorizationId===authorizationId&&claim.event.kind==='claim'&&start.event.kind==='start'&&
   claim.event.attempt===state.attempt&&latest(claim)>=confirmedAt&&state.active===handoff&&
   state.started&&state.target===publisher&&state.worker===publisher&&!state.offer);
  const kind=last.event.kind;
  ensure((kind==='deliver'||kind==='blocked'||kind==='stopped')&&state.stopping===(kind==='stopped'));
  const data=kind==='deliver'?await ch.download(last):undefined;
  if(data!==undefined)verifyResult(data,last,rows,grant,receiver);
  ensure(same(rows,await ch.read(job)));
  const files=new Map<string,string>();
  function read(path:string,max:number){
   const data=bytes(path,max);
   files.set(path,digest(data));return data;
  }
  ensure(read(join(directory(dir,'input-'+head),'request.json'),980000).equals(Buffer.from(request)));

  // Only the last signed commit can be missing from the frozen prefix after a lost acknowledgement.
  for(const [index,row] of rows.entries()){
   const path=join(history,String(index));
   if(index!==rows.length-1||present(path))ensure(read(path,40).toString()===row.sha);
  }
  ensure(!present(join(history,String(rows.length)))&&!present(join(dir,last.sha+'.json')));
  function receipt(row:SignedEvent,payload?:string){
   ensure(row.event.handoff===handoff&&row.actor===publisher&&row.event.message.startsWith(tool+' · '));
   const intent=parseStrictJson(read(join(dir,row.parent+'.json'),2100000));
   ensure(same(intent,{agent:tool,event:row.event,...(payload===undefined?{}:{data:payload})}));
  }
  receipt(claim);receipt(start);receipt(last,data);
  const record=(name:string)=>parseStrictJson(read(join(slot,name+'.json'),4096)) as Record<string,unknown>;
  ensure(same(record('reserved'),{job,tool,authorizationId,confirmedAt,expiresAt,...(grant.plan?{plan:grant.plan}:{})}));
  const launch=record('launch'),{startedAt}=record('started'),exit=record('exit'),{endedAt}=exit;
  ensure(launch.job===job&&launch.head===start.sha&&launch.digest===grant.digest&&!present(join(slot,'work')));
  ensure(typeof launch.at==='number'&&Number.isSafeInteger(launch.at)&&launch.at>=Date.parse(start.at)&&
   typeof startedAt==='number'&&Number.isSafeInteger(startedAt)&&startedAt>=launch.at&&startedAt>=confirmedAt&&
   startedAt<expiresAt&&startedAt+120000<state.until&&exit.startedAt===startedAt&&
   typeof endedAt==='number'&&Number.isSafeInteger(endedAt)&&endedAt>=startedAt&&endedAt<=latest(last)&&endedAt<=Date.now()&&
   (exit.status==='exited'||exit.status==='stopped'));
  for(const row of rows.slice(i+3,-1)){
   if(row.event.kind==='progress')receipt(row);
   else ensure(['stop','paused','resumed','clarify','reply','resend','cancel'].includes(row.event.kind));
  }
  const known=(result:Recovery)=>{
   if(!present(join(slot,'owner.json')))return result;
   const {dev,ino,marker,job:ownerJob,authorizationId:ownerId}=record('owner');
   ensure(uuid(marker)&&ownerJob===job&&ownerId===authorizationId);
   releases.set(result,()=>{
    ensure(ref.authorizationId===authorizationId&&ref.job===job&&ref.head===head);
    directory(root,'agent-mail-runner',digest(authorizationId));
    directory(root,'agent-mail-market',digest(JSON.stringify(ch.connection)),job,'history');
    directory(dir,'input-'+head);
    for(const [path,hash] of files)ensure(digest(bytes(path,2100000))===hash);
    ensure(!present(join(slot,'work'))&&!present(join(history,String(rows.length)))&&!present(join(dir,last.sha+'.json')));
    const archived=join(slot,'released-lock'),moved=present(archived);
    const lock=moved?directory(slot,'released-lock'):directory(runner,'active');
    const s=lstatSync(lock);
    ensure(s.dev===dev&&s.ino===ino&&same(readdirSync(lock),[marker]));
    directory(lock,marker);
    const receipt=join(slot,'released.json'),details={status:result.status,head:last.sha,claim:claim.sha};
    if(present(receipt)){
     const saved=parseStrictJson(bytes(receipt,4096)) as {at:number};
     ensure(Number.isSafeInteger(saved.at)&&saved.at>=endedAt&&saved.at<=Date.now()&&
      (same(saved,{at:saved.at})||same(saved,{at:saved.at,...details})));
    }else{
     ensure(!moved);
     writeFileSync(receipt,JSON.stringify({at:Date.now(),...details}),{mode:0o600,flag:'wx',flush:true});
    }
    // A nonempty permanent destination makes concurrent attempts unable to move a new active slot.
    if(!moved)renameSync(lock,archived);
   });
   setImmediate(()=>releases.delete(result)).unref();
   return Object.freeze(result);
  };
  if(kind==='stopped')return known({status:'stopped',message:'已核实本机执行结束和原任务停止回执。'});
  ensure(endedAt+120000<state.until);
  const project=grant.plan?.access&&(kind==='deliver'||exit.reason==='local')?{project:{head:last.sha,startedAt,endedAt}}:{};
  if(kind==='blocked')return known({status:'blocked',...project,...(exit.reason==='timeout'?{timeout:true,...(typeof exit.draft==='string'?{draft:exit.draft}:{})}:{}),message:'已核实本机执行结束，原任务受阻，未交付。'});
  ensure(data&&exit.status==='exited'&&rows.length===i+5&&rows[i+3]!.event.kind==='progress'&&!state.questions.length);
  const result=JSON.parse(data);
  ensure(result.mailResult.startedAt===startedAt&&result.mailResult.endedAt===endedAt);
  return known({status:'delivered',...project,message:result.kind==='stage'?'已核实阶段成果回执，尚无最终交付。':'已核实最终交付回执，等待发单人验收。'});
 }catch{
  return {status:'unknown',message:'执行或市场回执未核实，保留占用，不会自动重跑。请人工核对原任务。'};
 }
}
