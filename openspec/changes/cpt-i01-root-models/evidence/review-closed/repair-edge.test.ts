import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {openWorkspaceStore,StorageInitializationError} from '/workspace/OptraCall-Aurora/src/server/storage.ts';
import {startLocalHost} from '/workspace/OptraCall-Aurora/src/server/local-host.ts';
import {rootStorageAvailable} from '/workspace/OptraCall-Aurora/src/server/root-commands.ts';
const base='/workspace/scratch/aurora-i01-review-repair';
test('independent repair: availability is read-only and changes on normal close',()=>{
 const dir=mkdtempSync(join(base,'available-')),store=openWorkspaceStore(dir),path=join(dir,'aurora.sqlite'),before=readFileSync(path);
 assert.equal(store.available,true);assert.equal(store.available,true);assert.deepEqual(readFileSync(path),before);
 store.close();assert.equal(store.available,false);store.close();assert.deepEqual(readFileSync(path),before);
});
test('independent repair: poison still denies ready when native close fails; other Host remains healthy',async t=>{
 const host=await startLocalHost({dataDir:mkdtempSync(join(base,'poison-')),port:0});t.after(()=>host.close());
 const other=await startLocalHost({dataDir:mkdtempSync(join(base,'healthy-')),port:0});t.after(()=>other.close());
 const exec=DatabaseSync.prototype.exec,close=DatabaseSync.prototype.close;let affected:DatabaseSync|undefined;
 DatabaseSync.prototype.exec=function(sql:string){exec.call(this,sql);if(sql==='COMMIT'){affected=this;throw new Error('synthetic lost ack');}};
 DatabaseSync.prototype.close=function(){throw new Error('synthetic close failure');};
 try{assert.throws(()=>host.management.createCase({workspaceId:host.workspace.id,operationId:host.management.newOperationId(),name:'合成关闭失败'}),{code:'STORAGE_UNKNOWN'});}
 finally{DatabaseSync.prototype.exec=exec;DatabaseSync.prototype.close=close;}
 assert.ok(affected);t.after(()=>{if(affected?.isOpen)affected.close();});assert.equal(affected.isOpen,true);assert.equal(rootStorageAvailable(affected),false);
 const bad=await fetch(host.origin+'/api/health');assert.equal(bad.status,503);assert.equal(JSON.stringify(await bad.json()).includes('synthetic'),false);
 const good=await fetch(other.origin+'/api/health');assert.equal(good.status,200);assert.equal((await good.json()).storage.state,'ready');
});
test('independent repair: cleanup close failure cannot replace original schema validation error',()=>{
 const dir=mkdtempSync(join(base,'cleanup-'));openWorkspaceStore(dir).close();const path=join(dir,'aurora.sqlite');
 const db=new DatabaseSync(path);db.exec('CREATE TRIGGER review_unexpected AFTER INSERT ON workspaces BEGIN SELECT 1; END');db.close();
 const before=readFileSync(path),close=DatabaseSync.prototype.close;
 DatabaseSync.prototype.close=function(){close.call(this);throw new Error('synthetic cleanup failure');};
 try{assert.throws(()=>openWorkspaceStore(dir),(e:unknown)=>e instanceof StorageInitializationError&&e.message==='Incompatible Aurora database schema.');}
 finally{DatabaseSync.prototype.close=close;}
 assert.deepEqual(readFileSync(path),before);
});
