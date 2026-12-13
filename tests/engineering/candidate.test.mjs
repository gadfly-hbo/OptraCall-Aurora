import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyCandidate} from '../../scripts/verify-candidate.mjs';

test('RELEASE refuses dirty or stale builds, incomplete UI and changed Host/cloud bytes',t=>{
 const root=mkdtempSync(join(tmpdir(),'aurora-release-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const files=['server/main.mjs','cloud/main.mjs','client/index.html','client/app.js','client/app.css'];
 const hash=s=>createHash('sha256').update(s).digest('hex');
 const commit='a'.repeat(40);
 const manifest={commit,dirty:false,hostSha256:hash(files[0]),cloudSha256:hash(files[1]),
  client:Object.fromEntries(files.slice(2).map(f=>[f.slice(7),hash(f)]))};
 for(const dir of ['server','cloud','client'])mkdirSync(join(root,dir));
 for(const f of files)writeFileSync(join(root,f),f);
 const check=(changes={},dirty=false)=>verifyCandidate(root,{...manifest,...changes},commit,dirty);
 assert.equal(check().length,5);
 assert.throws(()=>check({},true),/dirty/);
 assert.throws(()=>check({dirty:true}),/dirty/);
 assert.throws(()=>check({commit:'b'.repeat(40)}),/commit/);
 assert.throws(()=>check({client:{}}),/index.html/);
 for(const f of files){
  writeFileSync(join(root,f),f+'!');
  assert.throws(()=>check(),e=>e.message.includes(f));
  writeFileSync(join(root,f),f);
 }
});
