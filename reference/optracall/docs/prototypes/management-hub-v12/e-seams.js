(function(D){
  'use strict';
  const h=D.h,clone=v=>v==null?v:structuredClone(v);
  const taskBy=id=>D.eTask(id);
  function currentReview(t){const active=D.eActive(t),last=active?(t.reviews||[]).filter(r=>r.handoffId===active.id).at(-1):null;return last&&D.eSafeTree(last)?last:null;}
  function eInboxItem(t,id,type,title,detail,at,source){
    const meta=D.state.personal.inboxMeta[id]||{},c=D.cReadState(t.caseId),profile=D.state.profile;
    return {id,type,title,detail,createdAt:at||null,taskId:t.id,caseId:t.caseId,caseTitle:c.status==='ready'?c.item.title:null,caseCode:c.status==='ready'?c.item.code:null,workspaceId:D.state.workspace.id,owner:t.owner,requiresMe:[profile.id,profile.name].includes(t.owner),sourceTitle:t.title,route:'task/'+t.id,origin:'local',source,priority:1,urgency:'待核对协作',read:!!meta.readAt,readAt:meta.readAt||null,hidden:!!meta.hiddenAt,snoozed:!!meta.snoozedUntil&&Date.parse(meta.snoozedUntil)>Date.now(),snoozedUntil:meta.snoozedUntil||null};
  }
  D.eInstall=function(){
    if(D._eInstalled)return;D._eInstalled=true;D.eEnsure();
    D.eInstallOutgoing?.();D.eInstallDelivery?.();D.eInstallViews?.();
    for(const key of ['dispatch-task','task-cloud-claim','task-cloud-deliver','task-cloud-delivery','task-pull','task-review'])D.cOwnedCommands.add(key);
    const actionAliases={'dispatch-task':'e-dispatch','task-cloud-claim':'e-sim-claim','task-cloud-deliver':'e-sim-submit','task-pull':'e-receive','task-delivery-detail':'e-delivery-open','task-review':'e-review'};
    for(const [old,next]of Object.entries(actionAliases))D.actions[old]=el=>{
      const t=taskBy(el.dataset.id||el.dataset.task);if(!t)return D.error('原任务暂不可读。');
      const data={...el.dataset,id:t.id};
      if(!data.handoff&&D.eActive(t))data.handoff=D.eActive(t).id;
      if(old==='dispatch-task'&&t.status==='changes'&&D.eGuard(t,'supplement',D.eActive(t)).ok){const review=currentReview(t);if(review){data.delivery=review.deliveryId;data.version=String(review.deliveryVersion);return D.actions['e-supplement']?.({dataset:data});}}
      const target=D.actions[next];if(!target)return D.error('此协作入口尚未准备好，原内容保留。');return target({dataset:data});
    };
    for(const key of ['dispatch-task','task-cloud-delivery','task-review'])D.forms[key]=()=>D.error('请重新打开当前协作确认，核对准确交接与本次操作；旧表单未改写业务。');
    const oldStatus=D.tStatus;D.tStatus=t=>{
      if(typeof t!=='string'&&t?.status==='queued'){const a=D.eActive(t),l=a&&D.eLife(t,a);if(l?.external==='accepted'&&!(l.legacy&&l.source==='legacy'))return '已承接待开始';}
      return t==='queued'?'待承接/待开始':oldStatus(t);
    };
    D.tHasExternalClues=t=>!!D.eHasExternal(t);
    D.tHanded=t=>!!t&&(t.dispatches||[]).some(record=>{const life=D.eLife(t,record);return !!life&&(life.legacy||['sent','unknown'].includes(life.send));});
    D.tCanSupplement=t=>!!t&&t.status==='changes'&&!!currentReview(t)&&D.eGuard(t,'supplement',D.eActive(t)).ok;
    D.tCanDispatch=t=>{if(!t||D.bVersionState(t).status!=='ready')return false;return D.eCapabilities(t).canPrepare||D.tCanSupplement(t);};
    D.tPendingDeliveries=t=>(t?.deliveries||[]).filter(d=>D.eSafeTree(d)&&d.received&&d.kind!=='stage'&&!D.eReviewOf(t,d)&&!d.review&&!D.eDeliveryState(t,d).late);
    D.tExternal=t=>{const summary=D.eSummary(t);return {label:summary.known.label,at:summary.known.at,note:'仅表示已保存、已接收或明确人工登记的事实；不代表实时状态。',source:summary.known.source||'本地管理'};};
    const oldCanMove=D.pCanMoveTask;
    if(oldCanMove)D.pCanMoveTask=(t,...args)=>{
      if(!t||D.eHasExternal(t))return oldCanMove(t,...args);
      // Preparation records are local frozen materials, not an external handoff.
      return oldCanMove({...t,dispatches:[]},...args);
    };
    const oldHint=D.bChangeHint;D.bChangeHint=t=>{
      if(!t.e)return oldHint(t);const a=D.eActive(t),life=a&&D.eLife(t,a),currentVersion=Number(t.briefVersion),versions=[...new Set(D.eHandoffs(t).filter(x=>D.eLife(t,x)?.send==='sent').map(x=>Number(x.briefVersion)))];
      if(t.e.activeHandoffId&&!a)return {currentVersion,versions,unknown:true,changed:false,lastVersion:null,text:'当前有效交接准确记录暂不可读，未回退其他轮次。'};
      if(!a){const summary=D.eSummary(t);return {currentVersion,versions,unknown:!summary.latest&&D.eHasExternal(t),changed:false,lastVersion:null,text:summary.known.label+'；本地保存、实际发送与对方采用分别记录。'};}
      const legacy=life?.legacy&&life.source==='legacy',sent=life?.send==='sent',adopted=life?.adoptedBriefVersion??null;
      return {currentVersion,versions,unknown:!!legacy,changed:sent&&Number(a.briefVersion)!==currentVersion,lastVersion:sent?Number(a.briefVersion):null,text:legacy?`原本地交接记录引用 v${a.briefVersion}，对方采用和执行事实待核对。`:`当前保存 v${currentVersion}；本次交接 v${a.briefVersion}；${adopted?'对方已确认采用 v'+adopted:'对方采用尚未确认'}。本地保存不自动改变有效要求。`};
    };
    const oldUsed=D.bUsedBy;D.bUsedBy=(t,v)=>oldUsed(t,v).map(row=>{
      if(row.kind!=='dispatch')return row;const record=D.eHandoff(t,row.id),life=record&&D.eLife(t,record);return {...row,label:(life?.send==='prepared'?'本地准备':life?.send==='pending'?'待发送':life?.send==='unknown'?'发送待核对':'交接')+' '+(record?.revision||row.id)};
    });
    D.tOpenDispatch=(t,id)=>D.actions['e-handoff-open']?.({dataset:{id:t?.id,handoff:id}});
    D.bReviewBasis=(t,d)=>{
      const basis=D.eDeliveryBasis(t,d);if(!basis.ok)return '<div class="callout callout-amber">'+h(basis.reason||'准确验收依据待核对，未使用当前版代替。')+'</div>';
      const record=basis.record||basis.handoff||basis.snapshot;
      return '<section class="callout callout-purple"><strong>'+h(basis.kind==='local-assessment'?'本次明确的本地核对依据，不代表对方曾采用':'原准确交接依据')+'</strong><details><summary>查看准确说明书 v'+h(record?.briefVersion??record?.version??'未知')+'</summary>'+D.bMarkdown(record?.body||'',{prefix:'e-review-basis'})+'</details></section>';
    };
    const items=D.inboxItems;D.inboxItems=()=>{
      const result=items().filter(item=>item.type!=='review');
      for(const t of D.state.tasks.filter(D.homeTaskInSpace)){
        D.eEnsure(t);
        for(const d of t.deliveries.filter(d=>D.eSafeTree(d)&&d.received)){
          if(D.eReviewOf(t,d)||d.review||d.kind==='stage')continue;
          const state=D.eDeliveryState(t,d),receipt=D.eReceiptOf(t,d),id='e-review:'+t.id+':'+D.eReceiptKey(d);
          result.push(eInboxItem(t,id,state.canReview&&!state.late?'review':'blocked',state.late?'原轮交付已接收，待核对用途':!state.basisReady?'交付准确依据待核对':!state.fullyPreserved?'交付材料尚未完整保全':'一份交付等待验收',d.title,receipt.receivedAt||null,{kind:'e-delivery',deliveryId:d.id,deliveryVersion:d.version,handoffId:d.handoffId||null}));
        }
        for(const intent of t.e.intents.filter(i=>D.eSafeTree(i)&&['pending','unknown','failed'].includes(i.status)))result.push(eInboxItem(t,'e-intent:'+t.id+':'+intent.id,'sync',intent.status==='unknown'?'协作操作结果未知，需核对原请求':'协作请求待送达或续办','只续办原准确内容、对象与范围，不改用后来版本。',intent.at,{kind:'e-intent',intentId:intent.id,handoffId:intent.handoffId}));
        for(const hand of D.eHandoffs(t)){
          const life=D.eLife(t,hand);if(!life)continue;
          for(const message of (life.messages||[]).filter(m=>D.eSafeTree(m)&&m.status==='open'&&m.waitingFor==='local'))result.push(eInboxItem(t,'e-message:'+t.id+':'+(message.id||message.eventId),'clarification','协作者有待本地处理的说明',message.text,message.receivedAt||message.at||null,{kind:'e-message',handoffId:hand.id}));
        }
      }
      return result.map(item=>item.source?.kind==='supplement'?{...item,detail:'核对原要求内缺口，可传达补交请求；改变要求时再明确交接新版。'}:item);
    };
    const inboxSource=D.actions['inbox-source'];D.actions['inbox-source']=el=>{
      const item=D.inboxItems().find(i=>i.id===el.dataset.id);if(!item?.source?.kind?.startsWith('e-'))return inboxSource(el);
      const t=taskBy(item.taskId);if(!t)return D.error('原任务当前暂不可读。');D.ui.inboxOpen=false;
      D.ui.eHandoffTask=t.id;
      D.ui.eHandoffId=item.source.handoffId||(item.source.kind==='e-delivery'?'unbound':'current');
      D.go('task/'+t.id,{view:{taskTab:item.source.kind==='e-delivery'?'delivery':'dispatch'},after:()=>{if(item.source.kind==='e-delivery')D.actions['e-delivery-open']?.({dataset:{id:t.id,delivery:item.source.deliveryId,version:String(item.source.deliveryVersion)}});}});
    };
    const restore=D.restoreDrafts;D.restoreDrafts=()=>{restore();D.eRestoreOutgoingDrafts?.();D.eRestoreDeliveryDrafts?.();};
    const create=D.forms['task-create'];D.forms['task-create']=(data,...args)=>{
      if(data.get('reviewOf')){let ref;try{ref=JSON.parse(data.get('reviewOf'));}catch(_){return D.error('审阅来源格式不可读，未改用当前成果。');}
        const t=taskBy(ref.taskId),d=t?.deliveries.find(d=>d.id===ref.deliveryId&&Number(d.version)===Number(ref.deliveryVersion));
        if(!D.eSafeTree(ref)||!d||!D.eSafeTree(d)||!D.eReceiptOf(t,d).received)return D.error('准确审阅来源暂不可读，请核对原交付。');
      }return create(data,...args);
    };
    const taskView=D.views.task;D.views.task=id=>{
      let html=taskView(id);const t=taskBy(id);if(!t)return html;
      if(t.reviewOf&&D.eSafeTree(t.reviewOf)){const source=taskBy(t.reviewOf.taskId),d=source?.deliveries.find(d=>d.id===t.reviewOf.deliveryId&&Number(d.version)===Number(t.reviewOf.deliveryVersion));const box='<section class="callout callout-purple e-review-source"><strong>专业审阅来源 · 准确交付 v'+h(t.reviewOf.deliveryVersion)+'</strong>'+(source&&d&&D.eSafeTree(d)?'<button class="btn btn-quiet btn-small" data-action="e-delivery-open" data-id="'+h(source.id)+'" data-delivery="'+h(d.id)+'" data-version="'+h(d.version)+'">查看原交付</button>':'<p>原准确成果暂不可读，关联保留，未换用新版。</p>')+'</section>';html=html.replace('<div class="tx-tab-content">','<div class="tx-tab-content">'+box);}
      return html;
    };
    const reset=D.forms['reset-demo'];D.forms['reset-demo']=(...args)=>{D.ui.eHandoffTask=null;D.ui.eHandoffId='current';D.ui.eReceiveError=null;return reset(...args);};
    // E help is versioned; explicitly requested historical guides retain their old text.
    const updateGuide=(id,patch)=>{const guide=D.helpGuides.find(g=>g.id===id);if(!guide)return;guide.history??=[];guide.history.push(clone(guide));Object.assign(guide,{version:'1.1',updatedAt:'2026-12-04',...patch});};
    updateGuide('guide-task-dispatch',{summary:'市场与手工交接、原冻结请求和有效要求分别管理。',steps:[{title:'核对本次准确要求',text:'Task协作页选择市场或手工路径，核对保存版、对象和所选资料；手工交接不强迫云发布。'},{title:'明确发送与承接',text:'准备、复制或导出不代表已发送。发送确认、对方承接和开始反馈分别记录；结果未知先核对原操作。'},{title:'管理变更和结束',text:'新版确认采用前原有效要求保持。撤回、请求停止和本地管理终止分别留痕，旧轮迟到不覆盖当前轮。'}]});
    updateGuide('guide-task-review',{summary:'准确交付、材料接收、保全、验收与Task完成分别核对。',steps:[{title:'在Task接收正文与材料',text:'Task协作页接收进展与交付；W/H刷新只更新提醒元数据。成功材料保留，缺件按项补收。'},{title:'核对原要求和完整成果',text:'有原交接按准确轮次核对；既有成果可明确冻结本地核对依据，不补造历史外发。摘要和链接不冒充完整材料。'},{title:'记录本份或完成任务',text:'明确通过、补充或不接受；阶段通过不自动完成Task。更正追加保留原结论，补交沿原要求不必重写说明书。'}]});
    const context=D.helpContext;D.helpContext=route=>{const result=context(route);if(route.startsWith('task/')&&['dispatch','delivery'].includes(D.ui.taskTab)){const id=D.ui.taskTab==='delivery'?'guide-task-review':'guide-task-dispatch';return {...result,ids:[id,...(result.ids||[]).filter(x=>x!==id)]};}return result;};
  };
})(window.Demo);
