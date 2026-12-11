import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,cpSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {openWorkspaceStore} from '/workspace/OptraCall-Aurora/src/server/storage.ts';
import {emptyKnowledgeSnapshot,knowledgeDraft} from '/workspace/OptraCall-Aurora/src/shared/knowledge-contracts.ts';
const out='/workspace/artifacts/klocal-cold-review';
const dir=mkdtempSync(join(out,'probe-data-')), actor={kind:'local',id:'synthetic:independent-review',name:'独立复核合成接收人'}, store=openWorkspaceStore(dir),r=store.forActor(actor),w=store.workspace.id;
const fresh=snapshot=>({workspaceId:w,id:randomUUID(),operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,reason:''});
try {
 const source=await r.knowledge.confirm(fresh({...emptyKnowledgeSnapshot(),name:'独立复核原来源',body:'# 固定准确v1\n\n不换latest。'}));
 const ref={kind:'knowledge',workspaceId:w,id:source.id,version:1,fingerprint:source.version.fingerprint};
 const input=fresh({...emptyKnowledgeSnapshot(),name:'独立知识',body:'完整所选来源另存为独立正文。',sources:[ref]});
 const accepted=await r.knowledge.confirm(input);
 const detail=r.knowledge.version(w,input.id,1);
 const noop=await r.knowledge.confirm({...input,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:knowledgeDraft(detail.version.snapshot)});
 assert.equal(noop.changed,false);assert.equal(noop.version.fingerprint,accepted.version.fingerprint);assert.equal(noop.item.revision,1);assert.deepEqual(noop.version.snapshot.sources,accepted.version.snapshot.sources);
 const changed=await r.knowledge.confirm({...input,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...input.snapshot,sources:[]},reason:'明确移除来源是正式字段变化'});
 assert.equal(changed.changed,true);assert.equal(changed.version.version,2);assert.equal(Object.hasOwn(changed.version.snapshot,'sources'),false);
 assert.deepEqual(r.knowledge.version(w,input.id,1).version,accepted.version);
 const plain=await r.knowledge.confirm(fresh({...emptyKnowledgeSnapshot(),name:'旧式无来源',body:'无来源仍可独立接收。'}));
 const emptyNoop=await r.knowledge.confirm({workspaceId:w,id:plain.id,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...knowledgeDraft(plain.version.snapshot),sources:[]},reason:''});
 assert.equal(emptyNoop.changed,false);assert.equal(emptyNoop.version.fingerprint,plain.version.fingerprint);
 console.log('PASS new source-bearing no-op, explicit source removal v2, immutable old source v1, empty sources normalization');
} finally {store.close();}
const fixture='/workspace/OptraCall-Aurora/tests/fixtures/aurora-v17', meta=JSON.parse(readFileSync(join(fixture,'fixture.json'),'utf8')), oldDir=mkdtempSync(join(out,'old17-probe-')), db=new DatabaseSync(join(oldDir,'aurora.sqlite'));
db.exec('PRAGMA foreign_keys=OFF');db.exec(readFileSync(join(fixture,'database.sql'),'utf8'));assert.equal(db.prepare('PRAGMA user_version').get().user_version,17);db.close();cpSync(join(fixture,'contents'),join(oldDir,'contents'),{recursive:true});
const migrated=openWorkspaceStore(oldDir);
try {
 const old=migrated.forActor(meta.actor), current=old.knowledge.version(meta.workspaceId,meta.knowledgeInput.id,2).version;
 const before=current.fingerprint;
 const none=await old.knowledge.confirm({workspaceId:meta.workspaceId,id:current.id,operationId:randomUUID(),expectedRevision:2,expectedVersion:2,baseVersion:2,snapshot:{...knowledgeDraft(current.snapshot),sources:[]},reason:''});
 assert.equal(none.changed,false);assert.equal(none.version.fingerprint,before);assert.deepEqual(none.version,current);assert.equal(Object.hasOwn(none.version.snapshot,'sources'),false);
 assert.deepEqual(old.operationResult(meta.workspaceId,meta.knowledgeInput.operationId),meta.knowledgeReceipts[0]);
 console.log('PASS actual schema17 migrated knowledge + sources:[] no-op, exact old fingerprint and original operation retained');
} finally {migrated.close();}
