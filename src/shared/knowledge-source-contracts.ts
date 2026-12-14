import type {KnowledgeDeliveryItem,KnowledgeDeliveryHeader} from './knowledge-delivery-contracts.ts';
import type {LocalActor} from './root-contracts.ts';
import type {ContentRepresentation,StoredContent} from './content-contracts.ts';

export type KnowledgeSourceRef=
 |{kind:'knowledge';workspaceId:string;id:string;version:number;fingerprint:string}
 |{kind:'package';workspaceId:string;id:string;version:number;fingerprint:string}
 |{kind:'delivery';workspaceId:string;taskId:string;deliveryId:string;version:number;materialId:string;contentId:string;receiptId:string|null};
export type KnowledgeSourceOrigin=
 |{kind:'knowledge';actor:LocalActor;recordedAt:string;operationId:string;sourceDeclaration:string;externalConfirmation:{by:string|null;at:string|null}}
 |{kind:'package';actor:LocalActor;recordedAt:string;operationId:string;materialOperationId:string;originOperationId:string|null;originId:string;relation:'original'|'adapted'|'derived';trust:'unverified';declaration:KnowledgeDeliveryItem;package:Pick<KnowledgeDeliveryHeader,'producer_id'|'package_id'|'package_version'> & {manifestDigest:string};materials:StoredContent[];actualScope:string[]}
 |{kind:'delivery';actor:LocalActor;recordedAt:string;operationId:string;externalSource:{author:string|null;occurredAt:string|null};materialReceipt:{id:string;actor:LocalActor;recordedAt:string;operationId:string}|null};
export interface KnowledgeSourceSnapshot {
 reference:KnowledgeSourceRef;title:string;representation:ContentRepresentation|{kind:'confirmed_body'};
 textSha256:string|null;content:StoredContent|null;origin:KnowledgeSourceOrigin;
}
export interface KnowledgeSourcePreview {contract:'aurora.knowledge-source/1';workspaceId:string;snapshot:KnowledgeSourceSnapshot;body:string|null}
export interface KnowledgeSourceQuery {kind:'knowledge'|'delivery';q:string;offset:number;limit:number}
export interface KnowledgeSourceCandidate {category?:string;reference:KnowledgeSourceRef;name:string;label:string}
export interface KnowledgeSourceDirectory {contract:'aurora.knowledge-sources/1';workspaceId:string;query:KnowledgeSourceQuery;totalReadable:number;matched:number;items:KnowledgeSourceCandidate[];nextOffset:number|null}
export interface KnowledgeSources {
 directory(workspaceId:string,query?:Partial<KnowledgeSourceQuery>):KnowledgeSourceDirectory;
 read(workspaceId:string,ref:KnowledgeSourceRef,signal?:AbortSignal):Promise<KnowledgeSourcePreview>;
 verify(workspaceId:string,snapshot:KnowledgeSourceSnapshot):void;
}
