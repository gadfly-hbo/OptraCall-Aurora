import {briefForAction,type PlanNode} from '../shared/gsa.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {BriefSelection} from '../shared/brief-contracts.ts';
import type {MaterialSelection} from '../shared/material-contracts.ts';
import {managementValidation as v} from './management-api.ts';
import {materialSelection} from './material-api.ts';
export interface BriefEditorState {workspaceGeneration?:string;body:string;materials?:MaterialSelection[];references:BriefSelection[];reason:string;providedBy:string;baseVersion:number;baseTaskRevision:number;draftRevision:number}
export function validEditor(x:unknown,w:string,c:string|null):x is BriefEditorState{
 return v.record(x)&&(x.materials===undefined||Array.isArray(x.materials)&&x.materials.length<=64&&x.materials.every(m=>materialSelection(m,w)))&&v.str(x.body)&&v.str(x.reason)&&v.str(x.providedBy)&&v.integer(x.baseVersion)&&x.baseVersion>=0&&v.integer(x.baseTaskRevision)&&x.baseTaskRevision>0&&v.integer(x.draftRevision)&&x.draftRevision>=0&&Array.isArray(x.references)&&x.references.length<=64&&x.references.every(r=>v.record(r)&&r.workspaceId===w&&(r.kind==='input'?v.id(r.id)&&v.str(r.title)&&v.str(r.note)&&v.str(r.url):r.caseId===c&&v.id(r.recordId)&&v.integer(r.version)&&r.version>0&&(r.kind==='decision'||r.kind==='case_agreement'||r.kind==='agreement'&&v.id(r.projectId))));
}

export const materialSelections=(items:MaterialSelection[]|undefined):MaterialSelection[]=>(items??[]).map(m=>({reference:m.reference,range:m.range}));
export function sameMaterialSelections(a:MaterialSelection[]|undefined,b:MaterialSelection[]|undefined){return canonicalJson(materialSelections(a))===canonicalJson(materialSelections(b));}

// A draft has no Task revision yet. Bind references only after Host qualification.
export function actionBriefEditor(node:PlanNode):Pick<BriefEditorState,'body'|'providedBy'> & {draftOnly:boolean}{
 return briefForAction(node);
}
