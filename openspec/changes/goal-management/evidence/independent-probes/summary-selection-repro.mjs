import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
const repo=process.env.AURORA_REVIEW_REPO??process.cwd();
const {chromium}=createRequire(join(repo,'package.json'))('playwright');
const {mailHost}=await import(pathToFileURL(join(repo,'tests/browser/mail-host.mjs')));
const {browserEvidence}=await import(pathToFileURL(join(repo,'tests/browser/browser-evidence.mjs')));
// Independent expectation from GG06/G04-7: the observation named by an explicit
// selection action must be the observation in the formal request and receipt.
test('independent GG06 stale select draft must never silently select a different observation',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-independent-summary-'));let host,browser;
 t.after(async()=>{try{await browser?.close();}finally{try{await host?.close();}finally{rmSync(dir,{recursive:true,force:true});}}});
 host=await mailHost(dir);browser=await chromium.launch({headless:true,executablePath:process.env.AURORA_BROWSER_EXECUTABLE??'/usr/bin/google-chrome'});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();page.setDefaultTimeout(10000);
 const pageerrors=[];page.on('pageerror',e=>pageerrors.push(String(e)));
 const management=await page.request.get(host.origin+'/api/management').then(r=>r.json()),w=management.workspace.id;
 async function post(path,data){const r=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data});assert(r.ok(),await r.text());return r.json();}
 const created=await post('/api/goals',{workspaceId:w,operationId:randomUUID(),action:'create',name:'独立复核摘要目标',purpose:'只记录合成事实',criterion:'判断与事实分开',period:'合成期间',scope:'合成范围',details:{kind:'quantitative',direction:'gte',target:10,unit:'件',owner:'',caliber:'相同口径',source:'合成确认',confirmedBy:'',confirmedAt:null,sources:[]},reason:''}),id=created.definition.id;
 const observation=(text,value,date)=>({value,text,observedAt:date,source:'合成观察',caliber:'相同口径',period:'合成期间',scope:'合成范围',unit:'件',sample:'合成样本',limits:'',comparability:'confirmed',maturity:'confirmed'});
 const first=await post(`/api/goals/${id}/manage`,{workspaceId:w,operationId:randomUUID(),goalVersion:1,expectedRevision:1,kind:'observation',action:'record',data:observation('观察A，先保留指定稿',1,'2026-11-01'),sources:[]});
 const second=await post(`/api/goals/${id}/manage`,{workspaceId:w,operationId:randomUUID(),goalVersion:1,expectedRevision:2,kind:'observation',action:'record',data:observation('观察B，本次明确指定',2,'2026-11-02'),sources:[]});
 await page.goto(host.origin+`/goals?goal=${id}&version=1`);
 const a=page.locator(`[data-goal-record="${first.record.id}"]`),b=page.locator(`[data-goal-record="${second.record.id}"]`);
 await a.getByRole('button',{name:'指定为本版摘要',exact:true}).click();await page.getByLabel('记录原因',{exact:true}).fill('A的未提交理由');await page.getByRole('button',{name:'关闭并保留草稿',exact:true}).click();
 await b.getByRole('button',{name:'指定为本版摘要',exact:true}).click();
 const explanation=await page.getByRole('dialog').innerText();assert(explanation.includes(second.record.id),'the reopened action must identify B');
 await page.getByLabel('记录原因',{exact:true}).fill('本次选择B的明确理由');
 await browserEvidence(page,'independent-summary-select-B-before',{review:'g_full_cold_review_01',first:first.record.id,second:second.record.id,explanation});
 const sentPromise=page.waitForRequest(r=>r.url().endsWith(`/api/goals/${id}/manage`)&&r.method()==='POST');await page.getByRole('button',{name:'保存管理记录',exact:true}).click();const sent=(await sentPromise).postDataJSON();
 await page.getByRole('dialog').waitFor({state:'hidden'});const detail=await page.request.get(host.origin+`/api/goals/${id}/detail?version=1`).then(r=>r.json());
 await browserEvidence(page,'independent-summary-select-B-after',{review:'g_full_cold_review_01',expected:second.record.id,sent:sent.data.observationId,actual:detail.summary.record?.id,pageerrors});
 console.log('INDEPENDENT_SUMMARY_REPRO '+JSON.stringify({first:first.record.id,second:second.record.id,displayed:explanation,sent,actual:detail.summary.record?.id,pageerrors}));
 assert.equal(sent.data.observationId,second.record.id,'action says B: retained A draft must not silently control the formal selected observation');
 assert.equal(detail.summary.record?.id,second.record.id);assert.deepEqual(pageerrors,[]);
});
