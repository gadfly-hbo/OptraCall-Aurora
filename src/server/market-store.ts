import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {Handoff,HandoffSnapshot,PrepareHandoffInput} from '../shared/collaboration-contracts.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {DeliveryCommands,DeliveryMaterialInput} from '../shared/delivery-contracts.ts';
import type {createCollaborationCommands} from './collaboration-commands.ts';
import type {Channel,MarketConnection} from './market-github.ts';
import {contract,digest,ensure,replayMarket,uuid,validateEvent,type MarketEvent,type SignedEvent} from './market-protocol.ts';
import {canonical,runTransaction} from './reliable-operations.ts';
import {parseStrictJson} from './json-input.ts';

type Port={workspaceId:string;actor:LocalActor;collaboration:ReturnType<typeof createCollaborationCommands>;deliveries:DeliveryCommands;
 contents:ContentCommands|undefined;fail(code:'INVALID_INPUT'|'OPERATION_CONFLICT'|'STORAGE_UNKNOWN'):never};
type Intent={checked_at:string|null;actor_id:string;task_id:string;operation:string;connection:string;request_hash:string;parent:string;event:string;state:string};
export type MarketMail={seal:(h:Handoff,base:string,event:MarketEvent,parent:string)=>string};
type AuthorizeSeal=(authorization:Record<string,unknown>)=>boolean;
type Intake={head:string;valid:()=>boolean};
import {validWindow,validPlan} from './agent-mail-schedule.ts';
type Seal={key:string;task:string;mailAuthorization:Record<string,unknown>};

// Storage checks the exact signed envelope. The paired recipient verifies the device signature.
export function validateMarketSeal(value:unknown,event:MarketEvent,parent:string,route:MarketConnection){
 const seal=value as Seal;
 ensure(seal&&Object.keys(seal).sort().join(',')==='key,mailAuthorization,task'&&
  seal.key===event.operation&&seal.task===event.job&&['publish','replace'].includes(event.kind)&&event.target!==null);
 const a=seal.mailAuthorization;
 const keys='authorizationId,confirmedAt,device,digest,expiresAt,handoff,issuer,job,operation,parent,publisher,repositoryId,root,signature,target,tool,v';
 ensure(a&&(a.v===1||validPlan(a.plan)&&a.v===(a.plan.access?3:2))&&Object.keys(a).sort().join(',')===(a.v===1?keys:keys.replace('parent,','parent,plan,')));
 const plan=a.v!==1&&validPlan(a.plan)?Object.freeze({...a.plan}):undefined;
 ensure(a.root===route.anchor&&a.repositoryId===route.repositoryId&&a.publisher===route.publisher&&
  a.target===event.target&&a.job===event.job&&a.handoff===event.handoff&&a.operation===event.operation&&a.parent===parent);
 ensure(uuid(a.authorizationId)&&(a.tool==='codex'||a.tool==='qoder')&&
  [a.digest,a.device,a.issuer].every(s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)));
 ensure(typeof a.signature==='string'&&/^[\w-]{86}$/.test(a.signature)&&Buffer.from(a.signature,'base64url').toString('base64url')===a.signature);
 ensure(typeof a.confirmedAt==='number'&&Number.isSafeInteger(a.confirmedAt)&&a.confirmedAt>0&&
  validWindow(a.confirmedAt,a.expiresAt,plan));
 return {mailAuthorization:a,confirmedAt:a.confirmedAt,expiresAt:a.expiresAt,...(plan?{plan}:{})};
}

function sealedData(data:string,seal:ReturnType<typeof validateMarketSeal>){
 ensure(seal.mailAuthorization.digest===digest(data));
 const packet=JSON.stringify({...JSON.parse(data),mailAuthorization:seal.mailAuthorization});
 ensure(Buffer.byteLength(packet)<980000);
 return packet;
}

export async function marketPackageData(w:string,contents:ContentCommands|undefined,snapshot:HandoffSnapshot){
 const files=[];
 let total=0;
 for(const item of snapshot.contents){
  total+=item.sizeBytes;ensure(total<=700000&&contents);
  const {bytes}=await contents.read(w,item.id);ensure(digest(bytes)===item.sha256);
  files.push({name:item.name,sha256:item.sha256,sizeBytes:item.sizeBytes,base64:Buffer.from(bytes).toString('base64')});
 }
 const data=JSON.stringify({title:snapshot.task.name,version:snapshot.brief.version,body:snapshot.brief.body,
  references:snapshot.references,materials:(snapshot.materials??[]).map(({title,versionLabel,range,sourceFingerprint,body,bodySha256})=>({title,versionLabel,range,sourceFingerprint,body,bodySha256})),files});
 ensure(Buffer.byteLength(data)<980000);return data;
}

export type MarketAction='stop'|'withdraw'|'resend'|'clarify'|'reply';
export function marketStore(db:DatabaseSync,p:Port){
 const {workspaceId:w,actor,collaboration:c,contents}=p;
 const history=(id:string)=>db.prepare('SELECT payload FROM market_receipts WHERE workspace_id=? AND task_id=? ORDER BY rowid').all(w,id).map(x=>JSON.parse(String(x.payload)) as SignedEvent);
 const pending=(id:string)=>db.prepare("SELECT * FROM market_intents WHERE workspace_id=? AND task_id=? AND state IN ('pending','unknown')").get(w,id) as Intent|undefined;
 const first=(id:string)=>db.prepare("SELECT * FROM market_intents WHERE workspace_id=? AND task_id=? AND (state NOT IN ('cancelled','conflict') OR EXISTS(SELECT 1 FROM market_receipts r WHERE r.operation=market_intents.operation AND r.workspace_id=market_intents.workspace_id AND r.task_id=market_intents.task_id)) ORDER BY rowid LIMIT 1").get(w,id) as Intent|undefined;
 const original=(id:string,operation:string)=>db.prepare('SELECT * FROM market_intents WHERE workspace_id=? AND task_id=? AND operation=?').get(w,id,operation) as Intent|undefined;
 function check(ch:Channel,id:string){
  c.view(w,id);
  const bound=first(id);
  ensure(!bound||bound.actor_id===actor.id&&bound.connection===canonical(ch.connection));
  return ch.connection;
 }
 const replay=(id:string,route:MarketConnection,rows:SignedEvent[])=>replayMarket(id,route.publisher,route.anchor,rows);
 // Namespace local idempotency by verified commit. Never use a remote operation as a local command key.
 function receiptId(row:SignedEvent,part:string){
  const h=digest(canonical([w,row.event.job,row.sha,part]));
  return [h.slice(0,8),h.slice(8,12),'4'+h.slice(13,16),'8'+h.slice(17,20),h.slice(20,32)].join('-');
 }
 function decode(op:Intent){
  const {cancelling,...event}=JSON.parse(op.event) as MarketEvent&{cancelling?:number};
  const {job,operation,handoff,attempt}=event;
  const cancellation:MarketEvent={contract,job,operation,handoff,attempt,kind:'cancel',target:null,digest:null,message:'取消未确认的原操作'};
  return {event,cancellation,cancelling:cancelling===1};
 }
 function view(id:string){
  const v=c.view(w,id),bound=first(id),intent=pending(id),events=history(id);
  const route=bound?JSON.parse(bound.connection) as MarketConnection:null;
  const ops=db.prepare("SELECT operation,handoff_id,state,checked_at,json_extract(event,'$.message') AS message,json_extract(event,'$.kind') AS kind FROM market_intents WHERE workspace_id=? AND task_id=? ORDER BY rowid").all(w,id);
  const local=new Map(db.prepare('SELECT operation_id,delivery_id FROM delivery_versions WHERE workspace_id=? AND task_id=?').all(w,id).map(r=>[r.operation_id,r.delivery_id]));
  const received=events.flatMap(row=>{
   const delivery_id=local.get(receiptId(row,'delivery'));
   return row.event.kind==='deliver'&&delivery_id?[{operation_id:row.event.operation,delivery_id}]:[];
  });
  return {contract:'aurora.market-view/1' as const,taskId:id,revision:v.item.revision,priority:v.item.priority,route,events,ops,received,
   current:route?replay(id,route,events):null,intent:intent?{state:intent.state,operation:intent.operation,event:decode(intent).event,cancelling:decode(intent).cancelling}:null};
 }
 function enqueue(ch:Channel,e:MarketEvent,parent:string,hash:string){
  validateEvent(e);check(ch,e.job);
  ensure(!pending(e.job));
  db.prepare("INSERT INTO market_intents VALUES(?,?,?,?,?,?,?,?,?,'pending',?,NULL)").run(e.operation,w,e.job,e.handoff,actor.id,canonical(ch.connection),hash,parent,JSON.stringify(e),new Date().toISOString());
 }
 function record(row:SignedEvent){
  const e=row.event;
  const commit=(at:string)=>{
   const local=history(e.job);
   const bound=first(e.job);ensure(bound);
   const route=JSON.parse(bound.connection) as MarketConnection;
   replay(e.job,route,[...local,row]);
   const op=original(e.job,e.operation);
   if(op){
    const {event,cancelling,cancellation}=decode(op);
    ensure(row.actor===route.publisher&&row.parent===op.parent&&op.state==='unknown');
    ensure(canonical(e)===canonical(event)||cancelling&&canonical(e)===canonical(cancellation));
    db.prepare("UPDATE market_intents SET state=?,checked_at=? WHERE operation=?").run(e.kind==='cancel'?'cancelled':'confirmed',at,e.operation);
   }else ensure(!['publish','replace','propose','stop','withdraw','resend','cancel'].includes(e.kind));
   db.prepare('INSERT INTO market_receipts VALUES(?,?,?,?,?,?,?)').run(w,e.job,e.handoff,e.operation,row.sha,JSON.stringify(row),at);
  };
  if(e.kind==='cancel')runTransaction(db,()=>commit(new Date().toISOString()),p.fail);
  else c.projectMarket(row,commit);
 }
 async function refresh(ch:Channel,id:string){
  const route=check(ch,id);
  ensure(first(id));
  await ch.verify();
  const rows=await ch.read(id);
  replay(id,route,rows);
  const local=history(id);
  ensure(local.every((r,i)=>r.sha===rows[i]?.sha));
  for(const row of rows.slice(local.length))record(row);
  const now=new Date().toISOString(),op=pending(id);
  if(op&&op.parent!==(rows.at(-1)?.sha??route.anchor)){
   db.prepare("UPDATE market_intents SET state='conflict',checked_at=? WHERE operation=?").run(now,op.operation);
  }
  db.prepare('UPDATE market_intents SET checked_at=? WHERE workspace_id=? AND task_id=?').run(now,w,id);
  return view(id);
 }
 async function send(ch:Channel,id:string,operation:string,authorizeSeal?:AuthorizeSeal){
  const route=check(ch,id),op=original(id,operation);
  ensure(op&&op.actor_id===actor.id&&op.connection===canonical(route));
  if(op.state==='confirmed'||op.state==='cancelled'||op.state==='conflict')return view(id);
  const {event:e,cancelling}=decode(op);ensure(!cancelling);
  if(op.state==='unknown'&&!op.checked_at)return refresh(ch,id);
  const h=c.handoff(w,id,e.handoff).handoff;
  let data=e.digest?await marketPackageData(w,contents,h.snapshot):undefined;
  let seal:ReturnType<typeof validateMarketSeal>|undefined;
  if(data){
   const row=db.prepare("SELECT payload FROM agent_mail_records WHERE workspace_id=? AND actor=? AND kind='seal' AND id=? AND task_id=?").get(w,actor.id,operation,id);
   if(row){
    seal=validateMarketSeal(parseStrictJson(Buffer.from(String(row.payload))),e,op.parent,route);
    data=sealedData(data,seal);
   }
  }
  ensure(!data||digest(data)===e.digest);
  try{await refresh(ch,id);}catch{return view(id);}
  if(pending(id)?.operation!==operation)return view(id);
  if((e.kind==='publish'||seal)&&e.target!==null)ensure(await ch.lookup(h.recipient)===e.target);
  const verify=e.digest?await c.verifyMarket(h):null;
  const beforeCommit=()=>{
   if(seal)ensure(seal.confirmedAt<=Date.now()&&Date.now()<seal.expiresAt&&authorizeSeal?.(seal.mailAuthorization)===true);
  };
  runTransaction(db,()=>{
   verify?.();
   beforeCommit();
   const v=c.view(w,id);
   if(data)ensure(v.handoffs.at(-1)?.id===h.id&&v.item.name===h.snapshot.task.name);
   const s=replay(id,route,history(id));
   ensure(s.head===op.parent&&s.attempt===e.attempt);
   if(e.kind==='propose')ensure(s.worker&&s.worker===e.target&&!s.offer&&!s.stopping&&s.until>Date.now());
   if(e.kind==='replace')ensure(s.active&&!s.worker);
   if(e.kind==='resend')ensure(!s.stopping);
   ensure(db.prepare("UPDATE market_intents SET state='unknown',checked_at=NULL WHERE operation=? AND state=?").run(operation,op.state).changes===1);
  },p.fail);
  try{await ch.append(e,op.parent,data,beforeCommit);return await refresh(ch,id);}catch{return view(id);}
 }
 async function publish(ch:Channel,input:PrepareHandoffInput,mode:'open'|'directed',mail?:MarketMail,authorizeSeal?:AuthorizeSeal){
  const {id,operationId:operation}=input;
  ensure(uuid(id)&&uuid(operation)&&input.workspaceId===w&&['open','directed'].includes(mode)&&input.visibility==='restricted');
  const route=check(ch,id),hash=digest(canonical(mail?{input,mode,mail:true}:{input,mode})),prior=original(id,operation);
  if(prior){ensure(prior.request_hash===hash);return view(id);}
  ensure(!pending(id));
  const state=replay(id,route,history(id));
  const editing=input.kind==='update';
  const kind=editing?(state.worker?'propose':'replace'):'publish';
  if(mail)ensure(mode==='directed'&&kind!=='propose');
  if(editing)ensure(state.active===input.predecessorId&&!!state.active&&!state.stopping&&!state.offer&&(!state.worker||Date.now()<state.until));
  else ensure(!state.active);
  let target=editing?state.worker??state.target:null;
  if(!editing&&mode==='directed'){
   target=await ch.lookup(input.recipient.trim());ensure(Number.isSafeInteger(target)&&target>0);
  }
  if(mail&&editing)ensure(target!==null&&await ch.lookup(input.recipient.trim())===target);
  ensure((mode==='open')===(input.recipient==='开放领取'));
  const preview=await c.preview(input),data=await marketPackageData(w,contents,preview.snapshot);
  await c.prepareMarket(input,{},(h,v)=>{
   ensure(!v.priorHistoryUnknown&&(!v.currentHandoffId||v.currentHandoffId===state.active));
   ensure(canonical(h.snapshot)===canonical(preview.snapshot));
   const event:MarketEvent={contract,job:id,operation,handoff:h.id,kind,attempt:state.attempt,target,
    message:h.snapshot.task.name.slice(0,200),digest:digest(data)};
   if(mail){
    const packet=mail.seal(structuredClone(h),data,{...event},state.head);
    ensure(typeof packet==='string'&&Buffer.byteLength(packet)<980000);
    const {mailAuthorization}=parseStrictJson(Buffer.from(packet)) as Seal;
    const seal={key:operation,task:id,mailAuthorization};
    const checked=validateMarketSeal(seal,event,state.head,route);
    ensure(checked.confirmedAt<=Date.now()&&Date.now()<checked.expiresAt&&packet===sealedData(data,checked));
    db.prepare("INSERT INTO agent_mail_records VALUES(?,?,'seal',?,?,?)").run(w,actor.id,operation,id,JSON.stringify(seal));
    event.digest=digest(packet);
   }
   enqueue(ch,event,state.head,hash);
  });
  ensure(original(id,operation)?.request_hash===hash);
  return send(ch,id,operation,authorizeSeal);
 }
 function cancel(id:string,operation:string){
  c.view(w,id);
  ensure(db.prepare("UPDATE market_intents SET state='cancelled' WHERE workspace_id=? AND task_id=? AND actor_id=? AND operation=? AND state='pending'").run(w,id,actor.id,operation).changes===1);
  return view(id);
 }
 async function abandon(ch:Channel,id:string,operation:string){
  const route=check(ch,id),op=original(id,operation);
  ensure(op&&op.actor_id===actor.id&&op.connection===canonical(route)&&op.state==='unknown'&&op.checked_at);
  // First read might already reveal a late success. A read alone never proves non-delivery.
  await refresh(ch,id);
  if(pending(id)?.operation!==operation)return view(id);
  const {cancellation}=decode(op);validateEvent(cancellation);
  ensure(db.prepare("UPDATE market_intents SET event=json_set(event,'$.cancelling',1),checked_at=NULL WHERE operation=? AND state='unknown'").run(operation).changes===1);
  try{await ch.append(cancellation,op.parent);}catch{/* Resolve both possible winners from the original chain. */}
  try{return await refresh(ch,id);}catch{return view(id);}
 }
 async function action(ch:Channel,id:string,operation:string,head:string,kind:MarketAction,message:string,replyTo?:unknown){
  ensure(uuid(operation)&&['stop','withdraw','resend','clarify','reply'].includes(kind)&&typeof message==='string'&&message.trim()&&message.length<=3500);
  ensure(kind==='reply'?uuid(replyTo):replyTo===undefined);
  const response=uuid(replyTo)?{replyTo}:{};
  const route=check(ch,id),hash=digest(canonical({id,head,kind,message,...response})),prior=original(id,operation);
  if(prior){ensure(prior.request_hash===hash);return view(id);}
  const s=replay(id,route,history(id));ensure(s.head===head&&s.active);
  ensure(kind!=='reply'||s.questions.some(q=>q.operation===replyTo&&q.actor!==route.publisher));
  ensure(kind!=='resend'||!s.stopping);
  ensure(kind!=='stop'||s.worker&&!s.stopping);ensure(kind!=='withdraw'||!s.worker);
  enqueue(ch,{contract,job:id,operation,handoff:s.active,kind,attempt:s.attempt,target:null,message,digest:null,...response},head,hash);
  return send(ch,id,operation);
 }
 async function receive(ch:Channel,id:string,operation:string,intake?:Intake){
  const route=check(ch,id);
  const row=history(id).find(r=>r.event.operation===operation);
  ensure(contents&&row?.event.kind==='deliver');
  const localId=receiptId(row,'delivery');
  const saved=()=>db.prepare('SELECT delivery_id FROM delivery_versions WHERE workspace_id=? AND task_id=? AND operation_id=?').get(w,id,localId);
  if(saved())return view(id);
  const beforeCommit=()=>{
   if(!intake)return;
   ensure(intake.valid()&&!pending(id));
   const state=replay(id,route,history(id)),v=c.view(w,id),handoff=row.event.handoff;
   ensure(state.head===intake.head&&state.active===handoff&&state.worker===row.actor&&state.started&&!state.offer&&!state.stopping&&
    v.adoptedHandoffId===handoff&&v.currentHandoffId===handoff&&!['done','terminated'].includes(v.item.status));
   ensure(!db.prepare(`SELECT 1 FROM delivery_gaps g JOIN delivery_versions d USING(workspace_id,task_id,delivery_id,version)
    WHERE g.workspace_id=? AND g.task_id=? AND d.handoff_id=? LIMIT 1`).get(w,id,handoff));
  };
  beforeCommit();
  await ch.verify();
  const data=await ch.download(row);ensure(digest(data)===row.event.digest&&Buffer.byteLength(data)<980000);
  const info=parseStrictJson(Buffer.from(data)) as {title:string;summary:string;kind:'stage'|'final';body:string;files:{name:string;sha256:string;sizeBytes:number;base64:string}[]};
  ensure(typeof info.title==='string'&&info.title.trim()&&info.title.length<=200&&typeof info.summary==='string'&&info.summary.length<=20000&&['stage','final'].includes(info.kind));
  ensure(typeof info.body==='string'&&info.body.trim()&&Array.isArray(info.files)&&info.files.length<=64);
  if(intake){
   ensure(intake.valid());
   await refresh(ch,id);
   beforeCommit();
  }
  const materials:DeliveryMaterialInput[]=[];
  const save=async(name:string,bytes:Buffer,body:boolean)=>{
   ensure(contents&&(!intake||intake.valid()));
   const result=await contents.save({workspaceId:w,operationId:receiptId(row,'material-'+materials.length),name,sha256:digest(bytes),sizeBytes:bytes.length,
    mediaType:body?'text/plain':'application/octet-stream',representation:body?{kind:'text',coverage:'full'}:{kind:'original_bytes'}},bytes);
   materials.push({kind:body?'body':'file',contentId:result.content.id,required:true});
  }
  await save('交付正文.txt',Buffer.from(info.body),true);
  for(const item of info.files){
   ensure(typeof item.name==='string'&&item.name.trim()&&item.name.length<=255&&typeof item.base64==='string'&&/^[a-f0-9]{64}$/.test(item.sha256)&&Number.isSafeInteger(item.sizeBytes)&&item.sizeBytes>=0);
   const bytes=Buffer.from(item.base64,'base64');
   if(bytes.length!==item.sizeBytes||bytes.toString('base64')!==item.base64||digest(bytes)!==item.sha256){
    materials.push({kind:'missing',name:item.name,required:true,expected:{sha256:item.sha256,sizeBytes:item.sizeBytes}});continue;
   }
   await save(item.name,bytes,false);
  }
  if(saved())return view(id);
  const v=c.view(w,id);
  await p.deliveries.receive({workspaceId:w,taskId:id,operationId:localId,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,
   title:info.title,kind:info.kind,summary:info.summary,done:'',notDone:'',limits:'',evidence:'GitHub '+row.sha,source:{author:row.login+' (#'+row.actor+')',occurredAt:row.at},
   basis:{kind:'handoff',handoffId:row.event.handoff},materials,replaces:null},intake?{beforeCommit}:undefined);
  return view(id);
 }
 async function collect(ch:Channel,id:string){
  const v=await refresh(ch,id);
  let failed=false;
  for(const {event} of v.events){
   if(event.kind!=='deliver'||v.received.some(x=>x.operation_id===event.operation))continue;
   try{await receive(ch,id,event.operation);}catch{failed=true;}
  }
  ensure(!failed);
  return view(id);
 }
 return {view,publish,refresh,receive,collect,send,cancel,abandon,action};
}
