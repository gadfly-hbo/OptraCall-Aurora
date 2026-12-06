import { chromium } from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import {writeFileSync} from 'node:fs';
const out='/workspace/scratch/i03t-independent-575e9fb',browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});
const results=[];
try{const page=await browser.newPage({viewport:{width:1440,height:1000},colorScheme:'light'});page.on('pageerror',e=>results.push({error:e.message}));await page.goto('http://127.0.0.1:3014/index.html#tasks');await page.waitForLoadState('networkidle');
async function snap(name){await page.screenshot({path:`${out}/${name}.png`,fullPage:false});results.push({name,url:page.url(),text:await page.locator('body').innerText(),dom:await page.locator('main').evaluate(el=>({classes:[...el.querySelectorAll('*')].map(x=>x.className).filter(x=>typeof x==='string'),selects:[...el.querySelectorAll('select')].map(x=>({name:x.name,value:x.value,options:[...x.options].map(o=>o.text)}))}))});}
await snap('frozen-center-1440');console.log((await page.locator('main').innerText()).slice(0,7000));console.log(await page.locator('main button').evaluateAll(es=>es.map(e=>({text:e.textContent.trim(),action:e.dataset.action,go:e.dataset.go,aria:e.ariaLabel}))));
await page.getByRole('button',{name:'新建任务',exact:true}).first().click();await snap('frozen-create-1440');console.log('form',await page.locator('form').evaluateAll(es=>es.map(e=>({dataset:{...e.dataset},html:e.innerHTML.slice(0,1200)}))));
await page.keyboard.press('Escape');await page.locator('[data-go^="task/"]').first().click();await snap('frozen-detail-1440');console.log('detail buttons',await page.locator('main button').evaluateAll(es=>es.map(e=>({text:e.textContent.trim(),action:e.dataset.action,go:e.dataset.go}))));
}catch(e){results.push({scriptFailure:e.stack});console.log(e.stack);}finally{writeFileSync(out+'/frozen-results.json',JSON.stringify(results,null,2));await browser.close();}
