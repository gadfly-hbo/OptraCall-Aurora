import { chromium } from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, cpSync, rmSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root=mkdtempSync('/tmp/aurora-status-original-');
cpSync('/workspace/scratch/aurora-i02-independent/frozen-runtime/dist',root+'/dist',{recursive:true});
const child=spawn(process.execPath,[root+'/dist/server/main.mjs'],{env:{...process.env,AURORA_PORT:'0',AURORA_DATA_DIR:root+'/data'},stdio:['ignore','pipe','pipe']});
const exited=new Promise(r=>child.once('exit',r));let browser;
try {
 const origin=await new Promise((resolve,reject)=>{let data='';const timer=setTimeout(()=>reject(Error('readiness timeout')),10000);child.stdout.on('data',chunk=>{data+=chunk;for(const line of data.split('\n').slice(0,-1)){try{const event=JSON.parse(line);if(event.event==='listening'){clearTimeout(timer);resolve(event.origin);}}catch{}}});});
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});const page=await browser.newPage();page.setDefaultTimeout(6000);
 await page.goto(origin+'/cases');await page.getByRole('button',{name:'新建 Case',exact:true}).first().click();await page.locator('input[name=name]').fill('原候选状态导航待核');await page.getByRole('button',{name:'创建 Case',exact:true}).click();await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);const id=page.url().split('/').at(-1);
 await page.route(`**/api/cases/${id}/status`,async route=>{await route.fetch();await route.abort('failed');},{times:1});await page.getByRole('button',{name:'待观察',exact:true}).click();await page.getByRole('button',{name:'核对原结果并重试',exact:true}).waitFor();await page.locator('.primary-nav').getByRole('button',{name:'Case',exact:true}).click();
 const count=await page.getByRole('button',{name:/核对原结果并重试|核对原推进状态结果/}).count();const detail=await(await page.request.get(origin+'/api/cases/'+id)).json();const health=await(await page.request.get(origin+'/api/health')).json();const result={count,expected:1,detail,health,viewport:page.viewportSize(),time:new Date().toISOString()};
 writeFileSync('/workspace/OptraCall-Aurora/openspec/changes/cpt-i02-case-project/evidence/review-f05-status-red.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));assert.equal(count,1,'Original committed UNKNOWN must remain reachable after navigation');
} finally {await browser?.close();child.kill('SIGTERM');await exited;rmSync(root,{recursive:true,force:true});}
