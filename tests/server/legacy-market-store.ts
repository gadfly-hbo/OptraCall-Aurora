// Only synthetic test channels can seed a pre-retirement workspace.
// Reopen via the production Host to verify read-only behavior.
import {openCoreStore} from '../../src/server/core-storage.ts';
import {bindWorkspaceRecords} from '../../src/server/storage.ts';
import {mailRecords} from '../../src/server/agent-mail-store.ts';
import {marketStore} from '../../src/server/market-store.ts';
import type {LocalActor} from '../../src/shared/root-contracts.ts';

export function legacyMarketStore(dir:string){
 const store=openCoreStore(dir,{mail:mailRecords,bind(db,port){
  return {...bindWorkspaceRecords(db,port),market:marketStore(db,port)};
 }});
 return {...store,forActor(actor:LocalActor){
  const commands=store.forActor(actor);
  return {...commands,market:commands.market as ReturnType<typeof marketStore>};
 }};
}
