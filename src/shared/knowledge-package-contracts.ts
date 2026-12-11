import type {KnowledgeDraftSnapshot} from './knowledge-contracts.ts';
import type {KnowledgeDeliveryInspection,KnowledgeSemanticInspection,ExternalKnowledgeRef,KnowledgeContractIssueCode} from './knowledge-delivery-contracts.ts';
import type {StoredContent,StoreContentInput} from './content-contracts.ts';
import type {KnowledgeSourceRef,KnowledgeSourceSnapshot} from './knowledge-source-contracts.ts';
import type {LocalActor} from './root-contracts.ts';
export type PackageProblemCode=KnowledgeContractIssueCode|'INVALID_ARCHIVE'|'UNSAFE_PATH'|'UNSAFE_ENTRY'|'DUPLICATE_PATH'|'LIMIT_EXCEEDED'|'CRC_MISMATCH'|'ABORTED'|'MANIFEST_MISSING'|'FILE_MISSING'|'FILE_MISMATCH'|'BODY_UNREADABLE'|'FRONTMATTER_INVALID'|'FRONTMATTER_CONFLICT'|'DEPENDENCY_MISSING'|'DEPENDENCY_FINGERPRINT'|'DEPENDENCY_BLOCKED'|'DEPENDENCY_SCOPE_UNKNOWN'|'SEMANTICS_INVALID';
export interface PackageProblem {code:PackageProblemCode;path:string;scope:'transport'|'body'|'source'|'semantics'|'verification';severity:'error'|'warning'}
export interface PackageFileInspection {path:string;sha256:string;sizeBytes:number;state:'verified'|'missing'|'mismatch';mediaType:string}
export interface PackageDependencyInspection {reference:ExternalKnowledgeRef;requiredFor:'body'|'semantics'|'verification';strength:'required'|'optional';state:'available'|'missing'|'fingerprint_conflict'|'blocked'|'scope_unknown';scope:string|null}
export interface PackageItemInspection {index:number;body:'available'|'blocked';bodyPreview:string|null;bodyCharacters:number|null;dependencies:PackageDependencyInspection[];semantics:{sha256:string;state:'checked'|'unsupported'|'blocked';inspection:KnowledgeSemanticInspection|null}[];sources:{sourceId:string;representation:'original_bytes'|'excerpt'|'link'|'metadata';material:'verified'|'missing'|'not_provided';rights:'unknown'|'asserted';trust:'unverified'}[];problems:PackageProblem[]}
export interface KnowledgePackageInspection {
 contract:'aurora.knowledge-package-inspection/1';transport:'zip'|'directory';structure:'valid'|'partial'|'invalid'|'unsupported';transportSha256:string|null;manifestSha256:string|null;declaration:KnowledgeDeliveryInspection|null;
 files:PackageFileInspection[];undeclaredFiles:string[];items:PackageItemInspection[];problems:PackageProblem[];checks:{payload:'checked';dependencies:'checked';source:'unverified';knowledge:'not_requested';semantics:'not_requested'};
}
export interface PackageInputFile {path:string;sizeBytes:number;sha256:string}
export type PackageSource=
 |{kind:'zip';name:string;sizeBytes:number;sha256:string}
 |{kind:'directory';name:string;files:PackageInputFile[]}
 |{kind:'delivery';reference:Extract<KnowledgeSourceRef,{kind:'delivery'}>};
export interface PackagePreflightInput {workspaceId:string;source:PackageSource}
export interface PackageMaterialInput extends PackagePreflightInput {operationId:string;intent:'save_materials';inspectionDigest:string;selectedPaths:string[]}
export interface PackagePreflight {contract:'aurora.knowledge-package-preflight/1';workspaceId:string;inspection:KnowledgePackageInspection;inspectionDigest:string}
export interface PackageMaterialOrigin {id:string;trust:'unverified';source:PackageSource;delivery:KnowledgeSourceSnapshot|null}
export interface PackageMaterialEntry {path:string;state:'saved'|'blocked'|'pending';reason:string|null;content:StoredContent|null;operationId:string|null;role:'transport'|'manifest'|'payload'}
export interface PackageMaterialReceipt {contract:'aurora.knowledge-package-material-receipt/1';receiptId:string;workspaceId:string;operationId:string;requestDigest:string;intent:'save_materials';origin:PackageMaterialOrigin;inspection:KnowledgePackageInspection;materials:PackageMaterialEntry[];actor:LocalActor;recordedAt:string;knowledge:'not_requested';semantics:'not_requested'}
export interface PackageMaterialOperation {contract:'aurora.knowledge-package-operation/1';workspaceId:string;operationId:string;status:'pending'|'completed';sourceQualification:'not_applicable'|'current'|'changed'|'unavailable';input:PackageMaterialInput;inspection:KnowledgePackageInspection;materials:PackageMaterialEntry[];receipt:PackageMaterialReceipt|null;startedAt:string}
export interface PackageMaterialDirectory {contract:'aurora.knowledge-package-materials/1';workspaceId:string;offset:number;total:number;items:{operationId:string;name:string;status:'pending'|'completed';recordedAt:string}[];nextOffset:number|null}
export interface PackageMaterialPlan {inspection:KnowledgePackageInspection;origin:PackageMaterialOrigin;entries:{path:string;role:PackageMaterialEntry['role'];input:StoreContentInput|null;reason:string|null;existing:StoredContent|null}[]}

export interface PackageKnowledgeDraftInput extends PackagePreflightInput {index:number}
export interface PackageKnowledgeDraft {contract:'aurora.knowledge-package-draft/1';workspaceId:string;index:number;inspectionDigest:string;external:ExternalKnowledgeRef&{fingerprint:string};bodySha256:string;snapshot:KnowledgeDraftSnapshot;formalKnowledge:'not_requested';semantics:'not_requested'}
