import type {KnowledgeSourceRef} from './knowledge-source-contracts.ts';
import type {LocalActor} from './root-contracts.ts';
import type {StoredContent} from './content-contracts.ts';

/** KC-I01 exchange declarations. These are neither local knowledge nor receipts. */
export type ContractJson=null|boolean|number|string|ContractJson[]|{[key:string]:ContractJson};
export type ContractExtensions=Record<string,ContractJson>;
export interface DeclaredTime {value:string;precision:'date'|'instant'}
export interface DeclaredValidity {start?:DeclaredTime;end?:DeclaredTime;end_open?:true}
export interface ExternalKnowledgeRef {namespace:string;item_id:string;item_version:number;expected_fingerprint?:string}
export interface KnowledgeDeliveryFile {path:string;sha256:string;size_bytes:number;media_type:string}
export interface KnowledgeDeliverySource {source_id:string;representation:'original_bytes'|'excerpt'|'link'|'metadata';title?:string;origin?:string;issuer?:string;source_version?:string|number;location?:{pdf_page?:number;pdf_end_page?:number;printed_page?:string;section?:string;paragraph?:string;field_pointer?:string;note?:string};sha256?:string;url?:string;limitations?:string[];rights?:{status:'unknown'|'asserted';license?:string;allowed_uses?:string[];scope?:string;basis?:string}}
export interface KnowledgeDeliveryDependency extends ExternalKnowledgeRef {required_for:'body'|'semantics'|'verification';strength:'required'|'optional';scope?:string}
export interface KnowledgeSemanticReference {sha256:string;schema_id:string;schema_version:string}
export interface KnowledgeDeliverySnapshot {
 name:string;body:{sha256:string;media_type:'text/markdown'|'text/plain';coverage:'full'|'excerpt'|'summary'};version_label?:string;category?:string;summary?:string;language?:string;tags?:string[];
 applicability?:{scope?:string;conditions?:string[];validity?:DeclaredValidity};limitations?:string[];maintainer?:{id?:string;name?:string;contact?:string};external_confirmation?:{by?:string;at?:DeclaredTime;basis?:string};sources?:KnowledgeDeliverySource[];dependencies?:KnowledgeDeliveryDependency[];semantics?:KnowledgeSemanticReference[];verification?:{sha256:string;purpose:string;scope?:string;dependencies?:ExternalKnowledgeRef[];limitations?:string[]}[];extensions?:ContractExtensions;
}
export interface KnowledgeDeliveryItem {namespace:string;item_id:string;item_version:number;snapshot:KnowledgeDeliverySnapshot;declared_fingerprint?:string}
export interface KnowledgeDeliveryHeader {contract_id:'knowledge-delivery';contract_version:'0.1.0';schema_id:'urn:knowledge-delivery:manifest:0.1';producer_id:string;package_id:string;package_version:number;files:KnowledgeDeliveryFile[];producer_name?:string;package_name?:string;version_label?:string;created_at?:string;description?:string;extensions?:ContractExtensions}
export interface KnowledgeDeliveryManifest extends KnowledgeDeliveryHeader {items:KnowledgeDeliveryItem[]}
export const KNOWLEDGE_DELIVERY_LIMITS=Object.freeze({manifestBytes:4*1024*1024,semanticBytes:4*1024*1024,zipBytes:50*1024*1024,expandedBytes:250*1024*1024,fileBytes:25*1024*1024,files:2000,items:2000,objects:2000,statements:10000,depth:64,nodes:100000});
export const KNOWLEDGE_DELIVERY_CATEGORY_CODES=['business_context','metric_definition','business_rule','strategy','experience','data_description','method'] as const;
export const KNOWLEDGE_SEMANTIC_TYPES=['concept','entity','metric','method','rule','field_mapping'] as const;
export const KNOWLEDGE_SEMANTIC_PREDICATES=['related_to','part_of','depends_on','derived_from','equivalent_to','contradicts','applies_to','measured_by','maps_to'] as const;
export type KnowledgeSemanticObjectRef={id:string;external?:never;object_id?:never}|{external:ExternalKnowledgeRef;object_id:string;id?:never};
export type KnowledgeSemanticSourceRef=string|{dependency:ExternalKnowledgeRef;source_id?:string};
export interface KnowledgeSemanticObject {id:string;type:typeof KNOWLEDGE_SEMANTIC_TYPES[number];name:string;aliases?:string[];definition?:string;external_refs?:ExternalKnowledgeRef[];formula_text?:string;declarative_ir?:ContractJson;unit?:string;grain?:string;period?:string;inputs?:string[];preconditions?:string[];data_source?:string;field_pointer?:string;business_meaning?:string;source_refs?:KnowledgeSemanticSourceRef[];conditions?:string[];validity?:DeclaredValidity;limitations?:string[];extensions?:ContractExtensions}
export interface KnowledgeSemanticStatement {statement_id:string;assertion_kind:'explicit'|'candidate'|'inference';subject:KnowledgeSemanticObjectRef;predicate:typeof KNOWLEDGE_SEMANTIC_PREDICATES[number];object:KnowledgeSemanticObjectRef;source_refs?:KnowledgeSemanticSourceRef[];conditions?:string[];validity?:DeclaredValidity;limitations?:string[];extensions?:ContractExtensions}
export interface KnowledgeSemanticDeclaration {schema_id:'urn:knowledge-semantics:0.1';schema_version:'0.1.0';objects?:KnowledgeSemanticObject[];statements?:KnowledgeSemanticStatement[];extensions?:ContractExtensions}
export type KnowledgeContractIssueCode='INVALID_JSON'|'LIMIT_EXCEEDED'|'UNSUPPORTED_CONTRACT'|'SCHEMA_INVALID'|'INVALID_PATH'|'INVENTORY_CONFLICT'|'ITEM_IDENTITY_CONFLICT'|'FINGERPRINT_MISMATCH'|'MISSING_DECLARED_FILE'|'MEDIA_TYPE_MISMATCH'|'INVALID_TIME'|'INVALID_URL'|'INVALID_LOCATION'|'SOURCE_ID_CONFLICT'|'UNMAPPED_CATEGORY'|'UNSUPPORTED_SEMANTICS'|'DEPENDENCY_SCOPE_UNKNOWN'|'DEPENDENCY_CONFLICT'|'SEMANTIC_ID_CONFLICT'|'SEMANTIC_REFERENCE_UNKNOWN'|'SEMANTIC_SOURCE_UNKNOWN'|'EXTERNAL_REFERENCE_UNCHECKED';
export interface KnowledgeContractIssue {code:KnowledgeContractIssueCode;path:string;severity:'error'|'warning';scope:'manifest'|'body'|'semantics'|'verification'}
export interface KnowledgeDeliveryItemInspection {index:number;state:'valid'|'blocked'|'invalid';item:KnowledgeDeliveryItem|null;fingerprint:string|null;category:{state:'known'|'unmapped'|'not_provided';value:string|null};semantics:{reference:KnowledgeSemanticReference;state:'not_requested'|'unsupported'}[];issues:KnowledgeContractIssue[]}
export interface KnowledgeDeliveryInspection {contract:'aurora.knowledge-delivery-inspection/1';structure:'valid'|'partial'|'invalid'|'unsupported';header:KnowledgeDeliveryHeader|null;manifestDigest:string|null;items:KnowledgeDeliveryItemInspection[];issues:KnowledgeContractIssue[];checks:{payload:'not_checked';dependencies:'not_checked';source:'unverified';knowledge:'not_requested';semantics:'not_requested'}}
export interface KnowledgeSemanticInspection {contract:'aurora.knowledge-semantics-inspection/1';structure:'valid'|'invalid'|'unsupported';declaration:KnowledgeSemanticDeclaration|null;declarationDigest:string|null;issues:KnowledgeContractIssue[];activation:'not_requested';source:'unverified'}

/** Receiver-owned output contracts for KC4. KC1 does not construct receipts.
 * A declaration or schema-valid object is never proof that an operation ran. */
export type KnowledgeReceptionResult='accepted'|'unchanged'|'blocked'|'conflict'|'failed'|'unknown';
export type KnowledgeSemanticResult='not_requested'|'ready'|'pending'|'unsupported'|'blocked'|'failed';
export interface KnowledgeReceptionLocalRef {workspaceId:string;id:string;version:number;fingerprint:string}
export type KnowledgeReceptionOutcome=
 | {state:'accepted'|'unchanged';local:KnowledgeReceptionLocalRef}
 | {state:'blocked'|'conflict'|'failed'|'unknown';local:null};
export interface KnowledgeReceptionSourceMapping {
 external:ExternalKnowledgeRef&{fingerprint:string};local:KnowledgeReceptionLocalRef;relation:'original'|'adapted'|'derived';originId:string;sourceReference:Extract<KnowledgeSourceRef,{kind:'package'}>;
}
export interface KnowledgeReceptionItemResult {
 index:number;external:(ExternalKnowledgeRef&{fingerprint:string})|null;knowledge:KnowledgeReceptionOutcome;
 semantics:{state:KnowledgeSemanticResult;reason:string|null};
 reason:string|null;actualScope:string[];nextStep:string|null;
 materials:StoredContent[];sourceMapping:KnowledgeReceptionSourceMapping|null;
 externalConfirmation:KnowledgeDeliverySnapshot['external_confirmation']|null;
}
export interface KnowledgeReceptionReceipt {
 contract:'aurora.knowledge-reception-receipt/1';receiptId:string;operationId:string;requestDigest:string;workspaceRef:string;
 package:{producer_id:string;package_id:string;package_version:number;manifestDigest:string}|null;
 items:KnowledgeReceptionItemResult[];actor:LocalActor;recordedAt:string;
}
