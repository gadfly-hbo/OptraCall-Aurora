import {digest,ensure,replayMarket,uuid} from '../../../src/server/market-protocol.ts';
import {verifyGrant,type VerifiedGrant} from './agent-mail-signature.ts';
import {compareJobs,maxWindow} from '../../../src/server/agent-mail-schedule.ts';
import {messageText} from '../../../src/server/agent-mail-message.ts';
import type {MailTransport} from './agent-mail-transport.ts';
import type {AgentChannel} from './market-github.ts';
import {parseStrictJson} from '../../../src/server/json-input.ts';

type Tool=VerifiedGrant['tool'];
export type Reminder={v:1;notice:string;job:string;handoff:string;head:string;target:Tool|'manual';expiresAt:number};
export type QueueEntry={grant:VerifiedGrant;title:string;pending?:boolean;retryAt?:number};
type Context={sender:string;other:string;issuer:string;receiver:string;since:number;enabled:Record<Tool,number>;
 transport:Pick<MailTransport,'read'|'list'>;ch:Pick<AgentChannel,'connection'|'read'|'download'|'activation'>;stale?:()=>boolean};
type Cache={checkedAt?:string;seen:Record<string,string>;deferred?:Record<string,number>;queue?:QueueEntry[]};
export const reminderTitle=(id:string)=>'【Aurora 市场提醒】'+id;
export const eligibleTime=(g:VerifiedGrant,since:number,enabled:Record<Tool,number>)=>
 !!enabled[g.tool]&&enabled[g.tool]<=g.confirmedAt&&since<=g.confirmedAt&&g.confirmedAt<=Date.now()&&Date.now()<g.expiresAt;

// A saved queue entry is only a hint. Re-read the exact signed source, even after a restart.
export function queueSince(since:number,checkedAt?:string){
 return Math.max(since-60000,Date.now()-maxWindow-60000,checkedAt?Date.parse(checkedAt)-300000:0);
}
export async function scanQueue(c:Context,state:Cache){
 const {ch,transport,enabled,since}=c;
 const rows=await transport.list('inbox',queueSince(since,state.checkedAt));
 const prefix=reminderTitle('');
 const candidates=rows.filter(row=>row.subject.startsWith(prefix)&&uuid(row.subject.slice(prefix.length)));
 const pending=new Set(candidates.map(row=>digest(row.id)));
 const deferred=state.deferred??={};
 for(const id of Object.keys(deferred))if(!pending.has(id))delete deferred[id];
 const queue=new Map<string,QueueEntry>();
 let activation:Promise<number>|undefined;
 let failed=false,remaining=50,incomplete=false;
 async function verify(n:Reminder){
  if(c.stale?.()||state.seen[n.notice]||queue.has(n.notice)||n.expiresAt<=Date.now())return;
  const events=await ch.read(n.job),latest=events.at(-1);
  if(!latest||latest.sha!==n.head||latest.event.handoff!==n.handoff)return;
  const route=ch.connection,view=replayMarket(n.job,route.publisher,route.anchor,events);
  if(view.head!==n.head||view.active!==n.handoff||view.worker||view.target!==route.publisher)return;
  // Match the agent's activation gate before ranking. Idle polls need no market request.
  activation??=ch.activation();
  if(Date.parse(events[0]!.at)<await activation)return;
  const data=await ch.download(latest);
  if(!Object.hasOwn(JSON.parse(data),'mailAuthorization'))return;
  // A different pairing (including an isolated trial) is not a temporary outage.
  let grant:VerifiedGrant;
  try{grant=verifyGrant(data,latest,route,c.issuer,c.receiver);}catch{return;}
  ensure(grant.expiresAt===n.expiresAt&&grant.authorizationId===n.notice&&grant.tool===n.target&&grant.job===n.job);
  if(eligibleTime(grant,since,enabled))queue.set(n.notice,{grant,title:latest.event.message});
 }
 for(const item of state.queue??[]){
  const {job,authorizationId:notice,handoff,head,expiresAt,tool:target}=item.grant;
  if(state.seen[notice]||!eligibleTime(item.grant,since,enabled))continue;
  if(item.retryAt&&item.retryAt>Date.now()){
   queue.set(notice,{...item,pending:true});failed=true;continue;
  }
  try{await verify({v:1,job,notice,handoff,head,expiresAt,target});}
  catch{queue.set(notice,{...item,pending:true});failed=true;}
 }
 for(const row of candidates){
  const notice=row.subject.slice(prefix.length),id=digest(row.id);
  if(c.stale?.())break;
  if(state.seen[notice]||queue.has(notice))continue;
  if((deferred[id]??0)>Date.now()){
   if(deferred[id]!==Number.MAX_SAFE_INTEGER)failed=true;
   continue;
  }
  if(!remaining--){incomplete=failed=true;break;}
  try{
   const letter=await transport.read(row.id);
   deferred[id]=Number.MAX_SAFE_INTEGER;
   if(letter.subject!==row.subject||letter.attachments.length||letter.from!==c.other||letter.to.length!==1||letter.to[0]!==c.sender)continue;
   const text=messageText(letter);if(!text||text.length>800)continue;
   let n:Reminder;try{n=parseStrictJson(Buffer.from(text)) as Reminder;}catch{continue;}
   if(!n||Object.keys(n).sort().join(',')!=='expiresAt,handoff,head,job,notice,target,v'||n.v!==1||n.notice!==notice||!uuid(n.job)||
     !uuid(n.handoff)||(n.target!=='codex'&&n.target!=='qoder')||!enabled[n.target]||!Number.isSafeInteger(n.expiresAt)||
     !/^[a-f0-9]{40}$/.test(n.head))continue;
   await verify(n);
  }catch{deferred[id]=Date.now()+120000;failed=true;}
 }
 return {queue:[...queue.values()].sort((a,b)=>compareJobs(a.grant,b.grant)),failed,incomplete};
}
