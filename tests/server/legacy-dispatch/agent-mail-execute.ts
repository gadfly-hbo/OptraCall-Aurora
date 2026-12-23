import {containsResult} from '../../../src/server/agent-mail-message.ts';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import {marketAgent} from './market-agent.ts';
import type {AgentChannel} from './market-github.ts';
import {digest,ensure,replayMarket,type SignedEvent} from '../../../src/server/market-protocol.ts';
import type {miniRunner,MiniAuthorization,MiniResult} from './agent-mail-runner.ts';

type Authorization=MiniAuthorization&{head:string;handoff:string;digest:string};
type Seal=(data:string,claim:string,startedAt:number,endedAt:number)=>string;

// The Host has already verified the device signature, exact grant, mailbox and local policy.
// Check again against the signed job, including immediately before each conditional write.
export async function runAuthorized(ch:AgentChannel,root:string,runner:ReturnType<typeof miniRunner>,
 grant:Authorization,check:()=>Promise<void>,signal:AbortSignal,sign:Seal,beforeWrite?:(kind:string)=>void,beforeReserve?:()=>void,unclaimed?:(claimed?:boolean)=>void,toolStatus?:()=>string){
 const a=Object.freeze({...grant});
 const {job,tool,handoff,head}=a,{publisher,anchor}=ch.connection,actor=ch.actor?.id??publisher;
 const current=async(starting=false)=>{
  await check();
  ensure(!signal.aborted&&(!starting||Date.now()>=a.confirmedAt&&Date.now()<a.expiresAt));
 };
 function verify(rows:SignedEvent[]){
  const state=replayMarket(job,publisher,anchor,rows);
  const source=rows.find(r=>r.sha===head);
  ensure(source&&['publish','replace'].includes(source.event.kind)&&source.event.target===actor&&
   source.event.handoff===handoff&&source.event.digest===a.digest);
  return state;
 }
 await current(true);
 ensure(typeof sign==='function');
 await ch.verify();
 const since=await ch.activation(),rows=await ch.read(job),before=verify(rows);
 ensure(before.head===head&&before.active===handoff&&!before.worker&&Date.parse(rows[0]!.at)>=since);
 await current(true);
 let slot:ReturnType<typeof runner.reserve>|undefined;
 let claimOperation='',startSubmitted=false;
 let claim='',result:MiniResult|undefined,delivery='',signed='';
 let pending=false,observed=before;
 let expected:Pick<SignedEvent,'sha'|'parent'|'event'>|undefined;
 const channel:AgentChannel={
  ...ch,
  async read(id){
   ensure(id===job);
   const rows=await ch.read(id);
   observed=verify(rows);
   if(expected){
    const {sha,parent,event}=expected;
    const row=rows.find(r=>r.sha===sha);
    ensure(row?.actor===actor&&row.parent===parent&&row.event.kind===event.kind&&row.event.digest===event.digest&&
     row.event.operation===event.operation&&row.event.handoff===handoff);
   }
   return rows;
  },
  async download(row){
   ensure(row.sha===head);
   const data=await ch.download(row);
   ensure(digest(data)===a.digest);
   return data;
  },
  async append(event,parent,data,beforeCommit){
   const starting=event.kind==='claim'||event.kind==='start';
   await current(starting);
   ensure(event.job===job&&event.handoff===handoff);
   pending=true;
   const sha=await ch.append(event,parent,data,()=>{
    try{
     ensure(!signal.aborted&&(!starting||Date.now()<a.expiresAt));beforeWrite?.(event.kind);
    }catch(error){
     if(event.kind==='claim')unclaimed?.();
     throw error;
    }
    if(event.kind==='claim'){
     ensure(!slot);
     slot=runner.reserve(a);
     claimOperation=event.operation;
    }
    try{
     if(event.kind==='claim')beforeReserve?.();
     beforeCommit?.();
     // Local durable writes may span the expiry instant. Check again before returning
     // control to the channel for the actual conditional network mutation.
     ensure(!signal.aborted&&(!starting||Date.now()<a.expiresAt));
    }catch(error){
     if(event.kind==='claim'&&slot){
      slot.release();slot=undefined;unclaimed?.();
     }
     throw error;
    }
    if(event.kind==='start')startSubmitted=true;
   });
   expected={sha,parent,event};pending=false;
   return sha;
  }
 };
 const agent=marketAgent(channel,root,Date.now,raw=>{
  ensure(raw===delivery&&claim&&result?.status==='exited');
  signed=sign(raw,claim,result.startedAt,result.endedAt);
  ensure(typeof signed==='string'&&signed!==raw&&Buffer.byteLength(signed)<980000);
  const original=JSON.parse(raw),sealed=parseStrictJson(Buffer.from(signed)) as Record<string,unknown>;
  ensure(Object.keys(original).every(k=>JSON.stringify(original[k])===JSON.stringify(sealed[k])));
  return signed;
 },false,true); // A new offer requires separate, manual adoption. Never fetch it with this grant.
 try{
  const own=await agent.act(tool,'claim',job,head);
  ensure(slot&&own.owned&&!own.pending&&own.events[rows.length]?.kind==='claim');
  claim=own.events[rows.length]!.sha;
  ensure(!own.stopping&&!own.offer&&own.head===claim);
  const start=await agent.act(tool,'start',job,claim);
  ensure(start.owned&&start.started&&!start.stopping&&!start.offer&&!start.pending&&start.input&&start.output&&
   start.events.at(-1)?.kind==='start');
  const watch=async()=>{
   await current();
   const active=await ch.activation(),rows=await ch.read(job),state=verify(rows);
   ensure(Date.parse(rows[0]!.at)>=active&&state.head===start.head&&state.worker===actor&&state.started&&
    state.active===handoff&&!state.offer&&!state.stopping&&!state.questions.length);
   return state.until;
  };
  result=await slot.run({job,head:start.head,input:start.input,digest:a.digest,until:start.until},watch,signal);
  if(result.status==='unknown')throw Error('MINI_UNKNOWN');
  if(result.status!=='exited'||!result.text)throw Error('MINI_STOPPED');
  await watch();
  if(result.text.startsWith('【提问】'))throw Error('MINI_QUESTION');
  const progress=await agent.act(tool,'progress',job,start.head,'执行已结束，正在核对交付');
  ensure(progress.owned&&!progress.stopping&&!progress.offer&&!progress.pending&&progress.output===start.output&&
   progress.events.at(-1)?.kind==='progress');
  const output=saveDelivery(progress.output,result.text);
  delivery=output.raw;
  const delivered=await agent.act(tool,'deliver',job,progress.head);
  const receipt=delivered.events.at(-1)!;
  ensure(receipt.kind==='deliver'&&receipt.sha===delivered.head);
  slot.release();
  return {status:'delivered',kind:output.kind,claim,head:receipt.sha,operation:receipt.operation,digest:digest(signed),
   startedAt:result.startedAt,endedAt:result.endedAt} as const;
 }catch(error){
  if(!slot)throw error;
  if(!claim&&claimOperation){
   // Only a different signed successor of this exact parent proves a lost race.
   const fresh=await ch.read(job);verify(fresh);
   const winner=fresh.find(r=>r.parent===head);
   if(winner&&winner.event.operation!==claimOperation&&!fresh.some(r=>r.event.operation===claimOperation)){
    slot.release();unclaimed?.();
   }
   throw error;
  }
  if(claim&&!startSubmitted&&slot.settled()){
   const fresh=await ch.read(job),state=verify(fresh);
   ensure(!state.started&&state.worker===actor&&state.active===handoff&&fresh.findLast(r=>r.event.kind==='claim')?.sha===claim);
   slot.release(claim);
   if(Date.now()<a.expiresAt){unclaimed?.(true);throw error;}
   return {status:'blocked',claim,message:'已领取但未启动，请发单人请求停止，核实停妥后再授权。'} as const;
  }
  // Ambiguous writes, disconnection and unconfirmed shutdown retain the durable slot.
  if(!claim||pending||!slot.settled()||error instanceof Error&&error.message==='UNKNOWN')throw error;
  await current();
  const latest=await agent.status(tool,job,handoff);
  if(!latest.owned||latest.pending||latest.events.findLast(e=>e.kind==='claim')?.sha!==claim||
   !latest.stopping&&(!latest.started||latest.until<=Date.now()+120000))throw error;
  const status=latest.stopping?'stopped':'blocked';
  const control=latest.events.findLast(e=>['claim','paused','resumed'].includes(e.kind));
  const question=result?.status==='exited'&&result.text?.match(/^【提问】\r?\n([^\p{C}\u2028\u2029【】]{1,500})\r?\n?$/u)?.[1]?.trim();
  const message=status==='stopped'?'已确认本机执行停止':
   latest.offer?'要求已变更，旧版已暂停。请人工核对并采用新版，旧授权不能续跑。':
   observed.head===latest.head&&observed.questions.length?'有要求待澄清，已暂停自动执行，请在原任务核对。':
   control?.kind==='paused'?'已按暂停请求停止本次执行，未自动交付。':
   result?.reason==='timeout'?'执行超时，进程已退出。'+(result.draft?'阶段草稿保留在 Mac mini。':'没有可保留的阶段成果。')+'请人工续办或核实停妥后重新授权。':
   result?.reason==='local'&&toolStatus?.()==='工程候选已在 Mini 保留'?'工程候选待独立复核，请在接单端核对。':
   result?.reason==='local'?'成果已保留在 Mac mini，未授权市场回传。请在接单端核对。':
   result?.reason==='tool-proof'?'本单工具或交付证据不足，请核对接单端记录。':
   question?'请发单人澄清：'+question:
   result?.status==='exited'?'交付未通过核对，请检查正文、附件清单、大小、摘要和签名。':'自动执行或交付受阻，请核对。';
  const summary=status==='blocked'&&toolStatus?message+' · '+toolStatus():message;
  const response=await agent.act(tool,status,job,latest.head,summary);
  const receipt=response.events.at(-1)!;
  ensure(receipt.kind===status&&receipt.sha===response.head);
  slot.release();
  return {status,message,claim,head:receipt.sha,operation:receipt.operation,
   ...(result?.reason==='local'?{timing:{startedAt:result.startedAt,endedAt:result.endedAt}}:{}),
   ...(result?.reason==='timeout'?{timeout:true,draft:result.draft??null}:{})} as const;
 }
}

type Output={contract?:string;title:string;summary:string;kind:'stage'|'final';body:string;files:{
 name:string;sha256:string;sizeBytes:number;base64:string;
}[]};

function markedText(text:string):Output{
 const line=/^【(阶段)?交付】\r?\n/u.exec(text);
 ensure(line);
 return {title:'任务成果',summary:line[1]?'指定工具返回的阶段正文':'指定工具返回的最终正文',
  kind:line[1]?'stage':'final',body:text.slice(line[0].length),files:[]};
}

export function parseDelivery(text:string){
 // Only a complete, explicit packet can name files. Malformed declarations never fall back to text.
 const marker=text.replace(/\\u([0-9a-f]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
 const structured=/["']contract["']\s*:\s*["']\s*aurora\.delivery\b/i.test(marker)||
  /["']kind["']\s*:\s*["']\s*stage\b/i.test(marker);
 const data:Output=structured?parseStrictJson(Buffer.from(text)) as Output
  :markedText(text);
 if(structured)ensure(data?.contract==='aurora.delivery/1'&&Object.keys(data).length===6);
 const {title,summary,kind,body}=data;
 ensure(typeof title==='string'&&title.trim()&&title.length<=200&&typeof summary==='string'&&summary.length<=20000&&
  (kind==='stage'||kind==='final')&&typeof body==='string'&&body.trim()&&!body.startsWith('\uFEFF')&&
  [title,summary,body].every(s=>!/[\0\p{Cs}]/u.test(s)));
 ensure(!/【(?:阶段交付|交付|补交|承接|进展|进度|提问|澄清|暂停|婉拒|拒绝)】/u.test(body)&&
  !/^\s*(?:进度|进展|提问|澄清|暂停|婉拒|拒绝)\s*[:：]/u.test(body));
 ensure(Array.isArray(data.files)&&data.files.length<=64&&(data.files.length||containsResult(body)));
 const seen=new Set(['delivery.json']);
 let total=0;
 const files=data.files.map(f=>{
  ensure(f&&Object.keys(f).length===4);
  const {name,sha256,sizeBytes,base64}=f;
  ensure(typeof name==='string'&&name.trim()===name&&name.length>0&&name.length<=255&&!/^[.]|[/\\:\p{Cc}\p{Cs}]/u.test(name));
  const key=name.normalize('NFC').toLowerCase();
  ensure(!seen.has(key)&&typeof base64==='string');seen.add(key);
  const bytes=Buffer.from(base64,'base64');
  total+=bytes.length;
  ensure(total<=700000&&bytes.length===sizeBytes&&bytes.toString('base64')===base64&&digest(bytes)===sha256);
  return {name,sha256,sizeBytes,base64};
 });
 const raw=JSON.stringify({title,summary,kind,body,files});
 ensure(Buffer.byteLength(raw)<980000);
 return {raw,kind,title,summary,body,files};
}

// A killed process may have emitted only a prefix. Require a complete structured packet,
// or the explicitly marked, newline-terminated stage message. Never infer final delivery.
export function stageDraft(bytes:Buffer){
 try{
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(!text.trimStart().startsWith('{')&&!/^【阶段交付】\r?\n[^\r\n]+\r?\n$/u.test(text))return;
  const output=parseDelivery(text);
  return output.kind==='stage'?JSON.parse(output.raw) as Output:undefined;
 }catch{return;}
}

function saveDelivery(dir:string,text:string){
 const {raw,kind,title,summary,body,files}=parseDelivery(text);
 const write=(name:string,value:string|Buffer)=>writeFileSync(join(dir,name),value,{mode:0o600,flag:'wx',flush:true});
 for(const file of files)write(file.name,Buffer.from(file.base64,'base64'));
 write('delivery.json',JSON.stringify({title,summary,kind,body,files:files.map(f=>f.name)}));
 return {raw,kind};
}
