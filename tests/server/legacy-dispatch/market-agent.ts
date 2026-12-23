import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {mkdirSync,realpathSync,lstatSync,openSync,closeSync,readFileSync,fstatSync,constants,writeFileSync} from 'node:fs';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import type {AgentChannel} from './market-github.ts';
import {contract,digest,ensure,replayMarket,uuid,type MarketEvent,type SignedEvent} from '../../../src/server/market-protocol.ts';

export function marketAgent(ch:AgentChannel,root:string,clock=Date.now,seal?:(raw:string)=>string,loadProposal=true,deferStartIntent=false,reviewedFile?:string){
 const {publisher,anchor}=ch.connection;
 const actor=ch.actor??{id:publisher,login:ch.connection.login};
 const identity=actor.id===publisher?ch.connection:{...ch.connection,worker:actor.id};
 // Leave time for GitHub to sign after local validation. Never treat expiry as a release.
 const margin=120000;
 async function gate(){
  await ch.verify();
  return ch.activation();
 }
 async function read(job:string,since:number){
  ensure(uuid(job));
  const rows=await ch.read(job);
  const state=replayMarket(job,publisher,anchor,rows);
  // Freeze the verified prefix. Concurrent observers may agree but cannot replace it.
  const history=directory(folder(job),'history');
  for(const [index,row] of rows.entries()){
   const file=join(history,String(index));
   if(!lstatSync(file,{throwIfNoEntry:false}))store(file,row.sha);
   ensure(bytes(file,40).toString()===row.sha);
  }
  ensure(!lstatSync(join(history,String(rows.length)),{throwIfNoEntry:false}));
  const current=rows.find(r=>r.event.handoff===state.active&&['publish','replace','propose'].includes(r.event.kind));
  const eligible=!!current&&Date.parse(rows[0]!.at)>=since&&
   (ch.scopedJob?ch.scopedJob===job&&state.target===actor.id:!state.target||state.target===actor.id);
  return {rows,state,current,eligible};
 }
 async function list(){
  const since=await gate(),items=[];
  for(const job of await ch.jobs(since)){
   const {state,current,eligible}=await read(job,since);
   if(eligible&&!state.worker)items.push({job,head:state.head,title:current!.event.message,directed:!!state.target});
  }
  return items;
 }
 function folder(job:string){
  return directory(directory(directory(root),digest(JSON.stringify(identity))),job);
 }
 function entry(dir:string,head:string){
  ensure(/^[a-f0-9]{40}$/.test(head));
  const path=join(dir,head+'.json');
  if(!lstatSync(path,{throwIfNoEntry:false}))return null;
  // The frozen JSON payload may double in size when escaped inside the intent.
  return parseStrictJson(bytes(path,2100000)) as Intent;
 }
 function owns(dir:string,agent:Agent,rows:SignedEvent[]){
  const claim=rows.findLast(r=>r.event.kind==='claim');
  if(!claim||claim.actor!==actor.id)return false;
  const saved=entry(dir,claim.parent);
  return saved?.agent===agent&&same(saved.event,claim.event);
 }
 async function input(dir:string,current:SignedEvent){
  const raw=await ch.download(current);
  ensure(digest(raw)===current.event.digest&&Buffer.byteLength(raw)<980000);
  const data=parseStrictJson(Buffer.from(raw)) as {title:string;version:number;body:string;references:unknown[];
   materials:{body:string|null;bodySha256:string|null}[];files:{name:string;sizeBytes:number;sha256:string;base64:string}[]};
  ensure(data.title.slice(0,200)===current.event.message&&typeof data.body==='string'&&Number.isSafeInteger(data.version)&&data.version>0);
  ensure(Array.isArray(data.references)&&Array.isArray(data.materials)&&Array.isArray(data.files));
  for(const m of data.materials)ensure(m.body===null?m.bodySha256===null:typeof m.body==='string'&&digest(m.body)===m.bodySha256);
  let total=0;
  const files=data.files.map(f=>{
   ensure(typeof f.name==='string'&&typeof f.base64==='string');
   const buf=Buffer.from(f.base64,'base64');
   total+=buf.length;
   ensure(total<=700000&&buf.length===f.sizeBytes&&buf.toString('base64')===f.base64&&digest(buf)===f.sha256);
   return buf;
  });
  // Remote filenames are descriptive metadata and never enter local paths.
  const path=directory(dir,'input-'+current.sha);
  const exact=(name:string,value:Buffer)=>{
   const dest=join(path,name);
   if(!lstatSync(dest,{throwIfNoEntry:false}))store(dest,value);
   ensure(bytes(dest,980000).equals(value));
  };
  exact('request.json',Buffer.from(raw));
  files.forEach((file,i)=>exact('file-'+(i+1),file));
  return path;
 }
 // Adoption acknowledges the previous Issue, even though the event carries the next handoff.
 async function issueHistory(agent:Agent,job:string,handoff:string){
  const since=await gate();
  const {rows,state}=await read(job,since);
  ensure(rows[0]&&Date.parse(rows[0].at)>=since);
  const dir=folder(job),receipts:SignedEvent[]=[];
  let active:string|null=null;
  for(const row of rows){
   const {event:e}=row;
   if(active===handoff&&row.actor===actor.id&&actions.some(k=>k===e.kind)){
    const saved=entry(dir,row.parent);
    if(saved?.agent===agent&&same(saved.event,e))receipts.push(row);
   }
   if(['publish','replace','adopt'].includes(e.kind))active=e.handoff;
   if(['withdraw','decline','stopped'].includes(e.kind))active=null;
  }
  return {active:state.active===handoff,receipts};
 }
 async function status(agent:Agent,job:string,handoff?:string){
  const {eligible,state,rows,current}=await read(job,await gate());
  ensure(rows.length&&(!state.active||eligible)&&(!handoff||state.active===handoff));
  const dir=folder(job),pending=entry(dir,state.head);
  const owned=state.worker===actor.id&&owns(dir,agent,rows);
  const usable=owned&&!state.stopping&&clock()+margin<state.until&&current;
  return {input:usable?await input(dir,usable):null,output:usable?directory(dir,'output-'+usable.sha):null,
   job,title:current?.event.message,head:state.head,owned,started:state.started,
   until:state.until,stopping:state.stopping,offer:state.offer,
   proposedInput:loadProposal&&usable&&state.offer?await input(dir,rows.find(r=>r.event.handoff===state.offer&&r.event.kind==='propose')!):null,
   pending:pending?{agent:pending.agent,kind:pending.event.kind,operation:pending.event.operation}:null,
   events:rows.map(({event:e,sha,at})=>({sha,at,kind:e.kind,operation:e.operation,message:e.message}))};
 }
 async function act(agent:Agent,action:Action,job:string,head:string,message=''){
  const {eligible,state,rows,current}=await read(job,await gate());
  ensure(eligible&&state.head===head&&state.active&&current);
  const dir=folder(job);
  const saved=entry(dir,head);
  if(action==='retry')ensure(saved&&saved.agent===agent&&saved.event.operation===message);
  else if(saved)throw Error('PENDING');
  const kind=action==='retry'?saved!.event.kind:action;
  ensure(actions.some(a=>a===kind));
  const beforeCommit=()=>{
   if(kind!=='claim'&&kind!=='stopped'&&clock()+margin>=state.until)throw Error('LEASE_ENDING');
  };
  let data:string|undefined;
  let handoff=state.active;
  if(kind==='claim'){
   ensure(!state.worker&&!state.stopping);
   await input(dir,current);
  }else{
   ensure(state.worker===actor.id&&owns(dir,agent,rows));
   if(kind==='stopped')ensure(state.stopping);
   else{
    ensure(!state.stopping);beforeCommit();
    if(kind==='start')ensure(!state.started);
    else if(kind==='adopt'){
     const offer=rows.find(r=>r.event.kind==='propose'&&r.event.handoff===state.offer);
     ensure(state.offer&&offer);
     handoff=state.offer;
     await input(dir,offer);
    }else if(kind!=='renew')ensure(state.started);
    await input(dir,current);
    if(kind==='deliver'){
     ensure(!state.offer);
     data=saved?saved.data:reviewedFile??delivery(directory(dir,'output-'+current.sha));
     if(!saved&&seal)data=seal(data!);
     ensure(data&&Buffer.byteLength(data)<980000);
     ensure(!rows.some(r=>r.event.handoff===handoff&&r.event.kind==='deliver'&&r.event.digest===digest(data!)));
    }
   }
  }
  const event:MarketEvent={contract,job,operation:saved?.event.operation??randomUUID(),handoff,
   attempt:state.attempt+Number(kind==='claim'),kind,target:null,message:saved?.event.message||agent+' · '+(message.trim()||kind),digest:data?digest(data):null};
  if(saved)ensure(same(saved.event,event));
  // Validate the proposed transition before reserving this exact parent.
  const at=new Date(clock()).toISOString();
  replayMarket(job,publisher,anchor,[...rows,{actor:actor.id,login:actor.login,sha:digest(event.operation).slice(0,40),parent:head,verified:true,at,event}]);
  beforeCommit();
  const record=()=>store(join(dir,head+'.json'),JSON.stringify({agent,event,data}));
  // Mini rechecks its permission at the publisher's conditional write. A pause
  // before that check must not leave a pending operation for a request never made.
  const defer=!saved&&(deferStartIntent&&(kind==='claim'||kind==='start')||kind==='deliver'&&reviewedFile!==undefined);
  if(!saved&&!defer)record();
  try{
   const sha=await ch.append(event,head,data,()=>{beforeCommit();if(defer)record();});
   const after=await status(agent,job);
   ensure(after.events.some(e=>e.sha===sha&&e.operation===event.operation));
   return after;
  }catch(error){
   if(error instanceof Error&&error.message==='LEASE_ENDING')throw error;
   throw Error('UNKNOWN');
  }
 }
 return {list,status,act,issueHistory};
}

export type Agent='codex'|'qoder'|'external';
export const actions=['claim','start','progress','blocked','unblocked','paused','resumed','renew','stopped','deliver','adopt'] as const;
export type Action=typeof actions[number]|'retry';
type Intent={agent:Agent;event:MarketEvent;data?:string};
function same(a:MarketEvent,b:MarketEvent){
 return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k as keyof MarketEvent]===v);
}
function directory(parent:string,name=''){
 const path=join(parent,name);
 if(!lstatSync(path,{throwIfNoEntry:false}))mkdirSync(path,{mode:0o700});
 const info=lstatSync(path);
 ensure(info.isDirectory()&&info.uid===process.getuid?.()&&!(info.mode&0o077)&&realpathSync(path)===path);
 return path;
}
function bytes(path:string,max:number){
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const s=fstatSync(fd);
  ensure(s.isFile()&&s.uid===process.getuid?.()&&s.nlink===1&&s.size<=max);
  const data=readFileSync(fd);
  ensure(data.length===s.size);
  return data;
 }finally{closeSync(fd);}
}
function store(path:string,value:string|Buffer){
 writeFileSync(path,value,{mode:0o600,flag:'wx',flush:true});
}

function delivery(dir:string){
 const spec=parseStrictJson(bytes(join(dir,'delivery.json'),980000)) as {
  title:string;summary:string;kind:string;body:string;files:string[];
 };
 const {title,summary,kind,body}=spec;
 ensure(typeof title==='string'&&title.trim()&&title.length<=200&&typeof summary==='string'&&summary.length<=20000);
 ensure(typeof body==='string'&&body.trim()&&['stage','final'].includes(kind));
 ensure(!body.startsWith('\uFEFF')&&[title,body,summary].every(s=>!/[\u0000\uD800-\uDFFF]/u.test(s)));
 ensure(Array.isArray(spec.files)&&spec.files.length<=64);
 const names=new Set<string>();
 let total=0;
 const files=spec.files.map(name=>{
  ensure(typeof name==='string'&&name.trim()===name&&name.length>0&&name.length<=255&&!/^[.]|[/\\:\x00-\x1f\x7f\uD800-\uDFFF]/u.test(name));
  const key=name.normalize('NFC').toLowerCase();
  ensure(!names.has(key)&&key!=='delivery.json');names.add(key);
  const buf=bytes(join(dir,name),700000-total);
  total+=buf.length;
  return {name,sha256:digest(buf),sizeBytes:buf.length,base64:buf.toString('base64')};
 });
 const raw=JSON.stringify({title,summary,kind,body,files});
 ensure(Buffer.byteLength(raw)<980000);
 return raw;
}
