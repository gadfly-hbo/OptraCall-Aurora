import {useLayoutEffect,useState} from 'react';

const name=(id:string)=>'aurora.gsa.edit.'+id;

// Before the Host sees the first keystroke, protect the open composer or
// form against disposal in another tab. No draft text goes into the lock.
export function useEditing(id:string,open:boolean){
 const [holder,set]=useState('');
 useLayoutEffect(()=>{
  if(!id||!open||!navigator.locks)return;
  let live=true,release:()=>void;
  const done=new Promise<void>(resolve=>{release=resolve});
  void navigator.locks.request(name(id),{mode:'shared'},()=>{
   if(live)set(id);
   return done;
  }).catch(()=>{if(live)set('')});
  return ()=>{live=false;set('');release()};
 },[id,open]);
 return !open||!id||!navigator.locks||holder===id;
}

export async function whileAlone(id:string,action:()=>Promise<void>){
 if(!navigator.locks)return false;
 return navigator.locks.request(name(id),{mode:'exclusive',ifAvailable:true},async lock=>{
  if(!lock)return false;
  await action();
  return true;
 });
}
