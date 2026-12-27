import {serveLocalPage} from './workbuddy-http.ts';

export interface DecisionHost {
 check():void;
 open(url:string):void|Promise<void>;
}

// No MCP method receives the capability. Serve the shell without task data.
// Only an origin-checked request with the fragment can load this one decision.
const assets=new Map<string,[string,string]>([
 ['/', ['text/html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>本人验收 · OptraCall Aurora</title><link rel="stylesheet" href="/review.css">
<main><header><div class="product-brand"><span class="brand-mark" aria-hidden="true"><span></span><i></i></span><div><strong>OptraCall <em>Aurora</em></strong><small>持续做出更好的决策</small></div></div>
</header>
<h1>本机确认页</h1><p id="status" role="status">正在核对本次操作…</p>
<section hidden><strong></strong><small></small><article></article>
<details><summary>查看说明书</summary><p></p></details>
<label for="note">验收意见</label><textarea id="note" maxlength="20000"></textarea>
<footer><button>取消</button><button id="confirm"></button></footer></section></main>
<script src="/review.js"></script></html>`]],
 ['/review.css',['text/css',`[hidden]{display:none!important}*{box-sizing:border-box}body{font:14px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;margin:0;background:#f6f8fc;color:#172235}
 main{width:min(540px,96%);margin:6vh auto;padding:22px;background:white;border:1px solid #e3e8f0;border-radius:15px;overflow-wrap:anywhere}
 .product-brand{--accent:#2563eb;--accent-soft:#e5edff;display:flex;align-items:center;gap:10px;flex:none;white-space:nowrap;line-height:1.4}
.product-brand .brand-mark{position:relative;width:26px;height:29px;flex:none}
.product-brand .brand-mark>span,.product-brand .brand-mark>i{position:absolute;border:2px solid var(--accent);border-radius:50%}
.product-brand .brand-mark>span{inset:0 1px 2px 0}
.product-brand .brand-mark>i{right:0;bottom:0;width:12px;height:12px;background:var(--paper,#fff)}
.product-brand strong{display:block;font-size:18px;font-weight:700;letter-spacing:-.6px}
.product-brand em{font-style:normal;display:inline-block;border:1px solid #bdd0ff;color:var(--accent);font-size:10px;letter-spacing:.6px;padding:1px 5px;border-radius:4px;vertical-align:middle;background:var(--accent-soft)}
.product-brand small{display:block;font-size:11px;letter-spacing:.4px;color:var(--dim);margin-top:3px}
h1{font-size:18px}small,label{display:block;color:#586981;margin:8px 0}
 article,details p{white-space:pre-wrap;max-height:29vh;overflow:auto;background:#f6f8fc;padding:14px;border-radius:8px;margin-bottom:10px}
 textarea,button{font:inherit;padding:8px 12px;background:white;border:1px solid #ccd6e5;border-radius:7px}
 textarea{width:100%;min-height:88px}footer{display:flex;gap:8px;justify-content:flex-end;margin-top:15px}button,summary{cursor:pointer}
 #confirm{background:#205be0;color:white}@media(prefers-color-scheme:dark){.product-brand{--paper:#1c2331;--accent:#80aaff;--accent-soft:#263e66}body,article,details p{background:#151c29;color:#eef3fb}main,textarea,button{background:#1c2331;color:#eef3fb}small,label{color:#bac7da}b{color:#8bb4ff}}`]],
 ['/review.js',['text/javascript',`'use strict';
const $=s=>document.querySelector(s), token=location.hash.slice(1);
history.replaceState(null,'','/');
async function post(action,note){
 const r=await fetch('/local',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action,note})});
 if(!r.ok)throw Error();
 return r.json();
}
function end(text){$('section').hidden=true;$('#status').textContent=text}
addEventListener('pagehide',()=>{if(!$('section').hidden)post('close').catch(()=>{})});
post('read').then(d=>{
 if(d.operation){
  $('h1').textContent=d.operation;
  $('#status').textContent=d.notice;
  $('section strong').textContent=d.title;
  $('section small').textContent=d.subtitle;
  $('article').textContent=d.body;
  for(const q of ['details','textarea','label'])$(q).hidden=true;
  $('#confirm').textContent=d.button;
  $('section').hidden=false;
  $('button').onclick=async()=>{end('已取消。请返回 Buddy。');await post('close').catch(()=>{})};
  $('#confirm').onclick=async()=>{
   end('正在核对…');
   try{await post('confirm','');end('已记录 · '+d.operation+'。请返回 Buddy 查看。')}
   catch{end('本页已失效或结果待核，请回 Buddy 核对原操作。')}
  };
  return;
 }
 const pass=d.decision==='accepted',label=pass?(d.complete?'通过并完成任务':'仅通过本份'):d.decision==='supplement'?'要求补交':'不接受';
 $('h1').textContent='本人验收 · '+label;
 $('#status').textContent=d.complete?'确认后完成此任务，目标仍需单独判断。':'本次决定不自动完成任务。';
 $('section strong').textContent=d.task===d.title?d.task:d.task+' · '+d.title;
 $('section small').textContent='说明书 V'+d.briefVersion+'　·　成果 V'+d.version+'　·　'+(d.sender?'邮件交付 · '+d.sender:'本机办理');
 $('article').textContent=[d.body,d.limits,...d.files.map(f=>(f.state==='ready'?'原件 · ':'缺件 · ')+f.name)].filter(Boolean).join('\\n');
 $('details p').textContent=d.brief;
 $('label').textContent=pass?'验收意见（选填）':d.decision==='supplement'?'请写明原要求内的缺口':'不接受的原因';
 $('#confirm').textContent='确认'+label;
 $('section').hidden=false;
 $('button').onclick=async()=>{end('已取消。请返回 Buddy。');await post('close').catch(()=>{})};
 $('#confirm').onclick=async()=>{
  const note=$('#note').value.trim();
  if(!pass&&!note){$('#status').textContent='请填写具体意见。';$('#note').focus();return}
  end('正在核对…');
  try{await post('confirm',note);end('已记录 · '+label+'。请返回 Buddy 查看。')}
  catch{end('本页已失效或结果待核，请回 Buddy 核对原操作。')}
 };
}).catch(()=>end('本页已失效，请从 Buddy 重新打开。'));`]],
]);

let active=0;
export async function openDecision(host:DecisionHost,context:Record<string,unknown>,commit:(note:string)=>Promise<void>,cancel?:()=>void){
 if(active>=6)throw Error('BUSY');
 host.check();
 const expires=Date.now()+180000;
 let consumed=false;
 const page=await serveLocalPage(undefined,undefined,undefined,()=>{active--;clearTimeout(timer);if(!consumed)cancel?.()},{
  assets,
  async run(input){
   host.check();
   if(consumed||Date.now()>=expires)throw Error('REVISION_CONFLICT');
   if(Object.keys(input).some(k=>k!=='action'&&k!=='note'))throw Error('INVALID_INPUT');
   if(input.action==='read')return context;
   if(input.action==='close'){consumed=true;cancel?.();setTimeout(page.close,100).unref();return {}}
   if(input.action!=='confirm'||typeof input.note!=='string')throw Error('INVALID_INPUT');
   consumed=true;
   try{await commit(input.note)}finally{setTimeout(page.close,1000).unref()}
   return {recorded:true};
  },
 });
 active++;
 const timer=setTimeout(page.close,180000).unref();
 try{await host.open(page.url)}catch(e){page.close();throw e}
 return {pending:true};
}
