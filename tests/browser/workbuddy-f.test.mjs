import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {startDesk} from '../../src/server/workbuddy-browser.ts';
import {localDesk} from '../../src/server/workbuddy-desk.ts';
test('WB-F controlled proposal handoff, edit protection, stopping, compare, merge, file gap and follow-up',async t=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'wb-f-ui-')));
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const servers=[],errors=[];
 t.after(async()=>{await browser.close();for(const s of servers)s.close();rmSync(base,{recursive:true,force:true});});
 const initial={mode:'desk',ref:randomUUID(),text:'',date:''};
 const call=localDesk(base,initial);
 await call({action:'enter'});
 const work=(op,args)=>call({action:'work',op,key:randomUUID(),...args});
 const create=name=>work('group',{name,rows:[{name:'库存复核',linked:true}]});
 const {tasks:[id]}=await create('东仓'),{tasks:[other]}=await create('西仓');
 const view=()=>work('taskView',{id});
 const before=await work('taskView',{id:other});
 async function launch(intent={}){
  const s=await startDesk(base,{...initial,ref:randomUUID(),...intent});servers.push(s);
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  p.setDefaultTimeout(4500);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(s.url);await p.getByRole('button',{name:'打开本机空间'}).click();
  await p.getByText('任务信箱',{exact:true}).first().waitFor();
  return p;
 }
 const p=await launch();
 const press=async(name,page=p)=>{
  await page.getByRole('button',{name,exact:true}).first().click();
  await page.locator('body:not([aria-busy])').waitFor();
 };
 const see=(text,page=p)=>page.getByText(text,{exact:true}).first().waitFor();
 const shot=async (n,page=p)=>{if(process.env.WB_F_SHOTS)await page.screenshot({path:join(process.env.WB_F_SHOTS,n+'.png')});};
 const body=p.locator('#body');
 const start=async()=>{
  await press('智能起草');await see('交给 WorkBuddy 起草');await shot('start');
  const key=await p.locator('#ask').inputValue();await press('返回编辑');
  return key.match(/[0-9a-f-]{36}/)[0];
 };
 async function bring(text){
  await press('带回建议');await p.locator('#candidate').fill(text);await press('接收建议');
  await p.locator('dialog').waitFor({state:'hidden'});
 }
 try{
  await p.locator('#folder').selectOption('drafts');await p.locator('button.entry').filter({hasText:'东仓'}).first().click();
  await start();await bring('只填入编辑稿');await press('撤销填入');assert.equal(await body.inputValue(),'');
  const ticket=await start();await body.fill('本人正在输入');await shot('running');
  const switchTo=async name=>{
   await press('返回列表');await p.locator('button.entry').filter({hasText:name}).first().click();
   await p.locator('body:not([aria-busy])').waitFor();
  };
  await switchTo('西仓');assert.equal(await body.inputValue(),'');
  const q=await launch({mode:'draft',text:'只给东仓的建议',reply:ticket});
  await press('接收建议',q);await see('已送回原任务',q);
  assert.equal(await body.inputValue(),'');await switchTo('东仓');
  assert.equal(await body.inputValue(),'本人正在输入');
  await press('查询原操作');await press('比较建议');await shot('compare');
  assert.equal(await p.getByRole('button',{name:'采用并保存新版'}).count(),0);
  await press('保留原稿');assert.equal(await body.inputValue(),'本人正在输入');
  await start();await body.fill('人工文字');await press('停止起草');await see('结果待确认');await shot('stop');
  await press('查询原操作');await see('未取得宿主停止回执');await press('结束本机等待');
  assert.equal(await body.inputValue(),'人工文字');
  await press('保存正式版');await see('当前要求　V2');
  await start();await bring('待合并的旧建议');
  const v=await view();
  await work('publish',{id,rev:v.item.revision,collab:v.chat.revision,version:2,draft:v.draft?.revision??0,body:'另一窗口的新版本',materials:[]});
  await press('比较建议');await see('另一窗口的新版本');await p.locator('#merge').fill('手工合并正文');await shot('conflict');
  await press('填入合并稿');await see('当前要求　V3');
  assert.equal(await body.inputValue(),'手工合并正文');
  await press('保存正式版');await see('当前要求　V4');
  await start();await bring('用户采用的完整草案');await press('比较建议');await shot('adopt');
  let lost=0;
  await p.route('**/local',async route=>{
   const req=route.request().postDataJSON();
   if(!lost&&req.action==='assist'&&req.op==='publish'){
    await route.fetch();lost++;await route.abort('failed');
   }else await route.continue();
  });
  await press('采用并保存新版');await see('当前要求　V5');
  assert.equal(lost,1);
  assert.equal((await view()).current.body,'用户采用的完整草案');
  await start();await bring('修改前的原建议');await press('比较建议');await press('填入编辑稿');
  assert.equal(await body.inputValue(),'修改前的原建议');
  await body.fill('采用后本人继续修改');await shot('taken');
  assert.equal((await view()).current.body,'用户采用的完整草案');
  const r=await launch({mode:'report',text:'这是摘要，不能冒充附件',missing:true});
  await r.setViewportSize({width:390,height:780});await shot('same',r);
  await r.locator('dialog button').filter({hasText:'东仓'}).click();await shot('gap',r);
  await press('保存阶段报告',r);await see('未保存，请补选文件原件',r);
  assert.equal((await view()).reports.length,0);
  await r.locator('#file').setInputFiles({name:'x'.repeat(201)+'.txt',mimeType:'text/plain',buffer:Buffer.from('原件')});
  await press('保存阶段报告',r);await see('请补齐必填信息，核对日期、说明和所选项。',r);
  assert.equal((await view()).reports.length,0);
  await r.locator('#file').setInputFiles({name:'实际原件.txt',mimeType:'text/plain',buffer:Buffer.from('具体报告原件')});
  await r.locator('#titleText').fill('盘点成果');
  await r.getByText('随报告一起办理（可选）').click();await r.getByLabel('创建复看节点').check();
  await press('保存阶段报告',r);await see('补办复看',r);await shot('partial',r);
  await press('补办复看',r);await r.locator('#nextDate').fill('2026-01-01');await press('确认补办',r);
  await see('复看已创建',r);await shot('receipt',r);
  assert.equal((await view()).reports.length,1);
  assert.equal((await view()).reports[0].originals.length,1);
  assert.equal(await r.getByText('报告待核对').count(),0);
  await press('登记阶段报告',r);
  await r.locator('#titleText').fill('手工续报');await r.locator('#text').fill('仅第二次补充');
  await press('保存阶段报告',r);await see('阶段报告 V2 已登记',r);
  assert.equal((await view()).reports.length,2);await shot('second',r);
  assert.deepEqual(await work('taskView',{id:other}),before);
  const parent=(await view()).item.caseId;
  for(let i=1;i<16;i++){
   const group=await work('caseView',{id:parent});
   await work('node',{id:parent,rev:group.item.revision,round:1,text:'复看'+i,date:'2026-01-01'});
  }
  const list=await launch({mode:'cases'});
  for(const [width,height] of [[390,780],[1440,900]]){
   await list.setViewportSize({width,height});await press('Case 总览',list);
   const scroller=list.locator('.list .scroller');
   assert.ok(await scroller.evaluate(e=>e.clientHeight)>120);
   await scroller.getByText('到期复看（16）').click();
   assert.equal(await scroller.getByText(/到期复看 · /).count(),16);
   await shot('due'+width,list);
   await scroller.locator('button.entry').last().scrollIntoViewIfNeeded();
   assert.ok(await scroller.evaluate(e=>e.scrollTop)>0);
  }
  assert.equal(await r.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(errors,[]);
 }catch(e){
  for(const [i,s] of browser.contexts().flatMap(c=>c.pages()).entries()){
   console.log(i,(await s.locator('body').innerText()).slice(-330));await shot('failure'+i,s);
  }
  console.log(errors);throw e;
 }
});

test('WB-F panel requests only generic work from the current conversation on an explicit click',async t=>{
 const {panelContent}=await import('../../src/server/workbuddy-panel.ts');
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:390,height:730}});
 p.setDefaultTimeout(3000);
 const messages=[];
 await p.exposeFunction('capture',a=>messages.push(a));
 await p.evaluate(html=>{
  const iframe=document.createElement('iframe');
  iframe.style.cssText='width:100%;height:680px;border:none';
  window.addEventListener('message',async e=>{
   if(e.source!==iframe.contentWindow)return;
   const {id,method,params}=e.data;
   if(method==='ui/notifications/initialized'){
    e.source.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',
     params:{structuredContent:{ref:'irrelevant',mode:'desk',text:'不应被转发',date:''}}},'*');return;
   }
   if(method==='ui/message')await window.capture(params);
   e.source.postMessage({jsonrpc:'2.0',id,result:method==='ui/message'?{isError:true}:{}},'*');
  });
  iframe.srcdoc=html;document.body.append(iframe);
 },panelContent().text);
 const f=p.frameLocator('iframe');
 await f.getByRole('button',{name:'智能起草说明书'}).waitFor();
 assert.deepEqual(messages,[]);
 if(process.env.WB_F_SHOTS)await p.screenshot({path:join(process.env.WB_F_SHOTS,'panel.png')});
 await f.getByRole('button',{name:'智能起草说明书'}).click();
 await f.getByText(/未确认发送/).waitFor();
 assert.equal(messages.length,1);
 assert.doesNotMatch(JSON.stringify(messages),/不应被转发|irrelevant/);
 await f.getByRole('button',{name:'在本机继续'}).click();
 await f.getByText(/请在本机浏览器/).waitFor();
 assert.equal(messages.length,1);
});
