import {build} from '/workspace/OptraCall-Aurora/node_modules/esbuild/lib/main.js';
import {chromium} from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import {mkdirSync,copyFileSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {startLocalHost} from './wip-snapshot/src/server/local-host.ts';
const dir='/workspace/artifacts/gcore/independent',snap=dir+'/wip-snapshot';
mkdirSync(snap+'/dist/client',{recursive:true});
await build({entryPoints:[snap+'/src/client/app.tsx'],outfile:snap+'/dist/client/app.js',bundle:true,platform:'browser',target:'es2023',format:'esm',minify:true,define:{'process.env.NODE_ENV':'"production"'}});
copyFileSync(snap+'/src/client/index.html',snap+'/dist/client/index.html');
const frozen=createServer((q,r)=>{r.setHeader('content-type','text/html; charset=utf-8');r.end(readFileSync('/workspace/OptraCall-Aurora/reference/ui/case-gsa-04/candidate/OptraCall-Aurora-侧栏与星图全屏-候选04.html'));});await new Promise(r=>frozen.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});const result={};
try{
 await page.goto(`http://127.0.0.1:${frozen.address().port}/`);
 const goalNav=page.getByRole('button',{name:'目标管理',exact:true});if(await goalNav.count())await goalNav.first().click();else await page.locator('[data-go="management"]').first().click();
 await page.getByRole('heading',{name:'目标管理',exact:true}).waitFor();await page.screenshot({path:dir+'/frozen04-goals-1440.png',fullPage:true});
 result.baseline={title:await page.locator('h1').innerText(),choices:await page.locator('.gsa-goal-choice').count(),layout:await page.locator('.gsa-layout').evaluate(e=>({display:getComputedStyle(e).display,columns:getComputedStyle(e).gridTemplateColumns})),sourceShown:await page.locator('body').innerText().then(t=>t.includes('来源'))};
 await page.getByRole('button',{name:'新建目标',exact:true}).click();await page.screenshot({path:dir+'/frozen04-new-goal-1440.png',fullPage:true});result.baseline.editor=await page.locator('[data-form="ct-goal-save"]').innerText().catch(()=>page.locator('body').innerText());
 const host=await startLocalHost({dataDir:dir+'/wip-data',port:0});
 try{
 const w=host.workspace.id,c=host.management;
 const write=(name)=>c.goals.write({workspaceId:w,operationId:randomUUID(),action:'create',name,purpose:'合成准确定义',criterion:'人工明确判断标准',scope:'独立复核合成范围',period:'2026 Q4'}).definition;
 const first=write('第一个目标'),original=write('第二目标旧准确v1');
 const newer=c.goals.write({workspaceId:w,operationId:randomUUID(),action:'revise',goalId:original.id,expectedRevision:1,name:'第二目标新版v2',purpose:'新定义',criterion:'新标准',scope:'范围',period:'2027'}).definition;
 const ca=c.createCase({workspaceId:w,operationId:randomUUID(),name:'准确引用旧版的Case'});
 c.goals.link({workspaceId:w,operationId:randomUUID(),caseId:ca.id,expectedRevision:ca.revision,goalId:original.id,version:1});
 await page.goto(host.origin+`/cases/${ca.id}`);await page.getByRole('button',{name:'第二目标旧准确v1 · v1',exact:true}).waitFor();await page.screenshot({path:dir+'/wip-case-goal-v1.png',fullPage:true});
 await page.getByRole('button',{name:'第二目标旧准确v1 · v1',exact:true}).click();await page.locator('.goal-detail').waitFor();result.exactNavigation={url:page.url(),heading:await page.locator('.goal-detail h2').innerText(),expectedId:original.id,expectedVersion:1,firstGoal:first.id};await page.screenshot({path:dir+'/wip-wrong-exact-navigation.png',fullPage:true});
 await page.goto(host.origin+`/cases/${ca.id}`);const select=page.getByRole('combobox',{name:'选择Case主目标准确定义版',exact:true});await select.waitFor();await select.selectOption(`${first.id}:1`);await page.reload();await select.waitFor();await page.waitForFunction(()=>!document.querySelector('[aria-label="选择Case主目标准确定义版"]').disabled);result.caseDraft={afterReload:await select.inputValue(),expectedUnsavedChoice:`${first.id}:1`};
 await page.goto(host.origin+'/goals');await page.getByRole('button',{name:'新建目标',exact:true}).click();await page.getByLabel('目标名称',{exact:true}).fill('键盘与草稿检查');await page.keyboard.press('Escape');result.editorEscape={dialogStillVisible:await page.getByRole('dialog',{name:'新建目标',exact:true}).isVisible(),active:await page.evaluate(()=>document.activeElement.outerHTML)};
 await page.getByRole('button',{name:'关闭并保留草稿',exact:true}).click();
 for(const width of [1440,1024,390]){await page.setViewportSize({width,height:900});await page.screenshot({path:dir+`/wip-goals-${width}.png`,fullPage:true});result['viewport'+width]=await page.evaluate(()=>({rootWidth:document.documentElement.scrollWidth,viewport:innerWidth,content:document.querySelector('.content').getBoundingClientRect().toJSON()}));}
 await page.setViewportSize({width:1440,height:1000});await page.goto(host.origin+`/cases/${ca.id}`);await select.waitFor();await page.route('**/api/cases/*/goal',r=>r.abort('failed'));await page.reload();await page.getByText('暂时无法读取或保存，请保留原稿后重试。',{exact:true}).waitFor();result.failedCaseRead={falseUnassociatedClaim:await page.getByText('未关联正式目标，也可以持续推进此 Case。',{exact:true}).count()};await page.screenshot({path:dir+'/wip-case-read-failed.png',fullPage:true});
 }finally{await host.close();}
}finally{writeFileSync(dir+'/wip-browser-results.json',JSON.stringify(result,null,2));await browser.close();await new Promise(r=>frozen.close(r));}
console.log(JSON.stringify(result,null,2));
