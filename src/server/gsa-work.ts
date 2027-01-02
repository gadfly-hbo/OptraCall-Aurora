import {realDate,shift} from '../shared/calendar.ts';
import {proposalFields,workFields,briefForAction,type PlanNode} from '../shared/gsa.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {RootCommandError} from './root-commands.ts';

function invalid():never{throw new RootCommandError('INVALID_INPUT')}
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function materialKey(key:unknown):key is string{
 if(typeof key!=='string')return false;
 const [kind,id,v]=key.split(':');
 return kind==='knowledge'&&uuid(id)&&Number.isSafeInteger(Number(v))&&Number(v)>0&&key==='knowledge:'+id+':'+Number(v);
}

export function validWork(n:PlanNode){
 if(!workFields.some(k=>k in n))return true;
 if(n.kind!=='action'||[...proposalFields,'providedBy' as const].some(k=>k in n&&(typeof n[k]!=='string'||n[k]!.length>30000)))return false;
 if(n.providedBy&&n.providedBy.length>200)return false;
 if(n.mode!==undefined&&!['','self','handoff'].includes(n.mode)||n.recipient&&n.mode!=='handoff'||
   n.day&&(!n.mode||!realDate(n.day))||n.due&&!realDate(n.due))return false;
 if(n.scope!==undefined&&!['private','task'].includes(n.scope)||n.scope==='task'&&
    (!n.brief.trim()||!n.deliverable?.trim()||!n.acceptance?.trim()))return false;
 if(n.materials!==undefined&&(!Array.isArray(n.materials)||n.materials.length>64||
    !n.materials.every(materialKey)||new Set(n.materials).size!==n.materials.length))return false;
 return briefForAction(n).body.length<=30000;
}

export function applyWork(n:PlanNode,input:unknown,allowed:ReadonlySet<string>,actions:ReadonlySet<string>){
 if(n.kind!=='action'||!record(input)||Object.keys(input).some(k=>![...workFields,'due','dependencies'].includes(k)))invalid();
 if('materials' in input&&(!Array.isArray(input.materials)||input.materials.some(k=>!allowed.has(k))))invalid();
 if('dependencies' in input&&(!Array.isArray(input.dependencies)||input.dependencies.some(id=>!actions.has(id))))invalid();
 if('due' in input&&(typeof input.due!=='string'||input.due&&!realDate(input.due)))invalid();
 Object.assign(n,input);
}

// Convert relative dates once at tool invocation, before proposal validation and replay.
export function actionDates(patch:unknown,today:string){
 const data=structuredClone(patch);
 function convert(a:unknown){
  if(!record(a))return;
  for(const field of ['day','due']){
   const offset=field+'Offset';
   if(!(offset in a))continue;
   const count=a[offset];
   if(field in a||typeof count!=='number'||!Number.isSafeInteger(count)||count<0||count>36500||!realDate(today))invalid();
   a[field]=shift(today,count);delete a[offset];
  }
 }
 if(record(data)){
  // Some Pi proposals wrap a single change. Keep it on the single-item
  // path so a manual override still produces an explicit owner choice.
  for(const key of ['add','edit']){
   const value=data[key];
   if(Array.isArray(value)&&value.length===1&&record(value[0]))data[key]=value[0];
  }
  if(Array.isArray(data.edit))data.edit.forEach(convert);
  else convert(data.edit);
  convert(data.add);
  convert(data.single);
  if(record(data.single)&&!('due' in data.single))data.single.due='';
  if(Array.isArray(data.choices))data.choices.forEach(convert);
  if(record(data.outline)&&Array.isArray(data.outline.strategies))for(const s of data.outline.strategies)
   if(record(s)&&Array.isArray(s.actions))for(const a of s.actions){
    convert(a);
    // Omission in a new action denotes no deadline. An edit must never
    // obtain this default or it would clear an existing deadline.
    if(record(a)&&!('due' in a))a.due='';
   }
 }
 return data;
}
