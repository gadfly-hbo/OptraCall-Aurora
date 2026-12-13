import type {DatabaseSync} from 'node:sqlite';
import {validValues,type LocalSettings,type SaveSettings,type SettingsReceipt} from '../shared/local-settings.ts';
import type {RootErrorCode} from './root-commands.ts';

interface Port {
  actor:{id:string};
  scope(value:unknown):void;
  fail(code:RootErrorCode):never;
  operation<T extends SettingsReceipt>(id:string,request:object,action:()=>T):T;
}
export function createLocalSettings(db:DatabaseSync,p:Port) {
  const actorId=p.actor.id;
  function read(workspaceId:string):LocalSettings {
    p.scope(workspaceId);
    const row=db.prepare('SELECT * FROM local_settings WHERE workspace_id=? AND actor_id=?').get(workspaceId,actorId);
    const identity={contract:'aurora.local-settings/1' as const,workspaceId,actorId};
    if(!row)return {...identity,assistant:'',recipient:'',channel:'copy',revision:0,savedAt:null};
    const values={assistant:row.assistant,recipient:row.recipient,channel:row.channel};
    if(!validValues(values))return p.fail('INVALID_STATE');
    return {...identity,...values,revision:Number(row.revision),savedAt:String(row.saved_at)};
  }
  function save(input:SaveSettings):SettingsReceipt {
    if(!input || typeof input!=='object' || Array.isArray(input) ||
       Object.keys(input).sort().join()!=='actorId,assistant,channel,expectedRevision,operationId,recipient,workspaceId' ||
       input.actorId!==actorId || !validValues(input) || !Number.isSafeInteger(input.expectedRevision) ||
       input.expectedRevision<0 || input.expectedRevision>=Number.MAX_SAFE_INTEGER)p.fail('INVALID_INPUT');
    const {workspaceId,operationId,assistant,recipient,channel,expectedRevision}=input;
    p.scope(workspaceId);
    return p.operation(operationId,{action:'save-local-settings',input},()=>{
      if(read(workspaceId).revision!==expectedRevision)p.fail('REVISION_CONFLICT');
      db.prepare(`INSERT INTO local_settings(workspace_id,actor_id,assistant,recipient,channel,revision,saved_at)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT(workspace_id,actor_id) DO UPDATE SET
        assistant=excluded.assistant,recipient=excluded.recipient,channel=excluded.channel,
        revision=excluded.revision,saved_at=excluded.saved_at`)
        .run(workspaceId,actorId,assistant,recipient,channel,expectedRevision+1,new Date().toISOString());
      return {...read(workspaceId),operationId};
    });
  }
  return {read,save};
}
