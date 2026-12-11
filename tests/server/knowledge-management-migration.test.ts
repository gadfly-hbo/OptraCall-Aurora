import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync,cpSync,readdirSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createHash} from 'node:crypto';
import {openWorkspaceStore} from '../../src/server/storage.ts';
const fixture=new URL('../fixtures/aurora-v18/',import.meta.url),meta=JSON.parse(readFileSync(new URL('fixture.json',fixture),'utf8')),sql=readFileSync(new URL('database.sql',fixture),'utf8');
function install(dir:string){assert.equal(createHash('sha256').update(sql).digest('hex'),meta.sqlSha256);const db=new DatabaseSync(join(dir,'aurora.sqlite'));db.exec('PRAGMA foreign_keys=OFF');db.exec(sql);assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,18);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);db.close();cpSync(new URL('contents/',fixture),join(dir,'contents'),{recursive:true});}
function snapshot(db:DatabaseSync){const definitions=db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name").all(),tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name").all().map(r=>String(r.name));return {definitions,tables,rows:Object.fromEntries(tables.map(n=>[n,db.prepare(`SELECT * FROM "${n}"`).all()]))};}
test('KM07 actual populated schema18 preserves all65 old tables/DDL/files/knowledge fingerprints and original operation receipts during additive19',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-management-upgrade-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));install(dir);
 const old=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true}),before=snapshot(old);assert.equal(before.tables.length,65);old.close();
 const s=openWorkspaceStore(dir);t.after(()=>s.close());const db=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});
 try{assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,20);for(const n of before.tables)assert.deepEqual(db.prepare(`SELECT * FROM "${n}"`).all(),before.rows[n],n);for(const row of before.definitions)if(row.name!=='stored_contents')assert.equal(db.prepare('SELECT sql FROM sqlite_schema WHERE name=?').get(String(row.name))?.sql,row.sql,String(row.name));assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);}finally{db.close();}
 const r=s.forActor(meta.actor),w=s.workspace.id;assert.equal(w,meta.workspaceId);
 for(const receipt of [...meta.knowledgeReceipts,...meta.sourceReceipts])assert.deepEqual(r.knowledge.version(w,receipt.id,receipt.version.version).version,receipt.version);
 assert.deepEqual(await r.knowledge.confirm(meta.knowledgeInput),meta.knowledgeReceipts[0]);assert.deepEqual(r.operationResult(w,meta.input.operationId),meta.receipt);
 const name=readdirSync(join(dir,'backups')).find(n=>n.startsWith('case-transfer-schema18-')&&!n.endsWith('.partial'));assert(name);const backup=join(dir,'backups',name),b=new DatabaseSync(join(backup,'aurora.sqlite'),{readOnly:true});try{assert.deepEqual(snapshot(b),before);}finally{b.close();}
 const manifest=JSON.parse(readFileSync(join(backup,'manifest.json'),'utf8'));assert.equal(manifest.sourceSchema,18);for(const f of manifest.files){assert.equal(createHash('sha256').update(readFileSync(join(backup,f.path))).digest('hex'),f.sha256);assert.deepEqual(readFileSync(join(dir,f.path)),readFileSync(join(backup,f.path)));}
});
test('KM07 interrupted management event DDL restores exact original18 bytes and knowledge',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-management-ddl-fault-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));install(dir);const before=readFileSync(join(dir,'aurora.sqlite')),exec=DatabaseSync.prototype.exec;let hit=false;
 DatabaseSync.prototype.exec=function(text:string){const result=exec.call(this,text);if(!hit&&this.isTransaction&&text.includes('CREATE TABLE knowledge_management_events')){hit=true;throw Error('synthetic interruption after management DDL');}return result;};
 try{assert.throws(()=>openWorkspaceStore(dir));}finally{DatabaseSync.prototype.exec=exec;}assert(hit);assert.deepEqual(readFileSync(join(dir,'aurora.sqlite')),before);
 const reopened=openWorkspaceStore(dir);try{assert.deepEqual(reopened.forActor(meta.actor).knowledge.version(meta.workspaceId,meta.knowledgeInput.id,1).version,meta.knowledgeReceipts[0].version);}finally{reopened.close();}
});
