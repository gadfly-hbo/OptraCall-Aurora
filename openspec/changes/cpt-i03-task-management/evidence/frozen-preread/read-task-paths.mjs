import { chromium } from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const out='/workspace/scratch/i03t-baseline/stage3c';await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});
const observations=[];
try {
 const context=await browser.newContext({viewport:{width:1440,height:1000},storageState:'/workspace/scratch/i03t-baseline/stage2/storage.json'});
 const page=await context.newPage();
 async function snap(name){
  const file=out+'/'+name+'.png';await page.screenshot({path:file});
  const data=await page.evaluate(()=>({text:document.querySelector('main')?.innerText,dialogs:[...document.querySelectorAll('form[data-form]')].map(f=>({form:f.dataset.form,text:f.innerText,controls:[...f.elements].map(x=>({tag:x.tagName,name:x.name,value:x.value,options:x.options?[...x.options].map(o=>({value:o.value,label:o.text,disabled:o.disabled})):undefined}))})),skeleton:[...document.querySelectorAll('.tt-task-heading,.tt-freshness,.tx-detail-grid,.tx-main-column,.tx-task-sidebar,.modal,.drawer,.tt-query,.tt-kanban')].map(n=>({class:n.className,rect:n.getBoundingClientRect().toJSON(),display:getComputedStyle(n).display,columns:getComputedStyle(n).gridTemplateColumns}))}));
  const row={name,url:page.url(),at:new Date().toISOString(),viewport:page.viewportSize(),sha256:createHash('sha256').update(await readFile(file)).digest('hex'),...data};observations.push(row);await writeFile(out+'/'+name+'.json',JSON.stringify(row,null,2));console.log(name,JSON.stringify(data.dialogs));
 }
 await page.goto('http://127.0.0.1:3014/#task/t01');await page.locator('#t-task-detail').waitFor();
 await page.locator('[data-action="t-edit"]').first().click();await page.locator('form[data-form="t-edit"]').waitFor();await snap('task-edit');
 await page.keyboard.press('Escape');
 await page.locator('[data-action="t-organize"]').click();await page.locator('form[data-form="p-organize-tasks"]').waitFor();await snap('task-organize');await page.keyboard.press('Escape');
 await page.locator('[data-action="t-terminate"]').click();const term=page.locator('form[data-form="t-terminate"]');await term.waitFor();await snap('task-terminate-form');
 await term.locator('[name="reason"]').fill('基准阅读：当前验证方向暂不推进。');await term.locator('button[type="submit"]').click();await page.locator('[data-action="t-restore"]').first().waitFor();await snap('task-terminated');
 await page.locator('[data-action="t-restore"]').first().click();const restore=page.locator('form[data-form="t-restore"]');await restore.waitFor();await snap('task-restore-form');await restore.locator('[name="reason"]').fill('基准阅读：重新核对后恢复准备。');await restore.locator('button[type="submit"]').click();await page.locator('[data-action="t-terminate"]').waitFor();await snap('task-restored');
 await page.locator('[data-action="t-history"]').first().click();await snap('task-process');await page.keyboard.press('Escape');
 await page.goto('http://127.0.0.1:3014/#tasks');await page.locator('.tt-directory-table').waitFor();await page.getByLabel('任务状态',{exact:true}).selectOption('all');await snap('task-center-all');
 const done=page.locator('[data-task-id][data-status="done"] [data-go]').first();if(await done.count()){await done.click();await page.locator('[data-action="t-followup"]').first().click();await snap('task-followup-options');await page.locator('form[data-form="t-followup"] button[type="submit"]').click();await page.locator('form[data-form="task-create"]').waitFor();await snap('task-followup-draft');await page.keyboard.press('Escape');}
 await context.storageState({path:out+'/storage.json'});
 await writeFile(out+'/observations.json',JSON.stringify(observations,null,2));
} catch(error){await writeFile(out+'/observations.json',JSON.stringify(observations,null,2));throw error;}
finally{await browser.close();}
