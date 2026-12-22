import {useEffect,useState} from 'react';

// This marker carries no order, recipient or authority. Every open window must
// refresh its own snapshot before it can submit another assignment.
export function useDispatchReceipt(workspace:string|undefined,task:string|undefined,lane:'native'|'market'|'mail'){
 const key=workspace&&task?'aurora.dispatch-check.'+workspace+'.'+task+'.'+lane:'';
 const [pending,set]=useState('');
 useEffect(()=>{
  set('');
  if(!key)return;
  function changed(event:StorageEvent){
   if(event.key===key&&event.newValue)set(event.newValue);
  }
  window.addEventListener('storage',changed);
  try{set(localStorage.getItem(key)??'');}catch{/* Collaboration drafts already block writes without storage. */}
  return ()=>window.removeEventListener('storage',changed);
 },[key]);
 function hold(){
  if(!key)return;
  const token=crypto.randomUUID();
  set(token);
  try{localStorage.setItem(key,token);}catch{/* Keep the in-memory guard. */}
 }
 function release(){
  try{
   const current=localStorage.getItem(key);
   if(current&&current!==pending){set(current);return;}
   if(current)localStorage.removeItem(key);
   set('');
  }catch{/* Cannot establish that there is no newer request. */}
 }
 return {pending:!!pending,hold,release};
}
