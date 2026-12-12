import type {WorkspaceInfo} from './contracts.ts';
import type {MaterialRef} from './material-contracts.ts';
export interface WorkspacePreferences {contract:'aurora.workspace-preferences/1';workspace:WorkspaceInfo;revision:number}
export interface WorkspaceRenameInput {workspaceId:string;operationId:string;expectedRevision:number;name:string}
export interface WorkspaceRenameReceipt {contract:'aurora.workspace-rename/1';workspace:WorkspaceInfo;revision:number;operationId:string;expectedRevision:number;changed:boolean}
export interface WorkspaceSettingsCommands {read(workspaceId:string):WorkspacePreferences;rename(input:WorkspaceRenameInput):WorkspaceRenameReceipt}
export const WORKSPACE_SEARCH_TYPES=['all','case','task','case_strategy','goal','knowledge'] as const;
export interface WorkspaceSearchQuery {q:string;type:typeof WORKSPACE_SEARCH_TYPES[number];body:boolean;history:boolean;offset:number;limit:number}
export interface WorkspaceSearchVariant {title:string;code:string;summary:string;version:number|null;current:boolean;reference:MaterialRef|null;path:string;recordedAt:string;snippet:{text:string;unit:'unicode-code-points';scope:'search-preview'}|null}
export interface WorkspaceSearchItem {kind:Exclude<WorkspaceSearchQuery['type'],'all'>;id:string;title:string;code:string;matchedVariants:number;variants:WorkspaceSearchVariant[]}
export interface WorkspaceSearchResult {contract:'aurora.workspace-search/1';workspaceId:string;scope:'local';query:WorkspaceSearchQuery;remote:{state:'not_connected'};matchedObjects:number;matchedVariants:number;items:WorkspaceSearchItem[];nextOffset:number|null}
