import type {LocalActor} from '../shared/root-contracts.ts';
import type {WorkspaceStore} from './storage.ts';
import type {RootCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {MailTransport} from './agent-mail-transport.ts';
import {cloudHost} from './cloud/host.ts';
import {agentMailHost} from './agent-mail-http.ts';
import {marketHost} from './market-http.ts';
import {checkLegacyLedger,pendingDeviceJob} from './device-eligibility.ts';

// Independent Host only. All active channels use this generation and actor.
export function mountChannels(store:WorkspaceStore,actor:LocalActor,
 management:RootCommands,contents:ContentCommands,env:NodeJS.ProcessEnv,transport?:MailTransport){
 const {rootDir,dataDir,workspace:{id}}=store;
 checkLegacyLedger(rootDir,dataDir,id);
 const cloud=cloudHost(management,id,actor.id,env);
 const mail=agentMailHost(management,contents,store.mailForActor(actor),id,actor.id,rootDir,dataDir,env,transport);
 const market=marketHost(management.market,id,actor.id,env,dataDir,mail);
 const legacyBusy=(task?:string)=>pendingDeviceJob(rootDir,dataDir,id,task);
 management.mailCollaboration.bindDirect(task=>legacyBusy(task)||mail.nativeBusy(task));
 return {cloud,mail,market,legacyBusy};
}
