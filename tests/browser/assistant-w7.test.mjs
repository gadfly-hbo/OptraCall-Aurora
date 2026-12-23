import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

async function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-w7-')),app=await mailHost(dir);
 const b=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await b.close();await app.close();rmSync(dir,{recursive:true,force:true});});
 const p=await b.newPage({viewport:{width:1440,height:940}});
 p.setDefaultTimeout(5000);
 const {origin}=app;
 const {workspace,actor}=await (await p.request.get(origin+'/api/management')).json();
 const post=async(action,conversation,data={})=>{
  const r=await p.request.post(origin+'/api/assistant/'+action,{headers:{Origin:origin,'X-Aurora-Request':'1'},
   data:{actorId:actor.id,workspaceId:workspace.id,conversation,...data}});
  assert.equal(r.status(),200);return r.json();
 };
 async function seed(input){
  const c=randomUUID(),target={kind:'workspace',object:workspace.id,version:1};
  const {thread}=await post('create',c,{target});
  await post('edit',c,{revision:thread.revision,input,scope:thread.scope});return c;
 }
 const calls=[];
 p.on('request',r=>{if(/assistant\/(send|create|edit|apply|prepare)$/.test(r.url()))calls.push(r.url());});
 return {p,origin,post,seed,calls,workspace,actor,click:name=>p.getByRole('button',{name,exact:true}).click()};
}
test('W7 local search preserves unrelated old inputs and clears only the selected item without replay',async t=>{
 const {p,origin,seed,post,click,calls}=await fixture(t);
 const a=await seed('报价旧输入'),b=await seed('保留另一条'.padEnd(46,'。')+'只查后半段');
 await p.goto(origin+'/mail');await p.getByText('收件箱',{exact:true}).first().waitFor();
 await p.locator('.global-search:enabled').waitFor();
 await p.keyboard.press('Control+k');await click('旧助手记录');
 await p.getByLabel('搜索旧记录').fill('报价');
 await p.getByText('输入稿 · 报价旧输入',{exact:true}).click();
 await p.getByText('报价旧输入',{exact:true}).waitFor();
 assert.equal(await p.locator('textarea').count(),0);
 await click('清理本项历史');await click('取消清理');
 assert.equal((await post('view',a)).thread.input,'报价旧输入');
 await click('清理本项历史');await click('确认清理');
 await p.getByText('已清理本项历史').waitFor();
 assert.deepEqual((await post('list','')).threads.map(x=>x.conversation),[b]);
 assert.equal((await post('view',b)).thread.input,'保留另一条'.padEnd(46,'。')+'只查后半段');
 await p.reload();await click('搜索工作空间');await click('旧助手记录');
 await p.getByText(/输入稿 · 保留另一条/).waitFor();
 assert.equal(await p.getByText(/报价旧输入/).count(),0);
 await p.getByLabel('搜索旧记录').fill('只查后半段');
 await p.getByText(/输入稿 · 保留另一条/).waitFor();
 assert.equal(await p.getByText(/报价旧输入/).count(),0);
 await p.keyboard.press('Tab');await p.keyboard.press('Escape');
 await p.getByLabel('搜索旧记录').waitFor({state:'detached'});
 assert.equal(await p.getByRole('button',{name:'旧助手记录'}).evaluate(b=>b===document.activeElement),true);
 await p.keyboard.press('Escape');await p.getByRole('dialog').waitFor({state:'hidden'});
 assert.deepEqual(calls,[]);
});
test('W7 retires the unbound controls and routes a former link to read-only search',async t=>{
 const {p,origin,click,calls}=await fixture(t);
 for(const path of ['/mail','/tasks','/settings']){
  await p.goto(origin+path);await p.locator('.global-search:enabled').waitFor();
  assert.equal(await p.locator('.ai-fab,.aa-panel').count(),0);
  assert.equal(await p.getByRole('button',{name:/^(AI 助手|打开管理助手|查看统一管理助手)$/}).count(),0);
 }
 assert.equal(await p.getByLabel('助手显示名称').count(),0);
 assert.deepEqual(await p.getByRole('navigation',{name:'设置分区'}).getByRole('button').allTextContents(),['AI 辅助','外部协作','知识云连接','本地数据']);
 await click('本地数据');await p.getByText(/未提交的窗口输入/).first().waitFor();
 await p.goto(origin+'/assistant?task=untrusted');await p.getByLabel('搜索旧记录').waitFor();
 assert.equal(await p.locator('.aa-panel').count(),0);assert.deepEqual(calls,[]);
});

test('W7 offline case, manual V2, local original, acceptance and reusable method without a model',async t=>{
 const {p,origin,workspace,calls}=await fixture(t);
 const create=async(path,data)=>{
  const r=await p.request.post(origin+path,{headers:{Origin:origin,'X-Aurora-Request':'1'},
   data:{workspaceId:workspace.id,operationId:randomUUID(),...data}});
  assert(r.ok(),await r.text());return (await r.json()).item;
 };
 const click=name=>p.getByRole('button',{name,exact:true}).first().click();
 const field=name=>p.getByLabel(name,{exact:true}).first();
 const group=await create('/api/cases',{name:'南京河西新店选址'});
 const task=await create('/api/tasks',{caseId:group.id,name:'投资回报测算'});
 await p.goto(origin+'/tasks/'+task.id);await click('编辑正文');
 const editor=p.locator('[name=briefBody]');
 await p.getByRole('button',{name:'✦ 智能起草'}).click({trial:true});
 assert.equal(await p.getByText(/尚未配置模型/).count(),0);
 await click('✦ 智能起草');await p.getByText(/尚未配置模型/).first().waitFor();
 assert.deepEqual(calls,[]);
 assert.equal(await editor.inputValue(),'');
 const body='按基准与低客流分别测算，核对回收期。';
 await editor.fill(body);await click('保存新版本');await p.getByText('v2',{exact:true}).first().waitFor();
 const base=origin+'/api/tasks/'+task.id;
 const brief=(await (await p.request.get(base+'/brief')).json()).current;
 assert.equal(brief.version,2);assert.equal(brief.body,body);
 await p.goto(origin+'/tasks/'+task.id+'?tab=delivery');
 await click('＋ 导入已有成果');await field('核对依据').selectOption('local:2');
 await field('交付名称').fill('门店投资测算报告');await field('成果正文').fill('基准回收期 24 个月，低客流 30 个月。');
 await click('导入并校验本地材料');await p.getByRole('dialog').waitFor({state:'hidden'});
 await click('查看这些成果');await click('验收此份交付');
 await field('本地 Task 处理').selectOption('yes');await click('确认验收结论');
 await p.getByRole('dialog').waitFor({state:'hidden'});
 await p.getByRole('button',{name:'更正验收记录'}).first().waitFor();
 assert.equal((await (await p.request.get(base+'/deliveries')).json()).item.status,'done');
 await click('提炼知识');await p.locator('[name=knowledgeBody]').fill('对两种客流情形分别估算回收期。');
 await field('方法适用范围').fill('门店选址评估');await click('接收已确认知识');
 await p.getByText('本地知识 v1 已保存',{exact:false}).first().waitFor();
 const asset=new URL(p.url()).searchParams.get('asset');assert(asset);
 const saved=await (await p.request.get(origin+'/api/knowledge/'+asset+'/versions/1')).json();
 assert.equal(saved.version.snapshot.body,'对两种客流情形分别估算回收期。');
 const other=await create('/api/cases',{name:'杭州城西新店选址'});
 const peer=await create('/api/tasks',{caseId:other.id,name:task.name});
 await p.goto(origin+'/tasks/'+peer.id);await click('编辑正文');
 await editor.fill('沿用两种客流情形，改用杭州报价。');
 await p.locator('.brief-editor-reference > summary').click();
 await p.locator('.material-candidate').filter({hasText:'投资回报测算'}).getByRole('button',{name:'选入编辑稿'}).click();
 await click('加入编辑稿');await p.locator('.material-selected').first().waitFor();
 await click('保存新版本');await p.locator('.brief-document').getByText('v2',{exact:true}).first().waitFor();
 const reuse=(await (await p.request.get(origin+'/api/tasks/'+peer.id+'/brief')).json()).current;
 assert.equal(reuse.version,2);assert.equal(reuse.materials[0].reference.id,asset);
 assert.equal(reuse.materials[0].reference.version,1);
 assert.deepEqual((await (await p.request.get(base+'/brief')).json()).current,brief);
 assert(!calls.some(x=>x.endsWith('/send')));
});

test('W7 read-only recovery separates personal temporary material and local unsaved text without adopting old permissions',async t=>{
 const {p,origin,post,seed,calls,workspace,actor}=await fixture(t);
 const c=await seed(''),{thread}=await post('view',c);
 const temporary='只存在于已存临时资料的南京报价';
 await post('edit',c,{revision:thread.revision,input:'',scope:{...thread.scope,temporary}});
 await p.goto(origin+'/mail');
 const windowText='本窗单独保留的杭州要求';
 await p.evaluate(([k,text])=>sessionStorage.setItem(k,JSON.stringify({temporary:text,include:[],exclude:[]})),
  ['aurora.assistant.'+workspace.id+'.'+actor.id+'.scope.'+c,windowText]);
 await p.goto(origin+'/assistant');
 const search=p.getByLabel('搜索旧记录');
 for(const q of ['南京报价','杭州要求']){
  await search.fill(q);
  await p.locator('.wh-old-row').click();
  await p.getByText(temporary,{exact:true}).waitFor();
  await p.getByText(windowText,{exact:true}).waitFor();
  assert.equal(await p.getByRole('button',{name:'复制输入'}).count(),2);
  await p.getByRole('button',{name:'返回记录'}).click();
 }
 assert.deepEqual(calls,[]);assert.equal((await post('view',c)).thread.scope.temporary,temporary);
});
