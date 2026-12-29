import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {RootCommands} from './root-commands.ts';
import {linkedParts,storeParts} from './linked-round.ts';
import {requestDigest,runOperationInTransaction} from './reliable-operations.ts';
import {sourceRules} from './space-knowledge.ts';
import {adoptedSources,readPolicy} from './assistant-policy.ts';
import {outcomeFact} from './knowledge-impact.ts';

const contract='aurora.link-local/1';
function expect(ok:unknown,code='REVISION_CONFLICT'):asserts ok{if(!ok)throw Error(code)}

// A direct delivery never creates or adopts a handoff. Its public operation and
// the Core mutation commit together, including on recovery after a lost reply.
export function linkedLocal(db:DatabaseSync,w:string,actor:LocalActor,r:RootCommands,contents:ContentCommands){
 function context(id:string){
  const v=r.collaboration.view(w,id),t=v.item,b=r.briefs.view(w,id).current;
  if(!b?.body.trim()||t.owner&&(t.owner.kind!=='local'||t.owner.id!==actor.id)||t.status==='terminated'||
    v.adoptedHandoffId||v.currentHandoffId||v.handoffs.some(h=>!['withdrawn','stopped','rejected'].includes(h.state.external)))return;
  const guard={revision:t.revision,collaboration:v.revision,version:b.version};
  const writable=t.status!=='done'&&(!t.caseId||r.get('case',w,t.caseId).status!=='closed');
  const local=r.deliveries.list(w,id).deliveries.filter(d=>d.basisKind==='local-assessment'&&d.briefVersion===b.version);
  return {t,b,guard,writable,local};
 }
 function inspect(id:string,agent:string){
  const ctx=context(id);
  if(!ctx)return;
  const {t,b,guard,local,writable}=ctx;
  let model=false;
  try{
   const access={policy:()=>readPolicy(db,w,actor.id),basis:(o:Parameters<typeof outcomeFact>[3])=>outcomeFact(db,w,actor.id,o)};
   const rules=sourceRules(r,w,access,(b.materials??[]).map(m=>m.reference));
   model=![...adoptedSources(db,w,actor.id,id,b.body)].some(rules.blocked)&&!rules.limited&&!rules.blocked('task:'+id)&&!rules.blocked('case:'+t.caseId);
  }catch{/* Unresolved sources never qualify for model use. */}
  const base={local:true,guard,model,inputs:b.references.flatMap(x=>x.kind==='input'&&x.note?[{id:x.id,title:x.title,body:x.note}]:[]),
   excluded:(b.materials?.length??0)+b.references.filter(x=>x.kind!=='input'||!x.note).length};
  const current=local.filter(d=>!d.supersededBy&&d.kind==='final');
  if(current.length>1)return {...base,state:'conflict'};
  const d=current[0];
  if(!d)return writable?{...base,state:'working'}:undefined;
  const view=r.acceptance.view(w,id,d.id,d.version),review=view.current;
  const gap=view.gaps.find(g=>g.reviewId===review?.id&&!view.responses.some(z=>z.gapId===g.id));
  const state=review?.decision==='accepted'&&t.status==='done'?'done':review?.decision??'review';
  const response=d.response;
  const origin=response&&local.find(x=>x.id===response.deliveryId&&x.version===response.version&&x.kind==='final');
  const answered=origin&&r.acceptance.view(w,id,origin.id,origin.version).gaps.find(g=>g.id===response?.gapId);
  const files=local.filter(x=>x.id===d.id).flatMap(x=>{
   const meta=r.deliveries.metadata(w,id,d.id,x.version);
   return meta.materials.filter(m=>m.kind!=='link').map(m=>({id:m.id,version:x.version,name:m.name,kind:m.kind}));
  });
  const op=db.prepare("SELECT id FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.agent')=? AND json_extract(result_json,'$.deliveryOperation')=?")
   .get(w,actor.id,contract,agent,r.deliveries.metadata(w,id,d.id,d.version).operationId);
  return {...base,state:state==='supplement'&&(!gap||!writable)?'conflict':state,record:d.id,delivery:d.version,files,
   ...(answered?{answered:{version:answered.version,note:answered.note}}:{}),
   summary:d.summary,...(review?.decision==='accepted'&&files.some(f=>f.kind==='body'&&f.version===d.version)?{reviewId:review.id}:{}),note:review?.note,operation:op?.id,...(gap?{guard:{...guard,gap:gap.id,deliveryId:d.id,deliveryVersion:d.version}}:{})};
 }
 async function original(id:string,record:string,version:number,material:string,check:()=>void){
  function verify(){
   check();
   expect(context(id)?.local.some(d=>d.id===record&&d.version===version&&d.kind==='final'),'FORBIDDEN');
   const s=r.deliveries.selectedMaterial(w,id,record,version,material);
   expect(s.content.sizeBytes<=262144,'MATERIAL_UNAVAILABLE');
  }
  try{
   verify();
   const {selection,bytes}=await r.deliveries.readSelectedMaterial(w,id,record,version,material);
   verify();
   const name=selection.material.name;
   return selection.material.kind==='body'?{name,body:new TextDecoder('utf-8',{fatal:true}).decode(bytes)}:{name,data:Buffer.from(bytes).toString('base64')};
  }catch{throw Error('MATERIAL_UNAVAILABLE')}
 }
 function prior(id:string,agent:string,operation:string,input?:object){
  const row=db.prepare('SELECT request_digest,result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,actor.id,operation);
  if(!row)return;
  const e=JSON.parse(String(row.result_json));
  if(input)expect(row.request_digest===requestDigest(w,actor,input),'OPERATION_CONFLICT');
  if(e.contract!==contract||e.agent!==agent||e.task!==id)return;
  const d=db.prepare("SELECT delivery_id,version FROM delivery_versions WHERE workspace_id=? AND task_id=? AND operation_id=? AND basis_kind='local-assessment'").get(w,id,e.deliveryOperation);
  expect(d,'STORAGE_UNKNOWN');
  return {state:'committed',kind:'submitLocal',delivery:d.delivery_id,version:d.version};
 }
 async function submit(a:Record<string,unknown>,id:string,agent:string,operation:string,check:()=>void){
  const request={contract,agent,input:a},old=prior(id,agent,operation,request);
  if(old)return old;
  function current(){
   check();
   const x=inspect(id,agent);
   expect(x&&(x.state==='working'||x.state==='supplement')&&Object.entries(x.guard).every(([k,v])=>a[k]===v)&&
    ['gap','deliveryId','deliveryVersion'].every(k=>!(k in a)||k in x.guard));
   return x.guard;
  }
  const g=current(),{parts,body}=linkedParts(a);
  const materials=await storeParts(contents,w,parts,current);
  const deliveryOperation=randomUUID();
  await r.deliveries.receive({workspaceId:w,operationId:deliveryOperation,taskId:id,expectedRevision:g.revision,expectedCollaborationRevision:g.collaboration,
   basis:{kind:'local-assessment',briefVersion:g.version},kind:'final',title:'本机成果',source:{author:'Aurora for Buddy',occurredAt:null},
   summary:body.slice(0,1000),done:'',notDone:'',limits:'',evidence:'联用面板本机提交，未外发',materials,
   ...('gap' in g?{respondsTo:g.gap,replaces:{deliveryId:g.deliveryId,version:g.deliveryVersion}}:{replaces:null})},
   {beforeCommit(){
    current();
    runOperationInTransaction(db,w,actor,operation,request,()=>({contract,agent,task:id,deliveryOperation,...(a.methods?{methods:a.methods}:{})}),code=>{throw Error(code)});
   }});
  check();
  return prior(id,agent,operation,request)!;
 }
 return {inspect,original,submit,prior};
}
