import {DatabaseSync} from 'node:sqlite';import {randomUUID} from 'node:crypto';import {join} from 'node:path';import type {LocalActor,ProjectRoot} from '../../src/shared/root-contracts.ts';
/** Test-only historical row fixture. This does not exercise or re-enable a
 * retired command. New writes and exact old receipts are tested separately. */
export function historicalProject(target:DatabaseSync|string,w:string,caseId:string,actor:LocalActor,fields:Partial<Pick<ProjectRoot,'name'|'owner'|'dueDate'|'status'>>={}):ProjectRoot{
 const db=typeof target==='string'?new DatabaseSync(join(target,'aurora.sqlite')):target,id=randomUUID(),time='2026-12-01T00:00:00.000Z';
 try{const count=Number(db.prepare("SELECT count(*) n FROM projects WHERE workspace_id=?").get(w)!.n)+1,code=`P-${String(count).padStart(6,'0')}`,owner=Object.hasOwn(fields,'owner')?fields.owner:actor;
 db.prepare('INSERT INTO projects (id,workspace_id,code,name,creator_id,creator_name,owner_json,revision,created_at,updated_at,case_id,scope,expected_delivery,due_date,status,round) VALUES(?,?,?,?,?,?,?,1,?,?,?,?,?,?,?,1)').run(id,w,code,fields.name??'历史Project',actor.id,actor.name,owner===null?null:JSON.stringify(owner),time,time,caseId,'历史范围','历史交付',fields.dueDate??null,fields.status??'active');
 return {kind:'project',id,workspaceId:w,code,name:fields.name??'历史Project',creator:actor,owner:owner??null,revision:1,createdAt:time,updatedAt:time,caseId,scope:'历史范围',expectedDelivery:'历史交付',dueDate:fields.dueDate??null,status:fields.status??'active',round:1};
 }finally{if(typeof target==='string')db.close();}
}
