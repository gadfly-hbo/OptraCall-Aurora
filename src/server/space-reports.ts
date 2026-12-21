import {createHash} from 'node:crypto';
import type {ContentCommands,StoredContent} from '../shared/content-contracts.ts';

type Report={
 contract:'aurora.workbuddy.report/1';workspaceId:string;taskId:string;actorId:string;
 taskRevision:number;briefVersion:number;version:number;title:string;source:string;request:string;
 originals:{kind:'file'|'body';id:string;sha256:string;name:string}[];
};

// Contents are immutable. Lookup uses the owner's Core receipt ledger, never a
// browser position, arbitrary file path, chat id or second workspace database.
export function reports(contents:ContentCommands,w:string,actorId:string){
 function address(taskId:string,version:number){
  const hex=createHash('sha256').update(JSON.stringify(['aurora.workbuddy.report/1',w,actorId,taskId,version])).digest('hex');
  return [hex.slice(0,8),hex.slice(8,12),'4'+hex.slice(13,16),'8'+hex.slice(17,20),hex.slice(20,32)].join('-');
 }
 async function read(taskId:string,version:number,record:StoredContent){
  const bytes=(await contents.read(w,record.id)).bytes;
  const data=JSON.parse(Buffer.from(bytes).toString('utf8')) as Report;
  if(data.contract!=='aurora.workbuddy.report/1'||data.workspaceId!==w||data.actorId!==actorId||
    data.taskId!==taskId||data.version!==version||!data.originals.length)throw Error('MATERIAL_UNAVAILABLE');
  return {...data,reportId:record.id,at:record.savedAt};
 }
 async function list(taskId:string){
  const items=[];
  for(let version=1;;version++){
   const op=contents.operation(w,address(taskId,version));
   if(!op)return items;
   if(!op.receipt)throw Error('MATERIAL_UNAVAILABLE');
   items.push(await read(taskId,version,op.receipt.content));
  }
 }
 async function get(taskId:string,version:number,reportId:string){
  const meta=contents.operation(w,address(taskId,version))?.receipt?.content;
  if(!meta||meta.id!==reportId)throw Error('REVISION_CONFLICT');
  const report=await read(taskId,version,meta);
  let text='';
  for(const file of report.originals){
   const original=await contents.read(w,file.id);
   if(original.content.sha256!==file.sha256)throw Error('MATERIAL_UNAVAILABLE');
   if(file.kind==='body')text=Buffer.from(original.bytes).toString('utf8');
  }
  return {...report,text};
 }
 async function register(input:Omit<Report,'contract'|'workspaceId'|'actorId'>){
  const report:Report={contract:'aurora.workbuddy.report/1',workspaceId:w,actorId,...input};
  const bytes=Buffer.from(JSON.stringify(report));
  const {content}=await contents.save({workspaceId:w,operationId:address(input.taskId,input.version),
   name:'阶段报告-V'+input.version+'.json',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),
   mediaType:'application/json',representation:{kind:'original_bytes'}},bytes);
  return {reportId:content.id,version:input.version};
 }
 return {list,get,register};
}
