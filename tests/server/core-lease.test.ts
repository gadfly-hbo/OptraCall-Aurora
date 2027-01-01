import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test,type TestContext} from 'node:test';
import {startLocalHost} from '../../src/server/local-host.ts';
import {openWorkspaceStore} from '../../src/server/storage.ts';

function fixture(t:TestContext){
 const dataDir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-lease-')));
 t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
 return {dataDir,port:0,cloudEnvironment:{},modelEnvironment:{}};
}
async function denied(options:ReturnType<typeof fixture>,reason:RegExp){
 await assert.rejects(async()=>{
  const unexpected=await startLocalHost(options);
  await unexpected.close();
 },reason);
}
const hash=(bytes:string|Buffer)=>createHash('sha256').update(bytes).digest('hex');

test('B07a a foreign root transaction prevents even first initialization',async t=>{
 const opts=fixture(t),root=opts.dataDir;
 const owner=new DatabaseSync(join(root,'host-lease.sqlite'));
 try{
  owner.exec('BEGIN IMMEDIATE');
  const before=readdirSync(root);
  await denied(opts,/locked/);
  assert.deepEqual(readdirSync(root),before);
 }finally{owner.close();}
 const host=await startLocalHost(opts);
 await host.close();
});

test('B07a only a root owner migrates a restored schema and the child cannot be opened as a Host',async t=>{
 const opts=fixture(t),root=opts.dataDir,id=randomUUID(),dir=join(root,'restored-'+id);
 const store=openWorkspaceStore(root),workspace=store.workspace;
 store.close();
 mkdirSync(dir);
 copyFileSync(join(root,'aurora.sqlite'),join(dir,'aurora.sqlite'));
 const db=join(dir,'aurora.sqlite'),old=new DatabaseSync(db);
 old.exec('DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;DROP TABLE memory_links;DROP TABLE memory_versions;DROP TABLE IF EXISTS assistant_preferences;DROP TABLE IF EXISTS assistant_usage;DROP TABLE agent_mail_records; PRAGMA user_version=33');
 old.close();
 writeFileSync(join(root,'aurora-active'),id);
 const before=hash(readFileSync(db)),owner=new DatabaseSync(join(root,'host-lease.sqlite'));
 try{
  owner.exec('BEGIN IMMEDIATE');
  await denied(opts,/locked/);
  assert.equal(hash(readFileSync(db)),before);
  assert.equal(existsSync(join(dir,'backups')),false);
 }finally{owner.close();}
 const host=await startLocalHost(opts);
 try{
  assert.deepEqual(host.workspace,workspace);
  await denied({...opts,dataDir:dir},/generation/i);
  assert.equal(existsSync(join(dir,'host-lease.sqlite')),false);
  assert.equal(readFileSync(join(root,'aurora-active'),'utf8'),id);
 }finally{await host.close();}
 const backups=join(dir,'backups'),names=readdirSync(backups);
 assert.equal(names.length,1);
 const copy=join(backups,names[0]!);
 // VACUUM INTO may change page layout. Verify both digests in the fixed manifest.
 const manifest=JSON.parse(readFileSync(join(copy,'manifest.json'),'utf8'));
 assert.equal(manifest.sourceSchema,33);
 assert.equal(manifest.sourceDatabaseSha256,before);
 assert.equal(manifest.backupDatabaseSha256,hash(readFileSync(join(copy,'aurora.sqlite'))));
 const upgraded=hash(readFileSync(db));
 assert.notEqual(upgraded,before);
 const reopened=await startLocalHost(opts);
 try{assert.deepEqual(reopened.workspace,workspace);}finally{await reopened.close();}
 assert.deepEqual(readdirSync(backups),names);
 assert.equal(hash(readFileSync(db)),upgraded);
});

test('B07a missing original database is not an empty workspace and failed initialization releases the root',async t=>{
 const opts=fixture(t),root=opts.dataDir,db=join(root,'aurora.sqlite');
 const store=openWorkspaceStore(root),workspace=store.workspace;
 store.close();
 renameSync(db,db+'.saved');
 await denied(opts,/missing/i);
 assert.equal(existsSync(db),false);
 renameSync(db+'.saved',db);
 writeFileSync(db+'-journal','unknown');
 await denied(opts,/sidecar/i);
 assert.equal(readFileSync(db+'-journal','utf8'),'unknown');
 renameSync(db+'-journal',db+'.saved-journal');
 const host=await startLocalHost(opts);
 try{assert.deepEqual(host.workspace,workspace);}finally{await host.close();}
});

test('B07a rejected device assembly leaves no listener or root transaction in the same process',async t=>{
 const opts=fixture(t),root=opts.dataDir;
 const host=await startLocalHost(opts),w=host.workspace.id,port=new URL(host.origin).port;
 await host.close();
 const privateDir=join(root,'my-devices-'+hash(JSON.stringify([root,w])).slice(0,24));
 mkdirSync(privateDir,{mode:0o700});
 writeFileSync(join(privateDir,'private.sqlite'),'truncated');
 // Isolate a leaked listener on regression. Reuse both resources before the child exits.
 const probe=spawnSync(process.execPath,['--input-type=module','-e',`
  import assert from 'node:assert/strict';
  import {renameSync} from 'node:fs';
  import {startLocalHost} from './src/server/local-host.ts';
  const [dataDir,port,dir,w]=process.argv.slice(1),opts={dataDir,port:Number(port)};
  await assert.rejects(startLocalHost(opts),/not a database/);
  await assert.rejects(fetch('http://127.0.0.1:'+port+'/api/health'));
  renameSync(dir,dir+'.saved');
  const host=await startLocalHost(opts);
  assert.equal(host.workspace.id,w);
  await host.close();
 `,root,port,privateDir,w],{encoding:'utf8',timeout:15000});
 assert.equal(probe.status,0,probe.stderr);
 assert.equal(readFileSync(join(privateDir+'.saved','private.sqlite'),'utf8'),'truncated');
});

test('B07a the root transaction already excludes a contender at the first business transaction',async t=>{
 const opts=fixture(t),root=opts.dataDir,lock=join(root,'host-lease.sqlite'),db=join(root,'aurora.sqlite');
 const exec=DatabaseSync.prototype.exec;
 const order:string[]=[];
 DatabaseSync.prototype.exec=function(sql:string){
  const result=exec.call(this,sql);
  if(sql==='BEGIN IMMEDIATE'){
   if(this.location()===lock){
    order.push('lease');
    assert.equal(existsSync(db),false);
   }else if(this.location()===db){
    order.push('business');
    const contender=new DatabaseSync(lock);
    try{assert.throws(()=>exec.call(contender,'BEGIN IMMEDIATE'),/locked/);}
    finally{contender.close();}
   }
  }
  return result;
 };
 try{
  const host=await startLocalHost(opts);
  await host.close();
 }finally{DatabaseSync.prototype.exec=exec;}
 assert.deepEqual(order.slice(0,2),['lease','business']);
});

test('B07a unverified child ownership and malformed pointers are preserved before opening',async t=>{
 const opts=fixture(t),root=opts.dataDir,token=randomUUID(),dir=join(root,'restored-'+token);
 const store=openWorkspaceStore(root),workspace=store.workspace;
 store.close();
 mkdirSync(dir);
 copyFileSync(join(root,'aurora.sqlite'),join(dir,'aurora.sqlite'));
 const pointer=join(root,'aurora-active'),child=join(dir,'host-lease.sqlite');
 writeFileSync(pointer,'unknown');
 await denied(opts,/pointer/i);
 assert.equal(readFileSync(pointer,'utf8'),'unknown');
 assert.equal(existsSync(join(root,'aurora.sqlite')),true);
 writeFileSync(pointer,token);
 writeFileSync(child,'unknown');
 await denied(opts,/owner/i);
 assert.equal(readFileSync(child,'utf8'),'unknown');
 renameSync(child,child+'.saved');
 const host=await startLocalHost(opts);
 try{assert.deepEqual(host.workspace,workspace);}finally{await host.close();}
});

test('B07a a restored schema cannot migrate on a foreign, missing or interrupted original identity',async t=>{
 const opts=fixture(t),root=opts.dataDir,token=randomUUID(),dir=join(root,'restored-'+token);
 const db=join(root,'aurora.sqlite'),other=join(dir,'aurora.sqlite'),pointer=join(root,'aurora-active');
 const original=openWorkspaceStore(root),workspace=original.workspace;
 original.close();
 const foreign=openWorkspaceStore(dir);
 assert.notEqual(foreign.workspace.id,workspace.id);
 foreign.close();
 const old=new DatabaseSync(other);
 old.exec('DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;DROP TABLE memory_links;DROP TABLE memory_versions;DROP TABLE IF EXISTS assistant_preferences;DROP TABLE IF EXISTS assistant_usage;DROP TABLE agent_mail_records; PRAGMA user_version=33');
 old.close();
 writeFileSync(pointer,token);
 const before=hash(readFileSync(other)),source=hash(readFileSync(db));
 await denied(opts,/identity/i);
 renameSync(db,db+'.saved');
 await denied(opts,/identity/i);
 assert.equal(existsSync(db),false);
 renameSync(db+'.saved',db);
 writeFileSync(db+'-journal','unknown');
 await denied(opts,/sidecar/i);
 assert.equal(readFileSync(db+'-journal','utf8'),'unknown');
 assert.equal(hash(readFileSync(other)),before);
 assert.equal(hash(readFileSync(db)),source);
 assert.equal(readFileSync(pointer,'utf8'),token);
 assert.equal(existsSync(join(dir,'backups')),false);
 renameSync(db+'-journal',db+'.journal-saved');
 renameSync(pointer,pointer+'.saved');
 const host=await startLocalHost(opts);
 try{assert.deepEqual(host.workspace,workspace);}finally{await host.close();}
});
