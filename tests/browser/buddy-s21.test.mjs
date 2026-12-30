import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,readFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID as key} from 'node:crypto';
import {chromium} from 'playwright';
import {personalWire} from '../../src/server/workbuddy-personal-wire.ts';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

test('S2-1 · 真实个人面板、Core、本机确认页，模拟宿主',{timeout:90000},async t=>{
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
 let wire,url,interrupt=true;
 await p.exposeFunction('message',params=>messages.push(params.content[0]));
 await p.exposeFunction('tool',async params=>{
  const {view,...input}=params.arguments;
  if(interrupt&&input.action==='request'){
   const {action,...data}=JSON.parse(input.body);
   if(action==='submitLocal'&&data.previous){
    interrupt=false;
    const {reviewWorkBuddySpace}=await import('../../src/server/workbuddy-runtime.ts');
    const {writeFileSync}=await import('node:fs');
    const file=join(base,'space','receipts.json');
    const log=JSON.parse(readFileSync(file));
    const runtime=reviewWorkBuddySpace(join(base,'space')).open();
    const upload=Buffer.from(buffer).toString('base64');
    try{
     await assert.rejects(runtime.work({op:action,...data,file:{name:data.file.name,bytes:upload},personal:true},log,()=>{
      writeFileSync(file,JSON.stringify(log));
      if(log[data.key].steps[0])throw Error('before delivery');
     }),/before delivery/);
    }finally{await runtime.close()}
    return {isError:true,content:[{text:'UNKNOWN'}]};
   }
  }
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
  // The editor can render before the host's initial state unlocks the panel.
  await f.locator('#panel:not([inert])').locator(meta.target?'#heading h1':'#quick').waitFor();
 }
 const fill=(id,text)=>f.locator('#'+id).fill(text);
 const seen=text=>f.getByText(text,{exact:true}).first().waitFor();
 const button=name=>f.getByRole("button",{name,exact:true});
 await open({},'first');
 const quick=f.getByPlaceholder('记一件事');
 await quick.fill('复核三家到货报价');
 await click('Case');await click('任务');
 assert.equal(await quick.inputValue(),'复核三家到货报价');
 await quick.press('Enter');await seen('已创建。');
 const {tasks}=await run({action:'board'});
 assert.equal(tasks.length,1);
 const id=tasks[0].id;
 const task=()=>run({action:'taskView',id});
 await shot('draft');
 const brief='比较含税到货价，单列运费并说明预算差额。';
 assert.deepEqual(await f.locator('nav button').allTextContents(),['任务','Case','知识']);
 assert.equal(await button('成果与验收').count(),0);
 await f.locator('#brief').fill(brief);
 assert.equal(await f.locator('#brief').inputValue(),brief);
 await click('保存正式版');await seen('说明书 V2');
 await click('选择办理方式');await shot('start');await click('手工办理');
 await fill('localBody','推荐林桥，到货价 10,100 元，低于预算 100 元。');
 const buffer=Buffer.from('门店,报价,运费\n林桥,10000,100');
 await f.locator('#localFile').setInputFiles({name:'核价.csv',mimeType:'text/csv',buffer});
 await click('核对成果');await shot('submit');await click('确认提交');
 await seen('本人验收');await shot('accept');
 await click('核对原件 · 核价.csv');assert.deepEqual(readFileSync(join(root,'Downloads','核价.csv')),buffer);
 async function decide(label,note){
  await click('本人验收');assert.equal(await f.locator('.choices button').count(),4);await shot('choices');await click(label);
  const q=await browser.newPage({viewport:{width:819,height:850}});
  await q.goto(url);
  await q.locator('#note').fill(note);
  assert.match(await q.locator('header').innerText(),/持续做出更好的决策/);
  assert.match(await q.locator('section strong').innerText(),/复核三家到货报价/);
  await shot('waiting');if(shots)await q.screenshot({path:join(shots,'confirm.png')});
  await q.locator('#confirm').click();await q.getByText(/已记录 ·/).waitFor({timeout:5000});
  await q.close();
  if(await button('核对原操作').isVisible())await click('核对原操作');
 }
 await decide('要求补交','正文补齐各家运费');
 await shot('gap');await click('按缺口补交');await fill('localBody','林桥运费 100 元，青禾 400 元，云杉包邮。推荐林桥。');
 await f.locator('#localFile').setInputFiles({name:'核价.csv',mimeType:'text/csv',buffer});
 await click('核对成果');await click('确认补交');await seen('提交结果待核');
 await open({target:{kind:'task',id}},'recover');await seen('核对原操作 · 版本 2');
 await click('核对原操作 · 版本 2');await click('按原操作续交');
 assert.equal(await f.locator('#localBody').inputValue(),'林桥运费 100 元，青禾 400 元，云杉包邮。推荐林桥。');
 await click('核对成果');await click('确认补交');await seen('本人验收');await shot('v2');
 assert.equal((await task()).unfinished.length,0);
 await p.setViewportSize({width:390,height:844});
 await f.locator('#back').waitFor();await f.getByText(/正文补齐各家运费/).waitFor();
 await shot('phone');
 await decide('通过并完成任务','核对无误');
 assert.equal((await task()).item.status,'done');assert.equal((await task()).deliveries.length,2);
 await open({target:{kind:'task',id}},'reopen');
 await seen('已通过 · 核对无误');await shot('reopen');
 await click('保留经验');await fill('lesson','先核对运费再比较');await click('保存经验');
 await click('整理成方法');await fill('name','到货核价法');await fill('conditions','报价未含运费');await click('保留修订稿');
 await click('核对并确认');await click('确认正式版');
 const publish=await browser.newPage();
 await publish.goto(url);await publish.locator('#confirm').click();
 await publish.getByText(/已记录/).waitFor({timeout:5000});await publish.close();
 await click('核对发布结果');await click('用于工作');await click('据此新建任务');
 await seen('背景参考 · 到货核价法 · 知识确认版 v1 · 全文');await shot('reuse');
 assert.deepEqual(messages,[]);assert.deepEqual(errors,[]);
});
