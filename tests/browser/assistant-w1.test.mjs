import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

test('W1 no model: personal draft, exact work across entries and concurrent windows',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-w1-')));
 const host=await mailHost(dir);
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1440,height:940}});
 context.setDefaultTimeout(5000);
 const a=await context.newPage(),b=await context.newPage();
 const get=async path=>(await a.request.get(host.origin+path)).json();
 const {workspace}=await get('/api/management');
 const button=(p,name)=>p.getByRole('button',{name,exact:true});
 const box=p=>p.getByLabel('本项要求',{exact:true});
 async function close(p,status=200){
  const edit=p.waitForResponse(r=>r.url().endsWith('/assistant/edit'));
  await button(p,'关闭本项讨论').click();
  assert.equal((await edit).status(),status);
 }
 await a.goto(host.origin+'/tasks');
 await button(a,'撰写任务').click();
 await a.locator('dialog[open] input[name=name]').fill('本人未建档稿');
 await button(a,'讨论这份个人稿').click();
 await box(a).fill('个人稿待办');
 await close(a);
 await a.reload();await button(a,'撰写任务').click();
 await button(a,'讨论这份个人稿').click();await box(a).waitFor();
 assert.equal(await box(a).inputValue(),'个人稿待办');
 assert.equal((await get('/api/tasks')).tasks.length,0);
 const create=async()=>{
  const r=await a.request.post(host.origin+'/api/tasks',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:workspace.id,operationId:randomUUID(),name:'同名任务',initialBrief:{body:'最初版本',providedBy:'',references:[]}}});
  return (await r.json()).item.id;
 };
 const one=await create(),two=await create();
 async function open(p,id,global=false){
  await p.goto(host.origin+(global?'/mail?folder=all&task=':'/tasks/')+id);
  await button(p,'梳理任务进展').first().click();
  await box(p).waitFor();
 }
 await Promise.all([open(a,one),open(b,one,true)]);
 await box(a).fill('窗口甲');await box(b).fill('窗口乙');
 await close(b);await close(a,409);
 await open(a,one,true);
 await button(a,'保留本窗输入').waitFor();
 assert.equal(await box(a).inputValue(),'窗口甲');
 await a.getByText('已存输入',{exact:true}).click();
 await a.getByText('窗口乙',{exact:true}).waitFor();
 await button(a,'保留本窗输入').click();
 await open(b,one);await box(b).fill('乙再次修改');await close(b);
 await close(a,409);
 await open(a,one);await button(a,'使用已存输入').click();
 assert.equal(await box(a).inputValue(),'乙再次修改');
 await open(a,two,true);
 assert.equal(await box(a).inputValue(),'');
 await box(a).fill('同名第二份');await close(a);
 await open(a,one);assert.equal(await box(a).inputValue(),'乙再次修改');
 // Same question in both windows. Only the material selection and temporary text differ.
 const temp=p=>p.getByLabel('本对话临时资料');
 await open(b,one);
 for(const p of [a,b]){
  await button(p,'资料与范围').click();
  await temp(p).fill(p===a?'甲临时资料':'乙临时资料');
 }
 await a.getByRole('checkbox',{name:/理解 Case/}).uncheck();
 for(const p of [b,a]){
  const edit=p.waitForResponse(r=>r.url().endsWith('/assistant/edit'));
  await button(p,'保存范围').click();
  assert.equal((await edit).status(),p===a?409:200);
 }
 await button(a,'保留本窗输入').waitFor();
 await open(a,one);
 await a.getByText('已存输入',{exact:true}).click();
 await a.getByText('乙临时资料',{exact:true}).waitFor();
 await button(a,'保留本窗输入').click();
 await button(a,'资料与范围').click();
 assert.equal(await temp(a).inputValue(),'甲临时资料');
 assert(!await a.getByRole('checkbox',{name:/理解 Case/}).isChecked());
 await button(a,'保存范围').click();await temp(a).waitFor({state:'hidden'});
 const editor=p=>p.getByLabel('Markdown 说明书全文');
 for(const page of [a,b]){
  await page.goto(host.origin+'/tasks/'+one);
  await button(page,'编辑正文').click();
 }
 await editor(a).fill('甲手改未提交');
 async function saveB(body){
  if(!await editor(b).isVisible())await button(b,'编辑正文').click();
  await editor(b).fill(body);
  const saved=b.waitForResponse(r=>r.url().endsWith('/brief/save'));
  await button(b,'保存新版本').click();
  assert.equal((await saved).status(),200);
 }
 await saveB('乙第二版');
 const compare=a.locator('.brief-conflict');
 await compare.waitFor();
 if(!await compare.locator('pre').first().isVisible())await compare.locator('summary').click();
 await compare.getByText('乙第二版',{exact:true}).first().waitFor();
 // Hold the actual read after A accepts V2. B publishes V3 before it reaches the Host.
 const rebase=button(a,'已核对，以当前基准继续我的稿件');
 const reading=Promise.withResolvers(),proceed=Promise.withResolvers();
 await a.route('**/api/tasks/'+one+'/brief',async route=>{
  reading.resolve();await proceed.promise;await route.continue();
 },{times:1});
 await rebase.click();
 await Promise.race([reading.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('no comparison read')),4000).unref())]);
 try{await saveB('乙第三版');}finally{proceed.resolve();}
 await compare.getByText('乙第三版',{exact:true}).first().waitFor();
 assert.equal(await editor(a).inputValue(),'甲手改未提交');
 assert(await button(a,'保存新版本').isDisabled());
 await rebase.click();await compare.waitFor({state:'hidden'});
 assert.equal(await editor(a).inputValue(),'甲手改未提交');
 const brief=await get('/api/tasks/'+one+'/brief');
 assert.equal(brief.current.version,3);assert.equal(brief.current.body,'乙第三版');
});
