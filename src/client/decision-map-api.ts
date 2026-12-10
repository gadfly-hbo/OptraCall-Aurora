import type {DecisionMap,DecisionNode} from '../shared/decision-map-contracts.ts';
import {decisionKey,decisionEdgeKey} from '../shared/decision-map-contracts.ts';
import {ManagementClientError} from './management-api.ts';
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(x);
const string=(x:unknown,max:number):x is string=>typeof x==='string'&&x.length<=max;
const integer=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>0;
export function decisionMap(value:unknown,workspaceId:string):value is DecisionMap {
 if(!value||typeof value!=='object')return false;const v=value as DecisionMap;
 if(v.contract!=='aurora.decision-map/1'||v.workspaceId!==workspaceId||!uuid(workspaceId)||typeof v.generatedAt!=='string'||!Number.isFinite(Date.parse(v.generatedAt))||!['ready','partial','unavailable'].includes(v.state)||!Array.isArray(v.nodes)||!Array.isArray(v.edges)||!Array.isArray(v.issues))return false;
 const nodes=new Map<string,DecisionNode>();
 for(const n of v.nodes){if(!n||!['case','goal','strategy','task'].includes(n.kind)||!uuid(n.objectId)||n.workspaceId!==workspaceId||!string(n.title,200)||!string(n.code,100)||!string(n.key,200)||nodes.has(n.key)||n.key!==decisionKey(n.kind,n.objectId,n.version)||!['none','ready','unavailable'].includes(n.parentState)||n.caseId!==null&&!uuid(n.caseId)||n.owner!==null&&!string(n.owner,200)||typeof n.independent!=='boolean'||![true,false,null].includes(n.currentDefinition)||![true,false,null].includes(n.accepted)||n.goalKey!==null&&!string(n.goalKey,200)||n.strategyKey!==null&&!string(n.strategyKey,200))return false;
  if(n.kind==='goal'){if(!integer(n.version)||n.status!==null||n.parentState!=='none'||n.caseId!==null||!n.independent)return false;}
  else if(n.kind==='strategy'){if(!integer(n.version)||!n.caseId||n.parentState!=='ready'||!['active','inactive'].includes(n.status??'')||n.independent)return false;}
  else if(n.kind==='case'){if(n.version!==null||n.caseId!==null||n.parentState!=='none'||n.independent||!['active','observing','closed'].includes(n.status??''))return false;}
  else if(n.version!==null||!['draft','ready','queued','running','review','changes','done','terminated'].includes(n.status??'')||n.independent!==(n.parentState==='none')||(n.parentState==='ready')!==(n.caseId!==null))return false;
  if(n.kind!=='goal'&&n.currentDefinition!==null||n.kind!=='task'&&n.accepted!==null||n.kind!=='case'&&n.goalKey!==null||n.kind!=='task'&&n.strategyKey!==null)return false;
  nodes.set(n.key,n);
 }
 const keys=new Set<string>();
 for(const e of v.edges){if(!e||!['goal','strategy','task','action','reference'].includes(e.kind)||e.key!==decisionEdgeKey(e.kind,e.from,e.to)||keys.has(e.key))return false;const a=nodes.get(e.from),b=nodes.get(e.to);if(!a||!b)return false;
  if(e.kind==='goal'&&(a.kind!=='case'||b.kind!=='goal'||a.goalKey!==b.key)||e.kind==='strategy'&&(a.kind!=='case'||b.kind!=='strategy'||b.caseId!==a.objectId)||e.kind==='task'&&(a.kind!=='case'||b.kind!=='task'||b.caseId!==a.objectId)||e.kind==='action'&&(a.kind!=='strategy'||b.kind!=='task'||b.strategyKey!==a.key||b.caseId!==a.caseId)||e.kind==='reference'&&(a.kind!=='case'||b.kind!=='task'||b.caseId===a.objectId))return false;keys.add(e.key);
 }
 for(const n of nodes.values()){if(n.caseId&&!nodes.has(decisionKey('case',n.caseId))||n.goalKey&&!nodes.has(n.goalKey)||n.strategyKey&&!nodes.has(n.strategyKey))return false;
  if(n.caseId&&!keys.has(decisionEdgeKey(n.kind==='strategy'?'strategy':'task',decisionKey('case',n.caseId),n.key))||n.goalKey&&!keys.has(decisionEdgeKey('goal',n.key,n.goalKey))||n.strategyKey&&!keys.has(decisionEdgeKey('action',n.strategyKey,n.key)))return false;
 }
 if(v.issues.some(i=>!i||!['case','goal','strategy','task','reference'].includes(i.source)||!['missing','forbidden','unavailable'].includes(i.state)||Object.keys(i).some(k=>!['source','state'].includes(k))))return false;
 return v.state==='ready'?v.issues.length===0:v.issues.length>0;
}
export async function readDecisionMap(workspaceId:string,signal:AbortSignal):Promise<DecisionMap>{try{const response=await fetch('/api/decision-map',{signal,cache:'no-store'});if(!response.ok)throw new ManagementClientError(response.status===403?'FORBIDDEN':'READ_FAILED');const v:unknown=await response.json();if(!decisionMap(v,workspaceId))throw new ManagementClientError('INVALID_RESPONSE');return v;}catch(e){if(signal.aborted)throw new ManagementClientError('ABORTED');throw e instanceof ManagementClientError?e:new ManagementClientError('NETWORK_ERROR');}}
