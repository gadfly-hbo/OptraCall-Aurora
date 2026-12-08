(function (D) {
  'use strict';
  const h = D.h, icon = D.icon;
  let focusReturn = null, assistantFocusReturn = null, toastTimer, assistantTimer;
  const navItems = [['starmap', 'sparkle', '决策星图'], ['management', 'target', '目标管理'], ['knowledge', 'book', '知识资产']];
  const mailHomeTitle = () => {
    if (D.ui.mailCaseFilter) return D.findCase(D.ui.mailCaseFilter)?.title || 'Case 任务';
    return D.mailFolderMeta ? D.mailFolderMeta(D.ui.mailFolder || 'inbox').label : '收件箱';
  };
  const titleFor = route => route.startsWith('task/') ? '任务' : route.startsWith('case/') ? 'Case' : route.startsWith('project/') ? '项目' : route === 'home' ? mailHomeTitle() : ({starmap:'决策星图',cases:'Case 总览',tasks:'任务中心',management:'目标管理',knowledge:'知识资产',settings:'设置',help:'帮助中心'}[route] || '收件箱');
  D.toast = message => {
    clearTimeout(toastTimer);
    const region = document.getElementById('toast-region');
    if (region) region.innerHTML = `<div class="toast" role="status">${icon('check', 15)}${h(D.t ? D.t(message) : message)}</div>`;
    toastTimer = setTimeout(() => { const element = document.getElementById('toast-region'); if (element) element.innerHTML = ''; }, 3600);
  };
  D.commit = message => { D.save(); D.render(); if (message) D.toast(message); };
  let pendingNavigation=null;
  D.go = (route,options={}) => {
    options={...options,view:{...D.viewOverrides(),...(options.view||{})}};
    D.captureDrafts();D.capturePosition();D.persistPersonal();
    pendingNavigation={route,...options};
    if(location.hash.slice(1)===route)routeChanged();else location.hash=route;
  };
  D.actions['nav-back']=()=>{const history=D.state.personal.navigation.history;let route=history.pop();while(route===D.ui.route)route=history.pop();D.go(route||'home',{back:true});};
  const describeFocus = element => {
    if (!element || element === document.body) return null;
    if (element.id) return '#' + CSS.escape(element.id);
    const attrs=['data-action','data-go','data-id','data-value','data-tab','data-case','data-project','data-record','data-task','data-handoff','data-delivery','data-intent','data-artifact','data-decision','data-session','data-candidate','data-run','data-message','data-index','data-operation','data-s-version','data-version','data-source-key','data-section','data-event','data-kind','data-ref','aria-label'];
    if(element.hasAttribute('data-delivery')&&element.hasAttribute('data-version'))attrs.push('data-version');
    const parts=attrs.filter(attr=>element.hasAttribute(attr)).map(attr=>`[${attr}="${CSS.escape(element.getAttribute(attr))}"]`).join('');
    const selector=parts ? element.tagName.toLowerCase()+parts : null;
    if(!selector||document.querySelectorAll(selector).length<2)return selector;
    const path=[];
    for(let node=element;node&&node!==document.body;node=node.parentElement){
      if(node.id){path.unshift('#'+CSS.escape(node.id));break;}
      const index=Array.prototype.indexOf.call(node.parentElement.children,node)+1;
      path.unshift((node===element?selector:node.tagName.toLowerCase())+`:nth-child(${index})`);
    }
    return path.join(' > ');
  };
  D.aCaptureFocus = () => describeFocus(document.activeElement);
  D.aRestoreFocus = selector => requestAnimationFrame(() => { const target=selector&&document.querySelector(selector); (target||document.getElementById('main-content'))?.focus(); });
  const restoreFocus = () => { const previous = focusReturn; focusReturn = null; requestAnimationFrame(() => { const target=previous&&document.querySelector(previous); (target || document.getElementById('main-content'))?.focus(); }); };
  D.openModal = options => { focusReturn = describeFocus(document.activeElement); D.ui.modal = options; D.ui.detail = null; D.ui.search = false; D.ui.inboxOpen=false; D.render(); requestAnimationFrame(() => document.querySelector('.modal [autofocus],.modal input:not([type=hidden]),.modal textarea,.modal select,.modal .icon-btn')?.focus()); };
  D.closeModal = () => { D.ui.modal = null; D.render(); restoreFocus(); };
  D.error = message => { D.submitFailed=true; const element = document.querySelector('.modal .form-error'); if (element) { element.textContent = message; element.setAttribute('tabindex', '-1'); element.focus(); } else D.toast(message); };
  D.showDetail = (title, body) => { focusReturn = describeFocus(document.activeElement); D.ui.detail = {title, body}; D.ui.modal = null; D.ui.search = false; D.ui.inboxOpen=false; D.render(); requestAnimationFrame(() => document.querySelector('.detail-panel .icon-btn')?.focus()); };
  D.actions['close-modal'] = () => D.closeModal();
  D.actions['close-detail'] = () => { D.ui.detail = null; D.render(); restoreFocus(); };
  D.actions['toggle-menu'] = () => { D.ui.sidebar = !D.ui.sidebar; D.render(); if (D.ui.sidebar) requestAnimationFrame(() => document.querySelector('.sidebar .sidebar-close')?.focus()); };
  D.actions['close-menu'] = () => { D.ui.sidebar = false; D.render(); requestAnimationFrame(() => document.querySelector('.mobile-menu')?.focus()); };
  D.actions['reset-demo'] = () => D.openModal({title:'恢复示例数据',description:'恢复这份原型的初始示例。只影响本浏览器中的演示记录。',form:'reset-demo',body:'<div class="callout">新建的演示 Case、任务、说明书修订和发布记录将被重置。</div>',submitLabel:'确认恢复'});
  D.forms['reset-demo'] = () => { clearTimeout(assistantTimer);D.skipCapture=true;D.state=structuredClone(D.initial);D.ensureGlobalState();D.ui.modal=null;D.ui.detail=null;D.ui.search=false;D.ui.inboxOpen=false;D.ui.assistant=false;D.ui.assistantMessages=[];D.ui.assistantProposal=null;D.ui.assistantBusy=false;D.ui.assistantOperation=(D.ui.assistantOperation||0)+1;D.restorePosition('home');D.save();D.ui.route='home';history.replaceState(null,'',location.pathname+location.search+'#home');D.render();D.skipCapture=false;D.toast('已恢复示例数据，设备外观偏好保留'); };
  D.openAssistant = (prompt, taskId, options={}) => {
    if(!options.mode&&D.ui.route.startsWith('project/')&&!taskId)options={...options,mode:'project-management',projectId:D.ui.route.split('/')[1]};
    if(!options.mode&&D.ui.route.startsWith('case/')&&!taskId)options={...options,mode:'case-management',caseId:D.ui.route.split('/')[1]};
    if(!options.mode&&D.ui.route==='home')options={...options,mode:'home-management'};
    if(!D.ui.assistant)assistantFocusReturn=describeFocus(document.activeElement);
    D.ui.modal=null;D.ui.detail=null;D.ui.search=false;D.ui.inboxOpen=false;
    const route = D.ui.route.split('/');
    const currentTask = ['help','case-management','project-management'].includes(options.mode) ? null : taskId ? D.findTask(taskId) : route[0]==='task' ? D.findTask(route[1]) : route[0]==='case' ? D.state.tasks.find(task=>task.caseId===route[1] && ['ready','draft','changes'].includes(task.status)) : null;
    if (D.ui.assistantMode !== (options.mode||'management') || D.ui.assistantTask !== (currentTask?.id || null)||D.ui.assistantCase!==(options.caseId||null)||D.ui.assistantProject!==(options.projectId||null)) { clearTimeout(assistantTimer);D.ui.assistantBusy=false;D.ui.assistantOperation=(D.ui.assistantOperation||0)+1;D.ui.assistantMessages=[]; D.ui.assistantProposal=null; }
    D.ui.assistantProject=options.projectId||null;D.ui.assistantCase=options.caseId||null;D.ui.assistantMode=options.mode||'management';D.ui.assistantContextRoute=options.contextRoute||D.ui.route;D.ui.assistantGuideId=options.guideId;D.ui.assistantTask=currentTask?.id || null;D.ui.assistant=true;D.render();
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
    if(task&&D.bAssistantChat&&D.bCanEdit(task)&&!/进展|风险|变化|变更/.test(prompt))return D.bAssistantChat(prompt,task);
    if(task&&(!D.tTask(task.id)||!D.tRequirementsReadable(task))){D.ui.assistantProposal=null;D.toast('当前任务的准确要求暂不可读，未读取或生成替代正文。');return;}
    D.ui.assistantMessages.push({role:'user',text:prompt});D.ui.assistantBusy=true;D.ui.assistantProposal=null;
    const operation=(D.ui.assistantOperation||0)+1;D.ui.assistantOperation=operation;D.render();
    assistantTimer=setTimeout(()=>{
      if(D.ui.assistantOperation!==operation)return;
      D.ui.assistantBusy=false;
      if(task&&(!D.tTask(task.id)||!D.tRequirementsReadable(task))){D.ui.assistantProposal=null;D.ui.assistantMessages.push({role:'agent',text:'当前任务的准确要求暂不可读，本次未读取或生成替代正文。'});D.render();return;}
      const scopeTasks=task?[task]:D.state.tasks.filter(D.homeTaskInSpace);
      if(D.ui.assistantMode==='help'){const reply=D.helpReply(prompt,D.ui.assistantContextRoute,D.ui.assistantGuideId);D.ui.assistantGuideId=reply.citations?.[0]?.id||D.ui.assistantGuideId;D.ui.assistantMessages.push({role:'agent',...reply});}
      else if(D.ui.assistantMode==='project-management'){D.ui.assistantMessages.push({role:'agent',...D.pAssistantReply(prompt,D.ui.assistantProject)});}
      else if(D.ui.assistantMode==='case-management'){D.ui.assistantMessages.push({role:'agent',...D.cAssistantReply(prompt,D.ui.assistantCase)});}
      else if(D.ui.assistantMode==='home-management'){D.ui.assistantMessages.push({role:'agent',...D.homeAssistantReply(prompt)});}
      else if(task&&!D.tCanEditBrief(task)){D.ui.assistantMessages.push({role:'agent',text:`当前任务「${task.title}」的管理状态为${D.tStatus(task)}。原交付、准确要求和历史继续保留；可以查看现有进展与待处理。新的要求请按来源状态恢复工作，已完成后的新需求可准备关联后续任务。本回复未保存、外发或改变状态。`});}
      else if(task && !/进展|优先|风险|变化|变更/.test(prompt)){
        const acceptance='1. 每项结论对应可回查的证据与准确资料版本。\n2. 明确已知事实、备选解释和仍需补证的内容。\n3. 交付注明适用对象、期间、局限及建议验证方式。\n4. 由任务负责人根据本说明书确认交付，不以外部完成声明替代验收。';
        D.ui.assistantMessages.push({role:'agent',text:'我结合当前 Case 与说明书，建议把交付和验收条件写得更具体，减少外部执行者对范围和交付的猜测。以下为模拟建议，采用后将保存为说明书新版本。'});
        const source=D.tSource(task).case;
        const brief={background:task.brief.background||source?.description||`围绕「${task.title}」明确需要解决的问题。`,deliverables:task.brief.deliverables||`提交「${task.title}」的成果说明、支持依据、未完成事项与适用限制。`,constraints:task.brief.constraints||'使用本任务明确提供的资料与获准业务上下文；本次交付不直接执行触达、付款、上线等经营动作。',acceptance};
        D.ui.assistantProposal={taskId:task.id,baseVersion:task.briefVersion,acceptance,brief};
      }else if(/风险|变化|变更/.test(prompt)){
        const outdated=scopeTasks.filter(t=>D.tRequirementsReadable(t)&&(t.contextRefs||[]).some(ref=>(D.findAsset(ref.assetId)?.version||ref.version)>ref.version));
        D.ui.assistantMessages.push({role:'agent',text:`当前有 ${outdated.length} 项任务仍引用较早的知识版本。建议先核对「客户分层与复购口径」的观察窗变化，再决定哪些说明书需要修订。历史引用应继续保留，不自动切换到新版。\n\n可以到知识资产查看本地版、云端版和相关任务。此回复为原型模拟。`});
      }else{
        const review=scopeTasks.filter(t=>t.status==='review'),running=scopeTasks.filter(t=>t.status==='running');
        D.ui.assistantMessages.push({role:'agent',text:`建议先处理 ${review.length} 项待验收任务，再推进待外发任务。当前 ${running.length} 项任务正在外部执行。\n\n「提升新客 30 日复购」仍需观察业务结果，任务验收完成后也应继续保留 Case 的反馈与判断。\n\n我可以协助澄清要求、编写说明书或整理版本变化。此回复为原型模拟。`});
      }
      D.render();requestAnimationFrame(()=>{const body=document.querySelector('.assistant-body');if(body)body.scrollTop=body.scrollHeight;});
    },420);
  }
  D.actions['assistant-apply'] = () => {
    const proposal=D.ui.assistantProposal,task=proposal&&D.findTask(proposal.taskId);
    if(!task)return;
    if(task.briefVersion!==proposal.baseVersion){D.toast('说明书已有新版本，请重新生成建议后再采用。');return;}
    task.briefHistory=task.briefHistory||[];task.briefHistory.push({version:task.briefVersion,brief:structuredClone(task.brief),contextRefs:structuredClone(task.contextRefs),projectAgreementRef:structuredClone(task.projectAgreementRef||null),date:'刚刚'});
    task.brief={...task.brief,...(proposal.brief||{acceptance:proposal.acceptance})};task.briefVersion+=1;
    if(['draft','ready'].includes(task.status))task.status=Object.values(task.brief).every(value=>String(value).trim())?'ready':'draft';
    D.tEvent(task,{kind:'brief',text:`采用 AI 辅助建议，说明书更新为 v${task.briefVersion}`,detail:{kind:'brief',id:task.id,version:task.briefVersion}});
    D.activity(`林悦更新了「${task.title}」说明书 v${task.briefVersion}`);D.ui.assistantProposal=null;D.ui.assistantMessages.push({role:'agent',text:`已采用建议并保存说明书 v${task.briefVersion}。这次操作没有外发任务。`});D.commit('已采用建议并保存说明书新版本');
  };
  D.actions['assistant-discard'] = () => {D.ui.assistantProposal=null;D.render();};
  function caseAssistantContext(){const c=D.cCase(D.ui.assistantCase),tasks=c?D.cWork(c).tasks:[];return `<div class="assistant-context">${icon('cases',13)}当前Case：${h(c?.title||'暂不可读')} · 未自动选择任务</div>${tasks.length?`<div class="field"><label for="c-assistant-task-select" class="small">如需任务辅助，请明确选择</label><select id="c-assistant-task-select"><option value="">继续讨论Case</option>${tasks.map(t=>`<option value="${h(t.id)}">${h(t.code)} · ${h(t.title)}</option>`).join('')}</select><button class="btn btn-secondary btn-small" data-action="c-assistant-select-task">切换到所选任务</button></div>`:''}`;}
  function assistantHTML(){if(D.aAssistantMarkup)return D.aAssistantMarkup();if(!D.ui.assistant)return '';const task=D.findTask(D.ui.assistantTask),proposal=D.ui.assistantProposal;return `<aside class="assistant-panel" role="region" aria-label="AI 助手"><header class="assistant-header"><div class="assistant-heading"><span class="assistant-symbol">${icon('sparkle',17)}</span>AI 助手<span class="badge badge-gray">模拟</span></div><button class="icon-btn" data-action="close-assistant" aria-label="关闭 AI 助手">${icon('close',17)}</button></header><div class="assistant-body">${D.ui.assistantMode==='project-management'?D.pAssistantContext():''}${D.ui.assistantMode==='case-management'?caseAssistantContext():''}${D.ui.assistantMode==='home-management'?`<div class="assistant-context">${icon('home',13)}工作台管理建议 · 当前空间与本人待处理</div>`:''}${D.ui.assistantMode==='help'?`<div class="assistant-context">${icon('help',13)}当前页操作帮助 · 依据版本化指南</div>`:''}${task?`<div class="assistant-context">${icon('tasks',13)}正在协助：${h(task.title)}</div>`:''}${!D.ui.assistantMessages.length?`<div class="assistant-intro"><span class="assistant-symbol" style="margin:auto;width:40px;height:40px">${icon('sparkle',23)}</span><h3>把工作说明白，推进更轻松</h3><p>结合当前业务上下文，协助澄清要求、编写任务说明和理解进展。</p></div><div class="assistant-suggestions">${(task?['补齐这份任务的验收标准','检查上下文版本变化','总结当前工作进展']:['总结当前工作进展','检查上下文版本变化']).map(text=>`<button data-action="assistant-suggest" data-prompt="${h(text)}">${icon('sparkle',14)}${h(text)}${icon('arrow',14)}</button>`).join('')}</div>`:''}${D.ui.assistantMessages.map(message=>`<div class="assistant-message ${message.role}">${message.role==='agent'?`<div class="assistant-message-label">${icon('sparkle',12)}AI 助手 · 模拟回复</div>`:''}${h(message.text)}${message.objectRefs?.length?`<div class="help-citations">${message.objectRefs.map(ref=>`<button class="text-link" data-action="${ref.type.startsWith('p-')?'p-assistant-object':ref.type.startsWith('c-')?'c-assistant-object':'home-object-ref'}" data-type="${h(ref.type)}" data-id="${h(ref.id)}" data-record="${h(ref.recordId||'')}" data-record-kind="${h(ref.recordKind||'')}" data-version="${h(ref.version||'')}" data-event="${h(ref.eventId||'')}" data-ref="${h(JSON.stringify(ref.reference||null))}">${icon('link',12)}${h(ref.label)}</button>`).join('')}</div>`:''}${message.projectActions?.length?`<div class="row" style="margin-top:12px;flex-wrap:wrap">${message.projectActions.map(action=>`<button class="btn btn-secondary btn-small" data-action="p-assistant-prepare" data-kind="${h(action.kind)}" data-id="${h(action.projectId)}">${h(action.label)}</button>`).join('')}</div>`:''}${message.caseActions?.length?`<div class="row" style="margin-top:12px;flex-wrap:wrap">${message.caseActions.map(action=>`<button class="btn btn-secondary btn-small" data-action="c-assistant-prepare" data-kind="${h(action.kind)}" data-case="${h(action.caseId)}">${icon('file',13)}${h(action.label)}</button>`).join('')}</div>`:''}${message.homeActions?.length?`<div class="row" style="margin-top:12px;flex-wrap:wrap">${message.homeActions.map(action=>`<button class="btn btn-secondary btn-small" data-action="home-prepare-task" data-case="${h(action.caseId||'')}">${icon('file',13)}${h(action.label)}</button>`).join('')}</div>`:''}${message.citations?.length?`<div class="help-citations">${message.citations.map(c=>`<button class="text-link" data-action="help-open-guide" data-id="${h(c.id)}" data-version="${h(c.version)}">${icon('book',12)}${h(c.title)} · v${h(c.version)}</button>`).join('')}</div>`:''}</div>`).join('')}${D.ui.assistantBusy?'<div class="assistant-message muted small" role="status">正在准备模拟建议…</div>':''}${proposal&&typeof proposal.body!=='string'?`<div class="assistant-proposal"><strong>建议补充 · 任务说明书</strong>${Object.entries(proposal.brief||{acceptance:proposal.acceptance}).map(([key,value])=>`<p><span class="small muted">${({background:"背景与目的",deliverables:"交付物",constraints:"范围与约束",acceptance:"验收标准"})[key]}</span><br>${h(value)}</p>`).join('')}<div class="row"><button class="btn btn-primary btn-small" data-action="assistant-apply">${icon('check',13)}采用并保存新版本</button><button class="btn btn-quiet btn-small" data-action="assistant-discard">暂不采用</button></div></div>`:''}</div><div class="assistant-composer"><form data-form="assistant-chat"><label for="assistant-prompt" class="sr-only">向 AI 助手提问</label><textarea id="assistant-prompt" name="prompt" placeholder="说说你想推进什么…" ${D.ui.assistantBusy?'disabled':''}></textarea>${D.ui.assistantBusy?`<button type="button" class="assistant-send" data-action="stop-assistant" aria-label="停止模拟生成">${icon('close',14)}</button>`:`<button class="assistant-send" type="submit" aria-label="发送给 AI 助手">${icon('arrow',15)}</button>`}</form><div class="assistant-footnote"><span>Pi 智能支撑 · ${h(D.state.settings.modelName)}</span><span>原型未调用真实模型</span></div></div></aside>`;}
  function overlays(){let html='';const modal=D.ui.modal;if(modal){html+=`<div class="modal-backdrop" data-backdrop="modal"><section class="modal ${modal.wide?'wide':''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header class="modal-header"><div><h2 class="modal-title" id="modal-title">${h(modal.title)}</h2>${modal.description?`<p class="modal-description">${h(modal.description)}</p>`:''}</div><button class="icon-btn" type="button" data-action="close-modal" aria-label="关闭对话框">${icon('close',18)}</button></header><form data-form="${h(modal.form||'')}"><div class="modal-body"><div class="form-error" role="alert"></div>${modal.body||''}</div><footer class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button>${modal.form?`<button type="submit" class="btn btn-primary" ${modal.submitName?`name="${h(modal.submitName)}" value="${h(modal.submitValue||'')}"`:""} ${modal.secondarySubmit?'style="order:3"':""}>${h(modal.submitLabel||'保存')}</button>${modal.secondarySubmit?`<button type="submit" class="btn btn-secondary" style="order:2" name="${h(modal.secondarySubmit.name)}" value="${h(modal.secondarySubmit.value)}">${h(modal.secondarySubmit.label)}</button>`:""}`:''}</footer></form></section></div>`;}if(D.ui.detail){html+=`<div class="detail-backdrop" data-backdrop="detail"><section class="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detail-title"><header class="detail-header"><h2 id="detail-title">${h(D.ui.detail.title)}</h2><button class="icon-btn" data-action="close-detail" aria-label="关闭详情">${icon('close',19)}</button></header><div class="detail-body">${D.ui.detail.body}</div></section></div>`;}if(D.ui.search)html+=D.searchMarkup();if(D.ui.inboxOpen)html+=D.inboxMarkup();return html+assistantHTML();}
  D.render = () => {
    D.ensureGlobalState();D.tEnsure();D.bEnsure();D.eEnsure?.();D.sEnsure?.();D.gEnsure?.();D.aEnsure?.();D.beforePaint();const currentFocus=describeFocus(document.activeElement);
    const route=D.ui.route,parts=route.split('/'),view=D.views[parts[0]],active=parts[0]==='case'||parts[0]==='project'?'cases':parts[0]==='task'?'tasks':parts[0];
    document.documentElement.dataset.theme=D.effectiveTheme();document.documentElement.lang=D.lang?.()==='en'?'en':'zh-CN';document.title=(D.t?D.t(titleFor(route)):titleFor(route))+' · OptraCall';
    const content=view?view(parts[1]):'<div class="empty-state"><h1>这个页面暂不可用</h1><button class="btn btn-primary" data-go="home">返回工作台</button></div>';
    const isEn=D.lang?.()==='en';
    const counts=D.mailFolderCounts?D.mailFolderCounts():{inbox:0,drafts:0,sent:0,all:0,archive:0,byCase:{}};
    const folderItems=[['inbox','inboxIn','收件箱',counts.inbox],['drafts','draft','草稿箱',counts.drafts],['sent','send','已外发',counts.sent],['all','mail','全部任务',counts.all],['archive','archive','已归档',counts.archive]];
    const currentFolder=D.ui.mailFolder||'inbox';
    document.getElementById('app').innerHTML=`<a class="skip-link" href="#main-content">跳到主要内容</a><div class="app-shell"><div class="sidebar-scrim ${D.ui.sidebar?'is-open':''}" data-action="close-menu"></div><aside class="sidebar ${D.ui.sidebar?'is-open':''}" aria-label="主要导航"><div class="brand"><span class="brand-mark" aria-hidden="true"><span></span><i></i></span><div class="brand-copy"><div class="brand-title-row"><strong>OptraCall</strong><span class="brand-version">Aurora</span></div><span class="brand-tagline">持续做出更好的决策</span></div><button class="icon-btn sidebar-close" data-action="close-menu" aria-label="关闭导航">${icon('close',18)}</button></div><button class="workspace-switcher" data-action="workspace-info"><span class="workspace-avatar">${h(D.state.workspace.name.slice(0,1))}</span><span><span class="workspace-name">${h(D.state.workspace.name)}</span><span class="workspace-type">本地工作空间</span></span><span class="down">${icon('down',13)}</span></button><button class="sidebar-cta mail-compose-cta" data-action="new-task">${icon('draft',15)}<span>撰写任务</span><kbd>⌘N</kbd></button><p class="nav-heading">任务信箱</p><nav class="primary-nav" aria-label="信箱目录">${folderItems.map(([id,name,label,count])=>{const isAct=active==='home'&&currentFolder===id;return `<button class="nav-item ${isAct?'active':''}" data-action="mail-folder" data-folder="${id}" ${isAct?'aria-current="page"':''}>${icon(name,16)}<span>${label}</span>${count>0?`<span class="mail-folder-badge ${id==='inbox'?'is-alert':''}">${count}</span>`:''}</button>`;}).join('')}</nav><div class="sidebar-rule"></div><p class="nav-heading">业务中枢</p><nav class="primary-nav" aria-label="业务中枢">${navItems.map(([id,name,label])=>`<button class="nav-item ${active===id?'active':''}" data-go="${id}" ${active===id?'aria-current="page"':''}>${icon(name,16)}<span>${label}</span></button>`).join('')}</nav><div class="sidebar-spacer"></div><div class="sidebar-note"><strong><i class="status-dot ${(D.state.settings.offline||D.ui.oStorageState?.status==='failed')?'offline':''}"></i>${D.ui.oStorageState?.status==='failed'?'本地保存未完成':D.state.settings.offline?'本地模式 · 云端待连接':'本地已保存'}</strong><span>${D.ui.oStorageState?.status==='failed'?'当前输入仍在页面，请修复保存条件':D.state.settings.offline?'知识发布将在恢复连接后同步':'离线演示 · 示例数据'}</span></div><div class="sidebar-footer"><button class="nav-item ${active==='settings'?'active':''}" data-go="settings">${icon('settings',17)}设置</button><button class="icon-btn" data-action="demo-help" aria-label="帮助中心">${icon('help',17)}</button></div></aside><div class="workspace-main"><header class="topbar"><div class="topbar-left"><button class="icon-btn mobile-menu" data-action="toggle-menu" aria-label="打开导航" aria-expanded="${D.ui.sidebar}">${icon('menu',20)}</button><span class="topbar-crumb">${h(D.state.workspace.name)}</span><span class="topbar-slash">/</span><strong class="topbar-title">${h(titleFor(route))}</strong><span class="topbar-separator"></span><span class="demo-badge">设计预览 · 04</span></div><div class="topbar-right"><button class="global-search" data-action="open-search" aria-label="搜索工作空间">${icon('search',15)}<span>搜索任务、Case、知识…</span><kbd>/</kbd></button><button class="lang-toggle" data-action="toggle-lang" aria-label="${isEn?'Switch language to Chinese':'切换界面语言为英文'}" title="${isEn?'Switch to 中文':'Switch to English'}"><span class="${!isEn?'is-active':''}">中</span><span class="${isEn?'is-active':''}">EN</span></button><button class="icon-btn" data-action="toggle-theme" aria-label="外观：${D.devicePrefs.themeMode==='system'?'跟随系统':D.devicePrefs.themeMode==='dark'?'深色':'浅色'}">${icon(D.effectiveTheme()==='dark'?'sun':'moon',17)}</button><button class="icon-btn topbar-icon" data-action="notifications" aria-label="查看待处理事项">${icon('bell',17)}${D.inboxUnreadCount()>0?'<i class="notification-dot"></i>':''}</button><button class="user-avatar" data-action="workspace-info" aria-label="${h(D.state.profile.name)}的工作空间">${h(D.state.profile.name.slice(-1))}</button></div></header><main class="content ${route==='home'?'is-mail-mode':''}" id="main-content" tabindex="-1">${route==='home'?'':D.contextBar(route)+D.onboardingBanner()}${D.ui.routeNotice?`<div class="callout callout-amber route-notice">${h(D.ui.routeNotice)}</div>`:''}${content}</main></div>${!D.ui.assistant?`<button class="ai-fab" data-action="open-assistant">${icon('sparkle',17)}AI 助手</button>`:''}</div>${overlays()}`;
    D.applyI18n?.(document.getElementById('app'));
    D.restoreDrafts();D.rememberPaint();
    if(D.ui.modal||D.ui.detail||D.ui.search||D.ui.inboxOpen||(D.ui.assistant&&window.innerWidth<=600))document.body.style.overflow='hidden';else {document.body.style.overflow='';if(currentFocus){const target=document.querySelector(currentFocus);target?.focus({preventScroll:true});}}
    const assistant=document.querySelector('.assistant-panel');if(assistant&&window.innerWidth<=600){assistant.setAttribute('role','dialog');assistant.setAttribute('aria-modal','true');}
  };
  D.cInstallGuards();
  D.pInstallGuards();
  D.tInstallGuards();
  D.bInstall();
  D.eInstall?.();
  D.aInstall?.();
  D.sInstall?.();
  D.gInstall?.();
  D.installHomeTracking();
  D.installKnowledge?.();
  D.installSettings?.();
  document.addEventListener('click',async event=>{
    if(event.target.closest('.skip-link')){event.preventDefault();document.getElementById('main-content')?.focus();return;}
    const go=event.target.closest('[data-go]');if(go){event.preventDefault();D.captureDrafts();D.ui.modal=null;D.ui.detail=null;D.ui.search=false;D.ui.inboxOpen=false;D.go(go.dataset.go);return;}
    const element=event.target.closest('[data-action]');if(element){const handler=D.actions[element.dataset.action];if(handler){event.preventDefault();try{await handler(element,event);}catch(error){console.error(error);D.toast('这一步没有完成，请保留当前内容后重试。');}}return;}
    if(event.target.dataset.backdrop){if(event.target.dataset.backdrop==='modal')D.closeModal();else if(event.target.dataset.backdrop==='detail')D.actions['close-detail']();else if(event.target.dataset.backdrop==='inbox')D.actions['inbox-close']();else D.actions['close-search']();}
  });
  document.addEventListener('submit',async event=>{const form=event.target.closest('form[data-form]');if(!form)return;event.preventDefault();const handler=D.forms[form.dataset.form];if(handler){const key=D.beforeSubmit(form);try{await handler(new FormData(form,event.submitter),form,event);}catch(error){console.error(error);D.error('保存未完成，请检查输入后重试。');}finally{D.afterSubmit(key);}}});
  document.addEventListener('keydown',event=>{
    const inField=/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')||document.activeElement?.isContentEditable;
    if(((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k')||(!inField&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&event.key==='/')){event.preventDefault();D.actions['open-search']();return;}
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='n'&&!inField){event.preventDefault();D.actions['new-task']?.();return;}
    if(event.key==='Escape'){if(D.ui.inboxOpen)D.actions['inbox-close']();else if(D.ui.modal)D.closeModal();else if(D.ui.detail)D.actions['close-detail']();else if(D.ui.search)D.actions['close-search']();else if(D.ui.assistant)D.actions['close-assistant']();else if(D.ui.sidebar)D.actions['close-menu']();return;}
    const trap=document.querySelector('.modal,.detail-panel,.search-modal')||(D.ui.sidebar&&window.innerWidth<=960?document.querySelector('.sidebar'):null)||(D.ui.assistant&&window.innerWidth<=600?document.querySelector('.assistant-panel'):null);
    if(event.key==='Tab'&&trap){const elements=[...trap.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type=hidden]),textarea:not([disabled]),select:not([disabled]),a[href],[tabindex="0"]')].filter(el=>el.getClientRects().length);const first=elements[0],last=elements.at(-1);if(first&&event.shiftKey&&(document.activeElement===first||!trap.contains(document.activeElement))){event.preventDefault();last.focus();}else if(first&&!event.shiftKey&&(document.activeElement===last||!trap.contains(document.activeElement))){event.preventDefault();first.focus();}}
  });
  const routeChanged=()=>{
    let requested;try{requested=decodeURIComponent(location.hash.slice(1));}catch(_){requested='invalid';}
    if(requested==='main-content'){document.getElementById('main-content')?.focus();return;}
    D.captureDrafts();D.capturePosition();
    const previous=D.ui.route,options=pendingNavigation?.route===requested?pendingNavigation:{};pendingNavigation=null;
    const next=requested||D.state.personal.navigation.lastRoute||'home';
    D.ui.routeNotice=D.validRoute(next)?null:'原链接的对象或页面不可用，已返回工作台。';
    const route=D.validRoute(next)?next:'home';
    if(previous!==route&&!options.back)D.state.personal.navigation.history.push(previous);
    D.state.personal.navigation.history=D.state.personal.navigation.history.slice(-30);
    D.ui.route=route;D.restorePosition(route,options.view||{});D.ui.sidebar=false;D.ui.modal=null;D.ui.detail=null;D.ui.search=false;D.ui.inboxOpen=false;
    const scroll=D.state.personal.navigation.byRoute[route]?.scroll||0;
    D.state.personal.navigation.lastRoute=route;D.persistPersonal();D.skipCapture=true;D.render();D.skipCapture=false;
    if(location.hash.slice(1)!==route)history.replaceState(null,'',location.pathname+location.search+'#'+route);
    requestAnimationFrame(()=>{window.scrollTo(0,scroll);options.after?.();});
  };
  window.addEventListener('hashchange',routeChanged);
  // Do not capture the initial home placeholder over the saved work position.
  D.skipCapture=true;routeChanged();D.skipCapture=false;
})(window.Demo);
