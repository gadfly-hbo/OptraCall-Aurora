export interface PlanNode {
 nodeId:string;kind:'goal'|'strategy'|'action';parent:string|null;title:string;
 dependencies:string[];assignee:string;due:string;brief:string;
}
export interface Content {intent:string;constraints:string[];questions:string[];nodes?:PlanNode[];single?:{title:string;due:string};cases?:string[]}
export type DraftTarget={caseId:string;version:number}|null;
export interface Planning {
 draftId:string;content:Content;restricted:boolean;generated:boolean;
}
export function complete(content:Content){
 const nodes=content.nodes??[],parents=new Set(nodes.map(n=>n.parent));
 return !content.cases?.length&&!content.single&&nodes.filter(n=>n.kind==='goal').length===1&&
  nodes.every(n=>n.kind==='action'||parents.has(n.nodeId));
}
