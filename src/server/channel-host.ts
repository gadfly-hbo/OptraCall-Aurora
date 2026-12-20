import type {LocalActor} from '../shared/root-contracts.ts';
import type {WorkspaceStore} from './storage.ts';
import type {RootCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {MailTransport} from './agent-mail-transport.ts';
import {cloudHost} from './cloud/host.ts';
import {agentMailHost} from './agent-mail-http.ts';
import {marketHost} from './market-http.ts';
import {deviceHost} from './device-host.ts';

// Independent Host only. All four channels use this generation and actor.
export function mountChannels(store:WorkspaceStore,actor:LocalActor,
 management:RootCommands,contents:ContentCommands,env:NodeJS.ProcessEnv,transport?:MailTransport){
 const {rootDir,dataDir,workspace:{id}}=store;
 const cloud=cloudHost(management,id,actor.id,env);
 const mail=agentMailHost(management,contents,store.mailForActor(actor),id,actor.id,rootDir,dataDir,env,transport);
 const market=marketHost(management.market,id,actor.id,env,dataDir,mail);
 const devices=deviceHost(rootDir,dataDir,id,management,contents,mail);
 return {cloud,mail,market,devices};
}
