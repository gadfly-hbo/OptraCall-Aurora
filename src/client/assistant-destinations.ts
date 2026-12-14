import {createContext,useContext,useLayoutEffect} from 'react';
import type {Suggestion,Topic} from '../shared/assistant.ts';
export type Preparation=Pick<Suggestion,'id'|'kind'|'title'|'text'|'state'>;
// A consumed suggestion may only reopen the original editor's existing slot.
export function requireDraft(s:Preparation,base:string){
 if(s.state==='prepared'&&!localStorage.getItem(base+'.pi.'+s.id))throw Error('DRAFT_GONE');
}
export type Destination=(t:Topic,s:Preparation)=>boolean|Promise<boolean>;
export interface Destinations {brief?:{id:string;capture():Promise<()=>Promise<void>>};forms:Set<Destination>;mounted?:((receive:Destination)=>void)|undefined}
export const AssistantDestinations=createContext<Destinations|null>(null);
export async function prepareAt(forms:Destinations,target:Topic,s:Preparation,go:(path:string)=>void){
 for(const receive of [...forms.forms])if(await receive(target,s))return;
 if(target.kind!=='workspace'||(s.kind!=='goal'&&s.kind!=='knowledge'))throw Error('INVALID_STATE');
 const path=s.kind==='goal'?'/goals':'/knowledge';
 if(location.pathname===path||forms.mounted)throw Error('INVALID_STATE');
 // Wait for the original editor's own directory/identity checks after navigation.
 await new Promise<void>((resolve,reject)=>{
  const timeout=setTimeout(()=>{forms.mounted=undefined;reject(Error('INVALID_STATE'));},10000);
  forms.mounted=receive=>{
   if(location.pathname!==path)return;
   void Promise.resolve().then(()=>receive(target,s)).then(done=>{
    if(done){clearTimeout(timeout);forms.mounted=undefined;resolve();}
   },e=>{clearTimeout(timeout);forms.mounted=undefined;reject(e);});
  };
  go(path);
 });
}
// Only mounted original forms may accept a matching proposal. Each checks its live object/version.
export function useDestination(receive:Destination){
 const destinations=useContext(AssistantDestinations);
 useLayoutEffect(()=>{
  if(!destinations)return;
  destinations.forms.add(receive);
  destinations.mounted?.(receive);
  return ()=>{destinations.forms.delete(receive);};
 },[receive,destinations]);
}
