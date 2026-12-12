import {test} from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';import {createServer} from 'node:http';import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {mailHost} from './mail-host.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
async function capture(page,name,extra={}){
 const png=await page.screenshot({animations:'disabled'}),encoded=png.toString('base64'),parts=Math.ceil(encoded.length/2200);
 const structure=await page.locator('form:visible,[role=dialog]:visible,.detail-panel:visible,[data-b-reference-picker]:visible').evaluateAll(nodes=>nodes.map(e=>({tag:e.tagName,classes:e.className,text:e.innerText,rect:e.getBoundingClientRect().toJSON(),css:{width:getComputedStyle(e).width,overflow:getComputedStyle(e).overflowY,background:getComputedStyle(e).backgroundColor},controls:[...e.querySelectorAll('input,textarea,select,button')].map(c=>({tag:c.tagName,name:c.name,type:c.type,text:c.tagName==='BUTTON'?c.innerText:null,value:c.value,required:c.required,checked:c.checked,disabled:c.disabled,options:c.tagName==='SELECT'?[...c.options].map(o=>({value:o.value,text:o.textContent,selected:o.selected})):undefined}))})));
 console.log('AURORA_REFS_READING '+JSON.stringify({kind:'frame',name,sha256:sha(png),bytes:png.length,parts,url:page.url(),viewport:page.viewportSize(),structure,...extra}));
 for(let i=0;i<parts;i++)console.log('AURORA_REFS_READING '+JSON.stringify({kind:'png',name,index:i,data:encoded.slice(i*2200,(i+1)*2200)}));
}
test('REFS pre-coding frozen04 actual Brief material picker, original reader and return-to-draft reading',{timeout:60000},async t=>{
 const html=readFileSync(new URL('../../reference/ui/case-gsa-04/candidate/OptraCall-Aurora-侧栏与星图全屏-候选04.html',import.meta.url)),frozenSHA256=sha(html);assert.equal(frozenSHA256,'d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2');
 const server=createServer((req,res)=>{if(req.url!=='/'){res.writeHead(404).end();return;}res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);});let browser;
 t.after(async()=>{try{await browser?.close();}finally{if(server.listening)await new Promise(ok=>server.close(ok));}});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const identity={frozenSHA256,sourceCommit:process.env.GITHUB_SHA??null,browser:browser.version(),node:process.version,identity:'frozen04 actual browser reading; prototype synthetic browser storage, not product proof'};
 await page.goto('http://127.0.0.1:'+server.address().port);await capture(page,'refs-frozen-initial-mail-1440',identity);
 await page.locator('[data-action="mail-folder"][data-folder="all"]').first().click();
 const candidates=await page.locator('[data-action="mail-select"]').evaluateAll(nodes=>nodes.map(e=>({id:e.dataset.id,text:e.innerText})));console.log('REFS_READING_TASK_CHOICES '+JSON.stringify(candidates));assert(candidates.length,'real frozen inbox must expose actual task choices');
 const eligible=await page.evaluate(ids=>ids.find(id=>{const task=window.Demo.bTask?.(id);return task&&task.status==='ready'&&window.Demo.bCanEdit(task);}),candidates.map(x=>x.id));assert(eligible,'need a real editable prototype Task, no state injection');await page.locator(`[data-action="mail-select"][data-id="${eligible}"]`).first().click();await capture(page,'refs-frozen-task-materials-1440',{...identity,taskId:eligible});
 await page.locator(`[data-go="task/${eligible}"]`).first().click();await capture(page,'refs-frozen-task-full-page-1440',{...identity,taskId:eligible});
 await page.locator(`[data-action="b-edit"][data-id="${eligible}"]`).first().click();const form=page.locator('form[data-form="b-save"]'),picker=form.locator('[data-b-reference-picker]');await picker.waitFor();await capture(page,'refs-frozen-brief-picker-1440',{...identity,taskId:eligible});
 const body=form.locator('[name="body"]'),originalBody=await body.inputValue();await picker.locator('[data-b-ref-search-input]').fill('合成未命中的资料筛选');await capture(page,'refs-frozen-picker-search-1440',{...identity,taskId:eligible});await picker.locator('[data-b-ref-search-input]').fill('');
 const read=picker.locator('[data-action="b-ref-open"][data-kind="asset"]').first();assert(await read.count(),'frozen knowledge source must be available for actual reader interaction');await read.click();await page.getByRole('heading',{name:'参考资料 · 准确版本',exact:true}).waitFor();await capture(page,'refs-frozen-exact-source-reader-1440',{...identity,taskId:eligible});
 await page.locator('[data-action="b-ref-close"]').click();await picker.waitFor();assert.equal(await body.inputValue(),originalBody,'closing exact reader returns unchanged original editor');await page.setViewportSize({width:390,height:844});await capture(page,'refs-frozen-brief-picker-return-390',{...identity,taskId:eligible});
 assert.deepEqual(errors,[]);console.log('REFS_FROZEN_READING_COMPLETED '+JSON.stringify({taskId:eligible,frozenSHA256,returnedOriginalBody:true,errors}));
});


test('REFS pre-coding production baseline: actual saved Brief, inline picker and exact original source return',{timeout:60000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-refs-reading-')),host=await mailHost(dir);let browser;
 t.after(async()=>{try{await browser?.close();}finally{await host.close();rmSync(dir,{recursive:true,force:true});}});
 browser=await chromium.launch({headless:true,...(existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{})});const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const m=await page.request.get(host.origin+'/api/management').then(r=>r.json()),w=m.workspace.id;
 const post=async(path,input)=>{const r=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:w,operationId:crypto.randomUUID(),...input}});assert(r.ok(),await r.text());return r.json();};
 const c=(await post('/api/cases',{name:'REFS合成阅读Case'})).item,a=await post(`/api/cases/${c.id}/planning`,{expectedRevision:c.revision,expectedRound:c.round,expectedVersion:0,action:'save_agreement',content:'原约定正文：保留准确来源，不自动选择全部资料。'}),ref={kind:'case_agreement',workspaceId:w,caseId:c.id,recordId:a.record.id,version:1},body='# 原产品说明书\n\n准确阅读返回后，原保存版和编辑稿保持。',task=(await post('/api/tasks',{name:'REFS原产品阅读Task',caseId:c.id,initialBrief:{body,references:[ref],providedBy:'合成内容提供者'}})).item;
 const identity={sourceCommit:process.env.GITHUB_SHA??null,browser:browser.version(),node:process.version,identity:'actual unchanged production Brief components; synthetic isolated real Host; pre-coding baseline',health:await page.request.get(host.origin+'/api/health').then(r=>r.json())};
 await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).waitFor();await capture(page,'refs-production-original-brief-1440',identity);
 await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.locator('.brief-editor-reference').waitFor();assert.equal(await page.locator('[name=briefBody]').inputValue(),body);await capture(page,'refs-production-original-picker-1440',identity);
 await page.locator('.brief-editor-reference').getByRole('button',{name:'查看准确版',exact:true}).first().click();await page.getByRole('heading',{name:'参考资料 · 准确版本',exact:true}).waitFor();await page.locator('dialog .brief-markdown').waitFor();await capture(page,'refs-production-original-reader-1440',identity);await page.getByRole('button',{name:'关闭并继续原工作',exact:true}).click();assert.equal(await page.locator('[name=briefBody]').inputValue(),body);
 await page.setViewportSize({width:390,height:844});await capture(page,'refs-production-original-picker-390',identity);assert.equal(await page.locator('[name=briefBody]').inputValue(),body);assert.deepEqual(errors,[]);console.log('REFS_PRODUCTION_BASELINE_READING_COMPLETED '+JSON.stringify({sourceCommit:identity.sourceCommit,taskId:task.id,returnedOriginalBody:true,errors}));
});
