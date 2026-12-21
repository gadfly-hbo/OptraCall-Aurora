// Local browser only. The workspace and actor are selected by the Host.
function knowledgeDesk({api,btn,card,dialog,drafts,empty,entry,esc,goto,identity,input,modal,refresh,render,row,tag,toast,business,state}){
 const {work,write,download,fileInput}=business;
 const button=(label,act,cls='')=>btn(label,'k-'+act,cls);
 const main=(label,act)=>button(label,act,'primary');
 const link=(label,act)=>button(label,act,'link');
 const small=s=>'<small>'+esc(s)+'</small>';
 const heading=s=>'<h3>'+esc(s)+'</h3>';
 const para=s=>'<p>'+esc(s)+'</p>';
 const get=id=>dialog.querySelector('#'+id);
 const val=id=>get(id)?.value??'';
 const opt=(id,name,on=false)=>'<option value="'+esc(id)+'"'+(on?' selected':'')+'>'+esc(name)+'</option>';
 const select=(id,label,html)=>'<label>'+label+'<select id="'+id+'">'+html+'</select></label>';
 const field=(id,label,v,max=20000)=>'<label>'+label+'<textarea id="'+id+'" maxlength="'+max+'">'+esc(v)+'</textarea></label>';
 const categories=['未分类','业务背景','指标口径','业务规则','战略方案','历史经验','数据说明','方法知识'];
 const changes={archive:'归档',unarchive:'取消归档',retire:'停用',restore:'恢复本机使用',restrict:'禁止外发',unrestrict:'解除外发限制',note:'备注'};
 const filterLabels={all:'全部',draft:'待整理',allowed:'已选用',archived:'已归档'};
 const tabs={brief:'正文',history:'版本与记录',uses:'使用情况'};
 const sourceLabel={manual:'直接输入',file:'文件原件',dialog:'选定对话',report:'阶段报告',self:'有效自办完成',delivery:'已验收交付',knowledge:'已有知识'};
 const idOf=x=>({id:x.id,version:x.version,rev:x.rev});
 const pointer=x=>({draftId:x.draftId,revision:x.revision});
 const asset=(id,version)=>({kind:'knowledge',id,version:Number(version)});
 const asRef=x=>({...asset(x.id,x.version),workspaceId:state().data.workspaceId,fingerprint:x.fingerprint});
 const scope=(x,data)=>data.allowed.some(p=>p.id===x.id&&p.version===x.version);
 const available=x=>!x.retired&&!x.archived;
 let form,changed=false,compare,terms='',results=[],usage=[],previous;
 const clear=()=>{form=compare=previous=null;changed=false;terms='';results=[];usage=[];};
 function cancel(){
  if(changed&&get('kName')&&!window.confirm('有未保存的内容。确定放弃本次编辑？'))return false;
  clear();return true;
 }
 dialog.addEventListener('cancel',e=>{if(!cancel())e.preventDefault();});
 dialog.addEventListener('input',()=>{if(get('kName'))changed=true;});
 function filtered(){
  const {data,pos}=state(),q=pos.query.trim().toLocaleLowerCase();
  const list=pos.filter==='draft'?data.notebook.drafts:data.assets.filter(k=>pos.filter==='archived'?k.archived:!k.archived&&
    (pos.filter!=='allowed'||scope(k,data)));
  return list.filter(k=>[k.name,k.category,k.summary].join(' ').toLocaleLowerCase().includes(q));
 }
 function rows(){
  return filtered().map(k=>k.draftId?card(heading(k.name)+small('空间草稿 · 第 '+k.revision+' 次保存')+
    row(tag(k.base?'基于 V'+k.base:'未确认')+link('继续编辑','edit:'+k.draftId+':'+k.revision))):
   entry({...k,summary:[k.retired?'已停用':k.blocked?'禁止外发':scope(k,state().data)?'已选用 · 仅本机':'本机查阅',k.summary].filter(Boolean).join(' · ')})).join('')||empty('这里还没有记录');
 }
 function list(){
  const {pos}=state();
  return '<section class="list"><div class="listhead stack">'+row('<h2>知识资产 <small id="count">'+filtered().length+'</small></h2>'+main('接收知识','new'))+
   '<div class="field"><input id="query" aria-label="筛选记录" placeholder="名称、分类或摘要" maxlength="200" value="'+esc(pos.query)+'">'+button('查找正文','search')+'</div>'+
   row('<div>'+Object.entries(filterLabels).map(([k,label])=>btn(label,'filter:'+k,'chip'+(pos.filter===k?' on':''))).join(' ')+'</div>')+
   row(link('本机发现','discovery')+link('知识包记录','packages')+link('保存范围','storage'))+
   '</div><div class="scroller">'+rows()+'</div></section>';
 }
 const usageInfo=u=>u?'任务 '+u.counts.tasks+' · Case '+u.counts.cases+' · 知识 '+u.counts.knowledge:'新知识，暂无引用';
 function reading(){
  const {detail,pos,data}=state(),k=detail.knowledge,s=k.snapshot;
  const tab=Object.hasOwn(tabs,pos.tab)?pos.tab:'brief';
  const active=k.current===k.version;
  const head=row(tag(k.state.retired?'已停用':k.state.archived?'已归档':k.limited?'禁止外发':'仅限本机查阅',k.limited||k.state.retired?'warn':'')+
   (!active?link('回到现行版','version:'+k.current):small('现行版 · '+k.at.slice(0,10))))+
   '<div class="tabs">'+Object.entries(tabs).map(([key,label])=>btn(label,'tab:'+key,key===tab?'on':'')).join('')+'</div>';
  let section='';
  if(tab==='history'){
   section=card(heading('确认版本')+k.history.versions.map(r=>row(link('查看 V'+r.version,'version:'+r.version)+small(r.name+' · '+r.recordedAt.slice(0,10))+
    (r.version!==k.version?button('比较','difference:'+r.version):tag('正在查看')))).join('')+
    (k.history.next?link('更早版本','older:'+k.history.next):''))+
    card(heading('管理记录')+(k.records.events.map(e=>para((changes[e.action]??'管理')+' · '+e.recordedAt.slice(0,10)+' '+e.text)).join('')||small('暂无管理记录')));
  }else if(tab==='uses'){
   const task=data.tasks.find(x=>x.id===k.origin?.taskId);
   const origins=[...(s.sources??[]).map(x=>({reference:x.reference,title:x.title})),...(s.materials??[])];
   section=card(heading('出处与原件')+para(s.source||'来源未知')+
    (task?row(small(sourceLabel[k.origin.kind]+' · '+identity(task))+link('回到原任务','task:'+task.id)):'')+
    origins.map((x,i)=>row(small(x.title+' · V'+(x.reference.version??'—'))+link('核对来源','source:'+i))).join('')+
    s.originals.map(f=>row(small(f.name+' · '+f.sizeBytes+' 字节')+button('取回原件','original:'+f.id))).join(''))+
    card(heading('V'+k.version+' 的正式使用')+small(usageInfo(k.usage))+
     k.usage.items.map((item,i)=>row('<b>'+esc(item.title)+'</b>'+button('查看引用','usage:'+i))+
      small(item.uses.map(u=>(u.current?'现行':'历史')+(u.version?' V'+u.version:'')).join(' · '))).join('')+
     small('仅查阅、当前讨论和个人编辑稿不计入正式引用。'));
  }else{
   section=card(heading('正文')+para(s.body||'仅保存原件，尚无解析正文')+(s.summary?small(s.summary):'')+
    small('适用范围　'+(s.scope||'未填写'))+(s.conditions?small('使用条件　'+s.conditions):'')+
    small('来源　'+(s.source||'来源未知'))+btn('查看出处与引用','tab:uses','link'));
  }
  const mutable=active&&!k.state.archived&&!k.state.retired;
  return head+section+'<div class="knowledge-actions">'+(!k.state.retired&&!k.state.archived?main('用于当前工作','use'):'')+
    (mutable?button('准备修订','revise'):'')+(active?button('管理','manage'):'')+'</div>';
 }
 function edit(s,config){
  form=config;changed=false;
  const old=config.target||config.saved?.base;
  const kind=config.from?.kind??'manual';
  const options=state().data.assets.filter(available);
  const attach=!old&&!config.saved&&['report','self','delivery'].includes(kind);
  modal(old?'修订 · '+s.name:attach?'提炼知识':'接收知识',
   small('本机空间 · '+(old?'当前确认版 V'+(config.target?.version??config.saved.base):sourceLabel[kind]))+
   (attach?select('kTarget','保存去向',opt('','新建知识')+options.map(x=>opt(x.id,'修订 '+x.name+' · V'+x.version)).join('')):'')+
   (!old&&!config.from&&!config.saved?select('kMode','资料来源',opt('manual','直接输入')+opt('file','本机文件')+opt('dialog','本人选定的对话片段')):'')+
   input('kName','名称',s.name)+field('kBody','正文或本人选定的片段',s.body,200000)+
   select('kCategory','分类',categories.map(x=>opt(x,x,s.category===x)).join(''))+field('kScope','适用范围',s.scope)+
   (kind==='manual'&&!s.sources?.length&&!s.materials?.length&&!s.outcomes?.length?field('kSource','来源',s.source):small('来源　'+(s.source||sourceLabel[kind])))+
   (config.saved?.originals??s.originals??[]).map(f=>small(f.name??'已选原件')).join('')+
   '<label>附加原件（不自动解析）<input id="file" type="file"></label>'+
   '<details><summary>摘要、条件与语义别名</summary>'+field('kSummary','摘要',s.summary)+field('kConditions','使用条件',s.conditions)+field('kAliases','别名',s.semantics?.aliases)+'</details>'+
   small('保存到个人空间后可接续，正式确认前不进入检索和使用统计。')+
   row(button('保存到空间草稿','save')+main('保存并比较','compare'))+
   (config.saved?link('另存个人草稿','fork'):''));
 }
 async function openDraft(d){
  const saved=await work('kDraft',pointer(d));
  if(saved.confirmed)return toast('已经确认，请刷新目录');
  edit(saved.snapshot,{saved,from:saved.from});
 }
 async function showCompare(d){
  compare=await work('kCompare',pointer(d));
  if(!compare.stamp)return toast('版本已变化，请刷新目录');
  const {snapshot:s,old,base,usage,limited,matches}=compare;
  const describe=x=>heading(x.name)+para(x.body||'仅原件')+small([x.category,x.scope,x.conditions,x.source,x.summary,x.semantics.aliases].filter(Boolean).join(' · '));
  modal('确认 V'+(base+1),(old?card(heading('现有 V'+base)+describe(old)):'')+card(heading('拟确认内容')+describe(s))+
   compare.originals.map(f=>small(f.name+' · '+f.sizeBytes+' 字节')).join('')+
   (matches?tag('另有 '+matches+' 份同名知识，请核对','warn'):'')+
   (limited?tag('沿用来源限制 · 禁止外发','warn'):'')+
   small(usageInfo(usage)+'。原引用仍指向原版本。内容相同不新增版本。')+
   (usage?.items??[]).map(item=>small(item.title+' · '+item.uses.map(u=>(u.current?'现行':'历史')+(u.version?' V'+u.version:'')).join('、'))).join('')+
   row(button('继续编辑','resume')+main('确认新版本','confirm')));
 }
 async function directory(filter,notice){
  const {pos}=state();
  dialog.close();await refresh();Object.assign(pos,{query:'',filter});
  await gotoList();toast(notice);
 }
 async function gotoList(){
  await state().showList();
 }
 async function open(k,tab='brief'){
  clear();await refresh();return goto(asset(k.id,k.version),tab);
 }
 function useForm(task){
  const k=state().detail.knowledge;
  previous=task;
  modal(task?'加入任务编辑稿':'依据此版新建任务',heading(k.snapshot.name+' · V'+k.version)+
   (task?para(identity(task)):input('kTask','任务名称',''))+
   select('kRange','使用方式',opt('metadata','背景参考 · 仅出处')+opt('excerpt','直接引用 · 原文节选')+opt('full','正式依据 · 全文')+opt('summary','正式依据 · 摘要'))+
   field('kPart','按需填写唯一原文片段或本人摘要')+para(k.snapshot.body)+
   small('只加入编辑稿。正式保存说明书后计入使用情况。')+main(task?'加入编辑稿':'建立并加入编辑稿','attach'));
 }
 async function apply(k){
  const kind=val('kRange'),range={kind},part=val('kPart'),body=k.snapshot.body;
  if(kind==='excerpt'){
   const start=body.indexOf(part);
   if(!part||start<0||start!==body.lastIndexOf(part))return toast('请选择唯一连续的原文片段');
   range.start=Array.from(body.slice(0,start)).length;range.end=range.start+Array.from(part).length;
  }else if(kind==='summary')range.text=part;
  const selection={reference:k.reference,range};
  if(!previous){
   const result=await write('kTask',{...selection,name:val('kTask')});
   await refresh();return goto({kind:'task',id:result.id});
  }
  const id=previous.id;
  if(drafts.has(id))return toast('此任务有未保存输入，请先返回任务保存');
  const v=await work('taskView',{id}),base=v.draft??v.current;
  if(v.item.revision!==previous.revision||base?.references.length)return toast('任务已变化或有原端专属引用，请从任务核对');
  const materials=(base?.materials??[]).map(({reference,range})=>({reference,range}));
  await write('editDraft',{id,rev:v.item.revision,collab:v.chat.revision,draft:v.draft?.revision??0,version:v.current?.version??0,
   body:base?.body??'',reason:base?.reason??'',materials:[...materials,selection]});
  await refresh();return goto({kind:'task',id});
 }
 async function act(action,arg,index){
  const {data,detail:t,pos}=state(),v=t?.work,k=t?.knowledge;
  if(action==='new')return edit({},{});
  if(action==='edit')return openDraft({draftId:arg,revision:Number(index)});
  if(action==='resume')return openDraft(compare);
  if(action==='revise')return edit(k.snapshot,{target:idOf(k)});
  if(['report','delivery','self','copy'].includes(action)){
   const r=v?.reports[arg],d=v?.deliveries[arg],self=v?.self?.current;
   const from=action==='report'?{kind:'report',taskId:r.taskId,reportId:r.reportId,version:r.version}:
    action==='delivery'?{kind:'delivery',taskId:t.id,deliveryId:d.id,version:d.version}:
    action==='self'?{kind:'self',taskId:t.id,record:self.id,version:self.taskRevision}:{kind:'knowledge',...idOf(k)};
   return edit(await work('kSeed',{from}),{from});
  }
  if(['compare','save','fork'].includes(action)){
   if(!val('kName').trim())return toast('请填写名称');
   const mode=val('kMode'),from=form.from??(mode?{kind:mode}:undefined);
   const target=data.assets.find(x=>x.id===val('kTarget'));
   if(mode==='dialog'&&!val('kBody').trim())return toast('请粘贴本人选定的片段');
   const args={...(form.saved?pointer(form.saved):{}),target:target?idOf(target):form.target,from,
    name:val('kName'),body:val('kBody'),scope:val('kScope'),category:val('kCategory'),summary:val('kSummary'),
    conditions:val('kConditions'),aliases:val('kAliases'),source:get('kSource')?val('kSource'):undefined,fork:action==='fork',file:await fileInput()};
   const d=await write('kSave',args);
   changed=false;
   if(action!=='compare'||!args.body.trim())return directory('draft',args.body.trim()?'已保存个人草稿':'仅保存原件，补充正文后可确认');
   form={saved:{...d,base:form.saved?.base??form.target?.version},from};
   await refresh();
   try{await showCompare(d);}catch(e){
    await openDraft(d);toast('草稿已保存，原版本或来源已变化。请核对后另存。');return;
   }
   return;
  }
  if(action==='confirm'){
   const result=await write('kConfirm',{...pointer(compare),stamp:compare.stamp});
   pos.filter='all';pos.query='';await open(result);return toast(result.changed?'已确认 V'+result.version:'内容相同，已保留原版');
  }
  if(action==='version')return open({id:k.id,version:arg});
  if(action==='older'){
   const {history}=await work('kView',{...idOf(k),before:Number(arg)});
   k.history.versions.push(...history.versions);k.history.next=history.next;return render();
  }
  if(action==='difference'){
   const prior=await work('kView',{id:k.id,version:Number(arg)});
   const read=x=>card(heading('V'+x.version+' · '+x.snapshot.name)+para(x.snapshot.body)+small(x.snapshot.scope+' · '+x.snapshot.conditions));
   return modal('版本比较',read(k)+read(prior));
  }
  if(action==='task')return goto({kind:'task',id:arg},'results');
  if(action==='source'){
   const x=[...(k.snapshot.sources??[]),...(k.snapshot.materials??[])][arg],r=x.reference;
   if(r.kind==='knowledge')return open(r);
   if(r.kind==='package')return modal('原知识包',heading(x.title)+small(x.origin.package.package_id+' · '+x.origin.package.package_version)+para(x.origin.sourceDeclaration??'仅保留接收记录'));
   const m=await work('material',{reference:r,range:x.range??{kind:'full'}});
   return modal('来源原文',heading(x.title)+para(m.snapshot.body??'仅保留出处或原件')+(r.taskId?link('查看原任务','task:'+r.taskId):''));
  }
  if(action==='original'){
   const file=await work('kOriginal',{id:t.id,version:k.version,contentId:arg});
   return download(file.name,Uint8Array.fromBase64(file.bytes));
  }
  if(action==='usage'){
   const item=k.usage.items[arg];usage=item.uses;
   const lines=[];
   for(const u of usage){
    if(u.slot==='task_brief'&&u.version){
     const exact=await api('read',{item:{kind:'task',id:item.id,version:u.version}});
     for(const m of exact.materials??[]){
      const r=m.reference;
      if(r.kind!=='knowledge'||r.id!==k.id||r.version!==k.version)continue;
      const {snapshot}=await work('material',{reference:r,range:m.range});
      lines.push(card(heading('说明书 V'+u.version+' · '+({excerpt:'直接引用',metadata:'背景参考',full:'正式依据',summary:'正式依据 · 摘要'})[m.range.kind])+
       para(snapshot.body??'仅出处')+link('查看当时要求','brief:'+item.id+':'+u.version)));
     }
    }else lines.push(small((({task_handoff:'交接快照',knowledge:'知识来源',case_record:'决定与反馈',goal_definition:'目标'})[u.slot]??'业务引用')+(u.version?' · V'+u.version:'')));
   }
   const jump=item.kind==='task'?link('回到原任务','task:'+item.id):item.kind==='case'?link('查看 Case','case:'+item.id):
    item.kind==='knowledge'&&item.uses[0]?.version?link('查看知识','linked:'+item.id+':'+item.uses[0].version):'';
   return modal(item.title,heading('引用自 V'+k.version)+lines.join('')+jump);
  }
  if(action==='linked')return open({id:arg,version:index});
  if(action==='brief')return goto({kind:'task',id:arg,version:Number(index)});
  if(action==='case')return goto({kind:'case',id:arg});
  if(action==='manage'){
   const actions=[k.state.archived?'unarchive':'archive',k.state.retired?'restore':'retire',...(!k.state.outboundBlocked?['restrict']:[])];
   return modal('知识管理',heading(t.name+' · V'+t.version)+small('归档收起记录，停用阻止新增使用。恢复不自动恢复已撤销的选用范围。')+
    row(actions.map(a=>button(changes[a],'manageAction:'+a)).join('')));
  }
  if(action==='manageAction'){
   if(arg==='retire')return modal('停用知识',heading(t.name)+field('kNote','停用原因')+small('历史引用保持原版本。')+main('确认停用','retire'));
   action=arg;
  }
  if(Object.hasOwn(changes,action)){
   const result=await write('kManage',{...idOf(k),change:action,note:val('kNote')});
   if(action==='archive'||action==='unarchive')pos.filter=action==='archive'?'archived':'all';
   await open(result);return toast('已记录 · '+changes[action]);
  }
  if(action==='discovered'){
   const allowed=await api('discoverLocal',{taskId:t.id});
   if(!allowed.some(r=>r.id===arg&&r.version===Number(index))){
    t.discovered=allowed;render();return toast('已撤销或版本已变化');
   }
   return open({id:arg,version:index});
  }
  if(action==='use')return modal('用于当前工作',heading(t.name+' · V'+k.version)+
   button('仅用于本次讨论','discuss')+button('依据此版新建任务','newTask')+button('另存为新知识','copy')+
   heading('加入已有任务的编辑稿')+data.tasks.filter(x=>!['done','terminated'].includes(x.status)).map(x=>button(esc(identity(x)),'put:'+x.id,'entry')).join(''));
  if(action==='discuss')return modal('仅用于本次讨论',heading(t.name+' · V'+k.version)+para(k.snapshot.body)+small('本机临时查看，不计正式引用，不发送给模型。'));
  if(action==='newTask')return useForm(null);
  if(action==='put')return useForm(data.tasks.find(x=>x.id===arg));
  if(action==='attach')return apply(k);
  if(action==='storage'){
   const reports=await work('kReportCount');
   return modal('本机保存范围',heading('个人空间 · 随原件备份')+para('未确认草稿 '+data.notebook.drafts.length+' 份，共保存 '+data.notebook.savedRevisions+' 次修订。阶段报告 '+reports+' 版。')+
    small('原件包含保存的修订和报告清单。未提交文字、临时查看和本机选用范围不随原件恢复。'));
  }
  if(action==='packages'){
   const page=await work('kPackages',{offset:Number(arg??0)});
   return modal('知识包接收记录',page.items.map(x=>card(heading(x.name)+small(x.recordedAt.slice(0,10)+' · '+(x.status==='completed'?'已完成':'待处理')))).join('')||empty('暂无接收记录'));
  }
  if(action==='search')return modal('查找正文',input('kQuery','关键词、概念或别名',pos.query)+small('检索已确认的版本，不包含草稿。')+main('查找','find'));
  if(action==='find'){
   terms=val('kQuery').trim()||terms;
   if(!terms)return toast('请填写搜索内容');
   const r=await work('kSearch',{q:terms,semantic:!arg,offset:Number(arg??0)});results=r.items;
   return modal('查找正文',input('kQuery','关键词、概念或别名',terms)+row(small(r.semantic==='ready'?'关键词与本机语义结果':'关键词结果 · 语义未连接或暂不可用')+main('查找','find'))+
    (results.map((x,i)=>button(row('<b>'+esc(x.name)+'</b>'+tag('V'+x.version))+para(x.match)+
     small([x.basis,x.source||'来源未知',x.retired?'已停用':x.limited?'禁止外发':'仅本机'].join(' · ')),'hit:'+i,'entry')).join('')||empty('没有匹配的正式知识'))+
    (r.next?button('下一页','find:'+r.next):''));
  }
  if(action==='hit')return open(results[arg]);
  if(action==='discovery')return modal('本机发现',small('默认仅查这次。可指定本机工作台下次优先查阅的准确版本，换版或停止使用后失效。')+
   para('WorkBuddy 模型未获资料权限。仅限本机，不开启聊天自动发现。')+
   data.assets.filter(x=>available(x)&&!x.blocked).map(x=>'<label><input type="checkbox" name="allowed" value="'+x.id+'" '+(scope(x,data)?'checked':'')+'> '+esc(x.name)+' · V'+x.version+'</label>').join('')+
   row(button('撤销选用','revoke')+main('保存选用','allow')));
  if(action==='allow'||action==='revoke'){
   const assets=action==='revoke'?[]:Array.from(dialog.querySelectorAll('[name=allowed]:checked'),el=>asRef(data.assets.find(x=>x.id===el.value)));
   await api('allowLocal',{assets});return directory(assets.length?'allowed':'all',assets.length?'已保存本机范围':'已撤销本机选用');
  }
 }
 return {act,reading,rows,list,filtered,cancel,clear,dirty:()=>changed};
}
