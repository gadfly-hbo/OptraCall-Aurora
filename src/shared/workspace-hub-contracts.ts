import type {WorkspaceInfo} from './contracts.ts';
import type {MaterialRef} from './material-contracts.ts';
import type {CaseRoot,TaskRoot,LocalActor} from './root-contracts.ts';
export interface WorkspacePreferences {contract:'aurora.workspace-preferences/1';workspace:WorkspaceInfo;revision:number}
export interface WorkspaceRenameInput {workspaceId:string;operationId:string;expectedRevision:number;name:string}
export interface WorkspaceRenameReceipt {contract:'aurora.workspace-rename/1';workspace:WorkspaceInfo;revision:number;operationId:string;expectedRevision:number;changed:boolean}
export interface WorkspaceSettingsCommands {read(workspaceId:string):WorkspacePreferences;rename(input:WorkspaceRenameInput):WorkspaceRenameReceipt}
export const WORKSPACE_SEARCH_TYPES=['all','case','task','case_strategy','goal','knowledge'] as const;
export interface WorkspaceSearchQuery {q:string;type:typeof WORKSPACE_SEARCH_TYPES[number];body:boolean;history:boolean;offset:number;limit:number}
export interface WorkspaceSearchVariant {title:string;code:string;summary:string;version:number|null;current:boolean;reference:MaterialRef|null;path:string;recordedAt:string;snippet:{text:string;unit:'unicode-code-points';scope:'search-preview'}|null}
export interface WorkspaceSearchItem {kind:Exclude<WorkspaceSearchQuery['type'],'all'>;id:string;title:string;code:string;matchedVariants:number;variants:WorkspaceSearchVariant[]}
export interface WorkspaceSearchResult {contract:'aurora.workspace-search/1';workspaceId:string;scope:'local';query:WorkspaceSearchQuery;remote:{state:'not_connected'};counts:Record<WorkspaceSearchQuery['type'],number>;matchedObjects:number;matchedVariants:number;items:WorkspaceSearchItem[];nextOffset:number|null}
export type AttentionType='review'|'clarification'|'blocked'|'knowledge'|'sync'|'remote';
export interface AttentionItem {id:string;type:AttentionType;title:string;reason:string;nextStep:string;path:string;objectKind:'task'|'case'|'knowledge'|'goal';objectId:string;objectName:string;taskId:string|null;caseId:string|null;mine:boolean;urgent:boolean;recordedAt:string;factAt:string|null;actor:LocalActor;source:{kind:string;id:string;version?:number;deliveryId?:string;reference?:MaterialRef;currentVersion?:number|null}}
export interface WorkspaceActivity {id:string;action:string;objectKind:'task'|'case'|'project'|'knowledge'|'goal';objectId:string;title:string;path:string;actor:LocalActor;recordedAt:string;source:'local_business_record'}
export interface WorkspaceHub {contract:'aurora.workspace-hub/1';workspaceId:string;actor:LocalActor;readAt:string;cases:CaseRoot[];tasks:TaskRoot[];caseLinks:{caseId:string;taskIds:string[];complete:boolean}[];attention:AttentionItem[];attentionComplete:boolean;activity:WorkspaceActivity[];incomplete:{scope:string;objectId:string|null}[];remote:{state:'not_connected';lastRefresh:null};metrics:{unfinishedCases:number;toSendTasks:number;externalTasks:number;needsMine:number|null;unitNeeds:'reminders';personalPreferences:'not_applied'}}
