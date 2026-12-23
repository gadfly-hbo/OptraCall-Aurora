import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

test('B09 isolated source closure handles delivery, acceptance, knowledge reuse and restore without channel executors',t=>{
 // Observe real Node resolution, then copy only the sources in the measured closure.
 const result=spawnSync(process.execPath,['--input-type=module','-e',`
  import {registerHooks} from 'node:module';
  const seen=new Set();
  registerHooks({resolve(name,ctx,next){
   const r=next(name,ctx);
   seen.add(r.url);
   return r;
  }});
  await import('./src/server/core-storage.ts');
  await import('./src/server/backup-archive.ts');
  console.log(JSON.stringify([...seen]));
 `],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 const loaded=JSON.parse(result.stdout);
 assert.ok(loaded.some(url=>url.endsWith('/backup-snapshot.ts')));
 assert.deepEqual(loaded.filter(url=>/node:(child_process|net|https?)$|\/src\/client\/|\/server\/(pi\/|local-host\.|model-settings\.|market-(github|store)\.|device-host\.|channel-host\.)/.test(url)),[]);

 const dir=realpathSync(mkdtempSync(join(tmpdir(),'core-integration-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 for(const url of loaded){
  if(url.startsWith('node:'))continue;
  const path=relative(process.cwd(),fileURLToPath(url));
  if(path.startsWith('node_modules/'))continue;
  assert.match(path,/^src\/(server|shared)\/.+\.ts$/);
  cpSync(path,join(dir,path));
 }
 const contract='contracts/knowledge-delivery/0.1.0';
 cpSync(contract,join(dir,contract),{recursive:true});
 const packages=new Set();
 function copy(name){
  if(packages.has(name))return;
  const path=resolve('node_modules',name);
  const pkg=JSON.parse(readFileSync(join(path,'package.json'),'utf8'));
  packages.add(name);
  cpSync(path,join(dir,'node_modules',name),{recursive:true,filter:file=>!file.endsWith('/node_modules')});
  for(const dep of Object.keys(pkg.dependencies??{}))copy(dep);
 }
 // Receipt checks need the same Markdown lexer in an isolated source tree.
 for(const name of ['ajv','ajv-formats','yaml','yauzl','marked','marked-cjk-friendly'])copy(name);
 writeFileSync(join(dir,'package.json'),'{"type":"module"}');
 cpSync('tests/engineering/fixtures/core-roundtrip.mjs',join(dir,'run.mjs'));
 for(const phase of ['create','reopen']){
  const child=spawnSync(process.execPath,['--no-global-search-paths','run.mjs',phase],{
   cwd:dir,env:{HOME:dir,TMPDIR:dir},encoding:'utf8',timeout:30000
  });
  assert.equal(child.status,0,child.stderr||String(child.error));
  const data=JSON.parse(child.stdout);
  assert.equal(data.phase,phase);
  // Declared but lazy dependencies need not load. Match actual resolution in both environments.
  const used=loaded.filter(url=>url.includes('/node_modules/')).map(url=>url.split('/node_modules/').at(-1).split('/')[0]);
  assert.deepEqual(data.packages,[...new Set(used)].sort());
  console.log('B09',child.stdout.trim());
 }
});
