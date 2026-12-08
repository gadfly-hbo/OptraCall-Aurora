(function (D) {
  'use strict';
  const copy = value => value == null ? value : structuredClone(value);
  const text = (data, name) => String(data.get(name) ?? '').trim();
  const result = (ok, status, message, extra = {}) => ({ ok, status, message, mock: true, simulated: true, ...extra });
  const forms = ['o-model', 'o-collaboration', 'o-cloud', 'o-channel-demo'];
  const fields = {
    'o-model': ['assistantName', 'provider', 'model', 'baseUrl', 'location', 'credentialPreset'],
    'o-collaboration': ['preferredExecutor', 'handoffChannel'],
    'o-cloud': ['name', 'endpoint', 'accountId', 'cloudWorkspaceId', 'credentialPreset'],
    'o-channel-demo': ['channelId', 'status', 'preset']
  };
  const phase = row => row?.phase || row?.status;
  const pending = row => ['unsent', 'sent', 'unknown', 'failed', 'blocked'].includes(phase(row));
  const currentForm = name => document.querySelector('form[data-form="' + name + '"]');
  const scopeKey = () => JSON.stringify([D.state.workspace?.id, D.state.profile?.id || 'local-operator']);
  function draftBucket() {
    D.state.personal ??= {};
    D.state.personal.oSettingsDrafts ??= {};
    return D.state.personal.oSettingsDrafts[scopeKey()] ??= {};
  }
  function savedFields(name) {
    if (name === 'o-channel-demo') {
      const channel = D.oChannelConnections?.().rows?.find(row => row.id === 'github-market');
      return { channelId: 'github-market', status: channel?.status || 'unknown', preset: channel?.preset || 'primary' };
    }
    const config = D.oGetSettings?.() || {}, source = name === 'o-model' ? config.model || {} : name === 'o-cloud' ? config.cloud || {} : config.collaboration || {};
    return Object.fromEntries(fields[name].map(key => [key, String(source[key === 'provider' ? 'providerId' : key === 'model' ? 'modelId' : key] ?? '')]));
  }
  function rawFields(form) {
    return Object.fromEntries([...(fields[form.dataset.form] || []), 'expectedRevision'].filter(name => form.elements.namedItem(name)).map(name => [name, String(form.elements.namedItem(name).value ?? '')]));
  }
  function isDirty(form) {
    if (!form) return false;
    const saved = savedFields(form.dataset.form), current = rawFields(form), revision = D.oGetSettings?.().revision;
    return Object.keys(saved).some(key => Object.hasOwn(current, key) && current[key] !== saved[key]) || Number(current.expectedRevision) !== Number(revision);
  }
  function markForms() {
    for (const name of forms) {
      const form = currentForm(name); if (!form) continue;
      form.dataset.oWorkspace ||= D.state.workspace.id;
      form.dataset.oOperator ||= D.state.profile?.id || 'local-operator';
      for (const element of form.elements) element.dataset.noDraft = 'true';
    }
  }
  function captureForms() {
    if (D.skipCapture || D.ui.oSkipCapture) return;
    const drafts = draftBucket();
    for (const name of forms) {
      const form = currentForm(name); if (!form || form.dataset.oWorkspace !== D.state.workspace.id || form.dataset.oOperator !== (D.state.profile?.id || 'local-operator')) continue;
      if (isDirty(form)) drafts[name] = { ...rawFields(form), workspaceId: form.dataset.oWorkspace, operatorKey: form.dataset.oOperator };
      else delete drafts[name];
    }
    D.ui.oFormDrafts = drafts;
  }
  function paint({ skipCapture = false } = {}) {
    const before = D.ui.oSkipCapture; D.ui.oSkipCapture = skipCapture;
    try { D.ui.oFormDrafts = draftBucket(); D.render(); } finally { D.ui.oSkipCapture = before; }
  }
  function setFeedback(out, form) {
    D.ui.oFeedback = { ok: !!out?.ok, status: out?.status || 'failed', message: out?.message || '本次操作没有完成，原输入保留。', form: form?.dataset.form || null };
  }
  function storageFeedback() {
    const state = D.ui.oStorageState; if (!state) return;
    const failed = state.status === 'failed', saved = state.status === 'saved';
    // Update only the status projection. Rendering/capturing here would observe
    // a transaction's not-yet-committed candidate or replace a user's input.
    const note = document.querySelector('.sidebar-note'), strong = note?.querySelector('strong');
    if (strong) {
      const dot = strong.querySelector('.status-dot') || document.createElement('i');
      dot.className = 'status-dot' + (failed || D.state.settings?.offline ? ' offline' : '');
      strong.replaceChildren(dot, document.createTextNode(failed ? '本地保存未完成' : D.state.settings?.offline ? '本地模式 · 云端待连接' : saved ? '本地已保存' : '本地保存待核对'));
      const description = note.querySelector('span');
      if (description) description.textContent = failed ? '当前输入仍在页面，请修复保存条件' : D.state.settings?.offline ? '知识发布将在恢复连接后同步' : '让每一次推进都有迹可循';
    }
    const head = document.querySelector('.oo-storage-head > div');
    if (head) {
      const h = D.h, at = state.lastSuccessAt ? D.time ? D.time(state.lastSuccessAt) : state.lastSuccessAt : '尚无可核时间';
      head.innerHTML = `<span class="oo-badge oo-status-${failed ? 'failed' : saved ? 'saved' : 'unknown'}">${failed ? '本地保存未完成' : saved ? '本浏览器实际保存成功' : '待核对'}</span><p class="oo-body-copy">当前浏览器独立v13数据；非生产SQLite/文件库</p><p class="form-hint">最近成功保存：${h(at)}</p>${failed ? `<p class="form-hint" data-o-storage-feedback role="status">${h(state.reason || '当前输入保留，尚不能保证刷新恢复。')}</p>` : ''}`;
    }
  }
  function notify(out, form) {
    setFeedback(out, form);
    if (out?.status === 'save-failed' && !out.configurationSaved) D.ui.oStorageState = { ...D.ui.oStorageState, status: 'failed', lastAttemptAt: new Date().toISOString(), reason: out.message || '本地保存未完成，当前输入保留。' };
    storageFeedback();
    if (!out?.ok) {
      D.submitFailed = true; D.error(D.ui.oFeedback.message);
      if (form?.isConnected && !form.closest('.modal')) {
        let box = form.querySelector('[data-o-form-result]');
        if (!box) { box = document.createElement('div'); box.dataset.oFormResult = ''; box.className = 'callout callout-amber'; box.setAttribute('role', 'alert'); form.prepend(box); }
        box.textContent = D.ui.oFeedback.message;
      }
    } else D.toast(D.ui.oFeedback.message);
    return out;
  }
  function cleanActionForm(name) {
    const form = currentForm(name); captureForms();
    if (form && isDirty(form)) { notify(result(false, 'conflict', '请先保存或丢弃未提交配置稿；本次只校验已保存配置，未使用当前输入替换。'), form); return null; }
    return form || { elements: { namedItem: () => null }, dataset: { form: name } };
  }
  function revisionOf(form) { return Number(form?.elements.namedItem('expectedRevision')?.value ?? D.oGetSettings?.().revision); }
  function advanceRevision(previous, next) {
    if (!Number.isSafeInteger(Number(next))) return;
    for (const name of forms) {
      const live = currentForm(name), revision = live?.elements.namedItem('expectedRevision');
      if (revision && live.dataset.oWorkspace === D.state.workspace.id && Number(revision.value) === previous) revision.value = String(next);
      const draft = draftBucket()[name];
      if (draft && Number(draft.expectedRevision) === previous) draft.expectedRevision = String(next);
    }
  }
  function scopeOf(form) { return form?.dataset.oWorkspace || D.state.workspace.id; }
  function download(textValue, filename, type = 'application/json;charset=utf-8') {
    const blob = new Blob([textValue], { type }), href = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = href; link.download = filename; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(href), 1000);
    return { bytes: blob.size, filename };
  }
  function rawOperation(id) { return D.state.knowledgeCloud?.operations?.find(row => row.id === id); }
  const restoredExternal = taskId => !!taskId && !!D.oRestoredExternalPending?.(taskId);
  const externalHistoryProblem = () => result(false, 'verification-required', '这份协作历史来自本地备份，当前远端事实仍待原渠道核对；未据此发送新委托、扩大要求或发出控制请求。');
  function taskPublicationProblem(input) {
    return input?.resourceScope === 'task' && restoredExternal(input.taskId) ? result(false, 'verification-required', '所选Task的准确委托来自待核备份历史；未据此建立新的Task专属知识授权。') : null;
  }
  function guarded(original, input, { queue = false, operation = null, action = 'provide' } = {}) {
    const guard = D.oCloudGuard?.(operation, action) || result(true, 'ready', '');
    if (!guard.ok && !(queue && guard.status === 'offline' && guard.allowQueue)) return { ...guard, operationId: operation?.id || input?.operationId || null };
    return original(input);
  }
  function querySent() {
    for (const row of D.kOperationList?.() || []) if (['sent', 'unknown'].includes(phase(row))) D.kQueryOperation(row.id);
  }
  function updateImpact(form) {
    if (form?.dataset.form !== 'o-cloud') return;
    const region = form.querySelector('[data-o-cloud-impact]');
    if (region && D.oCloudImpactMarkup && D.oConnectionImpact) region.innerHTML = D.oCloudImpactMarkup(D.oConnectionImpact(rawFields(form)));
  }
  function newHandoffDefaults(form) {
    if (!form || form.dataset.form !== 'e-dispatch' || form.elements.namedItem('dispatchKind')?.value !== 'dispatch') return;
    if (form.dataset.draftKey && D.state.personal?.drafts?.[form.dataset.draftKey]) return;
    const preference = D.oCollaborationDefaults?.(); if (!preference) return;
    const mode = form.elements.namedItem('mode'), executor = form.elements.namedItem('executor');
    if (mode && !form.dataset.oPreferenceApplied) mode.value = preference.handoffChannel === 'GitHub 任务市场（演示）' ? 'market-directed' : 'manual';
    if (executor && !executor.value && preference.preferredExecutor && preference.preferredExecutor !== '按任务选择') executor.value = preference.preferredExecutor;
    form.dataset.oPreferenceApplied = 'true';
    mode?.dispatchEvent(new Event('change', { bubbles: true }));
    D.captureDrafts?.(); D.persistPersonal?.();
  }
  const partialOperations = '部分原操作暂不可读，仅列当前可核范围；整体数量未知。';
  function operationProjection(source) {
    if (!Array.isArray(source)) return Object.assign([], { status: 'failed', quantityScope: 'readable-only', totalStatus: 'unknown', reason: '原操作清单暂不可读，整体数量未知。' });
    const parent = D._k?.topState?.(source);
    if (parent) return Object.assign([], { status: parent, quantityScope: 'readable-only', totalStatus: 'unknown', reason: '原操作集合当前不可读，整体数量未知。' });
    if (source.status && !['ready', 'partial'].includes(source.status)) return Object.assign([], { status: source.status, reason: source.reason || '原操作集合当前不可读，整体数量未知。', quantityScope: 'readable-only', totalStatus: 'unknown' });
    const rows = source.filter(row => {
      if (!row || row.unavailable || D._k?.accessState?.(row)) return false;
      const asset = row.assetId && D.kReadState?.(row.assetId);
      return asset?.status === 'ready';
    });
    const partial = source.status === 'partial' || source.quantityScope === 'readable-only' || source.totalStatus === 'unknown' || rows.length !== source.length;
    return Object.assign(rows, { status: partial ? 'partial' : 'ready', reason: partial ? partialOperations : null, quantityScope: partial ? 'readable-only' : 'complete', totalStatus: partial ? 'unknown' : 'known' });
  }
  function connectionSummary(row) {
    const realm = typeof row?.accountId === 'string' ? row.accountId : '', current = D.oGetSettings?.().cloud;
    const label = realm && current?.realmId === realm ? '当前已保存连接' : '原连接 · 不随当前配置迁移';
    let identity = null;
    if (realm.startsWith('o13-realm:')) {
      try {
        const parsed = JSON.parse(decodeURIComponent(realm.slice('o13-realm:'.length)));
        if (Array.isArray(parsed) && parsed.length === 3 && parsed.every(value => typeof value === 'string' && value)) identity = parsed;
      } catch (_) { /* Unrecognised old identities remain explicitly incomplete. */ }
    } else if (realm === 'demo-cloud-account') identity = ['https://knowledge.optracall.example/mcp', 'demo-cloud-account', row.workspaceId];
    return identity ? `${label} · 服务地址：${identity[0]} · 账号：${identity[1]} · 云空间：${identity[2] || '未记录'}` : `${label} · 账号：${realm || '未记录'}；服务地址和云空间未记录`;
  }

  D.installSettings = function () {
    if (D.oInstalled) return; D.oInstalled = true;
    D.oEnsure?.();
    D.ui.oFormDrafts = draftBucket();
    const capture = D.captureDrafts, restore = D.restoreDrafts, save = D.save;
    D.captureDrafts = (...args) => { markForms(); captureForms(); return capture?.(...args); };
    D.restoreDrafts = (...args) => { markForms(); const out = restore?.(...args); for (const name of forms) updateImpact(currentForm(name)); return out; };
    D.save = (...args) => {
      const attemptedAt = new Date().toISOString(), previousSuccess = D.ui.oStorageState?.lastSuccessAt || null;
      try {
        const ok = save(...args);
        D.ui.oStorageState = { status: ok === false ? 'failed' : 'saved', lastAttemptAt: attemptedAt, lastSuccessAt: ok === false ? previousSuccess : attemptedAt, reason: ok === false ? '本地保存未成功，当前输入仍保留，尚不能保证刷新恢复。' : null };
        storageFeedback(); return ok;
      } catch (error) { D.ui.oStorageState = { status: 'failed', lastAttemptAt: attemptedAt, lastSuccessAt: previousSuccess, reason: '本地保存发生错误，当前输入保留。' }; storageFeedback(); throw error; }
    };
    D.views.settings = () => { D.ui.oFormDrafts = draftBucket(); return D.oSettingsMarkup?.() || '<p>设置界面暂不可用。</p>'; };
    const tab = element => { D.captureDrafts(); D.persistPersonal?.(); D.ui.settingsTab = element.dataset.id === 'general' ? 'ai' : element.dataset.id; paint(); };
    D.actions['setting-tab'] = tab; D.actions['o-setting-tab'] = tab;
    D.actions['o-draft-discard'] = element => { const name = element.dataset.formName || element.dataset.form; if (!forms.includes(name)) return; delete draftBucket()[name]; D.persistPersonal?.(); paint({ skipCapture: true }); D.toast('只丢弃这份未提交配置稿，已保存配置保持。'); };
    for (const name of forms) D.forms[name] = (data, form) => {
      captureForms();
      const payload = { expectedRevision: Number(text(data, 'expectedRevision')), workspaceId: scopeOf(form) };
      for (const field of fields[name]) if (data.has(field)) payload[field === 'provider' ? 'providerId' : field === 'model' ? 'modelId' : field] = text(data, field);
      const out = name === 'o-model' ? D.oSaveModel(payload) : name === 'o-cloud' ? D.oSaveCloud(payload) : name === 'o-channel-demo' ? D.oSaveChannelDemo?.(payload) || result(false, 'unknown', '渠道演示配置暂不可用，原输入保留。') : D.oSaveCollaboration(payload);
      if (!out.ok) { captureForms(); return notify(out, form); }
      delete draftBucket()[name]; advanceRevision(payload.expectedRevision, out.revision); D.ui.oFeedback = { ...out, form: name }; paint({ skipCapture: true }); return notify(out);
    };
    const test = async (kind, reconnect = false) => {
      const name = kind === 'model' ? 'o-model' : 'o-cloud', form = cleanActionForm(name); if (!form) return;
      const input = { expectedRevision: revisionOf(form), scenario: form.elements.namedItem('scenario')?.value || 'ready' };
      const request = reconnect ? D.oReconnectCloud(input) : kind === 'model' ? D.oTestModel(input) : D.oTestCloud(input);
      paint(); const out = await request;
      if (out.configurationSaved && Number.isSafeInteger(Number(out.revision))) {
        // This request only persisted a diagnostic for the same saved fields.
        // Keep later user input, but do not create an artificial stale draft
        // merely because the diagnostic itself advanced the configuration.
        advanceRevision(input.expectedRevision, out.revision);
      }
      if (reconnect && out.ok) querySent();
      if (out.ok || out.configurationSaved) setFeedback(out, currentForm(name));
      paint(); return notify(out, currentForm(name));
    };
    D.actions['o-model-test'] = () => test('model'); D.actions['o-cloud-test'] = () => test('cloud');
    D.actions['o-channel-test'] = element => {
      const form = cleanActionForm('o-channel-demo'); if (!form) return;
      const input = { channelId: element?.dataset.channelId || 'github-market', expectedRevision: revisionOf(form), workspaceId: scopeOf(form) };
      const out = D.oTestChannel?.(input) || result(false, 'unknown', '渠道诊断暂不可用，未发送任务。');
      if (out.configurationSaved) { advanceRevision(input.expectedRevision, out.revision); setFeedback(out, form); paint(); }
      return notify(out, currentForm('o-channel-demo'));
    };
    D.actions['o-cloud-reconnect'] = () => test('cloud', true);
    D.actions['o-cloud-disconnect'] = () => { const form = cleanActionForm('o-cloud'); if (!form) return; const out = D.oDisconnectCloud({ expectedRevision: revisionOf(form) }); if (out.ok) { delete draftBucket()['o-cloud']; setFeedback(out, form); } paint({ skipCapture: !!out.ok }); return notify(out, currentForm('o-cloud')); };
    D.actions['o-open-assistant'] = element => {
      D.captureDrafts(); D.persistPersonal?.();
      D.openAssistant(element?.dataset?.prompt || '', undefined, { owner: { kind: 'space', id: D.state.workspace.id, purpose: 'management' } });
    };
    D.actions['setting-open-assistant'] = D.actions['o-open-assistant'];
    D.aModelSnapshot = () => D.oModelSnapshot();
    D.actions['workspace-cloud'] = () => { D.ui.modal = null; D.go('settings', { view: { settingsTab: 'cloud' } }); };
    D.forms['workspace-cloud-save'] = D.forms['setting-model'] = D.forms['setting-collaboration'] = () => notify(result(false, 'conflict', '这份旧设置表单已过期，请从当前设置入口核对；没有更改连接或配置。'));
    const openModal = D.openModal;
    D.openModal = options => {
      if (options?.form === 'workspace-save') {
        const config = D.oGetSettings?.(), cloud = config?.status === 'foreign' ? null : config?.cloud;
        const label = config?.status === 'foreign' ? '当前配置不可用' : cloud?.accountId || cloud?.name || '未连接（演示）';
        const template = document.createElement('template'); template.innerHTML = options.body || '';
        const account = template.content.querySelector('.callout > div'), divider = account?.querySelector('br');
        if (divider) {
          while (divider.nextSibling) divider.nextSibling.remove();
          divider.after(document.createTextNode('云端账号：' + label + (cloud && !cloud.connected && cloud.accountId ? ' · 本机已断开' : '')));
          account.style.overflowWrap = 'anywhere';
        }
        options = { ...options, body: template.innerHTML };
      }
      return openModal(options);
    };

    const eDispatch = D.actions['e-dispatch'];
    D.actions['e-dispatch'] = (...args) => { const out = eDispatch?.(...args); newHandoffDefaults(currentForm('e-dispatch')); return out; };
    const ePreflight = D.ePreflight;
    D.ePreflight = (task, options = {}) => {
      const out = ePreflight(task, options);
      if (options.mode === 'manual') return out;
      const connections = D.oChannelConnections?.(), channel = connections?.rows?.find(row => row.id === 'github-market');
      if (connections?.status === 'ready' && channel?.status === 'ready') return out;
      const message = connections?.status !== 'ready' || !channel || channel.status === 'unknown' ? '原市场渠道连接当前待核对；可以修复后重试，或明确改用手工交接。' : channel.status === 'unconnected' ? '市场渠道尚未连接；请先修复连接，或明确改用手工交接。' : '原市场渠道连接已失效；请先修复连接，或明确改用手工交接。';
      return { ...out, ok: false, blockers: [...new Set([...(out.blockers || []), message])] };
    };
    const eGuard = D.eGuard;
    D.eGuard = (task, scope, ...args) => {
      const out = eGuard(task, scope, ...args);
      return out.ok && ['new', 'supplement'].includes(scope) && restoredExternal(task?.id) ? { ...externalHistoryProblem(), error: externalHistoryProblem().message } : out;
    };
    for (const name of ['e-dispatch', 'e-resend', 'e-message', 'e-intent-retry', 'e-control']) {
      const submit = D.forms[name]; if (!submit) continue;
      D.forms[name] = (data, form, ...args) => {
        if (restoredExternal(text(data, 'taskId')) && !(name === 'e-control' && text(data, 'controlKind') === 'local-end')) return notify(externalHistoryProblem(), form);
        return submit(data, form, ...args);
      };
    }
    const taskView = D.views.task;
    D.views.task = id => {
      const html = taskView(id); if (!restoredExternal(id) || !D.eTask?.(id)) return html;
      const template = document.createElement('template'); template.innerHTML = html;
      const page = template.content.querySelector('#t-task-detail');
      if (page) { const note = document.createElement('div'); note.className = 'callout callout-amber o-restored-external'; note.textContent = '正在查看本地备份恢复的协作历史；当前外部事实仍待原渠道核对。保留旧交接、接收与验收记录，不能由本机快照推定远端已停、已承接或当前授权。'; page.prepend(note); }
      return template.innerHTML;
    };
    const kPublish = D.kPublish, kWithdraw = D.kWithdraw, kSync = D.kSync, kQuery = D.kQueryOperation, operationList = D.kOperationList;
    D.kOperationList = (...args) => operationProjection(operationList(...args));
    D.kPublish = input => taskPublicationProblem(input) || guarded(kPublish, input, { queue: true });
    D.kWithdraw = input => guarded(kWithdraw, input, { queue: true });
    D.kQueryOperation = id => guarded(kQuery, id, { operation: rawOperation(id), action: 'query' });
    D.kSync = id => {
      const op = rawOperation(id);
      if (op?.restoredNeedsVerification) return D.kQueryOperation(id);
      if (op?.kind === 'publish' && !['sent', 'unknown', 'success', 'cancelled'].includes(phase(op))) { const problem = taskPublicationProblem(op.payload); if (problem) return { ...problem, operationId: id }; }
      return guarded(kSync, id, { operation: op, action: ['unknown', 'sent'].includes(phase(op)) ? 'query' : 'provide' });
    };
    D.kSyncAll = () => {
      const source = D.kOperationList();
      if (source.status && !['ready', 'partial'].includes(source.status)) return result(false, source.status, source.reason || '操作集合当前不可核对。');
      const rows = source.filter(pending).map(row => D.kSync(row.id));
      const counts = Object.fromEntries([...new Set(rows.map(row => row.status))].map(status => [status, rows.filter(row => row.status === status).length]));
      const incomplete = source.status === 'partial';
      return result(!incomplete && rows.every(row => row.ok), !incomplete && rows.every(row => row.status === 'success') ? 'success' : 'partial', incomplete ? '已核对当前可读范围；未读范围未处理，整体数量未知。' : '已逐项核对原操作；成功、阻断和待核结果分别保留。', { rows, results: rows, counts, total: rows.length, quantityScope: source.quantityScope, totalStatus: source.totalStatus });
    };
    D.oOperationRows = assetId => {
      const source = D.kOperationList(assetId);
      return Object.assign(source.map(row => ({ ...row, connectionSummary: connectionSummary(row), restoredNeedsVerification: !!row.restoredNeedsVerification })), { status: source.status, reason: source.reason, quantityScope: source.quantityScope, totalStatus: source.totalStatus });
    };
    const operationsMarkup = D.kOperationsMarkup;
    D.kOperationsMarkup = dto => {
      if (Array.isArray(dto)) dto = { operations: dto };
      dto ||= {};
      const available = D.oOperationRows(dto.assetId), requested = dto.operations ? operationProjection(dto.operations) : available;
      const requestedIds = new Set(requested.map(row => row.id));
      const source = Object.assign(available.filter(row => requestedIds.has(row.id)), { status: requested.status && !['ready', 'partial'].includes(requested.status) ? requested.status : available.status === 'partial' || requested.status === 'partial' || requested.length !== available.filter(row => requestedIds.has(row.id)).length ? 'partial' : available.status, reason: requested.reason || available.reason });
      const byId = new Map(source.map(row => [row.id, row]));
      const visibleResult = row => byId.has(row?.operationId || row?.operation?.id);
      const batch = dto.batchResult, results = batch?.results || batch?.rows || dto.results;
      const cleanDto = { ...dto, operations: source };
      if (results) {
        const safeResults = Array.isArray(results) ? results.filter(visibleResult) : [];
        if (!Array.isArray(results) || safeResults.length !== results.length) { source.status = 'partial'; source.reason = partialOperations; }
        cleanDto.results = safeResults;
        if (batch) cleanDto.batchResult = { ...batch, rows: safeResults, results: safeResults };
      }
      const html = operationsMarkup(cleanDto), template = document.createElement('template'); template.innerHTML = html;
      if (source.status === 'partial') {
        const heading = template.content.querySelector('.kk-read-heading');
        const quantity = heading?.querySelector('p.muted');
        if (quantity) quantity.textContent = '当前可核范围：' + quantity.textContent + '；整体数量未知';
        const notice = document.createElement('p'); notice.className = 'form-hint'; notice.setAttribute('role', 'status'); notice.textContent = partialOperations; heading?.append(notice);
        if (!source.length) {
          const empty = template.content.querySelector('.kk-empty, .empty-state');
          if (empty) empty.textContent = '暂无可核对的操作；未读范围保留，整体数量未知。';
        }
      }
      for (const card of template.content.querySelectorAll('[data-k-operation]')) {
        const row = byId.get(card.dataset.kOperation); if (!row) continue;
        const summary = document.createElement('p'); summary.className = 'small muted o-operation-connection';
        summary.textContent = row.connectionSummary || connectionSummary(row); summary.style.overflowWrap = 'anywhere';
        if (row.restoredNeedsVerification) summary.textContent += '；由本地备份恢复，仅核原结果，不重放。';
        card.querySelector('.kk-actions')?.before(summary);
      }
      return template.innerHTML;
    };
    const offline = D.actions['setting-toggle-offline'];
    D.actions['o-demo-toggle-offline'] = (...args) => offline?.(...args);
    D.actions['o-backup-export'] = async () => {
      D.captureDrafts(); D.aCaptureComposer?.();
      const out = await D.oCreateBackup(); if (!out.ok) return notify(out);
      const receipt = download(out.text, out.filename); D.ui.oLastExport = { ...receipt, at: new Date().toISOString(), summary: copy(out.summary) };
      const completed = { ...out, message: '已生成本地备份下载（' + receipt.bytes + ' bytes）；覆盖范围以备份说明为准。' };
      setFeedback(completed); paint(); return notify(completed);
    };
    D.actions['o-backup-import'] = () => document.querySelector('[data-o-backup-file]')?.click();
    D.forms['o-restore'] = async data => {
      if (text(data, 'confirmed') !== 'yes') return notify(result(false, 'confirmation-required', '请明确确认本次恢复范围，未改现有数据。'), currentForm('o-restore'));
      const out = await D.oRestoreBackup(text(data, 'token'), { confirm: true }); if (!out.ok) return notify(out, currentForm('o-restore'));
      D.ui.oImportSequence = (D.ui.oImportSequence || 0) + 1; D.ui.oImporting = false;
      D.ui.oRestorePreview = null; D.ui.oImportError = null; D.ui.modal = null; D.ui.detail = null; D.ui.settingsTab = 'data'; setFeedback(out); paint({ skipCapture: true }); return notify(out);
    };
    D.actions['o-reset-demo'] = () => D.openModal(D.oResetModal(D.oResetPreview()));
    D.actions['reset-demo'] = D.actions['o-reset-demo'];
    D.forms['o-reset-demo'] = async data => {
      if (text(data, 'confirmed') !== 'yes') return notify(result(false, 'confirmation-required', '请明确确认仅重置当前Demo的合成数据。'), currentForm('o-reset-demo'));
      const out = await D.oResetDemo({ confirm: true }); if (!out.ok) return notify(out, currentForm('o-reset-demo'));
      D.ui.oImportSequence = (D.ui.oImportSequence || 0) + 1; D.ui.oImporting = false;
      D.ui.oRestorePreview = null; D.ui.oImportFileName = null; D.ui.oImportError = null; D.ui.modal = null; D.ui.detail = null; D.ui.assistant = false;
      D.ui.route = 'home'; D.restorePosition?.('home');
      history.replaceState(null, '', location.pathname + location.search + '#home');
      setFeedback(out); paint({ skipCapture: true }); return notify(out);
    };
    D.forms['reset-demo'] = D.forms['o-reset-demo'];
    document.addEventListener('toggle', event => {
      const detail = event.target;
      if (!detail.isConnected || !detail.matches('details[data-o-detail]')) return;
      D.ui.oDetailOpen ??= {}; D.ui.oDetailOpen[detail.dataset.oDetail] = detail.open;
    }, true);
    document.addEventListener('input', event => {
      if (event.target.form?.dataset.form === 'o-cloud') updateImpact(event.target.form);
    });
    document.addEventListener('change', async event => {
      const input = event.target;
      if (input.form?.dataset.form === 'o-cloud') updateImpact(input.form);
      if (!input.matches('[data-o-backup-file]')) return;
      const file = input.files?.[0]; if (!file) return;
      const sequence = (D.ui.oImportSequence || 0) + 1, scope = scopeKey(); D.ui.oImportSequence = sequence;
      D.ui.oImportFileName = file.name; D.ui.oImportError = null;
      if (file.size > 12 * 1024 * 1024) { D.ui.oImportError = '此浏览器演示只检查不超过12MB的本地备份，现有数据保持。'; paint(); return notify(result(false, 'too-large', D.ui.oImportError)); }
      D.ui.oImporting = true;
      try {
        const out = await D.oValidateBackup(await file.text());
        if (sequence !== D.ui.oImportSequence || scope !== scopeKey()) return;
        D.ui.oImporting = false;
        if (!out.ok) { D.ui.oImportError = out.message; paint(); return notify(out); }
        D.ui.oRestorePreview = { ...copy(out.preview), token: out.token }; D.openModal(D.oRestoreModal(D.ui.oRestorePreview));
      } catch (_) { if (sequence !== D.ui.oImportSequence || scope !== scopeKey()) return; D.ui.oImporting = false; D.ui.oImportError = '备份文件没有可靠读入，现有数据和文件选择保留。'; paint(); notify(result(false, 'invalid', D.ui.oImportError)); }
    });
  };
})(window.Demo);
