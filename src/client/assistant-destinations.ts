import {createContext,useContext,useLayoutEffect} from 'react';
import type {Suggestion,Topic} from '../shared/assistant.ts';
export type Preparation=Pick<Suggestion,'id'|'kind'|'title'|'text'>;
export type Destination=(t:Topic,s:Preparation)=>boolean|Promise<boolean>;
export const AssistantDestinations=createContext<Set<Destination>|null>(null);
// Only mounted original forms may accept a matching proposal. Each checks its live object/version.
export function useDestination(receive:Destination){
 const destinations=useContext(AssistantDestinations);
 useLayoutEffect(()=>{
  if(!destinations)return;
  destinations.add(receive);
  return ()=>{destinations.delete(receive);};
 },[receive,destinations]);
}
