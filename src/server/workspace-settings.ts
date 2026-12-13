import type {DatabaseSync} from 'node:sqlite';
import type {WorkspaceRenameReceipt,WorkspaceSettingsCommands} from '../shared/workspace-hub-contracts.ts';
import type {RootErrorCode} from './root-commands.ts';
interface Port {workspaceId:string;scope(value:unknown):void;uuid(value:unknown):string;text(value:unknown,max?:number,empty?:boolean):string;fail(code:RootErrorCode):never;operation<T extends WorkspaceRenameReceipt>(id:string,request:object,action:()=>T):T}
export function createWorkspaceSettings(db:DatabaseSync,p:Port):WorkspaceSettingsCommands {
 function read(space:string){p.scope(space);const row=db.prepare('SELECT w.*,s.revision FROM workspaces w JOIN workspace_settings s ON s.workspace_id=w.id WHERE w.id=?').get(space);if(!row)p.fail('NOT_FOUND');return {contract:'aurora.workspace-preferences/1' as const,workspace:{id:String(row.id),name:String(row.name),createdAt:String(row.created_at)},revision:Number(row.revision)};}
 return {read,rename(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==4||Object.keys(value).some(k=>!['workspaceId','operationId','expectedRevision','name'].includes(k)))p.fail('INVALID_INPUT');
  const input=structuredClone(value);p.scope(input.workspaceId);p.uuid(input.operationId);const name=p.text(input.name,200).trim();if(!name||name.includes('\u0000')||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1)p.fail('INVALID_INPUT');
  return p.operation(input.operationId,{action:'workspace-rename',input},()=>{
   const before=read(input.workspaceId);if(before.revision!==input.expectedRevision)p.fail('REVISION_CONFLICT');const changed=name!==before.workspace.name;
   if(changed){if(before.revision===Number.MAX_SAFE_INTEGER)p.fail('INVALID_STATE');const updated=db.prepare('UPDATE workspace_settings SET revision=revision+1 WHERE workspace_id=? AND revision=?').run(input.workspaceId,input.expectedRevision);if(updated.changes!==1)p.fail('REVISION_CONFLICT');db.prepare('UPDATE workspaces SET name=? WHERE id=?').run(name,input.workspaceId);}
   const after=read(input.workspaceId);return {...after,contract:'aurora.workspace-rename/1',operationId:input.operationId,expectedRevision:input.expectedRevision,changed} as WorkspaceRenameReceipt;
  });
 }};
}
