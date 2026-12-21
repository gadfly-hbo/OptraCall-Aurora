import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,readFileSync,readdirSync,renameSync,writeFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';

function workspace(t){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'wb-a-')));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 return root;
}

test('WB-A refuses a live root transaction before creating business storage',async t=>{
 const root=workspace(t);
 const lease=new DatabaseSync(join(root,'host-lease.sqlite'));
 try{
  lease.exec('BEGIN IMMEDIATE');
  const before=readdirSync(root);
  const {openWorkBuddy}=await import('../../src/server/workbuddy-runtime.ts');
  assert.throws(()=>openWorkBuddy(root),/locked|busy/i);
  assert.deepEqual(readdirSync(root),before);
 }finally{lease.close();}
});

test('WB-A preserves foreign, missing, redirected and interrupted workspaces',async t=>{
 const {openWorkBuddy}=await import('../../src/server/workbuddy-runtime.ts');
 const {openWorkspaceStore}=await import('../../src/server/storage.ts');
 const root=workspace(t),foreign=workspace(t);
 const original=openWorkspaceStore(foreign);
 original.close();
 const before=readdirSync(foreign);
 const file=join(foreign,'aurora.sqlite'),bytes=readFileSync(file);
 assert.throws(()=>openWorkBuddy(foreign));
 assert.deepEqual(readdirSync(foreign),before);
 const lease=join(root,'host-lease.sqlite');
 symlinkSync(file,lease);
 assert.throws(()=>openWorkBuddy(root));
 assert.deepEqual(readFileSync(file),bytes);
 const pure=workspace(t),first=openWorkBuddy(pure),id=first.workspace.id;
 await first.close();
 const db=join(pure,'aurora.sqlite');
 renameSync(db,db+'.saved');
 assert.throws(()=>openWorkBuddy(pure));
 assert.ok(!readdirSync(pure).includes('aurora.sqlite'));
 writeFileSync(db,bytes);
 assert.throws(()=>openWorkBuddy(pure));
 assert.deepEqual(readFileSync(db),bytes);
 renameSync(db+'.saved',db);
 writeFileSync(db+'-journal','pending');
 assert.throws(()=>openWorkBuddy(pure));
 assert.equal(readFileSync(db+'-journal','utf8'),'pending');
 rmSync(db+'-journal');
 const again=openWorkBuddy(pure);
 assert.equal(again.workspace.id,id);
 await again.close();
 writeFileSync(join(pure,'aurora-active'),randomUUID());
 assert.throws(()=>openWorkBuddy(pure));
});

test('WB-A rejects a second owner and releases after a failed knowledge write',async t=>{
 const {openWorkBuddy,emptyKnowledgeSnapshot}=await import('../../src/server/workbuddy-runtime.ts');
 const root=workspace(t);
 const first=openWorkBuddy(root);
 const workspaceId=first.workspace.id;
 assert.throws(()=>openWorkBuddy(root),/locked|busy/i);
 const failure=first.confirmKnowledge({workspaceId,id:randomUUID(),operationId:randomUUID(),expectedRevision:0,
  expectedVersion:0,baseVersion:0,snapshot:emptyKnowledgeSnapshot(),reason:''});
 const done=first.close();
 assert.equal(done,first.close());
 await assert.rejects(failure);
 await done;
 writeFileSync(join(root,'.DS_Store'),'finder');
 const next=openWorkBuddy(root);
 try{
  assert.equal(next.workspace.id,workspaceId);
  assert.equal(readFileSync(join(root,'.DS_Store'),'utf8'),'finder');
 }finally{await next.close();}
});

test('WB-A built runtime alone persists tasks and knowledge across processes with no private host',async t=>{
 const {buildWorkBuddy}=await import('../../scripts/build-workbuddy.mjs');
 const dir=workspace(t),root=join(dir,'data');
 const inputs=await buildWorkBuddy(dir);
 assert.ok(inputs.includes('src/server/core-storage.ts'));
 assert.ok(inputs.includes('src/server/root-commands.ts'));
 assert.deepEqual(inputs.filter(x=>/node_modules\/(?:@earendil-works|@mariozechner|react)|src\/client\/|src\/server\/(?:pi\/|local-host\.|storage\.|model-settings\.|channel-host\.|device-host\.|market-(?:store|github)\.|agent-mail-(?:store|execute)\.)/.test(x)),[]);
 const runner=readFileSync('tests/engineering/fixtures/workbuddy-runtime.mjs','utf8');
 function run(stage,prior=''){
  const child=spawnSync(process.execPath,['--no-global-search-paths','--input-type=module','-e',runner,root,stage,prior],
   {cwd:dir,env:{HOME:dir,TMPDIR:dir},encoding:'utf8',timeout:30000});
  assert.equal(child.status,0,child.stderr||String(child.error));
  return child.stdout;
 }
 const {openWorkBuddy}=await import('../../src/server/workbuddy-runtime.ts');
 const receipt=run('create');
 const held=openWorkBuddy(root);
 try{
  run('busy');
  const {startLocalHost}=await import('../../src/server/local-host.ts');
  await assert.rejects(startLocalHost({dataDir:root,port:0,cloudEnvironment:{},modelEnvironment:{}}),/locked/);
 }finally{await held.close();}
 assert.equal(run('read',receipt),receipt);
});

for (const kind of ['unclaimed','foreign-db','preexisting-journal','reopen-journal','reopen-foreign-db']) {
 test('WB-A preserves lease evidence before SQLite opens it: '+kind,async t=>{
  const {openWorkBuddy}=await import('../../src/server/workbuddy-runtime.ts');
  const root=workspace(t),file=join(root,'host-lease.sqlite');
  if(kind.startsWith('reopen-'))await openWorkBuddy(root).close();
  if(kind.endsWith('foreign-db')){
   const db=new DatabaseSync(file);
   try{db.exec('CREATE TABLE foreign_table(x)');}finally{db.close();}
  }else{
   if(!kind.startsWith('reopen-'))writeFileSync(file,'');
   if(kind.endsWith('journal'))writeFileSync(file+'-journal','pending lease evidence');
  }
  const before=readdirSync(root),lease=readFileSync(file);
  let unexpected;
  try{
   assert.throws(()=>{unexpected=openWorkBuddy(root);});
  }finally{await unexpected?.close();}
  assert.deepEqual(readdirSync(root),before);
  assert.deepEqual(readFileSync(file),lease);
  if(kind.endsWith('journal'))assert.equal(readFileSync(file+'-journal','utf8'),'pending lease evidence');
 });
}
