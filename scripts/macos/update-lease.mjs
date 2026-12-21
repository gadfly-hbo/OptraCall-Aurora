import {DatabaseSync} from 'node:sqlite';
import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import {generation,regular} from '../../src/server/workspace-generation.ts';
import {originalWorkspaceId} from '../../src/server/core-storage.ts';
import {unsettledDevice} from '../../src/server/device-eligibility.ts';
import {deviceFile} from '../../src/server/agent-mail-private.ts';

const present=path=>lstatSync(path,{throwIfNoEntry:false});
// Also applies when no launcher-managed process was found. A missing receipt
// proves neither release of the root nor termination of an external job.
export function takeUpdateLease(root){
 const file=join(root,'host-lease.sqlite'),uid=process.getuid();
 if(lstatSync(root).uid!==uid||present(file)&&regular(file).uid!==uid||
    root.split('/').some(s=>/^restored-[a-f0-9-]{36}$/i.test(s)))throw Error('Unverified update root.');
 const lease=new DatabaseSync(file);
 try{
  lease.exec('BEGIN IMMEDIATE');
  const {dir}=generation(root);
  const w=present(join(root,'aurora.sqlite'))?originalWorkspaceId(root):undefined;
  if(root!==dir&&(!w||present(join(dir,'host-lease.sqlite'))||originalWorkspaceId(dir)!==w))throw Error('Unverified active generation.');
  for(const base of new Set([root,dir])){
   const mail=deviceFile(base,'devices').get();
   if(present(join(base,'agent-mail-runner','active'))||mail?.current||mail?.recovery||
      w&&unsettledDevice(base,dir,w))throw Error('Outstanding execution requires reconciliation. No update applied.');
  }
  return lease;
 }catch(error){lease.close();throw error;}
}
