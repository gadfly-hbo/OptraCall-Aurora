import {chromium} from './source/node_modules/playwright/index.mjs';
import {writeFileSync} from 'node:fs';
const out='/workspace/scratch/i02c-review-665d4fa', browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium'}),context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
await page.goto('http://127.0.0.1:3014/#project/p01');await page.locator('.pc-layout').waitFor();
await page.screenshot({path:out+'/screenshots/freeze-project-1440-light.png',fullPage:true});
writeFileSync(out+'/raw/freeze-project-initial.txt',await page.locator('body').innerText());
writeFileSync(out+'/raw/freeze-dom.json',JSON.stringify(await page.evaluate(()=>({title:document.title,buttons:[...document.querySelectorAll('button')].map(e=>({text:e.innerText,action:e.dataset.action})),details:[...document.querySelectorAll('details')].map(e=>({summary:e.querySelector('summary')?.innerText,open:e.open})),skeleton:[...document.querySelectorAll('.pc-layout,.pc-main-column,.pc-side-column')].map(e=>({class:e.className,bounds:e.getBoundingClientRect().toJSON(),columns:getComputedStyle(e).gridTemplateColumns,gap:getComputedStyle(e).gap}))})),null,2));
console.log((await page.locator('body').innerText()).slice(0,6000));await browser.close();
