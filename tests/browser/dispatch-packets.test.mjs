import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {fromBufferPromise} from 'yauzl';
import {mailHost} from './mail-host.mjs';

test('A01 A05–07 standalone unbound email, copy, exact Markdown, ZIP and later registration',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'dispatch-packets-')),host=await mailHost(dir);
 let browser;
 t.after(async()=>{try{await browser?.close();}finally{await host.close();rmSync(dir,{recursive:true,force:true});}});
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({executablePath});
 const page=await browser.newPage({viewport:{width:1440,height:940},permissions:['clipboard-read','clipboard-write']});
 page.setDefaultTimeout(4200);
 const errors=[],outbound=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(!r.url().startsWith(host.origin+'/')&&/^https?:/.test(r.url())||r.method()==='POST'&&/agent-mail|my-devices|market/.test(r.url()))outbound.push(r.url());});
 const {workspace}=await (await page.request.get(host.origin+'/api/workspace')).json();
 const r=await page.request.post(host.origin+'/api/tasks',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
  data:{workspaceId:workspace.id,operationId:crypto.randomUUID(),name:'开发一款网页小游戏',initialBrief:{body:'开发一款轻量的休闲游戏，支持手机和电脑。',references:[],providedBy:'仅限内部'}}});
 assert.equal(r.status(),201);
 const {item}=await r.json(),url=host.origin+'/tasks/'+item.id+'?tab=dispatch';
 const state=async()=>await (await page.request.get(host.origin+'/api/tasks/'+item.id+'/collaboration')).json();
 const first=await state();
 const button=name=>page.getByRole('button',{name,exact:true}).last(),click=name=>button(name).click();
 const shot=async name=>{
  if(process.env.AURORA_DISPATCH_EVIDENCE)await page.screenshot({path:join(process.env.AURORA_DISPATCH_EVIDENCE,name+'.png')});
  assert(await page.locator('.dispatch-sheet[open]').first().evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().bottom<=innerHeight));
 };
 try{
  await page.goto(url);await click('外发任务');await button('邮件外发').waitFor();
  assert.deepEqual(await page.getByRole('group',{name:'外发方式'}).getByRole('button').allTextContents(),['邮件外发','人工交接']);
  assert.equal(await button('邮件外发').getAttribute('aria-pressed'),'true');assert(await button('预览邮件').isDisabled());
  await shot('email-unbound');await click('人工交接');await shot('manual');
  const view=button('查看');
  await view.focus();await page.keyboard.press('Enter');
  const viewed=await page.locator('dialog dialog pre').textContent();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement?.textContent==='查看');
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(()=>!!document.activeElement?.closest('dialog[open]')));
  await view.click();await click('返回');
  await page.waitForFunction(()=>document.activeElement?.textContent==='查看');
  await click('复制说明书');await page.getByText('已复制说明书。',{exact:true}).waitFor();
  const text=await page.evaluate(()=>navigator.clipboard.readText());
  assert.equal(text,viewed);assert.match(text,/开发一款轻量的休闲游戏/);assert.match(text,/协作编号/);assert.doesNotMatch(text,/仅限内部/);
  const download=async name=>{const [file]=await Promise.all([page.waitForEvent('download'),click(name)]);return readFileSync(await file.path());};
  const md=await download('仅下载说明书');assert.match(md.toString(),/请通过原转交渠道/);
  await click('＋ 添加材料');
  const content=Buffer.from('完整原件\r\n');
  await page.locator('dialog[open] input[type=file]').setInputFiles({name:'玩法.md',mimeType:'text/markdown',buffer:content});
  await page.locator('dialog dialog label').filter({hasText:'玩法.md'}).locator('input:checked').waitFor();
  await click('确定');await shot('selected');
  const bytes=await download('导出交接包');
  const zip=await fromBufferPromise(bytes),files=new Map();
  try{
   for await(const entry of zip.eachEntry()){
    const parts=[];for await(const chunk of await zip.openReadStreamPromise(entry))parts.push(chunk);
    files.set(entry.fileName,Buffer.concat(parts));
   }
  }finally{zip.close();}
  assert.deepEqual([...files.keys()],['manifest.json','任务说明书 v1.md','玩法.md']);
  assert.deepEqual(files.get('玩法.md'),content);
  const manifest=JSON.parse(files.get('manifest.json'));
  for(const f of manifest.files)assert.equal(createHash('sha256').update(files.get(f.name)).digest('hex'),f.sha256);
  assert.deepEqual(await state(),first);
  await page.keyboard.press('Escape');await page.reload();await click('外发任务');await button('人工交接').waitFor();
  assert.equal(await button('人工交接').getAttribute('aria-pressed'),'true');
  assert.equal(await page.getByText('玩法.md',{exact:true}).count(),0);
  for(const width of [1024,390]){await page.setViewportSize({width,height:width===390?844:768});await shot('manual-'+width);}
  await click('登记交接');await page.getByPlaceholder('例如：自己 · Mac mini').fill('自己 · Mac mini');
  await page.keyboard.press('Escape');await button('人工交接').waitFor();
  await click('登记交接');await page.getByPlaceholder('例如：自己 · Mac mini').fill('自己 · Mac mini');
  await shot('register');await click('确认登记');
  await page.locator('dialog[open]').first().waitFor({state:'hidden'});
  const after=await state();
  assert.equal(after.currentHandoffId,manifest.code);assert.equal(after.handoffs[0].recipient,'自己 · Mac mini');
  assert.equal(after.facts.length,1);assert.equal(after.facts[0].materialsProvided,true);
  await page.setViewportSize({width:1440,height:940});
  const load=async(path,buffer,name)=>{
   await page.goto(host.origin+path);await click('导入说明书');
   await page.locator('dialog[open] input[type=file]').setInputFiles({name,mimeType:'application/octet-stream',buffer});
   await click('预览导入');
  };
  const damaged=Buffer.from(bytes);damaged[damaged.indexOf(content)]^=1;
  await load('/tasks',damaged,'改动.zip');
  await page.getByText(/无法导入。请检查/).waitFor();await page.keyboard.press('Escape');
  await load('/tasks',bytes,'交接包.zip');
  await button('创建本地草稿').waitFor();await shot('import-review');
  assert.equal(await page.locator('dialog pre').textContent(),files.get('任务说明书 v1.md').toString());
  await click('创建本地草稿');await page.waitForURL(/\/tasks\/[a-f0-9-]{36}$/);
  const task=page.url().split('/').at(-1);
  assert.notEqual(task,item.id);
  const result=await (await page.request.get(host.origin+'/api/tasks/'+task+'/collaboration/packets')).json();
  assert.equal(result.source.code,manifest.code);
  await page.goto(host.origin+'/tasks/'+task+'?tab=dispatch');await page.reload();
  const [saved]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'玩法.md',exact:true}).click()]);
  assert.deepEqual(readFileSync(await saved.path()),content);
  await page.getByLabel('已核对原信和要求').check();
  await click('承接并自行办理');
  await click('准备原信回复');
  await page.getByLabel('回复内容').fill('已完成手机和电脑试玩，跨端操作一致，记录见原信。');
  await click('确认保存');
  await button('已在原邮箱回复并核实原件').waitFor();
  await page.reload();
  await click('已在原邮箱回复并核实原件');
  await page.getByText('已登记本人回信，等待原派发方验收。').waitFor();
  if(process.env.AURORA_DISPATCH_EVIDENCE)await page.screenshot({path:join(process.env.AURORA_DISPATCH_EVIDENCE,'import-recorded.png')});
  await load('/mail',bytes,'交接包.zip');await click('打开原草稿');
  await page.waitForURL(host.origin+'/tasks/'+task);
  await load('/tasks',md,'说明书.md');await button('创建本地草稿').waitFor();await click('返回');await click('取消');
  await page.goto(host.origin+'/tasks');await click('导入说明书');await shot('import');
  await page.getByPlaceholder('粘贴对方发来的任务说明书').fill(text);
  await click('预览导入');await button('创建本地草稿').waitFor();await click('返回');await click('取消');
  assert.deepEqual(await state(),after);
  const missing=await page.request.post(host.origin+'/api/tasks',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:workspace.id,operationId:crypto.randomUUID(),name:'核对必需材料',initialBrief:{body:'请分析两份数据。\n必需文件：本月.csv\n必需材料：上月汇总',references:[],providedBy:''}}});
  await page.goto(host.origin+'/tasks/'+(await missing.json()).item.id+'?tab=dispatch');await click('外发任务');
  await page.getByText(/本月.csv、上月汇总/).waitFor();await click('人工交接');
  assert.ok(await button('复制说明书').isDisabled());
  await page.getByText(/本月.csv、上月汇总/).waitFor();await shot('missing-required');
  assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
 }catch(error){console.error(errors,(await page.locator('body').innerText()).slice(-340));throw error;}
});

test('F20 five-entry task inbox imports an unclaimed draft and resumes the original reply',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'receive-')),host=await mailHost(dir);
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await browser.close();await host.close();rmSync(dir,{recursive:true,force:true})});
 const p=await browser.newPage({viewport:{width:1360,height:860}});
 p.setDefaultTimeout(6000);
 const click=name=>p.getByRole('button',{name,exact:true}).last().click();
 const shot=async key=>{
  if(process.env.S34_SHOTS)await p.screenshot({path:join(process.env.S34_SHOTS,key+'.png')});
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
 };
 await p.goto(host.origin+'/?view=tasks');await p.getByPlaceholder('记一件事').click();
 await click('输入选项');await click('导入说明书');
 await p.getByPlaceholder('粘贴对方发来的任务说明书').fill('# 比较两家到货价\n\n协作编号：0813FAEF\n任务：T-000003 · 说明书 v2\n\n甲报价 9500 元，运费 300 元。乙包邮 10200 元。');
 await click('预览导入');await click('创建本地草稿');
 const verified=p.getByLabel('已核对原信和要求');
 await verified.waitFor();await shot('07-独立端受托');
 assert.equal(await p.getByRole('button',{name:'完成',exact:true}).count(),0);
 await click('继续写');
 await p.locator('[name=briefBody]').fill('本人临时备注，仅比较运费。');
 await click('保留稿并返回');
 const excerpt=p.locator('.sx-exchange').filter({hasText:'本人稿摘录 · 要求以原信为准'});
 await excerpt.getByText('本人临时备注，仅比较运费。').waitFor();
 assert.match(await excerpt.innerText(),/0813FAEF · v2/);
 await shot('12-区分本人稿');
 await verified.check();await click('承接并自行办理');
 await click('准备原信回复');await p.getByLabel('回复内容').fill('甲含运费 9800 元，比乙节省 400 元。');
 await shot('08-独立端回复');await click('确认保存');
 const record='已在原邮箱回复并核实原件';
 await p.getByRole('button',{name:record}).waitFor();await p.reload();
 await p.getByRole('button',{name:record}).waitFor();
 await click('更多操作');await click('外发与往来');
 await p.getByRole('heading',{name:'受托任务'}).waitFor();
 await p.locator('#mail-correspondence').getByRole('button',{name:record}).click();
 await p.getByText('已登记本人回信，等待原派发方验收。').waitFor();await shot('09-独立端登记');
});
