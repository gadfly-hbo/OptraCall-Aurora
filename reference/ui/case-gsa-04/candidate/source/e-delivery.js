(function(D){
  'use strict';
  const h=D.h,clone=v=>v==null?v:structuredClone(v),str=(d,k)=>String(d.get(k)||'').trim(),yes=(d,k)=>['yes','true','on','1'].includes(str(d,k));
  const canonical=value=>JSON.stringify((function sorted(v){return Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;})(value));
  const hidden=(n,v)=>`<input type="hidden" name="${h(n)}" value="${h(v??'')}">`;
  const field=(n,label,value='',rows=0,hint='')=>`<div class="field"><label for="ed-${h(n)}">${h(label)}</label>${rows?`<textarea id="ed-${h(n)}" name="${h(n)}" rows="${rows}">${h(value)}</textarea>`:`<input id="ed-${h(n)}" name="${h(n)}" value="${h(value)}">`}${hint?`<p class="form-hint">${h(hint)}</p>`:''}</div>`;
  const select=(n,label,options)=>`<div class="field"><label for="ed-${h(n)}">${h(label)}</label><select id="ed-${h(n)}" name="${h(n)}">${options}</select></div>`;
  const option=(value,label,selected=false)=>`<option value="${h(value)}" ${selected?'selected':''}>${h(label)}</option>`;
  const check=(n,label,checked=false)=>`<label class="e-note"><input type="checkbox" name="${h(n)}" value="yes" ${checked?'checked':''}> ${h(label)}</label>`;
  const button=(action,label,t,d,extra='')=>`<button type="button" class="btn btn-secondary btn-small" data-action="${action}" data-id="${h(t.id)}" ${d?`data-delivery="${h(d.id)}" data-version="${h(d.version)}"`:''} ${extra}>${h(label)}</button>`;
  const safe=v=>D.eSafeTree(v),key=d=>D.eReceiptKey(d),taskOf=e=>D.eTask(e?.dataset?.id||e?.dataset?.task||''),error=msg=>D.error(msg);
  const delivery=(t,id,version)=>(t?.deliveries||[]).find(d=>String(d.id)===String(id)&&String(d.version)===String(version));
  const fromElement=e=>{const t=taskOf(e),d=t&&delivery(t,e.dataset.delivery,e.dataset.version);return {t,d};};
  const identity=(t,d)=>hidden('taskId',t.id)+hidden('deliveryId',d.id)+hidden('deliveryVersion',d.version);
  const transactionFields=t=>hidden('operationId',D.eUid('delivery-op'))+hidden('baseRevision',t.e.revision);
  const online=()=>!D.state.settings?.offline;
  const contentBody=r=>typeof r?.body==='string'?r.body:D.bBodyFromLegacy?.(r?.brief);
  const readonlyText=text=>D.bMarkdown?D.bMarkdown(String(text||''),{prefix:'e-read-'}):`<pre>${h(text||'')}</pre>`;
  function originals(d){
    if(Array.isArray(d.artifacts)&&d.artifacts.length)return d.artifacts;
    return typeof d.content==='string'&&d.content.length?[{id:'legacy-body',name:'成果正文',kind:'text',content:d.content,range:d.contentRange||'full',required:true}]:[];
  }
  function bytesOf(a){
    try{
      if(a.kind==='text'&&typeof a.content==='string')return new TextEncoder().encode(a.content);
      if(a.kind==='file'&&typeof a.dataBase64==='string'){const raw=atob(a.dataBase64);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
    }catch(_error){}return null;
  }
  function inspectArtifact(a){
    if(!safe(a))return {artifactId:a?.id||'unknown',status:'failed',reason:'材料准确来源不可读。'};
    if(a.kind==='link')return {artifactId:a.id,status:'link',reason:'普通链接未抓取，不能作为已保存文件。'};
    const bytes=bytesOf(a);if(!bytes)return {artifactId:a.id,status:'missing',reason:'原件字节缺失。'};
    const checksum=D.eHashBytes(bytes);
    if(a.byteLength!=null&&Number(a.byteLength)!==bytes.length||a.checksum&&a.checksum!==checksum)return {artifactId:a.id,status:'failed',reason:'原件字节长度或摘要与本次提交不符。'};
    if(a.kind==='text'&&['excerpt','summary'].includes(a.range||a.contentRange))return {artifactId:a.id,status:'partial',reason:(a.range||a.contentRange)==='excerpt'?'仅节选，未保全完整正文。':'仅摘要，未保全完整正文。',checksum,byteLength:bytes.length};
    return {artifactId:a.id,status:'preserved',checksum,byteLength:bytes.length};
  }
  D.eDeliveryOf=delivery;
  function receiptAccess(value){
    if(!value||typeof value!=='object')return null;
    if(!D.inHomeWorkspace(value)||value.blocked||value.readDenied||value.accessDenied||value.permissionDenied||value.readable===false)return 'foreign';
    let failed=!!(value.readError||value.readFailed);
    for(const name of Object.getOwnPropertyNames(value)){const status=receiptAccess(value[name]);if(status==='foreign')return status;if(status==='failed')failed=true;}
    return failed?'failed':null;
  }
  function receiptParent(value,omit=[]){
    if(!value||typeof value!=='object')return value;
    return Object.fromEntries(Object.getOwnPropertyNames(value).filter(name=>!omit.includes(name)&&!(Array.isArray(value)&&/^(0|[1-9]\d*)$/.test(name))).map(name=>[name,value[name]]));
  }
  function selectedReceipt(t,d,artifactId){
    const denied=(status,reason)=>({status,reason,received:false,fullyPreserved:false,materialStatus:[],missing:[reason],artifactId});
    if(!t||!d||D.eTask(t.id)!==t||typeof artifactId!=='string'||!artifactId)return denied('missing','准确Task、交付或原件身份未明确。');
    const taskFields=['deliveries','dispatches','reviews','cloudEvents','events','history','briefHistory','briefBook','brief','contextRefs','projectAgreementRef','decisionRef','briefInputs','inputRefs','e','operations'];
    const taskState=receiptAccess(receiptParent(t,taskFields))||receiptAccess(receiptParent(t.deliveries));
    if(taskState)return denied(taskState,'准确交付的Task或父集合本次不可读。');
    if(!Array.isArray(t.deliveries))return denied('failed','准确交付的父集合格式不可读。');
    const deliveries=(t.deliveries||[]).filter(row=>row.id===d.id&&String(row.version)===String(d.version));
    if(deliveries.length!==1||deliveries[0]!==d)return denied('missing','原交付的准确身份缺失或冲突，未读取替代原件。');
    const deliveryState=receiptAccess(receiptParent(d,['artifacts']))||receiptAccess(receiptParent(d.artifacts));
    if(deliveryState)return denied(deliveryState,'准确交付或原件父集合本次不可读。');
    const eState=receiptAccess(receiptParent(t.e,['handoffs','intents','operations','receipts','basisBindings','supplements']));
    if(!t.e||eState)return denied(eState||'missing','准确交付的协作接收父记录本次不可读。');
    const book=t.e.receipts,recordKeys=book&&Object.getOwnPropertyNames(book).filter(name=>name.includes(':'));
    const bookState=receiptAccess(receiptParent(book,recordKeys||[]));
    if(bookState)return denied(bookState,'准确接收记录的父集合本次不可读。');
    const stored=book?.[key(d)],storedHead=receiptParent(stored,['materialStatus']);
    const storedState=receiptAccess(storedHead)||receiptAccess(receiptParent(stored?.materialStatus));
    if(storedState)return denied(storedState,'准确接收记录或保全事实父集合本次不可读。');
    const artifacts=originals(d).filter(row=>row.id===artifactId);
    if(artifacts.length!==1)return denied(artifacts.length?'failed':'missing','所选原件身份缺失或冲突，未改读其他原件。');
    const artifact=artifacts[0],artifactState=receiptAccess(artifact);
    if(artifactState)return denied(artifactState,'所选准确原件或其来源本次不可读。');
    if(stored?.materialStatus!=null&&!Array.isArray(stored.materialStatus))return denied('failed','原材料保全清单格式不可读。');
    const legacy=!stored&&d.received,rows=stored?.materialStatus||(legacy?[inspectArtifact(artifact)]:[]),matches=rows.filter(row=>row.artifactId===artifactId);
    if(matches.length>1)return denied('failed','所选原件的保全事实有冲突，未选择其中一份。');
    const saved=matches[0],materialState=receiptAccess(saved);
    if(materialState)return denied(materialState,'所选原件的准确保全事实本次不可读。');
    const actual=inspectArtifact(artifact);
    let material=saved?clone(saved):{artifactId,status:'missing',reason:'尚未接收这份材料。'};
    if(saved&&['preserved','partial'].includes(saved.status)){
      if(actual.status!==saved.status)material=actual;
      else if(saved.checksum!==actual.checksum||saved.byteLength!==actual.byteLength)material={artifactId,status:'failed',reason:'本地保全字节校验不一致。'};
    }
    const received=!!stored?.received||!!legacy,fullyPreserved=received&&material.status==='preserved',missing=fullyPreserved?[]:[artifact.name||artifact.id];
    const status=!received?'missing':fullyPreserved?'ready':['partial','link'].includes(material.status)?'body-missing':material.status==='missing'?'missing':'failed';
    const reason=status==='ready'?undefined:!received?'此准确成果尚未接收，未将已有文本当作接收事实。':material.reason||'所选原件尚未完整保全，未改读其他原件。';
    return {...clone(storedHead||{}),status,...(reason?{reason}:{}),received,receivedAt:stored?.receivedAt||null,legacy:!!legacy,artifactId,materialStatus:[material],missing,fullyPreserved};
  }
  D.eReceiptOf=function(t,d,selected){
    if(selected!==undefined)return selectedReceipt(t,d,selected?.artifactId);
    if(!t||!d||D.eTask(t.id)!==t||!safe(d)||!D.inHomeWorkspace(t.e))return {received:false,fullyPreserved:false,materialStatus:[],missing:['准确交付来源不可读。']};
    const stored=t.e.receipts?.[key(d)];
    if(stored&&!safe(stored))return {received:false,fullyPreserved:false,materialStatus:[],missing:['准确接收记录来源不可读。']};
    const arts=originals(d),legacy=!stored&&d.received,rows=stored?.materialStatus|| (legacy?arts.map(inspectArtifact):[]);
    const materialStatus=arts.map(a=>{
      const actual=inspectArtifact(a),saved=rows.find(s=>s.artifactId===a.id);
      if(!saved)return {artifactId:a.id,status:'missing',reason:'尚未接收这份材料。'};
      if(['preserved','partial'].includes(saved.status)&&actual.status!==saved.status)return actual;
      if(['preserved','partial'].includes(saved.status)&&(saved.checksum!==actual.checksum||saved.byteLength!==actual.byteLength))return {artifactId:a.id,status:'failed',reason:'本地保全字节校验不一致。'};
      return clone(saved);
    });
    const required=arts.filter(a=>a.required!==false),missing=required.filter(a=>!materialStatus.some(s=>s.artifactId===a.id&&s.status==='preserved')).map(a=>a.name||a.id);
    if(!arts.some(a=>a.kind!=='link'))missing.push('成果正文或原件文件');
    const received=!!stored?.received||!!legacy;
    return {...clone(stored||{}),received,receivedAt:stored?.receivedAt||null,legacy:!!legacy,materialStatus,missing,fullyPreserved:received&&!missing.length};
  };
  D.eDeliveryBasis=function(t,d){
    if(!t||!d||D.eTask(t.id)!==t||!safe(d)||!D.inHomeWorkspace(t.e))return {ok:false,kind:'unknown',record:null,handoff:null,reason:'准确交付或来源暂不可读。'};
    const all=t.e.basisBindings?.[key(d)]||[],binding=all.at(-1);
    if(binding&&!safe(binding))return {ok:false,kind:'unknown',record:null,handoff:null,reason:'补认记录准确来源不可读。'};
    const basis=binding?.basis||d.basis||(d.handoffId?{kind:'handoff',handoffId:d.handoffId}:null);
    if(!basis||!safe(basis))return {ok:false,kind:'unknown',record:null,handoff:null,reason:'旧交付没有核实的准确交接或本地核对依据，请明确补认；未按当前版猜测。'};
    if(basis.kind==='handoff'){
      if(!basis.handoffId||!binding&&d.handoffId&&basis.handoffId!==d.handoffId)return {ok:false,kind:'handoff',record:null,handoff:null,reason:'交付与交接身份不一致。'};
      const handoff=D.eHandoff(t,basis.handoffId),body=contentBody(handoff);
      if(!handoff||typeof body!=='string'||!body.trim())return {ok:false,kind:'handoff',record:null,handoff:null,reason:'这一次准确交接正文不可读，没有拿其他轮次或当前说明书替代。'};
      const record={...clone(handoff),body,version:handoff.briefVersion};
      const rows=D.bReferenceRows?.(t,record)||[];
      if(rows.some(row=>row.state.status!=='ready'))return {ok:false,kind:'handoff',record,handoff,reason:'原交接中必要的准确资料暂不可读，正文可查看但依据未完整核实。'};
      return {ok:true,kind:'handoff',record,handoff,binding:clone(binding||null)};
    }
    if(basis.kind==='local-assessment'){
      const snapshot=basis.snapshot,body=contentBody(snapshot);
      if(!snapshot||!safe(snapshot)||typeof body!=='string'||!body.trim()||String(snapshot.briefVersion??snapshot.version)!==String(basis.briefVersion))return {ok:false,kind:'local-assessment',record:null,handoff:null,reason:'本次冻结的本地核对依据缺失或版本不符，未使用最新版替代。'};
      const record={...clone(snapshot),body,version:basis.briefVersion},rows=D.bReferenceRows?.(t,record)||[];
      if(rows.some(row=>row.state.status!=='ready'))return {ok:false,kind:'local-assessment',record,handoff:null,reason:'本地核对依据中的准确资料尚待核实。'};
      return {ok:true,kind:'local-assessment',record,handoff:null,binding:clone(binding||null)};
    }
    return {ok:false,kind:'unknown',record:null,handoff:null,reason:'依据类型暂不可核对。'};
  };
  D.eReviewOf=function(t,d){
    if(!t||!d||!safe(d)||!D.inHomeWorkspace(t.e))return null;
    const exact=(t.reviews||[]).filter(r=>r.deliveryId===d.id&&String(r.deliveryVersion)===String(d.version));
    const latest=exact.at(-1);return latest&&safe(latest)?latest:null;
  };
  D.eDeliveryState=function(t,d){
    const readable=!!t&&D.eTask(t.id)===t&&!!d&&safe(d)&&D.inHomeWorkspace(t.e),basis=readable?D.eDeliveryBasis(t,d):{ok:false,reason:'准确交付来源不可读。'},receipt=readable?D.eReceiptOf(t,d):{received:false,fullyPreserved:false},active=t&&D.eActive(t),hand=basis.handoff,life=hand&&D.eLife(t,hand);
    const late=!!hand&&(t.e.activeHandoffId!==hand.id||['superseded','stopped','withdrawn','completed','declined'].includes(life?.external));
    const current=!!hand&&active?.id===hand.id||basis.kind==='local-assessment'&&!D.eEffective(t,active);
    const reviews=readable?(t.reviews||[]).filter(r=>r.deliveryId===d.id&&String(r.deliveryVersion)===String(d.version)):[],reviewUnavailable=!!reviews.length&&!safe(reviews.at(-1));
    const canReview=readable&&receipt.received&&!reviewUnavailable&&D.eGuard(t,'review').ok;
    const canComplete=canReview&&basis.ok&&receipt.fullyPreserved&&d.kind==='final'&&!late&&current;
    return {readable,reviewUnavailable,basisReady:!!basis.ok,fullyPreserved:!!receipt.fullyPreserved,received:!!receipt.received,canReview,canComplete,late,reason:!readable?'准确交付来源不可读。':reviewUnavailable?'最新准确验收记录来源不可读，未回退旧结论或新增替代结论。':!receipt.received?'尚未接收材料。':!basis.ok?basis.reason:!receipt.fullyPreserved?'必要材料尚未完整保全：'+receipt.missing.join('、'):late?'历史或已结束原轮的交付；可留原轮结论，不自动改变当前Task。':d.kind==='stage'?'阶段成果不自动完成整个Task。':d.kind!=='final'?'原交付类型未核定，不能直接完成Task。':!canReview?'任务已结束，事实纠错请用更正入口。':undefined};
  };
  function ensure(t){D.eEnsure(t);t.e.basisBindings??={};t.e.supplements??=[];}
  function receipt(t,d){
    const previous=t.e.receipts[key(d)],rows=originals(d).map(a=>{
      const old=previous?.materialStatus?.find(s=>s.artifactId===a.id),actual=inspectArtifact(a);
      if(old?.status==='preserved'&&actual.status==='preserved'&&old.checksum===actual.checksum&&old.byteLength===actual.byteLength)return clone(old);
      if((D.state.eSimulation?.failedArtifactIds||[]).includes(a.id))return {artifactId:a.id,status:'failed',reason:'本次演示读取失败，已成功材料继续保留。'};
      return actual;
    });
    t.e.receipts[key(d)]={received:true,receivedAt:previous?.receivedAt||D.eNow(),lastAttemptAt:D.eNow(),receivedBy:D.eActor(),materialStatus:rows,workspaceId:D.state.workspace.id};
    const state=D.eReceiptOf(t,d);d.received=true;d.preserved=state.fullyPreserved;return state;
  }
  D.eReceive=function(t,options={}){
    if(!t)return {ok:false,error:'任务来源不可读。'};ensure(t);
    if(!online())return {ok:false,error:'当前离线，保留上次成功接收时间与已收到材料；联网后可手动重试。'};
    if(D.state.eSimulation?.receiveFailure)return {ok:false,error:'本次演示读取失败，原接收记录和成功时间保留。'};
    const events=(t.cloudEvents||[]).filter(e=>!e.pulled&&(!options.eventId||e.id===options.eventId)),retry=options.deliveryId&&delivery(t,options.deliveryId,options.deliveryVersion);
    if(!events.length&&!retry)return {ok:true,empty:true};
    if(!events.length&&retry&&D.eReceiptOf(t,retry).fullyPreserved)return {ok:true,duplicate:true,received:0,partial:0};
    const out=D.eTransact(t,{operationId:options.operationId||D.eUid('receive'),kind:'receive',scope:'receive',expectedRevision:options.expectedRevision,fingerprint:JSON.stringify({eventIds:events.map(e=>e.id),delivery:retry&&key(retry)}),text:'接收外部协作记录与准确交付材料',source:'external-received',receivedAt:D.eNow()},target=>{
      let received=0,partial=0,skipped=0;const failures=[];
      for(const event of events){
        if(!safe(event)||event.handoffId&&!D.eHandoff(target,event.handoffId)||!event.handoffId&&event.type!=='delivery'){skipped++;failures.push('有准确来源不可读或交接缺失的记录，保持待核对。');continue;}
        const unknownBasis=event.type==='delivery'&&!event.handoffId&&!event.delivery?.handoffId;
        if(event.type==='delivery'){
          const original=event.delivery;
          if(!original||!safe(original)||!original.id||original.version==null||!unknownBasis&&original.handoffId!==event.handoffId||original.basis?.kind==='handoff'&&original.basis.handoffId!==event.handoffId){skipped++;failures.push('交付身份或准确交接不一致，未接收替代内容。');continue;}
          let local=delivery(target,original.id,original.version);
          if(local){const a=clone(local),b=clone(original);for(const k of ['received','preserved','review','reviewReason']){delete a[k];delete b[k];}if(canonical(a)!==canonical(b)){skipped++;failures.push('同一交付身份与版本的原件发生冲突，原件保留。');continue;}}
          else{local=clone(original);local.received=false;local.preserved=false;target.deliveries.push(local);}
          const result=receipt(target,local);received++;if(!result.fullyPreserved)partial++;
        }
        const beforeLife=clone(target.e.handoffs),beforeActive=target.e.activeHandoffId,beforeStatus=target.status,beforeExecutor=target.executor;
        const applied=unknownBasis?{ok:true,unknown:true}:D.eApplyRemote(target,{...event,receivedAt:D.eNow()});
        if(!applied.ok){target.e.handoffs=beforeLife;target.e.activeHandoffId=beforeActive;target.status=beforeStatus;target.executor=beforeExecutor;skipped++;failures.push(applied.error);continue;}
        event.pulled=true;event.receivedAt=D.eNow();
      }
      if(retry){if(!safe(retry))return {ok:false,error:'原交付来源不可读，未补收其他版本。'};const result=receipt(target,retry);received++;if(!result.fullyPreserved)partial++;}
      if(events.length===skipped&&!retry)return {ok:false,error:failures[0]||'没有可核实的准确记录。'};
      target.e.lastReceivedAt=D.eNow();target.lastPulledAt=target.e.lastReceivedAt;D.eSyncTask(target);
      return {received,partial,skipped,failures};
    });return out;
  };
  function basisOptions(t,selected='',manual=true){
    const options=[option('','请选择准确依据',!selected),...D.eHandoffs(t).map(handoff=>option('handoff:'+handoff.id,`原交接 ${handoff.revision||handoff.id} · 说明书 v${handoff.briefVersion} · ${handoff.executor||'开放领取'}`,'handoff:'+handoff.id===selected))];
    if(manual){const versions=[...new Set([D.bVersion(t)?.version,...(t.briefBook?.records||[]).map(r=>r.version)].filter(v=>v!=null))].sort((a,b)=>b-a);for(const v of versions)if(D.eSnapshot(t,v))options.push(option('local:'+v,`明确冻结本次本地核对依据 · 保存版 v${v}（不声称此前交接）`,selected==='local:'+v));}
    return options.join('');
  }
  function parseBasis(t,value){
    if(value.startsWith('handoff:')){const id=value.slice(8),handoff=D.eHandoff(t,id);if(!handoff||!contentBody(handoff)?.trim())return null;return {kind:'handoff',handoffId:id};}
    if(value.startsWith('local:')){const v=value.slice(6),snapshot=D.eSnapshot(t,v);if(!snapshot)return null;return {kind:'local-assessment',briefVersion:snapshot.briefVersion,snapshot:clone(snapshot),actor:D.eActor(),at:D.eNow(),workspaceId:D.state.workspace.id};}
    return null;
  }
  function openSubmit(el,manual){
    const t=taskOf(el);if(!t)return error('任务来源不可读。');ensure(t);const guard=D.eGuard(t,'receive');if(!guard.ok)return error(guard.error);
    const selected=el.dataset.handoff?'handoff:'+el.dataset.handoff:!manual&&D.eActive(t)?'handoff:'+D.eActive(t).id:'';
    const related=el.dataset.delivery&&delivery(t,el.dataset.delivery,el.dataset.version),gaps=t.e.supplements.filter(g=>safe(g)&&(!related||g.deliveryId===related.id&&String(g.deliveryVersion)===String(related.version)));
    D.openModal({title:manual?'导入已有外部成果':'演示外部提交交付',description:manual?'保存本地文本或200KB以内文件。外部作者、时间未知可留空；不补造此前派发、承接。':'以下仅模拟外部执行者提交，未执行实际工作；提交后仍须在Task协作页接收。历史轮可提交迟到成果。',form:manual?'e-import-delivery':'e-sim-submit',wide:true,submitLabel:manual?'导入并校验本地材料':'提交外部记录 · 演示',body:hidden('taskId',t.id)+transactionFields(t)+
      select('basisChoice',manual?'成果核对依据（明确选择）':'准确原交接',basisOptions(t,selected,manual))+
      `<div class="form-grid">${field('title','交付名称')}${select('kind','本次材料用途',option('final','提交最终验收')+option('stage','阶段成果（不完成Task）'))}</div>`+
      field('summary','简短摘要','',2)+field('content','成果正文（文件交付可留空）','',7)+select('contentRange','文本范围',option('full','完整正文')+option('excerpt','仅节选')+option('summary','仅摘要'))+
      `<div class="field"><label for="ed-files">本地文件 · 每份最多200KB</label><input id="ed-files" type="file" name="files" multiple><p class="form-hint">实际bytes保存在此浏览器演示数据中；不是生产文件服务或远端可信上传。</p></div>`+
      `<details><summary>来源、完成范围与补交关系（按需要填写）</summary><div class="form-grid">${field('author','外部作者 / 来源名称（未知可空）')}${field('submittedAt','已知外部提交时间（可空）','','','ISO时间，例如2026-12-04T10:00:00+08:00；不猜未知历史时间。')}</div>${field('done','已做事项','',2)}${field('notDone','未做事项','',2)}${field('evidence','证据与实际动作','',2)}${field('limits','限制','',2)}${field('links','普通链接（每行一个，不抓取）','',2)}${field('missingFiles','尚缺的必要文件名（每行一个）','',2)}${select('replacesDelivery','更正/补交原成果',option('','独立提交')+(t.deliveries||[]).filter(safe).map(d=>option(key(d),`${d.title} · v${d.version}`,related&&key(related)===key(d))).join(''))}${select('gapId','回应具体缺口',option('','未指定')+gaps.map(g=>option(g.id,g.reason)).join(''))}</details><p class="form-hint">原成果不会被替换。更正/补交形成新提交版本；普通URL、摘要和缺件不算完整保全。</p>`});
  }
  async function submit(data,manual){
    let t=D.eTask(str(data,'taskId'));if(!t)return error('任务来源不可读。');ensure(t);const basis=parseBasis(t,str(data,'basisChoice')),title=str(data,'title'),summary=str(data,'summary'),content=String(data.get('content')||''),kind=str(data,'kind');
    if(!basis||!['final','stage'].includes(kind))return error('请明确选择可读取的准确依据和材料用途；未自动套用当前版。');
    if(!manual&&basis.kind!=='handoff')return error('模拟外部提交必须绑定准确原交接。');
    if(!title||!summary)return error('请填写交付名称与简短摘要。');
    const artifacts=[],workspaceId=D.state.workspace.id;
    if(content.trim()){const bytes=new TextEncoder().encode(content);artifacts.push({id:D.eUid('material'),name:'成果正文',kind:'text',content,range:str(data,'contentRange')||'full',required:true,byteLength:bytes.length,checksum:D.eHashBytes(bytes),workspaceId});}
    try{for(const file of data.getAll('files').filter(f=>f&&typeof f.arrayBuffer==='function'&&f.name)){const a=await D.eReadFile(file);if(a)artifacts.push({...a,workspaceId});}}
    catch(ex){return error(ex.message);}
    for(const name of str(data,'missingFiles').split(/\n/).map(s=>s.trim()).filter(Boolean))artifacts.push({id:D.eUid('material'),name,kind:'file',required:true,workspaceId});
    for(const url of str(data,'links').split(/\n/).map(s=>s.trim()).filter(Boolean)){if(!/^https?:\/\//i.test(url))return error('普通链接仅接受http/https地址，不读取或执行链接内容。');artifacts.push({id:D.eUid('material'),name:url,kind:'link',url,required:false,workspaceId});}
    if(!artifacts.some(a=>bytesOf(a)))return error('请提供实际成果正文或一个本地小文件。仅摘要、链接或缺件名称不作为成果原件。');
    const submitted=str(data,'submittedAt');if(submitted&&!Number.isFinite(Date.parse(submitted)))return error('已知外部时间格式不可读；不知道时请留空。');
    // Re-lookup after asynchronous File reading; the transaction also rechecks the form revision.
    t=D.eTask(str(data,'taskId'));if(!t)return error('读取文件期间任务来源发生变化，原填写内容保留。');
    const currentBasis=parseBasis(t,str(data,'basisChoice'));if(!currentBasis||JSON.stringify(currentBasis.kind==='handoff'?currentBasis:currentBasis.snapshot)!==JSON.stringify(basis.kind==='handoff'?basis:basis.snapshot))return error('读取文件期间准确依据发生变化，请重新核对；未采用新要求。');
    const parentKey=str(data,'replacesDelivery'),parent=parentKey&&(t.deliveries||[]).find(d=>key(d)===parentKey),gapId=str(data,'gapId'),gap=gapId&&t.e.supplements.find(g=>g.id===gapId);
    if(parentKey&&(!parent||!safe(parent)))return error('原成果准确身份不可读。');
    if(gapId&&(!gap||!safe(gap)||!parent||gap.deliveryId!==parent.id||String(gap.deliveryVersion)!==String(parent.version)))return error('补交缺口与原成果不匹配，请明确选择准确原成果。');
    const handoffId=basis.kind==='handoff'?basis.handoffId:null;
    if(parent){const pb=D.eDeliveryBasis(t,parent);if(!pb.ok||pb.kind!==basis.kind||pb.kind==='handoff'&&pb.handoff.id!==handoffId||pb.kind==='local-assessment'&&String(pb.record.version)!==String(basis.briefVersion))return error('更正/补交必须沿原成果的准确核对依据；新要求应明确交接。');}
    const all=[...(t.deliveries||[]),...(t.cloudEvents||[]).filter(safe).map(e=>e.delivery).filter(Boolean)],id=parent?parent.id:D.eUid('delivery'),version=parent?Math.max(0,...all.filter(d=>d.id===id).map(d=>Number(d.version)||0))+1:1;
    const d={id,version,title,summary,content,contentRange:str(data,'contentRange')||'full',author:str(data,'author')||null,date:submitted||null,submittedAt:submitted?new Date(submitted).toISOString():manual?null:D.eNow(),importedAt:manual?D.eNow():null,importedBy:manual?D.eActor():null,briefVersion:basis.kind==='handoff'?D.eHandoff(t,handoffId)?.briefVersion:basis.briefVersion,handoffId,kind,origin:manual?'manual':'market',basis:clone(basis),artifacts,done:str(data,'done'),notDone:str(data,'notDone'),evidence:str(data,'evidence'),limits:str(data,'limits'),replaces:parent?{deliveryId:parent.id,deliveryVersion:parent.version}:null,gapId:gapId||null,workspaceId};
    const out=D.eTransact(t,{operationId:str(data,'operationId'),kind:manual?'import-delivery':'simulate-submit',scope:'receive',expectedRevision:str(data,'baseRevision'),fingerprint:JSON.stringify({basisChoice:str(data,'basisChoice'),basisSnapshot:basis.snapshot||null,title,summary,content,contentRange:str(data,'contentRange'),kind,author:str(data,'author'),submittedAt:submitted,done:str(data,'done'),notDone:str(data,'notDone'),evidence:str(data,'evidence'),limits:str(data,'limits'),parentKey,gapId,artifacts:artifacts.map(a=>({...a,id:null}))}),text:manual?'导入既有外部成果并核对本地材料':'',source:manual?'manual-import':'market-simulation',detail:{kind:'delivery',id:t.id,deliveryId:d.id,version:d.version}},target=>{
      if(manual){target.deliveries.push(d);const received=receipt(target,d);if(!D.tEnded(target)&&d.kind!=='stage'&&received.fullyPreserved&&(!handoffId||target.e.activeHandoffId===handoffId))target.status='review';return {deliveryId:d.id,deliveryVersion:d.version,partial:!received.fullyPreserved};}
      const remote=D.eAddRemote(target,{type:'delivery',handoffId,delivery:d,actor:d.author||D.eLife(target,D.eHandoff(target,handoffId))?.recipient||null});return remote.ok?{deliveryId:d.id,deliveryVersion:d.version,eventId:remote.event.id}:remote;
    });
    return D.eFinish(out,manual?'成果已导入；只按实际保存材料显示接收与保全。':'模拟外部提交已记录；正文尚未接收，未改变本地验收状态。',{tab:manual?'delivery':'dispatch'});
  }
  function basisHTML(t,d){const b=D.eDeliveryBasis(t,d);return `<div class="e-note"><strong>${b.kind==='local-assessment'?'本次本地核对依据（不代表此前交接）':b.handoff?'准确原交接 · '+(b.handoff.revision||b.handoff.id):'准确依据待核实'}${b.record?' · 说明书 v'+h(b.record.version):''}</strong>${b.reason?`<p>${h(b.reason)}</p>`:''}${b.record?`<details><summary>阅读冻结要求与准确资料</summary>${readonlyText(b.record.body)}${D.bReferenceHTML?D.bReferenceHTML(t,b.record,{editable:false}):''}</details>`:''}</div>`;}
  function reviewModal(el,correct=false){
    const {t,d}=fromElement(el);if(!t||!d||!safe(d))return error('准确交付来源不可读。');ensure(t);const state=D.eDeliveryState(t,d),previous=D.eReviewOf(t,d);
    if(state.reviewUnavailable|| (correct?!previous:!state.canReview))return error(correct?'没有可更正的准确验收记录。':state.reason||'尚不能验收。');
    const guard=D.eGuard(t,correct?'correct':'review');if(!guard.ok)return error(guard.error);
    const choice=el.dataset.decision||'accepted',decision=['accepted','supplement','rejected'].includes(choice)?choice:'accepted';
    D.openModal({title:correct?'追加验收更正':'记录本份交付的验收结论',description:`${d.title} · 交付 v${d.version}。确认人按实际操作者记录；负责人和执行者另列。`,form:correct?'e-review-correct':'e-review',wide:true,submitLabel:correct?'追加更正记录':'确认验收结论',body:identity(t,d)+transactionFields(t)+hidden('previousReviewId',previous?.id||'')+basisHTML(t,d)+
      select('decision','本份结论',option('accepted','通过本份',decision==='accepted')+option('supplement','要求补充',decision==='supplement')+option('rejected','不接受',decision==='rejected'))+
      (state.reason?`<p class="e-note">${h(state.reason)}</p>`:'')+field('reason','验收说明（通过可空；补充/不接受必填）','',3)+
      select('completeTask','本地Task处理',option('no','仅记录本份结论，不完成Task',!state.canComplete||decision!=='accepted')+option('yes','本份通过并完成Task（仅当前轮完整最终交付）',state.canComplete&&decision==='accepted'))+
      (correct?field('correctionReason','更正原因（必填）','',3)+select('stateEffect','更正对本地状态的影响',option('keep','保留现有Task状态')+option('reopen','明确重新推进原要求（不表示外部已重新开始）')):'')+
      check('supplementAndSend','若要求补充，同时按原交接向同一执行者发送缺口（发送状态另记）')+`<p class="form-hint">阶段成果、旧轮、缺件或依据未核实不能完成Task。验收不会自动结束Case/项目、发布知识或更新目标。</p>`});
  }
  function review(data,correct){
    const t=D.eTask(str(data,'taskId')),d=t&&delivery(t,str(data,'deliveryId'),str(data,'deliveryVersion'));if(!t||!d||!safe(d))return error('准确交付来源不可读。');ensure(t);
    const decision=str(data,'decision'),reason=str(data,'reason'),complete=yes(data,'completeTask'),state=D.eDeliveryState(t,d),basis=D.eDeliveryBasis(t,d),previous=D.eReviewOf(t,d),correctionReason=str(data,'correctionReason'),reopen=str(data,'stateEffect')==='reopen';
    const reviewFingerprint=JSON.stringify({delivery:key(d),decision,reason,complete,previous:str(data,'previousReviewId'),correctionReason,reopen,send:yes(data,'supplementAndSend')});
    if(t.e.operations[str(data,'operationId')])return D.eFinish(D.eTransact(t,{operationId:str(data,'operationId'),kind:correct?'review-correction':'review',scope:'local',fingerprint:reviewFingerprint},()=>({ok:false,error:'原操作结果不存在，未重建验收事实。'})),'原验收操作已经处理。',{tab:'delivery'});
    if(!['accepted','supplement','rejected'].includes(decision))return error('请选择明确验收结论。');
    if(decision!=='accepted'&&!reason||correct&&!correctionReason)return error('补充、不接受和更正必须填写原因。');
    if(state.reviewUnavailable)return error('最新准确验收记录来源不可读，原填写保留，未新增替代结论。');
    if(!state.received)return error('请先接收这份准确材料，通知或摘要不代表已收到原件。');
    if(decision==='accepted'&&(!basis.ok||!state.fullyPreserved))return error(state.reason||'关键材料或准确依据未完整核实，不能完整通过。');
    if(complete&&(decision!=='accepted'||!state.canComplete))return error('这份交付不能完成当前Task；请选择仅记录本份结论。');
    if(correct&&(!previous||previous.id!==str(data,'previousReviewId')))return error('准确验收结论已有变化，原填写保留，请重新核对。');
    if(!correct&&previous&&previous.id!==str(data,'previousReviewId'))return error('本份结论已有变化，请重新核对或追加更正。');
    if(!correct&&previous)return error('本份已有验收结论，请通过追加更正保留原结论。');
    if(reopen&&(!correct||!D.tCanNewWork(t)||state.late&&!(basis.handoff?.id===t.e.activeHandoffId&&D.eLife(t,basis.handoff)?.external==='completed')||!basis.ok))return error('重新推进原要求须恢复相关父事项并核实当前准确委托；旧轮结论不能重开当前Task。');
    if(yes(data,'supplementAndSend')&&(decision!=='supplement'||!basis.handoff))return error('一并发送只适用于有准确原交接的原要求补交。');
    const out=D.eTransact(t,{operationId:str(data,'operationId'),kind:correct?'review-correction':'review',scope:correct?'correct':'review',expectedRevision:str(data,'baseRevision'),fingerprint:reviewFingerprint,text:correct?'追加准确交付验收更正':'记录准确交付验收结论',detail:{kind:'delivery',id:t.id,deliveryId:d.id,version:d.version}},target=>{
      const record={id:D.eUid('review'),deliveryId:d.id,deliveryVersion:d.version,handoffId:basis.handoff?.id||null,basis:clone(basis.binding?.basis||d.basis||(basis.handoff?{kind:'handoff',handoffId:basis.handoff.id}:null)),decision,reason,actor:D.eActor(),at:D.eNow(),completeTask:complete,supersedesReviewId:correct?previous.id:null,correctionReason:correct?correctionReason:null,stateEffect:reopen?'reopen':'keep',workspaceId:D.state.workspace.id};
      target.reviews.push(record);d.review=decision==='accepted'?'accepted':decision;d.reviewReason=reason;
      if(complete){target.status='done';target.completedAt=D.eNow();const life=basis.handoff&&D.eLife(target,basis.handoff);if(life)life.external='completed';}
      else if(reopen){target.status=decision==='accepted'?'review':'changes';target.completedAt=null;}
      else if(!D.tEnded(target)&&!state.late&&basis.handoff?.id===target.e.activeHandoffId&&decision!=='accepted')target.status='changes';
      let send=null;if(decision==='supplement'){
        const gap={id:D.eUid('gap'),deliveryId:d.id,deliveryVersion:d.version,handoffId:basis.handoff?.id||null,basis:clone(record.basis),reason,actor:D.eActor(),at:D.eNow(),reviewId:record.id,workspaceId:D.state.workspace.id};target.e.supplements.push(gap);
        if(yes(data,'supplementAndSend')){const prepared=D.ePrepareSupplement?.(target,basis.handoff,{reason,deliveryId:d.id,deliveryVersion:d.version,operationId:str(data,'operationId')+'-send',expectedRevision:target.e.revision});if(!prepared||prepared.ok===false)return {ok:false,error:prepared?.error||'原补交发送入口不可用，原填写仍保留。'};gap.intentId=prepared.intentId;send=prepared;}
      }
      return {reviewId:record.id,send};
    });return D.eFinish(out,out.send?'补充结论已记录；发送结果单独保留，可从待送达请求续办。':correct?'已追加更正，原验收记录继续保留。':'本份验收结论已保存。',{tab:'delivery'});
  }
  document.addEventListener('change',event=>{const form=event.target.form;if(['e-review','e-review-correct'].includes(form?.dataset.form)&&event.target.name==='decision'&&event.target.value!=='accepted'){const complete=form.elements.namedItem('completeTask');if(complete)complete.value='no';}});
  D.eInstallDelivery=function(){
    D.actions['e-sim-submit']=e=>openSubmit(e,false);D.actions['e-import-delivery']=e=>openSubmit(e,true);
    D.forms['e-sim-submit']=d=>submit(d,false);D.forms['e-import-delivery']=d=>submit(d,true);
    D.actions['e-receive']=e=>{const t=taskOf(e),out=D.eReceive(t);return D.eFinish(out,out.empty?'暂无新记录；上次成功接收时间未改变。':`已接收${out.received||0}份交付${out.partial?'；'+out.partial+'份仍有缺件，可按项补收':''}${out.skipped?'；另有记录待核对':''}。`,{tab:out.received?'delivery':'dispatch'});};
    D.actions['e-receive-retry']=e=>{const {t,d}=fromElement(e);if(!t||!d)return error('准确原交付不可读。');const out=D.eReceive(t,{deliveryId:d.id,deliveryVersion:d.version});return D.eFinish(out,out.partial?'成功材料继续保留，仍缺的原件可请求补交。':'这份准确交付的必要材料已完整保全。',{tab:'delivery'});};
    D.actions['e-review']=e=>reviewModal(e,false);D.actions['e-review-correct']=e=>reviewModal(e,true);D.forms['e-review']=d=>review(d,false);D.forms['e-review-correct']=d=>review(d,true);
    D.actions['e-supplement']=e=>{const {t,d}=fromElement(e);reviewModal({dataset:{...e.dataset,decision:'supplement'}},!!(t&&d&&D.eReviewOf(t,d)));};
    D.actions['e-delivery-open']=e=>{
      const {t,d}=fromElement(e);if(!t||!d||!safe(d))return D.showDetail('准确交付不可读','<p>原来源或子版本不可读，没有用其他交付代替。</p>');
      const r=D.eReceiptOf(t,d),review=D.eReviewOf(t,d);if(!r.received)return D.showDetail('尚未接收原件','<p>当前只有通知元数据，请到Task协作页接收。</p>');
      const arts=originals(d),body=arts.map(a=>{const s=r.materialStatus.find(m=>m.artifactId===a.id);return `<section class="e-artifact"><h3>${h(a.name||'原件')}</h3><p>${h(a.kind==='link'?'普通链接（未抓取）':a.kind==='file'?'附件文件':a.range==='excerpt'?'正文节选':a.range==='summary'?'正文摘要':'完整正文')} · ${h(({preserved:'本地字节已核对',partial:'仅保存节选/摘要',failed:'读取/校验失败',missing:'缺件',link:'未下载链接'})[s?.status]||'尚未接收')}</p>${['preserved','partial'].includes(s?.status)?typeof a.content==='string'?readonlyText(a.content):'<p>二进制文件不执行预览，可下载核对。</p>':s?.reason?`<p>${h(s.reason)}</p>`:''}${a.kind==='link'?`<p>${h(a.url)}</p>`:['preserved','partial'].includes(s?.status)?button('e-artifact-download','下载本地原件',t,d,`data-artifact="${h(a.id)}"`):''}</section>`;}).join('');
      const history=(t.reviews||[]).filter(v=>v.deliveryId===d.id&&String(v.deliveryVersion)===String(d.version)).map(v=>safe(v)?`<li>${h(({accepted:'通过',supplement:'要求补充',rejected:'不接受'})[v.decision]||'原结论')} · ${h(v.actor||'未知确认人')} · ${h(v.at||'未知时间')}${v.supersedesReviewId?' · 追加更正':''}<p>${h(v.reason||'未填写说明')}</p>${v.correctionReason?`<p>更正原因：${h(v.correctionReason)}</p>`:''}</li>`:'<li>有一份历史结论来源不可读。</li>').join('');
      const parent=d.replaces&&delivery(t,d.replaces.deliveryId,d.replaces.deliveryVersion),gap=d.gapId&&(t.e.supplements||[]).find(g=>g.id===d.gapId);
      const relation=d.replaces?`<div class="e-note"><p>本次为原成果 ${h(d.replaces.deliveryId)} · v${h(d.replaces.deliveryVersion)} 的追加更正 / 补交，原件与原结论保留。</p>${parent&&safe(parent)?button('e-delivery-compare','比较原成果与本次提交',t,d)+button('e-delivery-open','阅读原成果',t,parent):'<p>原成果准确内容不可读，未用其他版本替代。</p>'}</div>`:'';
      D.showDetail(d.title,`<p>${h(d.summary||'')} · 交付 v${h(d.version)} · ${d.kind==='stage'?'阶段成果':'最终验收交付'}</p><p>来源：${h(d.origin==='manual'?'人工导入':'外部提交 · 演示')}；外部作者 ${h(d.author||'未知')}；外部时间 ${h(d.submittedAt||'未知')}；接收人 ${h(r.receivedBy||'旧记录未知')}</p>${D.eDeliveryState(t,d).late?'<p class="e-note">历史/迟到成果，只归原轮，不覆盖当前Task。</p>':''}${basisHTML(t,d)}${relation}${gap&&safe(gap)?`<p class="e-note">回应原缺口：${h(gap.reason)}</p>`:''}${body}<details><summary>完成范围、证据与限制</summary>${[['已做',d.done],['未做',d.notDone],['证据与实际动作',d.evidence],['限制',d.limits]].map(([label,value])=>`<h3>${label}</h3><p>${h(value||'本次未提供')}</p>`).join('')}</details>${history?`<h3>验收与追加更正</h3><ol>${history}</ol>`:d.review?'<p>保留旧验收标签；原记录未提供完整确认人和时间。</p>':''}${button('e-review-task','准备外部专业审阅Task草稿',t,d)}${review?button('e-review-correct','追加更正',t,d):''}`);
    };
    D.actions['e-delivery-compare']=e=>{
      const {t,d}=fromElement(e),parent=t&&d?.replaces&&delivery(t,d.replaces.deliveryId,d.replaces.deliveryVersion);
      if(!t||!d||!parent||!safe(d)||!safe(parent))return D.showDetail('原成果比较暂不可读','<p>准确原件缺失，未使用其他版本替代。</p>');
      const left=D.eReceiptOf(t,parent),right=D.eReceiptOf(t,d);
      const readableBody=(value,r)=>originals(value).filter(a=>a.kind==='text'&&r.materialStatus.some(s=>s.artifactId===a.id&&['preserved','partial'].includes(s.status))).map(a=>a.content).join('\n\n');
      const describe=(value,r)=>originals(value).map(a=>{const state=r.materialStatus.find(s=>s.artifactId===a.id);return `<li>${h(a.name)} · ${h(a.kind)} · ${h(state?.status||'尚未接收')} ${state?.checksum?`<code>${h(state.checksum)}</code>`:''}</li>`;}).join('');
      D.showDetail('原成果与追加提交的准确比较',`<p>原交付 v${h(parent.version)} → 本次 v${h(d.version)}。这里只比较实际已接收的原件，不推断业务质量。</p>${left.received&&right.received?D.bDiff({body:readableBody(parent,left)},{body:readableBody(d,right)}):'<p>有原件尚未接收，正文比较暂不完整。</p>'}<h3>原材料</h3><ul>${describe(parent,left)}</ul><h3>本次材料</h3><ul>${describe(d,right)}</ul>${button('e-delivery-open','返回本次准确提交',t,d)}`);
    };
    D.actions['e-artifact-download']=e=>{
      const {t,d}=fromElement(e);if(!t||!d||!safe(d))return error('准确原件来源不可读。');const a=originals(d).find(a=>a.id===e.dataset.artifact),s=D.eReceiptOf(t,d).materialStatus.find(s=>s.artifactId===a?.id);if(!a||!['preserved','partial'].includes(s?.status)||!safe(a)||!bytesOf(a))return error('这份准确材料尚未保存，未下载其他版本。');
      const bytes=bytesOf(a);if(D.eHashBytes(bytes)!==s.checksum)return error('本地材料字节核对不一致，未下载替代文件。');let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));const link=document.createElement('a');link.href='data:application/octet-stream;base64,'+btoa(binary);link.download=String(a.name||'交付原件').replace(/[\\/\x00-\x1f]/g,'_');document.body.append(link);link.click();link.remove();
    };
    D.actions['e-bind-basis']=e=>{
      const {t,d}=fromElement(e);if(!t||!d||!safe(d))return error('准确交付来源不可读。');ensure(t);if(!D.eGuard(t,'correct').ok)return error(D.eGuard(t,'correct').error);
      D.openModal({title:'按依据补认交付关系',description:'只追加本次核对记录，不追改原交付、原外发事实或历史时间。',form:'e-bind-basis',wide:true,submitLabel:'记录本次核对与准确关系',body:identity(t,d)+transactionFields(t)+select('basisChoice','明确选定准确交接或本次本地依据',basisOptions(t))+field('reason','核对依据与补认原因（必填）','',4)});
    };
    D.forms['e-bind-basis']=data=>{
      const t=D.eTask(str(data,'taskId')),d=t&&delivery(t,str(data,'deliveryId'),str(data,'deliveryVersion')),reason=str(data,'reason');if(!t||!d||!safe(d))return error('准确交付来源不可读。');ensure(t);const basis=parseBasis(t,str(data,'basisChoice'));if(!basis||!reason)return error('请选择准确依据并记录本次核对原因。');
      const out=D.eTransact(t,{operationId:str(data,'operationId'),kind:'bind-basis',scope:'correct',expectedRevision:str(data,'baseRevision'),fingerprint:JSON.stringify({delivery:key(d),basisChoice:str(data,'basisChoice'),basisSnapshot:basis.snapshot||null,reason}),text:'明确补认交付准确关系（不补造历史）',detail:{kind:'delivery',id:t.id,deliveryId:d.id,version:d.version}},target=>{target.e.basisBindings[key(d)]??=[];target.e.basisBindings[key(d)].push({id:D.eUid('binding'),basis,reason,actor:D.eActor(),at:D.eNow(),workspaceId:D.state.workspace.id});return {deliveryId:d.id,deliveryVersion:d.version};});return D.eFinish(out,'本次核对关系已追加；原提交、原时间和原结论保留。',{tab:'delivery'});
    };
    D.actions['e-review-task']=e=>{
      const {t,d}=fromElement(e);if(!t||!d||!safe(d)||!D.eDeliveryState(t,d).received)return error('请先核对可读的准确交付。');
      const guard=D.eGuard(t,'new');if(!guard.ok)return error(guard.error);
      D.actions['new-task']({dataset:{case:t.caseId,project:t.projectId||''}});
      const form=document.querySelector('form[data-form="task-create"]');if(!form)return;
      const title=form.elements.namedItem('title');if(title){title.value='专业审阅：'+d.title+' · 交付 v'+d.version;title.dispatchEvent(new Event('input',{bubbles:true}));}
      const body=form.elements.namedItem('initialBody');if(body){body.value=`# 专业审阅\n\n审阅原Task ${t.id} 的准确交付 ${d.id} v${d.version}。\n\n请对照其冻结核对依据，提供专业意见、证据与限制；不直接代替负责人验收。`;body.dispatchEvent(new Event('input',{bubbles:true}));}
      const ref={kind:'delivery',taskId:t.id,deliveryId:d.id,deliveryVersion:d.version,handoffId:D.eDeliveryBasis(t,d).handoff?.id||null,workspaceId:D.state.workspace.id};const binding=form.elements.namedItem('reviewOf');if(binding)binding.value=JSON.stringify(ref);else form.append(Object.assign(document.createElement('input'),{type:'hidden',name:'reviewOf',value:JSON.stringify(ref)}));D.captureDrafts?.();D.persistPersonal?.();
    };
  };
})(window.Demo);
