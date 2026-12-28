import type {MaterialSelection} from '../shared/material-contracts.ts';
import {materialSelections,sameMaterialSelections} from './brief-editor-model.ts';
import type {BriefEditorState} from './brief-editor-model.ts';
export type {BriefEditorState} from './brief-editor-model.ts';
export {validEditor} from './brief-editor-model.ts';
import {validEditor} from './brief-editor-model.ts';
import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {AssistantDestinations} from './assistant-destinations.ts';
import type {BriefDraftInput,BriefSaveInput,BriefSelection,BriefView,BriefVersion,BriefReceipt} from '../shared/brief-contracts.ts';
import type {TaskDetail} from '../shared/task-contracts.ts';
import type {TaskRoot} from '../shared/root-contracts.ts';
import {generation as workspaceGeneration} from './workspace-generation.ts';
import {createTaskClient} from './task-api.ts';
import {createBriefClient,briefSelection} from './brief-api.ts';
import {ManagementClientError,managementValidation as v} from './management-api.ts';
import {savePreference} from './ui.tsx';

const api=createBriefClient();

export interface BriefGuard {taskRevision:number;version:number;draftRevision:number;generation:number;start:BriefEditorState;saved:BriefVersion|null;cancelled:boolean;abort:AbortController}
export function cancelBriefGuard(g:BriefGuard|null){if(g){g.cancelled=true;g.abort.abort();}}
interface Replacement {body:string;providedBy:string;materials?:MaterialSelection[];references?:(BriefSelection|BriefVersion['references'][number])[];resetReason?:boolean;restoreReason?:string}
type Input=BriefDraftInput|BriefSaveInput;
interface Pending {workspaceGeneration?:string;input:Input;thenSave:boolean;taskName?:string}
function editorFrom(view:BriefView):BriefEditorState{const s=view.draft??view.current;return {workspaceGeneration,body:s?.body??'',references:(s?.references??[]).map(briefSelection),...(s?.materials?.length?{materials:materialSelections(s.materials)}:{}),reason:view.draft?.reason??'',providedBy:s?.providedBy??'',baseVersion:view.draft?.baseVersion??view.current?.version??0,baseTaskRevision:view.draft?.baseTaskRevision??view.item.revision,draftRevision:view.draft?.revision??0};}

function same(a:Pick<BriefEditorState,'body'|'references'|'materials'|'reason'|'providedBy'>,b:Pick<BriefEditorState,'body'|'references'|'materials'|'reason'|'providedBy'>){return a.body===b.body&&JSON.stringify(a.references.map(briefSelection))===JSON.stringify(b.references.map(briefSelection))&&sameMaterialSelections(a.materials,b.materials)&&a.reason===b.reason&&a.providedBy===b.providedBy;}
function tabId(){try{const key='aurora.brief.editor-tab';let id=sessionStorage.getItem(key);if(!id){id=crypto.randomUUID();sessionStorage.setItem(key,id);}return id;}catch{return null;}}
export function availableForCitation(v:BriefView){
 const tab=tabId();if(!tab)return false;
 const {workspaceId:w,id,caseId,revision}=v.item;
 const key=`aurora.brief.${w}.${id}.${v.actor.id}.${tab}`;
 if(JSON.parse(localStorage.getItem(key+'.pending')??'null'))return false;
 const local:unknown=JSON.parse(localStorage.getItem(key+'.editor')??'null');
 const e=local??editorFrom(v);
 return validEditor(e,w,caseId)&&(e.workspaceGeneration??'')===workspaceGeneration&&
  e.baseVersion===(v.current?.version??0)&&e.baseTaskRevision===revision&&e.draftRevision===(v.draft?.revision??0)&&
  (e.materials?.length??0)<64;
}

export function useBrief(detail:TaskDetail,stale:boolean,onSaved:(item:TaskRoot)=>void,recoveryId?:string,localUpdate?:{from:number;to:number}){
 const w=detail.item.workspaceId,id=detail.item.id,c=detail.item.caseId;
 const [reviewing,setReviewing]=useState(false);
 const [tab]=useState(tabId),[view,setView]=useState<BriefView|null>(null),[editor,setEditor]=useState<BriefEditorState|null>(null),[editing,setEditing]=useState(false),[pending,setPending]=useState<Pending|null>(null),[busy,setBusy]=useState(false),[failure,setFailure]=useState<string|null>(null),[readFailure,setReadFailure]=useState(false),[storageFailure,setStorageFailure]=useState(!tab),[epoch,setEpoch]=useState(0),[backups,setBackups]=useState<{at:string;label:string;editor:BriefEditorState}[]>([]);
 const editorRef=useRef<BriefEditorState|null>(null),viewRef=useRef<BriefView|null>(null),started=useRef(false),keyRef=useRef(''),initialized=useRef(false),pendingRef=useRef<Pending|null>(null),localBlocked=useRef(false),generation=useRef(0),backupsRef=useRef<typeof backups>([]),mounted=useRef(true),lifetime=useRef(0);
 // Qualify UI async continuations only; dispatched writes retain their durable operation receipt.
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;lifetime.current++;};},[]);
 const live=(life:number)=>mounted.current&&life===lifetime.current;
 function put(next:BriefEditorState){if(!mounted.current)return false;const old=editorRef.current;if(!old||!same(old,next)||old.baseVersion!==next.baseVersion||old.baseTaskRevision!==next.baseTaskRevision)generation.current++;const key=keyRef.current;const ok=!localBlocked.current&&!!key&&savePreference(key+'.editor',next);setStorageFailure(!ok);editorRef.current=next;setEditor(next);return ok;}
 function remember(p:Pending|null){if(!mounted.current)return false;if(p)p={...p,taskName:p.taskName??detail.item.name};const key=keyRef.current;const ok=!localBlocked.current&&!!key&&savePreference(key+'.pending',p);setStorageFailure(!ok);pendingRef.current=p;setPending(p);window.dispatchEvent(new Event('aurora-brief-pending'));return ok;}
 function accept(next:BriefView){if(!mounted.current)return;const current=viewRef.current;if(current&&(current.item.revision>next.item.revision||current.item.revision===next.item.revision&&(current.draft?.revision??0)>(next.draft?.revision??0)))return;viewRef.current=next;setView(next);}
 async function refresh(){const life=lifetime.current;try{const next=await api.view(w,id);if(live(life)){accept(next);setReadFailure(false);}return next;}catch(e){if(live(life))setReadFailure(true);throw e;}}
 useEffect(()=>{let active=true;void api.view(w,id).then(next=>{if(!active)return;accept(next);setReadFailure(false);if(initialized.current)return;initialized.current=true;let key=`aurora.brief.${w}.${id}.${next.actor.id}.${tab??'unavailable'}`;
  if(recoveryId){let found=false;try{for(let i=0;i<localStorage.length;i++){const candidate=localStorage.key(i);if(!candidate?.startsWith(`aurora.brief.${w}.${id}.${next.actor.id}.`)||!candidate.endsWith('.pending'))continue;const p:unknown=JSON.parse(localStorage.getItem(candidate)??'null');if(v.record(p)&&v.record(p.input)&&p.input.workspaceId===w&&p.input.id===id&&p.input.operationId===recoveryId){key=candidate.slice(0,-'.pending'.length);found=true;break;}}}catch{}if(!found){localBlocked.current=true;setStorageFailure(true);setFailure('LOCAL_DATA_INVALID');}}
  keyRef.current=key;
  function checked<T>(suffix:string,fallback:T,valid:(x:unknown)=>x is T):T {try{const raw=localStorage.getItem(key+suffix);if(raw===null)return fallback;const x:unknown=JSON.parse(raw);if(!valid(x))throw Error();return x;}catch{localBlocked.current=true;setStorageFailure(true);setFailure('LOCAL_DATA_INVALID');return fallback;}}
  const local=checked<BriefEditorState|null>('.editor',null,(x):x is BriefEditorState|null=>x===null||validEditor(x,w,c));
  if(local){editorRef.current=local;setEditor(local);}else if(next.draft){const d=editorFrom(next);editorRef.current=d;setEditor(d);}
  const p=checked<Pending|null>('.pending',null,(x):x is Pending|null=>x===null||v.record(x)&&typeof x.thenSave==='boolean'&&v.record(x.input)&&x.input.workspaceId===w&&x.input.id===id&&v.id(x.input.operationId)&&('body' in x.input?validEditor({...x.input,draftRevision:x.input.expectedDraftRevision},w,c):v.integer(x.input.expectedRevision)&&v.integer(x.input.expectedVersion)&&v.integer(x.input.draftRevision)));
  pendingRef.current=p;setPending(p);if(p)setFailure('OUTCOME_UNKNOWN');const copies=checked('.backups',[],(x):x is {at:string;label:string;editor:BriefEditorState}[]=>Array.isArray(x)&&x.every(b=>v.record(b)&&v.str(b.at)&&v.str(b.label)&&validEditor(b.editor,w,c)));backupsRef.current=copies;setBackups(copies);
 }).catch(()=>{if(active)setReadFailure(true);});return()=>{active=false;};},[w,id,detail.item.revision,epoch]);
 function edit(){const v=viewRef.current;if(!v)return;if(!editorRef.current)put(editorFrom(v));setEditing(true);}
 function change(patch:Partial<BriefEditorState>){const e=editorRef.current;if(e){put({...e,...patch});if(!pendingRef.current)setFailure(null);}}
 function keep(copies:typeof backups){if(!mounted.current)return false;const all=[...backupsRef.current,...copies];if(localBlocked.current||!savePreference(keyRef.current+'.backups',all)){setStorageFailure(true);return false;}backupsRef.current=all;setBackups(all);return true;}
 function backup(label:string,snapshot=editorRef.current){return !snapshot||keep([{at:new Date().toISOString(),label,editor:structuredClone(snapshot)}]);}
 function guard():BriefGuard|null {const v=viewRef.current;if(!mounted.current||!v)return null;return {cancelled:false,abort:new AbortController(),taskRevision:v.item.revision,version:v.current?.version??0,draftRevision:v.draft?.revision??0,generation:generation.current,start:structuredClone(editorRef.current??editorFrom(v)),saved:v.current?structuredClone(v.current):null};}
 function sameBaseline(g:BriefGuard,v:BriefView){return g.taskRevision===v.item.revision&&g.version===(v.current?.version??0)&&g.draftRevision===(v.draft?.revision??0);}
 function needsUpload(e:BriefEditorState){const v=viewRef.current;if(!v)return true;return !v.draft||v.draft.revision!==e.draftRevision||v.draft.baseVersion!==e.baseVersion||v.draft.baseTaskRevision!==e.baseTaskRevision||!same(e,v.draft);}
 async function perform(p:Pending,recover=false):Promise<BriefReceipt>{
  const life=lifetime.current;if(!live(life))throw new ManagementClientError('ABORTED');
  if(!recover)p={...p,workspaceGeneration};
  if(!recover&&!remember(p))throw new ManagementClientError('LOCAL_STORAGE');
  try{const receipt=recover?await api.resolve(p.input):await api.write(p.input),old=viewRef.current!;
   // A dispatched write may have committed. Leave its exact pending input for receipt recovery.
   if(!live(life))return receipt;
   if(recover&&(p.workspaceGeneration??'')!==workspaceGeneration){
    remember(null);setFailure(null);return receipt;
   }
   accept({...old,item:receipt.item,current:receipt.current,knowledgeCategories:receipt.knowledgeCategories??{},draft:receipt.draft});
   const e=editorRef.current;
   if(e&&receipt.draft){if('body' in p.input){if(e.draftRevision===p.input.expectedDraftRevision)put({...e,draftRevision:receipt.draft.revision});}
    else if(e.draftRevision===p.input.draftRevision&&same(e,receipt.draft)){put({...e,draftRevision:receipt.draft.revision,baseVersion:receipt.current?.version??0,baseTaskRevision:receipt.item.revision,reason:''});}
    else if(!('body' in p.input)&&e.draftRevision===p.input.draftRevision){put({...e,draftRevision:receipt.draft.revision,baseVersion:receipt.current?.version??0,baseTaskRevision:receipt.item.revision,reason:''});}
   }
   remember(null);setFailure(null);if(!('body' in p.input)){onSaved(receipt.item);setEpoch(n=>n+1);}return receipt;
  }catch(e){const error=e instanceof ManagementClientError?e:new ManagementClientError('OUTCOME_UNKNOWN');if(!live(life))throw error;setFailure(error.code);
   if(error.code==='RESTORED_DRAFT'&&editorRef.current){remember(null);setFailure('REVISION_CONFLICT');}
   else if(error.code==='OUTCOME_UNKNOWN'||recover&&!error.knownUnapplied){pendingRef.current=p;setPending(p);}else remember(null);
   if(error.code==='REVISION_CONFLICT')void refresh().catch(()=>{});throw error;
  }
 }
 async function upload(thenSave=false){const e=editorRef.current;if(!e)throw new ManagementClientError('INVALID_INPUT');
  if((e.workspaceGeneration??'')!==workspaceGeneration)throw new ManagementClientError('REVISION_CONFLICT');
  if(!needsUpload(e))return;
  await perform({input:{workspaceId:w,id,operationId:crypto.randomUUID(),expectedDraftRevision:e.draftRevision,baseVersion:e.baseVersion,baseTaskRevision:e.baseTaskRevision,body:e.body,references:e.references.map(briefSelection),...(e.materials===undefined?{}:{materials:materialSelections(e.materials)}),reason:e.reason,providedBy:e.providedBy},thenSave});
 }
 async function save(recover=false){const life=lifetime.current;if(!live(life)||started.current||stale||storageFailure||!viewRef.current||readFailure)return;started.current=true;setBusy(true);
  try{if(recover&&pendingRef.current){const p=pendingRef.current;await perform(p,true);if(!live(life))return;if(!('body' in p.input)){setEditing(false);return;}if(!p.thenSave||(p.workspaceGeneration??'')!==workspaceGeneration)return;}
   else if(pendingRef.current||conflict)return;
   await upload(true);if(!live(life))return;const e=editorRef.current!;await perform({input:{workspaceId:w,id,operationId:crypto.randomUUID(),expectedRevision:e.baseTaskRevision,expectedVersion:e.baseVersion,draftRevision:e.draftRevision},thenSave:false});if(live(life))setEditing(false);
  }catch{/* State retains the exact request and all text. */}finally{started.current=false;if(live(life))setBusy(false);}
 }
 // put() keeps the local editor durable. Do not replace the Host copy under review.
 // Follow a local receipt, or verify an uninterrupted delivery history on reopen.
 // Advance only an exact mirror of this same version, never a user's edits.
 const mirror=!!(editor&&view?.current&&!pending&&!busy&&!readFailure&&!storageFailure&&
   (editor.workspaceGeneration??'')===workspaceGeneration&&editor.baseTaskRevision<view.item.revision&&
   editor.baseVersion===view.current.version&&editor.draftRevision===(view.draft?.revision??0)&&
   !editor.reason&&same(editor,{...editorFrom({...view,draft:null}),reason:''})&&
   (!view.draft||same(editor,view.draft)));
 const followingReceipt=!!(mirror&&!editing&&localUpdate?.from===editor.baseTaskRevision&&localUpdate?.to===view.item.revision);
 useEffect(()=>{
  if(!mirror||!editor||!view||stale||failure||reviewing||localUpdate||recoveryId)return;
  if(view.draft&&(view.draft.baseTaskRevision!==editor.baseTaskRevision||view.draft.baseVersion!==editor.baseVersion))return;
  const ctrl=new AbortController();
  void createTaskClient().history(w,id,undefined,ctrl.signal).then(({item,events})=>{
   if(ctrl.signal.aborted||editorRef.current!==editor||viewRef.current!==view||pendingRef.current||
      started.current||item.revision!==view.item.revision||item.caseId!==view.item.caseId)return;
   const updates=events.filter(e=>e.revision>editor.baseTaskRevision);
   if(updates.length!==item.revision-editor.baseTaskRevision||
      !updates.every((e,i)=>e.revision===item.revision-i&&
       ['gap_communicated','delivery_received','delivery_repaired','delivery_reviewed'].includes(e.action)))return;
   put({...editor,baseTaskRevision:item.revision});
  }).catch(()=>{/* Unverified history keeps the existing conflict protection. */});
  return ()=>ctrl.abort();
 },[mirror,editor,view,stale,failure,reviewing,localUpdate,recoveryId,w,id]);
 useEffect(()=>{
  if(!followingReceipt||stale||editorRef.current!==editor||viewRef.current!==view)return;
  put({...editor,baseTaskRevision:view.item.revision});
 },[editor,view,stale,followingReceipt]);
 const conflict=!!editor&&!!view&&((editor.workspaceGeneration??'')!==workspaceGeneration||editor.baseVersion!==(view.current?.version??0)||editor.baseTaskRevision!==view.item.revision||editor.draftRevision!==(view.draft?.revision??0));
 const explicitReset=useRef<BriefEditorState|null>(null);
 function retain(){
  const e=editorRef.current,life=lifetime.current;
  if(!live(life)||!editing||!e||!view||started.current||conflict||pendingRef.current||
     failure||busy||stale||storageFailure||readFailure||!needsUpload(e))return;
  // Merely opening either kind of editor is a read. An explicit first-draft reset is a write.
  if(!view.draft&&explicitReset.current!==e&&same(e,editorFrom(view)))return;
  // Following this window's association receipt advances the local revision only.
  // An unchanged copy still matches the Host draft. Explicit save checks both revisions.
  if(view.draft&&view.draft.revision===e.draftRevision&&view.draft.baseVersion===e.baseVersion&&
     same(e,view.draft)&&same(e,editorFrom({...view,draft:null})))return;
  started.current=true;setBusy(true);
  void upload().catch(()=>{/* perform preserves the operation and original text. */})
   .finally(()=>{started.current=false;if(live(life))setBusy(false)});
 }
 useEffect(()=>{
  if(reviewing||!editing)return;
  const timer=setTimeout(retain,650);return()=>clearTimeout(timer);
 },[reviewing,editing,editor,view,conflict,pending,failure,busy,stale,storageFailure,readFailure]);
 async function rebase(){
  const life=lifetime.current,seen=guard();if(!seen||pendingRef.current||started.current||!editorRef.current)return;started.current=true;setBusy(true);
  try{const fresh=await api.view(w,id,seen.abort.signal);if(!live(life)||seen.cancelled)return;const current=viewRef.current!,e=editorRef.current;accept(fresh);setReadFailure(false);
   // The user reviewed `seen`. A newer response updates the comparison, never the input baseline.
   if(!e||seen.generation!==generation.current||!sameBaseline(seen,fresh)||!sameBaseline(seen,current)){setFailure('REVISION_CONFLICT');return;}
   const at=new Date().toISOString(),copies=[{at,label:'核对基准变化前保留的稿件',editor:structuredClone(e)},...(fresh.draft&&!same(e,fresh.draft)?[{at,label:'核对基准变化时保留的 Host 草稿',editor:editorFrom(fresh)}]:[])];
   if(!keep(copies))return;put({...e,workspaceGeneration,baseVersion:fresh.current?.version??0,baseTaskRevision:fresh.item.revision,draftRevision:fresh.draft?.revision??0});setFailure(null);
  }catch{if(live(life)&&!seen.cancelled)setReadFailure(true);}finally{started.current=false;if(live(life))setBusy(false);}
 }
 async function replace(version:Replacement,label:string,g:BriefGuard|null){
  const life=lifetime.current;if(!live(life)||!g||g.cancelled||!viewRef.current||pendingRef.current||started.current)return false;
  const candidate:BriefEditorState={...g.start,body:version.body,providedBy:version.providedBy,references:version.references===undefined?g.start.references:version.references.map(briefSelection),...(version.materials===undefined&&version.references===undefined?{}:{materials:materialSelections(version.materials)}),reason:version.resetReason?'':version.restoreReason??g.start.reason};
  started.current=true;setBusy(true);
  try{
   const fresh=await api.view(w,id,g.abort.signal);if(!live(life)||g.cancelled)return false;accept(fresh);setReadFailure(false);const v=viewRef.current!,e=editorRef.current;
   // Own autosave ACKs may advance only the draft revision while immutable input remains equal.
   const revision=e?.draftRevision??g.draftRevision,coherent=(fresh.draft?.revision??0)===revision&&(v.draft?.revision??0)===revision;
   if(g.generation!==generation.current||g.taskRevision!==fresh.item.revision||g.taskRevision!==v.item.revision||g.version!==(fresh.current?.version??0)||g.version!==(v.current?.version??0)||!coherent||g.start.baseVersion!==g.version||g.start.baseTaskRevision!==g.taskRevision){
    backup('基准变化时保留的未采用候选 · '+label,candidate);setFailure('REVISION_CONFLICT');return false;
   }
   if(!backup(label)||!put({...candidate,draftRevision:revision}))return false;
   if(version.resetReason&&!fresh.current)explicitReset.current=editorRef.current;
   setEditing(true);setFailure(null);return true;
  }catch{if(!live(life)||g.cancelled)return false;backup('暂不可核时保留的未采用候选 · '+label,candidate);setReadFailure(true);return false;}
  finally{started.current=false;if(live(life))setBusy(false);}
 }
 function adoption(seen:BriefGuard){
  const life=lifetime.current;
  function unchanged(){return live(life)&&!pendingRef.current&&!started.current&&generation.current===seen.generation;}
  async function adopted(){
   if(!unchanged())return;
   const next=await refresh();
   if(!unchanged()||!next.draft||next.item.id!==id||next.item.revision!==seen.taskRevision||
      next.draft.revision!==seen.draftRevision+1)return;
   if(backup('采用管理助手建议前的原稿')&&put(editorFrom(next)))setEditing(true);
  }
  return {unchanged,adopted};
 }
 // The global panel can adopt into a mounted editor too. Preserve local edits.
 const destinations=useContext(AssistantDestinations);
 useLayoutEffect(()=>{
  if(!destinations)return;
  const binding={id,async capture(){
   const v=viewRef.current,e=editorRef.current;
   if(!v||conflict||e&&!same(e,editorFrom(v)))throw Error('REVISION_CONFLICT');
   // The user may have reviewed the baseline while the editor was collapsed.
   const reviewed=!!(v.draft&&e&&e.baseTaskRevision!==v.draft.baseTaskRevision);
   const ready=await assistantBaseline(reviewed);
   if(!ready||!ready.unchanged())throw Error('REVISION_CONFLICT');
   return ready.adopted;
  }};
  destinations.brief=binding;
  return ()=>{if(destinations.brief===binding)delete destinations.brief;};
 });
 async function assistantBaseline(reviewed=false){
  if(conflict||started.current||pendingRef.current||stale||readFailure||storageFailure||!viewRef.current)return null;
  const life=lifetime.current;
  started.current=true;setBusy(true);
  try{
   if(editing||reviewed)await upload();
   const seen=guard(),v=viewRef.current;
   if(!live(life)||!seen||(editing||reviewed)&&editorRef.current&&needsUpload(editorRef.current))return null;
   return {view:v,...adoption(seen)};
  }catch{return null;}finally{started.current=false;if(live(life))setBusy(false);}
 }
 const dirty=!!editor&&(view&&!view.current?!same(editor,editorFrom({...view,draft:null})):!view?.current||editor.body!==view.current.body||JSON.stringify(editor.references.map(briefSelection))!==JSON.stringify(view.current.references.map(briefSelection))||!sameMaterialSelections(editor.materials,view.current.materials));
 return {view,editor,editing,followingReceipt,setReviewing,adoption,assistantBaseline,retain,edit,change,setEditing,pending,busy,failure,readFailure,storageFailure,dirty,conflict,backups,backup,guard,replace,save,rebase,refresh:()=>{setEpoch(n=>n+1);},canRecover:!!view&&!stale&&!readFailure&&!storageFailure&&!busy,canWrite:!!view&&view.item.revision>=detail.item.revision&&!stale&&!readFailure&&!storageFailure&&!pending&&!busy};
}
export type BriefController=ReturnType<typeof useBrief>;
