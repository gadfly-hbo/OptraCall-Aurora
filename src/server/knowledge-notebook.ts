import {createHash} from 'node:crypto';
import type {CoreCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {KnowledgeWriteInput} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeWrite} from '../shared/knowledge-input.ts';

export type Origin=
 |{kind:'report';taskId:string;reportId:string;version:number}
 |{kind:'self';taskId:string;record:string;version:number}
 |{kind:'delivery';taskId:string;deliveryId:string;version:number;reviewId?:string}
 |{kind:'knowledge';id:string;version:number}
 |{kind:'dialog'|'manual'|'file'};
export interface PersonalDraft {
 contract:'aurora.knowledge-note/1';actorId:string;draftId:string;revision:number;
 from:Origin;input:KnowledgeWriteInput;request:string;
}
// Formal knowledge requires a body. A private note can instead have only
// originals. Validate every other field with Core, never store substitute text.
export function noteInput(value:KnowledgeWriteInput){
 const s=value.snapshot;
 if(s.body.trim()||!s.originals.length)return parseKnowledgeWrite(value);
 const parsed=parseKnowledgeWrite({...value,snapshot:{...s,body:s.name}});
 parsed.snapshot.body='';
 return parsed;
}
const hash=(data:Uint8Array|string)=>createHash('sha256').update(data).digest('hex');
function verify(value:unknown):asserts value{if(!value)throw Error('MATERIAL_UNAVAILABLE');}

// Both local Hosts use the same owner-bound content ledger. Only immutable
// receipts enter the directory. No filesystem or browser path is a draft id.
export function knowledgeNotebook(c:Pick<CoreCommands,'operationResult'|'knowledge'>,files:ContentCommands,w:string,actorId:string){
 function address(n:number){
  const h=hash(JSON.stringify(['aurora.knowledge-note/1',w,actorId,n]));
  return [h.slice(0,8),h.slice(8,12),'4'+h.slice(13,16),'8'+h.slice(17,20),h.slice(20,32)].join('-');
 }
 function index(stopId?:string,stopRevision?:number){
  const latest=new Map<string,{id:string;revision:number;confirmation:string;at:string}>();
  let n=1;
  for(;;n++){
   const op=files.operation(w,address(n));
   if(!op)break;
   if(!op.receipt)break; // The original content intent must finish before this slot can advance.
   const f=op.receipt.content;
   const [label,id,rev,confirmation]=f.name.split('_');
   verify(label==='knowledge-note'&&id&&confirmation&&Number(rev)===(latest.get(id)?.revision??0)+1&&f.actor.id===actorId);
   latest.set(id,{id:f.id,revision:Number(rev),confirmation,at:f.savedAt});
   if(id===stopId&&Number(rev)===stopRevision)break;
  }
  return {latest,n};
 }
 function confirmed(operation:string){
  const result=c.operationResult(w,operation);
  if(!result)return null;
  verify('contract' in result&&result.contract==='aurora.knowledge-receipt/1');
  return result;
 }
 async function read(id:string,revision:number,idx=index()){
  const current=idx.latest.get(id);
  if(!current||current.revision!==revision)throw Error('REVISION_CONFLICT');
  const {bytes}=await files.read(w,current.id);
  const d=JSON.parse(Buffer.from(bytes).toString('utf8')) as PersonalDraft;
  verify(d.contract==='aurora.knowledge-note/1'&&d.actorId===actorId&&d.draftId===id&&d.revision===revision&&
   d.input.operationId===current.confirmation&&d.input.workspaceId===w);
  return {...d,input:noteInput(d.input),receipt:current.id,at:current.at};
 }
 async function list(){
  const idx=index(),drafts=[];
  for(const [id,v] of idx.latest){
   if(confirmed(v.confirmation))continue;
   const d=await read(id,v.revision,idx);
   drafts.push({draftId:id,revision:d.revision,at:d.at,name:d.input.snapshot.name,base:d.input.baseVersion,receipt:d.receipt});
  }
  return {drafts:drafts.reverse(),savedRevisions:idx.n-1};
 }
 async function origin(operation:string){
  const idx=index();
  for(const [id,v] of idx.latest)if(v.confirmation===operation)return (await read(id,v.revision,idx)).from;
  return null;
 }
 async function append(d:PersonalDraft){
  const {latest,n}=index(),prior=latest.get(d.draftId);
  if(prior&&prior.confirmation===d.input.operationId&&prior.revision===d.revision)return;
  if(d.revision!==(prior?.revision??0)+1||prior&&confirmed(prior.confirmation))throw Error('REVISION_CONFLICT');
  verify(d.actorId===actorId&&d.input.workspaceId===w);
  const bytes=Buffer.from(JSON.stringify(d));
  await files.save({workspaceId:w,operationId:address(n),name:['knowledge-note',d.draftId,d.revision,d.input.operationId].join('_'),
   sizeBytes:bytes.length,sha256:hash(bytes),mediaType:'application/json',representation:{kind:'original_bytes'}},bytes);
 }
 function historical(id:string,revision:number){return read(id,revision,index(id,revision));}
 return {list,read,historical,append,confirmed,origin};
}
