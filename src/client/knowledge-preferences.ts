import {parseKnowledgeQuery,knowledgeObject} from '../shared/knowledge-input.ts';
import type {KnowledgeQuery} from '../shared/knowledge-contracts.ts';
export const knowledgePreferenceKey=(workspaceId:string)=>'aurora.knowledge.preferences.'+workspaceId;
export interface KnowledgePreference {query:KnowledgeQuery;history:boolean}
export function readKnowledgePreference(workspaceId:string,storage:Storage=localStorage):KnowledgePreference|null{
 const raw=storage.getItem(knowledgePreferenceKey(workspaceId));if(raw===null)return null;const x:unknown=JSON.parse(raw);
 if(!knowledgeObject(x)||Object.keys(x).some(k=>!['query','history'].includes(k))||typeof x.history!=='boolean'||!knowledgeObject(x.query))throw Error('Unreadable knowledge preferences preserved');
 return {query:parseKnowledgeQuery(x.query),history:x.history};
}
export function saveKnowledgePreference(workspaceId:string,query:KnowledgeQuery,history:boolean,storage:Storage=localStorage){
 // A corrupt existing record must be consciously cleared, never silently overwritten.
 readKnowledgePreference(workspaceId,storage);storage.setItem(knowledgePreferenceKey(workspaceId),JSON.stringify({query:{...parseKnowledgeQuery(query),offset:0},history}));
}
export function clearKnowledgePreference(workspaceId:string,storage:Storage=localStorage){storage.removeItem(knowledgePreferenceKey(workspaceId));}
