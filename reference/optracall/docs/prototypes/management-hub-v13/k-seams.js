(function (D) {
  'use strict';
  const h = D.h, clone = value => value == null ? value : structuredClone(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const same = (left, right) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  const parse = value => { if (typeof value !== 'string') return value; try { return JSON.parse(value || 'null'); } catch (_) { return null; } };
  const text = (data, key) => String(data.get(key) || '').trim();
  const good = result => result?.status === 'ready';
  const formOf = name => document.querySelector('form[data-form="' + name + '"]');
  const uid = prefix => D.kUid?.(prefix) || D.aUid?.(prefix) || prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  const fail = (message, status = 'failed') => ({ ok: false, status, message });
  const notify = result => { D.error(result?.message || result?.reason || '本次操作未完成，原稿及正式记录保留。'); return result; };
  const isEditor = form => !!form && ['k-save', 'k-publish', 'k-withdraw', 'k-transition', 'k-note'].includes(form.dataset.form);
  const field = (form, name) => form?.elements.namedItem(name);
  const value = (form, name) => field(form, name)?.value || '';
  const safeJSON = (data, name, fallback) => { const raw = data.get(name); if (raw == null || String(raw).trim() === '') return clone(fallback); const parsed = parse(String(raw)); if (parsed == null) throw Error('原' + name + '格式不可读，原稿保留。'); return parsed; };
  function fieldsOf(form) {
    const rows = {};
    for (const element of [...form.elements]) {
      if (!element.name || element.disabled && form.dataset.form !== 'k-withdraw' || ['file', 'password', 'submit', 'button'].includes(element.type)) continue;
      if (element.type === 'checkbox' || element.type === 'radio') { if (!own(rows, element.name)) rows[element.name] = []; if (element.checked) rows[element.name].push(element.value); }
      else if (element.tagName === 'SELECT' && element.multiple) rows[element.name] = [...element.selectedOptions].map(option => option.value);
      else rows[element.name] = String(element.value);
    }
    return rows;
  }
  function restoreFields(form, rows) {
    if (!form || !rows) return;
    for (const element of [...form.elements]) {
      if (!element.name || !own(rows, element.name) || ['file', 'password', 'submit', 'button'].includes(element.type)) continue;
      if (element.tagName === 'SELECT' && element.name === 'taskId') {
        const selected = String(rows[element.name] ?? ''), options = D.kTaskSelectOptions?.(selected);
        if (options) element.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
        else if (selected && ![...element.options].some(option => option.value === selected)) element.add(new Option('原Task当前不可读（保留原身份）', selected));
      }
      if (element.tagName === 'SELECT' && element.name === 'handoffId') {
        const selected = String(rows[element.name] ?? '');
        if (selected && ![...element.options].some(option => option.value === selected)) element.add(new Option('原准确委托暂不可读（保留原身份）', selected));
      }
      if (form.dataset.form === 'k-withdraw' && element.tagName === 'SELECT' && ['publicationId', 'version'].includes(element.name)) {
        const selected = String(rows[element.name] ?? '');
        if (selected && ![...element.options].some(option => option.value === selected)) element.add(new Option(element.name === 'version' ? '原稿准确v' + selected + ' · 当前有效范围待核对' : '原稿所选发布 · 当前有效范围待核对', selected));
      }
      if (element.type === 'checkbox' || element.type === 'radio') element.checked = (Array.isArray(rows[element.name]) ? rows[element.name] : [rows[element.name]]).includes(element.value);
      else if (element.tagName === 'SELECT' && element.multiple) [...element.options].forEach(option => { option.selected = (rows[element.name] || []).includes(option.value); });
      else element.value = String(rows[element.name] ?? '');
    }
    if (form.dataset.form === 'k-withdraw') preserveWithdrawSubjects(form, Array.isArray(rows.subjectIds) ? rows.subjectIds : []);
  }
  function preserveWithdrawSubjects(form, ids) {
    const options = form.querySelector('[data-k-withdraw-subject-options]'); if (!options) return;
    for (const id of ids) {
      if ([...options.querySelectorAll('input[name="subjectIds"]')].some(control => control.value === id)) continue;
      const label = document.createElement('label'), input = document.createElement('input'), text = document.createElement('span'); label.className = 'kk-subject'; input.type = 'checkbox'; input.name = 'subjectIds'; input.value = id; input.checked = true; input.disabled = true; input.dataset.kPreservedSubject = 'true'; text.textContent = '原选主体当前无有效授权（仅保稿，不提交）'; label.append(input, text); options.append(label);
    }
  }
  const baseDraftKey = form => ['k12', value(form, 'workspaceId') || D.state.workspace.id, form.dataset.form, value(form, 'id') || value(form, 'assetId') || 'new', value(form, 'basedOnVersion') || '', value(form, 'action') || '', value(form, 'target') || ''].join('|');
  const draftStore = () => { D.state.personal ??= {}; return D.state.personal.knowledgeDrafts ??= {}; };
  const draftKey = form => { const key = baseDraftKey(form), operationId = value(form, 'operationId'), previous = draftStore()[key]; return previous?.values?.operationId && previous.values.operationId !== operationId ? key + '|operation=' + encodeURIComponent(operationId) : key; };
  const draftIdentity = form => ({ workspaceId: value(form, 'workspaceId') || D.state.workspace.id, form: form.dataset.form, objectId: value(form, 'id') || value(form, 'assetId') || 'new', operationId: value(form, 'operationId') });
  function sameDraftOperation(key, saved, identity) {
    if (!saved?.values || !identity.operationId || saved.values.operationId !== identity.operationId) return false;
    const source = saved.identity || { workspaceId: saved.workspaceId || saved.values.workspaceId, form: key.startsWith(['k12', identity.workspaceId, identity.form, identity.objectId, ''].join('|')) ? identity.form : null, objectId: saved.values.id || saved.values.assetId || 'new', operationId: saved.values.operationId };
    return source.workspaceId === identity.workspaceId && source.form === identity.form && source.objectId === identity.objectId && source.operationId === identity.operationId && saved.values.workspaceId === identity.workspaceId && (saved.values.id || saved.values.assetId || 'new') === identity.objectId;
  }
  function clearOperationDrafts(identity) {
    if (!identity?.operationId || !identity.workspaceId || !identity.form || !identity.objectId) return;
    for (const [key, saved] of Object.entries(draftStore())) if (sameDraftOperation(key, saved, identity)) {
      delete draftStore()[key];
      const ordinary = D.state.personal.drafts?.[key];
      if (ordinary && (!ordinary.values?.operationId || ordinary.values.operationId === identity.operationId)) delete D.state.personal.drafts[key];
    }
    for (const form of document.querySelectorAll('form[data-form]')) {
      if (!isEditor(form) || !same(draftIdentity(form), identity)) continue;
      form.dataset.kConsumedOperation = identity.operationId;
      for (const control of form.elements) control.disabled = true;
    }
  }
  function captureEditor(form) {
    if (!isEditor(form) || D.ui.kNoCapture || D.skipCapture || form.dataset.kConsumedOperation === value(form, 'operationId')) return;
    const key = draftKey(form), rows = fieldsOf(form); form.dataset.kDraftKey = key; form.dataset.draftKey = key;
    D.state.personal.knowledgeDraftSerial = (Number(D.state.personal.knowledgeDraftSerial) || 0) + 1;
    draftStore()[key] = { values: rows, identity: draftIdentity(form), capturedSequence: D.state.personal.knowledgeDraftSerial, at: new Date().toISOString(), workspaceId: value(form, 'workspaceId') || D.state.workspace.id };
    if (D.ui.modal?.form === form.dataset.form) D.ui.modal.kDraftOperationId = rows.operationId;
  }
  function restoreEditor(form) {
    if (!isEditor(form)) return;
    const baseKey = baseDraftKey(form), store = draftStore(), preferred = D.ui.modal?.form === form.dataset.form ? D.ui.modal.kDraftOperationId : null;
    const selected = preferred && Object.entries(store).find(([key, row]) => sameDraftOperation(key, row, { ...draftIdentity(form), operationId: preferred }))?.[1];
    const first = selected || store[baseKey] || store[baseKey + '|operation=' + encodeURIComponent(value(form, 'operationId'))];
    const identity = first && { ...draftIdentity(form), operationId: first.values?.operationId };
    const saved = identity && Object.entries(store).filter(([key, row]) => sameDraftOperation(key, row, identity)).sort((left, right) => (Number(right[1].capturedSequence) || 0) - (Number(left[1].capturedSequence) || 0) || (Date.parse(right[1].at) || 0) - (Date.parse(left[1].at) || 0))[0]?.[1];
    if (saved && saved.workspaceId === (value(form, 'workspaceId') || D.state.workspace.id)) restoreFields(form, saved.values);
    const key = draftKey(form); form.dataset.kDraftKey = key; form.dataset.draftKey = key;
    if (saved && !form.querySelector('[data-k-draft-note]')) {
      const note = document.createElement('div'); note.className = 'draft-note'; note.dataset.kDraftNote = 'true';
      note.innerHTML = '保留原准确来源与提交基准的未提交稿 <button type="button" class="text-link" data-action="k-draft-discard">丢弃本稿</button>';
      (form.querySelector('.modal-body') || form).prepend(note);
    }
  }
  function clearEditor(form) {
    if (!form) return;
    clearOperationDrafts(draftIdentity(form));
  }
  function clearKnownCloudOperation(result) {
    const operation = result?.operation;
    if (!['success', 'cancelled'].includes(result?.status) || !operation || !['publish', 'withdraw'].includes(operation.kind)) return;
    clearOperationDrafts({ workspaceId: operation.workspaceId, form: operation.kind === 'publish' ? 'k-publish' : 'k-withdraw', objectId: operation.assetId, operationId: operation.id });
  }
  function rememberFocus() { return D.aCaptureFocus?.(document.activeElement) || null; }
  function restoreFocus(focus) { if (focus) requestAnimationFrame(() => D.aRestoreFocus?.(focus)); }
  function boundStrategy(id) {
    const rows = (D.state.strategies || []).filter(row => row?.assetId === id);
    return rows.length === 1 ? rows[0] : null;
  }
  function modal(config, { frame } = {}) {
    D.captureDrafts?.();
    if (!D.ui.modal?.form?.startsWith('k-')) D.ui.kModalReturn = { detail: clone(D.ui.detail), focus: rememberFocus() };
    D.openModal(config); const form = formOf(config.form);
    if (frame) restoreFields(form, frame);
    D.kMountForm?.(form); captureEditor(form); D.persistPersonal?.();
    return form;
  }
  function show(title, body, view, { replace = false } = {}) {
    D.captureDrafts?.(); const previous = D.ui.detail;
    if (!replace && previous && !same(previous.kView, view)) (D.ui.kDetailParents ??= []).push({ detail: clone(previous), focus: rememberFocus() });
    if (!previous && !D.ui.kDetailEntry) D.ui.kDetailEntry = { detail: null, focus: rememberFocus() };
    D.showDetail(title, body); if (D.ui.detail) D.ui.detail.kView = clone(view);
  }
  function readMarkup(id, version) {
    const dto = D.kVersion(id, version); return D.kReadMarkup(dto);
  }
  function showRead(id, version) {
    const chosen = version === undefined ? D.kBaseline(id)?.latestVersion : Number(version) || null;
    D.ui.kContextTarget = { kind: 'saved', id, version: chosen, workspaceId: D.state.workspace.id };
    show('知识 · 本地准确版本', readMarkup(id, chosen), { kind: 'read', id, version: chosen });
  }
  function showOperations(assetId, batchResult) {
    const operations = D.kOperationList(assetId || undefined);
    show('云端提供 · 操作与回执', D.kOperationsMarkup({ operations, assetId: assetId || null, batchResult }), { kind: 'operations', id: assetId || null }, { replace: D.ui.detail?.kView?.kind === 'operations' });
  }
  const mcpState = () => D.ui.kMcp ??= { query: '', mode: 'keyword', subjectId: D.kSubjects?.()[0]?.id || 'subject-linyue', taskId: '' };
  function showMcp(next = {}) {
    Object.assign(mcpState(), next); show('外部读取体验 · MCP演示', D.kMcpMarkup(mcpState()), { kind: 'mcp' }, { replace: D.ui.detail?.kView?.kind === 'mcp' });
  }
  function resultFinish(result, form, { cloud = false, close = true } = {}) {
    if (!result?.ok) {
      if (result?.status === 'unknown') D.ui.kLocalPending = { id: result.id || value(form, 'id'), operationId: result.operationId || value(form, 'operationId') };
      D.save?.(); notify(result); D.kMountUnknown?.(form); return result;
    }
    const unresolved = cloud && ['sent', 'unknown'].includes(result.status);
    if (unresolved) captureEditor(form);
    D.ui.kNoCapture = true; if (!unresolved) clearEditor(form); D.ui.kLocalPending = null;
    const returnView = D.ui.kModalReturn?.detail?.kView; D.ui.kModalReturn = null;
    if (close) D.ui.modal = null;
    D.save?.();
    if (cloud) showOperations(result.assetId || result.id || value(form, 'assetId'));
    else if (result.id && close) { D.ui.detail = null; showRead(result.id, result.version || D.kBaseline(result.id)?.latestVersion); }
    else { if (returnView?.kind === 'read') D.ui.detail = { title: '知识 · 本地准确版本', body: readMarkup(returnView.id, returnView.version), kView: returnView }; D.render(); }
    D.ui.kNoCapture = false; D.toast(result.message || '本地演示操作已记录。'); return result;
  }
  function writeBase(data) {
    return { id: text(data, 'id') || undefined, operationId: text(data, 'operationId'), baseRevision: data.get('baseRevision') === '' ? undefined : Number(data.get('baseRevision')), expectedVersion: data.get('expectedVersion') === '' ? undefined : Number(data.get('expectedVersion')), workspaceId: text(data, 'workspaceId') };
  }
  function matchesCandidateDraft(basis) {
    const saved = basis && D.kKnowledgeDraft(basis.key), identity = saved && { workspaceId: basis.workspaceId, form: 'k-save', objectId: saved.values.id || 'new', operationId: basis.operationId };
    return !!saved && basis.workspaceId === D.state.workspace.id && sameDraftOperation(basis.key, saved, identity) && D.aFingerprint(saved.values) === basis.expectedDraftFingerprint && same(saved.values.id ? D.kBaseline(saved.values.id) : null, basis.expectedBaseline);
  }
  function openReceive({ id, basedOnVersion, prefill, frame } = {}, candidateBasis = null) {
    if (candidateBasis) { D.captureDrafts?.(); if (!matchesCandidateDraft(candidateBasis)) return fail('原知识稿或准确基准已有后来变化，候选保留，未覆盖。', 'conflict'); }
    if (id && boundStrategy(id)) {
      if (candidateBasis) return fail('这份正文由战略原修订入口管理，未将知识稿采用资格转给其他领域。', 'conflict');
      const strategy = boundStrategy(id), read = D.sVersion?.(strategy.id, basedOnVersion || D.kBaseline(id)?.latestVersion || strategy.version);
      if (!good(read)) return fail(read?.reason || '原战略准确版暂不可读。');
      return D.sOpenReceive ? D.sOpenReceive({ id: strategy.id, basedOnVersion: basedOnVersion || strategy.version, prefill, frame }) : fail('该正式正文需到战略原修订入口。');
    }
    if (id && !good(D.kVersion(id, basedOnVersion || D.kBaseline(id)?.latestVersion))) return fail('原知识准确版本暂不可读，未打开其他内容替代。');
    const config = D.kReceiveModal({ id, basedOnVersion, prefill: candidateBasis ? undefined : prefill });
    if (candidateBasis) config.kDraftOperationId = candidateBasis.operationId;
    const form = modal(config, { frame });
    if (!form) return fail('原知识接收表单未打开。');
    if (candidateBasis && (!matchesCandidateDraft(candidateBasis) || draftKey(form) !== candidateBasis.key || D.aFingerprint(fieldsOf(form)) !== candidateBasis.expectedDraftFingerprint)) return fail('恢复后的原稿身份、输入或准确基准不一致，候选保留，未应用文字。', 'conflict');
    if (prefill) {
      const saved = draftStore()[draftKey(form)], updates = Object.entries(prefill).filter(([key]) => !['id', 'workspaceId', 'operationId', 'baseRevision', 'expectedVersion', 'basedOnVersion', 'mode'].includes(key)).map(([key, next]) => ({ key, next, element: field(form, key) })).filter(row => row.element);
      const conflict = updates.some(row => saved && own(saved.values, row.key) && String(saved.values[row.key] ?? '') && String(saved.values[row.key]) !== String(typeof row.next === 'object' ? JSON.stringify(row.next) : row.next ?? '') && !(prefill.mode === 'append' && row.element.tagName === 'TEXTAREA'));
      if (conflict && !candidateBasis) { D.kMountForm(form); return fail('已有未提交知识稿与本次内容不同；原稿及来源保留，未覆盖。', 'conflict'); }
      for (const row of updates) { const next = typeof row.next === 'object' ? JSON.stringify(row.next) : String(row.next ?? ''); row.element.value = prefill.mode === 'append' && row.element.tagName === 'TEXTAREA' && row.element.value && next && row.element.value !== next ? row.element.value + '\n\n' + next : next; }
    }
    D.kMountForm(form); captureEditor(form); D.ui.kContextTarget = { kind: 'draft', key: draftKey(form), operationId: value(form, 'operationId'), workspaceId: value(form, 'workspaceId') }; D.persistPersonal?.(); return { ok: true, status: 'draft', id: id || null, message: '内容已进入原知识未提交稿，尚未确认、发布或授权。' };
  }
  D.kOpenReceive = options => openReceive(options);
  D.kOpenExact = showRead;
  D.kKnowledgeDraft = key => { const saved = draftStore()[key]; return saved && saved.workspaceId === D.state.workspace.id ? clone(saved) : null; };
  D.kCaptureKnowledgeDraft = () => { const form = formOf('k-save'); if (!form) return null; captureEditor(form); D.persistPersonal?.(); const key = draftKey(form), saved = D.kKnowledgeDraft(key); if (saved) D.ui.kContextTarget = { kind: 'draft', key, operationId: saved.values.operationId, workspaceId: D.state.workspace.id }; return saved ? { key, ...saved } : null; };
  D.kPrepareKnowledgeDraft = (options = {}) => {
    const { key, operationId, expectedDraftFingerprint, expectedBaseline, prefill } = options;
    D.captureDrafts?.();
    const basis = { key, operationId, workspaceId: D.state.workspace.id, expectedDraftFingerprint, expectedBaseline };
    if (typeof expectedDraftFingerprint !== 'string' || !expectedDraftFingerprint || !own(options, 'expectedBaseline') || !matchesCandidateDraft(basis)) return fail('原知识未提交稿、操作或准确基准已变化，未改写另一份稿件。', 'conflict');
    if (!prefill || Object.entries(prefill).some(([name, next]) => !['title', 'content', 'source', 'mode'].includes(name) || typeof next !== 'string') || !['append', 'replace'].includes(prefill.mode || 'append')) return fail('同稿采用只能整理名称、正文与来源说明，不能替换原件、准确来源或提交基准。', 'conflict');
    const saved = D.kKnowledgeDraft(key);
    return openReceive({ id: saved.values.id || undefined, basedOnVersion: Number(saved.values.basedOnVersion) || undefined, frame: saved.values, prefill }, basis);
  };
  D.kMountReceive = form => {
    if (!form || form.dataset.form !== 'k-save') return;
    const refs = parse(value(form, 'sourceRefs')) || [], originals = parse(value(form, 'originals')) || [];
    const sourceList = form.querySelector('[data-k-selected-sources]'); if (sourceList) sourceList.innerHTML = D.kSourceRowsMarkup(refs, value(form, 'id'), { editable: true });
    const originalList = form.querySelector('[data-k-original-list]');
    if (originalList) originalList.innerHTML = D.kOriginalRowsMarkup ? D.kOriginalRowsMarkup(originals, value(form, 'id'), Number(value(form, 'basedOnVersion')) || null, { editable: true }) : originals.map(original => `<div class="k-original-row"><div><strong>${h(original.name || '未命名原件')}</strong><p class="small muted">${original.stored ? '原件字节已保全' : '仅材料信息'} · ${h(original.size ?? original.byteLength ?? '未知')} bytes${original.text ? ' · 可读文本' : ' · 尚无可靠正文'}</p></div><div class="row gap">${original.text ? `<button type="button" class="btn btn-quiet btn-small" data-action="k-original-use-text" data-original="${h(original.id)}">使用原件文本</button>` : ''}<button type="button" class="btn btn-quiet btn-small" data-action="k-original-remove" data-original="${h(original.id)}">移出本稿</button></div></div>`).join('') || '<p class="small muted">可选保全原件；文件名和链接不会被当成已收到全文。</p>';
  };
  D.kMountPublishPreview = form => {
    if (!form || form.dataset.form !== 'k-publish') return;
    const dto = D.kVersion(value(form, 'assetId'), Number(value(form, 'version'))), scope = value(form, 'scope'), excerpt = value(form, 'excerpt');
    const preview = form.querySelector('[data-k-publication-preview]');
    if (preview) { const body = !good(dto) ? dto.reason || '准确版不可读' : scope === 'metadata' ? '仅提供本版名称、摘要和获准说明，不含正文及原件。' : scope === 'excerpt' ? excerpt || '请明确填写获准节选。' : dto.body || dto.record?.content || '这份准确版未保全正文。'; preview.innerHTML = D.kPublicationPreview ? D.kPublicationPreview({ assetId: value(form, 'assetId'), version: Number(value(form, 'version')), scope, excerpt, subjectIds: new FormData(form).getAll('subjectIds'), resourceScope: value(form, 'resourceScope'), taskId: value(form, 'taskId'), handoffId: value(form, 'handoffId') }) : `<p class="small muted">${good(dto) ? h(dto.record?.title || '本版名称未记录') + ' · v' + h(dto.version) : '原准确资料暂不可读'} · ${scope === 'metadata' ? '仅metadata' : scope === 'excerpt' ? '获准节选' : '完整确认正文'}</p><div class="asset-document">${D.bMarkdown ? D.bMarkdown(body, { prefix: 'k-publish-preview-' }) : h(body)}</div><p class="form-hint">不附带原始文件或依赖全文；来源信息仅按当前获准范围提供。</p>`; }
    const excerptField = form.querySelector('[data-k-excerpt-field]'); if (excerptField) excerptField.hidden = scope !== 'excerpt';
    if (field(form, 'excerpt')) field(form, 'excerpt').required = scope === 'excerpt';
    const taskField = form.querySelector('[data-k-task-field]'); if (taskField) taskField.hidden = value(form, 'resourceScope') !== 'task';
    if (field(form, 'taskId')) field(form, 'taskId').required = value(form, 'resourceScope') === 'task';
    mountHandoffs(form);
  };
  function mountHandoffs(form) {
    const select = field(form, 'handoffId'); if (!select || !['k-publish', 'k-mcp'].includes(form.dataset.form)) return;
    const taskId = value(form, 'taskId'), selected = select.value, taskSelect = field(form, 'taskId'), safeTaskOptions = D.kTaskSelectOptions?.(taskId, form.dataset.form === 'k-publish' ? '选择准确Task' : '不限定Task');
    if (taskSelect && safeTaskOptions) { taskSelect.replaceChildren(...safeTaskOptions.map(([id, label]) => new Option(label, id))); taskSelect.value = taskId; }
    const task = taskId && D.kReadableKnowledgeTask?.(taskId), rows = task && !D._k?.topState?.(task.dispatches) && Array.isArray(task.dispatches) ? task.dispatches : [];
    const options = rows.map(row => D.kReadableKnowledgeHandoff?.(task, row?.id)).filter(Boolean).map(row => [row.id, '说明书v' + row.briefVersion + ' · ' + (row.executor || '原开放委托')]);
    select.innerHTML = '<option value="">' + (taskId ? '选择这次准确委托 / 交接' : '先选择Task；通用读取可留空') + '</option>' + options.map(([id, label]) => '<option value="' + h(id) + '">' + h(label) + '</option>').join('');
    if (selected && !options.some(([id]) => id === selected)) select.add(new Option('原准确委托暂不可读，请核对', selected));
    select.value = selected; select.required = form.dataset.form === 'k-publish' && value(form, 'resourceScope') === 'task';
  }
  function withdrawalSelection(form, data) {
    const chosen = name => form ? value(form, name) : text(data, name), assetId = chosen('assetId'), target = chosen('target'), cloud = D.kCloudStatus(assetId);
    const selection = { assetId, target, subjectIds: [], grantIds: [] };
    if (!['ready', 'partial'].includes(cloud.status)) return { ok: false, status: cloud.status || 'failed', message: cloud.reason || '原云端提供来源暂不可读，原选择保留。', selection };
    if (!['publication', 'version', 'grant', 'asset'].includes(target)) return { ok: false, status: 'invalid', message: '请选择明确撤回粒度；未默认为整资产撤回。', selection };
    if (['publication', 'grant'].includes(target)) {
      const id = chosen('publicationId'), rows = (cloud.publications || []).filter(row => (row.id || row.publicationId) === id);
      if (!id || rows.length !== 1 || !Number.isSafeInteger(Number(rows[0]?.version)) || Number(rows[0].version) <= 0) return { ok: false, status: 'missing', message: '所选准确发布暂不可核对，未切换到其他发布或当前版。', selection };
      selection.publicationId = id; selection.version = Number(rows[0].version);
      if (target === 'grant') { const values = form ? new FormData(form) : data; selection.subjectIds = values.getAll('subjectIds').map(String); selection.grantIds = values.getAll('grantIds').map(String); }
      return { ok: true, selection, publication: rows[0] };
    }
    if (target === 'version') {
      const version = Number(chosen('version')); if (!Number.isSafeInteger(version) || version <= 0) return { ok: false, status: 'invalid', message: '请明确所要撤回的准确版次。', selection };
      selection.version = version;
    }
    return { ok: true, selection };
  }
  D.kWithdrawalSelection = withdrawalSelection;
  D.kPendingWithdrawalDrafts = assetId => {
    if (!assetId || !['ready', 'partial'].includes(D.kCloudStatus(assetId).status)) return [];
    const identity = { workspaceId: D.state.workspace.id, form: 'k-withdraw', objectId: assetId }, latest = new Map(), operations = D.kOperationList(assetId);
    for (const [key, row] of Object.entries(draftStore())) {
      const operationId = row.values?.operationId;
      if (!operationId || !sameDraftOperation(key, row, { ...identity, operationId }) || operations.some(operation => operation.id === operationId && ['success', 'cancelled'].includes(operation.phase || operation.status))) continue;
      const previous = latest.get(operationId);
      if (!previous || Number(row.capturedSequence || 0) > Number(previous.row.capturedSequence || 0)) latest.set(operationId, { key, row });
    }
    return [...latest.values()].map(({ key, row }) => ({ key, operationId: row.values.operationId, target: row.values.target, publicationId: row.values.publicationId || null, version: Number(row.values.version) || null, at: row.at }));
  };
  D.kMountWithdrawPreview = form => {
    if (!form || form.dataset.form !== 'k-withdraw') return;
    const preview = form.querySelector('[data-k-withdraw-preview]'), target = value(form, 'target'), publication = field(form, 'publicationId'), version = field(form, 'version');
    let chosen = withdrawalSelection(form);
    if (chosen.ok && ['publication', 'grant'].includes(target) && version) {
      if (![...version.options].some(option => Number(option.value) === chosen.selection.version)) version.add(new Option('v' + chosen.selection.version + ' · 所选准确发布', String(chosen.selection.version)));
      version.value = String(chosen.selection.version);
    }
    const showField = (control, selector, visible, enabled) => { const wrapper = form.querySelector(selector) || control?.closest('.field'); if (wrapper) wrapper.hidden = !visible; if (control) control.disabled = !enabled; };
    showField(publication, '[data-k-withdraw-publication]', ['publication', 'grant'].includes(target), ['publication', 'grant'].includes(target));
    showField(version, '[data-k-withdraw-version]', target === 'version', target === 'version');
    const selectedVersion = form.querySelector('[data-k-withdraw-selection-version]'); if (selectedVersion) { selectedVersion.hidden = !['publication', 'grant'].includes(target); selectedVersion.textContent = chosen.ok ? '所选发布准确版：v' + chosen.selection.version : '所选发布准确版暂不可核对；保留原选择。'; }
    const subjects = form.querySelector('[data-k-withdraw-subjects]'); if (subjects) { subjects.hidden = target !== 'grant'; for (const control of subjects.querySelectorAll('input,select')) control.disabled = target !== 'grant' || !!control.dataset.kPreservedSubject; }
    const subjectOptions = form.querySelector('[data-k-withdraw-subject-options]');
    if (chosen.ok && target === 'grant' && subjectOptions && D.kWithdrawSubjectsMarkup) {
      const grantedIds = [...new Set((chosen.publication?.effectiveGrants || []).map(grant => grant.subjectId))].sort(), currentSubjects = (D.kSubjects?.() || []).filter(subject => grantedIds.includes(subject.id)).map(subject => [subject.id, subject.name]).sort((a, b) => a[0].localeCompare(b[0])), signature = JSON.stringify([chosen.selection.publicationId, currentSubjects]);
      if (subjectOptions.dataset.kSubjectSignature !== signature) {
        const before = fieldsOf(form).subjectIds || [];
        subjectOptions.innerHTML = D.kWithdrawSubjectsMarkup({ ...chosen.selection, subjectIds: before.filter(id => grantedIds.includes(id)) }); subjectOptions.dataset.kSubjectSignature = signature;
        const retained = new Set([...subjectOptions.querySelectorAll('input[name="subjectIds"]')].map(control => control.value)), removed = before.filter(id => !retained.has(id));
        preserveWithdrawSubjects(form, removed);
        if (removed.length) { const warning = document.createElement('p'); warning.className = 'form-hint'; warning.dataset.kWithdrawSubjectWarning = 'true'; warning.setAttribute('role', 'status'); warning.textContent = '原选主体在此发布中已无有效授权，选择已更新；请明确核对本次主体范围。'; subjectOptions.append(warning); }
      }
      chosen = withdrawalSelection(form);
    }
    if (preview) preview.innerHTML = chosen.ok && D.kWithdrawPreview ? D.kWithdrawPreview(chosen.selection) : '<div class="callout callout-amber" role="status">' + h(chosen.message || '原准确选择暂不可核对。') + '</div>';
    let restoredWarning = form.querySelector('[data-k-withdraw-restored-warning]');
    const cloud = D.kCloudStatus(value(form, 'assetId')), currentRange = target === 'asset' ? cloud.activePublications?.length : target === 'version' ? cloud.activePublications?.some(row => Number(row.version) === Number(value(form, 'version'))) : chosen.ok && chosen.publication?.active && (target !== 'grant' || chosen.publication.effectiveGrants?.length);
    if (form.dataset.kRestoredWithdrawal && ['ready', 'partial'].includes(cloud.status) && !currentRange) {
      if (!restoredWarning) { restoredWarning = document.createElement('div'); restoredWarning.className = 'callout callout-amber'; restoredWarning.dataset.kWithdrawRestoredWarning = 'true'; restoredWarning.setAttribute('role', 'status'); (form.querySelector('.modal-body') || form).prepend(restoredWarning); }
      restoredWarning.textContent = '原稿所选范围当前已无有效授权；仅恢复原操作、输入与提交基准，没有建立新云端范围。请核对后保留或丢弃本稿。';
    } else restoredWarning?.remove();
  };
  D.kMountUnknown = form => {
    if (!form || form.dataset.form !== 'k-save' || !D.ui.kLocalPending || form.querySelector('[data-k-query-original]')) return;
    const pending = D.ui.kLocalPending, row = document.createElement('div'); row.dataset.kQueryOriginal = 'true'; row.className = 'callout callout-amber';
    row.innerHTML = `原保存结果待核对，未重放提交。<button type="button" class="btn btn-secondary btn-small" data-action="k-query-local" data-id="${h(pending.id || '')}" data-operation="${h(pending.operationId)}">核对原保存结果</button>`;
    (form.querySelector('.modal-body') || form).append(row);
  };
  D.kMountDraftAlternatives = form => {
    if (form?.dataset.form !== 'k-withdraw') return;
    const identity = draftIdentity(form), alternatives = new Map();
    for (const [key, row] of Object.entries(draftStore())) {
      const operationId = row.values?.operationId; if (!operationId || operationId === identity.operationId || !sameDraftOperation(key, row, { ...identity, operationId })) continue;
      const existing = alternatives.get(operationId); if (!existing || Number(row.capturedSequence || 0) > Number(existing.row.capturedSequence || 0)) alternatives.set(operationId, { key, row });
    }
    let region = form.querySelector('[data-k-other-drafts]');
    if (!alternatives.size) { region?.remove(); return; }
    if (!region) { region = document.createElement('div'); region.dataset.kOtherDrafts = 'true'; region.className = 'draft-note'; (form.querySelector('.modal-body') || form).prepend(region); }
    region.innerHTML = '<p>此知识还有独立的未提交撤回稿。恢复另一稿前会保留当前输入。</p>' + [...alternatives.values()].map(({ key, row }) => '<button type="button" class="text-link" data-action="k-draft-restore-other" data-key="' + h(key) + '" data-operation="' + h(row.values.operationId) + '">恢复' + h(({ publication: '单次发布', grant: '主体范围', version: '准确版', asset: '全部云版' })[row.values.target] || '原范围') + '稿</button>').join(' · ');
  };
  D.kMountForm = form => { if (!form) return; D.kMountReceive(form); D.kMountPublishPreview(form); D.kMountWithdrawPreview(form); if (form.dataset.form === 'k-mcp') mountHandoffs(form); D.kMountUnknown(form); D.kMountDraftAlternatives(form); };
  function openSourcePicker() {
    const form = formOf('k-save'); if (!form) return notify(fail('请从原知识接收稿选择来源。'));
    captureEditor(form); D.persistPersonal?.(); const refs = parse(value(form, 'sourceRefs')) || [], rows = D.kSources() || [];
    for (const ref of refs) if (!rows.some(row => same(row.ref, ref))) rows.push({ key: JSON.stringify(ref), ref, label: '原准确来源暂不可读（保留身份，可明确取消）' });
    const owner = JSON.stringify({ workspaceId: value(form, 'workspaceId'), draftKey: draftKey(form), operationId: value(form, 'operationId') });
    D.ui.kSourcePickerReturn = { config: clone(D.ui.modal), frame: fieldsOf(form), focus: rememberFocus(), modalReturn: clone(D.ui.kModalReturn), owner };
    D.openModal({ title: '选择准确知识来源', form: 'k-source-select', wide: true, submitLabel: '使用所选来源并返回', description: '只准备原稿，来源仍由原领域保留。未选材料不会自动进入知识。', body: `<input type="hidden" name="sourceOwner" value="${h(owner)}"><div class="asset-checkbox-list">${rows.map(row => `<label><input type="checkbox" name="sourceKey" value="${h(row.key || JSON.stringify(row.ref))}" ${refs.some(ref => same(ref, row.ref)) ? 'checked' : ''}><span>${h(row.label)}</span></label>`).join('') || '<p>暂无可读准确来源；可以直接接收用户已经确认的正文并补来源说明。</p>'}</div>` });
  }
  function returnSourcePicker(frame) {
    const back = D.ui.kSourcePickerReturn; if (!back) return false; D.ui.kSourcePickerReturn = null;
    D.openModal(back.config); restoreFields(formOf('k-save'), frame || back.frame); D.ui.kModalReturn = back.modalReturn; D.kMountForm(formOf('k-save')); captureEditor(formOf('k-save')); D.persistPersonal?.(); restoreFocus(back.focus); return true;
  }
  function openSource(ref) {
    const read = ref && D.kReadSource(ref), form = formOf('k-save');
    if (form) { captureEditor(form); D.ui.kSourcePreviewReturn = { config: clone(D.ui.modal), frame: fieldsOf(form), modalReturn: clone(D.ui.kModalReturn), focus: rememberFocus() }; }
    show('知识依据 · 原准确来源', good(read) ? `<h2>${h(read.title || '准确来源')}</h2><div class="asset-document">${D.bMarkdown ? D.bMarkdown(read.body || '', { prefix: 'k-source-' }) : h(read.body || '')}</div><p class="form-hint">这份原准确来源只读；新知识不会接管原业务事实，也不授予其原件访问权。</p>${form ? '<button type="button" class="btn btn-secondary" data-action="k-source-return">返回原知识稿</button>' : ''}` : `<p class="callout callout-amber">${h(read?.reason || '准确来源未保存或暂不可读，没有改用当前版。')}</p>${form ? '<button type="button" class="btn btn-secondary" data-action="k-source-return">返回原知识稿</button>' : ''}`, { kind: 'source', ref: clone(ref) });
  }
  function returnSourcePreview() {
    const back = D.ui.kSourcePreviewReturn; if (!back) return false; D.ui.kSourcePreviewReturn = null;
    D.openModal(back.config); restoreFields(formOf('k-save'), back.frame); D.ui.kModalReturn = back.modalReturn; D.kMountForm(formOf('k-save')); captureEditor(formOf('k-save')); D.persistPersonal?.(); restoreFocus(back.focus); return true;
  }
  function prepareSource(ref) {
    const source = D.kReadSource(ref); if (!good(source)) return notify(fail(source.reason || '所选准确来源不可读，未改用其他材料。'));
    const prefill = { title: source.title || '', content: source.body || '', source: source.source || source.title || '', sourceRefs: [clone(ref)] };
    const result = D.kOpenReceive({ prefill }); if (!result.ok) notify(result); return result;
  }
  function curateList(filter = {}) {
    const rows = (D.kSources() || []).filter(row => !filter.kind || row.ref.kind === filter.kind).filter(row => !filter.id || (row.ref.id || row.ref.taskId || row.ref.caseId) === filter.id);
    show('明确整理一份来源为知识', `<p>选择已接收、可读的准确材料，进入知识未提交稿；原件、业务记录和验收事实保持各自归属。</p>${rows.map(row => `<div class="list-row"><span>${h(row.label)}</span><button type="button" class="btn btn-secondary btn-small" data-action="k-prepare-source" data-ref="${h(JSON.stringify(row.ref))}">准备知识稿</button></div>`).join('') || '<p class="callout">当前没有可直接整理的准确可读来源。可以先接收/保全所选成果，或在知识入口直接接收已确认正文。</p>'}`, { kind: 'curate', filter });
  }
  function download(name, mime, bytes) { const blob = new Blob([bytes], { type: mime || 'application/octet-stream' }), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  function exactExport(id, version) {
    const dto = D.kVersion(id, version); if (!good(dto)) return notify(fail(dto.reason || '原准确版暂不可读。'));
    const record = dto.record, body = `# ${record.title || '知识'}\n\n准确知识：${id} · v${version}\n来源：${record.source || '未记录'}\n所见范围：${dto.metadata?.visibility || 'full'}\n适用范围：${record.scope || '未记录'}\n适用条件：${record.conditions || '未记录'}\n\n${dto.body || record.content || ''}`;
    return { dto, body };
  }
  D.installKnowledge = () => {
    if (D.kInstalled) return; D.kInstalled = true; D.kEnsure(); D.kCloudEnsure();
    const capture = D.captureDrafts, restore = D.restoreDrafts, close = D.closeModal, closeDetail = D.actions['close-detail'], paint = D.render;
    D.captureDrafts = (...args) => { capture?.(...args); document.querySelectorAll('form[data-form]').forEach(captureEditor); };
    D.restoreDrafts = (...args) => { restore?.(...args); document.querySelectorAll('form[data-form]').forEach(form => { restoreEditor(form); D.kMountForm(form); }); };
    D.render = (...args) => {
      D.kEnsure(); D.kCloudEnsure();
      if (D.ui.kLastRoute && D.ui.kLastRoute !== D.ui.route) { D.ui.kDetailParents = []; D.ui.kDetailEntry = null; D.ui.kSourcePreviewReturn = null; D.ui.kSourcePickerReturn = null; D.ui.kModalReturn = null; }
      D.ui.kLastRoute = D.ui.route;
      const view = D.ui.detail?.kView;
      if (view?.kind === 'read') D.ui.detail.body = readMarkup(view.id, view.version);
      else if (view?.kind === 'history') D.ui.detail.body = D.kHistoryMarkup(D.kHistory(view.id));
      else if (view?.kind === 'operations') D.ui.detail.body = D.kOperationsMarkup({ operations: D.kOperationList(view.id || undefined), assetId: view.id, batchResult: D.ui.kBatchResult });
      else if (view?.kind === 'mcp') D.ui.detail.body = D.kMcpMarkup(mcpState());
      else if (view?.kind === 'cloud') D.ui.detail.body = D.kCloudVersionsMarkup(view.id, D.kCloudStatus(view.id));
      return paint(...args);
    };
    D.closeModal = (...args) => {
      if (D.ui.modal?.form === 'k-source-select' && returnSourcePicker()) return;
      if (D.ui.modal?.form?.startsWith('k-')) { D.captureDrafts(); const back = D.ui.kModalReturn; D.ui.kModalReturn = null; D.ui.modal = null; D.ui.detail = back?.detail || null; D.render(); restoreFocus(back?.focus); return; }
      return close(...args);
    };
    D.actions['close-detail'] = (...args) => {
      if (D.ui.detail?.kView) {
        if (D.ui.detail.kView.kind === 'source' && returnSourcePreview()) return;
        const back = D.ui.kDetailParents?.pop() || D.ui.kDetailEntry; D.ui.kDetailEntry = null;
        if (back) { D.ui.detail = back.detail || null; D.render(); restoreFocus(back.focus); return; }
      }
      return closeDetail(...args);
    };
    const originalKnowledge = D.views.knowledge;
    D.views.knowledge = () => {
      const back = D.ui.bKnowledgeReturn;
      return (back ? `<section class="callout callout-purple"><div><strong>来自Task的准确知识引用 · v${h(back.ref.version ?? '未知')}</strong><p>知识管理不会改动原Task保存版或编辑稿。</p></div><button type="button" class="btn btn-secondary" data-action="b-return-task">返回原Task与编辑稿</button></section>` : '') + (D.kDirectoryMarkup ? D.kDirectoryMarkup(D.kDirectory()) : originalKnowledge());
    };
    D.actions['k-receive'] = () => { const result = D.kOpenReceive(); if (!result.ok) notify(result); };
    D.actions['k-open'] = el => showRead(el.dataset.id || el.dataset.asset, el.dataset.version === undefined ? undefined : Number(el.dataset.version));
    D.actions['k-manage'] = D.actions['k-open'];
    D.actions['k-cloud-versions'] = el => show('知识 · 云端提供版本', D.kCloudVersionsMarkup(el.dataset.id, D.kCloudStatus(el.dataset.id)), { kind: 'cloud', id: el.dataset.id });
    D.actions['k-revise'] = el => { const result = D.kOpenReceive({ id: el.dataset.id, basedOnVersion: Number(el.dataset.version) || D.kBaseline(el.dataset.id)?.latestVersion }); if (!result.ok) notify(result); };
    D.actions['k-history'] = el => show('知识版本与提供历史', D.kHistoryMarkup(D.kHistory(el.dataset.id)), { kind: 'history', id: el.dataset.id });
    D.actions['k-history-page'] = el => { D.ui.kHistoryPages ??= {}; D.ui.kHistoryPages[el.dataset.id] = Math.max(0, Number(el.dataset.page) || 0); show('知识版本与提供历史', D.kHistoryMarkup(D.kHistory(el.dataset.id)), { kind: 'history', id: el.dataset.id }, { replace: true }); };
    D.actions['k-compare'] = el => modal(D.kCompareModal({ id: el.dataset.id, left: el.dataset.left, right: el.dataset.right || el.dataset.version }));
    D.forms['k-compare'] = data => { D.ui.kNoCapture = true; D.ui.modal = null; show('知识准确版本比较', D.kCompareMarkup(D.kCompare(text(data, 'id'), Number(data.get('left')), Number(data.get('right')))), { kind: 'compare', id: text(data, 'id'), left: Number(data.get('left')), right: Number(data.get('right')) }); D.ui.kNoCapture = false; };
    D.actions['k-publish'] = el => { const id = el.dataset.id || el.dataset.assetId || el.dataset.asset, version = el.dataset.version === undefined ? D.kBaseline(id)?.latestVersion : Number(el.dataset.version), dto = D.kVersion(id, version); if (!good(dto)) return notify(fail(dto.reason || '原准确版不可读。')); modal(D.kPublishModal({ assetId: id, version })); };
    D.actions['k-withdraw'] = el => modal(D.kWithdrawModal({ assetId: el.dataset.id || el.dataset.assetId || el.dataset.asset, version: Number(el.dataset.version) || undefined, publicationId: el.dataset.publication || el.dataset.publicationId, target: el.dataset.target }));
    D.actions['k-withdraw-restore'] = element => {
      const candidate = D.kPendingWithdrawalDrafts(element.dataset.id).find(row => row.key === element.dataset.key && row.operationId === element.dataset.operation), saved = candidate && draftStore()[candidate.key];
      if (!saved) return notify(fail('原撤回稿身份或当前读取资格已变化，未恢复其他空间、对象或操作。', 'conflict'));
      const operation = D.kOperationList(element.dataset.id).find(row => row.id === candidate.operationId);
      if (operation && ['sent', 'unknown'].includes(operation.phase || operation.status)) { showOperations(element.dataset.id); D.toast('原操作结果待核对，原稿保留；请先核对原结果，未新建或重放撤回。'); return; }
      const config = D.kWithdrawModal({ assetId: element.dataset.id, publicationId: candidate.publicationId, version: candidate.version, target: candidate.target });
      config.kDraftOperationId = candidate.operationId;
      const form = modal(config, { frame: saved.values });
      if (!form) return notify(fail('原撤回表单暂不可用，原稿保留。'));
      form.dataset.kRestoredWithdrawal = 'true'; D.kMountForm(form); captureEditor(form); D.persistPersonal?.(); requestAnimationFrame(() => field(form, 'target')?.focus());
    };
    D.actions['k-operations'] = el => showOperations(el?.dataset?.id || el?.dataset?.assetId);
    D.actions['k-mcp'] = () => showMcp();
    D.actions['k-relations'] = el => { const dto = D.kRelations(el.dataset.id, Number(el.dataset.version) || D.kBaseline(el.dataset.id)?.latestVersion); show('知识引用 · 已知影响', D.kRelationsMarkup ? D.kRelationsMarkup(dto) : `<p>仅列当前可核对的准确引用；未核范围不推断为没有影响。</p>${(dto.rows || dto.relations || []).map(row => `<div class="list-row"><span>${h(row.title || row.label || row.kind || '准确引用')}</span><span>${h(row.version || row.ref?.version || '版本未知')}</span></div>`).join('')}<p class="small muted">${h(dto.reason || '知识修订不自动替换既有引用或重发任务。')}</p>`, { kind: 'relations', id: el.dataset.id, version: Number(el.dataset.version) }); };
    for (const action of ['archive', 'unarchive', 'retire', 'restore', 'retire-withdraw']) D.actions['k-' + action] = el => modal(D.kTransitionModal({ id: el.dataset.id, action }));
    D.actions['k-note'] = el => modal(D.kNoteModal({ id: el.dataset.id }));
    D.forms['k-save'] = (data, form) => {
      try {
        const semanticsJSON = text(data, 'semanticsJSON'), prior = text(data, 'id') ? D.kVersion(text(data, 'id'), Number(data.get('basedOnVersion')) || Number(data.get('expectedVersion')))?.record?.semantics : null;
        const semanticArray = key => { const old = Array.isArray(prior?.[key]) ? prior[key] : [], display = old.map(item => typeof item === 'string' ? item : item.label || item.name || item.text || JSON.stringify(item)).join(['concepts', 'aliases'].includes(key) ? '，' : '\n'); return text(data, key) === display.trim() ? clone(old) : text(data, key).split(['concepts', 'aliases'].includes(key) ? /[,，\n]/ : /\n/).map(s => s.trim()).filter(Boolean); };
        const semantics = semanticsJSON ? safeJSON(data, 'semanticsJSON', {}) : { concepts: semanticArray('concepts'), aliases: semanticArray('aliases'), entities: semanticArray('entities'), mappings: semanticArray('mappings'), relations: semanticArray('relations'), claims: clone(prior?.claims || []), note: text(data, 'semanticNote') };
        const payload = { ...writeBase(data), basedOnVersion: Number(data.get('basedOnVersion')) || undefined, ...Object.fromEntries(['title', 'content', 'category', 'owner', 'source', 'summary', 'scope', 'conditions', 'validFrom', 'validUntil', 'externalConfirmedBy', 'externalConfirmedAt', 'reason'].map(key => [key, text(data, key)])), tags: text(data, 'tags').split(/[,，\n]/).map(s => s.trim()).filter(Boolean), sourceRefs: safeJSON(data, 'sourceRefs', []), originals: safeJSON(data, 'originals', []), semantics };
        return resultFinish(D.kReceive(payload), form);
      } catch (error) { return notify(fail(error.message)); }
    };
    D.forms['k-note'] = (data, form) => resultFinish(D.kAddNote({ ...writeBase(data), text: text(data, 'text') }), form);
    D.forms['k-transition'] = (data, form) => {
      const action = text(data, 'action'), compound = action === 'retire-withdraw';
      const result = D.kTransition({ ...writeBase(data), action: compound ? 'retire' : action, reason: text(data, 'reason') });
      if (!result.ok) return resultFinish(result, form);
      if (compound) {
        const withdrawal = D.kWithdraw({ assetId: text(data, 'id'), target: 'asset', operationId: text(data, 'operationId') + '-withdraw', workspaceId: text(data, 'workspaceId') });
        if (!withdrawal.ok) { clearEditor(form); D.ui.modal = null; D.save(); showOperations(text(data, 'id')); D.toast('本地停用已记录；云端撤回另保真实结果：' + (withdrawal.message || withdrawal.status)); return { ...withdrawal, localResult: result }; }
        return resultFinish({ ...withdrawal, id: text(data, 'id'), message: '本地停用与云端撤回分别记录；历史与已向外返回的副本保留。' }, form, { cloud: true });
      }
      return resultFinish(result, form);
    };
    D.forms['k-publish'] = (data, form) => resultFinish(D.kPublish({ assetId: text(data, 'assetId'), version: Number(data.get('version')), scope: text(data, 'scope'), excerpt: text(data, 'excerpt'), subjectIds: data.getAll('subjectIds').map(String), resourceScope: text(data, 'resourceScope'), taskId: text(data, 'taskId') || undefined, handoffId: text(data, 'handoffId') || undefined, expiresAt: text(data, 'expiresAt') || undefined, audienceNote: text(data, 'audienceNote'), operationId: text(data, 'operationId'), workspaceId: text(data, 'workspaceId'), baselineRevision: data.get('baselineRevision') === null ? Number(data.get('baseRevision')) : Number(data.get('baselineRevision')) }), form, { cloud: true });
    D.forms['k-withdraw'] = (data, form) => { const chosen = withdrawalSelection(form, data); if (!chosen.ok) return notify(chosen); return resultFinish(D.kWithdraw({ ...chosen.selection, operationId: text(data, 'operationId'), workspaceId: text(data, 'workspaceId') }), form, { cloud: true }); };
    D.forms['k-directory'] = data => { const preferences = D.kPrefs(); for (const [key, next] of data.entries()) preferences[key] = ['includeBody', 'includeHistory'].includes(key) ? ['yes', 'on', 'true'].includes(String(next)) : String(next); for (const key of ['includeBody', 'includeHistory']) if (!data.has(key)) preferences[key] = false; D.save(); D.render(); };
    D.actions['k-clear-filters'] = () => { Object.assign(D.kPrefs(), { query: '', category: 'all', owner: 'all', tag: '', provision: 'all', searchMode: 'keyword', cloud: 'all', publication: 'all', archive: 'active', sort: 'recent', searchScope: 'local', mode: 'keyword', includeBody: false, includeHistory: false }); D.save(); D.render(); };
    D.actions['k-source-picker'] = openSourcePicker;
    D.forms['k-source-select'] = data => {
      const back = D.ui.kSourcePickerReturn; if (!back || text(data, 'sourceOwner') !== back.owner) return notify(fail('原接收稿身份已变化，未把来源加入另一份稿件。', 'conflict'));
      const refs = data.getAll('sourceKey').map(item => parse(String(item))); if (refs.some(ref => !ref)) return notify(fail('所选准确来源格式不可读。'));
      const read = refs.map(ref => D.kReadSource(ref)), bad = read.find(result => !good(result)); if (bad) return notify(fail(bad.reason || '所选准确来源暂不可读，原稿保留。'));
      const frame = { ...back.frame, sourceRefs: JSON.stringify(refs) };
      if (refs.length === 1 && !frame.content) { frame.content = read[0].body || ''; if (!frame.title) frame.title = read[0].title || ''; if (!frame.source) frame.source = read[0].source || read[0].title || ''; }
      returnSourcePicker(frame);
    };
    D.actions['k-open-source'] = el => openSource(parse(el.dataset.ref));
    D.actions['k-source-return'] = returnSourcePreview;
    D.actions['k-remove-source'] = el => { const form = formOf('k-save'), ref = parse(el.dataset.ref), field = form?.elements.namedItem('sourceRefs'); if (!field) return; field.value = JSON.stringify((parse(field.value) || []).filter(row => !same(row, ref))); captureEditor(form); D.kMountReceive(form); D.persistPersonal?.(); };
    D.actions['k-original-remove'] = el => { const form = formOf('k-save'), field = form?.elements.namedItem('originals'); if (!field) return; field.value = JSON.stringify((parse(field.value) || []).filter(row => row.id !== el.dataset.original)); captureEditor(form); D.kMountReceive(form); D.persistPersonal?.(); };
    D.actions['k-original-use-text'] = el => { const form = formOf('k-save'), row = (parse(value(form, 'originals')) || []).find(original => original.id === el.dataset.original); if (!row?.text) return notify(fail('该原件没有可靠可读正文。')); const content = field(form, 'content'); if (content.value && content.value !== row.text) return notify(fail('原稿正文已有内容，未自动覆盖；可复制所需文本后明确修改。', 'conflict')); content.value = row.text; if (!value(form, 'title')) field(form, 'title').value = row.name.replace(/\.[^.]+$/, ''); captureEditor(form); D.persistPersonal?.(); };
    D.actions['k-original-download'] = el => { const result = D.kDownloadOriginal(el.dataset.id, Number(el.dataset.version), el.dataset.original); if (!result?.ok) return notify(result); const bytes = Uint8Array.from(atob(result.bytesBase64), char => char.charCodeAt(0)); download(result.name, result.mime, bytes); D.toast('已下载实际保全的原件字节；未云发布或改变授权。'); };
    D.actions['k-export'] = el => { const result = exactExport(el.dataset.id, Number(el.dataset.version)); if (!result?.body) return; download((result.dto.record.title || '知识') + '-v' + el.dataset.version + '.md', 'text/markdown;charset=utf-8', result.body); D.toast('已导出准确知识快照；没有自动发布或证明外部接收。'); };
    D.actions['k-copy'] = async el => { const result = exactExport(el.dataset.id, Number(el.dataset.version)); if (!result?.body) return; try { await navigator.clipboard.writeText(result.body); D.toast('已复制准确版本及来源范围。'); } catch (_) { show('复制准确知识快照', `<label class="field">复制以下准确快照<textarea rows="16" readonly>${h(result.body)}</textarea></label>`, { kind: 'copy', id: el.dataset.id, version: Number(el.dataset.version) }); } };
    D.actions['k-query-local'] = el => { const form = formOf('k-save'); return resultFinish(D.kQueryLocalOperation(el.dataset.id, el.dataset.operation), form); };
    D.actions['k-op-sync'] = el => { const result = D.kSync(el.dataset.operation || el.dataset.id); clearKnownCloudOperation(result); D.save(); showOperations(el.dataset.asset); if (!result.ok) D.toast(result.message || result.reason || result.status); };
    D.actions['k-op-query'] = el => { const result = D.kQueryOperation(el.dataset.operation || el.dataset.id); clearKnownCloudOperation(result); D.save(); showOperations(el.dataset.asset); if (!result.ok) D.toast(result.message || result.reason || result.status); };
    D.actions['k-op-cancel'] = el => { const result = D.kCancelOperation(el.dataset.operation || el.dataset.id); clearKnownCloudOperation(result); D.save(); showOperations(el.dataset.asset); D.toast(result.message || (result.ok ? '本地待发意图已取消。' : '本次未取消，先核对原操作。')); };
    D.actions['k-sync-all'] = () => { const result = D.kSyncAll(); for (const row of result.rows || []) clearKnownCloudOperation(row); D.ui.kBatchResult = clone(result); D.save(); showOperations(null, result); };
    D.forms['k-mcp'] = data => { const request = { query: text(data, 'query'), mode: text(data, 'mode') || 'keyword', subjectId: text(data, 'subjectId'), taskId: text(data, 'taskId') || undefined, handoffId: text(data, 'handoffId') || undefined, offset: 0, limit: 8 }; const result = D.kCloudSearch(request); D.save(); showMcp({ ...request, result, read: null, relations: null, readRequest: null }); };
    D.actions['k-mcp-keyword'] = () => { const state = mcpState(), request = { query: state.query, mode: 'keyword', subjectId: state.subjectId, taskId: state.taskId || undefined, handoffId: state.handoffId || undefined, offset: 0, limit: 8 }; const result = D.kCloudSearch(request); D.save(); showMcp({ ...request, result, read: null, relations: null, readRequest: null }); };
    D.actions['k-mcp-open'] = el => { const request = { assetId: el.dataset.asset || el.dataset.id, version: Number(el.dataset.version) || undefined, publicationId: el.dataset.publication || el.dataset.publicationId || undefined, subjectId: mcpState().subjectId, taskId: mcpState().taskId || undefined, handoffId: mcpState().handoffId || undefined, current: el.dataset.current === 'true', offset: 0, limit: 1200 }; const read = D.kCloudRead(request); D.save(); showMcp({ read, readRequest: request, relations: null }); };
    D.actions['k-mcp-relations'] = el => { const relations = D.kCloudRelations({ assetId: el.dataset.asset || el.dataset.id, version: Number(el.dataset.version) || undefined, publicationId: el.dataset.publication || el.dataset.publicationId || undefined, subjectId: mcpState().subjectId, taskId: mcpState().taskId || undefined, handoffId: mcpState().handoffId || undefined }); D.save(); showMcp({ relations }); };
    D.actions['k-mcp-more'] = el => { const state = mcpState(), offset = Number(el.dataset.offset) || 0; if (el.dataset.kind === 'read' && state.readRequest) { const request = { ...state.readRequest, offset }; showMcp({ read: D.kCloudRead(request), readRequest: request }); } else { const request = { query: state.query, mode: state.mode, subjectId: state.subjectId, taskId: state.taskId || undefined, handoffId: state.handoffId || undefined, offset, limit: 8 }; showMcp({ result: D.kCloudSearch(request) }); } D.save(); };
    D.actions['k-index-rebuild'] = el => { const result = D.kRebuildIndex({ assetId: el.dataset.id || undefined, publicationId: el.dataset.publication || undefined }); D.save(); if (D.ui.detail?.kView?.kind === 'mcp') showMcp({ result: null, read: null, relations: null }); else showOperations(el.dataset.id); D.toast(result.message || '已更新本地派生索引演示；未更改正式知识和授权。'); };
    D.actions['k-retry'] = () => { D.state.knowledgeSimulation.readFailure = false; D.render(); };
    D.actions['k-curate'] = el => curateList({ kind: el.dataset.kind, id: el.dataset.id });
    D.actions['k-related-open'] = el => { const route = String(el.dataset.route || ''), [kind, id] = route.split('/'), readable = kind === 'case' ? D.cReadState?.(id)?.status === 'ready' : kind === 'project' ? D.pReadState?.(id)?.status === 'ready' : kind === 'task' ? !!D.tTask?.(id) : false; if (!readable) return notify(fail('原关联对象暂不可读，未转到另一对象。')); D.ui.detail = null; D.go(route); };
    D.actions['k-impact-open'] = el => {
      const assetId = el.dataset.asset, selectedVersion = Number(el.dataset.version), kind = el.dataset.kind, id = el.dataset.id, path = el.dataset.path || '', relations = D.kRelations(assetId, selectedVersion);
      const row = ['ready', 'partial'].includes(relations.status) && (relations.rows || []).find(value => value.kind === kind && value.id === id && value.path === path && Number(value.version) === selectedVersion);
      if (!row) return notify(fail('这条原准确引用当前无法核对，保留身份，未跳到另一材料或对象。'));
      const readable = kind === 'case' ? D.cReadState?.(id)?.status === 'ready' : kind === 'project' ? D.pReadState?.(id)?.status === 'ready' : kind === 'task' ? !!D.tTask?.(id) : kind === 'goal' ? D.gReadState?.(id)?.status === 'ready' : kind === 'strategy' ? D.sReadState?.(id)?.status === 'ready' : false;
      if (!readable) return notify(fail('原引用所属业务对象当前不可读，未展开其他对象。'));
      D.ui.detail = null;
      if (['goal', 'strategy'].includes(kind)) D.go('management', { view: { managementTab: kind === 'goal' ? 'goals' : 'strategy' } });
      else D.go(kind + '/' + id, { view: kind === 'task' ? { taskTab: /dispatches|handoff/.test(path) ? 'dispatch' : /deliveries|reviews/.test(path) ? 'delivery' : 'brief' } : kind === 'case' ? { caseTab: /recordBook|decisions|feedback/.test(path) ? 'decisions' : 'overview' } : {} });
      D.toast('原引用仍锁定知识v' + selectedVersion + '；已进入原业务材料位置，未用当前材料替代历史准确引用。');
    };
    D.actions['k-prepare-source'] = el => prepareSource(parse(el.dataset.ref));
    D.actions['k-draft-discard'] = () => { const form = document.querySelector('form[data-k-draft-key]'); if (!form) return; clearEditor(form); D.ui.kNoCapture = true; const kind = form.dataset.form, id = value(form, 'id') || value(form, 'assetId'), version = Number(value(form, 'basedOnVersion') || value(form, 'version')); if (kind === 'k-save') D.kOpenReceive({ id: id || undefined, basedOnVersion: version || undefined }); else { D.ui.modal = null; D.render(); } D.ui.kNoCapture = false; D.persistPersonal?.(); D.toast('仅丢弃本份未提交稿，原件正式记录和历史保留。'); };
    D.actions['k-draft-restore-other'] = element => {
      const form = formOf('k-withdraw'), row = draftStore()[element.dataset.key];
      if (!form || !row || !sameDraftOperation(element.dataset.key, row, { ...draftIdentity(form), operationId: element.dataset.operation })) return notify(fail('另一份原稿身份暂不可核对，当前稿保留，未恢复其他对象或空间。', 'conflict'));
      captureEditor(form); restoreFields(form, row.values); if (D.ui.modal) D.ui.modal.kDraftOperationId = row.values.operationId; delete form.dataset.kConsumedOperation; D.kMountForm(form); captureEditor(form); D.persistPersonal?.();
      requestAnimationFrame(() => field(form, 'target')?.focus()); D.toast('已恢复所选独立原稿及其原操作、准确选择和提交基准；当前稿另行保留。');
    };
    const simulationLabels = { readFailure: '本地读取失败', saveFailure: '本地保存失败并回滚', unknownAfterSave: '本地保存后结果未知', operationReadFailure: '本地原操作结果不可读', cloudFailure: '云端请求失败', unknownAfterCloud: '云端回执结果未知', cloudQueryFailure: '云端原操作核对失败', cloudReadFailure: '云端准确读取失败', cloudTimeout: '云端准确读取超时', cloudCancelled: '云端读取已取消', indexBuilding: '语义索引构建中', indexStale: '语义索引已过期', indexFailure: '语义索引失败', unauthorized: '本地写入失权', publishDenied: '云端提供/撤回失权' };
    D.actions['k-simulation'] = () => modal({ title: '知识演示状态', form: 'k-simulation', submitLabel: '应用演示状态', description: '仅当前浏览器合成故障；不连接或改变真实云服务。', body: Object.entries(simulationLabels).map(([key, label]) => `<label class="checkbox-row"><input type="checkbox" name="${key}" value="yes" ${D.state.knowledgeSimulation[key] ? 'checked' : ''}>${h(label)}</label>`).join('') + '<p class="form-hint">索引过期模拟会保留原水位和索引时间；取消仅还原本次模拟，真实过期仍需按范围重建。</p>' });
    D.forms['k-simulation'] = data => { for (const key of Object.keys(simulationLabels).filter(key => key !== 'indexStale')) D.state.knowledgeSimulation[key] = data.get(key) === 'yes'; const stale = D.kSimulateIndexStale?.(data.get('indexStale') === 'yes'); if (!stale?.ok) return notify(stale || fail('索引过期演示入口尚未就绪，未伪造索引状态。')); D.ui.modal = null; D.save(); D.render(); };
    // Compatibility entry points delegate to the same K domain; no legacy writer runs.
    D.actions['asset-receive'] = D.actions['k-receive']; D.actions['asset-revise'] = D.actions['k-revise'];
    D.actions['asset-open'] = el => { const strategy = boundStrategy(el.dataset.id); if (strategy) return D.sOpenExact(strategy.id, Number(el.dataset.version) || strategy.version); return D.actions['k-open'](el); };
    D.actions['asset-manage'] = el => showRead(el.dataset.id, Number(el.dataset.version) || D.kBaseline(el.dataset.id)?.latestVersion);
    D.actions['asset-history'] = D.actions['k-history']; D.actions['asset-publish'] = D.actions['k-publish']; D.actions['asset-withdraw'] = D.actions['k-withdraw'];
    D.actions['asset-cloud-read'] = el => { const id = el.dataset.id, status = D.kCloudStatus(id), version = Number(el.dataset.version) || status.currentVersion; showMcp({ read: D.kCloudRead({ assetId: id, version, subjectId: mcpState().subjectId, taskId: mcpState().taskId || undefined }), readRequest: { assetId: id, version, subjectId: mcpState().subjectId } }); };
    D.forms['asset-save'] = () => notify(fail('旧知识表单已过时；请回原K接收稿核对准确基准，未执行旧写入。', 'conflict'));
    D.forms['asset-confirm-publish'] = D.forms['asset-confirm-withdraw'] = () => notify(fail('旧发布表单没有明确主体和准确提供范围，请用原K提供入口重新核对。', 'conflict'));
    D.actions['asset-sync'] = el => showOperations(el.dataset.id); D.actions['asset-sync-all'] = D.actions['k-sync-all']; D.actions['asset-cancel-pending'] = el => showOperations(el.dataset.id);
    D.forms['asset-search'] = data => { D.kPrefs().query = text(data, 'query'); D.save(); D.render(); };
    D.actions['asset-filter'] = el => { D.kPrefs().category = el.dataset.id; D.save(); D.render(); };
    D.actions['setting-toggle-offline'] = () => { D.state.settings.offline = !D.state.settings.offline; if (!D.state.settings.offline) for (const operation of D.kOperationList().filter(row => ['sent', 'unknown'].includes(row.phase || row.status))) D.kQueryOperation(operation.id); D.save(); D.render(); D.toast(D.state.settings.offline ? '演示离线，云端既有提供范围保持。' : '演示连接恢复；已发操作核原结果，未发意图仍待核对继续。'); };
    const settings = D.views.settings;
    D.views.settings = (...args) => {
      const html = settings(...args); if (D.ui.settingsTab !== 'cloud') return html;
      const operations = D.kOperationList(), pending = operations.filter(row => !['success', 'cancelled'].includes(row.phase || row.status)).length;
      const body = `<section class="card"><div class="card-header"><div><h2 class="card-title">云端知识连接 · 演示</h2><p class="small muted">本地管理与云端提供分开；真实账号和凭据设置继续由O组补齐。</p></div><span class="badge badge-${D.state.settings.offline ? 'amber' : 'green'}">${D.state.settings.offline ? '演示离线' : '演示在线'}</span></div><div class="card-body stack"><p>本原型没有真实MCP地址、网络上传或身份服务。</p><div class="row gap"><button type="button" class="btn btn-secondary" data-action="setting-toggle-offline">${D.state.settings.offline ? '恢复演示连接' : '切换演示离线'}</button><button type="button" class="btn btn-secondary" data-action="k-mcp">体验获准外部读取</button></div><p class="form-hint">恢复连接先核已发送操作；${pending}项待处理。下面与知识页共用同一操作清单。</p></div></section>${D.kOperationsMarkup({ operations })}`;
      return html.replace(/(<div class="asset-settings-content">)[\s\S]*(<\/div><\/div>)$/, '$1' + body + '$2').replace(/(<span class="asset-nav-count">)\d+(<\/span>)/, '$1' + pending + '$2');
    };
    document.addEventListener('change', async event => {
      const input = event.target, form = input.form;
      if (form?.dataset.form === 'k-save' && input.matches('[data-k-original-file]')) {
        const currentOp = value(form, 'operationId'), currentWorkspace = value(form, 'workspaceId');
        for (const file of [...(input.files || [])]) {
          const result = await D.kStoreOriginal(file);
          const live = formOf('k-save'); if (live !== form || value(live, 'operationId') !== currentOp || value(live, 'workspaceId') !== currentWorkspace) { D.toast('原接收稿已变化，文件结果未加入其他稿。'); return; }
          if (!result.ok) { notify(result); continue; }
          const originals = parse(value(form, 'originals')) || []; if (!originals.some(row => row.sha256 === result.original.sha256 && row.name === result.original.name)) originals.push(result.original);
          field(form, 'originals').value = JSON.stringify(originals);
          if (result.text && !value(form, 'content')) field(form, 'content').value = result.text;
          if (!value(form, 'title')) field(form, 'title').value = file.name.replace(/\.[^.]+$/, '');
          captureEditor(form); D.kMountReceive(form); D.persistPersonal?.();
        }
        input.value = '';
      }
      if (form?.dataset.form === 'k-publish') { captureEditor(form); D.kMountPublishPreview(form); D.persistPersonal?.(); }
      if (form?.dataset.form === 'k-withdraw') { D.kMountWithdrawPreview(form); captureEditor(form); D.persistPersonal?.(); }
      if (form?.dataset.form === 'k-mcp') mountHandoffs(form);
    });
    document.addEventListener('input', event => { if (event.target.form?.dataset.form === 'k-publish') D.kMountPublishPreview(event.target.form); });
    D.kInstallSharedProjections?.(); D.kInstallAssistant?.();
  };
})(window.Demo);

(function (D) {
  'use strict';
  const h = D.h, clone = value => value == null ? value : structuredClone(value);
  const readable = value => value && (!D._k?.accessState || !D._k.accessState(value));
  const version = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const label = record => record?.title || '该版名称未记录';
  D.kInstallSharedProjections = () => {
    if (D.kProjectionsInstalled) return; D.kProjectionsInstalled = true;
    const home = D.homeSnapshot, homeOpen = D.homeOpenExactDetail;
    D.homeSnapshot = (...args) => {
      const snapshot = home(...args), events = [], ids = new Set();
      for (const asset of D.state.assets || []) {
        const state = D.kReadState(asset.id); if (state.status !== 'ready') continue;
        const history = D.kHistory(asset.id);
        for (const event of history.events || []) {
          if (!readable(event) || !event.id || !event.at) continue;
          const exact = D.kVersion(asset.id, event.version); if (!['ready', 'body-missing'].includes(exact.status)) continue;
          ids.add(event.id); events.push({ id: event.id, kind: 'knowledge', assetId: asset.id, title: label(exact.record), text: event.text || event.label || '知识管理记录', actor: event.actor || null, at: event.at, source: 'local', workspaceId: D.state.workspace.id, route: 'knowledge', detail: { kind: 'knowledge', id: asset.id, version: event.version, eventId: event.id } });
        }
      }
      const cloud = D.state.knowledgeCloud;
      if (cloud && readable(cloud) && Array.isArray(cloud.operations)) for (const operation of D.kOperationList()) {
        if (!readable(operation) || !operation.id || !operation.createdAt || ['cancelled'].includes(operation.phase)) continue;
        const state = D.kReadState(operation.assetId); if (state.status !== 'ready') continue;
        const publicationId = operation.result?.publicationId || operation.result?.result?.publicationId, exact = D.kVersion(operation.assetId, operation.version);
        const at = operation.completedAt || operation.result?.at || operation.createdAt, eventId = 'knowledge-operation:' + operation.id;
        ids.add(eventId); events.push({ id: eventId, kind: 'knowledge-operation', assetId: operation.assetId, title: ['ready', 'body-missing'].includes(exact.status) ? label(exact.record) : '知识云端操作', text: (operation.kind === 'withdraw' ? '云端撤回' : '云端提供') + ' · ' + ({ success: '已核对模拟回执', unsent: '待核对继续', sent: '已发待确认', unknown: '结果待核对', failed: '失败保留原操作', blocked: '资格待核对' })[operation.phase || operation.status], actor: operation.actor || null, at, source: 'local-simulation', workspaceId: D.state.workspace.id, route: 'knowledge', detail: { kind: 'knowledge-operation', id: operation.assetId, version: operation.version, operationId: operation.id, publicationId } });
      }
      const base = (snapshot.activities || []).filter(row => !ids.has(row.id) && (!row.assetId || D.kReadState(row.assetId).status === 'ready'));
      return { ...snapshot, activities: [...new Map([...base, ...events].map(row => [row.id, row])).values()].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || String(a.id).localeCompare(String(b.id))) };
    };
    D.homeOpenExactDetail = (detail, ...args) => {
      if (detail?.kind === 'knowledge') return D.kOpenExact(detail.id, detail.version);
      if (detail?.kind === 'knowledge-operation') return D.actions['k-operations']({ dataset: { id: detail.id } });
      return homeOpen(detail, ...args);
    };
    const search = D.searchResults, open = D.actions['w-search-open'];
    D.searchResults = (given = {}) => {
      const options = { ...(D.ui.wSearch || { query: '', type: 'all', scope: 'local', includeBody: false, includeHistory: false }), ...given }, original = search(given), existing = original.filter(row => !row.assetId);
      if (!['all', 'knowledge', 'strategy'].includes(options.type || 'all')) return existing;
      const terms = String(options.query || '').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean), byAsset = new Map(), subjectId = D.ui.kMcp?.subjectId || D.kSubjects?.()[0]?.id || 'subject-linyue';
      const append = (assetId, record, dto, source, publicationId) => {
        const strategy = (D.state.strategies || []).find(row => row.assetId === assetId && D.sReadState?.(row.id)?.status === 'ready'), type = strategy && options.type !== 'knowledge' ? 'strategy' : 'knowledge';
        if (options.type === 'strategy' && !strategy) return;
        const current = source === 'local' ? D.kBaseline(assetId)?.latestVersion === dto.version : D.kResolveCurrent?.({ assetId, subjectId, taskId: D.ui.kMcp?.taskId || undefined, handoffId: D.ui.kMcp?.handoffId || undefined })?.publicationId === publicationId;
        if (!options.includeHistory && !current) return;
        const title = label(record), summary = record?.summary || '', body = dto.body || record?.content || '', metadataText = [title, record?.category || '', summary, ...(record?.tags || [])].join('\n').toLocaleLowerCase();
        const match = terms.every(term => metadataText.includes(term) || options.includeBody && body.toLocaleLowerCase().includes(term)); if (!match) return;
        const matchedField = terms.length && terms.some(term => !metadataText.includes(term)) ? '正文' : '名称/摘要', variant = { key: source === 'cloud' ? 'k-cloud:' + publicationId : 'k-local:' + dto.version, source, kind: 'asset', version: dto.version, publicationId, label: (source === 'cloud' ? '云提供' : '本地') + ' v' + dto.version + (source === 'cloud' ? ' · ' + ({ full: '全文', excerpt: '节选', metadata: '基本信息' })[dto.scope || 'full'] : ''), title, summary, body, readable: ['ready', 'body-missing'].includes(dto.status) && typeof body === 'string' && !!body, history: !current, sourceName: record?.source || '', category: record?.category || '', assetId, score: matchedField === '正文' ? 1 : 2, matchedField };
        if (!byAsset.has(assetId)) byAsset.set(assetId, { key: 'asset:' + assetId, type, id: strategy && type === 'strategy' ? strategy.id : assetId, assetId, title, code: assetId, summary, route: strategy && type === 'strategy' ? 'management' : 'knowledge', variants: [], score: variant.score, matchedField });
        byAsset.get(assetId).variants.push(variant);
      };
      if (options.scope !== 'cloud') for (const asset of D.state.assets || []) {
        if (D.kReadState(asset.id).status !== 'ready') continue;
        for (const exactVersion of options.includeHistory ? D.kKnownVersions(asset.id) : [D.kBaseline(asset.id)?.latestVersion]) { const dto = D.kVersion(asset.id, exactVersion); if (['ready', 'body-missing'].includes(dto.status)) append(asset.id, dto.record, dto, 'local'); }
      }
      if (options.scope !== 'local' && !D.state.settings.offline && D.kPublishedSearchRows) for (const dto of D.kPublishedSearchRows({ subjectId, taskId: D.ui.kMcp?.taskId || undefined, handoffId: D.ui.kMcp?.handoffId || undefined }) || []) append(dto.assetId || dto.record?.assetId, dto.record || dto.metadata, dto, 'cloud', dto.publicationId);
      return [...existing, ...byAsset.values()].map(row => row.assetId ? { ...row, variants: row.variants.sort((a, b) => b.score - a.score || Number(b.version) - Number(a.version)) } : row).sort((a, b) => (b.score || 0) - (a.score || 0) || String(a.title).localeCompare(String(b.title), 'zh-CN'));
    };
    D.actions['w-search-open'] = element => {
      const key = element.dataset.variant || ''; if (!key.startsWith('k-')) return open(element);
      const records = D.searchResults({ query: '', type: element.dataset.type || 'all', scope: 'all', includeHistory: true, includeBody: true }), record = records.find(row => row.key === element.dataset.key), variant = record?.variants.find(row => row.key === key);
      if (!record || !variant) return D.error('原准确搜索结果已失效或不可读，没有改用最新或另一发布。');
      D.ui.search = false;
      if (variant.source === 'local') return D.kOpenExact(record.assetId, variant.version);
      return D.actions['k-mcp-open']({ dataset: { asset: record.assetId, version: String(variant.version), publication: variant.publicationId } });
    };
    const goalMarkup = D.gReadMarkup;
    D.gReadMarkup = dto => goalMarkup(dto) + (dto?.status === 'ready' ? `<section class="callout"><div><strong>将已确认内容整理为知识</strong><p>只准备知识稿，目标定义和实绩仍由原G管理。</p></div><button type="button" class="btn btn-secondary btn-small" data-action="k-prepare-source" data-ref="${h(JSON.stringify({ kind: 'goal', id: dto.goalId || dto.id, version: dto.version, workspaceId: D.state.workspace.id }))}">准备知识稿</button></section>` : '');
    const observationMarkup = D.gObservationMarkup;
    D.gObservationMarkup = dto => observationMarkup(dto) + (dto?.status === 'ready' ? `<button type="button" class="btn btn-secondary" data-action="k-prepare-source" data-ref="${h(JSON.stringify({ kind: 'goal', id: dto.goalId, version: dto.goalVersion || dto.record?.goalVersion, recordKind: 'observation', recordId: dto.recordId || dto.record?.id, workspaceId: D.state.workspace.id }))}">沿这份准确观察准备知识稿</button>` : '');
    const deliveryView = D.eDeliveryView;
    D.eDeliveryView = task => deliveryView(task) + `<section class="callout"><div><strong>整理已接收材料为知识</strong><p>明确选择可读材料后准备知识稿；验收或Task完成不会自动入库。</p></div><button type="button" class="btn btn-secondary btn-small" data-action="k-curate" data-kind="delivery" data-id="${h(task.id)}">选择准确材料</button></section>`;
    const caseView = D.views.case;
    D.views.case = id => { const html = caseView(id); return html + (D.cReadState?.(id)?.status === 'ready' ? `<section class="callout"><div><strong>整理已确认决定与反馈</strong><p>选择准确记录进入知识稿，原Case事实和来源保持独立。</p></div><button type="button" class="btn btn-secondary btn-small" data-action="k-curate" data-kind="case" data-id="${h(id)}">选择准确记录</button></section>` : ''); };
    D.kInstallDelegationSeams?.();
  };
})(window.Demo);

(function (D) {
  'use strict';
  const h = D.h, copy = value => value == null ? value : structuredClone(value);
  const text = (data, key) => String(data.get(key) || '').trim();
  function recordOf(config) {
    if (!['e-control', 'e-dispatch', 'e-manual-record', 'e-review', 'e-review-correct'].includes(config?.form)) return null;
    const source = document.createElement('div'); source.innerHTML = config.body || '';
    const value = name => source.querySelector('[name="' + name + '"]')?.value || '';
    if (config.form === 'e-dispatch' && value('dispatchKind') !== 'reassign') return null;
    const taskId = value('taskId'), task = taskId && D.eTask?.(taskId); if (!task) return null;
    let handoffId = value('handoffId');
    if (!handoffId && value('deliveryId')) { const delivery = (task.deliveries || []).find(row => row.id === value('deliveryId') && Number(row.version) === Number(value('deliveryVersion'))); const basis = delivery && D.eDeliveryBasis?.(task, delivery); handoffId = basis?.handoff?.id || ''; }
    const rows = handoffId ? [D.eHandoff?.(task, handoffId)].filter(Boolean) : D.eHandoffs?.(task) || [];
    const choices = rows.map(row => ({ record: row, grants: D.kTaskGrantRows?.(task.id, row.id) || [] })).filter(row => row.grants.length || row.grants.unknown || row.grants.status && row.grants.status !== 'ready');
    if (!choices.length) return null;
    return { taskId, handoffId, choices, operationId: value('operationId') || D.eUid('e-knowledge-operation'), workspaceId: D.state.workspace.id };
  }
  function extraMarkup(context) {
    const selected = context.handoffId || (context.choices.length === 1 ? context.choices[0].record.id : ''), row = context.choices.find(value => value.record.id === selected), grants = row?.grants || [];
    return `<fieldset class="kk-fieldset" data-k-delegation-revoke><legend>本次准确委托的知识读取范围</legend><input type="hidden" name="kGrantTaskId" value="${h(context.taskId)}"><input type="hidden" name="kGrantWorkspaceId" value="${h(context.workspaceId)}"><input type="hidden" name="kGrantOperationId" value="${h(context.operationId + '-knowledge-withdraw')}">${context.handoffId ? `<input type="hidden" name="kGrantHandoffId" value="${h(context.handoffId)}"><p>这次准确委托：说明书v${h(row?.record.briefVersion ?? '未知')} · ${h(row?.record.executor || '原开放委托')}</p>` : `<label class="field">选择要处置的准确委托<select name="kGrantHandoffId"><option value="">请选择，不自动取当前委托</option>${context.choices.map(choice => `<option value="${h(choice.record.id)}" ${choice.record.id === selected ? 'selected' : ''}>说明书v${h(choice.record.briefVersion)} · ${h(choice.record.executor || '原开放委托')}</option>`).join('')}</select></label>`}<p class="small muted">${grants.status && grants.status !== 'ready' ? '原授权来源暂不可读，结果待核对。' : grants.length + '项当前可核专属授权'}${grants.unknown ? '，另有在途提供结果待核对' : ''}。空间及资产通用授权独立保留。</p><label class="checkbox-row"><input type="checkbox" name="kRevokeDelegation" value="yes"><span>本次明确请求撤回所选委托的专属知识读取授权</span></label><p class="form-hint">此勾选不会随草稿或刷新恢复。E的停止/结束事实与云撤权回执分别记录；撤权不证明外部执行已停，已向外返回的内容无法收回。</p></fieldset>`;
  }
  function applicable(form) {
    if (form.dataset.form === 'e-dispatch') return form.elements.namedItem('dispatchKind')?.value === 'reassign';
    if (form.dataset.form === 'e-manual-record') return ['stopped', 'withdrawn'].includes(form.elements.namedItem('fact')?.value);
    if (['e-review', 'e-review-correct'].includes(form.dataset.form)) return form.elements.namedItem('completeTask')?.value === 'yes' && form.elements.namedItem('decision')?.value === 'accepted';
    return form.dataset.form === 'e-control';
  }
  function mount(form) {
    const panel = form?.querySelector('[data-k-delegation-revoke]'); if (!panel) return;
    const allowed = applicable(form), check = form.elements.namedItem('kRevokeDelegation'); panel.hidden = !allowed;
    if (check) { check.disabled = !allowed; const operation = form.elements.namedItem('kGrantOperationId')?.value; if (!allowed) { check.checked = false; if (D.ui.kDelegationChoices) delete D.ui.kDelegationChoices[operation]; } else if (D.ui.kDelegationChoices && Object.hasOwn(D.ui.kDelegationChoices, operation)) check.checked = D.ui.kDelegationChoices[operation]; }
  }
  D.kInstallDelegationSeams = () => {
    if (D.kDelegationSeamsInstalled) return; D.kDelegationSeamsInstalled = true;
    const open = D.openModal, restore = D.restoreDrafts;
    D.openModal = config => { const context = recordOf(config); return open(context ? { ...config, body: config.body + extraMarkup(context) } : config); };
    D.restoreDrafts = (...args) => { restore(...args); document.querySelectorAll('form[data-form]').forEach(mount); };
    for (const name of ['e-control', 'e-dispatch', 'e-manual-record', 'e-review', 'e-review-correct']) {
      const original = D.forms[name]; if (!original) continue;
      D.forms[name] = async (data, form, ...args) => {
        const requested = data.get('kRevokeDelegation') === 'yes', taskId = text(data, 'kGrantTaskId'), handoffId = text(data, 'kGrantHandoffId'), operationId = text(data, 'kGrantOperationId'), workspaceId = text(data, 'kGrantWorkspaceId');
        if (!requested) return original(data, form, ...args);
        if (!form || !applicable(form) || !taskId || !handoffId || !operationId || workspaceId !== D.state.workspace.id || text(data, 'taskId') !== taskId) return D.error('原委托授权处置身份已变化，未改派或撤其他范围；请重新核对原表单。');
        const task = D.eTask?.(taskId), handoff = task && D.eHandoff?.(task, handoffId); if (!handoff) return D.error('所选准确委托暂不可读，未采用当前委托代替。');
        let withdrawal;
        // A new assignee must not start before the explicitly requested old grant disposition is acknowledged.
        if (name === 'e-dispatch') {
          withdrawal = D.kWithdrawDelegation({ taskId, handoffId, operationId, workspaceId, reason: '本次明确改派时撤回原准确委托的专属知识范围' }); D.save();
          if (!withdrawal.ok || withdrawal.rows?.some(row => row.status !== 'success')) { D.ui.kDelegationResult = copy(withdrawal); return D.error('原委托的云端专属授权撤回尚待核对；改派稿保留，未启用新执行者。请到知识待处理核对原操作后继续。'); }
        }
        const result = await original(data, form, ...args);
        if (D.submitFailed) return result;
        if (!withdrawal) withdrawal = D.kWithdrawDelegation({ taskId, handoffId, operationId, workspaceId, reason: '本次结束/停止管理时明确请求撤回该准确委托专属知识范围' });
        D.ui.kDelegationResult = copy(withdrawal); D.save();
        const grantOperation = form.elements.namedItem('kGrantOperationId')?.value; if (D.ui.kDelegationChoices) delete D.ui.kDelegationChoices[grantOperation];
        D.toast(withdrawal.status === 'success' ? 'E管理事实与该准确委托的专属云撤权回执已分别记录；通用授权保留。' : 'E管理事实已记录；云撤权另有待处理结果，请从知识页核对。');
        return result;
      };
    }
    document.addEventListener('change', event => { const form = event.target.form; if (!form?.querySelector('[data-k-delegation-revoke]')) return; if (event.target.name === 'kRevokeDelegation') { D.ui.kDelegationChoices ??= {}; D.ui.kDelegationChoices[form.elements.namedItem('kGrantOperationId')?.value] = event.target.checked; } mount(form); });
  };
})(window.Demo);
