import {dispatchDirectory} from './dispatch-accounts.ts';
import {createAssistantIndex} from './assistant-index.ts';
import {createModelSettings} from './model-settings.ts';
import {openCoreStore,type IndependentStore} from './core-storage.ts';
import {mailRecords} from './agent-mail-store.ts';
import type {RecordBinder} from './root-commands.ts';
import {marketHistory} from './market-store.ts';
import {cloudConnections} from './cloud/connections.ts';
import {provisionStore} from './cloud/provision-store.ts';

export {prepareWorkspaceRoot,StorageInitializationError,validateDatabase} from './core-storage.ts';
export type WorkspaceStore=IndependentStore;

// Legacy independent-app entry. Neither record store starts a session.
export function openWorkspaceStore(dataDir:string):WorkspaceStore {
  return openCoreStore(dataDir,{mail:mailRecords,bind:bindWorkspaceRecords});
}
export const bindWorkspaceRecords:RecordBinder=(db,port)=>{
    const {workspaceId,scope,actor,fail,operation,knowledge,collaboration,contents}=port;
    const owner={workspaceId,scope,actor,fail,operation};
    return {
      assistant:createAssistantIndex(db,owner),
      modelSettings:createModelSettings(db,owner),
      mailCollaboration:collaboration,
      dispatchDirectory:dispatchDirectory(db,owner,contents,()=>mailRecords(db,workspaceId,actor.id).contacts().map(c=>({
       key:c.key,rev:c.rev,name:c.name,email:c.email,note:'',enabled:c.enabled,
      }))),
      market:marketHistory(db,workspaceId,collaboration),
      provision:provisionStore(db,{...owner,knowledge,collaboration}),
      cloud:cloudConnections(db,owner),
    };
};
