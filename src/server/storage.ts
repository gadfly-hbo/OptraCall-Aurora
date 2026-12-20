import {createAssistantIndex} from './assistant-index.ts';
import {createModelSettings} from './model-settings.ts';
import {openCoreStore,type IndependentStore} from './core-storage.ts';
import {mailRecords} from './agent-mail-store.ts';
import {marketStore} from './market-store.ts';
import {cloudConnections} from './cloud/connections.ts';
import {provisionStore} from './cloud/provision-store.ts';

export {prepareWorkspaceRoot,StorageInitializationError,validateDatabase} from './core-storage.ts';
export type WorkspaceStore=IndependentStore;

// Legacy independent-app entry. Neither record store starts a session.
export function openWorkspaceStore(dataDir:string):WorkspaceStore {
  return openCoreStore(dataDir,{mail:mailRecords,bind(db,port){
    const {workspaceId,scope,actor,fail,operation,knowledge,deliveries,collaboration,contents}=port;
    const owner={workspaceId,scope,actor,fail,operation};
    return {
      assistant:createAssistantIndex(db,owner),
      modelSettings:createModelSettings(db,owner),
      mailCollaboration:collaboration,
      market:marketStore(db,{workspaceId,actor,collaboration,contents,deliveries,fail}),
      provision:provisionStore(db,{...owner,knowledge,collaboration}),
      cloud:cloudConnections(db,owner),
    };
  }});
}
