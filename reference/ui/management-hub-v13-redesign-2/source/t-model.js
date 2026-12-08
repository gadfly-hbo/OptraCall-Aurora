(function(D){
  'use strict';
  const h=D.h,clone=v=>structuredClone(v),norm=v=>String(v??'').normalize('NFKC').trim().toLowerCase();
  const stamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):0;
  const defaults=()=>({filter:'unfinished',query:'',scope:'all',view:'list',caseId:'',projectId:'',person:'',sort:'recent'});
  const readableTree=value=>!value||typeof value!=='object'||D.inHomeWorkspace(value)&&Object.values(value).every(readableTree);
  D.tReadableTree=readableTree;
  D.tRequirementsReadable=record=>!!record&&D.inHomeWorkspace(record)&&readableTree(record.brief)&&readableTree(record.projectAgreementRef)&&readableTree(record.contextRefs||[])&&(record.contextRefs||[]).every(ref=>{const a=D.findAsset(ref.assetId);return !a||D.inHomeWorkspace(a)&&[...(a.revisions||[]),...(a.cloudReleases||[])].filter(v=>Number(v.version)===Number(ref.version)).every(readableTree);});
  D.tNow=D.cNow;D.tUid=D.cUid;D.tActor=D.cActor;D.tTime=D.cTime;
  D.tTask=id=>{const t=D.findTask(id);return t&&D.homeTaskInSpace(t)?t:null;};
  D.tEnded=t=>['done','terminated'].includes(t?.status);
  D.tHanded=t=>!!(t?.dispatches||[]).length;
  D.tHasExternalClues=t=>!!(D.tHanded(t)||t?.executor||t?.cloudStatus||t?.externalId||t?.lastPulled||(t?.cloudEvents||[]).length||(t?.deliveries||[]).length||['queued','running','review','changes','cloud-delivered'].includes(t?.status));
  D.tStatus=t=>({draft:'待完善',ready:'待外发',queued:'待承接',running:'外部执行中',review:'待验收',changes:'需补充',done:'已完成',terminated:'已终止'})[typeof t==='string'?t:t?.status]||'待核对';
  D.tPriority=t=>['high','normal','low'].includes(t?.priority)?t.priority:'normal';
  D.tPriorityLabel=t=>({high:'高',normal:'普通',low:'低'})[D.tPriority(t)];
  D.tPending=t=>(t?.cloudEvents||[]).filter(e=>D.inHomeWorkspace(e)&&!e.pulled);
  D.tPendingDeliveries=t=>{const seen=new Set();return(t?.deliveries||[]).filter(e=>D.inHomeWorkspace(e)&&e.received&&!e.review&&!seen.has(e.id+':'+e.version)&&seen.add(e.id+':'+e.version));};
  D.tIsMine=t=>!!t&&[D.state.profile.id,D.state.profile.name].includes(t.owner);
  D.tNeeds=t=>D.inboxVisibleItems({scope:'mine',view:'active',type:'all',sort:'urgency'}).filter(i=>i.taskId===t.id&&D.tTask(i.taskId));
  D.tNeedTaskIds=()=>new Set(D.inboxVisibleItems({scope:'mine',view:'active',type:'all',sort:'urgency'}).filter(i=>i.taskId&&D.tTask(i.taskId)).map(i=>i.taskId));
  D.tSource=t=>{
    const cs=D.cReadState(t?.caseId),ps=t?.projectId?D.pReadState(t.projectId):null,c=cs.status==='ready'?cs.item:null;
    const p=ps?.status==='ready'&&ps.item.caseId===t.caseId?ps.item:null,anomaly=!!ps&&ps.status==='ready'&&ps.item.caseId!==t.caseId,warnings=[];
    if(!c)warnings.push('来源 Case 暂不可读，原归属保留。');else if(c.status==='closed')warnings.push('来源 Case 已结束：既有交付仍可接收、保全和验收；新增或扩大工作请先重新推进 Case。');
    if(ps&&!p)warnings.push(anomaly?'任务与项目的主 Case 不一致，归属待核对。':'原项目暂不可读，保留项目关系，未改记为 Case 直属。');
    else if(p?.status==='closed')warnings.push('所属项目已结束：遗留事实继续处理，新工作请先恢复项目。');
    if(p&&D.pSectionState(p,'tasks')==='failed')warnings.push('项目任务分区读取失败，依赖项目状态的新操作请重试。');
    return {caseState:cs,projectState:ps,case:c,project:p,anomaly,warnings};
  };
  D.tCanNewWork=t=>{if(!D.tTask(t?.id))return false;const s=D.tSource(t);return !!s.case&&D.cWritable(s.case,'new-work')&&(!t.projectId||!!s.project&&D.pWritable(s.project,'new-work')&&D.pSectionState(s.project,'tasks')==='ready');};
  D.tCanTerminate=t=>!!D.tTask(t?.id)&&!D.tHasExternalClues(t)&&['draft','ready'].includes(t.status);
  D.tCanRestore=t=>!!D.tTask(t?.id)&&!D.tHasExternalClues(t)&&t.status==='terminated'&&D.tCanNewWork(t);
  D.tCanSupplement=t=>{
    const d=t?.dispatches?.at(-1),s=t&&D.tSource(t),readable=!!s?.case&&(!t.projectId||!!s.project&&D.pSectionState(s.project,'tasks')==='ready');return readable&&!!D.tTask(t?.id)&&t.status==='changes'&&!!d&&readableTree(d)&&D.tRequirementsReadable(t)&&Number(d.briefVersion)===Number(t.briefVersion)&&JSON.stringify(d.brief)===JSON.stringify(t.brief)&&JSON.stringify(d.contextRefs||[])===JSON.stringify(t.contextRefs||[])&&JSON.stringify(d.projectAgreementRef||null)===JSON.stringify(t.projectAgreementRef||null);
  };
  D.tCanDispatch=t=>!!t&&D.tRequirementsReadable(t)&&['draft','ready','changes'].includes(t.status)&&(D.tCanNewWork(t)||D.tCanSupplement(t));
  D.tCanEditBrief=t=>!!t&&D.tRequirementsReadable(t)&&!D.tEnded(t)&&D.tCanNewWork(t);
  D.tExternal=t=>{
    const events=(t?.cloudEvents||[]).filter(e=>D.inHomeWorkspace(e)&&e.pulled),latest=events.at(-1),dispatch=t?.dispatches?.at(-1);
    if(latest)return {label:latest.type==='delivery'?'上次接收：外部已提交交付':'上次接收：外部已承接',at:latest.receivedAt||t.lastPulledAt||null,note:'仅代表已接收记录，未自动刷新外部状态。',source:'已接收事实'};
    const received=(t?.deliveries||[]).filter(d=>D.inHomeWorkspace(d)&&d.received).at(-1);
    if(received)return {label:'本地已接收：外部提交交付 v'+received.version,at:received.receivedAt||received.pulledAt||null,note:'已接收、保全及验收分别判断；原接收时间缺失时保持未知。',source:'已接收交付'};
    if(dispatch&&D.inHomeWorkspace(dispatch))return {label:'已记录交接，外部进展尚未接收',at:dispatch.at||null,note:'本地交接记录不表示外部已经承接。',source:'本地交接'};
    return {label:D.tHasExternalClues(t)?'外部协作线索待核对':'尚未外发',at:null,note:D.tHasExternalClues(t)?'原准确交接记录缺失，未补造承接或执行事实。':'出现在任务市场视图不表示已对外发布。',source:'本地记录'};
  };
  D.tCanOrganize=t=>!!D.tTask(t?.id)&&D.state.projects.some(p=>p.caseId===t.caseId&&D.pCanMoveTask(t,D.pProject(p.id),t.caseId));
  D.tEnsure=()=>{
    D.pEnsure();D.state.personal.taskDirectory??={all:defaults(),market:defaults()};
    for(const tab of ['all','market']){D.state.personal.taskDirectory[tab]??=defaults();for(const [k,v]of Object.entries(defaults()))D.state.personal.taskDirectory[tab][k]??=v;}
    D.state.taskSimulation??={localError:false,remoteError:false};
    D.state.tasks.filter(D.homeTaskInSpace).forEach(t=>{
      t.events??=[];
      const usedIds=new Set((t.history||[]).map(e=>e.id).filter(Boolean));t.legacyHistorySequence??=0;
      for(const e of t.history||[])if(D.inHomeWorkspace(e)&&!e.id){let id;do{id='legacy-task-'+t.id+'-'+t.legacyHistorySequence++;}while(usedIds.has(id));e.id=id;usedIds.add(id);}
      const sources=[...(D.state.homeActivities||[]),...D.state.cases.filter(D.inHomeWorkspace).flatMap(c=>c.events||[]),...D.state.projects.filter(D.inHomeWorkspace).flatMap(p=>p.events||[])];
      sources.filter(e=>D.inHomeWorkspace(e)&&(e.taskId===t.id||e.route==='task/'+t.id)).forEach(e=>{if(!t.events.some(v=>v.id===e.id))t.events.push({...clone(e),taskId:t.id,caseId:e.caseId??null,projectIdAtEvent:Object.hasOwn(e,'projectIdAtEvent')?e.projectIdAtEvent:null,projectAttributionKnown:Object.hasOwn(e,'projectIdAtEvent')});});
    });
  };
  D.tPrefs=()=>{D.tEnsure();return D.state.personal.taskDirectory[D.ui.taskCenterTab==='market'?'market':'all'];};
  D.tChangedAt=t=>Math.max(stamp(t?.updatedAt),stamp(t?.createdAt),...(t?.events||[]).filter(D.inHomeWorkspace).map(e=>stamp(e.at)),0);
  D.tSummary=t=>typeof t.summary==='string'&&t.summary?t.summary:readableTree(t.brief)&&typeof t.brief?.background==='string'?t.brief.background:'';
  D.tDirectory=()=>{
    const prefs=D.tPrefs(),market=D.ui.taskCenterTab==='market',all=D.state.tasks.filter(D.homeTaskInSpace),base=market?all.filter(t=>t.status==='ready'||D.tHasExternalClues(t)):all;
    const needs=D.tNeedTaskIds(),q=norm(prefs.query),person=norm(prefs.person),status=t=>prefs.filter==='all'||prefs.filter==='unfinished'&&!D.tEnded(t)||prefs.filter==='collaborating'&&['queued','running'].includes(t.status)||prefs.filter==='unknown'&&D.tStatus(t)==='待核对'||t.status===prefs.filter;
    const rows=base.filter(t=>{const s=D.tSource(t);return status(t)&&(prefs.scope==='all'||prefs.scope==='mine'&&D.tIsMine(t)||prefs.scope==='needs'&&needs.has(t.id))&&(!prefs.caseId||t.caseId===prefs.caseId)&&(!prefs.projectId||(prefs.projectId==='direct'?!t.projectId:t.projectId===prefs.projectId))&&(!person||norm([t.owner,t.executor].join(' ')).includes(person))&&(!q||norm([t.title,t.code,D.tSummary(t),t.owner,t.executor,s.case?.title,s.project?.title].join(' ')).includes(q));});
    const due=t=>/^\d{4}-\d{2}-\d{2}$/.test(t.due||'')?t.due:'9999-12-31',rank={high:0,normal:1,low:2};
    rows.sort((a,b)=>prefs.sort==='title'?String(a.title).localeCompare(String(b.title),'zh-CN'):prefs.sort==='due'?due(a).localeCompare(due(b))||D.tChangedAt(b)-D.tChangedAt(a):prefs.sort==='priority'?rank[D.tPriority(a)]-rank[D.tPriority(b)]||D.tChangedAt(b)-D.tChangedAt(a):D.tChangedAt(b)-D.tChangedAt(a)||String(a.id).localeCompare(String(b.id)));
    return {prefs,market,marketCount:all.filter(t=>t.status==='ready'||D.tHasExternalClues(t)).length,all,base,rows,counts:{all:all.length,ready:all.filter(t=>t.status==='ready').length,collaborating:all.filter(t=>['queued','running'].includes(t.status)).length,review:all.filter(t=>t.status==='review').length},needsCount:rows.filter(t=>needs.has(t.id)).length,reminderCount:rows.reduce((n,t)=>n+D.tNeeds(t).length,0),localError:!!(D.state.taskSimulation.localError||D.state.homeSimulation.localError),remoteError:!!(D.state.taskSimulation.remoteError||D.ui.inboxRefreshError),offline:!!D.state.settings.offline,isNew:all.length===0,hasFilters:!!(prefs.query||prefs.scope!=='all'||prefs.filter!=='unfinished'||prefs.caseId||prefs.projectId||prefs.person)};
  };
  const projectEvent=e=>{const p=e.projectIdAtEvent&&D.pProject(e.projectIdAtEvent);if(p&&p.caseId===e.caseId){e.projectId=p.id;p.events??=[];if(!p.events.some(v=>v.id===e.id))p.events.push(clone(e));if(stamp(e.at))p.updatedAt=e.at;}else e.projectId=null;};
  D.tAdoptWorkEvent=e=>{
    if(!D.inHomeWorkspace(e))return;const id=e.taskId||(e.route?.startsWith('task/')?e.route.slice(5):null),t=id&&D.tTask(id);if(!t)return;
    e.taskId=t.id;if(!Object.hasOwn(e,'caseId'))e.caseId=t.caseId;
    if(!Object.hasOwn(e,'projectIdAtEvent'))e.projectIdAtEvent=t.projectId||null;
    if(e.view?.taskTab==='dispatch'&&e.detail?.kind==='brief'&&/外发/.test(e.text||'')){const d=t.dispatches?.at(-1);if(d&&D.inHomeWorkspace(d))e.detail={kind:'t-dispatch',id:t.id,dispatchId:d.id,version:d.briefVersion};}
    e.confirmedAt??=e.source==='remote'?null:e.at||null;
    t.events??=[];if(!t.events.some(v=>v.id===e.id))t.events.push(clone(e));if(stamp(e.at))t.updatedAt=e.at;
  };
  D.tEvent=(t,options={})=>{
    if(!D.tTask(t?.id))return null;
    const at=D.tNow(),id=options.id||D.tUid('te'),event={...clone(options),id,taskId:t.id,caseId:t.caseId,projectIdAtEvent:t.projectId||null,workspaceId:D.state.workspace.id,kind:options.kind||'task',text:options.text||'更新任务',title:t.title,at,actor:Object.hasOwn(options,'actor')?options.actor:D.tActor(),source:options.source||'local',route:'task/'+t.id,view:{taskTab:D.ui.taskTab||'brief'},occurredAt:options.occurredAt||null,receivedAt:options.receivedAt||null,confirmedAt:Object.hasOwn(options,'confirmedAt')?options.confirmedAt:at};
    event.detail=options.detail||{kind:'t-event',id:t.id,eventId:id};
    projectEvent(event);D.tAdoptWorkEvent(event);D.cAdoptWorkEvent(event);
    D.state.homeActivities??=[];if(!D.state.homeActivities.some(v=>v.id===id))D.state.homeActivities.unshift(clone(event));D.state.homeActivities=D.state.homeActivities.slice(0,100);D.state.lastBusinessAt=at;return event;
  };
  // Existing B/E business handlers log through the same durable Task source.
  // They do not create a second unidentified "legacy" row for a new action.
  D.tLog=(t,text)=>{
    let kind='task-process',detail,occurredAt=null,receivedAt=null,id;
    if(/^任务说明书/.test(text)){kind='brief';detail={kind:'brief',id:t.id,version:t.briefVersion};}
    else if(/说明书 v\d+ 已外发/.test(text)){const d=t.dispatches?.at(-1);kind='dispatch';if(d)detail={kind:'t-dispatch',id:t.id,dispatchId:d.id,version:d.briefVersion};}
    else if(/^交付 v\d+/.test(text)){const version=Number(text.match(/^交付 v(\d+)/)?.[1]),d=(t.deliveries||[]).filter(d=>D.inHomeWorkspace(d)&&Number(d.version)===version).at(-1);if(d){detail={kind:'delivery',id:t.id,deliveryId:d.id,version:d.version};kind=/已接收并保全/.test(text)?'external-received':'review';if(kind==='external-received'){const e=(t.cloudEvents||[]).find(e=>!e.pulled&&e.type==='delivery'&&e.delivery?.id===d.id&&Number(e.delivery.version)===version);receivedAt=D.tNow();d.receivedAt=receivedAt;if(e){e.receivedAt=receivedAt;occurredAt=e.occurredAt||null;id='receipt-'+e.id;}}}}
    else if(/^已拉取/.test(text)){const e=(t.cloudEvents||[]).find(e=>!e.pulled&&e.type==='claim');kind='external-received';receivedAt=D.tNow();if(e){e.receivedAt=receivedAt;occurredAt=e.occurredAt||null;id='receipt-'+e.id;}}
    return D.tEvent(t,{kind,text,detail,id,occurredAt,receivedAt});
  };
  D.tHistory=t=>{
    D.tEnsure();const typed=(t.events||[]).filter(D.inHomeWorkspace),ids=new Set(typed.map(e=>e.id));
    const legacy=(t.history||[]).filter(D.inHomeWorkspace).filter(e=>!e.id||!ids.has(e.id)).map((e,i)=>({...clone(e),id:e.id||'legacy-task-'+t.id+'-'+i,taskId:t.id,at:stamp(e.at)?e.at:stamp(e.date)?e.date:null,legacyTime:e.legacyTime||e.date||null,actor:e.actor||null,caseId:e.caseId??null,projectIdAtEvent:Object.hasOwn(e,'projectIdAtEvent')?e.projectIdAtEvent:null,source:e.source||'legacy'}));
    const seen=new Set();return [...typed,...legacy].filter(e=>!seen.has(e.id)&&seen.add(e.id)).map(e=>readableTree(e)?e:{id:e.id,taskId:t.id,at:e.at||null,text:'原过程准确内容暂不可读',source:'unavailable',blocked:true}).sort((a,b)=>stamp(b.at)-stamp(a.at)||String(a.id).localeCompare(String(b.id)));
  };
  D.tOpenEvent=(t,e)=>{
    if(!D.tTask(t?.id)||!e||e.blocked||!readableTree(e))return D.showDetail('原任务过程暂不可读','<p>原准确事件或嵌套来源不在当前可读空间，没有展开缓存或其他版本。</p>');
    if(e.detail&&e.detail.kind!=='t-event'&&['brief','delivery','remote-delivery'].includes(e.detail.kind))return D.homeOpenExactDetail(e.detail);
    if(e.detail?.kind==='t-dispatch')return D.tOpenDispatch(t,e.detail.dispatchId);
    const labels={title:'任务名称',owner:'负责人',due:'截止日期',priority:'优先级',type:'用途',status:'管理状态'};
    D.showDetail('任务过程 · 原记录',`<p class="doc-copy">${h(e.text)}</p><p class="small muted">管理记录：${h(D.tTime(e.confirmedAt||e.at))} · ${h(e.actor||'原操作者未知')}</p><dl class="data-kv"><dt>外部发生</dt><dd>${h(D.tTime(e.occurredAt))}</dd><dt>本地接收</dt><dd>${h(D.tTime(e.receivedAt))}</dd><dt>发生时Case</dt><dd>${h(e.caseId||'原归属未记录')}</dd><dt>发生时项目</dt><dd>${h(Object.hasOwn(e,'projectIdAtEvent')&&e.projectIdAtEvent===null&&e.source!=='legacy'&&e.projectAttributionKnown!==false?'Case 直属':e.projectIdAtEvent||'原归属未记录')}</dd></dl>${e.before||e.after?`<div class="table-wrap"><table class="data-table"><thead><tr><th>字段</th><th>变更前</th><th>变更后</th></tr></thead><tbody>${[...new Set([...Object.keys(e.before||{}),...Object.keys(e.after||{})])].map(k=>`<tr><td>${h(labels[k]||k)}</td><td>${h(e.before?.[k]??'未记录')}</td><td>${h(e.after?.[k]??'未记录')}</td></tr>`).join('')}</tbody></table></div>`:''}${e.reason?`<p>${h(e.reason)}</p>`:''}<p class="form-hint">保留本次记录的准确上下文；未知历史未用当前值补齐。</p>`);
  };
  D.tOpenDispatch=(t,id)=>{
    const d=D.tTask(t?.id)&&(t.dispatches||[]).find(v=>v.id===id&&readableTree(v));
    if(!d||!D.tRequirementsReadable(d))return D.showDetail('原交接记录暂不可读','<p>没有使用其他交接轮次或当前说明书代替。</p>');
    D.showDetail('外发交接 · 原准确快照',`<p class="small muted">交接 ${h(d.id)} · 说明书 v${h(d.briefVersion)} · ${h(D.tTime(d.at))}</p><dl class="data-kv"><dt>外部执行者</dt><dd>${h(d.executor||'原执行者未知')}</dd><dt>渠道</dt><dd>${h(d.channel||'原渠道未知')}</dd></dl>${Object.entries(d.brief||{}).map(([k,v])=>`<section class="tx-detail-section"><h3>${h(({background:'背景与目的',deliverables:'交付物',constraints:'范围与约束',acceptance:'验收标准'})[k]||k)}</h3><p>${h(v)}</p></section>`).join('')}${d.projectAgreementSnapshot&&D.pSnapshotReadable(d.projectAgreementSnapshot,t)?`<section class="tx-detail-section"><h3>当时项目约定 · v${h(d.projectAgreementSnapshot.version)}</h3><p>${h(d.projectAgreementSnapshot.text)}</p></section>`:d.projectAgreementRef?'<p class="callout callout-amber">原项目约定快照暂不可读，未使用当前约定替代。</p>':''}<p class="form-hint">按这一次交接读取，后续属性或说明书修改不追改本快照。</p>`);
  };
  D.actions['t-organize']=el=>{const t=D.tTask(el.dataset.id);if(!t||!D.tCanOrganize(t))return D.error('只有同Case且从未交接的可读任务可整理项目归属。');const p=D.pProject(t.projectId)||D.state.projects.find(p=>D.pCanMoveTask(t,D.pProject(p.id),t.caseId));return D.actions['p-organize-tasks']({dataset:{id:p.id,task:t.id}});};
  D.actions['t-needs']=el=>{const t=D.tTask(el.dataset.id);if(!t)return D.error('原任务暂不可读。');D.ui.inboxScope='mine';D.ui.inboxView='active';D.ui.inboxType='all';D.ui.inboxSort='urgency';D.actions.notifications({dataset:{task:t.id}});};
  D.actions['t-retry']=()=>{D.state.taskSimulation.localError=false;D.state.taskSimulation.remoteError=false;D.state.homeSimulation.localError=false;D.ui.inboxRefreshError=null;D.commit('已重新读取任务示例记录；没有自动外发或接收正文。');};
  D.actions['t-demo-scenarios']=()=>D.openModal({title:'任务边界场景 · 演示',form:'t-demo-scenarios',submitLabel:'应用场景',body:'<div class="field"><label for="t-scenario">场景</label><select id="t-scenario" name="scenario"><option value="local">任务目录局部读取失败</option><option value="remote">外部进展读取失败，保留上次记录</option><option value="normal">恢复读取</option></select></div>'});
  D.forms['t-demo-scenarios']=data=>{D.state.taskSimulation={localError:data.get('scenario')==='local',remoteError:data.get('scenario')==='remote'};D.closeModal();D.save();D.go('tasks');D.render();};
  D.tInstallGuards=()=>{
    const deny=()=>D.error('所属Case或项目已结束、暂不可读或归属待核对。首次外发、扩大要求或新一轮工作请先恢复并核对来源；既有交付仍可接收和验收。');
    for(const table of [D.actions,D.forms])for(const key of ['dispatch-task','task-edit-brief','task-brief','assistant-apply'])if(table[key]){const original=table[key];table[key]=function(arg,...rest){const id=arg?.get?.('taskId')||arg?.dataset?.id||D.ui.assistantProposal?.taskId,t=D.tTask(id),supplement=key==='dispatch-task'&&D.tCanSupplement(t)&&!D.tCanNewWork(t);if(!t||D.tEnded(t)||!(key==='dispatch-task'?D.tCanDispatch(t):D.tCanEditBrief(t)))return deny();if(supplement&&arg?.get){const d=t.dispatches.at(-1);if(String(arg.get('executor')||'').trim()!==d.executor||String(arg.get('channel')||'').trim()!==d.channel)return D.error('父事项已结束，原要求内补交沿用原执行者与渠道；改派或新工作请先恢复来源。');}const result=original.call(this,arg,...rest);if(supplement&&!arg?.get){const f=document.querySelector('form[data-form=dispatch-task]'),d=t.dispatches.at(-1);if(f){for(const k of ['executor','channel']){const input=f.elements.namedItem(k);if(input){input.value=d[k]||'';if(input.tagName==='INPUT')input.readOnly=true;else{input.disabled=true;const hidden=document.createElement('input');hidden.type='hidden';hidden.name=k;hidden.value=d[k]||'';f.append(hidden);}}}const note=document.createElement('p');note.className='callout callout-amber';note.textContent='父事项已结束：本次仅请求原要求内补交，保持原执行者、渠道及准确说明书。扩大要求或重启新工作请先恢复来源。';f.prepend(note);}}return result;};}
    // Preparation is local and explicit; no claim of a validated, published brief.
    const prepare=D.forms['task-brief'];D.forms['task-brief']=function(data,...rest){const t=D.tTask(data.get('taskId')),v=t?.briefVersion,result=prepare.call(this,data,...rest);if(t&&t.briefVersion!==v&&['draft','ready'].includes(t.status))t.status=['background','deliverables','constraints','acceptance'].every(k=>String(t.brief?.[k]||'').trim())?'ready':'draft';return result;};
    const send=D.forms['dispatch-task'];D.forms['dispatch-task']=function(data,...rest){const t=D.tTask(data.get('taskId')),n=t?.dispatches?.length||0,result=send.call(this,data,...rest);if(t&&(t.dispatches?.length||0)>n){t.dispatches.at(-1).at=D.tNow();D.save();}return result;};
    // Closed parents allow receipts/review of work already handed over. Ended Task
    // late-event rules are deferred to E; preservation must not silently reopen it.
    const pull=D.actions['task-pull'];D.actions['task-pull']=function(el,...rest){if(D.state.taskSimulation.remoteError)return D.error('外部进展本次读取失败，上次记录保留；请稍后重试。');const t=D.tTask(el.dataset.id),handoff=t?.dispatches?.at(-1);if(handoff&&!readableTree(handoff))return D.error('本次交接准确来源暂不可读，未使用其他交接或导入外部事实。');if(t&&D.tPending(t).some(e=>!readableTree(e)))return D.error('部分外部进展的准确交付或嵌套来源不在当前可读空间，本次未接收、保全或改变任务状态。');const was=t?.status,ids=new Set((t?.cloudEvents||[]).filter(e=>e.pulled).map(e=>e.id)),result=pull.call(this,el,...rest);if(t&&!D.state.settings.offline){const at=D.tNow();t.lastPulledAt=at;(t.cloudEvents||[]).filter(e=>e.pulled&&!ids.has(e.id)).forEach(e=>{e.receivedAt??=at;});if(['done','terminated'].includes(was))t.status=was;D.save();D.render();}return result;};
    for(const table of [D.actions,D.forms])for(const key of ['task-cloud-claim','task-cloud-deliver','task-cloud-delivery'])if(table[key]){const original=table[key];table[key]=function(arg,...rest){const t=D.tTask(arg?.get?.('taskId')||arg?.dataset?.id);if(!t||!D.tHanded(t)||D.tEnded(t)||!readableTree(t.dispatches.at(-1)))return D.error('当前任务没有可用的在途交接，未模拟新的外部执行。');return original.call(this,arg,...rest);};}
    // Keep T pending-delivery counts truthful without redefining E version policy.
    for(const table of [D.actions,D.forms])if(table['task-review']){const original=table['task-review'];table['task-review']=function(arg,...rest){const id=arg?.get?.('taskId')||arg?.dataset?.id,t=D.tTask(id),did=arg?.get?.('deliveryId')||arg?.dataset?.delivery,ver=arg?.get?.('deliveryVersion')||arg?.dataset?.version,d=t?.deliveries?.find(d=>D.inHomeWorkspace(d)&&d.id===did&&(!ver||Number(d.version)===Number(ver)));if(!d?.received||!d.preserved||!readableTree(d)||d.review||D.tEnded(t))return D.error('本份交付尚未接收保全、已有结论或任务已结束，请核对准确原记录。');return original.call(this,arg,...rest);};}
    const organize=D.forms['p-organize-tasks'];D.forms['p-organize-tasks']=function(data,...rest){const t=D.tTask(data.get('taskId')),before=t?.projectId||null,result=organize.call(this,data,...rest);if(t&&before!==(t.projectId||null)){const e=t.history?.find(e=>e.kind==='task-organized');if(e){t.events??=[];if(!t.events.some(v=>v.id===e.id))t.events.push({...clone(e),taskId:t.id,projectIdAtEvent:before});D.save();}}return result;};
    for(const key of ['task-brief-version','task-delivery-detail']){const original=D.actions[key];D.actions[key]=function(el,...rest){const t=D.tTask(el.dataset.id),record=key==='task-brief-version'?(t?.briefHistory||[]).find(v=>Number(v.version)===Number(el.dataset.version)):(t?.deliveries||[]).find(v=>v.id===el.dataset.delivery&&(!el.dataset.version||Number(v.version)===Number(el.dataset.version)));if(!record||!readableTree(record)||key==='task-brief-version'&&!D.tRequirementsReadable(record))return D.showDetail('准确内容暂不可读','<p>原准确版本或嵌套来源不在当前可读空间，没有展开缓存或最新版。</p>');return original.call(this,el,...rest);};}
    const assistant=D.openAssistant;D.openAssistant=function(prompt,taskId,options={}){const id=taskId||(!['help','home-management','case-management','project-management'].includes(options.mode)&&D.ui.route.startsWith('task/')?D.ui.route.slice(5):null),t=id&&D.tTask(id);if(id&&(!t||!D.tRequirementsReadable(t)))return D.showDetail('当前任务要求暂不可读','<p>准确说明书或引用来源不可读，未向助手提供其他空间或替代版本内容。</p>');return assistant.call(this,prompt,taskId,options);};
    // Preserve exact Task events when opened through Case/Project/Home projections.
    const exact=D.homeOpenExactDetail;D.homeOpenExactDetail=(detail,...rest)=>{if(detail?.kind==='brief'){const t=D.tTask(detail.id),v=t&&(Number(t.briefVersion)===Number(detail.version)?t:(t.briefHistory||[]).find(v=>Number(v.version)===Number(detail.version)));if(!v||!D.tRequirementsReadable(v))return D.showDetail('准确说明书暂不可读','<p>原准确版本或嵌套来源不在当前可读空间，未使用当前正文替代。</p>');}if(detail?.kind==='t-dispatch')return D.tOpenDispatch(D.tTask(detail.id),detail.dispatchId);if(detail?.kind==='t-event'){const t=D.tTask(detail.id),e=t&&D.tHistory(t).find(v=>v.id===detail.eventId);return e?D.tOpenEvent(t,e):D.showDetail('原任务过程暂不可读','<p>准确事件未找到，未使用当前资料代替。</p>');}return exact(detail,...rest);};
    const cDetail=D.cOpenWorkDetail;D.cOpenWorkDetail=(detail,e)=>['t-event','t-dispatch'].includes(detail?.kind)?D.homeOpenExactDetail(detail):cDetail(detail,e);
    ['task-create','task-pull'].forEach(k=>D.cOwnedCommands.add(k));
    D.tEnsure();
  };
  D.tEnsure();
})(window.Demo);
