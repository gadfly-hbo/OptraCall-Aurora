import type {LocalActor} from './root-contracts.ts';

/** Bytes and provenance are separate. A link is not stored content. */
export type ContentRepresentation={kind:'original_bytes'}|{kind:'text';coverage:'full'|'excerpt'|'summary'};
export interface StoreContentInput {
 workspaceId:string;operationId:string;name:string;sizeBytes:number;sha256:string;mediaType:string;representation:ContentRepresentation;
}
export interface StoredContent extends Omit<StoreContentInput,'operationId'> {
 id:string;operationId:string;actor:LocalActor;savedAt:string;
}
export interface ContentReceipt {contract:'aurora.content-receipt/1';operationId:string;content:StoredContent}
export interface ContentOperation {
 contract:'aurora.content-operation/1';operationId:string;status:'pending'|'completed';input:StoreContentInput;contentId:string;startedAt:string;receipt:ContentReceipt|null;
}
export interface ContentCommands {
 save(input:StoreContentInput,source:AsyncIterable<Uint8Array>|Uint8Array,options?:{signal?:AbortSignal}):Promise<ContentReceipt>;
 resume(workspaceId:string,operationId:string,options?:{signal?:AbortSignal}):Promise<ContentReceipt>;
 operation(workspaceId:string,operationId:string):ContentOperation|null;
 get(workspaceId:string,id:string):StoredContent;
 read(workspaceId:string,id:string,options?:{signal?:AbortSignal}):Promise<{content:StoredContent;bytes:Uint8Array}>;
}
export const CONTENT_MAX_BYTES=25*1024*1024;

/** Full coverage is per material; a different full file cannot fill a required excerpt. */
export function representationIsFull(value:ContentRepresentation):boolean{return value.kind==='original_bytes'||value.kind==='text'&&value.coverage==='full';}
