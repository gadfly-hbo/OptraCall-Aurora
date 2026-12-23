import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mailVault} from '../../src/server/dispatch-vault.ts';

test('A04 credentials use the actor, generation, account and grant identity, no overwrite or plaintext fallback',async()=>{
 const scope={workspace:randomUUID(),actor:'local:test',generation:'fixture'};
 const id=randomUUID(),grant=randomUUID(),secret=randomBytes(32).toString('hex');
 const data=new Map<string,string>();
 const storage=async(op:'add'|'get'|'delete',key:string,body?:string)=>{
  assert.match(key,/^[0-9a-f]{64}$/);
  if(op==='add'){if(data.has(key))throw Error('duplicate');data.set(key,body!);}
  if(op==='delete')data.delete(key);
  return op==='get'?data.get(key)??null:null;
 };
 const vault=mailVault(scope,storage);
 await vault.add(id,grant,secret);
 assert.ok(await vault.get(id,grant)===secret);
 await assert.rejects(vault.add(id,grant,secret),/^Error: VAULT_UNAVAILABLE$/);
 for(const changed of [{actor:'other'},{workspace:randomUUID()},{generation:'restored'}]){
  assert.equal(await mailVault({...scope,...changed},storage).get(id,grant),null);
 }
 assert.equal(await vault.get(id,randomUUID()),null);assert.equal(await vault.get(randomUUID(),grant),null);
 await vault.remove(id,grant);assert.equal(data.size,0);
 const offline=mailVault(scope,async()=>{throw Error(secret);});
 await assert.rejects(offline.add(id,grant,secret),/^Error: VAULT_UNAVAILABLE$/);
 await assert.rejects(offline.get(id,grant),/^Error: VAULT_UNAVAILABLE$/);
});
