import {parseMaterialSelection} from '../shared/material-input.ts';import {KnowledgeInputError} from '../shared/knowledge-input.ts';
import type {MaterialReference,MaterialSelection} from '../shared/material-contracts.ts';import {materialReferenceKey} from '../shared/material-key.ts';import {canonicalJson} from '../shared/canonical-json.ts';import type {MaterialWritePort} from './material-source-types.ts';import type {RootErrorCode} from './root-commands.ts';
/** Qualification happens before the original consumer transaction; its verify runs inside it. */
export async function qualifyMaterialSelections(w:string,input:unknown,known:MaterialReference[],sources:MaterialWritePort,fail:(code:RootErrorCode)=>never,signal?:AbortSignal){
 if(!Array.isArray(input)||input.length>64)fail('INVALID_INPUT');const materials:MaterialReference[]=[],verify:(()=>void)[]=[];const seen=new Set<string>();
 for(const value of input){signal?.throwIfAborted();if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2||!Object.hasOwn(value,'reference')||!Object.hasOwn(value,'range'))fail('INVALID_INPUT');
  let selection:MaterialSelection;try{selection=parseMaterialSelection(value);}catch(e){if(e instanceof KnowledgeInputError)fail('INVALID_INPUT');throw e;}if(selection.reference.workspaceId!==w)fail('FORBIDDEN');const previous=known.find(m=>canonicalJson({reference:m.reference,range:m.range})===canonicalJson(selection));
  try{const q=await sources.qualify(w,selection.reference,selection.range,signal);if(q.preview.state!=='ready')fail('INVALID_STATE');const {body:_body,...metadata}=q.preview.snapshot,material={...metadata,key:materialReferenceKey(metadata)};
   if(previous&&canonicalJson(previous)!==canonicalJson(material))fail('REVISION_CONFLICT');materials.push(material);verify.push(q.verify);
  }catch(e){if(signal?.aborted)throw e;const code=e&&typeof e==='object'&&'code'in e?String(e.code):'';if(!previous||!['NOT_FOUND','FORBIDDEN'].includes(code))throw e;materials.push(previous);}
  const key=materials.at(-1)!.key;if(seen.has(key))fail('INVALID_INPUT');seen.add(key);
 }
 return {materials,verify(){signal?.throwIfAborted();for(const check of verify)check();}};
}
