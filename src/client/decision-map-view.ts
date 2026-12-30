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
export const decisionTitle=(title:string)=>{const chars=[...title];return chars.length>14?chars.slice(0,13).join('')+'…':title;};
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
  for(let i=0;i<ordered.length;i++)for(let j=i+1;j<ordered.length;j++){const a=out.get(ordered[i]!.key)!,b=out.get(ordered[j]!.key)!,dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)<185&&Math.abs(dy)<85){const d=Math.hypot(dx,dy)||1,nx=dx/d||(i%2?1:-1),ny=dy/d||.3,force=(1-Math.max(Math.abs(dx)/185,Math.abs(dy)/85))*24,wa=ordered[i]!.kind==='case'?0.3:1,wb=ordered[j]!.kind==='case'?0.3:1;a.x-=nx*force*wa;a.y-=ny*force*wa;b.x+=nx*force*wb;b.y+=ny*force*wb;}}
  for(const n of ordered){const p=out.get(n.key)!,a=anchors.get(n.key)!;p.x+=(a.x-p.x)*.004;p.y+=(a.y-p.y)*.004;if(ordered.length<=30){p.x=Math.max(85,Math.min(940,p.x));p.y=Math.max(65,Math.min(610,p.y));}}
 }
 // A finite spring threshold does not guarantee final text separation. Place the
 // actual displayed title/code bounds deterministically after that soft layout.
 type Rect={left:number;right:number;top:number;bottom:number};const occupied:Rect[][]=[];
 function boxes(n:typeof ordered[number],p:Point):Rect[]{const r={case:24,goal:17,strategy:14,task:10}[n.kind],width=[...decisionTitle(n.title)].length*(n.kind==='case'?16:14)+8,codeWidth=(n.code+(n.version?` · v${n.version}`:'')).length*10+8;return [{left:p.x-r-6,right:p.x+r+6,top:p.y-r-6,bottom:p.y+r+6},{left:p.x-width/2,right:p.x+width/2,top:p.y+r+9,bottom:p.y+r+33},{left:p.x-codeWidth/2,right:p.x+codeWidth/2,top:p.y+r+34,bottom:p.y+r+50}];}
 const overlaps=(a:Rect,b:Rect)=>a.left<b.right+4&&a.right>b.left-4&&a.top<b.bottom+4&&a.bottom>b.top-4;
 for(const [index,n] of ordered.entries()){const origin=out.get(n.key)!;const free=(p:Point)=>!occupied.some(other=>boxes(n,p).some(a=>other.some(b=>overlaps(a,b))));let candidate={...origin},found=free(candidate);
  if(!found&&ordered.length<=150)for(let ring=1;ring<=24&&!found;ring++){const d=ring*32;for(const [dx,dy] of [[0,-d],[0,d],[-d,0],[d,0],[-d,-d],[d,-d],[-d,d],[d,d]]){const p={x:origin.x+dx!,y:origin.y+dy!};if(p.x<125||p.x>915||p.y<45||p.y>610)continue;if(free(p)){candidate=p;found=true;break;}}}
  // Dense graphs extend the same readable world; Fit/pan and the equivalent list
  // keep all nodes reachable rather than squeezing labels into the viewport.
  if(!found)for(let cell=0;cell<=index+ordered.length*2;cell++){const p={x:140+cell%4*260,y:90+Math.floor(cell/4)*140};if(free(p)){candidate=p;found=true;break;}}
  if(!found){const bottom=occupied.reduce((m,group)=>group.reduce((n,r)=>Math.max(n,r.bottom),m),0);candidate={x:520,y:bottom+90};}
  out.set(n.key,candidate);occupied.push(boxes(n,candidate));
 }
 return out;
}
