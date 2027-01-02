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
const planHints={
 expectedRevision:'原样填写当前草稿数据的 revision，不加一，不用历史版号。',
 nodeId:'只能使用当前稿可用节点的稳定标识。',
 nodeIdEmpty:'当前稿没有结构，不能按节点修改。首稿可用 outline。',
 constraints:'逐条保留旧约束再追加，未改时省略。',
 sources:'只列本轮已按键实读的资料，可按授权重新读取。无则填 []。',
 patchJSON:'请提供一个完整 JSON 字符串，不能有重复键或尾随内容。',
 sourcesJSON:'请提供完整的 JSON 字符串数组，无则填 []。',
 patchShape:'核对 patch 对象、操作和日期、办理字段，不得改写受保护内容。',
 dates:'日期与对应 Offset 二选一，偏移量是非负整数。',
 existingSingle:'已有单任务，按 single 给出完整任务，保留未改字段，不可用节点或 outline 覆盖。',
 pendingCase:'归属待选择，不能代替本人选择或按不存在的节点改稿。',
 existingTree:'已有结构，用 add 或 edit，不要用 outline 覆盖。',
 outlineShape:'核对 outline 的 goal、strategies，每项策略有 title 和非空 actions。',
 actionFields:'每个首稿行动须含 title、assignee、brief 字符串，due 无截止可空。',
 dependency:'核对依赖。首稿 after 只指本稿行动 key，已有稿 dependencies 用行动 nodeId，不得自指或成环。',
 batch:'核对 edit 数组。不同节点最多 20 个，不混新增、查重或待本人裁决的改写。',
 linkedGoal:'若目标已绑定则只读，只调整允许的下级节点。',
 addShape:'add 一次新增一个对象，含 kind、title、parent。行动的 parent 用现有策略 nodeId。',
 matches:'核对 matches 每项仅含 action、key、reason，指向本稿行动和本轮实读的任务摘要。'
};
export class InvalidPlanField extends Error {
 readonly hint:string;
 constructor(field:keyof typeof planHints,position?:number,open?:{depth:number;array:boolean}){
  super(field);
  this.hint=(position===undefined?'':'位置 '+position+'。')+
   (open?'第 '+open.depth+' 层'+(open.array?'数组':'对象')+'未闭合，请核对嵌套顺序。':'')+planHints[field];
 }
}
export interface ManagementTool {
 name:'aurora_workspace_disposition'|'aurora_workspace_read'|'aurora_workspace_note'|'aurora_workspace_find'|'aurora_compare_result'|'aurora_record_finding'|'aurora_flag_impact'|'aurora_keep_evidence'|'aurora_derive_method'|'aurora_qualify_method'|'aurora_case_insight'|'aurora_recommend_action'|'aurora_plan_task'|'aurora_propose_gsa_patch'|'aurora_search_sources'|'aurora_cite_source'|'aurora_report_conflict'|'aurora_withdraw_draft'|'aurora_prepare_draft'|'aurora_update_attribute';
 description:string;
 fields:Record<string,string>;
 allowed?:Record<string,string[]>;
 preferStrictParameters?:true;
 run(input:Record<string,string>,signal?:AbortSignal):Promise<string>;
}
