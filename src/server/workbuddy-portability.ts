import {randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {userInfo} from 'node:os';
import {join} from 'node:path';
import {createRootCommands} from './root-commands.ts';
import {createContentCommands} from './content-commands.ts';
import {knowledgeNotebook} from './knowledge-notebook.ts';
import {backupHttp} from './backup-http.ts';
import {activate,generation,regular} from './workspace-generation.ts';
import {localDesk} from './workbuddy-desk.ts';
import {DatabaseSync} from 'node:sqlite';
import {SCHEMA_VERSION} from './root-schema.ts';
import {pendingDeviceJob} from './device-eligibility.ts';
import {privateBase,cardEpoch,invalidateCards} from './workbuddy-install.ts';
import type {Proposal} from './workbuddy-panel.ts';
import {openWorkBuddy} from './workbuddy-runtime.ts';
import {checkWorkspaceLocation,inspectWorkBuddySpace} from './workbuddy-workspace.ts';

type Slot='personal'|'desktop';
type Choice={slot:Slot;id:string;generation:string;epoch:string;dev:number;ino:number};
const exists=(p:string)=>!!lstatSync(p,{throwIfNoEntry:false});
const changed=()=>Error('SPACE_CHANGED');

// Only the local confirmation page can select either of these two Host paths.
// Proposals and backup requests cannot supply paths, actors or workspace IDs.
export function portableDesk(base:string,desktop:string,intent:Proposal,installation:string,explicit=false){
 const issued=cardEpoch(base);
 let blocked:Choice|undefined;
 const profile=join(base,'profile-'+installation),selection=join(profile,'selection');
 const personal=join(base,'space'),owner=userInfo();
 const actor={kind:'local' as const,id:'local:'+owner.uid,name:owner.username};
 let selected:Choice|undefined,execute:ReturnType<typeof localDesk>|undefined,backup:ReturnType<typeof backupHttp>|undefined;
 const path=(slot:Slot)=>slot==='personal'?personal:desktop;
 function read():Choice|undefined{
  if(!exists(selection))return;
  const s=regular(selection);
  if(s.uid!==owner.uid||s.mode&0o077||s.size>1024)throw changed();
  const c=JSON.parse(readFileSync(selection,'utf8'));
  if(c===null)return;
  if(!['personal','desktop'].includes(c.slot)||!/^[a-f0-9-]{36}$/.test(c.epoch))throw changed();
  return c;
 }
 function save(choice:Choice|null){
  const tmp=selection+'-'+randomUUID();
  writeFileSync(tmp,JSON.stringify(choice),{flag:'wx',mode:0o600,flush:true});
  renameSync(tmp,selection);
 }
 function valid(){
  if(issued!==cardEpoch(base)||!selected||userInfo().uid!==owner.uid||read()?.epoch!==selected.epoch)throw changed();
  return selected;
 }
 function verify(root:string,expected?:Choice){
  const held=inspectWorkBuddySpace(root);
  if(expected&&(expected.id!==held.identity.id||expected.generation!==held.identity.token||
    expected.dev!==held.identity.dev||expected.ino!==held.identity.ino)){
   held.lease.close();throw changed();
  }
  return held;
 }
 async function run(a:Record<string,unknown>){
  if(a.action==='close')return {};
  if(issued!==cardEpoch(base))throw changed();
  if(a.action==='forget'){
   if(!blocked||blocked.epoch!==read()?.epoch)throw changed();
   invalidateCards(base);save(null);return {};
  }
  if(a.action==='enter'&&!execute){
   privateBase(base);privateBase(profile);
   const last=read();
   blocked=last;
   if(last&&a.slot&&a.slot!==last.slot)throw changed();
   if(!last&&!a.slot&&(explicit||exists(desktop)))return {choose:true,desktop,personal:exists(personal)};
   const slot=last?.slot??a.slot??'personal';
   if(slot!=='personal'&&slot!=='desktop')throw changed();
   const root=path(slot);
   if(!last&&slot==='personal'&&!exists(root)){
    checkWorkspaceLocation(root);
    mkdirSync(root,{mode:0o700});
    await openWorkBuddy(root).close();
   }
   const held=verify(root,last);
   try{
    if(issued!==cardEpoch(base)||read()?.epoch!==last?.epoch)throw changed();
    selected=last??{slot,id:held.identity.id,generation:held.identity.token,dev:held.identity.dev,ino:held.identity.ino,epoch:randomUUID()};
    if(!last)save(selected);
   }finally{held.lease.close();}
   blocked=undefined;
   execute=localDesk(join(profile,selected.epoch),intent,root);
   backup=backupHttp(root);
  }
  const current=valid();
  if(a.action==='disconnect'){
   const held=verify(path(current.slot),current);
   try{valid();invalidateCards(base);save(null);return {};}finally{held.lease.close();}
  }
  const result=await execute!(a);
  if(a.action==='enter'||a.action==='refresh')return {...result,actorId:actor.id,slot:current.slot,root:path(current.slot)};
  return result;
 }
 async function transfer(req:IncomingMessage,res:ServerResponse){
  const c=valid(),root=path(c.slot);
  const held=verify(root,c);
  try{
   const {dir}=generation(root);
   async function drafts(folder:string){
    const db=new DatabaseSync(join(folder,'aurora.sqlite'),{readOnly:true});
    try{
     const files=createContentCommands(db,c.id,actor,folder);
     const commands=createRootCommands(db,c.id,actor,files);
     const notes=await knowledgeNotebook(commands,files,c.id,actor.id).list();
     return notes.drafts.map(({name,revision,base})=>({name,revision,base}));
    }finally{db.close();}
   }
   await backup!(req,res,{w:c.id,actor,dir,previewDetails:async target=>({
    personalDrafts:{current:await drafts(dir),incoming:await drafts(target)},
   }),switchTo:async(target,token)=>{
    valid();
    const file=join(target,'aurora.sqlite'),{dev,ino}=regular(file);
    const db=new DatabaseSync(file,{readOnly:true});
    try{
     if(db.prepare('PRAGMA user_version').get()?.user_version!==SCHEMA_VERSION||pendingDeviceJob(root,target,c.id))throw changed();
    }finally{db.close();}
    invalidateCards(base);
    const durable=activate(root,dir,token);
    try{save({...c,dev,ino,epoch:randomUUID(),generation:token});}
    catch{return false;} // Pointer already published. Require a fresh selection.
    return durable;
   }});
  }finally{held.lease.close();}
 }
 return {run,transfer};
}
