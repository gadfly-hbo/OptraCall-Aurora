import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';
import {createKnowledgeSourcesClient} from '../../src/client/knowledge-source-api.ts';
import {createKnowledgeClient} from '../../src/client/knowledge-api.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {canonicalJson} from '../../src/shared/canonical-json.ts';
const hash=(x:string)=>createHash('sha256').update(x).digest('hex');
test('KS01/07 source client rejects wrong scope/version/fingerprint/body and never writes when reading',async()=>{
 const w=randomUUID(),ref={kind:'knowledge' as const,workspaceId:w,id:randomUUID(),version:1,fingerprint:'a'.repeat(64)},body='准确来源正文。',snapshot={reference:ref,title:'原确认名称',representation:{kind:'confirmed_body'},textSha256:hash(body),content:null,origin:{kind:'knowledge',actor:{kind:'local',id:'synthetic:local',name:'合成接收人'},recordedAt:'2026-12-11T00:00:00.000Z',operationId:randomUUID(),sourceDeclaration:'原声明',externalConfirmation:{by:null,at:null}}},valid={contract:'aurora.knowledge-source/1',workspaceId:w,snapshot,body};
 const seen:{path:string;method:string}[]=[],client=(value:object)=>createKnowledgeSourcesClient((async(path,options)=>{seen.push({path:String(path),method:options?.method??'GET'});return new Response(JSON.stringify(value),{status:200});}) as typeof fetch);
 assert.deepEqual(await client(valid).read(w,ref),valid);
 for(const value of [{...valid,workspaceId:randomUUID()},{...valid,snapshot:{...snapshot,reference:{...ref,version:2}}},{...valid,snapshot:{...snapshot,reference:{...ref,fingerprint:'b'.repeat(64)}}},{...valid,body:'别的正文'},{...valid,snapshot:{...snapshot,origin:{...snapshot.origin,kind:'delivery'}}},{...valid,snapshot:{...snapshot,reference:{...ref,workspaceId:randomUUID()}}},{...valid,snapshot:{...snapshot,title:'坏\ud800'}}])await assert.rejects(client(value).read(w,ref),{code:'INVALID_RESPONSE'});
 assert(seen.every(x=>x.method==='GET'));assert(seen.every(x=>x.path.startsWith('/api/knowledge/source?ref=')));
});
test('KS01/07 source directory rejects forged counts, duplicate identities and other source kinds before displaying titles',async()=>{
 const w=randomUUID(),ref={kind:'knowledge',workspaceId:w,id:randomUUID(),version:1,fingerprint:'c'.repeat(64)},query={kind:'knowledge',q:'',offset:0,limit:50},item={reference:ref,name:'可读来源',label:'知识 · 可读来源 · v1'},valid={contract:'aurora.knowledge-sources/1',workspaceId:w,query,totalReadable:1,matched:1,items:[item],nextOffset:null};
 const client=(value:object)=>createKnowledgeSourcesClient((async()=>new Response(JSON.stringify(value),{status:200})) as typeof fetch);
 assert.deepEqual(await client(valid).directory(w),valid);
 for(const value of [{...valid,workspaceId:randomUUID()},{...valid,matched:2},{...valid,matched:2,totalReadable:2,items:[item,item]},{...valid,nextOffset:1},{...valid,items:[{...item,reference:{...ref,workspaceId:randomUUID()}}]},{...valid,query:{...query,kind:'delivery'}}])await assert.rejects(client(value).directory(w),{code:'INVALID_RESPONSE'});
});
test('KS06/07 a self-consistent knowledge hash cannot smuggle a cross-workspace source snapshot into an accurate reader',async()=>{
 const w=randomUUID(),other=randomUUID(),id=randomUUID(),sourceRef={kind:'knowledge',workspaceId:other,id:randomUUID(),version:1,fingerprint:'d'.repeat(64)},body='独立已确认正文',snapshot={...emptyKnowledgeSnapshot(),name:'保全知识',body,sources:[{reference:sourceRef,title:'错误空间来源',representation:{kind:'confirmed_body'},textSha256:hash('别处正文'),content:null,origin:{kind:'knowledge',actor:{kind:'local',id:'synthetic:local',name:'合成接收人'},recordedAt:'2026-12-11T00:00:00.000Z',operationId:randomUUID(),sourceDeclaration:'',externalConfirmation:{by:null,at:null}}}]},at='2026-12-11T00:00:00.000Z',version={id,workspaceId:w,version:1,baseVersion:0,snapshot,snapshotHash:hash(canonicalJson(snapshot)),fingerprint:hash(canonicalJson({namespace:'aurora.local:'+w,item_id:id,item_version:1,snapshot})),reason:'',actor:{kind:'local',id:'synthetic:local',name:'合成接收人'},recordedAt:at,operationId:randomUUID()},value={contract:'aurora.knowledge-version/1',item:{id,workspaceId:w,revision:1,currentVersion:1,createdAt:at,updatedAt:at},version};
 const client=createKnowledgeClient((async()=>new Response(JSON.stringify(value),{status:200})) as typeof fetch);await assert.rejects(client.version(w,id,1),{code:'INVALID_RESPONSE'});
});
