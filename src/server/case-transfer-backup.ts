import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,lstatSync,existsSync,readdirSync,readFileSync,copyFileSync,writeFileSync,renameSync,constants,chmodSync,openSync,closeSync,fsyncSync} from 'node:fs';
import {join,relative} from 'node:path';import {randomUUID,createHash} from 'node:crypto';
import {historicalDigests} from './case-transfer-migration.ts';
import {hasExpectedSchema} from './root-schema.ts';
const sync=(path:string)=>{const fd=openSync(path,'r');try{fsyncSync(fd);}finally{closeSync(fd);}};
const sha=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
/** Caller holds BEGIN IMMEDIATE before ANY upgrade DDL. A separate read-only
 * SQLite connection VACUUMs the committed snapshot while that lock prevents
 * competing commits. Payload folders are private, immutable and copied whole;
 * no caller path/manifest is accepted. Partial copies never become completed. */
export function backupBeforeCaseTransfer(databasePath:string,dataDir:string,version:number):string {
 const parent=join(dataDir,'backups');if(existsSync(parent)){const s=lstatSync(parent);if(!s.isDirectory()||s.isSymbolicLink())throw Error('Backup root is not a real directory');}else mkdirSync(parent,{mode:0o700});
 const id=`case-transfer-schema${version}-${randomUUID()}`,partial=join(parent,id+'.partial'),complete=join(parent,id);mkdirSync(partial,{mode:0o700});
 const original=new DatabaseSync(databasePath,{readOnly:true}),backupPath=join(partial,'aurora.sqlite');
 try{original.prepare('VACUUM main INTO ?').run(backupPath);chmodSync(backupPath,0o600);sync(backupPath);
  const backup=new DatabaseSync(backupPath,{readOnly:true});try{
   if(!hasExpectedSchema(backup,version)||JSON.stringify(historicalDigests(backup))!==JSON.stringify(historicalDigests(original))||backup.prepare('PRAGMA foreign_key_check').all().length)throw Error('Fixed backup verification failed');
  }finally{backup.close();}
  const files:{path:string;sha256:string;sizeBytes:number}[]=[];
  function walk(source:string,destination:string){const s=lstatSync(source);if(s.isSymbolicLink())throw Error('Backup refuses linked files');if(s.isDirectory()){mkdirSync(destination,{mode:0o700});for(const name of readdirSync(source).sort())walk(join(source,name),join(destination,name));sync(destination);}else{if(!s.isFile())throw Error('Backup requires regular files');copyFileSync(source,destination,constants.COPYFILE_EXCL);chmodSync(destination,0o600);const hash=sha(source);if(lstatSync(destination).size!==s.size||lstatSync(source).size!==s.size||sha(destination)!==hash)throw Error('Backup file verification failed');sync(destination);files.push({path:relative(partial,destination),sha256:hash,sizeBytes:s.size});}}
  for(const name of ['contents','staging','native','derived'])if(existsSync(join(dataDir,name)))walk(join(dataDir,name),join(partial,name));
  writeFileSync(join(partial,'manifest.json'),JSON.stringify({contract:'aurora.case-transfer-backup/1',sourceSchema:version,sourceDatabaseSha256:sha(databasePath),backupDatabaseSha256:sha(backupPath),tables:historicalDigests(original),files},null,2)+'\n',{flag:'wx',mode:0o600});
  sync(join(partial,'manifest.json'));sync(partial);renameSync(partial,complete);sync(parent);return complete;
 }finally{original.close();}
}
