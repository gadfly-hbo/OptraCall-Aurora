import {rebindDrafts} from './gsa-drafts.ts';
import {personalSnapshot,retainTeamHistory} from './team-backup.ts';
import {randomUUID} from 'node:crypto';
import {chmodSync,createWriteStream,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {pipeline} from 'node:stream/promises';
import {DatabaseSync} from 'node:sqlite';
import {validPersonal} from '../shared/backup.ts';
import {body,json,RequestError} from './collaboration-http.ts';
import {archiveLimit,pack,unpack,type Owner} from './backup-archive.ts';
import {digest,ensure,inspect} from './backup-snapshot.ts';
import {mailSignals} from './mail-receipts.ts';
import {generation,regular} from './workspace-generation.ts';

export const backupRoute='/api/workspace/backup/';
async function receive(req:IncomingMessage,path:string){
 if(req.headers['content-type']!=='application/octet-stream')throw new RequestError(415,'INVALID_MEDIA_TYPE');
 const size=Number(req.headers['content-length']);
 if(!Number.isSafeInteger(size)||size<=0||size>archiveLimit)throw new RequestError(413,'BODY_TOO_LARGE');
 await pipeline(req,createWriteStream(path,{flags:'wx',mode:0o600}));
 ensure(regular(path).size===size);
}
interface Context extends Owner {
 dir:string;
 previewDetails?(verifiedDirectory:string):Promise<object>;
 switchTo(dir:string,token:string):Promise<boolean>;
}
export function backupHttp(root:string){
 let preview:{token:string;current:string;file:string;expires:number}|undefined;
 return async function handle(req:IncomingMessage,res:ServerResponse,ctx:Context){
  const {dir,w,actor,pi}=ctx,action=req.url!.slice(backupRoute.length);
  let temp:string|undefined,staged:string|undefined;
  try{
   const active=generation(root);
   if(active.dir!==dir)throw new RequestError(409,'STALE');
   if(action==='status'&&req.method==='GET'){
    let personal:unknown=null;
    if(active.token){
     const path=join(dir,'personal.json');regular(path);
     personal=JSON.parse(readFileSync(path,'utf8'));ensure(validPersonal(personal,w,actor.id));
    }
    json(res,200,{token:active.token,personal});return;
   }
   if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||req.headers['x-aurora-request']!=='1'||
    req.headers['sec-fetch-site']!==undefined&&req.headers['sec-fetch-site']!=='same-origin')throw new RequestError(403,'INVALID_ORIGIN');
   if(!['export','preview','restore'].includes(action))throw new RequestError(404,'NOT_FOUND');
   const confirm=action==='restore';
   const previous=preview;
   if(confirm&&(!previous||req.headers['x-aurora-preview']!==previous.token||req.headers['x-aurora-confirm']!=='replace'||previous.expires<Date.now()))throw new RequestError(409,'STALE');
   const from=join(dir,'aurora.sqlite');
   regular(from);
   temp=mkdtempSync(join(root,'.backup-'));
   const file=join(temp,'file');
   const personal=action==='export'?await body(req,4*1024*1024):null;
   if(!personal)await receive(req,file);
   const lock=new DatabaseSync(from);
   try{
    lock.exec('BEGIN IMMEDIATE');
    if(personal){
     ensure(validPersonal(personal,w,actor.id));
     const source=new DatabaseSync(from,{readOnly:true});
     try{personalSnapshot(source,from,file);}finally{source.close();}
     chmodSync(file,0o600);
     const result=await pack(dir,file,ctx,personal);
     lock.exec('ROLLBACK');
     res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="aurora.aurora"',
      'Cache-Control':'no-store','Content-Length':result.size,'X-Aurora-Time':result.createdAt,'X-Aurora-Counts':JSON.stringify(result.stats)});
     await pipeline(result.stream(),res);
     return;
    }
    const token=confirm?previous!.token:randomUUID();
    const fileHash=digest(file);
    const {stats:current,files}=await inspect(dir,lock,w,actor,pi,undefined,true);
    const fingerprint=JSON.stringify([active.token,digest(from),files.map(f=>f.entry)]);
    if(confirm&&(fileHash!==previous!.file||fingerprint!==previous!.current))throw new RequestError(409,'STALE');
    const target=confirm?join(root,'restored-'+token):join(temp,'check');
    mkdirSync(target,{mode:0o700});
    if(confirm)staged=target;
    const result=await unpack(file,target,lock,ctx);
    retainTeamHistory(lock,target);
    if(!confirm){
     const details=await ctx.previewDetails?.(target);
     preview={token,current:fingerprint,file:fileHash,expires:Date.now()+15*60_000};
     const currentName=lock.prepare('SELECT name FROM workspaces WHERE id=?').get(w)!.name;
     // Project unresolved outbound mail onto the live preview only. Historical
     // archives and their verified manifests keep their original counts.
     for(const status of mailSignals(lock,w,actor.id).values())if(status==='held')current.pending++;
     json(res,200,{...details,token,currentName,current,...result});
    }else{
     if(previous!.expires<Date.now()||res.destroyed)throw new RequestError(409,'STALE');
     if(result.schema>=37){
      const stagedDb=new DatabaseSync(join(target,'aurora.sqlite'));
      try{stagedDb.exec('PRAGMA trusted_schema=OFF');rebindDrafts(stagedDb,w,actor.id,token);}finally{stagedDb.close();}
     }
     const durable=await ctx.switchTo(target,token);
     staged=undefined;preview=undefined;
     json(res,200,{token,durable});
    }
   }finally{lock.close();}
  }catch(e){
   req.resume();
   if(!res.headersSent)json(res,e instanceof RequestError?e.status:422,{error:e instanceof RequestError?e.code:'BACKUP_FAILED'});
   else res.destroy();
  }finally{
   // A thrown switch may already have published the target. Only discard
   // our own staging directory if the original pointer is still verifiable.
   if(staged)try{if(generation(root).dir!==dir)staged=undefined;}catch{staged=undefined;}
   for(const path of [staged,temp])if(path)try{rmSync(path,{recursive:true});}catch{console.warn('Backup temporary directory retained.');}
  }
 };
}
