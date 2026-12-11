import {parseKnowledgeReception} from '../shared/knowledge-reception-input.ts';
import type {KnowledgeReceptionInput} from '../shared/knowledge-reception-contracts.ts';
import {knowledgeWindow,validKnowledgeDraft} from './knowledge-storage.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {knowledgeId} from '../shared/knowledge-input.ts';
export interface ReceptionPending {
key:string;
raw:string;
input:KnowledgeReceptionInput;
windowId:string
}
export const receptionPrefix=(w:string)=>`aurora.knowledge.reception.pending.${w}.`;
function parsed(key:string,raw:string,w:string):ReceptionPending{
const x=JSON.parse(raw);
if(!x||typeof x!=='object'||Object.keys(x).sort().join(',')!=='input,windowId'||!knowledgeId(x.windowId))throw Error('Invalid reception record');
const input=parseKnowledgeReception(x.input);
if(input.workspaceId!==w||key!==receptionPrefix(w)+input.operationId)throw Error('Invalid reception scope');
return {key,
raw,
input,
windowId:x.windowId};
}
function notify(){
if(typeof window!=='undefined')window.dispatchEvent(new Event('aurora:knowledge-reception-storage'));
}
export function holdReception(input:KnowledgeReceptionInput,storage:Storage=localStorage,windowId=knowledgeWindow()):ReceptionPending{
if(!knowledgeId(windowId))throw Error('Invalid window');
const i=parseKnowledgeReception(input),key=receptionPrefix(i.workspaceId)+i.operationId,prior=storage.getItem(key);
if(prior!==null){
const old=parsed(key,prior,i.workspaceId);
if(canonicalJson(old.input)!==canonicalJson(i))throw Error('Frozen reception changed');
return old;
}const raw=JSON.stringify({input:i,
windowId});
storage.setItem(key,raw);
if(storage.getItem(key)!==raw)throw Error('Reception not preserved');
notify();
return {key,
raw,
input:i,
windowId};
}
export function pendingReceptions(w:string,storage:Storage=localStorage){
const rows:ReceptionPending[]=[];
for(let n=0;n<storage.length;n++){
const key=storage.key(n);
if(key?.startsWith(receptionPrefix(w))){
const raw=storage.getItem(key);
if(raw!==null)rows.push(parsed(key,raw,w));
}
}return rows;
}
export function settleReception(p:ReceptionPending,storage:Storage=localStorage,windowId=knowledgeWindow()){
if(p.windowId!==windowId)return false;
if(storage.getItem(p.key)!==p.raw)throw Error('Original reception changed');
storage.removeItem(p.key);
notify();
return true;
}
import type {KnowledgeReceptionSelection} from '../shared/knowledge-reception-contracts.ts';
import type {KnowledgePackageInspection,PackageMaterialInput} from '../shared/knowledge-package-contracts.ts';
import {packageInspection} from './knowledge-package-api.ts';
export interface ReceptionEditor {
workspaceId:string;
windowId:string;
operationId:string;
material:PackageMaterialInput;
inspection:KnowledgePackageInspection;
selections:KnowledgeReceptionSelection[];
selected:number[];
originOperationId:string|null;
submitted:boolean
}
export interface ReceptionEditorRecord {
key:string;
raw:string;
value:ReceptionEditor
}
export const receptionEditorPrefix=(w:string)=>`aurora.knowledge.reception.draft.${w}.`;
function editorRecord(key:string,raw:string,w:string):ReceptionEditorRecord{
const x=JSON.parse(raw);
if(!x||typeof x!=='object'||!knowledgeId(x.windowId)||!knowledgeId(x.operationId)||x.workspaceId!==w||key!==receptionEditorPrefix(w)+x.windowId+'.'+x.operationId||typeof x.submitted!=='boolean'||!Array.isArray(x.selected)||!x.selected.every((i:unknown)=>Number.isSafeInteger(i)&&Number(i)>=0)||new Set(x.selected).size!==x.selected.length||!packageInspection(x.inspection))throw Error('Unreadable reception draft preserved');
const parsed=parseKnowledgeReception({workspaceId:w,
operationId:x.operationId,
intent:'receive_knowledge',
material:x.material,
originOperationId:x.originOperationId,
items:x.selections.map((s:Record<string,unknown>)=>{
if(s.snapshot!==null&&!validKnowledgeDraft({workspaceId:w,
id:s.id,
expectedRevision:0,
expectedVersion:0,
baseVersion:0,
snapshot:s.snapshot,
reason:s.reason,
files:[],
pendingOperation:null},w))throw Error('Unreadable adapted draft');
const safe={...s,
snapshot:null};
return s.action==='revise'&&s.baseline===null?{...safe,
action:'new',
relation:'original'}:safe;
})});
if(x.selected.some((i:number)=>!parsed.items.some(s=>s.index===i)))throw Error('Unreadable draft selection');
return {key,
raw,
value:{...x,
material:parsed.material,
selections:x.selections}};
}
export function receptionEditors(w:string,storage:Storage=localStorage):ReceptionEditorRecord[]{
const rows:ReceptionEditorRecord[]=[];
for(let n=0;n<storage.length;n++){
const key=storage.key(n);
if(key?.startsWith(receptionEditorPrefix(w))){
const raw=storage.getItem(key);
if(raw!==null)rows.push(editorRecord(key,raw,w));
}
}return rows;
}
export function saveReceptionEditor(value:ReceptionEditor,previousRaw:string|null,storage:Storage=localStorage,windowId=knowledgeWindow()){
if(value.windowId!==windowId)throw Error('Foreign draft is read-only');
const key=receptionEditorPrefix(value.workspaceId)+windowId+'.'+value.operationId,raw=JSON.stringify(value);
editorRecord(key,raw,value.workspaceId);
const current=storage.getItem(key);
if(current!==previousRaw&&current!==raw)throw Error('Reception draft changed in another window');
storage.setItem(key,raw);
if(storage.getItem(key)!==raw)throw Error('Reception draft readback failed');
notify();
return {key,
raw,
value};
}
export function removeReceptionEditor(record:ReceptionEditorRecord,storage:Storage=localStorage,windowId=knowledgeWindow()){
if(record.value.windowId!==windowId)return false;
if(storage.getItem(record.key)!==record.raw)throw Error('Original draft changed');
storage.removeItem(record.key);
notify();
return true;
}
