import {canonicalJson} from '../shared/canonical-json.ts';
import type {WorkspaceHub,AttentionItem} from '../shared/workspace-hub-contracts.ts';
import type {AttentionQuery} from './workspace-attention.ts';import {selectWorkspaceAttention,defaultAttentionQuery} from './workspace-attention.ts';import type {WorkspacePersonal} from './workspace-personal.ts';
export interface RetainedAttention {item:AttentionItem;readAt:string}
export interface WorkspaceHubRead {value:WorkspaceHub;retainedActivity?:{items:WorkspaceHub['activity'];readAt:string};retained:RetainedAttention[];retainedLinks:{caseId:string;readAt:string}[]}
function unreadable(item:AttentionItem,next:WorkspaceHub):boolean{return next.incomplete.some(f=>{
 if(f.scope==='activity'||f.scope==='case-links')return false;
 if(f.objectId!==null&&f.objectId!==item.objectId&&f.objectId!==item.taskId)return false;
 if(f.scope==='provision')return item.type==='sync';
 if(f.scope.startsWith('material'))return item.type==='knowledge';
 if(f.scope==='deliveries'||f.scope==='acceptance')return item.source.kind==='delivery'||item.source.kind==='delivery_gap';
 if(f.scope.startsWith('collaboration'))return item.source.kind==='collaboration_request'||item.source.kind==='collaboration_fact';
 return true;
});}
/** Ephemeral read cache only. Unreadable old facts stay explicitly stale, outside all current counts and formal data. */
export function mergeWorkspaceHubRead(previous:WorkspaceHubRead|null,next:WorkspaceHub):WorkspaceHubRead{
 if(!previous||previous.value.workspaceId!==next.workspaceId||previous.value.actor.id!==next.actor.id)return {value:next,retained:[],retainedLinks:[]};
 const current=new Set(next.attention.map(i=>i.id)),candidates=new Map(previous.retained.map(x=>[x.item.id,x]));
 for(const item of previous.value.attention)candidates.set(item.id,{item,readAt:previous.value.readAt});
 const refKey=(i:AttentionItem)=>i.source.kind==='saved_reference_change'&&i.source.reference?i.objectKind+':'+i.objectId+':'+canonicalJson(i.source.reference):null,observedReferences=new Set(next.attention.map(refKey).filter(k=>k!==null));
 const retained=[...candidates.values()].filter(x=>{const key=refKey(x.item);return !current.has(x.item.id)&&!(key!==null&&observedReferences.has(key))&&unreadable(x.item,next);});
 const retainedLinks:WorkspaceHubRead['retainedLinks']=[],caseLinks=next.caseLinks.map(link=>{if(link.complete)return link;const old=previous.value.caseLinks.find(c=>c.caseId===link.caseId);if(!old)return link;retainedLinks.push({caseId:link.caseId,readAt:previous.retainedLinks.find(l=>l.caseId===link.caseId)?.readAt??previous.value.readAt});return {...link,taskIds:[...new Set([...link.taskIds,...old.taskIds])]};});
 const retainedActivity=next.incomplete.some(f=>f.scope==='activity')
  ?previous.retainedActivity??(previous.value.activity?.length?{items:previous.value.activity,readAt:previous.value.readAt}:undefined)
  :undefined;
 return {value:{...next,caseLinks},retained,retainedLinks,...(retainedActivity?{retainedActivity}:{})};
}
export function selectRetainedAttention(hub:WorkspaceHub|null,retained:RetainedAttention[],personal:WorkspacePersonal|null,q:AttentionQuery=defaultAttentionQuery,now=Date.now()):RetainedAttention[]{
 if(!hub)return [];const presented=retained.map(r=>{const root=r.item.objectKind==='task'?hub.tasks.find(t=>t.id===r.item.objectId):r.item.objectKind==='case'?hub.cases.find(c=>c.id===r.item.objectId):null;return {...r,item:root?{...r.item,mine:root.owner?root.owner.kind==='local'&&root.owner.id===hub.actor.id:root.creator.id===hub.actor.id}:r.item};}),query=q.caseId?{...q,relatedTaskIds:hub.caseLinks.find(c=>c.caseId===q.caseId)?.taskIds??[]}:q,ids=new Set(selectWorkspaceAttention(presented.map(r=>r.item),personal,query,now).map(i=>i.id));return presented.filter(r=>ids.has(r.item.id));
}
