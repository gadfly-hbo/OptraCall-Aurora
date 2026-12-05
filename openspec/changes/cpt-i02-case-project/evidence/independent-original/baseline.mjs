import { chromium } from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
const out='/workspace/scratch/aurora-i02-independent'; mkdirSync(out+'/baseline',{recursive:true});
const b=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'}); const c=await b.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'}); const p=await c.newPage();
await p.goto('http://127.0.0.1:3013/#cases'); await p.waitForTimeout(500);
writeFileSync(out+'/baseline/dom.txt',await p.locator('body').innerText());
writeFileSync(out+'/baseline/controls.json',JSON.stringify(await p.locator('button,select,input').evaluateAll(es=>es.map(e=>({tag:e.tagName,text:e.textContent,action:e.dataset.action,name:e.name,options:e.tagName==='SELECT'?[...e.options].map(o=>[o.value,o.text]):null}))),null,2));
await p.screenshot({path:out+'/baseline/cases-1440-light.png',fullPage:true});
await b.close();
