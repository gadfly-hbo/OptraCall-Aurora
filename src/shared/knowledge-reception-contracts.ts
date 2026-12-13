import type {PackageMaterialInput,PackageMaterialOperation} from './knowledge-package-contracts.ts';
import type {KnowledgeDraftSnapshot} from './knowledge-contracts.ts';
import type {KnowledgeReceptionReceipt,KnowledgeReceptionItemResult,ExternalKnowledgeRef} from './knowledge-delivery-contracts.ts';
export interface KnowledgeReceptionSelection {
index:number;
external:(ExternalKnowledgeRef&{
fingerprint:string
})|null;
action:'new'|'revise'|'derive';
id:string;
baseline:{
revision:number;
version:number;
fingerprint:string
}|null;
scope:'body'|'body_declarations';
relation:'original'|'adapted'|'derived';
snapshot:KnowledgeDraftSnapshot|null;
reason:string
}
export interface KnowledgeReceptionInput {
workspaceId:string;
operationId:string;
intent:'receive_knowledge';
material:PackageMaterialInput;
originOperationId:string|null;
items:KnowledgeReceptionSelection[]
}
export interface KnowledgeReceptionOperation {
contract:'aurora.knowledge-reception-operation/1';
workspaceId:string;
operationId:string;
status:'pending'|'completed';
input:KnowledgeReceptionInput;
materials:PackageMaterialOperation|null;
receipt:KnowledgeReceptionReceipt|null;
progress:{actor:KnowledgeReceptionReceipt['actor'];requestDigest:string;items:KnowledgeReceptionItemResult[]}|null;
startedAt:string
}

export interface KnowledgeReceptionDirectory {
contract:'aurora.knowledge-receptions/1';
workspaceId:string;
offset:number;
total:number;
items:{
operationId:string;
status:'pending'|'completed';
name:string;
recordedAt:string
}[];
nextOffset:number|null
}

export interface KnowledgeReceptionItemReceipt {
contract:'aurora.knowledge-reception-item-receipt/1';
workspaceId:string;
operationId:string;
parentOperationId:string;
result:KnowledgeReceptionItemResult
}
