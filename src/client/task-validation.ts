import type {TaskRoot} from '../shared/root-contracts.ts';
import {managementValidation as v} from './management-api.ts';
const states=['draft','ready','queued','running','review','changes','done','terminated'];
const priority=(value:unknown)=>['high','normal','low'].includes(String(value));
function fullDate(value:unknown){return value===null||typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/u.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export function taskRoot(value:unknown):value is TaskRoot{
 return v.record(value)&&value.kind==='task'&&v.id(value.id)&&v.id(value.workspaceId)&&(value.caseId===null||v.id(value.caseId))&&(value.projectId===null||v.id(value.projectId))&&(value.caseId!==null||value.projectId===null)
  &&v.str(value.code)&&!!value.code&&v.str(value.name)&&!!value.name.trim()&&v.integer(value.revision)&&value.revision>0
  &&v.record(value.creator)&&value.creator.kind==='local'&&v.owner(value.creator)&&v.owner(value.owner)&&v.instant(value.createdAt)&&v.instant(value.updatedAt)
  &&v.str(value.summary)&&v.str(value.purpose)&&priority(value.priority)&&states.includes(String(value.status))&&fullDate(value.dueDate);
}
