import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,realpathSync,readFileSync,writeFileSync,rmSync,existsSync,appendFileSync} from 'node:fs';
import {buildPackage} from '../../scripts/package-workbuddy.mjs';
import {installer} from '../../src/server/workbuddy-install.ts';

test('T07/T08 personal product, protocol and exact inventory are independent', async t=>{
 const home=realpathSync(mkdtempSync(join(tmpdir(),'aurora-package-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 const dir=join(home,'bundle'),base=join(home,'isolated'),path=join(dir,'package.json');
 await buildPackage(dir,process.env.AURORA_TEST_PACKAGE_NODE);
 const manage=await installer(dir,base);
 const bytes=readFileSync(path),meta=JSON.parse(bytes);
 writeFileSync(path,JSON.stringify({...meta,identity:{product:'aurora'}}));
 assert.throws(()=>manage('install'),/PACKAGE_INVALID/);
 assert.equal(meta.format,2);
 assert.equal(meta.identity.product,'workbuddy');
 assert.equal(meta.identity.target,JSON.parse(readFileSync('versions.json')).workbuddy);
 assert.ok(Buffer.byteLength(JSON.stringify(readFileSync(join(dir,'dist/workbuddy/panel.html'),'utf8')))<=63000);
 const contract='contracts/knowledge-delivery/0.1.0/manifest.schema.json';
 for(const change of [{identity:undefined},{identity:{...meta.identity,target:'9.9.9'}},
    {arch:'other'},{runtime:'v0.0.1'},{files:{...meta.files,[contract]:undefined}}]){
  writeFileSync(path,JSON.stringify({...meta,...change}));
  assert.throws(()=>manage('install'),/PACKAGE_INVALID/);
  assert.ok(!existsSync(join(base,'app')));
 }
 writeFileSync(path,bytes);
 const stray=join(dir,'dist/extra');
 writeFileSync(stray,'x');
 assert.throws(()=>manage('install'),/PACKAGE_INVALID/);
 rmSync(stray);
 assert.equal(manage('install').state,'waiting');
 const ticket=readFileSync(join(base,'app/installation'));
 const extra=join(base,'app/dist/extra');
 appendFileSync(extra,'x');
 assert.throws(()=>manage('upgrade'),/PACKAGE_INVALID/);
 assert.deepEqual(readFileSync(join(base,'app/installation')),ticket);
});

test('T07 ZIP verification requires a separate reference and rejects changed bytes',async t=>{
 const {verifyWorkBuddy}=await import('../../scripts/verify-workbuddy.mjs');
 const {buildIdentity}=await import('../../scripts/build-identity.mjs');
 const {fileHash}=await import('../../src/server/build-identity.ts');
 const home=mkdtempSync(join(tmpdir(),'aurora-zip-'));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 const zip=join(home,'fixture.zip');
 writeFileSync(zip,'PK\x05\x06'+'\0'.repeat(18));
 const reference={format:1,identity:buildIdentity('workbuddy'),zipSha256:fileHash(zip),manifestSha256:'f'.repeat(64)};
 assert.equal(verifyWorkBuddy(zip,reference).contents,'not-checked');
 assert.throws(()=>verifyWorkBuddy(zip,{...reference,identity:{...reference.identity,platform:'other'}}),/identity/);
 appendFileSync(zip,'changed');
 assert.throws(()=>verifyWorkBuddy(zip,reference),/ZIP digest/);
});
