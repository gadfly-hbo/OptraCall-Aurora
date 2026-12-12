import type {MailDirectory} from '../shared/mail-contracts.ts';
import {ManagementClientError} from './management-api.ts';
import {taskDetail} from './task-api.ts';
export async function readMail(signal:AbortSignal):Promise<MailDirectory> {
 try {
  const response=await fetch('/api/mail',{signal,cache:'no-store'});
  if(!response.ok)throw new ManagementClientError('READ_FAILED');
  const v=await response.json();
  if(v?.contract!=='aurora.mail/1'||typeof v.workspace?.id!=='string'||typeof v.workspace.name!=='string'
   ||v.actor?.kind!=='local'||typeof v.actor.id!=='string'||typeof v.actor.name!=='string'||!Array.isArray(v.threads)
   ||v.threads.some((t:MailDirectory['threads'][number])=>!t||!taskDetail(t.task,v.workspace.id)
    ||!t.attention||!['ready','partial'].includes(t.attention.state)||![t.attention.allIds,t.attention.mineIds].every(ids=>Array.isArray(ids)&&ids.every(id=>typeof id==='string'&&id.length>0&&id.length<1000)&&new Set(ids).size===ids.length)||!t.attention.mineIds.every(id=>t.attention!.allIds.includes(id))
    ||!['ready','unknown','unavailable'].includes(t.collaboration)||typeof t.blocked!=='boolean'||typeof t.waitingLocal!=='boolean'
    ||t.acceptance!==undefined&&!(t.acceptance.state==='unavailable'&&t.acceptance.reviewed===null&&t.acceptance.gaps===null||t.acceptance.state==='ready'&&Number.isSafeInteger(t.acceptance.reviewed)&&t.acceptance.reviewed>=0&&Number.isSafeInteger(t.acceptance.gaps)&&t.acceptance.gaps>=0)
    ||t.deliveries!==undefined&&!(t.deliveries.state==='unavailable'&&t.deliveries.count===null||t.deliveries.state==='ready'&&Number.isSafeInteger(t.deliveries.count)&&t.deliveries.count>=0)
    ||t.recipient!==null&&typeof t.recipient!=='string'))throw new ManagementClientError('INVALID_RESPONSE');
  return v as MailDirectory;
 }catch(error){if(signal.aborted)throw new ManagementClientError('ABORTED');throw error instanceof ManagementClientError?error:new ManagementClientError('NETWORK_ERROR');}
}
