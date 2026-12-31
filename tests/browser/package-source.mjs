import assert from 'node:assert/strict';
import {cpSync,lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

// One private template for a sequential file. The real installer independently
// verifies the manifest's entire payload on each fresh source and installation.
export function packageSource(seed,build,identity){
 let pending;
 const manifest=dir=>readFileSync(join(dir,'package.json'),'utf8');
 async function prepare(){
  const version=identity();
  await build(seed);
  return {version,original:manifest(seed)};
 }
 return async destination=>{
  const {version,original}=await (pending??=prepare());
  assert.equal(identity(),version,'package inputs changed');
  assert.equal(lstatSync(destination,{throwIfNoEntry:false}),undefined,'destination exists');
  cpSync(seed,destination,{recursive:true,force:false,errorOnExist:true});
  assert.equal(manifest(destination),original,'package manifest changed');
 };
}
