import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';
import {releaseScenario} from './release-scenario.mjs';

// Preserve the committed writes on the live copy. Exercise missing-receipt
// recovery only on a separate pre-write copy, with the same browser origin.
async function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'restore-tabs-')),dir=join(root,'current'),prior=join(root,'prior');
 let host=await mailHost(dir);
 const origin=host.origin,port=Number(new URL(origin).port);
 t.after(async()=>{await host.close();rmSync(root,{recursive:true,force:true});});
 return {origin,async fork(){
  await host.close();cpSync(dir,prior,{recursive:true});host=await mailHost(dir,port);
  assert.equal(host.origin,origin);
 },async checkAndSwitch(settings,path){
  const response=settings.waitForResponse(r=>r.url().endsWith('/backup/preview'));
  await settings.getByLabel('选择备份文件').setInputFiles(path);
  assert.equal((await response).status(),409);
  await settings.getByText(/备份与当前成果/).waitFor();
  assert.equal(await settings.getByRole('dialog').count(),0);
  await host.close();host=await mailHost(prior,port);
  assert.equal(host.origin,origin);
  await settings.reload();await settings.getByRole('button',{name:'本地数据',exact:true}).click();
 }};
}

test('B08 two tabs retain the original text and require a fresh decision after restore',{timeout:50000},async t=>{
 const space=await fixture(t),o=space.origin;
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1440,height:960}});
 context.setDefaultTimeout(5000);
 const [settings,k,p]=await Promise.all([context.newPage(),context.newPage(),context.newPage()]);
 const button=(page,name)=>page.getByRole('button',{name,exact:true}).first();
 const {workspaceId}=await releaseScenario(o);
 const post=async(path,input)=>(await fetch(o+path,{method:'POST',headers:{Origin:o,'X-Aurora-Request':'1','Content-Type':'application/json'},
  body:JSON.stringify({workspaceId,operationId:crypto.randomUUID(),...input})})).json();
 let task;
 for(const city of ['杭州','南京']){
  const c=(await post('/api/cases',{name:city+'选址'})).item;
  task=(await post('/api/tasks',{caseId:c.id,name:'投资回报测算',initialBrief:{body:city+'报价依据',references:[],providedBy:''}})).item;
 }
 const brief=()=>fetch(o+'/api/tasks/'+task.id+'/brief').then(r=>r.json());
 const count=()=>fetch(o+'/api/knowledge').then(r=>r.json()).then(x=>x.totalReadable);
 const initial=await count();
 await settings.goto(o+'/settings');await button(settings,'本地数据').click();
 const download=settings.waitForEvent('download');
 await button(settings,'下载本地业务备份').click();
 const path=await (await download).path();
 await space.fork();
 const ids=[],drafts=[];
 for(const [page,route,log] of [[k,'**/api/knowledge/*/confirm',ids],[p,'**/brief/draft',drafts]]){
  await page.route(route,async r=>{
   log.push(r.request().postDataJSON().operationId);
   if(log.length!==1)return r.continue();
   const response=await r.fetch();assert.ok(response.ok());
   await r.abort('failed');
  });
 }
 await k.goto(o+'/knowledge');await button(k,'接收知识').click();
 await k.locator('[name=knowledgeName]').fill('旧知识待核');
 await k.locator('[name=knowledgeBody]').fill('保留原文');
 await button(k,'接收已确认知识').click();
 await button(k,'核对知识原结果').waitFor();
 await p.goto(o+'/mail?folder=drafts&task='+task.id);
 await button(p,'编辑说明书').click();
 const input=p.locator('[name=briefBody]');
 await input.fill('南京未交文字');
 await button(p,'核对说明书原结果').waitFor();
 assert.equal(await count(),initial+1);
 const current=settings.waitForEvent('download');
 await button(settings,'下载本地业务备份').click();
 await settings.getByLabel('选择备份文件').setInputFiles(await (await current).path());
 const dialog=settings.getByRole('dialog',{name:'恢复本地业务备份'});
 await dialog.waitFor();
 await settings.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await count(),initial+1);
 await space.checkAndSwitch(settings,path);
 assert.equal(await count(),initial);
 await settings.getByLabel('选择备份文件').setInputFiles(path);
 await dialog.getByRole('checkbox').check();
 let applied='',restores=0;
 await settings.route('**/api/workspace/backup/restore',async r=>{
  restores++;
  const response=await r.fetch();assert.equal(response.status(),200);
  applied=(await response.json()).token;
  await r.abort('failed');
 });
 let checked;await settings.route('**/backup/status',async r=>{const response=await r.fetch();checked=(await response.json()).token;await r.fulfill({response});});
 await Promise.all([settings.waitForNavigation(),button(settings,'确认恢复本地快照').click()]);
 assert.equal(checked,applied);
 assert.equal(restores,1);
 assert.equal(await p.evaluate(async()=>(await fetch('/api/workspace/backup/export',{method:'POST'})).status),409);
 await k.reload();await p.reload();
 await button(k,'核对知识原结果').click();
 await button(k,'核对知识原结果').waitFor({state:'hidden'});
 assert.equal(ids.length,1);assert.equal(await count(),initial);
 await k.locator('.knowledge-drafts summary').click();
 await button(k,'继续本稿').click();
 assert.equal(await k.locator('[name=knowledgeBody]').inputValue(),'保留原文');
 await Promise.all([k.waitForResponse(r=>r.url().endsWith('/confirm')&&r.ok()),button(k,'接收已确认知识').click()]);
 assert.equal(ids.length,2);assert.notEqual(ids[0],ids[1]);assert.equal(await count(),initial+1);
 await button(p,'核对说明书原结果').click();
 await button(p,'编辑说明书').or(button(p,'继续编辑稿')).first().click();
 await p.locator('.brief-conflict summary').click();
 assert.equal(await input.inputValue(),'南京未交文字');
 await p.waitForTimeout(800);
 assert.equal(drafts.length,1);assert.equal((await brief()).draft,null);
 await button(p,'已核对，以当前基准继续我的稿件').click();
 // Subscribe before the click. An async waitForFunction predicate returns
 // a truthy Promise even when its first GET still reports the previous version.
 await Promise.all([
  p.waitForResponse(r=>r.url()===o+'/api/tasks/'+task.id+'/brief/save'&&r.request().method()==='POST'&&r.ok()),
  button(p,'保存新版本').click(),
 ]);
 const saved=(await brief()).current;
 assert.equal(saved.version,2);
 assert.equal(saved.body,'南京未交文字');
 assert.equal(drafts.length,2);assert.notEqual(drafts[0],drafts[1]);
 // A new, unresolved write in this generation can still be checked after reload.
 await k.goto(o+'/knowledge');await button(k,'接收知识').click();
 await k.locator('[name=knowledgeName]').fill('恢复后的本次知识');
 await k.locator('[name=knowledgeBody]').fill('同代原操作');
 await k.route('**/api/knowledge/*/confirm',r=>{
  ids.push(r.request().postDataJSON().operationId);return r.abort('failed');
 },{times:1});
 await button(k,'接收已确认知识').click();
 await button(k,'核对知识原结果').waitFor();
 await k.reload();
 await button(k,'核对知识原结果').click();
 await button(k,'核对知识原结果').waitFor({state:'hidden'});
 assert.equal(ids.length,4);assert.equal(ids[2],ids[3]);assert.equal(await count(),initial+2);

 // New deliveries also query an upload before its first dispatch.
 await p.goto(o+'/tasks/'+task.id);
 await button(p,'交付与验收').click();await button(p,'＋ 导入已有成果').click();
 await p.getByLabel('核对依据',{exact:true}).selectOption('local:2');
 await p.getByLabel('交付名称',{exact:true}).fill('恢复后新建交付');
 await p.getByLabel('成果摘要',{exact:true}).fill('南京报价');
 await p.getByLabel('成果正文',{exact:true}).fill('按核对后的说明书整理。');
 await p.getByLabel('原件文件',{exact:true}).setInputFiles({name:'报价.md',mimeType:'text/markdown',buffer:Buffer.from('南京')});
 const uploads=[];
 p.on('response',r=>{if(r.url()===o+'/api/contents')uploads.push(r.status());});
 await button(p,'导入并校验本地材料').click();
 await p.getByRole('dialog').waitFor({state:'hidden'});
 assert.deepEqual(uploads,[201,201]);
});

test('B08 restored original and ZIP require new operations when lookup finds neither receipt',{timeout:50000},async t=>{
 const space=await fixture(t),o=space.origin;
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(()=>browser.close());
 const context=await browser.newContext();
 context.setDefaultTimeout(6500);
 const [settings,k,m]=await Promise.all([context.newPage(),context.newPage(),context.newPage()]);
 const button=(page,name)=>page.getByRole('button',{name,exact:true}).first();
 await releaseScenario(o);
 await settings.goto(o+'/settings');await button(settings,'本地数据').click();
 const download=settings.waitForEvent('download');
 await button(settings,'下载本地业务备份').click();
 const path=await (await download).path();
 await space.fork();
 // Let the browser send the original multipart/binary request. Drop only its confirmed response.
 const file={name:'original.md',mimeType:'text/markdown',buffer:Buffer.from('# synthetic')};
 const zip='tests/fixtures/knowledge-delivery-packages/archives/normal-minimal.zip';
 const originals=[],packages=[];
 for(const [page,endpoint,ids] of [[k,'/api/contents',originals],[m,'/api/knowledge-packages/materials',packages]]){
  await page.exposeFunction('recordReceipt',(status,id)=>ids.push([status,id]));
  await page.addInitScript(endpoint=>{
   if(sessionStorage.getItem('lost'))return;
   const send=window.fetch;
   window.fetch=async(url,init)=>{
    const r=await send(url,init);
    if(url===endpoint&&init?.method==='POST'){
     sessionStorage.setItem('lost','yes');
     await window.recordReceipt(r.status,(await r.json()).operationId);
     throw new TypeError('lost response');
    }
    return r;
   };
  },endpoint);
  await page.goto(o+'/knowledge');
 }
 const openFile=async()=>{
  await button(k,'接收知识').click();
  await k.getByText('来源、原件与确认依据',{exact:true}).click();
 };
 const select=async()=>{
  await m.getByLabel('选择规范知识 ZIP',{exact:true}).setInputFiles(zip);
  await m.getByText('规范包预检完成',{exact:true}).waitFor();
 };
 await openFile();await k.locator('[name=knowledgeName]').fill('待核对原件');
 await k.getByLabel('选择本地知识原件',{exact:true}).setInputFiles(file);
 await k.getByRole('alert').filter({hasText:'原件保存结果仍待核对'}).waitFor();
 await button(m,'接收规范包').click();await select();await button(m,'保存所选材料').click();
 await m.getByRole('alert').filter({hasText:'原请求已保全'}).waitFor();
 for(const ids of [originals,packages]){assert.equal(ids[0][0],201);assert.ok(ids[0][1]);}
 await space.checkAndSwitch(settings,path);
 await settings.getByLabel('选择备份文件').setInputFiles(path);
 const dialog=settings.getByRole('dialog',{name:'恢复本地业务备份'});
 await dialog.getByRole('checkbox').check();
 await Promise.all([settings.waitForNavigation(),button(settings,'确认恢复本地快照').click()]);
 await Promise.all([k.reload(),m.reload()]);
 const writes=[];
 for(const page of [k,m])page.on('request',r=>{
  if(r.method()==='POST'&&/\/api\/(contents|knowledge-packages\/materials)$/.test(r.url()))writes.push(r.url());
 });
 await openFile();
 await k.getByLabel('补选同一原件 original.md').setInputFiles(file);
 await k.getByText(/恢复后未找到原保存记录/).waitFor();
 await m.getByText(/本机保留 1 份材料原请求/).click();await button(m,'核对原材料请求').click();
 await select();await button(m,'续办原材料保存').click();
 await m.getByText(/恢复后未找到原材料记录/).waitFor();
 assert.deepEqual(writes,[]);
 await button(k,'移出本稿').click();
 for(const [page,endpoint,ids,adopt] of [
  [k,'/api/contents',originals,()=>k.getByLabel('选择本地知识原件',{exact:true}).setInputFiles(file)],
  [m,'/api/knowledge-packages/materials',packages,()=>button(m,'重新保存所选材料').click()]
 ]){
  const response=page.waitForResponse(o+endpoint);
  await adopt();const r=await response;
  assert.equal(r.status(),201);const {operationId}=await r.json();
  assert.ok(operationId);assert.notEqual(operationId,ids[0][1]);
 }
 assert.equal(writes.length,2);
});
