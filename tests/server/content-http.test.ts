import assert from 'node:assert/strict';
import {test,mock} from 'node:test';
import {ServerResponse,request as httpRequest} from 'node:http';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {startLocalHost} from '../../src/server/local-host.ts';

test('F01/02/05: real content bytes, metadata and exact receipt survive Host restart without changing existing roots',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-content-http-'));let host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const w=host.workspace.id,bytes=Buffer.from('# 原始正文\r\n\r\n保留中文与 CRLF。\r\n'),sha256=createHash('sha256').update(bytes).digest('hex'),operationId=randomUUID();
 const input={workspaceId:w,operationId,name:'原始正文.md',sizeBytes:bytes.length,sha256,mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}};
 const response=await fetch(host.origin+'/api/contents',{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(JSON.stringify(input)).toString('base64url')},body:bytes});
 assert.equal(response.status,201,await response.text().then(x=>x));
 const saved=await (await fetch(host.origin+`/api/contents/operations/${operationId}`)).json() as {status:string;receipt:{operationId:string;content:{id:string;workspaceId:string;sha256:string;sizeBytes:number;name:string}}};
 assert.equal(saved.status,'completed');assert.equal(saved.receipt.operationId,operationId);assert.notEqual(saved.receipt.content.id,operationId);assert.equal(saved.receipt.content.sha256,sha256);const id=saved.receipt.content.id;
 const downloaded=await fetch(host.origin+`/api/contents/${id}/bytes`);assert.equal(downloaded.status,200);assert.equal(downloaded.headers.get('content-type'),'application/octet-stream');assert.match(downloaded.headers.get('content-disposition')??'',/^attachment;/);assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),bytes);
 const metadata=await (await fetch(host.origin+`/api/contents/${id}`)).json() as {content:unknown};assert.deepEqual(metadata.content,saved.receipt.content);
 await host.close();host=await startLocalHost({dataDir:dir,port:0});assert.equal(host.workspace.id,w);assert.deepEqual(await(await fetch(host.origin+`/api/contents/operations/${operationId}`)).json(),saved);assert.deepEqual(Buffer.from(await(await fetch(host.origin+`/api/contents/${id}/bytes`)).arrayBuffer()),bytes);assert.deepEqual(host.management.list('case',w),[]);
});

test('F05: same-origin, strict metadata, real length/hash, unsafe names and download execution boundaries',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-content-http-guards-')),host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});const w=host.workspace.id,bytes=Buffer.from('<script>throw Error("never executed")</script>'),base={workspaceId:w,operationId:randomUUID(),name:'原件.html',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/html',representation:{kind:'original_bytes'}};
 const send=(input:unknown,headers:Record<string,string>={})=>fetch(host.origin+'/api/contents',{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(JSON.stringify(input)).toString('base64url'),...headers},body:bytes});
 for(const [patch,headers,status] of [
  [{},{Origin:'http://evil.invalid'},403],[{},{'X-Aurora-Request':'0'},403],[{},{'Sec-Fetch-Site':'cross-site'},403],[{},{'Content-Type':'text/plain'},415],
  [{actor:{kind:'local',id:'forged',name:'forged'}},{},400],[{name:'../../outside'},{},400],[{sizeBytes:25*1024*1024+1},{},413],[{workspaceId:randomUUID()},{},403],[{sha256:'0'.repeat(64)},{},400],[{sizeBytes:0},{},400],
 ] as [object,Record<string,string>,number][]){const i={...base,operationId:randomUUID(),...patch},r=await send(i,headers),body=await r.text();assert.equal(r.status,status,body);assert.ok(!body.includes(dir));}
 const valid=await send(base);assert.equal(valid.status,201);const saved=await valid.json() as {content:{id:string}},r=await fetch(host.origin+`/api/contents/${saved.content.id}/bytes`);assert.equal(r.headers.get('content-type'),'application/octet-stream');assert.match(r.headers.get('content-disposition')??'',/^attachment;/);assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.match(r.headers.get('content-security-policy')??'',/sandbox/);assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes);
 assert.equal((await fetch(host.origin+'/api/contents')).status,405);assert.equal((await fetch(host.origin+'/api/contents/'+randomUUID())).status,404);assert.equal((await fetch(host.origin+'/api/contents/../../aurora.sqlite')).status,404);assert.equal((await fetch(host.origin+`/api/contents/${saved.content.id}?path=/tmp/private`)).status,400);
 const resume=await fetch(host.origin+`/api/contents/operations/${base.operationId}/resume`,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify({workspaceId:w})});assert.equal(resume.status,200);assert.deepEqual(await resume.json(),await (await send(base)).json());
});

test('F05: duplicate metadata headers and chunked overflow cannot create a completed content object',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-content-raw-')),host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});const b=Buffer.from('original'),i={workspaceId:host.workspace.id,operationId:randomUUID(),name:'exact.bin',sizeBytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),mediaType:'application/octet-stream',representation:{kind:'original_bytes'}},meta=Buffer.from(JSON.stringify(i)).toString('base64url');
 const raw=(headers:string[],chunks:Buffer[])=>new Promise<{status:number;body:string}>((resolve,reject)=>{const req=httpRequest(host.origin+'/api/contents',{method:'POST',headers:['Host',new URL(host.origin).host,'Origin',host.origin,'X-Aurora-Request','1','Content-Type','application/octet-stream',...headers]},r=>{const parts:Buffer[]=[];r.on('data',x=>parts.push(x));r.on('end',()=>resolve({status:r.statusCode??0,body:Buffer.concat(parts).toString()}));});req.on('error',reject);for(const part of chunks)req.write(part);req.end();});
 const repeated=await raw(['X-Aurora-Content',meta,'X-Aurora-Content',meta],[b]);assert.equal(repeated.status,400,repeated.body);assert.equal(host.contents.operation(host.workspace.id,i.operationId),null);
 const over={...i,operationId:randomUUID(),sizeBytes:25*1024*1024,sha256:'0'.repeat(64)},large=await raw(['X-Aurora-Content',Buffer.from(JSON.stringify(over)).toString('base64url')],[Buffer.alloc(25*1024*1024),Buffer.alloc(1)]);assert.equal(large.status,413,large.body);assert.equal(host.contents.operation(host.workspace.id,over.operationId)!.status,'pending');assert.equal(host.contents.operation(host.workspace.id,over.operationId)!.receipt,null);
});

test('F03/06: real upload committed with a lost HTTP response is read after restart without a second object',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-content-lost-http-'));let host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});const w=host.workspace.id,b=Buffer.from('已保存但HTTP回执丢失'),i={workspaceId:w,operationId:randomUUID(),name:'exact.txt',sizeBytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),mediaType:'text/plain',representation:{kind:'text',coverage:'full'}},end=ServerResponse.prototype.end;let injected=false;
 const mocked=mock.method(ServerResponse.prototype,'end',function(this:ServerResponse,...args:unknown[]){if(!injected&&typeof args[0]==='string'&&args[0].includes('aurora.content-receipt/1')&&args[0].includes(i.operationId)){injected=true;this.destroy();return this;}return Reflect.apply(end,this,args) as ServerResponse;} as typeof end);
 try{await assert.rejects(fetch(host.origin+'/api/contents',{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(JSON.stringify(i)).toString('base64url')},body:b}));}finally{mocked.mock.restore();}assert.equal(injected,true);const before=host.contents.operation(w,i.operationId)!;assert.equal(before.status,'completed');await host.close();host=await startLocalHost({dataDir:dir,port:0});const after=await(await fetch(host.origin+`/api/contents/operations/${i.operationId}`)).json();assert.deepEqual(after,before);const id=before.receipt!.content.id;assert.deepEqual(Buffer.from(await(await fetch(host.origin+`/api/contents/${id}/bytes`)).arrayBuffer()),b);
});

test('F05/07 KC03: ambiguous JSON members and UTF8 BOM are rejected without reserving content or changing the original receipt',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-content-json-')),host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const w=host.workspace.id,b=Buffer.from('准确结构不采用最后覆盖值'),base={workspaceId:w,operationId:randomUUID(),name:'精确.txt',sizeBytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),mediaType:'text/plain',representation:{kind:'text',coverage:'full'}};
 const send=(raw:Buffer)=>fetch(host.origin+'/api/contents',{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':raw.toString('base64url')},body:b});
 for(const transform of [
  (s:string)=>Buffer.from(s.replace('"name":','"name":"first.txt","name":')),
  (s:string)=>Buffer.from(s.replace('"name":','"\\u006eame":"first.txt","name":')),
  (s:string)=>Buffer.from(s.replace('"coverage":','"coverage":"summary","coverage":')),
  (s:string)=>Buffer.concat([Buffer.from([239,187,191]),Buffer.from(s)]),
 ]){const i={...base,operationId:randomUUID()},r=await send(transform(JSON.stringify(i)));assert.equal(r.status,400,await r.text());assert.equal(host.contents.operation(w,i.operationId),null);}
 const i={...base,name:'真实 "name":{},[] 中文😀.txt'},r=await send(Buffer.from(JSON.stringify(i)));assert.equal(r.status,201);const receipt=await r.json();
 for(const body of [`{"workspaceId":"ignored","workspaceId":"${w}"}`,`{"\\u0077orkspaceId":"ignored","workspaceId":"${w}"}`,'\uFEFF'+JSON.stringify({workspaceId:w})]){
  const r=await fetch(host.origin+`/api/contents/operations/${i.operationId}/resume`,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body});assert.equal(r.status,400,await r.text());assert.deepEqual(host.contents.operation(w,i.operationId)!.receipt,receipt);
 }
});
