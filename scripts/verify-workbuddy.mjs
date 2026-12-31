import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileHash,validIdentity} from '../src/server/build-identity.ts';
import {inspectPersonalPackage} from '../src/server/workbuddy-install.ts';

// A reference must come from a separately retained build. Never select one from the ZIP.
export function verifyWorkBuddy(zip,reference,dir,role){
 assert.equal(reference.format,1,'Unknown ZIP reference');
 assert.ok(validIdentity(reference.identity,'workbuddy'),'WorkBuddy identity mismatch');
 assert.equal(fileHash(zip),reference.zipSha256,'ZIP digest mismatch');
 assert.match(reference.manifestSha256,/^[a-f0-9]{64}$/);
 if(dir!==undefined){
  assert.ok(role==='installed'||role==='source','Expected installed or source');
  const actual=inspectPersonalPackage(dir,role);
  assert.equal(actual.manifestSha256,reference.manifestSha256,'WorkBuddy manifest mismatch');
  assert.deepEqual(actual.identity,reference.identity,'WorkBuddy build mismatch');
 }
 return {zip:'matched',contents:dir===undefined?'not-checked':role,identity:reference.identity};
}

if(import.meta.main){
 const args=process.argv.slice(2);
 assert.ok([2,4].includes(args.length),'Expected ZIP reference.json [source|installed directory]');
 const [zip,path,role,dir]=args;
 const receipt=verifyWorkBuddy(resolve(zip),JSON.parse(readFileSync(path,'utf8')),dir&&resolve(dir),role);
 assert.equal(receipt.identity.dirty,false,'dirty WorkBuddy build');
 console.log(JSON.stringify(receipt));
}
