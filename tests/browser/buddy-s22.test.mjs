import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,readFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID as key} from 'node:crypto';
import {chromium} from 'playwright';
import {personalWire} from '../../src/server/workbuddy-personal-wire.ts';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

test('S2-2 · 真实个人面板、Core、本机确认页，模拟宿主',{timeout:90000},async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'wb-d-panel-')));
 const base=join(root,'.aurora-workbuddy-personal');
 mkdirSync(join(root,'Downloads'));
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await browser.close();rmSync(root,{recursive:true,force:true})});
 // Mirror stdio's sequential dispatch for the browser, Agent and readbacks.
 let queue=Promise.resolve();
 function serialize(fn){
  const result=queue.then(fn);queue=result.catch(()=>{});return result;
 }
 const session=personalSession(base),run=input=>serialize(()=>session(input));
 await run({action:'welcome'});
 const errors=[],messages=[];

 const host=(turn,model=false)=>({conversation:'one',turn,model});
 const p=await browser.newPage({viewport:{width:819,height:850}});
 p.setDefaultTimeout(8000);
 p.on('pageerror',e=>errors.push(e.message));
 const shots=process.env.WB2_SHOTS;
 const shot=async name=>{if(shots)await p.screenshot({path:join(shots,name+'.png')})};
 const f=p.frameLocator('iframe');
 const click=async name=>{
  await f.getByRole('button',{name,exact:true}).first().click();
  await f.locator('#panel:not([inert])').waitFor();
 };
 let wire,url;
 await p.exposeFunction('message',params=>messages.push(params.content[0]));
 await p.exposeFunction('tool',async params=>{
  const {view,...input}=params.arguments;
  try{
   return {_meta:{data:await serialize(()=>wire(input))}};
  }catch(e){console.log(input.action,e.message);return {isError:true,content:[{text:e.message}]}}
 });
 async function open(meta,turn){
  wire=personalWire(base,host(turn),{open:u=>url=u,check:()=>{}});
  await p.goto('about:blank');
  await p.evaluate(({srcdoc,meta})=>{
   const frame=document.createElement('iframe');
   document.body.style.margin='0';frame.style.cssText='display:block;border:none;width:100%;height:100vh';
   addEventListener('message',async e=>{
    if(e.source!==frame.contentWindow)return;
    const {id,method,params}=e.data;
    if(method==='ui/notifications/initialized')e.source.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:{_meta:{view:'test',cooperate:true,...meta}}},'*');
    else if(id){
     const result=method==='tools/call'?await window.tool(params):method==='ui/message'?{ok:await window.message(params)}:{protocolVersion:params.protocolVersion};
     e.source.postMessage({jsonrpc:'2.0',id,result},'*');
    }
   });
   frame.srcdoc=srcdoc;document.body.append(frame);
  },{srcdoc:readFileSync('src/workbuddy/personal.html','utf8'),meta});
 }
 const fill=(id,text)=>f.locator('#'+id).fill(text);
 const seen=text=>f.getByText(text,{exact:true}).first().waitFor();
 const button=name=>f.getByRole("button",{name,exact:true});
 const method=await run({action:'kSave',key:key(),name:'合成资料',body:'不自动加入'});
 const arg={id:method.draftId,revision:method.revision};
 const {stamp}=await run({action:'kCompare',...arg});
 const first=await run({action:'kConfirm',...arg,key:key(),stamp});
 const id=(await run({action:'case',name:'门店设备采购',key:key()})).id;
 await open({target:{kind:'case',id}},'plan');
 await click('设定目标');await fill('goalName','到货成本');await fill('criterion','不超过 10200 元');await click('保存目标');
 await click('拆解任务');await fill('row0','复核三家到货报价');await fill('req0','核算含税运费');
 await click('添加资料');await click('返回');
 assert.equal(await f.locator('#row0').inputValue(),'复核三家到货报价');
 for(const exit of ['取消','Escape','关闭']){
  await f.locator('dialog details:not([open]) summary').first().click();
  await click('添加资料');
  await f.locator('dialog').getByRole('button',{name:/合成资料/}).click();
  await seen('选择使用范围');
  if(exit==='Escape')await p.keyboard.press(exit);
  else if(exit==='关闭')await f.locator('#close').click();
  else await click(exit);
  assert.equal(await f.locator('#req0').inputValue(),'核算含税运费');
 }
 await click('添加一项');await fill('row1','核对交期');await fill('req1','确认到货时间');
 await shot('plan');await click('创建所选项');
 await seen('保存正式版');await fill('privateMemo','PRIVATE-ONLY');
 await click('保存正式版');await seen('说明书 V2');
 await click('选择办理方式');await click('交给 WorkBuddy');await fill('runExtra','林桥 10000 运费100');
 assert.doesNotMatch(await f.locator('dialog[open]').innerText(),/PRIVATE-ONLY/);
 assert.match(await f.locator('dialog[open]').innerText(),/同一会话.*再次发送/);
 await shot('preview');await click('核对授权');
 const confirm=async(authorization=false)=>{
  const q=await browser.newPage();await q.goto(url);
  if(authorization){
   assert.match(await q.locator('main').innerText(),/同一会话.*再次发送/);
   if(shots)await q.screenshot({path:join(shots,'authorization.png')});
  }
  await q.locator('#confirm').click();await q.getByText(/已记录 ·/).waitFor();await q.close();
 };
 await confirm(true);await click('开始办理');
 await p.waitForFunction(()=>document.querySelector('iframe').contentDocument.querySelector('dialog[open]'));
 await seen('已发起，尚未确认取材。请勿重复启动。');
 await shot('E24-待取材');
 const mark=messages.at(-1).text.match(/[a-f0-9-]{36}/)[0];
 const model=personalSession(base,host('do',true));
 const packet=await model({op:'execute',mark});
 assert.equal(packet.extra,'林桥 10000 运费100');
 assert.match(packet.next,/op="deliver"/);
 assert.match(packet.next,/不调用其他工具/);
 assert.match(packet.next,/持平不判优/);
 assert.doesNotMatch(JSON.stringify(packet),/PRIVATE-ONLY/);
 await seen('已取材，正在等待候选。停止不会撤回已提供的材料。');
 await shot('E24-已取材');
 await p.keyboard.press('Escape');await seen('查询原操作');
 assert.equal(await button('交给 WorkBuddy').count(),0);
 await click('查询原操作');await seen('已取材，正在等待候选。停止不会撤回已提供的材料。');
 await model({op:'deliver',mark,body:'到货成本 10100',sample:'林桥,10100'});
 await seen('正文 9 字');
 await seen('提交验收');assert.equal(await f.getByText('核对办理结果',{exact:true}).count(),0);await shot('candidate');
 await f.getByText('核对原文与费用依据',{exact:true}).click();
 assert.match(await f.locator('dialog[open]').innerText(),/林桥 10000 运费100/);
 await shot('UX2-候选依据');await click('返回');await seen('查看候选');
 assert.equal(await button('交给 WorkBuddy').count(),0);
 await shot('E24-单装返回');await click('查看候选');await seen('正文 9 字');
 assert.equal(messages.length,1);
 await click('提交验收');await click('确认提交');
 await click('本人验收');await click('通过并完成任务');await confirm();await click('核对原操作');
 await click('保留经验');await fill('lesson','先算运费，再比较到货价');await click('保存经验');
 await click('整理成方法');await fill('name','采购比较法');await fill('conditions','报价未含运费');await click('保留修订稿');
 await click('核对并确认');await shot('compare');await click('确认正式版');await confirm();await click('核对发布结果');
 await seen('用于工作');await shot('method');
 await click('修订');await fill('note','报价加运费，再与预算比较');await click('保留修订稿');
 await click('核对并确认');
 assert.equal(await f.locator('dialog[open] small').first().innerText(),'历史任务继续使用原版。');
 await shot('revision');await click('确认正式版');await confirm();await click('核对发布结果');
 await click('用于工作');await click('据此新建任务');
 await seen('背景参考 · 采购比较法 · 知识确认版 v2 · 全文');await shot('reuse');
 await fill('brief','新一轮核验');await fill('privateMemo','仍需保留');
 await click('保存正式版');await seen('正式版已保存。');
 const inventory=await run({action:'board'});
 const used=inventory.tasks.find(t=>t.name.startsWith('采购比较法'));
 const method2=inventory.knowledge.find(t=>t.name==='采购比较法'&&t.version===2);
 const current=await run({action:'kView',id:method2.id,version:2});
 await fill('privateMemo','仅改备注');await click('本单目录');await click('成果与验收');await click('本单目录');await click('说明书');
 assert.equal(await f.locator('#privateMemo').inputValue(),'仅改备注');
 await click('选择办理方式');await click('交给 WorkBuddy');await click('取消');
 await fill('brief','未保存内容');await fill('privateMemo','切回仍在');await click('本单目录');await click('成果与验收');
 await run({action:'kManage',key:key(),id:method2.id,version:2,rev:current.rev,change:'retire',note:'停用测试'});
 await click('本单目录');await click('说明书');
 assert.equal(await f.locator('#privateMemo').inputValue(),'切回仍在');
 await click('背景参考 · 采购比较法 · 知识确认版 v2 · 全文');
 assert.match(await f.locator('dialog[open]').innerText(),/暂不可用/);await click('返回');
 await open({target:{kind:'task',id:used.id}},'blocked');
 await click('选择办理方式');await click('交给 WorkBuddy');
 assert.match(await f.locator('dialog[open]').innerText(),/采购比较法.*暂不可用/);
 await shot('blocked');await click('返回');
 await click('准备交接');
 assert.equal(await f.locator('dialog[open] #include0').isDisabled(),true);
 await click('取消');
 await fill('privateMemo','改后保留');await fill('brief','待重核');
 await click('背景参考 · 采购比较法 · 知识确认版 v2 · 全文');
 assert.doesNotMatch(await f.locator('dialog[open]').innerText(),/报价加运费/);
 await click('移出编辑稿');await seen('使用资料 · 0');
 assert.equal(await f.locator('#privateMemo').inputValue(),'改后保留');
 await p.setViewportSize({width:390,height:844});
 await open({target:{kind:'case',id}},'return');await seen('拆解任务');await shot('goal');
 assert.equal((await run({action:'caseView',id})).tasks.length,2);
 const quick=await run({action:'task',name:'仅标题',key:key()});
 await open({target:{kind:'task',id:quick.id}},'quick');
 await click('添加资料');await f.locator('dialog').getByRole('button',{name:/合成资料/}).click();
 await click('加入编辑稿');await seen('使用资料 · 1');
 await click('本单目录');await click('成果与验收');
 await run({action:'kManage',key:key(),id:first.id,version:first.version,rev:first.rev,change:'retire',note:'另一窗口停用'});
 await click('本单目录');await click('说明书');await f.getByRole('button',{name:/合成资料 · 知识确认版/}).click();
 assert.doesNotMatch(await f.locator('dialog[open]').innerText(),/不自动加入/);
 await click('移出编辑稿');await seen('使用资料 · 0');
 await click('任务操作');await click('自办完成');await click('确认自办完成');
 await seen('自办完成。没有正式验收结论。');
 const self=await run({action:'taskView',id:quick.id});
 assert.equal(self.item.status,'done');assert.equal(self.deliveries.length,0);
 assert.deepEqual(errors,[]);
});
