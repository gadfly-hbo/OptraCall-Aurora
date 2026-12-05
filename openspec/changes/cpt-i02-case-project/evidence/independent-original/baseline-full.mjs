import { chromium } from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import { writeFileSync } from 'node:fs';
const out='/workspace/scratch/aurora-i02-independent/baseline';
const b=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'}); const c=await b.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'}); const p=await c.newPage();
const snap=async name=>{await p.waitForTimeout(150);await p.screenshot({path:out+'/'+name+'.png',fullPage:true});writeFileSync(out+'/'+name+'.txt',await p.locator('body').innerText());};
await p.goto('http://127.0.0.1:3013/#cases');
await p.locator('[data-action=new-case]').click(); await snap('new-case-1440'); await p.keyboard.press('Escape');
await p.getByRole('button',{name:'提升新客 30 日复购',exact:true}).last().click(); await snap('case-detail-1440-light');
writeFileSync(out+'/detail-controls.json',JSON.stringify(await p.locator('button').evaluateAll(es=>es.map(e=>({text:e.textContent,action:e.dataset.action}))),null,2));
await p.goto('http://127.0.0.1:3013/#cases'); await p.locator('[data-action=case-view][data-value=cards]').click(); await snap('cases-cards-1440-light');
await p.locator('[data-action=case-index][data-value=projects]').click(); await snap('project-cards-1440-light');
await p.locator('main button[data-go^="project/"]').first().click(); await snap('project-detail-1440-light');
for (const [w,h] of [[1440,1000],[1024,900],[390,844]]) { await p.setViewportSize({width:w,height:h}); await snap('project-'+w+'-light'); }
await p.locator('[data-action=toggle-theme]').click(); await snap('theme-selector');
await c.storageState({path:out+'/state.json'});await b.close();
