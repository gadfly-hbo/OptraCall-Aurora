import {createContext,useContext,useEffect,useRef} from 'react';

// Cached task details stay mounted behind other workspace views.
export const TaskVisible=createContext(true);

// One same-origin, read-only invalidation stream per visible document.
// It conveys no ids, grants or payloads. Consumers re-read as the desktop owner.
const listeners=new Set<(change:string)=>void>();
let active:AbortController|undefined;
let reconnect:number|undefined;
const fastRetries=5;
let retry=0;
function connect(){
 window.clearTimeout(reconnect);
 active?.abort();active=undefined;
 if(!listeners.size){retry=0;return}
 if(document.hidden)return;
 active=new AbortController();
 const {signal}=active;
 const emit=(what:string)=>{if(!signal.aborted)for(const f of listeners)f(what)};
 async function follow(){
  try{
   const response=await fetch('/api/personal-link',{method:'POST',signal,
    headers:{'content-type':'application/json','x-aurora-link':'1'},body:JSON.stringify({op:'observe'})});
   if(response.status===503)throw Error('BUSY');
   if(!response.ok||!response.body||!response.headers.get('content-type')?.startsWith('text/plain'))return;
   const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
   let rest='';
   while(!signal.aborted){
    const {value,done}=await reader.read();
    if(done||signal.aborted)break;
    const parts=(rest+value).split('\n');rest=parts.pop()!;
    for(const part of new Set(parts)){retry=0;emit(part)}
   }
  }catch{/* only retry reads */}
  if(!signal.aborted){
   // Notify readers once per outage. After the fast retries keep just the
   // visible document's subscription alive; ready will catch up missed changes.
   const delay=retry<fastRetries?1500:2000;
   if(!retry)emit('lost');
   if(signal.aborted)return;
   retry=Math.min(retry+1,fastRetries);
   reconnect=window.setTimeout(connect,delay);
  }
 }
 void follow();
}
export function useLinkChanges(enabled:boolean,receive:(change:string)=>void){
 const subscribe=useContext(TaskVisible)&&enabled;
 const callback=useRef(receive);callback.current=receive;
 useEffect(()=>{
  if(!subscribe)return;
  const f=(what:string)=>callback.current(what);
  listeners.add(f);
  if(listeners.size===1){
   document.addEventListener('visibilitychange',connect);
   window.addEventListener('focus',connect);
   connect();
  }
  return ()=>{
   listeners.delete(f);
   if(!listeners.size){
    document.removeEventListener('visibilitychange',connect);
    window.removeEventListener('focus',connect);
    connect();
   }
  };
 },[subscribe]);
}
