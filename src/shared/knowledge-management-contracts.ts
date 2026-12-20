import type {LocalActor} from './root-contracts.ts';
import type {KnowledgeAsset} from './knowledge-contracts.ts';
import {knowledgeId,knowledgeInteger,knowledgeObject,KnowledgeInputError} from './knowledge-input.ts';
export const KNOWLEDGE_MANAGEMENT_ACTIONS=['note','archive','unarchive','retire','restore','restrict','unrestrict'] as const;
export type KnowledgeManagementAction=typeof KNOWLEDGE_MANAGEMENT_ACTIONS[number];
export interface KnowledgeManagementState {outboundBlocked?:true;archived:boolean;retired:boolean;retirementNote:string|null}
export function isKnowledgeManagementState(x:unknown):x is KnowledgeManagementState{return knowledgeObject(x)&&(!('outboundBlocked' in x)||x.outboundBlocked===true)&&Object.keys(x).length===(x.outboundBlocked===true?4:3)&&Object.keys(x).every(k=>['outboundBlocked','archived','retired','retirementNote'].includes(k))&&typeof x.archived==='boolean'&&typeof x.retired==='boolean'&&(x.retired?typeof x.retirementNote==='string'&&!!x.retirementNote.trim()&&x.retirementNote.length<=20000&&!/[\uD800-\uDFFF]/u.test(x.retirementNote):x.retirementNote===null);}
export interface KnowledgeManagementInput {workspaceId:string;operationId:string;id:string;expectedRevision:number;expectedVersion:number;baseVersion:number;action:KnowledgeManagementAction;text:string}
export interface KnowledgeManagementEvent {id:string;workspaceId:string;knowledgeId:string;revision:number;version:number;action:KnowledgeManagementAction;text:string;state:KnowledgeManagementState;actor:LocalActor;recordedAt:string;operationId:string}
export interface KnowledgeManagementView {restricted?:boolean;contract:'aurora.knowledge-management/1';workspaceId:string;id:string;item:KnowledgeAsset;state:KnowledgeManagementState}
export interface KnowledgeManagementReceipt {contract:'aurora.knowledge-management-receipt/1';workspaceId:string;id:string;operationId:string;action:KnowledgeManagementAction;expectedRevision:number;expectedVersion:number;baseVersion:number;text:string;changed:boolean;item:KnowledgeAsset;state:KnowledgeManagementState;event:KnowledgeManagementEvent|null}
export interface KnowledgeManagementHistory {contract:'aurora.knowledge-management-history/1';workspaceId:string;id:string;item:KnowledgeAsset;events:KnowledgeManagementEvent[];next:number|null}
export interface KnowledgeKnownReferences {contract:'aurora.knowledge-known-references/1';workspaceId:string;id:string;version:number;fingerprint:string;offset:number;total:number;items:({state:'ready';id:string;version:number;name:string;fingerprint:string}|{state:'unavailable';id:string;version:number})[];nextOffset:number|null;scope:'local-knowledge-source-links';unknownScope:string[]}
export interface KnowledgeManagementCommands {
 view(workspaceId:string,id:string,version?:number):KnowledgeManagementView;
 write(input:KnowledgeManagementInput,signal?:AbortSignal):KnowledgeManagementReceipt;
 history(workspaceId:string,id:string,before?:number):KnowledgeManagementHistory;
 references(workspaceId:string,id:string,version:number,offset?:number):KnowledgeKnownReferences;
}
export function parseKnowledgeManagement(value:unknown):KnowledgeManagementInput{
 const keys=['workspaceId','operationId','id','expectedRevision','expectedVersion','baseVersion','action','text'];
 if(!knowledgeObject(value)||Object.keys(value).length!==keys.length||Object.keys(value).some(k=>!keys.includes(k))||!['workspaceId','operationId','id'].every(k=>knowledgeId(value[k]))||!knowledgeInteger(value.expectedRevision,1)||!knowledgeInteger(value.expectedVersion,1)||!knowledgeInteger(value.baseVersion,1)||value.baseVersion>value.expectedVersion||!KNOWLEDGE_MANAGEMENT_ACTIONS.includes(value.action as never)||typeof value.text!=='string'||value.text.length>20000||/[\uD800-\uDFFF]/u.test(value.text)||['note','retire'].includes(value.action as string)&&!value.text.trim())throw new KnowledgeInputError();
 return {...value,text:value.text.trim()||(value.action==='restrict'?'禁止外发':value.action==='unrestrict'?'解除禁止外发':'')} as unknown as KnowledgeManagementInput;
}
