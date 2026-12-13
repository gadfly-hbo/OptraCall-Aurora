import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readFileSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startLocalHost} from '../../src/server/local-host.ts';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {hasExpectedSchema} from '../../src/server/root-schema.ts';

test('O03 only personal local settings persist, compare revisions and resolve the exact original operation',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-olo-'));
 let h=await startLocalHost({dataDir:dir,port:0});
 t.after(async()=>{await h.close();rmSync(dir,{recursive:true,force:true});});
 const path='/api/workspace/local-settings',read=()=>fetch(h.origin+path);
 const post=(v:object)=>fetch(h.origin+path,{method:'POST',headers:{Origin:h.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(v)});
 const response=await read();assert.equal(response.status,200);
 const first=await response.json();assert.equal(first.workspaceId,h.workspace.id);assert.equal(first.revision,0);assert.equal(first.savedAt,null);
 const input={workspaceId:h.workspace.id,actorId:first.actorId,operationId:randomUUID(),expectedRevision:0,assistant:'晴空',recipient:'资料组',channel:'manual'};
 for(const x of [{actorId:'local:unknown'},{workspaceId:randomUUID()},{channel:'market'},{recipient:'a'.repeat(201)},{assistant:'\0'},{credential:'forbidden'},{expectedRevision:-1}])assert.ok((await post({...input,...x})).status>=400);
 assert.deepEqual(await (await read()).json(),first);
 const saved=await (await post(input)).json();assert.equal(saved.operationId,input.operationId);assert.equal(saved.revision,1);assert.equal(saved.recipient,'资料组');assert.ok(Date.parse(saved.savedAt)>0);
 assert.equal((await post({...input,assistant:''})).status,409);
 assert.equal((await post({...input,operationId:randomUUID()})).status,409);
 const next={...input,expectedRevision:1,operationId:randomUUID(),channel:'copy',recipient:''};
 assert.equal((await post(next)).status,200);
 await h.close();h=await startLocalHost({dataDir:dir,port:0});
 assert.deepEqual(await (await post(input)).json(),saved);
 assert.deepEqual((await (await fetch(h.origin+'/api/operations/'+input.operationId)).json()).item,saved);
 const latest=await (await read()).json();assert.equal(latest.assistant,'晴空');assert.equal(latest.recipient,'');assert.equal(latest.channel,'copy');assert.equal(latest.revision,2);
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 try{
  db.exec("CREATE TRIGGER reject_save BEFORE UPDATE ON local_settings BEGIN SELECT RAISE(ABORT,'private detail');END;");
  const failed={...next,expectedRevision:2,operationId:randomUUID(),recipient:'保留'};
  const error=await post(failed);assert.ok(error.status>=400);assert.doesNotMatch(await error.text(),/private detail|保留/);
  assert.deepEqual(await (await read()).json(),latest);assert.equal(h.management.operationResult(input.workspaceId,failed.operationId),null);
  db.exec('DROP TRIGGER reject_save');assert.equal((await post(failed)).status,200);
 }finally{db.close();}
});

test('O06 populated main v25 upgrades once without changing old rows or receipts, actor preferences stay separate',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-olo25-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const base=new URL('../fixtures/aurora-v24/',import.meta.url);cpSync(new URL('contents',base),join(dir,'contents'),{recursive:true});
 const file=join(dir,'aurora.sqlite'),db=new DatabaseSync(file);
 db.exec(readFileSync(new URL('database.sql',base),'utf8'));db.exec(readFileSync(new URL('../olocal-v25.sql',base),'utf8'));
 assert.ok(hasExpectedSchema(db,25));
 const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
 const read=(conn:DatabaseSync)=>tables.map(r=>conn.prepare('SELECT * FROM "'+r.name+'"').all());
 const before=read(db);assert.equal(before.length,85);db.close();
 openWorkspaceStore(dir).close();
 const check=new DatabaseSync(file,{readOnly:true});try{
  assert.equal(check.prepare('PRAGMA user_version').get()!.user_version,26);assert.ok(hasExpectedSchema(check,26));
  assert.deepEqual(read(check),before);assert.deepEqual(check.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{check.close();}
 const store=openWorkspaceStore(dir);t.after(()=>store.close());
 const actor=JSON.parse(readFileSync(new URL('fixture.json',base),'utf8')).actor,w=store.workspace.id;
 const a=store.forActor(actor),b=store.forActor({...actor,id:'local:98765'}),operationId=randomUUID();
 a.localSettings.save({workspaceId:w,actorId:actor.id,expectedRevision:0,operationId,assistant:'',recipient:'内部协作',channel:'manual'});
 assert.equal(b.localSettings.read(w).recipient,'');assert.equal(b.operationResult(w,operationId),null);
});

test('O06 real SQLite full and read-only faults leave previous settings intact and no partial receipt',async t=>{
 const {createRootCommands}=await import('../../src/server/root-commands.ts');
 const dir=mkdtempSync(join(tmpdir(),'aurora-olo-full-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const s=openWorkspaceStore(dir),workspaceId=s.workspace.id,actor={kind:'local' as const,id:'local:9876',name:'本地测试'};s.close();
 const file=join(dir,'aurora.sqlite'),db=new DatabaseSync(file);
 const commands=createRootCommands(db,workspaceId,actor);
 db.exec('VACUUM');const size=db.prepare('PRAGMA page_count').get()!.page_count;db.exec('PRAGMA max_page_count='+size);
 let saved=commands.localSettings.read(workspaceId),failed;
 try{
  for(let n=0;n<100;n++){
   const input={actorId:actor.id,workspaceId,operationId:randomUUID(),expectedRevision:saved.revision,assistant:'助手',recipient:'文'.repeat(195)+n,channel:'manual' as const};
   try{commands.localSettings.save(input);saved=commands.localSettings.read(workspaceId);}
   catch(e){assert.match(String(e),/full|STORAGE_UNKNOWN/i);failed=input;break;}
  }
 }finally{if(db.isOpen)db.close();}
 assert.ok(failed);
 const ro=new DatabaseSync(file,{readOnly:true});
 try{
  const c=createRootCommands(ro,workspaceId,actor);
  assert.deepEqual(c.localSettings.read(workspaceId),saved);assert.equal(c.operationResult(workspaceId,failed.operationId),null);
  assert.throws(()=>c.localSettings.save(failed),/readonly|STORAGE_UNKNOWN/i);
 }finally{if(ro.isOpen)ro.close();}
 const recovered=openWorkspaceStore(dir);t.after(()=>recovered.close());const c=recovered.forActor(actor);
 assert.equal(c.operationResult(workspaceId,failed.operationId),null);
 assert.equal(c.localSettings.save(failed).revision,saved.revision+1);
});
