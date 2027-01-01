import {isDeepStrictEqual} from 'node:util';
import {randomUUID} from 'node:crypto';
import {chmodSync,closeSync,fsyncSync,lstatSync,mkdirSync,mkdtempSync,openSync,statfsSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {userInfo} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {recoveryTurns,restoreTurns} from './workbuddy-personal-agent.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {pack,unpack} from './backup-archive.ts';
import {digest,inspect} from './backup-snapshot.ts';
import {activate,generation,regular,syncPath} from './workspace-generation.ts';
import {SCHEMA_VERSION} from './root-schema.ts';
import {invalidateCards,privateBase} from './workbuddy-install.ts';
import {identity,privateText,product,checkPersonalRoot} from './workbuddy-personal-root.ts';

function valid(ok:unknown):asserts ok{if(!ok)throw Error('INVALID_BACKUP')}
const receipts=(folder:string)=>join(folder,'receipts.json');
const archive=(folder:string)=>join(folder,'records.aurora');

function manifest(folder:string,w:string){
 const info=JSON.parse(privateText(join(folder,'manifest.json')));
 valid(info.product===product&&info.workspace===w&&(info.schema===SCHEMA_VERSION||info.schema===37||info.schema===36||info.schema===35)&&
  typeof info.createdAt==='string'&&new Date(info.createdAt).toISOString()===info.createdAt);
 return info;
}

// The caller holds the workspace lease for the whole operation. A preview
// releases it while the user decides. Recheck both sides on confirmation.
export function personalBackup(base:string){
 const root=join(base,'space'),backups=join(base,'backups');
 const {uid,username}=userInfo();
 const actor={kind:'local' as const,id:'local:'+uid,name:username};
 let preview:{key:string;backup:string;expires:number;stamp:string}|undefined;
 return async function transfer(dir:string,w:string,a:Record<string,unknown>){
  privateBase(backups);
  if(a.action==='backups'){
   return readdirSync(backups).filter(uuid).map(backup=>{
    try{return {backup,createdAt:manifest(join(backups,backup),w).createdAt as string}}
    catch{return {backup,createdAt:''}}
   }).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  }
  const turns=recoveryTurns(dir,w);
  if(a.action==='unresolved')return turns.info;
  if(a.action==='settle')return turns.settle(a.confirm);
  if(a.action!=='backup')turns.checkIdle();
  const owner={w,actor};
  const source=join(dir,'aurora.sqlite');
  const log=receipts(dir);
  const records=lstatSync(log,{throwIfNoEntry:false})?JSON.parse(privateText(log,16*1024*1024)):{};
  const ledger=JSON.stringify(Object.keys(turns.fence).length?{...records,turns:turns.fence}:records);
  if(Buffer.byteLength(ledger)>32*1024*1024)throw Error('NO_SPACE');
  const db=new DatabaseSync(source);
  function capacity(bytes:number){
   const {bavail,bsize}=statfsSync(root);
   if(bavail*bsize<bytes+16*1024*1024)throw Error('NO_SPACE');
  }
  function protectionBytes(){
   const bytes=Number(db.prepare('SELECT coalesce(sum(size_bytes),0) n FROM stored_contents').get()!.n);
   return regular(source).size*2+bytes+Buffer.byteLength(ledger);
  }
  async function save(){
   capacity(protectionBytes());
   const temp=mkdtempSync(join(backups,'.save-'));
   const backup=randomUUID(),file=join(temp,'snapshot');
   try{
    const reader=new DatabaseSync(source,{readOnly:true});
    try{reader.prepare('VACUUM main INTO ?').run(file)}finally{reader.close()}
    chmodSync(file,0o600);
    const snapshot=await pack(dir,file,owner,{contract:'aurora.personal/1',workspaceId:w,actorId:actor.id,
     revision:0,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'});
    capacity(snapshot.size+Buffer.byteLength(ledger));
    const fd=openSync(archive(temp),'wx',0o600);
    try{for(const part of snapshot.stream())writeFileSync(fd,part);fsyncSync(fd)}finally{closeSync(fd)}
    rmSync(file);
    writeFileSync(receipts(temp),ledger,{mode:0o600,flag:'wx',flush:true});
    const meta={product,schema:SCHEMA_VERSION,workspace:w,createdAt:snapshot.createdAt,
     sha:digest(archive(temp)),receipts:digest(receipts(temp))};
    writeFileSync(join(temp,'manifest.json'),JSON.stringify(meta),{mode:0o600,flag:'wx',flush:true});
    syncPath(temp);renameSync(temp,join(backups,backup));syncPath(backups);
    return {backup,createdAt:meta.createdAt,stats:snapshot.stats};
   }finally{rmSync(temp,{recursive:true,force:true})}
  }
  try{
   db.exec('BEGIN IMMEDIATE');
   if(a.action==='backup')return await save();
   const confirm=a.action==='restore';
   const old=preview;preview=undefined;
   if(confirm&&(!old||old.key!==a.confirm||old.expires<Date.now()))throw Error('STALE_PREVIEW');
   const backup=confirm?old!.backup:a.backup;
   valid(uuid(backup));
   const folder=join(backups,backup),file=archive(folder),meta=manifest(folder,w);
   const logText=privateText(receipts(folder),32*1024*1024);
   valid(meta.sha===digest(file)&&meta.receipts===digest(receipts(folder)));
   const entries=JSON.parse(logText);
   valid(entries&&typeof entries==='object'&&!Array.isArray(entries));
   const incoming=Object.hasOwn(entries,'turns')?entries.turns:{};
   delete entries.turns;
   // Pre-36 controls and the exact adopted background can exist solely in
   // receipts.json. Check them under the lease at preview AND confirmation.
   for(const [key,entry] of Object.entries(records as Record<string,{result?:Record<string,unknown>}>)){
    const r=entry.result;
    if(r&&('lesson' in r||'declinedFormal' in r||'lessons' in r||'selection' in r)){
     if(!Object.hasOwn(entries,key)||!isDeepStrictEqual(entries[key],entry))throw Error('OPERATIONS_CHANGED');
    }
   }
   valid(Buffer.byteLength(JSON.stringify(entries))<=16*1024*1024);
   for(const key of Object.keys(entries)){
    // Handoff content deduplication and pending report attachments have one operation each.
    const entry=entries[key],attachment=key.startsWith('attachment:');
    const id=attachment?key.slice('attachment:'.length):key;
    if(uuid(key))continue;
    valid(attachment?uuid(id):/^[a-f0-9]{64}$/.test(id));
    valid(entry?.digest===id&&Object.keys(entry).length===2&&
     Array.isArray(entry.steps)&&entry.steps.length===1&&uuid(entry.steps[0]));
   }
   const {files,stats:current}=await inspect(dir,db,w,actor,undefined);
   const stamp=JSON.stringify([dir,meta.sha,meta.receipts,digest(source),ledger,files.map(f=>f.entry)]);
   if(confirm&&stamp!==old!.stamp)throw Error('STALE_PREVIEW');
   // Archive is uncompressed. Also reserve index scratch space, receipts
   // and the pre-switch recovery snapshot before extracting any files.
   capacity(regular(file).size*2+Buffer.byteLength(logText)+protectionBytes());
   const key=randomUUID(),target=join(root,'restored-'+key);
   mkdirSync(target,{mode:0o700});
   let published=false;
   try{
    const result=await unpack(file,target,db,owner);
    valid(result.createdAt===meta.createdAt&&result.schema===meta.schema&&digest(file)===meta.sha);
    restoreTurns(target,w,turns.fence,incoming);
    if(!confirm){
     preview={key,backup,expires:Date.now()+15*60_000,stamp};
     return {confirm:key,current,incoming:result.incoming,createdAt:result.createdAt};
    }
    const restored=new DatabaseSync(join(target,'aurora.sqlite'));
    try{
     restored.exec('PRAGMA trusted_schema=OFF; REINDEX');
     valid(restored.prepare('PRAGMA integrity_check').get()?.integrity_check==='ok');
    }finally{restored.close()}
    // Publish a verified recovery point before changing a single pointer.
    const protection=await save();
    writeFileSync(receipts(target),JSON.stringify(entries),{flag:'wx',mode:0o600,flush:true});
    if(old!.expires<Date.now()||checkPersonalRoot(base)?.dir!==dir)throw Error('STALE_PREVIEW');
    writeFileSync(join(target,'owner'),identity(target,w),{flag:'wx',mode:0o600,flush:true});
    invalidateCards(base);
    const durable=activate(root,dir,key);
    published=true;
    return {restored:true,durable,protection:protection.backup};
   }finally{
    if(!published&&generation(root).dir===dir)rmSync(target,{recursive:true,force:true});
   }
  }finally{db.close()}
 };
}
