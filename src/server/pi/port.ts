/** Aurora's management subset of Interface v3. Only the Host can mint a reference. */
export const AGENT_SESSION_INTERFACE_VERSION=3 as const;
declare const authority:unique symbol;
export type SessionRef<Owner>={readonly [authority]:Owner};
export type Progress={type:'tool';name:string}|{type:'text';text:string}|{type:'preparing'|'closing'};
export interface SessionEvent {requestId:string;progress:Progress}
export interface TurnResult {text:string;usage?:{input:number;output:number;cacheRead:number;cacheWrite:number}}
export interface ModelSnapshot {readonly provider:string;readonly model:string;readonly revision:number}
export interface SessionLease {
 readonly configuration:ModelSnapshot;
 isCurrent():boolean;
 turn(text:string):Promise<TurnResult>;
}
export interface AgentSessionPort<Owner>{
 start(ref:SessionRef<Owner>,requestId:string,text:string):Promise<TurnResult>;
 withSession<T>(ref:SessionRef<Owner>,requestId:string,action:(lease:SessionLease)=>Promise<T>):Promise<T>;
 busy(ref:SessionRef<Owner>):boolean;
 subscribe(ref:SessionRef<Owner>,listener:(event:SessionEvent)=>void):()=>void;
 stop(ref:SessionRef<Owner>,requestId:string):Promise<boolean>;
}

export class InvalidDraftReference extends Error {}
export class InvalidPlanField extends Error {
 constructor(field:'expectedRevision'|'nodeId'|'constraints'|'sources'){super(field);}
}
export interface ManagementTool {
 name:'aurora_workspace_disposition'|'aurora_workspace_read'|'aurora_workspace_note'|'aurora_workspace_find'|'aurora_compare_result'|'aurora_record_finding'|'aurora_flag_impact'|'aurora_keep_evidence'|'aurora_derive_method'|'aurora_qualify_method'|'aurora_case_insight'|'aurora_recommend_action'|'aurora_plan_task'|'aurora_propose_gsa_patch'|'aurora_search_sources'|'aurora_cite_source'|'aurora_report_conflict'|'aurora_withdraw_draft'|'aurora_prepare_draft'|'aurora_update_attribute';
 description:string;
 fields:Record<string,string>;
 allowed?:Record<string,string[]>;
 preferStrictParameters?:true;
 run(input:Record<string,string>,signal?:AbortSignal):Promise<string>;
}
