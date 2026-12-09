import type {TaskReference} from '../shared/task-contracts.ts';
import {createManagementClient} from './management-api.ts';import {createCasePlanningClient} from './case-planning-api.ts';
const management=createManagementClient(),planning=createCasePlanningClient();
export function readReferenceHistory(r:TaskReference,signal?:AbortSignal){return r.kind==='decision'?management.recordHistory(r.workspaceId,r.caseId,r.recordId,signal):r.kind==='case_agreement'?planning.history(r.workspaceId,r.caseId,r.recordId,signal):management.projectHistory(r.workspaceId,r.projectId,r.recordId,signal);}
