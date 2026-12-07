import assert from 'node:assert/strict';
import {test} from 'node:test';
import {startLocalHost} from '../src/server/local-host.ts';
import {openWorkspaceStore} from '../src/server/storage.ts';
import {mkdtempSync,rmSync,readdirSync,mkdirSync,writeFileSync,readFileSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {request} from 'node:http';
const actor={kind:'local',id:'independent:synthetic',name:'独立合成操作者'};
const base=process.cwd()+'/out/';
const digest=b=>createHash('sha256').update(b).digest('hex');
const input=(w,b)=>({workspaceId:w,operationId:randomUUID(),name:'精确.txt',sizeBytes:b.length,sha256:digest(b),mediaType:'text/plain',representation:{kind:'text',coverage:'full'}});
async function fixture(t){const dir=mkdtempSync(base+'probe-data-'),h=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await h.close();rmSync(dir,{recursive:true,force:true});console.log('RESOURCE_CLOSED '+dir);});return {h,dir,w:h.workspace.id};}
function send(h,i,b){return fetch(h.origin+'/api/contents',{method:'POST',headers:{Origin:h.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(typeof i==='string'?i:JSON.stringify(i)).toString('base64url')},body:b});}
test('independent HTTP strict coverage rejection has zero intent/files side effects',async t=>{
 const {h,w,dir}=await fixture(t),b=Buffer.from('合成CRLF\r\n');for(const coverage of [['full'],{},null,1,true]){const i=input(w,b);i.representation.coverage=coverage;const r=await send(h,i,b);assert.equal(r.status,400,await r.text());assert.equal(h.contents.operation(w,i.operationId),null);}assert.deepEqual(readdirSync(join(dir,'contents')),[]);assert.deepEqual(readdirSync(join(dir,'staging')),[]);
});
test('independent duplicate JSON metadata members are rejected before reservation (KC03)',async t=>{
 const {h,w,dir}=await fixture(t),b=Buffer.from('重复键');const i=input(w,b),json=JSON.stringify(i).replace('"name":','"name":"replaced.txt","name":');const r=await send(h,json,b);const actual={status:r.status,body:await r.text(),operation:h.contents.operation(w,i.operationId)};console.log(JSON.stringify(actual));assert.equal(actual.status,400);assert.equal(actual.operation,null);assert.deepEqual(readdirSync(join(dir,'contents')),[]);
});
test('independent actual incomplete HTTP upload retains original pending then exact retry completes',async t=>{
 const {h,w}=await fixture(t),b=Buffer.alloc(256*1024,39),i=input(w,b);const req=request(h.origin+'/api/contents',{method:'POST',headers:{Origin:h.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(JSON.stringify(i)).toString('base64url'),'Content-Length':b.length}});req.on('error',()=>{});req.write(b.subarray(0,4096));let op;for(let k=0;k<200;k++){op=h.contents.operation(w,i.operationId);if(op)break;await new Promise(r=>setTimeout(r,5));}assert.ok(op);req.destroy();await new Promise(r=>setTimeout(r,30));const pending=h.contents.operation(w,i.operationId);assert.equal(pending.status,'pending');assert.equal(pending.receipt,null);const r=await send(h,i,b);assert.equal(r.status,201,await r.text());const completed=h.contents.operation(w,i.operationId);assert.equal(completed.contentId,pending.contentId);assert.deepEqual(Buffer.from((await h.contents.read(w,completed.contentId)).bytes),b);
});
test('independent existing conflicting original payload is never overwritten by same pending upload',async t=>{
 const dir=mkdtempSync(base+'probe-store-'),store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});console.log('RESOURCE_CLOSED '+dir);});const c=store.contentsForActor(actor),w=store.workspace.id,b=Buffer.from('原载荷'),i=input(w,b);async function* interrupted(){yield Buffer.from('错');throw Error('synthetic interrupted source');}await assert.rejects(c.save(i,interrupted()));const op=c.operation(w,i.operationId),path=join(dir,'contents',op.contentId);mkdirSync(path);const existing=Buffer.from('不可覆盖的原件');writeFileSync(join(path,'payload'),existing);await assert.rejects(c.save(i,b),e=>e.code==='CONTENT_CHANGED');assert.deepEqual(readFileSync(join(path,'payload')),existing);assert.equal(c.operation(w,i.operationId).status,'pending');
});
test('independent unreadable bytes remain distinct from authorized immutable metadata and prior receipt',async t=>{
 const dir=mkdtempSync(base+'probe-unreadable-'),store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});console.log('RESOURCE_CLOSED '+dir);});const c=store.contentsForActor(actor),w=store.workspace.id,b=Buffer.from('不可读合成文件'),i=input(w,b),saved=await c.save(i,b),file=join(dir,'contents',saved.content.id,'payload');chmodSync(file,0);try{await assert.rejects(c.read(w,saved.content.id),e=>e.code==='UNSAFE_CONTENT_STORAGE');assert.deepEqual(c.get(w,saved.content.id),saved.content);assert.deepEqual(c.operation(w,i.operationId).receipt,saved);}finally{chmodSync(file,0o600);}
});
