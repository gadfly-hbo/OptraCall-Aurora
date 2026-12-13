import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

// Use a fixed list. The build inventory must not be able to omit its own checks.
export function verifyCandidate(dist,manifest,commit,dirty){
 assert.match(commit,/^[a-f0-9]{40}$/);
 assert.equal(manifest.commit,commit,'build commit differs from checkout');
 assert.equal(manifest.dirty,false,'dirty build');
 assert.equal(dirty,false,'dirty checkout');
 return [
  ['server/main.mjs',manifest.hostSha256],['cloud/main.mjs',manifest.cloudSha256],
  ...['index.html','app.js','app.css'].map(name=>['client/'+name,manifest.client?.[name]])
 ].map(([file,expected])=>{
  const bytes=readFileSync(join(dist,file));
  const sha256=createHash('sha256').update(bytes).digest('hex');
  assert(bytes.length>0&&sha256===expected,'empty or mismatched '+file);
  return {file,bytes:bytes.length,sha256};
 });
}

if(import.meta.main){
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
 const json=file=>JSON.parse(readFileSync(file,'utf8'));
 const commit=git('rev-parse','HEAD');
 const files=verifyCandidate('dist',json('dist/build.json'),commit,!!git('status','--porcelain','--untracked-files=all'));
 const pkg=json('package.json'),lock=json('package-lock.json');
 assert.equal(pkg.name,'optracall-aurora');
 assert.equal(pkg.version,'0.1.0');
 assert.equal(lock.version,pkg.version);
 assert.equal(lock.packages[''].version,pkg.version);
 assert.equal(pkg.dependencies['@earendil-works/pi-coding-agent'],'1.10.0');
 for(const [name,version] of Object.entries({...pkg.dependencies,...pkg.devDependencies})){
  const path='node_modules/'+name;
  assert.equal(lock.packages[path].version,version,name+' lock mismatch');
  assert.equal(json(path+'/package.json').version,version,name+' installed version mismatch');
 }
 console.log(JSON.stringify({version:pkg.version,commit,tree:git('rev-parse','HEAD^{tree}'),
  node:process.version,lockSha256:createHash('sha256').update(readFileSync('package-lock.json')).digest('hex'),files},null,2));
}
