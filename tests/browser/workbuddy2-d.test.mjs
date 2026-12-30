import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,readFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID as key} from 'node:crypto';
import {chromium} from 'playwright';
import {personalWire} from '../../src/server/workbuddy-personal-wire.ts';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

test('WB2-D · 杭州选址 · 真实面板与 Core，宿主模拟及手工对照',{timeout:90000},async t=>{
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
 const agent=(turn,op,data)=>serialize(()=>personalSession(base,host(turn,true))({op,...data}));
 const p=await browser.newPage({viewport:{width:819,height:772}});
 p.setDefaultTimeout(8000);
 p.on('pageerror',e=>errors.push(e.message));
 const shots=process.env.WB2_SHOTS;
 const shot=async name=>{if(shots)await p.screenshot({path:join(shots,name+'.png')})};
 const f=p.frameLocator('iframe');
 const click=async name=>{
  await f.getByRole('button',{name,exact:true}).first().click();
  await f.locator('#panel:not([inert])').waitFor();
 };
 const edit=f.locator('#brief');
 let wire;
 await p.exposeFunction('message',params=>messages.push(params.content[0]));
 await p.exposeFunction('tool',async params=>{
  const {view,...input}=params.arguments;
  try{
   return {_meta:{data:await serialize(()=>wire(input))}};
  }catch(e){console.log(input.action,e.message);return {isError:true,content:[{text:e.message}]}}
 });
 async function open(meta,turn){
  // The real panel binds its current view even for a read-only outbox lookup.
  const card=personalWire(base,host(turn),{
   check(){if(wire!==card)throw Error('STALE_VIEW')},
   open(){assert.fail('Manual handoff must not open an owner decision page')},
  });
  wire=card;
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
 const button=name=>f.getByRole('button',{name,exact:true});
 const rows=['核实客流','租金','竞品'].map(name=>({name,body:'预算一万，'+name}));
 await open({plan:{name:'杭州滨江',rows}},'hz');
 await f.getByLabel('选择竞品').uncheck();await f.getByLabel('任务名称').first().fill('客流复核');
 await click('创建所选项');await seen('查看 Case');
 const {tasks,cases}=await run({action:'board'});assert.equal(tasks.length,2);
 const {id}=tasks.find(x=>x.name==='客流复核'),task=()=>run({action:'taskView',id});
 await click('智能起草');await f.locator('#smart').filter({hasText:'查看进度'}).waitFor();
 const mark=messages.at(-1).text.match(/VFY[a-f\d]+/)[0];
 assert.equal((await agent('1','claim',{mark})).task.id,id);
 await agent('1','submit',{body:'预算一万，统计工作日客流'});
 await seen('比较建议');assert.equal(await edit.inputValue(),rows[0].body);
 assert.equal((await agent('2','continue')).task.id,id);
 await f.locator('#smart').filter({hasText:'查看进度'}).waitFor();
 await agent('2','submit',{body:'统计工作日及周末晚高峰'});
 await seen('比较建议');await click('比较建议');await shot('compare');
 await fill('proposal','预算一万，统计工作日及周末晚高峰');await click('采用到编辑稿');
 await edit.fill((await edit.inputValue())+'\n【内部背景】租金底线');await click('保存正式版');
 await seen('说明书 V2');
 await assert.rejects(run({action:'outbox',id,step:'state'}),/NOT_BOUND/);
 await click('选择办理方式');await seen('外发任务');await click('关闭');await click('准备交接');await fill('recipient','陈宁');await fill('until','2027-02-10');
 await f.locator('#attach').setInputFiles({name:'范围.csv',mimeType:'text/csv',buffer:Buffer.from('地点,滨江')});
 await f.locator('#omit').check();await click('核对内容');await seen('确认准备');
 assert.doesNotMatch(await f.locator('.inner').innerText(),/底线/);await shot('preview');
 await click('确认准备');await click('核对并导出');await shot('export');await click('导出到下载文件夹');
 const path=join(root,'Downloads'),text=readFileSync(join(path,readdirSync(path)[0]),'utf8');
 assert.match(text,/地点,滨江/);assert.doesNotMatch(text,/底线/);
 assert.equal((await task()).chat.handoffs[0].state.send,'unrecorded');
 for(const kind of ['已发送','收到','承接','开始']){await click('登记'+kind);await click('确认登记')}
 await shot('facts');await click('本单目录');await click('说明书');await edit.fill('新要求，尚未交接');await click('保存正式版');await seen('说明书 V3');
 assert.equal((await task()).chat.handoffs[0].briefVersion,2);
 await click('本单目录');await click('成果与验收');await click('登记交付');await fill('occurred','2026-12-01T14:00');await fill('deliveryText','工作日 30 人');await fill('missing','周末样本');
 await click('保存交付');await click('本人验收');await seen('要求补交');assert.equal(await button('仅通过本份').count(),0);await shot('missing');
 await click('要求补交');await fill('review','请补周末样本');await click('确认要求补交');
 await click('登记补交');await fill('deliveryText','工作日 30 人，周末 50 人');await click('保存交付');
 await seen('本人验收');await seen('请补周末样本');
 await seen('查看说明书 V2');await seen('交付 V2');await shot('accept');
 await click('客流复核 · V1 · 要求补交');assert.match(await f.locator('.inner').innerText(),/请补周末样本/);await f.locator('dialog footer button').click();await click('本人验收');await click('通过并完成任务');await click('确认通过并完成任务');
 assert.equal((await task()).item.status,'done');
 await click('本单目录');await click('说明书');assert.equal(await button('保存正式版').count(),0);
 await click('本单目录');await click('记录');await f.getByRole('button',{name:/^说明书 V2 ·/}).click();await f.getByText(/【内部背景】租金底线/).first().waitFor();
 await f.locator('#parent button').click();await click('决定与反馈');await click('记录决定');await fill('content','暂缓签约');await fill('condition','降租 15% 后复看');
 await f.locator('#basis').selectOption({label:await f.locator('#basis option').filter({hasText:'V2'}).innerText()});await click('保存记录');await seen('暂缓签约');
 await f.getByRole('button',{name:/客流复核 · 交付 V2/}).click();await f.locator('.inner .paper').filter({hasText:'周末 50 人'}).waitFor();
 await f.locator('dialog footer button').click();await click('资料');
 await f.getByRole('button',{name:/交付 · 客流复核 · V1/}).click();await f.locator('.inner .paper').filter({hasText:'请补周末样本'}).waitFor();
 await f.locator('dialog footer button').click();await click('决定与反馈');
 await click('新增复看');await fill('nodeName','复看租金');await click('保存节点');await click('转待观察');
 await click('追加反馈');await fill('content','已降租 15%');await fill('condition','请复看签约条件');await click('保存记录');await seen('收到新反馈，请复看原决定。');await shot('feedback');
 await click('结束 Case');assert.match(await f.locator('.inner').innerText(),/未结任务 · 1/);await shot('close');
 await fill('closeWhy','另选地址');await fill('plan','保留租金对照');await click('确认结束');await seen('重新推进');
 await click('重新推进');await fill('reason','重新谈判');await click('确认重开');
 assert.equal((await run({action:'caseView',id:cases[0].id})).item.round,2);
 await p.setViewportSize({width:390,height:720});
 const manual=tasks.find(t=>t.name==='租金');
 await open({target:{kind:'task',id:manual.id}},'manual');
 await edit.fill('本人核实');await click('保存正式版');await seen('说明书 V2');
 await click('本单目录');await click('成果与验收');await click('添加本人报告');await fill('text','租金下降');await click('保存报告');
 await seen('租金下降');await click('自办完成');await fill('reason','已核对');await click('确认自办完成');await shot('self');
 await open({target:{kind:'task',id:manual.id}},'self-reopen');
 await seen('自办完成，未作正式验收。已核对');await shot('self-reopen');
 await click('纠正自办完成');await fill('reason','补查');await click('确认纠正自办完成');
 assert.equal((await run({action:'taskView',id:manual.id})).self.history.length,2);
 assert.equal(messages.length,1);assert.deepEqual(errors,[]);
});
