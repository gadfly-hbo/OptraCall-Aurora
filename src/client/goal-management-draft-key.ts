import type {GoalManage} from '../shared/goal-management-contracts.ts';
import {managementValidation as v} from './management-api.ts';
/** The intended original observation is part of a selection draft's scope. */
export function goalManagementDraftKey(w:string,id:string,version:number,kind:GoalManage['kind'],action:GoalManage['action'],targetId:string|null=null,observationId:string|null=null):string{
 if(!v.id(w)||!v.id(id)||!v.integer(version)||version<1||targetId!==null&&!v.id(targetId)||kind==='summary'&&action==='select'&&!v.id(observationId))throw Error('Original Goal management draft scope unreadable');
 return `aurora.goal-management-draft.${w}.${id}.${version}.${kind}.${action}.${kind==='summary'&&action==='select'?observationId:targetId??'new'}`;
}

/** Keep earlier Aurora draft slots readable, never adopt a different observation. */
export function goalManagementDraftKeys(...args:Parameters<typeof goalManagementDraftKey>):string[]{const scoped=goalManagementDraftKey(...args);return args[3]==='summary'&&args[4]==='select'?[scoped,`aurora.goal-management-draft.${args[0]}.${args[1]}.${args[2]}.summary.select.new`]:[scoped];}

/** Enumerate original Aurora slots and window copies without rewriting any bytes. */
export function goalDraftStorageKeys(bases:readonly string[],storage:Pick<Storage,'length'|'key'>=localStorage):string[]{
 const keys=[...bases];for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key&&bases.some(base=>key.startsWith(base+'.copy.')))keys.push(key);}return [...new Set(keys)];
}
