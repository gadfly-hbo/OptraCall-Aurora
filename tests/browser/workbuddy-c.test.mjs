import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {startDesk} from '../../src/server/workbuddy-browser.ts';
import {startLocalHost} from '../../src/server/local-host.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';

test('WB-C local approval, identical names, pin, narrow back, exact history, resume, detach and single receipt',async t=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'wb-c-'))),root=join(base,'space');
 const app=await startLocalHost({dataDir:root,port:0,modelEnvironment:{},cloudEnvironment:{}});
 const c=app.management,op=()=>({workspaceId:app.workspace.id,operationId:randomUUID()});
 function seed(area){
  const parent=c.createCase({...op(),name:area+' · 门店盘点'});
  return c.createTask({...op(),caseId:parent.id,name:'库存复核',initialBrief:{body:'核对'+area+'盘点表',references:[],providedBy:''}});
 }
 const east=seed('东仓'),west=seed('西仓'),id=randomUUID();
 const draft=c.briefs.saveDraft({...op(),id:west.id,expectedDraftRevision:0,baseTaskRevision:west.revision,baseVersion:1,
  body:'西仓更新版',references:[],reason:'另存版本',providedBy:''});
 c.briefs.save({...op(),id:west.id,expectedRevision:west.revision,expectedVersion:1,draftRevision:draft.draft.revision});
 const westBefore=c.briefs.view(app.workspace.id,west.id);
 const k=await c.knowledge.confirm({...op(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:{...emptyKnowledgeSnapshot(),name:'旧口径',body:'仅限原版'},reason:''});
 await c.knowledge.confirm({...op(),id,expectedRevision:k.item.revision,expectedVersion:1,baseVersion:1,snapshot:{...emptyKnowledgeSnapshot(),name:'新口径',body:'第二版'},reason:'新增'});
 await app.close();
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const servers=[];
 t.after(async()=>{await browser.close();for(const s of servers)s.close();rmSync(base,{recursive:true,force:true});});
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(4500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const click=name=>p.getByRole('button',{name,exact:true}).first().click();
 const see=text=>p.getByText(text,{exact:true}).first().waitFor();
 const shot=async key=>{if(process.env.WB_C_SHOTS)await p.screenshot({path:join(process.env.WB_C_SHOTS,key+'.png')});};
 async function launch(mode,text='',date='',ref=randomUUID()){
  const s=await startDesk(base,{mode,text,date,ref});servers.push(s);
  await p.goto(s.url);assert.equal(new URL(p.url()).hash,'');await click('打开本机空间');await see('任务信箱');
  return s;
 }
 await launch('desk');
 await shot('start');await click('全屏');await p.locator('.rail').waitFor();
 await p.locator('.rail').getByText('全部任务',{exact:false}).click();
 await p.locator('.entry').filter({hasText:'东仓'}).click();
 await see('任务说明书');
 await shot('wide');
 const body=p.getByLabel('任务说明书');
 assert.equal(await body.inputValue(),'核对东仓盘点表');
 await body.fill('人工补充，只改东仓');await click('任务信息');await click('退出全屏');
 await p.setViewportSize({width:390,height:780});await see('任务信息');await click('说明书');
 assert.equal(await body.inputValue(),'人工补充，只改东仓');
 assert.equal(await p.evaluate(()=>!dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
 await click('关闭本机页面');await see('还有未保存的说明书');await shot('protect');
 await p.locator('dialog button').filter({hasText:'东仓'}).click();
 assert.equal(await body.inputValue(),'人工补充，只改东仓');
 await click('保存草稿');await see('已保存个人草稿');
 await shot('small');
 await click('关联本次工作');await p.getByRole('checkbox').check();await click('确认关联');
 await see('查看关联');
 await click('返回列表');await p.locator('.entry').filter({hasText:'西仓'}).click();
 assert.equal(await body.inputValue(),'西仓更新版');
 await click('查看关联');await click('新口径 · V2');await see('第二版');
 await click('查看关联');await p.locator('dialog .entry').filter({hasText:'东仓'}).click();
 await see('任务说明书');
 assert.equal(await body.inputValue(),'人工补充，只改东仓');
 await p.setViewportSize({width:810,height:800});await click('全屏');await p.locator('.list').waitFor();
 await shot('medium');
 assert.equal(await p.locator('.rail').count(),0);
 await click('全局搜索');await p.locator('#global').fill('旧口径');await click('搜索');
 await p.locator('dialog .entry').filter({hasText:'旧口径'}).click();
 await see('仅限原版');await see('查看关联');
 await click('更多选项');await click('当前工作');await click('解除关联');await see('已解除关联，原记录已保留');
 await launch('desk');await see('仅限原版');
 assert.equal(await p.getByText('查看关联').count(),0);
 await launch('link','库存复核');await p.locator('dialog .entry').first().waitFor();
 assert.equal(await p.locator('dialog .entry').count(),2);
 await shot('choices');await p.locator('dialog .entry').filter({hasText:'东仓'}).click();await click('确认关联');await see('查看关联');
 await launch('find','西仓');await see('全局搜索');
 assert.equal(await p.getByText('查看关联').count(),0);
 await launch('find','库存复核');
 const westMatches=p.locator('dialog .entry').filter({hasText:'西仓'});
 await westMatches.filter({hasText:'说明书 V2'}).waitFor();
 await westMatches.filter({hasText:'说明书 V1'}).click();
 await see('核对西仓盘点表');
 assert.equal(await p.getByText('当前版本',{exact:true}).count(),0);
 assert.equal(await body.count(),0);
 await see('指定版本 · 只读');await shot('history');
 await launch('current');await see('当前工作');
 await p.locator('dialog .entry').filter({hasText:'东仓'}).click();await see('查看关联');
 await click('更多选项');await click('在专用工作台继续');
 await launch('desk');await see('任务说明书');
 assert.equal(await body.inputValue(),'人工补充，只改东仓');
 await click('返回列表');
 await p.locator('#folder').selectOption('all');
 await p.locator('#query').fill('西仓');
 await click('关闭本机页面');await see('本机页面已关闭，请从 WorkBuddy 重新打开。');
 await launch('desk');
 assert.equal(await p.locator('#query').inputValue(),'西仓');
 assert.equal(await p.locator('.entry').count(),1);
 await launch('find',east.code);
 await p.locator('dialog .entry').filter({hasText:'东仓'}).first().waitFor();
 await p.locator('dialog .entry').filter({hasText:'东仓'}).first().click();
 await see('任务说明书');
 await launch('plan','租金测算\n实地调查');await p.getByRole('checkbox',{name:'租金测算'}).uncheck();
 await see('已选 1 项');await shot('plan');await click('返回工作台');
 const ref=randomUUID();
 await launch('note','联系房东','周五',ref);
 await see('新建独立任务');
 const date=await p.locator('#date').inputValue();
 assert.equal(new Date(date+'T12:00:00').getDay(),5);
 await shot('note');await click('确认保存');await see('纠正任务');
 await click('纠正任务');await p.locator('#name').fill('联系房东核对押金');await click('保存纠正');
 await see('联系房东核对押金');
 await launch('note','联系房东','周五',ref);await see('纠正任务');
 await click('关闭本机页面');await see('本机页面已关闭，请从 WorkBuddy 重新打开。');
 const reopened=await startLocalHost({dataDir:root,port:0,cloudEnvironment:{},modelEnvironment:{}});
 try{
  const rows=reopened.management.list('task',reopened.workspace.id);
  assert.equal(rows.length,3);
  assert.equal(rows.find(t=>t.caseId===null).name,'联系房东核对押金');
  assert.deepEqual(reopened.management.briefs.view(reopened.workspace.id,west.id),westBefore);
  assert.equal(reopened.management.briefs.view(reopened.workspace.id,east.id).draft.body,'人工补充，只改东仓');
 }finally{await reopened.close();}
 assert.deepEqual(errors,[]);
});

test('WB-C packaged stdio resource in an Apps frame transfers only the proposal after a click',async t=>{
 const {buildWorkBuddy}=await import('../../scripts/build-workbuddy.mjs');
 const {spawnSync}=await import('node:child_process');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'wb-frame-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 await buildWorkBuddy(dir);
 const args={mode:'find',text:'仅本次查询'};
 const input=[
  {id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{extensions:{'io.modelcontextprotocol/ui':{}}},clientInfo:{name:'fixture',version:'1'}}},
  {method:'notifications/initialized'},
  {id:2,method:'resources/read',params:{uri:'ui://aurora/workbench.html'}},
  {id:3,method:'tools/call',params:{name:'aurora_panel',arguments:args}},
 ].map(m=>JSON.stringify({jsonrpc:'2.0',...m})+'\n').join('');
 const child=spawnSync(process.execPath,[join(dir,'dist/server/workbuddy.mjs')],{env:{HOME:dir},input,encoding:'utf8'});
 assert.equal(child.status,0);
 const [,page,result]=child.stdout.trim().split('\n').map(s=>JSON.parse(s).result);
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:390,height:650}});
 p.setDefaultTimeout(5000);
 const calls=[];
 await p.exposeFunction('launch',params=>{calls.push(params);});
 // Only simulate the parent bridge. Never invoke the system browser from CI.
 await p.evaluate(({html,result})=>{
  const frame=document.createElement('iframe');
  frame.style.cssText='width:100%;height:600px;border:none';
  window.addEventListener('message',async e=>{
   if(e.source!==frame.contentWindow)return;
   const {id,method,params}=e.data;
   if(method==='ui/notifications/initialized'){
    e.source.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:result},'*');
    return;
   }
   if(method==='tools/call')await window.launch(params);
   e.source.postMessage({id,jsonrpc:'2.0',result:{}},'*');
  });
  frame.srcdoc=html;document.body.append(frame);
 },{html:page.contents[0].text,result});
 const f=p.frameLocator('iframe');
 await f.getByRole('heading',{name:'仅查这次'}).waitFor();
 assert.equal(await f.getByText(args.text).count(),0);
 assert.equal(calls.length,0);
 if(process.env.WB_C_SHOTS)await p.screenshot({path:join(process.env.WB_C_SHOTS,'panel.png')});
 await f.getByRole('button',{name:'在本机继续'}).click();
 await f.getByText(/请在本机浏览器/).waitFor();
 assert.deepEqual(calls,[{name:'aurora_local_view',arguments:result.structuredContent}]);
});
