(function(D){
  'use strict';
  const h=D.h, now=()=>new Date().toISOString(), stamp=value=>Number.isFinite(Date.parse(value))?Date.parse(value):0;
  D.inHomeWorkspace=item=>!!item&&(!item.workspaceId||item.workspaceId===D.state.workspace.id);
  D.homeTaskInSpace=task=>D.inHomeWorkspace(task)&&(!task.caseId||!D.findCase(task.caseId)||D.inHomeWorkspace(D.findCase(task.caseId)));
  D.homeTime=value=>stamp(value)?new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'来源时间未提供';
  D.homeEnsure=()=>{
    D.ensureGlobalState();D.state.personal.home??={collapsed:false,hiddenUntil:{}};D.state.personal.home.hiddenUntil??={};
    D.state.homeSimulation??={localError:false,remoteFailure:false,scenario:'normal'};
    if(!D.state.homeActivities){
      D.state.homeActivities=[];
      if(D.findTask('t03'))D.state.homeActivities.push({id:'ha-seed-receipt',projectId:'p01',caseId:'c01',projectIdAtEvent:'p01',at:'2026-12-03T02:20:00Z',actor:'林悦',source:'local',text:'已接收并保全交付 v1，等待验收',title:D.findTask('t03').title,route:'task/t03',view:{taskTab:'delivery'},detail:{kind:'delivery',id:'t03',deliveryId:D.findTask('t03').deliveries?.[0]?.id,version:1},synthetic:true});
      if(D.findAsset('a01'))D.state.homeActivities.push({id:'ha-seed-knowledge',at:'2026-12-03T01:30:00Z',actor:'陈可',source:'local',text:'确认知识本地 v3；云端仍为 v2',title:D.findAsset('a01').title,route:'knowledge',detail:{kind:'asset',id:'a01',version:3},synthetic:true});
      if(D.findCase('c01'))D.state.homeActivities.push({id:'ha-seed-case',at:'2026-12-02T07:30:00Z',actor:'林悦',source:'local',text:'记录事项背景与预期结果',title:D.findCase('c01').title,route:'case/c01',view:{caseTab:'overview'},synthetic:true});
      D.state.lastBusinessAt=D.state.homeActivities[0]?.at||null;
    }
  };
  D.homeEnsure();
  D.homeCaseChangedAt=item=>Math.max(stamp(item.updatedAt),...D.state.homeActivities.filter(a=>(!a.workspaceId||a.workspaceId===D.state.workspace.id)&&(a.route==='case/'+item.id||(a.route?.startsWith('task/')&&D.findTask(a.route.split('/')[1])?.caseId===item.id)||(a.route?.startsWith('project/')&&D.state.projects.find(p=>p.id===a.route.split('/')[1])?.caseId===item.id))).map(a=>stamp(a.at)),0);
  D.homeGoal=item=>{
    const goal=D.state.goals.find(g=>g.id===item.goalId&&D.inHomeWorkspace(g));if(!goal)return null;
    const version=item.goalVersion,observation=goal.observations?.[0],definitionMatches=version!=null&&Number(version)===Number(goal.version);
    const observationMatches=!observation||goal.current==null||(Number(observation.goalVersion)===Number(version)&&(observation.unit==null||observation.unit===goal.unit)&&(observation.period==null||observation.period===goal.period));
    const readable=definitionMatches&&observationMatches;
    return {id:goal.id,readable,title:goal.title,version:version??null,currentVersion:goal.version,period:readable?goal.period:null,source:readable?(observation?.source||goal.source):null,current:readable?goal.current:null,target:readable?goal.target:null,unit:readable?goal.unit:null,note:readable?goal.note:definitionMatches&&!observationMatches?`现有实绩依据目标 v${observation?.goalVersion||'未明确'}，当前关联 v${version}；期间或单位尚未核对，不混用数值。`:'关联版本待核对；不以当前目标值代替。'};
  };
  D.homeSnapshot=()=>{
    D.homeEnsure();
    const allMine=D.inboxItems().filter(i=>i.requiresMe),pending=D.inboxVisibleItems({scope:'mine',view:'active',type:'all',sort:'urgency'});
    const counts=new Map();pending.forEach(i=>{const task=i.taskId&&D.findTask(i.taskId);if(task?.caseId)counts.set(task.caseId,(counts.get(task.caseId)||0)+1);});
    const cases=D.state.cases.filter(c=>D.inHomeWorkspace(c)&&c.status!=='closed').slice().sort((a,b)=>Number(!!counts.get(b.id))-Number(!!counts.get(a.id))||D.homeCaseChangedAt(b)-D.homeCaseChangedAt(a)||String(a.id).localeCompare(String(b.id)));
    const tasks=D.state.tasks.filter(D.homeTaskInSpace),hidden=D.state.personal.home.hiddenUntil;
    const candidates=cases.filter(c=>!(stamp(hidden[c.id])>Date.now())).sort((a,b)=>Number(!!counts.get(b.id))-Number(!!counts.get(a.id))||Number(b.priority==='high')-Number(a.priority==='high')||D.homeCaseChangedAt(b)-D.homeCaseChangedAt(a)||String(a.id).localeCompare(String(b.id)));
    const item=candidates[0],keyItem=item&&pending.find(i=>i.taskId&&D.findTask(i.taskId)?.caseId===item.id),itemTasks=item?tasks.filter(t=>t.caseId===item.id):[];
    const caseFilter=['active','observing'].includes(D.ui.homeCaseFilter)?D.ui.homeCaseFilter:'unfinished';
    return {now:now(),localUpdatedAt:D.state.lastBusinessAt||null,stats:{cases,ready:tasks.filter(t=>t.status==='ready'),collaborating:tasks.filter(t=>['queued','running'].includes(t.status)),mine:pending},pending,allMine,
      hiddenCount:allMine.filter(i=>i.hidden).length,snoozedCount:allMine.filter(i=>!i.hidden&&i.snoozed).length,
      cases,filteredCases:cases.filter(c=>caseFilter==='unfinished'||c.status===caseFilter),caseFilter,
      recommendation:item?{item,reason:counts.get(item.id)?`有 ${counts.get(item.id)} 项可见事项需要你处理`:item.priority==='high'?'事项已有高优先级标记':'近期业务发生变化，适合回看',keyItem:keyItem||null,done:itemTasks.filter(t=>t.status==='done').length,total:itemTasks.length,goal:D.homeGoal(item)}:null,
      recommendationHidden:cases.filter(c=>stamp(hidden[c.id])>Date.now()).length,
      activities:D.state.homeActivities.filter(a=>!a.workspaceId||a.workspaceId===D.state.workspace.id).slice().sort((a,b)=>stamp(b.at)-stamp(a.at)||b.id.localeCompare(a.id)),
      remote:{lastRefresh:D.state.personal.remoteInbox.lastRefresh,offline:D.state.settings.offline,error:D.ui.inboxRefreshError||null},localError:!!D.state.homeSimulation.localError,
      isNew:D.state.cases.filter(D.inHomeWorkspace).length===0&&tasks.length===0};
  };
  D.homeHideRecommendation=id=>{const day=new Date(Date.now()+86400000).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});D.state.personal.home.hiddenUntil[id]=day+'T00:00:00+08:00';D.commit('该建议已暂时隐藏至明天，可随时恢复；我的关注未改变');};
  D.homeRestoreRecommendations=()=>{D.state.personal.home.hiddenUntil={};D.commit('已恢复系统建议');};
  const warning=text=>D.showDetail('记录暂不可读',`<div class="callout callout-amber">${h(text)}不会用当前版本代替。</div>`);
  function exactDetail(detail){
    const {kind,id,version,deliveryId,snapshot}=detail||{};
    if(snapshot&&!D.inHomeWorkspace(snapshot))return warning('原快照不属于当前空间。');
    if(kind==='asset'||kind==='cloud'){const asset=D.findAsset(id);if(!asset||!D.inHomeWorkspace(asset))return warning('原知识记录不可用。');D.actions[kind==='cloud'?'asset-cloud-read':'asset-open']({dataset:{id,version:String(version)}});return;}
    if(kind==='brief'){
      const task=D.findTask(id);if(!task||!D.homeTaskInSpace(task))return warning('原任务不在当前可读空间。');const rev=Number(task?.briefVersion)===Number(version)?task:(task?.briefHistory||[]).find(v=>D.inHomeWorkspace(v)&&Number(v.version)===Number(version));
      if(!rev?.brief)return warning(`说明书 v${version} 的正文未保存。`);
      D.showDetail(`任务说明书 v${version}`,`<p class="small muted">${h(task.title)} · 准确版本，只读</p>${D.pSavedAgreementHTML?D.pSavedAgreementHTML(rev.projectAgreementRef):''}${Object.entries(rev.brief).map(([key,value])=>`<section class="tx-detail-section"><h3>${h(({background:'背景与目的',deliverables:'交付物',constraints:'范围与约束',acceptance:'验收标准'})[key]||key)}</h3><p>${h(value)}</p></section>`).join('')}`);return;
    }
    if(kind==='delivery'){
      const task=D.findTask(id);if(!task||!D.homeTaskInSpace(task))return warning('原任务不在当前可读空间。');const delivery=task?.deliveries?.find(d=>D.inHomeWorkspace(d)&&d.id===deliveryId&&Number(d.version)===Number(version)&&d.received);
      if(!delivery)return warning(`交付 v${version} 未接收或已不可读。`);
      D.actions['task-delivery-detail']({dataset:{id,delivery:deliveryId,version:String(version)}});return;
    }
    if(kind==='remote-delivery'){D.showDetail('远端交付提醒',`<div class="callout callout-purple">本条动态只记录刷新时收到的交付元数据；不代表正文已接收或验收通过。</div><p class="doc-copy">${h(snapshot?.title||'外部登记了一份交付')} · 交付 v${h(version)}</p><button class="btn btn-secondary" data-action="close-detail">返回任务核对接收</button>`);return;}
    if(kind==='goal'){
      const goal=D.state.goals.find(g=>g.id===id&&D.inHomeWorkspace(g));if(!goal)return warning('原目标不在当前可读空间。');const record=Number(goal?.version)===Number(version)?goal:goal?.history?.find(v=>D.inHomeWorkspace(v)&&Number(v.version)===Number(version));
      if(!record)return warning(`目标 v${version} 未保存准确快照。`);
      D.showDetail(`目标 v${version}`,`<div class="callout callout-purple">这是准确目标定义；任务验收不代表目标达成。</div><h3>${h(record.title||goal.title)}</h3><dl class="data-kv"><dt>目标值</dt><dd>${h(record.target)}${h(record.unit)}</dd><dt>期间</dt><dd>${h(record.period)}</dd><dt>来源</dt><dd>${h(record.source||'当时来源未提供')}</dd></dl>`);return;
    }
    if(['observation','decision','feedback'].includes(kind)){
      if(!snapshot)return warning('当时记录未保存。');if(kind==='observation'&&!D.state.goals.some(g=>g.id===id&&D.inHomeWorkspace(g)))return warning('原目标不在当前可读空间。');
      const labels={observation:'本次实绩记录',decision:'本次决策',feedback:'本次实际反馈'};
      D.showDetail(labels[kind],`<div class="callout callout-purple">只读本次记录，不以当前状态替代。</div><dl class="data-kv">${Object.entries(snapshot).filter(([key,value])=>value!==null&&typeof value!=='object').map(([key,value])=>`<dt>${h(({value:'实绩',source:'来源',note:'说明',date:'记录日期',goalVersion:'目标版本',target:'当时目标',unit:'单位',period:'期间',title:'决定',reason:'依据',owner:'记录人',text:'实际反馈'})[key]||key)}</dt><dd>${h(value)}</dd>`).join('')}</dl>`);return;
    }
  }
  D.homeOpenExactDetail=exactDetail;
  D.openHomeActivity=id=>{
    const item=D.state.homeActivities.find(a=>a.id===id);if(!item)return warning('原动态已不可用。');
    if(item.projectId&&D.pOpenEvent)return D.pOpenEvent(item.projectId,item.id);
    if(D.cOpenEvent){const [type,id]=String(item.route||'').split('/');const caseId=item.caseId||(type==='case'?id:type==='task'?D.findTask(id)?.caseId:type==='project'?D.state.projects.find(p=>p.id===id)?.caseId:null);if(caseId&&D.findCase(caseId)?.events?.some(e=>e.id===item.id))return D.cOpenEvent(caseId,item.id);}
    D.go(item.route,{view:item.view||{},after:()=>item.detail&&exactDetail(item.detail)});
  };
  D.actions['home-goal']=el=>{const c=D.findCase(el.dataset.case),g=c&&D.homeGoal(c);if(!g)return;D.go('management',{view:{managementTab:'goals'},after:()=>g.readable?exactDetail({kind:'goal',id:g.id,version:g.version}):D.showDetail('关联目标版本待核对',`<p class="doc-copy">${h(g.title)}：Case关联${g.version?' v'+h(g.version):'版本未明确'}；当前目标为 v${h(g.currentVersion)}。本卡不展示未经核对的当前值。</p><button class="btn btn-secondary" data-action="management-goal-history" data-id="${h(g.id)}">查看目标版本记录</button>`)});};
  D.homePrepareTask=caseId=>{
    const c=D.findCase(caseId)||D.homeSnapshot().recommendation?.item;
    D.actions['new-task']({dataset:{case:c?.status!=='closed'?c?.id||'':''}});
    const form=document.querySelector('form[data-form=task-create]');if(!form)return;
    const title=form.querySelector('[name=title]'),deliverables=form.querySelector('[name=deliverables]');
    if(title&&!title.value)title.value=c?`准备「${c.title}」的下一步工作`:'明确下一步需要交接的工作';
    if(deliverables&&!deliverables.value)deliverables.value='提交结论、支持依据、未完成事项与适用限制；具体要求可继续补充。';
    D.captureDrafts();D.persistPersonal();D.render();D.toast('已准备未提交草稿；尚未创建或外发任务');
  };
  D.actions['home-prepare-task']=el=>D.homePrepareTask(el.dataset.case);
  D.homeAssistantReply=prompt=>{
    const s=D.homeSnapshot(),refs=[],actions=[],question=String(prompt||'');
    const pins=D.state.personal.pinnedCaseIds.map(D.findCase).filter(c=>D.inHomeWorkspace(c));
    const when=`本地业务记录截至 ${D.homeTime(s.localUpdatedAt)}；远端提醒${s.remote.lastRefresh?'上次刷新 '+D.homeTime(s.remote.lastRefresh):'尚未刷新'}`;
    let text=`当前空间「${D.state.workspace.name}」，操作者 ${D.state.profile.name}。${when}。\n\n`;
    if(s.localError)text+='部分本地内容读取异常，以下只基于仍可读记录；无法据此判定全部工作已处理。\n\n';
    if(s.remote.offline||s.remote.error)text+='远端目前未能更新，已有提醒快照保留；不推测未接收的新进展。\n\n';
    if(/说明书|草稿|起草|新建任务|准备任务/.test(question)){
      const c=s.recommendation?.item||s.cases[0];
      text+=c?`可以围绕「${c.title}」准备任务草稿。建议先说明背景「${c.description||c.expected||'待补充'}」，再明确交付、范围与验收依据。\n这次回复没有创建任务或外发；下方入口只预填未提交表单。`:'当前没有可承接新任务的未结束Case。可以先记录一件事项；现有交付仍能独立处理。';
      if(c){refs.push({type:'case',id:c.id,label:c.title,route:'case/'+c.id});actions.push({label:'准备任务草稿',caseId:c.id});}
    }else{
      text+=`有 ${s.pending.length} 条当前可见事项需要你处理，${s.stats.ready.length} 项任务待外发，${s.stats.collaborating.length} 项任务处于外部协作中。已读仍可能待处理，稍后或隐藏不代表业务已解决。\n\n`;
      if(s.pending.length){s.pending.slice(0,3).forEach((item,i)=>{text+=`${i+1}. ${item.sourceTitle}：${item.detail} 建议${D.inboxPrimaryLabel(item)}，依据为${item.urgency}及来源记录。\n`;refs.push({type:'inbox',id:item.id,label:item.sourceTitle+' · '+D.inboxTypeLabel(item.type),route:item.route});});}
      else text+='当前可见范围没有待处理提醒。可以回看关注事项和最近业务变化；这不证明远端没有新事件。\n';
      if(pins.length){text+='\n你关注的事项：'+pins.slice(0,3).map(c=>c.title).join('、')+'。\n';pins.slice(0,2).forEach(c=>refs.push({type:'case',id:c.id,label:c.title,route:'case/'+c.id}));}
      const latest=s.activities[0];if(latest){text+=`\n最近可追溯变化：${latest.title} · ${latest.text}（${D.homeTime(latest.at)}）。`;refs.push({type:'activity',id:latest.id,label:'动态：'+latest.title,route:latest.route});}
      if(s.recommendation)actions.push({label:'准备任务草稿',caseId:s.recommendation.item.id});
    }
    text+='\n\n以上依据本地示例记录生成模拟管理建议，未调用真实模型、未执行任务或正式业务动作。';return {text,objectRefs:refs,homeActions:actions};
  };
  D.actions['home-object-ref']=el=>{const {type,id}=el.dataset;if(type==='inbox'){const item=D.inboxItems().find(i=>i.id===id);if(item)D.actions['inbox-source']({dataset:{id}});else D.toast('这条事项已处理，建议重新梳理当前记录');}else if(type==='activity')D.openHomeActivity(id);else D.go((type==='task'?'task/':'case/')+id);};
  D.actions['home-retry-local']=()=>{D.state.homeSimulation.localError=false;D.commit('已重新读取本地演示记录');};
  D.actions['home-demo-scenarios']=()=>D.openModal({title:'工作台边界场景 · 演示',description:'仅替换v6当前浏览器中的合成示例，不调用真实服务。用于检查空态与局部错误；v1/v2/v3/v4/v5不受影响。',form:'home-demo-scenario',submitLabel:'应用演示场景',body:'<div class="field"><label for="home-scenario">场景</label><select id="home-scenario" name="scenario"><option value="normal">恢复标准示例</option><option value="empty">首次使用：无Case与任务</option><option value="closed">Case全部结束，仍有任务待处理</option><option value="local-error">部分本地读取失败</option><option value="remote-error">远端刷新失败，保留旧快照</option></select><p class="form-hint">空白、全部结束及恢复会替换业务示例。主题偏好保留；局部错误只切换合成故障开关。</p></div>'});
  D.forms['home-demo-scenario']=data=>{
    const scenario=String(data.get('scenario'));if(['normal','empty','closed'].includes(scenario)){D.skipCapture=true;D.state=structuredClone(D.initial);D.ensureGlobalState();D.homeEnsure();if(scenario==='empty'){D.state.cases=[];D.state.tasks=[];D.state.projects=[];D.state.homeActivities=[];D.state.lastBusinessAt=null;D.state.personal.pinnedCaseIds=[];}if(scenario==='closed')D.state.cases.forEach(c=>c.status='closed');D.ui.homeCaseFilter='unfinished';D.skipCapture=false;}
    D.state.homeSimulation={scenario,localError:scenario==='local-error',remoteFailure:scenario==='remote-error'};D.ui.inboxRefreshError=null;D.ui.modal=null;D.resetHomeTracking?.();D.save();D.go('home');D.render();D.toast('已应用合成演示场景');
  };

  // Track only explicit management operations. UI preferences and unfinished drafts are excluded.
  D.installHomeTracking=()=>{
    const commands=new Set(['create-case','edit-case','link-case-goal','case-decision','case-feedback','close-case','reopen-case','create-project','edit-project','toggle-milestone','add-milestone','project-agreements','complete-project','reopen-project','task-create','task-brief','dispatch-task','task-cloud-claim','task-cloud-delivery','task-pull','task-review','assistant-apply','management-save-strategy','management-save-goal','management-save-observation','management-save-goal-links','asset-save','asset-confirm-publish','asset-confirm-withdraw','asset-sync','asset-sync-all','inbox-refresh','inbox-knowledge-resolution','inbox-source-resolution']);
    let depth=0;
    const capture=()=>structuredClone({cases:D.state.cases,projects:D.state.projects,tasks:D.state.tasks,assets:D.state.assets,goals:D.state.goals,remote:D.state.personal.remoteInbox});
    const find=(list,id)=>list.find(i=>i.id===id),different=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
    function record(before,key,args){
      D.homeEnsure();const at=now(),actor=D.state.profile.name,events=[];let metadataChanged=false;
      const explicitAssetId=args?.[0]?.get?.('id')||args?.[0]?.dataset?.id;
      const add=(item,route,text,detail,source='local',who=actor,eventAt=at,view={})=>events.push({id:'ha-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),at:eventAt,actor:who,source,text,caseId:item.caseId||null,title:item.title||item.sourceTitle||'业务记录',route,detail,view,workspaceId:D.state.workspace.id});
      D.state.cases.filter(D.inHomeWorkspace).forEach(c=>{const old=find(before.cases,c.id);if(!old)add(c,'case/'+c.id,'创建Case；未自动关注',null);else{if((c.decisions?.length||0)>(old.decisions?.length||0))add(c,'case/'+c.id,'记录本次决策及依据',{kind:'decision',id:c.id,snapshot:structuredClone(c.decisions.at(-1))},'local',actor,at,{caseTab:'decisions'});else if((c.feedbacks?.length||0)>(old.feedbacks?.length||0))add(c,'case/'+c.id,'记录本次实际反馈',{kind:'feedback',id:c.id,snapshot:structuredClone(c.feedbacks.at(-1))},'local',actor,at,{caseTab:'decisions'});else if(c.status!==old.status)add(c,'case/'+c.id,c.status==='closed'?'记录结束判断；任务未自动取消':'更新Case推进状态',null);else if(different([c.title,c.description,c.expected,c.owner,c.goalId,c.goalVersion],[old.title,old.description,old.expected,old.owner,old.goalId,old.goalVersion]))add(c,'case/'+c.id,'更新事项资料或目标关联',null);}});
      D.state.projects.filter(p=>D.inHomeWorkspace(p)&&(!p.caseId||D.inHomeWorkspace(D.findCase(p.caseId)))).forEach(p=>{const old=find(before.projects,p.id);if(!old)add(p,'project/'+p.id,'创建项目',null);else if(different(p,old))add(p,'project/'+p.id,p.status!==old.status?'记录项目交付/继续推进':'更新项目计划或约定',null);});
      D.state.tasks.filter(D.homeTaskInSpace).forEach(t=>{const old=find(before.tasks,t.id);if(!old){add(t,'task/'+t.id,'创建任务草稿，尚未外发',null);return;}
        (t.cloudEvents||[]).filter(e=>!(old.cloudEvents||[]).some(o=>o.id===e.id)).forEach(e=>{if(!e.occurredAt){e.occurredAt=at;metadataChanged=true;}if(e.delivery&&!e.delivery.occurredAt){e.delivery.occurredAt=at;metadataChanged=true;}});
        if((t.events||[]).some(e=>!(old.events||[]).some(o=>o.id===e.id)))return;
        if(t.briefVersion!==old.briefVersion)add(t,'task/'+t.id,`保存说明书 v${t.briefVersion}`,{kind:'brief',id:t.id,version:t.briefVersion},'local',actor,at,{taskTab:'brief'});
        if((t.dispatches?.length||0)>(old.dispatches?.length||0))add(t,'task/'+t.id,`外发说明书 v${t.dispatches.at(-1).briefVersion}，等待承接`,{kind:'brief',id:t.id,version:t.dispatches.at(-1).briefVersion},'local',actor,at,{taskTab:'dispatch'});
        if(key==='task-pull'&&t.status==='running'&&old.status!=='running')add(t,'task/'+t.id,'已拉取外部承接进展，本地协作状态更新',null,'local',actor,at,{taskTab:'dispatch'});
        (t.deliveries||[]).filter(d=>d.received&&!(old.deliveries||[]).some(o=>o.id===d.id&&o.received)).forEach(d=>add(t,'task/'+t.id,`已接收并保全交付 v${d.version}，等待验收`,{kind:'delivery',id:t.id,deliveryId:d.id,version:d.version},'local',actor,at,{taskTab:'delivery'}));
        (t.reviews||[]).filter(r=>!(old.reviews||[]).some(o=>o.id===r.id)).forEach(r=>{const d=t.deliveries.find(v=>v.id===r.deliveryId&&(!r.deliveryVersion||Number(v.version)===Number(r.deliveryVersion)));add(t,'task/'+t.id,`交付 v${d?.version||'?'} ${r.decision==='accepted'?'验收通过':'记录补充要求'}；Case结果另行判断`,{kind:'delivery',id:t.id,deliveryId:r.deliveryId,version:d?.version},'local',actor,at,{taskTab:'delivery'});});
        if(different(t.clarifications,old.clarifications)||different(t.blockers,old.blockers)||different(t.knowledgeChecks,old.knowledgeChecks))add(t,'task/'+t.id,'记录澄清、阻塞或知识核对结果',null);
      });
      D.state.goals.filter(g=>D.inHomeWorkspace(g)&&g.g?.schema!==11).forEach(g=>{const old=find(before.goals,g.id);if(!old||g.version!==old.version)add(g,'management',`接收已确认目标 v${g.version}`,{kind:'goal',id:g.id,version:g.version},'local',actor,at,{managementTab:'goals'});if(key==='management-save-observation'&&old&&(g.observations?.length||0)>(old.observations?.length||0))add(g,'management','记录本次目标实绩，不自动判定达成',{kind:'observation',id:g.id,version:g.version,snapshot:structuredClone(g.observations[0])},'local',actor,at,{managementTab:'goals'});});
      D.state.assets.filter(D.inHomeWorkspace).forEach(a=>{const old=find(before.assets,a.id);if(!old||a.version!==old.version)add(a,'knowledge',`确认本地知识 v${a.version}；发布另行记录`,{kind:'asset',id:a.id,version:a.version});if(old){const cloudChanged=different([a.cloudVersion,a.cloudReleases],[old.cloudVersion,old.cloudReleases])||(a.history?.length||0)>(old.history?.length||0),target=key==='asset-sync-all'?!!old.pendingPublication:a.id===explicitAssetId,acked=a.cloudAckAt&&(a.cloudAckAt!==old.cloudAckAt||old.cloudReleases||old.pendingPublication);if(target&&acked&&cloudChanged&&['asset-confirm-publish','asset-confirm-withdraw','asset-sync','asset-sync-all'].includes(key)&&!a.pendingPublication)add(a,'knowledge',a.cloudVersion?`收到云端发布 v${a.cloudVersion} 确认`:'收到云端整资产撤回确认',a.cloudVersion?{kind:'cloud',id:a.id,version:a.cloudVersion}:null);else if(different(a.pendingPublication,old.pendingPublication)&&a.pendingPublication)add(a,'knowledge',`保存${a.pendingPublication.kind==='withdraw'?'撤回':'发布'}待同步意图，云端尚未确认`,{kind:'asset',id:a.id,version:a.pendingPublication.version});}});
      if(key==='inbox-refresh')D.state.personal.remoteInbox.items.filter(i=>!(before.remote.items||[]).some(o=>o.id===i.id)).forEach(i=>{const t=D.findTask(i.taskId);add(t||i,'task/'+i.taskId,'远端登记新交付；仅刷新提醒，正文尚未接收',{kind:'remote-delivery',id:i.taskId,version:(t?.cloudEvents||[]).find(e=>e.id===i.eventId)?.delivery?.version,snapshot:{title:i.title}},'remote',t?.executor||'外部协作者',stamp(i.createdAt)?new Date(stamp(i.createdAt)).toISOString():at,{taskTab:'dispatch'});});
      if(events.length){events.forEach(event=>{D.tAdoptWorkEvent?.(event);D.pAdoptWorkEvent?.(event);D.cAdoptWorkEvent?.(event);});D.state.homeActivities.unshift(...events);D.state.homeActivities=D.state.homeActivities.slice(0,100);D.state.lastBusinessAt=at;D.save();D.render();}else if(metadataChanged)D.save();
    }
    for(const table of [D.actions,D.forms])for(const key of Object.keys(table))if(commands.has(key)&&!D.cOwnedCommands?.has(key)){const original=table[key];table[key]=function(...args){
      if(key==='inbox-refresh'&&D.state.homeSimulation?.remoteFailure){D.state.homeSimulation.remoteFailure=false;D.ui.inboxRefreshError='本次远端刷新失败（一次合成演示）。上次提醒快照与同步时间保留，可手动重试。';D.persistPersonal();D.render();return;}
      if(depth)return original.apply(this,args);const before=capture();depth++;try{return original.apply(this,args);}finally{depth--;record(before,key,args);}
    };}
  };
})(window.Demo);
