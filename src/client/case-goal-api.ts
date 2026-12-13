import type {CaseGoalView} from '../shared/goal-contracts.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';import {goalDefinition as definition} from './goal-management-api.ts';
export function relationView(x:unknown,w:string,id:string):x is CaseGoalView {
 if(!v.record(x)||!v.root(x.item)||x.item.kind!=='case'||x.item.workspaceId!==w||x.item.id!==id||!Array.isArray(x.history))return false;
 const item=x.item,history=x.history;
 const validRelation=(r:unknown)=>v.record(r)&&v.id(r.id)&&r.caseId===id&&v.integer(r.caseRevision)&&r.caseRevision>0&&r.caseRevision<=item.revision&&v.instant(r.recordedAt)&&v.record(r.actor)&&r.actor.kind==='local'&&v.owner(r.actor)&&(r.goalId===null&&r.version===null||v.id(r.goalId)&&v.integer(r.version)&&r.version>0);
 if(!x.history.every(validRelation)||new Set(x.history.map(r=>r.id)).size!==x.history.length||x.history.some((r,i)=>i>0&&r.caseRevision>=history[i-1].caseRevision))return false;
 if(x.current===null)return x.history.length===0&&x.definition===null;
 if(!validRelation(x.current)||!v.record(x.current)||JSON.stringify(x.current)!==JSON.stringify(x.history[0]))return false;
 return x.current.goalId===null?x.definition===null:definition(x.definition)&&x.definition.workspaceId===w&&x.definition.id===x.current.goalId&&x.definition.version===x.current.version;
}
const api=createManagementClient();
export const readCaseGoal=(w:string,id:string,signal?:AbortSignal)=>api.request(`/api/cases/${id}/goal`,(x):x is CaseGoalView=>relationView(x,w,id),undefined,signal);
