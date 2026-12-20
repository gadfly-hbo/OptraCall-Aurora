import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {startDesk} from '../../src/server/workbuddy-browser.ts';
test('WB-E report to draft, usage, versions and management',async t=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'wb-e-'))),root=join(base,'space');
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const servers=[];
 t.after(async()=>{await browser.close();for(const s of servers)s.close();rmSync(base,{recursive:true,force:true});});
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(4500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const click=name=>p.getByRole('button',{name,exact:true}).first().click();
 const see=text=>p.getByText(text,{exact:true}).first().waitFor();
 const shot=async key=>{if(process.env.WB_E_SHOTS)await p.screenshot({path:join(process.env.WB_E_SHOTS,key+'.png')});};
 async function launch(mode,text='',date='',ref=randomUUID()){
  const s=await startDesk(base,{mode,text,date,ref});servers.push(s);
  await p.goto(s.url);assert.equal(new URL(p.url()).hash,'');await click('打开本机空间');await see('任务信箱');
  return s;
 }
 const fill=(id,text)=>p.locator('#'+id).fill(text);
 const choose=(id,index)=>p.locator('#'+id).selectOption({index});
 const confirm=async name=>{await click(name);await p.locator('dialog').waitFor({state:'hidden'});};
 const stable=()=>p.locator('body:not([aria-busy])').waitFor();
 try{
  await launch('desk');await click('知识资产');await click('接收知识');
  await fill('kName','选址标准');await fill('kBody','门店客流');await fill('kScope','新店');await shot('receive');
  await confirm('保存到空间草稿');await see('已保存个人草稿');await shot('drafts');
  await launch('knowledge');await click('待整理');await click('继续编辑');await click('保存并比较');
  await confirm('确认新版本');await see('门店客流');
  async function revise(n,body){
   await click('准备修订');await fill('kBody',body);await click('保存并比较');
   await see('确认 V'+n);
   if(n===4)await p.locator('dialog').getByText(/杭州选址.*V2/).waitFor();
   await shot('diff'+n);await confirm('确认新版本');await see(body);
  }
  await revise(2,'核对人口');await revise(3,'按时段统计客流');
  await click('用于当前工作');await shot('use');await click('依据此版新建任务');
  await fill('kTask','杭州选址');await choose('kRange',1);await fill('kPart','按时段');
  await confirm('建立并加入编辑稿');await see('任务说明书');await fill('body','交付客流并核对');
  await click('保存正式版');await see('当前要求　V2');await click('成果与验收');await click('登记阶段报告');
  await fill('titleText','杭州报告');await fill('text','周末单列');await confirm('保存阶段报告');
  await click('杭州报告 · V1');await click('提炼知识');await shot('extract');
  assert.equal(await p.locator('#kBody').inputValue(),'周末单列');
  await fill('kName','选址方法');await click('保存并比较');await confirm('确认新版本');await see('周末单列');
  await click('使用情况');await shot('origin');await click('回到原任务');await see('杭州报告 · V1');
  await click('知识资产');await click('全屏');await p.locator('.entry').filter({hasText:'选址标准'}).first().click();
  await revise(4,'分开统计客流');await click('版本与记录');await shot('history');await click('查看 V3');
  await see('按时段统计客流');await click('使用情况');await see('杭州选址');await shot('usage');
  await p.getByRole('button',{name:'查看引用',exact:true}).last().click();
  await p.locator('dialog').getByText('按时段',{exact:true}).waitFor();await shot('exact');await click('关闭');
  await click('回到现行版');await see('分开统计客流');await p.setViewportSize({width:390,height:780});
  await shot('knowledge');await click('管理');await shot('manage');await click('停用');await fill('kNote','已替换');
  await confirm('确认停用');await see('已停用');assert.equal(await p.getByText('用于当前工作',{exact:true}).count(),0);
  await click('返回列表');await shot('list');await click('查找正文');await fill('kQuery','客流');await click('查找');
  await p.locator('dialog .entry').first().waitFor();await shot('hits');await click('关闭');
  await click('本机发现');await shot('discovery');await click('关闭');await stable();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(errors,[]);
 }catch(e){await shot('failure');console.log(errors,(await p.locator('body').innerText()).slice(-340));throw e;}
});
