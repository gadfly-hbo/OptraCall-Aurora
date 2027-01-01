import {randomUUID} from 'node:crypto';
import {uuid} from '../shared/cloud-knowledge.ts';
import {RootCommandError} from './root-commands.ts';

import {realDate} from '../shared/calendar.ts';
import type {Content,PlanNode,DraftTarget} from '../shared/gsa.ts';
export type {Content,PlanNode,DraftTarget} from '../shared/gsa.ts';
export interface Proposal {turn:string;sources:string[];range:string}

export interface RevisionMeta {
 generated?:true;
 predecessor?:{conversation:string;target:DraftTarget;next:string;destination:DraftTarget};
 author:'owner'|'agent';turn:string|null;range:string|null;sources:string[];changed:string[];manual:string[];
}
function invalid():never{throw new RootCommandError('INVALID_INPUT');}
export function object(x:unknown):x is Record<string,unknown>{
 return !!x&&typeof x==='object'&&!Array.isArray(x);
}
export function exact(x:unknown,keys:string[]){
 return object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
}
const text=(x:unknown):x is string=>typeof x==='string'&&x.length<=30000;
export function strings(x:unknown):x is string[]{return Array.isArray(x)&&x.every(text);}
export function validContent(x:Content){
 if(!x||!exact(x,['intent','constraints','questions',...['nodes','single','cases'].filter(k=>Object.hasOwn(x,k))])||
    !text(x.intent)||!x.intent.trim()||!strings(x.constraints)||!strings(x.questions))return false;
 if(x.cases!==undefined&&(!strings(x.cases)||x.cases.length>20||!x.cases.every(uuid)||new Set(x.cases).size!==x.cases.length))return false;
 if(x.single!==undefined){
  const task=x.single;
  if(x.nodes?.length||x.cases?.length||!exact(task,['title','due'])||!text(task.title)||!task.title.trim()||
     task.title.length>200||/[\r\n]/u.test(task.title)||typeof task.due!=='string'||task.due!==''&&!realDate(task.due))return false;
 }
 if(x.nodes===undefined)return true;
 if(!Array.isArray(x.nodes)||x.nodes.length>500)return false;
 const nodes=new Map<string,PlanNode>();
 for(const n of x.nodes){
  if(!exact(n,['nodeId','kind','parent','title','dependencies','assignee','due','brief'])||
    !uuid(n.nodeId)||nodes.has(n.nodeId)||!['goal','strategy','action'].includes(n.kind)||
    !text(n.title)||!n.title.trim()||!text(n.assignee)||!text(n.due)||!text(n.brief)||
    !strings(n.dependencies)||new Set(n.dependencies).size!==n.dependencies.length)return false;
  nodes.set(n.nodeId,n);
 }
 const done=new Set<string>(),visiting=new Set<string>();
 function visit(id:string):boolean{
  if(done.has(id))return true;
  const n=nodes.get(id);
  if(!n||visiting.has(id))return false;
  visiting.add(id);
  if(n.dependencies.some(dep=>!visit(dep)))return false;
  visiting.delete(id);done.add(id);return true;
 }
 return x.nodes.every(n=>(n.kind==='goal'?n.parent===null:!!n.parent&&
  nodes.get(n.parent)?.kind===(n.kind==='strategy'?'goal':'strategy'))&&visit(n.nodeId));
}

// One snapshot per atomic patch. Callers can name an existing node but never mint its key.
export function patchContent(before:Content,patch:unknown){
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
  if(content.nodes?.length||'add' in patch||'edit' in patch||!object(tree)||!exact(tree,['goal','strategies'])||
     !Array.isArray(tree.strategies)||!tree.strategies.length)invalid();
  const nodes:PlanNode[]=[];
  function add(kind:PlanNode['kind'],parent:string|null,title:unknown){
   if(!text(title)||nodes.length>=500)invalid();
   const node={nodeId:randomUUID(),kind,parent,title,dependencies:[],assignee:'',due:'',brief:''};
   nodes.push(node);return node.nodeId;
  }
  const goal=add('goal',null,tree.goal);
  for(const s of tree.strategies){
   if(!object(s)||!exact(s,['title','actions'])||!Array.isArray(s.actions)||!s.actions.length)invalid();
   const parent=add('strategy',goal,s.title);
   for(const a of s.actions){
    if(!object(a)||!exact(a,['title','assignee','due','brief'])||typeof a.due!=='string'||a.due!==''&&!realDate(a.due))invalid();
    add('action',parent,a.title);
    Object.assign(nodes.at(-1)!,a);
   }
  }
  content.nodes=nodes;
 }
 if('add' in patch){
  const add=patch.add;
  if(!object(add)||Object.keys(add).some(k=>!['kind','parent','title','dependencies','assignee','due','brief'].includes(k)))invalid();
  const node={dependencies:[] as string[],assignee:'',due:'',brief:'',...add,nodeId:randomUUID()};
  (content.nodes??=[]).push(node as PlanNode);
 }
 if('edit' in patch){
  const edit=patch.edit;
  if(!object(edit)||Object.keys(edit).some(k=>!['nodeId','title','parent','dependencies','assignee','due','brief'].includes(k)))invalid();
  const node=content.nodes?.find(n=>n.nodeId===edit.nodeId);
  if(!node)invalid();
  Object.assign(node,edit);
 }
 if(!validContent(content)||Buffer.byteLength(JSON.stringify(content))>512*1024)invalid();
 return content;
}

export function changes(before:Content|undefined,after:Content){
 const changed:string[]=[];
 for(const field of ['intent','constraints','questions','single','cases'] as const)
  if(JSON.stringify(before?.[field])!==JSON.stringify(after[field]))changed.push(field);
 const old=new Map(before?.nodes?.map(n=>[n.nodeId,n]));
 for(const node of after.nodes??[]){
  const prev=old.get(node.nodeId);
  for(const key of Object.keys(node) as (keyof PlanNode)[])
   if(JSON.stringify(prev?.[key])!==JSON.stringify(node[key]))changed.push(node.nodeId+'.'+key);
  old.delete(node.nodeId);
 }
 for(const id of old.keys())changed.push(id);
 return changed;
}
