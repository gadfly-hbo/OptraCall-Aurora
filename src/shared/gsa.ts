export interface WorkFields {
 mode?:'self'|'handoff'|'';
 recipient?:string;day?:string;condition?:string;deliverable?:string;acceptance?:string;
 scope?:'private'|'task';materials?:string[];providedBy?:string;
}
export type ActionEdit=WorkFields&{due?:string;dependencies?:string[]};
export const proposalFields=['mode','recipient','day','condition','deliverable','acceptance'] as const;
export const workFields=[...proposalFields,'scope','materials','providedBy'] as const;
export interface PlanNode extends WorkFields {
 nodeId:string;kind:'goal'|'strategy'|'action';parent:string|null;title:string;
 dependencies:string[];assignee:string;due:string;brief:string;
}
export interface Content {intent:string;constraints:string[];questions:string[];nodes?:PlanNode[];single?:{title:string;due:string;day?:string};cases?:string[]}
export type DraftTarget={caseId:string;version:number}|null;
export type RewriteField='title'|'brief'|'assignee'|'parent'|'due'|typeof proposalFields[number];
export type Rewrite={nodeId:string;field:RewriteField;value:string;before:string};
export type Decision={turn:string;options:Rewrite[]};
export type VersionRow={key:string;at:string;base:number|null;source:string};
export type Versions={items:VersionRow[];content?:Content;previous?:Content};
export type RevisionChange={type:'resolve';turn:string;index:number|null}|{type:'restore';key:string};

// The comparison is field-local. Callers decide how to present a conflict.
export function mergeField<T>(base:T,current:T,suggested:T,manual:boolean){
 if(current===suggested)return 'same';
 return manual||base!==current?'choose':'apply';
}

export interface SingleReceipt {
 contract:'aurora.single/1';draftId:string;revision:number;taskId:string;day:string;due:string;origin:string;
}
export interface Planning {
 singleReceipt?:SingleReceipt;localDay?:string;
 decision?:Decision;savedCopy?:boolean;
 draftId:string;content:Content;restricted:boolean;generated:boolean;linkedGoal?:{name:string;criterion:string;version:number};
}
export function complete(content:Content){
 const nodes=content.nodes??[],parents=new Set(nodes.map(n=>n.parent));
 return !content.cases?.length&&!content.single&&nodes.filter(n=>n.kind==='goal').length===1&&
  nodes.every(n=>n.kind==='action'||parents.has(n.nodeId));
}

export type ReviewChange=
 | {type:'edit';nodeId:string;title:string;brief:string;parent:string|null;assignee?:string;work?:ActionEdit}
 | {type:'add';parent:string;title:string;brief:string;assignee?:string;work?:ActionEdit}
 | {type:'strategy';title:string;first:string}
 | {type:'remove';nodeId:string}
 | {type:'transfer';nodeId:string;children:string[];to:string};

// Order affects the reading labels only. Children may precede their parent.
export function reviewTree(nodes:PlanNode[]){
 const goal=nodes.find(n=>n.kind==='goal')!;
 const groups=nodes.filter(n=>n.kind==='strategy').map(strategy=>({strategy,actions:[] as PlanNode[]}));
 const parents=new Map(groups.map(g=>[g.strategy.nodeId,g.actions]));
 const labels=new Map([[goal.nodeId,'G']]);
 let index=0;
 groups.forEach((g,j)=>labels.set(g.strategy.nodeId,'S'+(j+1)));
 for(const n of nodes)if(n.kind==='action'){
  parents.get(n.parent!)!.push(n);
  labels.set(n.nodeId,'A'+(++index));
 }
 return {goal,groups,labels};
}

/** Only explicitly selected instructions can become a Task brief. */
export function briefForAction(n:PlanNode){
 const extra=[n.deliverable?.trim()&&'交付要求：'+n.deliverable.trim(),
  n.acceptance?.trim()&&'验收方法：'+n.acceptance.trim()].filter(Boolean).join('\n');
 return {body:[n.brief.trim(),extra].filter(Boolean).join('\n\n'),providedBy:n.providedBy?.trim()??'',draftOnly:n.scope!=='task'};
}

export type Picks=Record<string,string>;
export interface PreviewTask {
 id:string;name:string;caseId:string|null;revision:number;status:import('./root-contracts.ts').TaskRoot['status'];
 summary:string;purpose:string;reason:string;sent:boolean;referenced:boolean;
}
export interface Impact {
 key:string;draftId:string;revision:number;target:{id:string;name:string;revision:number}|null;
 goal:{id:string|null;name:string;version:number|null;criterion:string};
 alternatives?:{id:string;name:string;version:number;criterion:string}[];
 goalNode?:string;needsDate?:boolean;
 strategies:{nodeId:string;title:string;pick:string;candidates:{id:string;name:string;version:number;revision:number;body:string}[]}[];
 actions:{nodeId:string;pick:string;effect:'new'|'reuse'|'reference'|'pending';candidates:PreviewTask[]}[];
 counts:Record<'new'|'reuse'|'reference'|'scheduled'|'unscheduled'|'pending',number>;
 picks:Picks;
}

export interface Submission {
 state:'committed';operationId:string;caseId:string;draftId:string;version:number;newCase:boolean;
 bindings:{nodeId:string;kind:PlanNode['kind'];id:string;version:number;effect:'new'|'reuse'|'reference'}[];
 intents:{nodeId:string;taskId:string;action:'self'|'prepare';day:string}[];
}
export type SubmissionStatus=Submission|{state:'pending'|'absent'};

export interface FormalNode {
 kind:PlanNode['kind'];nodeId:string;id:string;title:string;version:number;basis:string;
 effect:'new'|'reuse'|'reference';mode:string;recipient:string;assignee:string;
 due:string;day:string;condition:string;parent:string|null;dependencies:string[];
 current:{title:string;version:number;due:string;status:string}|null;
}
export interface FormalPlan {
 id:string;version:number;at:string;caseName:string;nodes:FormalNode[];
 constraints:string[];questions:string[];
 discussion?:{question:string;answer:string}[];
 sources:{title:string;link:string}[];
}
export interface CasePlans {restricted:boolean;items:FormalPlan[]}

export interface DutyChange {
 key:string;operationId:string;kind:'assign'|'prepare';mode:'self'|'handoff';recipient:string;
}
export interface Duty {
 key:string;mode:string;recipient:string;canChange:boolean;canPrepare:boolean;
 prepared:boolean;version:number;last:string;
}
