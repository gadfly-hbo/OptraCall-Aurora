(function(D){
  'use strict';
  const h=D.h,clone=v=>v==null?v:structuredClone(v);
  D.bInitialDraft=form=>{
    const current=()=>({contextRefs:[...form.querySelectorAll('[name=contextAsset]:checked')].map(x=>({assetId:x.value,version:Number(form.elements.namedItem('contextVersion-'+x.value)?.value)})),projectAgreementRef:D.pReadTaskAgreement(new FormData(form)),decisionRef:(()=>{try{return JSON.parse(form.elements.namedItem('decisionRef')?.value||'null');}catch(_){return null;}})(),inputRefs:[]});
    return {taskId:'',body:form.elements.namedItem('initialBody')?.value||'',...current()};
  };
  D.bMountCreate=form=>{
    if(!form||form.dataset.form!=='task-create')return;
    const referenceDraft=form.querySelector('[data-b-reference-picker]')?D.bReadDraftFields(form,form._bRefPayload||{}):D.bInitialDraft(form);
    let body=form.elements.namedItem('initialBody');
    if(!body){const old=form.elements.namedItem('background'),value=old?.value||'';const section=document.createElement('div');section.className='field';section.innerHTML='<label for="b-create-body">任务说明书 · 可稍后编写</label><textarea id="b-create-body" name="initialBody" rows="7">'+h(value?'# 背景与目的\n\n'+value:'')+'</textarea><p class="form-hint">可以直接粘贴完整Markdown。仅保存本地v1，不表示已具备外发条件。</p>';old?.closest('.field')?.before(section);body=section.querySelector('textarea');}
    for(const key of ['background','deliverables','constraints','acceptance']){const el=form.elements.namedItem(key);if(el){el.closest('.field').hidden=true;el.dataset.noDraft='';}}
    let container=form.querySelector('[data-b-create-refs]');if(!container){container=document.createElement('div');container.dataset.bCreateRefs='';const anchor=form.querySelector('[data-t-agreement]')||form.querySelector('[data-t-context]');(anchor?.parentNode||form.querySelector('details[data-t-create-details]')||form).insertBefore(container,anchor||null);form.querySelector('[data-t-agreement]')?.remove();form.querySelector('[data-t-context]')?.remove();form.querySelector('[name=decisionChoice]')?.closest('.field')?.remove();form.querySelector('[data-t-decision-warning]')?.remove();}
    const temp={id:'',caseId:form.elements.namedItem('caseId')?.value,projectId:form.elements.namedItem('projectId')?.value},draft=referenceDraft;
    if(temp.projectId!==form.dataset.bLastProject&&!draft.projectAgreementRef&&form.dataset.bAgreementEdited!=='yes'){const p=D.pProject(temp.projectId),a=p&&D.pAgreement(p);if(a?.text)draft.projectAgreementRef={projectId:p.id,version:a.version};}form.dataset.bLastProject=temp.projectId||'';
    D.bMountCreateRefs?.(form,temp,draft);body.dataset.bSource=body.dataset.bSource||temp.caseId||'';
  };
  D.bRestoreCreate=(form,values)=>{
    if(form.dataset.form!=='task-create')return;if(values&&Object.keys(values).some(k=>k==='projectAgreementVersion'||k.startsWith('useProjectAgreement')))form.dataset.bAgreementEdited='yes';D.bMountCreate(form);
    if(values&&Object.hasOwn(values,'initialBody')){form.elements.namedItem('initialBody').value=values.initialBody;form.elements.namedItem('initialBody').dataset.bEdited='yes';}
    D.bRestoreCreateRefs?.(form,values||{});
  };
  D.bReviewBasis=(t,delivery)=>{const v=delivery.briefVersion;if(!v)return '<div class="callout callout-amber">本份交付未记录准确说明书版本，原验收依据待核对；未使用当前正文替代。</div>';const ds=(t.dispatches||[]).filter(d=>Number(d.briefVersion)===Number(v)),last=ds.at(-1);let body=null,note='';if(last){if(!D.tReadableTree(last))return '<div class="callout callout-amber">原交接准确来源不可读，未使用较早或当前正文替代。</div>';body=typeof last.body==='string'?last.body:D.bBodyFromLegacy(last.brief);if(ds.some(d=>!D.tReadableTree(d)||(typeof d.body==='string'?d.body:D.bBodyFromLegacy(d.brief))!==body))return '<div class="callout callout-amber">同版存在不同交接记录，当前交付尚未明确对应关系，验收依据需核对。</div>';}else{const state=D.bVersionState(t,v);body=state.status==='ready'?state.record.body:null;note='原交接记录未关联；以下只读准确保存版。';}return body==null?'<div class="callout callout-amber">准确说明书正文未保存，未使用当前正文替代。</div>':'<div class="callout callout-purple"><strong>验收依据 · 准确说明书 v'+h(v)+'</strong><p>'+h(note)+'</p><details><summary>查看当时工作要求</summary>'+D.bMarkdown(body,{prefix:'b-review-'})+'</details></div>';};
  D.bInstall=()=>{
    D.bEnsure();D.bInstallAssetReaders?.();
    const requirement=D.tRequirementsReadable;
    D.tRequirementsReadable=record=>record?.briefBook&&D.bTask(record.id)===record?D.bVersionState(record).status==='ready':typeof record?.body==='string'?D.tReadableTree(record):requirement(record);
    D.tCanEditBrief=t=>D.bCanEdit(t);
    const supplement=D.tCanSupplement;D.tCanSupplement=t=>{if(!supplement(t))return false;const d=t.dispatches.at(-1),r=D.bVersion(t),body=typeof d.body==='string'?d.body:D.bBodyFromLegacy(d.brief);return body===r?.body&&(!Object.hasOwn(d,'inputRefs')?!r.inputRefs?.length:JSON.stringify(d.inputRefs||[])===JSON.stringify(r.inputRefs||[]))&&(!Object.hasOwn(d,'decisionRef')?!!r.legacy:JSON.stringify(d.decisionRef||null)===JSON.stringify(r.decisionRef||null));};
    const canSend=D.tCanDispatch;D.tCanDispatch=t=>canSend(t)&&!!D.bVersion(t)?.body?.trim()&&(!D.bValidateRefs||D.bValidateRefs(t,D.bVersion(t)).ok);
    const summary=D.tSummary;D.tSummary=t=>{const r=t?.briefBook&&D.bVersion(t);return r&&D.bVersionState(t).status==='ready'?(t.summary||D.bLegacyFromBody(r.body).background||''):t?.briefBook?'':summary(t);};
    const beforePaint=D.beforePaint;D.beforePaint=()=>{D.bCaptureEditor();beforePaint();};
    const restore=D.restoreDrafts;D.restoreDrafts=()=>{restore();document.querySelectorAll('form[data-form=task-create]').forEach(form=>{const note=form.dataset.draftKey&&D.state.personal.drafts[form.dataset.draftKey];D.bRestoreCreate(form,note?.values);});};
    const newTask=D.actions['new-task'];D.actions['new-task']=el=>{newTask(el);D.bMountCreate(document.querySelector('form[data-form=task-create]'));};
    const sync=D.tSyncCreateSource;D.tSyncCreateSource=(form,options={})=>{
      const body=form?.elements.namedItem('initialBody'),oldCase=body?.dataset.bSource,value=body?.value,edited=body?.dataset.bEdited==='yes';sync(form,options);
      if(form?.dataset.form==='task-create'){D.bMountCreate(form);const field=form.elements.namedItem('initialBody'),caseId=form.elements.namedItem('caseId')?.value,c=D.cCase(caseId);if(field&&!edited&&oldCase!==caseId&&!options.restoring)field.value=c?.description?'# 背景与目的\n\n'+c.description:'';else if(field&&value!=null)field.value=value;if(field)field.dataset.bSource=caseId||'';}
    };
    const create=D.forms['task-create'];D.forms['task-create']=(data,...rest)=>{
      const draft=D.bReadDraftFields?.(data,{contextRefs:[],projectAgreementRef:null,decisionRef:(()=>{try{return JSON.parse(data.get('decisionRef')||'null');}catch(_){return null;}})(),inputRefs:[]});
      if(draft){const temp={id:'',caseId:String(data.get('caseId')||''),projectId:String(data.get('projectId')||'')};const check=D.bValidateRefs?.(temp,draft);if(check&&!check.ok)return D.error(check.error);data.set('decisionRef',draft.decisionRef?JSON.stringify(draft.decisionRef):'');}
      if(data.has('initialBody'))for(const [k,v]of Object.entries(D.bLegacyFromBody(String(data.get('initialBody')||''))))data.set(k,v);
      return create(data,...rest);
    };
    const followup=D.forms['t-followup'];D.forms['t-followup']=(data,...rest)=>{const original=D.bTask(data.get('taskId')),state=original&&D.bVersionState(original),result=followup(data,...rest),form=document.querySelector('form[data-form=task-create]');if(form&&data.get('copyRequirements')&&state?.status==='ready'&&!form.querySelector('.draft-note')){D.bMountCreate(form);form.elements.namedItem('initialBody').value=state.record.body;form.elements.namedItem('initialBody').dataset.bEdited='yes';D.bMountCreateRefs(form,{id:'',caseId:form.elements.namedItem('caseId')?.value||'',projectId:form.elements.namedItem('projectId')?.value||''},D.bPayload(state.record));D.captureDrafts();D.persistPersonal();}return result;};
    D.actions['task-edit-brief']=el=>D.actions['b-edit'](el);
    D.forms['task-brief']=()=>D.error('说明书已使用完整文档编辑，请从当前任务重新打开；旧表单未覆盖保存版。');
    D.actions['task-brief-version']=el=>D.actions['b-version']({dataset:{id:el.dataset.id,version:el.dataset.version}});
    D.actions['task-asset-detail']=el=>{const t=D.bTask(el.dataset.id);if(t)D.bOpenReference(t,{assetId:el.dataset.asset,version:Number(el.dataset.version)},{kind:'asset'});};
    const exact=D.homeOpenExactDetail;D.homeOpenExactDetail=(detail,...rest)=>detail?.kind==='brief'?D.actions['b-version']({dataset:{id:detail.id,version:String(detail.version)}}):exact(detail,...rest);
    const assistant=D.actions['task-assistant'];D.actions['task-assistant']=el=>{const t=D.bTask(el.dataset.id);return D.bCanEdit(t)?D.actions['b-assistant']({dataset:{id:t.id,mode:'full'}}):assistant(el);};
    D.bAssistantChat=(prompt,t)=>D.actions['b-assistant']({dataset:{id:t.id,mode:/检查|审查|矛盾|缺项/.test(prompt)?'check':/选段|这一段/.test(prompt)?'selection':'full',prompt}});
    D.actions['assistant-apply']=()=>{const p=D.ui.assistantProposal,t=p&&D.bTask(p.taskId);if(!t||typeof p.body!=='string')return D.error('这条旧建议不能直接改写保存版，请基于当前编辑稿重新准备建议。');const out=D.bApplyProposal(t,p);if(!out?.ok)return D.error(out?.error||'建议基准已变化，旧建议仍可阅读。');D.ui.assistantProposal=null;if(window.innerWidth<=600)D.ui.assistant=false;D.ui.briefEditingTask=t.id;D.ui.taskTab='brief';D.closeModal();D.persistPersonal();D.render();D.toast('建议已进入编辑草稿，尚未保存新版本或外发。');};
    const applyProposal=D.actions['b-apply-proposal'];D.actions['b-apply-proposal']=el=>{const t=D.bTask(el.dataset.id),before=t&&D.bDraft(t,false)?.revision,result=applyProposal(el),after=t&&D.bDraft(t,false)?.revision;if(window.innerWidth<=600&&after!==before){D.ui.assistant=false;D.render();requestAnimationFrame(()=>document.querySelector('form[data-form=b-save] [name=body]')?.focus());}return result;};
    const dispatchAction=D.actions['dispatch-task'];D.actions['dispatch-task']=el=>{const result=dispatchAction(el),t=D.bTask(el.dataset.id),r=t&&D.bVersion(t),form=document.querySelector('form[data-form=dispatch-task]');if(form&&r){const preview=form.querySelector('.tx-dispatch-preview');if(preview)preview.innerHTML='<span class="badge badge-purple">本次采用保存版 v'+h(r.version)+'</span>'+D.bMarkdown(r.body,{prefix:'b-dispatch-preview-'});if(D.bDirty(t)){const note=document.createElement('p');note.className='callout callout-amber';note.textContent='存在未保存编辑稿。本次仅交接已保存版本，不包含未保存修改。';form.querySelector('.modal-body')?.prepend(note);}}return result;};
    const dispatch=D.forms['dispatch-task'];D.forms['dispatch-task']=(data,...rest)=>{const t=D.bTask(data.get('taskId')),before=t?.dispatches?.length||0,result=dispatch(data,...rest);if(t&&(t.dispatches?.length||0)>before){const d=t.dispatches.at(-1),r=D.bVersion(t,d.briefVersion);if(r){d.body=r.body;d.inputRefs=clone(r.inputRefs||[]);d.decisionRef=clone(r.decisionRef||null);}D.save();}return result;};
    const oldOpen=D.tOpenDispatch;D.tOpenDispatch=(t,id)=>{const d=t?.dispatches?.find(x=>x.id===id);if(!d||!D.tReadableTree(d))return D.showDetail('原交接准确内容暂不可读','<p>原交接或嵌套来源不可读，未读取当前版代替。</p>');const body=typeof d.body==='string'?d.body:D.bBodyFromLegacy(d.brief);if(body==null)return oldOpen(t,id);D.showDetail('外发交接 · 准确说明书 v'+d.briefVersion,`<p class="small muted">${h(d.executor||'原执行者未知')} · ${h(d.channel||'原渠道未知')} · ${h(D.tTime(d.at))}</p>${D.bMarkdown(body,{prefix:'b-handoff-'})}${D.bReferenceHTML?.(t,d,{editable:false})||''}<p class="form-hint">本次交接快照保持原样，当前版本修订不追改。</p>`);};
    const reset=D.forms['reset-demo'];D.forms['reset-demo']=(...args)=>{D.ui.briefEditingTask=null;D.ui.briefError=null;D.ui.briefProposal=null;D.ui.briefProposals={};D.ui.briefLastBackup=null;D.ui.briefVersionLimit=5;return reset(...args);};
    const knowledge=D.views.knowledge;D.views.knowledge=(...args)=>{const all=D.state.assets;try{D.state.assets=all.filter(D.inHomeWorkspace).map(asset=>D.bKnowledgeViewAsset(asset));return knowledge(...args);}finally{D.state.assets=all;}};
    D.bInstallKnowledgeReaders?.();
    D.bEnsure();
  };
  document.addEventListener('input',event=>{if(event.target.form?.dataset.form==='b-save')D.bCaptureEditor(event.target.form);if(event.target.name==='initialBody')event.target.dataset.bEdited='yes';},true);
  document.addEventListener('change',event=>{if(event.target.form?.dataset.form==='b-save')D.bCaptureEditor(event.target.form);if(event.target.form?.dataset.form==='task-create'&&['useProjectAgreement','projectAgreementVersion'].includes(event.target.name))event.target.form.dataset.bAgreementEdited='yes';},true);
  window.addEventListener('pagehide',()=>{D.bCaptureEditor();D.persistPersonal();});
})(window.Demo);
