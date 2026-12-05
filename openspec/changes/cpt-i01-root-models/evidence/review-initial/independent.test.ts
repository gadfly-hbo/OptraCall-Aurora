import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openWorkspaceStore } from '/workspace/OptraCall-Aurora/src/server/storage.ts';
import { createRootCommands, RootCommandError } from '/workspace/OptraCall-Aurora/src/server/root-commands.ts';
import { startLocalHost } from '/workspace/OptraCall-Aurora/src/server/local-host.ts';
import { WORKSPACE_SCHEMA } from '/workspace/OptraCall-Aurora/src/server/root-schema.ts';

const base = '/workspace/scratch/aurora-i01-review';
const actor = {kind:'local' as const, id:'review-synthetic-actor', name:'合成复核人'};
const err = (code: string) => (e: unknown) => e instanceof RootCommandError && e.code === code;
function setup(t: {after(fn:()=>void):void}) {
  const dir = mkdtempSync(join(base, 'fixture-'));
  const store = openWorkspaceStore(dir); t.after(()=>store.close());
  const c = store.forActor(actor), w = store.workspace.id;
  return {dir,store,c,w, input:(name='合成根')=>({workspaceId:w, operationId:randomUUID(), name})};
}

test('independent: all roots default completely, immutable creator snapshot and null/owner chains', t=>{
  const {store,c,w,input}=setup(t);
  const mutable={...actor}; const other=store.forActor(mutable); mutable.name='changed after capability';
  const root=other.createCase(input()); assert.deepEqual(root.creator,actor);
  assert.deepEqual([root.background,root.expectedOutcome,root.priority,root.status,root.round],['','','normal','active',1]);
  const a=c.createCase({...input(),owner:null});
  const p=c.createProject({...input(),caseId:a.id});
  assert.deepEqual(p.owner,actor); assert.equal(p.dueDate,null); assert.equal(p.scope,'');
  const manual={kind:'person' as const,name:actor.name};
  const p2=c.createProject({...input(),caseId:a.id,owner:manual,dueDate:'2028-02-29'});
  const task=c.createTask({...input(),caseId:a.id,projectId:p2.id});
  assert.deepEqual(task.owner,manual); assert.equal(task.status,'draft'); assert.equal(task.summary,''); assert.equal(task.purpose,'');
  assert.equal(c.createTask({...input(),caseId:a.id,owner:null}).owner,null);
  assert.notEqual(a.id,p.id); assert.notEqual(p.id,task.id); assert.equal(c.list('case',w).length,2);
});

test('independent: create commands reject hidden authority/status fields and maintain parent guard with explicit owner',t=>{
  const {c,dir,w,input}=setup(t); const a=c.createCase(input()); const p=c.createProject({...input(),caseId:a.id});
  const db=new DatabaseSync(join(dir,'aurora.sqlite')); t.after(()=>db.close());
  for(const extra of [{actor},{creator:actor},{id:randomUUID()},{code:'T-000001'},{revision:1},{status:'ready'},{executor:'x'},{sessionFile:'/fake'}]) {
    assert.throws(()=>c.createTask({...input(),caseId:a.id,...extra}),err('INVALID_INPUT'));
  }
  for(const dueDate of ['2026-2-01','2026-02-29','2028-02-30','2026-13-01','2026-00-01','2026-01-00']) {
    assert.throws(()=>c.createProject({...input(),caseId:a.id,dueDate}),err('INVALID_INPUT'));
  }
  assert.throws(()=>c.createProject({...input(),caseId:a.id,workspaceId:randomUUID()}),err('FORBIDDEN'));
  db.prepare("UPDATE projects SET status='closed' WHERE id=?").run(p.id);
  assert.throws(()=>c.createTask({...input(),caseId:a.id,projectId:p.id,owner:actor}),err('PARENT_CLOSED'));
  assert.equal(c.list('task',w).length,0);
});

test('independent: all immutable identity fields and composite FKs have database enforcement',t=>{
  const {c,dir,input}=setup(t); const a=c.createCase(input()), b=c.createCase(input());
  const p=c.createProject({...input(),caseId:a.id}), task=c.createTask({...input(),caseId:b.id});
  const db=new DatabaseSync(join(dir,'aurora.sqlite')); t.after(()=>db.close()); db.exec('PRAGMA foreign_keys=ON');
  for(const table of ['cases','projects','tasks']) {
    for(const col of ['id','workspace_id','code','creator_id','creator_name','created_at']) {
      assert.throws(()=>db.exec(`UPDATE ${table} SET ${col}=${col}`),/immutable root identity/);
    }
    assert.throws(()=>db.exec(`DELETE FROM ${table}`),/formal roots cannot be deleted/);
  }
  assert.throws(()=>db.prepare('UPDATE tasks SET project_id=? WHERE id=?').run(p.id,task.id),/FOREIGN KEY/);
  assert.throws(()=>db.prepare('UPDATE cases SET name=? WHERE id=?').run(' ',a.id),/CHECK/);
  assert.throws(()=>db.prepare('UPDATE tasks SET status=? WHERE id=?').run('invented',task.id),/CHECK/);
  assert.throws(()=>db.prepare('UPDATE tasks SET owner_json=? WHERE id=?').run('{bad',task.id),/CHECK/);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
});

test('independent: Project and Task CAS reject stale values, preserve frozen input and replay exact old result after reopen',t=>{
  const {c,store,dir,w,input}=setup(t); const a=c.createCase(input()), p=c.createProject({...input(),caseId:a.id}), task=c.createTask({...input(),caseId:a.id});
  const second=openWorkspaceStore(dir); t.after(()=>second.close()); const d=second.forActor(actor);
  for(const [kind,root] of [['project',p],['task',task]] as const) {
    const request=Object.freeze({...input('first rename'),id:root.id,expectedRevision:1});
    const updated=c.rename(kind,request);
    const stale=Object.freeze({...input('stale value'),id:root.id,expectedRevision:1});
    assert.throws(()=>d.rename(kind,stale),(e:unknown)=>err('REVISION_CONFLICT')(e)&& (e as RootCommandError).current?.name==='first rename');
    assert.equal(stale.name,'stale value');
    const n=c.events(w,a.id).length;
    assert.deepEqual(d.rename(kind,{...input('first rename'),id:root.id,expectedRevision:2}),updated);
    assert.equal(c.events(w,a.id).length,n);
    const latest=c.rename(kind,{...input('latest'),id:root.id,expectedRevision:2}); assert.equal(latest.revision,3);
    assert.deepEqual(d.rename(kind,request),updated);
    assert.throws(()=>d.rename(kind,{...request,name:'different payload'}),err('OPERATION_CONFLICT'));
  }
  second.close(); store.close(); const reopen=openWorkspaceStore(dir); t.after(()=>reopen.close());
  assert.equal(reopen.forActor(actor).get('task',w,task.id).revision,3);
});

test('independent: operation digest freezes kind, target, owner choice and actor; read does not add events or receipts',t=>{
  const {c,store,dir,w,input}=setup(t); const request=input('same request'); const a=c.createCase(request);
  const db=new DatabaseSync(join(dir,'aurora.sqlite')); t.after(()=>db.close());
  const count=()=>db.prepare('SELECT (SELECT count(*) FROM root_operations) AS ops,(SELECT count(*) FROM root_events) AS events').get();
  const before=count();
  assert.deepEqual(c.createCase({...request}),a);
  assert.throws(()=>c.createCase({...request,owner:null}),err('OPERATION_CONFLICT'));
  assert.throws(()=>c.createProject({...request,caseId:a.id}),err('OPERATION_CONFLICT'));
  assert.throws(()=>store.forActor({...actor,id:'different'}).createCase(request),err('OPERATION_CONFLICT'));
  c.get('case',w,a.id); c.list('case',w); c.events(w,a.id); assert.deepEqual(count(),before);
});

test('independent: rename event failure rolls back name, revision, time and receipt on all three roots',t=>{
  const {c,dir,w,input}=setup(t); const a=c.createCase(input()),p=c.createProject({...input(),caseId:a.id}),task=c.createTask({...input(),caseId:a.id,projectId:p.id});
  const db=new DatabaseSync(join(dir,'aurora.sqlite')); t.after(()=>db.close());
  const beforeEvents=c.events(w,a.id);
  db.exec("CREATE TRIGGER review_failure BEFORE INSERT ON root_events BEGIN SELECT RAISE(ABORT,'review-failed-event'); END");
  for(const [kind,root] of [['case',a],['project',p],['task',task]] as const) {
    const req={...input('failed rename'),id:root.id,expectedRevision:1};
    assert.throws(()=>c.rename(kind,req),/review-failed-event/);
    assert.deepEqual(c.get(kind,w,root.id),root);
    assert.equal(db.prepare('SELECT id FROM root_operations WHERE id=?').get(req.operationId),undefined);
  }
  assert.deepEqual(c.events(w,a.id),beforeEvents);
  db.exec('DROP TRIGGER review_failure');
  assert.equal(c.createTask({...input(),caseId:a.id}).code,'T-000002');
});

test('independent: history keeps occurrence Project after later same-Case reorganization',t=>{
  const {c,dir,w,input}=setup(t); const a=c.createCase(input()), p=c.createProject({...input(),caseId:a.id}), q=c.createProject({...input(),caseId:a.id});
  const task=c.createTask({...input(),caseId:a.id,projectId:p.id});
  const db=new DatabaseSync(join(dir,'aurora.sqlite')); t.after(()=>db.close()); db.exec('PRAGMA foreign_keys=ON');
  db.prepare('UPDATE tasks SET project_id=? WHERE id=?').run(q.id,task.id); // synthetic future organization fixture only
  c.rename('task',{...input('renamed after move'),id:task.id,expectedRevision:1});
  const history=c.events(w,a.id).filter(e=>e.taskId===task.id);
  assert.equal(history.find(e=>e.revision===1)?.projectId,p.id);
  assert.equal(history.find(e=>e.revision===2)?.projectId,q.id);
  assert.equal(new Set(history.map(e=>e.id)).size,2);
});

test('independent: COMMIT success with lost acknowledgement quarantines every existing read/write and durable replay is exact',t=>{
  const {c,store,dir,w,input}=setup(t); const a=c.createCase(input()); store.close();
  const db=new DatabaseSync(join(dir,'aurora.sqlite')); db.exec('PRAGMA foreign_keys=ON');
  const x=createRootCommands(db,w,actor),y=createRootCommands(db,w,actor),exec=db.exec.bind(db);
  db.exec=(sql:string)=>{exec(sql);if(sql==='COMMIT')throw new Error('lost synthetic ack');};
  const req={...input('unknown rename'),id:a.id,expectedRevision:1};
  assert.throws(()=>x.rename('case',req),err('STORAGE_UNKNOWN'));
  for(const check of [()=>y.get('case',w,a.id),()=>y.list('case',w),()=>y.events(w,a.id),()=>y.createCase(input()),()=>y.rename('case',req)]) assert.throws(check,err('STORAGE_UNKNOWN'));
  const reopen=openWorkspaceStore(dir); t.after(()=>reopen.close()); const z=reopen.forActor(actor),receipt=z.rename('case',req);
  assert.equal(receipt.revision,2); assert.equal(z.list('case',w).length,1); assert.equal(z.events(w,a.id).length,2);
});

test('independent: failed COMMIT and failed ROLLBACK stay unknown; closing rolls back and reopening performs no work itself',t=>{
  const {store,dir,w,input}=setup(t);store.close();const db=new DatabaseSync(join(dir,'aurora.sqlite'));db.exec('PRAGMA foreign_keys=ON');
  const x=createRootCommands(db,w,actor),exec=db.exec.bind(db);
  db.exec=(sql:string)=>{if(sql==='COMMIT'||sql==='ROLLBACK')throw new Error('synthetic IO failure');exec(sql);};
  assert.throws(()=>x.createCase(input()),err('STORAGE_UNKNOWN'));assert.equal(db.isOpen,false);
  const reopen=openWorkspaceStore(dir);t.after(()=>reopen.close());assert.equal(reopen.forActor(actor).list('case',w).length,0);
  const inspect=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});t.after(()=>inspect.close());
  for(const table of ['root_operations','root_events','root_counters'])assert.equal(inspect.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n,0);
});

test('independent: v1 valid custom metadata survives upgrade; populated v2 reopen stays byte-identical',t=>{
  const dir=mkdtempSync(join(base,'upgrade-')),path=join(dir,'aurora.sqlite'),id=randomUUID();
  const db=new DatabaseSync(path);db.exec(WORKSPACE_SCHEMA);db.exec('PRAGMA application_id=1096110657;PRAGMA user_version=1');
  db.prepare('INSERT INTO workspaces VALUES(1,?,?,?)').run(id,'合成工作空间','2026-12-01T12:34:56.000Z');db.close();
  const store=openWorkspaceStore(dir);assert.equal(store.workspace.id,id);assert.equal(store.workspace.name,'合成工作空间');
  const c=store.forActor(actor);c.createCase({workspaceId:id,operationId:randomUUID(),name:'合成数据'});store.close();
  const before=readFileSync(path);const reopen=openWorkspaceStore(dir);reopen.close();assert.deepEqual(readFileSync(path),before);
});

test('independent: real Host/HTTP expose schema2 reads only and no product page, with reads byte-preserving',async t=>{
  const dir=mkdtempSync(join(base,'host-'));const host=await startLocalHost({dataDir:dir,port:0});t.after(()=>host.close());
  const c=host.management,w=host.workspace.id,a=c.createCase({workspaceId:w,operationId:c.newOperationId(),name:'合成Host对象'});
  assert.match(a.creator.id,/^local:/);const before=readFileSync(join(dir,'aurora.sqlite'));
  const health=await fetch(host.origin+'/api/health').then(r=>r.json());assert.equal(health.storage.schemaVersion,2);
  assert.equal(health.integrations.pi.state,'not_connected');assert.equal(health.integrations.semantica.state,'not_connected');
  for(const path of ['/','/api/cases','/api/projects','/api/tasks'])assert.equal((await fetch(host.origin+path)).status,404);
  for(const method of ['POST','PATCH','DELETE'])assert.equal((await fetch(host.origin+'/api/tasks',{method,body:'{}'})).status,405);
  assert.deepEqual(readFileSync(join(dir,'aurora.sqlite')),before);
});
