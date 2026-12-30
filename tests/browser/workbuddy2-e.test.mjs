import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,readFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID as key} from 'node:crypto';
import {chromium} from 'playwright';
import {personalWire} from '../../src/server/workbuddy-personal-wire.ts';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

async function panel(t){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'wb-e-panel-')));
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
 const fill=(id,text)=>f.locator('#'+id).fill(text);
 const seen=text=>f.getByText(text,{exact:true}).first().waitFor();
 const button=name=>f.getByRole('button',{name,exact:true});
 return {base,agent,run,p,f,open,click,edit,seen,shot,fill,button,errors,messages};
}
test('WB2-E · 经验修订与引用 · 真实面板与 Core，宿主模拟及手工对照',{timeout:90000},async t=>{
 const {agent,run,p,f,open,click,edit,seen,shot,fill,button,errors,messages}=await panel(t);
 await open({target:{kind:'knowledge'}},'start');
 await f.locator('#new').click();
 await fill('name','门店选址评估标准');await fill('note','周边人口');
 await click('保存为草稿');
 const confirm=async()=>{await click('核对并确认');await click('确认正式版');await seen('用于工作')};
 await confirm();
 for(const body of ['周边与租金','地铁口客流分时采样']){
  await click('修订');await fill('note',body);await click('保留修订稿');await confirm();
 }
 await click('用于工作');await shot('use');
 await fill('newTask','杭州滨江地铁口');await f.locator('#purpose').selectOption('1');await click('据此新建任务');
 await edit.fill('按杭州口径核验');await click('保存正式版');await seen('说明书 V2');
 const {id}=(await run({action:'board'})).tasks[0];
 await click('搜索');await fill('query','地铁口客流分时采样');await click('查找');
 await f.locator('#hits button').filter({hasText:'门店选址评估标准'}).first().click();
 await click('用于工作');
 assert.match(await f.locator('#targetTask option:checked').innerText(),/杭州滨江地铁口/);
 await shot('preselected');await click('取消');await click('返回原处');
 await seen('说明书 V2');
 const v=await run({action:'taskView',id});
 const r=await run({action:'report',key:key(),id,rev:v.item.revision,version:v.current.version,collab:v.chat.revision,
  title:'地铁口客流报告',text:'晚高峰路过 1200 人，进店 36 人。周末路过 680 人，进店 61 人。',reportVersion:0});
 await click('本单目录');await click('成果与验收');await seen('提炼知识');await shot('report');await click('提炼知识');await click('取消');
 assert.equal(messages.length,0);
 const name='地铁口客流';
 const hit=(await agent('r','discover',{name})).items.find(x=>x.kind==='report');
 assert.equal(hit.id,r.reportId);
 await agent('r','inspect',{id:hit.id});
 const x=await agent('r','learn',{id:hit.id,name:'晚高峰客流可能来自换乘',conditions:'换乘客流占比较高的地铁口',
  sample:'两个时段',observation:'晚高峰路过 1200 人，进店 36 人。周末路过 680 人，进店 61 人。',
  hypothesis:'晚高峰客流可能只是通勤换乘',counter:'目的型消费商圈可能不同',unknown:'样本能否代表整周',advice:'分开记录路过和进店'});
 await open({target:{kind:'knowledge',id:x.id}},'after');await seen('纠正');await shot('experience');
 await click('纠正');await fill('unknown','雨天与周末需补样');await click('保存纠正');
 await click('管理');await click('不转正式知识');await seen('本版仅作经验，不再建议正式化。');
 await open({target:{kind:'knowledge',id:x.id}},'declined');await seen('本版仅作经验，不再建议正式化。');
 await click('整理成正式稿');await f.locator('#standard').selectOption('0');await f.locator('#prior').waitFor();
 await shot('revise');assert.match(await f.locator('#note').inputValue(),/分开记录/);
 await click('保留修订稿');await click('编辑草稿');
 const original=await f.locator('#note').inputValue();
 await fill('note','仅在本次修改中');await click('放弃本次修改');await click('编辑草稿');
 assert.equal(await f.locator('#note').inputValue(),original);
 await click('放弃本次修改');
 await click('智能整理');await shot('organizing');await click('放弃本次整理');await seen('已放弃本次整理，原稿保留。');
 assert.equal(messages.length,1);assert.match(messages.pop().text,/整理知识/);
 await click('智能整理');
 const mark=messages.pop().text.match(/outline\(mark=([^)]+)\)/)[1];
 assert.equal((await agent('organize','outline',{mark})).body,original);
 await agent('organize','organize',{mark,body:'自动写回的新稿'});
 await seen('自动写回的新稿');await shot('returned');
 await click('撤销本次整理');await seen('已撤销本次整理，原稿已恢复。');
 await click('编辑草稿');assert.equal(await f.locator('#note').inputValue(),original);
 await click('放弃本次修改');await click('核对并确认');await shot('confirm');await click('确认正式版');
 await click('版本与记录');await shot('versions');await click('门店选址评估标准 · V3');await click('使用情况');
 await seen('杭州滨江地铁口');await shot('usage');
 await p.setViewportSize({width:390,height:695});
 await open({target:{kind:'knowledge',id:x.id}},'small');await seen('纠正');await shot('narrow');
 await click('不再使用');await click('确认停用');await shot('stopped');
 await click('删除经验');await shot('delete-scope');
 await click('确认删除');await seen('经验已删除');
 await assert.rejects(run({action:'kView',id:x.id,version:1}));
 assert.equal(await f.locator('body').evaluate(e=>e.scrollWidth>e.clientWidth),false);
 assert.deepEqual(errors,[]);assert.deepEqual(messages,[]);
});

for(const learn of [false,true])test('深化 7 · 插件本人约定与无学习对照，跨会话简答不借助面板 '+learn,async t=>{
 const {base,p,run,open,seen,button,shot,messages,errors}=await panel(t);
 const quote='今年新城试营看覆盖，续约看净收入',agreement={quote,year:new Date().getFullYear(),operation:key()};
 const acts=[];
 p.on('dialog',d=>{throw Error(d.type())});
 await p.exposeFunction('userAction',kind=>acts.push(kind));
 await p.addInitScript(()=>{for(const kind of ['click','input','submit'])addEventListener(kind,()=>window.userAction(kind),true)});
 const before=await run({action:'list'});
 const agent=personalSession(base,{conversation:key(),turn:key(),model:true,
  resolveDelegation:b=>({...b,agreement,...(learn?{}:{memory:'read'})})});
 const start=performance.now();
 const receipt=await agent({op:'learn'});
 if(!learn)assert.equal(receipt.saved,false);
 const fresh=()=>personalSession(base,{conversation:key(),turn:key(),model:true});
 const evidence=[];
 for(const name of ['新城试营','续约']){
  const result=await fresh()({op:'decision',name});
  evidence.push(result);
  assert.equal(result.items.some(i=>i.advice===quote),learn);
 }
 const ms=performance.now()-start;
 assert.deepEqual(await run({action:'list'}),before);
 assert.equal(p.url(),'about:blank');
 assert.deepEqual(acts,[]);assert.deepEqual(messages,[]);
 console.log(JSON.stringify({learn,acts,ms,wire:Buffer.byteLength(JSON.stringify(evidence)),personalHits:evidence.map(x=>x.items.length)}));
 // Audit after both first results. Never require opening this view to obtain help.
 if(learn){
  await open({target:{kind:'knowledge',id:receipt.id}},'audit');await seen('纠正');
  await seen(quote);await shot('agreement');
  assert.equal(await button('整理成正式稿').count(),0);
 }
 assert.deepEqual(errors,[]);
});

for(const annual of [true,false])test('深化复核 · 部分字段本人纠正无需补齐其他内容 '+(annual?'年度约定':'Case 经验'),async t=>{
 const {base,agent,p,f,run,open,seen,button,click,fill,shot,errors,messages}=await panel(t);
 let x,original;
 if(annual){
  const agreement={quote:'今年新城试营看覆盖，续约看净收入',year:new Date().getFullYear(),operation:key()};
  x=await personalSession(base,{conversation:key(),turn:key(),model:true,resolveDelegation:b=>({...b,agreement})})({op:'learn'});
 }else{
  const id=(await run({action:'case',key:key(),name:'推广试验'})).id;
  await run({action:'decision',id,key:key(),rev:(await run({action:'caseView',id})).item.revision,text:'同步推广',detail:'原计划'});
  const [r]=(await run({action:'caseView',id})).records;
  original=r;
  await agent('learn','discover',{name:'推广'});await agent('learn','inspect',{id:r.id});
  x=await agent('learn','learn',{id:r.id,name:'推广进度',observation:'同步推广',unknown:'渠道待核'});
  await run({action:'decision',id,key:key(),rev:(await run({action:'caseView',id})).item.revision,text:'改为先试点',detail:'新安排'});
 }
 await p.setViewportSize({width:390,height:695});
 await open({target:{kind:'knowledge',id:x.id}},'review');
 await seen('纠正');
 assert.equal(await button('整理成正式稿').count(),0);
 if(original){
  await click(original.code+' V1');await seen(original.content);await seen(original.detail);
  assert.match(await f.locator('#sourceRecord').innerText(),new RegExp(original.code+' V1'));
  await shot('case-original');await open({target:{kind:'knowledge',id:x.id}},'audit');await seen('纠正');
 }
 const field=annual?'advice':'observation',value=annual?'今年续约仅看净收入':'同步推广是当时的暂定计划';
 await click('纠正');await fill(field,value);await click('保存纠正');
 await seen(value);await shot('corrected-'+field);
 const v=await run({action:'kView',id:x.id,version:2});
 assert.equal(v[field],value);
 assert.equal(v.unknown,annual?'':'渠道待核');
 assert.equal(v.counter,'');
 assert.doesNotMatch(await f.locator('body').innerText(),/反例|本人原话 ·/);
 assert.deepEqual(errors,[]);assert.deepEqual(messages,[]);
});

test('深化复核 · 原反馈失效后只标历史状态，不冒认当前依据',async t=>{
 const {base,agent,run,open,seen,click,f,shot}=await panel(t);
 const id=(await run({action:'case',key:key(),name:'核对推广'})).id;
 const feedback=async text=>run({action:'feedback',key:key(),id,text,detail:'门店渠道',rev:(await run({action:'caseView',id})).item.revision});
 await feedback('甲店已到账');
 const [r]=(await run({action:'caseView',id})).records;
 await agent('learn','discover',{name:'推广'});await agent('learn','inspect',{id:r.id});
 const x=await agent('learn','learn',{id:r.id,name:'付款情况',observation:'甲店已到账'});
 await feedback('甲店尚未到账');
 await open({target:{kind:'knowledge',id:x.id}},'review');await seen('纠正');
 const {openCoreStore}=await import('../../src/server/core-storage.ts');
 const {userInfo}=await import('node:os');
 const store=openCoreStore(join(base,'space'));
 try{
  const core=store.forActor({kind:'local',id:'local:'+userInfo().uid,name:userInfo().username});
  const workspaceId=store.workspace.id;
  core.caseRecords.write({workspaceId,operationId:key(),caseId:id,expectedRevision:core.get('case',workspaceId,id).revision,
   action:'inactivate',recordId:r.id,expectedVersion:1,reason:'核错门店'});
 }finally{store.close()}
 await click(r.code+' V1');await seen('甲店尚未到账');
 assert.equal(await f.locator('#sourceRecord').count(),0);
 await seen('原记录版本不可用，以下为当前记录。');
 assert.match(await f.locator('h3').filter({hasText:'已失效'}).evaluate(e=>e.nextElementSibling.textContent),/甲店已到账/);
 await shot('source-inactive');
});
