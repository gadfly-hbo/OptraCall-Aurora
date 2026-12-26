/** BE10 selected bounded fd IO/fsync, adapted to generated Aurora content directories. */
import fs from 'node:fs/promises';
import {constants,lstatSync,renameSync,openSync,readSync,closeSync,fstatSync} from 'node:fs';
import type {BigIntStats} from 'node:fs';
import {dirname,join,parse,sep} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {CONTENT_MAX_BYTES,contentByteLimit} from '../shared/content-contracts.ts';
import type {StoreContentInput} from '../shared/content-contracts.ts';
import {ContentError,checkContentSignal} from './content-errors.ts';
const fault=(code:ConstructorParameters<typeof ContentError>[0]):never=>{throw new ContentError(code);};
const missing=(e:unknown)=>(e as NodeJS.ErrnoException).code==='ENOENT';
function chain(path:string){let current=parse(path).root;const rows:{path:string;stat:BigIntStats}[]=[];for(const part of ['',...path.slice(current.length).split(sep).filter(Boolean)]){if(part)current=join(current,part);const s=lstatSync(current,{bigint:true});if(!s.isDirectory()||s.isSymbolicLink())fault('UNSAFE_CONTENT_STORAGE');rows.push({path:current,stat:s});}return rows;}
function stable(rows:ReturnType<typeof chain>){for(const {path,stat}of rows){const s=lstatSync(path,{bigint:true});if(!s.isDirectory()||s.isSymbolicLink()||s.dev!==stat.dev||s.ino!==stat.ino)fault('UNSAFE_CONTENT_STORAGE');}}
function sameFile(a:BigIntStats,b:BigIntStats){return b.isFile()&&!b.isSymbolicLink()&&b.nlink===1n&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;}
async function syncDirectory(path:string){const c=chain(path),h=await fs.open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_DIRECTORY);try{const s=await h.stat({bigint:true});if(!s.isDirectory()||s.ino!==c.at(-1)!.stat.ino||s.dev!==c.at(-1)!.stat.dev)fault('UNSAFE_CONTENT_STORAGE');await h.sync();stable(c);}finally{await h.close();}}
// Synchronous authority checks also run during a draft transaction. Cache
// only the verified file identity, never the bytes. A changed file must
// be verified afresh, including after restore or replacement.
const checked=new Map<string,BigIntStats>();
export function currentPayload(root:string,id:string,sha:string,size:number){
 if(!/^[a-f0-9-]{36}$/u.test(id)||!Number.isSafeInteger(size)||size<1||size>CONTENT_MAX_BYTES)return false;
 const dir=join(root,'contents',id),file=join(dir,'payload'),key=file+':'+sha;
 try{
  const paths=chain(dir),before=lstatSync(file,{bigint:true});
  stable(paths);
  if(!sameFile(before,before)||before.size!==BigInt(size))return false;
  const prior=checked.get(key);
  if(prior&&sameFile(prior,before))return true;
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
   if(!sameFile(before,fstatSync(fd,{bigint:true})))return false;
   stable(paths);
   const hash=createHash('sha256'),buffer=Buffer.allocUnsafe(Math.min(65536,size));
   for(let pos=0;pos<size;){
    const n=readSync(fd,buffer,0,Math.min(size-pos,buffer.length),pos);
    if(!n)return false;
    hash.update(buffer.subarray(0,n));pos+=n;
   }
   stable(paths);
   if(hash.digest('hex')!==sha||!sameFile(before,lstatSync(file,{bigint:true})))return false;
   if(checked.size>=128)checked.delete(checked.keys().next().value!);
   checked.set(key,before);return true;
  }finally{closeSync(fd)}
 }catch{return false}
}
/** No client path is accepted; final payload name is fixed. */
export function createContentFiles(dataDir:string){
 const contents=join(dataDir,'contents'),staging=join(dataDir,'staging');
 function target(id:string){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(id))fault('UNSAFE_CONTENT_STORAGE');return join(contents,id);}
 async function readPath(file:string,maxBytes:number,signal?:AbortSignal):Promise<Buffer>{
  checkContentSignal(signal);let h:Awaited<ReturnType<typeof fs.open>>|undefined;
  try{const c=chain(dirname(file)),before=await fs.lstat(file,{bigint:true});stable(c);if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1n||before.size>BigInt(maxBytes))fault('UNSAFE_CONTENT_STORAGE');
   h=await fs.open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);checkContentSignal(signal);const initial=await h.stat({bigint:true});if(!sameFile(before,initial))fault('CONTENT_CHANGED');stable(c);
   const chunks:Buffer[]=[];let size=0;
   for(;;){checkContentSignal(signal);const b=Buffer.allocUnsafe(65536),n=await h.read(b,0,b.length,null);checkContentSignal(signal);if(!n.bytesRead)break;size+=n.bytesRead;if(size>maxBytes)fault('CONTENT_TOO_LARGE');chunks.push(b.subarray(0,n.bytesRead));}
   const end=await h.stat({bigint:true}),current=await fs.lstat(file,{bigint:true});stable(c);checkContentSignal(signal);if(BigInt(size)!==initial.size||!sameFile(initial,end)||!sameFile(initial,current))fault('CONTENT_CHANGED');return Buffer.concat(chunks,size);
  }catch(e){if(e instanceof ContentError)throw e;if(missing(e))return fault('CONTENT_MISSING');return fault('UNSAFE_CONTENT_STORAGE');}finally{await h?.close();}
 }
 function verify(bytes:Uint8Array,input:StoreContentInput){if(bytes.byteLength!==input.sizeBytes||createHash('sha256').update(bytes).digest('hex')!==input.sha256)fault('CONTENT_MISMATCH');if(input.representation.kind==='text'){if(bytes[0]===239&&bytes[1]===187&&bytes[2]===191)fault('INVALID_CONTENT');try{new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{fault('INVALID_CONTENT');}}}
 async function each(source:AsyncIterable<Uint8Array>|Uint8Array,consume:(piece:Buffer)=>Promise<void>,signal?:AbortSignal){const iterable=source instanceof Uint8Array?(async function*(){yield source;})():source;if(!iterable||typeof iterable[Symbol.asyncIterator]!=='function')fault('INVALID_CONTENT');for await(const value of iterable){checkContentSignal(signal);if(!(value instanceof Uint8Array))fault('INVALID_CONTENT');await consume(Buffer.from(value));checkContentSignal(signal);}checkContentSignal(signal);}
 async function validateSource(input:StoreContentInput,source:AsyncIterable<Uint8Array>|Uint8Array,signal?:AbortSignal){const chunks:Buffer[]=[];let size=0;await each(source,async b=>{size+=b.length;if(size>contentByteLimit(input))fault('CONTENT_TOO_LARGE');if(size>input.sizeBytes)fault('CONTENT_MISMATCH');chunks.push(b);},signal);verify(Buffer.concat(chunks,size),input);}
 async function exact(id:string,input:StoreContentInput,signal?:AbortSignal){const path=target(id),bytes=await readPath(join(path,'payload'),contentByteLimit(input),signal);try{verify(bytes,input);}catch(e){if(e instanceof ContentError&&e.code==='CONTENT_MISMATCH')throw new ContentError('CONTENT_CHANGED');throw e;}return bytes;}
 async function durable(id:string,input:StoreContentInput,signal?:AbortSignal){const bytes=await exact(id,input,signal);checkContentSignal(signal);await syncDirectory(target(id));await syncDirectory(contents);checkContentSignal(signal);return bytes;}
 async function publish(id:string,input:StoreContentInput,source:AsyncIterable<Uint8Array>|Uint8Array,signal?:AbortSignal){
  checkContentSignal(signal);const parents=[...chain(contents),...chain(staging)],temporary=join(staging,`${id}.${randomUUID()}`),destination=target(id);let h:Awaited<ReturnType<typeof fs.open>>|undefined;
  try{await fs.mkdir(temporary,{mode:0o700});stable(parents);const c=chain(temporary),file=join(temporary,'payload');h=await fs.open(file,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);stable(c);
   const chunks:Buffer[]=[];let size=0;await each(source,async b=>{size+=b.length;if(size>contentByteLimit(input))fault('CONTENT_TOO_LARGE');if(size>input.sizeBytes)fault('CONTENT_MISMATCH');chunks.push(b);let at=0;while(at<b.length){checkContentSignal(signal);const r=await h!.write(b,at,b.length-at,null);if(r.bytesWritten<=0)fault('UNSAFE_CONTENT_STORAGE');at+=r.bytesWritten;}stable(c);},signal);
   verify(Buffer.concat(chunks,size),input);await h.sync();await h.close();h=undefined;await syncDirectory(temporary);await syncDirectory(staging);stable(c);stable(parents);checkContentSignal(signal);
   let exists=false;try{const s=lstatSync(destination);if(!s.isDirectory()||s.isSymbolicLink())fault('UNSAFE_CONTENT_STORAGE');exists=true;}catch(e){if(!missing(e))throw e;}
   if(exists){await exact(id,input,signal);}else{
    try{renameSync(temporary,destination);}catch(e){if(!['EEXIST','ENOTEMPTY'].includes((e as NodeJS.ErrnoException).code??''))throw e;await exact(id,input,signal);}
   }
   stable(parents);await syncDirectory(contents);await syncDirectory(staging);checkContentSignal(signal);await exact(id,input,signal);
   // Only this invocation's closed, verified duplicate staging copy may be removed.
   try{const s=await fs.lstat(temporary);if(s.isDirectory()&&!s.isSymbolicLink()){await fs.unlink(file);await fs.rmdir(temporary);await syncDirectory(staging);}}catch(e){if(!missing(e))throw e;}
  }catch(e){if(e instanceof ContentError)throw e;throw new ContentError('UNSAFE_CONTENT_STORAGE');}finally{await h?.close();}
 }
 return {publish,exact,durable,validateSource};
}
