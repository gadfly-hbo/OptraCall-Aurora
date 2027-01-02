import {randomUUID} from 'node:crypto';
import {uuid} from '../shared/cloud-knowledge.ts';
import {RootCommandError} from './root-commands.ts';

import {validWork,applyWork} from './gsa-work.ts';
import {complete,proposalFields,workFields} from '../shared/gsa.ts';
import {workDay} from '../shared/daily.ts';
import {realDate} from '../shared/calendar.ts';
import type {Content,PlanNode,DraftTarget} from '../shared/gsa.ts';
export type {Content,PlanNode,DraftTarget} from '../shared/gsa.ts';
export interface Proposal {turn:string;sources:string[];range:string}

export type Match={nodeId:string;key:string;reason:string};
export interface RevisionMeta {
 matches?:Match[];
 pending?:{question:string;options:import('../shared/gsa.ts').Rewrite[]};
 resolved?:{turn:string;index:number|null};
 copyOf?:number;
 generated?:true;
 predecessor?:{conversation:string;target:DraftTarget;next:string;destination:DraftTarget};
 author:'owner'|'agent';turn:string|null;range:string|null;sources:string[];changed:string[];manual:string[];
}
// Record only the failed validation layer, never the value. Consumers outside
// the Pi adapter still receive an ordinary INVALID_INPUT.
type Reason='dependency'|'actionFields'|'matches';
const reasons=new WeakMap<RootCommandError,Reason>();
export function failureLayer(error:unknown){return error instanceof RootCommandError?reasons.get(error):undefined;}
export function rejectField(reason:Reason):never{
 const error=new RootCommandError('INVALID_INPUT');
 reasons.set(error,reason);
 throw error;
}
function dependency():never{return rejectField('dependency');}
function invalid():never{throw new RootCommandError('INVALID_INPUT');}
export function object(x:unknown):x is Record<string,unknown>{
 return !!x&&typeof x==='object'&&!Array.isArray(x);
}
export function exact(x:unknown,keys:string[]){
 return object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
}
const text=(x:unknown):x is string=>typeof x==='string'&&x.length<=30000;
export function strings(x:unknown):x is string[]{return Array.isArray(x)&&x.every(text);}
export function validContent(x:Content){return validate(x,()=>false);}
function validate(x:Content,badEdge:()=>false){
 if(!x||!exact(x,['intent','constraints','questions',...['nodes','single','cases'].filter(k=>Object.hasOwn(x,k))])||
    !text(x.intent)||!x.intent.trim()||!strings(x.constraints)||!strings(x.questions))return false;
 if(x.cases!==undefined&&(!strings(x.cases)||x.cases.length>20||!x.cases.every(uuid)||new Set(x.cases).size!==x.cases.length))return false;
 if(x.single!==undefined){
  const task=x.single;
  if(x.nodes?.length||x.cases?.length||!object(task)||!exact(task,['title','due',...('day' in task?['day']:[])])||
     'day' in task&&(typeof task.day!=='string'||task.day!==''&&!realDate(task.day))||!text(task.title)||!task.title.trim()||
     task.title.length>200||/[\r\n]/u.test(task.title)||typeof task.due!=='string'||task.due!==''&&!realDate(task.due))return false;
 }
 if(x.nodes===undefined)return true;
 if(!Array.isArray(x.nodes)||x.nodes.length>500)return false;
 const nodes=new Map<string,PlanNode>();
 for(const n of x.nodes){
  if(!n||!exact(n,['nodeId','kind','parent','title','dependencies','assignee','due','brief',...workFields.filter(k=>Object.hasOwn(n,k))])||
    !uuid(n.nodeId)||nodes.has(n.nodeId)||!['goal','strategy','action'].includes(n.kind)||
    !text(n.title)||!n.title.trim()||!text(n.assignee)||!text(n.due)||!text(n.brief)||!validWork(n))return false;
  if(!strings(n.dependencies)||new Set(n.dependencies).size!==n.dependencies.length)return badEdge();
  nodes.set(n.nodeId,n);
 }
 const done=new Set<string>(),visiting=new Set<string>();
 function visit(id:string):boolean{
  if(done.has(id))return true;
  const n=nodes.get(id);
  if(!n||visiting.has(id))return badEdge();
  visiting.add(id);
  if(n.dependencies.some(dep=>!visit(dep)))return false;
  visiting.delete(id);done.add(id);return true;
 }
 return x.nodes.every(n=>(n.kind==='goal'?n.parent===null:!!n.parent&&
  nodes.get(n.parent)?.kind===(n.kind==='strategy'?'goal':'strategy'))&&visit(n.nodeId));
}

// A snapshot can age. Only a newly assigned date must be today or later.
function checkNewDates(before:Content,after:Content){
 const today=workDay(),old=new Map(before.nodes?.map(n=>[n.nodeId,n]));
 for(const n of after.nodes??[])if(n.kind==='action'){
  const prev=old.get(n.nodeId);
  for(const key of ['day','due'] as const){
   const date=n[key];
   if(date&&date!==prev?.[key]&&date<today)invalid();
  }
 }
}

// One snapshot per atomic patch. Callers can name an existing node but never mint its key.
export function patchContent(before:Content,patch:unknown,aliases=new Map<string,string>()){
 if(!object(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!['constraints','questions','add','edit','outline','single','cases'].includes(k)))invalid();
 const content=structuredClone(before);
 for(const key of ['constraints','questions'] as const)if(key in patch){
  const value=patch[key];if(!strings(value))invalid();
  content[key]=value;
 }
 if('cases' in patch){
  if(!strings(patch.cases))invalid();
  content.cases=patch.cases;
 }
 if('single' in patch)content.single=patch.single as NonNullable<Content['single']>;
 // The first outline is atomic. Subsequent changes must reference the saved tree.
 if('outline' in patch){
  const tree=patch.outline;
  if(content.nodes?.length||'add' in patch||'edit' in patch||!object(tree)||!exact(tree,['goal','strategies',...('criterion' in tree?['criterion']:[])])||
     !Array.isArray(tree.strategies)||!tree.strategies.length)invalid();
  const nodes:PlanNode[]=[];
  function add(kind:PlanNode['kind'],parent:string|null,title:unknown){
   if(!text(title)||nodes.length>=500)invalid();
   const node={nodeId:randomUUID(),kind,parent,title,dependencies:[],assignee:'',due:'',brief:''};
   nodes.push(node);return node.nodeId;
  }
  const goal=add('goal',null,tree.goal);
  if('criterion' in tree){
   if(!text(tree.criterion))invalid();
   nodes[0]!.brief=tree.criterion;
  }
  const edges=new Map<PlanNode,string[]>();
  for(const s of tree.strategies){
   if(!object(s)||!exact(s,['title','actions'])||!Array.isArray(s.actions)||!s.actions.length)invalid();
   const parent=add('strategy',goal,s.title);
   for(const a of s.actions){
    if(!object(a))rejectField('actionFields');
    const {key,after,...action}=a;
    if(!exact(action,['title','assignee','due','brief',...proposalFields.filter(k=>k in action)])||
       typeof action.due!=='string'||action.due!==''&&!realDate(action.due)){
     if(!['title','assignee','due','brief'].every(k=>typeof a[k]==='string'))rejectField('actionFields');
     if('dependencies' in a)dependency();
     invalid();
    }
    const id=add('action',parent,action.title),node=nodes.at(-1)!;
    Object.assign(node,action);
    if(key!==undefined){
     if(!text(key)||!key.trim()||aliases.has(key))dependency();
     aliases.set(key,id);
    }
    if(after!==undefined){
     if(!strings(after))dependency();
     edges.set(node,after);
    }
   }
  }
  for(const [node,keys] of edges)node.dependencies=keys.map(k=>aliases.get(k)??dependency());
  content.nodes=nodes;
 }
 if('add' in patch){
  const add=patch.add;
  if(!object(add)||Object.keys(add).some(k=>!['kind','parent','title','dependencies','assignee','due','brief',...proposalFields].includes(k))||'due' in add&&add.due!==''&&(!text(add.due)||!realDate(add.due)))invalid();
  const node={dependencies:[] as string[],assignee:'',due:'',brief:'',...add,nodeId:randomUUID()};
  (content.nodes??=[]).push(node as PlanNode);
 }
 if('edit' in patch){
  const edit=patch.edit;
  if(!object(edit)||Object.keys(edit).some(k=>!['nodeId','title','parent','dependencies','assignee','due','brief',...proposalFields].includes(k))||'due' in edit&&edit.due!==''&&(!text(edit.due)||!realDate(edit.due)))invalid();
  const node=content.nodes?.find(n=>n.nodeId===edit.nodeId);
  if(!node)invalid();
  Object.assign(node,edit);
 }
 if(!validate(content,dependency))invalid();
 checkNewDates(before,content);
 if('edit' in patch||'add' in patch){
  const actions=new Set(content.nodes?.filter(n=>n.kind==='action').map(n=>n.nodeId));
  for(const n of content.nodes??[])if(n.kind==='action'&&n.dependencies.some(id=>!actions.has(id)))dependency();
 }
 if(Buffer.byteLength(JSON.stringify(content))>512*1024)invalid();
 return content;
}

export function changes(before:Content|undefined,after:Content){
 const changed:string[]=[];
 for(const field of ['intent','constraints','questions','single','cases'] as const)
  if(JSON.stringify(before?.[field])!==JSON.stringify(after[field]))changed.push(field);
 const old=new Map(before?.nodes?.map(n=>[n.nodeId,n]));
 for(const node of after.nodes??[]){
  const prev=old.get(node.nodeId);
  const keys=new Set([...Object.keys(node),...Object.keys(prev??{})] as (keyof PlanNode)[]);
  for(const key of keys)
   if(JSON.stringify(prev?.[key])!==JSON.stringify(node[key]))changed.push(node.nodeId+'.'+key);
  old.delete(node.nodeId);
 }
 for(const id of old.keys())changed.push(id);
 return changed;
}

// Owner-only edits. Agent proposals cannot request a deletion or mint a node key.
export function reviewChange(before:Content,x:unknown,linked:boolean,allowed:ReadonlySet<string>=new Set()){
 if(!object(x)||!complete(before))invalid();
 const content=structuredClone(before),nodes=content.nodes!;
 const node=nodes.find(n=>n.nodeId===x.nodeId);
 const add=(kind:'strategy'|'action',parent:unknown,title:unknown,brief:unknown)=>{
  if(!text(parent)||!text(title)||!text(brief))invalid();
  const nodeId=randomUUID();
  nodes.push({nodeId,kind,parent,title,brief,dependencies:[],assignee:'',due:''});
  return nodeId;
 };
 const actions=new Set(nodes.filter(n=>n.kind==='action').map(n=>n.nodeId));
 const optional=['assignee','work'].filter(k=>k in x);
 if(x.type==='strategy'&&exact(x,['type','title','first'])){
  const goal=nodes.find(n=>n.kind==='goal')!;
  add('action',add('strategy',goal.nodeId,x.title,''),x.first,'');
 }else if(x.type==='add'&&exact(x,['type','parent','title','brief',...optional])){
  add('action',x.parent,x.title,x.brief);
  const created=nodes.at(-1)!;
  if('assignee' in x){
   if(!text(x.assignee))invalid();
   created.assignee=x.assignee;
  }
  if('work' in x)applyWork(created,x.work,allowed,actions);
 }else if(!node)invalid();
 else if(x.type==='edit'&&exact(x,['type','nodeId','title','brief','parent',...optional])){
  if('work' in x)applyWork(node,x.work,allowed,actions);
  if('assignee' in x){
   if(node.kind!=='action'||!text(x.assignee))invalid();
   node.assignee=x.assignee;
  }
  if(!text(x.title)||!text(x.brief)||node.kind==='goal'&&linked)invalid();
  if(node.kind==='action'&&text(x.parent))node.parent=x.parent;
  else if(x.parent!==node.parent)invalid();
  node.title=x.title;node.brief=x.brief;
 }else if(x.type==='transfer'&&node.kind==='strategy'&&exact(x,['type','nodeId','to','children'])){
  const children=nodes.filter(n=>n.parent===node.nodeId);
  if(!strings(x.children)||x.children.length!==children.length||!text(x.to)||x.to===node.nodeId)invalid();
  for(const [i,child] of children.entries()){
   if(child.nodeId!==x.children[i])invalid();
   child.parent=x.to;
  }
  nodes.splice(nodes.indexOf(node),1);
 }else if(x.type==='remove'&&node.kind==='action'&&exact(x,['type','nodeId'])){
  nodes.splice(nodes.indexOf(node),1);
 }else invalid();
 // The final graph must still be complete, including all dependency edges.
 if(!validContent(content)||!complete(content)||Buffer.byteLength(JSON.stringify(content))>512*1024)invalid();
 checkNewDates(before,content);
 return content;
}
