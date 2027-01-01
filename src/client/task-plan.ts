import {mergeField} from '../shared/gsa.ts';
import type {PlanChange} from '../shared/assistant.ts';
import type {CaseRoot,CreateTaskInput,TaskRoot} from '../shared/root-contracts.ts';

export type Field=Exclude<keyof PlanChange,'row'>;
export type Candidate=Required<PlanChange>&{
 touched:Field[];publish:boolean;warning:string;error:string;
 isolated?:boolean;derived?:Field[];pending?:CreateTaskInput|undefined;created?:string;
};
export interface Plan {
 revision:number;rows:Candidate[];question:string;answer:string;folded:boolean;
 evidence?:undefined|{conversation:string;epoch:number;model:number;sources:[string,string][];read:string[]};
}
export function blank():Candidate{
 return {row:crypto.randomUUID(),name:'',summary:'',purpose:'',owner:'',priority:'normal',dueDate:'',selected:true,notes:'',body:'',touched:[],publish:false,warning:'',error:''};
}
export function validPlan(p:unknown):p is Plan{
 const x=p as Plan;
 return !!x&&Number.isInteger(x.revision)&&typeof x.question==='string'&&typeof x.answer==='string'&&Array.isArray(x.rows)&&x.rows.every(r=>
  typeof r?.row==='string'&&Array.isArray(r.touched)&&typeof r.name==='string'&&typeof r.body==='string'&&typeof r.selected==='boolean'&&
  (!r.pending||r.pending.operationId===r.row))&&new Set(x.rows.map(r=>r.row)).size===x.rows.length;
}
export function change(row:Candidate,field:Field,value:string|boolean,manual=true):Candidate{
 const stale=field!=='selected'&&field!=='body'&&row[field]!==value&&!!row.body;
 const derived=new Set(row.derived);
 if(!manual)derived.add(field);
 else if(value==='')derived.delete(field);
 return {...row,[field]:value,derived:[...derived],touched:manual?[...new Set([...row.touched,field])]:row.touched,
  error:'',publish:field==='selected'?row.publish:false,warning:stale?'要求已变化，原全文保留在本人稿，请重新核对。':row.warning};
}
// Retain independently typed fields only. Editing a suggested value does not remove its source restriction.
export function manualOnly(rows:Candidate[]){
 return rows.flatMap(r=>{
  if(r.pending||r.created)return [];
  const fields=r.touched.filter(k=>k!=='selected'&&r.derived&&!r.derived.includes(k)&&!!r[k]);
  if(!fields.length)return [];
  const clean=fields.reduce((x,k)=>change(x,k,r[k]),blank());
  clean.selected=false;
  return [clean];
 });
}
export function duplicateName(name:string,items:{name:string}[]){
 const normalize=(s:string)=>s.trim().normalize('NFKC').toLocaleLowerCase();
 return !!name.trim()&&items.some(y=>normalize(y.name)===normalize(name));
}
const labels={owner:'负责人',name:'名称',purpose:'预期交付',dueDate:'期望日期',priority:'优先级',summary:'摘要',selected:'选择',body:'说明书',notes:'建议资料'};
export function mergePlan(rows:Candidate[],changes:PlanChange[],existing:TaskRoot[],full:string[]){
 const next=rows.slice(),issues:string[]=[];
 for(const {row,...patch} of changes){
  if(full.length&&(!full.includes(row)||!patch.body)){issues.push('已忽略超出起草范围的调整');continue;}
  const index=next.findIndex(x=>x.row===row);
  let x=row==='new'?blank():next[index];
  if(!x||x.created||x.pending||x.isolated){issues.push('未改动已建、待核对或无法定位的任务');continue;}
  for(const key of Object.keys(patch) as Field[]){
   if(full.length?key!=='body':key==='body')continue;
   const value=patch[key]!;
   const result=mergeField(x[key],x[key],value,x.touched.includes(key));
   if(result==='same')continue;
   if(result==='choose'){
    issues.push(x.name+' · '+labels[key]+'已由你修改，保留原值');continue;
   }
   x=change(x,key,value,false);
  }
  if((row==='new'||next[index]?.name!==x.name)&&duplicateName(x.name,[...existing,...next.filter(y=>y.row!==row)])){
   x={...x,selected:false,warning:'已有同名工作，请核对后决定是否另建。'};
  }
  if(row==='new')next.push(x);
  else next[index]=x;
 }
 return {rows:next,issues:[...new Set(issues)]};
}
export function taskInput(parent:CaseRoot,r:Candidate):CreateTaskInput{
 return {operationId:r.row,workspaceId:parent.workspaceId,caseId:parent.id,expectedCaseRevision:parent.revision,
  name:r.name,summary:r.summary,purpose:r.purpose,priority:r.priority,dueDate:r.dueDate||null,
  owner:r.owner.trim()?{kind:'person',name:r.owner.trim()}:null,
  initialBrief:{body:r.body,providedBy:'',references:[],draftOnly:!!r.body&&!r.publish}};
}
