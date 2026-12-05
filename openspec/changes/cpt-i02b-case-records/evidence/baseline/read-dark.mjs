import {chromium} from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const out='/workspace/scratch/i02b-baseline', prior=JSON.parse(await fs.readFile(out+'/records-read.json','utf8'));
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try {
 const context=await browser.newContext({storageState:out+'/state-after.json',viewport:{width:390,height:844},timezoneId:'Asia/Shanghai',locale:'zh-CN'});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(prior.url,{waitUntil:'networkidle'});
 if(await page.locator('.sidebar.is-open .sidebar-close').isVisible())await page.locator('.sidebar.is-open .sidebar-close').click();
 await page.getByRole('button',{name:'决策与反馈',exact:true}).click();
 await page.locator('[data-action="toggle-theme"]').click();await page.locator('form[data-form="theme-preference"] select[name="mode"]').selectOption('dark');await page.getByRole('button',{name:'应用外观',exact:true}).click();
 await page.screenshot({path:out+'/14-dark-390.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1050});await page.screenshot({path:out+'/15-dark-1440.png',fullPage:true});
 const state={browser:browser.version(),errors,time:new Date().toISOString(),theme:await page.locator('html').getAttribute('data-theme'),url:page.url()};
 await fs.writeFile(out+'/dark-read.json',JSON.stringify(state,null,2));console.log(state);
} finally {await browser.close();}
