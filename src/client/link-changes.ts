import {useEffect,useRef} from 'react';

// One same-origin, read-only invalidation stream per visible document.
// It conveys no ids, grants or payloads. Consumers re-read as the desktop owner.
const listeners=new Set<(change:string)=>void>();
let active:AbortController|undefined;
function connect(retry=0){
 active?.abort();active=undefined;
 if(document.hidden||!listeners.size)return;
 const controller=active=new AbortController(),signal=controller.signal;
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
    if(done)break;
    const parts=(rest+value).split('\n');rest=parts.pop()!;
    for(const part of new Set(parts)){retry=0;emit(part)}
   }
  }catch{/* only retry reads */}
  if(!signal.aborted){
   emit('lost');
   if(retry<5)window.setTimeout(()=>{if(active===controller)connect(retry+1)},1500);
  }
 }
 void follow();
}
const resume=()=>connect();
export function useLinkChanges(enabled:boolean,receive:(change:string)=>void){
 const callback=useRef(receive);callback.current=receive;
 useEffect(()=>{
  if(!enabled)return;
  const f=(what:string)=>callback.current(what);
  listeners.add(f);
  if(listeners.size===1){
   document.addEventListener('visibilitychange',resume);
   window.addEventListener('focus',resume);
   connect();
  }
  return ()=>{
   listeners.delete(f);
   if(!listeners.size){
    document.removeEventListener('visibilitychange',resume);
    window.removeEventListener('focus',resume);
    connect();
   }
  };
 },[enabled]);
}
