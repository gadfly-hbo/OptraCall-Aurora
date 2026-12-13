import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync,existsSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';import {refsReadingEvidence} from './refs-reading-evidence.mjs';

test('WH01/03/04 actual product workspace rename, original historical knowledge search and exact reader return',{timeout:90000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-wh-browser-')),h=await mailHost(dir);let browser;
 t.after(async()=>{try{await browser?.close();}finally{await h.close();rmSync(dir,{recursive:true,force:true});}});const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const m=await page.request.get(h.origin+'/api/management').then(r=>r.json()),w=m.workspace.id;
 const post=async(path,input)=>{const r=await page.request.post(h.origin+path,{headers:{Origin:h.origin,'X-Aurora-Request':'1'},data:{workspaceId:w,operationId:crypto.randomUUID(),...input}});assert(r.ok(),await r.text());return r.json();};
 await post('/api/cases',{name:'WH真实合成Case'});await post('/api/tasks',{name:'WH独立真实Task',initialBrief:{body:'原要求保留，尚未外发。',references:[],providedBy:''}});
 const k=crypto.randomUUID(),snapshot={name:'WH准确知识原名',body:'原确认知识独有词：历史星光😀',category:'未分类',summary:'WH合成摘要',owner:null,tags:[],scope:'',conditions:'',validFrom:null,validUntil:null,source:'合成公开测试',externalConfirmation:{by:null,at:null},semantics:{concepts:'',aliases:'',entities:'',mappings:'',relations:'',note:'',rawJson:null},originals:[]};await post('/api/knowledge/'+k+'/confirm',{id:undefined,expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,reason:''});await post('/api/knowledge/'+k+'/confirm',{id:undefined,expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...snapshot,name:'WH准确知识新版',body:'当前新正文，原版不替换。'},reason:'新确认'});
 const identity={sourceCommit:process.env.GITHUB_SHA??null,browser:browser.version(),node:process.version,health:await page.request.get(h.origin+'/api/health').then(r=>r.json()),identity:'actual built candidate Host/UI with synthetic isolated local records; no model/remote'};
 await page.goto(h.origin+'/mail');await page.locator('.workspace-switcher').getByText(m.workspace.name,{exact:true}).waitFor();await page.locator('.global-search').waitFor();assert.equal(await page.locator('.global-search').isEnabled(),true,'real product search entry must be connected, not disabled');await page.locator('.global-search').click();const search=page.getByRole('dialog',{name:'搜索工作空间',exact:true});await search.waitFor();const query=search.getByRole('searchbox',{name:'搜索全部本地对象'});await query.fill('历史星光');await search.getByLabel('包括正文',{exact:true}).check();await search.getByLabel('包括历史版本',{exact:true}).check();await search.getByRole('button',{name:'知识 v1',exact:true}).waitFor();assert.equal(await search.locator('mark').first().innerText(),'历史星光');assert.equal(await search.getByRole('button',{name:'知识',exact:true}).innerText(),'知识 1');await refsReadingEvidence(page,'wh-product-search-old-exact-1440',identity);await search.getByRole('button',{name:'知识 v1',exact:true}).click();const reader=page.getByRole('dialog',{name:'参考资料 · 准确版本',exact:true});await reader.waitFor();await reader.getByText(snapshot.body,{exact:false}).waitFor();assert((await reader.innerText()).includes(snapshot.body));assert.match(await reader.locator('.task-exact-meta').innerText(),/\d{4}.*GMT/u);await page.keyboard.press('Escape');assert.equal(await query.inputValue(),'历史星光');await page.setViewportSize({width:390,height:844});await refsReadingEvidence(page,'wh-product-search-return-390',identity);await page.keyboard.press('Escape');await page.setViewportSize({width:1440,height:1000});
 await page.locator('.workspace-switcher').click();const space=page.getByRole('dialog',{name:'本地工作空间',exact:true});await space.getByLabel('空间名称',{exact:true}).fill('WH改名原工作空间');await space.getByRole('button',{name:'保存空间名称',exact:true}).click();await space.waitFor({state:'hidden'});assert.equal((await page.request.get(h.origin+'/api/workspace').then(r=>r.json())).workspace.name,'WH改名原工作空间');await page.reload();await page.locator('.workspace-switcher').getByText('WH改名原工作空间',{exact:true}).waitFor();assert((await page.locator('.workspace-switcher').innerText()).includes('WH改名原工作空间'));assert.equal((await page.request.get(h.origin+'/api/workspace').then(r=>r.json())).workspace.id,w);await refsReadingEvidence(page,'wh-product-workspace-renamed-1440',identity);assert.deepEqual(errors,[]);
});

test('WH03/11 global search remains visible and keyboard accessible when entering narrow and medium views directly',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-wh-search-width-')),host=await mailHost(dir);let browser;
 t.after(async()=>{try{await browser?.close();}finally{await host.close();rmSync(dir,{recursive:true,force:true});}});
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
 const page=await browser.newPage();page.setDefaultTimeout(5000);
 for(const width of [390,760,767,768,960,961,1024,1200,1201,1440]){
  await page.setViewportSize({width,height:width===390?844:1000});await page.goto(host.origin+'/mail');
  const trigger=page.locator('.global-search');await trigger.waitFor({state:'attached'});
  assert.ok(await trigger.isVisible(),'search visible at '+width);
  await page.waitForFunction(()=>!document.querySelector('.global-search').disabled);
  assert.ok(await trigger.evaluate(el=>{const rect=el.getBoundingClientRect(),next=el.nextElementSibling.getBoundingClientRect();return rect.width>=33&&rect.height>=33&&rect.right<=next.left&&rect.left>=el.previousElementSibling.getBoundingClientRect().right&&el.closest('header').scrollWidth<=innerWidth;}),'usable search button at '+width);
  if(width===390||width===1024||width===1440){
   await refsReadingEvidence(page,'wh-product-mail-search-'+width,{browser:browser.version(),identity:'fresh mailbox at original viewport'});
   await trigger.click();const dialog=page.getByRole('dialog',{name:'搜索工作空间',exact:true});await dialog.waitFor();
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   assert.equal(await trigger.evaluate(e=>document.activeElement===e),true);
   await page.keyboard.press('Control+k');await dialog.waitFor();await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  }
 }
});
