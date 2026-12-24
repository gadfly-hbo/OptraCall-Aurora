import {decisionKey,type DecisionMap,type DecisionNode} from '../shared/decision-map-contracts.ts';

export const columns=['goal','case','strategy','task'] as const;
export const names={goal:'目标',case:'Case',strategy:'策略',task:'任务'};
export function project(data:DecisionMap,id:string,query:string){
 const home=decisionKey('case',id),scope=new Set([home]);
 for(const e of data.edges)if(e.from===home)scope.add(e.to);
 const q=query.trim().toLowerCase();
 const nodes=data.nodes.filter(n=>(!id||scope.has(n.key))&&(!q||[n.title,n.code,n.owner].join(' ').toLowerCase().includes(q)));
 const visible=new Set(nodes.map(n=>n.key));
 const edges=data.edges.filter(e=>visible.has(e.from)&&visible.has(e.to));
 return {nodes,edges};
}
export type Projection=ReturnType<typeof project>;
export function geometry({nodes,edges}:Projection){
 const positions=new Map<string,{x:number;y:number}>(),children=new Map<string,DecisionNode[]>();
 for(const n of nodes){
  const parent=n.kind==='case'?n.goalKey:n.strategyKey??(n.caseId?decisionKey('case',n.caseId):null);
  if(parent){const group=children.get(parent)??[];group.push(n);children.set(parent,group)}
 }
 let y=10;
 function place(n:DecisionNode){
  const x=columns.indexOf(n.kind)*322+22,top=y;
  for(const child of children.get(n.key)??[])place(child);
  y=Math.max(y,top+({goal:144,case:104,strategy:94,task:41})[n.kind]);
  positions.set(n.key,{x,y:(top+y)/2});
 }
 for(const kind of columns)for(const n of nodes)if(n.kind===kind&&!positions.has(n.key))place(n);
 const assigned=new Set(edges.filter(e=>e.kind==='action').map(e=>e.to));
 const lines=edges.flatMap(e=>{
  const a=positions.get(e.kind==='goal'?e.to:e.from)!,b=positions.get(e.kind==='goal'?e.from:e.to)!;
  if(e.kind==='task'&&b.x-a.x>330&&assigned.has(e.to))return [];
  const x=a.x+232;
  return [{...e,d:'M'+x+' '+a.y+' C'+(x+64)+' '+a.y+' '+(b.x-64)+' '+b.y+' '+b.x+' '+b.y}];
 });
 return {positions,lines,height:y+10,width:1288};
}
