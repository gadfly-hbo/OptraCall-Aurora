// Diagnostics do not repair proposals or replace the shared, atomic validator.
import {InvalidPlanField} from './pi/port.ts';
import {parseStrictJson} from './json-input.ts';
import {failureLayer,object,strings,type Content} from './gsa-content.ts';
import {actionDates} from './gsa-work.ts';
import {suggestion} from './gsa-merge.ts';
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

function shape(error:unknown,p:Record<string,unknown>,current:Content,linked:boolean){
 const layer=failureLayer(error);
 if(layer)return layer;
 if(current.single)return 'existingSingle';
 if(current.cases?.length)return 'pendingCase';
 if('outline' in p)return current.nodes?.length?'existingTree':'outlineShape';
 if('add' in p)return object(p.add)&&!current.nodes?.length&&p.add.kind!=='goal'?'nodeIdEmpty':'addShape';
 if('edit' in p||'choices' in p){
  const edits=Array.isArray(p.choices)?p.choices:Array.isArray(p.edit)?p.edit:[p.edit];
  if(linked&&edits.some(x=>current.nodes?.some(n=>n.kind==='goal'&&n.nodeId===x?.nodeId)))return 'linkedGoal';
  if(Array.isArray(p.edit))return 'batch';
 }
 return 'patchShape';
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
  throw new InvalidPlanField(restricted?'patchShape':shape(error,delta,current,linked));
 }
}
