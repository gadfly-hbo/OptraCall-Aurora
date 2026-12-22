import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {chromium} from 'playwright';

for(const limited of [false,true])test(limited?'Q4 helper pauses on insufficient quota and names an available recovery action':'PL01–03 separate bundled onboarding, untrusted pages and wrong account cannot start listening',{skip:process.platform!=='darwin'||process.arch!=='arm64',timeout:60000},async t=>{
 const home=mkdtempSync(join(realpathSync(tmpdir()),'op-addon-')),dir=join(home,'helper');
 const pin=execFileSync(process.execPath,['scripts/package-receiver.mjs',dir,'--host-runtime'],{encoding:'utf8'}).trim();
 const cli=join(home,'Library/Application Support/OptraCall-Aurora-Tools/agent-mail-1.0.19/node_modules/@tencent-qqmail/agently-cli-darwin-arm64/bin');
 mkdirSync(cli,{recursive:true});
 writeFileSync(join(cli,'agently-cli'),'#!'+process.execPath+'\n'+
  "if(process.argv[2]==='--version')console.log('agently-cli version 1.0.19');else if(process.argv[2]==='+me')console.log(JSON.stringify({ok:true,data:{aliases:[{email:'helper@example.org',is_primary:true}],scopes:['mail:read','mail:send'],rate_limits:{requests_per_minute:require('node:fs').existsSync(process.env.HOME+'/low')?5:10}}}));else process.exit(1)",{mode:0o700});
 const child=spawn(process.execPath,[join(dir,'start.mjs'),pin,'--embedded',join(home,'private')],{env:{HOME:home,PATH:'/usr/bin:/bin'}});
 const closed=once(child,'exit');
 let browser;
 t.after(async()=>{await browser?.close();if(child.exitCode===null)child.kill();await closed;rmSync(home,{force:true,recursive:true});});
 const url=String((await once(child.stdout,'data'))[0]).trim(),origin=new URL(url).origin;
 assert.equal((await fetch(origin,{method:'POST',body:'{}'})).status,403);
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 for(const [width,height] of [[1440,940],[1024,768],[390,844]]){
  if(limited&&width!==390)continue;
  const context=await browser.newContext({viewport:{width,height},colorScheme:width===390?'dark':'light'});
  const p=await context.newPage();
  p.setDefaultTimeout(6000);
  const click=name=>p.getByRole('button',{name,exact:true}).click();
  await p.goto(url);
  const shot=async stage=>{
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(process.env.AURORA_RECEIVER_SHOTS)await p.screenshot({path:join(process.env.AURORA_RECEIVER_SHOTS,width+'-'+stage+'.png'),mask:[p.locator('textarea')]});
  };
  await shot('plugin');
  await click('核验安装并继续');await click('检查已有授权');
  await p.getByText('helper@example.org',{exact:true}).waitFor();await shot('address');
  assert.equal(await p.getByText('尚未监听',{exact:true}).count(),1);
  if(width===390){
   const mismatch=await p.evaluate(async key=>(await fetch('/',{method:'POST',headers:{'x-receiver':key},body:JSON.stringify({action:'connect',primary:'other@example.org',confirmed:true})})).json(),new URL(url).hash.slice(1));
   assert.match(mismatch.error,/邮箱已变化/);
   await click('确认使用该邮箱');await p.getByLabel('我的公开名片').waitFor();await shot('cards');
   assert.equal(new URL(p.url()).hash,'');
   await p.reload();
   await p.getByLabel('我的公开名片').waitFor();
   const other=await p.context().newPage();
   await other.goto(origin);
   await other.getByText('请从本机助手启动入口打开此页。',{exact:true}).waitFor({timeout:3000});
   await other.close();
   if(limited){
    const {generateKeyPairSync}=await import('node:crypto');
    const key=generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'der'}).toString('base64url');
    writeFileSync(join(home,'low'),'1');
    await p.getByPlaceholder('发单人名称').fill('委托人');
    await p.getByPlaceholder('粘贴发单人的公开名片').fill(JSON.stringify({key,email:'task@example.org'}));
    p.on('dialog',d=>d.accept());
    await click('核对并绑定');
    await p.getByText(/已暂停自动检查.*核对邮件原件/).waitFor();
    assert.equal(await p.locator('#status').innerText(),'尚未监听');
    assert(await p.getByRole('button',{name:'核对邮件原件',exact:true}).isVisible());
    await shot('paused');
   }
   await click('退出助手');await closed;
  }
  await context.close();
 }
});
