import {chromium} from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';import{writeFileSync}from'node:fs';
const out='/workspace/scratch/aurora-i02-independent/baseline';const b=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'});const c=await b.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});const p=await c.newPage();
const snap=async n=>{await p.waitForTimeout(120);await p.screenshot({path:out+'/'+n+'.png',fullPage:true});writeFileSync(out+'/'+n+'.txt',await p.locator('body').innerText());};
const theme=async t=>{await p.locator('[data-action=toggle-theme]').click();await p.locator('select[name=mode]').selectOption(t);await p.getByRole('button',{name:'应用外观',exact:true}).click();};
await p.goto('http://127.0.0.1:3013/#cases');await p.locator('[data-action=case-index][data-value=projects]').click();await p.locator('[data-action=case-view][data-value=cards]').click();await snap('projects-cards-1440-light');
await p.goto('http://127.0.0.1:3013/#cases');await p.getByRole('button',{name:'提升新客 30 日复购',exact:true}).last().click();
await p.locator('[data-action=edit-case]').first().click();await snap('edit-case-1440-light');await p.keyboard.press('Escape');await p.locator('[data-action=close-case]').click();await snap('close-case-1440-light');await p.keyboard.press('Escape');
for(const t of ['light','dark']){await theme(t);for(const[w,h]of[[1440,1000],[1024,900],[390,844]]){await p.setViewportSize({width:w,height:h});await snap('case-'+w+'-'+t);}}
await p.setViewportSize({width:1440,height:1000});await p.locator('[data-action=case-tab][data-tab=projects]').click();await p.getByRole('button',{name:'首购后触达体验改版',exact:true}).click();
for(const t of ['light','dark']){await theme(t);for(const[w,h]of[[1440,1000],[1024,900],[390,844]]){await p.setViewportSize({width:w,height:h});await snap('project-'+w+'-'+t);}}
await b.close();
