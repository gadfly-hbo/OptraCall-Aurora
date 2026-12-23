import {closeSync,constants,fstatSync,lstatSync,openSync,readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual as same} from 'node:util';
import {containsResult} from '../../../src/server/agent-mail-message.ts';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import {marketAgent,type Action} from './market-agent.ts';
import type {AgentChannel} from './market-github.ts';
import {digest,ensure,replayMarket,uuid,type SignedEvent} from '../../../src/server/market-protocol.ts';
import {validateMarketSeal} from '../../../src/server/market-store.ts';

export const manualAction=(kind:string)=>['status','progress','blocked','unblocked','paused','resumed','renew','adopt','deliver','stopped'].includes(kind);
const present=(path:string)=>!!lstatSync(path,{throwIfNoEntry:false});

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

// Reuse only the original worker's local receipts. No new claim, automatic grant, device signing or replay.
export async function manualMini(ch:AgentChannel,root:string,tool:'codex'|'qoder',action:string,job:string,head?:string,message?:string){
 if(!manualAction(action)||!uuid(job)||(tool!=='codex'&&tool!=='qoder'))throw Error('USAGE');
 const {publisher,anchor}=ch.connection;
 ensure(!ch.scopedJob&&(!ch.actor||ch.actor.id===publisher&&ch.actor.login===ch.connection.login));
 const market=directory(root,'agent-mail-market'),dir=directory(market,digest(JSON.stringify(ch.connection)),job);
 const runner=directory(root,'agent-mail-runner');
 function receipt(row:SignedEvent){
  const saved=parseStrictJson(bytes(join(dir,row.parent+'.json'),2100000)) as {agent:string;event:unknown;data?:string};
  ensure(row.actor===publisher&&saved.agent===tool&&same(row.event,saved.event));
  if(row.event.kind==='deliver')ensure(saved.data&&digest(saved.data)===row.event.digest);
  return saved.data;
 }
 function released(rows:SignedEvent[],i:number){
  const source=rows[i-1],claim=rows[i],start=rows[i+1];
  ensure(source&&claim&&source.event.target===publisher&&source.event.handoff===claim.event.handoff);
  receipt(claim);
  for(const row of rows.slice(i+2))if(row.event.kind==='adopt')receipt(row);
  const request=bytes(join(directory(dir,'input-'+source.sha),'request.json'),980000);
  ensure(digest(request)===source.event.digest);
  const {mailAuthorization}=parseStrictJson(request) as {mailAuthorization:unknown};
  const seal=validateMarketSeal({task:job,key:source.event.operation,mailAuthorization},source.event,source.parent,ch.connection);
  const {authorizationId}=seal.mailAuthorization;
  ensure(uuid(authorizationId)&&seal.mailAuthorization.tool===tool);
  const slot=directory(runner,digest(authorizationId));
  const record=(name:string)=>parseStrictJson(bytes(join(slot,name+'.json'),4096)) as Record<string,unknown>;
  const {confirmedAt,expiresAt}=seal;
  ensure(same(record('reserved'),{job,tool,authorizationId,confirmedAt,expiresAt,...(seal.plan?{plan:seal.plan}:{})}));
  const release=record('released'),{at}=release;
  ensure(typeof at==='number'&&Number.isSafeInteger(at)&&at>=confirmedAt&&at<=Date.now()&&
   !present(join(runner,'active'))&&!present(join(slot,'work')));
  const local=parseStrictJson(bytes(join(root,'agent-mail-devices'),1048576)) as {seen:Record<string,string>;recovery?:unknown};
  if(release.unstartedClaim===claim.sha){
   ensure(!local.recovery&&local.seen[authorizationId]==='blocked'&&same(release,{at,unstartedClaim:claim.sha})&&
    (action==='status'||action==='stopped')&&!rows.slice(i+1).some(r=>r.event.kind==='start')&&
    !['launch','started','exit'].some(name=>present(join(slot,name+'.json'))));
   return;
  }
  ensure(start&&start.event.kind==='start'&&start.event.handoff===claim.event.handoff);
  receipt(start);
  const outcome=rows.slice(i+2).find(r=>r.event.kind==='blocked'||r.event.kind==='deliver');
  ensure(!local.recovery&&outcome);
  const status=outcome.event.kind==='deliver'?'delivered':'blocked';
  ensure(local.seen[authorizationId]===status&&
   (same(release,{at})||same(release,{at,status,head:outcome.sha,claim:claim.sha})));
  const data=receipt(outcome);
  // A failed pre-launch check can be safely released without ever creating a process.
  if(!present(join(slot,'launch.json'))){
   ensure(outcome.event.kind==='blocked'&&!present(join(slot,'started.json'))&&!present(join(slot,'exit.json')));
  }else if(present(join(slot,'withheld.json'))){
   const launch=record('launch');
   ensure(outcome.event.kind==='blocked'&&same(launch,record('withheld'))&&
    launch.job===job&&launch.head===start.sha&&launch.digest===source.event.digest&&
    typeof launch.at==='number'&&launch.at>=confirmedAt&&launch.at<=at&&
    !present(join(slot,'started.json'))&&!present(join(slot,'exit.json')));
  }else{
   const launch=record('launch'),{startedAt}=record('started'),exit=record('exit');
   ensure(launch.job===job&&launch.head===start.sha&&launch.digest===source.event.digest&&
    typeof startedAt==='number'&&Number.isSafeInteger(startedAt)&&startedAt>=confirmedAt&&startedAt<expiresAt&&
    exit.startedAt===startedAt&&typeof exit.endedAt==='number'&&Number.isSafeInteger(exit.endedAt)&&
    exit.endedAt>=startedAt&&exit.endedAt<=at&&
    (exit.status==='exited'||exit.status==='stopped'&&outcome.event.kind==='blocked'));
  }
  return data?JSON.parse(data).mailResult.digest:undefined;
 }
 let check:()=>void,original:string|undefined,owner:string|undefined;
 const channel:AgentChannel={
  ...ch,
  async read(id){
   ensure(id===job);
   const rows=await ch.read(id),state=replayMarket(job,publisher,anchor,rows);
   const i=rows.findLastIndex(r=>r.event.kind==='claim'),claim=rows[i];
   ensure(claim&&new Set(rows.map(r=>r.sha)).size===rows.length);
   if(owner){
    ensure(claim.sha===owner);
   }else{
    const last=rows.at(-1)!;
    if(action==='status'&&last.event.kind==='stopped')receipt(last);
    else ensure(state.worker===publisher&&(state.started||action==='status'||action==='stopped')&&state.target===publisher&&
     (action==='status'||state.head===head));
    const clarification=rows.some(r=>r.event.handoff===state.active&&r.event.kind==='blocked'&&
     r.event.message.startsWith(tool+' · 请发单人澄清：'));
    if(state.offer||state.questions.length||clarification)ensure(['status','adopt','blocked','paused','renew','stopped'].includes(action));
    check=()=>{original=released(rows,i);};
    check();owner=claim.sha;
   }
   return rows;
  },
  async append(event,parent,data,beforeCommit){
   return ch.append(event,parent,data,()=>{beforeCommit?.();check();});
  }
 };
 // The original automatic packet had a device signature. Stripping it must not turn it into a supplement.
 const agent=marketAgent(channel,market,Date.now,raw=>{
  const packet=JSON.parse(raw);
  ensure(!packet.mailResult&&digest(raw)!==original&&(packet.files.length||containsResult(packet.body)));
  return raw;
 });
 return action==='status'?agent.status(tool,job):agent.act(tool,action as Action,job,head!,message);
}
