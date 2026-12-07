import './independent-probes.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {startLocalHost} from '../src/server/local-host.ts';
import {mkdtempSync,rmSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
const b=Buffer.from('严格结构独立合成\r\n');
async function setup(t){const dir=mkdtempSync(process.cwd()+'/out/json-probe-'),h=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await h.close();rmSync(dir,{recursive:true,force:true});console.log('RESOURCE_CLOSED '+dir);});return h;}
const make=h=>({workspaceId:h.workspace.id,operationId:randomUUID(),name:'标点 , {} [] "名称":"值" 中文😀.txt',sizeBytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),mediaType:'text/plain',representation:{kind:'text',coverage:'excerpt'}});
const send=(h,json)=>fetch(h.origin+'/api/contents',{method:'POST',headers:{Origin:h.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(json).toString('base64url')},body:b});
test('independent strict scanner rejects decoded-equivalent nested duplicates and BOM on upload and resume',async t=>{
 const h=await setup(t);for(const variant of ['escaped','nested','bom']){const i=make(h),s=JSON.stringify(i);const raw=variant==='escaped'?s.replace('"name":','"na\\u006de":"other","name":'):variant==='nested'?s.replace('"coverage":"excerpt"','"coverage":"full","co\\u0076erage":"excerpt"'):Buffer.concat([Buffer.from([239,187,191]),Buffer.from(s)]);const r=await send(h,raw);assert.equal(r.status,400,await r.text());assert.equal(h.contents.operation(h.workspace.id,i.operationId),null);}
 const i=make(h);assert.equal((await send(h,JSON.stringify(i))).status,201);const before=h.contents.operation(h.workspace.id,i.operationId);
 for(const body of ['{"workspaceId":"bad","\\u0077orkspaceId":"'+h.workspace.id+'"}',Buffer.concat([Buffer.from([239,187,191]),Buffer.from(JSON.stringify({workspaceId:h.workspace.id}))])]){const r=await fetch(h.origin+`/api/contents/operations/${i.operationId}/resume`,{method:'POST',headers:{Origin:h.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body});assert.equal(r.status,400,await r.text());assert.deepEqual(h.contents.operation(h.workspace.id,i.operationId),before);}
});
test('independent legal JSON whitespace, key escapes, order and punctuation preserve exact request and bytes',async t=>{
 const h=await setup(t);for(let n=0;n<12;n++){const i=make(h);i.name+=n;const object=n%2?Object.fromEntries(Object.entries(i).reverse()):i;let raw=JSON.stringify(object,null,n%3);if(n%2)raw=raw.replace('"workspaceId"','"\\u0077orkspaceId"').replace('"name"','"na\\u006de"');const r=await send(h,raw);assert.equal(r.status,201,await r.text());const op=h.contents.operation(h.workspace.id,i.operationId);assert.deepEqual(op.input,i);assert.deepEqual(Buffer.from((await h.contents.read(h.workspace.id,op.contentId)).bytes),b);assert.deepEqual(op.receipt.content.representation,{kind:'text',coverage:'excerpt'});}
});
