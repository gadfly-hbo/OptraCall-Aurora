import {chromium} from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import {mailHost} from '/workspace/OptraCall-Aurora/tests/browser/mail-host.mjs';
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const dir='/workspace/artifacts/kbase-candidate-3dc1389',m=JSON.parse(readFileSync(dir+'/manifest.json','utf8'));
assert.equal(m.candidate,'3dc138915cdf941fec3438c101584365af742f3f');
const h=await mailHost(dir+'/data'),b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});
try{const p=await b.newPage({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai',colorScheme:'light'});const health=await fetch(h.origin+'/api/health').then(r=>r.json());assert.equal(health.runtime.commit,m.candidate);assert.equal(health.storage.schemaVersion,17);
await p.goto(h.origin+'/knowledge?asset='+m.ids[0]+'&version=1');await p.locator('.knowledge-reader-title').getByText('客户资料使用说明（合成示例）',{exact:true}).waitFor();await p.waitForTimeout(400);
const rect=await p.locator('.knowledge-reader').evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,width:r.width};});assert.equal(rect.x,790);assert.equal(rect.width,650);assert.equal(await p.locator('.knowledge-confirmed-body').getByRole('heading',{name:'使用边界',exact:true}).count(),0);
for(const ext of ['png','html'])copyFileSync(dir+'/07-old-v1-light.'+ext,dir+'/07-old-v1-before-stable.'+ext);
await p.screenshot({path:dir+'/07-old-v1-light.png'});writeFileSync(dir+'/07-old-v1-light.html',await p.content());
m.screenshots.find(x=>x.path==='07-old-v1-light.png').sha256=createHash('sha256').update(readFileSync(dir+'/07-old-v1-light.png')).digest('hex');m.stableReshoot={path:'07-old-v1-light.png',candidate:m.candidate,reason:'wait for native drawer transition to settle; no source/CSS/data changes',priorImage:'07-old-v1-before-stable.png',rect};writeFileSync(dir+'/manifest.json',JSON.stringify(m,null,2)+'\n');console.log(JSON.stringify(m.stableReshoot));
}finally{await b.close();await h.close();}
