(function(D){
  'use strict';
  const h=D.h,clone=v=>structuredClone(v),parse=v=>{try{return JSON.parse(v);}catch(_){return null;}};
  const refKey=r=>r?r.projectId+':'+r.version:'';
  D.pResolveTaskAgreement=ref=>{
    if(!ref)return {readable:true,ref:null,record:null};const p=D.pProject(ref.projectId);
    if(!p||!D.pBelongs(ref)||D.pSectionState(p,'agreements')==='failed')return {readable:false,ref,reason:'原项目约定暂不可读，未使用其他版本代替。'};
    const record=D.pAgreement?.(p,Number(ref.version));return record?{readable:true,ref,record,project:p}:{readable:false,ref,reason:'项目约定 v'+ref.version+' 准确版本缺失，未自动升级。'};
  };
  D.pReadTaskAgreement=data=>data.get('useProjectAgreement')?parse(String(data.get('projectAgreementVersion')||data.get('projectAgreementRef')||'')):null;
  function versions(p){if(!p||D.pSectionState(p,'agreements')==='failed')return [];const latest=D.pAgreement?.(p);if(!latest)return [];const out=[];for(let i=Number(latest.version);i>0;i--){const a=D.pAgreement(p,i);if(a)out.push({ref:{projectId:p.id,version:a.version},record:a,project:p});}return out;}
  function inner(project,selected,checked){
    const all=[...versions(project)],old=selected&&D.pResolveTaskAgreement(selected);if(selected&&!all.some(x=>refKey(x.ref)===refKey(selected)))all.push({ref:selected,record:old?.record,project:old?.project});
    if(!all.length)return '<p class="form-hint">此项目尚无可读的已保存约定；任务可独立说明要求。</p>';
    const chosen=selected||all[0]?.ref;
    return `<label class="checkbox-row"><input type="checkbox" name="useProjectAgreement" value="yes" ${checked?'checked':''}><span>引用项目共用约定的准确版本（可移除）</span></label><div class="field"><label for="p-task-agreement-version">项目约定来源</label><select id="p-task-agreement-version" name="projectAgreementVersion">${all.map(({ref,record,project:p})=>`<option value="${h(JSON.stringify(ref))}" ${refKey(ref)===refKey(chosen)?'selected':''}>${h(p?.title||'原项目暂不可读')} · 约定 v${h(ref.version)}${!record?' · 准确版本缺失':!record.text?' · 已清空':''}</option>`).join('')}</select></div><p class="form-hint">选择固定版，仅作为本任务参考；不表示协作者已接受或已云发布。改变所属项目后原选择仍保留，请核对是否明确改用新项目约定。</p>`;
  }
  D.pTaskAgreementFields=(project,task,creating=false)=>{
    const current=project&&D.pSectionState(project,'agreements')==='ready'?D.pAgreement?.(project):null,selected=task?task.projectAgreementRef||null:current?.text?{projectId:project.id,version:current.version}:null,checked=task?!!task.projectAgreementRef:!!selected;
    return `<input type="hidden" name="projectAgreementRef" value="${h(selected?JSON.stringify(selected):'')}"><fieldset class="tx-context-picker"><legend>项目共用约定 <span class="muted small">可选</span></legend><div id="p-task-agreement-fields">${inner(project,selected,checked)}</div></fieldset>`;
  };
  D.pSyncTaskAgreement=(form,restored)=>{
    const region=form?.querySelector('#p-task-agreement-fields');if(!region)return;const p=D.pProject(form.querySelector('[name=projectId]')?.value),select=form.querySelector('[name=projectAgreementVersion]'),checkbox=form.querySelector('[name=useProjectAgreement]');
    const selected=parse(restored?.projectAgreementVersion||select?.value||''),cur=p&&D.pAgreement?.(p),fallback=cur?.text?{projectId:p.id,version:cur.version}:null;
    const checked=restored&&Object.hasOwn(restored,'useProjectAgreement::yes')?!!restored['useProjectAgreement::yes']:checkbox?checkbox.checked:!!fallback;
    region.innerHTML=inner(p,selected||fallback,checked);
  };
  D.pRestoreTaskAgreement=(form,values)=>{if(form.dataset.form==='task-create')D.pSyncTaskAgreement(form,values);};
  D.pTaskAgreementHTML=task=>{
    const ref=task.projectAgreementRef;if(!ref){const p=D.pProject(task.projectId),a=p&&D.pSectionState(p,'agreements')==='ready'&&D.pAgreement?.(p);return a?'<section class="card tx-versions-card"><div class="card-body"><strong>此任务未引用项目约定</strong><p class="form-hint">项目约定不会自动进入已有说明书；需要采用时编辑说明书并明确选择。</p></div></section>':'';}const resolved=D.pResolveTaskAgreement(ref),latest=resolved.project&&D.pAgreement(resolved.project);
    return `<section class="card tx-versions-card"><div class="card-header"><h2 class="card-title">项目约定参考</h2><span class="badge badge-gray">准确 v${h(ref.version)}</span></div><div class="card-body">${resolved.readable?`<button class="text-link" data-action="p-task-agreement-open" data-id="${h(task.id)}">${h(resolved.project.title)} · 约定 v${h(ref.version)}</button>${latest&&Number(latest.version)>Number(ref.version)?'<p class="callout callout-amber">约定已有新版；本任务仍保留原准确版本。需要采用时编辑说明书并明确选择。</p>':''}`:`<p class="callout callout-amber">${h(resolved.reason)}</p>`}<p class="form-hint">项目归属与约定参考分别记录；历史外发继续使用交接时的要求。</p></div></section>`;
  };
  D.actions['p-task-agreement-open']=el=>{const task=D.findTask(el.dataset.id),resolved=D.pResolveTaskAgreement(task?.projectAgreementRef);if(!task||!D.homeTaskInSpace(task)||!resolved.record)return D.showDetail('项目约定准确版本暂不可读',`<p>${h(resolved.reason||'原引用未保存')}</p>`);D.pOpenRecord(resolved.project,{kind:'agreement',version:resolved.record.version});};
  D.pSavedAgreementHTML=ref=>{if(!ref)return '<p class="muted small">此版本未采用项目约定。</p>';const r=D.pResolveTaskAgreement(ref);return `<section class="tx-detail-section"><h3>当时的项目约定 · 准确 v${h(ref.version)}</h3>${r.record?`<p class="doc-copy">${h(r.record.text||'此版本已清空')}</p>`:`<p class="callout callout-amber">${h(r.reason)}</p>`}</section>`;};
  D.pDispatchAgreementHTML=task=>{const ref=task.projectAgreementRef;if(!ref)return '';const r=D.pResolveTaskAgreement(ref);return `<div class="callout callout-purple"><strong>本次交接：项目约定 v${h(ref.version)}</strong><p>${h(r.record?.text||r.reason)}</p><p class="small muted">准确文本随本次说明书交接快照保留；这不发布项目页面或开通云端访问权限。</p></div>`;};
  D.pDispatchAgreementSnapshot=task=>{const r=D.pResolveTaskAgreement(task.projectAgreementRef);return r.record?{projectId:r.project.id,version:r.record.version,text:r.record.text,refs:clone(r.record.refs||[]),actor:r.record.actor||null,at:r.record.at||null}:null;};
  D.pSnapshotReadable=(snapshot,task)=>{if(!snapshot||!D.pBelongs(snapshot)||!D.homeTaskInSpace(task))return false;const source=snapshot.projectId&&D.state.projects.find(p=>p.id===snapshot.projectId);return !source||(D.pBelongs(source)&&D.pParent(source).status!=='foreign'&&source.caseId===task.caseId);};
  D.pInstallGuards=()=>{
    const foreignDispatch=task=>{const d=task?.dispatches?.slice(-1)[0];return d&&!D.pBelongs(d);};
    for(const table of [D.actions,D.forms])for(const name of ['task-cloud-claim','task-cloud-deliver','task-cloud-delivery','task-pull','task-review'])if(table[name]){const original=table[name];table[name]=function(arg,...rest){const id=arg?.get?arg.get('taskId'):arg?.dataset?.id,task=D.findTask(id);if(task&&(!D.homeTaskInSpace(task)||foreignDispatch(task)))return D.error('原任务或本次外发记录不在可读空间，未处理其他来源。');return original.call(this,arg,...rest);};}
    const newTask=D.actions['new-task'];D.actions['new-task']=el=>{const projectId=el?.dataset?.project;if(projectId){const p=D.pProject(projectId);if(!D.pWritable(p,'new-work'))return D.pDenied(p);}return newTask(el);};
    const create=D.forms['task-create'];D.forms['task-create']=(data,...rest)=>{
      const pid=String(data.get('projectId')||''),p=pid&&D.pProject(pid);if(pid&&(!p||p.caseId!==data.get('caseId')||!D.pWritable(p,'new-work')))return D.pDenied(p);
      const ref=D.pReadTaskAgreement(data);if(data.get('useProjectAgreement')){const r=D.pResolveTaskAgreement(ref);if(!ref||!r.readable||r.project.caseId!==data.get('caseId'))return D.error('项目约定准确来源不可读或不属于当前Case，未改用其他版本。');}
      return create(data,...rest);
    };
    const brief=D.forms['task-brief'];D.forms['task-brief']=(data,...rest)=>{const task=D.findTask(data.get('taskId'));if(!task||!D.homeTaskInSpace(task))return D.error('当前任务不可读。');const ref=D.pReadTaskAgreement(data),r=D.pResolveTaskAgreement(ref);if(data.get('useProjectAgreement')&&(!ref||!r.readable||r.project.caseId!==task.caseId))return D.error('项目约定准确来源不可读或跨Case，原说明书未改变。');return brief(data,...rest);};
    const dispatch=D.forms['dispatch-task'];D.forms['dispatch-task']=(data,...rest)=>{const task=D.findTask(data.get('taskId'));if(task?.projectAgreementRef&&!D.pResolveTaskAgreement(task.projectAgreementRef).readable)return D.error('所引用的项目约定准确版本不可读，请核对后再交接，未切换到新版。');return dispatch(data,...rest);};
  };
  document.addEventListener('change',event=>{if(!event.target.matches('[data-task-case-select],[data-task-project-select]'))return;const form=event.target.form;D.pSyncTaskAgreement(form);D.captureDrafts();D.persistPersonal();});
})(window.Demo);
