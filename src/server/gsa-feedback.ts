// Diagnostics do not repair proposals or replace the shared, atomic validator.
import {InvalidPlanField} from './pi/port.ts';
import {parseStrictJson} from './json-input.ts';
import {object,strings,type Content} from './gsa-content.ts';
import {actionDates} from './gsa-work.ts';
import {InvalidMatch,suggestion} from './gsa-merge.ts';
import {RootCommandError} from './root-commands.ts';

function parse(value:string,code:'patchJSON'|'sourcesJSON'){
 try{return parseStrictJson(Buffer.from(value));}
 catch(error){
  if(!(error instanceof SyntaxError))throw error;
  // Never forward the parser message: it can contain part of the input.
  const position=/ at position (\d+) \(line \d+ column \d+\)$/u.exec(error.message)?.[1];
  throw new InvalidPlanField(code,position===undefined?undefined:Number(position));
 }
}

function invalid(error:unknown){
 if(!(error instanceof RootCommandError&&error.code==='INVALID_INPUT'))throw error;
}

function missingTree(c:Content){
 return c.single?'existingSingle':c.cases?.length?'pendingCase':'nodeIdEmpty';
}

function shape(p:Record<string,unknown>,current:Content,linked:boolean){
 if(current.single)return 'existingSingle';
 if(current.cases?.length)return 'pendingCase';
 if('outline' in p){
  if(current.nodes?.length)return 'existingTree';
  if(!object(p.outline)||!Array.isArray(p.outline.strategies))return 'outlineShape';
  const keys=new Set<string>(),dependencies:string[]=[];
  for(const s of p.outline.strategies){
   if(!object(s)||!Array.isArray(s.actions))return 'outlineShape';
   for(const a of s.actions){
    if(!object(a)||!['title','assignee','due','brief'].every(k=>typeof a[k]==='string'))return 'actionFields';
    if('dependencies' in a)return 'dependency';
    if('key' in a){
     if(typeof a.key!=='string'||!a.key.trim()||keys.has(a.key))return 'dependency';
     keys.add(a.key);
    }
    if('after' in a){
     if(!strings(a.after)||typeof a.key==='string'&&a.after.includes(a.key))return 'dependency';
     for(const id of a.after)dependencies.push(id);
    }
   }
  }
  if(dependencies.some(id=>!keys.has(id)))return 'dependency';
 }
 if('add' in p){
  if(!object(p.add))return 'addShape';
  if(!current.nodes?.length&&p.add.kind!=='goal')return 'nodeIdEmpty';
  if('dependencies' in p.add)return 'dependency';
  return 'addShape';
 }
 if('edit' in p||'choices' in p){
  const edits=Array.isArray(p.choices)?p.choices:Array.isArray(p.edit)?p.edit:[p.edit];
  if(linked&&edits.some(x=>current.nodes?.some(n=>n.kind==='goal'&&n.nodeId===x?.nodeId)))return 'linkedGoal';
  if(edits.some(x=>object(x)&&'dependencies' in x))return 'dependency';
  if(Array.isArray(p.edit))return 'batch';
 }
 if(object(p.outline)&&Array.isArray(p.outline.strategies)&&p.outline.strategies.some(s=>
  Array.isArray(s.actions)&&s.actions.some((a:unknown)=>object(a)&&'after' in a)))return 'dependency';
 return 'outline' in p?'outlineShape':'patchShape';
}

export function checkProposal(patch:string,sources:string,read:ReadonlySet<string>,today:string,
 current:Content,manual:string[],linked:boolean,restricted:boolean){
 const keys=parse(sources,'sourcesJSON');
 const parsed=parse(patch,'patchJSON');
 let delta:unknown;
 try{delta=actionDates(parsed,today);}
 catch(error){invalid(error);throw new InvalidPlanField('dates');}
 if(!strings(keys)||keys.length!==new Set(keys).size||keys.some(key=>!read.has(key)))throw new InvalidPlanField('sources');
 if(!object(delta))throw new InvalidPlanField('patchShape');
 if(!restricted){
  if('constraints' in delta){
   const list=delta.constraints;
   if(!strings(list)||current.constraints.some(s=>!list.includes(s)))throw new InvalidPlanField('constraints');
  }
  if('edit' in delta){
   const edits=Array.isArray(delta.edit)?delta.edit:[delta.edit];
   if(edits.some(e=>!e||!current.nodes?.some(n=>n.nodeId===e.nodeId)))
    throw new InvalidPlanField(current.nodes?.length?'nodeId':missingTree(current));
  }
 }
 try{return {keys,delta,...suggestion(current,current,manual,delta,linked)};}
 catch(error){
  invalid(error);
  throw new InvalidPlanField(restricted?'patchShape':error instanceof InvalidMatch?'matches':shape(delta,current,linked));
 }
}
