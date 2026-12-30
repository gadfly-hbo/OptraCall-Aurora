import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,readFileSync,mkdirSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID as key} from 'node:crypto';
import {chromium} from 'playwright';
import {personalWire} from '../../src/server/workbuddy-personal-wire.ts';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

test('WB2-C · real panel & Core, simulated WorkBuddy turns, selection, compare, recovery',{timeout:90000},async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'wb-c-panel-')));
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
 let failChunk=false;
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
   if(failChunk&&input.action==='chunk'){failChunk=false;throw Error('TIMEOUT')}
   return {_meta:{data:await serialize(()=>wire(input))}};
  }catch(e){return {isError:true,content:[{text:e.message}]}}
 });
 async function open(meta,turn){
  wire=personalWire(base,host(turn));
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
 const rows=['选址','租约','试营业'].map(name=>({name,body:name+'要求'}));
 const plan={name:'杭州开店计划',rows};
 await open({plan},'hangzhou');
 await f.getByLabel('选择试营业').uncheck();await shot('plan');
 await click('暂不创建');assert.equal((await run({action:'list'})).cases.length,0);
 await open({plan},'hangzhou');
 await f.getByLabel('选择试营业').uncheck();await click('创建所选项');
 await f.getByText('查看 Case',{exact:true}).waitFor();
 assert.equal(await edit.inputValue(),'选址要求');
 await click('查看 Case');
 await f.getByText('关联任务 · 2').waitFor();
 const board=await run({action:'board'});
 assert.equal(board.tasks.length,2);
 for(const {id,name} of board.tasks)assert.equal((await run({action:'taskView',id})).draft.body,name+'要求');
 for(const name of ['东仓续租','西仓续租'])await personalSession(base,host(name))({action:'assist',op:'plan',name,rows:[{name:'核对租约',body:name+'要求'}]});
 await open({choice:'核对租约'},'select');
 await f.getByRole('button',{name:/东仓续租 · 核对/}).waitFor();await shot('same');
 await f.getByRole('button',{name:/东仓续租 · 核对/}).click();
 await edit.waitFor();
 assert.equal(await edit.inputValue(),'东仓续租要求');
 const mark=async turn=>{
  await click('智能起草');await f.locator('#smart').filter({hasText:'查看进度'}).waitFor();
  const msg=messages.at(-1);assert.deepEqual(msg.annotations,{audience:['assistant']});
  return (await agent(turn,'claim',{mark:msg.text.match(/VFY[a-f\d]+/)[0]})).task.id;
 };
 const id=await mark('1');
 await edit.fill('本人正修改');await agent('1','submit',{body:'建议一'});
 await f.getByText('比较建议',{exact:true}).waitFor();
 assert.equal(await edit.inputValue(),'本人正修改');
 await click('比较建议');await shot('conflict');
 await f.getByLabel('本次建议').fill('编辑过的建议');await click('追加到我的稿件');
 assert.equal(await edit.inputValue(),'本人正修改\n\n编辑过的建议');
 assert.equal((await agent('2','continue')).task.body,'本人正修改\n\n编辑过的建议');
 await f.locator('#smart').filter({hasText:'查看进度'}).waitFor();await click('查看进度');await shot('stop');await click('请求停止');await f.getByText(/已停止回填/).first().waitFor();
 assert.equal((await agent('2','submit',{body:'迟到'})).saved,false);
 await edit.fill('');await mark('3');await agent('3','submit',{body:'第三稿'});
 await f.getByText('撤销回填').waitFor();assert.equal(await edit.inputValue(),'第三稿');await shot('filled');
 await click('撤销回填');assert.equal(await edit.inputValue(),'');
 await click('本单目录');await click('成果与验收');await click('添加本人报告');
 await f.locator('#text').fill('保留正文');
 const file={name:'合成.txt',mimeType:'text/plain',buffer:Buffer.from('原件')};
 await f.locator('#file').setInputFiles(file);failChunk=true;await click('保存报告');
 await f.getByText('补齐附件',{exact:true}).waitFor();
 await open({target:{kind:'task',id}},'reopen');
 await click('本单目录');await click('成果与验收');await click('补齐附件');await shot('partial');
 await f.locator('#file').setInputFiles(file);await click('只补失败附件');
 await f.getByText('另存到下载文件夹').waitFor();
 const after=await run({action:'taskView',id});
 assert.deepEqual(after.reports.map(r=>r.originals.map(x=>x.kind)),[['body'],['file']]);
 assert.ok(!after.reports[0].retry);
 const payload=join(base,'space','contents',after.reports[0].originals[0].id,'payload');
 renameSync(payload,payload+'.missing');
 try{
  await assert.rejects(run({action:'reportReceipt',id,key:after.reports[0].request}),/MATERIAL_UNAVAILABLE/);
  await click('本单目录');await click('说明书');await click('本单目录');await click('成果与验收');
  await f.getByText(/原件缺失/).waitFor();
  await f.getByText('另存到下载文件夹').waitFor();
 }finally{renameSync(payload+'.missing',payload)}
 assert.equal((await run({action:'reportReceipt',id,key:after.reports[0].request})).result.reportId,after.reports[0].reportId);
 await click('解除');await f.locator('#association').waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
});
