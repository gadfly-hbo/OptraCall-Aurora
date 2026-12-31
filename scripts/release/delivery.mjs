import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {digest,text} from './review.mjs';

export function delivery(host,object,request){
 const {line,rc,stage,channel,audience}=request;
 assert(['preview','stable'].includes(stage) && ['public','internal'].includes(channel));
 assert.equal(Object.keys(request).length,5,'Unexpected delivery options');
 assert.match(host.executor,/^[a-f0-9]{64}$/);
 text(audience);
 const {product,target,commit}=object.source;
 const version=target+(stage==='preview'?'-rc.'+rc:'');
 const name=product+'/v'+version;
 const steps=[];
 if(channel==='public'){
  assert.equal(audience,'public');
  const tag={type:'tag',name,commit,annotation:'Aurora '+name+' '+object.key};
  const oid=host.tagId(tag);
  assert.match(oid,/^[a-f0-9]{40}$/);
  steps.push({kind:'tag',name,expected:{...tag,oid}});
  const body=object.packet.release;
  steps.push({kind:'release',name,expected:{name,commit,body,prerelease:stage==='preview'}});
 }
 const files=[];
 for(const {identity,form,sha256} of object.artifacts){
  if(form==='source')continue; // source delivery pins Git, never distributes the reference build
  const file=product+'-'+version+'-'+identity.platform+'-'+identity.arch+'.zip';
  files.push({file,sha256});
  steps.push({kind:'asset',name:file,expected:{sha256}});
 }
 steps.push({kind:channel==='public'?'publish':'internal',name,expected:{name,commit,files,audience,channel}});
 return {line,rc,stage,channel,audience,commit,key:object.key,record:digest(object),
  operator:text(host.operator),executor:host.executor,destination:text(host.destination),steps};
}

// The adapter returns null only for proven absence. It must peel annotated tags,
// read the release and visibility, enumerate all assets and hash downloaded bytes.
export function inspect(host,plan){
 const done=[],missing=[],conflict=[],unknown=[];
 for(const [index,step] of plan.steps.entries()){
  try{
   const actual=host.read(step,plan);
   if(actual===null)missing.push(index);
   else if(actual===undefined)unknown.push(index);
   else if(!isDeepStrictEqual(actual,step.expected))conflict.push(index);
   else done.push(index);
  }catch{unknown.push(index);}
 }
 const state=conflict.length?'conflict':unknown.length?'unknown':!missing.length?'verified':done.length?'partial':'absent';
 return {state,done,missing,conflict,unknown};
}
