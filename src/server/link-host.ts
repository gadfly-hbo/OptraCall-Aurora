import {publicVersion,type Peer} from '../shared/runtime-version.ts';
import {createHash,randomUUID} from 'node:crypto';
import {createServer,type Socket} from 'node:net';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {listenLink} from './link-listener.ts';
import {parseStrictJson} from './json-input.ts';
import {privateDir,localFile} from './link-channel.ts';
import {uid,requireLink,fields,type Input,type linkWork} from './link-work.ts';
import {linkActions,roundActions,mailActions} from '../shared/personal-link.ts';
import type {LinkedAgent,LinkScope} from '../shared/personal-link.ts';

type Mail=ReturnType<typeof import('./dispatch-accounts-http.ts').accountHttp>;
type State={mail?:Mail;label:(kind:"case"|"task",id:string)=>string;workspace:string;generation:string;work:ReturnType<typeof linkWork>};
type Agent=LinkedAgent&{removed?:string[];install:string;digest:string;range:string};
type Waiting={request:string;install:string;digest:string;expires:number;client:string;approved?:LinkScope};
async function protocol(run:()=>object){
 try{return await run()}catch(e){
  const c=e instanceof Error?('code' in e?String(e.code):e.message):'';
  return {error:['METHOD_UNAVAILABLE','RECIPIENT','OUTBOUND_BLOCKED','MATERIAL_UNAVAILABLE','STORAGE_UNKNOWN','OPERATION_CONFLICT','REVISION_CONFLICT','INVALID_INPUT','ALREADY_LINKED','PAUSED','STALE','REVOKED','BUSY','EXPIRED','INCOMPATIBLE'].includes(c)?c:'FORBIDDEN'};
 }
}
async function packet(stream:IncomingMessage|Socket){
 const chunks:Buffer[]=[];let bytes=0;
 for await(const chunk of stream.iterator({destroyOnReturn:false})){
  if((bytes+=chunk.length)>('headers' in stream?65536:420000))throw Error('INVALID_INPUT');
  chunks.push(chunk);
 }
 const value=parseStrictJson(Buffer.concat(chunks));
 requireLink(value&&typeof value==='object'&&!Array.isArray(value));
 requireLink(bytes<=65536||(value as Input).op==='submitLocal'||(value as Input).op==='submit'||(value as Input).op==='outbox','INVALID_INPUT');
 return value as Input;
}
export async function startLink(dir:string,current:()=>State,origin:string,version?:string){
 privateDir(dir,true);
 const book=localFile<{space:string;agents:Agent[];revoked:string[]}>(dir,'bindings.json');
 const previews=new Map<string,{agent:Agent;id:string;to:string;expires:number;value?:Awaited<ReturnType<Mail['preview']>>}>();
 function relay(key:string,id:string){
  const draft=previews.get(key);
  return draft&&draft.id===id&&draft.expires>Date.now()&&agents.includes(draft.agent)&&!draft.agent.paused?draft:undefined;
 }
 const sessions=new Map<string,{agent:Agent;client:string;until:number;seen:number;version?:string}>();
 let revoked:string[]=[];
 const waiting=new Map<string,Waiting>();
 let space='',agents:Agent[]=[],invitation=0;
 function active(){
  const ctx=current(),identity=JSON.stringify([ctx.workspace,ctx.generation]);
  if(identity!==space){
   const saved=book.read();
   agents=saved?.space===identity?saved.agents.map(a=>({...a,epoch:randomUUID()})):[];
   revoked=saved?.revoked??[];
   sessions.clear();waiting.clear();previews.clear();invitation=0;space=identity;
  }
  for(const [key,p] of waiting)if(p.expires<=Date.now())waiting.delete(key);
  for(const [key,s] of sessions)if(!agents.includes(s.agent)||s.until<=Date.now())sessions.delete(key);
  return ctx;
 }
 function save(list:Agent[]){
  requireLink(list.length<=16);
  const retired=[...new Set([...revoked,...agents.filter(a=>!list.some(b=>b.digest===a.digest)).map(a=>a.digest)])];
  book.save({space,agents:list,revoked:retired});agents=list;revoked=retired;changed('access');
 }
 function recipients(work:ReturnType<typeof active>['work'],id:string){
  const epochs=work.recipientEpochs(id,agents.filter(a=>!a.paused));
  return {id,addresses:Object.keys(epochs),epochs};
 }
 function dispatch(input:Input,local:boolean){
  const {work}=active();
  const verify=()=>requireLink(current().work===work,'STALE');
  if(!local){
   const {key,install,client,session,protocol,capabilities,epoch,...action}=input;
   uid(install);requireLink(protocol===1,'INCOMPATIBLE');
   if(action.op==='invitation')return {invited:invitation>Date.now()};
   uid(key);uid(client);uid(session);
   requireLink(Array.isArray(capabilities)&&linkActions.every(action=>capabilities.includes(action)),'INCOMPATIBLE');
   const digest=createHash('sha256').update(key).digest('hex');
   requireLink(!revoked.includes(digest),'REVOKED');
   let agent=agents.find(a=>a.digest===digest&&a.install===install);
   if(action.op==='request'&&!agent){
    fields(action,'op');
    const duplicate=[...waiting.values()].find(a=>a.install===install&&a.digest===digest&&a.client===client);
    requireLink(duplicate||waiting.size<8,'BUSY');
    const p=duplicate??{request:randomUUID(),install,digest,client,expires:Date.now()+120000};
    waiting.set(p.request,p);invitation=0;
    return {request:p.request,expires:p.expires};
   }
   if(!agent){
    const pending=[...waiting.values()].find(a=>a.install===install&&a.digest===digest&&a.client===client);
    requireLink(pending&&action.op==='open','REVOKED');
    if(!pending.approved)return {request:pending.request,expires:pending.expires};
    const scope=work.scopeFor(pending.approved);
    agent={install,digest,agent:randomUUID(),scope,range:randomUUID(),epoch:randomUUID(),paused:false};
    save([...agents.filter(a=>a.install!==install),agent]);
    waiting.delete(pending.request);
   }
   requireLink(!agent.paused,'PAUSED');
   const learn=capabilities.includes('methodUse');
   const direct=capabilities.includes('submitLocal')&&agent.scope.submitLocal;
   const planning=capabilities.includes('planning');
   const handling=roundActions.every(k=>capabilities.includes(k));
   const native=handling&&agent.scope.recipient&&mailActions.every(op=>capabilities.includes(op));
   const outgoing=native&&agent.scope.outgoing&&capabilities.includes('outbox');
   const viewStatus=capabilities.includes('viewStatus');
   const {recipient,outgoing:permission,submitLocal,...base}=agent.scope;
   const legacy=direct?{...base,submitLocal:true}:base;
   const projection=handling&&recipient?(outgoing?{...legacy,recipient,outgoing:true}:{...legacy,recipient}):legacy;
   function status(value:object){
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
   }
   const availability=()=>status([work.methods(agent!.scope),work.methods(agent!.scope,true)].map(rows=>rows.map(m=>m.fingerprint)));
   if(action.op==='open'||action.op==='request'){
    const {kind,id}=agent.scope;
    requireLink(sessions.size<256||sessions.has(session),'BUSY');
    const peer=capabilities.includes('runtimeVersion')?publicVersion(action.runtimeBuild):undefined;
    const seen=Date.now();
    sessions.set(session,{agent,client,seen,until:seen+90000,...(peer?{version:peer}:{})});
    const markers:{assets?:string;content?:string}={};
    if(viewStatus){
     markers.assets=availability();
     if(action.watch&&epoch===agent.epoch){
      const detail=work.execute({op:'read',id:action.watch},verify,agent.agent,projection,!!native,agent.removed,learn);
      markers.content=status(detail);
     }
    }
    return {...markers,...(planning&&kind!=='task'?kind==='case'?{caseId:id}:{cases:true}:{}),capabilities:[...(capabilities.includes('runtimeVersion')?['runtimeVersion']:[]),...(viewStatus?['viewStatus']:[]),...(learn?['methodUse']:[]),...(direct?['submitLocal']:[]),...(planning?['planning']:[]),...(handling&&agent.scope.recipient?[...linkActions,...roundActions,...(native?mailActions:[]),...(outgoing?['outbox']:[])]:linkActions)],agent:agent.agent,range:agent.range,epoch:agent.epoch,scope:kind==='all'?'全部个人空间':current().label(kind,id)};
   }
   const check=()=>{
    const live=sessions.get(session);
    verify();requireLink(live?.client===client&&live.until>Date.now()&&live.agent===agent&&agents.includes(agent)&&agent.epoch===epoch,'STALE');
   };
   if(action.op==='runtimeVersion'){
    check();fields(action,'op');requireLink(capabilities.includes('runtimeVersion'));
    return {version};
   }
   if(action.op==='submitLocal'||action.op==='original'||action.op==='provided'){
    requireLink(direct&&(learn||action.op!=='provided'&&action.methods===undefined));
    return work.direct(action,check,agent.agent,agent.scope).then(value=>{check();return value});
   }
   if(action.op==='caseIndex'){
    check();requireLink(planning&&agent.scope.kind==='all');fields(action,'op');
    const cases=work.cases();
    check();return {cases};
   }
   if(['overview','previewPlan','planStatus','discardPlan'].includes(String(action.op))){
    requireLink(planning);check();
    const data=work.plans.handle(action,agent,check);
    check();
    return action.op==='overview'?data:{...data,url:origin+'/cases/'+action.id+'#buddy-plan/'+action.operation};
   }
   if(action.briefVersion!==undefined)requireLink(planning);
   if(action.op==='outbox'){
    requireLink(outgoing);
    check();
    const grant=agent;
    const verifyDispatch=()=>{
     check();
     if(action.step==='preview'||action.step==='freeze'){
      requireLink(typeof action.to==='string'&&current().mail?.allowed(action.to.trim().toLowerCase()),'RECIPIENT');
     }
    };
    return work.outbox(action,grant.agent,grant.scope,verifyDispatch).then(async value=>{
     check();
     const mail=current().mail;
     if(!('input' in value)){
      if(action.step==='state'&&'state' in value&&value.state==='ready'&&mail){
       return {...value,senders:mail.senders().accounts.filter(x=>x.active).map(x=>x.email)};
      }
      return value;
     }
     requireLink(mail);
     const {input,from,to}=value;
     const book=mail.senders(),sender=book.accounts.find(x=>x.active&&x.email.toLowerCase()===from);
     requireLink(sender);
     for(const [key,p] of previews)if(!relay(key,p.id)||p.agent===grant&&p.id===input.id)previews.delete(key);
     requireLink(previews.size<32,'BUSY');
     const key=randomUUID(),id=input.id;
     const {recipient,visibility,publicSummary,requirementsConfirmed,...base}=input;
     previews.set(key,{agent:grant,id,to,expires:Date.now()+300000});
     try{
      const preview=await mail.preview({packet:{...base,format:'markdown',returnTo:''},account:sender.id,accountRevision:book.revision,to,localEpoch:key},undefined,{agent:grant.agent,recipient:grant.scope.recipient!});
      check();
      const draft=relay(key,id);
      requireLink(draft,'STALE');draft.value=preview;
      return {url:origin+'/tasks/'+id+'#buddy-send/'+key};
     }catch(e){previews.delete(key);throw e;}
    });
   }
   if(action.op==='reply'||action.op==='replyDraft'||roundActions.some(op=>op===action.op)){
    if(action.op==='reply'||action.op==='replyDraft'||action.letter!==undefined)requireLink(native,'INCOMPATIBLE');
    requireLink(handling,'INCOMPATIBLE');
    return work.handle(action,check,agent.agent,agent.scope).then(value=>{check();return value});
   }
   requireLink(linkActions.some(op=>op===action.op)||native&&action.op==='locate');
   const result=work.execute(action,check,agent.agent,projection,!!native,agent.removed,learn);
   check();
   if(action.op==='read'&&'id' in result){
    const value={...result,...(viewStatus?{content:status(result)}:{}),url:origin+'/tasks/'+result.id+'#linked-task'};
    const round='round' in result?result.round:undefined;
    if(round&&'reviewId' in round&&typeof round.reviewId==='string'&&'record' in round&&typeof round.record==='string'&&'delivery' in round&&typeof round.delivery==='number'){
     const {reviewId,...plain}=round;
     if(!learn)return {...value,round:plain};
     return work.lessons.eligible(result.id,round.record,round.delivery,reviewId).then(allowed=>{
      check();return allowed?value:{...value,round:plain};
     });
    }
    return value;
   }
   return result;
  }
  switch(input.op){
   case 'publishMethod':return work.lessons.publish(input,verify);
   case 'reuseStatus':case 'finishReference':return work.lessons.recover(input,verify);
   case 'reuseMethod':return work.lessons.reuse(input,verify);
   case 'shareMethod':{
    fields(input,'op caseId method version fingerprint agent epoch');
    const a=agents.find(g=>g.agent===input.agent);
    requireLink(a&&!a.paused&&a.scope.kind==='case'&&a.scope.id===input.caseId,'STALE');
    const m=work.lessons.current(input);
    if(a.scope.methods.some(k=>k.id===m.id&&k.version===m.version))return {ok:true};
    requireLink(a.epoch===input.epoch&&a.scope.methods.length<100,'STALE');
    const scope={...a.scope,methods:[...a.scope.methods,{id:m.id,version:m.version}]};
    save(agents.map(g=>g===a?{...a,epoch:randomUUID(),scope}:g));
    return {ok:true};
   }
   case 'confirmPlan':case 'planStatus':{
    const agent=work.plans.agentFor(input.operation),grant=agents.find(a=>a.agent===agent);
    requireLink(grant);
    const check=()=>{verify();requireLink(agents.includes(grant)&&!grant.paused,'STALE')};
    return work.plans.handle(input,grant,check,true);
   }
   case 'resumeDispatch':{
    uid(input.id);uid(input.key);
    const draft=relay(input.key,input.id);
    requireLink(draft?.value,'STALE');
    return draft.value;
   }
   case 'invite':invitation=Date.now()+120000;return {ok:true};
   case 'recipients':{
    uid(input.id);
    return recipients(work,input.id);
   }
   case 'manage':{
    const tasks=work.execute({op:'list'},verify,'desktop');
    return {...tasks,cases:work.cases(),invited:invitation>Date.now(),methods:work.methods(),awaiting:[...waiting.values()].filter(v=>v.approved).length,requests:[...waiting.values()].filter(v=>!v.approved).map(({request,expires})=>({request,expires})),
     agents:agents.map(({agent,scope,epoch,paused})=>({agent,scope,epoch,paused,authorized:work.methods(scope,true)}))};
   }
   case 'approve':case 'cancel':{
    uid(input.request);const pending=waiting.get(input.request);
    requireLink(pending,'EXPIRED');
    if(input.op==='approve'){
     requireLink(!pending.approved,'EXPIRED');
     pending.approved=work.scopeFor(input.scope);
    }else waiting.delete(input.request);
    return {ok:true};
   }
   case 'pause':case 'resume':case 'change':case 'revoke':{
    const a=agents.find(item=>item.agent===input.agent);
    requireLink(a&&a.epoch===input.epoch,'STALE');
    const next={...a,epoch:randomUUID()};
    if(input.op==='change'){
     next.scope=work.scopeFor(input.scope,a.scope);
     next.removed=work.removed(a.scope,next.scope,a.removed);
     if(!work.covers(next.scope,a.scope))next.range=randomUUID();
    }
    else next.paused=input.op==='pause';
    save(input.op==='revoke'?agents.filter(item=>item!==a):agents.map(item=>item===a?next:item));
    return {ok:true};
   }
   default:{
    const data=work.execute(input,verify,'desktop');
    if(input.op!=='read'||!('id' in data))return data;
    const linked=agents.some(a=>!a.paused&&(a.scope.kind==='all'||a.scope.id===(a.scope.kind==='task'?data.id:data.caseId)));
    return {...data,linked};
   }
  }
 }
 // Desktop only. Invalidation never carries task data or grants permission.
 const observers=new Set<ServerResponse>();
 function changed(kind:'work'|'notes'|'access'='work'){
  for(const res of observers)if(!res.write(kind+'\n')){observers.delete(res);res.end()}
 }
 async function handle(a:Input,local:boolean){
  const result=await protocol(()=>dispatch(a,local));
  if(['append','attach','provided'].includes(String(a.op)))changed('notes');
  if(['take','submit','submitLocal','reply','outbox','reuseMethod','finishReference','confirmPlan'].includes(String(a.op)))changed();
  if(['publishMethod','cancel','request'].includes(String(a.op)))changed('access');
  return result;
 }
 const sockets=new Set<Socket>();
 const server=createServer({allowHalfOpen:true},s=>{
  sockets.add(s);s.once('close',()=>sockets.delete(s));s.on('error',()=>s.destroy());
  s.setTimeout(5000,()=>s.destroy());
  void packet(s).then(async a=>{
   if(!s.destroyed)s.end(JSON.stringify(await handle(a,false)));
  }).catch(()=>s.destroy());
 });
 await listenLink(dir,server);
 return {
  changed,
  peer():Peer|undefined{
   active();
   const available=agents.filter(a=>!a.paused);
   if(!available.length)return agents.length?{state:'paused'}:undefined;
   // Never combine separate bindings or let an expired card speak for another.
   if(available.length!==1)return {state:'unknown'};
   const live=[...sessions.values()].filter(s=>s.agent===available[0]&&s.seen>Date.now()-5000);
   if(!live.length)return {state:'offline'};
   const label=live[0]?.version;
   return label&&live.every(s=>s.version===label)?{state:'active',version:label}:{state:'unknown'};
  },
  allowsMail(id:string,to:string,epoch:string){
   const {work}=active();
   return relay(epoch,id)?.to===to||recipients(work,id).epochs[to]===epoch;
  },
  async http(req:IncomingMessage,res:ServerResponse){
   if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||req.headers['x-aurora-link']!=='1'||req.headers['content-type']!=='application/json'){
    res.writeHead(403).end();req.resume();return;
   }
   try{
    const a=await packet(req);
    if(a.op==='observe'){
     fields(a,'op');
     if(observers.size>=5||res.destroyed){res.writeHead(503).end();return}
     res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});
     observers.add(res);res.once('close',()=>observers.delete(res));
     res.write('ready\n');
     return;
    }
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(await handle(a,true)));
   }catch{res.end(JSON.stringify({error:'INVALID_INPUT'}))}
  },
  close(){
   for(const res of observers)res.end();
   for(const s of sockets)s.destroy();
   return new Promise<void>(resolve=>server.close(()=>resolve()));
  }
 };
}
