export interface PlanNode {
 nodeId:string;kind:'goal'|'strategy'|'action';parent:string|null;title:string;
 dependencies:string[];assignee:string;due:string;brief:string;
}
export interface Content {intent:string;constraints:string[];questions:string[];nodes?:PlanNode[];single?:{title:string;due:string};cases?:string[]}
export type DraftTarget={caseId:string;version:number}|null;
export interface Planning {
 draftId:string;content:Content;restricted:boolean;generated:boolean;linkedGoal?:{name:string;criterion:string;version:number};
}
export function complete(content:Content){
 const nodes=content.nodes??[],parents=new Set(nodes.map(n=>n.parent));
 return !content.cases?.length&&!content.single&&nodes.filter(n=>n.kind==='goal').length===1&&
  nodes.every(n=>n.kind==='action'||parents.has(n.nodeId));
}

export type ReviewChange=
 | {type:'edit';nodeId:string;title:string;brief:string;parent:string|null}
 | {type:'add';parent:string;title:string;brief:string}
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
