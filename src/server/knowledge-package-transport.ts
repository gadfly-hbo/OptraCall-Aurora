import {fromBufferPromise,getFileNameLowLevel,parseExtraFields} from 'yauzl';
import type {ZipFile,ExtraField} from 'yauzl';
import {crc32} from 'node:zlib';
import {KNOWLEDGE_DELIVERY_LIMITS as limits} from '../shared/knowledge-delivery-contracts.ts';
import {knowledgeDeliveryPathKey} from './knowledge-delivery-validation.ts';
import {PackageReaderError} from './knowledge-package-errors.ts';
import type {PackageReaderInput} from './knowledge-package-reader.ts';
const fail=(code:ConstructorParameters<typeof PackageReaderError>[0]):never=>{throw new PackageReaderError(code);};
export function checkPackageSignal(signal?:AbortSignal){if(signal?.aborted)fail('ABORTED');}
function pathKey(path:string,directory:boolean):string{if(typeof path!=='string'||/[\uD800-\uDFFF]/u.test(path))fail('UNSAFE_PATH');const p=directory?path.replace(/\/$/u,''):path;if(p==='manifest.json')return p;return knowledgeDeliveryPathKey(p)??fail('UNSAFE_PATH');}
function decodedName(flags:number,raw:Buffer,extraFields:ExtraField[]){
 if(flags&0x800){try{new TextDecoder('utf-8',{fatal:true}).decode(raw);}catch{fail('UNSAFE_PATH');}}
 for(const extra of extraFields){if(extra.id===0x7075&&extra.data.length>=5&&extra.data[0]===1&&extra.data.readUInt32LE(1)===crc32(raw)){try{new TextDecoder('utf-8',{fatal:true}).decode(extra.data.subarray(5));}catch{fail('UNSAFE_PATH');}}}
 return getFileNameLowLevel(flags,raw,extraFields,true);
}
/** SDK owns ZIP parsing/decompression. The adapter adds this contract's actual
 * byte, name, CRC, redundant-header and resource policy, without extraction. */
export function readPackageTransport(input:PackageReaderInput,signal?:AbortSignal){
 return readTransport(input,signal);
}
// Metadata checks still cover the entire archive. Only selected office parts
// are decompressed. Package validation always uses the full reader above.
export function readSelectedParts(input:Extract<PackageReaderInput,{kind:'zip'}>,paths:ReadonlySet<string>){
 return readTransport(input,undefined,paths);
}
async function readTransport(input:PackageReaderInput,signal?:AbortSignal,parts?:ReadonlySet<string>){
 checkPackageSignal(signal);const all=new Map<string,Buffer>(),seen=new Map<string,boolean>();let total=0,metadata=0,entries=0,files=0;
 function register(path:string,directory:boolean){
  if(++entries>limits.files*2+128||(metadata+=Buffer.byteLength(path))>limits.manifestBytes)fail('LIMIT_EXCEEDED');
  const key=pathKey(path,directory);if(seen.has(key))fail('DUPLICATE_PATH');
  const parts=key.split('/');for(let n=1;n<parts.length;n++)if(seen.get(parts.slice(0,n).join('/'))===false)fail('DUPLICATE_PATH');
  if(!directory){if(path!=='manifest.json'&&++files>limits.files)fail('LIMIT_EXCEEDED');for(const prior of seen.keys())if(prior.startsWith(key+'/'))fail('DUPLICATE_PATH');}
  seen.set(key,directory);
 }
 async function collect(path:string,source:Uint8Array|AsyncIterable<Uint8Array>,directory:boolean,expectedCrc?:number){
  const chunks:Buffer[]=[];let size=0,crc=0;const iterable=source instanceof Uint8Array?(async function*(){yield source;})():source;
  for await(const b of iterable){checkPackageSignal(signal);if(!(b instanceof Uint8Array))fail('INVALID_ARCHIVE');size+=b.byteLength;total+=b.byteLength;
   if(size>(path==='manifest.json'?limits.manifestBytes:limits.fileBytes)||total>limits.expandedBytes)fail('LIMIT_EXCEEDED');
   if(directory&&size)fail('UNSAFE_ENTRY');crc=crc32(b,crc);chunks.push(Buffer.from(b));
  }
  checkPackageSignal(signal);if(expectedCrc!==undefined&&crc!==expectedCrc)fail('CRC_MISMATCH');if(!directory)all.set(path,Buffer.concat(chunks,size));
 }
 if(input.kind==='directory'){
  for await(const entry of input.entries){checkPackageSignal(signal);if(entry.kind!=='file'&&entry.kind!=='directory')fail('UNSAFE_ENTRY');const directory=entry.kind==='directory';register(entry.path,directory);await collect(entry.path,entry.bytes,directory);}
 }else{
  if(!(input.bytes instanceof Uint8Array))fail('INVALID_ARCHIVE');if(input.bytes.byteLength>limits.zipBytes)fail('LIMIT_EXCEEDED');let zip:ZipFile|undefined;
  try{
   zip=await fromBufferPromise(Buffer.from(input.bytes),{decodeStrings:false,validateEntrySizes:true,strictFileNames:true,autoClose:true});checkPackageSignal(signal);
   if(zip.entryCount>limits.files*2+128)fail('LIMIT_EXCEEDED');metadata+=Buffer.byteLength(zip.comment);
   const ranges:{start:number;end:number}[]=[];
   for await(const entry of zip.eachEntry()){
    checkPackageSignal(signal);metadata+=entry.fileNameLength+entry.extraFieldLength+entry.fileCommentLength;if(metadata>limits.manifestBytes)fail('LIMIT_EXCEEDED');
    if(entry.isEncrypted()||!entry.canDecodeFileData()||entry.generalPurposeBitFlag&0x2041)fail('UNSAFE_ENTRY');
    const name=decodedName(entry.generalPurposeBitFlag,entry.fileNameRaw,entry.extraFields),directory=name.endsWith('/'),unixType=(entry.externalFileAttributes>>>16)&0xf000;
    if(unixType!==0&&unixType!==(directory?0x4000:0x8000)||!directory&&(entry.externalFileAttributes&0x10)!==0)fail('UNSAFE_ENTRY');register(name,directory);
    if(!Number.isSafeInteger(entry.uncompressedSize)||entry.uncompressedSize<0||entry.uncompressedSize>(name==='manifest.json'?limits.manifestBytes:limits.fileBytes)||entry.uncompressedSize+total>limits.expandedBytes)fail('LIMIT_EXCEEDED');
    const local=await zip.readLocalFileHeaderPromise(entry);metadata+=local.fileNameLength+local.extraFieldLength;if(metadata>limits.manifestBytes)fail('LIMIT_EXCEEDED');const localName=decodedName(local.generalPurposeBitFlag,local.fileName,parseExtraFields(local.extraField));
    if(localName!==name||local.generalPurposeBitFlag!==entry.generalPurposeBitFlag||local.compressionMethod!==entry.compressionMethod)fail('INVALID_ARCHIVE');
    if(!(entry.generalPurposeBitFlag&8)&&(local.crc32!==entry.crc32||local.compressedSize!==entry.compressedSize&&local.compressedSize!==0xffffffff||local.uncompressedSize!==entry.uncompressedSize&&local.uncompressedSize!==0xffffffff))fail('INVALID_ARCHIVE');
    const start=entry.relativeOffsetOfLocalHeader,end=local.fileDataStart+entry.compressedSize;
    if(!Number.isSafeInteger(start)||start<0||end>input.bytes.byteLength||end<local.fileDataStart||ranges.some(r=>start<r.end&&r.start<end))fail('INVALID_ARCHIVE');ranges.push({start,end});
    if(parts&&!parts.has(name))continue;
    const stream=await zip.openReadStreamPromise(entry),cancel=()=>stream.destroy(new PackageReaderError('ABORTED'));signal?.addEventListener('abort',cancel,{once:true});
    try{await collect(name,stream,directory,entry.crc32);}finally{signal?.removeEventListener('abort',cancel);stream.destroy();}
   }
  }catch(e){if(e instanceof PackageReaderError)throw e;if(signal?.aborted)fail('ABORTED');fail('INVALID_ARCHIVE');}finally{zip?.close();}
 }
 checkPackageSignal(signal);return all;
}
