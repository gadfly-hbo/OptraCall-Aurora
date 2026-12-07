import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {startLocalHost} from '../../src/server/local-host.ts';

test('H01/02/03: real saved Brief and original file prepare an immutable manual handoff and reopen exactly',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-handoff-http-'));let host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const w=host.workspace.id,c=host.management.createCase({workspaceId:w,operationId:randomUUID(),name:'合成交接事项'}),body='# 外部工作要求\r\n\r\n交付原始文件和分析说明；验收核对证据与未知。\r\n',task=host.management.createTask({workspaceId:w,operationId:randomUUID(),caseId:c.id,name:'合成交接任务',initialBrief:{body,references:[],providedBy:''}}),bytes=Buffer.from([0,1,2,255,13,10]);
 const content=await host.contents.save({workspaceId:w,operationId:randomUUID(),name:'原件.bin',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'application/octet-stream',representation:{kind:'original_bytes'}},bytes);
 const operationId=randomUUID(),input={workspaceId:w,operationId,expectedRevision:task.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'合成外部协作者',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[content.content.id],requirementsConfirmed:false,note:''};
 const r=await fetch(host.origin+`/api/tasks/${task.id}/collaboration/prepare`,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(input)});assert.equal(r.status,201,await r.clone().text());
 const saved=await r.json() as {contract:string;handoff:{id:string;snapshot:{brief:{body:string};contents:{id:string;sha256:string}[]}}};assert.equal(saved.contract,'aurora.collaboration-mutation/1');assert.notEqual(saved.handoff.id,operationId);assert.equal(saved.handoff.snapshot.brief.body,body);assert.equal(saved.handoff.snapshot.contents[0]!.sha256,content.content.sha256);
 await host.close();host=await startLocalHost({dataDir:dir,port:0});assert.equal(host.workspace.id,w);
 const reopened=await(await fetch(host.origin+`/api/tasks/${task.id}/collaboration/handoffs/${saved.handoff.id}`)).json() as {handoff:unknown};assert.deepEqual(reopened.handoff,saved.handoff);assert.deepEqual(Buffer.from((await host.contents.read(w,content.content.id)).bytes),bytes);
});

test('H08 HTTP: malformed UTF-8/BOM/duplicate escaped fields, foreign origin and oversized commands never prepare or mutate',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-handoff-http-input-')),host=await startLocalHost({dataDir:dir,port:0});t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});const w=host.workspace.id,c=host.management.createCase({workspaceId:w,operationId:randomUUID(),name:'边界核验'}),task=host.management.createTask({workspaceId:w,operationId:randomUUID(),caseId:c.id,name:'保留原输入',initialBrief:{body:'交付文件；验收证据。',references:[],providedBy:''}}),path=host.origin+`/api/tasks/${task.id}/collaboration/prepare`,headers={Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'};
 const inputs=[Buffer.from('{"recipient":"甲","reci\\u0070ient":"乙"}'),Buffer.from('{"nested":{"x":1,"\\u0078":2}}'),Buffer.from([239,187,191,123,125]),Buffer.from([123,34,120,34,58,34,255,34,125]),Buffer.from('x'.repeat(128*1024+1))];
 for(const body of inputs){const r=await fetch(path,{method:'POST',headers,body});assert.equal(r.status,body.length>128*1024?413:400);}
 assert.equal((await fetch(path,{method:'POST',headers:{...headers,Origin:'https://foreign.invalid'},body:'{}'})).status,403);assert.equal((await fetch(path,{method:'POST',headers:{...headers,'Content-Type':'text/plain'},body:'{}'})).status,415);
 const view=host.management.collaboration.view(w,task.id);assert.equal(view.revision,0);assert.equal(view.handoffs.length,0);assert.equal(view.item.revision,1);
});
