(function(D){
  'use strict';
  const clone=v=>v==null?v:structuredClone(v), own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
  const tree=v=>v==null||typeof v!=='object'||D.inHomeWorkspace(v)&&Object.values(v).every(tree);
  const inactive=new Set(['declined','expired','withdrawn','stopped','completed','superseded']);
  D.eNow=D.tNow;D.eUid=D.tUid;D.eActor=D.tActor;D.eSafeTree=tree;
  D.eTask=id=>D.tTask(typeof id==='string'?id:id?.id);
  D.eReceiptKey=d=>String(d?.id||'')+':'+String(d?.version??'unknown');
  D.eEnsure=function(task){
    D.state.eSimulation??={send:'ok',sendOutcome:'sent',queryOutcome:'sent',unauthorized:false,permissionDenied:false,accessDenied:false,saveFailure:false,receiveFailure:false,failedArtifactIds:[]};
    for(const t of task?[task]:D.state.tasks.filter(D.homeTaskInSpace)){
      if(!D.homeTaskInSpace(t))continue;
      t.dispatches??=[];t.deliveries??=[];t.reviews??=[];t.cloudEvents??=[];
      if(!t.e){const last=t.dispatches.at(-1);t.e={version:8,revision:0,activeHandoffId:last&&D.inHomeWorkspace(last)&&last.id&&!['done','terminated'].includes(t.status)?last.id:null,handoffs:{},intents:[],operations:{},receipts:{},lastReceivedAt:t.lastPulledAt||null};}
      const e=t.e;if(!D.inHomeWorkspace(e))continue;e.handoffs??={};e.intents??=[];e.operations??={};e.receipts??={};e.revision??=0;
      for(const h of t.dispatches){if(!h?.id||!tree(h)||e.handoffs[h.id])continue;const external=({queued:'invited',running:'running',accepted:'completed',changes:'submitted'})[h.status]||'invited';e.handoffs[h.id]={send:'sent',external,recipient:h.executor||null,acceptedAt:null,startedAt:null,endedAt:null,lastSequence:0,lastReceivedSequence:0,control:null,messages:[],legacy:true,knownAt:h.at||null,source:'legacy'};}
    }
  };
  D.eHandoffs=t=>D.eTask(t?.id)===t?(t.dispatches||[]).filter(h=>tree(h)):[];
  D.eHandoff=(t,id)=>{if(!t||D.eTask(t.id)!==t||!D.inHomeWorkspace(t.e))return null;const key=id===undefined?t.e?.activeHandoffId:id;if(!key)return null;const h=(t.dispatches||[]).find(h=>h.id===key);return h&&tree(h)?h:null;};
  D.eActive=t=>D.eHandoff(t);
  D.eLife=(t,h)=>{if(!t||!h||!tree(h))return null;D.eEnsure(t);return D.inHomeWorkspace(t.e)?t.e.handoffs[h.id]||null:null;};
  D.eEffective=(t,h=D.eActive(t))=>!!h&&!!D.eLife(t,h)&&!inactive.has(D.eLife(t,h).external)&&!['cancelled','failed','prepared'].includes(D.eLife(t,h).send);
  D.eHasExternal=t=>!!t&&((t.dispatches||[]).some(h=>{const life=D.eLife(t,h);return !tree(h)||life?.legacy||['sent','pending','unknown'].includes(life?.send);})||(t.e?.intents||[]).some(i=>tree(i)&&['dispatch','update','resend'].includes(i.kind)&&i.status!=='cancelled')||t.executor||t.cloudStatus||t.externalId||t.lastPulled||(t.cloudEvents||[]).length||(t.deliveries||[]).length||['queued','running','review','changes','cloud-delivered'].includes(t.status));
  D.eSnapshot=function(t,version){
    if(!t||D.eTask(t.id)!==t)return null;const state=D.bVersionState(t,version);if(state.status!=='ready'||!tree(state.record)||typeof state.record.body!=='string')return null;
    const r=state.record,agreement=r.projectAgreementRef&&D.bRefState(r.projectAgreementRef,'agreement'),decision=r.decisionRef&&D.bRefState(r.decisionRef,'decision');
    return {briefVersion:r.version,body:r.body,brief:D.bLegacyFromBody(r.body),caseId:t.caseId,projectId:t.projectId||null,contextRefs:clone(r.contextRefs||[]),projectAgreementRef:clone(r.projectAgreementRef||null),projectAgreementSnapshot:agreement?.status==='ready'?{...clone(r.projectAgreementRef),text:agreement.body,workspaceId:D.state.workspace.id}:null,decisionRef:clone(r.decisionRef||null),decisionSnapshot:decision?.status==='ready'?{...clone(r.decisionRef),text:decision.body,workspaceId:D.state.workspace.id}:null,inputRefs:clone(r.inputRefs||[]),workspaceId:D.state.workspace.id};
  };
  D.eGuard=function(t,scope='local',h){
    if(!t||D.eTask(t.id)!==t||!D.inHomeWorkspace(t.e))return {ok:false,error:'原任务或协作记录不在当前可读空间，保留准确身份。'};
    if(h&&!tree(h))return {ok:false,error:'这一次准确交接来源不可读，未使用其他轮次替代。'};
    if(D.state.eSimulation?.unauthorized&&['new','control','review','correct','supplement'].includes(scope))return {ok:false,error:'当前演示操作者没有此操作权限，未用负责人姓名代替权限。'};
    if(scope==='new'&&(D.tEnded(t)||!D.tCanNewWork(t)))return {ok:false,error:'任务或父事项已结束/暂不可核对；新外发、扩大要求或重启新轮请先恢复相关事项。'};
    if(scope==='supplement'){
      const original=h||D.eActive(t),source=D.tSource(t);
      if(!original||typeof original.body!=='string'||!source.case||(t.projectId&&!source.project)||D.tEnded(t))return {ok:false,error:'原补交依据或来源暂不可核对，未开启新工作。'};
      const life=D.eLife(t,original);if(!life||life.legacy&&life.source==='legacy')return {ok:false,error:'原委托的外部采用事实仍待核对，不能直接当作已知原要求发出补交。'};
      if(t.e.activeHandoffId!==original.id||inactive.has(life.external)||life.send!=='sent')return {ok:false,error:'原要求内补交须沿当前仍有效的准确委托，不能借旧轮重新开启新工作。'};
    }
    if(scope==='review'&&D.tEnded(t))return {ok:false,error:'任务已结束，旧结论继续保留；事实纠错请使用明确的更正入口。'};
    return {ok:true};
  };
  D.eSemanticIssues=body=>{
    const issues=[];if(!/交付|成果|提交|产出|报告|方案|文件|deliverable|result/i.test(body))issues.push('正文中的预期交付尚需负责人确认。');
    if(!/验收|完成条件|通过条件|核对|验证|合格|可复现|acceptance|criteria/i.test(body))issues.push('正文中的验收或完成条件尚需负责人确认。');return issues;
  };
  D.ePreflight=function(t,options={}){
    if(!t||D.eTask(t.id)!==t)return {ok:false,blockers:['原任务不在当前可读空间，未展开要求或准备替代交接。'],warnings:[],record:null};
    D.eEnsure(t);const blockers=[],warnings=[],scope=options.supplement?'supplement':'new',guard=D.eGuard(t,scope,options.handoff),record=D.eSnapshot(t,options.briefVersion);
    if(!guard.ok)blockers.push(guard.error);if(!record||!record.body.trim())blockers.push('需要可读取的已保存说明书正文；未提交稿不作为交接要求。');
    const mode=options.mode||'market-directed',manual=mode==='manual',active=D.eActive(t);
    if(!manual&&D.state.eSimulation?.permissionDenied)blockers.push('本次演示市场渠道权限不足，未向远端发送；本地管理与手工交接可独立进行。');
    if(t?.e?.activeHandoffId&&!active)blockers.push('当前有效交接准确记录暂不可读，未回退旧轮或当作尚未外发。');
    if(t&&!t.dispatches.length&&D.tHasExternalClues(t))blockers.push('已有外部协作线索但缺准确委托，请先核对原安排，不能当作从未外发。');
    if(t?.e?.intents?.some(i=>tree(i)&&['dispatch','update','resend'].includes(i.kind)&&['pending','unknown'].includes(i.status)&&i.id!==(options.intentId||options.excludeIntentId)))blockers.push('已有待送达或结果未知的授权外发，请先核对/续办或撤销原请求，不能另发第二份委托。');
    if(D.eEffective(t,active)&&!options.supplement&&options.replacesHandoffId!==active.id)blockers.push('已有有效委托；请交接新版、原要求补交或处理旧委托后改派。');
    if(!options.preparing&&mode!=='market-open'&&!String(options.executor||'').trim())blockers.push('请明确本次定向接收者；开放领取可暂不指定。');
    if(options.visibility==='public'&&!String(options.publicSummary||'').trim())blockers.push('公开领取需明确对外可见摘要与范围。');
    if(record){
      const rows=D.bReferenceRows(t,{...record,version:record.briefVersion});
      for(const row of rows){const ref=row.ref,label=(row.kind==='asset'?'知识 '+(ref.assetId||ref.id):row.kind==='agreement'?'项目约定 '+ref.projectId:'决定 '+ref.recordId)+' · v'+(ref.version??'未知');
        if(row.state.status!=='ready')blockers.push(label+'的必要准确内容暂不可读，请恢复或明确调整选材。');
        else if(!manual&&row.kind==='asset'&&(!row.state.cloudPublished||D.state.eSimulation.accessDenied))blockers.push(label+'尚无本次接收对象可用的云端准确版访问资格。');
      }
      if(manual&&(rows.length||record.inputRefs.length)&&!options.materialsProvided&&!options.preparing)blockers.push('请明确本次选定资料已如何交给对方；本地路径不表示外部已收到。');
      warnings.push(...D.eSemanticIssues(record.body));if(D.bDirty(t))warnings.push('存在未保存编辑稿，本次只使用当前已保存版。');
      if(warnings.some(x=>/负责人确认/.test(x))&&!options.requirementsConfirmed&&!options.preparing)blockers.push('请完善交付/验收要求，或明确确认这些语义问题已核对。');
    }
    return {ok:!blockers.length,blockers:[...new Set(blockers)],warnings:[...new Set(warnings)],record};
  };
  D.eTransact=function(t,options,mutate){
    D.eEnsure(t);const guard=D.eGuard(t,options.scope||'local',options.handoff);if(!guard.ok){D.submitFailed=true;return guard;}
    const id=options.operationId||D.eUid('e-op'),fingerprint=options.fingerprint??options.kind,previous=t.e.operations[id];
    if(previous){if(!tree(previous)||previous.fingerprint!==fingerprint||previous.kind!==options.kind){D.submitFailed=true;return {ok:false,error:'同一操作身份的内容或来源不同，原业务结果保留，请重新核对。'};}return {ok:true,duplicate:true,...clone(previous.result||{})};}
    if(options.expectedRevision!==undefined&&Number(options.expectedRevision)!==Number(t.e.revision)){D.submitFailed=true;return {ok:false,error:'协作记录已有变化，原填写内容保留；请刷新核对当前轮次。'};}
    const before=clone(D.state);let result;
    try{
      result=mutate(t)||{};
      if(result.ok===false)throw new Error(result.error||'这一步未完成。');
      t.e.revision++;t.e.operations[id]={kind:options.kind,fingerprint,result:clone(result),at:D.eNow()};
      const resultHandoffId=result.handoffId||(result.intentId?t.e.intents.find(i=>i.id===result.intentId)?.handoffId:null),detail=options.detail||(result.deliveryId?{kind:'delivery',id:t.id,deliveryId:result.deliveryId,version:result.deliveryVersion??null}:resultHandoffId?{kind:'t-dispatch',dispatchId:resultHandoffId}:null);
      if(options.text)D.tEvent(t,{kind:'collaboration',text:options.text,detail:clone(detail),source:options.source||'local',occurredAt:options.occurredAt||null,receivedAt:options.receivedAt||null,operationId:id});
      if(D.state.eSimulation?.saveFailure||D.save()===false)throw new Error('本地保存未完成，原业务记录与未提交稿均保留，可重试原操作。');
      return {ok:true,...result};
    }catch(error){D.state=before;D.submitFailed=true;return {ok:false,error:String(error?.message||error)};}
  };
  D.eFinish=function(out,message,options={}){if(!out?.ok)return D.error(out?.error||'这一步没有完成，原内容保留。');if(options.tab)D.ui.taskTab=options.tab;D.closeModal();D.render();D.toast(out.duplicate?'原操作已经完成，未重复产生结果。':message||'已保存管理记录。');return out;};
  D.eSyncTask=function(t){
    D.eEnsure(t);if(D.tEnded(t))return;const h=D.eActive(t),life=h&&D.eLife(t,h);if(!h||!life||life.legacy&&life.source==='legacy')return;
    if(life.recipient)t.executor=typeof life.recipient==='string'?life.recipient:life.recipient.label||'';
    const pending=(t.deliveries||[]).filter(d=>d.handoffId===h.id&&d.received&&d.kind!=='stage'&&D.eSafeTree(d)&&!(D.eReviewOf?.(t,d)||d.review));
    if(pending.some(d=>D.eDeliveryState?.(t,d)?.fullyPreserved??d.preserved)){t.status='review';return;}
    const latest=(t.reviews||[]).filter(r=>r.handoffId===h.id&&tree(r)).at(-1);
    if(latest&&['supplement','rejected'].includes(latest.decision)){t.status='changes';return;}
    if(life.external==='running'||life.external==='submitted'&&life.startedAt)t.status='running';
    else if(['published','invited','accepted'].includes(life.external)&&life.send==='sent')t.status='queued';
  };
  D.eAddRemote=function(t,event){
    const h=D.eHandoff(t,event.handoffId);if(!h)return {ok:false,error:'没有准确可用的原交接，未补造外部事实。'};
    const events=t.cloudEvents||[],sequence=event.sequence??Math.max(0,...events.filter(e=>e.handoffId===h.id).map(e=>Number(e.sequence)||0))+1;
    const record={id:D.eUid('remote'),workspaceId:D.state.workspace.id,pulled:false,source:'market-simulation',occurredAt:D.eNow(),...clone(event),handoffId:h.id,sequence};
    if(events.some(e=>e.id===record.id))return {ok:true,duplicate:true,event:events.find(e=>e.id===record.id)};
    events.push(record);t.cloudEvents=events;return {ok:true,event:record};
  };
  D.eApplyRemote=function(t,event){
    const h=D.eHandoff(t,event.handoffId),life=h&&D.eLife(t,h);if(!h||!life||!tree(event))return {ok:false,error:'这条进展的准确交接/来源暂不可核对，未改用当前轮。'};
    const current=t.e.activeHandoffId===h.id,oldSequence=Number(event.sequence||0)<=Number(life.lastReceivedSequence||0),wasInactive=inactive.has(life.external);
    if(oldSequence)return {ok:true,older:true,late:!current};
    const at=event.receivedAt||D.eNow();
    const kind=event.type;
    if(!['claim','start','decline','expire','stop-ack','withdraw-ack','change-ack','delivery','message'].includes(kind))return {ok:false,error:'未识别这条外部消息，原记录保留待核对。'};
    if(kind==='claim'){
      if(wasInactive)return {ok:true,late:true};
      if(h.replacesHandoffId&&t.e.activeHandoffId===h.replacesHandoffId)return {ok:false,error:'新版候选沿原执行者确认采用，不能在旧委托有效时开放第二次领取。'};
      if(t.e.activeHandoffId&&t.e.activeHandoffId!==h.id)return {ok:false,error:'已有另一有效委托，未确认第二个有效执行者。'};
      const target=String(event.executor||event.actor||'').trim();
      if(!target)return {ok:false,error:'承接回执未记录执行者，保持待核对。'};
      if(h.mode==='market-directed'&&h.executor&&target!==h.executor)return {ok:false,error:'承接者不是本次指定对象，未改变有效执行者。'};
      if(life.recipient&&String(life.recipient)!==target)return {ok:false,error:'此轮已有其他有效执行者，未接受第二次领取。'};
      life.recipient=target;life.acceptedAt=event.occurredAt||null;life.adoptedBriefVersion=h.briefVersion;
      if(!life.startedAt)life.external='accepted';
    }else if(kind==='start'){
      if(wasInactive||!life.acceptedAt&&!life.recipient)return {ok:false,error:'尚未核实本轮有效承接，不能据此登记开始。'};
      if(!event.executor&&!event.actor||String(event.executor||event.actor)!==String(life.recipient))return {ok:false,error:'开始反馈对象与本轮有效执行者不符，原进展保持待核对。'};
      life.external='running';life.startedAt=event.occurredAt||null;
    }else if(kind==='decline'||kind==='expire'){
      if(['accepted','running','submitted'].includes(life.external))return {ok:false,error:'已承接后的退出需核对停止/委托结束，不按未领取拒绝处理。'};
      life.external=kind==='expire'?'expired':'declined';life.endedAt=event.occurredAt||null;if(current){t.e.activeHandoffId=null;if(!D.tEnded(t))t.status='ready';}
    }else if(['stop-ack','withdraw-ack'].includes(kind)){
      const control=life.control;if(!control||!event.controlOperationId||event.controlOperationId!==control.operationId||control.kind!==kind.replace('-ack',''))return {ok:false,error:'回复与原停止/撤回请求不对应，保留原状态待核对。'};
      if(kind==='stop-ack'&&life.recipient&&String(event.executor||event.actor||'')!==String(life.recipient))return {ok:false,error:'停止反馈未对应原有效执行者，未确认外部已停止。'};
      control.status='confirmed';control.confirmedAt=at;life.external=kind==='stop-ack'?'stopped':'withdrawn';life.endedAt=event.occurredAt||null;
      if(current){t.e.activeHandoffId=null;if(!D.tEnded(t))t.status='ready';}
    }else if(kind==='change-ack'){
      const old=D.eHandoff(t,h.replacesHandoffId);if(!old||t.e.activeHandoffId!==old.id)return {ok:true,late:true};
      const oldLife=D.eLife(t,old),recipient=event.executor||event.actor||null;if(!recipient||String(recipient)!==String(oldLife.recipient||old.executor))return {ok:false,error:'新版采用反馈不是原委托执行者，未借此改派或覆盖有效要求。'};
      oldLife.external='superseded';oldLife.endedAt=event.occurredAt||null;t.e.activeHandoffId=h.id;
      life.external=event.started?'running':'accepted';life.recipient=event.executor||oldLife.recipient||h.executor||null;life.acceptedAt=event.occurredAt||null;life.startedAt=event.started?event.occurredAt||null:null;life.adoptedBriefVersion=h.briefVersion;
    }else if(kind==='delivery'){
      if(!wasInactive)life.external='submitted';
    }else if(kind==='message'){
      life.messages??=[];if(!life.messages.some(m=>m.eventId===event.id))life.messages.push({eventId:event.id,text:event.text||'',kind:event.messageKind||'progress',actor:event.actor||null,occurredAt:event.occurredAt||null,receivedAt:at,source:event.source||'market-simulation',waitingFor:event.waitingFor||'none',status:event.waitingFor==='local'?'open':'resolved'});
    }
    life.lastReceivedSequence=Number(event.sequence)||life.lastReceivedSequence;life.knownAt=at;life.source=event.source||'market-simulation';
    if(current||t.e.activeHandoffId===h.id)D.eSyncTask(t);return {ok:true,late:!current};
  };
  D.eSummary=function(t){
    D.eEnsure(t);const active=D.eActive(t),life=active&&D.eLife(t,active),latestRaw=t.dispatches.at(-1),latest=latestRaw&&tree(latestRaw)?latestRaw:null,lastLife=latest&&D.eLife(t,latest),knownLife=life||lastLife;
    const labels={published:'已发布，待领取',invited:'已发出，待承接',accepted:'已承接，待开始反馈',running:'已确认外部执行中',submitted:'已收到外部提交记录',declined:'对方已拒绝',expired:'未承接邀请已失效',withdrawn:'已确认撤回',stopped:'已确认停止',completed:'原轮已完成',superseded:'原轮已由新版替代'},legacy=knownLife?.legacy&&knownLife.source==='legacy',unsent=knownLife&&knownLife.send!=='sent'&&!knownLife.acceptedAt&&!knownLife.startedAt;
    const sendLabel={prepared:'材料已准备，尚未登记发送',pending:'已授权待发送，尚未确认送达',unknown:'发送结果未知，请核对原请求',failed:'发送未成功，原请求保留',cancelled:'待发送请求已撤销'};
    return {active,life,latest,known:{label:legacy?'原本地交接记录，外部状态待核对':unsent?sendLabel[knownLife.send]||'外发结果待核对':knownLife?labels[knownLife.external]||'原进展待核对':D.tHasExternalClues(t)?'原外部协作线索待核对':'尚无外发',state:legacy||unsent?null:knownLife?.external||null,at:legacy||unsent?null:knownLife?.knownAt||null,source:knownLife?.source||null},pendingIntents:(D.inHomeWorkspace(t.e)?t.e.intents||[]:[]).filter(i=>tree(i)&&['pending','unknown','failed'].includes(i.status)),pendingRemote:(t.cloudEvents||[]).filter(e=>D.inHomeWorkspace(e)&&!e.pulled).map(e=>({id:e.id,type:e.type,handoffId:e.handoffId||null,readable:tree(e),deliveryId:tree(e)?e.delivery?.id||null:null,deliveryVersion:tree(e)?e.delivery?.version??null:null,occurredAt:tree(e)?e.occurredAt||null:null,title:tree(e)?e.delivery?.title||null:null})),lastReceivedAt:D.inHomeWorkspace(t.e)?t.e.lastReceivedAt||t.lastPulledAt||null:null,currentSavedVersion:D.bVersion(t)?.version??null,adoptedVersion:life?.adoptedBriefVersion??null};
  };
  D.eCapabilities=function(t,h=D.eActive(t)){
    D.eEnsure(t);const life=h&&D.eLife(t,h),effective=D.eEffective(t,h),known=life&&!(life.legacy&&life.source==='legacy'),newWork=D.eGuard(t,'new').ok&&!(t.e.activeHandoffId&&!D.eActive(t));
    const unresolved=t.e.intents?.some(i=>tree(i)&&['dispatch','update','resend'].includes(i.kind)&&['pending','unknown'].includes(i.status)),unboundClues=!t.dispatches.length&&D.tHasExternalClues(t);
    return {canPrepare:newWork&&!effective&&!unresolved&&!unboundClues,canRevise:newWork&&effective&&known&&!unresolved,canWithdraw:effective&&known&&['published','invited'].includes(life.external),canStop:effective&&known&&['accepted','running','submitted'].includes(life.external),canLocalEnd:!!t&&!D.tEnded(t),canReassign:newWork&&!effective&&!unresolved,canPrepareReassign:newWork&&!!h,canMessage:effective&&known&&!D.tEnded(t),canReceive:!!t&&D.eGuard(t,'receive').ok,canImport:!!t&&D.eGuard(t,'receive').ok};
  };
  D.eHashBytes=function(input){
    const bytes=input instanceof Uint8Array?input:new Uint8Array(input),length=bytes.length,total=Math.ceil((length+9)/64)*64,data=new Uint8Array(total);data.set(bytes);data[length]=128;
    const view=new DataView(data.buffer),bits=length*8;view.setUint32(total-8,Math.floor(bits/4294967296));view.setUint32(total-4,bits>>>0);
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],rot=(x,n)=>(x>>>n)|(x<<(32-n)),w=new Int32Array(64);
    for(let offset=0;offset<total;offset+=64){for(let i=0;i<16;i++)w[i]=view.getInt32(offset+i*4);for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(rot(a,7)^rot(a,18)^(a>>>3))+w[i-7]+(rot(b,17)^rot(b,19)^(b>>>10)))|0;}
      let [a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const x=(h+(rot(e,6)^rot(e,11)^rot(e,25))+((e&f)^(~e&g))+K[i]+w[i])|0,y=((rot(a,2)^rot(a,13)^rot(a,22))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(d+x)|0;d=c;c=b;b=a;a=(x+y)|0;}[a,b,c,d,e,f,g,h].forEach((n,i)=>H[i]=(H[i]+n)|0);
    }return H.map(n=>(n>>>0).toString(16).padStart(8,'0')).join('');
  };
  D.eHash=text=>D.eHashBytes(new TextEncoder().encode(String(text)));
  D.eReadFile=async file=>{
    if(!file||!file.name)return null;if(file.size>200*1024)throw new Error('本原型支持200KB以内的本地演示文件；原选择仍可重新核对，生产文件服务另议。');
    const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {id:D.eUid('material'),name:file.name,kind:'file',dataBase64:btoa(binary),byteLength:bytes.length,checksum:D.eHashBytes(bytes),required:true,mime:file.type||'application/octet-stream',...(/^(text\/|application\/(json|xml))/.test(file.type)||/\.(md|txt|csv|json|log)$/i.test(file.name)?{content:new TextDecoder().decode(bytes)}:{})};
  };
})(window.Demo);
