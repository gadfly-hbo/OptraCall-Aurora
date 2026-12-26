import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

async function start(t){
 const dir=mkdtempSync(join(tmpdir(),'five-')),host=await mailHost(dir),b=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const ctx=await b.newContext({viewport:{width:1360,height:860}}),p=await ctx.newPage(),errors=[],requests=[];
 p.setDefaultTimeout(5500);
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST')requests.push(new URL(r.url()).pathname)});
 t.after(async()=>{await b.close();await host.close();rmSync(dir,{recursive:true,force:true});assert.deepEqual(errors,[]);assert(!requests.some(r=>r.includes('/assistant/send')))});
 await p.goto(host.origin+'/');await p.getByPlaceholder('想做什么？').waitFor();
 const btn=n=>p.getByRole('button',{name:n,exact:true}).last(),click=n=>btn(n).click(),fill=(n,x)=>p.getByLabel(n,{exact:true}).last().fill(x);
 const tasks=async()=> (await (await p.request.get(host.origin+'/api/tasks')).json()).tasks.map(t=>t.item);
 return {p,btn,click,fill,tasks,host,requests};
}

test('L01–04, L11 local language preserves input, route, preferences and business names',async t=>{
 const {p,btn,click,tasks,requests}=await start(t);
 const pref=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('aurora.device')));
 const language=()=>p.locator('html').getAttribute('lang');
 assert.equal(await language(),'zh-CN');
 await p.evaluate(()=>localStorage.setItem('aurora.device',JSON.stringify({theme:'dark',collapsed:true,other:1})));
 const input=p.getByPlaceholder('想做什么？');
 await input.fill('设置');
 const url=p.url(),before=requests.length;
 await btn('切换为英文').press('Enter');
 await p.getByPlaceholder('What would you like to do?').waitFor();
 assert.equal(await language(),'en');
 assert.equal(p.url(),url);
 assert.equal(requests.length,before);
 assert.deepEqual(await pref(),{theme:'dark',collapsed:true,other:1,language:'en'});
 assert.deepEqual(await p.getByRole('navigation',{name:'Main navigation'}).locator('button').allTextContents(),['Home','Tasks','Calendar','Cases','Knowledge']);
 await click('Switch to Chinese');
 assert.equal(await input.inputValue(),'设置');
 await input.press('Enter');
 await btn('返回列表').waitFor();
 await click('切换为英文');
 await p.getByText('设置',{exact:true}).first().waitFor();
 await p.reload();
 await btn('Switch to Chinese').waitFor();
 assert.equal(await language(),'en');
 assert.equal((await tasks())[0].name,'设置');
 await click('Workspace menu');
 await p.getByRole('dialog').getByText('Settings',{exact:true}).waitFor();
});

test('L02, L03, L12 narrow navigation, blocked storage and keyboard toggle',async t=>{
 const {p,btn,click}=await start(t);
 await p.setViewportSize({width:390,height:844});
 await p.evaluate(()=>{Storage.prototype.setItem=function(){throw new Error('unavailable')}});
 await click('打开导航');
 await btn('切换为英文').press('Space');
 const nav=p.getByRole('dialog');
 await nav.getByText('Could not save. Language changed for this session only.').waitFor();
 await nav.getByText('Calendar',{exact:true}).click();
 assert.deepEqual(await p.locator('.vseg button').allTextContents(),['Day','Week','Month','Year']);
 await p.reload();
 await btn('打开导航').waitFor();
});

test('L05–08, L11 task draft, calendar lens, Case discussion and knowledge stay in context',async t=>{
 const {p,click,btn}=await start(t);
 const input=p.locator('#vh');
 await input.fill('今天');await input.press('Enter');
 await click('写下工作要求');
 const draft=p.locator('[name=briefBody]:visible');
 await draft.fill('首页\n设置\n今天');
 await click('切换为英文');
 assert.equal(await draft.inputValue(),'首页\n设置\n今天');
 await click('Switch to Chinese');
 assert.equal(await draft.inputValue(),'首页\n设置\n今天');
 await click('日历');await click('周');
 const week=p.url();
 await click('切换为英文');
 assert.equal(week,p.url());
 assert.equal(await p.locator('.vseg [aria-pressed=true]').innerText(),'Week');
 for(const lens of ['Month','Year','Day'])await click(lens);
 await click('Cases');
 const name=p.getByPlaceholder('Name a new Case');
 await name.fill('首页');await name.press('Enter');
 await p.getByPlaceholder('Add a task to this Case').waitFor();
 await p.locator('.sc-head .sx-spark:visible,.sx-main-area .sx-spark:visible').first().click();
 const assistant=p.getByRole('dialog',{name:'Move this Case forward'});
 await assistant.getByText('首页',{exact:true}).waitFor();
 await assistant.getByText('Plan next steps').click();
 assert.equal(await assistant.locator('textarea').inputValue(),'Plan next steps');
 await p.keyboard.press('Escape');
 await click('Knowledge');
 const search=p.getByPlaceholder('Search or ask a question');
 await search.fill('设置');
 await click('Switch to Chinese');
 await btn('切换为英文').waitFor();
 assert.equal(await p.getByPlaceholder('搜索名称、摘要或标签，也可输入问题').inputValue(),'设置');
});

test('L06, L09–10 calendar labels and direct links use the same device language',async t=>{
 const {p,btn,click,host}=await start(t);
 await click('切换为英文');await click('Calendar');await click('Month');
 assert.match(await p.locator('.vnum').first().getAttribute('aria-label'),/^View [A-Z]/);
 assert.match(await p.locator('.vslothead .sx-icon').first().getAttribute('aria-label'),/^Schedule a task for [A-Z]/);
 await p.goto(host.origin+'/mail');
 await btn('Switch to Chinese').waitFor();
 await p.locator('[data-mail-search]').waitFor();
 await p.locator('body').press('/');
 assert(await p.locator('[data-mail-search]').evaluate(e=>e===document.activeElement));
 await p.goto(host.origin+'/cases');
 await click('New Case');
 await p.getByRole('dialog',{name:'New Case'}).waitFor();
});

test('L08 English knowledge references and revision flags preserve exact source and task names',async t=>{
 const {p,click,btn,host}=await start(t);
 const {workspace}=await (await p.request.get(host.origin+'/api/management')).json();
 const id=crypto.randomUUID();
 const r=await p.request.post(host.origin+'/api/knowledge/'+id+'/confirm',{
  headers:{Origin:host.origin,'X-Aurora-Request':'1'},
  data:{workspaceId:workspace.id,operationId:crypto.randomUUID(),expectedVersion:0,expectedRevision:0,baseVersion:0,
   snapshot:{...emptyKnowledgeSnapshot(),name:'设置',body:'首页',summary:'今天'},reason:''}
 });
 assert(r.ok());
 await click('切换为英文');
 await p.locator('#vh').fill('任务');await p.locator('#vh').press('Enter');await btn('Back to list').waitFor();
 const read=async()=>{await click('Knowledge');await p.locator('.sk-row').first().click();await p.locator('.sk-reader h1').waitFor();assert.equal(await p.locator('.sk-reader h1').innerText(),'设置')};
 await read();
 await click('Use in task');
 await p.getByRole('dialog').getByText('任务',{exact:true}).click();
 await p.locator('[name=briefBody]').fill('正文');
 await p.getByText(/Knowledge\s*·\s*Full source/).waitFor();
 const modal=p.getByRole('dialog').last();
 await click('+ Cite materials');
 await modal.getByText(/Confirmed knowledge v1 .* Uncategorized/).first().waitFor();
 await modal.getByText(/Original task brief/).first().waitFor();
 assert.doesNotMatch((await modal.locator('select').allTextContents()).join(''),/\p{Script=Han}/u);
 await p.keyboard.press('Escape');
 await p.locator('.td-sources button').first().click();
 await modal.getByText(/Locally readable · Local only/).waitFor();
 await p.keyboard.press('Escape');
 await click('Save new version');await p.locator('.td-doc').waitFor();
 await p.locator('.td-doc').click();await p.locator('[name=briefBody]').fill('设置');
 await click('Edit options');await click('Compare with saved version');
 await modal.getByText('Saved version V2').waitFor();
 await modal.getByText('My draft').waitFor();
 await modal.getByText('设置',{exact:true}).first().waitFor();
 await p.keyboard.press('Escape');
 await read();
 await click('More knowledge actions');await click('References & impact');
 const dialog=p.getByRole('dialog').last();
 await dialog.getByText(/Local searches/).waitFor();
 assert.match(await dialog.innerText(),/Current version v1\. A new version/);
 assert.match(await dialog.innerText(),/Assistant use/);
 await p.keyboard.press('Escape');
 await click('More knowledge actions');await click('Revise');
 await p.getByText('Scope & category',{exact:true}).click();
 await dialog.getByText('Mark as a major correction and flag completed work for review').waitFor();
 assert.equal(await p.locator('[name=knowledgeBody]').inputValue(),'首页');
});
