import {chromium} from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
const root='/workspace/artifacts/klocal-preparation';mkdirSync(root,{recursive:true});
const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});
try{const p=await b.newPage({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});p.setDefaultTimeout(8000);
await p.goto('http://127.0.0.1:8769/reference/ui/case-gsa-04/candidate/'+encodeURIComponent('OptraCall-Aurora-侧栏与星图全屏-候选04.html'));
await p.getByRole('button',{name:'知识资产',exact:true}).click();await p.getByRole('button',{name:'接收知识',exact:true}).click();
await p.getByText('来源、原件与确认依据',{exact:true}).click();await p.getByRole('button',{name:'选择已有来源',exact:true}).click();
await p.waitForTimeout(400);await p.screenshot({path:root+'/01-frozen-source-picker.png'});writeFileSync(root+'/01-frozen-source-picker.html',await p.content());
console.log('PICKER',await p.getByRole('dialog').innerText());console.log('BUTTONS',await p.getByRole('dialog').locator('button').evaluateAll(es=>es.map(e=>({text:e.textContent.trim(),action:e.dataset.action,type:e.type}))));
console.log('INPUTS',await p.getByRole('dialog').locator('input').evaluateAll(es=>es.map(e=>({name:e.name,type:e.type,disabled:e.disabled,value:e.value,placeholder:e.placeholder}))));
console.log('CSS',await p.getByRole('dialog').evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,class:e.className,width:r.width,radius:s.borderRadius,display:s.display,header:e.querySelector('header')?.className,footer:e.querySelector('footer')?.className,checkboxList:e.querySelector('.asset-checkbox-list')?.className,rows:[...e.querySelectorAll('.asset-checkbox-list label')].slice(0,1).map(x=>{const s=getComputedStyle(x);return {padding:s.padding,border:s.border,borderRadius:s.borderRadius,gap:s.gap,fontSize:s.fontSize}})}}));
}finally{await b.close();}
