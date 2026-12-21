import type {AgentSessionPort,ModelSnapshot,Progress,SessionEvent,SessionLease,SessionRef,TurnResult} from './port.ts';

export interface Runtime {
 turn(text:string):Promise<TurnResult>;
 /** Cancel/drain all native work and release owned resources, including on failure. */
 close():Promise<void>;
}
export interface Context {
 readonly signal:AbortSignal;
 cancel():void;
 readonly requestId:string;
 isCurrent():boolean;
 emit(event:Progress):void;
}
export interface Profile<Owner,Config extends ModelSnapshot=ModelSnapshot>{
 key(owner:Owner):string;
 capture(owner:Owner):Config;
 open(owner:Owner,configuration:Config,ctx:Context):Promise<Runtime>;
}
type Slot={requestId:string;abort:AbortController;done:Promise<void>;retry?:()=>Promise<void>};
type Listener=(e:SessionEvent)=>void;

/** One slot from admission through close. A new native session resumes only a Host-bound history. */
export function createDomain<Owner,Config extends ModelSnapshot>(profile:Profile<Owner,Config>){
 const refs=new WeakMap<SessionRef<Owner>,{owner:Owner;key:string}>();
 const slots=new Map<string,Slot>(),listeners=new Map<string,Set<Listener>>();
 let closing=false;
 function ref(owner:Owner){
  if(closing)throw Error('CLOSED');
  const token=Object.freeze({}) as SessionRef<Owner>;
  refs.set(token,{owner,key:profile.key(owner)});
  return token;
 }
 function resolve(token:SessionRef<Owner>){
  const entry=refs.get(token);
  if(!entry)throw Error('FORBIDDEN');
  return entry;
 }
 async function withSession<T>(token:SessionRef<Owner>,requestId:string,action:(lease:SessionLease)=>Promise<T>){
  const {owner,key}=resolve(token);
  if(closing)throw Error('CLOSED');
  if(slots.has(key))throw Error('BUSY');
  if(!requestId)throw Error('INVALID_INPUT');
  let finish!:()=>void;
  const abort=new AbortController(),done=new Promise<void>(resolve=>{finish=resolve;});
  const slot:Slot={requestId,abort,done};
  slots.set(key,slot);
  let current=true,runtime:Runtime|undefined,pending:Promise<TurnResult>|undefined;
  const isCurrent=()=>!closing&&current&&!abort.signal.aborted&&slots.get(key)===slot;
  const verify=()=>{if(!isCurrent())throw Error(abort.signal.aborted?'CANCELLED':'CLOSED');};
  function emit(progress:Progress){
   if(!isCurrent())return;
   for(const listener of [...listeners.get(key)??[]]){
    if(!isCurrent())break;
    try{void Promise.resolve(listener({requestId,progress:{...progress}})).catch(()=>{});}catch{ /* A view cannot take ownership of a turn. */ }
   }
  }
  try{
   const config=profile.capture(owner);
   const {provider,model,revision}=config;
   emit({type:'preparing'});verify();
   runtime=await profile.open(owner,config,{requestId,signal:abort.signal,cancel:()=>abort.abort(),isCurrent,emit});
   verify();
   const lease:SessionLease=Object.freeze({
    configuration:Object.freeze({provider,model,revision}),isCurrent,
    async turn(text:string){
     verify();
     if(pending)throw Error('BUSY');
     const turn=Promise.resolve().then(()=>{verify();return runtime!.turn(text);});
     pending=turn;
     try{const response=await turn;verify();return response;}
     finally{pending=undefined;}
    }
   });
   const result=await action(lease);
   verify();
   if(pending)throw Error('TURN_PENDING');
   return result;
  }catch(error){
   if(abort.signal.aborted)throw Error('CANCELLED');
   throw error;
  }finally{
   emit({type:'closing'});current=false;
   if(pending)abort.abort();
   const resource=runtime;
   try{
    await pending?.catch(()=>{});
    if(resource)await resource.close();
    slots.delete(key);
   }catch{
    slot.retry=async()=>{await resource?.close();if(slots.get(key)===slot)slots.delete(key);};
    throw Error('CLEANUP_FAILED');
   }finally{finish();}
  }
 }
 const port:AgentSessionPort<Owner>={
  withSession,
  start:(token,id,text)=>withSession(token,id,lease=>lease.turn(text)),
  busy:token=>slots.has(resolve(token).key),
  subscribe(token,listener){
   const {key}=resolve(token);
   if(closing)throw Error('CLOSED');
   const set=listeners.get(key)??new Set<Listener>();
   listeners.set(key,set);set.add(listener);
   return ()=>{set.delete(listener);if(!set.size&&listeners.get(key)===set)listeners.delete(key);};
  },
  async stop(token,requestId){
   const slot=slots.get(resolve(token).key);
   if(!slot||slot.requestId!==requestId)return false;
   slot.abort.abort();await slot.done;
   if(slot.retry)throw Error('CLEANUP_FAILED');
   return true;
  }
 };
 let shutdown:Promise<void>|undefined;
 function close(){
  closing=true;
  if(shutdown)return shutdown;
  const retries=[...slots.values()].flatMap(s=>s.retry?[s.retry]:[]);
  return shutdown=Promise.resolve().then(()=>drain(retries)).catch(error=>{shutdown=undefined;throw error;});
 }
 async function drain(retries:Array<()=>Promise<void>>){
  const active=[...slots.values()];
  for(const slot of active)slot.abort.abort();
  await Promise.all(active.map(s=>s.done));
  const result=await Promise.allSettled(retries.map(retry=>retry()));
  if(slots.size||result.some(r=>r.status==='rejected'))throw Error('CLEANUP_FAILED');
  listeners.clear();
 }
 return {port:Object.freeze(port),ref,close,active:(token:SessionRef<Owner>)=>slots.get(resolve(token).key)?.requestId};
}
