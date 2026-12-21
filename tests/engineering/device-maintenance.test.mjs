import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {deviceDirectory} from '../../src/server/device-eligibility.ts';
import {startLocalHost} from '../../src/server/local-host.ts';

// #182 supersedes the ping/query/chunk update paths. A retired transport
// must never bind, resume an unfinished transfer or mutate the old ledger.
for(const phase of ['ping','query','chunk'])test('AM10 retirement holds legacy '+phase+' during update',async t=>{
 const dataDir=mkdtempSync(join(realpathSync(tmpdir()),'aurora-transfer-'));
 let host=await startLocalHost({dataDir,port:0,cloudEnvironment:{}});
 const w=host.workspace.id,dir=deviceDirectory(dataDir,dataDir,w);
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 await host.close();mkdirSync(dir,{mode:0o700});
 const file=join(dir,'private.sqlite'),db=new DatabaseSync(file);
 db.exec('CREATE TABLE records(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
 db.prepare('INSERT INTO records VALUES(?,?)').run('old',JSON.stringify({task:'prior',status:phase,attempted:true,acked:false}));
 db.close();
 const before=readFileSync(file);
 host=await startLocalHost({dataDir,port:0,cloudEnvironment:{}});
 for(const action of ['view','send','join','refreshDirectory']){
  const response=await fetch(host.origin+'/api/my-devices',{method:'POST',headers:{
   Origin:host.origin,'Content-Type':'application/json','X-Aurora-Request':'1'
  },body:JSON.stringify({action})});
  assert.equal(response.status,410);
 }
 const update=host.beginUpdate();
 assert.equal(update.ready(),false);update.resume();
 assert.deepEqual(readFileSync(file),before);
});
