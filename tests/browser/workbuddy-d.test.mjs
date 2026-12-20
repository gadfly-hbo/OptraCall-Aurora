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

test('WB-D private desk, evidence, versioned handoff, acceptance and Case follow-up',async t=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'wb-d-'))),root=join(base,'space');
 const app=await startLocalHost({dataDir:root,port:0,modelEnvironment:{},cloudEnvironment:{}});
 const c=app.management,op=()=>({workspaceId:app.workspace.id,operationId:randomUUID()});
 const id=randomUUID();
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
 const shot=async key=>{if(process.env.WB_D_SHOTS)await p.screenshot({path:join(process.env.WB_D_SHOTS,key+'.png')});};
 async function launch(mode,text='',date='',ref=randomUUID()){
  const s=await startDesk(base,{mode,text,date,ref});servers.push(s);
  await p.goto(s.url);assert.equal(new URL(p.url()).hash,'');await click('打开本机空间');await see('任务信箱');
  return s;
 }
 const fill=(id,text)=>p.locator('#'+id).fill(text);
 const choose=(id,index)=>p.locator('#'+id).selectOption({index});
 const confirm=async name=>{await click(name);await p.locator('dialog').waitFor({state:'hidden'});};
 const stable=()=>p.locator('body:not([aria-busy])').waitFor();
 p.on('response',async r=>{if(r.status()===409)console.log('refused',(await r.json()).code);});
 try{
 await launch('desk');await click('全屏');await click('Case 总览');await click('＋ 新建 Case');
 await fill('caseTitle','杭州门店');await confirm('建立 Case');await see('杭州门店');
 await click('任务');await click('新增策略');await fill('name','验证客流');await confirm('保存策略');
 await click('新增行动');await fill('name','客流调研');await choose('strategy',1);await confirm('建立任务');
 await see('任务说明书');await fill('body','交付客流表并核对样本');await click('添加资料');
 await p.locator('dialog button').filter({hasText:'新口径'}).click();await choose('range',1);
 await fill('excerpt','二版');await confirm('加入编辑稿');await click('保存草稿');await see('个人草稿');
 await click('保存正式版');await see('当前要求　V2');await shot('brief');
 await click('成果与验收');await click('登记阶段报告');await fill('titleText','客流报告');await click('保存阶段报告');await see('未保存。请提供原文或重新选择原件。');
 await shot('missing');await fill('text','早间占三成');
 await p.locator('#file').setInputFiles({name:'核算.csv',mimeType:'text/csv',buffer:Buffer.from('t,n\n1,2')});
 await confirm('保存阶段报告');await click('客流报告 · V1');await see('早间占三成');await shot('report');await click('关闭');
 await click('自办完成');await fill('text','已整理');await confirm('确认完成');await see('已完成');
 await click('纠正完成');await fill('text','补充午后');await confirm('保存纠正');await click('所属 Case');
 await click('决定与反馈');await click('记录决定');await fill('text','暂缓签约');await fill('note','降租 15% 后复看');await choose('basis',1);await choose('standard',1);await shot('standard');
 await confirm('保存决定');await click('新增复看');await fill('text','复看租金');await fill('date','2025-01-15');await confirm('保存复看');
 await click('转待观察');await see('待观察');await shot('case');await click('核对原件');await see('早间占三成');await click('关闭');
 await click('追加反馈');await fill('text','愿意再谈');await fill('note','房东回访');await confirm('保存反馈');
 await click('结束 Case');await see('复看租金 · V1 · 2025-01-15');await choose('outcome',1);await fill('text','暂停签约');await shot('close');await confirm('确认');
 await click('重新推进');await fill('text','收到新报价');await confirm('确认');await see('转待观察');await click('完成复看');await stable();await click('概览');await see('遗留复看 · 复看租金 · V1');await shot('overview');
 await click('任务');await click('新增行动');await fill('name','投资测算');await confirm('建立任务');
 await fill('body','交付测算并核对税费\n【内部背景】内部价');await click('保存正式版');await see('当前要求　V2');
 await click('往来');await click('准备交接');await fill('recipient','王经理');await click('核对外发稿');
 await p.locator('dialog .notice').waitFor();await shot('restricted');await p.locator('#omit').check();
 await p.locator('#file').setInputFiles({name:'依据.txt',mimeType:'text/plain',buffer:Buffer.from('公开口径原文')});
 await click('核对外发稿');await see('实际提供内容');await see('公开口径原文');assert.doesNotMatch(await p.locator('dialog').innerText(),/内部价/);
 await shot('preview');await confirm('确认准备');await see('已准备');
 const download=p.waitForEvent('download');await click('导出说明书');await download;
 for(const label of ['已导出','已发送','已收到','已承接','开始执行']){
  await click('登记'+label);await fill('text','合成记录');await confirm('确认登记');
 }
 await shot('contact');await click('说明书');await fill('body','核对税费及合同');await click('保存正式版');await see('当前要求　V3');
 await click('成果与验收');await click('登记交付');await fill('titleText','测算表');await fill('text','第一版');await fill('missing','缺税费');
 await confirm('保存交付');await click('测算表 · V1');await see('缺税费');assert.equal(await p.getByText('通过并完成',{exact:true}).count(),0);
 await fill('note','需含税');await confirm('要求补充');await click('测算表 · V1');await shot('supplement');
 await click('登记补交');await fill('text','第二版含税');await confirm('保存交付');
 await p.setViewportSize({width:390,height:780});await click('测算表 · V2');await see('第二版含税');await shot('review');
 assert.equal(await p.getByText('仅通过本份',{exact:true}).count(),1);await confirm('通过并完成');await see('已完成');await stable();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);await shot('narrow');
 await click('返回列表');await choose('folder',3);await p.locator('.entry').filter({hasText:'投资测算'}).click();
 await click('标为已读');await see('标为未读');await click('关注');await see('取消关注');await click('归档');await see('移出归档');await see('已完成');
 await click('返回列表');await choose('caseFilter',2);await fill('query','测算');await see('★ 投资测算');await shot('mail');
 assert.equal(await p.locator('#count').textContent(),'1');
 await p.setViewportSize({width:1440,height:900});await launch('plan','测算甲\n撤去任务');
 await fill('caseTitle','杭州研究');await fill('person0','王经理');await p.locator('[name=pick]').last().uncheck();await shot('plan');
 await confirm('确认建立');await see('测算甲');assert.doesNotMatch(await p.locator('body').innerText(),/撤去任务/);
 await p.locator('.entry').filter({hasText:'测算甲'}).first().click();await see('任务说明书');await see('待完善');
 assert.match(await p.locator('body').innerText(),/王经理/);await click('往来');await see('暂无交接记录');
 await click('说明书');await fill('body','交付并核对原要求');await click('保存正式版');await see('当前要求　V2');
 async function send(first){
  await click('往来');await click('准备交接');await fill('recipient','王经理');await click('核对外发稿');await confirm('确认准备');
  for(const label of first?['已发送','已收到','已承接','开始执行']:['已发送','已收到']){
   await click('登记'+label);await fill('text','实际事实');await confirm('确认登记');
  }
 }
 await send(true);await click('说明书');await fill('body','交付并核对新版要求');await click('保存正式版');await see('当前要求　V3');
 await send(false);await stable();assert.match(await p.locator('.paper').innerText(),/最近交接 V3.*实际采用 V2/);
 await shot('update');await click('登记采用新版');await fill('text','对方确认');await confirm('确认登记');await stable();
 assert.match(await p.locator('.paper').innerText(),/最近交接 V3.*实际采用 V3/);
 assert.deepEqual(errors,[]);
 }catch(e){await shot('failure');console.log(errors,(await p.locator('body').innerText()).slice(-350));throw e;}
});
