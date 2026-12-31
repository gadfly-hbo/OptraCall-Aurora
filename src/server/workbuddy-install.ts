import {createHash,randomUUID} from 'node:crypto';
import {copyFileSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,renameSync,rmdirSync,rmSync,writeFileSync} from 'node:fs';
import {userInfo} from 'node:os';
import {dirname,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {banner,binding,buddyAssets,fileHash,validIdentity} from './build-identity.ts';
import {SCHEMA_VERSION} from './root-schema.ts';
import {regular,syncPath} from './workspace-generation.ts';
import {checkClearTree,checkPersonalRoot,privateText,product} from './workbuddy-personal-root.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {checkWorkspaceLocation,earlierBuddySchema,inspectWorkBuddySpace} from './workbuddy-workspace.ts';

const present=(p:string)=>lstatSync(p,{throwIfNoEntry:false});
const guide='dist/skills/aurora-decisions/SKILL.md';
const entry='dist/server/workbuddy.mjs';
function requireSafe(ok:unknown):asserts ok{if(!ok)throw Error('PACKAGE_INVALID');}
export function privateBase(base:string){
 const uid=userInfo().uid;
 checkWorkspaceLocation(base);
 if(!present(base))mkdirSync(base,{mode:0o700});
 const s=lstatSync(base);
 requireSafe(uid>=0&&s.isDirectory()&&realpathSync(base)===base&&s.uid===uid&&!(s.mode&0o077));
}

// Shared process locks are released by the OS even when WorkBuddy exits abruptly.
// Maintenance needs an exclusive lock. No PID guessing or process termination.
function lease(base:string,name:string,exclusive:boolean){
 const p=join(base,name+'.sqlite');
 if(!present(p)){
  try{writeFileSync(p,'',{flag:'wx',mode:0o600});}
  catch(e){if(!present(p))throw e;}
 }
 const s=regular(p);
 requireSafe(s.uid===userInfo().uid&&!(s.mode&0o077)&&!s.size&&
  !['-journal','-shm','-wal'].some(x=>present(p+x)));
 const db=new DatabaseSync(p);
 try{
  db.exec(exclusive?'BEGIN EXCLUSIVE':'BEGIN;SELECT count(*) FROM sqlite_master');
  return db;
 }catch(e){
  db.close();
  if((e as {errcode?:number}).errcode===5)throw Error('INSTALL_BUSY');
  throw e;
 }
}

// Public card data cannot re-authorize a request after disconnect or restore.
// The connector sees just a revocation nonce, never the workspace selection.
export function cardEpoch(base:string){
 const path=join(base,'cards');
 if(!present(path))return 'initial';
 const s=regular(path);
 requireSafe(s.uid===userInfo().uid&&!(s.mode&0o077)&&s.size===36);
 const id=readFileSync(path,'utf8');
 requireSafe(/^[a-f0-9-]{36}$/.test(id));
 return id;
}
export function invalidateCards(base:string){
 const tmp=join(base,'cards-'+randomUUID());
 writeFileSync(tmp,randomUUID(),{flag:'wx',mode:0o600,flush:true});
 renameSync(tmp,join(base,'cards'));
}

function ticket(app:string){
 const path=join(app,'installation');
 requireSafe(regular(path).size===36&&realpathSync(app)===app);
 const id=readFileSync(path,'utf8');
 requireSafe(/^[a-f0-9-]{36}$/.test(id));
 return id;
}
function diagnostic(base:string,id:string){
 const path=join(base,'handshake-'+id);
 if(!present(path))return;
 const s=regular(path);
 if(s.size>16||s.uid!==userInfo().uid||s.mode&0o077)return;
 const hint=readFileSync(path,'utf8');
 return hint==='protocol'||hint==='panel'||hint==='connected'?hint:undefined;
}
export function running(base:string,id:string,file:string,personal=false){
 privateBase(base);
 const guard=lease(base,'program',false);
 let connection:DatabaseSync|undefined;
 try{
  const app=join(base,'app');
  requireSafe(file===join(app,entry)&&process.execPath===join(app,'node')&&ticket(app)===id);
  const verified=personal?inspectPersonalPackage(app,'installed',true):undefined;
  return {
   running:verified?.identity?{
    identity:verified.identity,manifest:verified.manifestSha256,changed(){
     if(fileHash(join(app,'package.json'))===verified.manifestSha256)return false;
     const next=inspectPersonalPackage(app,'installed');
     return !!next.identity&&next.identity.buildId!==verified.identity.buildId;
    }
   }:undefined,
   epoch:()=>cardEpoch(base),
   signal(state:'panel'|'protocol'|'connected'){
    const path=join(base,'handshake-'+id),tmp=path+'-'+randomUUID();
    writeFileSync(tmp,state,{flag:'wx',mode:0o600});
    renameSync(tmp,path);
    if(state==='connected')connection??=lease(base,'connected',false);
   },
   close(){connection?.close();guard.close();},
  };
 }catch(e){guard.close();throw e;}
}

// Only a directory being retired may predate this installer. Never run or stage it.
function manifest(dir:string,personal:boolean,retiring=false){
 const m=join(dir,'package.json');
 requireSafe(regular(m).size<65536);
 const meta=JSON.parse(readFileSync(m,'utf8'));
 const predecessor=retiring&&personal&&earlierBuddySchema(meta?.schema,SCHEMA_VERSION);
 requireSafe(meta?.name==='aurora-workbuddy'&&meta.format===(personal?2:1)&&(meta.schema===SCHEMA_VERSION||predecessor)&&
  meta.arch===process.arch&&meta.platform===process.platform&&meta.files&&typeof meta.files==='object');
 if(Object.hasOwn(meta,'identity')){
  requireSafe(personal&&validIdentity(meta.identity,'workbuddy')&&meta.runtime===meta.identity.node&&meta.type==='module');
 }
 return meta;
}

type PackageRole='source'|'installed'|'retiring';
declare const __AURORA_BUDDY_SEAL__:string;

// Old packages predate the marker. Missing metadata on a marked entry is damage.
// Only the active process checks its own compiled value, never the setup program's.
function inspect(dir:string,role:PackageRole,personal:boolean,loaded=false){
 const installed=role!=='source';
 const meta=manifest(dir,personal,role==='retiring');
 const paths=Object.keys(meta.files);
 if(meta.identity){
  const expected=[entry,'node','Aurora.command','Node-LICENSE',guide,...buddyAssets];
  requireSafe(expected.length===paths.length&&expected.every(f=>paths.includes(f)));
 }
 for(const f of [entry,'node','Aurora.command','Node-LICENSE','dist/workbuddy/panel.html','dist/workbuddy/setup.js','dist/workbuddy/setup.html',
  'dist/workbuddy/desk.css',...(personal?(installed?[]:[guide]):['dist/workbuddy/desk.html','dist/workbuddy/desk.js','dist/workbuddy/knowledge.js','dist/workbuddy/assist.js',
  'dist/skills/aurora-workbuddy/SKILL.md','dist/server/semantica/index.mjs','dist/scripts/semantica/worker.py'])])requireSafe(paths.includes(f));
 for(const f of paths){
  requireSafe(/^[a-zA-Z0-9_.-]+(\/[a-zA-Z0-9_.-]+)*$/.test(f)&&!f.split('/').some(x=>x==='..'||x==='.')&&
   (['node','Aurora.command','Node-LICENSE'].includes(f)||/^(dist|contracts)\//.test(f)));
  const path=join(dir,f);
  regular(path);
  requireSafe(createHash('sha256').update(readFileSync(path)).digest('hex')===meta.files[f]);
 }
 if(personal){
  const first=readFileSync(join(dir,entry)).subarray(0,100).toString();
  if(meta.identity){
   const assets=Object.fromEntries(buddyAssets.map(f=>[f,meta.files[f]]));
   const seal=binding(meta.identity.buildId,assets);
   requireSafe(first.startsWith(banner(seal)));
   if(loaded)requireSafe(typeof __AURORA_BUDDY_SEAL__==='string'&&seal===__AURORA_BUDDY_SEAL__&&process.version===meta.runtime);
  }else requireSafe(!first.startsWith('// Aurora build ')&&!loaded);
 }
 if(installed||meta.identity){
  requireSafe(lstatSync(dir).isDirectory()&&realpathSync(dir)===dir);
  if(installed)ticket(dir);
  for(const f of readdirSync(dir,{recursive:true,encoding:'utf8'})){
   requireSafe(paths.includes(f)||(installed&&f==='installation')||f==='package.json'||(paths.some(x=>x.startsWith(f+'/'))&&lstatSync(join(dir,f)).isDirectory()));
  }
 }
 return {paths:[...paths,'package.json'],identity:meta.identity};
}

function verify(dir:string,role:PackageRole,personal:boolean){
 return inspect(dir,role,personal).paths;
}

export function inspectPersonalPackage(dir:string,role:'installed'|'source',loaded=false){
 const {identity}=inspect(dir,role,true,loaded);
 return {identity:identity??null,manifestSha256:fileHash(join(dir,'package.json'))};
}

// Only maintain the one file installed by this copy. A matching name alone
// never establishes ownership of a WorkBuddy skill.
function decisionSkill(base:string,app:string,action:'read'|'sync'|'remove'='read'){
 const host=join(dirname(base),'.workbuddy'),skills=join(host,'skills');
 const dir=join(skills,'aurora-decisions'),path=join(dir,'SKILL.md'),receipt=join(base,'skill-owner');
 const uid=userInfo().uid;
 function directory(d:string){
  const st=lstatSync(d);
  requireSafe(st.isDirectory()&&st.uid===uid&&!(st.mode&0o022)&&realpathSync(d)===d);
 }
 function signature(){
  const st=regular(path);
  requireSafe(st.uid===uid&&st.size<=65536&&readdirSync(dir).join()==='SKILL.md');
  return JSON.stringify([ticket(app),st.dev,st.ino,createHash('sha256').update(readFileSync(path)).digest('hex')]);
 }
 let legacy=false;
 try{
  if(!present(host))return {skill:'missing'};
  directory(host);
  if(!present(skills)){
   if(action!=='sync')return {skill:'missing'};
   mkdirSync(skills,{mode:0o700});
  }
  directory(skills);
  legacy=!!present(join(skills,'aurora-workbuddy'));
  const exists=!!present(dir);
  if(exists){
   directory(dir);
   if(!present(receipt)||privateText(receipt)!==signature())return {skill:'conflict',legacy};
  }
  if(action==='remove'){
   if(exists){rmSync(path);rmdirSync(dir);rmSync(receipt)}
   return {skill:'missing',legacy};
  }
  const source=join(app,guide);
  requireSafe(regular(source).size<=65536);
  const bytes=readFileSync(source);
  if(exists&&bytes.equals(readFileSync(path)))return {skill:'ready',legacy};
  if(action==='read')return {skill:'missing',legacy};
  if(!exists)mkdirSync(dir,{mode:0o700});
  if(exists){
   const tmp=join(base,'guide-'+randomUUID());
   try{
    writeFileSync(tmp,bytes,{flag:'wx',mode:0o600,flush:true});
    requireSafe(privateText(receipt)===signature());
    renameSync(tmp,path);
   }finally{rmSync(tmp,{force:true})}
  }else writeFileSync(path,bytes,{flag:'wx',mode:0o600,flush:true});
  const tmp=receipt+'-'+randomUUID();
  writeFileSync(tmp,signature(),{flag:'wx',mode:0o600,flush:true});
  renameSync(tmp,receipt);
  syncPath(dir);syncPath(base);
  return {skill:'ready',legacy};
 }catch{return {skill:'conflict',legacy}}
}

export async function installer(source:string,base:string,desktop?:string){
 const personal=desktop===undefined;
 const {spawnSync}=await import('node:child_process');
 const app=join(base,'app'),prev=join(base,'previous');
 const switching=join(base,'switching');
 let clearance:{id:string;epoch:string;key:string;expires:number}|undefined;
 function checkPrevious(retiring:boolean){
  verify(prev,retiring?'retiring':'installed',personal);
  if(personal)requireSafe(ticket(prev)===ticket(app));
 }
 function canRollback(id:string){
  if(!present(prev))return false;
  if(!personal)return true;
  try{
   // Status reads bounded headers. The actual switch rechecks every file under lock.
   if(ticket(prev)!==id)return false;
   manifest(prev,true);
   manifest(app,true);
   return true;
  }catch{return false}
 }
 function status(){
  if(!present(app)){
   const retained=personal?checkPersonalRoot(base):undefined;
   clearance=retained?{id:retained.id,epoch:cardEpoch(base),key:randomUUID(),expires:Date.now()+300000}:undefined;
   return {personal,state:'new' as const,rollback:false,config:undefined,clearKey:clearance?.key};
  }
  const id=ticket(app);
  let connected=false;
  try{lease(base,'connected',true).close();}
  catch(e){if(!(e instanceof Error&&e.message==='INSTALL_BUSY'))throw e;connected=true;}
  const config={mcpServers:{[personal?'aurora_personal':'aurora']:{type:'stdio',command:join(app,'node'),args:['--no-warnings',join(app,entry),'--installed',id]}}};
  return {personal,...(personal?decisionSkill(base,app):{}),hint:connected?undefined:diagnostic(base,id),state:connected?'connected' as const:'waiting' as const,rollback:canRollback(id),config};
 }
 return function manage(op:string,confirm?:string){
  if(op==='status'&&!present(base))return status();
  privateBase(base);
  const recovering=personal&&!!present(switching);
  const guard=lease(base,'program',op!=='status'||recovering);
  const holds:DatabaseSync[]=[];
  try{
   // If the process exited between renames, recover the old verified program.
   // If the new app was already published, finish retiring its predecessor.
   if(recovering&&present(switching)){
    verify(switching,'retiring',true);
    if(!present(app))renameSync(switching,app);
    else{
     verify(app,'installed',true);
     requireSafe(ticket(switching)===ticket(app));
     if(present(prev)){checkPrevious(true);rmSync(prev,{recursive:true})}
     renameSync(switching,prev);
     decisionSkill(base,app,'sync');
    }
    syncPath(base);
   }
   if(op==='status')return status();
   const existing=!!present(app);
   const retained=personal?checkPersonalRoot(base):undefined;
   if(personal&&op==='clear'){
    requireSafe(!existing&&retained&&clearance&&confirm===clearance.key&&clearance.expires>Date.now()&&
     clearance.epoch===cardEpoch(base)&&clearance.id===retained.id);
    const held=inspectWorkBuddySpace(retained.root);
    holds.push(held.lease);
    requireSafe(held.identity.id===retained.id);
    checkClearTree(retained.root,retained.id);
    const backups=join(base,'backups');
    if(present(backups)){
     privateBase(backups);
     for(const name of readdirSync(backups)){
      requireSafe(uuid(name));
      const folder=join(backups,name);
      requireSafe(lstatSync(folder).isDirectory());
      const m=JSON.parse(privateText(join(folder,'manifest.json')));
      requireSafe(m.product===product&&m.workspace===retained.id&&
       readdirSync(folder).every(f=>['manifest.json','receipts.json','records.aurora'].includes(f)&&regular(join(folder,f)).uid===userInfo().uid));
     }
    }
    clearance=undefined;
    invalidateCards(base);
    if(present(backups))rmSync(backups,{recursive:true});
    rmSync(retained.root,{recursive:true});
    rmSync(join(base,'personal'));
    rmSync(join(base,'welcome'),{force:true});
    syncPath(base);
    return status();
   }
   if(personal&&existing&&op==='skill'){
    verify(app,'installed',true);
    decisionSkill(base,app,'sync');
    return status();
   }
   clearance=undefined;
   requireSafe(['install','upgrade','remove','rollback'].includes(op)&&(op==='install')!==existing);
   const rollback=op==='rollback';
   let damaged=false;
   if(existing){
    try{verify(app,op==='upgrade'?'retiring':'installed',personal);}
    catch(e){
     // Never delete a damaged or unrecognized directory. A verified fallback
     // can replace our own identified program while retaining it for recovery.
     if(!rollback)throw e;
     if(personal)manifest(app,true);
     requireSafe(lstatSync(app).isDirectory()&&ticket(app)===ticket(prev));
     damaged=true;
    }
   }
   if(present(prev)){
    if(personal)requireSafe(existing);
    checkPrevious(!rollback);
   }
   if(op==='remove'){
    invalidateCards(base);
    const removed=personal?decisionSkill(base,app,'remove'):undefined;
    // Only the verified program directories are ours. Never remove the profile.
    if(present(prev))rmSync(prev,{recursive:true});
    rmSync(app,{recursive:true});
    return {...status(),...removed};
   }
   if(existing||retained){
    for(const root of new Set([join(base,'space'),...(desktop?[desktop]:[])])){
     if(!present(root))continue;
     try{holds.push(inspectWorkBuddySpace(root).lease);}
     catch{throw Error('INSTALL_BUSY');}
    }
   }
   const from=rollback?prev:source;
   const files=verify(from,rollback?'installed':'source',personal);
   const stage=mkdtempSync(join(base,'stage-'));
   const old=personal&&!damaged?switching:stage+'-original';
   try{
    for(const f of files){
     mkdirSync(dirname(join(stage,f)),{recursive:true,mode:0o700});
     copyFileSync(join(from,f),join(stage,f));
    }
    writeFileSync(join(stage,'installation'),existing?ticket(app):randomUUID(),{mode:0o600,flush:true});
    verify(stage,'installed',personal);
    const probe=spawnSync(join(stage,'node'),['--no-warnings',join(stage,entry),'--probe'],{
     cwd:stage,env:{HOME:stage,PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:12000});
    requireSafe(probe.status===0&&probe.stdout===(personal?'aurora/2/':'aurora/1/')+SCHEMA_VERSION);
    if(existing){
     if(personal)invalidateCards(base);
     renameSync(app,old);
    }
    try{renameSync(stage,app);}
    catch(e){if(existing)renameSync(old,app);throw e;}
    if(existing){
     if(present(prev))rmSync(prev,{recursive:true});
     if(!damaged)renameSync(old,prev);
    }
    if(personal){syncPath(base);decisionSkill(base,app,'sync')}
    return {...status(),damaged};
   }finally{if(present(stage))rmSync(stage,{recursive:true});}
  }finally{for(const hold of holds)hold.close();guard.close();}
 };
}
