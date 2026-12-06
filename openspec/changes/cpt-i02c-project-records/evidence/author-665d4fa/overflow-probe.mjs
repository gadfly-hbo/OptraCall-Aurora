import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const repo='/workspace/OptraCall-Aurora',out='/workspace/scratch/i02c-product-665d4fa/overflow';mkdirSync(out,{recursive:true});
const {chromium}=createRequire(repo+'/package.json')('playwright');
const dataDir=mkdtempSync(join(tmpdir(),'aurora-i02c-visual-'));
const child=spawn(process.execPath,[repo+'/dist/server/main.mjs'],{cwd:repo,env:{...process.env,AURORA_DATA_DIR:dataDir,AURORA_PORT:'0'},stdio:['ignore','pipe','pipe']});
const exit=new Promise(resolve=>child.once('exit',resolve));let browser;let stderr='';child.stderr.on('data',c=>stderr+=c);
try {
 const origin=await new Promise((resolve,reject)=>{let text='';const timer=setTimeout(()=>reject(new Error('Host readiness timeout '+stderr)),10000);child.stdout.on('data',chunk=>{text+=chunk;for(const line of text.split('\n').slice(0,-1)){try{const e=JSON.parse(line);if(e.event==='listening'){clearTimeout(timer);resolve(e.origin);}}catch{}}});child.once('exit',()=>{clearTimeout(timer);reject(new Error('Host exited '+stderr));});});
 const health=await(await fetch(origin+'/api/health')).json(),build=JSON.parse(readFileSync(repo+'/dist/build.json','utf8'));assert.equal(build.commit,'665d4fa3d264819e369c9bbf4c38b4d8a5ff2b43');assert.equal(build.dirty,false);assert.equal(health.runtime.commit,build.commit);
 for(const name of ['app.js','app.css'])assert.equal(createHash('sha256').update(Buffer.from(await(await fetch(origin+'/assets/'+name)).arrayBuffer())).digest('hex'),build.client[name]);
 const w=(await(await fetch(origin+'/api/workspace')).json()).workspace.id;
 async function post(path,data){const r=await fetch(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify({workspaceId:w,operationId:randomUUID(),...data})});assert.ok(r.ok,`${path}: ${r.status}`);return r.json();}
 const c=(await post('/api/cases',{name:'Name'.repeat(50),background:'持续查明原因，调整触达体验，并观察实际复购结果。',expectedOutcome:'形成可验证的改进方向。',owner:{kind:'person',name:'林悦'},priority:'high'})).item;
 const p=(await post('/api/projects',{caseId:c.id,name:'Project'.repeat(28),scope:'交付一套可试点的首购后触达方案与组件。',expectedDelivery:'明确试点范围、交付口径和未完成事项。',dueDate:'2026-12-18'})).item;
 const f=await post(`/api/cases/${c.id}/records`,{expectedRevision:c.revision,action:'create',kind:'feedback',content:'触达方案仍在验证，业务效果待观察。',detail:'小范围试点观察记录（合成验收资料）',factAt:'2026-12-05T10:00:00+08:00',selectSummary:true});
 await post(`/api/cases/${c.id}/records`,{expectedRevision:f.item.revision,action:'correct',recordId:f.records[0].id,expectedVersion:1,content:'补充了本次试点观察，业务效果仍待验证。',detail:'小范围试点观察记录（合成验收资料）',factAt:f.records[0].factAt,reason:'补充登记；已采用摘要保持准确旧版'});
 let revision=p.revision;
 for(const [name,note,dueDate] of [['确认触达方案','明确共同范围后，由负责人判断节点是否达成。','2026-12-08'],['启动小范围试点','保留试点限制与尚待核实的问题。','2026-12-18']]){const r=await post(`/api/projects/${p.id}/records`,{expectedRevision:revision,expectedRound:1,action:'create_node',name,note,dueDate});revision=r.item.revision;}
 for(const [i,content] of ['引用准确资料，区分已知事实、假设与未知。\n每项工作以各自说明书和验收标准为准。','引用准确资料，区分已知事实、假设与未知。\n每项工作以各自说明书和验收标准为准。\n交付时保留来源、适用限制与未完成事项。'].entries()){const r=await post(`/api/projects/${p.id}/records`,{expectedRevision:revision,expectedRound:1,action:'save_agreement',expectedVersion:i,content,reason:i?'补充交付边界':'建立本地共同参考'});revision=r.item.revision;}
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai',colorScheme:'dark'});const page=await context.newPage();page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/projects/'+p.id);await page.getByRole('heading',{name:p.name,exact:true}).waitFor();await page.locator('.project-parent-card a').waitFor();await page.setViewportSize({width:390,height:900});await page.screenshot({path:join(out,'overflow-390.png')});
 const geometry=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].map(n=>({tag:n.tagName,class:n.className,right:n.getBoundingClientRect().right,width:n.getBoundingClientRect().width,text:n.textContent?.slice(0,70)})).filter(n=>n.right>innerWidth+1)}));writeFileSync(join(out,'geometry.json'),JSON.stringify({build,geometry},null,2)+'\n');console.log(JSON.stringify(geometry));
} finally {await browser?.close();child.kill('SIGTERM');let timer;try{await Promise.race([exit,new Promise((_,reject)=>{timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error('owned Host stop timeout'));},5000);})]);}finally{clearTimeout(timer);rmSync(dataDir,{recursive:true,force:true});}}
