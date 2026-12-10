import type {CaseRoot,TaskRoot} from '../shared/root-contracts.ts';
import type {GoalDefinition,CaseGoalView} from '../shared/goal-contracts.ts';
import type {CaseStrategyView} from '../shared/case-strategy-contracts.ts';
import type {DecisionMap,DecisionNode,DecisionEdge,DecisionEdgeKind,DecisionIssue} from '../shared/decision-map-contracts.ts';
import {decisionKey,decisionEdgeKey} from '../shared/decision-map-contracts.ts';
export interface DecisionMapPort {workspaceId:string;cases():CaseRoot[];tasks():TaskRoot[];goals():GoalDefinition[];caseGoal(id:string):CaseGoalView;caseGSA(id:string):CaseStrategyView;accepted(id:string):boolean|null}
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(x);
/** Caller supplies the same authority and one read transaction; this projection never writes or reads content/file payloads. */
export function readDecisionMap(p:DecisionMapPort):DecisionMap {
 const w=p.workspaceId,nodes=new Map<string,DecisionNode>(),edges=new Map<string,DecisionEdge>(),issues:DecisionIssue[]=[],rawTasks=new Map<string,TaskRoot>(),validRefs:{caseId:string;taskId:string}[]=[];let readableLists=0;
 function issue(source:DecisionIssue['source'],error:unknown){const code=error&&typeof error==='object'&&'code'in error?error.code:null,state=code==='NOT_FOUND'?'missing':code==='FORBIDDEN'?'forbidden':'unavailable';if(!issues.some(i=>i.source===source&&i.state===state))issues.push({source,state});}
 function read<T>(source:DecisionIssue['source'],fn:()=>T):T|null{try{return fn();}catch(e){issue(source,e);return null;}}
 function base(kind:DecisionNode['kind'],id:string,title:string,code:string):DecisionNode{return {key:decisionKey(kind,id),kind,objectId:id,workspaceId:w,title,code,caseId:null,parentState:'none',version:null,status:null,owner:null,independent:false,currentDefinition:null,goalKey:null,strategyKey:null,accepted:null};}
 function scoped(x:{workspaceId:string;id:string},source:DecisionIssue['source']='case'){if(x.workspaceId!==w){issue(source,{code:'FORBIDDEN'});return false;}if(!uuid(x.id)){issue(source,null);return false;}return true;}
 const cases=read('case',p.cases),goals=read('goal',p.goals),tasks=read('task',p.tasks);
 for(const list of [cases,goals,tasks])if(list!==null)readableLists++;
 for(const c of cases??[])if(scoped(c)){const n=base('case',c.id,c.name,c.code);n.status=c.status;n.owner=c.owner?.name??null;nodes.set(n.key,n);}
 const latest=new Map((goals??[]).filter(g=>scoped(g,'goal')).map(g=>[g.id,g.version]));
 function goal(g:GoalDefinition,current:boolean|null){if(!scoped(g,'goal')||!Number.isSafeInteger(g.version)||g.version<1){issue('goal',null);return null;}const n=base('goal',g.id,g.name,g.code);n.key=decisionKey('goal',g.id,g.version);n.version=g.version;n.currentDefinition=current;n.independent=true;nodes.set(n.key,n);return n;}
 for(const g of goals??[])goal(g,true);
 function task(t:TaskRoot){if(!scoped(t,'task'))return null;const prior=rawTasks.get(t.id);if(prior&&prior.revision>t.revision)return nodes.get(decisionKey('task',t.id))??null;rawTasks.set(t.id,t);const n=base('task',t.id,t.name,t.code);n.status=t.status;n.owner=t.owner?.name??null;n.independent=t.caseId===null;n.caseId=t.caseId&&nodes.has(decisionKey('case',t.caseId))?t.caseId:null;n.parentState=t.caseId===null?'none':n.caseId?'ready':'unavailable';n.accepted=read('task',()=>p.accepted(t.id));nodes.set(n.key,n);return n;}
 for(const t of tasks??[])task(t);
 const views:CaseStrategyView[]=[];
 for(const c of cases??[]){const cn=nodes.get(decisionKey('case',c.id));if(!cn)continue;
  const g=read('goal',()=>p.caseGoal(c.id));if(g){if(g.item.workspaceId!==w||g.item.id!==c.id){issue('goal',{code:'FORBIDDEN'});}else if(g.current?.goalId){const d=g.definition;if(!d||d.id!==g.current.goalId||d.version!==g.current.version){issue('goal',{code:'NOT_FOUND'});}else {const gn=goal(d,latest.has(d.id)?latest.get(d.id)===d.version:null);if(gn)cn.goalKey=gn.key;}}}
  const view=read('strategy',()=>p.caseGSA(c.id));if(!view)continue;if(view.item.id!==c.id||view.item.workspaceId!==w){issue('strategy',{code:'FORBIDDEN'});continue;}views.push(view);
  for(const s of view.strategies){if(!scoped(s,'strategy')||s.caseId!==c.id){issue('strategy',{code:'FORBIDDEN'});continue;}const n=base('strategy',s.id,s.name,s.code);n.caseId=c.id;n.parentState='ready';n.version=s.version;n.status=s.state;nodes.set(n.key,n);}
  for(const row of view.tasks){if(row.item.caseId!==c.id){issue('task',{code:'FORBIDDEN'});continue;}task(row.item);}
  for(const ref of view.references){if(ref.task.state!=='ready'){issue('reference',{code:ref.task.state==='missing'?'NOT_FOUND':ref.task.state==='forbidden'?'FORBIDDEN':null});continue;}if(ref.reference.taskId!==ref.task.item.id||ref.reference.caseId!==c.id){issue('reference',{code:'FORBIDDEN'});continue;}if(task(ref.task.item))validRefs.push({caseId:c.id,taskId:ref.task.item.id});}
 }
 function edge(kind:DecisionEdgeKind,from:string,to:string){if(!nodes.has(from)||!nodes.has(to))return;const key=decisionEdgeKey(kind,from,to);edges.set(key,{key,kind,from,to});}
 for(const n of nodes.values()){if(n.kind==='case'&&n.goalKey)edge('goal',n.key,n.goalKey);if(n.kind==='strategy'&&n.caseId)edge('strategy',decisionKey('case',n.caseId),n.key);if(n.kind==='task'&&n.caseId)edge('task',decisionKey('case',n.caseId),n.key);}
 for(const v of views){for(const row of v.tasks){const n=nodes.get(decisionKey('task',row.item.id)),actual=rawTasks.get(row.item.id),s=row.strategyId?nodes.get(decisionKey('strategy',row.strategyId)):null;if(!n||!actual||!s)continue;if(actual.revision!==row.item.revision||s.caseId!==actual.caseId){issue('strategy',null);continue;}n.strategyKey=s.key;edge('action',s.key,n.key);}

 }
 for(const r of validRefs){const actual=rawTasks.get(r.taskId);if(actual&&actual.caseId!==r.caseId)edge('reference',decisionKey('case',r.caseId),decisionKey('task',actual.id));}
 return {contract:'aurora.decision-map/1',workspaceId:w,generatedAt:new Date().toISOString(),state:issues.length?(readableLists?'partial':'unavailable'):'ready',nodes:[...nodes.values()],edges:[...edges.values()],issues};
}
