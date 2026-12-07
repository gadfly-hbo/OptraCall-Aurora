import {fixture,seed,root} from './harness.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const f=await fixture('dialog-scroll'),{page,origin}=f,results=[];
async function geometry(label){return {label,...await page.evaluate(()=>{const d=document.querySelector('dialog'),r=e=>{const a=e.getBoundingClientRect();return {top:a.top,bottom:a.bottom,left:a.left,right:a.right,height:a.height,width:a.width}};return {scrollY,viewport:{width:innerWidth,height:innerHeight,visual:{height:visualViewport.height,offsetTop:visualViewport.offsetTop,pageTop:visualViewport.pageTop}},dialog:r(d),position:getComputedStyle(d).position,scroll:d.scrollTop,clientHeight:d.clientHeight,scrollHeight:d.scrollHeight,buttons:[...d.querySelectorAll('button')].map(e=>({text:e.textContent,aria:e.getAttribute('aria-label'),disabled:e.disabled,...r(e)}))}})}};
try{
 const long='# 长篇正文\n\n'+Array.from({length:80},(_,i)=>`## 自定义章节 ${i+1}\n\n保留事实与假设、来源和约束，不丢弃用户全文。`).join('\n\n');
 const {t,path}=await seed(f,'导入滚动独立核验',long);
 for(const width of [1440,1024,390]){
  await page.setViewportSize({width,height:1000});await page.goto(origin+'/tasks/'+t.id);await page.getByRole('button',{name:'编辑正文',exact:true}).click();
  await page.getByRole('textbox',{name:'Markdown 说明书全文'}).fill(long+'\n\n未保存原稿');await page.mouse.wheel(0,720);await page.waitForTimeout(150);
  const before=await page.evaluate(()=>({scrollY,bodyHeight:document.documentElement.scrollHeight}));
  await page.getByRole('button',{name:'粘贴外部全文',exact:true}).click();
  await page.getByRole('textbox',{name:'外部说明书全文',exact:true}).fill(long+'\n\n外部全文');
  await page.getByRole('textbox',{name:'外部内容提供者 · 可选',exact:true}).fill('独立核验人工稿');
  await page.getByRole('checkbox').check();
  const immediate=await geometry('immediate');await page.screenshot({path:root+`/dialog-scroll-${width}-immediate.png`,fullPage:false});
  await page.waitForTimeout(1200);const stable=await geometry('stable');await page.screenshot({path:root+`/dialog-scroll-${width}-stable.png`,fullPage:false});
  assert(stable.dialog.top>=0&&stable.dialog.bottom<=1000,'dialog stable inside viewport');
  const apply=page.getByRole('button',{name:'导入到编辑稿 · 不保存',exact:true});await apply.scrollIntoViewIfNeeded();const action=await geometry('action-reachable');assert(action.buttons.filter(x=>x.text?.includes('导入到编辑稿')).every(x=>x.top>=0&&x.bottom<=1000));
  await apply.click();await page.getByRole('textbox',{name:'Markdown 说明书全文'}).waitFor();assert.equal(await page.getByRole('textbox',{name:'Markdown 说明书全文'}).inputValue(),long+'\n\n外部全文');
  const view=await f.get(path);assert.equal(view.current.version,1,'draft-only import must not formal-save');
  await page.getByRole('button',{name:'退出编辑，保留稿',exact:true}).click();results.push({width,before,immediate,stable,action,applied:true,formalVersion:view.current.version});
 }
 writeFileSync(root+'/dialog-scroll-result.json',JSON.stringify(results,null,2));console.log('PASS stable dialog geometry and all buttons reachable at three widths; imported only to draft');
}finally{await f.close();}
