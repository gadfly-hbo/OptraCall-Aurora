import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {mailHost} from './mail-host.mjs';

test('SEM exact directory search preserves ordinary keyword fallback and reads the hit version',{timeout:150000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-sem-ui-')),host=await mailHost(dir);
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const browser=await chromium.launch({headless:true,executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(8000);
 const w=(await page.request.get(host.origin+'/api/management').then(r=>r.json())).workspace.id;
 const id=crypto.randomUUID(),snapshot={...emptyKnowledgeSnapshot(),name:'新客观察口径',body:'退款不计复购。',owner:'林青',source:'手册',conditions:'满 30 天'};
 snapshot.semantics.aliases='复购率';
 const r=await page.request.post(host.origin+'/api/knowledge/'+id+'/confirm',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:w,operationId:crypto.randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,reason:''}});
 assert(r.ok(),await r.text());
 await page.goto(host.origin+'/knowledge');
 const q=page.getByRole('textbox',{name:'搜索知识'});
 const mode=page.getByRole('combobox',{name:'搜索方式'});
 await mode.selectOption('semantic');await q.fill('复购率怎么定义');
 await page.getByText('筛选与排序',{exact:true}).click();
 await page.getByLabel('检索历史准确版本').check();
 await page.waitForURL(/history=1/);
 await page.locator('[name=knowledgeFilterCategory]').selectOption({label:'未分类'});
 await page.waitForURL(/category=/);
 assert.equal(await mode.inputValue(),'semantic');
 assert.equal(await q.inputValue(),'复购率怎么定义');
 await page.getByRole('button',{name:'搜索',exact:true}).click();
 await page.waitForURL(/semantic=1/);
 await page.getByRole('button',{name:'清除筛选'}).click();
 assert.equal(await mode.inputValue(),'keyword');assert.equal(await q.inputValue(),'');
 await page.goBack();
 await page.waitForURL(/semantic=1/);
 await page.locator('select[name=searchMode] option[value=semantic]:checked').waitFor({state:'attached'});
 assert.equal(await q.inputValue(),'复购率怎么定义');
 await page.goForward();
 await page.waitForURL(host.origin+'/knowledge');
 await page.locator('select[name=searchMode] option[value=keyword]:checked').waitFor({state:'attached'});
 if(await page.locator('.knowledge-search details').evaluate(d=>d.open))await page.getByText('筛选与排序',{exact:true}).click();
 await q.fill('复购率怎么定义');await mode.selectOption('semantic');await q.press('Enter');
 if(process.env.AURORA_SEMANTICA_PYTHON){
  await page.getByRole('button',{name:'重建语义索引'}).click();
  await page.getByText(/别名.*复购率/).first().waitFor({timeout:50000});
  const revised=await page.request.post(host.origin+'/api/knowledge/'+id+'/confirm',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:w,operationId:crypto.randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,
    snapshot:{...snapshot,name:'新客观察新版',owner:'王华',body:'新版保留退款记录。',semantics:emptyKnowledgeSnapshot().semantics},reason:'另定范围'}});
  assert(revised.ok(),await revised.text());
  await page.getByText('筛选与排序',{exact:true}).click();
  await page.getByLabel('检索历史准确版本').check();
  await page.getByText(/知识版本、范围或状态有变化/).waitFor();
  await page.getByRole('button',{name:'重建语义索引'}).click();
  await page.getByText(/别名.*复购率/).first().waitFor({timeout:50000});
  await page.reload();
  await page.getByText(/别名.*复购率/).first().waitFor({timeout:50000});
  assert.equal(await page.getByRole('combobox',{name:'搜索方式'}).inputValue(),'semantic');
  await page.getByText(/当前空间可读 1 份/).waitFor();
  await page.getByRole('cell',{name:'林青'}).waitFor();
  await page.getByText(/正文开头.*原句与页段定位未知/).waitFor();
  await page.getByText('命中准确 v1',{exact:true}).waitFor();
  await page.getByRole('button',{name:'v2',exact:true}).waitFor();
  await page.goto(host.origin+'/knowledge');
  await page.getByText(/别名.*复购率/).first().waitFor({timeout:50000});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('button',{name:'查看命中版'}).click();
  await page.getByRole('dialog').getByText('退款不计复购。',{exact:true}).waitFor();
  await page.keyboard.press('Escape');
 }else await page.getByText(/尚未连接本地语义引擎/).waitFor();
 await page.getByRole('button',{name:'改用关键词查找'}).click();
 await q.fill('新客观察');await q.press('Enter');
 assert.equal(await page.getByLabel('搜索方式').inputValue(),'keyword');
 if(process.env.AURORA_SEMANTICA_PYTHON){
  await page.getByRole('button',{name:'新客观察口径 · v1',exact:true}).waitFor();
  await page.getByRole('button',{name:'新客观察新版 · v2',exact:true}).waitFor();
 }else await page.getByText('新客观察口径',{exact:true}).first().waitFor();
 await page.route('**/api/knowledge/semantic',route=>route.fulfill({status:403,contentType:'application/json',body:'{}'}));
 await page.getByRole('combobox',{name:'搜索方式'}).selectOption('semantic');await q.press('Enter');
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
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'本地语义查询');
 }finally{finish();}

});
