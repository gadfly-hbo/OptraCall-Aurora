import {chooseDispatch,transfer,preparePacket} from './dispatch-controls.mjs';
import {installLegacyV10,legacyV10} from '../fixtures/legacy-v10.ts';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import {tmpdir,userInfo} from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import {openBrowser,closeBrowser,afterFixture} from './file-browser.mjs';
import { DatabaseSync } from 'node:sqlite';
import { openWorkspaceStore } from '../../src/server/storage.ts';
import { WORKSPACE_SCHEMA, ROOT_SCHEMA, CASE_PROJECT_SCHEMA } from '../../src/server/root-schema.ts';
import { CASE_RECORD_SCHEMA } from '../../src/server/case-record-schema.ts';
import { PROJECT_RECORD_SCHEMA } from '../../src/server/project-record-schema.ts';
import { startLocalHost } from '../../src/server/local-host.ts';

async function builtHost(dataDir) {
  const child = spawn(process.execPath, ['dist/server/main.mjs'], { env: { ...process.env, AURORA_DATA_DIR: dataDir, AURORA_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = new Promise(resolve => child.once('exit', resolve));
  const origin = await new Promise((resolve, reject) => {
    let output = '', errors = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Built screenshot host readiness timeout')); }, 10_000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('Built screenshot host exited before ready: ' + errors)); });
    child.stderr.on('data', chunk => { errors += chunk; });
    child.stdout.on('data', chunk => { output += chunk; for (const line of output.split('\n').slice(0, -1)) {
      try { const event = JSON.parse(line); if (event.event === 'listening') { clearTimeout(timer); resolve(event.origin); } } catch { /* wait for complete listening event */ }
    } });
  });
  return { origin, async close() { child.kill('SIGTERM'); let timer; try { await Promise.race([exited, new Promise((_, reject) => { timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Built host stop timeout')); }, 5000); })]); } finally { clearTimeout(timer); } } };
}

async function fixture(t, options = {}, prepareData) {
  const dataDir = mkdtempSync(join(tmpdir(), 'aurora-cp-browser-'));
  if (prepareData) { try { await prepareData(dataDir); } catch (error) { rmSync(dataDir, { recursive: true, force: true }); throw error; } }
  const bundled = process.env.AURORA_BROWSER_BUNDLED === '1';
  let browser,host;
  const errors = [];
  afterFixture(t,
   ()=>closeBrowser(browser), ()=>host?.close(),
   ()=>rmSync(dataDir,{recursive:true,force:true}), ()=>assert.deepEqual(errors,[], 'the real product must have no uncaught browser errors'));
  host = await (bundled ? builtHost(dataDir) : startLocalHost({ dataDir, port: 0 }));
  const executablePath = process.env.AURORA_BROWSER_EXECUTABLE ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = await openBrowser({ ...(executablePath ? { executablePath } : {}), headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Shanghai', colorScheme: 'dark', ...options });
  const page = await context.newPage(); page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  async function shot(name, {fullPage=true}={}) {
    const directory = process.env.AURORA_SCREENSHOT_DIR;
    if (directory) {
      await page.waitForFunction(() => { const sidebar = document.querySelector('.sidebar'); if (!sidebar) return true; const bounds = sidebar.getBoundingClientRect(); return window.innerWidth > 760 || sidebar.classList.contains('is-open') ? Math.abs(bounds.left) < .1 : bounds.right <= .1; });
      await page.waitForFunction(() => document.querySelectorAll('.notice-toast').length === 0);
      mkdirSync(directory, { recursive: true }); await page.screenshot({ path: join(directory, `${name}.png`), fullPage });
      const health = await (await page.request.get(host.origin + '/api/health')).json();
      const build = JSON.parse(readFileSync('dist/build.json', 'utf8'));
      for (const file of ['app.js', 'app.css']) {
        const response = await page.request.get(host.origin + '/assets/' + file);
        assert.equal(createHash('sha256').update(await response.body()).digest('hex'), build.client[file]);
      }
      writeFileSync(join(directory, `${name}.json`), JSON.stringify({ capturedAt: new Date().toISOString(), timezone: 'Asia/Shanghai', url: page.url(), viewport: page.viewportSize(), fullPage,
        browser: browser.version(), host: bundled ? 'production bundle' : 'TypeScript source host', health, build,
        theme: await page.locator('html').getAttribute('data-theme'), data: prepareData?'Synthetic historical fixture loaded before Host start; inspected through real product UI, no injected styles.':'Synthetic only; created through real UI/HTTP and persisted by SQLite; no injected styles or fixture DB seeds.',
        sha256: createHash('sha256').update(readFileSync(join(directory, `${name}.png`))).digest('hex') }, null, 2) + '\n');
    }
  }
  async function createCase(name = '提升新客 30 日复购') {
    await page.goto(host.origin + '/cases');
    await page.getByRole('button', { name: '新建 Case', exact: true }).first().click();
    await page.locator('input[name=name]').fill(name);
    await page.locator('dialog summary').click();
    await page.locator('textarea[name=background]').fill('首购客户增长稳定，但第二次购买不足。持续查明原因、调整触达体验，并观察真实复购结果。');
    await page.locator('textarea[name=expectedOutcome]').fill('找到可验证的留存改进方向，并使新客 30 日复购率达到 22%。');
    await page.locator('input[name=owner]').fill('林悦');
    await page.locator('select[name=priority]').selectOption('high');
    await page.getByRole('button', { name: '创建 Case', exact: true }).click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
    await page.getByRole('heading', { name, exact: true }).waitFor();
    return page.url().split('/').at(-1);
  }
  return { dataDir, host, browser, context, page, createCase, shot };
}

test('browser I03T: explicit Case Task creation, real reload and property/lifecycle changes use one saved root',async t=>{
 const {page,host,createCase}=await fixture(t);const caseId=await createCase('Task创建的主Case');
 const entry=page.getByRole('combobox',{name:'工作视图',exact:true});assert.equal(await entry.isDisabled(),false,'the real Task navigation must be connected');await entry.selectOption('tasks');
 await page.getByRole('heading',{name:'任务中心',exact:true}).waitFor();await page.getByRole('button',{name:'新建任务',exact:true}).first().click();
 assert.equal(await page.locator('dialog [name=caseId]').inputValue(),'','center must not choose the first Case');
 await page.locator('dialog [name=caseId]').selectOption(caseId);await page.locator('dialog [name=name]').fill('要真正保存的Task');
 await page.locator('dialog details summary').click();await page.locator('dialog [name=owner]').fill('');await page.getByRole('button',{name:'创建任务',exact:true}).click();
 await page.waitForURL(/\/tasks\/[0-9a-f-]{36}$/);const id=page.url().split('/').at(-1);await page.getByRole('heading',{name:'要真正保存的Task',exact:true}).waitFor();await page.reload();await page.getByRole('heading',{name:'要真正保存的Task',exact:true}).waitFor();
 const saved=await(await page.request.get(host.origin+`/api/tasks/${id}`)).json();assert.equal(saved.item.owner,null);assert.equal(saved.item.status,'draft');assert.equal(saved.item.caseId,caseId);assert.equal(saved.item.projectId,null);
 await page.getByRole('button',{name:'编辑基本信息',exact:true}).click();await page.locator('dialog [name=name]').fill('已真实修订的Task');await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.getByRole('heading',{name:'已真实修订的Task',exact:true}).waitFor();
 await page.getByRole('button',{name:'终止未交接任务',exact:true}).click();await page.locator('dialog [name=reason]').fill('本地计划暂停');await page.getByRole('button',{name:'确认终止任务',exact:true}).click();
 await page.getByRole('button',{name:'恢复准备',exact:true}).click();await page.locator('dialog [name=reason]').fill('核对后恢复准备');await page.getByRole('button',{name:'恢复到待完善',exact:true}).click();
 const after=await(await page.request.get(host.origin+`/api/tasks/${id}`)).json();assert.equal(after.item.id,id);assert.equal(after.item.status,'draft');assert.equal(after.item.revision,4);assert.equal(after.externalConnection,'not_connected');
});

async function seedI03(f){
 const {page,host}=f,caseId=await f.createCase('Task查询与归属');const d=await(await page.request.get(host.origin+'/api/management')).json(),w=d.workspace.id;
 const post=async(path,input)=>{const r=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:w,operationId:randomUUID(),...input}});assert(r.ok(),await r.text());return r.json();};
 const project=(await(await page.request.get(host.origin+`/api/cases/${caseId}`)).json()).item;
 const task=(await post('/api/tasks',{caseId,name:'甲验证任务',priority:'high',dueDate:'2026-12-18'})).item;
 return {...f,w,caseId,project,task,post};
}
test('browser XF05 (I03T): center metrics, same-query list/kanban and Case filters exclude active Project organization',async t=>{
 const {page,host,w,caseId,task,post}=await seedI03(await fixture(t));await post('/api/tasks',{caseId,name:'乙验证任务',owner:null});await post('/api/tasks',{name:'独立任务'});await page.goto(host.origin+'/tasks');await page.locator('.task-table tbody tr').first().waitFor();assert.match(await page.locator('.task-metric').first().innerText(),/3.*项任务/s);
 await page.getByRole('button',{name:'来源与人员',exact:true}).click();await page.getByLabel('按 Case 筛选',{exact:true}).selectOption(caseId);assert.equal(await page.locator('.task-table tbody tr').count(),2);assert.equal(await page.getByLabel('按项目筛选',{exact:true}).count(),0);
 await page.getByRole('button',{name:'任务看板',exact:true}).click();await page.locator('.task-kanban-card').first().waitFor();assert.equal(await page.locator('.task-kanban-card').count(),2);await page.getByRole('button',{name:'任务列表',exact:true}).click();await page.getByRole('button',{name:'新建任务',exact:true}).first().click();assert.equal(await page.locator('dialog [name=projectId]').count(),0);await page.getByRole('button',{name:'取消',exact:true}).click();assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}`)).json()).item.revision,1);
});

test('browser XF04/05 (I03T): Case agreement prefill is removable and saves an exact source without Project organization',async t=>{
 const {page,host,w,caseId,post}=await seedI03(await fixture(t));const c=(await(await page.request.get(host.origin+`/api/cases/${caseId}`)).json()).item;const a=(await post(`/api/cases/${caseId}/planning`,{expectedRevision:c.revision,expectedRound:1,action:'save_agreement',expectedVersion:0,content:'准确原约定正文'})).record;
 await page.goto(host.origin+`/cases/${caseId}`);await page.locator('.strategy-group').getByRole('button',{name:'新建任务',exact:true}).waitFor();/* Header creation is distinct from the asynchronously mounted no-S group creation. */await page.locator('.detail-heading').getByRole('button',{name:'新建任务',exact:true}).click();await page.locator('dialog [name=name]').fill('采用准确Case约定');await page.locator('dialog details summary').click();await page.locator('.brief-picker').getByText('Case共同约定',{exact:true}).waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('.brief-choice')].some(row=>row.textContent.includes('Case共同约定')&&row.querySelector('input')?.checked));await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/\/tasks\/[0-9a-f-]{36}$/);const id=new URL(page.url()).pathname.split('/').at(-1);let detail=(await(await page.request.get(host.origin+`/api/tasks/${id}`)).json());assert.equal(detail.item.projectId,null);assert.equal(detail.references[0].ref.kind,'case_agreement');assert.equal(detail.references[0].ref.recordId,a.id);
 const current=(await(await page.request.get(host.origin+`/api/cases/${caseId}`)).json()).item;await post(`/api/cases/${caseId}/planning`,{expectedRevision:current.revision,expectedRound:1,action:'save_agreement',expectedVersion:1,content:'新的第二版约定'});await page.reload();await page.getByText('有新版，原准确选择不自动升级。',{exact:true}).waitFor();await page.locator('.brief-reference-list').getByRole('button',{name:'查看准确版',exact:true}).click();await page.getByText('准确原约定正文',{exact:true}).last().waitFor();assert.equal(await page.locator('dialog').getByText('新的第二版约定',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'整理项目归属',exact:true}).count(),0);
});

test('browser I03T: two UNKNOWN requests survive navigation and resolving either preserves a newer ordinary draft',async t=>{
 const {page,context,host,caseId}=await seedI03(await fixture(t));
 const other=await context.newPage();t.after(()=>other.close());let writes=0;
 for(const [p,name] of [[page,'A 已提交原稿'],[other,'B 已提交原稿']]){
  await p.goto(host.origin+'/tasks');await p.getByRole('button',{name:'新建任务',exact:true}).first().click();await p.locator('dialog [name=caseId]').selectOption(caseId);await p.locator('dialog [name=name]').fill(name);
  await p.route('**/api/tasks',async route=>{if(route.request().method()!=='POST')return route.continue();writes++;await route.fetch();await route.abort('failed');});
  await p.getByRole('button',{name:'创建任务',exact:true}).click();await p.getByRole('button',{name:'核对原保存结果',exact:true}).waitFor();await p.keyboard.press('Escape');await p.unroute('**/api/tasks');
 }
 await other.getByRole('button',{name:'新建任务',exact:true}).first().click();await other.locator('dialog [name=name]').fill('C 较新未提交草稿');await other.keyboard.press('Escape');
 await page.goto(host.origin+'/cases');await page.getByRole('button',{name:'核对任务原结果 · A 已提交原稿',exact:true}).click();
 assert.equal(await page.locator('dialog [name=name]').inputValue(),'A 已提交原稿');await page.getByRole('button',{name:'核对原保存结果',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'核对任务原结果 · B 已提交原稿',exact:true}).click();await page.getByRole('button',{name:'核对原保存结果',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});assert.equal(writes,2);
 await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:'新建任务',exact:true}).first().click();assert.equal(await page.locator('dialog [name=name]').inputValue(),'C 较新未提交草稿');
 const tasks=(await(await page.request.get(host.origin+'/api/tasks')).json()).tasks;assert.equal(tasks.filter(t=>/^[AB] 已提交原稿$/.test(t.item.name)).length,2);assert.equal(tasks.filter(t=>t.item.name==='C 较新未提交草稿').length,0);
});

test('browser I03T: storage failure blocks POST and CAS rebase keeps only explicit local edits',async t=>{
 const {page,host,task,post}=await seedI03(await fixture(t));await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑基本信息',exact:true}).click();await page.locator('dialog [name=name]').fill('我的属性修订');
 await page.evaluate(()=>{const original=Storage.prototype.setItem;window.restoreTaskStorage=()=>{Storage.prototype.setItem=original;};Storage.prototype.setItem=function(k,v){if(k.startsWith('aurora.task.'))throw Error('synthetic unavailable');return original.call(this,k,v);};});
 let posts=0;await page.route(`**/api/tasks/${task.id}/update`,route=>{posts++;return route.continue();});await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.getByText(/当前设备无法保全草稿或待核请求/).waitFor();assert.equal(posts,0);
 await page.evaluate(()=>window.restoreTaskStorage());const newer=(await post(`/api/tasks/${task.id}/update`,{expectedRevision:task.revision,summary:'另一窗口已保存的摘要',owner:{kind:'person',name:'另一负责人'}})).item;
 await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.locator('.task-conflict-copy').getByText('另一窗口已保存的摘要',{exact:true}).waitFor();assert.equal(await page.locator('dialog [name=name]').inputValue(),'我的属性修订');
 await page.getByRole('button',{name:'以当前基准继续编辑',exact:true}).click();assert.equal(await page.locator('dialog [name=summary]').inputValue(),'另一窗口已保存的摘要');await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});
 const saved=(await(await page.request.get(host.origin+`/api/tasks/${task.id}`)).json()).item;assert.equal(saved.name,'我的属性修订');assert.equal(saved.summary,newer.summary);assert.deepEqual(saved.owner,newer.owner);assert.equal(saved.revision,3);
});

test('browser I03T: committed receipt renders immediately during held reads and an old receipt cannot replace newer content',async t=>{
 const {page,host,task,post}=await seedI03(await fixture(t));await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑基本信息',exact:true}).click();await page.locator('dialog [name=name]').fill('已保存且回读延迟');
 let holding=false,release;const gate=new Promise(resolve=>{release=resolve;});t.after(()=>release());const handler=async route=>{if(holding)await gate;try{await route.continue();}catch(e){if(!/already handled|Target.*closed/iu.test(e.message))throw e;}};
 await page.route('**/api/tasks',handler);await page.route(`**/api/tasks/${task.id}`,handler);await page.route(`**/api/tasks/${task.id}/update`,async route=>{const response=await route.fetch();holding=true;await route.fulfill({response});});
 await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.getByRole('heading',{name:'已保存且回读延迟',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'编辑基本信息',exact:true}).isDisabled(),true);
 release();await page.unrouteAll({behavior:'wait'});await page.waitForFunction(()=>!document.querySelector('.task-heading .btn')?.disabled);await page.reload();await page.getByRole('button',{name:'编辑基本信息',exact:true}).click();await page.locator('dialog [name=name]').fill('旧操作回执名称');
 await page.route(`**/api/tasks/${task.id}/update`,async route=>{await route.fetch();await route.abort('failed');},{times:1});await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.getByRole('button',{name:'核对原保存结果',exact:true}).waitFor();await page.keyboard.press('Escape');
 await post(`/api/tasks/${task.id}/update`,{expectedRevision:3,name:'更高修订的当前名称'});await page.reload();await page.getByRole('heading',{name:'更高修订的当前名称',exact:true}).waitFor();await page.getByRole('button',{name:'核对任务原结果 · 旧操作回执名称',exact:true}).click();await page.getByRole('button',{name:'核对原保存结果',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.getByRole('heading',{name:'更高修订的当前名称',exact:true}).waitFor();
});

test('browser I03T: accurate decision prepares only a draft, changed sources preserve text and explicit owner clearing',async t=>{
 const {page,host,caseId,project,post}=await seedI03(await fixture(t));let parent=(await(await page.request.get(host.origin+`/api/cases/${caseId}`)).json()).item;
 const decisionText='准'.repeat(194)+'🧭';const decision=(await post(`/api/cases/${caseId}/records`,{expectedRevision:parent.revision,action:'create',kind:'decision',content:decisionText,detail:'',person:'合成决策人',factAt:'2026-12-06T02:00:00.000Z'})).records[0];
 await page.goto(host.origin+`/cases/${caseId}`);await page.getByRole('button',{name:'决策与反馈',exact:true}).click();await page.getByRole('button',{name:'准备任务草稿',exact:true}).click();assert.equal(await page.locator('dialog [name=caseId]').inputValue(),caseId);assert.equal((await page.locator('dialog [name=name]').inputValue()).isWellFormed(),true,'prepared title cannot split a Unicode character');
 await page.locator('dialog [name=name]').fill('我输入的任务标题');await page.locator('dialog summary').click();await page.locator('dialog [name=owner]').fill('');await page.locator('dialog [name=summary]').fill('保留工作要求，不自动复制 Case 背景');await page.keyboard.press('Escape');
 parent=(await(await page.request.get(host.origin+`/api/cases/${caseId}`)).json()).item;await post(`/api/cases/${caseId}/records`,{expectedRevision:parent.revision,action:'correct',recordId:decision.id,expectedVersion:1,reason:'新的准确版本',content:'第二版决定',detail:'',person:'合成决策人',factAt:'2026-12-06T02:00:00.000Z'});
 await page.reload();await page.getByRole('button',{name:'准备任务草稿',exact:true}).click();await page.locator('dialog').getByText('来源决定有新版，原准确选择保留，不自动采用新版。',{exact:true}).waitFor();assert.equal(await page.locator('dialog [name=name]').inputValue(),'我输入的任务标题');await page.locator('dialog summary').click();assert.equal(await page.locator('dialog [name=summary]').inputValue(),'保留工作要求，不自动复制 Case 背景');assert.equal(await page.locator('dialog [name=owner]').inputValue(),'');
 assert.equal(await page.locator('dialog [name=projectId]').count(),0);assert.equal(await page.locator('dialog [name=owner]').inputValue(),'');await page.getByRole('button',{name:'查看准确版',exact:true}).click();await page.locator('.brief-markdown').getByText(decisionText,{exact:true}).waitFor();await page.getByRole('button',{name:'关闭并继续原工作',exact:true}).click();assert.equal(await page.locator('dialog [name=name]').inputValue(),'我输入的任务标题');
 const before=(await(await page.request.get(host.origin+'/api/tasks')).json()).tasks;assert.equal(before.length,1);await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.getByRole('heading',{name:'我输入的任务标题',exact:true}).waitFor();const saved=(await(await page.request.get(host.origin+new URL(page.url()).pathname.replace('/tasks/','/api/tasks/'))).json());assert.equal(saved.item.owner,null);assert.equal(saved.references[0].ref.version,1);
});

test('browser I03T: lightweight Case creation returns to intact Task draft; closed parent requires explicit correction',async t=>{
 const {page,host,task,caseId,post}=await seedI03(await fixture(t));await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:'新建任务',exact:true}).click();await page.locator('dialog [name=name]').fill('先记录的工作');await page.getByRole('button',{name:'没有合适的 Case？轻建一个 Case',exact:true}).click();await page.locator('dialog [name=name]').fill('轻建的明确Case');await page.getByRole('button',{name:'创建 Case',exact:true}).click();await page.locator('dialog').getByRole('heading',{name:'新建任务',exact:true}).waitFor();assert.equal(await page.locator('dialog [name=name]').inputValue(),'先记录的工作');assert.equal(await page.locator('dialog [name=caseId] option:checked').innerText(),'轻建的明确Case');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.getByRole('heading',{name:'先记录的工作',exact:true}).waitFor();
 await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑基本信息',exact:true}).click();await page.locator('dialog [name=name]').fill('关闭后保留的纠错稿');const parent=(await(await page.request.get(host.origin+`/api/cases/${caseId}`)).json()).item;await post(`/api/cases/${caseId}/close`,{expectedRevision:parent.revision,outcome:'terminated',reason:'其他窗口结束父Case'});
 await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.getByRole('button',{name:'保存留痕更正',exact:true}).waitFor();assert.equal(await page.locator('dialog [name=name]').inputValue(),'关闭后保留的纠错稿');await page.locator('dialog [name=reason]').fill('更正名称，保留既有工作事实');await page.getByRole('button',{name:'保存留痕更正',exact:true}).click();await page.getByRole('heading',{name:'关闭后保留的纠错稿',exact:true}).waitFor();const saved=(await(await page.request.get(host.origin+`/api/tasks/${task.id}`)).json()).item;assert.equal(saved.status,'draft');assert.equal(saved.caseId,caseId);
});

test('browser I03T: narrow dark long text, keyboard, failed snapshots and full paged process preserve real Task content',async t=>{
 const {page,host,task,post,shot}=await seedI03(await fixture(t));let latest=task;for(let i=0;i<52;i++)latest=(await post(`/api/tasks/${task.id}/update`,{expectedRevision:latest.revision,name:i===51?'完整长任务名称与安全原文'.repeat(10):'过程记录 '+i,summary:i===51?'<img src=x onerror="window.taskUnsafe=true">\n'+'按原要求逐步核实。'.repeat(150):'过程摘要 '+i})).item;
 await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'任务过程',exact:true}).click();await page.locator('.task-process-list li').nth(49).waitFor();assert.equal(await page.locator('.task-process-list li').count(),50);await page.getByRole('button',{name:'继续加载',exact:true}).click();await page.locator('.task-process-list li').nth(52).waitFor();assert.equal(await page.locator('.task-process-list li').count(),54);await page.keyboard.press('Escape');assert.equal(await page.getByRole('button',{name:'任务过程',exact:true}).evaluate(e=>e===document.activeElement),true);
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('.sidebar').getBoundingClientRect().right<=.1);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.evaluate(()=>window.taskUnsafe),undefined);await shot('i03t-long-detail-390-dark');
 await page.getByRole('button',{name:'编辑基本信息',exact:true}).click();assert.equal(await page.locator('dialog [name=name]').inputValue(),latest.name);await shot('i03t-edit-390-dark');await page.keyboard.press('Escape');await page.locator('.task-preview').scrollIntoViewIfNeeded();assert.equal(await page.locator('.topbar').evaluate(e=>Math.abs(e.getBoundingClientRect().top)<.1),true,'shared navigation remains reachable while scrolling real Task content');await page.goto(host.origin+'/tasks');await page.locator('.task-table tbody tr').waitFor();await page.route('**/api/tasks',route=>route.abort('failed'));const directory=(await(await page.request.get(host.origin+'/api/management')).json());await page.reload();await page.locator('.workspace-switcher strong').getByText(directory.workspace.name,{exact:true}).waitFor();await page.getByRole('heading',{name:'本地任务暂不可读',exact:true}).waitFor();assert.match(await page.locator('.task-metric').first().innerText(),/—.*暂不可得/s);await page.unroute('**/api/tasks');await page.getByRole('button',{name:'重试本地读取',exact:true}).click();await page.locator('.task-table tbody tr').waitFor();
});

test('browser I03T: a real v5 Task stays external-history unknown after upgrade across every detail pane',async t=>{
 let oldTask;
 const {page,host}=await fixture(t,{},async dataDir=>{
  const seedDir=mkdtempSync(join(tmpdir(),'aurora-v5-task-seed-'));const store=openWorkspaceStore(seedDir),w=store.workspace.id;
  try{const c=store.forActor({kind:'local',id:'synthetic-old-author',name:'旧Task合成记录人'}),a=c.createCase({workspaceId:w,operationId:randomUUID(),name:'真实v5数据事项'});oldTask=c.createTask({workspaceId:w,operationId:randomUUID(),caseId:a.id,name:'交接来源未证的旧Task'});
   const source=new DatabaseSync(join(seedDir,'aurora.sqlite')),old=new DatabaseSync(join(dataDir,'aurora.sqlite'));
   try{old.exec(WORKSPACE_SCHEMA+';'+ROOT_SCHEMA+CASE_PROJECT_SCHEMA+CASE_RECORD_SCHEMA+PROJECT_RECORD_SCHEMA);for(const {name} of old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all())for(const row of source.prepare(`SELECT * FROM ${name}`).all()){const columns=Object.keys(row);old.prepare(`INSERT INTO ${name} (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')})`).run(...Object.values(row));}old.exec('PRAGMA application_id=1096110657;PRAGMA user_version=5');}finally{source.close();old.close();}
  }finally{store.close();rmSync(seedDir,{recursive:true,force:true});}
 });
 await page.goto(host.origin+`/tasks/${oldTask.id}`);await page.getByRole('heading',{name:oldTask.name,exact:true}).waitFor();await page.getByText('外部交接待核对',{exact:true}).waitFor();assert.equal(await page.getByText('尚无外发；本地保存、实际发送与对方采用分别记录。',{exact:true}).count(),0,'unknown provenance cannot be described as no dispatch');
 assert.equal(await page.getByRole('button',{name:'终止未交接任务',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'整理项目归属',exact:true}).count(),0);const detail=await(await page.request.get(host.origin+`/api/tasks/${oldTask.id}`)).json();assert.equal(detail.externalHistory,'unknown');assert.equal(detail.item.id,oldTask.id);for(const pane of ['外发与进展','交付与验收','任务说明书']){await page.getByRole('button',{name:pane,exact:true}).click();assert.equal(await page.getByText('尚无外发；本地保存、实际发送与对方采用分别记录。',{exact:true}).count(),0);}
});

test('browser I03T: unapplied recovered edit rebases without demanding a closed-parent correction reason',async t=>{
 const {page,host,task,post}=await seedI03(await fixture(t));await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑基本信息',exact:true}).click();await page.locator('dialog [name=name]').fill('保留的未生效属性稿');await page.route(`**/api/tasks/${task.id}/update`,route=>route.abort('failed'),{times:1});await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.getByRole('button',{name:'核对原保存结果',exact:true}).waitFor();await page.keyboard.press('Escape');
 await post(`/api/tasks/${task.id}/update`,{expectedRevision:1,summary:'另一个已保存摘要'});await page.getByRole('button',{name:'核对任务原结果 · 保留的未生效属性稿',exact:true}).click();await page.getByRole('button',{name:'核对原保存结果',exact:true}).click();await page.getByRole('button',{name:'以当前基准继续编辑',exact:true}).click();await page.getByRole('button',{name:'保存任务信息',exact:true}).waitFor();assert.equal(await page.locator('dialog [name=reason]').getAttribute('required'),null);await page.getByRole('button',{name:'保存任务信息',exact:true}).click();await page.getByRole('heading',{name:'保留的未生效属性稿',exact:true}).waitFor();
});

test('browser I02B: real decisions/feedback summary remain exact across correction, history and reload', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const caseId = await createCase('决定与反馈的合成事项');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录决定', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('先完成小范围验证，再决定是否扩大投入');
  await page.locator('dialog [name=detail]').fill('保持其他议题决定独立。');
  await page.getByRole('button', { name: '保存决定', exact: true }).click();
  await page.locator('.case-record[data-kind=decision]').getByText('先完成小范围验证，再决定是否扩大投入', { exact: true }).waitFor();
  await page.getByRole('button', { name: '记录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('已收到本轮观察，业务效果仍待验证。');
  await page.locator('dialog [name=factAt]').fill('2026-12-04T10:30');
  await page.locator('dialog [name=detail]').fill('合成观察记录 · 固定期间');
  await shot('i02b-feedback-form-1440-light');
  await page.getByRole('button', { name: '保存并设为当前摘要', exact: true }).click();
  const summary = page.locator('.record-summary');
  await summary.getByText('采用反馈 v1', { exact: true }).waitFor();
  await shot('i02b-records-1440-light');
  await page.getByRole('button', { name: 'GSA与任务', exact: true }).click();
  await page.getByRole('heading', { name: /当前有效决定/ }).waitFor(); await shot('i02b-overview-1440-light');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.locator('.case-record[data-kind=feedback]').getByRole('button', { name: '更正', exact: true }).click();
  await page.locator('dialog [name=content]').fill('更正后的观察内容，摘要不能自动替换。');
  await page.locator('dialog [name=reason]').fill('更正登记文本');
  await page.getByRole('button', { name: '保存更正版本', exact: true }).click();
  await summary.getByText(/来源已有 v2/).waitFor();
  assert.equal(await summary.getByText('已收到本轮观察，业务效果仍待验证。', { exact: true }).count(), 1);
  await page.reload(); await summary.getByText('采用反馈 v1', { exact: true }).waitFor();
  await summary.getByRole('button', { name: '查看采用的准确反馈', exact: true }).click();
  await page.locator('dialog').getByText('已收到本轮观察，业务效果仍待验证。', { exact: true }).waitFor();
  await shot('i02b-exact-reader-v1');
  await page.keyboard.press('Escape');
  assert.equal(await summary.getByRole('button', { name: '查看采用的准确反馈', exact: true }).evaluate(el => el === document.activeElement), true);
  await page.locator('.case-record[data-kind=feedback]').getByRole('button', { name: '不再采用', exact: true }).click();
  await page.locator('dialog [name=reason]').fill('来源需要进一步核对');
  await page.getByRole('button', { name: '确认不再采用', exact: true }).click();
  await summary.getByText(/来源反馈已不再采用/).waitFor();
  await shot('i02b-summary-preserves-v1');
  await page.setViewportSize({ width: 1024, height: 900 }); await shot('i02b-records-1024-light');
  await page.setViewportSize({ width: 390, height: 844 }); await shot('i02b-records-390-light');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await page.locator('select[name=theme]').selectOption('dark');
  await page.getByRole('button', { name: '应用外观', exact: true }).click();
  await shot('i02b-records-390-dark');
  await page.setViewportSize({ width: 1024, height: 900 }); await shot('i02b-records-1024-dark');
  await page.setViewportSize({ width: 1440, height: 1000 }); await shot('i02b-records-1440-dark');
  const view = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  assert.equal(view.summary.record.version, 1); assert.equal(view.summary.currentState, 'inactive');
});

for (const recordKind of ['decision', 'feedback']) test(`browser I02B: unknown ${recordKind} save stays recoverable across closed/round states and navigation`, async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const caseId = await createCase('原操作跨轮次恢复的合成事项');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: recordKind === 'decision' ? '记录决定' : '记录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('原轮次的准确观察');
  await page.locator('dialog [name=factAt]').fill('2026-12-03T14:00');
  await page.locator('dialog [name=detail]').fill('合成丢确认回执');
  const pattern = `**/api/cases/${caseId}/records`;
  await page.route(pattern, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fetch(); await route.abort('failed');
  });
  await page.getByRole('button', { name: recordKind === 'decision' ? '保存决定' : '保存观察', exact: true }).click();
  await page.getByRole('button', { name: '核对原操作', exact: true }).waitFor();
  await shot(`i02b-unknown-${recordKind}`);
  await page.unroute(pattern); await page.keyboard.press('Escape'); await page.reload();
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('dialog [name=reason]').fill('原轮次收尾'); await page.getByRole('button', { name: '确认结束', exact: true }).click();
  if (recordKind === 'feedback') {
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).click();
  await page.locator('dialog [name=reason]').fill('开展下一轮'); await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click();
  await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  } else { await page.getByRole('button', { name: '重新推进 Case', exact: true }).waitFor(); }
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name: /核对记录保存结果/ }).first().click();
  await page.getByRole('button', { name: '核对原操作', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const view = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  assert.equal(view.item.round, recordKind === 'feedback' ? 2 : 1); if (recordKind === 'decision') assert.equal(view.item.status, 'closed'); assert.equal(view.records.length, 1); assert.equal(view.records[0].round, 1);
  assert.equal(await page.getByRole('button', { name: /核对记录保存结果/ }).count(), 0);
});

test('browser I02B: concurrent correction shows both texts, rebased draft survives reopen, and an explicit old summary stays exact', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const caseId = await createCase('准确基准冲突与摘要选择');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('原始观察 v1'); await page.locator('dialog [name=factAt]').fill('2026-12-04T10:30');
  await page.locator('dialog [name=detail]').fill('原始来源'); await page.getByRole('button', { name: '保存并设为当前摘要', exact: true }).click();
  const card = page.locator('.case-record[data-kind=feedback]');
  await card.getByRole('button', { name: '更正', exact: true }).click();
  await page.locator('dialog [name=content]').fill('我的尚未提交更正'); await page.locator('dialog [name=detail]').fill('我的来源');
  await page.locator('dialog [name=reason]').fill('明确保留我的更正稿');
  const path = `${host.origin}/api/cases/${caseId}/records`, before = await (await page.request.get(path)).json();
  const external = await page.request.post(path, { headers: { Origin: host.origin, 'X-Aurora-Request': '1' }, data: {
    workspaceId: before.item.workspaceId, operationId: randomUUID(), expectedRevision: before.item.revision,
    action: 'correct', recordId: before.records[0].id, expectedVersion: 1, content: '其他窗口先保存的版本', detail: '另一份来源',
    factAt: '2026-12-03T12:00:00+08:00', reason: '另一个窗口的更正',
  } }); assert.equal(external.status(), 201);
  await page.getByRole('button', { name: '保存更正版本', exact: true }).click();
  // Reopen before any background refresh can replace the compared record.
  let comparisonRead = false;
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve());
  await page.route(path, async route => {
    if (route.request().method() === 'GET') {
      if (comparisonRead) await gate.promise;
      comparisonRead = true;
    }
    await route.continue();
  });
  await page.getByRole('button', { name: '读取当前基准与差异', exact: true }).click();
  await page.locator('dialog').getByText('其他窗口先保存的版本', { exact: true }).waitFor();
  assert.equal(await page.locator('dialog [name=content]').inputValue(), '我的尚未提交更正'); await shot('i02b-conflict-preserves-both');
  await page.getByRole('button', { name: '已核对，继续使用我的稿件', exact: true }).click(); await page.keyboard.press('Escape');
  await card.getByRole('button', { name: '更正', exact: true }).click();
  assert.equal(await page.locator('dialog [name=content]').inputValue(), '我的尚未提交更正');
  gate.resolve();
  assert.equal(await page.locator('dialog [name=detail]').inputValue(), '我的来源');
  await page.getByRole('button', { name: '保存更正版本', exact: true }).click();
  await card.getByText('我的尚未提交更正', { exact: true }).waitFor();
  await card.getByRole('button', { name: '设为当前摘要', exact: true }).click();
  await page.getByRole('button', { name: '确认采用为当前摘要', exact: true }).click();
  await page.locator('.record-summary').getByText('采用反馈 v3', { exact: true }).waitFor();
  await card.getByRole('button', { name: '版本记录', exact: true }).click(); await page.getByRole('button', { name: 'v1', exact: true }).click();
  await page.locator('dialog').getByText('原始观察 v1', { exact: true }).waitFor();
  await page.getByRole('button', { name: '设此准确反馈为当前摘要', exact: true }).click();
  await page.getByRole('button', { name: '确认采用为当前摘要', exact: true }).click();
  await page.locator('.record-summary').getByText('采用反馈 v1', { exact: true }).waitFor();
  const after = await (await page.request.get(path)).json(); assert.equal(after.summary.record.version, 1);
  assert.equal(after.summary.latestVersion, 3); assert.equal(after.summaryChanges.length, 3);
});

async function holdCaseRead(t, page, detailUrl) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  t.after(() => release());
  await page.route(detailUrl, async route => { await gate; await route.continue().catch(() => {}); });
  return release;
}

test('WH09: status after feedback uses the displayed revision while the outer Case read is pending', async t => {
  const { page, host, createCase } = await fixture(t);
  const id = await createCase('跟进试用反馈');
  const url = host.origin + '/api/cases/' + id;
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录反馈', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[name=content]').fill('试用记录已收到');
  await dialog.locator('[name=factAt]').fill('2026-12-03T09:10');
  await dialog.locator('[name=detail]').fill('访谈纪要');
  const release = await holdCaseRead(t, page, url);
  const saved = page.waitForResponse(r => r.url() === url + '/records' && r.request().method() === 'POST');
  await dialog.getByRole('button', { name: '保存观察', exact: true }).click();
  const receipt = await (await saved).json();
  await page.locator('.case-record').getByText('试用记录已收到', { exact: true }).waitFor();
  const changed = page.waitForResponse(url + '/status');
  await page.locator('.status-tools').getByText('待观察', { exact: true }).click();
  const response = await changed;
  release();
  assert.equal(response.request().postDataJSON().expectedRevision, receipt.item.revision);
  assert.ok(response.ok());
  await page.waitForFunction(caseStatusCommitted, '待观察');
});

test('WH09: a newly closed round never borrows a previous outcome while detail is pending', async t => {
  const { page, host, createCase } = await fixture(t);
  const id = await createCase('两轮试用');
  const url = host.origin + '/api/cases/' + id;
  const { item } = await (await page.request.get(url)).json();
  async function advance(action, expectedRevision, reason, outcome) {
    const response = await page.request.post(url + '/' + action, {
      headers: { Origin: host.origin, 'X-Aurora-Request': '1' },
      data: { workspaceId: item.workspaceId, operationId: randomUUID(), expectedRevision, reason, outcome }
    });
    assert.ok(response.ok());
  }
  await advance('close', item.revision, '样本不足', 'terminated');
  await advance('reopen', item.revision + 1, '重新招募');
  const releaseRecords = await holdCaseRead(t, page, url + '/records');
  await page.reload();
  await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '约定与节点', exact: true }).click();
  const addNode = page.getByRole('button', { name: '添加节点', exact: true });
  await addNode.waitFor();
  const releaseDetail = await holdCaseRead(t, page, url);
  await advance('close', item.revision + 2, '反馈已汇总', 'completed');
  releaseRecords();
  const banner = page.locator('.closed-banner');
  const reopen = banner.getByRole('button', { name: '重新推进 Case' });
  await banner.waitFor();
  assert.doesNotMatch(await banner.innerText(), /样本不足|终止/);
  assert.match(await banner.innerText(), /待核对/);
  assert.equal(await reopen.isDisabled(), true);
  assert.equal(await addNode.isVisible(), false);
  releaseDetail();
  await banner.getByText(/反馈已汇总/).waitFor();
  assert.match(await banner.innerText(), /已结束 · 完成/);
  assert.equal(await reopen.isEnabled(), true);
});

test('browser I02B: closed fact entry and round-isolated drafts remain usable without restoring new-decision submission', async t => {
  const { page, host, createCase } = await fixture(t); const caseId = await createCase('原轮次草稿与事实准入');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录决定', exact: true }).click();
  await page.locator('dialog [name=content]').fill('旧轮未提交决定'); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '记录决定', exact: true }).click();
  assert.equal(await page.locator('dialog [name=content]').inputValue(), '旧轮未提交决定'); await page.keyboard.press('Escape');
  const recordsPattern = `**/api/cases/${caseId}/records`;
  const oldSnapshot = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  await page.route(recordsPattern, route => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(oldSnapshot) }) : route.continue());
  await page.getByRole('button', { name: '结束 Case', exact: true }).click(); await page.locator('dialog [name=reason]').fill('先结束原轮次');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '记录决定', exact: true }).isDisabled(), true);
  await page.unroute(recordsPattern); await page.getByRole('button', { name: '核对记录更新', exact: true }).click();
  await page.getByRole('button', { name: '补录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('结束后的原要求事实补录'); await page.locator('dialog [name=factAt]').fill('2026-12-03T09:10');
  // Hold the outer detail after the feedback write. Its records already expose the new revision.
  const detailUrl = host.origin + '/api/cases/' + caseId;
  const releaseDetail = await holdCaseRead(t, page, detailUrl);
  await page.locator('dialog [name=detail]').fill('旧轮观察记录'); await page.getByRole('button', { name: '保存观察', exact: true }).click();
  await page.locator('.case-record[data-kind=feedback]').getByText('结束后的原要求事实补录', { exact: true }).waitFor();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).click(); await page.locator('dialog [name=reason]').fill('开启新的推进轮');
  const latest = await (await page.request.get(detailUrl + '/records')).json();
  const reopening = page.waitForRequest(detailUrl + '/reopen');
  await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click();
  const request = await reopening;
  releaseDetail();
  assert.equal(request.postDataJSON().expectedRevision, latest.item.revision);
  await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '记录决定', exact: true }).click(); assert.equal(await page.locator('dialog [name=content]').inputValue(), '');
  const view = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  assert.equal(view.item.round, 2); assert.equal(view.records.length, 1); assert.equal(view.records[0].round, 1);
});

test('browser I02B: device storage failure preserves input and blocks an untrackable write until repaired', async t => {
  const { page, host, createCase } = await fixture(t); const caseId = await createCase('合成存储故障的原稿保全');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('不能丢失的观察输入'); await page.locator('dialog [name=factAt]').fill('2026-12-02T08:20');
  await page.locator('dialog [name=detail]').fill('合成来源');
  await page.evaluate(() => { window.syntheticRecordSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('Synthetic quota failure', 'QuotaExceededError'); }; });
  let posts = 0; const pattern = `**/api/cases/${caseId}/records`;
  await page.route(pattern, route => { if (route.request().method() === 'POST') posts++; return route.continue(); });
  await page.getByRole('button', { name: '保存观察', exact: true }).click();
  await page.locator('dialog').getByText(/尚未发出新的保存/).waitFor(); assert.equal(posts, 0);
  assert.equal(await page.locator('dialog [name=content]').inputValue(), '不能丢失的观察输入');
  const before = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json(); assert.equal(before.records.length, 0);
  await page.evaluate(() => { Storage.prototype.setItem = window.syntheticRecordSetItem; delete window.syntheticRecordSetItem; });
  await page.getByRole('button', { name: '保存观察', exact: true }).click();
  await page.locator('.case-record[data-kind=feedback]').getByText('不能丢失的观察输入', { exact: true }).waitFor(); assert.equal(posts, 1);
});

test('browser I02B: a stale second window cannot erase another unknown original operation', async t => {
  const { page, context, host, createCase } = await fixture(t);
  const caseId = await createCase('两窗口原操作分别保全');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  const second = await context.newPage(); await second.goto(page.url());
  for (const window of [page, second]) {
    await window.getByRole('button', { name: '记录反馈', exact: true }).first().click();
    await window.locator('dialog [name=content]').fill(window === page ? '第一窗口已提交但回执未知' : '第二窗口过时稿件');
    await window.locator('dialog [name=factAt]').fill('2026-12-04T10:30');
    await window.locator('dialog [name=detail]').fill('合成双窗口来源');
  }
  const pattern = `**/api/cases/${caseId}/records`;
  await page.route(pattern, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fetch(); await route.abort('failed');
  });
  await page.getByRole('button', { name: '保存观察', exact: true }).click();
  await page.getByRole('button', { name: '核对原操作', exact: true }).waitFor();
  await second.getByRole('button', { name: '保存观察', exact: true }).click();
  await second.getByRole('button', { name: '读取当前基准与差异', exact: true }).waitFor();
  await second.close(); await page.unroute(pattern); await page.keyboard.press('Escape'); await page.reload();
  await page.getByRole('button', { name: /核对记录保存结果.*第一窗口已提交/ }).click();
  await page.getByRole('button', { name: '核对原操作', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const view = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  assert.equal(view.records.length, 1); assert.equal(view.records[0].content, '第一窗口已提交但回执未知');
  assert.equal(await page.getByRole('button', { name: /核对记录保存结果/ }).count(), 0);
});

test('browser I02B: replacement/withdrawal trace exact originals and long plain records remain safe in narrow windows', async t => {
  const { page, host, createCase, shot } = await fixture(t); const caseId = await createCase('合成决定关系与准确原文');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录决定', exact: true }).click();
  const originalText = '<img src=x onerror="window.syntheticRecordExecuted=true"> ' + '保留原文及准确版本。'.repeat(28);
  await page.locator('dialog [name=content]').fill(originalText); await page.locator('dialog [name=person]').fill('合成决定人'.repeat(25));
  await page.getByRole('button', { name: '保存决定', exact: true }).click();
  await page.locator('.case-record[data-kind=decision]').getByRole('button', { name: '以新决定替代', exact: true }).click();
  await page.locator('dialog [name=content]').fill('替代原选择的新决定'); await page.locator('dialog [name=reason]').fill('有新的经营依据');
  await page.getByRole('button', { name: '保存替代决定', exact: true }).click();
  const path = `${host.origin}/api/cases/${caseId}/records`, view = await (await page.request.get(path)).json();
  const old = view.records.find(r => r.state === 'replaced'), current = view.records.find(r => r.state === 'active');
  assert.ok(old && current);
  await page.locator(`[data-record-id="${old.id}"]`).getByRole('button', { name: '版本记录', exact: true }).click();
  await page.getByRole('button', { name: '查看替代决定 v1', exact: true }).click();
  await page.locator('dialog').getByText('替代原选择的新决定', { exact: true }).waitFor();
  await page.getByRole('button', { name: '查看被替代的准确决定 v1', exact: true }).click();
  await page.locator('dialog').getByText(originalText, { exact: true }).waitFor(); assert.equal(await page.locator('dialog img').count(), 0);
  assert.equal(await page.evaluate(() => window.syntheticRecordExecuted), undefined);
  await page.keyboard.press('Escape');
  const card = page.locator(`[data-record-id="${current.id}"]`);
  await card.getByRole('button', { name: '撤回', exact: true }).click(); await page.locator('dialog [name=reason]').fill('不再采用这项选择');
  await page.getByRole('button', { name: '确认撤回决定', exact: true }).click(); await card.getByText('已撤回', { exact: true }).waitFor();
  await card.getByRole('button', { name: '更正', exact: true }).click(); await page.locator('dialog [name=content]').fill('撤回后的纯登记纠错');
  await page.locator('dialog [name=reason]').fill('只更正，不恢复有效性'); await page.getByRole('button', { name: '保存更正版本', exact: true }).click();
  await card.getByText('撤回后的纯登记纠错', { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot('i02b-long-plain-record-390');
  const after = await (await page.request.get(path)).json(); assert.equal(after.records.find(r => r.id === current.id).state, 'withdrawn');
  const history = await (await page.request.get(`${path}/${old.id}`)).json(); assert.equal(history.versions.find(r => r.version === 1).content, originalText);
});

function caseStatusCommitted(label) {
  return [...document.querySelectorAll('.status-tools button')].some(button => button.textContent === label && button.classList.contains('active') && button.disabled);
}

test('browser: a pending status request is not mistaken for a committed selection before closing', async t => {
  const { page, host, createCase } = await fixture(t); const caseId = await createCase('状态保存后再结束的合成事项');
  let release, arrived;
  const held = new Promise(resolve => { release = resolve; });
  const received = new Promise(resolve => { arrived = resolve; });
  await page.route(`**/api/cases/${caseId}/status`, async route => {
    arrived(); await held;
    if (!page.isClosed()) await route.continue();
  });
  await page.getByRole('button', { name: '待观察', exact: true }).click();
  await received;
  try {
    assert.equal(await page.evaluate(caseStatusCommitted, '待观察'), false, 'busy disables both buttons before any status commit');
    const before = await (await page.request.get(`${host.origin}/api/cases/${caseId}`)).json();
    assert.equal(before.item.status, 'active');
  } finally { release(); }
  await page.waitForFunction(caseStatusCommitted, '待观察');
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('dialog [name=reason]').fill('已核状态保存后结束');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).waitFor();
  const after = await (await page.request.get(`${host.origin}/api/cases/${caseId}`)).json();
  assert.equal(after.item.status, 'closed');
});

test('browser: Case save and Case planning layout, reload, close/reopen, responsive light/dark and keyboard focus', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  await page.goto(host.origin + '/cases');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light', 'first use stays light even when system is dark');
  await shot('empty-cases-1440');
  const caseId = await createCase();
  await shot('case-overview-1440-light');
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  assert.equal(await page.locator('input[name=name]').evaluate(element => element === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog').count(), 0);
  await page.getByRole('button',{name:'约定与节点',exact:true}).click();
  await page.setViewportSize({ width: 1024, height: 900 }); await shot('case-plan-1024-light');
  await page.setViewportSize({ width: 390, height: 844 }); await shot('case-plan-390-light');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'narrow view must not overflow horizontally');
  await page.getByRole('button', { name: '打开导航', exact: true }).click();
  await page.getByRole('button', { name: '关闭导航', exact: true }).click();
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await page.locator('select[name=theme]').selectOption('dark');
  await page.getByRole('button', { name: '应用外观', exact: true }).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await shot('case-plan-390-dark');
  await page.setViewportSize({ width: 1024, height: 900 }); await shot('case-plan-1024-dark');
  await page.setViewportSize({ width: 1440, height: 1000 }); await shot('case-plan-1440-dark');
  await page.goto(`${host.origin}/cases/${caseId}`); await page.getByRole('button', { name: '待观察', exact: true }).click();
  await page.waitForFunction(caseStatusCommitted, '待观察');
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('有在途项目，明确结束本轮验证。'); await shot('close-case-1440-dark');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).waitFor();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('明确开启新一轮验证。');
  await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click();
  await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '历史', exact: true }).click();
  await page.getByText('有在途项目，明确结束本轮验证。', { exact: true }).first().waitFor();
  await shot('case-history-1440-dark');
  await page.goto(host.origin + '/cases'); await shot('cases-1440-dark');
});

test('browser: conflict keeps draft and applies only explicitly edited fields against reviewed current revision', async t => {
  const { page, context, host, createCase, shot } = await fixture(t);
  const id = await createCase('并发核验事项');
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.locator('input[name=name]').fill('我保留的名称输入');
  const other = await context.newPage(); other.setDefaultTimeout(6000);
  await other.goto(`${host.origin}/cases/${id}`);
  await other.getByRole('button', { name: '编辑事项', exact: true }).click();
  await other.locator('textarea[name=background]').fill('另一窗口已保存的新背景');
  await other.getByRole('button', { name: '保存修改', exact: true }).click();
  await other.locator('dialog').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '采用当前修订作为保存基准', exact: true }).waitFor();
  assert.equal(await page.locator('input[name=name]').inputValue(), '我保留的名称输入');
  await shot('conflict-1440-light');
  await page.getByRole('button', { name: '采用当前修订作为保存基准', exact: true }).click();
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('heading', { name: '我保留的名称输入', exact: true }).waitFor();
  const current = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(current.item.background, '另一窗口已保存的新背景');
});

test('browser: lost response after real commit preserves pending operation across reload and resolves without duplicate writes', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const id = await createCase('丢确认核验事项');
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.locator('input[name=name]').fill('已提交但确认丢失');
  await page.route(`**/api/cases/${id}/update`, async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  assert.equal(await page.locator('input[name=name]').inputValue(), '已提交但确认丢失');
  await shot('unknown-save-1440-light');
  await page.reload(); await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const detail = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(detail.item.revision, 2); assert.equal(detail.item.name, '已提交但确认丢失');
  assert.equal(detail.events.filter(event => event.action === 'updated').length, 1);
});

test('browser: explicit/system/invalid appearance preferences persist independently of business changes', async t => {
  const { page, host, createCase } = await fixture(t);
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await page.locator('select[name=theme]').selectOption('system');
  await page.getByRole('button', { name: '应用外观', exact: true }).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await createCase('外观与业务分别保存');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('aurora.device')).theme), 'system');
  await page.evaluate(() => localStorage.setItem('aurora.device', JSON.stringify({...JSON.parse(localStorage.getItem('aurora.device')),theme:'invalid'})));
  await page.emulateMedia({ colorScheme: 'dark' }); await page.reload();
  await page.getByRole('heading', { name: '外观与业务分别保存', exact: true }).waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
});

test('browser: failed refresh keeps readable detail and offers an explicit retry; narrow navigation traps and returns focus', async t => {
  const { page, createCase } = await fixture(t);
  const id = await createCase('读取失败保全事项');
  await page.route(`**/api/cases/${id}`, route => route.abort('failed'), { times: 1 });
  await page.getByRole('button', { name: '待观察', exact: true }).click();
  await page.getByRole('button', { name: '重试读取', exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: '读取失败保全事项', exact: true }).isVisible(), true);
  assert.equal(await page.getByText('首购客户增长稳定，但第二次购买不足。持续查明原因、调整触达体验，并观察真实复购结果。', { exact: true }).isVisible(), true);
  await page.getByRole('button', { name: '重试读取', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('[role=alert]') && [...document.querySelectorAll('.status-tools button')].some(button => button.textContent === '待观察' && button.disabled));
  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = page.getByRole('button', { name: '打开导航', exact: true });
  await trigger.click(); await page.keyboard.press('Tab');
  assert.equal(await page.locator('.sidebar').evaluate(element => element.contains(document.activeElement)), true);
  await page.keyboard.press('Escape');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await trigger.evaluate(element => element === document.activeElement), true);
});

test('browser: persisted long plain text wraps in detail and narrow directory without HTML execution', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const name = 'Name'.repeat(50);
  const id = await createCase(name);
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  const background = '<img src=x onerror="window.injected=true">' + 'LongUnbrokenText'.repeat(80) + '\n第二段背景';
  await page.locator('textarea[name=background]').fill(background);
  const owner = 'Owner'.repeat(40);
  await page.locator('input[name=owner]').fill(owner);
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  await page.reload(); await page.getByText(background, { exact: true }).waitFor();
  assert.equal(await page.locator('.purpose img').count(), 0);
  assert.equal(await page.evaluate(() => window.injected), undefined);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot('long-case-390-light');
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name, exact: true }).first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: '卡片视图', exact: true }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(`${host.origin}/cases/${id}`);
  await page.getByRole('button', { name: '历史', exact: true }).click();
  await page.locator('.history-entry summary').first().click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button',{name:'约定与节点',exact:true}).click();await page.getByRole('button',{name:'补充约定',exact:true}).click();await page.locator('dialog [name=content]').fill(background);await page.getByRole('button',{name:'保存约定新版本',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal(await page.locator('script[data-user]').count(),0);await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('browser XF05: Case directory retains priority and recent change without active Project navigation',async t=>{
 const {page,host,createCase,shot}=await fixture(t);await createCase('目录字段核验');await page.goto(host.origin+'/cases');await page.getByRole('button',{name:'卡片视图',exact:true}).click();const card=page.locator('.root-card').first();assert.match(await card.innerText(),/高/);assert.match(await card.innerText(),/最近变化/);await shot('xf-case-cards-1440');await page.goto(host.origin+'/cases?type=projects');assert.equal(await page.getByRole('button',{name:'新建项目',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:/^全部项目/}).count(),0);await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('browser: duplicate Case/Project names warn without blocking distinct durable identities', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const caseId = await createCase('同名 Ｃａｓｅ');
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name: '新建 Case', exact: true }).first().click();
  await page.locator('input[name=name]').fill('同名 Case');
  assert.equal(await page.locator('dialog [role=status]').filter({ hasText: '已有同名事项' }).count(), 1);
  await shot('duplicate-case-1440-light');
  await page.getByRole('button', { name: '创建 Case', exact: true }).click();
  await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  assert.notEqual(page.url().split('/').at(-1), caseId);
  const data=await(await page.request.get(host.origin+'/api/management')).json();assert.equal(data.cases.length,2);assert.equal(data.projects.length,0);
});

test('browser: round-bound drafts isolate old input while UNKNOWN keeps its exact original operation across rounds', async t => {
  const { page, host, createCase } = await fixture(t);
  const caseId = await createCase('轮次草稿核验');
  const projectId=caseId,workspaceId=(await(await page.request.get(host.origin+'/api/workspace')).json()).workspace.id;
  async function command(path,fields){const response=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId,operationId:randomUUID(),...fields}});assert.equal(response.status(),200);return(await response.json()).item;}
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('只属于第一轮的普通草稿');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await command(`/api/cases/${projectId}/close`, { expectedRevision: 1, outcome: 'terminated', reason: '另一窗口结束第一轮' });
  await command(`/api/cases/${projectId}/reopen`, { expectedRevision: 2, reason: '另一窗口重开第二轮' });
  await page.reload(); await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  assert.equal(await page.locator('textarea[name=reason]').inputValue(), '');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.locator('input[name=name]').fill('已提交的第二轮名称');
  await page.route(`**/api/cases/${projectId}/update`, async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await command(`/api/cases/${projectId}/close`, { expectedRevision: 4, outcome: 'completed', reason: '另一窗口结束第二轮' });
  await command(`/api/cases/${projectId}/reopen`, { expectedRevision: 5, reason: '第三轮开始' });
  await page.reload(); await page.getByText('第 3 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  assert.equal(await page.locator('input[name=name]').inputValue(), '已提交的第二轮名称');
  assert.equal(await page.locator('input[name=name]').isDisabled(), true);
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const detail = await (await page.request.get(`${host.origin}/api/cases/${projectId}`)).json();
  assert.equal(detail.item.round, 3); assert.equal(detail.item.revision, 6);
  assert.equal(detail.events.filter(event => event.action === 'updated').length, 1);
  assert.equal(detail.item.id,caseId);
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.locator('input[name=name]').fill('从未提交的第三轮输入');
  await page.route(`**/api/cases/${projectId}/update`, route => route.abort('failed'), { times: 1 });
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await command(`/api/cases/${projectId}/close`, { expectedRevision: 6, outcome: 'terminated', reason: '结束第三轮' });
  await command(`/api/cases/${projectId}/reopen`, { expectedRevision: 7, reason: '第四轮开始' });
  await page.reload(); await page.getByText('第 4 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.getByText('原操作未提交。旧输入仍保留，请关闭后重新打开当前表单。', { exact: false }).waitFor();
  assert.equal(await page.locator('input[name=name]').isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: '保存修改', exact: true }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: '采用当前修订作为保存基准', exact: true }).count(), 0);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  assert.equal(await page.locator('input[name=name]').inputValue(), '已提交的第二轮名称');
  assert.equal(await page.locator('input[name=name]').isDisabled(), false);
});

test('browser: pending lifecycle and edit receipts stay reachable after refresh changes available actions', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const id = await createCase('生命周期待核入口');
  async function drop(action) { await page.route(`**/api/cases/${id}/${action}`, async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 }); }
  async function recover(label) {
    await page.reload();
    await page.getByRole('button', { name: label, exact: false }).waitFor();
    await shot(`pending-${label.includes('结束') ? 'close' : 'reopen'}-1440-light`);
    await page.getByRole('button', { name: label, exact: false }).click();
    await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
    await page.locator('dialog').waitFor({ state: 'detached' });
  }
  await drop('close');
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('结束已落盘但确认丢失');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await recover('核对结束 Case 原结果');
  await drop('reopen');
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('重开已落盘但确认丢失');
  await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await recover('核对重新推进 Case 原结果');
  await drop('update');
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.locator('input[name=name]').fill('编辑确认丢失后又被结束');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  const workspaceId = (await (await page.request.get(host.origin + '/api/workspace')).json()).workspace.id;
  const response = await page.request.post(`${host.origin}/api/cases/${id}/close`, { headers: { Origin: host.origin, 'X-Aurora-Request': '1' }, data: { workspaceId, operationId: crypto.randomUUID(), expectedRevision: 4, outcome: 'terminated', reason: '另一窗口结束第二轮' } });
  assert.equal(response.status(), 200);
  await recover('核对编辑 Case 原结果');
  const detail = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(detail.item.revision, 5); assert.equal(detail.item.status, 'closed');
  assert.equal(detail.events.filter(event => event.action === 'closed').length, 2);
  assert.equal(detail.events.filter(event => event.action === 'reopened').length, 1);
  assert.equal(detail.events.filter(event => event.action === 'updated').length, 1);
});

test('browser: pending creation stays reachable from directory and after its parent closes', async t => {
  const { page, host } = await fixture(t);
  await page.goto(host.origin + '/cases');
  await page.route('**/api/cases', async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '新建 Case', exact: true }).first().click();
  await page.locator('input[name=name]').fill('创建回执待核');
  await page.getByRole('button', { name: '创建 Case', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: '核对新建 Case 原结果', exact: false }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').at(-1);
  const data=await(await page.request.get(host.origin+'/api/management')).json();assert.equal(data.cases.length,1);assert.equal(data.projects.length,0);

});

test('browser: UNKNOWN quick status remains reachable after ordinary in-app navigation', async t => {
  const { page, host, createCase } = await fixture(t);
  const id = await createCase('状态待核导航');
  await page.route(`**/api/cases/${id}/status`, async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '待观察', exact: true }).click();
  await page.getByRole('button', { name: /核对原结果并重试|核对原推进状态结果/ }).waitFor();
  await page.getByRole('combobox', { name: '工作视图', exact: true }).selectOption('cases');
  const recovery = page.getByRole('button', { name: /核对原结果并重试|核对原推进状态结果/ });
  assert.equal(await recovery.count(), 1);
  await recovery.click();
  const detail = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(detail.item.status, 'observing'); assert.equal(detail.item.revision, 2);
  assert.equal(detail.events.filter(event => event.action === 'status_changed').length, 1);
});

async function planningFixture(t,options={}){
 const f=await fixture(t,options),id=await f.createCase('Case节点与共同约定');await f.page.getByRole('button',{name:'约定与节点',exact:true}).click();await f.page.getByRole('button',{name:'添加节点',exact:true}).waitFor();
 const view=async()=> (await(await f.page.request.get(f.host.origin+`/api/cases/${id}/planning`)).json());
 const post=async(action,data)=>{const v=await view(),r=await f.page.request.post(f.host.origin+`/api/cases/${id}/${action}`,{headers:{Origin:f.host.origin,'X-Aurora-Request':'1'},data:{workspaceId:v.item.workspaceId,operationId:randomUUID(),expectedRevision:v.item.revision,expectedRound:v.item.round,...data}});assert(r.ok(),await r.text());return r.json();};
 const node=async(name='人工节点')=>{await f.page.getByRole('button',{name:'添加节点',exact:true}).click();await f.page.locator('dialog [name=name]').fill(name);await f.page.getByRole('button',{name:'保存节点',exact:true}).click();await f.page.locator('dialog').waitFor({state:'detached'});return f.page.locator('.case-plan-nodes article').filter({hasText:name});};
 return {...f,id,view,post,node};
}
test('browser XF02/03 (I02C): draft reopen, closed node facts and exact old source do not reopen Case or invent results',async t=>{
 const {page,post,node}=await planningFixture(t);const n=await node();await page.getByRole('button',{name:'补充约定',exact:true}).click();await page.locator('dialog [name=content]').fill('保全的未提交约定');await page.getByRole('button',{name:'取消',exact:true}).click();await page.reload();await page.getByRole('button',{name:'补充约定',exact:true}).click();assert.equal(await page.locator('dialog [name=content]').inputValue(),'保全的未提交约定');await page.getByRole('button',{name:'保存约定新版本',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});
 await post('close',{expectedRound:undefined,outcome:'completed',reason:'结束本轮，保留节点'});await page.reload();assert.equal(await page.getByRole('button',{name:'添加节点',exact:true}).count(),0);await n.getByRole('button',{name:'记录节点完成',exact:true}).click();await page.getByRole('button',{name:'保存节点事实',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});await n.getByText('已人工确认完成',{exact:false}).waitFor();await page.getByRole('button',{name:'重新推进 Case',exact:true}).waitFor();await n.locator('summary').click();await n.getByRole('button',{name:'节点版本与依据',exact:true}).click();await page.getByRole('button',{name:'查看 v1',exact:true}).click();assert.match(await page.locator('dialog').innerText(),/待核对/);await page.getByRole('button',{name:'关闭详情',exact:true}).click();await page.getByRole('button',{name:'成果汇总',exact:true}).click();await page.getByText('尚无可列出的交付记录；各分区不可读状态单独保留。',{exact:true}).waitFor();assert.match(await page.locator('main').innerText(),/尚无可列出的交付记录/);const outcomes=await page.request.get(new URL(`/api/cases/${new URL(page.url()).pathname.split('/')[2]}/deliveries`,page.url()).href).then(r=>r.json());assert.equal(outcomes.contract,'aurora.case-deliveries/1');assert(outcomes.items.every(row=>row.state==='ready'&&row.deliveries.length===0));
});
test('browser XF07 (I02C): a planning read failure is unknown rather than empty and does not disable other Case partitions',async t=>{
 const {page,id}=await planningFixture(t);await page.route(`**/api/cases/${id}/planning`,route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{code:'STORAGE_UNAVAILABLE'}})}));await page.reload();await page.getByText('Case约定与节点暂不可读，原记录和其他区保留。',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'添加节点',exact:true}).count(),0);await page.getByRole('button',{name:'GSA与任务',exact:true}).click();await page.getByRole('heading',{name:'策略与行动',exact:true}).waitFor();await page.unroute(`**/api/cases/${id}/planning`);await page.getByRole('button',{name:'约定与节点',exact:true}).click();await page.getByRole('button',{name:'重试Case记录',exact:true}).click();await page.getByRole('button',{name:'添加节点',exact:true}).waitFor();
});
test('browser XF07 (I02C): lost ACK survives navigation and queries the exact operation before any replay',async t=>{
 const {page,id,host,view}=await planningFixture(t);let posts=0,operation;await page.route(`**/api/cases/${id}/planning`,async route=>{if(route.request().method()!=='POST')return route.continue();posts++;operation=route.request().postDataJSON().operationId;await route.fetch();await route.abort('failed');});await page.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('原请求节点');await page.getByRole('button',{name:'保存节点',exact:true}).click();await page.getByRole('button',{name:'核对原操作',exact:true}).waitFor();await page.getByRole('button',{name:'稍后核对',exact:true}).click();await page.unroute(`**/api/cases/${id}/planning`);await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:'核对Case记录 · 原请求节点',exact:true}).click();await page.getByRole('button',{name:'核对原操作',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal(posts,1);assert.equal((await view()).milestones.length,1);assert.equal((await(await page.request.get(host.origin+`/api/operations/${operation}`)).json()).state,'committed');
});
test('browser XF07 (I02C): CAS keeps both versions until explicit rebase and a subsequently closed Case blocks new work',async t=>{
 const {page,id,view,post,node}=await planningFixture(t),n=await node('首版');await n.locator('summary').click();await n.getByRole('button',{name:'编辑计划',exact:true}).click();await page.locator('dialog [name=note]').fill('我的未保存说明');let v=await view();await post('planning',{action:'edit_node',recordId:v.milestones[0].id,expectedVersion:1,name:'其他人的名称',note:'其他人的说明',dueDate:null});await page.getByRole('button',{name:'保存节点新版本',exact:true}).click();await page.getByRole('button',{name:'读取当前基准与差异',exact:true}).click();await page.getByText('其他人的说明',{exact:false}).first().waitFor();assert.equal(await page.locator('dialog [name=note]').inputValue(),'我的未保存说明');await page.getByRole('button',{name:'已核对，继续使用我的稿件',exact:true}).click();await page.getByRole('button',{name:'保存节点新版本',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});v=await view();assert.equal(v.milestones[0].name,'其他人的名称');assert.equal(v.milestones[0].content,'我的未保存说明');await page.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('关闭前草稿');await post('close',{expectedRound:undefined,outcome:'completed',reason:'另一窗口结束'});await page.getByRole('button',{name:'保存节点',exact:true}).click();await page.locator('dialog [role=alert]').waitFor();assert.equal(await page.locator('dialog [name=name]').inputValue(),'关闭前草稿');assert.equal((await view()).milestones.length,1);
});
test('browser XF07 (I02C): two stale windows retain separate UNKNOWN operations across Case close/reopen rounds',async t=>{
 const {page,context,host,id,view,post}=await planningFixture(t),other=await context.newPage();other.setDefaultTimeout(6000);await other.goto(page.url());for(const [p,name]of [[page,'窗口 A 原稿'],[other,'窗口 B 原稿']]){await p.getByRole('button',{name:'添加节点',exact:true}).click();await p.locator('dialog [name=name]').fill(name);await p.route(`**/api/cases/${id}/planning`,async route=>{if(route.request().method()!=='POST')return route.continue();await route.fetch();await route.abort('failed');});}for(const p of [page,other]){await p.getByRole('button',{name:'保存节点',exact:true}).click();await p.getByRole('button',{name:'核对原操作',exact:true}).waitFor();await p.getByRole('button',{name:'稍后核对',exact:true}).click();await p.unroute(`**/api/cases/${id}/planning`);}assert.equal(await page.locator('[aria-label="待核Case记录"] li').count(),2);await post('close',{expectedRound:undefined,outcome:'completed',reason:'轮次结束'});await post('reopen',{expectedRound:undefined,reason:'新一轮'});await page.reload();await page.getByRole('button',{name:'核对Case记录 · 窗口 B 原稿',exact:true}).click();await page.getByRole('button',{name:'核对原操作',exact:true}).click();await page.locator('dialog [role=alert]').waitFor();assert.equal(await page.locator('dialog [name=name]').inputValue(),'窗口 B 原稿');assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('aurora.case-plan-draft.')).map(k=>JSON.parse(localStorage.getItem(k))).find(d=>d.fields.name==='窗口 B 原稿').pending),null);await page.getByRole('button',{name:'取消',exact:true}).click();assert.equal(await page.locator('[aria-label="待核Case记录"] li').count(),1);await page.getByRole('button',{name:'核对Case记录 · 窗口 A 原稿',exact:true}).click();await page.getByRole('button',{name:'核对原操作',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal((await view()).item.round,2);assert.equal((await view()).milestones.length,1);await other.close();
});
test('browser XF07/08 (I02C): failed storage blocks POST; long plain Case text, dark narrow and keyboard remain usable',async t=>{
 const {page,node,shot}=await planningFixture(t);await page.evaluate(()=>{const original=Storage.prototype.setItem;window.restorePlanStorage=()=>{Storage.prototype.setItem=original;};Storage.prototype.setItem=function(k,v){if(k.startsWith('aurora.case-plan-'))throw Error('synthetic device failure');return original.call(this,k,v);};});let posts=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/planning'))posts++;});await page.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('长文节点');await page.locator('dialog [name=note]').fill('准确边界 '.repeat(350));await page.getByRole('button',{name:'保存节点',exact:true}).click();await page.locator('dialog [role=alert]').waitFor();assert.equal(posts,0);await page.evaluate(()=>window.restorePlanStorage());await page.getByRole('button',{name:'保存节点',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal(posts,1);await page.getByRole('button',{name:'补充约定',exact:true}).click();await page.locator('dialog [name=content]').fill('长约定与准确内容 '.repeat(500));await page.getByRole('button',{name:'保存约定新版本',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});await page.getByRole('button',{name:'外观',exact:true}).click();await page.locator('[name=theme]').selectOption('dark');await page.getByRole('button',{name:'应用外观',exact:true}).click();await shot('xf-long-1440-dark');await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.getByRole('button',{name:'修订约定',exact:true}).click();await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>!!document.activeElement.closest('dialog')));await shot('xf-form-390-dark');await page.keyboard.press('Escape');await page.locator('dialog').waitFor({state:'detached'});await shot('xf-long-390-dark');
});
test('browser XF07 (I02C): committed node receipt renders before a delayed full view and blocks stale writes',async t=>{
 const {page,id,node}=await planningFixture(t),n=await node();let hold=false,release;const gate=new Promise(r=>release=r);t.after(()=>release());await page.route(`**/api/cases/${id}/planning`,async route=>{if(route.request().method()==='POST'){const response=await route.fetch();hold=true;await route.fulfill({response});return;}if(hold)await gate;try{await route.continue();}catch(e){if(!/already handled|Target.*closed/iu.test(e.message))throw e;}});await n.getByRole('button',{name:'记录节点完成',exact:true}).click();await page.getByRole('button',{name:'保存节点事实',exact:true}).click();await n.getByRole('button',{name:'恢复待核对',exact:true}).waitFor();assert.match(await n.innerText(),/已人工确认完成/);assert.equal(await n.getByRole('button',{name:'恢复待核对',exact:true}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'结束 Case',exact:true}).isDisabled(),true);hold=false;release();await page.waitForFunction(()=>{const b=[...document.querySelectorAll('.case-plan-nodes button')].find(b=>b.textContent==='恢复待核对');return b&&!b.disabled;});
});
test('browser XF02 (I02C): completing and reverting node facts use the confirmed modal and do not change Task state',async t=>{
 const {page,id,view,node}=await planningFixture(t),n=await node();let posts=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/planning'))posts++;});await n.getByRole('button',{name:'记录节点完成',exact:true}).click();assert.equal(posts,0);await page.getByRole('button',{name:'取消',exact:true}).click();assert.equal((await view()).milestones[0].state,'pending');for(const action of ['记录节点完成','恢复待核对']){await n.getByRole('button',{name:action,exact:true}).click();await page.getByRole('button',{name:'保存节点事实',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});}assert.equal((await view()).milestones[0].state,'pending');assert.equal(posts,2);
});
test('browser XF02 (I02C): closure warning uses current Case node facts while outer detail read is delayed',async t=>{
 const {page,id,node,view}=await planningFixture(t),n=await node();let release;const gate=new Promise(r=>release=r);t.after(()=>release());await page.route(`**/api/cases/${id}`,async route=>{await gate;try{await route.continue();}catch(e){if(!/already handled|Target.*closed/iu.test(e.message))throw e;}});await n.getByRole('button',{name:'记录节点完成',exact:true}).click();await page.getByRole('button',{name:'保存节点事实',exact:true}).click();await n.getByRole('button',{name:'恢复待核对',exact:true}).waitFor();await page.getByRole('button',{name:'结束 Case',exact:true}).click();assert.equal((await view()).milestones[0].state,'done');assert.match(await page.locator('dialog').innerText(),/0 个未完成Case节点/);release();
});

test('BV02/03: real Brief editor explicitly saves Markdown, leaves immutable v1 and restores after reload',async t=>{
 const {page,host}=await fixture(t);const headers={Origin:host.origin,'X-Aurora-Request':'1'};
 const w=(await(await page.request.get(host.origin+'/api/workspace')).json()).workspace.id;
 const a=(await(await page.request.post(host.origin+'/api/cases',{headers,data:{workspaceId:w,operationId:randomUUID(),name:'说明书浏览器事项'}})).json()).item;
 const task=(await(await page.request.post(host.origin+'/api/tasks',{headers,data:{workspaceId:w,operationId:randomUUID(),caseId:a.id,name:'说明书浏览器任务'}})).json()).item;
 await page.goto(host.origin+'/tasks/'+task.id);await page.getByRole('button',{name:'编辑正文',exact:true}).click();
 const editor=page.getByRole('textbox',{name:'Markdown 说明书全文'});await editor.fill('# 自定义全文\n\n## 交付检查\n\n- 完整保留 🧭\n\n| 内容 | 结果 |\n| --- | --- |\n| 保存 | 待核 |');
 await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'自定义全文',exact:true}).waitFor();
 await page.reload();await page.getByTestId('brief-saved-body').getByRole('cell',{name:'待核',exact:true}).waitFor();
 const saved=(await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json());assert.equal(saved.current.version,2);assert(saved.current.body.includes('完整保留 🧭'));assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief/versions/1`)).json()).version.body,'');
});

// The pending notice also exists during draft upload. Only navigate after the exact
// formal save has committed and its response was actually discarded.
async function loseNextBriefSaveAck(page,taskId){
 let posts=0,ack=null;
 await page.route(`**/api/tasks/${taskId}/brief/save`,async route=>{
  let result;
  try{const response=await route.fetch();result={status:response.status(),receipt:await response.json()};}
  catch(error){result={error};}
  try{await route.abort('failed');}catch(error){result={error};}
  ack=result;posts++;
 },{times:1});
 return {get posts(){return posts;},async wait(expectedBody){
  await assertEventually(async()=>ack!==null);if(ack.error)throw ack.error;
  assert.equal(ack.status,200,JSON.stringify(ack.receipt));assert.equal(ack.receipt.current.body,expectedBody);
  await assertEventually(async()=>!await page.getByRole('button',{name:'核对说明书原结果',exact:true}).isDisabled());
 }};
}

test('BV04/05 browser: lost save ACK survives reload and resolves the original operation without a second version',async t=>{
 const {page,host,task}=await seedI03(await fixture(t));await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 确认丢失后的准确全文');const lost=await loseNextBriefSaveAck(page,task.id);
 await page.getByRole('button',{name:'保存新版本',exact:true}).click();await lost.wait('# 确认丢失后的准确全文');await page.reload();await page.getByRole('button',{name:'核对说明书原结果',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'确认丢失后的准确全文',exact:true}).waitFor();assert.equal(lost.posts,1);assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json()).current.version,2);
});

test('BV05 browser: two windows preserve both drafts on CAS conflict; explicit rebase keeps readable copies',async t=>{
 const {page,context,host,task}=await seedI03(await fixture(t));await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();const body=page.getByRole('textbox',{name:'Markdown 说明书全文'});await body.fill('# 窗口甲原稿');
 async function waitDraft(expected){await assertEventually(async()=>{const value=await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json();return value.draft?.body===expected;});}
 await waitDraft('# 窗口甲原稿');const other=await context.newPage();await other.goto(host.origin+`/tasks/${task.id}`);await other.getByRole('button',{name:'编辑正文',exact:true}).click();await other.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 窗口乙保留的稿');await waitDraft('# 窗口乙保留的稿');await body.fill('# 窗口甲后来编辑');await page.getByText('保存基准已有变化，双方内容分别保留',{exact:true}).waitFor();await page.getByText('核对保存版、Host 草稿与我的编辑稿',{exact:true}).click();await page.getByRole('button',{name:'已核对，以当前基准继续我的稿件',exact:true}).click();await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'窗口甲后来编辑',exact:true}).waitFor();await page.getByRole('button',{name:'完整版本记录',exact:true}).click();await page.getByRole('button',{name:/核对基准变化时保留的 Host 草稿/}).click();await page.locator('dialog').last().getByText('# 窗口乙保留的稿',{exact:true}).waitFor();await other.close();
});
async function assertEventually(check){for(let i=0;i<40;i++){if(await check())return;await new Promise(resolve=>setTimeout(resolve,100));}assert.fail('expected durable draft was not observed');}

test('BV04/08 browser: whole-text import is a draft; exact history compare and restore create only a subsequent version',async t=>{
 const {page,host,task}=await seedI03(await fixture(t));await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 原全文\n\n## 交付\n\n原内容');await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'原全文',exact:true}).waitFor();await page.getByRole('button',{name:'粘贴外部全文',exact:true}).click();const imported='# 外部自定义全文\n\n## 不拆分\n\n- 原始一段\n- 原始二段\n\n声称知识v99 不自动绑定';await page.locator('[name=externalBriefBody]').fill(imported);await page.locator('[name=externalBriefProvider]').fill('合成外部作者');await page.getByRole('button',{name:'导入到编辑稿 · 不保存',exact:true}).click();await page.locator('[name=externalBriefBody]').waitFor({state:'detached'});assert.equal(await page.getByRole('textbox',{name:'Markdown 说明书全文'}).inputValue(),imported);assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json()).current.version,2);
 await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'外部自定义全文',exact:true}).waitFor();await page.getByRole('button',{name:'比较',exact:true}).click();await page.getByRole('button',{name:'查看差异',exact:true}).click();await page.locator('dialog del').getByText('− # 原全文',{exact:true}).waitFor();await page.locator('dialog ins').getByText('＋ # 外部自定义全文',{exact:true}).waitFor();await page.keyboard.press('Escape');
 await page.locator('.brief-version-rows article').filter({has:page.getByRole('button',{name:'v2',exact:true})}).getByRole('button',{name:'回填到编辑稿',exact:true}).click();await page.getByRole('button',{name:'回填到编辑稿 · 不保存',exact:true}).click();await page.getByRole('heading',{name:'从准确旧版回填编辑稿',exact:true}).waitFor({state:'hidden'});assert.equal(await page.getByRole('textbox',{name:'Markdown 说明书全文'}).inputValue(),'# 原全文\n\n## 交付\n\n原内容');assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json()).current.version,3);await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'原全文',exact:true}).waitFor();const current=(await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json());assert.equal(current.current.version,4);assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief/versions/3`)).json()).version.body,imported);
});

test('BV05 browser: pending Brief save remains reachable after navigation and reads original receipt before any replay',async t=>{
 const {page,host,task}=await seedI03(await fixture(t));await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 导航后核对原结果');const lost=await loseNextBriefSaveAck(page,task.id);await page.getByRole('button',{name:'保存新版本',exact:true}).click();await lost.wait('# 导航后核对原结果');await page.goto(host.origin+'/cases');await page.getByRole('button',{name:`核对说明书原请求 · ${task.name}`,exact:true}).click();await page.getByRole('button',{name:'核对说明书原结果',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'导航后核对原结果',exact:true}).waitFor();assert.equal(lost.posts,1);assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json()).current.version,2);
});

test('BV03/04/07 browser: temporary input is refs-only draft until explicit save, no-op keeps exact version and raw Markdown stays safe',async t=>{
 const {page,host,task}=await seedI03(await fixture(t));await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();const external=[];page.on('request',r=>{if(!r.url().startsWith(host.origin))external.push(r.url());});
 await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 安全原文\n\n<script>window.briefUnsafe=true</script>\n\n![图片只显示文字](https://example.com/tracking.png)\n\n[无效链接](javascript:alert(1))');await page.locator('.brief-editor-reference > summary').click();await page.getByRole('button',{name:'添加临时说明或链接',exact:true}).click();await page.locator('dialog [name=title]').fill('临时访谈说明');await page.locator('dialog [name=url]').fill('https://example.com/interview');await page.locator('dialog [name=note]').fill('这只是输入说明，未获取链接原文。');await page.getByRole('button',{name:'加入未提交稿',exact:true}).click();const before=(await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json());assert.equal(before.current.version,1);assert.equal(before.current.references.length,0);assert.equal(before.item.revision,1);
 await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'安全原文',exact:true}).waitFor();assert.equal(await page.getByTestId('brief-saved-body').locator('script,img').count(),0);assert.equal(await page.evaluate(()=>window.briefUnsafe),undefined);assert.deepEqual(external,[]);assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json()).current.references.length,1);
 await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.locator('.aw-more > summary').filter({hasText:'更多信息'}).click();await page.locator('[name=briefReason]').fill('只补说明，无正文或选材变化');await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByRole('button',{name:'编辑正文',exact:true}).waitFor();assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json()).current.version,2);
});

test('BV06/08 browser: exact ref forbidden and temporary failures keep identity, draft, position and saved version',async t=>{
 const {page,host,task,w,caseId,project,post}=await seedI03(await fixture(t));const agreement=(await post(`/api/cases/${caseId}/planning`,{expectedRevision:1,expectedRound:1,action:'save_agreement',expectedVersion:0,content:'权限恢复后准确原约定'})).record;
 await post(`/api/tasks/${task.id}/brief/draft`,{expectedDraftRevision:0,baseVersion:1,baseTaskRevision:1,body:'# 保留正文',references:[{kind:'case_agreement',workspaceId:w,caseId,recordId:agreement.id,version:1}],reason:'',providedBy:''});await post(`/api/tasks/${task.id}/brief/save`,{expectedRevision:1,expectedVersion:1,draftRevision:1});await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.locator('.brief-editor-reference > summary').click();const editor=page.getByRole('textbox',{name:'Markdown 说明书全文'});await editor.fill('# 查看资料期间的未保存稿');const pattern=`**/api/cases/${caseId}/planning/${agreement.id}`;await page.route(pattern,route=>route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({contract:'aurora.error/1',error:{code:'FORBIDDEN'}})}));await page.getByRole('button',{name:'查看准确版',exact:true}).click();await page.getByText('没有读取此准确来源的权限，原定位保留。',{exact:true}).waitFor();await page.getByRole('button',{name:'关闭并继续原工作',exact:true}).click();assert.equal(await editor.inputValue(),'# 查看资料期间的未保存稿');await page.unroute(pattern);await page.getByRole('button',{name:'查看准确版',exact:true}).click();await page.locator('.brief-markdown').getByText('权限恢复后准确原约定',{exact:true}).waitFor();await page.getByRole('button',{name:'关闭并继续原工作',exact:true}).click();assert.equal((await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json()).current.version,2);
});

test('BF01: comparison uses real saved-version selects with previous/current defaults and older-page choices',async t=>{
 const {page,host,task,post}=await seedI03(await fixture(t));for(let n=1;n<=25;n++){const v=(await(await page.request.get(host.origin+`/api/tasks/${task.id}/brief`)).json());const d=await post(`/api/tasks/${task.id}/brief/draft`,{expectedDraftRevision:v.draft?.revision??0,baseTaskRevision:v.item.revision,baseVersion:v.current.version,body:`第${n}份准确正文`,references:[],reason:'',providedBy:''});await post(`/api/tasks/${task.id}/brief/save`,{expectedRevision:v.item.revision,expectedVersion:v.current.version,draftRevision:d.draft.revision});}
 await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'比较',exact:true}).click();assert.equal(await page.getByRole('combobox',{name:'原保存版',exact:true}).count(),1);await page.getByRole('combobox',{name:'原保存版',exact:true}).locator('option[value="25"]').waitFor({state:'attached'});assert.equal(await page.getByRole('combobox',{name:'原保存版',exact:true}).inputValue(),'25');assert.equal(await page.getByRole('combobox',{name:'对比保存版',exact:true}).inputValue(),'26');await page.getByRole('button',{name:'继续加载可选版本',exact:true}).click();await page.getByRole('combobox',{name:'原保存版',exact:true}).selectOption('1');await page.getByRole('button',{name:'查看差异',exact:true}).click();await page.getByRole('heading',{name:'说明书差异 · v1 → v26',exact:true}).waitFor();
});

test('BF02: a newer baseline arriving during explicit review is shown for another comparison, never silently adopted',async t=>{
 const {page,host,task,post}=await seedI03(await fixture(t)),path=`/api/tasks/${task.id}/brief`;await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 我的未保存稿A');await assertEventually(async()=>{const v=(await(await page.request.get(host.origin+path)).json());return v.draft?.body==='# 我的未保存稿A';});
 async function otherSave(body){const v=(await(await page.request.get(host.origin+path)).json()),d=await post(path+'/draft',{expectedDraftRevision:v.draft.revision,baseTaskRevision:v.item.revision,baseVersion:v.current.version,body,references:[],reason:'',providedBy:''});return post(path+'/save',{expectedRevision:v.item.revision,expectedVersion:v.current.version,draftRevision:d.draft.revision});}
 await otherSave('# 已比较的保存稿B');await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByText('核对保存版、Host 草稿与我的编辑稿',{exact:true}).click();await page.locator('.brief-compare-copy').getByText('# 已比较的保存稿B',{exact:true}).first().waitFor();let release,started;const gate=new Promise(r=>release=r),entered=new Promise(r=>started=r);
 await page.route('**'+path,async route=>{started();await gate;await route.fulfill({response:await route.fetch()});},{times:1});await page.getByRole('button',{name:'已核对，以当前基准继续我的稿件',exact:true}).click();await entered;await otherSave('# 尚未比较的保存稿C');release();await page.waitForFunction(()=>document.querySelector('.brief-draft-notice')?.innerText.includes('当前保存 v3'));assert.match(await page.locator('.brief-draft-notice').innerText(),/编辑稿基于 v1/,'the comparison must keep the original input baseline until C is explicitly reviewed');assert.equal((await(await page.request.get(host.origin+path)).json()).draft.body,'# 尚未比较的保存稿C');await page.locator('.brief-compare-copy').getByText('# 尚未比较的保存稿C',{exact:true}).first().waitFor();await page.getByRole('button',{name:'已核对，以当前基准继续我的稿件',exact:true}).click();await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'我的未保存稿A',exact:true}).waitFor();assert.equal((await(await page.request.get(host.origin+path)).json()).current.version,4);
});

async function firstBriefFixture(t){
 let oldTask;
 const f=await fixture(t,{},async dataDir=>{const seed=mkdtempSync(join(tmpdir(),'aurora-brief-old-seed-'));try{const store=openWorkspaceStore(seed),w=store.workspace.id,c=store.forActor({kind:'local',id:'synthetic-v6',name:'旧Task记录人'}),a=c.createCase({workspaceId:w,operationId:randomUUID(),name:'真实schema6事项'});oldTask=c.createTask({workspaceId:w,operationId:randomUUID(),caseId:a.id,name:'未建立说明书的旧任务'});store.close();const source=new DatabaseSync(join(seed,'aurora.sqlite')),old=new DatabaseSync(join(dataDir,'aurora.sqlite'));const {TASK_SCHEMA}=await import('../../src/server/task-schema.ts');try{old.exec([WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA,CASE_RECORD_SCHEMA,PROJECT_RECORD_SCHEMA,TASK_SCHEMA].join(';'));const tables=old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all();for(const {name}of tables)for(const row of source.prepare(`SELECT * FROM ${name}`).all()){const names=Object.keys(row);old.prepare(`INSERT INTO ${name} (${names.join(',')}) VALUES (${names.map(()=>'?').join(',')})`).run(...Object.values(row));}old.exec('PRAGMA application_id=1096110657;PRAGMA user_version=6');}finally{source.close();old.close();}}finally{rmSync(seed,{recursive:true,force:true});}});
 return {...f,oldTask};
}
async function openLegacyDesk(p,host,oldTask){
 await p.goto(host.origin+'/?view=tasks');
 await p.locator('.sx-row').filter({hasText:oldTask.name}).click();
 await p.getByRole('button',{name:'写下工作要求',exact:true}).click();
 await p.locator('[name=briefBody]').waitFor();
}
test('P2 BF03: opening two untouched first drafts must not race a first publication',async t=>{
 const {page,context,host,oldTask}=await firstBriefFixture(t);
 const other=await context.newPage();
 await openLegacyDesk(page,host,oldTask);
 await openLegacyDesk(other,host,oldTask);
 const read=async()=> (await (await page.request.get(host.origin+'/api/tasks/'+oldTask.id+'/brief')).json());
 await page.waitForTimeout(950);
 assert.equal((await read()).draft,null);
 await other.locator('[name=briefBody]').fill('第二个窗口写的首稿');
 await other.getByRole('button',{name:'保存新版',exact:true}).click();
 await other.locator('.td-doc').waitFor();
 const {current}=await read();
 assert.equal(current.version,1);assert.equal(current.body,'第二个窗口写的首稿');
});
test('P2 BF03: cancel or explicitly discard the first desk draft without publishing, retain a backup',async t=>{
 const {page,host,oldTask}=await firstBriefFixture(t);
 const click=name=>page.getByRole('button',{name,exact:true}).first().click();
 const read=async()=> (await (await page.request.get(host.origin+'/api/tasks/'+oldTask.id+'/brief')).json());
 await openLegacyDesk(page,host,oldTask);
 await page.locator('[name=briefBody]').fill('尚未正式保存的第一稿');
 await click('编辑选项');await click('修改说明与提供者');
 await page.getByLabel('修改说明',{exact:true}).fill('核对措辞');
 await page.getByLabel('原文提供者',{exact:true}).fill('试点门店');await click('返回编辑');
 await assertEventually(async()=> (await read()).draft?.reason==='核对措辞');
 await click('编辑选项');await click('放弃本人稿');
 await page.getByRole('dialog',{name:'放弃本人稿'}).waitFor({timeout:1800});
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('[name=briefBody]').inputValue(),'尚未正式保存的第一稿');
 await click('编辑选项');await click('放弃本人稿');await click('确认放弃');
 await assertEventually(async()=> (await read()).draft?.body==='');
 assert.equal((await read()).current,null);
 await page.getByRole('button',{name:'写下工作要求'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'继续写'}).count(),0);
 await click('更多操作');await click('版本与记录');await page.getByText('保留的本人稿副本').click();
 await page.getByText('尚未正式保存的第一稿',{exact:true}).waitFor();
 const snapshot=page.getByRole('dialog',{name:'版本与记录'}).locator('details[open]');
 assert.match(await snapshot.innerText(),/放弃前的本人稿.*首稿/);
 await click('恢复到本人稿，保留现稿副本');
 assert.equal(await page.locator('[name=briefBody]').inputValue(),'尚未正式保存的第一稿');
 await assertEventually(async()=> (await read()).draft?.body==='尚未正式保存的第一稿');
 const restored=await read();assert.equal(restored.current,null);
 assert.equal(restored.draft.providedBy,'试点门店');assert.equal(restored.draft.reason,'核对措辞');
});
test('BF03: explicitly discarding a schema6 Task first draft clears its temporary refs and metadata while preserving the backup',async t=>{
 const {page,host,oldTask}=await firstBriefFixture(t);
 await page.goto(host.origin+`/tasks/${oldTask.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 准备丢弃的首稿');await page.locator('.aw-more > summary').filter({hasText:'更多信息'}).click();await page.locator('[name=briefReason]').fill('准备丢弃的修改说明');await page.locator('.brief-editor-reference > summary').click();await page.getByRole('button',{name:'添加临时说明或链接',exact:true}).click();await page.locator('dialog [name=title]').fill('准备丢弃的临时选材');await page.getByRole('button',{name:'加入未提交稿',exact:true}).click();await page.getByText('更多操作',{exact:true}).click();await page.getByRole('button',{name:'明确丢弃编辑稿',exact:true}).click();await page.getByRole('button',{name:'确认丢弃当前修改',exact:true}).click();await assertEventually(async()=>{const v=(await(await page.request.get(host.origin+`/api/tasks/${oldTask.id}/brief`)).json());return v.draft?.body==='';});const after=(await(await page.request.get(host.origin+`/api/tasks/${oldTask.id}/brief`)).json());assert.equal(after.current,null);assert.deepEqual(after.draft.references,[]);assert.equal(after.draft.reason,'');await page.getByRole('button',{name:'完整版本记录',exact:true}).click();await page.getByRole('button',{name:/明确丢弃前保留的编辑稿/}).click();await page.locator('dialog').last().getByText('# 准备丢弃的首稿',{exact:true}).waitFor();
});

test('BF04: import and old-version restore keep their opening baseline and preserve a rejected candidate when another save arrives',async t=>{
 for(const mode of ['import','restore'])await t.test(mode,async sub=>{
  const {page,host,caseId,post}=await seedI03(await fixture(sub));const original='# 弹窗打开时的准确原文A',incoming='# 导入的完整候选I',other='# 弹窗期间到达的新保存B';const task=(await post('/api/tasks',{caseId,name:'弹窗基准任务',initialBrief:{body:original,references:[],providedBy:''}})).item,path=`/api/tasks/${task.id}/brief`;
  await page.goto(host.origin+`/tasks/${task.id}`);if(mode==='import'){await page.getByRole('button',{name:'粘贴外部全文',exact:true}).click();await page.locator('[name=externalBriefBody]').fill(incoming);}else await page.getByRole('button',{name:'回填到编辑稿',exact:true}).click();
  const v=(await(await page.request.get(host.origin+path)).json()),d=await post(path+'/draft',{expectedDraftRevision:v.draft?.revision??0,baseTaskRevision:v.item.revision,baseVersion:v.current.version,body:other,references:[],reason:'',providedBy:''});await post(path+'/save',{expectedRevision:v.item.revision,expectedVersion:v.current.version,draftRevision:d.draft.revision});
  const checkbox=page.locator('dialog input[type=checkbox]');if(await checkbox.count())await checkbox.check();await page.getByRole('button',{name:mode==='import'?'导入到编辑稿 · 不保存':'回填到编辑稿 · 不保存',exact:true}).click();await page.locator('dialog [role=alert]').waitFor();
  const saved=(await(await page.request.get(host.origin+path)).json());assert.equal(saved.current.version,2);assert.equal(saved.current.body,other);assert.equal(saved.draft.body,other);if(mode==='import'){assert.equal(await page.locator('[name=externalBriefBody]').inputValue(),incoming);assert.equal(await page.locator('#brief-full-body').inputValue(),original);}
  await page.getByRole('button',{name:'关闭弹窗',exact:true}).click();await page.getByRole('button',{name:'完整版本记录',exact:true}).click();await page.getByRole('button',{name:/基准变化时保留的未采用候选/}).click();await page.locator('dialog').last().getByText(mode==='import'?incoming:original,{exact:true}).waitFor();
 });
});

test('BF05: an older read cannot roll the same-Task private draft backwards after a newer autosave ACK',async t=>{
 const {page,host,task}=await seedI03(await fixture(t)),path=`/api/tasks/${task.id}/brief`;await page.goto(host.origin+`/tasks/${task.id}`);await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 已保存A');let release,entered,finished;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r),done=new Promise(r=>finished=r);
 await page.route('**'+path,async route=>{const response=await route.fetch();entered();await gate;await route.fulfill({response});finished();},{times:1});await page.getByRole('button',{name:'保存新版本',exact:true}).click();await started;await page.getByTestId('brief-saved-body').getByRole('heading',{name:'已保存A',exact:true}).waitFor();await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 较新的私有稿B');await assertEventually(async()=>{const v=(await(await page.request.get(host.origin+path)).json());return v.draft?.body==='# 较新的私有稿B';});await assertEventually(()=>page.getByRole('button',{name:'保存新版本',exact:true}).isEnabled());
 await page.evaluate(()=>{window.briefSeenConflicts=[];window.briefObserver=new MutationObserver(()=>{const text=document.querySelector('.brief-draft-notice')?.textContent??'';if(text.includes('保存基准已有变化'))window.briefSeenConflicts.push(text);});window.briefObserver.observe(document.querySelector('.task-main-column'),{subtree:true,childList:true,characterData:true});});release();await done;await page.waitForTimeout(900);assert.deepEqual(await page.evaluate(()=>{window.briefObserver.disconnect();return window.briefSeenConflicts;}),[],'delayed old GET must not create a false conflict or replace the newer private draft');assert.equal(await page.getByRole('textbox',{name:'Markdown 说明书全文'}).inputValue(),'# 较新的私有稿B');
});

test('BF06: leaving Task revokes pending import, restore and discard adoption before the same editor is reopened',async t=>{
 for(const mode of ['import','restore','restore-read','discard'])await t.test(mode,async sub=>{
  const {page,host,caseId,post}=await seedI03(await fixture(sub));const task=(await post('/api/tasks',{caseId,name:'离开撤销采用',initialBrief:{body:'# 原保存文A',references:[],providedBy:''}})).item,path=`/api/tasks/${task.id}/brief`;
  await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:task.name,exact:true}).click();
  if(mode==='import'){await page.getByRole('button',{name:'粘贴外部全文',exact:true}).click();await page.locator('[name=externalBriefBody]').fill('# 已取消弹窗候选I');}
  else if(mode.startsWith('restore'))await page.getByRole('button',{name:'回填到编辑稿',exact:true}).click();
  else{await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByText('更多操作',{exact:true}).click();await page.getByRole('button',{name:'明确丢弃编辑稿',exact:true}).click();}
  let release,entered,finished;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r),done=new Promise(r=>finished=r);sub.after(()=>release?.());
  await page.route('**'+path+(mode==='restore-read'?'/versions/1':''),async route=>{try{const response=await route.fetch();entered();await gate;try{await route.fulfill({response});}catch{/* A cancelled read is allowed to abort transport. */}}finally{finished();}},{times:1});
  await page.getByRole('button',{name:mode==='import'?'导入到编辑稿 · 不保存':mode.startsWith('restore')?'回填到编辑稿 · 不保存':'确认丢弃当前修改',exact:true}).click();await started;
  await page.goBack();await page.waitForURL(host.origin+'/tasks');await page.getByRole('button',{name:task.name,exact:true}).click();await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 返回后新写但尚未自动保存的B');await page.getByRole('button',{name:'退出编辑，保留稿',exact:true}).click();
  const local=()=>page.evaluate(({w,id})=>Object.keys(localStorage).filter(k=>k.startsWith(`aurora.brief.${w}.${id}.`)&&k.endsWith('.editor')).map(k=>JSON.parse(localStorage.getItem(k))),{w:task.workspaceId,id:task.id});assert.equal((await local())[0].body,'# 返回后新写但尚未自动保存的B');release();await done;await page.waitForTimeout(150);
  assert.equal((await local())[0].body,'# 返回后新写但尚未自动保存的B','a cancelled old adoption must never write the reopened editor cache');await page.reload();await page.getByRole('button',{name:'继续编辑稿',exact:true}).click();assert.equal(await page.getByRole('textbox',{name:'Markdown 说明书全文'}).inputValue(),'# 返回后新写但尚未自动保存的B');assert.equal((await(await page.request.get(host.origin+path)).json()).current.version,1);
 });
});

test('BF07: a draft ACK after leaving Task keeps the exact pending receipt and cannot start a new formal save',async t=>{
 const {page,host,task}=await seedI03(await fixture(t)),path=`/api/tasks/${task.id}/brief`;await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:task.name,exact:true}).click();await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 离开前明确保存的稿');
 let release,entered,finished;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r),done=new Promise(r=>finished=r);t.after(()=>release?.());await page.route('**'+path+'/draft',async route=>{try{const response=await route.fetch();entered();await gate;await route.fulfill({response});}finally{finished();}},{times:1});
 await page.getByRole('button',{name:'保存新版本',exact:true}).click();await started;await page.goBack();await page.waitForURL(host.origin+'/tasks');release();await done;await page.waitForTimeout(200);
 const pending=await page.evaluate(({w,id})=>Object.keys(localStorage).filter(k=>k.startsWith(`aurora.brief.${w}.${id}.`)&&k.endsWith('.pending')).map(k=>JSON.parse(localStorage.getItem(k))).filter(Boolean),{w:task.workspaceId,id:task.id});assert.equal(pending.length,1,'an unmounted writer cannot clear the pending request');assert.equal(pending[0].input.body,'# 离开前明确保存的稿');const view=(await(await page.request.get(host.origin+path)).json());assert.equal(view.current.version,1,'leaving cancels any new command after the in-flight draft write');assert.equal(view.draft.body,'# 离开前明确保存的稿');await page.getByRole('button',{name:task.name,exact:true}).click();await page.getByText('原保存结果待核对，正文、选材与原请求已保全。',{exact:true}).waitFor();await page.getByRole('button',{name:'核对说明书原结果',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'离开前明确保存的稿',exact:true}).waitFor();assert.equal((await(await page.request.get(host.origin+path)).json()).current.version,2);
});

test('BF08: leaving during explicit baseline review cannot rebase or back up over the reopened local draft',async t=>{
 const {page,host,task,post}=await seedI03(await fixture(t)),path=`/api/tasks/${task.id}/brief`;await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:task.name,exact:true}).click();await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 原本我的稿A');await assertEventually(async()=>((await(await page.request.get(host.origin+path)).json()).draft?.body)==='# 原本我的稿A');
 const v=(await(await page.request.get(host.origin+path)).json()),d=await post(path+'/draft',{expectedDraftRevision:v.draft.revision,baseTaskRevision:v.item.revision,baseVersion:v.current.version,body:'# 核对的保存版C',references:[],reason:'',providedBy:''});await post(path+'/save',{expectedRevision:v.item.revision,expectedVersion:v.current.version,draftRevision:d.draft.revision});await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByText('核对保存版、Host 草稿与我的编辑稿',{exact:true}).click();await page.locator('.brief-compare-copy').getByText('# 核对的保存版C',{exact:true}).first().waitFor();
 let release,entered,finished;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r),done=new Promise(r=>finished=r);t.after(()=>release?.());await page.route('**'+path,async route=>{try{const response=await route.fetch();entered();await gate;try{await route.fulfill({response});}catch{/* Read transport may be cancelled on unmount. */}}finally{finished();}},{times:1});await page.getByRole('button',{name:'已核对，以当前基准继续我的稿件',exact:true}).click();await started;await page.goBack();await page.waitForURL(host.origin+'/tasks');await page.getByRole('button',{name:task.name,exact:true}).click();await page.getByRole('button',{name:'继续编辑稿',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 返回后新稿B');await page.getByRole('button',{name:'退出编辑，保留稿',exact:true}).click();
 const local=()=>page.evaluate(({w,id})=>Object.keys(localStorage).filter(k=>k.startsWith(`aurora.brief.${w}.${id}.`)&&(k.endsWith('.editor')||k.endsWith('.backups'))).map(k=>[k,localStorage.getItem(k)]).sort(),{w:task.workspaceId,id:task.id});const before=await local();release();await done;await page.waitForTimeout(150);assert.deepEqual(await local(),before,'unmounted review cannot alter editor baselines, body or backup history');await page.reload();await page.getByRole('button',{name:'继续编辑稿',exact:true}).click();assert.equal(await page.getByRole('textbox',{name:'Markdown 说明书全文'}).inputValue(),'# 返回后新稿B');assert.match(await page.locator('.brief-draft-notice').innerText(),/编辑稿基于 v1/);assert.equal((await(await page.request.get(host.origin+path)).json()).current.version,2);
});

async function handoffFixture(t){
 const f=await fixture(t,{colorScheme:'light'}),{page}=f;await f.createCase('华东门店体验升级');await page.getByRole('button',{name:'新建任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('梳理门店到店体验的关键阻碍');await page.locator('dialog details summary').click();await page.locator('dialog [name=owner]').fill('林悦');await page.locator('dialog [name=initialBriefBody]').fill('# 工作要求\n\n调查门店到店体验，交付原始证据和优先改进建议。\n\n## 验收\n\n核对每项建议的证据、适用范围与未知。');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/\/tasks\/[0-9a-f-]{36}$/);const id=page.url().split('/').at(-1);await page.getByRole('button',{name:'外发与进展',exact:true}).click();await page.getByRole('button',{name:'外发任务',exact:true}).waitFor();return {...f,id};
}
const handoffPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
async function prepareHandoff(f,{file=false,kind='initial'}={}){
 const {page}=f;
 await page.getByRole('button',{name:kind==='initial'?'外发任务':'核对并交接新版要求',exact:true}).click();
 await chooseDispatch(page,'manual');
 if(file){
  await page.getByRole('button',{name:'＋ 添加材料'}).click();
  await page.locator('dialog[open] input[type=file]').setInputFiles({name:'调研原件.png',mimeType:'image/png',buffer:handoffPng});
  await page.locator('dialog dialog label').filter({hasText:'调研原件.png'}).locator('input:checked').waitFor();
  await page.getByRole('button',{name:'确定',exact:true}).click();
 }
}
async function transferAndRead(page){
 await transfer(page);
 await page.locator('.handoff-card').last().getByRole('button',{name:'查看交接版',exact:true}).click();
}
async function manualFact(f,kind,hIndex=0){const {page}=f;if(hIndex===0)await page.getByRole('button',{name:'登记反馈',exact:true}).click();else await page.locator('.handoff-card').nth(hIndex).getByRole('button',{name:'登记手工交接与进展',exact:true}).click();await page.locator('[name=manualFactKind]').selectOption(kind);await page.locator('[name=manualFactEvidence]').fill(`合成事实核验：${kind}；仅人工登记，不代表真实渠道。`);if(kind==='sent'||kind==='resend')await page.locator('[name=materialsProvided]').check();await page.getByRole('button',{name:'记录这一事实',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.waitForFunction(()=>!document.querySelector('.collaboration-panel .handoff-card button[disabled]'));}

test('browser MARKET: retired channels stay absent across widths and local preparation remains available',async t=>{
 const {page,host,id}=await handoffFixture(t),writes=[];
 page.on('request',r=>{if(r.method()==='POST'&&/agent-mail|market|deliveries|my-devices/.test(r.url()))writes.push(r.url());});
 await page.getByRole('button',{name:'外发任务',exact:true}).click();
 for(const width of [1440,1024,390]){
  await page.setViewportSize({width,height:844});
  await chooseDispatch(page,'email');
  assert.deepEqual(await page.getByRole('group',{name:'外发方式'}).getByRole('button').allTextContents(),['邮件外发','人工交接']);
  assert(await page.getByRole('button',{name:'预览邮件'}).isDisabled());
  await chooseDispatch(page,'manual');
  const dialog=page.locator('dialog[open]');
  assert.doesNotMatch(await dialog.innerText(),/定向安排|开放领取|任务市场|自动接单/);
  assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 }
 await preparePacket(page);
 const v=await(await page.request.get(host.origin+'/api/tasks/'+id+'/collaboration')).json();
 assert.deepEqual(v.facts,[]);assert.deepEqual(v.handoffs,[]);
 await page.goto(host.origin+'/settings');
 await page.getByText('外部协作',{exact:true}).first().click();
 assert.equal(await page.getByRole('button',{name:'检查市场连接'}).count(),0);
 assert.deepEqual(writes,[]);
});

test('browser I04H: real confirmation, original file, manual stages, reopen and exact screenshot matrix',async t=>{
 const f=await handoffFixture(t),{page,host,id,shot}=f;assert.equal(await page.locator('.task-side-column .card-header h2').first().innerText(),'任务管理信息');await shot('h01-dispatch-empty-1440-light');await prepareHandoff(f,{file:true});await page.locator('dialog .dialog-body').evaluate(el=>el.scrollTo(0,0));await shot('h02-confirmation-1440-light',{fullPage:false});await transferAndRead(page);await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();await page.getByRole('link',{name:'下载准确原件',exact:true}).waitFor();const originalDownload=page.waitForEvent('download');await page.getByRole('link',{name:'下载准确原件',exact:true}).click();assert.deepEqual(readFileSync(await(await originalDownload).path()),handoffPng);await shot('h03-exact-materials-drawer',{fullPage:false});
 const view=()=>page.request.get(host.origin+`/api/tasks/${id}/collaboration`).then(r=>r.json()),before=await view();assert.equal(before.handoffs.length,1);assert.equal(before.currentHandoffId,before.handoffs[0].id);assert.equal(before.facts.length,1);
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);await page.getByRole('button',{name:'复制准确材料',exact:true}).click();await page.waitForFunction(async id=>(await(await fetch(`/api/tasks/${id}/collaboration`)).json()).facts.length===2,id);assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/工作要求/);const download=page.waitForEvent('download');await page.getByRole('button',{name:'导出 Markdown 材料',exact:true}).click();const md=await download;assert.match(md.suggestedFilename(),/handoff-1\.md$/);await page.waitForFunction(async id=>(await(await fetch(`/api/tasks/${id}/collaboration`)).json()).facts.length===3,id);assert.deepEqual((await view()).facts.map(f=>f.kind),['sent','copied','exported']);assert.equal((await view()).currentHandoffId,before.currentHandoffId);await page.getByRole('button',{name:'关闭详情',exact:true}).click();
 for(const kind of ['received','accepted','started'])await manualFact(f,kind);let current=await view();assert.equal(current.item.status,'running');assert.equal(current.currentHandoffId,before.handoffs[0].id);assert.equal(current.adoptedHandoffId,before.handoffs[0].id);assert.equal(await page.getByRole('button',{name:'整理项目归属',exact:true}).count(),0);
 await page.reload();await page.getByText('已确认外部执行中',{exact:true}).first().waitFor();assert.equal((await view()).handoffs[0].id,before.handoffs[0].id);assert.equal(await page.locator('.task-local-external').count(),0,'E has one local/external status block');await shot('h04-manual-running-1440-light',{fullPage:false});
 await page.setViewportSize({width:1024,height:1000});await shot('h05-manual-running-1024-light',{fullPage:false});await page.setViewportSize({width:390,height:900});await shot('h06-manual-running-390-light',{fullPage:false});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.getByRole('button',{name:'外观',exact:true}).click();await page.locator('dialog select').selectOption('dark');await page.getByRole('button',{name:'应用外观',exact:true}).click();await shot('h07-manual-running-390-dark',{fullPage:false});await page.getByRole('button',{name:'登记反馈',exact:true}).first().click();await shot('h08-manual-fact-390-dark',{fullPage:false});await page.keyboard.press('Escape');await page.locator('dialog').waitFor({state:'hidden'});assert.equal(await page.getByRole('button',{name:'登记反馈',exact:true}).first().evaluate(e=>e===document.activeElement),true);
 await page.setViewportSize({width:1440,height:1000});await shot('h09-manual-running-1440-dark',{fullPage:false});
});

test('browser I04H: saved v2, proposed exact requirements, explicit adoption and independent stop/clarification requests',async t=>{
 const f=await handoffFixture(t),{page,host,id,shot}=f;await prepareHandoff(f);await transferAndRead(page);await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();await page.getByRole('button',{name:'关闭详情',exact:true}).click();for(const k of ['accepted','started'])await manualFact(f,k);
 await page.getByRole('button',{name:'任务说明书',exact:true}).click();await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.locator('[name=briefBody]').fill('# 新版要求\n\n交付门店研究与会员体验的对照证据。\n\n## 验收\n\n核对采样范围与未知；仅明确采用后按新版工作。');await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.locator('[data-testid=brief-saved-body]').getByText('新版要求',{exact:true}).waitFor();await page.getByRole('button',{name:'外发与进展',exact:true}).click();await prepareHandoff(f,{kind:'update'});await transferAndRead(page);await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();await page.getByRole('button',{name:'关闭详情',exact:true}).click();await page.locator('.handoff-card').nth(1).waitFor();
 const read=()=>page.request.get(host.origin+`/api/tasks/${id}/collaboration`).then(r=>r.json());let v=await read();const first=v.currentHandoffId,second=v.handoffs[1].id;assert.equal(v.adoptedHandoffId,first);assert.equal(v.currentHandoffId,first);assert.equal(v.adoptedHandoffId,first);assert.deepEqual(await page.locator('.task-side-column .collaboration-versions button').allTextContents(),['v2','v2','v1']);
 if(process.env.AURORA_DISPATCH_EVIDENCE)await page.screenshot({path:process.env.AURORA_DISPATCH_EVIDENCE+'/adoption.png'});
 await shot('h10-v2-sent-old-adoption');await manualFact(f,'adopted',1);v=await read();assert.equal(v.currentHandoffId,second);assert.equal(v.adoptedHandoffId,second);assert.equal(v.item.status,'queued');await manualFact(f,'started');
 await page.getByRole('button',{name:'请求外部停止',exact:true}).click();await page.locator('[name=collaborationMessage]').fill('核对阶段安排，请对方确认停止原委托并处置旧访问。');await page.locator('[name=requestAlreadySent]').check();await page.getByRole('button',{name:'登记已手工发出请求',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});v=await read();assert.equal(v.item.status,'running');assert.equal(v.handoffs[1].state.external,'running');assert.equal(v.requests[0].state,'sent');await shot('h11-stop-request-not-confirmation');
 await page.getByRole('button',{name:'记录澄清 / 阻塞',exact:true}).click();await page.locator('[name=collaborationMessage]').fill('请说明证据中尚未知的适用范围。');await page.getByRole('button',{name:'保留未发请求',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.reload();await page.getByText('请说明证据中尚未知的适用范围。',{exact:true}).waitFor();v=await read();assert.equal(v.requests.length,2);assert.equal(v.requests.find(r=>r.kind==='clarification').state,'prepared');
 await page.getByRole('button',{name:'处理此请求',exact:true}).last().click();await page.getByRole('button',{name:'记录此动作',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.getByRole('button',{name:'处理此请求',exact:true}).last().click();await page.locator('[name=requestResponse]').fill('实际人工答复：采样范围与未知单独标注。');await page.locator('[name=requestOccurredAt]').fill('2026-12-01T00:00:00.000Z');await page.getByRole('button',{name:'记录此动作',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});await page.getByText('实际答复：实际人工答复：采样范围与未知单独标注。',{exact:true}).waitFor();await shot('h15-accurate-clarification-reply',{fullPage:false});v=await read();assert.equal(v.requests.find(r=>r.kind==='clarification').updates.at(-1).occurredAt,'2026-12-01T00:00:00.000Z');
 await page.getByRole('button',{name:'任务过程',exact:true}).click();await page.locator('dialog').getByRole('button',{name:'记录交接与协作',exact:true}).first().click();await page.getByRole('button',{name:'查看原准确交接',exact:true}).click();await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();await shot('h16-process-exact-handoff',{fullPage:false});await page.locator('dialog').last().getByRole('button',{name:'关闭详情',exact:true}).click();await page.locator('dialog').last().getByRole('button',{name:'关闭详情',exact:true}).click();
 await page.getByRole('button',{name:'任务说明书',exact:true}).click();await page.getByRole('button',{name:/交接 1 ·/}).waitFor();await page.getByRole('button',{name:/交接 2 ·/}).waitFor();
});

test('browser I04H: lost preparation ACK survives navigation/reopen and resolves the exact original without duplicate POST',async t=>{
 const f=await handoffFixture(t),{page,host,id}=f;await prepareHandoff(f);
 let posts=0,packetId;
 const root=host.origin+'/api/tasks/'+id+'/collaboration';
 await page.route(root+'/packets',async route=>{
  if(route.request().method()!=='POST')return route.continue();
  posts++;packetId=route.request().postDataJSON().operationId;
  const response=await route.fetch();assert.equal(response.status(),201);
  await route.abort('failed');
 });
 await page.getByRole('button',{name:'仅下载说明书'}).click();
 await page.locator('dialog[open]').getByRole('button',{name:'登记交接'}).waitFor();
 await page.goto(host.origin+'/cases');await page.goto(host.origin+'/tasks/'+id+'?tab=dispatch');
 await page.getByRole('button',{name:'登记交接'}).click();
 assert.equal(await page.getByRole('dialog',{name:'登记交接'}).getByRole('combobox').inputValue(),packetId);
 assert.equal(posts,1);
 const v=await(await page.request.get(root)).json();
 assert.deepEqual(v.handoffs,[]);assert.equal(v.currentHandoffId,null);assert.deepEqual(v.facts,[]);
 assert.deepEqual((await(await page.request.get(root+'/packets')).json()).items.map(x=>x.id),[packetId]);
});

test('browser I04H: missing actual bytes block preparation, ordinary draft survives cancel, and late preflight cannot reopen or send',async t=>{
 const f=await handoffFixture(t),{page,host,id,dataDir}=f;
 const button=name=>page.getByRole('button',{name,exact:true});
 await prepareHandoff(f);
 await button('指定回传邮箱').click();await page.getByLabel('回传邮箱',{exact:true}).fill('reply@example.test');
 await button('＋ 添加材料').click();
 await page.locator('dialog input[type=file]').setInputFiles({name:'调研原件.png',mimeType:'image/png',buffer:handoffPng});
 await page.getByRole('checkbox',{name:'调研原件.png'}).waitFor();await button('确定').click();
 const original=page.getByRole('link',{name:'核对原件'});
 const stored=(await original.getAttribute('href')).split('/').at(-2);
 assert.match(stored,/^[a-f0-9-]{36}$/);
 const filePath=join(dataDir,'contents',stored,'payload'),bytes=readFileSync(filePath);rmSync(filePath);
 await button('查看').click();await page.locator('dialog [role=alert]').first().waitFor();
 assert(await original.isVisible());
 const root=host.origin+'/api/tasks/'+id+'/collaboration';
 const result=page.waitForResponse(r=>r.url()===root+'/packets'&&r.request().method()==='POST');
 await button('导出交接包').click();assert.equal((await result).status(),409);
 assert.deepEqual((await(await page.request.get(root+'/packets')).json()).items,[]);
 writeFileSync(filePath,bytes);
 await page.keyboard.press('Escape');await button('外发任务').click();
 assert.equal(await page.getByLabel('回传邮箱',{exact:true}).inputValue(),'reply@example.test');
 assert.equal(await original.count(),0);
 let release,received;
 const gate=new Promise(r=>release=r),seen=new Promise(r=>received=r);
 await page.route(root+'/document',async route=>{
  const response=await route.fetch();received(response.status());await gate;
  try{await route.fulfill({response});}catch{/* closed preview */}
 });
 await button('查看').click();assert.equal(await seen,200);
 await page.keyboard.press('Escape');release();
 await page.locator('dialog').first().waitFor({state:'hidden'});
 await page.reload();await button('外发任务').waitFor();
 assert.equal(await page.locator('dialog').count(),0);
 assert.deepEqual((await(await page.request.get(root)).json()).handoffs,[]);
});

test('browser I04H: original file lost ACK is globally recoverable after reopen and is not silently attached or sent',async t=>{
 const f=await handoffFixture(t),{page,host,id}=f;await page.getByRole('button',{name:'外发任务',exact:true}).click();await chooseDispatch(page,'manual');await page.getByRole('button',{name:'＋ 添加材料'}).click();let uploads=0;await page.route('**/api/contents',async route=>{uploads++;await route.fetch();await route.abort('failed');});
 await page.locator('dialog input[type=file]').setInputFiles({name:'同一原件.bin',mimeType:'application/octet-stream',buffer:Buffer.from([0,255,10,13])});await page.locator('dialog dialog [role=alert]').waitFor();await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.goto(host.origin+'/cases');await page.getByRole('button',{name:/核对文件保全原请求 ·/}).click();await page.getByRole('button',{name:'核对文件保全原结果',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[aria-label="本任务交接待核结果"]'));assert.equal(uploads,1);await page.getByRole('button',{name:'外发任务',exact:true}).click();await page.getByRole('button',{name:'＋ 添加材料'}).click();
 const recovered=page.getByRole('checkbox',{name:'同一原件.bin'});
 assert(!await recovered.isChecked());await recovered.check();await page.getByRole('button',{name:'确定',exact:true}).click();
 await page.getByRole('button',{name:'导出交接包'}).click();
 await page.locator('dialog [role=alert]').first().waitFor();
 assert.deepEqual((await(await page.request.get(host.origin+'/api/tasks/'+id+'/collaboration/packets')).json()).items,[]);
 const view=await(await page.request.get(host.origin+`/api/tasks/${id}/collaboration`)).json();assert.equal(view.handoffs.length,0);assert.equal(view.facts.length,0);await page.keyboard.press('Escape');
});

test('browser I04H: semantic judgement and unsaved text are explicit, draft reopen restores neither authorization nor automatic handoff',async t=>{
 const f=await handoffFixture(t),{page,host,id,shot}=f;await page.getByRole('button',{name:'任务说明书',exact:true}).click();await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.locator('[name=briefBody]').fill('需要整理若干现场观察。');await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.locator('[data-testid=brief-saved-body]').getByText('需要整理若干现场观察。',{exact:true}).waitFor();await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.locator('[name=briefBody]').fill('未保存稿：交付新的观察证据；验收时核对范围。');await page.getByRole('button',{name:'外发与进展',exact:true}).click();await page.getByRole('button',{name:'外发任务',exact:true}).click();await chooseDispatch(page,'manual');
 const blocked=page.getByRole('button',{name:'复制说明书'});
 await page.getByText(/请先保存说明书修改/).waitFor();assert(await blocked.isDisabled());
 await shot('h12-unsaved-body-blocks-dispatch',{fullPage:false});
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'外发任务',exact:true}).click();
 await chooseDispatch(page,'manual');assert(await blocked.isDisabled());
 await page.keyboard.press('Escape');assert.equal((await(await page.request.get(host.origin+`/api/tasks/${id}/collaboration`)).json()).handoffs.length,0);
 await page.getByRole('button',{name:'任务说明书',exact:true}).click();assert.equal(await page.locator('[name=briefBody]').inputValue(),'未保存稿：交付新的观察证据；验收时核对范围。');
});

test('browser I04H: existing Case/Project edit forms show source-change guidance without a new approval flow',async t=>{
 const {page,createCase,shot}=await fixture(t,{colorScheme:'light'});await createCase('交接来源变化核对');await page.getByRole('button',{name:'编辑事项',exact:true}).click();await page.getByText('本地属性修订不会追改说明书、交接材料或任务日期。背景、范围或预期变化后，请核对本事项的在途任务，再决定是否修订并明确交接新版要求。',{exact:true}).waitFor();await shot('h13-case-source-change-guidance',{fullPage:false});await page.keyboard.press('Escape');
});

test('browser I04H review R3: accepted-before-start is one accurate state in list, kanban and detail',async t=>{
 const f=await handoffFixture(t),{page,host,id,shot}=f;await prepareHandoff(f);await transferAndRead(page);await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();await page.getByRole('button',{name:'关闭详情',exact:true}).click();for(const k of ['accepted'])await manualFact(f,k);await page.goto(host.origin+'/tasks');await page.locator(`tr[data-task-id="${id}"]`).waitFor();assert.equal(await page.locator(`tr[data-task-id="${id}"] .task-status`).innerText(),'已承接待开始');await shot('h17-accepted-state-list',{fullPage:false});await page.getByRole('button',{name:'任务看板',exact:true}).click();await page.locator('.task-kanban-card').first().waitFor();assert.equal(await page.locator(`[data-task-id="${id}"] .task-status`).innerText(),'已承接待开始');await page.locator(`[data-task-id="${id}"] .root-title`).click();await page.locator('.collaboration-panel .handoff-card').waitFor();assert.equal(await page.locator('.detail-labels .task-status').innerText(),'已承接待开始');
});

test('browser I04H review R4: invalid optional time never becomes corrupt pending storage, and both unfinished and valid time drafts reopen intact',async t=>{
 const f=await handoffFixture(t),{page,host,id,shot}=f;await prepareHandoff(f);await transferAndRead(page);await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();await page.getByRole('button',{name:'关闭详情',exact:true}).click();let posts=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith(`/api/tasks/${id}/collaboration/facts`))posts++;});
 async function open(){await page.getByRole('button',{name:'登记反馈',exact:true}).first().click();await page.locator('[name=manualFactKind]').selectOption('progress');}
 await open();await page.locator('[name=manualFactEvidence]').fill('输入不完整时间时保留的真实依据');await page.locator('[name=manualFactOccurredAt]').fill('yesterday');await page.getByRole('button',{name:'记录这一事实',exact:true}).click();await page.locator('dialog').getByText('请核对必填内容、完整日期和所选范围。当前输入已保留。',{exact:true}).waitFor();assert.equal(await page.getByText('本机草稿或原请求暂不可读，原数据保留，未自动重放。',{exact:true}).count(),0);assert.equal(posts,0);assert.equal(await page.locator('[aria-label="本任务交接待核结果"]').count(),0);await page.keyboard.press('Escape');await page.reload();await open();assert.equal(await page.locator('[name=manualFactOccurredAt]').inputValue(),'yesterday');await page.locator('[name=manualFactOccurredAt]').fill('2026-12-01T00:00:00.000Z');await page.keyboard.press('Escape');await open();assert.equal(await page.locator('[name=manualFactOccurredAt]').inputValue(),'2026-12-01T00:00:00.000Z');assert.equal(await page.locator('[name=manualFactEvidence]').inputValue(),'输入不完整时间时保留的真实依据');await page.getByRole('button',{name:'记录这一事实',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});assert.equal(posts,1);await shot('h18-time-validation-recovered',{fullPage:false});const v=await(await page.request.get(host.origin+`/api/tasks/${id}/collaboration`)).json();assert.equal(v.facts.at(-1).occurredAt,'2026-12-01T00:00:00.000Z');assert.equal(v.facts.at(-1).evidence,'输入不完整时间时保留的真实依据');
});

test('browser I04H review R5: answered and cancelled requests no longer claim to await handling',async t=>{
 const f=await handoffFixture(t),{page,host,id,shot}=f;
 await prepareHandoff(f);
 await transferAndRead(page);
 await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();
 await page.getByRole('button',{name:'关闭详情',exact:true}).click();
 async function create(message,sent){
  await page.getByRole('button',{name:'记录澄清 / 阻塞',exact:true}).click();
  await page.locator('[name=collaborationMessage]').fill(message);
  if(sent)await page.locator('[name=requestAlreadySent]').check();
  await page.getByRole('button',{name:sent?'登记已手工发出请求':'保留未发请求',exact:true}).click();
  await page.locator('dialog').waitFor({state:'hidden'});
  const card=page.locator('.collaboration-communication>article').filter({hasText:message});
  await card.getByText(sent?'已登记手工发送':'草稿未发送',{exact:true}).waitFor();
  return card;
 }
 const cancelled=await create('已经取消的原澄清请求',false);
 await cancelled.getByRole('button',{name:'处理此请求',exact:true}).click();
 await page.locator('[name=requestAction]').selectOption('cancel');
 await page.getByRole('button',{name:'记录此动作',exact:true}).click();
 await page.locator('dialog').waitFor({state:'hidden'});
 await cancelled.getByText('已取消未发请求',{exact:true}).waitFor();
 assert.doesNotMatch(await cancelled.innerText(),/等待对方处理|等待本地处理/);
 assert.equal(await cancelled.getByRole('button',{name:'处理此请求',exact:true}).count(),0);

 const answered=await create('已经答复的原澄清请求',true);
 await answered.getByRole('button',{name:'处理此请求',exact:true}).click();
 await page.locator('[name=requestResponse]').fill('已核对并记录这个准确问题的答复。');
 // Hold only the browser's follow-up GET; the real POST and SQLite commit still run.
 const path=`**/api/tasks/${id}/collaboration`;
 let answerPosts=0;
 page.on('request',r=>{if(r.method()==='POST'&&r.url().startsWith(host.origin+`/api/tasks/${id}/collaboration/requests/`))answerPosts++;});
 let release;
 const gate=new Promise(resolve=>release=resolve);
 await page.route(path,async route=>{await gate;await route.continue().catch(()=>{});});
 try{
  await Promise.all([
   page.waitForRequest(r=>r.method()==='GET'&&r.url()===host.origin+`/api/tasks/${id}/collaboration`),
   page.getByRole('button',{name:'记录此动作',exact:true}).click(),
  ]);
  await page.locator('dialog').waitFor({state:'hidden'});
  const saved=await(await page.request.get(host.origin+`/api/tasks/${id}/collaboration`)).json();
  const record=saved.requests.find(r=>r.message==='已经答复的原澄清请求');
  assert.equal(record.state,'answered');
  assert.equal(record.updates.at(-1).response,'已核对并记录这个准确问题的答复。');
  assert.equal(saved.requests.find(r=>r.message==='已经取消的原澄清请求').state,'cancelled');
  assert.equal(await answered.getByRole('button',{name:'处理此请求',exact:true}).isDisabled(),true);
  assert.match(await answered.innerText(),/等待对方处理/,'a held refresh must keep the earlier known sent snapshot');
 }finally{release();}
 // Dialog closure acknowledges the write, not completion of the separate view refresh.
 await answered.getByText('已记录答复',{exact:true}).waitFor();
 await answered.getByText('实际答复：已核对并记录这个准确问题的答复。',{exact:true}).waitFor();
 assert.doesNotMatch(await answered.innerText(),/等待对方处理|等待本地处理/);
 assert.equal(await answered.getByRole('button',{name:'处理此请求',exact:true}).count(),0);
 assert.equal(answerPosts,1);
 await page.unroute(path);
 await page.reload();
 await cancelled.getByText('已取消未发请求',{exact:true}).waitFor();
 await answered.getByText('已记录答复',{exact:true}).waitFor();
 for(const card of [cancelled,answered]){
  assert.doesNotMatch(await card.innerText(),/等待对方处理|等待本地处理/);
  assert.equal(await card.getByRole('button',{name:'处理此请求',exact:true}).count(),0);
 }
 assert.equal(answerPosts,1);
 await shot('h19-terminal-request-status',{fullPage:false});
});

test('browser TASK-ALIGN: independent Task, Brief and first Case association keep saved identity/origin after reload',async t=>{
 const f=await fixture(t),{page,host}=f;await page.goto(host.origin+'/tasks');
 await page.getByRole('button',{name:'新建任务',exact:true}).first().click();
 assert.equal(await page.locator('dialog [name=caseId]').inputValue(),'');
 await page.locator('dialog [name=name]').fill('TASK-ALIGN 独立行动');
 await page.locator('dialog details summary').click();await page.locator('dialog [name=owner]').fill('');
 await page.locator('dialog [name=initialBriefBody]').fill('# 原始要求\n交付结果和证据，验收核对原始材料。');
 await page.locator('dialog details summary').click();await f.shot('task-align-create-1440');
 await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/\/tasks\/[0-9a-f-]{36}$/);const url=page.url(),id=url.split('/').at(-1);
 await page.getByRole('heading',{name:'TASK-ALIGN 独立行动',exact:true}).waitFor();await page.reload();
 await page.getByText('独立任务 · 暂未关联 Case',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'整理项目归属',exact:true}).count(),0);
 await page.getByRole('button',{name:'终止未交接任务',exact:true}).click();await page.locator('dialog [name=reason]').fill('合成终止后恢复核验');await page.getByRole('button',{name:'确认终止任务',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.getByRole('button',{name:'恢复准备',exact:true}).click();await page.locator('dialog [name=reason]').fill('恢复独立任务准备');await page.getByRole('button',{name:'恢复到待完善',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
 const before=await(await page.request.get(host.origin+`/api/tasks/${id}/brief`)).json();assert.equal(before.item.caseId,null);assert.equal(before.item.owner,null);assert.equal(before.current.caseId,null);
 await f.shot('task-align-independent-1440');
 const caseId=await f.createCase('TASK-ALIGN 后补主 Case');await page.goto(url);
 await page.getByRole('button',{name:'关联 Case',exact:true}).click();await page.locator('dialog [name=caseId]').selectOption(caseId);await f.shot('task-align-associate-1440');
 await page.getByRole('button',{name:'确认关联',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.reload();
 await page.getByRole('heading',{name:'TASK-ALIGN 独立行动',exact:true}).waitFor();await page.getByRole('button',{name:'TASK-ALIGN 后补主 Case',exact:true}).waitFor();
 const after=await(await page.request.get(host.origin+`/api/tasks/${id}/brief`)).json();assert.equal(after.item.id,id);assert.equal(after.item.caseId,caseId);assert.equal(after.item.owner,null);assert.deepEqual(after.current,before.current);
 await f.shot('task-align-associated-1440');await page.setViewportSize({width:390,height:844});await f.shot('task-align-associated-390',{fullPage:false});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
});

test('browser TASK-ALIGN: lost independent create ACK resolves original operation once without inventing a Case',async t=>{
 const {page,host}=await fixture(t);let posts=0,operation;
 await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:'新建任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('独立任务待核');
 await page.route('**/api/tasks',async route=>{if(route.request().method()!=='POST')return route.continue();posts++;operation=route.request().postDataJSON();await route.fetch();await route.abort();});
 await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.getByRole('button',{name:'核对原保存结果',exact:true}).waitFor();assert.equal(operation.caseId,null);await page.unroute('**/api/tasks');
 await page.getByRole('button',{name:'核对原保存结果',exact:true}).click();await page.waitForURL(/\/tasks\/[0-9a-f-]{36}$/);await page.getByText('独立任务 · 暂未关联 Case',{exact:true}).waitFor();
 const data=await(await page.request.get(host.origin+'/api/tasks')).json(),management=await(await page.request.get(host.origin+'/api/management')).json();assert.equal(data.tasks.length,1);assert.equal(management.cases.length,0);assert.equal(posts,1);
});

test('browser TASK-ALIGN: independent Brief edits, actual file/manual handoff and historical exact reader stay usable',async t=>{
 const f=await fixture(t,{colorScheme:'light'}),{page,host}=f;await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:'新建任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('独立任务真实外发');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/\/tasks\/[0-9a-f-]{36}$/);const id=page.url().split('/').at(-1);f.id=id;
 await page.getByRole('button',{name:'编辑正文',exact:true}).click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill('# 独立要求\n交付原始证据和结论。验收核对原件与适用范围。');await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'独立要求',exact:true}).waitFor();await page.getByRole('button',{name:'外发与进展',exact:true}).click();await prepareHandoff(f,{file:true});await f.shot('task-align-manual-confirmation-1440',{fullPage:false});
 await transferAndRead(page);await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();const download=page.waitForEvent('download');await page.getByRole('link',{name:'下载准确原件',exact:true}).click();assert.deepEqual(readFileSync(await(await download).path()),handoffPng);await page.getByRole('button',{name:'关闭详情',exact:true}).click();
 const before=await(await page.request.get(host.origin+`/api/tasks/${id}/collaboration`)).json();assert.equal(before.item.caseId,null);assert.equal(before.handoffs[0].caseId,null);assert.equal(before.handoffs[0].briefVersion,2);await page.reload();await page.locator('.collaboration-panel .handoff-card').waitFor();assert.equal(await page.getByRole('button',{name:'关联 Case',exact:true}).count(),0);const after=await(await page.request.get(host.origin+`/api/tasks/${id}/collaboration`)).json();assert.deepEqual(after.handoffs,before.handoffs);assert.deepEqual(after.facts,before.facts);await f.shot('task-align-manual-sent-1440');
});

test('browser XF02/03: real Case planning saves, fact modal, exact old version, cancellation and narrow layout',async t=>{
 const {page,createCase,shot}=await fixture(t,{colorScheme:'light'});await createCase('提升新客 30 日复购');await page.getByRole('button',{name:'约定与节点',exact:true}).click();
 await page.getByRole('button',{name:'补充约定',exact:true}).click();await page.locator('dialog [name=content]').fill('目标：新客30日复购达到22%。\n共同边界：仅使用已获授权数据，保留原件。\n验收口径：对照实验结果与准确证据。');await page.locator('dialog [name=reason]').fill('首次明确共同约定');await shot('xf-agreement-modal');await page.getByRole('button',{name:'保存约定新版本',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});
 await page.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('确认首轮实验方案');await page.locator('dialog [name=dueDate]').fill('2026-12-18');await page.locator('dialog [name=note]').fill('由负责人核对实验范围、样本与证据，不按Task完成比例计算。');await shot('xf-node-modal');await page.getByRole('button',{name:'保存节点',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});await page.reload();await page.getByRole('button',{name:'确认首轮实验方案',exact:true}).waitFor();await shot('xf-case-planning');
 await page.getByRole('button',{name:'记录节点完成',exact:true}).click();await page.locator('dialog [name=reason]').fill('已核对首轮方案与实际证据；这是节点事实，不是交付验收。');await shot('xf-node-fact-modal');await page.getByRole('button',{name:'保存节点事实',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});await page.reload();assert.match(await page.locator('.case-plan-nodes').innerText(),/已人工确认完成/);
 await page.getByRole('button',{name:'修订约定',exact:true}).click();await page.locator('dialog [name=content]').fill('新的共同约定，旧准确版仍保留。');await page.locator('dialog [name=reason]').fill('明确修订边界');await page.getByRole('button',{name:'保存约定新版本',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});await page.getByRole('button',{name:'全部准确版本',exact:true}).click();await page.getByRole('button',{name:'查看 v1',exact:true}).click();assert.match(await page.locator('dialog').innerText(),/新客30日复购达到22%/);assert.doesNotMatch(await page.locator('dialog .body-copy').first().innerText(),/新的共同约定/);await shot('xf-exact-agreement-v1');await page.getByRole('button',{name:'关闭详情',exact:true}).click();
 await page.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('取消不会创建节点');await page.getByRole('button',{name:'取消',exact:true}).click();assert.equal(await page.getByRole('button',{name:'取消不会创建节点',exact:true}).count(),0);
 await page.getByRole('button',{name:'成果汇总',exact:true}).click();await page.getByText('尚无可列出的交付记录；各分区不可读状态单独保留。',{exact:true}).waitFor();assert.match(await page.locator('main').innerText(),/尚无可列出的交付记录/);const outcomes=await page.request.get(new URL(`/api/cases/${new URL(page.url()).pathname.split('/')[2]}/deliveries`,page.url()).href).then(r=>r.json());assert.equal(outcomes.contract,'aurora.case-deliveries/1');assert(outcomes.items.every(row=>row.state==='ready'&&row.deliveries.length===0));assert.equal(await page.getByRole('button',{name:'新建项目',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:/项目 \d/}).count(),0);
 await page.getByRole('button',{name:'约定与节点',exact:true}).click();await page.setViewportSize({width:390,height:844});await shot('xf-case-planning-narrow');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});


test('browser XF01/04/05: migrated duplicate sources and exact legacy Project/Brief/manual remain read-only and scoped',async t=>{
 const {page,host,shot}=await fixture(t,{colorScheme:'light'},dir=>installLegacyV10(dir));const f=legacyV10;
 await page.goto(host.origin+`/cases/${f.caseId}?tab=planning`);await page.getByText('多个不同来源保留各自准确版本，未替你选择当前Case约定。',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'补充约定',exact:true}).count(),1);assert.equal(await page.getByRole('button',{name:'阅读准确来源版',exact:true}).count(),2);await shot('xf-migrated-case-sources');
 await page.goto(host.origin+`/projects/${f.projectId}`);await page.getByText('Project模块已退役 · 历史只读',{exact:true}).waitFor();for(const name of ['编辑项目','结束项目','恢复项目','新建任务','组织已有任务','修订约定'])assert.equal(await page.getByRole('button',{name,exact:true}).count(),0);await page.getByRole('button',{name:'读取原约定准确版',exact:true}).click();assert.match(await page.locator('dialog').innerText(),/v2/);await page.getByRole('button',{name:'关闭详情',exact:true}).click();await shot('xf-historical-project');
 await page.goto(host.origin+`/tasks/${f.taskId}`);await page.getByRole('heading',{name:f.tables.tasks.find(t=>t.id===f.taskId).name,exact:true}).waitFor();await page.getByText('原Project历史来源',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'整理项目归属',exact:true}).count(),0);const detail=await(await page.request.get(host.origin+`/api/tasks/${f.taskId}`)).json();assert.equal(detail.item.projectId,f.projectId);const brief=await(await page.request.get(host.origin+`/api/tasks/${f.taskId}/brief`)).json();assert.equal(brief.current.references[0].kind,'agreement');assert.equal(brief.current.references[0].version,1);const handoff=await(await page.request.get(host.origin+`/api/tasks/${f.taskId}/collaboration/handoffs/${f.handoffId}`)).json();assert.deepEqual(handoff.handoff.snapshot,JSON.parse(f.tables.handoffs.find(h=>h.id===f.handoffId).snapshot_json));assert.equal(handoff.handoff.snapshot.brief.references[0].version,1);
});


test('browser XF04: Case agreement to Task Brief, actual file and manual keeps the originally selected exact version after reopening',async t=>{
 const f=await planningFixture(t,{colorScheme:'light'}),{page,post,id:caseId,host,shot}=f;const a=await post('planning',{action:'save_agreement',expectedVersion:0,content:'第一版Case准确边界：仅授权资料，保留证据。'});await page.reload();await page.getByRole('button',{name:'新建任务',exact:true}).click();await page.locator('dialog [name=name]').fill('按Case共同约定调查');await page.locator('dialog [name=initialBriefBody]').fill('# 工作要求\n交付原始证据及改进建议。\n## 验收\n核对准确证据与适用范围。');await page.locator('dialog details summary').click();await page.waitForFunction(()=>[...document.querySelectorAll('.brief-choice')].some(row=>row.textContent.includes('Case共同约定')&&row.querySelector('input')?.checked));await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/\/tasks\/[0-9a-f-]{36}$/);const id=new URL(page.url()).pathname.split('/').at(-1);await post('planning',{action:'save_agreement',expectedVersion:1,content:'第二版Case共同约定，不替换外发准确版。'});await page.reload();await page.getByRole('button',{name:'外发与进展',exact:true}).click();await prepareHandoff({...f,id},{file:true});await page.getByRole('button',{name:'＋ 调整材料'}).click();await page.getByRole('checkbox',{name:/共同约定/}).check();await page.getByRole('button',{name:'确定',exact:true}).click();await shot('xf-case-brief-manual-confirmation',{fullPage:false});await transferAndRead(page);await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();await shot('xf-case-brief-manual-exact-v1',{fullPage:false});await page.getByRole('button',{name:'关闭详情',exact:true}).click();await page.reload();const v=await(await page.request.get(host.origin+`/api/tasks/${id}/collaboration`)).json();const exact=await(await page.request.get(host.origin+`/api/tasks/${id}/collaboration/handoffs/${v.handoffs[0].id}`)).json();assert.equal(exact.handoff.snapshot.references[0].reference.kind,'case_agreement');assert.equal(exact.handoff.snapshot.references[0].record.content,a.record.content);assert.equal(exact.handoff.snapshot.contents.length,1);assert.equal(v.handoffs[0].state.send,'sent');
});

test('browser XF05/07: retired Project pending request is GET-only and retains raw original input when no receipt exists',async t=>{
 const {page,host}=await fixture(t,{},dir=>installLegacyV10(dir));const f=legacyV10,w=f.workspaceId,p=f.projectId,operationId=randomUUID(),key=`aurora.project-pending.${w}.${p}.${operationId}`,draft={version:1,workspaceId:w,projectId:p,action:'save_agreement',recordId:f.agreementId,recordVersion:2,revision:5,round:1,fields:{name:'',dueDate:'',note:'',content:'原始待核Project输入',reason:''},sourceKey:`aurora.project-draft.${w}.${p}.save_agreement.${f.agreementId}.v2.round1`,pending:{workspaceId:w,operationId,expectedRevision:5,expectedRound:1,action:'save_agreement',expectedVersion:2,content:'原始待核Project输入'}};
 await page.goto(host.origin+'/cases');await page.evaluate(({key,draft})=>localStorage.setItem(key,JSON.stringify(draft)),{key,draft});await page.reload();let posts=0;page.on('request',r=>{if(r.method()==='POST')posts++;});await page.getByRole('button',{name:'核对项目记录 · 共用约定',exact:true}).click();await page.getByText('Project模块已退役，原请求与输入保留。这里只读取原操作结果，不继续编辑或发送新请求。',{exact:true}).waitFor();assert.equal(await page.locator('dialog textarea').count(),0);await page.getByRole('button',{name:'核对原操作结果',exact:true}).click();await page.locator('dialog [role=alert]').waitFor();assert.equal(posts,0);assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),JSON.stringify(draft));
});
test('browser XF07: unreadable ordinary Case draft is preserved and blocks an untracked overwrite or POST',async t=>{
 const {page}=await planningFixture(t);await page.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('原草稿');await page.getByRole('button',{name:'取消',exact:true}).click();const key=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('aurora.case-plan-draft.')));await page.evaluate(key=>localStorage.setItem(key,'{unreadable-original'),key);let posts=0;page.on('request',r=>{if(r.method()==='POST')posts++;});await page.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('当前输入仍可复制');await page.getByRole('button',{name:'保存节点',exact:true}).click();await page.locator('dialog [role=alert]').waitFor();assert.equal(posts,0);assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),'{unreadable-original');
});
test('browser XF05 review: root Project recovery preserves original pending and ordinary bytes, including unknown fields and formatting',async t=>{
 const {page,host}=await fixture(t,{},dir=>installLegacyV10(dir));const f=legacyV10,w=f.workspaceId,id=f.projectId,operationId=randomUUID(),key=`aurora.draft.${w}.project.edit.${id}.pending`,sourceKey=`aurora.draft.${w}.project.edit.${id}.round.1:1`,fields={name:'保留原Project输入',background:'',expectedOutcome:'',scope:'原范围\r\n',expectedDelivery:'原交付',owner:'原负责人',dueDate:'2026-12-30',priority:'normal',reason:'',outcome:'completed'},draft={initial:fields,values:fields,revision:5,pending:{path:`/api/projects/${id}/update`,payload:{workspaceId:w,operationId,expectedRevision:5,name:fields.name}},context:'1:1',draftKey:sourceKey,untouchedExtra:{keep:'原始未知字段'}};
 const raw=JSON.stringify(draft,null,2)+'\n';await page.goto(host.origin+'/cases');await page.evaluate(({key,sourceKey,raw})=>{localStorage.setItem(key,raw);localStorage.setItem(sourceKey,raw);},{key,sourceKey,raw});await page.reload();await page.getByRole('button',{name:/核对编辑项目原结果/}).click();await page.getByRole('heading',{name:'原Project操作 · 历史核对',exact:true}).waitFor();assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw);let posts=0;page.on('request',r=>{if(r.method()==='POST')posts++;});await page.getByRole('button',{name:'核对原操作结果',exact:true}).click();await page.locator('dialog [role=alert]').waitFor();assert.equal(posts,0);assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw);assert.equal(await page.evaluate(key=>localStorage.getItem(key),sourceKey),raw);
});
test('browser XF05 review: retired Task organization recovery preserves original pending bytes and never POSTs',async t=>{
 const {page,host}=await fixture(t,{},dir=>installLegacyV10(dir));const f=legacyV10,w=f.workspaceId,id=f.taskId;await page.goto(host.origin+'/tasks');const root=(await(await page.request.get(host.origin+`/api/tasks/${id}`)).json()).item,operationId=randomUUID(),key=`aurora.task.pending.${w}.${operationId}`,values={name:root.name,owner:root.owner?.name??'',caseId:root.caseId,projectId:root.projectId,summary:root.summary,purpose:root.purpose,priority:root.priority,dueDate:root.dueDate??'',reason:''},original={path:`/api/tasks/${id}/organize`,payload:{workspaceId:w,operationId,expectedRevision:root.revision,projectId:null},mode:'organize',root,draft:{values,initial:values,revision:root.revision,ownerEdited:false,agreement:null,useAgreement:false,referenceEdited:false,decision:null,useDecision:false,followupOf:null},ordinaryKey:`aurora.task.draft.${w}.organize.${id}`,untouchedExtra:'原样保全'},raw=JSON.stringify(original,null,2)+'\n';await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw});await page.reload();let posts=0;page.on('request',r=>{if(r.method()==='POST')posts++;});await page.getByRole('button',{name:/核对任务原结果/}).click();await page.getByRole('heading',{name:'原Project整理请求 · 历史核对',exact:true}).waitFor();assert.equal(await page.locator('dialog select').count(),0);await page.getByRole('button',{name:'核对原保存结果',exact:true}).click();await page.locator('dialog [role=alert]').waitFor();assert.equal(posts,0);assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw);
});
test('browser XF07 review: old Case save ACK cannot delete a newer ordinary draft from another window',async t=>{
 const {page,context,id,view}=await planningFixture(t),other=await context.newPage();other.setDefaultTimeout(6000);await other.goto(page.url());for(const p of [page,other])await p.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('A正式节点');let release,entered;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);t.after(()=>release());await page.route(`**/api/cases/${id}/planning`,async route=>{if(route.request().method()!=='POST')return route.continue();const response=await route.fetch();entered();await gate;try{await route.fulfill({response});}catch{}});await page.getByRole('button',{name:'保存节点',exact:true}).click();await started;await other.locator('dialog [name=name]').fill('B较新未提交稿');await other.getByRole('button',{name:'取消',exact:true}).click();const key=await other.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('aurora.case-plan-draft.')));const raw=await other.evaluate(k=>localStorage.getItem(k),key);assert.match(raw,/B较新未提交稿/);release();await page.locator('dialog').waitFor({state:'detached'});assert.equal(await other.evaluate(k=>localStorage.getItem(k),key),raw);await other.reload();await other.getByRole('button',{name:'添加节点',exact:true}).click();assert.equal(await other.locator('dialog [name=name]').inputValue(),'B较新未提交稿');assert.equal((await view()).milestones.length,1);await other.close();
});
test('browser XF07 review: recovering original UNKNOWN cannot overwrite a newer ordinary Case draft on mount or receipt',async t=>{
 const {page,context,id,host}=await planningFixture(t),other=await context.newPage();other.setDefaultTimeout(6000);await other.goto(page.url());for(const p of [page,other])await p.getByRole('button',{name:'添加节点',exact:true}).click();await page.locator('dialog [name=name]').fill('A原待核稿');await page.route(`**/api/cases/${id}/planning`,async route=>{if(route.request().method()!=='POST')return route.continue();await route.fetch();await route.abort('failed');});await page.getByRole('button',{name:'保存节点',exact:true}).click();await page.getByRole('button',{name:'核对原操作',exact:true}).waitFor();await page.getByRole('button',{name:'稍后核对',exact:true}).click();await page.unroute(`**/api/cases/${id}/planning`);await other.locator('dialog [name=name]').fill('B后写保留稿');await other.getByRole('button',{name:'取消',exact:true}).click();const key=await other.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('aurora.case-plan-draft.'))),raw=await other.evaluate(k=>localStorage.getItem(k),key);await page.goto(host.origin+'/tasks');await page.getByRole('button',{name:'核对Case记录 · A原待核稿',exact:true}).click();await page.getByRole('button',{name:'核对原操作',exact:true}).waitFor();assert.equal(await other.evaluate(k=>localStorage.getItem(k),key),raw);await page.getByRole('button',{name:'核对原操作',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal(await other.evaluate(k=>localStorage.getItem(k),key),raw);await other.close();
});
test('browser XF08 review: the 1024 Case planning region stacks agreement/history above nodes like confirmed04',async t=>{
 const {page,shot}=await planningFixture(t,{viewport:{width:1024,height:900},colorScheme:'light'});const main=await page.locator('.case-planning-grid>div').boundingBox(),aside=await page.locator('.case-planning-grid>aside').boundingBox();assert.ok(Math.abs(aside.x-main.x)<1&&aside.y>=main.y+main.height-1,'confirmed04 stacks the planning region at <=1100px');await shot('xf-planning-1024-light');
});


test('browser XF05 review: a committed old Project receipt cannot delete a newer ordinary Project draft',async t=>{
 for(const kind of ['record','root'])await t.test(kind,async sub=>{
  const f=legacyV10,{page,host}=await fixture(sub,{},dir=>{installLegacyV10(dir);const db=new DatabaseSync(join(dir,'aurora.sqlite'));try{const ts=db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger' AND tbl_name='root_operations'").all();for(const x of ts)db.exec(`DROP TRIGGER "${x.name}"`);db.prepare('UPDATE root_operations SET actor_id=? WHERE id IN (?,?)').run(`local:${userInfo().uid}`,f.inputs.agreement.operationId,f.inputs.project.operationId);for(const x of ts)db.exec(x.sql);}finally{db.close();}});await page.goto(host.origin+'/cases');
  let key,sourceKey,draft,newer;
  if(kind==='record'){const op=f.inputs.agreement.operationId;key=`aurora.project-pending.${f.workspaceId}.${f.projectId}.${op}`;sourceKey=`aurora.project-draft.${f.workspaceId}.${f.projectId}.save_agreement.${f.agreementId}.v1.round1`;draft={version:1,workspaceId:f.workspaceId,projectId:f.projectId,action:'save_agreement',recordId:f.agreementId,recordVersion:1,revision:3,round:1,fields:{name:'',dueDate:'',note:'',content:f.inputs.agreement.content,reason:''},sourceKey,pending:{workspaceId:f.workspaceId,operationId:op,expectedRevision:3,expectedRound:1,action:'save_agreement',expectedVersion:1,content:f.inputs.agreement.content}};newer={...draft,pending:null,fields:{...draft.fields,content:'B后写Project约定草稿'},opaqueOriginal:'保留原文'};}
  else{const fields={name:f.inputs.project.name,background:'',expectedOutcome:'',scope:'',expectedDelivery:'',owner:'',dueDate:'',priority:'normal',reason:'',outcome:'completed'};key=`aurora.draft.${f.workspaceId}.project.create.${f.caseId}.pending`;sourceKey=`aurora.draft.${f.workspaceId}.project.create.${f.caseId}.round.0:1`;draft={initial:fields,values:fields,revision:0,pending:{path:'/api/projects',payload:f.inputs.project},context:'0:1',draftKey:sourceKey};newer={...draft,pending:null,values:{...fields,name:'B后写Project新建草稿'},opaqueOriginal:'保留原文'};}
  const raw=JSON.stringify(newer,null,2)+'\n';await page.evaluate(({key,sourceKey,draft,raw})=>{localStorage.setItem(key,JSON.stringify(draft));localStorage.setItem(sourceKey,raw);},{key,sourceKey,draft,raw});await page.reload();await page.getByRole('button',{name:kind==='record'?'核对项目记录 · 共用约定':/核对新建项目原结果/,...(kind==='record'?{exact:true}:{})}).click();assert.equal(await page.evaluate(k=>localStorage.getItem(k),sourceKey),raw);let posts=0;page.on('request',r=>{if(r.method()==='POST')posts++;});await page.getByRole('button',{name:'核对原操作结果',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal(posts,0);assert.equal(await page.evaluate(k=>localStorage.getItem(k),sourceKey),raw);
 });
});
