import {randomUUID} from 'node:crypto';
import {uuid} from '../shared/cloud-knowledge.ts';
import {RootCommandError} from './root-commands.ts';

export interface PlanNode {
 nodeId:string;kind:'goal'|'strategy'|'action';parent:string|null;title:string;
 dependencies:string[];assignee:string;due:string;brief:string;
}
export interface Content {intent:string;constraints:string[];questions:string[];nodes?:PlanNode[]}
export interface Proposal {turn:string;sources:string[];range:string}
export type DraftTarget={caseId:string;version:number}|null;
export interface RevisionMeta {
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
 if(!x||!exact(x,['intent','constraints','questions',...('nodes' in Object(x)?['nodes']:[])])||
    !text(x.intent)||!x.intent.trim()||!strings(x.constraints)||!strings(x.questions))return false;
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
 if(!object(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!['constraints','questions','add','edit'].includes(k)))invalid();
 const content=structuredClone(before);
 for(const key of ['constraints','questions'] as const)if(key in patch){
  const value=patch[key];if(!strings(value))invalid();
  content[key]=value;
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
 for(const field of ['intent','constraints','questions'] as const)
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
