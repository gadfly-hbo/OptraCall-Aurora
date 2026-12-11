import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {startLocalHost} from '../../src/server/local-host.ts';

const snapshot=(name='独立本地知识')=>({name,body:'# 已确认正文\n\n来自客户自有资料。\r\n',category:'未分类',summary:'',owner:null,tags:[],scope:'',conditions:'',validFrom:null,validUntil:null,source:'',externalConfirmation:{by:null,at:null},semantics:{concepts:'',aliases:'',entities:'',mappings:'',relations:'',note:'',rawJson:null},originals:[]});
test('KB01/02/04/05/07 real HTTP confirms independent knowledge once and exact v1 survives Host reopen without Task or SDK',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-knowledge-http-'));let host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const m=await fetch(host.origin+'/api/management').then(r=>r.json()),id=randomUUID(),input={workspaceId:m.workspace.id,operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:snapshot(),reason:''};
 const post=()=>fetch(host.origin+`/api/knowledge/${id}/confirm`,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(input)});
 const response=await post();assert.equal(response.status,201,'local knowledge confirmation must be a real available write endpoint');const receipt=await response.json();
 assert.equal(receipt.contract,'aurora.knowledge-receipt/1');assert.equal(receipt.id,id);assert.equal(receipt.version.version,1);assert.equal(receipt.version.snapshot.body,input.snapshot.body);assert.equal(receipt.version.snapshot.externalConfirmation.at,null);assert.equal(receipt.version.actor.id,m.actor.id);
 await host.close();host=await startLocalHost({dataDir:dir,port:0});assert.deepEqual(await post().then(r=>r.json()),receipt);
 const exact=await fetch(host.origin+`/api/knowledge/${id}/versions/1`).then(r=>r.json());assert.deepEqual(exact.version,receipt.version);
 assert.equal((await fetch(host.origin+'/api/tasks').then(r=>r.json())).tasks.length,0);assert.equal((await fetch(host.origin+'/api/management').then(r=>r.json())).cases.length,0);
 const missing=await fetch(host.origin+`/api/knowledge/${id}/versions/2`);assert.equal(missing.status,404,'missing exact version cannot substitute latest');
 const list=await fetch(host.origin+'/api/knowledge').then(r=>r.json());assert.equal(list.totalReadable,1);assert.equal(list.matched,1);assert.equal(list.items[0].id,id);
});
test('KB05 real HTTP rejects wrong scope/origin, duplicate JSON, unsupported fields/methods and invalid exact versions without writes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-knowledge-guards-')),host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});const m=await fetch(host.origin+'/api/management').then(r=>r.json()),id=randomUUID(),valid={workspaceId:m.workspace.id,operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:snapshot(),reason:''},url=host.origin+`/api/knowledge/${id}/confirm`;
 const post=(value:unknown,headers:Record<string,string>={})=>fetch(url,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json',...headers},body:typeof value==='string'?value:JSON.stringify(value)});
 for(const [value,status] of [[{...valid,workspaceId:randomUUID()},403],[{...valid,actor:{kind:'local',id:'forged'}},400],[{...valid,id:randomUUID()},400],[{...valid,snapshot:{...valid.snapshot,body:''}},400],[{...valid,snapshot:{...valid.snapshot,category:'猜测新分类'}},400],[{...valid,snapshot:{...valid.snapshot,semantics:{...valid.snapshot.semantics,rawJson:'{"a":1,"\\u0061":2}'}}},400],[JSON.stringify(valid).replace('"expectedVersion":0','"expectedVersion":0,"expectedVersion":0'),400],['\ufeff'+JSON.stringify(valid),400]] as const){assert.equal((await post(value)).status,status);}
 assert.equal((await post(valid,{Origin:'https://untrusted.invalid'})).status,403);assert.equal((await fetch(url,{method:'PATCH',headers:{Origin:host.origin}})).status,405);
 for(const query of ['?q=x&q=y','?unexpected=1','?body=true','?limit=101','?offset=-1','?limit=NaN'])assert.equal((await fetch(host.origin+'/api/knowledge'+query)).status,400);
 const listing=await fetch(host.origin+'/api/knowledge').then(r=>r.json());assert.equal(listing.totalReadable,0);assert.equal((await fetch(host.origin+`/api/operations/${valid.operationId}`).then(r=>r.json())).state,'not_found');
});
test('KB03/05 HTTP original download is exact selected bytes; missing original remains distinct from independently accepted body',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-knowledge-original-http-')),host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});const m=await fetch(host.origin+'/api/management').then(r=>r.json()),w=m.workspace.id,bytes=Buffer.from('真实客户自有MD原件\r\n'),contentInput={workspaceId:w,operationId:randomUUID(),name:'准确原件.md',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/markdown',representation:{kind:'original_bytes'}};
 const saved=await fetch(host.origin+'/api/contents',{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(JSON.stringify(contentInput)).toString('base64url')},body:bytes}).then(r=>r.json()),contentId=saved.content.id,id=randomUUID(),input={workspaceId:w,operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:{...snapshot(),originals:[contentId]},reason:''},post=()=>fetch(host.origin+`/api/knowledge/${id}/confirm`,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(input)});
 assert.equal((await post()).status,201);const url=host.origin+`/api/knowledge/${id}/versions/1/originals/${contentId}`,original=await fetch(url);assert.equal(original.status,200);assert.match(original.headers.get('content-disposition')! ,/^attachment/);assert.equal(original.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await original.arrayBuffer()),bytes);
 assert.equal((await fetch(host.origin+`/api/knowledge/${id}/versions/1/originals/${randomUUID()}`)).status,404);unlinkSync(join(dir,'contents',contentId,'payload'));const missing=await fetch(url);assert.equal(missing.status,404);assert.equal((await missing.json()).error.code,'CONTENT_MISSING');assert.equal((await fetch(host.origin+`/api/knowledge/${id}/versions/1`).then(r=>r.json())).version.snapshot.body,input.snapshot.body);assert.equal((await post()).status,201);
});
