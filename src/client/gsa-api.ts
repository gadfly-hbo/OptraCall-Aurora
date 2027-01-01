import type {DraftTarget} from '../shared/gsa.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {managementValidation as v} from './management-api.ts';
import {assistantClient} from './assistant-api.ts';

export interface DiscussionRef {
 draftId:string;conversation:string;target:DraftTarget;revision:number;intent:string;
}
export const discussionPath=(id:string)=>'/?view=discussion&draft='+encodeURIComponent(id);
export async function draftCommand(data:object){
 const response=await fetch('/api/gsa/drafts',{method:'POST',headers:{'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(data)});
 const result=await response.json();
 if(!response.ok||!v.record(result))throw Error(result?.error??'UNKNOWN');
 return result;
}
function valid(r:unknown):r is DiscussionRef{
 return v.record(r)&&v.id(r.draftId)&&v.id(r.conversation)&&v.integer(r.revision)&&r.revision>0&&typeof r.intent==='string'&&
  (r.target===null||v.record(r.target)&&v.id(r.target.caseId)&&v.integer(r.target.version)&&r.target.version>0);
}
export async function recent(){
 const {drafts}=await draftCommand({action:'list'});
 if(!Array.isArray(drafts)||!drafts.every(valid))throw Error('UNKNOWN');
 return drafts;
}
export async function begin(intent:string,target:DraftTarget,operationId:string){
 const {draftId}=await draftCommand({action:'create',operationId,target,content:{intent,constraints:[],questions:[]}});
 if(!v.id(draftId))throw Error('UNKNOWN');
 return draftId;
}
export async function enter(d:ManagementDirectory,draftId:string){
 const ref=await draftCommand({action:'locate',draftId});
 if(!valid(ref)||ref.draftId!==draftId)throw Error('UNKNOWN');
 const api=assistantClient(d.workspace.id,d.actor.id),item=ref.target;
 // create on the Host-reserved conversation is idempotent, even after a lost response.
 const view=await api.request(ref.conversation,'create',{target:{kind:item?'case':'workspace',object:item?.caseId??d.workspace.id,version:item?.version??1,part:'gsa'}});
 if(view.planning&&view.planning.draftId!==draftId)throw Error('UNKNOWN');
 return {ref,view,policy:await api.policy()};
}
