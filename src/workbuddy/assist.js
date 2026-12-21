// Private desk. Only the fixed request and its opaque reply code can be
// copied. Host conversation text remains an untrusted proposal.
function assistDesk({api,btn,card,dialog,drafts,esc,goto,identity,input,modal,refresh,render,row,tag,toast,business,state}){
 const button=(s,a,cls='')=>btn(s,'f-'+a,cls);
 const primary=(s,a)=>button(s,a,'primary');
 const hint=s=>'<small>'+esc(s)+'</small>';
 const para=s=>'<p>'+esc(s)+'</p>';
 const get=id=>dialog.querySelector('#'+id);
 const task=id=>({kind:'task',id});
 const job=id=>state().data.pending.find(j=>j.id===id);
 async function send(op,id,key,args={}){
  try{return await api('assist',{op,id,key,...args});}
  catch(e){
   if(e.message==='REVISION_CONFLICT'&&key){
    await refresh();
    if(job(id)?.key!==key){
     dialog.close();render();
     throw Error('REQUEST_CLOSED');
    }
   }
   throw e;
  }
 }
 const baseline=v=>({id:v.item.id,rev:v.item.revision,collab:v.chat.revision,version:v.current?.version??0,draft:v.draft?.revision??0});
 const brief=v=>v.draft??v.current;
 const draft=v=>drafts.get(v.item.id)??{...baseline(v),body:brief(v)?.body??'',items:brief(v)?.materials??[]};
 const selected=d=>d.items.map(({reference,range})=>({reference,range}));
 const origin=new Map(),undo=new Map();
 let review,offer,reportRequest;
 const clear=()=>{review=offer=reportRequest=undefined;origin.clear();undo.clear();};
 function status(v){
  const id=v.item.id,j=job(id);
  if(!j)return undo.get(id)?.after===drafts.get(id)&&drafts.has(id)?
   row(hint('已填入编辑稿，尚未保存。')+button('撤销填入','undo','link')):'';
  const stopped=j.state==='unknown',ready=j.state==='ready';
  return card(row(tag(stopped?'结果待确认':ready?'已生成建议':'等待建议',ready?'good':'warn')+hint('基于 V'+j.version))+
   hint(stopped?'本机已停止接收。请在 WorkBuddy 确认或停止生成。':ready?'原稿未被覆盖，仅本人采用后填入。':'可继续编辑或切换任务。未向 WorkBuddy 提供本机资料。')+
   row(ready?primary('比较建议','compare')+button('放弃建议','drop'):button('查询原操作','check')+
    (stopped?'':button('带回建议','manual')+button('停止起草','stop')+button('查看请求','ask','link'))));
 }
 function ask(key){
  const prompt='请根据我在当前会话明确提供的内容起草任务说明书，调用 aurora_panel，mode 为 draft，reply 为 '+key+'，text 放完整建议。资料不足请标出待确认项。不要读取其他工具或文件。';
  modal('交给 WorkBuddy 起草',para('在目标会话粘贴并发送请求，可补充允许使用的要求。返回的卡片中选「在本机继续」。')+
   '<textarea id="ask" rows="4" readonly>'+esc(prompt)+'</textarea>'+
   hint('请求只有通用指令和十分钟回传码。不会附带任务、原稿或依据。发送可能消耗 WorkBuddy 额度。')+
   row(button('返回编辑','back')+primary('复制请求','copy')));
 }
 async function reload(id,tab='brief'){
  await refresh();return goto(task(id),tab);
 }
 function inbound(){
  const {data}=state(),i=data.intent;
  if(!['draft','report'].includes(i.mode))return;
  const bound=i.reply&&data.pending.find(j=>j.key===i.reply&&j.state==='waiting');
  const done=data.progress.find(x=>x.key===data.offer);
  if(done)return reload(done.id,'results');
  if(i.mode==='draft'&&data.offer)return modal('原建议已处理',para('请回原任务查看，不会重复接收。'));
  if(i.reply&&!bound)return modal('无法接收建议',para('原请求已过期、撤销或处理。请回到原任务核对。'));
  const tasks=data.tasks.filter(t=>!['done','terminated'].includes(t.status));
  offer={bound};
  modal(i.mode==='draft'?'核对说明书建议':'选择报告所属任务',
   hint('来自 WorkBuddy · 尚未保存。请核对原文与归属。')+para(i.text)+
   (bound?card(para(identity(data.tasks.find(x=>x.id===bound.id)))+primary('接收建议','inbound:'+bound.id)):
    tasks.map(t=>button(esc(identity(t)),'inbound:'+t.id,'entry')).join('')||hint('暂无可办理的任务')));
 }
 async function inspect(id,j,compare){
  const x=await send('inspect',id,j.key);
  if(x.state==='unknown')return modal('查询原操作',para('未取得宿主停止回执')+
   hint('本机已停止接收，不能据此判断 WorkBuddy 是否已停止。请在宿主核实后再重新起草。')+button('结束本机等待','drop'));
  if(x.state!=='ready'){await refresh();render();return toast('尚未收到建议。可继续手写，不会自动重发。');}
  const v=await business.work('taskView',{id}),local=draft(v);
  const stale=Object.entries(baseline(v)).some(([k,val])=>local[k]!==val);
  const conflict=x.conflict||stale||origin.get(j.key)!==JSON.stringify(local);
  if(!compare&&!conflict&&!local.body.trim()){
   await send('take',id,j.key,{stamp:x.review});
   const after={...local,body:x.text};undo.set(id,{before:drafts.get(id),after});drafts.set(id,after);origin.delete(j.key);
   await reload(id);return;
  }
  if(!compare){await reload(id);return;}
  review={x,v,conflict,local,stale};
  const names=items=>items.map(m=>m.title+' · '+m.versionLabel).join('、')||'无';
  modal('比较起草建议',row(tag('当前 V'+x.current)+hint('建议基于 V'+x.version))+
   card('<h3>当前正文</h3>'+para(brief(v)?.body||'空白稿'))+
   (local.body!==brief(v)?.body?card('<h3>本页未保存的文字</h3>'+para(local.body)):'')+
   (conflict?tag('原稿、依据或办理入口已变化，请手工合并。','warn'):'')+
   (conflict?card(para('当前依据 · '+names(brief(v)?.materials??[]))+para('本页依据 · '+names(local.items))+
    hint(stale?'合并保留当前版本依据，请在保存前重新核对选择。':'合并保留本页选择。')):'')+
   card('<h3>WorkBuddy 建议</h3>'+para(x.text))+
   (conflict?'<label>合并后的编辑稿<textarea id="merge" rows="5">'+esc(local.body||brief(v)?.body)+'</textarea></label>':'')+
   hint('填入仅更新编辑区。正式保存不改变历史交接。')+
   row(button('保留原稿','drop')+(conflict?primary('填入合并稿','merge'):button('填入编辑稿','take')+primary('采用并保存新版','publish'))));
 }
 function options(t){
  reportRequest={id:t.id,key:crypto.randomUUID()};
  return '<details><summary>随报告一起办理（可选）</summary>'+
   '<label><input type="checkbox" id="keepNote">留下个人知识草稿</label>'+
   '<label><input type="checkbox" id="finishTask">明确自办完成任务</label>'+
   (t.caseId?'<label><input type="checkbox" id="follow">创建复看节点</label>'+input('nextDate','复看日期','','date'):'')+'</details>';
 }
 function progress(id){
  return state().data.progress.filter(b=>b.id===id).reverse().filter((b,i)=>b.failed||i<8).map(b=>
   card(row(tag(b.report?'阶段报告 V'+b.report.version+' 已登记':'报告待核对',b.report?'good':'warn')+
    (b.knowledge?tag('已存知识草稿'):'')+(b.complete?tag('已登记完成'):'')+(b.follow?tag('复看已创建'):''))+
    (b.failed?hint('只补办未成功的项目，原记录保留。')+button(({report:'核对原报告',follow:'补办复看',knowledge:'补办知识草稿',complete:'核对自办完成'})[b.failed],'retry:'+b.key):''))).join('');
 }
 async function register(v,values){
  const id=v.item.id;
  if(reportRequest?.id!==id)throw Error('REVISION_CONFLICT');
  const {data}=state(),c=data.cases.find(x=>x.id===v.item.caseId);
  if(reportRequest.missing&&!values.file)return toast('未保存，请补选文件原件');
  if(!values.text.trim()&&!values.file)return toast('未保存。请提供原文或重新选择原件。');
  if(!values.title.trim()||!values.source.trim())return toast('请填写标题与来源。');
  const key=reportRequest.key;
  try{
   await api('bundle',{...baseline(v),...values,key,fromCard:!!reportRequest.fromCard,reportVersion:v.reports.length,round:c?.round??0,
    knowledge:get('keepNote').checked,complete:get('finishTask').checked,follow:!!get('follow')?.checked,date:get('nextDate')?.value??''});
  }catch(e){
   await refresh();
   const pending=state().data.progress.find(x=>x.key===key);
   if(!pending)throw e;
   if(!pending.report){
    const checked=await api('checkBundle',{key,id});
    if(!checked.report){
     reportRequest.key=crypto.randomUUID();
     await refresh();
     if(e.message==='UNKNOWN'||e instanceof TypeError)return toast('已核对，报告未登记。请确认原件后重试。');
     throw e;
    }
   }
  }
  await reload(id,'results');
 }

 function reminder(n){
  const key=[n.caseId,n.id,n.caseRound,n.version].join('.');
  const value=state().data.reminders[key];
  return row(value==='read'||Number(value)>Date.now()?hint(value==='read'?'本人已读':'一小时后提醒')+
   button('恢复提醒','clear:'+n.id,'link'):button('已读','read:'+n.id,'link')+button('稍后提醒','later:'+n.id,'link'));
 }
 async function act(a,arg){
  const {data,detail:t}=state(),id=t?.id,v=t?.work,j=job(id);
  if(a==='inbound'){
   const i=data.intent;
   if(i.mode==='report'){
    await goto(task(arg),'results');
    if(!state().detail?.work?.self.canComplete)return toast('请核对本人办理资格');
    await business.act('report');
    reportRequest.fromCard=true;reportRequest.missing=i.missing;
    get('titleText').value=state().detail.name;
    get('source').value='WorkBuddy · 本人核对';
    if(i.missing)toast('尚未保存。请补选实际文件，不使用摘要代替。');
    else get('text').value=i.text;
    return;
   }
   const bound=offer.bound;
   if(bound){
    await send('receive',arg,bound.key);
    return modal('已送回原任务',para('回到原任务查询原操作。没有保存正式要求。'));
   }
   await goto(task(arg));
   const view=state().detail?.work;
   if(!view)throw Error('REVISION_CONFLICT');
   await send('start',arg,undefined,{...baseline(view),proposal:true});
   await reload(arg);return;
  }
  if(a==='undo'){
   const change=undo.get(id);
   if(!change||change.after!==drafts.get(id))return toast('已发生修改，请保留本人输入');
   if(change.before)drafts.set(id,change.before);else drafts.delete(id);
   undo.delete(id);render();return;
  }
  if(a==='start'){
   const local=draft(v);
   const start=await send('start',id,undefined,{...baseline(v),materials:selected(local),body:local.body});
   origin.set(start.key,JSON.stringify(local));undo.delete(id);
   await refresh();render();ask(start.key);return;
  }
  if(a==='copy'){
   try{await navigator.clipboard.writeText(get('ask').value);dialog.close();toast('请求已复制，请在目标 WorkBuddy 会话发送');}
   catch{get('ask').select();toast('请复制选中的请求');}return;
  }
  if(a==='back'){dialog.close();return;}
  if(a==='ask')return ask(j.key);
  if(a==='manual')return modal('带回 WorkBuddy 建议','<label>建议原文<textarea rows="7" maxlength="12000" id="candidate"></textarea></label>'+
   hint('请核对原任务及内容，不会自动发版。')+primary('接收建议','receive'));
  if(a==='receive'){
   await send('receive',id,j.key,{text:get('candidate').value});dialog.close();
   return inspect(id,j,false);
  }
  if(a==='stop'||a==='drop'){
   await send(a,id,j.key);origin.delete(j.key);review=undefined;await reload(id);return;
  }
  if(a==='check'||a==='compare')return inspect(id,j,a==='compare');
  if(['take','merge','publish'].includes(a)){
   const {x,v:current,local,conflict,stale}=review;
   if(x.key!==j.key||x.id!==id||conflict!==(a==='merge'))throw Error('REVISION_CONFLICT');
   if(a==='publish'){
    try{await send('publish',id,j.key,{...baseline(current),body:x.text,materials:selected(local),reason:brief(current)?.reason??''});}
    catch(e){if((await api('receipt',{key:j.key})).state!=='saved')throw e;}
    drafts.delete(id);
   }else{
    const body=conflict?get('merge').value:x.text;
    if(!body.trim())return toast('请填写合并后的正文');
    await send('take',id,j.key,{stamp:x.review,merge:conflict});
    drafts.set(id,{...baseline(current),body,items:stale?brief(current)?.materials??[]:local.items});
   }
   origin.delete(j.key);review=undefined;await reload(id);return;
  }
  if(a==='retry'){
   const batch=data.progress.find(b=>b.key===arg);
   return modal('核对原操作',para(identity(t))+hint('已成功的记录不会再次提交。')+
    (batch.failed==='follow'?input('nextDate','复看日期','','date'):'')+primary('确认补办','resume:'+arg));
  }
  if(a==='resume'){
   const r=await api('resumeBundle',{key:arg,id,date:get('nextDate')?.value??''});
   await reload(id,'results');
   if(!r.report)toast('未找到已登记的报告。请核对后重新选择原件登记。');
   return;
  }
  if(['read','later','clear'].includes(a)){
   const n=v.nodes.find(x=>x.id===arg);
   await api('reminder',{id,node:n.id,round:n.caseRound,version:n.version,choice:a});
   await refresh();render();
  }
 }
 return {status,act,inbound,register,progress,options,reminder,clear};
}
