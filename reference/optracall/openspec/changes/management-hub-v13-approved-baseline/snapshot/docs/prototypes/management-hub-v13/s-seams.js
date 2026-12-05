(function (D) {
  'use strict';
  const h = D.h, clone = value => value == null ? value : structuredClone(value);
  const uid = () => D.tUid('strategy-operation');
  const parse = value => { try { return JSON.parse(value || 'null'); } catch (_) { return null; } };
  const text = (data, key) => String(data.get(key) || '').trim();
  const formOf = name => document.querySelector('form[data-form="' + name + '"]');
  const failed = (message, status = 'failed') => ({ ok: false, status, message });
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const boundStrategy = assetId => D.state.strategies.find(s => s.assetId === assetId);
  const read = id => D.sReadState(id);
  const allow = state => state?.status === 'ready';
  const relatedReadable = item => !!item && D._s.belongs(item) && !D._s.denied(item) && !D._s.failed(item) && ['title', 'code', 'status'].every(key => D._s.tree(item[key]));
  const notifyFailure = result => { D.error(result?.message || '本次未保存，原稿和正式记录保留。'); return result; };
  const contentStrategy = (assetId, marker) => boundStrategy(assetId) || D.state.strategies.find(s => s.id === marker || s.id === D.findAsset(assetId)?.strategyId);
  function publicationProblem(assetId, version, marker, pending) {
    const asset = D.findAsset(assetId), strategy = contentStrategy(assetId, marker);
    if (!strategy) return marker || asset?.strategyId ? '原战略正文绑定已变化；发布稿保留，未发布替代内容。' : null;
    const state = read(strategy.id), exact = D.sVersion(strategy.id, version);
    if (!allow(state) || state.asset.id !== assetId || marker && marker !== strategy.id || exact.status !== 'ready') return '原战略准确版或正文绑定暂不可读；发布稿保留，未发布或排队。';
    if (D.state.profile?.readOnly || strategy.readOnly || asset.readOnly) return '当前发布资格不可用；原发布意图保留，未修改云端记录。';
    if (pending && pending.content !== exact.record.content) return '待同步正文与原准确版不一致；原意图保留，未按旧缓存发布。';
    return null;
  }

  function show(title, body, descriptor) {
    const previous = D.ui.detail;
    if (previous?.sView && descriptor?.kind !== 'source' && !same(previous.sView, descriptor) && !(previous.sView.kind === 'relations' && descriptor.kind === 'relations' && previous.sView.id === descriptor.id)) {
      (D.ui.sDetailParents ||= []).push({ detail: clone(previous), focus: D.aCaptureFocus?.(document.activeElement) });
    }
    D.showDetail(title, body);
    if (D.ui.detail) D.ui.detail.sView = descriptor;
  }
  function openModal(config) {
    D.ui.sModalReturn = D.ui.detail?.sView ? { detail: clone(D.ui.detail), focus: D.aCaptureFocus?.(document.activeElement), form: config.form } : null;
    D.openModal(config);
  }
  function parentFromModal() {
    const back = D.ui.sModalReturn; D.ui.sModalReturn = null;
    if (back?.detail) (D.ui.sDetailParents ||= []).push(back);
  }
  function detailBody(view) {
    if (view.kind === 'read') return D.sReadMarkup(D.sDetail(view.id, view.version));
    if (view.kind === 'history') return D.sHistoryMarkup(D.sHistory(view.id));
    if (view.kind === 'compare') return D.sCompareMarkup(D.sCompare(view.id, view.left, view.right));
    if (view.kind === 'event') {
      const dto = D.sHistory(view.id), event = dto.events?.find(row => row.id === view.eventId);
      if (!event) return '<p class="callout callout-amber">原战略事件暂不可读，未显示其他记录代替。</p>';
      return '<p class="form-hint">当前仅查看这项原始业务记录及对应版本。</p>' + D.sHistoryMarkup({ ...dto, events: [event], versions: (dto.versions || []).filter(row => Number(row.version) === Number(event.version)) });
    }
    if (view.kind === 'source') {
      const source = D.sReadSource(view.ref);
      return source.status === 'ready' ? `<h2>${h(source.title || '原准确来源')}</h2>${D.bMarkdown(source.body || '', { prefix: 's-origin-' })}<p class="form-hint">原来源只读，不因登记战略而接管。</p><button class="btn btn-secondary" data-action="s-source-return">返回原位置继续</button>` : `<p class="callout callout-amber">${h(source.reason || '原准确来源暂不可读。')}</p><button class="btn btn-secondary" data-action="s-source-return">返回原位置继续</button>`;
    }
    const dto = D.sRelations(view.id, view.version || 'all');
    return D.sRelationsMarkup({ ...dto, kind: view.relationKind || 'cases', scope: view.scope || 'unfinished', selectedVersion: view.version || 'all' });
  }
  D.sOpenExact = (id, version) => {
    const state = read(id);
    const selected = version == null ? state.strategy?.s?.adoptedVersion || state.strategy?.version : Number(version);
    show('战略方案 · 准确版本', D.sReadMarkup(D.sDetail(id, selected)), { kind: 'read', id, version: selected });
  };

  function restoreFrame(form, frame) {
    if (!form || !frame) return;
    for (const [key, values] of Object.entries(frame)) {
      const list = [...form.elements].filter(el => el.name === key);
      for (const el of list) {
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = values.includes(el.value);
        else if (values.length) el.value = values[0];
      }
    }
  }
  function frameOf(form) {
    const frame = {};
    for (const [key, value] of new FormData(form)) { (frame[key] ||= []).push(String(value)); }
    return frame;
  }
  D.sOpenReceive = ({ id, basedOnVersion, prefill, frame } = {}) => {
    D.captureDrafts?.();
    const state = id ? read(id) : null;
    if (id && (!allow(state) || state.strategy.s.archived)) return failed(state?.strategy?.s?.archived ? '战略已归档；恢复后再接收修订，原稿保留。' : state?.reason || '原战略暂不可读。', 'conflict');
    const base = id ? Number(basedOnVersion || state.strategy.version) : null;
    if (id && D.sVersion(id, base).status !== 'ready') return failed('所选原版正文暂不可读，没有用当前版代替。', 'conflict');
    const snapshots = clone(D.state.personal.drafts || {});
    openModal(D.sReceiveModal({ id, basedOnVersion: base }));
    const form = formOf('s-save');
    if (!form) return failed('接收表单未打开，原候选保留。');
    const old = snapshots[form.dataset.draftKey];
    if (frame) restoreFrame(form, frame);
    if (prefill) {
      const allowed = ['title', 'content', 'summary', 'scope', 'period', 'owner', 'source', 'reason'];
      const fields = allowed.filter(key => Object.hasOwn(prefill, key) && form.elements.namedItem(key)).map(key => ({ key, field: form.elements.namedItem(key), value: String(prefill[key] ?? '') }));
      const conflict = fields.some(row => old && Object.hasOwn(old.values || {}, row.key) && String(old.values[row.key] ?? '') !== row.value && !(prefill.mode === 'append' && row.field.tagName === 'TEXTAREA'));
      if (conflict) { D.state.personal.drafts = snapshots; D.restoreDrafts(); return failed('已有用户接收稿与候选不同；原稿和候选均保留，未覆盖。', 'conflict'); }
      for (const row of fields) {
        const before = row.field.value;
        row.field.value = prefill.mode === 'append' && row.field.tagName === 'TEXTAREA' && before ? !row.value || before === row.value || before.endsWith('\n\n' + row.value) ? before : before + '\n\n' + row.value : row.value;
        row.field.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    D.sMountReceiveSources?.(form);
    D.captureDrafts?.(); D.persistPersonal?.();
    return { ok: true, status: 'draft', form: 's-save', message: '内容已进入战略接收稿，尚未确认保存或采用。' };
  };

  function workSourceMarkup(ref) {
    return `<input type="hidden" name="initialStrategyRef" value="${h(JSON.stringify(ref))}"><label class="checkbox-row" data-s-initial-reference><input type="checkbox" name="useStrategyReference" value="yes" checked><span>附带这份已确认战略的准确参考（不代表采用或云授权）</span></label>`;
  }
  D.sPrepareWork = ({ kind, strategyId, version, fields = {}, baseline, mode = 'append' } = {}) => {
    const state = read(strategyId), source = D.sVersion(strategyId, version);
    if (!allow(state) || source.status !== 'ready') return failed('原战略准确版本暂不可读，未改用其他版本。', 'conflict');
    if (baseline && !same(baseline, D.sBaseline(strategyId))) return failed('战略管理状态或基准已有变化；原候选保留，请核对后重新准备。', 'conflict');
    if (!['task', 'case'].includes(kind)) return failed('请选择Case或Task草稿。');
    D.captureDrafts?.(); D.aCaptureComposer?.();
    const snapshots = clone(D.state.personal.drafts || {});
    const returnTo = D.ui.detail?.sView ? { detail: clone(D.ui.detail), focus: D.aCaptureFocus?.(document.activeElement) } : null;
    D.actions[kind === 'task' ? 'new-task' : 'new-case']({ dataset: {} });
    const form = formOf(kind === 'task' ? 'task-create' : 'create-case');
    if (!form) return failed('原业务草稿入口未打开，没有新建业务。');
    D.ui.sModalReturn = returnTo ? { ...returnTo, form: form.dataset.form } : null;
    const old = snapshots[form.dataset.draftKey];
    const body = fields.content || `# 工作意图\n\n请补充具体希望完成的事项、交付物和验收依据。\n\n# 已确认参考\n\n${source.record.title || '原战略'} · v${Number(version)}。参考不自动成为外部授权。`;
    const wanted = kind === 'task' ? { title: fields.title || '', initialBody: body, summary: fields.summary || '' } : { title: fields.title || '', description: fields.description || fields.summary || `参考「${source.record.title || '原战略'}」v${Number(version)}，请补充本次事项的背景。`, expected: fields.expected || '' };
    const changes = Object.entries(wanted).map(([key, value]) => ({ key, value, field: form.elements.namedItem(key) })).filter(row => row.field);
    const conflict = changes.some(row => old && Object.hasOwn(old.values || {}, row.key) && String(old.values[row.key] ?? '') !== row.value && !(mode === 'append' && row.field.tagName === 'TEXTAREA'));
    const priorRefs = parse(old?.values?.bRefManifest)?.contextRefs || [];
    const oldAssetRef = priorRefs.find(ref => (ref.assetId || ref.id) === state.asset.id);
    const oldAssetSelected = old?.values?.['contextAsset::' + state.asset.id];
    const priorAssetVersion = Number(old?.values?.['contextVersion-' + state.asset.id] || oldAssetRef?.version);
    const sourceConflict = kind === 'task' && oldAssetSelected && (!Number.isInteger(priorAssetVersion) || priorAssetVersion <= 0 || priorAssetVersion !== Number(version))
      || kind === 'case' && old?.values?.initialStrategyRef && !same(parse(old.values.initialStrategyRef), { kind: 'strategy', id: strategyId, version: Number(version), workspaceId: D.state.workspace.id });
    if (conflict || sourceConflict) {
      D.state.personal.drafts = snapshots; D.restoreDrafts();
      return failed('原业务已有未提交稿，内容或准确引用与本候选不同；原稿和候选均保留。', 'conflict');
    }
    for (const row of changes) {
      const before = row.field.value;
      row.field.value = mode === 'append' && row.field.tagName === 'TEXTAREA' && before ? !row.value || before === row.value || before.endsWith('\n\n' + row.value) ? before : before + '\n\n' + row.value : row.value;
      row.field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (kind === 'task') {
      const refs = D.bReadDraftFields?.(form, form._bRefPayload || {}) || {};
      const selected = { assetId: state.asset.id, version: Number(version) };
      const contextRefs = [...(refs.contextRefs || []).filter(ref => (ref.assetId || ref.id) !== selected.assetId), selected];
      D.bMountCreateRefs(form, { id: '', caseId: form.elements.namedItem('caseId')?.value || '', projectId: form.elements.namedItem('projectId')?.value || '' }, { ...refs, contextRefs });
      const details = form.querySelector('details[data-t-create-details]'); if (details) details.open = true;
      const field = form.elements.namedItem('initialBody'); if (field) field.dataset.bEdited = 'yes';
    } else {
      const ref = { kind: 'strategy', id: strategyId, version: Number(version), workspaceId: D.state.workspace.id };
      const hidden = form.elements.namedItem('initialStrategyRef');
      if (hidden) hidden.value = JSON.stringify(ref);
      else form.querySelector('.modal-body').insertAdjacentHTML('beforeend', workSourceMarkup(ref));
      const checkbox = form.elements.namedItem('useStrategyReference'); if (checkbox) checkbox.checked = true;
      D.sMountCaseReference?.(form);
    }
    D.captureDrafts?.();
    if (!D.save()) return failed('草稿仍在当前页面，浏览器保存未成功；尚未创建Case/Task。');
    return { ok: true, status: 'draft', form: form.dataset.form, message: '已带准确参考进入原业务未提交稿；Task仍需选择主Case，保存和外发另行明确。' };
  };

  D.sMountCaseReference = form => {
    if (!form || form.dataset.form !== 'create-case') return;
    const ref = parse(form.elements.namedItem('initialStrategyRef')?.value);
    const box = form.querySelector('[data-s-initial-reference]'); if (!box) return;
    box.hidden = !ref;
    box.style.display = ref ? '' : 'none';
    const label = box.querySelector('[data-s-reference-label]');
    if (label && ref) {
      const result = D.sVersion(ref.id, ref.version);
      label.textContent = result.status === 'ready' ? `附带「${result.record.title || '原战略'}」v${ref.version}准确参考（不代表采用或云授权）` : '原战略参考暂不可读；保原身份，保存前请恢复来源或明确取消参考。';
    }
  };
  D.sMountReceiveSources = form => {
    if (!form || form.dataset.form !== 's-save') return;
    const container = form.querySelector('#s-selected-sources');
    if (container && D.sSourceRowsMarkup) container.innerHTML = D.sSourceRowsMarkup(parse(form.elements.namedItem('sSourceRefs')?.value) || [], form.elements.namedItem('id')?.value || '');
  };

  function finish(result) {
    if (result?.status === 'unknown') {
      D.error('保存结果待核对。请先查原操作，未自动重新保存。');
      if (D.ui.modal) D.ui.modal.body += `<p class="callout callout-amber">结果待核对。<button type="button" class="btn btn-secondary" data-action="s-query" data-id="${h(result.strategyId || '')}" data-operation="${h(result.operationId)}">核对原操作</button></p>`;
      D.render(); return result;
    }
    if (!result?.ok) return notifyFailure(result);
    parentFromModal(); D.ui.modal = null;
    if (result.strategyId) D.sOpenExact(result.strategyId, result.version || D.sReadState(result.strategyId).strategy?.s?.adoptedVersion || D.sReadState(result.strategyId).strategy?.version);
    else D.render();
    D.toast(result.message || '已保存本地战略记录。');
    return result;
  }

  D.sInstall = () => {
    D.sEnsure();
    const management = D.views.management;
    D.views.management = () => {
      if (D.ui.managementTab === 'goals') {
        const original = { assets: D.state.assets, strategies: D.state.strategies, goals: D.state.goals };
        try {
          D.state.assets = original.assets.filter(D.inHomeWorkspace);
          D.state.strategies = original.strategies.filter(s => allow(read(s.id)));
          D.state.goals = original.goals.filter(relatedReadable);
          if (D.ui.sGoalStrategyId) D.state.goals = D.state.goals.filter(g => g.strategyId === D.ui.sGoalStrategyId);
          const banner = D.ui.sGoalStrategyId ? `<p class="callout callout-purple">当前仅显示该战略已知关联目标；旧关系未记录战略版，不补为当前采用版。<button data-action="s-clear-goal-filter" class="btn btn-quiet">查看全部目标</button></p>` : '';
          return banner + management();
        } finally { Object.assign(D.state, original); }
      }
      const count = D.sDirectory().counts?.all ?? '—';
      const goals = D.state.goals.filter(relatedReadable).length;
      return `<div class="page-heading"><div><p class="eyebrow">DIRECTION & OUTCOMES</p><h1 class="page-title">战略与目标</h1><p class="page-description">接收已确认成果，管理采用、版本和关联；不阻塞Case与任务。</p></div><div class="page-actions"><button class="btn btn-primary" data-action="s-receive">${D.icon('plus')}接收已确认战略</button><button class="btn btn-quiet" data-action="s-simulation">演示状态</button></div></div><div class="tabs asset-main-tabs" role="tablist" aria-label="战略与目标"><button class="tab active" role="tab" aria-selected="true" data-action="management-tab" data-id="strategy">战略方案 <span>${count}</span></button><button class="tab" role="tab" aria-selected="false" data-action="management-tab" data-id="goals">目标与进展 <span>${goals}</span></button></div>${D.sPageMarkup()}`;
    };
    const render = D.render;
    D.render = () => { D.sEnsure(); const view = D.ui.detail?.sView; if (view) D.ui.detail.body = detailBody(view); return render(); };
    const restore = D.restoreDrafts;
    D.restoreDrafts = (...args) => { const result = restore(...args); D.sMountCaseReference(formOf('create-case')); D.sMountReceiveSources(formOf('s-save')); return result; };
    const tab = D.actions['management-tab'];
    D.actions['management-tab'] = element => { D.ui.sGoalStrategyId = ''; return tab(element); };
    D.actions['s-clear-goal-filter'] = () => { D.ui.sGoalStrategyId = ''; D.render(); };
    const go = D.go;
    D.go = (...args) => { D.ui.sDetailParents = []; D.ui.sModalReturn = null; D.ui.sSourcePreviewReturn = null; return go(...args); };
    const closeModal = D.closeModal;
    D.closeModal = () => {
      const form = D.ui.modal?.form, source = form === 's-source-select' ? D.ui.sSourceReturn : null, back = D.ui.sModalReturn;
      closeModal();
      if (source) {
        D.ui.sSourceReturn = null;
        const result = D.sOpenReceive(source); D.ui.sModalReturn = source.modalReturn;
        if (!result.ok) return notifyFailure(result);
        D.aRestoreFocus?.(source.focus); return;
      }
      if (back && back.form === form) { D.ui.sModalReturn = null; D.ui.detail = back.detail; D.render(); D.aRestoreFocus?.(back.focus); }
    };
    D.actions['close-modal'] = () => D.closeModal();
    D.actions['s-open'] = el => D.sOpenExact(el.dataset.id, el.dataset.version ? Number(el.dataset.version) : undefined);
    D.actions['s-receive'] = () => { const r = D.sOpenReceive(); if (!r.ok) notifyFailure(r); };
    D.actions['s-revise'] = el => { const r = D.sOpenReceive({ id: el.dataset.id, basedOnVersion: el.dataset.version }); if (!r.ok) notifyFailure(r); };
    D.actions['s-history'] = el => show('战略版本与采用记录', D.sHistoryMarkup(D.sHistory(el.dataset.id)), { kind: 'history', id: el.dataset.id });
    D.actions['s-event'] = el => {
      const state = read(el.dataset.id), event = allow(state) && D.sHistory(el.dataset.id).events.find(row => row.id === el.dataset.event);
      if (!event) return D.error('原战略记录暂不可读，未打开其他事件。');
      const view = { kind: 'event', id: el.dataset.id, eventId: event.id };
      show('战略正式记录', detailBody(view), view);
    };
    D.actions['s-compare'] = el => openModal(D.sCompareModal({ id: el.dataset.id, left: el.dataset.left, right: el.dataset.right }));
    D.forms['s-compare'] = data => { const view = { kind: 'compare', id: text(data, 'id'), left: Number(data.get('left')), right: Number(data.get('right')) }; parentFromModal(); D.ui.modal = null; show('战略版本比较', detailBody(view), view); };
    for (const action of ['adopt', 'stop', 'archive', 'restore']) D.actions['s-' + action] = el => {
      const state = read(el.dataset.id); if (!allow(state)) return D.error(state.reason || '原战略暂不可读。');
      openModal(D.sTransitionModal({ id: el.dataset.id, action, version: el.dataset.version }));
    };
    D.forms['s-transition'] = data => finish(D.sTransition({ id: text(data, 'id'), operationId: text(data, 'operationId'), expectedRevision: Number(data.get('baseRevision')), expectedAssetId: text(data, 'expectedAssetId'), expectedAssetVersion: Number(data.get('expectedAssetVersion')) || undefined, action: text(data, 'action'), version: Number(data.get('version')) || undefined, reason: text(data, 'reason') }));
    D.forms['s-save'] = data => {
      const refs = parse(data.get('sSourceRefs'));
      if (refs != null && !Array.isArray(refs)) return D.error('原来源身份格式不可读，草稿保留。');
      return finish(D.sReceive({ id: text(data, 'id') || undefined, operationId: text(data, 'operationId'), expectedRevision: text(data, 'baseRevision') === '' ? undefined : Number(data.get('baseRevision')), expectedLatestVersion: Number(data.get('latestVersion')) || undefined, expectedAssetId: text(data, 'expectedAssetId'), expectedAssetVersion: Number(data.get('expectedAssetVersion')) || undefined, basedOnVersion: Number(data.get('basedOnVersion')) || undefined, ...Object.fromEntries(['title', 'summary', 'scope', 'period', 'owner', 'source', 'externalConfirmedBy', 'externalConfirmedAt', 'reason'].map(k => [k, text(data, k)])), content: String(data.get('content') || ''), sourceRefs: refs || [], adopt: data.get('sMode') === 'adopt' }));
    };
    D.actions['s-query'] = el => finish(D.sQueryOperation(el.dataset.id, el.dataset.operation));
    D.forms['s-directory'] = data => { Object.assign(D.sPrefs(), Object.fromEntries(['query', 'filter', 'sort'].map(k => [k, text(data, k)]))); D.save(); D.render(); };
    D.actions['s-clear-filters'] = () => { Object.assign(D.sPrefs(), { query: '', filter: 'active', sort: 'recent' }); D.save(); D.render(); };
    document.addEventListener('change', event => { if (event.target.matches('[data-s-pref]')) event.target.form?.requestSubmit(); });
    D.actions['s-relations'] = el => { const view = { kind: 'relations', id: el.dataset.id, version: el.dataset.sVersion || el.dataset.version || 'all', relationKind: el.dataset.kind || 'cases', scope: 'unfinished' }; show('战略关联 · 准确来源', detailBody(view), view); };
    D.actions['s-relation-version'] = el => { const view = { ...D.ui.detail?.sView, version: el.dataset.sVersion || 'all' }; if (view.id) show('战略关联 · 准确来源', detailBody(view), view); };
    D.actions['s-relation-scope'] = el => { const view = { ...D.ui.detail?.sView, scope: el.dataset.scope || 'unfinished' }; if (view.id) show('战略关联 · 准确来源', detailBody(view), view); };
    D.actions['s-open-case'] = el => { const c = D.cCase(el.dataset.id); if (!relatedReadable(c)) return D.error('原Case暂不可读。'); D.ui.detail = null; D.go('case/' + c.id); };
    D.actions['s-open-goal'] = el => { const goal = D.state.goals.find(g => g.id === el.dataset.id && relatedReadable(g)); if (!goal) return D.error('原目标暂不可读。'); D.ui.detail = null; D.ui.sGoalStrategyId = el.dataset.strategy || goal.strategyId || ''; D.go('management', { view: { managementTab: 'goals', sGoalStrategyId: D.ui.sGoalStrategyId } }); };
    D.actions['s-retry'] = () => { D.state.strategySimulation.readFailure = false; D.render(); };
    D.actions['s-simulation'] = () => D.openModal({ title: '战略演示状态', description: '仅本浏览器合成状态，不改变真实网络或服务配置。', form: 's-simulation', submitLabel: '应用演示状态', body: ['saveFailure', 'unknownAfterSave', 'readFailure'].map((key, index) => `<label class="checkbox-row"><input type="checkbox" name="${key}" value="yes" ${D.state.strategySimulation[key] ? 'checked' : ''}>${['保存失败（回滚正式业务，保留原稿）', '保存后结果未知（先核原操作，不重复提交）', '战略读取失败（普通其他管理继续）'][index]}</label>`).join('') });
    D.forms['s-simulation'] = data => { for (const key of ['saveFailure', 'unknownAfterSave', 'readFailure']) D.state.strategySimulation[key] = data.get(key) === 'yes'; D.ui.modal = null; D.save(); D.render(); };
    D.actions['s-prepare-task'] = el => { const r = D.sPrepareWork({ kind: 'task', strategyId: el.dataset.id, version: Number(el.dataset.version) }); if (!r.ok) notifyFailure(r); };
    D.actions['s-prepare-case'] = el => { const r = D.sPrepareWork({ kind: 'case', strategyId: el.dataset.id, version: Number(el.dataset.version) }); if (!r.ok) notifyFailure(r); };
    D.actions['s-open-assistant'] = el => {
      const state = read(el.dataset.id), version = Number(el.dataset.version) || state.strategy?.s?.adoptedVersion || state.strategy?.version;
      if (!allow(state) || D.sVersion(el.dataset.id, version).status !== 'ready') return D.error('原战略准确版暂不可读，没有用其他版本讨论。');
      return D.openAssistant('', undefined, { owner: { kind: 'asset', id: state.asset.id, purpose: 'strategy-management', basis: { kind: 'saved', version }, strategyId: state.strategy.id, strategyVersion: version } });
    };

    D.actions['s-source-picker'] = () => {
      const form = formOf('s-save'); if (!form) return;
      D.captureDrafts();
      const initial = parse(form.dataset.initialValues) || {};
      D.ui.sSourceReturn = { id: form.elements.namedItem('id')?.value || undefined, basedOnVersion: Number(form.elements.namedItem('basedOnVersion')?.value) || undefined, frame: frameOf(form), contentEdited: form.elements.namedItem('content')?.value !== String(initial.content || ''), modalReturn: clone(D.ui.sModalReturn), focus: D.aCaptureFocus?.(document.activeElement) };
      const selected = parse(form.elements.namedItem('sSourceRefs')?.value) || [], rows = D.sSources();
      for (const ref of selected) if (!rows.some(row => same(row.ref, ref))) rows.push({ key: JSON.stringify(ref), ref, label: '保留原准确来源（暂不可读，可明确取消）' });
      D.openModal({ title: '选择准确来源', form: 's-source-select', wide: true, submitLabel: '使用所选来源并返回', description: '单份来源可带入尚未改写的正文；已有用户输入保留。原知识和原交付不会被改写。', body: `<div class="asset-checkbox-list">${rows.map(row => `<label><input type="checkbox" name="sourceKey" value="${h(row.key)}" ${selected.some(ref => same(ref, row.ref)) ? 'checked' : ''}><span>${h(row.label)}</span></label>`).join('') || '<p>当前没有可读的已接收来源，可直接粘贴已确认方案。</p>'}</div><p class="form-hint">多份来源只保留引用，由你确认最终正文；取消勾选表示新接收稿不沿用该输入引用，旧版本保留原来源。</p>` });
    };
    D.forms['s-source-select'] = data => {
      const frame = D.ui.sSourceReturn; if (!frame) return D.error('原接收稿位置暂不可读。');
      const refs = data.getAll('sourceKey').map(parse); if (refs.some(ref => !ref)) return D.error('所选准确来源身份不可读。');
      const unreadable = refs.map(ref => D.sReadSource(ref)).find(source => source.status !== 'ready');
      if (unreadable) return D.error(unreadable.reason || '所选准确来源暂不可读；原稿与选择保留，未带入正文。');
      const next = { ...frame.frame, sSourceRefs: [JSON.stringify(refs)] };
      if (refs.length === 1 && !frame.contentEdited) {
        const source = D.sReadSource(refs[0]);
        if (source.status === 'ready') { next.content = [source.body]; if (!next.title?.[0]) next.title = [source.title || '']; if (!next.source?.[0]) next.source = [source.source || source.title || '']; }
      }
      const result = D.sOpenReceive({ ...frame, frame: next });
      if (!result.ok) return notifyFailure(result);
      D.ui.sSourceReturn = null; D.ui.sModalReturn = frame.modalReturn;
      D.toast(refs.length === 1 && !frame.contentEdited ? '所选原件已预填接收稿，尚未保存或采用。' : '来源已保留，已有用户正文未覆盖。');
    };
    D.actions['s-open-source'] = el => {
      const ref = parse(el.dataset.ref); const source = ref && D.sReadSource(ref);
      if (source?.status !== 'ready') return D.error(source?.reason || '原准确来源暂不可读。');
      const form = formOf('s-save'); D.captureDrafts();
      D.ui.sSourcePreviewReturn = { modal: clone(D.ui.modal), detail: clone(D.ui.detail), frame: form ? frameOf(form) : null, focus: D.aCaptureFocus?.(document.activeElement) };
      D.ui.modal = null; D.ui.detail = null;
      const view = { kind: 'source', ref }; show('原准确来源', detailBody(view), view);
    };
    const closeDetail = D.actions['close-detail'];
    D.actions['close-detail'] = () => {
      const back = D.ui.sSourcePreviewReturn;
      if (!back || D.ui.detail?.sView?.kind !== 'source') {
        const parent = D.ui.detail?.sView && D.ui.sDetailParents?.pop();
        if (parent) { D.ui.detail = parent.detail; D.render(); D.aRestoreFocus?.(parent.focus); return; }
        return closeDetail();
      }
      D.ui.sSourcePreviewReturn = null; D.ui.detail = null;
      const id = back.frame?.id?.[0];
      if (back.modal && id && !allow(read(id))) return D.error('原接收对象当前不可读，输入保留，未展开旧正文。');
      if (back.modal) { D.openModal(back.modal); restoreFrame(formOf('s-save'), back.frame); D.sMountReceiveSources(formOf('s-save')); }
      else { D.ui.detail = back.detail; D.render(); }
      D.aRestoreFocus?.(back.focus);
    };
    D.actions['s-source-return'] = () => D.actions['close-detail']();
    D.actions['s-apply-source'] = el => {
      const ref = parse(el.dataset.ref), source = ref && D.sReadSource(ref), form = formOf('s-save');
      if (!form || source?.status !== 'ready') return D.error('准确来源或原接收稿暂不可读。');
      const content = form.elements.namedItem('content');
      if (content.value.trim() && content.value !== source.body) return D.error('接收稿已有正文，未覆盖。请先阅读原来源并在稿中明确调整。');
      content.value = source.body; form.elements.namedItem('sSourceRefs').value = JSON.stringify([source.ref]);
      const title = form.elements.namedItem('title'); if (!title.value) title.value = source.title || '';
      const origin = form.elements.namedItem('source'); if (!origin.value) origin.value = source.source || source.title || '';
      content.dispatchEvent(new Event('input', { bubbles: true })); D.captureDrafts(); D.persistPersonal();
    };

    D.actions['management-receive-strategy'] = D.actions['s-receive'];
    D.actions['management-revise-strategy'] = D.actions['s-revise'];
    D.actions['management-strategy-history'] = D.actions['s-history'];
    D.forms['management-save-strategy'] = () => D.error('旧战略表单已替换；请从当前接收入口继续，未改正式战略。');
    const assetRevise = D.actions['asset-revise'], assetSave = D.forms['asset-save'], assetOpen = D.actions['asset-open'], assetHistory = D.actions['asset-history'], assetPublish = D.actions['asset-publish'], assetConfirmPublish = D.forms['asset-confirm-publish'], assetSync = D.actions['asset-sync'], assetSyncAll = D.actions['asset-sync-all'];
    D.actions['asset-revise'] = el => { const s = boundStrategy(el.dataset.id); return s ? D.actions['s-revise']({ dataset: { id: s.id } }) : assetRevise(el); };
    D.forms['asset-save'] = (data, ...rest) => boundStrategy(text(data, 'id')) ? D.error('该内容属于正式战略；请到战略接收修订，未从知识入口改写。') : assetSave(data, ...rest);
    D.actions['asset-open'] = el => { const s = boundStrategy(el.dataset.id); return s ? D.sOpenExact(s.id, Number(el.dataset.version) || s.version) : assetOpen(el); };
    D.actions['asset-history'] = el => { const s = boundStrategy(el.dataset.id); return s ? D.actions['s-history']({ dataset: { id: s.id } }) : assetHistory(el); };
    D.actions['asset-publish'] = el => {
      const id = el.dataset.id, strategy = contentStrategy(id), version = Number(el.dataset.version) || strategy?.version;
      if (strategy) { const problem = publicationProblem(id, version, strategy.id); if (problem) return D.error(problem); }
      const result = assetPublish(el);
      if (strategy && D.ui.modal?.form === 'asset-confirm-publish') {
        D.ui.modal.body = `<input type="hidden" name="sStrategyId" value="${h(strategy.id)}">` + D.ui.modal.body;
        D.render();
        const select = formOf('asset-confirm-publish')?.elements.namedItem('version'); if (select) select.value = String(version);
      }
      return result;
    };
    D.forms['asset-confirm-publish'] = data => {
      const problem = publicationProblem(text(data, 'id'), Number(data.get('version')), text(data, 'sStrategyId'));
      return problem ? D.error(problem) : assetConfirmPublish(data);
    };
    D.actions['asset-sync'] = el => {
      const asset = D.findAsset(el.dataset.id), pending = asset?.pendingPublication;
      if (pending?.kind === 'publish') { const problem = publicationProblem(asset.id, Number(pending.version), undefined, pending); if (problem) return D.error(problem); }
      return assetSync(el);
    };
    D.actions['asset-sync-all'] = (...args) => {
      for (const asset of D.state.assets) {
        const pending = asset.pendingPublication;
        if (pending?.kind !== 'publish') continue;
        const problem = publicationProblem(asset.id, Number(pending.version), undefined, pending);
        if (problem) return D.error('本批存在暂不可核对的战略发布；整批意图保留，尚未同步。' + problem);
      }
      return assetSyncAll(...args);
    };
    D.actions['s-publish'] = el => {
      const state = read(el.dataset.id), version = Number(el.dataset.version); if (!allow(state) || D.sVersion(el.dataset.id, version).status !== 'ready') return D.error('所选战略准确版暂不可读。');
      D.actions['asset-publish']({ dataset: { id: state.asset.id, version } });
      const select = formOf('asset-confirm-publish')?.elements.namedItem('version'); if (select) select.value = String(version);
      D.captureDrafts(); D.persistPersonal();
    };
    const resolve = D.cResolveReference;
    D.cResolveReference = value => {
      const ref = typeof value === 'string' ? parse(value) : value;
      if (ref?.kind !== 'strategy') return resolve(value);
      if (typeof ref.id !== 'string' || !D.inHomeWorkspace(ref) || !D.tReadableTree(ref)) return { readable: false, reason: '原战略引用身份或可读范围不匹配，未读取其他对象。', content: null, meta: { kind: 'strategy' } };
      value = ref;
      const result = D.sVersion(value.id, value.version);
      return result.status === 'ready' ? { readable: true, title: result.record.title || '原战略 · 名称未记录', version: Number(value.version), content: result.record.content, source: result.record.source || null, period: result.record.period || null, reason: null, meta: { kind: 'strategy', currentVersion: read(value.id).strategy.version, adoptedVersion: read(value.id).strategy.s.adoptedVersion, adoptionState: D.sDetail(value.id, value.version).adoptionState, archived: read(value.id).strategy.s.archived, assetId: read(value.id).asset.id } } : { readable: false, title: '原准确战略暂不可读', version: value.version, reason: result.reason || '准确版本缺失，未使用当前版代替。', content: null, meta: { kind: 'strategy' } };
    };
    const home = D.homeSnapshot;
    D.homeSnapshot = (...args) => {
      const snapshot = home(...args), events = [];
      const labels = { receive: '接收已确认战略', 'receive-adopt': '接收并采用战略', revise: '接收战略新版本', 'revise-adopt': '接收并采用战略新版', adopt: '采用战略准确版', stop: '停止采用战略', archive: '归档战略', restore: '恢复战略目录' };
      for (const strategy of D.state.strategies || []) {
        if (!allow(read(strategy.id))) continue;
        for (const event of D.sHistory(strategy.id).events) {
          if (!event.id) continue;
          const version = D.sVersion(strategy.id, event.version), title = version.record?.title || '原战略 · 准确名称未记录';
          events.push({ id: event.id, kind: 'strategy', strategyId: strategy.id, title, text: labels[event.action] || event.action || event.kind || '战略业务记录', actor: event.actor || null, at: event.at || null, source: event.source || 'local', workspaceId: D.state.workspace.id, route: 'management', view: { managementTab: 'strategy' }, detail: { kind: 'strategy', id: strategy.id, version: event.version, eventId: event.id } });
        }
      }
      const canonicalIds = new Set((D.state.strategies || []).flatMap(strategy => (strategy.s?.events || []).map(event => event.id).filter(Boolean)));
      const base = (snapshot.activities || []).filter(row => {
        if (canonicalIds.has(row.id)) return false;
        const strategyId = row.strategyId || (row.detail?.kind === 'strategy' ? row.detail.id : null);
        return !strategyId || allow(read(strategyId)) && !D._s.accessState(row);
      });
      const all = new Map([...base, ...events].map(row => [row.id, row]));
      return { ...snapshot, activities: [...all.values()].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || String(a.id).localeCompare(String(b.id))) };
    };
    const homeDetail = D.homeOpenExactDetail;
    D.homeOpenExactDetail = (detail, ...args) => detail?.kind === 'strategy' ? detail.eventId ? D.actions['s-event']({ dataset: { id: detail.id, event: detail.eventId } }) : D.sOpenExact(detail.id, detail.version) : homeDetail(detail, ...args);
    D.sInstallAssistant?.();
  };
})(window.Demo);
