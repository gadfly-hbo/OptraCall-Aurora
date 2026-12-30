import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID as key} from 'node:crypto';
import {chromium} from 'playwright';
import {reviewWorkBuddySpace} from '../../src/server/workbuddy-runtime.ts';
import {personalWire} from '../../src/server/workbuddy-personal-wire.ts';

test('WB03 · manual panel, two views, no model, exact versions, files and recovery',{timeout:90000},async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'wb-board-')));
 const base=join(root,'.aurora-workbuddy-personal');
 mkdirSync(join(root,'Downloads'));
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await browser.close();rmSync(root,{recursive:true,force:true})});
 const wire=personalWire(base);
 await wire({action:'welcome'});
 const task=name=>wire({action:'task',name,key:key()});
 const a=await task('南京选址'),b=await task('杭州开店');
 await task('南京选址');
 await wire({action:'knowledge',key:key(),name:'客流口径',body:'只统计进店'});
 const space=reviewWorkBuddySpace(join(base,'space')).open();
 const log={};
 const command=(op,args)=>space.work({op,key:key(),...args},log,()=>{});
 const {tasks:[id]}=await command('group',{name:'滨江',rows:[{name:'复核客流',linked:true}]});
 const ref=async()=>{
  const v=await command('taskView',{id});
  return {id,rev:v.item.revision,collab:v.chat.revision,version:v.current?.version??0,draft:v.draft?.revision??0};
 };
 await command('publish',{...await ref(),body:'核对客流',materials:[]});
 const pre={...await ref(),keys:[],recipient:'合成对象'};
 const {stamp}=await command('preview',pre);
 const {handoff}=await command('prepare',{...pre,stamp});
 for(const kind of ['sent','received','accepted','started'])await command('fact',{...await ref(),kind,handoff,evidence:'本机模拟记录'});
 await command('receive',{...await ref(),title:'分时客流',source:'合成对象',text:'工作日上午三十人',handoff});
 let target;
 for(const [name,source] of [['旧口径','上年度资料'],['新口径','现行标准']]){
  const d=await command('kSave',{name,body:name+'正文',source,target});
  const {stamp}=await command('kCompare',d);
  target=await command('kConfirm',{...d,stamp});
 }
 await space.close();
 const errors=[];
 const shots=process.env.WB2_SHOTS;
 let hold,started;
 const startedSave=new Promise(r=>started=r);
 async function panel(target){
  const p=await browser.newPage({viewport:{width:819,height:800}});
  p.setDefaultTimeout(4000);
  p.on('pageerror',e=>errors.push(e.message));
  const run=personalWire(base);
  await p.exposeFunction('tool',async params=>{
   assert.equal(params.name,'aurora_personal');
   const {view,...input}=params.arguments;
   assert.ok(JSON.stringify(input).length<64000);
   try{
    if(input.action==='request'&&JSON.parse(input.body).action==='publish'&&hold){
     started();await hold;
    }
    return {_meta:{data:await run(input)}};
   }catch(e){return {isError:true,content:[{text:e.message}]}}
  });
  return mountPanel(p,target);
 }
 const dest={kind:'task',id:a.id};
 const {p,f,click,edit}=await panel(dest);
 await edit.fill('保留本次手写');
 await click('保存编辑稿');
 await f.getByText('编辑稿已保存。',{exact:true}).first().waitFor();
 await edit.evaluate(el=>{el.focus();el.setSelectionRange(3,3);el.dispatchEvent(new Event('select'))});
 await p.waitForTimeout(350);
 const second=await panel();
 assert.equal(await second.edit.inputValue(),'保留本次手写');
 assert.equal(await second.edit.evaluate(el=>el.selectionStart),3);
 await second.edit.fill('另一个窗口的手写');
 const taskColumn=f.locator('.stage > .column:has(> #list)');
 for(const width of [390,609,610,767,768,819,960,961,1100]){
  await p.setViewportSize({width,height:800});
  await edit.waitFor();
  assert.equal(await taskColumn.isVisible(),width>=768);
  assert.equal(await f.locator('#mailList').isVisible(),false);
  assert.equal(await f.locator('.directory').count(),0);
  assert.equal(await f.getByLabel('目录',{exact:true}).isVisible(),width>=768);
  assert.equal(await f.locator('body').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  assert.equal(await f.locator('#panel>header').evaluate(h=>{
   const brand=h.querySelector('.product-brand'),tabs=h.querySelector('nav');
   if(!brand||!brand.querySelector('.brand-mark')||h.scrollWidth>h.clientWidth||tabs.scrollWidth>tabs.clientWidth)return false;
   const box=brand.getBoundingClientRect(),nav=tabs.getBoundingClientRect();
   return box.width>0&&box.height>0&&nav.top>=box.bottom;
  }),true,'完整品牌与导航 · '+width);
  if(shots)await p.screenshot({path:join(shots,width+'.png')});
  if(width===390){await click('← 返回列表');await f.locator('.item.active').click()}
 }
 await click('专注阅读');assert.equal(await taskColumn.isVisible(),false);await click('退出专注');
 await edit.fill('南京正式版');
 let release;
 hold=new Promise(r=>release=r);
 await click('保存正式版');await startedSave;
 await click('本单目录');await click('成果与验收');await click('添加本人报告');
 await f.locator('#text').fill('保留报告输入');await click('保存报告');
 await f.getByText(/仍有操作/).waitFor();
 assert.equal(await f.locator('#text').inputValue(),'保留报告输入');
 await click('取消');
 await f.locator('.item').filter({hasText:'杭州开店'}).click();
 await f.locator('h1').getByText('杭州开店').waitFor();
 await edit.fill('杭州未合并');
 await edit.evaluate(el=>el.setSelectionRange(2,2));
 await f.locator('.item').filter({hasText:'T-000001'}).click();
 await f.locator('.item').filter({hasText:'杭州开店'}).click();
 assert.equal(await edit.evaluate(el=>el.selectionStart),2);
 release();
 await f.locator('.item').filter({hasText:'正式版已保存'}).waitFor();
 assert.equal(await edit.inputValue(),'杭州未合并');
 assert.equal((await wire({action:'taskView',id:a.id})).current.body,'南京正式版');
 assert.equal((await wire({action:'taskView',id:b.id})).current.body,'');
 await second.click('保存正式版');
 await second.f.getByText(/版本已变化/).first().waitFor();
 assert.equal(await second.edit.inputValue(),'另一个窗口的手写');
 await click('本单目录');await click('成果与验收');await click('专注阅读');
 await p.setViewportSize({width:390,height:700});
 await click('← 返回列表');await f.locator('.item.active').click();
 await f.getByRole('button',{name:'添加本人报告'}).waitFor();
 await p.setViewportSize({width:819,height:800});
 await click('添加本人报告');
 const event=p.waitForEvent('filechooser');
 await f.locator('input[type=file]').click();
 const bytes=Buffer.alloc(132000,123);
 await (await event).setFiles({name:'附件.bin',mimeType:'application/octet-stream',buffer:bytes});
 await click('保存报告');
 await f.getByText('另存到下载文件夹').click();
 await f.getByText(/已读回/).waitFor();
 assert.deepEqual(readFileSync(join(root,'Downloads','附件.bin')),bytes);
 await click('本单目录');await click('说明书');assert.equal(await edit.inputValue(),'杭州未合并');
 await click('搜索');await p.keyboard.press('Escape');
 assert.ok(await f.locator('#search').evaluate(el=>el===document.activeElement));
 await click('搜索');await f.locator('#query').fill('进店');await click('查找');
 await f.locator('dialog').getByText(/客流口径/).click();
 await f.getByText('只统计进店').waitFor();
 await click('更多');await click('暗色');await p.keyboard.press('Escape');
 const reopened=await panel();
 await reopened.f.getByText('只统计进店').waitFor();
 await reopened.f.locator('body.dark').waitFor();
 if(shots)await reopened.p.screenshot({path:join(shots,'dark.png')});
 await reopened.click('核对并确认');await reopened.click('确认正式版');
 await reopened.f.getByText('版本与记录').click();
 await reopened.f.getByText('客流口径 · V1').waitFor();
 const filter=reopened.f.getByPlaceholder('搜索知识');
 await filter.fill('新口径');
 assert.equal(await reopened.f.locator('#quick button').isVisible(),false);
 assert.equal(await reopened.f.locator('.item:visible').count(),1);
 await reopened.f.locator('.item:visible').click();
 assert.equal(await filter.inputValue(),'新口径');
 await reopened.click('搜索');await reopened.f.locator('#query').fill('上年度资料');await reopened.f.locator('dialog').getByRole('button',{name:'查找'}).click();
 await reopened.f.locator('#hits button').first().click();
 await reopened.f.getByText('旧口径正文').waitFor();
 await reopened.f.getByText('V1 · 历史版本').waitFor();
 await reopened.click('返回原处');
 await reopened.f.locator('#detail').getByText('新口径正文').waitFor();
 if(shots)await reopened.p.screenshot({path:join(shots,'history-return.png')});
 assert.equal(await filter.inputValue(),'新口径');
 assert.equal(await reopened.f.locator('.item:visible').count(),1);
 const review=await panel({kind:'task',id});
 await review.f.getByText('工作日上午三十人').waitFor();
 await review.click('本人验收');await review.click('仅通过本份');await review.click('确认仅通过本份');
 await review.f.getByText('已记录本轮验收。').waitFor();
 await review.click('滨江');await review.f.locator('h1').getByText('滨江').waitFor();
 await review.click('复核客流');
 await review.f.locator('h1').getByText('复核客流').waitFor();
 const stale=await panel({kind:'task',id:key()});
 await stale.f.getByText(/无法定位/).first().waitFor();
 assert.equal(await stale.edit.count(),0);
 assert.deepEqual(errors,[]);
});

async function mountPanel(p,target){
  await p.evaluate(({srcdoc,target})=>{
   const frame=document.createElement('iframe');
   document.body.style.margin='0';frame.style.cssText='display:block;border:none;width:100%;height:100vh';
   addEventListener('message',async e=>{
    if(e.source!==frame.contentWindow)return;
    const {id,method,params}=e.data;
    if(method==='ui/notifications/initialized')e.source.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:{_meta:{view:'test',target}}},'*');
    else if(id)e.source.postMessage({jsonrpc:'2.0',id,result:method==='tools/call'?await window.tool(params):{protocolVersion:params.protocolVersion}},'*');
   });
   frame.srcdoc=srcdoc;document.body.append(frame);
  },{srcdoc:readFileSync('src/workbuddy/personal.html','utf8'),target});
  const f=p.frameLocator('iframe');
  const click=name=>f.getByRole('button',{name,exact:true}).first().click();
  return {p,f,click,edit:f.locator('#brief')};
}

for(const committed of [false,true])test('A-01 X44-W · 正式办理丢失回执，只读回查，已落库='+committed,async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'wb-confirm-')));
 const run=personalWire(join(root,'.aurora-workbuddy-personal'));
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await browser.close();rmSync(root,{recursive:true,force:true})});
 await run({action:'welcome'});
 const d=await run({action:'knowledge',key:key(),name:'核验范围',body:'仅核对授权门店'});
 const p=await browser.newPage({viewport:{width:819,height:800}});
 p.setDefaultTimeout(4500);
 const trace=[];
 await p.exposeFunction('tool',async params=>{
  const {view,...input}=params.arguments;
  const a=input.action==='request'?JSON.parse(input.body):input;
  trace.push(a);
  try{
   if(a.action==='kConfirm'){
    if(committed)await run(input);
    return {isError:true,content:[{text:'TIMEOUT'}]};
   }
   return {_meta:{data:await run(input)}};
  }catch(e){return {isError:true,content:[{text:e.message}]}};
 });
 const {f,click}=await mountPanel(p,{kind:'knowledge',id:d.draftId});
 await click('核对并确认');await click('确认正式版');
 await f.locator('dialog[aria-busy=true]').waitFor({state:'hidden'});
 const tail=trace.slice(trace.findIndex(x=>x.action==='kConfirm')+1);
 assert.equal(trace.filter(x=>x.action==='kConfirm').length,1);
 assert.ok(tail.some(x=>['kCompare','kDraft'].includes(x.action)&&x.id===d.draftId&&x.revision===d.revision),JSON.stringify(tail.map(x=>x.action)));
 if(committed)await f.getByText('版本与记录').waitFor();
 else{
  await f.getByText(/正式确认结果待核/).waitFor();
  assert.doesNotMatch(await f.locator('body').innerText(),/重试|再点/);
  assert.equal(await f.getByRole('button',{name:'确认正式版',disabled:false}).count(),0);
 }
 assert.equal((await run({action:'list'})).knowledge.filter(x=>x.version).length,Number(committed));
 if(process.env.WB2_SHOTS)await p.screenshot({path:join(process.env.WB2_SHOTS,'receipt-'+committed+'.png')});
 await click('任务');
 // Exercise the next action through the panel so the inbox read finishes first.
 await click('新建任务');
 await f.locator('#name').fill('独立核实');
 await click('创建');
 await f.getByText('已创建。',{exact:true}).waitFor();
 assert.equal(trace.filter(x=>x.action==='task'&&x.name==='独立核实').length,1);
 assert.equal(trace.filter(x=>x.action==='kConfirm').length,1);
});
