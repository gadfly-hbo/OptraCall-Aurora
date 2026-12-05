(function (D) {
  'use strict';
  const h = D.h, icon = D.icon;
  let focusReturn = null, assistantFocusReturn = null, toastTimer, assistantTimer;
  const navItems = [['home', 'home', '工作台'], ['cases', 'cases', 'Case'], ['tasks', 'tasks', '任务'], ['management', 'target', '战略与目标'], ['knowledge', 'book', '知识资产']];
  const titleFor = route => route.startsWith('task/') ? '任务' : route.startsWith('case/') ? 'Case' : route.startsWith('project/') ? '项目' : ({home:'工作台',cases:'Case',tasks:'任务',management:'战略与目标',knowledge:'知识资产',settings:'设置'}[route] || '工作台');
  D.toast = message => {
    clearTimeout(toastTimer);
    const region = document.getElementById('toast-region');
    if (region) region.innerHTML = `<div class="toast" role="status">${icon('check', 15)}${h(message)}</div>`;
    toastTimer = setTimeout(() => { const element = document.getElementById('toast-region'); if (element) element.innerHTML = ''; }, 3600);
  };
  D.commit = message => { D.save(); D.render(); if (message) D.toast(message); };
  D.go = route => {
    if (location.hash.slice(1) === route) { D.ui.sidebar = false; D.render(); }
    else location.hash = route;
  };
  const describeFocus = element => {
    if (!element || element === document.body) return null;
    if (element.id) return '#' + CSS.escape(element.id);
    const attrs=['data-action','data-go','data-id','data-value','data-tab','data-case','data-project','aria-label'];
    const parts=attrs.filter(attr=>element.hasAttribute(attr)).map(attr=>`[${attr}="${CSS.escape(element.getAttribute(attr))}"]`).join('');
    return parts ? element.tagName.toLowerCase()+parts : null;
  };
  const restoreFocus = () => { const previous = focusReturn; focusReturn = null; requestAnimationFrame(() => { const target=previous&&document.querySelector(previous); (target || document.getElementById('main-content'))?.focus(); }); };
  D.openModal = options => { focusReturn = describeFocus(document.activeElement); D.ui.modal = options; D.ui.detail = null; D.ui.search = false; D.render(); requestAnimationFrame(() => document.querySelector('.modal [autofocus],.modal input:not([type=hidden]),.modal textarea,.modal select,.modal .icon-btn')?.focus()); };
  D.closeModal = () => { D.ui.modal = null; D.render(); restoreFocus(); };
  D.error = message => { const element = document.querySelector('.modal .form-error'); if (element) { element.textContent = message; element.setAttribute('tabindex', '-1'); element.focus(); } else D.toast(message); };
  D.showDetail = (title, body) => { focusReturn = describeFocus(document.activeElement); D.ui.detail = {title, body}; D.ui.modal = null; D.ui.search = false; D.render(); requestAnimationFrame(() => document.querySelector('.detail-panel .icon-btn')?.focus()); };
  D.actions['close-modal'] = () => D.closeModal();
  D.actions['close-detail'] = () => { D.ui.detail = null; D.render(); restoreFocus(); };
  D.actions['toggle-menu'] = () => { D.ui.sidebar = !D.ui.sidebar; D.render(); if (D.ui.sidebar) requestAnimationFrame(() => document.querySelector('.sidebar .sidebar-close')?.focus()); };
  D.actions['close-menu'] = () => { D.ui.sidebar = false; D.render(); requestAnimationFrame(() => document.querySelector('.mobile-menu')?.focus()); };
  D.actions['toggle-theme'] = () => { D.state.settings.theme = D.state.settings.theme === 'dark' ? 'light' : 'dark'; D.commit(); };
  D.actions['workspace-info'] = () => D.showDetail('澄川零售 · 本地工作空间', `<div class="callout callout-purple">${icon('shield')}<div>这是可交互的概念原型，全部为示例数据。当前操作仅保存在本浏览器，不会调用真实模型、发布工单或上传知识。</div></div><div class="divider"></div><dl class="data-kv"><dt>工作空间</dt><dd>澄川零售</dd><dt>当前角色</dt><dd>林悦 · 管理者</dd><dt>业务管理</dt><dd>本地优先，Case 与任务持续保存</dd><dt>知识服务</dt><dd>选择发布的版本供外部协作者读取</dd><dt>智能辅助</dt><dd>Pi 支撑管理协作；此原型为模拟回复</dd></dl><div class="divider"></div><button class="btn btn-secondary" data-go="settings">${icon('settings',16)}打开设置</button>`);
  D.actions['notifications'] = () => {
    const pending = D.state.tasks.filter(task => task.status === 'review' || task.status === 'cloud-delivered');
    D.showDetail('待处理事项', `<p class="muted small" style="margin-bottom:18px">集中处理交付、澄清和版本变化。</p>${pending.map(task => `<button class="list-row" style="width:100%;text-align:left" data-go="task/${h(task.id)}"><span>${h(task.title)}<span class="small muted" style="display:block">${task.status === 'review' ? '交付已接收，等待验收' : '有新交付，等待接收'}</span></span>${D.badge(task.status)}</button>`).join('') || '<div class="empty-state">暂时没有待处理交付。</div>'}<div class="divider"></div><button class="list-row" style="width:100%;text-align:left" data-go="knowledge"><span>客户运营口径有新版待发布<span class="small muted" style="display:block">本地版与云端版可分别查看</span></span>${icon('chevron',16)}</button>`);
  };
  D.actions['demo-help'] = () => D.showDetail('如何体验这份原型', `<div class="stack"><div class="callout callout-purple">${icon('sparkle')}<div>原型使用虚构企业与示例数据。所有模型回复、外部执行与云端状态均为模拟；可以自由体验并恢复示例。</div></div><div><h3 class="section-title">建议先体验三条路径</h3><p class="doc-copy">1. Case → 新建任务 → AI 助手补齐说明书 → 外发任务。\n2. 任务 → 待验收 → 查看准确交付 → 验收通过或要求补充。\n3. 知识资产 → 查看本地版与云端版 → 发布；在设置中模拟离线，再体验待同步与恢复。</p></div><div><h3 class="section-title">保留清楚的管理边界</h3><p class="doc-copy">项目是可选层，Case 可以直接创建任务。\n战略与目标可关联，也可以稍后补充。\n任务验收不会自动关闭 Case、达成目标或发布知识。\nAI 助手的建议需要被采用后才写入任务说明书。</p></div><button class="btn btn-secondary" data-action="reset-demo">${icon('refresh',16)}恢复示例数据</button></div>`);
  D.actions['reset-demo'] = () => D.openModal({title:'恢复示例数据',description:'恢复这份原型的初始示例。只影响本浏览器中的演示记录。',form:'reset-demo',body:'<div class="callout">新建的演示 Case、任务、说明书修订和发布记录将被重置。</div>',submitLabel:'确认恢复'});
  D.forms['reset-demo'] = () => { D.state = structuredClone(D.initial); D.ui.modal = null; D.ui.detail = null; D.ui.assistant = false; D.ui.assistantMessages = []; D.ui.assistantProposal = null; D.save(); D.go('home'); D.render(); D.toast('已恢复示例数据'); };
  const searchable = () => [...D.state.cases.map(item => ({title:item.title,kind:'Case',route:'case/'+item.id,icon:'cases'})),...D.state.tasks.map(item=>({title:item.title,kind:'任务 · '+item.code,route:'task/'+item.id,icon:'tasks'})),...D.state.assets.map(item=>({title:item.title,kind:'知识资产 · v'+item.version,route:'knowledge',icon:'book'}))];
  function searchRows(query) { const results=searchable().filter(item=>item.title.toLowerCase().includes(query.toLowerCase())).slice(0,9); return results.length ? results.map(item=>`<button class="search-result" data-go="${h(item.route)}"><span class="result-icon">${icon(item.icon,17)}</span><span><span class="search-result-title">${h(item.title)}</span><span class="search-result-kind" style="display:block">${h(item.kind)}</span></span>${icon('chevron',14)}</button>`).join('') : '<div class="empty-state"><h3>没有找到相关内容</h3><p>试试任务名称、Case 名称或业务术语。</p></div>'; }
  D.actions['open-search'] = () => { focusReturn=describeFocus(document.activeElement);D.ui.search=true;D.ui.modal=null;D.ui.detail=null;D.render();requestAnimationFrame(()=>document.getElementById('global-search-input')?.focus()); };
  D.actions['close-search'] = () => { D.ui.search=false;D.render();restoreFocus(); };
  D.openAssistant = (prompt, taskId) => {
    if(!D.ui.assistant)assistantFocusReturn=describeFocus(document.activeElement);
    D.ui.modal=null;D.ui.detail=null;D.ui.search=false;
    const route = D.ui.route.split('/');
    const currentTask = taskId ? D.findTask(taskId) : route[0]==='task' ? D.findTask(route[1]) : route[0]==='case' ? D.state.tasks.find(task=>task.caseId===route[1] && ['ready','draft','changes'].includes(task.status)) : null;
    if (D.ui.assistantTask !== (currentTask?.id || null)) { D.ui.assistantMessages=[]; D.ui.assistantProposal=null; }
    D.ui.assistantTask=currentTask?.id || null;D.ui.assistant=true;D.render();
    if(prompt) generateAssistant(prompt); else requestAnimationFrame(()=>document.getElementById('assistant-prompt')?.focus());
  };
  D.actions['open-assistant'] = element => D.openAssistant(element.dataset.prompt || '', element.dataset.task || element.dataset.id);
  D.actions['assistant'] = D.actions['open-assistant'];
  D.actions['assistant-suggest'] = element => generateAssistant(element.dataset.prompt);
  D.actions['close-assistant'] = () => { clearTimeout(assistantTimer);D.ui.assistantBusy=false;D.ui.assistant=false;D.ui.assistantOperation=(D.ui.assistantOperation||0)+1;D.render();requestAnimationFrame(()=>{const target=assistantFocusReturn&&document.querySelector(assistantFocusReturn);(target||document.getElementById('main-content'))?.focus();}); };
  D.actions['stop-assistant'] = () => { clearTimeout(assistantTimer);D.ui.assistantBusy=false;D.ui.assistantOperation=(D.ui.assistantOperation||0)+1;D.ui.assistantMessages.push({role:'agent',text:'已停止本次模拟生成，业务记录未改变。'});D.render(); };
  D.forms['assistant-chat'] = data => { const prompt=String(data.get('prompt')||'').trim();if(prompt)generateAssistant(prompt); };
  function generateAssistant(prompt) {
    if(D.ui.assistantBusy)return;
    const task=D.findTask(D.ui.assistantTask);
    D.ui.assistantMessages.push({role:'user',text:prompt});D.ui.assistantBusy=true;D.ui.assistantProposal=null;
    const operation=(D.ui.assistantOperation||0)+1;D.ui.assistantOperation=operation;D.render();
    assistantTimer=setTimeout(()=>{
      if(D.ui.assistantOperation!==operation)return;
      D.ui.assistantBusy=false;
      if(task && !/进展|优先|风险|变化|变更/.test(prompt)){
        const acceptance='1. 每项结论对应可回查的证据与准确资料版本。\n2. 明确已知事实、备选解释和仍需补证的内容。\n3. 交付注明适用对象、期间、局限及建议验证方式。\n4. 由任务负责人根据本说明书确认交付，不以外部完成声明替代验收。';
        D.ui.assistantMessages.push({role:'agent',text:'我结合当前 Case 与说明书，建议把交付和验收条件写得更具体，减少外部执行者对范围和交付的猜测。以下为模拟建议，采用后将保存为说明书新版本。'});
        const source=D.findCase(task.caseId);
        const brief={background:task.brief.background||source?.description||`围绕「${task.title}」明确需要解决的问题。`,deliverables:task.brief.deliverables||`提交「${task.title}」的成果说明、支持依据、未完成事项与适用限制。`,constraints:task.brief.constraints||'使用本任务明确提供的资料与获准业务上下文；本次交付不直接执行触达、付款、上线等经营动作。',acceptance};
        D.ui.assistantProposal={taskId:task.id,baseVersion:task.briefVersion,acceptance,brief};
      }else if(/风险|变化|变更/.test(prompt)){
        const outdated=D.state.tasks.filter(t=>t.contextRefs.some(ref=>(D.findAsset(ref.assetId)?.version||ref.version)>ref.version));
        D.ui.assistantMessages.push({role:'agent',text:`当前有 ${outdated.length} 项任务仍引用较早的知识版本。建议先核对「客户分层与复购口径」的观察窗变化，再决定哪些说明书需要修订。历史引用应继续保留，不自动切换到新版。\n\n可以到知识资产查看本地版、云端版和相关任务。此回复为原型模拟。`});
      }else{
        const review=D.state.tasks.filter(t=>t.status==='review'),running=D.state.tasks.filter(t=>t.status==='running');
        D.ui.assistantMessages.push({role:'agent',text:`建议先处理 ${review.length} 项待验收交付，再推进待外发任务。当前 ${running.length} 项任务正在外部执行。\n\n「提升新客 30 日复购」仍需观察业务结果，任务验收完成后也应继续保留 Case 的反馈与判断。\n\n我可以协助澄清要求、编写说明书或整理版本变化。此回复为原型模拟。`});
      }
      D.render();requestAnimationFrame(()=>{const body=document.querySelector('.assistant-body');if(body)body.scrollTop=body.scrollHeight;});
    },420);
  }
  D.actions['assistant-apply'] = () => {
    const proposal=D.ui.assistantProposal,task=proposal&&D.findTask(proposal.taskId);
    if(!task)return;
    if(task.briefVersion!==proposal.baseVersion){D.toast('说明书已有新版本，请重新生成建议后再采用。');return;}
    task.briefHistory=task.briefHistory||[];task.briefHistory.push({version:task.briefVersion,brief:structuredClone(task.brief),contextRefs:structuredClone(task.contextRefs),date:'刚刚'});
    task.brief={...task.brief,...(proposal.brief||{acceptance:proposal.acceptance})};task.briefVersion+=1;
    if(['draft','ready'].includes(task.status))task.status=Object.values(task.brief).every(value=>String(value).trim())?'ready':'draft';
    task.history.unshift({text:`采用 AI 辅助建议，说明书更新为 v${task.briefVersion}`,date:'刚刚'});
    D.activity(`林悦更新了「${task.title}」说明书 v${task.briefVersion}`);D.ui.assistantProposal=null;D.ui.assistantMessages.push({role:'agent',text:`已采用建议并保存说明书 v${task.briefVersion}。这次操作没有外发任务。`});D.commit('已采用建议并保存说明书新版本');
  };
  D.actions['assistant-discard'] = () => {D.ui.assistantProposal=null;D.render();};
  function assistantHTML(){if(!D.ui.assistant)return '';const task=D.findTask(D.ui.assistantTask),proposal=D.ui.assistantProposal;return `<aside class="assistant-panel" role="region" aria-label="AI 助手"><header class="assistant-header"><div class="assistant-heading"><span class="assistant-symbol">${icon('sparkle',17)}</span>AI 助手<span class="badge badge-gray">模拟</span></div><button class="icon-btn" data-action="close-assistant" aria-label="关闭 AI 助手">${icon('close',17)}</button></header><div class="assistant-body">${task?`<div class="assistant-context">${icon('tasks',13)}正在协助：${h(task.title)}</div>`:''}${!D.ui.assistantMessages.length?`<div class="assistant-intro"><span class="assistant-symbol" style="margin:auto;width:40px;height:40px">${icon('sparkle',23)}</span><h3>把工作说明白，推进更轻松</h3><p>结合当前业务上下文，协助澄清要求、编写任务说明和理解进展。</p></div><div class="assistant-suggestions">${(task?['补齐这份任务的验收标准','检查上下文版本变化','总结当前工作进展']:['总结当前工作进展','检查上下文版本变化']).map(text=>`<button data-action="assistant-suggest" data-prompt="${h(text)}">${icon('sparkle',14)}${h(text)}${icon('arrow',14)}</button>`).join('')}</div>`:''}${D.ui.assistantMessages.map(message=>`<div class="assistant-message ${message.role}">${message.role==='agent'?`<div class="assistant-message-label">${icon('sparkle',12)}AI 助手 · 模拟回复</div>`:''}${h(message.text)}</div>`).join('')}${D.ui.assistantBusy?'<div class="assistant-message muted small" role="status">正在准备模拟建议…</div>':''}${proposal?`<div class="assistant-proposal"><strong>建议补充 · 任务说明书</strong>${Object.entries(proposal.brief||{acceptance:proposal.acceptance}).map(([key,value])=>`<p><span class="small muted">${({background:"背景与目的",deliverables:"交付物",constraints:"范围与约束",acceptance:"验收标准"})[key]}</span><br>${h(value)}</p>`).join('')}<div class="row"><button class="btn btn-primary btn-small" data-action="assistant-apply">${icon('check',13)}采用并保存新版本</button><button class="btn btn-quiet btn-small" data-action="assistant-discard">暂不采用</button></div></div>`:''}</div><div class="assistant-composer"><form data-form="assistant-chat"><label for="assistant-prompt" class="sr-only">向 AI 助手提问</label><textarea id="assistant-prompt" name="prompt" placeholder="说说你想推进什么…" ${D.ui.assistantBusy?'disabled':''}></textarea>${D.ui.assistantBusy?`<button type="button" class="assistant-send" data-action="stop-assistant" aria-label="停止模拟生成">${icon('close',14)}</button>`:`<button class="assistant-send" type="submit" aria-label="发送给 AI 助手">${icon('arrow',15)}</button>`}</form><div class="assistant-footnote"><span>Pi 智能支撑 · ${h(D.state.settings.modelName)}</span><span>原型未调用真实模型</span></div></div></aside>`;}
  function overlays(){let html='';const modal=D.ui.modal;if(modal){html+=`<div class="modal-backdrop" data-backdrop="modal"><section class="modal ${modal.wide?'wide':''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-header"><div><h2 class="modal-title" id="modal-title">${h(modal.title)}</h2>${modal.description?`<p class="modal-description">${h(modal.description)}</p>`:''}</div><button class="icon-btn" type="button" data-action="close-modal" aria-label="关闭对话框">${icon('close',18)}</button></header><form data-form="${h(modal.form||'')}"><div class="modal-body"><div class="form-error" role="alert"></div>${modal.body||''}</div><footer class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button>${modal.form?`<button type="submit" class="btn btn-primary">${h(modal.submitLabel||'保存')}</button>`:''}</footer></form></section></div>`;}if(D.ui.detail){html+=`<div class="detail-backdrop" data-backdrop="detail"><section class="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detail-title"><header class="detail-header"><h2 id="detail-title">${h(D.ui.detail.title)}</h2><button class="icon-btn" data-action="close-detail" aria-label="关闭详情">${icon('close',19)}</button></header><div class="detail-body">${D.ui.detail.body}</div></section></div>`;}if(D.ui.search){html+=`<div class="search-backdrop" data-backdrop="search"><section class="search-modal" role="dialog" aria-modal="true" aria-label="搜索工作空间"><div class="search-input-row">${icon('search',20)}<label class="sr-only" for="global-search-input">搜索工作空间</label><input id="global-search-input" placeholder="搜索 Case、任务或知识…" autocomplete="off"><button class="icon-btn" data-action="close-search" aria-label="关闭搜索">${icon('close',17)}</button></div><div class="search-results" id="global-search-results">${searchRows('')}</div><footer class="search-foot">仅搜索本原型示例记录 · Esc 关闭</footer></section></div>`;}return html+assistantHTML();}
  D.render = () => {
    const currentFocus=describeFocus(document.activeElement);
    const route=D.ui.route,parts=route.split('/'),view=D.views[parts[0]],active=parts[0]==='case'||parts[0]==='project'?'cases':parts[0]==='task'?'tasks':parts[0];
    document.documentElement.dataset.theme=D.state.settings.theme||'light';document.title=titleFor(route)+' · Optracall';
    const content=view?view(parts[1]):'<div class="empty-state"><h1>这个页面暂不可用</h1><button class="btn btn-primary" data-go="home">返回工作台</button></div>';
    document.getElementById('app').innerHTML=`<a class="skip-link" href="#main-content">跳到主要内容</a><div class="app-shell"><div class="sidebar-scrim ${D.ui.sidebar?'is-open':''}" data-action="close-menu"></div><aside class="sidebar ${D.ui.sidebar?'is-open':''}" aria-label="主要导航"><div class="brand"><span class="brand-mark" aria-hidden="true"><span></span><i></i></span><div><strong>OptraCall</strong><span class="brand-tagline">持续做出更好的决策</span></div><button class="icon-btn sidebar-close" data-action="close-menu" aria-label="关闭导航">${icon('close',18)}</button></div><button class="workspace-switcher" data-action="workspace-info"><span class="workspace-avatar">澄</span><span><span class="workspace-name">澄川零售</span><span class="workspace-type" style="display:block">本地工作空间</span></span><span class="down">${icon('down',13)}</span></button><p class="nav-heading">工作空间</p><nav class="primary-nav">${navItems.map(([id,name,label])=>`<button class="nav-item ${active===id?'active':''}" data-go="${id}" ${active===id?'aria-current="page"':''}>${icon(name,18)}<span>${label}</span>${id==='tasks'?`<span class="nav-count">${D.state.tasks.filter(t=>t.status==='review').length}</span>`:''}</button>`).join('')}</nav><div class="sidebar-rule"></div><p class="nav-heading">关注的 Case</p><div class="pinned-cases">${D.state.cases.slice(0,3).map((item,index)=>`<button class="pinned-case" data-go="case/${h(item.id)}"><span class="case-dot ${index===2?'amber':''}"></span><span>${h(item.title)}</span></button>`).join('')}</div><div class="sidebar-spacer"></div><div class="sidebar-note"><strong><i class="status-dot ${D.state.settings.offline?'offline':''}"></i>${D.state.settings.offline?'本地模式 · 云端待连接':'本地已保存'}</strong><span>${D.state.settings.offline?'知识发布将在恢复连接后同步':'让每一次推进都有迹可循'}</span></div><div class="sidebar-footer"><button class="nav-item ${active==='settings'?'active':''}" data-go="settings">${icon('settings',17)}设置</button><button class="icon-btn" data-action="demo-help" aria-label="原型使用说明">${icon('help',17)}</button></div></aside><div class="workspace-main"><header class="topbar"><div class="topbar-left"><button class="icon-btn mobile-menu" data-action="toggle-menu" aria-label="打开导航" aria-expanded="${D.ui.sidebar}">${icon('menu',20)}</button><span class="topbar-title">${h(titleFor(route))}</span><span class="topbar-separator"></span><span class="demo-badge">交互原型 · 示例数据</span></div><div class="topbar-right"><button class="global-search" data-action="open-search" aria-label="搜索工作空间">${icon('search',16)}<span>搜索工作空间</span><kbd>⌘ K</kbd></button><button class="icon-btn" data-action="toggle-theme" aria-label="${D.state.settings.theme==='dark'?'切换浅色主题':'切换深色主题'}">${icon(D.state.settings.theme==='dark'?'sun':'moon',17)}</button><button class="icon-btn topbar-icon" data-action="notifications" aria-label="查看待处理事项">${icon('bell',17)}${D.state.tasks.some(t=>t.status==='review')?'<i class="notification-dot"></i>':''}</button><button class="user-avatar" data-action="workspace-info" aria-label="林悦的工作空间">悦</button></div></header><main class="content" id="main-content" tabindex="-1">${content}</main></div>${!D.ui.assistant?`<button class="ai-fab" data-action="open-assistant">${icon('sparkle',17)}AI 助手</button>`:''}</div>${overlays()}`;
    if(D.ui.modal||D.ui.detail||D.ui.search||(D.ui.assistant&&window.innerWidth<=600))document.body.style.overflow='hidden';else {document.body.style.overflow='';if(currentFocus){const target=document.querySelector(currentFocus);target?.focus({preventScroll:true});}}
    const assistant=document.querySelector('.assistant-panel');if(assistant&&window.innerWidth<=600){assistant.setAttribute('role','dialog');assistant.setAttribute('aria-modal','true');}
  };
  document.addEventListener('click',event=>{
    if(event.target.closest('.skip-link')){event.preventDefault();document.getElementById('main-content')?.focus();return;}
    const go=event.target.closest('[data-go]');if(go){event.preventDefault();D.ui.modal=null;D.ui.detail=null;D.ui.search=false;D.go(go.dataset.go);return;}
    const element=event.target.closest('[data-action]');if(element){const handler=D.actions[element.dataset.action];if(handler){event.preventDefault();try{handler(element,event);}catch(error){console.error(error);D.toast('这一步没有完成，请保留当前内容后重试。');}}return;}
    if(event.target.dataset.backdrop){if(event.target.dataset.backdrop==='modal')D.closeModal();else if(event.target.dataset.backdrop==='detail')D.actions['close-detail']();else D.actions['close-search']();}
  });
  document.addEventListener('submit',event=>{const form=event.target.closest('form[data-form]');if(!form)return;event.preventDefault();const handler=D.forms[form.dataset.form];if(handler){try{handler(new FormData(form),form,event);}catch(error){console.error(error);D.error('保存未完成，请检查输入后重试。');}}});
  document.addEventListener('input',event=>{if(event.target.id==='global-search-input'){document.getElementById('global-search-results').innerHTML=searchRows(event.target.value);}});
  document.addEventListener('keydown',event=>{
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();D.actions['open-search']();return;}
    if(event.key==='Escape'){if(D.ui.modal)D.closeModal();else if(D.ui.detail)D.actions['close-detail']();else if(D.ui.search)D.actions['close-search']();else if(D.ui.assistant)D.actions['close-assistant']();else if(D.ui.sidebar)D.actions['close-menu']();return;}
    const trap=document.querySelector('.modal,.detail-panel,.search-modal')||(D.ui.sidebar&&window.innerWidth<=850?document.querySelector('.sidebar'):null)||(D.ui.assistant&&window.innerWidth<=600?document.querySelector('.assistant-panel'):null);
    if(event.key==='Tab'&&trap){const elements=[...trap.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type=hidden]),textarea:not([disabled]),select:not([disabled]),a[href],[tabindex="0"]')].filter(el=>el.getClientRects().length);const first=elements[0],last=elements.at(-1);if(first&&event.shiftKey&&(document.activeElement===first||!trap.contains(document.activeElement))){event.preventDefault();last.focus();}else if(first&&!event.shiftKey&&(document.activeElement===last||!trap.contains(document.activeElement))){event.preventDefault();first.focus();}}
  });
  const routeChanged=()=>{let next;try{next=decodeURIComponent(location.hash.slice(1))||'home';}catch(_){next='home';}if(next==='main-content'){document.getElementById('main-content')?.focus();return;}D.ui.route=next;D.ui.sidebar=false;D.ui.modal=null;D.ui.detail=null;D.ui.search=false;D.render();window.scrollTo(0,0);};
  window.addEventListener('hashchange',routeChanged);routeChanged();
})(window.Demo);
