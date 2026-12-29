import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,readFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID as key} from 'node:crypto';
import {chromium} from 'playwright';
import {personalWire} from '../../src/server/workbuddy-personal-wire.ts';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

test('F20 · 真实个人面板与 Core，隔离受托来信',{timeout:90000},async t=>{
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
 const shots=process.env.S34_SHOTS;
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
   if(input.action==='link')return {_meta:{data:{linked:false}}};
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
 const letter={from:'buyer@example.org',to:'reviewer@example.org',subject:'〔协作 384AFDE2〕复核到货报价 · v1',folder:'spam'};
 await open({linkVersion:1,incoming:{}},'paste');
 await f.locator('#mailFrom').waitFor({timeout:3000});
 const paste=f.locator('#pasteLetter');
 assert.equal(await paste.count(),1);
 await f.getByText('粘贴原信').click();
 await paste.fill('From: buyer@example.org\nTo: reviewer@example.org\nSubject: '+letter.subject+'\n\n比较到货价');
 await click('带入原信');
 assert.equal(await f.locator('#mailFrom').inputValue(),letter.from);
 assert.equal(await f.locator('#mailTo').inputValue(),letter.to);
 assert.equal(await f.locator('#mailSubject').inputValue(),letter.subject);
 assert.equal(await f.locator('#mailFolder').inputValue(),'unknown');
 assert.equal(await f.locator('#needs').inputValue(),'比较到货价');
 await shot('UX3-paste');
 assert.equal((await run({action:'board'})).tasks.length,0);
 await open({linkVersion:1,incoming:letter},'incoming');
 await f.getByText('粘贴原信').click();
 await paste.fill('Subject: '+letter.subject+'\n\n比较甲乙两家到货报价。甲含税 9500 元，运费 300 元。乙包邮 10200 元。');
 await click('带入原信');
 assert.equal(await f.locator('#mailFrom').inputValue(),letter.from);
 assert.equal(await f.locator('#mailFolder').inputValue(),'spam');
 assert.equal(await f.locator('#needs').inputValue(),'比较甲乙两家到货报价。甲含税 9500 元，运费 300 元。乙包邮 10200 元。');
 await click('识别任务');
 assert.ok(await button('承接并办理').isDisabled());
 assert.match(await f.locator('#origin').innerText(),/垃圾邮件/);
 await shot('01-核对');
 assert.equal((await run({action:'board'})).tasks.length,0);
 await f.locator('#trust').check();await click('先澄清');
 await fill('answer','请确认乙的报价是否含税。');
 await click('准备原信回复');
 await click('已在原邮箱回复并核实原件');
 assert.equal((await run({action:'board'})).tasks.length,0);
 await f.locator('#trust').check();await click('拒绝');
 await fill('answer','缺少乙的确认记录，无法承接。');await click('准备原信回复');
 await click('已在原邮箱回复并核实原件');await seen('已拒绝');
 await open({linkVersion:1,incoming:{...letter,folder:'inbox',subject:'〔协作 439FBDA2〕核对第二轮含税报价 · v2'}},'next');
 await fill('needs','两家均含税。甲报价 9500 元，运费 300 元。乙包邮 10200 元。请推荐一家。');
 await click('识别任务');await f.locator('#trust').check();await click('承接并办理');
 assert.equal(messages.length,0);
 await click('交给 WorkBuddy');
 const q=await browser.newPage();await q.goto(url);
 assert.doesNotMatch(await q.locator('body').innerText(),/buyer@example|reviewer@example|请确认乙/);
 await q.locator('#confirm').click();await q.getByText(/已记录 ·/).waitFor();await q.close();
 await click('开始办理');
 const mark=messages.at(-1).text.match(/[a-f0-9-]{36}/)[0];
 const model=personalSession(base,host('do',true));
 const packet=await model({op:'execute',mark});
 assert.match(packet.body,/两家均含税/);assert.deepEqual(packet.materials,[]);
 assert.doesNotMatch(JSON.stringify(packet),/buyer@example|reviewer@example|请确认乙/);
 await model({op:'deliver',mark,body:'甲到货价 9800 元，比乙低 400 元。建议选择甲。'});
 await click('核对办理结果');assert.match(await f.locator('#workBody').inputValue(),/9800/);
 await shot('02-办理');
 await click('提交成果并回复');await shot('03-待核');
 await open({linkVersion:1},'recover');await click('受托记录');await shot('04-记录');
 await click('〔协作 439FBDA2〕核对第二轮含税报价 · v2');
 assert.match(await f.locator('#answer').inputValue(),/9800/);
 await click('已在原邮箱回复并核实原件');await seen('等待派发方验收');await shot('05-已登记');
 await p.setViewportSize({width:390,height:844});
 await click('办理补交');await fill('gap','请补充两家差价比例。');await click('确认并办理');
 await fill('workBody','甲到货价 9800 元，比乙低 400 元，节省约 3.92%。建议选择甲。');
 await click('提交成果并回复');await shot('06-手机');
 await click('已在原邮箱回复并核实原件');
 await click('核对验收反馈');
 await fill('sender',letter.from);await fill('notice','协作 439FBDA2 · 要求 V2 · 成果 V2 · 通过并完成');
 await shot('UX4-check');await click('核实并登记');await seen('对方已通过并完成');await shot('UX4-result');
 assert.ok(await f.locator('dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 assert.equal(messages.length,1);assert.deepEqual(errors,[]);
});
