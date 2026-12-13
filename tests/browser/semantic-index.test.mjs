import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {mailHost} from './mail-host.mjs';

test('SEM exact directory search preserves ordinary keyword fallback and reads the hit version',{timeout:90000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-sem-ui-')),host=await mailHost(dir);
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const browser=await chromium.launch({headless:true,executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(8000);
 const w=(await page.request.get(host.origin+'/api/management').then(r=>r.json())).workspace.id;
 const id=crypto.randomUUID(),snapshot={...emptyKnowledgeSnapshot(),name:'新客观察口径',body:'退款不计复购。',source:'手册',conditions:'满 30 天'};
 snapshot.semantics.aliases='复购率';
 const r=await page.request.post(host.origin+'/api/knowledge/'+id+'/confirm',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:w,operationId:crypto.randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,reason:''}});
 assert(r.ok(),await r.text());
 await page.goto(host.origin+'/knowledge');
 const q=page.getByRole('textbox',{name:'搜索知识'});
 await q.fill('复购率怎么定义');await page.getByRole('button',{name:'语义查询',exact:true}).click();
 if(process.env.AURORA_SEMANTICA_PYTHON){
  await page.getByRole('button',{name:'重建语义索引'}).click();
  await page.getByText(/别名.*复购率/).first().waitFor({timeout:50000});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('button',{name:'查看命中版'}).click();
  await page.getByText('退款不计复购。',{exact:true}).last().waitFor();
  await page.keyboard.press('Escape');
 }else await page.getByText(/尚未连接本地语义引擎/).waitFor();
 await page.getByRole('button',{name:'改用关键词查找'}).click();
 await q.fill('新客观察');await q.press('Enter');
 await page.getByText('新客观察口径',{exact:true}).first().waitFor();
 await page.route('**/api/knowledge/semantic',route=>route.fulfill({status:403,contentType:'application/json',body:'{}'}));
 await page.getByRole('button',{name:'语义查询',exact:true}).click();
 await page.getByText(/无权读取此空间的语义结果/).waitFor();
 assert.equal(await page.getByRole('button',{name:'查看命中版'}).count(),0);
 await page.unroute('**/api/knowledge/semantic');
 let finish;
 const wait=new Promise(resolve=>{finish=resolve;});
 await page.route('**/api/knowledge/semantic',async route=>{await wait;await route.abort().catch(()=>{});});
 try{
  await page.getByRole('button',{name:'重新查询',exact:true}).click();
  await page.getByRole('button',{name:'取消查询',exact:true}).click();
  await page.getByText('已取消本次查询。').waitFor();
 }finally{finish();}

});
