import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {mkdtempSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {startLocalHost} from '../../src/server/local-host.ts';import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';

test('WH03/04 real global search defaults metadata, merges exact history and only searches bodies explicitly without business writes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-wh-search-')),h=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await h.close();rmSync(dir,{recursive:true,force:true});});const w=h.workspace.id,c=h.management,op=()=>({workspaceId:w,operationId:randomUUID()});
 const root=c.createCase({...op(),name:'搜索共用Case',expectedOutcome:'摘要可检索'}),task=c.createTask({...op(),name:'搜索共用Task',initialBrief:{body:'仅正文关键词：准确😀片段\u0000后文检索关键字',references:[],providedBy:''}});
 const snapshot={...emptyKnowledgeSnapshot(),name:'搜索共用知识原名',tags:['旧标签%_'],summary:'准确摘要',body:'原知识正文独有旧正文标记😀'},input={...op(),id:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,reason:''},k1=await c.knowledge.confirm(input),k2=await c.knowledge.confirm({...input,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...snapshot,name:'搜索共用知识新版',category:'业务规则',tags:['当前档案标签'],body:'全新知识正文'},reason:'新确认'});
 const search=async(q:string,more='')=>{const r=await fetch(h.origin+'/api/workspace/search?q='+encodeURIComponent(q)+more);assert.equal(r.status,200,'real shared local keyword search must exist');return r.json();};
 const base=await search('搜索共用');assert.equal(base.matchedObjects,3);assert(base.items.some((r:{id:string})=>r.id===root.id));assert(base.items.some((r:{id:string})=>r.id===task.id));assert(!JSON.stringify(base).includes('仅正文关键词'));assert(!JSON.stringify(base).includes('原知识正文独有'));assert.equal(base.scope,'local');assert.equal(base.remote.state,'not_connected');
 assert.equal((await search('旧正文标记')).matchedObjects,0);assert.equal((await search('旧正文标记','&body=1')).matchedObjects,0);
 assert.equal((await search('当前档案标签')).matchedObjects,1);
 assert.equal((await search('业务规则')).matchedObjects,1);
 assert.equal((await search('旧标签%_')).matchedObjects,0);
 assert.equal((await search('旧标签%_','&history=1')).items[0].variants[0].version,1);
 assert.equal((await search('旧标签%X','&history=1')).matchedObjects,0);
 const counts=await search('搜索共用','&type=knowledge&history=1&limit=1');
 assert.deepEqual(counts.counts,{all:3,task:1,case:1,case_strategy:0,goal:0,knowledge:1});
 const old=await search('旧正文标记','&body=1&history=1');assert.equal(old.matchedObjects,1);assert.equal(old.items[0].id,input.id);const variant=old.items[0].variants[0];assert.equal(variant.reference.kind,'knowledge');assert.equal(variant.reference.version,1);assert.equal(variant.reference.fingerprint,k1.version.fingerprint);assert.notEqual(variant.reference.fingerprint,k2.version.fingerprint);assert(variant.snippet.text.includes('旧正文标记'));assert([...variant.snippet.text].length<=240);
 const afterNul=await search('后文检索关键字','&body=1');assert.equal(afterNul.matchedObjects,1);assert.equal(afterNul.items[0].id,task.id);assert.equal(afterNul.items[0].variants[0].reference.kind,'task_brief');assert(afterNul.items[0].variants[0].snippet.text.includes('后文检索关键字'));
 const merged=await search('搜索共用','&history=1&type=knowledge');assert.equal(merged.matchedObjects,1);assert.equal(merged.items[0].variants.length,2);assert.equal(new Set(merged.items[0].variants.map((v:{reference:{version:number}})=>v.reference.version)).size,2);
 const first=await search('搜索共用','&limit=1'),second=await search('搜索共用','&limit=1&offset=1');assert.equal(first.items.length,1);assert.equal(first.nextOffset,1);assert.equal(second.items.length,1);assert.notEqual(first.items[0].id,second.items[0].id);
 assert.equal(c.get('task',w,task.id).revision,task.revision);assert.equal(c.get('case',w,root.id).revision,root.revision);
 for(const tail of ['&body=yes','&type=project','&type=strategy','&workspaceId='+randomUUID(),'&q=duplicate','&offset=-1','&limit=51','&history=2','&sql=SELECT'])assert.equal((await fetch(h.origin+'/api/workspace/search?q=x'+tail)).status,400,tail);
});
