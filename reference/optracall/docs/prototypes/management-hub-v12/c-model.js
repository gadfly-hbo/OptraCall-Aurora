(function(D){
  'use strict';
  const h=D.h, icon=D.icon, norm=v=>String(v??'').normalize('NFKC').toLowerCase().trim();
  D.cNow=()=>new Date().toISOString();D.cUid=prefix=>prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);D.cActor=()=>D.state.profile.name;
  const ms=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value))?Date.parse(value):0;
  D.cTime=value=>ms(value)?D.homeTime(value):'原记录未提供准确时间';
  const belongs=item=>D.inHomeWorkspace(item), projectFor=id=>D.state.projects.find(p=>p.id===id);
  D.cBelongs=belongs;
  function eventCase(a){if(a.caseId)return a.caseId;const [type,id]=String(a.route||'').split('/');return type==='case'?id:type==='task'?D.findTask(id)?.caseId:type==='project'?projectFor(id)?.caseId:null;}
  D.cEnsure=()=>{
    D.ensureGlobalState();D.homeEnsure();D.state.caseSimulation??={unreadableIds:[]};D.state.caseSimulation.unreadableIds??=[];
    D.state.personal.caseDirectory??={cases:{query:'',filter:'unfinished',scope:'all',view:'list',sort:'recent'},projects:{query:'',filter:'all',scope:'all',view:'list',sort:'recent'}};
    D.state.cOperations??=[];
    D.state.cases.forEach(c=>{
      if(!c.cEventsReady){
        c.events=Array.isArray(c.events)?c.events:[];
        for(const a of D.state.homeActivities||[])if(eventCase(a)===c.id&&(!a.workspaceId||a.workspaceId===D.state.workspace.id)&&!c.events.some(e=>e.id===a.id))c.events.push({...structuredClone(a),caseId:c.id,kind:a.detail?.kind||'work'});
        (c.history||[]).forEach((a,i)=>{if(!belongs(a))return;const id=a.id||'legacy-case-'+c.id+'-'+i;if(!c.events.some(e=>e.id===id))c.events.push({...structuredClone(a),id,caseId:c.id,kind:a.kind||'legacy',text:a.text||a.title||'原记录',at:ms(a.at)?a.at:ms(a.occurredAt)?a.occurredAt:ms(a.date)?a.date:null,legacyTime:a.legacyTime||a.date||a.at||null,actor:a.actor||a.recordedBy||null,source:a.source||'legacy',route:a.route||'case/'+c.id});});
        c.cEventsReady=true;
      }
      c.events??=[];c.references??=[];c.createdAt??=null;c.updatedAt??=null;
      D.cEnsureRecords?.(c);
    });
  };
  D.cReadState=id=>{const c=D.findCase(id);if(!c)return {status:'missing',item:null};if(!belongs(c))return {status:'foreign',item:null};if(D.state.caseSimulation?.unreadableIds?.includes(id))return {status:'unreadable',item:c};return {status:'ready',item:c};};
  D.cCase=id=>{const state=D.cReadState(id);return state.status==='ready'?state.item:null;};
  D.cWritable=(c,kind='core')=>!!c&&belongs(c)&&!D.state.caseSimulation?.unreadableIds?.includes(c.id)&&(c.status!=='closed'||['view','correction','feedback'].includes(kind));
  D.cDenied=c=>D.error(!c?'当前事项不可读，请先返回目录核对。':c.status==='closed'?'此Case已结束。新的目的、关联、决定或工作需先重开；既有任务和事实补录仍可处理。':'当前事项暂不可读，请先重试。');
  D.cEvent=(c,options={})=>{
    if(!c||!belongs(c))return null;c.events??=[];
    const event={id:options.id||D.cUid('ce'),caseId:c.id,kind:options.kind||'case',text:options.text||'更新事项记录',at:Object.hasOwn(options,'at')?options.at:D.cNow(),actor:Object.hasOwn(options,'actor')?options.actor:D.cActor(),source:options.source||'local',title:c.title,route:options.route||'case/'+c.id,view:options.view||{},detail:options.detail||null,snapshot:options.snapshot||null,workspaceId:D.state.workspace.id};
    if(!c.events.some(e=>e.id===event.id))c.events.push(structuredClone(event));
    if(ms(event.at)){c.updatedAt=event.at;c.updated=D.cTime(event.at);D.state.lastBusinessAt=event.at;D.state.homeActivities??=[];if(!D.state.homeActivities.some(e=>e.id===event.id))D.state.homeActivities.unshift(structuredClone(event));D.state.homeActivities=D.state.homeActivities.slice(0,100);}
    return event;
  };
  D.cAdoptWorkEvent=event=>{const id=eventCase(event),c=id&&D.findCase(id);if(c&&belongs(c)&&(!event.workspaceId||event.workspaceId===D.state.workspace.id)){c.events??=[];if(!c.events.some(e=>e.id===event.id))c.events.push({...structuredClone(event),caseId:id,kind:event.detail?.kind||'work'});if(ms(event.at))c.updatedAt=event.at;}return event;};
  D.cCommit=message=>D.commit(message);
  D.cCaseChangedAt=c=>Math.max(ms(c.updatedAt),...(c.events||[]).map(e=>ms(e.at)),0);
  D.cWork=(c,options={})=>{
    const tasks=D.state.tasks.filter(t=>t.caseId===c.id&&D.homeTaskInSpace(t)),projects=D.state.projects.filter(p=>p.caseId===c.id&&belongs(p)&&(!D.pReadState||D.pReadState(p.id).status==='ready'));
    const status=options.status||'all',query=norm(options.query),owner=norm(options.owner);
    const filteredTasks=tasks.filter(t=>(status==='all'||status==='collaborating'&&['queued','running'].includes(t.status)||t.status===status)&&(!query||norm([t.title,t.code,(D.tSummary?D.tSummary(t):t.brief?.background)].join(' ')).includes(query))&&(!owner||norm([t.owner,t.executor].join(' ')).includes(owner)));
    const direct=filteredTasks.filter(t=>!t.projectId),anomalies=filteredTasks.filter(t=>t.projectId&&!projects.some(p=>p.id===t.projectId));
    const filterReminder=i=>i.taskId&&tasks.some(t=>t.id===i.taskId);
    return {tasks,filteredTasks,direct,projects,groups:projects.map(p=>({project:p,tasks:filteredTasks.filter(t=>t.projectId===p.id)})),anomalies,
      mine:D.inboxVisibleItems({scope:'mine',view:'active',type:'all',sort:'urgency'}).filter(filterReminder),all:D.inboxVisibleItems({scope:'all',view:'active',type:'all',sort:'urgency'}).filter(filterReminder),
      reviewTasks:tasks.filter(t=>t.status==='review'),done:tasks.filter(t=>t.status==='done').length,total:tasks.length};
  };
  D.cDirectory=()=>{
    D.cEnsure();const index=D.ui.caseIndex==='projects'?'projects':'cases';
    const query=String(D.ui.caseQuery||''),filter=index==='projects'?'all':D.ui.caseFilter||'unfinished',scope=index==='projects'?'all':D.ui.caseScope||'all',view=D.ui.caseView==='cards'?'cards':'list',sort=D.ui.caseSort||'recent';
    const cases=D.state.cases.filter(belongs),projects=D.state.projects.filter(p=>belongs(p)&&(!p.caseId||!D.findCase(p.caseId)||belongs(D.findCase(p.caseId))));
    const q=norm(query),pins=D.state.personal.pinnedCaseIds;
    let rows=(index==='cases'?cases.filter(c=>D.cReadState(c.id).status==='ready'):projects).filter(item=>(index==='projects'||filter==='all'||filter==='unfinished'&&item.status!=='closed'||item.status===filter)&&(scope==='all'||scope==='mine'&&item.owner===D.cActor()||scope==='pinned'&&pins.includes(item.id))&&(!q||norm([item.title,item.code,item.description,item.expected,item.owner].join(' ')).includes(q)));
    const ranks={high:0,normal:1,low:2},recent=item=>index==='cases'?D.cCaseChangedAt(item):Math.max(ms(item.updatedAt),...(D.state.homeActivities||[]).filter(e=>e.route==='project/'+item.id&&(!e.workspaceId||e.workspaceId===D.state.workspace.id)).map(e=>ms(e.at)),0);
    rows.sort((a,b)=>sort==='title'?String(a.title).localeCompare(String(b.title),'zh-CN'):sort==='priority'?(ranks[a.priority]??1)-(ranks[b.priority]??1)||recent(b)-recent(a):recent(b)-recent(a)||String(a.id).localeCompare(String(b.id)));
    return {index,query,filter,scope,view,sort,cases,projects,rows,totalCases:cases.length,totalProjects:projects.length,resultCount:rows.length};
  };
  const persistDirectory=()=>{const d=D.cDirectory();D.state.personal.caseDirectory[d.index]={query:d.query,filter:d.filter,scope:d.scope,view:d.view,sort:d.sort};D.persistPersonal();};
  D.actions['case-index']=el=>{persistDirectory();const index=(el.dataset.index||el.dataset.value)==='projects'?'projects':'cases',prefs=D.state.personal.caseDirectory[index];Object.assign(D.ui,{caseIndex:index,caseQuery:prefs.query,caseFilter:prefs.filter,caseScope:prefs.scope,caseView:prefs.view,caseSort:prefs.sort});D.render();};
  for(const [name,key,attr] of [['case-filter','caseFilter','filter'],['case-view','caseView','view'],['case-scope','caseScope','scope'],['case-sort','caseSort','sort']])D.actions[name]=el=>{D.ui[key]=el.dataset[attr]||el.dataset.value||el.value;persistDirectory();D.render();};
  document.addEventListener('input',event=>{if(event.target.id!=='case-index-search')return;D.ui.caseQuery=event.target.value;persistDirectory();D.render();requestAnimationFrame(()=>{const input=document.getElementById('case-index-search');input?.focus({preventScroll:true});input?.setSelectionRange(event.target.selectionStart,event.target.selectionEnd);});});
  D.actions['case-tab']=el=>{D.ui.caseTab=el.dataset.tab;D.render();};
  D.actions['case-tasks']=el=>D.go('case/'+el.dataset.id,{view:{caseTab:'tasks',caseTaskFilter:el.dataset.filter||'all',caseTaskQuery:'',caseTaskOwner:''}});
  D.actions['case-task-filter']=el=>{D.ui.caseTaskFilter=el.dataset.value||el.value||'all';D.render();};
  D.forms['case-task-query']=data=>{D.ui.caseTaskQuery=String(data.get('query')||'');D.render();};
  D.forms['case-task-owner']=data=>{D.ui.caseTaskOwner=String(data.get('owner')||'');D.render();};
  D.actions['case-reminder-scope']=el=>{D.ui.caseReminderScope=el.dataset.value==='all'?'all':'mine';D.render();};
  D.cOpenInbox=(caseId,scope='mine')=>{D.ui.inboxScope=scope==='all'?'all':'mine';D.ui.inboxType='all';D.ui.inboxView='active';D.ui.inboxSort='urgency';D.actions.notifications({dataset:{case:caseId}});};
  D.actions['case-inbox']=el=>D.cOpenInbox(el.dataset.id,el.dataset.scope||D.ui.caseReminderScope);
  function caseFields(c){return `<div class="field"><label for="case-title">Case名称</label><input id="case-title" name="title" maxlength="100" required value="${h(c?.title||'')}" placeholder="先用一句话说明值得推进的事"></div>${c?`<input type="hidden" name="id" value="${h(c.id)}">`:''}<details ${c?'open':''}><summary>补充背景、预期和责任（可选）</summary><div class="field" style="margin-top:14px"><label for="case-description">业务背景</label><textarea id="case-description" name="description" rows="3">${h(c?.description||'')}</textarea></div><div class="field"><label for="case-expected">预期结果</label><textarea id="case-expected" name="expected" rows="3">${h(c?.expected||'')}</textarea></div><div class="form-grid"><div class="field"><label for="case-owner">负责人</label><input id="case-owner" name="owner" value="${h(c?c.owner:D.cActor())}" placeholder="可留空，稍后指定"></div><div class="field"><label for="case-priority">业务优先级</label><select id="case-priority" name="priority">${[['high','高'],['normal','普通'],['low','低']].map(([value,label])=>`<option value="${value}" ${(c?.priority||'normal')===value?'selected':''}>${label}</option>`).join('')}</select></div></div></details>${!c?'<input type="hidden" name="initialStrategyRef" value=""><input type="hidden" name="initialGoalRef" value=""><label class="checkbox-row" data-g-case-goal hidden><input type="checkbox" name="useGoalReference" value="yes"><span>以准确目标作为可选主目标：<strong data-g-case-label></strong></span></label><label class="checkbox-row" data-s-initial-reference hidden><input type="checkbox" name="useStrategyReference" value="yes"><span data-s-reference-label>附带准确战略参考</span></label>':''}<p class="form-hint">正式战略、目标、项目和模型均不构成创建门槛；操作者与业务负责人分别记录。</p><div id="case-duplicate-note" class="form-hint" role="status"></div>`;}
  document.addEventListener('input',event=>{if(event.target.id!=='case-title')return;const value=norm(event.target.value),form=event.target.form,id=form?.querySelector('[name=id]')?.value,match=D.state.cases.some(c=>belongs(c)&&c.id!==id&&norm(c.title)===value);const note=document.getElementById('case-duplicate-note');if(note)note.textContent=match?'已有同名事项，请核对是否重复；不同事项仍可使用相同名称。':'';});
  D.actions['new-case']=()=>D.openModal({title:'新建Case',description:'先把事项记下来，其余信息可以逐步补充。',form:'create-case',submitLabel:'创建Case',body:caseFields(null)});
  D.forms['create-case']=(data,form)=>{
    if(form?.dataset.submitted)return;const title=String(data.get('title')||'').trim();if(!title)return D.error('请填写Case名称。');if(title.length>100)return D.error('名称请控制在100字以内。');
    let initialStrategyRef=null;if(data.get('useStrategyReference')==='yes'){try{initialStrategyRef=JSON.parse(String(data.get('initialStrategyRef')||'null'));}catch(_){return D.error('原战略参考身份不可读，未创建Case。');}if(initialStrategyRef?.kind!=='strategy'||!D.inHomeWorkspace(initialStrategyRef)||!D.tReadableTree(initialStrategyRef)||!D.cResolveReference(initialStrategyRef).readable)return D.error('原准确战略参考暂不可读，请恢复来源或明确取消参考；未创建Case。');initialStrategyRef={kind:'strategy',id:initialStrategyRef.id,version:Number(initialStrategyRef.version),workspaceId:D.state.workspace.id};}
    let initialGoalRef=null;if(data.get('useGoalReference')==='yes'){try{initialGoalRef=JSON.parse(String(data.get('initialGoalRef')||'null'));}catch(_){return D.error('原目标参考身份不可读，未创建Case。');}if(initialGoalRef?.kind!=='goal'||!D.inHomeWorkspace(initialGoalRef)||!D.tReadableTree(initialGoalRef)||!D.cResolveReference(initialGoalRef).readable)return D.error('原目标准确版暂不可读，请恢复来源或明确取消参考；未创建Case。');initialGoalRef={kind:'goal',id:initialGoalRef.id,version:Number(initialGoalRef.version),workspaceId:D.state.workspace.id};}
    let number=D.state.nextCaseNumber||29;while(D.state.cases.some(c=>c.code==='CASE-'+String(number).padStart(3,'0')))number++;const id=D.cUid('case'),code='CASE-'+String(number).padStart(3,'0');D.state.nextCaseNumber=number+1;
    const c={id,code,title,description:String(data.get('description')||'').trim(),expected:String(data.get('expected')||'').trim(),owner:String(data.get('owner')||'').trim()||'待指定',priority:['high','normal','low'].includes(data.get('priority'))?data.get('priority'):'normal',status:'active',goalId:initialGoalRef?.id||null,goalVersion:initialGoalRef?.version||null,references:initialStrategyRef?[structuredClone(initialStrategyRef)]:[],decisions:[],feedbacks:[],history:[],events:[],cEventsReady:true,result:'',resultRef:null,createdAt:D.cNow(),createdBy:D.cActor(),workspaceId:D.state.workspace.id};
    D.state.cases.unshift(c);D.cEnsureRecords?.(c);D.cEvent(c,{kind:'created',text:'创建Case；未自动关注'});if(form)form.dataset.submitted='true';D.ui.caseTab='overview';D.closeModal();D.cCommit('Case已保存');D.go('case/'+id,{view:{caseTab:'overview'}});
  };
  D.actions['edit-case']=el=>{const c=D.cCase(el.dataset.id);if(!D.cWritable(c,'core'))return D.cDenied(c);D.openModal({title:'编辑事项',form:'edit-case',body:caseFields(c),submitLabel:'保存修改'});};
  D.forms['edit-case']=data=>{
    const c=D.cCase(data.get('id'));if(!D.cWritable(c,'core'))return D.cDenied(c);const title=String(data.get('title')||'').trim();if(!title)return D.error('请填写Case名称。');
    const keys=['title','description','expected','owner','priority'],before=Object.fromEntries(keys.map(k=>[k,c[k]]));
    Object.assign(c,{title,description:String(data.get('description')||'').trim(),expected:String(data.get('expected')||'').trim(),owner:String(data.get('owner')||'').trim()||'待指定',priority:['high','normal','low'].includes(data.get('priority'))?data.get('priority'):'normal'});
    const after=Object.fromEntries(keys.map(k=>[k,c[k]]));if(JSON.stringify(before)===JSON.stringify(after))return D.error('内容尚未变化。');
    D.cEvent(c,{kind:'edited',text:'更新事项资料与管理属性',detail:{kind:'case-edit',id:c.id,snapshot:{before,after}},snapshot:{before,after}});const inFlight=D.cWork(c).tasks.filter(t=>['queued','running','review','changes'].includes(t.status)).length;
    const changedScope=before.description!==after.description||before.expected!==after.expected;D.closeModal();D.cCommit(changedScope&&inFlight?`已保存；有${inFlight}项在途工作，请核对是否需要修订说明书。原外发未改变。`:'事项修改已保存');
  };
  D.actions['case-correct-name']=el=>{const c=D.cCase(el.dataset.id);if(!D.cWritable(c,'correction'))return D.cDenied(c);D.openModal({title:'更正事项名称',description:'仅更正登记错误，原名称和依据保留；新目的或新工作请先重开。',form:'case-correct-name',submitLabel:'保存留痕更正',body:`<input type="hidden" name="id" value="${h(c.id)}"><div class="field"><label>更正后的名称</label><input name="title" required maxlength="100" value="${h(c.title)}"></div><div class="field"><label>更正说明</label><textarea name="reason" rows="3" required></textarea></div>`});};
  D.forms['case-correct-name']=data=>{const c=D.cCase(data.get('id'));if(!D.cWritable(c,'correction'))return D.cDenied(c);const title=String(data.get('title')||'').trim(),reason=String(data.get('reason')||'').trim();if(!title||!reason)return D.error('请填写名称及更正说明。');const before=c.title;c.title=title;D.cEvent(c,{kind:'correction',text:'更正名称登记，保留原文',detail:{kind:'case-edit',id:c.id,snapshot:{before:{title:before},after:{title},reason}}});D.closeModal();D.cCommit('名称已留痕更正');};
  D.actions['case-change-status']=el=>{const c=D.cCase(el.dataset.id),value=el.dataset.value;if(!D.cWritable(c,'core'))return D.cDenied(c);if(!['active','observing'].includes(value)||c.status===value)return;const before=c.status;c.status=value;D.cEvent(c,{kind:'status',text:value==='observing'?'设为待观察':'恢复推进',snapshot:{before,after:value}});D.cCommit('事项状态已更新，任务与目标保持各自记录');};
  D.actions['case-retry']=el=>{const id=el?.dataset?.id;D.state.caseSimulation.unreadableIds=id?D.state.caseSimulation.unreadableIds.filter(v=>v!==id):[];D.cCommit('已重试读取演示事项；未创建替代对象');};
  D.actions['case-demo-scenarios']=()=>D.openModal({title:'Case边界场景 · 演示',description:'只改变当前v4浏览器中的合成场景，不连接真实服务。',form:'case-demo-scenarios',submitLabel:'应用场景',body:`<div class="field"><label>事项</label><select name="caseId">${D.state.cases.filter(belongs).map(c=>`<option value="${h(c.id)}">${h(c.title)}</option>`).join('')}</select></div><div class="field"><label>场景</label><select name="scenario"><option value="unreadable">模拟事项暂不可读</option><option value="bad-task">增加归属异常的合成任务</option><option value="recover">恢复事项读取</option></select></div>`});
  D.forms['case-demo-scenarios']=data=>{const id=String(data.get('caseId')),c=D.findCase(id);if(!c||!belongs(c))return D.error('请选择当前空间事项。');const scenario=data.get('scenario');if(scenario==='unreadable')D.state.caseSimulation.unreadableIds=[...new Set([...D.state.caseSimulation.unreadableIds,id])];else if(scenario==='recover')D.state.caseSimulation.unreadableIds=D.state.caseSimulation.unreadableIds.filter(v=>v!==id);else if(scenario==='bad-task')D.state.tasks.push({id:D.cUid('bad-task'),code:'TASK-ANOMALY',caseId:id,projectId:'project-not-readable',title:'归属待核对的演示任务',owner:D.cActor(),executor:'',status:'draft',due:'',briefVersion:1,brief:{background:'合成归属异常',deliverables:'',constraints:'',acceptance:''},contextRefs:[],deliveries:[],history:[],synthetic:true});D.closeModal();D.save();D.go('case/'+id,{view:{caseTab:'tasks'}});D.render();D.toast('已应用明确的合成场景');};

  D.cPrepareTask=(caseId,options={})=>{
    const c=D.cCase(caseId);if(!D.cWritable(c,'new-work'))return D.cDenied(c);const ref=options.decisionRef;
    D.actions['new-task']({dataset:{case:c.id,decisionRef:ref?JSON.stringify(ref):''}});const form=document.querySelector('form[data-form=task-create]');if(!form)return;
    const title=form.querySelector('[name=title]'),background=form.querySelector('[name=background]');if(title&&!title.value)title.value=options.title||`准备「${c.title}」的下一步工作`;if(background&&options.background&&!D.state.personal.drafts[form.dataset.draftKey])background.value=options.background;
    D.captureDrafts();D.persistPersonal();D.render();D.toast('已准备未提交任务草稿，尚未创建或外发');
  };
  D.cDecisionReferenceState=(c,ref)=>{if(!ref||!belongs(ref)||ref.caseId!==c.id)return {valid:false,reason:'决定依据不属于当前Case。'};const record=D.cDecisions?.(c).find(r=>r.id===ref.recordId);if(!record)return {valid:false,reason:'原决定已不可读。'};const version=record.version===Number(ref.version)?record:record.versions?.find(v=>Number(v.version)===Number(ref.version));return version?{valid:true,record,version,changed:record.version!==Number(ref.version)||record.state!=='active'}:{valid:false,reason:'所选决定准确版本不可读，不能用最新版代替。'};};
  D.cOwnedCommands=new Set(['create-case','edit-case','link-case-goal','case-decision','case-feedback','close-case','reopen-case','case-correct-name']);
  D.cInstallGuards=()=>{
    const taskAction=D.actions['new-task'];D.actions['new-task']=el=>{const explicit=el.dataset.case,project=el.dataset.project&&projectFor(el.dataset.project),id=explicit||project?.caseId;return taskAction(el);};
    const taskForm=D.forms['task-create'];D.forms['task-create']=(data,...rest)=>{const c=D.cCase(data.get('caseId'));if(!D.cWritable(c,'new-work'))return D.cDenied(c);const raw=String(data.get('decisionRef')||'');if(raw){let ref;try{ref=JSON.parse(raw);}catch(_){return D.error('决定依据格式无效，请重新选择准确来源。');}const check=D.cDecisionReferenceState(c,ref);if(!check.valid)return D.error(check.reason);}
      return taskForm(data,...rest);};
    const projectAction=D.actions['new-project'];D.actions['new-project']=el=>{const c=D.cCase(el.dataset.case);if(!D.cWritable(c,'new-work'))return D.cDenied(c);return projectAction(el);};
    const projectForm=D.forms['create-project'];D.forms['create-project']=(data,...rest)=>{const c=D.cCase(data.get('caseId'));if(!D.cWritable(c,'new-work'))return D.cDenied(c);return projectForm(data,...rest);};
    const prepare=D.homePrepareTask;D.homePrepareTask=id=>{if(id){const c=D.cCase(id);if(!D.cWritable(c,'new-work'))return D.cDenied(c);return D.cPrepareTask(id);}return prepare(id);};
    const homeSnapshot=D.homeSnapshot;D.homeSnapshot=()=>{D.cEnsure();const s=homeSnapshot();if(s.recommendation&&D.cResult){const r=D.cResult(s.recommendation.item);s.recommendation={...s.recommendation,item:{...s.recommendation.item,result:r.text+(r.warning?'（'+r.warning+'）':'')}};}return s;};
    const openGoal=D.actions['home-goal'];D.actions['home-goal']=el=>{const c=D.cCase(el.dataset.case);if(c&&D.cOpenReference&&c.goalId&&c.goalVersion!=null)return D.cOpenReference({kind:'goal',id:c.goalId,version:c.goalVersion});return openGoal(el);};
  };
  D.cOpenWorkDetail=(detail,event)=>{
    if(String(detail.kind||'').startsWith('p-')&&D.pOpenEvent&&event?.projectId)return D.pOpenEvent(event.projectId,event.id);
    const metadata=`<p class="small muted">${h(D.cTime(event?.at))} · ${h(event?.actor||'原操作者未知')}</p>`;
    if(detail.kind==='case-edit'){
      const snapshot=detail.snapshot||event?.snapshot||{},labels={title:'名称',description:'背景',expected:'预期结果',owner:'负责人',priority:'业务优先级'};
      const keys=[...new Set([...Object.keys(snapshot.before||{}),...Object.keys(snapshot.after||{})])];
      return D.showDetail('事项资料变更 · 准确快照',metadata+`<div class="table-wrap"><table class="data-table"><thead><tr><th>字段</th><th>修改前</th><th>修改后</th></tr></thead><tbody>${keys.map(key=>`<tr><td>${h(labels[key]||key)}</td><td>${h(snapshot.before?.[key]??'未记录')}</td><td>${h(snapshot.after?.[key]??'未记录')}</td></tr>`).join('')}</tbody></table></div>${snapshot.reason?`<p>${h(snapshot.reason)}</p>`:''}`);
    }
    if(['goal','ref'].includes(detail.kind)&&(Object.hasOwn(detail,'before')||Object.hasOwn(detail,'after'))){
      const links=value=>{const refs=Array.isArray(value)?value:value?.kind?[value]:[];return refs.length?refs.map(ref=>`<button class="btn btn-quiet btn-small" data-action="c-event-reference" data-ref="${h(JSON.stringify(ref))}">${h(ref.title||ref.id)} · v${h(ref.version??'未知')}</button>`).join(''):'<p class="small muted">未关联</p>';};
      return D.showDetail('事项引用变更 · 准确记录',metadata+`<h3>变更前引用</h3>${links(detail.before)}<h3>变更后引用</h3>${links(detail.after)}<p>${h(detail.reason||'')}</p><p class="form-hint">只读取记录中的准确版本，不修改现有关联。</p>`);
    }
    if(detail.kind==='goal'&&detail.ref)return D.cOpenReference(detail.ref);
    if(['brief','delivery','remote-delivery','goal','observation','asset','cloud'].includes(detail.kind))return D.homeOpenExactDetail(detail);
    return D.showDetail('Case 历史 · 原记录',metadata+`<p class="doc-copy">${h(event?.text||'原记录')}</p><p class="small muted">原事件未保存可展开的准确内容快照，未使用当前内容代替。</p>`);
  };
  D.actions['c-event-reference']=el=>{try{return D.cOpenReference(JSON.parse(el.dataset.ref));}catch(_){D.error('原准确引用暂不可读。');}};
  D.cAssistantReply=(prompt,caseId)=>{
    const c=D.cCase(caseId);if(!c)return {text:'当前Case暂不可读。请重试或返回目录；不会新建替代对象。',objectRefs:[]};
    const work=D.cWork(c),decisions=D.cDecisions(c).filter(r=>r.state==='active'),result=D.cResult(c),events=D.cHistory(c).slice(0,3),question=String(prompt||''),refs=[],caseActions=[];
    let text=`当前仅讨论「${c.title}」（${c.code}），${c.status==='closed'?'已结束':'未结束'}。本地记录截至${D.cTime(c.updatedAt)}；远端提醒${D.state.personal.remoteInbox.lastRefresh?'上次刷新'+D.cTime(D.state.personal.remoteInbox.lastRefresh):'尚未刷新'}。\n\n背景：${c.description||'待补充'}\n预期：${c.expected||'待补充'}\n\n`;
    text+=`此Case有${work.total}项任务、${work.projects.length}个项目、${work.mine.length}条需我处理/${work.all.length}条当前可见相关提醒。任务完成${work.done}/${work.total}不代表业务结果。\n当前结果摘要：${result.text||'尚未指定'}${result.warning?'；'+result.warning:''}。\n`;
    if(decisions.length){text+='\n当前有效决定：'+decisions.map(d=>d.title+' v'+d.version).join('；')+'。\n';decisions.slice(0,2).forEach(d=>refs.push({type:'c-record',id:c.id,recordId:d.id,recordKind:'decision',version:d.version,label:'决定：'+d.title+' v'+d.version}));}
    work.mine.slice(0,3).forEach(i=>{text+=`\n建议${D.inboxPrimaryLabel(i)}：${i.sourceTitle}，依据为${i.urgency}及来源记录。`;refs.push({type:'inbox',id:i.id,label:i.sourceTitle+' · '+D.inboxTypeLabel(i.type)});});
    events.forEach(e=>refs.push({type:'c-event',id:c.id,eventId:e.id,label:'过程：'+e.text}));
    if(c.goalId&&c.goalVersion!=null)refs.push({type:'c-reference',id:c.goalId,reference:{kind:'goal',id:c.goalId,version:c.goalVersion},label:'主目标 · 固定v'+c.goalVersion});
    const named=work.tasks.find(t=>(t.code&&question.includes(t.code))||question.includes(t.title));if(named)text+=`\n\n你提到了任务「${named.title}」，可在任务选择器中明确切换辅助；当前仍为Case上下文。`;
    if(c.status!=='closed'){
      if(/反馈|观察/.test(question))caseActions.push({kind:'feedback',caseId:c.id,label:'准备反馈草稿'});else if(/决定|决策/.test(question))caseActions.push({kind:'decision',caseId:c.id,label:'准备决定草稿'});else if(/背景|预期|目的|澄清/.test(question))caseActions.push({kind:'edit',caseId:c.id,label:'打开事项草稿'});else caseActions.push({kind:'task',caseId:c.id,label:'准备本Case任务草稿'});
    }else {text+='\n\nCase已结束。可以处理已有任务、补录实际事实或更正历史；新决定、新目标和新工作需先重开。';if(/反馈|观察/.test(question))caseActions.push({kind:'feedback',caseId:c.id,label:'准备事实补录草稿'});}
    text+='\n\n以上依据当前Case已有示例记录组织模拟管理建议，未调用模型，也未保存、外发、验收或结束任何业务。';return {text,objectRefs:refs,caseActions};
  };
  D.actions['case-assistant']=el=>D.openAssistant('请梳理当前Case进展、有效决定与待处理，并给出来源。',null,{mode:'case-management',caseId:el.dataset.id,contextRoute:'case/'+el.dataset.id});
  D.actions['c-assistant-prepare']=el=>{
    const c=D.cCase(el.dataset.case);if(!c)return D.cDenied(c);const kind=el.dataset.kind;
    if(kind==='task')return D.cPrepareTask(c.id);
    if(!D.cWritable(c,kind==='feedback'?'feedback':'core'))return D.cDenied(c);
    const action=kind==='decision'?'case-decision':kind==='feedback'?'case-feedback':'edit-case';D.actions[action]({dataset:{id:c.id}});D.captureDrafts();D.persistPersonal();D.toast('已打开未提交草稿，请核对内容与来源后再保存');
  };
  D.actions['c-assistant-select-task']=()=>{
    const id=document.getElementById('c-assistant-task-select')?.value,c=D.cCase(D.ui.assistantCase),task=D.findTask(id);if(!c||!task||task.caseId!==c.id||!D.homeTaskInSpace(task))return D.toast('请选择当前Case的一项任务');D.openAssistant('请帮助我完善这份明确选择的任务说明书。',task.id,{mode:'management',contextRoute:'task/'+task.id});
  };
  D.actions['c-assistant-object']=el=>{const type=el.dataset.type,c=D.cCase(el.dataset.id);if(type==='c-record'&&c)return D.cOpenRecord(c,{kind:el.dataset.recordKind,recordId:el.dataset.record,version:Number(el.dataset.version)});if(type==='c-event'&&c)return D.cOpenEvent(c.id,el.dataset.event);if(type==='c-reference'){try{return D.cOpenReference(JSON.parse(el.dataset.ref));}catch(_){return D.toast('引用暂不可读');}}};
  D.cEnsure();
})(window.Demo);
