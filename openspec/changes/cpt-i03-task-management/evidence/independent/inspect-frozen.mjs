import { chromium } from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import {writeFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});
try{const page=await browser.newPage({viewport:{width:1440,height:1000}});await page.goto('http://127.0.0.1:3014/');await page.waitForLoadState('networkidle');console.log('url',page.url());console.log((await page.locator('body').innerText()).slice(0,14000));console.log('buttons',await page.getByRole('button').allTextContents());await page.screenshot({path:'/workspace/scratch/i03t-independent-575e9fb/frozen-initial.png',fullPage:true});}finally{await browser.close();}
