import {createHash} from 'node:crypto';
import {uuid} from '../shared/cloud-knowledge.ts';
import {proposalFields,mergeField,complete,type Rewrite,type RewriteField,type Content} from '../shared/gsa.ts';
import {changes,exact,object,patchContent,type RevisionMeta} from './gsa-content.ts';
import {RootCommandError} from './root-commands.ts';

function invalid():never{throw new RootCommandError('INVALID_INPUT');}
// Keep the same command failure and mark only errors reached in match validation.
export class InvalidMatch extends RootCommandError {
 constructor(){super('INVALID_INPUT');}
}
const fields:RewriteField[]=['title','brief','assignee','parent','due',...proposalFields];
// Every pre-existing required string keeps its original digest. A removed
// optional field has its own marker, distinct from an explicitly empty string.
const hash=(value:string|undefined)=>value===undefined?'absent':createHash('sha256').update(value).digest('hex');

export function validOption(c:Content,x:Rewrite){
 if(!exact(x,['nodeId','field','value','before'])||!uuid(x.nodeId)||!fields.includes(x.field)||
    typeof x.value!=='string'||x.value.length>30000||typeof x.before!=='string')return false;
 const n=c.nodes?.find(y=>y.nodeId===x.nodeId);
 const current=n?.[x.field];
 return !!n&&current!==null&&current!==x.value&&hash(current)===x.before&&
  (n.kind==='action'||x.field==='brief'||x.field==='title');
}

// Derive options from real nodes, never from a claimed authorization or an A-number.
// Only the non-conflicting part is eligible for the atomic turn receipt.
export function suggestion(base:Content,current:Content,manual:string[],patch:unknown,linked:boolean){
 if(!object(patch))invalid();
 const {choices,edit,matches:hints,...other}=patch;
 if('choices' in patch&&(!Array.isArray(choices)||choices.length<2||choices.length>20||Object.keys(patch).length!==1))invalid();
 const protectedPaths=new Set(manual),options:Rewrite[]=[];
 const eligible:Record<string,unknown>={...other};
 const select=(id:string,key:RewriteField,value:string)=>{
  const node=current.nodes?.find(n=>n.nodeId===id);
  if(!node||linked&&node.kind==='goal')invalid();
  const prior=node[key];
  if(prior===null)invalid();
  if(prior===value)return;
  const option={nodeId:id,field:key,value,before:hash(prior)};
  if(!validOption(current,option))invalid();
  if(!options.some(x=>x.nodeId===id&&x.field===key&&x.value===value))options.push(option);
 };
 // A single Pi turn can describe a coordinated revision of existing nodes.
 // Check each against the same base. Never partially save an ambiguous batch.
 const batch=Array.isArray(edit);
 if(batch&&(!edit.length||edit.length>20||Object.keys(patch).some(k=>!['edit','questions','constraints'].includes(k))))invalid();
 const ids=new Set<string>(),edits:Record<string,unknown>[]=[];
 const items=Array.isArray(choices)?choices:batch?edit:[edit];
 if('choices' in patch||'edit' in patch)for(const item of items){
  if(!object(item)||!uuid(item.nodeId)||batch&&ids.has(item.nodeId))invalid();
  ids.add(item.nodeId);
  const node=current.nodes?.find(n=>n.nodeId===item.nodeId);
  const original=base.nodes?.find(n=>n.nodeId===item.nodeId);
  if(!node||!original||linked&&node.kind==='goal')invalid();
  const {nodeId,...values}=item;
  if(!Object.keys(values).length||choices&&Object.keys(values).length!==1)invalid();
  const direct:Record<string,unknown>={};
  const matches=current.nodes!.filter(n=>n.kind===node.kind&&n.title.trim().normalize('NFKC')===node.title.trim().normalize('NFKC'));
  for(const [key,value] of Object.entries(values)){
   if(!fields.includes(key as RewriteField)){
    if(choices||key!=='dependencies'||protectedPaths.has(nodeId+'.'+key))invalid();
    direct[key]=value;continue;
   }
   const field=key as RewriteField;
   if(typeof value!=='string'||node.kind!=='action'&&field!=='title'&&field!=='brief')invalid();
   const verdict=mergeField(original[field],node[field],value,protectedPaths.has(nodeId+'.'+key));
   if(verdict==='same')continue;
   if(choices)select(nodeId,field,value);
   else if(matches.length>1)for(const match of matches)select(match.nodeId,field,value);
   else if(verdict==='choose')select(nodeId,field,value);
   else if(verdict==='apply')direct[key]=value;
  }
  // Never bundle unrelated edits to the same item with a request to override it.
  if(batch&&options.length)invalid();
  if(!options.length&&Object.keys(direct).length){
   if(batch)edits.push({nodeId,...direct});
   else eligible.edit={nodeId,...direct};
  }
 }
 const aliases=new Map<string,string>();
 let content=Object.keys(eligible).length?patchContent(current,eligible,aliases):current;
 // Only immutable draft copies are built here. The caller advances the revision once.
 for(const entry of edits)content=patchContent(content,{edit:entry});
 const changed=changes(current,content);
 if(options.length>20||current.constraints.some(s=>!content.constraints.includes(s))||
    changed.some(k=>protectedPaths.has(k))||complete(current)&&!complete(content))invalid();
 for(const option of options)applyOption(content,option);
 const matches:import('./gsa-content.ts').Match[]=[];
 if('matches' in patch){
  if(!Array.isArray(hints)||!hints.length||hints.length>50||options.length)throw new InvalidMatch();
  for(const item of hints){
   if(!object(item)||!exact(item,['action','key','reason'])||typeof item.action!=='string'||
      typeof item.key!=='string'||typeof item.reason!=='string')throw new InvalidMatch();
   const alias=aliases.get(item.action);
   const actions=content.nodes?.filter(n=>n.kind==='action'&&
    (n.nodeId===item.action||n.nodeId===alias||!current.nodes?.length&&n.title===item.action));
   if(actions?.length!==1)throw new InvalidMatch();
   matches.push({nodeId:actions[0]!.nodeId,key:item.key,reason:item.reason});
  }
 }
 return {content,changed,options,matches};
}

export function applyOption(content:Content,x:Rewrite){
 if(!validOption(content,x))invalid();
 const next=patchContent(content,{edit:{nodeId:x.nodeId,[x.field]:x.value}});
 if(complete(content)&&!complete(next))invalid();
 return next;
}

export function validMatches(items:NonNullable<RevisionMeta['matches']>,sources:string[],c:Content){
 const pairs=new Set<string>();
 return Array.isArray(items)&&items.length>0&&items.length<=50&&items.every(m=>{
  if(!exact(m,['nodeId','key','reason'])||!uuid(m.nodeId)||typeof m.key!=='string'||
     !m.key.startsWith('task:')||!uuid(m.key.slice(5))||!sources.includes(m.key)||
     typeof m.reason!=='string'||!m.reason.trim()||m.reason.length>1000||
     !c.nodes?.some(n=>n.kind==='action'&&n.nodeId===m.nodeId)||pairs.has(m.nodeId+m.key))return false;
  pairs.add(m.nodeId+m.key);return true;
 });
}

export function validDecision(m:RevisionMeta,content:Content,prior?:RevisionMeta){
 if(m.matches!==undefined&&(m.author!=='agent'||!!m.pending||!validMatches(m.matches,m.sources,content)))return false;
 if(m.pending){
  const p=m.pending;
  if(m.author!=='agent'||!exact(p,['question','options'])||typeof p.question!=='string'||!/^[0-9a-f]{64}$/u.test(p.question)||
     !Array.isArray(p.options)||!p.options.length||p.options.length>20||!p.options.every(x=>validOption(content,x)))return false;
 }
 if(m.resolved){
  const r=m.resolved;
  if(m.author!=='owner'||!exact(r,['turn','index'])||!prior?.pending||prior.turn!==r.turn)return false;
  if(r.index===null)return !m.changed.length;
  const selected=prior.pending.options[r.index];
  if(!Number.isSafeInteger(r.index)||!selected||m.changed.length!==1||m.changed[0]!==selected.nodeId+'.'+selected.field||
   content.nodes?.find(n=>n.nodeId===selected.nodeId)?.[selected.field]!==selected.value)return false;
 }
 return true;
}
