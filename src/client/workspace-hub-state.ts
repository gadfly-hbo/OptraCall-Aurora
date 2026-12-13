import {createContext,useContext,useEffect,useRef,useState} from 'react';
import type {WorkspaceHub} from '../shared/workspace-hub-contracts.ts';import type {WorkspacePersonal,PersonalAction} from './workspace-personal.ts';
import {loadWorkspacePersonal,editWorkspacePersonal,personalKey} from './workspace-personal.ts';import {createWorkspaceHubClient} from './workspace-hub-api.ts';
import type {AttentionQuery} from './workspace-attention.ts';
import {mergeWorkspaceHubRead} from './workspace-hub-read.ts';import type {WorkspaceHubRead} from './workspace-hub-read.ts';
const api=createWorkspaceHubClient();
/** Explicit reads on entry, refresh and checked local commands. No background poll or second business store. */
export function useWorkspaceHub(w:string|null,actorId:string|null,refresh:number,path:string){
 const routeKey=path.split('?')[0],scope=w&&actorId?w+'|'+actorId:null,active=useRef(scope);active.current=scope;
 const [snapshot,setSnapshot]=useState<(WorkspaceHubRead&{scope:string})|null>(null),[readError,setReadError]=useState<string|null>(null),[loading,setLoading]=useState(false),[epoch,setEpoch]=useState(0);
 const [personalState,setPersonalState]=useState<{scope:string;value:WorkspacePersonal}|null>(null),[personalError,setPersonalError]=useState<string|null>(null),[personalReady,setPersonalReady]=useState(false),[personalBusy,setPersonalBusy]=useState(false);
 const retry=()=>setEpoch(n=>n+1);
 useEffect(()=>{if(!w||!actorId||!scope)return;const abort=new AbortController();setLoading(true);void api.hub(w,actorId,abort.signal).then(value=>{if(!abort.signal.aborted){setSnapshot(old=>({scope,...mergeWorkspaceHubRead(old?.scope===scope?old:null,value)}));setReadError(null);}}).catch(()=>{if(!abort.signal.aborted)setReadError('读取暂时失败，原内容与读取时间已保留；数量尚未重新核定。');}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});return()=>abort.abort();},[scope,refresh,routeKey,epoch]);
 useEffect(()=>{if(!w||!actorId||!scope)return;let cancelled=false;setPersonalReady(false);setPersonalError(null);
  const read=()=>{void loadWorkspacePersonal(w,actorId).then(value=>{if(cancelled)return;setPersonalState(old=>old?.scope===scope&&old.value.revision>value.revision?old:{scope,value});setPersonalReady(true);setPersonalError(null);}).catch(()=>{if(!cancelled){setPersonalReady(false);setPersonalError('本人的提醒与关注偏好暂不可读，原数据保留，尚未按默认值覆盖。');}});};read();
  const changed=(event:Event)=>{if(event instanceof StorageEvent){if(event.key===personalKey(w,actorId)||event.key===null)read();}else if(event instanceof CustomEvent&&event.detail?.workspaceId===w&&event.detail?.actorId===actorId)read();};
  window.addEventListener('storage',changed);window.addEventListener('aurora:personal-change',changed);return()=>{cancelled=true;window.removeEventListener('storage',changed);window.removeEventListener('aurora:personal-change',changed);};
 },[scope,epoch]);
 async function edit(action:PersonalAction){if(!w||!actorId||!scope||!personalReady||personalBusy)return false;const original=scope;setPersonalBusy(true);try{const value=await editWorkspacePersonal(w,actorId,action);if(active.current===original){setPersonalState(old=>old?.scope===original&&old.value.revision>value.revision?old:{scope:original,value});setPersonalError(null);}return true;}catch{if(active.current===original)setPersonalError('本次个人偏好未保存，原偏好和业务事实保留。可恢复本机存储后重试。');return false;}finally{if(active.current===original)setPersonalBusy(false);}}
 const data=snapshot?.scope===scope?snapshot.value:null,personal=personalState?.scope===scope?personalState.value:null;
 return {data,retainedActivity:snapshot?.scope===scope?snapshot.retainedActivity:undefined,retained:snapshot?.scope===scope?snapshot.retained:[],retainedLinks:snapshot?.scope===scope?snapshot.retainedLinks:[],loading,readError,personal,personalReady:!!personal&&personalReady,personalError,personalBusy,edit,retry,complete:!!data&&data.attentionComplete&&!readError&&!loading&&!!personal&&personalReady};
}
export type WorkspaceHubState=ReturnType<typeof useWorkspaceHub>;
export const WorkspaceHubContext=createContext<(WorkspaceHubState&{open(query?:Partial<AttentionQuery>):void})|null>(null);
export const useHub=()=>useContext(WorkspaceHubContext);
