import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {copyFileSync,renameSync,mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {startDesk} from '../../src/server/workbuddy-browser.ts';
import {openWorkBuddy} from '../../src/server/workbuddy-runtime.ts';
import {buildPackage} from '../../scripts/package-workbuddy.mjs';
import {generation} from '../../src/server/workspace-generation.ts';

test('WB-G Finder setup UI, guided waiting, safe handover, backup preview and mixed refusal',async t=>{
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wbg-browser-')));
 const base=join(home,'profile'),desktop=join(home,'desktop'),source=join(home,'program');
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const servers=[],errors=[];
 t.after(async()=>{await browser.close();for(const s of servers)s.close();rmSync(home,{recursive:true,force:true});});
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(6500);p.on('pageerror',err=>errors.push(err.message));
 const load=async(options={})=>{
  const s=await startDesk(base,{mode:'desk',ref:randomUUID(),text:'',date:''},undefined,{desktop,...options});
  servers.push(s);await p.goto(s.url);
 };
 const click=async name=>{await p.getByRole('button',{name,exact:true}).first().click();await p.locator('body:not([aria-busy])').waitFor();};
 const see=s=>p.getByText(s,{exact:true}).first().waitFor();
 const shot=async name=>{if(process.env.WB_G_SHOTS)await p.screenshot({path:join(process.env.WB_G_SHOTS,name+'.png')});};
 try{
  await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE,/* v1.1 */ false);await load({source});
  await see('为 WorkBuddy 添加 Aurora');await shot('install');
  await click('安装并连接 WorkBuddy');await see('等待连接');await shot('waiting');
  await click('检查连接');await see('等待连接');
  const config=JSON.parse(await p.locator('textarea').inputValue());
  assert.deepEqual(Object.keys(config.mcpServers),['aurora']);
  await p.getByText('更新与卸载').click();await click('卸载本机组件');await click('确认卸载');await see('为 WorkBuddy 添加 Aurora');
  const desktopHost=openWorkBuddy(desktop);
  try{
   await load();await click('打开本机空间');await see('发现已有 Aurora 工作空间');await shot('choose');
   await click('使用现有空间');await see('原空间正在使用');await shot('busy');
  }finally{await desktopHost.close();}
  await click('重新核对');await see('任务信箱');
  await click('知识资产');await click('接收知识');
  await p.locator('#kName').fill('选址标准');await p.locator('#kBody').fill('分时调研');
  await click('保存到空间草稿');await see('已保存个人草稿');
  await p.setViewportSize({width:390,height:780});
  await click('更多选项');await see('轮流使用');await shot('settings');
  const file=p.waitForEvent('download');await click('备份空间');
  const archive=await (await file).path();
  await p.locator('#archive').setInputFiles(archive);await click('预览恢复');
  await see('核对恢复内容');await see('选址标准 · 修订 1 · 新知识');await shot('preview');
  await click('确认替换');await see('已恢复工作空间');await shot('restored');
  assert.ok(generation(desktop).token);
  const path=join(generation(desktop).dir,'aurora.sqlite');
  copyFileSync(path,path+'.copy');renameSync(path+'.copy',path);
  await load();await click('打开本机空间');await see('无法核实原空间');await shot('changed');
  await click('重新选择空间');await see('本机页面已关闭，请从 WorkBuddy 重新打开。');
  await load();await click('打开本机空间');await click('使用现有空间');await see('任务信箱');
  const pi=join(generation(desktop).dir,'pi-sessions');mkdirSync(pi,{mode:0o700,recursive:true});
  writeFileSync(join(pi,'history'),'历史');
  await load();await click('打开本机空间');await click('更多选项');await click('备份空间');
  await see('请用兼容入口办理备份');await shot('mixed');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(errors,[]);
 }catch(e){
  console.log((await p.locator('body').innerText()).slice(-340),errors);await shot('ui-failure');throw e;
 }
});
