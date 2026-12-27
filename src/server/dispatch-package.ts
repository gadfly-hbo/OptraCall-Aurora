import {crc32} from 'node:zlib';
import {file,hash} from './dispatch-files.ts';
import {CollaborationError} from './collaboration-errors.ts';
import {packetLimits as limits,type PacketRecord} from '../shared/dispatch.ts';
import {missingMailItems} from '../shared/agent-mail.ts';
import type {HandoffSnapshot} from '../shared/collaboration-contracts.ts';

export const unavailable=():never=>{throw new CollaborationError('MATERIAL_UNAVAILABLE');};
export const nameKey=(name:string)=>name.normalize('NFKC').toLowerCase();
export const mailCode=(id:string)=>id.slice(0,8).toUpperCase();
export function dispatchText({snapshot,input:i}:PacketRecord){
 return [snapshot.task.name+' · 说明书 v'+snapshot.brief.version,'',snapshot.brief.body.length>320?
   snapshot.brief.body.slice(0,320)+'…（节选，完整要求见随信说明书）':snapshot.brief.body,
   ...(i.note?['',i.note]:[]),'','请先判断是否承接。能承接请直接回复原邮件并告知预计完成时间，有疑问或无法承接也请回复。完成后请说明成果与遗留问题，附文件或交付链接及准确版本，保留主题中的协作编号。',
   '如交给 Agent，请先由承接人确认任务和权限。仅在获准发信并核对收件人及材料后回复原邮件。没有原邮件或发信权限时，请生成可直接转发的回复草稿，注明尚未发送。'].join('\n');
}
export function assertOutboundText(text:string){
 if(/【内部背景】|(?:^|[\s(])(?:file:\/\/|\/(?:Users|home|private|Volumes)\/|[A-Z]:\\)|-----BEGIN [A-Z ]*PRIVATE KEY-----/imu.test(text))throw new CollaborationError('OUTBOUND_BLOCKED');
}
export function packetText(input:PacketRecord['input'],snapshot:HandoffSnapshot,due:string|null,email=false){
 const {task,brief,contents,references,materials=[]}=snapshot;
 const lines=['# '+task.name,'','协作编号：'+(email?mailCode(input.operationId):input.operationId),'任务：'+task.code+' · 说明书 v'+brief.version,
  '范围：仅限本次协作，未经确认请勿转发。',...(due?['期望日期：'+due]:[]),'',brief.body];
 const seen=new Set<string>();
 for(const {reference:r,record} of references){
  if(r.kind==='input'){
   lines.push('','## '+r.title,r.note,...(r.url?['链接（未自动访问）：'+r.url]:[]));seen.add(r.title);
  }else if(record){
   lines.push('','## '+r.metadata.label+' · v'+r.version,record.content);
   if('detail' in record&&record.detail)lines.push(record.detail);
   if('dueDate' in record&&record.dueDate)lines.push('日期：'+record.dueDate);
   seen.add(r.metadata.label);
  }else unavailable();
 }
 for(const m of materials){
  lines.push('','## '+m.title+' · '+m.versionLabel,'提供范围：'+({full:'全文',excerpt:'节选',summary:'摘要',metadata:'仅元数据'}[m.range.kind]),
   ...(m.body===null?[]:[m.body]));
  seen.add(m.title);
 }
 if(missingMailItems(brief.body,contents.map(c=>c.name),[...seen]).length)unavailable();
 if(contents.length)lines.push('','## 选定原件',...contents.map(c=>'- '+c.name+' · '+c.sizeBytes+' 字节 · SHA-256 '+c.sha256));
 if(input.note)lines.push('','## 补充留言',input.note);
 lines.push('','## 反馈与交付',email?'请直接回复原邮件，保留主题中的协作编号。':input.returnTo?'请将进展和成果发至 '+input.returnTo+'。':'请通过原转交渠道反馈进展和成果。',
  '请先判断是否承接。能承接请告知预计完成时间，有疑问或无法承接也请反馈。保留协作编号，完成后说明成果、验证结果和遗留问题，附原件或交付链接及准确版本。',
  '如交给 Agent，请先由承接人确认任务和权限。仅在获准发信并核对收件人及材料后回复原邮件。没有原邮件或发信权限时，请生成可直接转发的回复草稿，注明尚未发送。');
 const text=lines.join('\n');
 assertOutboundText(text);
 const size=Buffer.byteLength(text);
 if(size>limits.document||contents.length>limits.files||contents.reduce((n,c)=>n+c.sizeBytes,size)>limits.bytes)unavailable();
 return text;
}

type Entry={name:string;data:Buffer};
// Stored ZIP with flat UTF-8 names, fixed DOS epoch and no platform metadata.
// Bounds below keep offsets, counts and sizes well inside ZIP32.
export function storedZip(entries:Entry[]){
 const local:Buffer[]=[],central:Buffer[]=[];
 let offset=0;
 for(const {name,data} of entries){
  const path=Buffer.from(name),header=Buffer.alloc(30),index=Buffer.alloc(46);
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);
  header.writeUInt16LE(33,12);header.writeUInt32LE(crc32(data),14);
  header.writeUInt32LE(data.length,18);header.writeUInt32LE(data.length,22);header.writeUInt16LE(path.length,26);
  index.writeUInt32LE(0x02014b50);index.writeUInt16LE(20,4);header.copy(index,6,4);index.writeUInt32LE(offset,42);
  local.push(header,path,data);central.push(index,path);
  offset+=header.length+path.length+data.length;
 }
 const end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
 end.writeUInt32LE(central.reduce((sum,b)=>sum+b.length,0),12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,...central,end]);
}

export function packetArchive(input:PacketRecord['input'],snapshot:HandoffSnapshot,text:string,originals:Buffer[]){
 const version=snapshot.brief.version;
 const entries:Entry[]=[{name:'任务说明书 v'+version+'.md',data:Buffer.from(text)}];
 const names=new Set(['manifest.json',nameKey(entries[0]!.name)]);
 for(const [n,c] of snapshot.contents.entries()){
  const data=originals[n],key=nameKey(c.name);
  if(!data||data.length!==c.sizeBytes||names.has(key)||c.purpose||c.representation.kind!=='original_bytes')return unavailable();
  try{if(file(c.name,data,c.id).sha256!==c.sha256)unavailable();}catch{return unavailable();}
  names.add(key);entries.push({name:c.name,data});
 }
 if(input.format!=='zip')return;
 const manifest={contract:'aurora.dispatch-package/1',code:input.operationId,version,
  files:entries.map(({name,data},i)=>({name,version,scope:i?'original':'brief',size:data.length,sha256:hash(data)}))};
 const data=Buffer.from(JSON.stringify(manifest,null,2));
 if(data.length>limits.manifest)return unavailable();
 return storedZip([{name:'manifest.json',data},...entries]).toString('base64');
}
