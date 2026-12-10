export type DecisionNodeKind='case'|'goal'|'strategy'|'task';
export type DecisionEdgeKind='goal'|'strategy'|'task'|'action'|'reference';
export interface DecisionNode {
 key:string;kind:DecisionNodeKind;objectId:string;workspaceId:string;title:string;code:string;
 caseId:string|null;parentState:'none'|'ready'|'unavailable';version:number|null;status:string|null;owner:string|null;
 independent:boolean;currentDefinition:boolean|null;goalKey:string|null;strategyKey:string|null;accepted:boolean|null;
}
export interface DecisionEdge {key:string;kind:DecisionEdgeKind;from:string;to:string}
export interface DecisionIssue {source:'case'|'goal'|'strategy'|'task'|'reference';state:'missing'|'forbidden'|'unavailable'}
export interface DecisionMap {contract:'aurora.decision-map/1';workspaceId:string;generatedAt:string;state:'ready'|'partial'|'unavailable';nodes:DecisionNode[];edges:DecisionEdge[];issues:DecisionIssue[]}
export const decisionKey=(kind:DecisionNodeKind,id:string,version?:number|null)=>`${kind}:${id}${kind==='goal'?`:v${version}`:''}`;
export const decisionEdgeKey=(kind:DecisionEdgeKind,from:string,to:string)=>`${kind}:${from}|${to}`;
export function decisionDestination(n:DecisionNode):string|null {
 if(n.kind==='case')return `/cases/${n.objectId}`;
 if(n.kind==='task')return `/tasks/${n.objectId}`;
 if(n.kind==='goal'&&n.version!==null)return `/goals?goal=${n.objectId}&version=${n.version}`;
 if(n.kind==='strategy'&&n.caseId&&n.version!==null)return `/cases/${n.caseId}?strategyId=${n.objectId}&strategyVersion=${n.version}`;
 return null;
}
export const decisionKinds:Record<DecisionNodeKind,{label:string;mark:string}>={case:{label:'Case',mark:'C'},goal:{label:'目标 G',mark:'G'},strategy:{label:'策略 S',mark:'S'},task:{label:'行动 Task',mark:'A'}};
export const decisionRelations:Record<DecisionEdgeKind,string>={goal:'Case 主目标准确关联',strategy:'Case 内策略',task:'Task 唯一主 Case',action:'策略下行动（组织关系）',reference:'只读参考 · 不改变主归属'};
