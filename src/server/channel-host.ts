import type {LocalActor} from '../shared/root-contracts.ts';
import type {WorkspaceStore} from './storage.ts';
import type {RootCommands} from './root-commands.ts';
import {cloudHost} from './cloud/host.ts';
import {checkLegacyLedger} from './device-eligibility.ts';
import {dispatchOccupancy,retiredDispatch} from './retired-dispatch.ts';

export function mountChannels(store:WorkspaceStore,actor:LocalActor,management:RootCommands,env:NodeJS.ProcessEnv){
 const {rootDir,dataDir,workspace:{id}}=store;
 checkLegacyLedger(rootDir,dataDir,id);
 const cloud=cloudHost(management,id,actor.id,env);
 const legacyBusy=dispatchOccupancy(rootDir,dataDir,id,actor.id);
 management.mailCollaboration.bindDirect(legacyBusy);
 return {cloud,legacy:retiredDispatch(store.mailForActor(actor),management,id,legacyBusy),legacyBusy};
}
