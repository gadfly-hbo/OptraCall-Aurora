(function (D) {
  'use strict';
  const clone = value => value == null ? value : structuredClone(value);
  const timers = new Map();
  let booted = false;
  const running = status => ['running', 'stopping'].includes(status);
  D.aUid = prefix => (D.uid ? D.uid(prefix) : prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9));
  D.aNow = () => new Date().toISOString();
  D.aSafeTree = value => (!D.tReadableTree || D.tReadableTree(value)) && (!value || typeof value !== 'object' || !value.workspaceId || value.workspaceId === D.state.workspace.id);
  D.aSourceKey = ref => JSON.stringify(Object.fromEntries(['kind', 'id', 'assetId', 'taskId', 'caseId', 'projectId', 'recordId', 'recordKind', 'version', 'handoffId', 'deliveryId', 'deliveryVersion', 'artifactId', 'basisKind', 'draftRevision', 'workspaceId'].filter(key => ref?.[key] != null).map(key => [key, ref[key]])));
  D.aFingerprint = value => D.eHash ? D.eHash(JSON.stringify(value)) : JSON.stringify(value);
  D.aOwnerObject = owner => {
    if (!owner || !D.aSafeTree(owner)) return null;
    let item;
    if (['space', 'help'].includes(owner.kind)) return owner.kind === 'help' || owner.id === D.state.workspace.id ? D.state.workspace : null;
    if (owner.kind === 'task') item = D.tTask?.(owner.id);
    if (owner.kind === 'case') item = D.cCase?.(owner.id);
    if (owner.kind === 'project') item = D.pProject?.(owner.id);
    if (owner.kind === 'asset') item = D.state.assets.find(asset => asset.id === owner.id && D.inHomeWorkspace(asset));
    // The anchor owns the object, while each version/ref is checked separately.
    // A single unreadable child source must not erase otherwise readable metadata.
    return item && (!item.workspaceId || item.workspaceId === D.state.workspace.id) ? item : null;
  };
  D.aEnsure = () => {
    D.state.assistance ??= { version: 9, selectedId: null, sessions: [], operations: {}, simulation: {} };
    const data = D.state.assistance;
    data.sessions ??= []; data.operations ??= {}; data.simulation ??= {};
    data.simulation = { modelState: 'ready', provider: '示例提供方 · 未连接', model: '管理辅助演示', location: 'remote', outcome: 'success', stopOutcome: 'confirmed', saveFailure: false, latency: 700, ...data.simulation };
    for (const session of data.sessions) {
      session.messages ??= []; session.runs ??= []; session.materials ??= []; session.excludedSourceKeys ??= []; session.draft ??= ''; session.revision ??= 0;
      if (!booted) for (const run of session.runs) if (running(run.status)) {
        run.status = run.status === 'stopping' ? 'unknown' : 'interrupted';
        run.error = '上次页面中断，未自动恢复或重放请求；已有业务结果需按原操作核对。';
      }
    }
    booted = true;
    return data;
  };
  D.aSession = id => {
    const data = D.aEnsure(), key = id || data.selectedId;
    return data.sessions.find(session => session.id === key && session.workspaceId === D.state.workspace.id) || null;
  };
  D.aSave = () => {
    if (D.state.assistance?.simulation.saveFailure) { D.ui.aPersistenceError = '本次演示保存失败，当前输入仍在页面内；刷新前请恢复保存条件或复制保留。'; return false; }
    const saved = D.save?.() !== false;
    D.ui.aPersistenceError = saved ? null : '本地保存未成功，内容仍在当前页面，尚不能保证刷新恢复。';
    return saved;
  };
  D.aAppend = (session, message) => {
    const live = D.aSession(session?.id); if (!live) return null;
    const row = { id: D.aUid('message'), role: 'assistant', text: '', at: D.aNow(), citations: [], candidates: [], receipts: [], businessActions: [], ...clone(message) };
    row.candidates = (row.candidates || []).map(candidate => ({ id: D.aUid('candidate'), status: 'pending', ...candidate }));
    live.messages.push(row); live.updatedAt = row.at; live.revision++;
    if (D.aSession()?.id === live.id && live.followLatest !== false) D.ui.aScrollToEnd = live.id;
    return row;
  };
  D.aCaptureComposer = () => {
    const form = document.querySelector('form[data-form="a-chat"]');
    if (!form) return;
    const session = D.aSession(form.elements.namedItem('sessionId')?.value);
    if (session) {
      session.draft = form.elements.namedItem('prompt')?.value || '';
      const list = document.getElementById('a-message-list');
      if (list && !D.ui.aHistoryOpen) { session.scrollTop = list.scrollTop; session.followLatest = list.scrollHeight - list.scrollTop - list.clientHeight < 40; }
    }
  };
  D.aOwnerKey = owner => JSON.stringify([owner?.kind, owner?.id, owner?.purpose || 'management']);
  D.aChooseSession = (owner, { fresh = false } = {}) => {
    D.aCaptureComposer();
    if (!D.aOwnerObject(owner)) { D.error('该对象当前暂不可读，未切换到其他对象。'); return null; }
    const data = D.aEnsure(), matches = data.sessions.filter(session => session.workspaceId === D.state.workspace.id && D.aOwnerKey(session.owner) === D.aOwnerKey(owner));
    let session = !fresh && matches.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
    if (!session) {
      const at = D.aNow();
      session = { id: D.aUid('conversation'), workspaceId: D.state.workspace.id, owner: clone(owner), title: '', purpose: owner.purpose || 'management', createdAt: at, updatedAt: at, draft: '', messages: [], runs: [], materials: [], excludedSourceKeys: [], revision: 0 };
      data.sessions.push(session);
    } else if (owner.basis) session.owner.basis = clone(owner.basis);
    data.selectedId = session.id; D.ui.assistant = true; D.ui.aHistoryOpen = false; D.aSave();
    return session;
  };
  D.aModelSnapshot = () => {
    const sim = D.aEnsure().simulation;
    return { provider: D.state.settings.providerName || sim.provider, model: D.state.settings.modelName || sim.model, location: sim.location, modelState: sim.modelState, mock: true, at: D.aNow() };
  };
  const findRun = (session, id) => session?.runs.find(run => run.id === id);
  const latestRun = session => session?.runs.at(-1) || null;
  function render() { D.aSave(); D.render(); }
  function replyError(session, run, text, status = 'failed') {
    run.status = status; run.error = text; run.finishedAt = D.aNow();
    D.aAppend(session, { runId: run.id, text, context: run.context, model: run.model, status, citations: [] });
    render();
  }
  function deliver(sessionId, runId) {
    timers.delete(runId);
    D.aCaptureComposer();
    const session = D.aSession(sessionId), run = findRun(session, runId);
    if (!session || !run || run.status !== 'running') return;
    if (!D.aOwnerObject(session.owner)) return replyError(session, run, '原对象当前不可读，未交付缓存正文或执行操作；请求记录仍保留。');
    const sim = D.aEnsure().simulation;
    if (run.outcome === 'model-error') return replyError(session, run, '本次模拟模型请求失败，原问题和输入保留，可重试；未声称业务已完成。');
    const plan = run.plan || {}, receipts = [];
    const changedSource = (run.context?.sources || []).filter(source => ['ready', 'partial'].includes(source.state)).find(source => !['ready', 'partial'].includes(D.aResolveSource?.(source.ref, session)?.state));
    if (changedSource) return replyError(session, run, '本轮已提供的准确来源或权限发生变化，未展开缓存建议或执行后续操作；原问题和用户输入仍保留。');
    const message = D.aAppend(session, { runId, text: plan.text || '本次暂无可核对的建议。', context: run.context, model: run.model, citations: plan.citations || [], candidates: plan.candidates || [], readLog: plan.readLog || [], businessActions: (plan.intents || []).filter(intent => intent.kind === 'business').map(intent => ({ ...intent, state: 'waiting-confirmation' })) });
    if (!message) return;
    const metadata = (plan.intents || []).filter(intent => intent.kind === 'metadata');
    for (let index = 0; index < metadata.length; index++) {
      // Stop/new requests never give old operations a second opportunity to run.
      const live = D.aSession(sessionId), current = findRun(live, runId);
      if (!current || current.status !== 'running') break;
      const intent = metadata[index];
      const operation = current.operations[index] ||= { id: D.aUid('assistant-operation'), conversationId: sessionId, runId, at: D.aNow(), intent: clone(intent) };
      let receipt;
      {
        try { receipt = D.aExecuteMetadata?.(live, clone(operation.intent || intent), { ...operation, simulatedUnknown: run.outcome === 'unknown', simulatedFailure: run.outcome === 'partial' && index > 0 }) || { operationId: operation.id, ok: false, status: 'failed', target: intent.target, at: D.aNow(), message: '管理工具入口暂不可用，未修改业务。' }; }
        catch (_) { receipt = { operationId: operation.id, ok: false, status: 'unknown', target: intent.target, at: D.aNow(), message: '操作回执尚未核实，请查询原操作，勿盲目重放。' }; }
      }
      const after = D.aSession(sessionId), actualRun = findRun(after, runId);
      if (!after || !actualRun) return;
      actualRun.operations[index] = { ...operation, receipt: clone(receipt) };
      const actualMessage = after.messages.find(row => row.id === message.id);
      if (actualMessage) actualMessage.receipts.push(clone(receipt));
      receipts.push(receipt);
    }
    const current = findRun(D.aSession(sessionId), runId); if (!current || current.status !== 'running') return;
    current.status = receipts.some(row => row.status === 'unknown') ? 'unknown' : receipts.some(row => !row.ok) ? 'failed' : 'complete';
    current.finishedAt = D.aNow();
    if (D.aSession()?.id === sessionId && D.aSession(sessionId)?.followLatest !== false) D.ui.aScrollToEnd = sessionId;
    render();
  }
  D.aStart = (session, prompt, options = {}) => {
    D.aCaptureComposer();
    session = D.aSession(session?.id); const text = String(prompt || '').trim();
    if (!session || !text) return D.error('请先输入问题。');
    if (!D.aOwnerObject(session.owner)) return D.error('原讨论对象当前不可读，未改用其他上下文。');
    if (session.runs.some(run => running(run.status) || run.status === 'unknown' && run.stopRequestedAt)) return D.error('本对话已有一轮辅助进行中或停止待核对；下一条输入已保留，请先等待或核对原运行。');
    const context = D.aContextSnapshot?.(session) || { ok: true, owner: session.owner, label: '当前管理范围', sources: [], missing: [], asOf: D.aNow() };
    if (!context.ok) return D.error(context.reason || '本次准确上下文暂不可读，原问题保留。');
    const model = D.aModelSnapshot(), sim = D.aEnsure().simulation;
    const run = { id: D.aUid('assistant-run'), prompt: text, status: 'running', at: D.aNow(), context: clone(context), model, operations: [], outcome: sim.outcome, retryOf: options.retryOf || null, options: clone(options) };
    if (options.operations) run.operations = clone(options.operations);
    session.runs.push(run);
    if (!options.retryOf) D.aAppend(session, { role: 'user', text, runId: run.id, context: { owner: clone(session.owner), label: context.label, basis: context.basis, basisLabel: context.basisLabel } });
    if (!session.title) session.title = text.slice(0, 32);
    session.draft = '';
    const composer = document.querySelector('form[data-form="a-chat"]');
    if (composer?.elements.namedItem('sessionId')?.value === session.id) composer.elements.namedItem('prompt').value = '';
    D.ui.aScrollToEnd = session.id;
    if (model.modelState !== 'ready') return replyError(session, run, model.modelState === 'missing' ? '演示模型尚未配置，问题已保留。可到设置查看配置，普通管理继续可用。' : '演示模型当前不可用，问题已保留，未生成成功回复或修改业务。');
    if (D.state.settings.offline && model.location === 'remote') return replyError(session, run, '当前离线，远端模型演示不可用；已保存对话和本地管理仍可使用。');
    try {
      run.plan = clone(options.plan || D.aBuildReply?.(session, text, run) || { text: '当前为有限管理辅助演示，可说明要求、整理进展或准备草稿。', citations: [], candidates: [], intents: [] });
      const actualSources = (run.plan.citations || []).map(ref => D.aResolveSource?.(ref.ref || ref, session)).filter(source => source && ['ready', 'partial'].includes(source.state));
      run.context.sources = [...new Map([...(run.context.sources || []), ...actualSources].map(source => [D.aSourceKey(source.ref), source])).values()];
      const brief = run.plan.candidates?.find(candidate => candidate.kind === 'brief')?.bProposal;
      if (brief) { run.context.basis = { kind: brief.basisKind === 'saved' ? 'saved' : 'draft', version: brief.baseVersion, revision: brief.draftRevision }; run.context.basisLabel = brief.basisKind === 'saved' ? `本轮准确保存版 v${brief.baseVersion}` : `本轮准确编辑稿 · 基于v${brief.baseVersion} / 稿修订${brief.draftRevision}`; }
    }
    catch (_) { return replyError(session, run, '本次上下文或建议准备未完成，原问题保留，未写入业务。'); }
    timers.set(run.id, setTimeout(() => deliver(session.id, run.id), Math.max(100, Math.min(10000, Number(sim.latency) || 700))));
    render(); return run;
  };
  D.aStop = sessionId => {
    const session = D.aSession(sessionId), run = latestRun(session);
    if (!run || !running(run.status)) return D.error('本会话暂无正在运行的辅助。');
    clearTimeout(timers.get(run.id)); timers.delete(run.id); run.status = 'stopping'; run.stopRequestedAt = D.aNow();
    const outcome = D.aEnsure().simulation.stopOutcome;
    if (outcome === 'unknown') {
      run.status = 'unknown'; run.error = '停止请求已记录，模拟停止回执尚未确认；请核对本次运行。';
      D.aAppend(session, { runId: run.id, text: run.error + ' 已有内容和正式业务回执保留，未声称外部Task已停止。', status: 'unknown' });
      return render();
    }
    timers.set(run.id, setTimeout(() => {
      timers.delete(run.id);
      const live = D.aSession(sessionId), current = findRun(live, run.id); if (!current || current.status !== 'stopping') return;
      current.status = 'stopped'; current.finishedAt = D.aNow();
      D.aAppend(live, { runId: current.id, text: '本次模拟辅助已停止，未执行后续操作。已生成内容、个人稿和已完成业务回执继续保留；这不表示外部任务已停止。', status: 'stopped' });
      render();
    }, 120));
    render();
  };
  D.aQueryRun = (sessionId, runId) => {
    const session = D.aSession(sessionId), run = findRun(session, runId); if (!run) return D.error('原运行记录暂不可读。');
    const receipts = (run.operations || []).map(operation => D.aQueryOperation?.(session, operation.id)).filter(Boolean);
    const unknown = receipts.some(receipt => receipt.status === 'unknown');
    if (!unknown && receipts.length) run.status = receipts.every(receipt => receipt.ok) ? 'complete' : 'failed';
    else if (!receipts.length && run.stopRequestedAt && !timers.has(run.id)) run.status = 'stopped';
    D.aAppend(session, { runId, text: receipts.length ? '已核对原准确操作，以下为正式业务记录回执；查询没有重新执行操作。' : run.status === 'stopped' ? '已核对本地模拟运行已停止；已有结果保留，未改变外部任务。' : '原请求暂无可证明的最终结果，记录继续保留；重新回答不代表任何业务动作已完成。', receipts, status: run.status });
    render();
  };
  D.aRetry = (sessionId, runId) => {
    const session = D.aSession(sessionId), run = findRun(session, runId); if (!run) return D.error('原请求暂不可读。');
    if (running(run.status)) return D.error('原运行尚未结束。');
    if (run.status === 'unknown') return D.aQueryRun(sessionId, runId);
    const business = (run.plan?.intents || []).some(intent => intent.kind === 'metadata');
    if (business) {
      const unknown = (run.operations || []).some(operation => D.aQueryOperation?.(session, operation.id)?.status === 'unknown');
      if (unknown) return D.aQueryRun(sessionId, runId);
    }
    D.aStart(session, run.prompt, { retryOf: run.id, ...(business ? { plan: run.plan, operations: run.operations } : {}) });
  };
  const statusLabels = { running: '正在准备建议', stopping: '正在停止', complete: '本轮辅助已结束', failed: '本轮未全部完成', stopped: '本轮辅助已停止', interrupted: '上次辅助已中断', unknown: '原结果待核对' };
  D.aViewModel = () => {
    const data = D.aEnsure(), session = D.aSession(), ownerReady = session && !!D.aOwnerObject(session.owner);
    const context = session && ownerReady ? D.aContextSnapshot?.(session) || {} : { ok: false, label: '原讨论对象暂不可读', sources: [], missing: [] };
    const pageOwner = D.aContextFromRoute?.(D.ui.route) || { kind: 'space', id: D.state.workspace.id };
    const pageSnapshot = D.aOwnerObject(pageOwner), pageLabel = pageSnapshot?.title || pageSnapshot?.name || '当前页面';
    const messages = session ? session.messages.map(message => {
      const row = clone(message);
      row.citations = (message.citations || []).map(ref => {
        const source = D.aResolveSource?.(ref.ref || ref, session) || { ref, label: ref.label || '原来源', state: 'unreadable' };
        return source.state === 'foreign' ? { ref: source.ref || ref, label: '原准确来源暂不可读', state: 'foreign', range: 'metadata', reason: '来源范围已变化' } : source;
      });
      const unreadable = !ownerReady || row.citations.some(source => !['ready', 'partial'].includes(source.state));
      if (row.role === 'assistant' && unreadable) { row.text = '这条历史回复的准确来源当前暂不可读，原记录保留，未展开缓存正文或改用其他版本。'; row.context = { label: '原准确上下文暂不可读', basisLabel: '原依据身份保留' }; row.candidates = []; row.businessActions = []; row.readLog = []; }
      if (!ownerReady && row.role === 'user') row.text = '原对象暂不可读，用户输入仍保留在本地会话记录中。';
      row.candidates = (row.candidates || []).map(candidate => ({ ...candidate, targetLabel: D.aOwnerObject(candidate.target)?.title || '原对象', ...(D.aCandidateState ? D.aCandidateState(session, candidate) : {}) }));
      row.receipts = (row.receipts || []).map(receipt => {
        const target = receipt.target, object = target && D.aOwnerObject(target), source = object && D.aResolveSource?.({ kind: target.kind, id: target.id, ...(target.kind === 'task' ? { taskId: target.id } : {}) }, session);
        return ownerReady && object && source?.state === 'ready' ? { ...receipt, targetLabel: object.title || '原业务对象' } : { operationId: receipt.operationId, ok: false, status: receipt.status, targetLabel: '原业务对象暂不可读', message: '回执原记录仍保留；当前不展开不可读对象的缓存属性、操作者或正式记录链接。' };
      });
      return row;
    }) : [];
    const run = latestRun(session), model = D.aModelSnapshot();
    const sessionView = session ? { ...clone(session), messages, title: ownerReady ? session.title || '新对话' : '原对象暂不可读' } : null;
    const busy = !!session?.runs.some(item => running(item.status) || item.status === 'unknown' && item.stopRequestedAt);
    return {
      open: !!D.ui.assistant, session: sessionView,
      sessions: data.sessions.filter(item => item.workspaceId === D.state.workspace.id).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map(item => { const object = D.aOwnerObject(item.owner), readable = !!object; return { id: item.id, title: readable ? item.title || '新对话' : '原对象暂不可读', label: readable ? object.title || object.name || '当前空间' : '准确对象待核对', at: item.updatedAt, status: latestRun(item)?.status || 'idle', current: item.id === session?.id, sameOwner: D.aOwnerKey(item.owner) === D.aOwnerKey(session?.owner), readable }; }),
      context: { ...context, pageLabel, pageDiff: !!session && D.aOwnerKey(session.owner) !== D.aOwnerKey(pageOwner), canSwitch: !!pageSnapshot },
      run: run ? { ...clone(run), label: statusLabels[run.status] || run.status, canRetry: ['failed', 'interrupted', 'stopped'].includes(run.status), canQuery: run.status === 'unknown' } : null,
      model, simulation: clone(data.simulation), historyOpen: !!D.ui.aHistoryOpen,
      canSend: !!session && ownerReady && context.ok !== false && !busy && model.modelState === 'ready' && !(D.state.settings.offline && model.location === 'remote'),
      canStop: !!run && running(run.status), suggestions: session ? D.aSuggestions?.(session) || [] : [], persistenceError: D.ui.aPersistenceError || null
    };
  };
  D.aDispose = () => { for (const timer of timers.values()) clearTimeout(timer); timers.clear(); };
})(window.Demo);
