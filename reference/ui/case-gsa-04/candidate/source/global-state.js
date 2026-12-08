(function (D) {
  'use strict';
  const h=D.h, icon=D.icon, deviceKey='optracall-device-preferences-layout-controls-04';
  const viewKeys=['taskFilter','taskView','taskTab','taskSearch','taskCenterTab','caseTab','caseFilter','caseView','caseIndex','caseQuery','managementTab','knowledgeFilter','assetQuery','settingsTab','homeCaseFilter','caseScope','caseSort','caseTaskFilter','caseTaskQuery','caseTaskOwner','caseReminderScope','projectTaskFilter','projectTaskQuery','projectTaskOwner','projectReminderScope','projectHistoryLimit','sGoalStrategyId','sRelationVersion','sRelationScope','mailFolder','mailSelectedTask','mailCaseFilter','mailQuickFilter','mailQuery'];
  const viewDefaults=Object.fromEntries(viewKeys.map(key=>[key,D.ui[key]??'']));
  let saving=false, lastScroll=0;
  try { D.devicePrefs=JSON.parse(localStorage.getItem(deviceKey))||{}; } catch(_){ D.devicePrefs={}; }
  if(!['system','light','dark'].includes(D.devicePrefs.themeMode))D.devicePrefs.themeMode='light';
  if(!['zh','en'].includes(D.devicePrefs.lang))D.devicePrefs.lang='zh';
  D.persistDevicePrefs=()=>{try{localStorage.setItem(deviceKey,JSON.stringify(D.devicePrefs));return true;}catch(_){return false;}};
  D.actions['toggle-lang']=()=>{
    D.devicePrefs.lang=D.devicePrefs.lang==='en'?'zh':'en';
    D.persistDevicePrefs();
    D.render();
    D.toast(D.devicePrefs.lang==='en'?'Switched to English':'已切换为中文');
  };
  D.systemTheme=matchMedia('(prefers-color-scheme: dark)');
  D.effectiveTheme=()=>D.devicePrefs.themeMode==='system'?(D.systemTheme.matches?'dark':'light'):D.devicePrefs.themeMode;
  D.ensureGlobalState=()=>{
    D.state.workspace??={id:'workspace-local',name:'澄川零售'};
    D.state.profile??={id:'local-user',name:'林悦',cloudAccount:null};
    D.state.personal??={ownerId:D.state.profile.id,pinnedCaseIds:['c01','c02','c03'],navigation:{lastRoute:'home',byRoute:{},history:[]},drafts:{},inboxMeta:{},remoteInbox:{items:[],lastRefresh:null},guide:{dismissed:false}};
    const p=D.state.personal;
    p.pinnedCaseIds??=[]; p.navigation??={lastRoute:'home',byRoute:{},history:[]};p.navigation.byRoute??={};p.navigation.history??=[];
    p.drafts??={};p.inboxMeta??={};p.remoteInbox??={items:[],lastRefresh:null};p.guide??={dismissed:false};
  };
  D.ensureGlobalState();
  const persist=()=>{try{localStorage.setItem(D.storageKey,JSON.stringify(D.state));}catch(_){}};
  D.persistPersonal=persist;
  D.capturePosition=()=>{
    if(D.skipCapture)return;
    const route=D.ui.route;if(!route)return;
    D.state.personal.navigation.byRoute[route]={view:Object.fromEntries(viewKeys.map(key=>[key,D.ui[key]])),scroll:window.scrollY};
    D.state.personal.navigation.lastRoute=route;
  };
  D.restorePosition=(route,override={})=>{
    Object.assign(D.ui,viewDefaults,D.state.personal.navigation.byRoute[route]?.view||{},override);
  };
  D.viewOverrides=()=>Object.fromEntries(viewKeys.filter(key=>D.lastPaintView&&D.ui[key]!==D.lastPaintView[key]).map(key=>[key,D.ui[key]]));
  D.rememberPaint=()=>{D.lastPaintView=Object.fromEntries(viewKeys.map(key=>[key,D.ui[key]]));};
  D.validRoute=route=>{
    if(['home','cases','tasks','management','knowledge','settings','help','starmap'].includes(route))return true;
    const [type,id,...extra]=route.split('/');if(!id||extra.length)return false;
    // Case owns missing/unreadable states and preserves the requested identity.
    return type==='case'?true:type==='task'?!!D.findTask(id):type==='project'?true:false;
  };
  const excludedForms=new Set(['reset-demo','assistant-chat','a-chat','asset-search','task-search','t-query','t-filters','b-save']);
  function draftable(form){return !!form.dataset.form&&!excludedForms.has(form.dataset.form);}
  function draftKey(form){
    if(form.dataset.draftKey)return form.dataset.draftKey;
    const isGoal=form.dataset.form.startsWith('g-');
    const ids=[...form.querySelectorAll('input[type=hidden]')].filter(el=>(isGoal&&['goalVersion','basedOnVersion'].includes(el.name))||!['operationId','baseRevision','projectAgreementRef','bRefManifest','inputRefs','reviewOf','latestVersion','basedOnVersion','expectedAssetId','expectedAssetVersion','goalVersion','priorGoalRef','initialGoalRef','gSourceRefs','evidenceRefs','sSourceRef','sSourceRefs','initialStrategyRef'].includes(el.name)).map(el=>el.name+'='+el.value).join('&');
    const objectId=form.querySelector('[name=taskId]')?.value||form.querySelector('input[type=hidden][name=id]')?.value;
    const task=objectId&&D.findTask(objectId),asset=objectId&&D.findAsset(objectId),goal=objectId&&D.state.goals.find(g=>g.id===objectId);
    const revision=isGoal||form.dataset.form.startsWith('e-')?'':task?.briefVersion||asset?.version||goal?.version||'';
    const origin=form.dataset.form==='task-create'?'case='+form.querySelector('[name=caseId]')?.value+'&project='+(form.querySelector('[name=projectId]')?.value||''):'';
    return form.dataset.draftKey=[D.ui.route,form.dataset.form,ids,revision,origin,isGoal?'':D.ui.modal?.submitLabel||'',isGoal?'':D.ui.modal?.title||''].join('|');
  }
  const safeField=el=>!(el.form?.dataset.form?.startsWith('e-')&&['requirementsConfirmed','materialsProvided','retainOriginal','completeTask','confirmed','confirmation','confirmBasis'].includes(el.name))&&el.name&&!['sMode','sSourceRef'].includes(el.name)&&!el.disabled&&(['bRefManifest','inputRefs','reviewOf','initialStrategyRef','initialGoalRef'].includes(el.name)||(el.form?.dataset.form?.startsWith('g-')&&['operationId','baseRevision','latestVersion','goalVersion','basedOnVersion','gSourceRefs','strategyRef','priorGoalRef','evidenceRefs','sourceOwner','action','recordId','correctsId'].includes(el.name))||(el.form?.dataset.form?.startsWith('s-')&&['operationId','baseRevision','latestVersion','basedOnVersion','expectedAssetId','expectedAssetVersion','sSourceRefs'].includes(el.name))||!['hidden','password','file','submit','button','radio'].includes(el.type))&&(el.type!=='checkbox'||['contextAsset','caseId','refs','reference','taskIds','useProjectAgreement','copyRequirements','useStrategyReference','useGoalReference','sourceKey','saveFailure','unknownAfterSave','readFailure'].includes(el.name))&&!el.matches('[data-no-draft]');
  const fieldKey=el=>el.type==='checkbox'?el.name+'::'+el.value:el.name;
  const fieldValue=el=>el.type==='checkbox'?el.checked:el.tagName==='SELECT'&&el.multiple?[...el.selectedOptions].map(o=>o.value):el.value;
  const formValues=form=>Object.fromEntries([...form.elements].filter(safeField).map(el=>[fieldKey(el),fieldValue(el)]));
  D.captureDrafts=()=>{
    if(saving||D.skipCapture)return;
    document.querySelectorAll('form[data-form]').forEach(form=>{
      if(!draftable(form))return;
      const values=formValues(form);
      if(Object.keys(values).length){
        const key=draftKey(form),initial=form.dataset.initialValues;
        if(JSON.stringify(values)!==initial)D.state.personal.drafts[key]={values,at:Date.now()};
      }
    });
  };
  D.restoreDrafts=()=>{
    document.querySelectorAll('form[data-form]').forEach(form=>{
      if(!draftable(form))return;
      const key=draftKey(form),draft=D.state.personal.drafts[key],initial=formValues(form);
      if(draft){
        const caseSelect=form.querySelector('[data-task-case-select]'),projectSelect=form.querySelector('[data-task-project-select]');
        if(caseSelect&&projectSelect&&draft.values.caseId){caseSelect.value=draft.values.caseId;projectSelect.innerHTML='<option value="">不使用项目 · Case 直属</option>'+D.state.projects.filter(p=>p.caseId===caseSelect.value&&D.pWritable(D.pProject(p.id),'new-work')).map(p=>`<option value="${h(p.id)}">${h(p.title)}</option>`).join('');}
        if(caseSelect&&draft.values.caseId&&!Array.from(caseSelect.options).some(o=>o.value===draft.values.caseId)){const option=new Option('原Case已结束或暂不可读，请核对',draft.values.caseId);caseSelect.add(option);caseSelect.value=draft.values.caseId;}
        if(projectSelect&&draft.values.projectId&&!Array.from(projectSelect.options).some(o=>o.value===draft.values.projectId)){projectSelect.add(new Option('原项目已结束或暂不可读，请核对',draft.values.projectId));projectSelect.value=draft.values.projectId;}
        if(projectSelect&&draft.values.projectId)projectSelect.value=draft.values.projectId;
        D.pRestoreTaskAgreement?.(form,draft.values);
        [...form.elements].filter(safeField).forEach(el=>{const name=fieldKey(el);if(Object.hasOwn(draft.values,name)){if(el.type==='checkbox')el.checked=!!draft.values[name];else if(el.tagName==='SELECT'&&el.multiple)[...el.options].forEach(o=>o.selected=(Array.isArray(draft.values[name])?draft.values[name]:[]).includes(o.value));else el.value=draft.values[name];}});
      }
      D.tRestoreCreateDraft?.(form,draft?.values);
      form.dataset.initialValues=JSON.stringify(initial);
      if(draft&&!form.querySelector('.draft-note')){
        const note=document.createElement('div');note.className='draft-note';note.innerHTML=`${icon('file',13)} 已恢复未提交草稿 <button type="button" class="text-link" data-action="draft-discard" data-key="${h(key)}">丢弃草稿</button>`;
        (form.querySelector('.modal-body')||form).prepend(note);
      }
    });
  };
  D.beforePaint=()=>{D.captureDrafts();D.capturePosition();persist();};
  D.beforeSubmit=form=>{D.captureDrafts();D.submitFailed=false;saving=true;return draftable(form)?draftKey(form):null;};
  D.afterSubmit=key=>{saving=false;if(key&&!D.submitFailed){delete D.state.personal.drafts[key];document.querySelectorAll('form[data-draft-key]').forEach(form=>{if(form.dataset.draftKey!==key)return;form.querySelector('.draft-note')?.remove();form.dataset.initialValues=JSON.stringify(formValues(form));});}persist();};
  D.actions['draft-discard']=el=>{delete D.state.personal.drafts[el.dataset.key];saving=true;D.render();saving=false;persist();D.toast('已丢弃未提交草稿');};
  document.addEventListener('input',()=>{D.captureDrafts();D.capturePosition();persist();});
  document.addEventListener('change',()=>{D.captureDrafts();D.capturePosition();persist();});
  window.addEventListener('pagehide',()=>{D.captureDrafts();D.capturePosition();persist();});
  window.addEventListener('scroll',()=>{if(Date.now()-lastScroll>120){lastScroll=Date.now();D.capturePosition();persist();}},{passive:true});
  D.systemTheme.addEventListener('change',()=>{if(D.devicePrefs.themeMode==='system')D.render();});
  D.actions['toggle-theme']=()=>D.openModal({title:'外观',description:'保存在当前设备，不随工作空间或演示数据重置。',form:'theme-preference',body:`<div class="field"><label for="theme-mode">主题偏好</label><select id="theme-mode" name="mode" data-no-draft>${[['system','跟随系统'],['light','浅色'],['dark','深色']].map(([id,name])=>`<option value="${id}" ${D.devicePrefs.themeMode===id?'selected':''}>${name}</option>`).join('')}</select><p class="form-hint">当前显示：${D.effectiveTheme()==='dark'?'深色':'浅色'} · 系统${D.systemTheme.matches?'深色':'浅色'}</p></div>`,submitLabel:'应用外观'});
  D.forms['theme-preference']=data=>{D.devicePrefs.themeMode=data.get('mode');D.persistDevicePrefs();D.closeModal();D.toast('已保存设备外观偏好');};
  D.actions['workspace-info']=()=>D.openModal({title:'本地工作空间',description:'首期一个管理者与多位外部协作者。工作空间数据独立；多空间与团队共同编辑后续讨论。',form:'workspace-save',body:`<div class="field"><label for="workspace-name">空间名称</label><input id="workspace-name" name="name" value="${h(D.state.workspace.name)}" maxlength="60" required></div><div class="field"><label for="profile-name">本地操作者</label><input id="profile-name" name="operator" value="${h(D.state.profile.name)}" maxlength="40" required><p class="form-hint">操作者记录管理动作；业务负责人和外部执行者在各对象分别指定。修改此处不改写已有责任记录。</p></div><div class="callout">${icon('shield',16)}<div>本地管理无需登录。需要云端知识或任务市场时，再连接相应账号。<br>云端账号：${h(D.state.profile.cloudAccount||'未连接（演示）')}</div></div><button class="btn btn-quiet" type="button" data-action="workspace-cloud">${D.state.profile.cloudAccount?'管理演示云连接':'连接演示云账号'}</button>`,submitLabel:'保存本地资料'});
  D.forms['workspace-save']=data=>{const name=String(data.get('name')||'').trim(),operator=String(data.get('operator')||'').trim();if(!name||!operator)return D.error('请填写空间名称和本地操作者。');D.state.workspace.name=name;D.state.profile.name=operator;D.closeModal();D.commit('已保存本地空间资料');};
  D.actions['workspace-cloud']=()=>D.openModal({title:'连接云端服务 · 演示',description:'只演示按需连接，不收集账号密码，不进行真实认证。',form:'workspace-cloud-save',body:`<div class="field"><label for="cloud-label">演示账号标记</label><input id="cloud-label" name="account" value="${h(D.state.profile.cloudAccount||'')}" maxlength="80" placeholder="例如：林悦的知识服务账号"><p class="form-hint">留空可断开此演示绑定。本地管理始终可用。真实服务授权在生产阶段验证。</p></div>`,submitLabel:'保存演示连接'});
  D.forms['workspace-cloud-save']=data=>{D.state.profile.cloudAccount=String(data.get('account')||'').trim()||null;D.closeModal();D.commit('已保存演示云连接，本地管理持续可用');};
  D.pinsMarkup=()=>{
    const ids=D.state.personal.pinnedCaseIds,items=ids.map(D.findCase).filter(Boolean),active=items.filter(c=>c.status!=='closed'),closed=items.filter(c=>c.status==='closed');
    const rows=list=>list.map(c=>`<button class="pinned-case" data-go="case/${h(c.id)}"><span class="case-dot"></span><span>${h(c.title)}</span></button>`).join('');
    return `<div class="between pins-heading"><p class="nav-heading">我的关注 <span>${items.length}</span></p><button class="icon-btn" data-action="pins-manage" aria-label="管理我的关注">${icon('list',14)}</button></div><div class="pinned-cases">${rows(D.ui.pinsExpanded?active:active.slice(0,5))}${!items.length?'<p class="small muted pin-empty">关注一个 Case，方便随时回来。</p>':''}${active.length>5?`<button class="text-link pin-more" data-action="pins-more">${D.ui.pinsExpanded?'收起':'展开更多（'+(active.length-5)+'）'}</button>`:''}${closed.length?`<button class="pinned-case muted" data-action="pins-closed">${icon(D.ui.pinsClosed?'down':'chevron',12)}已结束（${closed.length}）</button>${D.ui.pinsClosed?rows(closed):''}`:''}</div>`;
  };
  D.actions['pins-more']=()=>{D.ui.pinsExpanded=!D.ui.pinsExpanded;D.render();};
  D.actions['pins-closed']=()=>{D.ui.pinsClosed=!D.ui.pinsClosed;D.render();};
  D.actions['pin-toggle']=el=>{const id=el.dataset.id,ids=D.state.personal.pinnedCaseIds;if(!D.findCase(id))return;const at=ids.indexOf(id);if(at>=0)ids.splice(at,1);else ids.push(id);D.commit(at>=0?'已取消我的关注':'已加入我的关注');};
  D.actions['pins-manage']=()=>D.showDetail('管理我的关注',`<p class="muted small">这是本地操作者的个人设置。顺序由你决定，Case 结束后保留并折叠。</p><div class="divider"></div>${D.state.personal.pinnedCaseIds.map((id,i)=>{const c=D.findCase(id);return c?`<div class="pin-manage-row"><button class="text-link" data-go="case/${h(id)}">${h(c.title)}</button>${c.status==='closed'?D.badge('closed'):''}<div class="row"><button class="icon-btn" data-action="pin-move" data-id="${h(id)}" data-dir="-1" aria-label="上移${h(c.title)}" ${i===0?'disabled':''}>↑</button><button class="icon-btn" data-action="pin-move" data-id="${h(id)}" data-dir="1" aria-label="下移${h(c.title)}" ${i===D.state.personal.pinnedCaseIds.length-1?'disabled':''}>↓</button><button class="text-link" data-action="pin-manage-remove" data-id="${h(id)}">取消关注</button></div></div>`:'';}).join('')||'<div class="empty-state">尚无关注，进入 Case 可以手动关注。</div>'}<div class="divider"></div><h3 class="section-title">尚未关注</h3>${D.state.cases.filter(c=>!D.state.personal.pinnedCaseIds.includes(c.id)).map(c=>`<div class="pin-manage-row"><span>${h(c.title)}</span><button class="btn btn-secondary btn-small" data-action="pin-manage-add" data-id="${h(c.id)}">关注</button></div>`).join('')||'<p class="small muted">所有 Case 已在关注中。</p>'}`);
  D.actions['pin-move']=el=>{const ids=D.state.personal.pinnedCaseIds,i=ids.indexOf(el.dataset.id),j=i+Number(el.dataset.dir);if(i>=0&&j>=0&&j<ids.length)[ids[i],ids[j]]=[ids[j],ids[i]];D.save();D.actions['pins-manage']();};
  D.actions['pin-manage-remove']=el=>{D.state.personal.pinnedCaseIds=D.state.personal.pinnedCaseIds.filter(id=>id!==el.dataset.id);D.save();D.actions['pins-manage']();};
  D.actions['pin-manage-add']=el=>{if(D.findCase(el.dataset.id)&&!D.state.personal.pinnedCaseIds.includes(el.dataset.id))D.state.personal.pinnedCaseIds.push(el.dataset.id);D.save();D.actions['pins-manage']();};
  D.contextBar=route=>{const [type,id]=route.split('/'),c=type==='case'?D.findCase(id):null;return `<div class="global-context-bar"><button class="text-link" data-action="nav-back">${icon('back',13)}返回上个位置</button><div class="row">${c?`<button class="btn btn-small ${D.state.personal.pinnedCaseIds.includes(id)?'btn-secondary':'btn-quiet'}" data-action="pin-toggle" data-id="${h(id)}">${icon('cases',13)}${D.state.personal.pinnedCaseIds.includes(id)?'已关注':'关注此 Case'}</button>`:''}${D.contextHelpButton?.(route)||''}</div></div>`;};
})(window.Demo);
