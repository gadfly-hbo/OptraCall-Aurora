import type {DecisionMap,DecisionNodeKind} from '../shared/decision-map-contracts.ts';
export interface DecisionFilter {query:string;scope:string;kinds:DecisionNodeKind[];independent:boolean}
export function visibleDecisionMap(map:DecisionMap,f:DecisionFilter){
 let allowed=new Set(map.nodes.map(n=>n.key));
 if(f.scope!=='all'){allowed=new Set([f.scope]);for(const e of map.edges)if(e.from===f.scope)allowed.add(e.to);}
 const query=f.query.trim().toLocaleLowerCase();
 if(query){const matches=new Set(map.nodes.filter(n=>allowed.has(n.key)&&`${n.title} ${n.code} ${n.objectId}`.toLocaleLowerCase().includes(query)).map(n=>n.key));const neighborhood=new Set(matches);for(const e of map.edges)if(matches.has(e.from)||matches.has(e.to)){neighborhood.add(e.from);neighborhood.add(e.to);}allowed=new Set([...allowed].filter(k=>neighborhood.has(k)));}
 const nodes=map.nodes.filter(n=>allowed.has(n.key)&&f.kinds.includes(n.kind)&&(f.independent||n.kind!=='task'||!n.independent));const keys=new Set(nodes.map(n=>n.key));
 return {nodes,edges:map.edges.filter(e=>keys.has(e.from)&&keys.has(e.to))};
}
export type Point={x:number;y:number};
/** Adapted from frozen04's bounded, static categorical layout. Coordinates are view state only. */
export function decisionLayout(map:Pick<DecisionMap,'nodes'|'edges'>):Map<string,Point>{
 const out=new Map<string,Point>(),ordered=[...map.nodes].sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true})||a.key.localeCompare(b.key)),cases=ordered.filter(n=>n.kind==='case');
 cases.forEach((n,i)=>{const angle=-Math.PI/2+i*Math.PI*2/Math.max(cases.length,1);out.set(n.key,{x:520+Math.cos(angle)*(cases.length>1?225:0),y:355+Math.sin(angle)*(cases.length>1?200:0)});});
 for(const c of cases){const center=out.get(c.key)!,ss=ordered.filter(n=>n.kind==='strategy'&&n.caseId===c.objectId),ts=ordered.filter(n=>n.kind==='task'&&n.caseId===c.objectId);ss.forEach((n,i)=>{const angle=-2.1+i*2*Math.PI/Math.max(ss.length,1);out.set(n.key,{x:center.x+Math.cos(angle)*105,y:center.y+Math.sin(angle)*95});});ts.forEach((n,i)=>{const angle=.3+i*2*Math.PI/Math.max(ts.length,1);out.set(n.key,{x:center.x+Math.cos(angle)*175,y:center.y+Math.sin(angle)*150});});}
 ordered.filter(n=>n.kind==='goal').forEach((n,i)=>{const edge=map.edges.find(e=>e.kind==='goal'&&e.to===n.key),c=edge&&out.get(edge.from);out.set(n.key,c?{x:c.x-115,y:c.y-125}:{x:160+i%6*135,y:80+Math.floor(i/6)*70});});
 ordered.filter(n=>!out.has(n.key)).forEach((n,i)=>out.set(n.key,{x:130+i%7*125,y:610+Math.floor(i/7)*68}));
 // Frozen04's bounded label spacing; this settles once, with no animated physics.
 const anchors=new Map([...out].map(([id,p])=>[id,{...p}]));
 if(ordered.length<=400)for(let pass=0;pass<60;pass++){
  for(let i=0;i<ordered.length;i++)for(let j=i+1;j<ordered.length;j++){const a=out.get(ordered[i]!.key)!,b=out.get(ordered[j]!.key)!,dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)<185&&Math.abs(dy)<85){const d=Math.hypot(dx,dy)||1,nx=dx/d||(i%2?1:-1),ny=dy/d||.3,force=(1-Math.max(Math.abs(dx)/185,Math.abs(dy)/85))*24,wa=ordered[i]!.kind==='case'?.3:1,wb=ordered[j]!.kind==='case'?.3:1;a.x-=nx*force*wa;a.y-=ny*force*wa;b.x+=nx*force*wb;b.y+=ny*force*wb;}}
  for(const n of ordered){const p=out.get(n.key)!,a=anchors.get(n.key)!;p.x+=(a.x-p.x)*.004;p.y+=(a.y-p.y)*.004;if(ordered.length<=30){p.x=Math.max(85,Math.min(940,p.x));p.y=Math.max(65,Math.min(610,p.y));}}
 }
 return out;
}
