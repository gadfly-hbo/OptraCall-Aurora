import {chromium} from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
const root='/workspace/OptraCall-Aurora/reference/optracall/docs/prototypes/management-hub-v13';
const out='/workspace/scratch/i04h-preparation/v13';await mkdir(out,{recursive:true});
const html=await readFile(root+'/index.html');const server=createServer((q,r)=>{if(q.url?.split('?')[0]==='/index.html'||q.url==='/'){r.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});r.end(html);}else{r.writeHead(404);r.end();}});await new Promise(r=>server.listen(3013,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});let context;
try{
 let storageState;try{storageState=JSON.parse(await readFile(out+'/storage.json','utf8'));}catch{}
 context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'light',timezoneId:'Asia/Shanghai',...(storageState?{storageState}:{})});
 const page=await context.newPage();page.setDefaultTimeout(6000);const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>{if(!route.request().url().startsWith('http://127.0.0.1:3013/')){external.push(route.request().url());return route.abort();}return route.continue();});
 await page.goto('http://127.0.0.1:3013/index.html#task/t01');await page.locator('#t-task-detail').waitFor();
 const actions=JSON.parse(await readFile(process.argv[2],'utf8'));
 for(const a of actions){
  if(a.type==='click')await page.locator(a.selector).nth(a.n??0).click();
  else if(a.type==='fill')await page.locator(a.selector).fill(a.value);
  else if(a.type==='select')await page.locator(a.selector).selectOption(a.value);
  else if(a.type==='press')await page.keyboard.press(a.key);
  else if(a.type==='scroll')await page.locator(a.selector).first().scrollIntoViewIfNeeded();
  else if(a.type==='goto')await page.goto('http://127.0.0.1:3013/index.html'+a.hash);
  else if(a.type==='viewport')await page.setViewportSize(a.value);
  else if(a.type==='wait')await page.locator(a.selector).waitFor({state:a.state??'visible'});
  else if(a.type==='snapshot'){
   const data=await page.evaluate(()=>({text:document.body.innerText,controls:[...document.querySelectorAll('button,a,select,input,textarea')].filter(e=>e.getClientRects().length).map(e=>({tag:e.tagName,text:e.textContent?.trim().slice(0,150),name:e.name,type:e.type,value:e.value,action:e.dataset.action,go:e.dataset.go,id:e.dataset.id,handoff:e.dataset.handoff,tab:e.dataset.tab,form:e.closest('form')?.dataset.form,disabled:e.disabled,options:e.options?[...e.options].map(o=>({value:o.value,text:o.text})):undefined})),skeleton:[...document.querySelectorAll('main,.tx-detail-grid,.tx-main-column,.tx-task-sidebar,.modal,.drawer,[role=dialog],.modal-card,.e-panel,.e-topline,.e-summary')].filter(e=>e.getClientRects().length).map(e=>({class:e.className,tag:e.tagName,rect:e.getBoundingClientRect().toJSON(),display:getComputedStyle(e).display,columns:getComputedStyle(e).gridTemplateColumns,gap:getComputedStyle(e).gap,overflow:getComputedStyle(e).overflow})),tokens:Object.fromEntries(['--accent','--ink','--muted','--surface','--line'].map(k=>[k,getComputedStyle(document.documentElement).getPropertyValue(k)]))}));
   const path=out+'/'+a.name+'.png';await page.screenshot({path,fullPage:a.fullPage??false});const meta={name:a.name,url:page.url(),at:new Date().toISOString(),browser:browser.version(),viewport:page.viewportSize(),fullPage:a.fullPage??false,baselineSha256:createHash('sha256').update(html).digest('hex'),screenshotSha256:createHash('sha256').update(await readFile(path)).digest('hex'),errors,external,...data};await writeFile(out+'/'+a.name+'.json',JSON.stringify(meta,null,2)+'\n');console.log(JSON.stringify({name:a.name,text:data.text.slice(0,8000),controls:data.controls,skeleton:data.skeleton}));
  }
 }
 await context.storageState({path:out+'/storage.json'});
}finally{await browser.close();await new Promise(r=>server.close(r));}
