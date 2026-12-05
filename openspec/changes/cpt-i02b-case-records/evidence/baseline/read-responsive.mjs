import {chromium} from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const out='/workspace/scratch/i02b-baseline', prior=JSON.parse(await fs.readFile(out+'/records-read.json','utf8'));
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try {
 const context=await browser.newContext({storageState:out+'/state-after.json',viewport:{width:390,height:844},timezoneId:'Asia/Shanghai',locale:'zh-CN'});
 const page=await context.newPage();await page.goto(prior.url,{waitUntil:'networkidle'});
 if(await page.locator('.sidebar.is-open .sidebar-close').isVisible())await page.locator('.sidebar.is-open .sidebar-close').click();
 await page.getByRole('button',{name:'决策与反馈',exact:true}).click();
 await page.screenshot({path:out+'/12-narrow-menu-closed.png',fullPage:true});
 console.log('theme controls',await page.locator('button').evaluateAll(es=>es.filter(e=>/theme|外观|主题/.test(e.outerHTML)).map(e=>({text:e.textContent,aria:e.getAttribute('aria-label'),data:e.dataset}))));
 console.log('narrow page',await page.title(), 'overflow',await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth})));
 await page.screenshot({path:out+'/13-narrow-current.png',fullPage:true});
 await browser.close();
} finally {await browser.close();}
