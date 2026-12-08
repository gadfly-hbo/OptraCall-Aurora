(function (D) {
  'use strict';
  const h = D.h, clone = value => value == null ? value : structuredClone(value);
  const str = (data, key) => String(data.get(key) ?? '').trim();
  const parse = value => { try { return value ? JSON.parse(value) : null; } catch (_) { return null; } };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const uid = prefix => D.tUid(prefix), now = () => D.tNow();
  const belongs = value => !!value && D.inHomeWorkspace(value);
  const hidden = (name, value) => `<input type="hidden" name="${h(name)}" value="${h(value ?? '')}">`;
  const field = (name, label, value = '', options = {}) => `<div class="field"><label for="tx-${h(name)}">${h(label)}</label>${options.rows ? `<textarea id="tx-${h(name)}" name="${h(name)}" rows="${options.rows}">${h(value)}</textarea>` : `<input id="tx-${h(name)}" name="${h(name)}" type="${options.type || 'text'}" value="${h(value)}" ${options.required ? 'required' : ''} ${options.type === 'date' ? '' : 'maxlength="240"'}>`}${options.hint ? `<p class="form-hint">${h(options.hint)}</p>` : ''}</div>`;
  const priorityField = value => `<div class="field"><label for="tx-priority">管理优先级</label><select id="tx-priority" name="priority">${[['high', '高'], ['normal', '普通'], ['low', '低']].map(([id, text]) => `<option value="${id}" ${value === id ? 'selected' : ''}>${text}</option>`).join('')}</select><p class="form-hint">用于本地管理排序，不改变外部承诺。</p></div>`;
  function validDate(value) {
    if (!value) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
  }
  function source(caseId, projectId) {
    const cs = D.cReadState(caseId), c = cs.status === 'ready' ? cs.item : null;
    const ps = projectId ? D.pReadState(projectId) : null, p = ps?.status === 'ready' && ps.item.caseId === caseId ? ps.item : null;
    return { c, p, cs, ps, valid: !!c && D.cWritable(c, 'new-work') && (!projectId || !!p && D.pWritable(p, 'new-work') && D.pSectionState(p, 'tasks') === 'ready') };
  }
  function cases(selected) {
    const items = D.state.cases.filter(c => belongs(c) && D.cReadState(c.id).status === 'ready');
    let html = '<option value="">请选择来源 Case</option>' + items.map(c => `<option value="${h(c.id)}" ${selected === c.id ? 'selected' : ''}>${h(c.title)}${c.status === 'closed' ? ' · 已结束，保存前需重新推进' : ''}</option>`).join('');
    if (selected && !items.some(c => c.id === selected)) html += `<option value="${h(selected)}" selected>原来源 Case 暂不可读，请核对</option>`;
    return html;
  }
  function projects(caseId, selected) {
    const items = D.state.projects.filter(p => p.caseId === caseId && belongs(p) && D.pReadState(p.id).status === 'ready');
    let html = '<option value="">不使用项目 · Case 直属</option>' + items.map(p => `<option value="${h(p.id)}" ${p.id === selected ? 'selected' : ''}>${h(p.title)}${p.status === 'closed' ? ' · 已结束' : ''}</option>`).join('');
    if (selected && !items.some(p => p.id === selected)) html += `<option value="${h(selected)}" selected>原项目暂不可读或归属待核对</option>`;
    return html;
  }
  function assetVersion(asset, version) {
    if (!asset || !belongs(asset)) return false;
    const n = Number(version), candidates = [...(asset.revisions || []), ...(asset.cloudReleases || [])].filter(v => Number(v.version) === n);
    if (candidates.some(v => !belongs(v))) return false;
    return Number(asset.version) === n || candidates.some(belongs) || Number(asset.cloudVersion) === n || !!asset.previousContent && Number(asset.version) - 1 === n;
  }
  function contextPicker(refs = []) {
    const assets = D.state.assets.filter(belongs), entries = assets.map(asset => { const ref=refs.find(ref => ref.assetId === asset.id);return { asset:ref&&!belongs(ref)?null:asset, ref }; });
    refs.filter(ref => !assets.some(asset => asset.id === ref.assetId)).forEach(ref => entries.push({ asset: null, ref }));
    return `<fieldset class="tx-context-picker" data-t-context><legend>知识引用 <span class="muted small">可选，保留准确版本</span></legend>${entries.map(({asset, ref}) => {
      const id = asset?.id || ref.assetId, versions = [...new Set([asset?.version, asset?.cloudVersion, ...(asset?.revisions || []).filter(belongs).map(v => v.version), ...(asset?.cloudReleases || []).filter(belongs).map(v => v.version), ref?.version].filter(v => Number.isInteger(Number(v)) && Number(v) > 0))].sort((a, b) => Number(b) - Number(a));
      const chosen = ref?.version || asset?.cloudVersion || asset?.version;
      return `<div class="tx-context-choice">${ref&&!belongs(ref)?hidden('contextBlocked-'+id,'yes'):''}<label><input type="checkbox" name="contextAsset" value="${h(id)}" ${ref ? 'checked' : ''}><span>${h(asset?.title || '原知识引用暂不可读')}<small>${h(asset?.category || '原准确版本保留；请明确取消勾选后移除')}</small></span></label><select name="contextVersion-${h(id)}" aria-label="${h(asset?.title || '原知识引用')}引用版本">${versions.map(version => `<option value="${h(version)}" ${Number(chosen) === Number(version) ? 'selected' : ''}>v${h(version)}${assetVersion(asset, version) ? '' : ' · 准确版本待核对'}</option>`).join('')}</select></div>`;
    }).join('') || '<p class="form-hint">当前没有知识资产，仍可保存轻量任务。</p>'}<p class="form-hint">准确引用不会随资料新版自动替换；云端发布与外部授权另行确认。</p></fieldset>`;
  }
  function readRefs(data) {
    const refs = [], seen = new Set();
    for (const value of data.getAll('contextAsset')) {
      const assetId = String(value), version = Number(data.get('contextVersion-' + assetId)), asset = D.findAsset(assetId);
      if (seen.has(assetId)) continue; seen.add(assetId);
      if (!Number.isInteger(version) || version < 1 || data.get('contextBlocked-'+assetId) || asset && !belongs(asset)) { D.error('知识引用不在可读空间或没有准确版本，请明确移除后重试。'); return null; }
      if (asset && [...(asset.revisions || []), ...(asset.cloudReleases || [])].some(v => Number(v.version) === version && !belongs(v))) { D.error('所选知识准确版本不可读，未使用其他版本代替。'); return null; }
      refs.push({ assetId, version });
    }
    return refs;
  }
  function defaults(caseId, projectId) {
    const s = source(caseId, projectId);
    return { owner: s.p?.owner || s.c?.owner || D.tActor(), background: s.c?.description || '' };
  }
  function decisionNotice(form) {
    const box = form.querySelector('[data-t-decision-warning]'); if (!box) return;
    const original = parse(form.querySelector('[name=decisionOriginRef]')?.value), chosen = form.querySelector('[name=decisionChoice]')?.value;
    const input = form.querySelector('[name=decisionRef]');
    if (!original) { box.innerHTML = ''; if (input) input.value = ''; return; }
    if (input) input.value = chosen === 'remove' ? '' : JSON.stringify(original);
    if (chosen === 'remove') { box.innerHTML = '<p class="form-hint">已明确移除决定依据，原决定不会被改写。</p>'; return; }
    const caseId = form.querySelector('[name=caseId]')?.value, s = source(caseId, form.querySelector('[name=projectId]')?.value), check = s.c && D.cDecisionReferenceState(s.c, original);
    box.innerHTML = `<div class="callout ${check?.valid ? 'callout-purple' : 'callout-amber'}">决定依据 · 准确 v${h(original.version)}${check?.valid ? `：${h(check.version.title)}${check.changed ? '。原决定已有更正或状态变化，草稿仍固定此版，请核对。' : '。不会自动升级。'}` : '：原准确来源暂不可读或与当前 Case 不一致。请明确移除依据或返回原 Case，未静默替换。'}</div>`;
  }
  function warnings(form) {
    const caseId = form.querySelector('[name=caseId]')?.value || '', projectId = form.querySelector('[name=projectId]')?.value || '', s = source(caseId, projectId);
    const box = form.querySelector('[data-t-source-warning]');
    if (box) box.innerHTML = !caseId ? '<p class="form-hint">可以先留下未提交草稿；正式保存前需明确选择一个主 Case。</p>' : !s.valid ? '<div class="callout callout-amber">当前来源已结束、暂不可读或归属待核对。草稿继续保留，核对或恢复来源后再正式保存。</div>' : '<p class="form-hint">保存后主 Case 固定。项目可选，后续整理复用项目组织入口。</p>';
    decisionNotice(form);
    const ref = D.pReadTaskAgreement(new FormData(form)), agreementBox = form.querySelector('[data-t-agreement-warning]');
    if (agreementBox) {
      const r = ref && D.pResolveTaskAgreement(ref), latest = r?.project && D.pAgreement(r.project);
      agreementBox.innerHTML = ref && (!r?.readable || r.project?.caseId !== caseId || ref.projectId !== projectId || Number(latest?.version) > Number(ref.version)) ? `<div class="callout callout-amber">保留原项目约定 v${h(ref.version)}。${!r?.readable ? '准确版本暂不可读。' : r.project.caseId !== caseId ? '它不属于当前 Case，请明确移除或改选。' : ref.projectId !== projectId ? '当前项目归属已变化，请明确核对是否继续参考原约定。' : '约定已有新版，草稿不会自动升级。'}</div>` : '';
    }
    const title = form.querySelector('[name=title]')?.value.trim(), duplicate = form.querySelector('[data-t-duplicate]');
    if (duplicate) duplicate.textContent = title && D.state.tasks.some(t => D.homeTaskInSpace(t) && t.caseId === caseId && String(t.title).trim() === title) ? '这个 Case 已有同名任务。可以继续保存，请先确认不是重复记录。' : '';
  }
  D.tSyncCreateSource = function (form, options = {}) {
    if (form?.dataset.form !== 'task-create') return;
    const caseSelect = form.querySelector('[name=caseId]'), projectSelect = form.querySelector('[name=projectId]'); if (!caseSelect || !projectSelect) return;
    const changedCase = form.dataset.tCase !== undefined && form.dataset.tCase !== caseSelect.value;
    if (changedCase && !options.restoring) { projectSelect.innerHTML = projects(caseSelect.value, ''); projectSelect.value = ''; }
    const next = defaults(caseSelect.value, projectSelect.value);
    for (const key of ['owner', 'background']) {
      const input = form.querySelector(`[name=${key}]`); if (!input) continue;
      const prior = input.dataset.tDefault;
      if (!options.restoring && input.dataset.tEdited !== 'yes' && (prior === undefined || input.value === prior)) input.value = next[key];
      input.dataset.tDefault = next[key];
    }
    if (!options.restoring) {
      const region = form.querySelector('[data-t-agreement]');
      if (region) {
        const selected = parse(form.querySelector('[name=projectAgreementVersion]')?.value || form.querySelector('[name=projectAgreementRef]')?.value), checked = !!form.querySelector('[name=useProjectAgreement]')?.checked;
        const p = source(caseSelect.value, projectSelect.value).p;
        const preserve = selected || form.dataset.tAgreementEdited === 'yes';
        region.innerHTML = D.pTaskAgreementFields(p, preserve ? { projectAgreementRef: selected } : null, true);
        if (preserve && region.querySelector('[name=useProjectAgreement]')) region.querySelector('[name=useProjectAgreement]').checked = checked;
      }
    }
    form.dataset.tCase = caseSelect.value; form.dataset.tProject = projectSelect.value;
    warnings(form);
  };
  D.tRestoreCreateDraft = function (form, values = {}) {
    if (form?.dataset.form !== 'task-create') return;
    for (const key of ['owner', 'background']) { const input = form.querySelector(`[name=${key}]`); if (input && Object.hasOwn(values, key)) { input.value = values[key]; input.dataset.tEdited = 'yes'; } }
    if (Object.keys(values).some(k => k.startsWith('projectAgreement') || k.startsWith('useProjectAgreement'))) form.dataset.tAgreementEdited = 'yes';
    const refs = Object.entries(values).filter(([key, checked]) => key.startsWith('contextAsset::') && checked).map(([key]) => ({assetId:key.slice('contextAsset::'.length),version:Number(values['contextVersion-'+key.slice('contextAsset::'.length)])}));
    const region = form.querySelector('[data-t-context]');
    if (region && refs.length) { region.outerHTML = contextPicker(refs); }
    const details = form.querySelector('details[data-t-create-details]'); if (details && (Object.hasOwn(values, 'owner') || refs.length)) details.open = true;
    D.tSyncCreateSource(form, { restoring: true });
  };
  function openCreate(el = {}, prefill = {}) {
    const data = el.dataset || {}, requestedProject = data.project && D.pReadState(data.project), readableProject = requestedProject?.status === 'ready' ? requestedProject.item : null;
    const explicitFilter = !data.case && !data.project && D.ui.route === 'tasks' ? D.tPrefs().caseId : '';
    const caseId = data.case || readableProject?.caseId || explicitFilter || '', projectId = data.project || '', initial = defaults(caseId, projectId), s = source(caseId, projectId);
    const decisionRef = parse(data.decisionRef), followupOf = data.followupOf || '', operationId = uid('task-create');
    const brief = prefill.brief || {}, owner = Object.hasOwn(prefill, 'owner') ? prefill.owner : initial.owner;
    D.openModal({title:followupOf ? '准备关联后续任务' : '新建任务',description:'名称与明确来源即可保存轻量任务。未提交草稿不等于正式 Task，也不会外发。',form:'task-create',wide:true,submitLabel:'创建任务',body:
      hidden('operationId', operationId) + hidden('decisionRef', decisionRef ? JSON.stringify(decisionRef) : '') + hidden('decisionOriginRef', decisionRef ? JSON.stringify(decisionRef) : '') + hidden('followupOf', followupOf) + hidden('reviewOf', '') +
      `<div class="form-grid"><div class="field"><label for="tx-caseId">来源 Case <span class="muted">必选</span></label><select id="tx-caseId" name="caseId" required data-task-case-select>${cases(caseId)}</select></div><div class="field"><label for="tx-projectId">所属项目 <span class="muted">可选</span></label><select id="tx-projectId" name="projectId" data-task-project-select>${projects(caseId,projectId)}</select></div></div><div data-t-source-warning></div><button type="button" class="text-link" data-action="new-case">没有合适的 Case？轻建一个 Case</button>` +
      field('title','任务名称',prefill.title || '',{required:true,hint:'例如：核对新客流失的主要原因'}) + '<p class="form-hint" data-t-duplicate aria-live="polite"></p>' +
      (followupOf ? `<div class="callout callout-purple">关联后续：${h(D.tTask(followupOf)?.title || '原任务暂不可读')}。仅准备新草稿，原任务与完成记录保持原样。</div>` : '') +
      (decisionRef ? `<div data-t-decision-warning></div><div class="field"><label for="tx-decisionChoice">决定依据</label><select id="tx-decisionChoice" name="decisionChoice"><option value="keep">保留原准确版本，请核对来源</option><option value="remove">明确移除决定依据</option></select></div>` : '<div data-t-decision-warning></div>') +
      `<details data-t-create-details ${prefill.brief ? 'open' : ''}><summary>补充责任、日期与工作要求 <span class="muted">可稍后完善</span></summary><div class="form-grid">${field('owner','负责人',owner,{hint:'可明确清空为待指定；创建人与操作者另行记录。'})}${field('due','期望日期','',{type:'date',hint:'完整年份日期，不自动继承项目日期。'})}${priorityField('normal')}${field('type','用途标签','',{hint:'可选，不产生额外工作流。'})}</div>${field('summary','工作摘要',prefill.summary || '',{rows:2})}${field('background','背景与目的',brief.background ?? initial.background,{rows:3})}${field('deliverables','期望交付',brief.deliverables || '',{rows:2})}${field('constraints','范围与约束',brief.constraints || '',{rows:2})}${field('acceptance','验收标准',brief.acceptance || '',{rows:2})}<div data-t-agreement>${D.pTaskAgreementFields(s.p, Object.hasOwn(prefill,'projectAgreementRef') ? {projectAgreementRef:prefill.projectAgreementRef} : null,true)}</div><div data-t-agreement-warning></div>${contextPicker(prefill.contextRefs || [])}</details><p class="form-hint">仅保存本地管理记录。说明书准备、外发与验收各自确认；阅读和聊天不会改变执行状态。</p>`});
    const form = document.querySelector('form[data-form="task-create"]');
    if (form) {
      const actualCase = form.querySelector('[name=caseId]')?.value || '', actualProject = form.querySelector('[name=projectId]')?.value || '', actualDefaults = defaults(actualCase, actualProject);
      form.dataset.tCase = actualCase; form.dataset.tProject = actualProject;
      for (const key of ['owner','background']) { const input = form.querySelector(`[name=${key}]`); if (input) { input.dataset.tDefault = actualDefaults[key]; if (key === 'background' && prefill.brief) input.dataset.tEdited = 'yes'; } }
      if (Object.hasOwn(prefill, 'projectAgreementRef')) form.dataset.tAgreementEdited = 'yes';
      warnings(form); D.captureDrafts?.(); D.persistPersonal?.();
    }
  }
  D.actions['new-task'] = el => openCreate(el);
  D.forms['task-create'] = function (data) {
    if(D.state.taskSimulation?.localError||D.state.homeSimulation?.localError)return D.error('本地任务读取失败，暂不能核对任务与编号。草稿继续保留，请重试后再保存。');
    const operationId = str(data,'operationId');
    if (!operationId) return D.error('本次保存身份缺失，请重新打开草稿后保存。');
    const already = D.state.tasks.find(task => task.creationOperationId === operationId);
    if (already) { if(!D.tTask(already.id))return D.error('这次保存身份已被使用，原任务当前不可读，未重复创建。');D.closeModal(); D.go('task/' + already.id); return; }
    const title = str(data,'title'), caseId = str(data,'caseId'), projectId = str(data,'projectId'), s = source(caseId,projectId), due = validDate(str(data,'due'));
    if (!title) return D.error('请填写任务名称。');
    if (!caseId || !s.valid) return D.error('请选择可推进的明确来源 Case；如使用项目，还需核对同 Case 且已恢复的项目。未提交内容继续保留。');
    if (due === null) return D.error('期望日期需包含有效的完整年份、月份和日期。');
    const priority = str(data,'priority') || 'normal'; if (!['high','normal','low'].includes(priority)) return D.error('请选择有效的管理优先级。');
    const rawDecision = str(data,'decisionRef'), decisionRef = parse(rawDecision);
    if (rawDecision && !decisionRef) return D.error('决定依据格式不可读，请明确移除或重新选择准确来源。');
    if (decisionRef) { const check = D.cDecisionReferenceState(s.c,decisionRef); if (!belongs(decisionRef) || !check.valid) return D.error(check.reason || '决定准确来源不可读，未换用新版。'); }
    const projectAgreementRef = D.pReadTaskAgreement(data), useAgreement = !!data.get('useProjectAgreement');
    if (useAgreement) { const r = D.pResolveTaskAgreement(projectAgreementRef); if (!projectAgreementRef || !belongs(projectAgreementRef) || !r.readable || r.project.caseId !== caseId) return D.error('项目约定准确版本不可读或跨 Case，请明确移除或重新选择。'); }
    const contextRefs = readRefs(data); if (!contextRefs) return;
    const followupOf = str(data,'followupOf');
    if (followupOf) { const original = D.tTask(followupOf); if (!original || original.status !== 'done' || original.caseId !== caseId) return D.error('后续任务的原完成任务或主 Case 已变化，请回原任务核对后重新准备。'); }
    const at = now(), actor = D.tActor(), codeNumber = Math.max(0,...D.state.tasks.map(t => Number(String(t.code || '').match(/^TASK-(\d+)$/)?.[1]) || 0)) + 1;
    const task = {id:uid('task'),code:'TASK-'+String(codeNumber).padStart(3,'0'),workspaceId:D.state.workspace.id,title,caseId,projectId:projectId || null,status:'draft',owner:str(data,'owner'),executor:'',due,priority,type:str(data,'type'),summary:str(data,'summary'),createdAt:at,createdBy:actor,creator:actor,updatedAt:at,managementVersion:1,operations:{[operationId]:{kind:'create',at}},creationOperationId:operationId,briefVersion:1,brief:{background:str(data,'background'),deliverables:str(data,'deliverables'),constraints:str(data,'constraints'),acceptance:str(data,'acceptance')},contextRefs,decisionRef:clone(decisionRef),projectAgreementRef:clone(projectAgreementRef),followupOf:followupOf || null,reviewOf:data.get('reviewOf')?parse(str(data,'reviewOf')):null,deliveries:[],dispatches:[],history:[],events:[]};
    D.state.tasks.unshift(task);
    D.bOnTaskCreated?.(task,data);
    D.tEvent(task,{kind:'task-create',text:`创建任务「${title}」${followupOf ? '，关联原完成任务的后续工作' : ''}`,after:properties(task),confirmedAt:at});
    D.ui.taskTab='brief';D.closeModal();D.commit('任务已创建，说明书可以逐步完善。');D.go('task/'+task.id);
  };
  function properties(t) { return {title:t.title || '',owner:t.owner || '',due:t.due || '',priority:D.tPriority(t),type:t.type || '',summary:t.summary || ''}; }
  function taskFor(id) { const t=D.tTask(id);if(!t){D.error('原任务暂不可读，未改用其他任务。');return null;}return t; }
  function metadata(t) { return {version:Number.isInteger(t.managementVersion)&&t.managementVersion>0?t.managementVersion:1,operations:t.operations||{}}; }
  function formIdentity(t) { return hidden('taskId',t.id)+hidden('expectedVersion',metadata(t).version)+hidden('operationId',uid('task-operation')); }
  function guard(data) {
    const t=taskFor(str(data,'taskId'));if(!t)return null;
    if(D.state.taskSimulation?.localError||D.state.homeSimulation?.localError){D.error('本地任务读取失败，请重试后再保存。原记录未改变。');return null;}
    const m=metadata(t),op=str(data,'operationId');
    if(!op){D.error('本次操作身份缺失，请重新打开表单。');return null;}
    if(m.operations[op]){D.error('这次操作已经保存，未重复写入。');return null;}
    if(Number(data.get('expectedVersion'))!==m.version){D.error('任务基本记录已有变化，请重新打开表单核对。当前输入仍保留。');return null;}
    return {t,op,version:m.version};
  }
  function finish(ctx, options, message) {
    const {t,op,version}=ctx,at=now();t.managementVersion=version+1;t.operations||={};t.operations[op]={kind:options.kind,at};
    D.tEvent(t,{...options,detail:undefined,confirmedAt:at});D.closeModal();D.commit(message);
  }
  D.actions['t-edit']=el=>{
    const t=taskFor(el.dataset.id);if(!t)return;const correction=D.tEnded(t)||!D.tCanNewWork(t);
    const oldDate=t.due&&validDate(t.due)===null?`<div class="field"><label for="tx-legacyDueChoice">原日期：${h(t.due)} · 准确年份待核对</label><select id="tx-legacyDueChoice" name="legacyDueChoice"><option value="keep">保留原日期原文，不推断年份</option><option value="replace">明确改为完整日期</option><option value="clear">明确清除原日期</option></select></div>`:'';
    D.openModal({title:correction?'留痕更正任务信息':'编辑任务信息',description:'只调整本地管理属性，不改状态、执行者、已外发说明书或外部约定。主 Case 已固定，项目归属另用整理入口。',form:'t-edit',wide:true,submitLabel:correction?'保存留痕更正':'保存任务信息',body:formIdentity(t)+field('title','任务名称',t.title,{required:true})+`<div class="form-grid">${field('owner','负责人',t.owner || '',{hint:'明确留空表示待指定，不会用操作者补回。'})}${field('due','期望日期',validDate(t.due || '') || '',{type:'date',hint:oldDate?'原日期未填入完整日期框；可保留原文或明确更正。':''})}${priorityField(D.tPriority(t))}${field('type','用途标签',t.type || '')}</div>`+oldDate+field('summary','工作摘要',t.summary || '',{rows:3})+field('reason',correction?'更正理由 · 必填':'修改说明 · 可选','',{rows:3})+(correction?'<p class="form-hint">记录本次实际纠错时间与原值；原任务、父级结束状态和完成依据保持原样。</p>':'')});
  };
  D.forms['t-edit']=data=>{
    const ctx=guard(data);if(!ctx)return;const {t}=ctx,title=str(data,'title'),priority=str(data,'priority'),reason=str(data,'reason');let due=validDate(str(data,'due'));
    if(t.due&&validDate(t.due)===null){const choice=str(data,'legacyDueChoice');if(choice==='keep')due=t.due;else if(choice==='clear')due='';else if(choice!=='replace'||!due)return D.error('原日期缺少准确年份，请明确保留原文、清除或填写完整更正日期。');}
    if(!title)return D.error('请填写任务名称。');if(due===null)return D.error('请使用有效的完整年份日期。');if(!['high','normal','low'].includes(priority))return D.error('请选择有效的管理优先级。');
    if((D.tEnded(t)||!D.tCanNewWork(t))&&!reason)return D.error('任务或来源已结束、暂不可读，留痕更正需要说明理由。');
    const before=properties(t),after={title,owner:str(data,'owner'),due,priority,type:str(data,'type'),summary:str(data,'summary')};
    if(same(before,after))return D.error('任务信息没有变化，原记录保持不变。');
    Object.assign(t,after);finish(ctx,{kind:'task-properties',text:`${D.tEnded(t)||!D.tCanNewWork(t)?'留痕更正':'调整'}任务「${t.title}」的管理信息`,before,after:clone(after),reason},'已保存任务信息，外部交接保持原约定。');
  };
  for(const kind of ['terminate','restore']) {
    D.actions['t-'+kind]=el=>{
      const t=taskFor(el.dataset.id);if(!t)return;const allowed=kind==='terminate'?D.tCanTerminate(t):D.tCanRestore(t);
      if(!allowed)return D.error(kind==='terminate'?'仅从未外部交接且无线索的待完善或待外发任务可以终止。已交接的停止与确认需按外部协作规则处理。':'仅从未交接的已终止任务可恢复；Case 与所属项目需可读且已恢复。');
      D.openModal({title:kind==='terminate'?'终止本地任务':'恢复任务准备',description:kind==='terminate'?'保留 Task、说明书和全部历史。此动作不表示任何外部执行已经停止。':'恢复到待完善阶段，重新核对要求；不会自动外发或生成外部承接。',form:'t-'+kind,submitLabel:kind==='terminate'?'确认终止任务':'恢复到待完善',body:formIdentity(t)+field('reason',kind==='terminate'?'终止理由 · 必填':'恢复理由 · 必填','',{rows:4})});
    };
    D.forms['t-'+kind]=data=>{
      const ctx=guard(data);if(!ctx)return;const {t}=ctx,reason=str(data,'reason');if(!reason)return D.error('请填写'+(kind==='terminate'?'终止':'恢复')+'理由。');
      if(!(kind==='terminate'?D.tCanTerminate(t):D.tCanRestore(t)))return D.error('任务状态、外部交接线索或父级状态已有变化，本次操作未保存。');
      const before={status:t.status};t.status=kind==='terminate'?'terminated':'draft';
      finish(ctx,{kind:'task-'+kind,text:kind==='terminate'?'终止从未交接的本地任务':'恢复从未交接任务到待完善',before,after:{status:t.status},reason},kind==='terminate'?'任务已终止，原记录与历史继续保留。':'任务已恢复到待完善，尚未外发。');
    };
  }
  D.actions['t-followup']=el=>{
    const t=taskFor(el.dataset.id);if(!t)return;if(t.status!=='done')return D.error('请从已完成任务准备关联后续工作。');
    D.openModal({title:'准备后续任务草稿',description:'新需求进入独立 Task，原任务与完成事实继续保留。下一步只准备未提交表单。',form:'t-followup',submitLabel:'准备未提交草稿',body:hidden('taskId',t.id)+hidden('expectedVersion',metadata(t).version)+`<div class="callout callout-purple">关联原任务：${h(t.title)} · ${h(t.code)}</div><label class="checkbox-row"><input type="checkbox" name="copyRequirements" value="yes"><span>参考原任务当前说明书与准确知识/约定引用（可在草稿中核对、修改或移除）</span></label><p class="form-hint">不复制外发、执行者、交付、验收、日期或完成状态；决定依据不自动带入新需求。父级已结束时仍可保留草稿，保存前需先恢复来源。</p>`});
  };
  D.forms['t-followup']=data=>{
    const t=taskFor(str(data,'taskId'));if(!t)return;if(t.status!=='done'||Number(data.get('expectedVersion'))!==metadata(t).version)return D.error('原完成任务已有变化，请重新核对后准备后续草稿。');
    const copy=!!data.get('copyRequirements'),prefill={title:'后续：'+t.title};
    if(copy){
      const foreignNested=value=>!!value&&typeof value==='object'&&((!!value.workspaceId&&value.workspaceId!==D.state.workspace.id)||Object.values(value).some(foreignNested));
      if(foreignNested(t.brief)||foreignNested(t.contextRefs)||foreignNested(t.projectAgreementRef))return D.error('原说明书或准确引用含不可读来源，未复制其他空间要求；可取消参考选项，仅准备新的后续草稿。');
      prefill.brief=clone(t.brief||{});prefill.contextRefs=(t.contextRefs||[]).map(clone);prefill.projectAgreementRef=clone(t.projectAgreementRef||null);
    }
    openCreate({dataset:{case:t.caseId,project:t.projectId||'',followupOf:t.id}},prefill);D.toast?.('已准备关联后续草稿，尚未创建任务或外发。');
  };
  function history(t, limit) {
    const events=D.tHistory(t),rows=events.slice(0,limit);
    return `<p class="small muted">已显示 ${rows.length} / 共 ${events.length} 条；任务源过程完整保留，首页条数上限不截断这里。</p><div class="timeline" data-t-history="${h(t.id)}">${rows.map(e=>`<div class="tx-history-event" data-event="${h(e.id)}"><span class="tx-timeline-point"></span><div><button type="button" class="text-link" data-action="t-event" data-id="${h(t.id)}" data-event="${h(e.id)}">${h(e.text||'原过程记录')}</button><p class="small muted">${h(e.actor||'原操作者未知')} · ${h(e.at?D.tTime(e.at):e.legacyTime?'旧记录日期：'+e.legacyTime+'（准确时间未知）':'准确时间未知')} · ${e.source==='remote'?'已观察的外部事实':e.source==='legacy'?'旧记录来源':'本地管理记录'}</p>${e.occurredAt||e.receivedAt?`<p class="small muted">外部发生：${h(D.tTime(e.occurredAt))} · 本地接收：${h(D.tTime(e.receivedAt))}</p>`:''}</div></div>`).join('')||'<p class="muted">暂无可读过程。没有用当前任务属性补造历史。</p>'}</div>${events.length>limit?`<button type="button" class="btn btn-secondary" data-action="t-more-history" data-id="${h(t.id)}">继续加载过程记录</button>`:''}`;
  }
  D.actions['t-history']=el=>{const t=taskFor(el.dataset.id);if(!t)return;D.ui.taskHistoryLimit=10;D.showDetail('任务过程 · '+t.title,history(t,D.ui.taskHistoryLimit));};
  D.actions['t-more-history']=el=>{const t=taskFor(el.dataset.id);if(!t)return;D.ui.taskHistoryLimit=(D.ui.taskHistoryLimit||10)+10;D.showDetail('任务过程 · '+t.title,history(t,D.ui.taskHistoryLimit));};
  D.actions['t-event']=el=>{const t=taskFor(el.dataset.id);if(!t)return;const e=D.tHistory(t).find(e=>e.id===el.dataset.event);if(!e)return D.showDetail('原任务事件暂不可读','<p>准确源事件未找到，没有打开当前版本代替。</p>');D.tOpenEvent(t,e);};
  document.addEventListener('input',event=>{
    const input=event.target,form=input.form;if(form?.dataset.form!=='task-create')return;
    if(['owner','background'].includes(input.name))input.dataset.tEdited='yes';
    if(['projectAgreementVersion','useProjectAgreement'].includes(input.name))form.dataset.tAgreementEdited='yes';
    if(input.name==='title')warnings(form);
  });
  document.addEventListener('change',event=>{
    const input=event.target,form=input.form;if(form?.dataset.form!=='task-create')return;
    if(input.matches('[data-task-case-select],[data-task-project-select]')){
      // The creation form owns defaults. Do not let the legacy project listener
      // replace exact choices before edited values can be preserved.
      event.stopImmediatePropagation();D.tSyncCreateSource(form);D.captureDrafts?.();D.persistPersonal?.();
    }else if(['decisionChoice','projectAgreementVersion','useProjectAgreement'].includes(input.name)){
      if(input.name!=='decisionChoice')form.dataset.tAgreementEdited='yes';warnings(form);
    }
  },true);
})(window.Demo);
