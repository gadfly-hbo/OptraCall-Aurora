import type {MaterialSelection,MaterialReference} from './material-contracts.ts';
import type {LocalActor} from './root-contracts.ts';
import type {StoredContent} from './content-contracts.ts';
import type {KnowledgeSourceRef,KnowledgeSourceSnapshot,KnowledgeSources} from './knowledge-source-contracts.ts';
import type {KnowledgeManagementCommands,KnowledgeManagementState} from './knowledge-management-contracts.ts';

export const KNOWLEDGE_CATEGORIES=['未分类','业务背景','指标口径','业务规则','战略方案','历史经验','数据说明','方法知识'] as const;
export const KNOWLEDGE_EDITOR_CHARACTERS=200000;
export const KNOWLEDGE_BODY_BYTES=25*1024*1024;
export type KnowledgeCategory=typeof KNOWLEDGE_CATEGORIES[number];
export interface KnowledgeSemantics {concepts:string;aliases:string;entities:string;mappings:string;relations:string;note:string;rawJson:string|null}
export interface Outcome {kind:'self'|'delivery';taskId:string;record:string;version:number}
export interface KnowledgeFields {
 outcomes?:Outcome[];
 name:string;body:string;category:KnowledgeCategory;summary:string;owner:string|null;tags:string[];scope:string;conditions:string;
 validFrom:string|null;validUntil:string|null;source:string;externalConfirmation:{by:string|null;at:string|null};semantics:KnowledgeSemantics;
}
export interface KnowledgeDraftSnapshot extends KnowledgeFields {originals:string[];materials?:MaterialSelection[];sources?:KnowledgeSourceRef[]}
export interface KnowledgeSnapshot extends KnowledgeFields {originals:StoredContent[];materials?:MaterialReference[];sources?:KnowledgeSourceSnapshot[]}
export interface KnowledgeAsset {id:string;workspaceId:string;revision:number;currentVersion:number;createdAt:string;updatedAt:string}
export interface KnowledgeVersion {id:string;workspaceId:string;version:number;baseVersion:number;snapshot:KnowledgeSnapshot;fingerprint:string;snapshotHash:string;reason:string;actor:LocalActor;recordedAt:string;operationId:string}
export interface KnowledgeWriteInput {workspaceId:string;operationId:string;id:string;expectedRevision:number;expectedVersion:number;baseVersion:number;snapshot:KnowledgeDraftSnapshot;reason:string}
export interface KnowledgeReceipt {contract:'aurora.knowledge-receipt/1';workspaceId:string;operationId:string;id:string;action:'confirm';expectedRevision:number;expectedVersion:number;baseVersion:number;changed:boolean;item:KnowledgeAsset;version:KnowledgeVersion}
export const PROVISION_FILTERS=['local','provided','partial','pending','queued','unknown','blocked','failed'] as const;
export interface KnowledgeQuery {extended?:true;provision?:typeof PROVISION_FILTERS[number]|undefined;q:string;category:string;tag:string;owner:string;body:boolean;offset:number;limit:number;archive:'active'|'archived'|'all';sort:'recent'|'name'}
export interface KnowledgeListItem extends KnowledgeAsset {fingerprint:string;name:string;category:KnowledgeCategory;summary:string;owner:string|null;tags:string[];management:KnowledgeManagementState}
export interface KnowledgeDirectory {contract:'aurora.knowledge-directory/1';workspaceId:string;query:KnowledgeQuery;totalReadable:number;matched:number;items:KnowledgeListItem[];nextOffset:number|null}
export interface KnowledgeSearchHit {id:string;version:number;name:string;category:KnowledgeCategory;summary:string;owner:string|null;tags:string[];fingerprint:string;management:KnowledgeManagementState;snippet:{text:string;start:number;end:number;unit:'unicode-code-points'}|null}
export interface KnowledgeSearch {contract:'aurora.knowledge-search/1';workspaceId:string;query:KnowledgeQuery;totalReadable:number;matchedAssets:number;matchedVersions:number;items:KnowledgeSearchHit[];nextOffset:number|null}
export interface KnowledgeDetail {contract:'aurora.knowledge-version/1';item:KnowledgeAsset;version:KnowledgeVersion}
export type KnowledgeVersionSummary=Omit<KnowledgeVersion,'snapshot'> & {name:string;category:string};
export interface KnowledgeHistory {contract:'aurora.knowledge-history/1';item:KnowledgeAsset;versions:KnowledgeVersionSummary[];next:number|null}
export interface KnowledgeNameCheck {contract:'aurora.knowledge-name-check/1';workspaceId:string;name:string;excludeId:string;matched:number}
export interface KnowledgeCommands {
 readonly management:KnowledgeManagementCommands;
 readonly sources:KnowledgeSources;
 nameMatches(workspaceId:string,name:string,excludeId:string):KnowledgeNameCheck;
 confirm(input:KnowledgeWriteInput,signal?:AbortSignal,beforePublish?:(fingerprint:string)=>void):Promise<KnowledgeReceipt>;
 get(workspaceId:string,id:string):KnowledgeAsset;
 version(workspaceId:string,id:string,version:number):KnowledgeDetail;
 directory(workspaceId:string,query?:Partial<KnowledgeQuery>):KnowledgeDirectory;
 search(workspaceId:string,query?:Partial<KnowledgeQuery>):KnowledgeSearch;
 history(workspaceId:string,id:string,before?:number):KnowledgeHistory;
 original(workspaceId:string,id:string,version:number,contentId:string,signal?:AbortSignal):Promise<{content:StoredContent;bytes:Uint8Array}>;
}
export function emptyKnowledgeSnapshot():Omit<KnowledgeDraftSnapshot,'materials'>{return {name:'',body:'',category:'未分类',summary:'',owner:null,tags:[],scope:'',conditions:'',validFrom:null,validUntil:null,source:'',externalConfirmation:{by:null,at:null},semantics:{concepts:'',aliases:'',entities:'',mappings:'',relations:'',note:'',rawJson:null},originals:[]};}
export function knowledgeDraft(snapshot:KnowledgeSnapshot):KnowledgeDraftSnapshot{const {sources,materials,...fields}=snapshot;return {...fields,originals:snapshot.originals.map(c=>c.id),...(materials?.length?{materials:materials.map(m=>({reference:m.reference,range:m.range}))}:{}),...(sources?.length?{sources:sources.map(s=>s.reference)}:{})};}
