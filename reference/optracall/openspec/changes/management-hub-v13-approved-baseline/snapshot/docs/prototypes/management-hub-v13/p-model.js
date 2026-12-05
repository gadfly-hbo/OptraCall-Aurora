(function(D){
  'use strict';
  const h=D.h,clone=v=>structuredClone(v),norm=v=>String(v??'').normalize('NFKC').trim().toLowerCase();
  const stamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):0;
  const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))?v:null;
  D.pNow=D.cNow;D.pUid=D.cUid;D.pActor=D.cActor;D.pTime=D.cTime;D.pBelongs=item=>!!item&&D.inHomeWorkspace(item);
  const raw=id=>D.state.projects.find(p=>p.id===id);
  D.pParent=p=>D.cReadState(p?.caseId);
  D.pReadState=id=>{const p=raw(id);if(!p)return {status:'missing',item:null};if(!D.pBelongs(p)||D.pParent(p).status==='foreign')return {status:'foreign',item:null};return {status:D.state.projectSimulation?.unreadableIds?.includes(id)?'unreadable':'ready',item:p};};
  D.pProject=id=>{const state=D.pReadState(id);return state.status==='ready'?state.item:null;};
  D.pWritable=(p,kind='core')=>{if(!p||D.pReadState(p.id).status!=='ready')return false;if(['view','fact','correction'].includes(kind))return true;if(kind==='close')return p.status!=='closed';const c=D.cCase(p.caseId);if(!D.cWritable(c,'core'))return false;return kind==='reopen'?p.status==='closed':p.status!=='closed';};
  D.pDenied=p=>D.error(!p?'当前项目不可读，请返回目录或重试。':D.pParent(p).status!=='ready'?'所属Case暂不可读。需要核对Case状态的新工作请先重试；原项目记录保留。':D.findCase(p.caseId)?.status==='closed'?'所属Case已结束。新的工作须先到Case重新推进，再按需恢复项目。':'项目已结束。可以处理遗留工作及事实，更改计划或新增工作请先恢复项目。');
  D.pSectionState=(p,section)=>D.state.projectSimulation?.failedSections?.[typeof p==='string'?p:p?.id]?.includes(section)?'failed':'ready';
  D.pEnsure=()=>{
    D.cEnsure();D.state.projectSimulation??={unreadableIds:[],failedSections:{}};D.state.projectSimulation.unreadableIds??=[];D.state.projectSimulation.failedSections??={};
    if(!D.state.personal.pV5Directory){D.state.personal.caseDirectory.projects={query:'',filter:'unfinished',scope:'all',view:'list',sort:'recent'};D.state.personal.pV5Directory=true;}
    D.state.projects.forEach(p=>{
      p.events??=[];
      if(!p.pEventsReady){
        (p.history||[]).forEach((e,i)=>{if(!D.pBelongs(e))return;const id=e.id||'legacy-project-'+p.id+'-'+i;if(!p.events.some(v=>v.id===id))p.events.push({...clone(e),id,projectId:p.id,caseId:p.caseId,kind:e.kind||'legacy',route:e.route||'project/'+p.id,at:stamp(e.at)?e.at:stamp(e.date)?e.date:null,legacyTime:e.legacyTime||e.date||null,actor:e.actor||null,source:e.source||'legacy'});});
        (D.state.homeActivities||[]).filter(e=>D.pBelongs(e)&&(e.projectId===p.id||e.route==='project/'+p.id)).forEach(e=>{if(!p.events.some(v=>v.id===e.id))p.events.push({...clone(e),projectId:p.id,caseId:p.caseId});});
        p.pEventsReady=true;
      }
      D.pEnsureRecords?.(p);
    });
  };
  D.pEvent=(p,options={})=>{
    if(!p||!D.pBelongs(p))return null;
    const event={...options,id:options.id||D.pUid('pe'),projectId:p.id,projectIdAtEvent:Object.hasOwn(options,'projectIdAtEvent')?options.projectIdAtEvent:p.id,caseId:p.caseId,workspaceId:D.state.workspace.id,route:options.route||'project/'+p.id,view:options.view||{},title:p.title,kind:options.kind||'project',text:options.text||'更新项目',at:Object.hasOwn(options,'at')?options.at:D.pNow(),actor:Object.hasOwn(options,'actor')?options.actor:D.pActor(),source:options.source||'local'};
    p.events??=[];if(!p.events.some(e=>e.id===event.id))p.events.push(clone(event));
    if(stamp(event.at))p.updatedAt=event.at;
    const c=D.cCase(p.caseId);if(c){c.events??=[];if(!c.events.some(e=>e.id===event.id))c.events.push(clone(event));if(stamp(event.at))c.updatedAt=event.at;}
    if(stamp(event.at)){D.state.homeActivities??=[];if(!D.state.homeActivities.some(e=>e.id===event.id))D.state.homeActivities.unshift(clone(event));D.state.homeActivities=D.state.homeActivities.slice(0,100);D.state.lastBusinessAt=event.at;}
    return event;
  };
  D.pAdoptWorkEvent=event=>{
    if(!D.pBelongs(event))return;const [type,id]=String(event.route||'').split('/');let p=null;
    if(type==='task'){
      const task=D.findTask(id);if(!task||!D.homeTaskInSpace(task))return;
      if(!Object.hasOwn(event,'caseId'))event.caseId=task.caseId;
      if(!Object.hasOwn(event,'projectIdAtEvent'))event.projectIdAtEvent=task.projectId||null;
      const claimed=event.projectId||task.projectId;p=claimed&&D.pProject(claimed);
      if(!p||task.caseId!==p.caseId||event.caseId!==task.caseId){event.projectId=null;event.projectAttribution=claimed?'anomaly':'direct';return;}
    }else{
      p=D.pProject(event.projectId||(type==='project'?id:null));
      if(!p||event.caseId&&event.caseId!==p.caseId)return;
      event.caseId??=p.caseId;event.projectIdAtEvent??=p.id;
    }
    event.projectId=p.id;p.events??=[];if(!p.events.some(e=>e.id===event.id))p.events.push(clone(event));if(stamp(event.at))p.updatedAt=event.at;
  };
  D.pHistory=p=>{
    const all=[...(D.pLegacyEvents?.(p)||[]),...(p?.events||[]),...(p?.history||[]).map((e,i)=>({...e,id:e.id||'legacy-project-'+p.id+'-'+i,projectId:p.id,route:e.route||'project/'+p.id}))];
    const seen=new Set();return all.filter(e=>D.pBelongs(e)&&(!e.projectId||e.projectId===p.id)&&!seen.has(e.id)&&seen.add(e.id)).map(e=>({...e,at:stamp(e.at)?e.at:stamp(e.date)?e.date:null,legacyTime:e.legacyTime||(!stamp(e.date)?e.date:null),actor:e.actor||null,source:e.source||'legacy'})).sort((a,b)=>stamp(b.at)-stamp(a.at)||String(a.id).localeCompare(String(b.id)));
  };
  D.pChangedAt=p=>Math.max(stamp(p?.updatedAt),...D.pHistory(p).map(e=>stamp(e.at)),0);
  D.pCommit=message=>D.commit(message);
  D.pWork=(p,options={})=>{
    const candidates=D.state.tasks.filter(t=>t.projectId===p.id&&D.homeTaskInSpace(t)),tasks=candidates.filter(t=>t.caseId===p.caseId),anomalies=candidates.filter(t=>t.caseId!==p.caseId);
    const status=options.status||'all',q=norm(options.query),owner=norm(options.owner);
    const filteredTasks=tasks.filter(t=>(status==='all'||t.status===status||status==='collaborating'&&['queued','running'].includes(t.status))&&(!q||norm([t.title,t.code,(D.tSummary?D.tSummary(t):t.brief?.background)].join(' ')).includes(q))&&(!owner||norm([t.owner,t.executor].join(' ')).includes(owner)));
    const own=i=>tasks.some(t=>t.id===i.taskId),deliveries=tasks.flatMap(task=>(task.deliveries||[]).filter(d=>D.pBelongs(d)&&d.received===true).map(delivery=>({task,delivery})));
    return {tasks,filteredTasks,anomalies,total:tasks.length,done:tasks.filter(t=>t.status==='done').length,reviewTasks:tasks.filter(t=>t.status==='review'),deliveries,receivedCount:deliveries.length,mine:D.inboxVisibleItems({scope:'mine',view:'active',type:'all',sort:'urgency'}).filter(own),all:D.inboxVisibleItems({scope:'all',view:'active',type:'all',sort:'urgency'}).filter(own)};
  };
  D.pDirectory=()=>{
    D.pEnsure();const projects=D.state.projects.filter(p=>D.pReadState(p.id).status!=='foreign'),cases=D.state.cases.filter(D.pBelongs),query=String(D.ui.caseQuery||''),q=norm(query),filter=['all','closed','unfinished'].includes(D.ui.caseFilter)?D.ui.caseFilter:'unfinished',scope=D.ui.caseScope==='mine'?'mine':'all',view=D.ui.caseView==='cards'?'cards':'list',sort=['recent','due','title'].includes(D.ui.caseSort)?D.ui.caseSort:'recent';
    const rows=projects.filter(p=>D.pReadState(p.id).status==='ready'&&(filter==='all'||filter==='closed'&&p.status==='closed'||filter==='unfinished'&&p.status!=='closed')&&(scope==='all'||p.owner===D.pActor())&&(!q||norm([p.title,p.code,p.description,p.expected,p.owner].join(' ')).includes(q)));
    rows.sort((a,b)=>sort==='title'?String(a.title).localeCompare(String(b.title),'zh-CN'):sort==='due'?(date(a.due)||'9999-12-31').localeCompare(date(b.due)||'9999-12-31')||D.pChangedAt(b)-D.pChangedAt(a):D.pChangedAt(b)-D.pChangedAt(a)||String(a.id).localeCompare(String(b.id)));
    return {index:'projects',query,filter,scope,view,sort,projects,cases,rows,totalCases:cases.length,totalProjects:projects.length,resultCount:rows.length};
  };
  const caseDirectory=D.cDirectory;D.cDirectory=()=>D.ui.caseIndex==='projects'?D.pDirectory():caseDirectory();
  D.pAgreementImpact=p=>{
    const latest=D.pAgreement?.(p),list=[];
    D.state.tasks.filter(D.homeTaskInSpace).forEach(task=>{
      const refs=[task.projectAgreementRef,...(task.briefHistory||[]).filter(D.pBelongs).map(b=>b.projectAgreementRef),...(task.dispatches||[]).filter(D.pBelongs).map(d=>d.projectAgreementRef)].filter(r=>r&&D.pBelongs(r)&&r.projectId===p.id);
      if(refs.length)list.push({task,current:task.projectAgreementRef?.projectId===p.id,versions:[...new Set(refs.map(r=>Number(r.version)))],hasNewer:!!latest&&refs.some(r=>Number(r.version)<Number(latest.version))});
    });return list;
  };
  D.pCanMoveTask=(t,target,caseId)=>{
    if(!t||!D.homeTaskInSpace(t)||t.caseId!==caseId||!['draft','ready'].includes(t.status)||t.executor||(t.dispatches||[]).length||(t.deliveries||[]).length||(t.cloudEvents||[]).length||(t.clarifications||[]).length||(t.blockers||[]).length||t.cloudStatus||t.lastPulled||t.externalId)return false;
    const source=t.projectId&&D.pProject(t.projectId);if(t.projectId&&(!source||!D.pWritable(source,'new-work')||D.pSectionState(source,'tasks')==='failed'))return false;
    return !!D.cWritable(D.cCase(caseId),'core')&&(!target||target.caseId===caseId&&D.pWritable(target,'new-work')&&D.pSectionState(target,'tasks')==='ready');
  };
  D.actions['p-organize-tasks']=el=>{
    const p=D.pProject(el.dataset.id);if(!D.pWritable(p,'new-work'))return D.pDenied(p);if(D.pSectionState(p,'tasks')==='failed')return D.error('任务来源暂不可读，请重试后再组织已有任务。');
    const taskId=el.dataset.task||'',task=taskId&&D.findTask(taskId),choices=D.state.tasks.filter(t=>D.pCanMoveTask(t,p,p.caseId));
    D.openModal({title:'组织尚未外发的任务',description:'同一Case内调整项目归属，保留任务、说明书、准确引用和原历史。已有外部交接的任务不在本次范围。',form:'p-organize-tasks',submitLabel:'保存任务归属',body:`<input type="hidden" name="id" value="${h(p.id)}"><div class="field"><label>任务</label><select name="taskId" required>${choices.map(t=>`<option value="${h(t.id)}" ${task?.id===t.id?'selected':''}>${h(t.code)} · ${h(t.title)} · ${t.projectId?h(D.pProject(t.projectId)?.title||'原项目'):'Case直属'}</option>`).join('')}</select></div><div class="field"><label>新的项目归属</label><select name="targetId"><option value="">移出项目，作为Case直属任务</option>${D.state.projects.filter(v=>v.caseId===p.caseId&&D.pWritable(v,'new-work')).map(v=>`<option value="${h(v.id)}" ${v.id===p.id&&!el.dataset.task?'selected':''}>${h(v.title)}</option>`).join('')}</select></div>${!choices.length?'<p class="callout callout-amber">当前没有符合条件的同Case未外发任务。</p>':''}`});
  };
  D.actions['p-remove-task']=el=>D.actions['p-organize-tasks']({dataset:{id:el.dataset.id,task:el.dataset.task}});
  D.forms['p-organize-tasks']=data=>{
    const context=D.pProject(data.get('id')),task=D.findTask(data.get('taskId')),targetId=String(data.get('targetId')||''),target=targetId?D.pProject(targetId):null;
    if(!context||!D.pWritable(context,'new-work')||D.pSectionState(context,'tasks')==='failed'||targetId&&!target||!D.pCanMoveTask(task,target,context.caseId))return D.error('原任务已有交接、归属或项目状态变化。本次未搬移，请重新核对。');
    if((task.projectId||'')===targetId)return D.error('项目归属尚未改变。');
    const before=task.projectId||null,source=before&&D.pProject(before),beforeTitle=source?.title||'Case直属';task.projectId=targetId||null;
    const host=target||source||context,event=D.pEvent(host,{kind:'task-organized',projectIdAtEvent:before,text:`调整任务「${task.title}」：${beforeTitle} → ${target?.title||'Case直属'}`,detail:{kind:'p-task-move',id:host.id,taskId:task.id,before,after:task.projectId},snapshot:{taskId:task.id,before,after:task.projectId,agreementRef:clone(task.projectAgreementRef||null)}});
    if(event){for(const p of [source,target])if(p&&p.id!==host.id){p.events??=[];if(!p.events.some(e=>e.id===event.id))p.events.push({...clone(event),projectId:p.id});p.updatedAt=event.at;}(task.history??=[]).unshift({...clone(event),text:event.text,date:event.at});}
    D.closeModal();D.pCommit('任务归属已调整；原说明书、引用及历史保持原记录。');
  };
  D.actions['p-task-filter']=el=>{D.ui.projectTaskFilter=el.dataset.value||el.value||'all';D.render();};
  D.forms['p-task-query']=data=>{D.ui.projectTaskQuery=String(data.get('query')||'');D.render();};
  D.forms['p-task-owner']=data=>{D.ui.projectTaskOwner=String(data.get('owner')||'');D.render();};
  D.actions['p-tasks']=el=>D.go('project/'+el.dataset.id,{view:{projectTaskFilter:el.dataset.filter||'all',projectTaskQuery:'',projectTaskOwner:''},after:()=>document.getElementById('p-tasks')?.scrollIntoView({block:'start'})});
  D.actions['p-inbox']=el=>{const p=D.pProject(el.dataset.id);if(!p)return D.pDenied(p);if(D.pSectionState(p,'tasks')==='failed')return D.error('任务来源暂不可读，待处理数量暂不可得，请先重试。');D.ui.inboxScope=el.dataset.scope==='all'?'all':'mine';D.ui.inboxType='all';D.ui.inboxView='active';D.ui.inboxSort='urgency';D.actions.notifications({dataset:{project:p.id}});};
  const exactDelivery=el=>{const p=D.pProject(el.dataset.id),task=p&&D.pSectionState(p,'deliveries')==='ready'&&D.pWork(p).tasks.find(t=>t.id===el.dataset.task),delivery=task?.deliveries?.find(d=>D.pBelongs(d)&&d.received&&d.id===el.dataset.delivery&&Number(d.version)===Number(el.dataset.version));return {p,task,delivery};};
  D.actions['p-delivery']=el=>{const {task,delivery}=exactDelivery(el);if(!delivery)return D.showDetail('交付准确版本暂不可读','<p>原交付不存在、未接收或归属待核对，未打开其他版本代替。</p>');D.showDetail('项目交付 · 准确 v'+delivery.version,`<h3>${h(delivery.title)}</h3><p class="small muted">${h(task.title)} · ${h(delivery.author||'原提交者未知')} · ${h(delivery.date||'原时间未知')}</p><p>验收：${delivery.review==='accepted'?'已通过':delivery.review==='supplement'?'需补充':'待验收'}；${delivery.preserved?'内容已保全':'保全情况待核对'}</p>${delivery.content?`<div class="doc-copy">${h(delivery.content)}</div>`:'<p class="callout callout-amber">准确正文未保存在本地，以下仅为摘要。</p>'}${delivery.summary?`<h4>交付摘要</h4><p>${h(delivery.summary)}</p>`:''}<button class="btn btn-primary" data-action="p-delivery-task" data-id="${h(el.dataset.id)}" data-task="${h(task.id)}" data-delivery="${h(delivery.id)}" data-version="${delivery.version}">到原任务查看这份交付</button>`);};
  D.actions['p-delivery-task']=el=>{const {task,delivery}=exactDelivery(el);if(!delivery)return D.error('原交付暂不可读，未切换到其他交付。');D.ui.detail=null;D.go('task/'+task.id,{view:{taskTab:'delivery'},after:()=>{D.actions['task-delivery-detail']({dataset:{id:task.id,delivery:delivery.id,version:String(delivery.version)}});}});};
  D.pValidateHistoryEvent=(event,p)=>{
    const detail=event?.detail||{},kind=detail.kind,[type,id]=String(event?.route||'').split('/');
    if(!D.pBelongs(event)||event.caseId&&event.caseId!==p.caseId)return false;
    if(type==='task'){const task=D.findTask(id);if(!task||!D.homeTaskInSpace(task)||task.caseId!==p.caseId)return false;}
    if(type==='case'&&(id!==p.caseId||!D.cCase(id)))return false;
    if(type==='project'){const source=D.pProject(id);if(!source||source.caseId!==p.caseId)return false;}
    if(['brief','delivery','remote-delivery','task'].includes(kind)){const task=D.findTask(detail.id);if(!task||!D.homeTaskInSpace(task)||task.caseId!==p.caseId)return false;
      if(kind==='brief'){const record=Number(task.briefVersion)===Number(detail.version)?task:(task.briefHistory||[]).find(v=>Number(v.version)===Number(detail.version)&&D.pBelongs(v));if(!record||!D.pBelongs(record))return false;}
      if(kind==='delivery'&&!(task.deliveries||[]).some(d=>D.pBelongs(d)&&d.received&&d.id===detail.deliveryId&&Number(d.version)===Number(detail.version)))return false;
    }
    if(['goal','observation'].includes(kind)){const goal=D.state.goals.find(g=>g.id===detail.id&&D.pBelongs(g));if(!goal)return false;if(kind==='goal'){const record=Number(goal.version)===Number(detail.version)?goal:(goal.history||[]).find(v=>Number(v.version)===Number(detail.version)&&D.pBelongs(v));if(!record)return false;}}
    if(['asset','cloud'].includes(kind)){const asset=D.findAsset(detail.id);if(!asset||!D.pBelongs(asset))return false;const record=kind==='cloud'?(asset.cloudReleases||[]).find(v=>Number(v.version)===Number(detail.version)&&v.active&&D.pBelongs(v)):Number(asset.version)===Number(detail.version)?asset:(asset.revisions||[]).find(v=>Number(v.version)===Number(detail.version)&&D.pBelongs(v));if(!record)return false;}
    if(detail.snapshot&&!D.pBelongs(detail.snapshot))return false;
    return true;
  };
  D.pOpenWorkDetail=(detail,event)=>{const p=D.pProject(event?.projectId);if(!p||!D.pValidateHistoryEvent(event,p))return D.showDetail('准确来源暂不可读','<p>原来源、所属Case或准确版本不在当前可读范围，未展开缓存或其他版本。</p>');if(detail.kind==='p-task-move')return D.showDetail('任务归属变更 · 原记录',`<p>${h(event?.text)}</p><p class="small muted">${h(D.pTime(event?.at))} · ${h(event?.actor||'原操作者未知')}</p><p>调整前：${h(detail.before||'Case直属')}；调整后：${h(detail.after||'Case直属')}</p><p>此处保留发生时归属，未按现在的项目搬移历史。</p>`);return D.homeOpenExactDetail(detail);};
  D.actions['p-retry']=el=>{const id=el.dataset.id,section=el.dataset.section;if(section)D.state.projectSimulation.failedSections[id]=(D.state.projectSimulation.failedSections[id]||[]).filter(v=>v!==section);else D.state.projectSimulation.unreadableIds=D.state.projectSimulation.unreadableIds.filter(v=>v!==id);D.pCommit('已重试原项目资料，未创建替代项目或拉取外部正文。');};
  D.actions['p-demo-scenarios']=()=>D.openModal({title:'项目边界场景 · 演示',form:'p-demo-scenarios',submitLabel:'应用场景',body:`<div class="field"><label>项目</label><select name="id">${D.state.projects.filter(D.pBelongs).map(p=>`<option value="${h(p.id)}">${h(p.title)}</option>`).join('')}</select></div><div class="field"><label>场景</label><select name="section"><option value="unreadable">项目暂不可读</option><option value="tasks">任务分区读取失败</option><option value="deliveries">成果分区读取失败</option><option value="milestones">里程碑分区读取失败</option><option value="agreements">约定分区读取失败</option><option value="recover">恢复读取</option></select></div>`});
  D.forms['p-demo-scenarios']=data=>{const id=String(data.get('id')),section=String(data.get('section'));if(!D.pBelongs(raw(id)))return D.error('请选择当前空间项目。');if(section==='unreadable')D.state.projectSimulation.unreadableIds=[...new Set([...D.state.projectSimulation.unreadableIds,id])];else if(section==='recover'){D.state.projectSimulation.unreadableIds=D.state.projectSimulation.unreadableIds.filter(v=>v!==id);D.state.projectSimulation.failedSections[id]=[];}else D.state.projectSimulation.failedSections[id]=[...new Set([...(D.state.projectSimulation.failedSections[id]||[]),section])];D.closeModal();D.save();D.go('project/'+id);D.render();};
  ['create-project','edit-project','toggle-milestone','add-milestone','project-agreements','complete-project','reopen-project'].forEach(k=>D.cOwnedCommands.add(k));
  D.pStatusBadge=p=>{const closure=D.pClosures?.(p)?.slice(-1)[0],label=p.status!=='closed'?'推进中':closure?.outcome==='completed'?'已结束 · 完成':closure?.outcome==='terminated'?'已结束 · 终止':'已结束 · 原类型未明确';return `<span class="badge badge-${p.status==='closed'?'gray':'purple'}">${h(label)}</span>`;};
  D.pAssistantContext=()=>{const p=D.pProject(D.ui.assistantProject),tasks=p&&D.pSectionState(p,'tasks')==='ready'?D.pWork(p).tasks:[];return `<div class="assistant-context">当前项目：${h(p?.title||'暂不可读')} · 未自动选择任务</div>${tasks.length?`<div class="field"><label for="p-assistant-task-select">明确选择后切换任务辅助</label><select id="p-assistant-task-select"><option value="">继续讨论项目</option>${tasks.map(t=>`<option value="${h(t.id)}">${h(t.code)} · ${h(t.title)}</option>`).join('')}</select><button class="btn btn-secondary btn-small" data-action="p-assistant-select-task">切换到所选任务</button></div>`:''}`;};
  D.pAssistantReply=(prompt,id)=>{
    const p=D.pProject(id);if(!p)return {text:'原项目暂不可读，请返回目录或重试。未创建替代项目。',objectRefs:[]};
    const tasksReadable=D.pSectionState(p,'tasks')==='ready',work=tasksReadable?D.pWork(p):null,agreementReadable=D.pSectionState(p,'agreements')==='ready',agreement=agreementReadable?D.pAgreement?.(p):null,refs=[],projectActions=[];
    let text=`当前只讨论项目「${p.title}」（${p.code}）。记录截至${D.pTime(D.pChangedAt(p)?new Date(D.pChangedAt(p)).toISOString():null)}；范围：${p.description||'待补充'}；预期交付：${p.expected||'待补充'}。\n\n`;
    text+=work?`项目有${work.total}项归属一致的任务，${work.anomalies.length}项归属待核对，${work.mine.length}条需我处理/${work.all.length}条全部相关可见提醒。任务完成${work.done}/${work.total}仅说明工作进展。\n`:'任务分区读取失败，数量和待处理暂不可得，不用缓存冒充本次读取。\n';
    if(D.pSectionState(p,'deliveries')==='failed')text+='成果分区暂不可读。\n';
    if(D.pSectionState(p,'milestones')==='failed')text+='里程碑分区暂不可读。\n';
    if(agreement){text+=`当前已保存约定 v${agreement.version}：${agreement.text||'已清空'}。\n`;refs.push({type:'p-agreement',id:p.id,version:agreement.version,label:'项目约定 · 准确v'+agreement.version});}else text+=agreementReadable?'尚未设置已保存约定。\n':'约定分区暂不可读，未引用缓存正文。\n';
    D.pHistory(p).slice(0,3).forEach(e=>refs.push({type:'p-event',id:p.id,eventId:e.id,label:'项目记录：'+e.text}));
    if(work)work.mine.slice(0,3).forEach(i=>{text+=`\n建议${D.inboxPrimaryLabel(i)}：${i.sourceTitle}，依据${i.urgency}与原任务来源。`;refs.push({type:'inbox',id:i.id,label:i.sourceTitle});});
    if(D.pWritable(p,'core')){const kind=/里程碑|节点/.test(prompt)?'milestone':/约定|规则/.test(prompt)?'agreement':/范围|预期|目的/.test(prompt)?'edit':'task';if((kind!=='milestone'||D.pSectionState(p,'milestones')==='ready')&&(kind!=='agreement'||agreementReadable))projectActions.push({kind,projectId:p.id,label:({milestone:'准备里程碑草稿',agreement:'准备约定草稿',edit:'打开项目资料草稿',task:'准备项目任务草稿'})[kind]});}
    else text+='\n项目或Case已结束，或所属Case暂不可读。可处理既有任务和事实；新工作需先明确恢复相应事项。';
    text+='\n\n以上为同一Pi管理助手的模拟建议，未调用模型。没有创建、外发、验收或结束任何业务；需要讨论任务时请明确选择。';return {text,objectRefs:refs,projectActions};
  };
  D.actions['project-assistant']=el=>D.openAssistant('梳理当前项目进展、准确约定与待处理，并列出来源。',null,{mode:'project-management',projectId:el.dataset.id,contextRoute:'project/'+el.dataset.id});
  D.actions['p-assistant-select-task']=()=>{const p=D.pProject(D.ui.assistantProject),id=document.getElementById('p-assistant-task-select')?.value,task=p&&D.pSectionState(p,'tasks')==='ready'&&D.pWork(p).tasks.find(t=>t.id===id);if(!task)return D.toast('请选择本项目一项可读任务');D.openAssistant('请帮助完善这份明确选择的任务说明书。',task.id,{mode:'management',contextRoute:'task/'+task.id});};
  D.actions['p-assistant-prepare']=el=>{const p=D.pProject(el.dataset.id),kind=el.dataset.kind;if(!D.pWritable(p,'core'))return D.pDenied(p);if(kind==='milestone'&&D.pSectionState(p,'milestones')==='failed'||kind==='agreement'&&D.pSectionState(p,'agreements')==='failed')return D.error('该分区暂不可读，请先重试。');if(kind==='task')D.actions['new-task']({dataset:{case:p.caseId,project:p.id}});else D.actions[({milestone:'add-milestone',agreement:'project-agreements',edit:'edit-project'})[kind]]?.({dataset:{id:p.id}});D.captureDrafts();D.persistPersonal();D.toast('已打开未提交草稿，正式保存仍由对应入口完成');};
  D.actions['p-assistant-object']=el=>{const p=D.pProject(el.dataset.id);if(!p)return D.pDenied(p);if(el.dataset.type==='p-event')return D.pOpenEvent(p.id,el.dataset.event);if(el.dataset.type==='p-agreement')return D.pOpenRecord(p,{kind:'agreement',version:Number(el.dataset.version)});};
  D.pEnsure();
})(window.Demo);
