import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';
import {readVersionInputs} from './dev-version.mjs';
import {buildIdentity} from './build-identity.mjs';
import {sha256} from '../src/server/build-identity.ts';
import {verifyStandalone} from '../src/server/standalone-build.ts';

export function verifyCandidate(dist,manifest,commit,dirty){
 assert.match(commit,/^[a-f0-9]{40}$/);
 assert.equal(manifest.commit,commit,'build commit differs from checkout');
 assert.equal(manifest.dirty,false,'dirty build');
 assert.equal(dirty,false,'dirty checkout');
 return verifyStandalone(dist,manifest);
}

// Compare a separately retained reference. Even identical bytes confer no release status.
export function compareBuild(local,reference){
 const sameSource=['product','commit','tree','lockSha256'].every(k=>local.identity[k]===reference.identity[k]);
 const sameBuild=sameSource&&isDeepStrictEqual(local.identity,reference.identity);
 const sameBytes=local.artifactSha256===reference.artifactSha256&&isDeepStrictEqual(local.files,reference.files);
 return {sameSource,sameBuild,sameBytes,match:sameBuild&&sameBytes};
}

if(import.meta.main){
 const json=file=>JSON.parse(readFileSync(file,'utf8'));
 const {pkg,lock,targets}=readVersionInputs();
 const identity=buildIdentity('aurora');
 const {commit,tree,node,lockSha256}=identity;
 const manifest=json('dist/build.json');
 const files=verifyCandidate('dist',manifest,commit,identity.dirty);
 assert.deepEqual(manifest.identity,identity,'aurora source, platform or toolchain mismatch');
 assert.equal(pkg.dependencies['@earendil-works/pi-coding-agent'],'1.10.0');
 for(const [name,version] of Object.entries({...pkg.dependencies,...pkg.devDependencies})){
  const path='node_modules/'+name;
  const entry=lock.packages[path];
  assert.equal(entry.version,version,name+' lock mismatch');
  assert.ok(entry.resolved?.startsWith('https://registry.npmjs.org/'+name+'/-/')&&entry.integrity?.startsWith('sha512-'),name+' lock source');
  assert.equal(json(path+'/package.json').version,version,name+' installed version mismatch');
 }
 const artifactSha256=sha256(JSON.stringify(files));
 const result={version:pkg.version,targets,commit,tree,node,lockSha256,identity,files,artifactSha256};
 if(process.argv[2]){
  const comparison=compareBuild(result,json(process.argv[2]));
  console.log(JSON.stringify({...result,comparison},null,2));
  if(!comparison.match)process.exitCode=1;
 }else console.log(JSON.stringify(result,null,2));
}
