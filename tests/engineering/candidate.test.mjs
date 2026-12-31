import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {compareBuild,verifyCandidate} from '../../scripts/verify-candidate.mjs';
import {banner,buildKey,hostInputs,sha256} from '../../src/server/build-identity.ts';
import {buildAssets,sealAssets} from '../../src/server/standalone-build.ts';

test('T05 refuses dirty, stale or partial builds and verifies actual Host, cloud and UI bytes',t=>{
 const root=mkdtempSync(join(tmpdir(),'aurora-release-')),dist=join(root,'dist');
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const files=['server/main.mjs','cloud/main.mjs','client/index.html','client/app.js','client/app.css'];
 const commit='a'.repeat(40);
 const fields={format:1,product:'aurora',target:'0.2.0',version:'0.2.0-dev.1+gaaaaaaa',
  commit,tree:'b'.repeat(40),sequence:1,source:'main-first-parent',dirty:false,reasons:[],
  platform:process.platform,arch:process.arch,node:process.version,esbuild:'0.28.2',lockSha256:sha256('test')};
 const identity={...fields,buildId:buildKey(fields)};
 for(const f of [...files,...hostInputs.map(f=>'../'+f)]){
  mkdirSync(dirname(join(dist,f)),{recursive:true});
  writeFileSync(join(dist,f),f);
 }
 const assets=buildAssets(dist);
 const host=banner(sealAssets(identity,assets))+'host';
 writeFileSync(join(dist,files[0]),host);
 const manifest={commit,dirty:false,identity,hostSha256:sha256(host),...assets};
 const check=(changes={},dirty=false)=>verifyCandidate(dist,{...manifest,...changes},commit,dirty);
 assert.deepEqual(check().map(f=>f.file),files);
 assert.throws(()=>check({},true),/dirty/);
 assert.throws(()=>check({dirty:true}),/dirty/);
 assert.throws(()=>check({commit:'b'.repeat(40)}),/commit/);
 assert.throws(()=>check({client:{}}),/index.html/);
 assert.throws(()=>check({inputs:{}}),/manifest.schema.json/);
 for(const other of [undefined,{...identity,product:'workbuddy'},{...identity,arch:'wrong'},{...identity,tree:commit}]){
  assert.throws(()=>check({identity:other}),/identity/);
 }
 for(const f of files){
  writeFileSync(join(dist,f),f+'!');
  assert.throws(()=>check(),e=>e.message.includes(f));
  if(f==='client/app.js')assert.throws(()=>check(buildAssets(dist)),/entry or assets/);
  writeFileSync(join(dist,f),f===files[0]?host:f);
 }
 rmSync(join(dist,'client/app.css'));
 assert.throws(()=>check(),/app.css/);
});

test('T06 a matching source alone never confirms a rebuild',()=>{
 const local={identity:{product:'aurora',commit:'a',tree:'b',lockSha256:'c',buildId:'d'},artifactSha256:'e'};
 assert.ok(compareBuild(local,local).match);
 const ref={identity:{...local.identity,buildId:'other'},artifactSha256:'other'};
 assert.deepEqual(compareBuild(local,ref),{sameSource:true,sameBuild:false,sameBytes:false,match:false});
 assert.ok(!compareBuild(local,{...local,artifactSha256:'changed'}).match);
 assert.ok(!compareBuild(local,{...local,identity:{...local.identity,product:'workbuddy'}}).match);
});
