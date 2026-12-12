import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {startLocalHost} from '../../src/server/local-host.ts';

test('RF01/03/05 actual material reader preserves original Goal definition after revision, reports exact range and denies foreign or malformed references',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-material-source-http-')),host=await startLocalHost({dataDir:dir,port:0});
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const w=host.workspace.id,headers={Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},input={workspaceId:w,operationId:randomUUID(),action:'create',name:'原准确目标材料',purpose:'原定义正文\r\n第二行😀中文',criterion:'人工判断标准',scope:'原范围',period:'原期间',reason:'',details:{kind:'qualitative',direction:null,target:null,unit:'',owner:'',caliber:'',source:'',confirmedBy:'',confirmedAt:null,sources:[]}};
 const created=await fetch(host.origin+'/api/goals',{method:'POST',headers,body:JSON.stringify(input)});assert.equal(created.status,200);const first=await created.json(),goalId=first.definition.id;
 const changed=await fetch(host.origin+'/api/goals',{method:'POST',headers,body:JSON.stringify({...input,operationId:randomUUID(),action:'revise',goalId,expectedRevision:1,name:'当前新版名不可冒原版',purpose:'新定义正文',reason:'明确新确认'})});assert.equal(changed.status,200);
 const ref={kind:'goal_definition',workspaceId:w,goalId,version:1},path='/api/materials/source?ref='+encodeURIComponent(JSON.stringify(ref));
 const read=await fetch(host.origin+path);assert.equal(read.status,200,'a real supported accurate material read must exist');const preview=await read.json();
 assert.equal(preview.contract,'aurora.material-source/1');assert.equal(preview.workspaceId,w);assert.equal(preview.state,'ready');assert.deepEqual(preview.snapshot.reference,ref);assert.equal(preview.snapshot.title,input.name);assert.equal(preview.snapshot.versionLabel,'目标准确定义 v1');assert.deepEqual(preview.snapshot.range,{kind:'full'});assert(preview.snapshot.body.includes(input.purpose));assert(!preview.snapshot.body.includes('新定义正文'));assert.equal(preview.snapshot.bodySha256,createHash('sha256').update(preview.snapshot.body).digest('hex'));assert.equal(preview.currentVersion,2);
 const catalog=await fetch(host.origin+'/api/materials?kind=goal_definition').then(r=>r.json());assert.equal(catalog.matched,1);assert.equal(catalog.items[0].reference.version,2);
 const start=[...preview.snapshot.body].indexOf('😀'),excerpt={kind:'excerpt',start,end:start+1},small=await fetch(host.origin+path+'&range='+encodeURIComponent(JSON.stringify(excerpt))).then(r=>r.json());assert.deepEqual(small.snapshot.range,excerpt);assert.equal(small.snapshot.body,'😀');assert.equal(small.snapshot.sourceFingerprint,preview.snapshot.sourceFingerprint);
 const metadata=await fetch(host.origin+path+'&range='+encodeURIComponent(JSON.stringify({kind:'metadata'}))).then(r=>r.json());assert.equal(metadata.snapshot.body,null);assert.equal(metadata.snapshot.bodySha256,null);
 for(const [value,status] of [[{...ref,workspaceId:randomUUID()},403],[{...ref,version:999},404],[{...ref,goalId:randomUUID()},404],[{...ref,kind:'arbitrary_sql'},400],[{...ref,actor:{id:'forged'}},400]] as const){assert.equal((await fetch(host.origin+'/api/materials/source?ref='+encodeURIComponent(JSON.stringify(value)))).status,status);}
 assert.equal((await fetch(host.origin+path+'&ref='+encodeURIComponent(JSON.stringify(ref)))).status,400);assert.equal((await fetch(host.origin+path+'&range='+encodeURIComponent(JSON.stringify({kind:'excerpt',start:0,end:9999999})))).status,400);
 assert.equal((await fetch(host.origin+'/api/goals/'+goalId+'/records').then(r=>r.json())).items.length,0,'material reads cannot create management records');
});
