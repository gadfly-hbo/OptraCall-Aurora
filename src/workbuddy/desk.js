const app=document.querySelector('#app'), dialog=document.querySelector('dialog'),output=document.querySelector('output');
const token=location.hash.slice(1);
history.replaceState(null,'','/');
const folders={inbox:'收件箱',drafts:'草稿箱',sent:'已外发',all:'全部任务',archive:'已归档'};
const views={task:'任务信箱',case:'Case 总览',knowledge:'知识资产'};
const states={draft:'待完善',ready:'待发出',queued:'已排队',running:'执行中',review:'待验收',changes:'待补交',done:'已完成',terminated:'已终止',active:'推进中',observing:'待观察',closed:'已结束'};
const caseLabels={all:'全部',active:'推进中',observing:'待观察',closed:'已结束'};
const labels={all:'全部',needs:'需我处理',delivery:'有交付',star:'关注'};
const brand='<div class="brand"><i></i>Aurora</div>';
const symbols={
 search:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0',
 expand:'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
 shrink:'M9 4v5H4 M20 9h-5V4 M4 15h5v5 M15 20v-5h5',
 inbox:'M3 15l4-10h10l4 10v5H3z M3 14h5l2 3h4l2-3h5',
 more:'M4 12h1 M11.5 12h1 M19 12h1',close:'M6 6l12 12 M18 6L6 18',
 folder:'M3 6h7l2 2h9v11H3z',book:'M12 7Q7 4 2 6v13q5-2 10 1q5-3 10-1V6q-5-2-10 1v13',
};
const icon=name=>'<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path d="'+symbols[name]+'"/></svg>';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const btn=(label,act,cls='')=>'<button class="'+cls+'" data-act="'+esc(act)+'">'+label+'</button>';
const ic=(name,act,title)=>'<button class="icon" title="'+title+'" aria-label="'+title+'" data-act="'+act+'">'+icon(name)+'</button>';
const empty=text=>'<div class="empty">'+icon('inbox')+esc(text)+'</div>';
const stack=content=>'<div class="stack">'+content+'</div>';
const row=content=>'<div class="row">'+content+'</div>';
const card=content=>'<section class="card">'+content+'</section>';
const tag=(label,cls='')=>'<span class="tag '+cls+'">'+esc(label)+'</span>';
const input=(id,label,value,type='text')=>'<label>'+label+'<input id="'+id+'" type="'+type+'" value="'+esc(value)+'" maxlength="200"></label>';
const initial=()=>({view:'task',folder:'inbox',query:'',filter:'all',tab:'brief',item:null});
const point=t=>({kind:t.kind,id:t.id,...(t.version?{version:t.version}:{})});
const key=t=>[t.kind,t.id,t.version??''].join('.');
const caseName=t=>data.cases.find(c=>c.id===t.caseId)?.name??(t.caseId?'原 Case 不可读':'独立任务');
const identity=t=>t.name+(t.kind==='task'?' · '+caseName(t):'')+' · '+t.code;
const owner=t=>t.owner?.kind==='local'?'我':t.owner?.name||'未指定';
const find=t=>(t.kind==='task'?data.tasks:t.kind==='case'?data.cases:data.assets).find(x=>x.id===t.id);
let data,pos=initial(),detail,expanded=false,stopped=false,locked=false,timer,expiry,warning,results=[],edit,scroll=0,activeLink;
const drafts=new Map();
const business=caseDesk({api,btn,card,dialog,drafts,empty,entry,esc,goto,identity,input,modal,refresh,render,row,stack,tag,toast,
 state:()=>({data,pos,detail,edit})});
const assist=assistDesk({api,btn,card,dialog,drafts,esc,goto,identity,input,modal,refresh,render,row,tag,toast,business,
 state:()=>({data,pos,detail})});
const knowledgeUI=knowledgeDesk({api,btn,card,dialog,drafts,empty,entry,esc,goto,identity,input,modal,refresh,render,row,tag,toast,business,
  state:()=>({data,pos,detail,showList:()=>{pos.view='knowledge';pos.item=null;detail=null;scroll=0;remember();render();}})});
const marked=(t,m)=>data.marks?.[t.id]?.includes(m);
const size=()=>expanded&&innerWidth>=768;
const wide=()=>expanded&&innerWidth>960;
function warnBeforeExpiry(){
 if(stopped)return;
 if(dialog.open)toast('本机页面将在一分钟内锁定，未保存的输入无法恢复。请及时保存。');
 else modal('本机页面即将锁定','<p>一分钟后关闭，未保存的输入无法恢复。</p>'+btn('继续使用','renew','primary'));
}
function lock(){
 clearTimeout(warning);clearTimeout(expiry);clearTimeout(positionTimer);
 business.clear();knowledgeUI.clear();assist.clear();stopped=true;data=detail=edit=undefined;drafts.clear();results=[];dialog.close();dialog.replaceChildren();output.hidden=true;
 app.innerHTML=empty('本机页面已关闭，请从 WorkBuddy 重新打开。');
}
async function api(action,args={}){
 if(stopped)throw Error('closed');
 const r=await fetch('/local',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
  body:JSON.stringify({...args,action})});
 if(r.status===403){lock();throw Error('closed');}
 if(!r.ok)throw Error((await r.json().catch(()=>null))?.code??'unavailable');
 clearTimeout(warning);clearTimeout(expiry);
 warning=setTimeout(warnBeforeExpiry,530000);expiry=setTimeout(lock,590000);
 return r.json();
}
function toast(text){
 clearTimeout(timer);
 if(dialog.open){dialog.querySelector('.notice').hidden=false;dialog.querySelector('.notice').textContent=text;return;}
 output.textContent=text;output.hidden=false;timer=setTimeout(()=>output.hidden=true,4400);
}
function modal(title,html){
 output.hidden=true;
 dialog.innerHTML='<header class="bar"><h2 id="title">'+esc(title)+'</h2>'+ic('close','cancel','关闭')+'</header><div class="notice" hidden></div>'+stack(html);
 if(!dialog.open)dialog.showModal();
 dialog.querySelector('input:not([type=checkbox])')?.focus();
}
function scoped(folder){
 return data.tasks.filter(t=>marked(t,'archive')?['archive','all'].includes(folder):t.folders.includes(folder));
}
function filtered(){
 if(pos.view==='knowledge')return knowledgeUI.filtered();
 const q=pos.query.trim().toLowerCase();
 const rows=pos.view==='task'?scoped(pos.folder):pos.view==='case'?data.cases:data.assets;
 return rows.filter(t=>(t.kind!=='case'||!caseLabels[pos.filter]||pos.filter==='all'||pos.filter===t.status)&&(t.kind!=='task'||((!pos.caseId||pos.caseId===(t.caseId??'none'))&&(pos.filter==='all'||(pos.filter==='needs'?t.needs:pos.filter==='star'?marked(t,'star'):t.deliveries>0))))&&
  [t.name,t.code,t.category,t.summary,t.kind==='task'?caseName(t):'',owner(t)].join(' ').toLowerCase().includes(q));
}
function entry(t,act='open:'+key(t)){
 const task=t.kind==='task',knowledge=t.kind==='knowledge';
 const direct=t.kind==='case'?data.tasks.filter(x=>x.caseId===t.id):null;
 const progress=direct?'完成 '+direct.filter(x=>x.status==='done').length+' / '+direct.length+'　·　'+
  (t.next?'下次复看 '+(t.next.date??'未定日期')+' '+t.next.name:'暂无复看'):'';
 return btn(row('<b>'+(task&&marked(t,'star')?'★ ':'')+(t.priority==='high'?'高优先 · ':'')+esc(t.name)+'</b>'+tag(knowledge?'V'+t.version:states[t.status]??'待核对',t.status==='review'?'warn':t.status==='done'?'good':''))+
 '<span class="sub">'+esc(task?caseName(t):knowledge?t.category:t.expectedOutcome||'未填写预期结果')+'</span>'+
 '<small>'+esc(knowledge?t.summary||'在本机阅读':progress||owner(t)+'　·　'+t.code+(t.dueDate?'　·　'+t.dueDate:''))+'</small>',
 act,'entry'+(pos.item&&key(pos.item)===key(t)?' on':''));
}
function listBody(){
 if(pos.view==='knowledge')return knowledgeUI.rows();
 const rows=filtered();
 const parents=pos.view==='case'?new Map(rows.map(c=>[c.id,c.name+' · '+c.code])):null;
 const due=parents&&!pos.query?data.due.filter(n=>parents.has(n.id)):[];
 const reminders=due.length?'<details class="card"'+(due.length<=3?' open':'')+'><summary>到期复看（'+due.length+'）</summary>'+
  due.map(x=>btn(esc('到期复看 · '+x.name)+'<small>'+esc(parents.get(x.id))+'</small>','open:case.'+x.id+'.','entry')).join('')+'</details>':'';
 return reminders+rows.map(t=>entry(t)).join('')||empty(pos.query?'没有匹配的记录':pos.view==='task'&&pos.folder==='inbox'&&!data.complete?'暂时无法核对收件箱，请刷新':'这里还没有记录');
}
function list(){
 if(pos.view==='knowledge')return knowledgeUI.list();
 const task=pos.view==='task';
 return '<section class="list"><div class="listhead stack">'+row('<h2>'+(task?folders[pos.folder]:views[pos.view])+' <small id="count">'+filtered().length+'</small></h2>'+
 (task?btn('＋ 新建任务','note','primary'):pos.view==='case'?btn('＋ 新建 Case','d-group','primary'):''))+
 '<div class="field">'+(task&&!wide()?'<select aria-label="任务文件夹" id="folder">'+Object.entries(folders).map(([k,v])=>'<option value="'+k+'" '+(k===pos.folder?'selected':'')+'>'+v+'</option>').join('')+'</select>':'')+
 '<input maxlength="200" id="query" aria-label="筛选记录" placeholder="'+(task?'搜索任务、负责人或 Case':'搜索名称或摘要')+'" value="'+esc(pos.query)+'"></div>'+
 (task||pos.view==='case'?(task?business.filter():'')+'<div>'+Object.entries(task?labels:caseLabels).map(([k,v])=>btn(v,'filter:'+k,'chip'+(k===pos.filter?' on':''))).join(' ')+'</div>':'')+
 '</div><div class="scroller">'+listBody()+'</div></section>';
}
function rail(){
 return '<aside class="rail"><div class="brand"><i></i>OptraCall '+tag('Aurora')+'</div>'+btn('＋　撰写任务','note','primary')+'<small>任务信箱</small>'+
 Object.entries(folders).map(([k,v])=>btn(icon('inbox')+v+'<span>'+scoped(k).length+'</span>','folder:'+k,pos.view==='task'&&k===pos.folder?'on':'')).join('')+
 '<hr>'+['case','knowledge'].map(k=>btn(icon(k==='case'?'folder':'book')+views[k],'nav:'+k,k===pos.view?'on':'')).join('')+
 '<small>持续做出更好的决策</small></aside>';
}
function reading(){
 const back=btn('<span aria-hidden="true">←</span> 返回列表','back','bare');
 if(!pos.item)return '<section class="reading">'+empty('从左侧选择一条记录查看详情')+'</section>';
 if(!detail)return '<section class="reading">'+back+empty('原记录暂时无法读取，已保留位置。')+btn('重试','retry')+'</section>';
 const t=detail,task=t.kind==='task',knowledge=t.kind==='knowledge';
 const intro=card(row(tag(knowledge?'V'+t.version:t.code)+tag(knowledge?t.category:states[t.status]))+'<h1>'+esc(t.name)+'</h1>'+
 (task?'<div>'+esc(caseName(t))+'　<small>负责人　'+esc(owner(t))+'</small></div>'+
 row('<small>截止日期　'+esc(t.dueDate||'未设置')+'</small><small>'+(t.exact?'指定版本':'当前要求')+'　V'+t.currentVersion+'</small>'):''));
 let body;
 if(knowledge&&t.knowledge)body=knowledgeUI.reading();
 else if(t.work)body=business.reading();
 else if(task){
  const draft=t.exact?undefined:drafts.get(t.id);
  body='<div class="tabs">'+btn('说明书','tab:brief',pos.tab==='brief'?'on':'')+btn('任务信息','tab:info',pos.tab==='info'?'on':'')+'</div>';
  if(pos.tab==='info')body+=card('<h3>任务信息</h3><p>'+esc(t.summary||t.purpose||'暂无补充信息')+'</p>'+
    (data.created===t.id||t.id===edit?.saved?btn('纠正任务','correct'):''));
  else body+=card(row('<h3>任务说明书</h3>'+tag(t.exact?'指定版本 · 只读':draft?'未保存':t.draftRevision?'个人草稿':'当前版本'))+
    (t.editable?'<textarea id="body" aria-label="任务说明书" placeholder="写下任务要求">'+esc(draft?.body??t.body)+'</textarea>'+
      row('<small>只保存个人草稿，未保存的输入仅在本页保留</small>'+btn('保存草稿','draft','primary')):
      '<p>'+esc(t.body)+'</p><small>'+(t.exact?'正在阅读指定版本':'含关联资料或版本变化，请回原入口编辑。')+'</small>'));
 }else if(knowledge){
  const asset=find(t);
  const restriction=asset?.retired?'已停用':asset?.archived?'已归档':asset?.blocked?'禁止外发':'';
  body=(restriction?tag(restriction,'warn'):'')+card('<h3>知识正文</h3><p>'+esc(t.body)+'</p><small>来源　'+esc(t.source||'未填写')+'</small><p>'+esc(t.conditions)+'</p>');
 }else{
  body=card('<h3>预期结果</h3><p>'+esc(t.expectedOutcome||t.background||'未填写')+'</p>')+
  card('<h3>直属任务</h3>'+(data.tasks.filter(x=>x.caseId===t.id).map(x=>entry(x)).join('')||'<small>尚无任务</small>'));
 }
 return '<section class="reading"><div class="paper stack">'+row(back+(knowledge?'':btn('关联本次工作','link','link')))+intro+body+'</div></section>';
}
function render(){
 if(!data||stopped)return;
 const visible=!!pos.item||size();
 app.innerHTML='<main class="shell '+(expanded?'expanded':'')+'">'+(wide()?rail():'')+
 '<div class="screen"><header class="bar">'+brand+'<span class="sub">'+esc(data.name==='Aurora'?'我的工作空间':data.name)+'</span>'+tag('本机','good')+
 ic('search','search','全局搜索')+ic('more','more','更多选项')+ic(expanded?'shrink':'expand','full',expanded?'退出全屏':'全屏')+ic('close','close','关闭本机页面')+'</header>'+
 (wide()?'':'<nav class="tabs">'+Object.entries(views).map(([k,v])=>btn(v,'nav:'+k,k===pos.view?'on':'')).join('')+'</nav>')+
 (activeLink?'<div class="notice">'+row('当前工作　'+esc(find(activeLink.item)?identity(find(activeLink.item)):'原记录不可读')+btn('查看关联','current','link'))+'</div>':'')+
 '<div class="split">'+(size()||!pos.item?list():'')+(visible?reading():'')+'</div></div></main>';
 const scroller=app.querySelector('.scroller');
 if(scroller)scroller.scrollTop=scroll;
}

let pendingPosition,positionTimer;
function remember(){
 if(data.intent.mode==='desk'||explicitDesk)pendingPosition={...pos};
}
let explicitDesk=false;
async function goto(item,tab='brief'){
 dialog.close();
 pos={...pos,view:item.kind,filter:pos.view===item.kind?pos.filter:'all',item:point(item),tab};
 detail=null;
 try{
  const result=await api('read',{item:pos.item});
  if(item.kind==='knowledge'){
   result.knowledge=await business.work('kView',{id:item.id,version:item.version});
  }else if(!result.exact){
   const view=await business.work(item.kind+'View',{id:item.id});
   if(result.revision!==view.item.revision)throw Error('REVISION_CONFLICT');
   result.work=view;
   if(item.kind==='task'&&data.allowed.length)result.discovered=await api('discoverLocal',{taskId:item.id});
  }
  detail=result;
 }catch{ /* Keep only the opaque target. */ }
 remember();render();
 app.querySelector('[data-act=back]')?.focus();
}
async function refresh(){
 data=await api('refresh');
 if(activeLink)activeLink=data.links.find(l=>l.id===activeLink.id);
}
function note(correct=false,suggest=false){
 const hint=data.intent;
 edit={key:crypto.randomUUID(),correct,suggest,source:correct?detail:null};
 const due=correct?detail.dueDate:suggest?data.date:'';
 modal(correct?'纠正任务':'新建独立任务',
   input('name','任务名称',correct?detail.name:suggest?hint.text:'')+
   input('date','截止日期',due,'date')+
   (suggest&&hint.date&&!due?'<small>请核对日期　'+esc(hint.date)+'</small>':'')+
   row('<small>任务信箱 · 草稿箱 · 独立任务</small>'+btn(correct?'保存纠正':'确认保存','save','primary')));
}
async function plan(){
 const names=data.intent.text.split('\n').filter(Boolean);
 modal('核对分工','<small>选材来自当前提议。仅预览，尚未建 Case、指派或发送。</small>'+
   await business.groupFields()+
   (names.length?names.map((n,i)=>card('<label><input type="checkbox" name="pick" checked> '+esc(n)+'</label>'+
     input('task'+i,'拟建任务',n)+row(input('person'+i,'拟议负责人','')+input('due'+i,'截止日期',data.date,'date'))+
     '<label><input type="checkbox" name="linked" checked> 与本次 Case 关联</label>')).join(''):empty('没有可选任务，请在原会话补充分工。'))+
   row('<small id="picked">已选 '+names.length+' 项</small>'+btn('返回工作台','cancel')+btn('确认建立','d-create','primary')));
}
async function search(q='',mode='find'){
 modal(mode==='link'?'选择要关联的工作':'全局搜索',input('global','任务、Case 或知识 · 仅查这次',q)+
  row('<small>本机关键词检索，每项最多显示 20 个匹配版本</small>'+btn('搜索','find','primary'))+'<div id="hits"></div>');
 dialog.dataset.mode=mode;
 if(q)await hits();
}
async function hits(){
 const q=dialog.querySelector('#global').value.trim();
 const box=dialog.querySelector('#hits');
 box.textContent='正在检索…';
 results=await api('find',{query:q});
 const link=dialog.dataset.mode==='link';
 const seen=new Set();
 box.innerHTML=results.map((r,i)=>{
   const isKnowledge=r.kind==='knowledge';
   if(link&&(isKnowledge||seen.has(r.id)))return '';
   seen.add(r.id);
   const record=find(r);
   if(!record)return '';
   return entry({...record,name:r.name+(!link&&!isKnowledge&&r.version?' · 说明书 V'+r.version:''),...(isKnowledge?{version:r.version,summary:'指定版本'}:{})},'hit:'+i);
 }).join('')||empty('没有匹配的记录，请调整关键词');
}
function associations(){
 const rows=data.links.map((l,i)=>{
   const t=find(l.item);
   const assets=l.assets.map((k,j)=>{
     const asset=find(k);
     if(!asset)return '<small>原知识不可读</small>';
     return btn(esc((asset.version===k.version?asset.name:'查看原知识')+' · V'+k.version),'asset:'+i+':'+j,'link');
   }).join('');
   return card((t?entry(t,'resume:'+i):'<small>原记录不可读</small>')+
     (t?'<small>在专用工作台搜索「'+esc(t.code)+'」继续</small>':'')+
     row((assets||'<small>未选知识</small>')+btn('解除关联','unlink:'+i,'link')));
 });
 modal('当前工作', '<small>宿主未提供可核验的会话身份。请选择本次要继续的关联，临时查阅不会切换。</small>'+
  (rows.join('')||empty('没有已保存的关联'))+btn('选择关联对象','pick'));
}
function bind(){
 if(!detail||detail.kind==='knowledge')return;
 const t=detail;
 modal('关联本次工作',card('<b>'+esc(t.name)+'</b><small>'+esc(t.code+' · '+(t.kind==='task'?caseName(t):'Case'))+'</small>')+
   '<small>仅在本机续办，已选知识按版本保留。切换时重新选择。</small>'+
   data.assets.filter(k=>!k.archived&&!k.retired).map(k=>'<label><input type="checkbox" name="asset" value="'+k.id+'"> '+esc(k.name)+' · V'+k.version+(k.blocked?' · 禁止外发':'')+'</label>').join('')+
   btn(activeLink?'确认切换':'确认关联','bind','primary'));
}
function parse(value){
 const [kind,id,version]=value.split('.');
 return {kind,id,...(kind==='knowledge'?{version:Number(version)}:{})};
}
let restoreFile,restoreToken;
function spaceOptions(){
 if(!data.slot)return '';
 return card(row('<h3>'+(data.slot==='desktop'?'独立端原空间':'WorkBuddy 个人空间')+'</h3>'+tag('轮流使用'))+
  '<small>'+esc(data.root)+'</small><small>仅接续本人已保存的工作。请先退出当前入口。独立端可通过 AURORA_DATA_DIR 指向此目录。</small>'+
  row(btn('备份空间','backup')+btn('断开此空间','detach','link'))+
  '<label>选择同一空间的备份<input type="file" id="archive"></label>'+btn('预览恢复','previewSpace'));
}
async function transfer(action){
 const restore=action==='restore',sending=action==='export';
 if(!sending&&drafts.size)return toast('请先保存本页未提交的说明书，再重新预览。');
 if(action==='preview'){
  restoreFile=dialog.querySelector('#archive')?.files[0];restoreToken=undefined;
  if(!restoreFile)return toast('请先选择备份文件');
 }
 if(restore&&(!restoreFile||!restoreToken))return toast('请重新预览备份');
 const personal={contract:'aurora.personal/1',workspaceId:data.workspaceId,actorId:data.actorId,revision:1,
  pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'};
 const r=await fetch('/api/workspace/backup/'+action,{method:'POST',headers:{Authorization:'Bearer '+token,
  'Content-Type':sending?'application/json':'application/octet-stream','X-Aurora-Request':'1',
  ...(restore?{'X-Aurora-Preview':restoreToken,'X-Aurora-Confirm':'replace'}:{})},
  body:sending?JSON.stringify(personal):restoreFile});
 if(!r.ok){
  const problem=await r.json().catch(()=>({}));restoreFile=restoreToken=undefined;
  if(problem.error==='SESSION_VALIDATOR_REQUIRED')return modal('请用兼容入口办理备份',
   '<p>当前空间或备份包含独立端 Pi 历史。本入口无法完整核验，请返回独立应用办理。原记录已保留。</p>'+btn('保留原状','cancel','primary'));
  return modal('未完成备份或恢复','<p>'+(problem.code==='SPACE_BUSY'?'原空间正在使用，请等待原入口安全释放。':
    '请检查备份、所属空间及最新版本。重新打开工作台核实当前记录，再预览。')+'</p>'+btn('返回','cancel'));
 }
 if(sending){
  const url=URL.createObjectURL(await r.blob()),link=document.createElement('a');
  link.href=url;link.download='Aurora.aurora';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  return toast('已请求下载，请妥善保管本机备份。');
 }
 const v=await r.json();
 if(restore){
  restoreFile=restoreToken=undefined;await api('close').catch(()=>{});lock();
  app.innerHTML=card('<h1>已恢复工作空间</h1><p>'+(v.durable?'原目录已保留。请重新打开工作台。':'请重新打开工作台核对写入结果。')+'</p>');
  return;
 }
 restoreToken=v.token;
 const counts=(x,notes)=>esc(x.cases+' 个 Case · '+x.tasks+' 项任务 · '+x.knowledge+' 份正式知识 · '+x.contents+' 件原件')+
  '<p>说明书草稿 '+x.drafts+' 份 · 个人知识草稿 '+notes.length+' 份</p>'+
  notes.map(n=>'<small>'+esc(n.name+' · 修订 '+n.revision+(n.base?' · 基于 V'+n.base:' · 新知识'))+'</small>').join('');
 modal('核对恢复内容','<h3>'+esc(v.workspace.name)+'</h3><small>'+esc(v.workspace.id)+'</small>'+
  card('<b>当前</b>'+counts(v.current,v.personalDrafts.current))+card('<b>备份 · '+esc(new Date(v.createdAt).toLocaleString())+'</b>'+counts(v.incoming,v.personalDrafts.incoming))+
  '<p>替换此空间的正式记录和已存草稿。原目录保留，不合并。其他页面需重新打开，未提交文字及工作台授权不会恢复。</p>'+
  row(btn('保留原状','cancel')+btn('确认替换','restoreSpace','primary')));
}
async function openSpace(slot){
 try{
  const view=await api('enter',{slot});
  if(view.choose)return modal('发现已有 Aurora 工作空间',
   '<p>可继续使用独立端的本机目录，或使用独立的 WorkBuddy 个人空间。连接不会授权模型读取资料。</p><small>'+esc(view.desktop)+'</small>'+
   row(btn('使用现有空间','choose:desktop','primary')+btn(view.personal?'打开个人空间':'另建独立空间','choose:personal')));
  dialog.close();
  return enter(view);
 }catch(e){
  const busy=e.message==='SPACE_BUSY';
  modal(busy?'原空间正在使用':'无法核实原空间',
   '<p>'+(busy?'请返回原入口保存工作，等待后台任务结束并安全释放空间。不会强行接管或新建副本。':
    '请在原入口检查身份、位置、版本及运行状态。未自动切换空间。')+'</p>'+
   row(btn('返回原入口','cancel')+(e.message==='SPACE_CHANGED'?btn('重新选择空间','forget'):'')+btn('重新核对',slot?'choose:'+slot:'enter','primary')));
 }
}
async function enter(view){
 data=view;
 theme=data.theme??'light';applyTheme();
 const {mode,text}=data.intent;
 if(mode==='desk'&&data.position){
  pos=data.position;
  if(pos.item)await goto(pos.item,pos.tab);
 }else if(mode==='knowledge'||mode==='cases')pos.view=mode==='cases'?'case':'knowledge';
 render();
 if(data.notify&&data.due.length)toast('有到期复看，请在 Case 总览核对。');
 else if(data.notify)toast('有待办理任务，可在任务信箱筛选「需我处理」。');
 if(mode==='draft'||mode==='report')return assist.inbound();
 if(mode==='note'){
  if(data.created)await receipt(data.created);
  else note(false,true);
 }else if(mode==='find'||mode==='link')await search(text,mode);
 else if(mode==='current'||mode==='clear')associations();
 else if(mode==='plan')plan();
}
async function receipt(id){
 const isDraft=data.tasks.some(t=>t.id===id&&t.folders.includes('drafts'));
 pos={...initial(),folder:isDraft?'drafts':'all'};
 await goto({kind:'task',id},'info');
 if(detail){
  edit={saved:id};
  render();
  toast((isDraft?'已保存到草稿箱':'已定位原任务')+' · '+detail.code+(detail.dueDate?' · '+detail.dueDate:''));
 }
}
async function action(value){
 const [a,arg,index]=value.split(':');
 if(a==='cancel'){restoreFile=restoreToken=undefined;if(!knowledgeUI.cancel())return;dialog.close();business.clear();return;}
 if(a==='enter'||a==='choose')return openSpace(arg);
 if(a==='forget'){await api('forget');await api('close');lock();return;}
 if(!data)return;
 if(a==='backup')return transfer('export');
 if(a==='previewSpace')return transfer('preview');
 if(a==='restoreSpace')return transfer('restore');
 if(a==='detach'){
  if(drafts.size)return toast('请先保存说明书，再断开空间。');
  return modal('断开此空间','<p>其他本机工作台将失效。本机发现范围与未采用建议不再沿用。已保存业务资料保留。</p>'+
   row(btn('取消','cancel')+btn('确认断开','disconnect','primary')));
 }
 if(a==='disconnect'){await api('disconnect');await api('close');lock();return;}
 if(a.startsWith('f-'))return assist.act(a.slice(2),arg);
 if(a.startsWith('k-'))return knowledgeUI.act(a.slice(2),arg,index);
 if(a.startsWith('d-'))return business.act(a.slice(2),arg,index);
 if(a==='caseFilter'){pos.caseId=arg;scroll=0;remember();render();return;}
 if(a==='theme')return api('theme',{theme});
 if(a==='close'&&drafts.size){
  modal('还有未保存的说明书','<p>关闭后无法恢复以下输入。请选择任务继续编辑或保存。</p>'+
   [...drafts.keys()].map(id=>btn(esc(find({kind:'task',id})?identity(find({kind:'task',id})):'返回原任务'),'edit:'+id)).join('')+
   row(btn('返回','cancel')+btn('放弃未保存内容并关闭','discard')));
  return;
 }
 if(a==='edit')return goto({kind:'task',id:arg});
 if(a==='renew'){await refresh();dialog.close();render();return;}
 if(a==='close'||a==='discard'){await flushPosition();await api('close');lock();return;}
 if(a==='more'){
  modal('工作空间',spaceOptions()+btn('当前工作','current')+btn('刷新记录','refresh')+btn('在专用工作台继续','desk')+
   '<label>外观<select id="theme"><option value="light">亮色</option><option value="dark">暗色</option><option value="system">跟随系统</option></select></label>'+
   '<small>仅在本机查看，未开启主动发现。关闭页面不会删除业务记录。</small>');
  dialog.querySelector('#theme').value=theme;
  return;
 }
 if(a==='full'){expanded=!expanded;render();app.querySelector('[data-act=full]')?.focus();return;}
 if(a==='nav'||a==='folder'){
  pos={...initial(),view:a==='nav'?arg:'task',folder:a==='folder'?arg:'inbox'};
  detail=null;scroll=0;
 }else if(a==='filter'){pos.filter=arg;scroll=0;}
 else if(a==='tab'){pos.tab=arg;}
 else if(a==='note')return note();
 else if(a==='correct')return note(true);
 else if(a==='save'){
  const name=dialog.querySelector('#name').value.trim(),date=dialog.querySelector('#date').value;
  if(!name)return toast('请填写任务名称');
  const t=edit.source;
  const saved=await api(edit.correct?'correct':'note',{name,date,suggest:edit.suggest,key:edit.key,id:t?.id,revision:t?.revision});
  await refresh();return receipt(saved.id);
 }else if(a==='draft'){
  const draft=drafts.get(detail.id);
  if(!draft)return toast('没有未保存的更改');
  await api('draft',draft);
  drafts.delete(detail.id);
  await goto(pos.item);
  toast('已保存个人草稿');return;
 }else if(a==='back'){
  const id=key(pos.item);pos.item=null;detail=null;remember();render();
  (app.querySelector('[data-act="open:'+id+'"]')??app.querySelector('#query'))?.focus({preventScroll:true});return;
 }else if(a==='open')return goto(parse(arg));
 else if(a==='retry')return goto(pos.item,pos.tab);
 else if(a==='search')return search();
 else if(a==='find')return hits();
 else if(a==='hit'){
  const hit=results[Number(arg)];
  await goto(dialog.dataset.mode==='link'?{kind:hit.kind,id:hit.id}:hit);
  if(dialog.dataset.mode==='link')bind();return;
 }else if(a==='link')return bind();
 else if(a==='bind'){
  const assets=Array.from(dialog.querySelectorAll('input:checked'),el=>point(data.assets.find(k=>k.id===el.value)));
  activeLink=await api('link',{item:pos.item,assets,replace:activeLink?.id});
  await refresh();dialog.close();render();toast('已关联本次工作');return;
 }else if(a==='current'){await refresh();associations();return;}
 else if(a==='pick')return search('','link');
 else if(a==='asset')return goto(data.links[Number(arg)].assets[Number(index)]);
 else if(a==='resume'){
  activeLink=data.links[Number(arg)];return goto(activeLink.item);
 }else if(a==='unlink'){
  await api('unlink',{id:data.links[Number(arg)].id});await refresh();dialog.close();render();toast('已解除关联，原记录已保留');return;
 }else if(a==='refresh'){
  dialog.close();await refresh();if(pos.item)return goto(pos.item,pos.tab);
 }else if(a==='desk'){
  explicitDesk=true;remember();dialog.close();expanded=true;
  toast(detail?'已定位原记录 · '+(detail.code||'知识 V'+detail.version):'已进入工作台');
 }else return;
 remember();render();
}
async function flushPosition(){
 clearTimeout(positionTimer);
 if(!pendingPosition)return;
 const saved=pendingPosition;
 await api('position',saved);
 if(saved===pendingPosition)pendingPosition=null;
}
async function dispatch(act){
 if(locked||stopped)return;
 locked=true;document.body.setAttribute('aria-busy','true');
 const editor=app.querySelector('#body');
 if(editor&&act!=='persist')editor.readOnly=true;
 scroll=app.querySelector('.scroller')?.scrollTop??scroll;
 try{
  await action(act);
  if(!stopped)await flushPosition();
 }catch(error){
  if(!stopped)toast(business.errors[error.message]??(act==='enter'?'无法打开空间，请检查原入口是否仍在使用，释放后重试。':
    '未确认结果。请刷新核对版本或空间占用，原输入已保留。'));
 }finally{
  if(editor)editor.readOnly=false;
  locked=false;document.body.removeAttribute('aria-busy');
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]');
 if(el)void dispatch(el.dataset.act);
});
document.addEventListener('change',e=>{
 if(e.target.name==='pick')dialog.querySelector('#picked').textContent='已选 '+dialog.querySelectorAll('[name=pick]:checked').length+' 项';
 if(e.target.id==='caseFilter')void dispatch('caseFilter:'+e.target.value);
 if(e.target.id==='folder')void dispatch('folder:'+e.target.value);
 if(e.target.id==='theme'){theme=e.target.value;applyTheme();void dispatch('theme');}
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='body'){
  business.editBody(el.value);
  el.closest('section').querySelector('.tag').textContent='未保存';
 }
 if(el.id==='query'){
  pos.query=el.value;app.querySelector('.scroller').innerHTML=listBody();
  app.querySelector('#count').textContent=filtered().length;
  remember();
  clearTimeout(positionTimer);
  if(pendingPosition)positionTimer=setTimeout(()=>void dispatch('persist'),300);
 }
});
document.addEventListener('keydown',e=>{
 if(e.isComposing)return;
 if(e.key==='Enter'&&e.target.id==='global')void dispatch('find');
 if(e.key==='Escape'&&!dialog.open&&expanded)void dispatch('full');
 if(e.key==='/'&&data&&!dialog.open&&!e.target.matches('input,textarea,select')){e.preventDefault();void dispatch('search');}
});
for(const width of [768,961])matchMedia('(min-width:'+width+'px)').addEventListener('change',render);
const dark=matchMedia('(prefers-color-scheme: dark)');
let theme='light';
function applyTheme(){document.documentElement.toggleAttribute('data-dark',theme==='dark'||theme==='system'&&dark.matches);}
dark.addEventListener('change',applyTheme);
window.addEventListener('beforeunload',e=>{
 if(!stopped&&(drafts.size||knowledgeUI.dirty())){e.preventDefault();e.returnValue=true;}
});
window.addEventListener('pagehide',lock);
if(!token)lock();

// Business views live exclusively in the approved local browser. No bridge to chat.
function caseDesk({api,btn,card,dialog,drafts,empty,entry,esc,goto,identity,input,modal,refresh,render,row,stack,tag,toast,state}){
 const errors={
  SPACE_BUSY:'空间正在使用，请等待原入口释放后重试。未提交的输入仍在本页。',
  SPACE_CHANGED:'原空间已更换或断开，请核对原入口并重新打开。',
  REQUEST_CLOSED:'原操作已过期、撤销或处理。请核对原任务，手工输入仍在本页。',
  INVALID_INPUT:'请补齐必填信息，核对日期、说明和所选项。',
  OUTBOUND_BLOCKED:'含受限内容、内部背景或无法核对的附件。请移除并核对正文后重新预览。',
  REVISION_CONFLICT:'记录已变化。请刷新后重新核对版本，未保存的输入不会覆盖新版本。',
  OPERATION_CONFLICT:'操作内容已改变，请先核对上一次结果。',
  MATERIAL_UNAVAILABLE:'原件不完整或不可读，请补齐后重试。',
  INVALID_REFERENCE:'关联依据不可用，请重新选择。',
  INVALID_STATE:'当前状态不允许此操作，请核对最近往来和未结事项。',
  ACTIVE_EXECUTOR:'已有执行人，请先核清原轮次。',
  FORBIDDEN:'当前身份或资料范围不允许此操作。',
  PARENT_CLOSED:'请先重新推进所属 Case。'
 };
 const work=(op,args={},key=crypto.randomUUID())=>api('work',{op,key,...args});
 const button=(label,a,cls='')=>btn(label,'d-'+a,cls);
 const main=(label,a)=>button(label,a,'primary');
 const field=(id,title,value='')=>'<label>'+title+'<textarea id="'+id+'">'+esc(value)+'</textarea></label>';
 const opt=(key,text,selected=false)=>'<option value="'+esc(key)+'"'+(selected?' selected':'')+'>'+esc(text)+'</option>';
 const select=(id,label,opts)=>'<label>'+label+'<select id="'+id+'">'+opts+'</select></label>';
 const get=id=>dialog.querySelector('#'+id);
 const val=id=>get(id)?.value??'';
 const para=text=>'<p>'+esc(text)+'</p>';
 const hint=text=>'<small>'+esc(text)+'</small>';
 const title=text=>'<h3>'+esc(text)+'</h3>';
 const tabs=(pairs,current)=>'<div class="tabs">'+Object.entries(pairs).map(([k,v])=>btn(v,'tab:'+k,k===current?'on':'')).join('')+'</div>';
 const names={full:'全文',excerpt:'节选',summary:'摘要',metadata:'仅出处'};
 const factLabels={sent:'已发送',received:'已收到',accepted:'已承接',started:'开始执行',adopted:'采用新版',exported:'已导出',stopped:'已停止',withdrawn:'已撤回',declined:'已拒绝',progress:'进展',blocked:'遇阻',unblocked:'解除阻塞'};
 const status={...factLabels,prepared:'已准备',running:'执行中',expired:'已过期',superseded:'已替换'};
 const reviews={accepted:'已通过',rejected:'未通过',supplement:'要求补充'};
 const pending=v=>v.tasks.filter(x=>!['done','terminated'].includes(x.item.status));
 const brief=v=>v.draft??v.current;
 const taskBase=v=>({id:v.item.id,rev:v.item.revision,collab:v.chat.revision,version:v.current?.version??0,draft:v.draft?.revision??0});
 const selection=({reference,range})=>({reference,range});
 const identityOf=d=>({deliveryId:d.id,version:d.version});
 const basis=v=>[...v.reports,...v.deliveries.filter(d=>d.relation==='primary').flatMap(d=>d.deliveries??[])];
 const versionName=r=>r.title+' · V'+r.version;
 const openReport=(r,i)=>row(button(esc(versionName(r)),'reportView:'+i,'link')+hint(r.source+' · 要求 V'+r.briefVersion));
 const dot=(v,label)=>label+' '+(v==null?'未知':v);
 let goals=[],sourcePage,source,preview,context,request;
 const clear=()=>{goals=[];sourcePage=source=preview=context=request=undefined;};
 // Keep the same command key across transport retries, discard on an actual input change.
 async function write(op,args,key){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([op,args])));
  const digest=String(new Uint8Array(hash));
  if(!request||request.digest!==digest)request={digest,key:key??crypto.randomUUID()};
  let result;
  try{result=await work(op,args,request.key);}
  catch(e){
   if(e.message!=='UNKNOWN'&&!(e instanceof TypeError)&&!(e instanceof SyntaxError))throw e;
   const {state,...saved}=await api('receipt',{key:request.key});
   if(state!=='saved')throw e;
   result=saved;
  }
  request=undefined;
  return result;
 }
 async function reload(message,item=state().pos.item,tab=state().pos.tab){
  dialog.close();clear();await refresh();await goto(item,tab);if(message)toast(message);
 }
 function filter(){
  const {data,pos}=state();
  return '<select id="caseFilter" aria-label="按 Case 筛选">'+opt('','全部 Case')+opt('none','独立任务',pos.caseId==='none')+
   data.cases.map(c=>opt(c.id,c.name+' · '+c.code,pos.caseId===c.id)).join('')+'</select>';
 }
 async function groupFields(){
  goals=await work('goals');
  return input('caseTitle','Case 名称','')+input('outcome','预期结果（可选）','')+
   (goals.length?select('goal','主目标',opt('','暂不选择')+goals.map((g,i)=>opt(i,g.name+' · '+g.code+' · V'+g.version)).join('')):'');
 }
 function reading(){
  const {detail:t,pos,data,edit}=state(),v=t.work;
  if(t.kind==='case')return caseReading(v,pos.tab);
  const meta=data.tasks.find(x=>x.id===t.id),marks=data.marks[t.id]??[];
  const marker=(m,on,off)=>button(marks.includes(m)?off:on,'mark:'+m,'chip'+(marks.includes(m)?' on':''));
  const adopted=v.chat.handoffs.find(h=>h.id===v.chat.adoptedHandoffId),h=v.chat.handoffs.filter(h=>h.state.send==='sent').sort((a,b)=>b.sequence-a.sequence)[0];
  const version=h=>h?'V'+h.briefVersion:'暂无';
  const head=row((t.caseId?button('所属 Case','parent','link'):button('归入 Case','associate','link'))+
   row(marker('star','关注','取消关注')+marker('read','标为已读','标为未读')+marker('archive','归档','移出归档')))+
   hint('最近交接 '+version(h)+'　·　实际采用 '+version(adopted)+'　·　'+dot(meta?.deliveries,'交付')+'　·　'+dot(meta?.reminders,'提醒'))+
   tabs({brief:'说明书',contact:'往来',results:'成果与验收',info:'任务信息'},pos.tab);
  if(pos.tab==='info')return head+card(title('任务信息')+para(t.summary||t.purpose||'暂无补充信息')+
   (data.created===t.id||t.id===edit?.saved?btn('纠正任务','correct'):''));
  if(pos.tab==='contact')return head+contacts(v);
  if(pos.tab==='results')return head+results(v,adopted);
  const saved=brief(v),draft=drafts.get(t.id);
  const items=draft?.items??saved?.materials??[];
  const synced=v.current&&v.draft?.baseVersion===v.current.version&&v.draft.body===v.current.body&&
   JSON.stringify(v.draft.materials?.map(selection)??[])===JSON.stringify(v.current.materials?.map(selection)??[]);
  const editable=!saved?.references.length&&!['done','terminated'].includes(t.status);
  return head+assist.status(v)+card(row(title('任务说明书')+tag(draft?'未保存':v.draft&&!synced?'个人草稿':v.current?'正式版':'待填写'))+
   (editable?'<textarea id="body" maxlength="200000" aria-label="任务说明书" placeholder="写下交付要求与验收条件">'+esc(draft?.body??saved?.body)+'</textarea>':
    para(t.body)+hint('只读 · 已结束或含原端专属引用'))+
   (t.discovered?.length?'<details><summary>本机发现 · 未引用 '+t.discovered.length+'</summary>'+
    t.discovered.map(x=>row(btn(esc(x.name)+' · V'+x.version,'k-discovered:'+x.id+':'+x.version,'link')+hint(x.match?'匹配「'+x.match+'」':'本人选用'))).join('')+'</details>':'')+
   row(title('依据资料')+(editable?button('添加资料','sources','link'):''))+
   items.map((m,i)=>row(hint(m.title+' · '+m.versionLabel+' · '+names[m.range.kind])+(editable?button('移除','remove:'+i,'bare'):''))).join('')+
   (editable?row(hint('正式保存不会替换已交接版本')+row((state().data.pending.some(j=>j.id===t.id)?'':btn('智能起草','f-start'))+button('保存草稿','editDraft')+main('保存正式版','publish'))):''))+
   (v.history.length?card(title('历史要求')+row(v.history.map(h=>button('要求 V'+h.version,'history:'+h.version)).join(''))):'');
 }
 function recordDetail(v,text){
  const i=v.reports.findIndex(r=>text?.endsWith(' · '+r.reportId));
  return i<0?para(text):para(text.slice(0,-(v.reports[i].reportId.length+3)))+button('核对原件','reportView:'+i,'link');
 }
 function caseReading(v,tab){
  const t=v.item,open=t.status!=='closed',current=['actions','records','references'].includes(tab)?tab:'overview';
  const nav=tabs({overview:'概览',actions:'任务',records:'决定与反馈',references:'资料'},current);
  const due=v.nodes.filter(n=>n.state==='pending');
  const today=new Date(),local=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const follow=card(row(title('复看安排')+(open?button('新增复看','node','link'):''))+
   (v.nodes.map((n,i)=>row(esc(n.name)+(n.caseRound!==t.round?hint('第 '+n.caseRound+' 轮'):'')+tag(n.state==='done'?'已完成':n.state==='cancelled'?'已取消':n.dueDate||'未定日期',due.includes(n)&&n.dueDate&&n.dueDate<=local?'warn':'')+
    (open&&due.includes(n)?button('完成复看','nodeDone:'+i)+assist.reminder(n):''))).join('')||hint('未安排复看')));
  const change=open?row(button(t.status==='observing'?'继续推进':'转待观察',t.status==='observing'?'resumeCase':'observe')+button('结束 Case','closeCase')):main('重新推进','reopen');
  if(current==='actions')return nav+card(row(title('策略')+(open?button('新增策略','strategy','link'):''))+
    v.strategies.map(s=>para(s.name)+(s.body?hint(s.body):'')).join(''))+
   card(row(title('直属任务')+(open?main('新增行动','addTask'):''))+
    (v.tasks.map(x=>(x.strategyId?tag(v.strategies.find(s=>s.id===x.strategyId)?.name):'')+entry(x.item)).join('')||hint('还没有直属任务')))+
   card(row(title('其他工作 · 只读')+(open?button('引用任务','reference','link'):''))+
    v.references.map(x=>para(x.task.item?identity(x.task.item):'原记录不可读')).join(''));
  if(current==='records')return nav+row((open?main('记录决定','decision'):'')+button('追加反馈','feedback'))+
   v.records.map(r=>card(row(tag(r.kind==='decision'?'决定':'反馈')+hint('V'+r.version+' · '+r.person))+title(r.content)+recordDetail(v,r.detail)+
    (r.materials??[]).map(m=>hint(m.title+' · '+m.versionLabel)).join(''))).join('')+follow+change;
  if(current==='references')return nav+card(title('共同约定')+
    [v.agreement,...v.agreementSources].filter(Boolean).map(r=>hint('V'+r.version)+para(r.content)).join(''))+card(title('阶段报告')+(v.reports.map(openReport).join('')||hint('没有登记报告')))+
   card(title('交付原件')+v.deliveries.map(d=>d.state==='ready'?d.deliveries.map(x=>row(esc(versionName(x))+
    (d.relation==='primary'?button('查看任务','results:'+x.taskId):hint('只读参考')))).join(''):hint('暂不可读')).join(''));
  const direct=state().data.tasks.filter(x=>x.caseId===t.id);
  const needs=direct.filter(x=>x.needs);
  const last=v.records.filter(r=>r.kind==='decision'&&r.state==='active').sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt))[0];
  return nav+card(title('预期结果')+para(t.expectedOutcome||t.background||'未填写')+
   hint(v.goal?'主目标　'+v.goal.name+' · V'+v.goal.version:'未设置主目标')+
   row(tag('第 '+t.round+' 轮')+btn('已完成 '+v.tasks.filter(x=>x.item.status==='done').length+' / '+v.tasks.length+' 项任务','tab:actions','link')))+
   card(title('待我处理')+(needs.map(x=>entry(x)).join('')||hint(state().data.complete?'暂无待处理任务':'暂时无法核对')))+
   card(row(title('最近决定')+btn('查看决定与反馈','tab:records','link'))+para(last?.content??'尚未记录决定'))+
   card(row(title('关联工作')+btn('查看任务','tab:actions','link'))+hint('直属任务 '+direct.length+' · 只读参考 '+v.references.length))+
   follow+change+v.closures.map(c=>card(title('第 '+c.round+' 轮 · '+(c.outcome==='completed'?'完成':'终止'))+
    para(c.reason)+hint('收尾时未结任务 '+c.snapshot.unfinishedTasks)+
    (c.snapshot.milestones??[]).map(n=>para('遗留复看 · '+n.name+' · V'+n.version)).join('')+
    (c.reopen?hint('重新推进 · '+c.reopen.reason):''))).join('');
 }
 function contacts(v){
  const live=!['done','terminated'].includes(v.item.status);
  return row(title('手工交接')+(live&&v.current?main('准备交接','handoff'):hint('仅有效正式版可交接')))+
   hint('准备和导出不会发送。往来由本人登记，请核对真实记录。')+
   (v.chat.handoffs.map((h,i)=>{
    const facts=v.chat.facts.filter(f=>f.handoffId===h.id);
    const step=h.state.external;
    const update=h.kind==='update'&&h.id!==v.chat.adoptedHandoffId;
    const next={prepared:['exported','sent','withdrawn'],sent:['received','declined','withdrawn'],received:[update?'adopted':'accepted','declined'],
     accepted:['started','stopped'],running:['progress',h.state.blocked?'unblocked':'blocked','stopped']};
    return card(row(title('第 '+h.sequence+' 轮 · '+h.recipient)+tag(status[step]))+hint('要求 V'+h.briefVersion+' · '+h.note)+
     row(button('查看快照','snapshot:'+i,'link')+button('导出说明书','export:'+i))+
     facts.map(f=>row(tag(factLabels[f.kind]??'记录')+hint(f.evidence+' · '+f.recordedAt.slice(0,10)))).join('')+
     (live?row((next[step]??[]).filter(k=>k!=='exported'||!facts.some(f=>f.kind===k)).map(k=>button('登记'+factLabels[k],'fact:'+i+':'+k)).join('')):''));
   }).join('')||empty('暂无交接记录'));
 }
 function results(v,adopted){
  const s=v.self;
  return card(row(title('本人办理')+(s.canComplete?button('登记阶段报告','report','link'):''))+
   assist.progress(v.item.id)+(v.reports.map(openReport).join('')||hint('登记阶段报告会保留原件，任务状态不变。'))+
   s.history.map(r=>row(tag(r.action==='complete'?'自办完成':'已纠正')+hint((r.reason||r.note||'')+' · '+r.recordedAt.slice(0,10)))).join('')+
   (s.canComplete?main('自办完成','self'):s.canCorrect?row(btn('从完成记录提炼','k-self','link')+button('纠正完成','undoSelf')):'') )+
   card(row(title('交付与验收')+(adopted&&!['done','terminated'].includes(v.item.status)?main('登记交付','receive'):''))+
    (v.deliveries.map((d,i)=>row(button(esc(versionName(d)),'delivery:'+i,'link')+
     hint('按要求 V'+d.briefVersion+' · '+(d.kind==='stage'?'阶段':'最终'))+tag(d.review?reviews[d.review.decision]:d.supersededBy?'已补交':'待验收'))).join('')||hint('暂无交付记录')));
 }
 function editBody(body,items){
  const {detail:t}=state(),v=t.work;
  const prior=drafts.get(t.id)??{...taskBase(v),items:brief(v)?.materials??[],body:brief(v)?.body??''};
  drafts.set(t.id,{...prior,body:body??prior.body,items:items??prior.items});
 }
 async function fileInput(){
  const file=get('file')?.files[0];
  if(!file)return;
  if(!file.size||file.size>25*1024*1024)throw Error('MATERIAL_UNAVAILABLE');
  const bytes=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result.split(',')[1]);
   reader.onerror=()=>reject(Error('MATERIAL_UNAVAILABLE'));reader.readAsDataURL(file);
  });
  return {name:file.name,bytes};
 }
 function download(name,data){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 }
 const attachment='<label>指定本机原件（可选，最多 25 MB）<input type="file" id="file"></label>';
 function snapshot(s,fileTexts=[]){
  return title(s.task.name+' · 要求 V'+s.brief.version)+para(s.brief.body)+
   (s.materials??[]).map(m=>card(title(m.title+' · '+m.versionLabel)+hint(names[m.range.kind])+para(m.body??'仅提供出处'))).join('')+
   s.references.map(r=>para(r.record?.content??r.key)).join('')+
   s.contents.map((f,i)=>card(title(f.name)+hint(f.sizeBytes+' 字节 · 原件需另行提供')+(fileTexts[i]?para(fileTexts[i]):''))).join('');
 }
 async function act(action,arg,index){
  const {pos,detail:t,data}=state(),v=t?.work;
  const target=(kind,id)=>({kind,id});
  const isCase=t?.kind==='case';
  const base=isCase?{id:t.id,rev:t.revision}:v?taskBase(v):{};
  async function save(op,args={},message,tab){
   await write(op,{...base,...args});
   await reload(message,pos.item,tab??pos.tab);
  }
  if(action==='group')return modal('新建 Case',await groupFields()+field('background','背景（可选）')+main('建立 Case','create'));
  if(action==='create'){
   const goal=goals[val('goal')],rows=[];
   dialog.querySelectorAll('[name=pick]').forEach((el,i)=>{
    if(el.checked)rows.push({name:val('task'+i),owner:val('person'+i),date:val('due'+i),linked:dialog.querySelectorAll('[name=linked]')[i].checked});
   });
   const plan=!!get('picked');
   if(plan&&!rows.length)return toast('请至少选择一项任务');
   const r=await write('group',{name:val('caseTitle'),background:val('background'),outcome:val('outcome'),rows,
    ...(goal?{goal:{goalId:goal.id,version:goal.version}}:{})},plan?data.intent.ref:undefined);
   return reload(rows.length?'已建立 '+rows.length+' 项任务，尚未发送或承接':'Case 已建立',target('case',r.id),rows.length?'actions':'overview');
  }
  if(action==='parent')return goto(target('case',t.caseId));
  if(action==='results')return goto(target('task',arg),'results');
  if(action==='mark'){
   data.marks=await api('mark',{id:t.id,mark:arg,set:!data.marks[t.id]?.includes(arg)});render();return;
  }
  if(action==='associate')return modal('首次归入 Case',select('parent','主 Case',opt('','请选择')+data.cases.filter(c=>c.status!=='closed').map(c=>opt(c.id,identity(c))).join(''))+
   hint('已交接的任务需先核清。已有主 Case 后只能由其他 Case 引用。')+main('确认归入','join'));
  if(action==='join'){
   const parent=data.cases.find(c=>c.id===val('parent'));
   if(!parent)return toast('请先选择主 Case');
   return save('associate',{parent:parent.id,parentRev:parent.revision},'已归入 '+parent.name);
  }
  if(action==='strategy')return modal('新增策略',input('name','策略名称','')+field('text','策略说明')+main('保存策略','saveStrategy'));
  if(action==='saveStrategy')return save('strategy',{name:val('name'),text:val('text')});
  if(action==='reference')return modal('引用任务',select('task','其他工作',opt('','请选择')+
   data.tasks.filter(x=>x.caseId!==t.id).map(x=>opt(x.id,identity(x))).join(''))+hint('只读参考，责任和成果归属不变。')+main('确认引用','addReference'));
  if(action==='addReference')return save('reference',{task:val('task')});
  if(action==='addTask')return modal('新增行动',input('name','任务名称','')+
   select('strategy','归属策略',opt('','无')+v.strategies.filter(s=>s.state==='active').map(s=>opt(s.id,s.name)).join(''))+
   row(input('owner','拟议负责人（留空为本人）','')+input('date','截止日期','','date'))+
   select('priority','优先级',opt('normal','普通')+opt('high','高'))+main('建立任务','add'));
  if(action==='add'){
   const s=v.strategies.find(x=>x.id===val('strategy'));
   const r=await write('addTask',{...base,name:val('name'),strategy:s?.id,strategyRev:s?.revision,priority:val('priority'),owner:val('owner'),date:val('date')});
   Object.assign(pos,{folder:'all',filter:'all',query:'',caseId:t.id});
   return reload('任务已建立，尚未交接',target('task',r.id),'brief');
  }
  if(['decision','feedback'].includes(action)){
   const decide=action==='decision';
   return modal(decide?'记录决定':'追加反馈',field('text',decide?'决定':'实际反馈')+field('note',decide?'条件与理由':'反馈来源（必填）')+
    (decide&&v.standards.length?select('standard','引用任务所用标准',opt('','不引用')+v.standards.map((r,i)=>opt(i,r.title+' · '+r.versionLabel+' · '+r.code)).join('')):'')+
    select('basis','具体依据',opt('','未选择')+basis(v).map((r,i)=>opt(i,versionName(r)+' · '+v.tasks.find(x=>x.item.id===r.taskId)?.item.code)).join(''))+
    main(decide?'保存决定':'保存反馈','record:'+action));
  }
  if(action==='record'){
   const r=basis(v)[val('basis')];
   const standard=arg==='decision'&&v.standards.length?v.standards[val('standard')]:undefined;
   return save(arg,{standard,text:val('text'),detail:val('note'),basis:r?{taskId:r.taskId,version:r.version,deliveryId:r.id,reportId:r.reportId}:undefined});
  }
  if(action==='node')return modal('新增复看',input('text','复看事项','')+input('date','复看日期','','date')+main('保存复看','addNode'));
  if(action==='addNode')return save('node',{round:t.round,text:val('text'),date:val('date')});
  if(action==='nodeDone')return save(action,{round:t.round,node:v.nodes[arg].id,version:v.nodes[arg].version});
  if(['observe','resumeCase'].includes(action))return save(action);
  if(['closeCase','reopen'].includes(action)){
   const close=action==='closeCase';
   return modal(close?'结束 Case':'重新推进',(close?select('outcome','本轮结果',opt('completed','完成')+opt('terminated','终止'))+
    title('未结任务 '+pending(v).length)+pending(v).map(x=>para(identity(x.item))).join('')+
    title('待复看 '+v.nodes.filter(n=>n.state==='pending').length)+v.nodes.filter(n=>n.state==='pending').map(n=>para(n.name+' · V'+n.version+' · '+(n.dueDate||'未定日期'))).join('')+hint('不会代为完成任务或目标。'):'')+
    field('text','原因及未结事项处理')+main('确认','finish:'+action));
  }
  if(action==='finish')return save(arg,{outcome:val('outcome'),pending:pending(v).map(x=>x.item.id),nodes:v.nodes.filter(n=>n.state==='pending').map(n=>n.id+'@'+n.version),reason:val('text')});
  if(action==='history'){
   const old=await api('read',{item:{...pos.item,version:Number(arg)}});
   return modal('历史要求 V'+arg,para(old.body)+hint('只读 · 不改变当前要求及交接快照'));
  }
  if(action==='publish'||action==='editDraft'){
   const draft=drafts.get(t.id)??{...base,body:brief(v)?.body??'',items:brief(v)?.materials??[]};
   if(!draft.body.trim()&&action==='publish')return toast('请先补充任务要求');
   const {items,...input}=draft;
   await write(action,{...input,materials:items.map(selection),reason:brief(v)?.reason??''});
   drafts.delete(t.id);return reload(action==='publish'?'已核对正式版，交接与采用记录不变':'已保存个人草稿');
  }
  if(action==='remove'){
   editBody(undefined,(drafts.get(t.id)?.items??brief(v)?.materials).filter((_,i)=>i!==Number(arg)));return render();
  }
  if(action==='sources'||action==='agreements'){
   const q=val('searchSource');
   sourcePage=await work('sources',{kind:action==='agreements'?'case_planning':'knowledge',q,offset:Number(arg??0)});
   return modal('选择依据资料',input('searchSource',action==='agreements'?'搜索共同约定和节点':'搜索知识',q)+row(button('查找',action)+button(action==='agreements'?'返回知识':'共同约定和节点',action==='agreements'?'sources':'agreements'))+
    (sourcePage.items.map((s,i)=>button(esc(s.title+' · '+s.versionLabel),'material:'+i,'entry')).join('')||empty('暂无可选资料'))+
    (sourcePage.query.offset+50<sourcePage.matched?button('下一页',action+':'+(sourcePage.query.offset+50)):''));
  }
  if(action==='material'){
   if(sourcePage.items[arg].currentState==='retired')return toast('原知识已停用，不能新增引用');
   source=(await work('material',{reference:sourcePage.items[arg].reference,range:{kind:'full'}})).snapshot;
   return modal(source.title+' · '+source.versionLabel,para(source.body)+select('range','采用范围',Object.entries(names).map(([k,v])=>opt(k,v)).join(''))+
    field('excerpt','节选原文或自写摘要（全文与仅出处无需填写）')+main('加入编辑稿','use'));
  }
  if(action==='use'){
   const kind=val('range'),text=val('excerpt'),range={kind};
   if(kind==='summary')range.text=text;
   if(kind==='excerpt'){
    const at=source.body.indexOf(text);
    if(!text||at<0||at!==source.body.lastIndexOf(text))return toast('请粘贴唯一、连续的原文片段');
    range.start=Array.from(source.body.slice(0,at)).length;range.end=range.start+Array.from(text).length;
   }
   const m=(await work('material',{reference:source.reference,range})).snapshot;
   const items=drafts.get(t.id)?.items??brief(v)?.materials??[];
   editBody(undefined,[...items,m]);dialog.close();return render();
  }
  if(action==='handoff'){
   const current=v.current;
   if(!current.body.trim())return toast('请先填写并保存正式要求');
   return modal('准备交接',hint(t.name+' · 正式要求 V'+current.version+' · 仅限指定接收人')+
    input('recipient','接收者',v.chat.handoffs.find(h=>h.id===v.chat.currentHandoffId)?.recipient??'')+
    input('date','期限',t.dueDate??'','date')+para(current.body)+
    '<label><input type="checkbox" id="omit"> 剔除单独标记的【内部背景】行</label>'+
    (current.materials??[]).map((m,i)=>'<label><input type="checkbox" name="material" value="'+i+'"> '+esc(m.title+' · '+m.versionLabel+' · '+names[m.range.kind])+'</label>').join('')+
    hint('仅带上勾选的依据。请同时检查正文中是否包含受限内容。预览会保存本机副本。外发附件只支持能核对原文的 UTF-8 文本（txt、md、csv）。')+attachment+main('核对外发稿','preview'));
  }
  if(action==='preview'){
   const keys=Array.from(dialog.querySelectorAll('[name=material]:checked'),e=>v.current.materials[e.value].key);
   const args={...base,recipient:val('recipient'),date:val('date'),keys,omit:get('omit').checked,file:await fileInput()};
   const r=await work('preview',args);
   preview={...args,stamp:r.stamp};
   return modal('实际提供内容',title(r.recipient+' · '+r.note)+hint('仅限指定接收人 · '+({initial:'首次交接',update:'更新要求',reassign:'换人或重新交接'})[r.kind])+
    snapshot(r.snapshot,r.fileTexts)+r.warnings.map(w=>para(w)).join('')+hint('确认准备只保存本次快照，请核对文字及文件内容。')+row(button('重新选择','handoff')+main('确认准备','prepare')));
  }
  if(action==='prepare'){await write('prepare',preview);return reload('交接已准备，尚未发送');}
  if(action==='snapshot'){
   const h=await work('snapshot',{id:t.id,handoff:v.chat.handoffs[arg].id});
   return modal('交接快照',title(h.recipient+' · '+h.note)+snapshot(h.snapshot));
  }
  if(action==='export'){
   const r=await work('export',{...base,handoff:v.chat.handoffs[arg].id});
   download(t.code+'-交接.md',r.text);return toast('已发起下载。请另行核对原件，完成后登记已导出。');
  }
  if(action==='fact'){
   const h=v.chat.handoffs[arg];
   return modal('登记'+factLabels[index],title(h.recipient+' · 第 '+h.sequence+' 轮 · 要求 V'+h.briefVersion)+
    hint('只登记真实发生的往来，不执行发送。发送时须已提供快照中的全部资料。')+field('text','事实依据或权利处置记录')+main('确认登记','recordFact:'+arg+':'+index));
  }
  if(action==='recordFact')return save('fact',{kind:index,handoff:v.chat.handoffs[arg].id,evidence:val('text')},'已保存本人记录');
  if(action==='self'||action==='undoSelf'){
   const done=action==='self';
   return modal(done?'自办完成':'纠正完成',title(t.name)+hint('只记录本人办理事实，保留历史回执。')+field('text',done?'完成说明':'纠正原因')+main(done?'确认完成':'保存纠正','complete:'+action));
  }
  if(action==='complete')return save(arg,{note:val('text'),reason:val('text'),completion:v.self.current?.id});
  if(['report','receive','supplement'].includes(action)){
   const own=action==='report',prior=action==='supplement'?context.detail.delivery:null;
   const adopted=v.chat.handoffs.find(h=>h.id===v.chat.adoptedHandoffId);
   return modal(own?'登记阶段报告':prior?'登记补交':'登记交付',hint(t.name+' · '+
    (own?'本人办理 · V'+(v.reports.length+1)+' · 未保存':'第 '+adopted.sequence+' 轮 · 依据要求 V'+adopted.briefVersion))+
    input('titleText','标题',prior?.title??'')+input('source','来源',own?'本人整理':adopted.recipient)+field('text','本次原文')+attachment+
    (own?hint('只保存指定的原件，未选文件不会自动登记。')+assist.options(t):input('missing','仍缺少的原件（选填）','')+
     select('kind','成果性质',opt('final','最终提交')+opt('stage','阶段提交',prior?.kind==='stage')))+
    main(own?'保存阶段报告':'保存交付','register:'+action));
  }
  if(action==='register'){
   const own=arg==='report',file=await fileInput();
   if(own)return assist.register(v,{title:val('titleText'),source:val('source'),text:val('text'),file});
   if(!val('text').trim()&&!file)return toast('未保存。请提供原文或重新选择原件。');
   const earlier=arg==='supplement'?context.detail.delivery:null;
   await write('receive',{...base,reportVersion:v.reports.length,title:val('titleText'),source:val('source'),text:val('text'),file,
    handoff:v.chat.adoptedHandoffId,missing:val('missing'),stage:val('kind')==='stage',previous:earlier?identityOf(earlier):null,gap:earlier?context.gaps[0]?.id:null});
   return reload('已登记交付，尚未验收');
  }
  if(action==='reportView'||action==='reportFile'){
   const r=v.reports[arg];
   const result=await work('reportView',{id:r.taskId,reportId:r.reportId,version:r.version,fileId:r.originals[index]?.id});
   if(action==='reportFile')return download(result.name,Uint8Array.fromBase64(result.bytes));
   return modal(versionName(r),hint(identity(data.tasks.find(x=>x.id===r.taskId)))+hint(r.source+' · 要求 V'+r.briefVersion+' · '+r.at.slice(0,10))+
    para(result.text)+btn('提炼知识','k-report:'+arg,'primary')+result.originals.map((f,i)=>f.kind==='file'?button(esc(f.name),'reportFile:'+arg+':'+i):'').join(''));
  }
  if(action==='delivery'){
   const selected=v.deliveries[arg];
   context=await work('delivery',{id:t.id,...identityOf(selected)});
   const {detail:d,current,canAccept,canComplete}=context;
   const active=!d.supersededBy&&v.chat.adoptedHandoffId&&selected.handoffId===v.chat.adoptedHandoffId;
   return modal(versionName(selected),hint(t.name+' · '+selected.source.author+' · 按要求 V'+selected.briefVersion+' · '+(selected.kind==='stage'?'阶段':'最终'))+
    para(d.body?.text)+d.materials.map((m,i)=>m.state==='ready'?m.material.kind==='body'?'':button(esc(m.content.name),'original:'+i):tag(m.material.name||'缺少原件','warn')).join('')+
    (current?.decision==='accepted'&&!d.supersededBy&&d.completeOriginal?btn('提炼知识','k-delivery:'+arg,'primary'):'')+
    (current?card(title(reviews[current.decision])+para(current.note)):'')+
    (!active?hint('历史版本 · 仅供核对'):current?current.decision==='supplement'?main('登记补交','supplement'):'':field('note','验收意见')+
     row(button('不接受','review:rejected')+button('要求补充','review:supplement'))+
     (canAccept&&d.completeOriginal?row(button('仅通过本份','review:accepted')+(canComplete?main('通过并完成','review:accepted:complete'):'')):hint('缺件或依据未核清，暂不能通过'))));
  }
  if(action==='original'){
   const r=await work('original',{id:t.id,...identityOf(context.detail.delivery),material:context.detail.materials[arg].material.id});
   return download(r.name,Uint8Array.fromBase64(r.bytes));
  }
  if(action==='review')return save(action,{...identityOf(context.detail.delivery),decision:arg,complete:index==='complete',note:val('note')},'已记录本次验收');
 }
 return {work,write,download,fileInput,groupFields,act,filter,reading,editBody,clear,errors};
}
