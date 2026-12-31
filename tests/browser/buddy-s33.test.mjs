import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,readFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID as key} from 'node:crypto';
import {chromium} from 'playwright';
import {personalWire} from '../../src/server/workbuddy-personal-wire.ts';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

for(const mode of ['normal','loss','stage'])test('F17a · 真实个人面板、Core、本机确认页，模拟宿主'+mode,{timeout:90000},async t=>{
 const loss=mode==='loss';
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
 let wire,url,notified=0,received=0;
 await p.exposeFunction('message',params=>messages.push(params.content[0]));
 await p.exposeFunction('tool',async params=>{
  const {view,...input}=params.arguments;
  try{
   const data=await serialize(()=>wire(input));
   if(input.action==='request'&&JSON.parse(input.body).step==='notified'){
    notified++;
    if(loss)throw Error('TIMEOUT');
   }
   if(input.action==='request'&&JSON.parse(input.body).step==='receive'){
    received++;
    if(loss)throw Error('TIMEOUT');
   }
   return {_meta:{data}};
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
 const id=(await run({action:'task',name:'复核三家到货报价',key:key()})).id;
 const task=()=>run({action:'taskView',id});
 await open({target:{kind:'task',id}},'first');
 // The first assist response unlocks an already visible editor.
 const brief=f.locator('#panel:not([inert]) #brief');
 const requirement='比较含税到货价，单列运费并说明预算差额。';
 await brief.fill(requirement);
 assert.equal(await brief.inputValue(),requirement);
 await click('保存正式版');await seen('说明书 V2');
 async function decide(label,note){
  await click(label);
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
 await click('选择办理方式');await click('外发任务');
 await fill('nativeFrom','sender@agent.qq.com');
 await fill('mailTo','buyer@example.com');
 await click('核对外发内容');await shot('preview');
 await click('交给 WorkBuddy 确认发送');await shot('host');
 assert.equal(messages.length,1);
 await click('核对原结果');await shot('pending');
 await open({target:{kind:'task',id}},'recheck');
 await click('核对已发');
 assert.match(await f.locator('dialog').innerText(),/说明书 V2/);await shot('UX3-sent');
 await f.locator('#proof').check();await click('已核对已发原件');
 if(loss){
  const progress='运费已复核，待确认安装。';
  for(const count of [1,2]){
   await click('核对回信');
   await f.locator('#meaning').selectOption('progress');
   await f.locator('#replyFolder').selectOption('inbox');
   await fill('replyBody',progress);await f.locator('#proof').check();await click('登记反馈');
   if(count===1){
    await seen('登记结果待核');await click('查询原操作');
    assert.match(await f.locator('#message').innerText(),/最近反馈.*[\s\S]*运费已复核/);
    await shot('UX2-progress-recovered');
   }else{
    await click('取消');
   }
   assert.equal((await task()).chat.facts.filter(x=>x.kind==='progress').length,1);
  }
 }
 if(mode==='stage'){
  await click('核对回信');await f.locator('#meaning').selectOption('stage');
  await f.locator('#replyFolder').selectOption('inbox');await fill('replyBody','最新报价 100 元。');
  await f.locator('#proof').check();await click('登记并查看成果');
  await click('本人验收');assert.equal(await button('通过并完成任务').count(),0);await seen('仅通过本份');await decide('仅通过本份','');
  await click('核对验收反馈');await click('已核对原线程及已发正文');
  await seen('本人已核实发出，不代表对方实收。');
  await open({target:{kind:'task',id}},'reopened');
  await click('核对回信');await f.locator('#meaning').selectOption('final');
  await f.locator('#replyFolder').selectOption('inbox');await fill('replyBody','最终含运费报价 110 元。');
  await f.locator('#proof').check();await click('登记并查看成果');
  await click('本人验收');await seen('通过并完成任务');await shot('UX4-stage-to-final');
  assert.equal((await task()).deliveries.length,2);assert.deepEqual(errors,[]);return;
 }
 for(const n of [1,2]){
  if(n===1)await click('核对回信');else await click('核对补交回信');
  if(n===2){
   await click('核对补交通知');
   assert.equal(await f.locator('#public').inputValue(),'');
   await fill('public','请列明运费');await f.locator('#notified').check();await click('登记已传达');
   if(loss){
    await seen('补交通知待核');await shot('UX2-notified-unknown');
    await click('查询原操作');
   }
   await f.getByText(/补交 · 请列明运费 · 已传达/).waitFor();
   assert.equal(notified,1);
   await shot('UX2-notified');
  }
  assert.equal(await f.locator('#replyFolder').inputValue(),'');
  await f.locator('#replyFolder').selectOption(n===1?'spam':'inbox');
  if(n===1)await f.locator('#verified').check();
  await fill('replyBody',n===1?'报价 100 元。':'报价 100 元，含运费共 110 元。');
  await f.locator('#proof').check();await shot('reply'+n);await click('登记并查看成果');
  if(loss){
   await seen('登记结果待核');await shot('UX2-receive-unknown'+n);
   await click('查询原操作');
  }
  await click('本人验收');await seen('通过并完成任务');await shot('delivery'+n);
  assert.equal(received,n+Number(loss));
  const v=await task(),d=v.deliveries.find(x=>!x.supersededBy);
  assert.equal(d.version,n);
  await assert.rejects(run({action:'review',key:key(),id,rev:v.item.revision,collab:v.chat.revision,
   deliveryId:d.id,version:n,decision:'accepted',complete:true,note:'越权'}));
  if(n===1)await decide('要求补交','请列明运费');
  else await decide('通过并完成任务','');
 }
 assert.equal((await task()).item.status,'done');
 assert.equal(messages.length,1);
 assert.deepEqual(errors,[]);
 await shot('accepted');
 await click('核对验收反馈');await seen('核对验收反馈');
 await f.locator('dialog').getByText(/成果 V2 · 通过并完成/).waitFor();await shot('UX4-proof');
 await click('已核对原线程及已发正文');await seen('本人已核实发出，不代表对方实收。');
 assert.equal(messages.length,1);await shot('UX4-proof-saved');
});
