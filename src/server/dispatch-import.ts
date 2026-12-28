import {entrusted} from './entrusted.ts';
import type {DatabaseSync} from 'node:sqlite';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {CreateTaskInput,LocalActor,TaskRoot} from '../shared/root-contracts.ts';
import {packetLimits as limits,type ImportOrigin,type ImportPacket,type ImportPreview} from '../shared/dispatch.ts';
import {file,hash,safeName} from './dispatch-files.ts';
import {nameKey,storedZip} from './dispatch-package.ts';
import {CollaborationError} from './collaboration-errors.ts';

function check(value:unknown):asserts value{
 if(!value)throw new CollaborationError('MATERIAL_UNAVAILABLE');
}
function original(name:string,data:Buffer){
 check(name.length<=200&&safeName(nameKey(name))&&!/[<>|"？?]/u.test(name));
 try{file(name,data,null);}catch{check(false);}
 return {name,size:data.length,sha256:hash(data)};
}
// This contract accepts only our flat ZIP32 writer. Bound every slice before use,
// then compare the complete envelope (including permissions, directory and CRC).
// Nothing is decompressed, extracted by path, or passed to an OS handler.
function unpack(bytes:Buffer){
 const entries:{name:string;data:Buffer}[]=[],seen=new Set<string>();
 let offset=0,total=0;
 while(offset+30<=bytes.length&&bytes.readUInt32LE(offset)===0x04034b50){
  check(entries.length<limits.files+2&&bytes.readUInt16LE(offset+8)===0);
  const size=bytes.readUInt32LE(offset+18),length=bytes.readUInt16LE(offset+26);
  const start=offset+30+length,end=start+size;
  check(length<=240&&start<end&&end<=bytes.length&&size===bytes.readUInt32LE(offset+22));
  const name=bytes.toString('utf8',offset+30,start),key=nameKey(name);
  check(!seen.has(key)&&safeName(name)&&safeName(key));
  if(!entries.length)check(name==='manifest.json'&&size<=limits.manifest);
  else {total+=size;check(total<=limits.bytes);}
  entries.push({name,data:bytes.subarray(start,end)});seen.add(key);offset=end;
 }
 check(entries.length>=2&&entries[1]!.data.length<=limits.document&&storedZip(entries).equals(bytes));
 return entries;
}
function inspect(i:ImportPacket){
 check(i&&typeof i==='object'&&Object.keys(i).every(k=>['workspaceId','kind','data','source','code','version','confirm'].includes(k)));
 check((i.kind==='markdown'||i.kind==='zip')&&typeof i.data==='string'&&i.data.length<=29*1024**2);
 const bytes=Buffer.from(i.data,'base64');
 check(bytes.length&&bytes.length<=limits.bytes+2*limits.manifest&&bytes.toString('base64')===i.data);
 const entries=i.kind==='zip'?unpack(bytes):[];
 const doc=entries[1]?.data??bytes;
 check(doc.length<=limits.document);
 original('brief.md',doc);
 const text=doc.toString('utf8');
 check(text.trim()&&text.length<=200000&&Buffer.from(text).equals(doc)&&!/[\0\u202a-\u202e\u2066-\u2069]|<\s*(?:script|iframe|object|embed)\b/iu.test(text));
 const header=/^# ([^\r\n]+)\r?\n\r?\n协作编号：([\w-]{1,64})\r?\n任务：[^\r\n]+ · 说明书 v([1-9]\d*)\r?\n/u.exec(text);
 check(typeof i.source==='string'&&i.source.length<=100&&!/[\p{C}]/u.test(i.source));
 check(typeof i.code==='string'&&/^[\p{L}\d_-]{0,64}$/u.test(i.code)&&typeof i.version==='string'&&/^(?:[1-9]\d{0,8})?$/u.test(i.version));
 const source=i.source.trim()||'人工交接',code=header?.[2]??i.code,version=Number(header?.[3]??i.version)||null;
 check(!header||(!i.code||i.code===code)&&(!i.version||i.version===header[3]));
 check(version===null||Number.isSafeInteger(version));
 const name=(header?.[1]??text.trim().split(/[\r\n]/u)[0]!.replace(/^#+\s*/u,'')).trim().slice(0,200).replace(/[\ud800-\udbff]$/u,'')||'导入的说明书';
 const originals=entries.slice(2);
 const files=originals.map(e=>original(e.name,e.data));
 if(entries.length){
  check(header&&entries[1]!.name==='任务说明书 v'+version+'.md');
  const expected={contract:'aurora.dispatch-package/1',code,version,files:entries.slice(1).map(({name,data},n)=>({
   name,version,scope:n?'original':'brief',size:data.length,sha256:hash(data),
  }))};
  check(entries[0]!.data.equals(Buffer.from(JSON.stringify(expected,null,2))));
 }
 const digest=hash(JSON.stringify([source,code,version,text,files]));
 return {name,source,code,version,digest,text,files,originals};
}
function operationId(parts:string[]){
 const hex=hash(JSON.stringify(parts));
 return [hex.slice(0,8),hex.slice(8,12),'4'+hex.slice(13,16),'8'+hex.slice(17,20),hex.slice(20,32)].join('-');
}
interface Port{
 workspaceId:string;actor:LocalActor;contents?:ContentCommands;scope(value:unknown):void;
 createImported(input:CreateTaskInput,origin:ImportOrigin):TaskRoot;
}
export function dispatchImporter(db:DatabaseSync,p:Port,canWork:(task:string)=>void){
 const w=p.workspaceId,actor=p.actor.id;
 const receipts="SELECT json_extract(result_json,'$.id') task,json_extract(result_json,'$.dispatchSource') origin FROM root_operations WHERE workspace_id=? AND actor_id=? AND json_type(result_json,'$.dispatchSource')='object'";
 function source(workspace:string,task:string):ImportOrigin|null{
  p.scope(workspace);
  const row=db.prepare(receipts+" AND json_extract(result_json,'$.id')=?").get(w,actor,task);
  return row?JSON.parse(String(row.origin)):null;
 }
 async function importPacket(input:ImportPacket,signal?:AbortSignal):Promise<ImportPreview>{
  const i=structuredClone(input);p.scope(i.workspaceId);signal?.throwIfAborted();
  const {originals,...preview}=inspect(i);
  const {source,code,version,digest,name,text,files}=preview;
  const identity=['dispatch-import/1',w,actor,digest];
  const row=db.prepare(receipts+' AND id=?').get(w,actor,operationId(identity));
  const conflict=!!code&&!!db.prepare(receipts+" AND json_extract(result_json,'$.dispatchSource.code')=? AND json_extract(result_json,'$.dispatchSource.digest')<>? LIMIT 1").get(w,actor,code,digest);
  if(i.confirm!==undefined)check(i.confirm===digest);
  if(row||!i.confirm)return {...preview,taskId:row?String(row.task):null,conflict};
  const saved:ImportOrigin['files']=[];
  for(const [index,entry] of originals.entries()){
   signal?.throwIfAborted();check(p.contents);
   const meta=files[index]!;
   const {content}=await p.contents.save({workspaceId:w,operationId:operationId([...identity,String(index)]),
    name:meta.name,sizeBytes:meta.size,sha256:meta.sha256,mediaType:'application/octet-stream',representation:{kind:'original_bytes'}},entry.data,signal?{signal}:{});
   check(Buffer.from((await p.contents.read(w,content.id,signal?{signal}:{})).bytes).equals(entry.data));
   saved.push({...meta,id:content.id});
  }
  signal?.throwIfAborted();p.scope(w);
  const task=p.createImported({workspaceId:w,operationId:operationId(identity),name,initialBrief:{
   draftOnly:true,body:text,providedBy:[source,code,version?'v'+version:''].filter(Boolean).join(' · '),
   references:saved.map(f=>({kind:'input',workspaceId:w,id:f.id,title:f.name,note:'SHA-256 '+f.sha256,url:''})),
  }},{source,code,version,digest,files:saved});
  return {...preview,conflict,taskId:task.id};
 }
 function receive(workspace:string,task:string,a:import('../shared/entrusted.ts').EntrustedInput){
  const origin=source(workspace,task);
  check(origin);
  return entrusted(db,w,p.actor).imported(task,origin,a,()=>canWork(task));
 }
 return {source,importPacket,entrusted:receive};
}
