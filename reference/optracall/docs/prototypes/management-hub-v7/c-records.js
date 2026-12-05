(function (D) {
  'use strict';
  const h = D.h, clone = value => value === undefined ? undefined : structuredClone(value);
  const currentSpace = () => D.state.workspace?.id || 'workspace-local';
  const inSpace = value => !value?.workspaceId || value.workspaceId === currentSpace();
  const actor = () => D.cActor ? D.cActor() : D.state.profile?.name || '记录人待核对';
  const now = () => D.cNow ? D.cNow() : new Date().toISOString();
  const uid = prefix => D.cUid ? D.cUid(prefix) : prefix + '-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
  const exactTime = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
  const displayTime = value => D.cTime ? D.cTime(value) : exactTime(value) ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '原记录时间未知';
  const text = (data, key) => String(data.get(key) || '').trim();
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  function stable(prefix, value) {
    let hash = 2166136261;
    for (const char of JSON.stringify(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return prefix + '-' + (hash >>> 0).toString(36);
  }
  function safeCase(value) {
    const id = typeof value === 'string' ? value : value?.id;
    const c = D.cCase ? D.cCase(id) : D.findCase(id);
    return c && inSpace(c) ? c : null;
  }
  function writable(c, kind) {
    return Boolean(c && (D.cWritable ? D.cWritable(c, kind) : c.status !== 'closed' || ['correction', 'feedback', 'view'].includes(kind)));
  }
  function guard(id, kind, message) {
    const c = safeCase(id);
    if (!c) { D.error('原 Case 不存在、暂不可读或不属于当前空间。未创建替代事项。'); return null; }
    if (!writable(c, kind)) { D.error(message || 'Case 已结束。开展新的经营选择或工作前，请先重开。'); return null; }
    D.cEnsureRecords(c); return c;
  }
  function current(record) { const latest = record?.versions?.slice(-1)[0]; return latest && inSpace(latest) ? latest : null; }
  function recordOf(c, kind, id) { return (kind === 'decision' ? D.cEnsureRecords(c)?.decisions : D.cEnsureRecords(c)?.feedbacks)?.find(item => item.id === id && inSpace(item)); }
  function versionOf(record, version) { return record?.versions?.find(item => item.version === Number(version) && inSpace(item)); }
  function project(record) { const latest = current(record); return latest ? { ...latest, id: record.id, versions: record.versions.filter(inSpace) } : null; }
  function importDecision(c, entry, index) {
    const at = exactTime(entry.at || entry.decidedAt || entry.date);
    return { id: entry.id || stable('legacy-decision-' + c.id, [index, entry]), original: clone(entry), versions: [{ version: 1, title: entry.title || entry.text || '', reason: entry.reason || '', owner: entry.owner || '', at, refs: clone(entry.refs || []), state: ['active', 'replaced', 'withdrawn'].includes(entry.state) ? entry.state : 'active', legacy: true, legacyTime: at ? null : entry.at || entry.date || null, recordedAt: null, recordedBy: '', changeType: 'legacy' }] };
  }
  function importFeedback(c, entry, index) {
    const at = exactTime(entry.at || entry.date);
    return { id: entry.id || stable('legacy-feedback-' + c.id, [index, entry]), original: clone(entry), versions: [{ version: 1, text: entry.text || '', observedAt: exactTime(entry.observedAt), source: entry.source || '', actor: entry.actor || entry.owner || '', at, refs: clone(entry.refs || []), state: entry.state === 'inactive' ? 'inactive' : 'active', legacy: true, legacyTime: at ? null : entry.at || entry.date || null, changeType: 'legacy' }] };
  }
  D.cEnsureRecords = function (c) {
    if (!c || !inSpace(c)) return null;
    if (!c.recordBook) {
      c.recordBook = { schema: 1, decisions: (c.decisions || []).filter(inSpace).map((entry, index) => importDecision(c, entry, index)), feedbacks: (c.feedbacks || []).filter(inSpace).map((entry, index) => importFeedback(c, entry, index)), closures: [], reopens: [], resultChanges: [], operations: {}, currentRound: Number.isInteger(c.round) && c.round > 0 ? c.round : 1 };
      if (c.status === 'closed') c.recordBook.closures.push({ id: 'legacy-closure-' + c.id, round: c.recordBook.currentRound, outcome: ['completed', 'terminated'].includes(c.closeOutcome) ? c.closeOutcome : null, reason: c.closeReason || '', at: exactTime(c.closedAt), actor: c.closedBy || '', legacy: true, source: 'legacy', snapshot: null });
    }
    const book = c.recordBook;
    book.decisions ||= []; book.feedbacks ||= []; book.closures ||= []; book.reopens ||= []; book.resultChanges ||= []; book.operations ||= {}; book.currentRound ||= 1;
    if (c.status === 'closed' && !book.closures.some(closure => inSpace(closure) && closure.round === book.currentRound)) book.closures.push({ id: 'legacy-closure-' + c.id + '-' + book.currentRound, round: book.currentRound, outcome: null, reason: '', at: null, actor: '', legacy: true, source: 'legacy', snapshot: null });
    return book;
  };
  D.cDecisions = c => (D.cEnsureRecords(c)?.decisions || []).filter(inSpace).map(project).filter(Boolean);
  D.cFeedbacks = c => (D.cEnsureRecords(c)?.feedbacks || []).filter(inSpace).map(project).filter(Boolean);
  D.cCurrentRound = c => D.cEnsureRecords(c)?.currentRound || 1;
  D.cClosures = c => {
    const book = D.cEnsureRecords(c); if (!book) return [];
    return book.closures.filter(inSpace).map(closure => { const reopen = book.reopens.find(entry => inSpace(entry) && entry.closureId === closure.id); return { ...closure, status: reopen ? 'reopened' : 'closed', reopen: reopen || null }; });
  };
  D.cResult = function (c) {
    const book = D.cEnsureRecords(c);
    const fallback = { text: '', source: '', at: null, version: null, feedbackId: null, refs: [], warning: '', legacy: false, unknown: false };
    if (!book) return { ...fallback, unknown: true, warning: '原 Case 暂不可读。' };
    if (!c.resultRef) return c.result ? { ...fallback, text: c.result, source: '旧版结果摘要，尚未关联反馈版本', warning: '保留旧版原文；准确依据、记录人和时间未完整保存。', legacy: true } : fallback;
    const ref = c.resultRef, record = recordOf(c, 'feedback', ref.feedbackId), selected = versionOf(record, ref.version), latest = current(record);
    if (!selected) return { ...fallback, feedbackId: ref.feedbackId, version: ref.version, unknown: true, warning: `摘要引用的反馈 v${ref.version} 已缺失或暂不可读，未切换到其他版本。` };
    const change = book.resultChanges.filter(inSpace).slice().reverse().find(entry => same(entry.after, ref));
    const warnings = [];
    if (latest?.state === 'inactive') warnings.push('来源反馈已不再采用。当前摘要仍保留原固定版本，请核对。');
    if (latest && latest.version !== selected.version) warnings.push(`来源已有 v${latest.version}；摘要仍固定 v${selected.version}，未自动升级。`);
    return { ...fallback, text: selected.text, source: selected.source || '原反馈未保存独立来源说明', at: change?.at || null, version: selected.version, feedbackId: record.id, refs: clone(selected.refs || []), warning: warnings.join(' '), legacy: Boolean(selected.legacy) };
  };
  function field(name, label, value, options = {}) {
    const inputId = 'cr-' + name;
    return `<div class="field"><label for="${inputId}">${h(label)}${options.optional ? ' <span class="muted small">可选</span>' : ''}</label>${options.rows ? `<textarea id="${inputId}" name="${h(name)}" rows="${options.rows}" ${options.required ? 'required' : ''}>${h(value)}</textarea>` : `<input id="${inputId}" name="${h(name)}" type="${options.type || 'text'}" value="${h(value)}" ${options.required ? 'required' : ''}>`}${options.hint ? `<p class="form-hint">${h(options.hint)}</p>` : ''}</div>`;
  }
  function localInput(value) {
    const iso = exactTime(value); if (!iso) return '';
    return new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 16);
  }
  function parseInput(value) {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return exactTime(value + '+08:00');
    return exactTime(value);
  }
  function refKey(ref) { return [ref?.kind, ref?.id, ref?.version, ref?.deliveryId || ''].join(':'); }
  function refFields(c, selected) {
    const options = D.cReferenceOptions ? D.cReferenceOptions(c) : [];
    const known = new Set(options.map(option => { try { return refKey(JSON.parse(option.value)); } catch (_) { return ''; } }));
    const retained = (selected || []).filter(inSpace).filter(ref => !known.has(refKey(ref))).map(ref => ({ value: JSON.stringify(ref), label: `原准确引用 · ${ref.kind} ${ref.id} · v${ref.version}（当前可读性待核对）` }));
    const values = new Set((selected || []).filter(inSpace).map(refKey));
    return `<fieldset class="cr-reference-picker"><legend>引用依据 <span class="muted small">可选，仅引用准确版本</span></legend>${[...options, ...retained].length ? [...options, ...retained].map(option => { let key; try { key = refKey(JSON.parse(option.value)); } catch (_) { return ''; } return `<label class="checkbox-row"><input type="checkbox" name="refs" value="${h(option.value)}" ${values.has(key) ? 'checked' : ''}><span>${h(option.label)}</span></label>`; }).join('') : '<p class="form-hint">当前没有可选择的正式资料或已接收交付；可以先记录事实与来源。</p>'}</fieldset>`;
  }
  function readRefs(c, data, original) {
    const allowed = new Set((D.cReferenceOptions ? D.cReferenceOptions(c) : []).map(option => { try { return refKey(JSON.parse(option.value)); } catch (_) { return ''; } }));
    (original || []).filter(inSpace).forEach(ref => allowed.add(refKey(ref)));
    const result = [];
    for (const value of data.getAll('refs')) {
      let ref; try { ref = JSON.parse(value); } catch (_) { throw new Error('引用格式已变化，请重新选择准确版本。'); }
      if (!inSpace(ref) || !allowed.has(refKey(ref))) throw new Error('引用已不属于当前 Case 的可选范围，请重新核对。');
      if (!result.some(existing => refKey(existing) === refKey(ref))) result.push(clone(ref));
    }
    return result;
  }
  function hidden(c, mode, record, extra) {
    return `<input type="hidden" name="id" value="${h(c.id)}"><input type="hidden" name="operationId" value="${h(uid('case-op'))}"><input type="hidden" name="mode" value="${h(mode)}">${record ? `<input type="hidden" name="recordId" value="${h(record.id)}"><input type="hidden" name="expectedVersion" value="${current(record).version}">` : ''}${extra || ''}`;
  }
  function submission(data, kind) {
    const c = guard(text(data, 'id'), kind); if (!c) return null;
    const op = text(data, 'operationId'), book = D.cEnsureRecords(c);
    if (!op) { D.error('表单身份缺失，请重新打开操作入口后提交。'); return null; }
    if (book.operations[op]) { D.error('这项操作已经保存，未重复写入记录。'); return null; }
    return { c, book, op };
  }
  function expectedRecord(c, data, kind) {
    const record = recordOf(c, kind, text(data, 'recordId'));
    if (!record || !current(record)) { D.error('原记录不存在或已不可读，未创建替代记录。'); return null; }
    if (current(record).version !== Number(data.get('expectedVersion'))) { D.error('原记录已有新版本，请重新打开并核对。'); return null; }
    return record;
  }
  function finish(ctx, event, message, result) {
    const eventId = uid('case-event');
    ctx.book.operations[ctx.op] = { kind: event.kind, eventId, result: clone(result || null) };
    D.cEvent(ctx.c, { ...event, id: eventId });
    D.closeModal(); D.cCommit(message);
  }
  function errorFrom(error) { D.error(error?.message || '记录尚未保存，请核对输入。'); }
  function referenceButtons(refs) {
    return (refs || []).filter(inSpace).map(ref => { const resolved = D.cResolveReference ? D.cResolveReference(ref) : null; return `<button class="btn btn-secondary btn-small" data-action="case-reference-open" data-ref="${h(JSON.stringify(ref))}">${D.icon('link', 13)}${h(resolved?.title || ref.label || ref.id)} · v${h(ref.version)}</button>`; }).join('') || '<p class="small muted">未附准确版本引用。</p>';
  }
  function missing(title, message) { D.showDetail(title, `<div class="callout callout-amber">${h(message)}</div><p class="form-hint">没有切换到最新版，也没有创建新的业务记录。</p>`); }
  function decisionModal(c, mode, record) {
    const old = current(record), correcting = mode === 'correct', replacing = mode === 'replace';
    D.openModal({ title: correcting ? '更正决定记录' : replacing ? '记录替代决定' : '记录一次决定', description: correcting ? '更正保留旧版本，不改变它已被替代或撤回的状态。' : replacing ? '原决定与新决定建立替代关系；其他议题的有效决定继续保留。' : '记录本次选择，理由和版本依据可以按需补充。', form: correcting ? 'case-decision-correct' : 'case-decision', wide: true, submitLabel: correcting ? '保存更正版本' : replacing ? '保存替代决定' : '保存决定', body: hidden(c, mode, record) + field('title', '本次决定', correcting ? old.title : '', { required: true }) + field('reason', '理由与依据', correcting ? old.reason : '', { rows: 3, optional: true, hint: '没有完整理由时可以先记录选择，后续留痕补充。' }) + `<div class="form-grid">${field('owner', '决定人', correcting ? old.owner : actor(), { required: true })}${field('decidedAt', '决定时间', localInput(correcting ? old.at : now()), { type: 'datetime-local', hint: correcting && !old.at ? '旧记录时间未知。只在有准确依据时补充。' : '默认记录本次决定的时间。' })}</div>` + (correcting || replacing ? field(correcting ? 'correctionReason' : 'replacementReason', correcting ? '更正原因' : '替代原因', '', { required: true, rows: 2 }) : '') + refFields(c, correcting ? old.refs : []) });
  }
  D.actions['case-decision'] = element => { const c = guard(element.dataset.id, 'decision'); if (c) decisionModal(c, 'create'); };
  D.actions['case-decision-correct'] = element => { const c = guard(element.dataset.id, 'correction'); const record = c && recordOf(c, 'decision', element.dataset.record); if (record) decisionModal(c, 'correct', record); else if (c) D.error('原决定不存在，未创建替代记录。'); };
  D.actions['case-decision-replace'] = element => { const c = guard(element.dataset.id, 'decision'); const record = c && recordOf(c, 'decision', element.dataset.record); if (!record) return; if (current(record).state !== 'active') return D.error('只有当前有效决定可以被新的经营决定替代。'); decisionModal(c, 'replace', record); };
  D.forms['case-decision'] = data => {
    const ctx = submission(data, 'decision'); if (!ctx) return;
    const title = text(data, 'title'), owner = text(data, 'owner'), mode = text(data, 'mode') || 'create';
    if (!title || !owner) return D.error('请填写决定内容与决定人。');
    if (!['create', 'replace'].includes(mode)) return D.error('决定操作类型已变化，请重新打开入口。');
    const suppliedTime = text(data, 'decidedAt'), at = suppliedTime ? parseInput(suppliedTime) : now();
    if (!at) return D.error('请填写可核对的决定时间。');
    const replaced = mode === 'replace' ? expectedRecord(ctx.c, data, 'decision') : null;
    if (mode === 'replace' && (!replaced || current(replaced).state !== 'active')) return D.error('原决定已变化，请重新核对当前有效版本。');
    if (mode === 'replace' && !text(data, 'replacementReason')) return D.error('请说明为什么用新决定替代原决定。');
    try {
      const refs = readRefs(ctx.c, data, []), record = { id: uid('decision'), versions: [] };
      const version = { version: 1, title, reason: text(data, 'reason'), owner, at, refs, state: 'active', recordedAt: now(), recordedBy: actor(), changeType: mode === 'replace' ? 'replacement' : 'created' };
      let before = null, oldAfter = null;
      if (replaced) { before = clone(current(replaced)); version.supersedesId = replaced.id; version.supersedesVersion = before.version; version.changeReason = text(data, 'replacementReason'); oldAfter = { ...clone(before), version: before.version + 1, state: 'replaced', replacedById: record.id, changeType: 'replaced', changeReason: version.changeReason, recordedAt: now(), recordedBy: actor() }; delete oldAfter.legacy; replaced.versions.push(oldAfter); }
      record.versions.push(version); ctx.book.decisions.push(record);
      finish(ctx, { kind: replaced ? 'decision-replaced' : 'decision-created', text: replaced ? `以新决定替代「${before.title}」：${title}` : `记录决定：${title}`, detail: { kind: 'decision', recordId: record.id, id: record.id, version: 1, supersedesId: replaced?.id || null }, snapshot: { before, oldAfter: clone(oldAfter), after: clone(version) } }, '决定已保存；任务和其他议题决定保持各自记录。', { recordId: record.id, version: 1 });
    } catch (error) { errorFrom(error); }
  };
  D.forms['case-decision-correct'] = data => {
    const ctx = submission(data, 'correction'); if (!ctx) return;
    const record = expectedRecord(ctx.c, data, 'decision'); if (!record) return;
    const before = current(record);
    if (!text(data, 'title') || !text(data, 'owner') || !text(data, 'correctionReason')) return D.error('请填写决定内容、决定人和更正原因。');
    const suppliedTime = text(data, 'decidedAt'), at = suppliedTime ? parseInput(suppliedTime) : before.at;
    if (suppliedTime && !at) return D.error('更正的决定时间格式不完整。');
    try { const next = { ...clone(before), version: before.version + 1, title: text(data, 'title'), reason: text(data, 'reason'), owner: text(data, 'owner'), at, refs: readRefs(ctx.c, data, before.refs), changeType: 'corrected', changeReason: text(data, 'correctionReason'), recordedAt: now(), recordedBy: actor() }; delete next.legacy; record.versions.push(next); finish(ctx, { kind: 'decision-corrected', text: `更正决定「${next.title}」为 v${next.version}`, detail: { kind: 'decision', recordId: record.id, id: record.id, version: next.version }, snapshot: { before: clone(before), after: clone(next) } }, '更正已保存，原决定版本保留。', { recordId: record.id, version: next.version }); } catch (error) { errorFrom(error); }
  };
  D.actions['case-decision-withdraw'] = element => {
    const c = guard(element.dataset.id, 'correction'), record = c && recordOf(c, 'decision', element.dataset.record);
    if (!record) return; if (current(record).state !== 'active') return D.error('这项决定已被替代或撤回。');
    D.openModal({ title: '撤回这项决定', description: '保留决定原文和版本，记录为何不再采用。不会取消在途任务。', form: 'case-decision-withdraw', submitLabel: '确认撤回决定', body: hidden(c, 'withdraw', record) + field('reason', '撤回原因', '', { rows: 4, required: true }) });
  };
  D.forms['case-decision-withdraw'] = data => {
    const ctx = submission(data, 'correction'); if (!ctx) return; const record = expectedRecord(ctx.c, data, 'decision'); if (!record) return; const before = current(record);
    if (before.state !== 'active') return D.error('这项决定已经不再有效，未重复撤回。');
    if (!text(data, 'reason')) return D.error('请填写撤回原因。');
    const next = { ...clone(before), version: before.version + 1, state: 'withdrawn', changeType: 'withdrawn', changeReason: text(data, 'reason'), recordedAt: now(), recordedBy: actor() }; delete next.legacy; record.versions.push(next);
    finish(ctx, { kind: 'decision-withdrawn', text: `撤回决定：${before.title}`, detail: { kind: 'decision', recordId: record.id, id: record.id, version: next.version }, snapshot: { before: clone(before), after: clone(next) } }, '决定已撤回；原版本与在途工作均保留。', { recordId: record.id, version: next.version });
  };
  function feedbackModal(c, mode, record) {
    const old = current(record), correcting = mode === 'correct';
    D.openModal({ title: correcting ? '更正反馈记录' : '记录实际反馈', description: correcting ? '更正新增版本，不自动升级当前结果摘要。' : '记录实际观察；默认追加，是否设为当前摘要由你明确选择。', form: correcting ? 'case-feedback-correct' : 'case-feedback', wide: true, submitLabel: correcting ? '保存反馈更正' : '保存观察', body: hidden(c, mode, record) + field('text', '实际观察', correcting ? old.text : '', { rows: 5, required: true }) + field('observedAt', '观察时间', localInput(correcting ? old.observedAt : null), { type: 'datetime-local', required: true, hint: '填写实际观察时间，不用录入时间替代。' }) + field('source', '来源说明', correcting ? old.source : '', { rows: 2, required: true, hint: '例如资料名称、观察期间、样本或实际反馈提供者。' }) + `<p class="form-hint">本次记录人：${h(actor())}。观察事实、任务验收与目标达成分别记录。</p>` + (correcting ? field('correctionReason', '更正原因', '', { rows: 2, required: true }) : '') + refFields(c, correcting ? old.refs : []) + (!correcting ? '<div class="callout callout-purple"><p>只保存观察将追加反馈，原结果摘要保持原引用。</p><button type="submit" class="btn btn-secondary" name="useAsResult" value="yes">保存并设为当前摘要</button></div>' : '') });
  }
  function setResultRef(c, book, ref, reason, at) {
    const before = clone(c.resultRef || null); c.resultRef = clone(ref);
    book.resultChanges.push({ id: uid('result-ref'), before, after: clone(ref), reason: reason || '', actor: actor(), at });
    return before;
  }
  D.actions['case-feedback'] = element => { const c = guard(element.dataset.id, 'feedback'); if (c) feedbackModal(c, 'create'); };
  D.forms['case-feedback'] = (data, form, event) => {
    const ctx = submission(data, 'feedback'); if (!ctx) return;
    const observedAt = parseInput(text(data, 'observedAt'));
    if (!text(data, 'text')) return D.error('请填写实际观察，不能用空白覆盖既有结果。');
    if (!observedAt) return D.error('请填写实际观察时间；未知时先核对，不默认当作现在发生。');
    if (!text(data, 'source')) return D.error('请说明观察来自何处，避免把未经说明的内容当作事实。');
    try {
      const record = { id: uid('feedback'), versions: [] }, at = now();
      const version = { version: 1, text: text(data, 'text'), observedAt, source: text(data, 'source'), actor: actor(), at, refs: readRefs(ctx.c, data, []), state: 'active', changeType: 'created' };
      record.versions.push(version); ctx.book.feedbacks.push(record);
      const useAsResult = data.get('useAsResult') === 'yes' || event?.submitter?.name === 'useAsResult' && event.submitter.value === 'yes';
      const previousResult = useAsResult ? setResultRef(ctx.c, ctx.book, { feedbackId: record.id, version: 1 }, '保存观察并设为当前摘要', at) : null;
      finish(ctx, { kind: 'feedback-created', text: useAsResult ? '追加实际观察，并将准确反馈版本设为当前摘要' : '追加实际观察', detail: { kind: 'feedback', recordId: record.id, id: record.id, version: 1, setSummary: useAsResult }, snapshot: { before: null, after: clone(version), previousResultRef: previousResult, resultRef: clone(ctx.c.resultRef || null) } }, useAsResult ? '观察已追加，当前摘要固定引用这份反馈 v1。' : '观察已追加，当前摘要保持原引用。', { recordId: record.id, version: 1 });
    } catch (error) { errorFrom(error); }
  };
  D.actions['case-feedback-correct'] = element => { const c = guard(element.dataset.id, 'correction'), record = c && recordOf(c, 'feedback', element.dataset.record); if (record) feedbackModal(c, 'correct', record); };
  D.forms['case-feedback-correct'] = data => {
    const ctx = submission(data, 'correction'); if (!ctx) return; const record = expectedRecord(ctx.c, data, 'feedback'); if (!record) return; const before = current(record), observedAt = parseInput(text(data, 'observedAt'));
    if (!text(data, 'text') || !observedAt || !text(data, 'source') || !text(data, 'correctionReason')) return D.error('请填写观察、准确观察时间、来源和更正原因。');
    try { const next = { ...clone(before), version: before.version + 1, text: text(data, 'text'), observedAt, source: text(data, 'source'), actor: actor(), at: now(), refs: readRefs(ctx.c, data, before.refs), changeType: 'corrected', changeReason: text(data, 'correctionReason') }; delete next.legacy; delete next.legacyTime; record.versions.push(next); finish(ctx, { kind: 'feedback-corrected', text: `更正反馈为 v${next.version}；既有摘要引用不变`, detail: { kind: 'feedback', recordId: record.id, id: record.id, version: next.version }, snapshot: { before: clone(before), after: clone(next), resultRef: clone(ctx.c.resultRef || null) } }, '反馈更正已保存；旧摘要仍固定原版本，请按提示核对。', { recordId: record.id, version: next.version }); } catch (error) { errorFrom(error); }
  };
  D.actions['case-feedback-inactivate'] = element => {
    const c = guard(element.dataset.id, 'correction'), record = c && recordOf(c, 'feedback', element.dataset.record); if (!record) return;
    if (current(record).state === 'inactive') return D.error('这份反馈已标记不再采用。');
    D.openModal({ title: '标记反馈不再采用', description: '保留观察原文及历史引用。引用它的当前摘要会显示核对提示。', form: 'case-feedback-inactivate', submitLabel: '确认不再采用', body: hidden(c, 'inactivate', record) + field('reason', '不再采用的原因', '', { rows: 4, required: true }) });
  };
  D.forms['case-feedback-inactivate'] = data => {
    const ctx = submission(data, 'correction'); if (!ctx) return; const record = expectedRecord(ctx.c, data, 'feedback'); if (!record) return; const before = current(record);
    if (!text(data, 'reason')) return D.error('请填写不再采用的原因。'); if (before.state === 'inactive') return D.error('这份反馈已不再采用。');
    const next = { ...clone(before), version: before.version + 1, state: 'inactive', actor: actor(), at: now(), changeType: 'inactivated', changeReason: text(data, 'reason') }; delete next.legacy; delete next.legacyTime; record.versions.push(next);
    finish(ctx, { kind: 'feedback-inactivated', text: '反馈不再采用，历史原文与摘要引用保留', detail: { kind: 'feedback', recordId: record.id, id: record.id, version: next.version }, snapshot: { before: clone(before), after: clone(next), resultRef: clone(ctx.c.resultRef || null) } }, '已记录不再采用；引用此反馈的摘要已提示核对。', { recordId: record.id, version: next.version });
  };
  D.actions['case-set-result'] = element => {
    const c = guard(element.dataset.id, 'feedback'), record = c && recordOf(c, 'feedback', element.dataset.record); if (!record) return;
    const selected = versionOf(record, element.dataset.version || current(record).version);
    if (!selected) return missing('无法读取摘要依据', '所选反馈的准确版本缺失。');
    if (current(record).state === 'inactive' || selected.state === 'inactive') return D.error('这份反馈已不再采用，不能新设为当前摘要。');
    const ref = { feedbackId: record.id, version: selected.version };
    if (same(c.resultRef, ref)) return D.error('当前摘要已经引用这份准确反馈版本。');
    D.openModal({ title: '设为当前结果摘要', description: `固定引用反馈 v${selected.version}，后续更正不会自动替换此引用。`, form: 'case-set-result', submitLabel: '确认采用为当前摘要', body: hidden(c, 'set-result', record, `<input type="hidden" name="selectedVersion" value="${selected.version}"><input type="hidden" name="expectedResult" value="${h(JSON.stringify(c.resultRef || null))}">`) + `<div class="callout callout-purple"><p class="doc-copy">${h(selected.text)}</p><p class="form-hint">观察时间：${h(displayTime(selected.observedAt))} · 来源：${h(selected.source || '原记录未保存独立来源')}</p></div>` + field('reason', '摘要更替说明', '', { rows: 2, optional: true }) });
  };
  D.forms['case-set-result'] = data => {
    const ctx = submission(data, 'feedback'); if (!ctx) return; const record = expectedRecord(ctx.c, data, 'feedback'); if (!record) return;
    const selected = versionOf(record, Number(data.get('selectedVersion')));
    if (!selected || selected.state === 'inactive' || current(record).state === 'inactive') return D.error('原反馈版本已不可采用，请重新核对。');
    let expected; try { expected = JSON.parse(data.get('expectedResult')); } catch (_) { return D.error('原摘要引用身份缺失，请重新打开入口。'); }
    if (!same(expected, ctx.c.resultRef || null)) return D.error('当前摘要已被更新，请重新核对。');
    const ref = { feedbackId: record.id, version: selected.version }; if (same(ref, ctx.c.resultRef)) return D.error('当前摘要已采用这份版本。');
    const before = setResultRef(ctx.c, ctx.book, ref, text(data, 'reason'), now());
    finish(ctx, { kind: 'result-reference', text: `当前结果摘要改为反馈 v${selected.version}`, detail: { kind: 'feedback', recordId: record.id, id: record.id, version: selected.version, setSummary: true }, snapshot: { beforeResultRef: before, afterResultRef: clone(ref), reason: text(data, 'reason') } }, '当前摘要已引用准确反馈版本，原引用历史保留。', ref);
  };
  function workSnapshot(c) {
    const work = D.cWork ? D.cWork(c) : { tasks: D.state.tasks.filter(task => task.caseId === c.id && inSpace(task)), projects: D.state.projects.filter(project => project.caseId === c.id && inSpace(project)), all: [] };
    return { unfinishedTasks: (work.tasks || []).filter(task => !['done','terminated'].includes(task.status)).map(task => ({ id: task.id, title: task.title, status: task.status })), unfinishedProjects: (work.projects || []).filter(project => !['done', 'closed'].includes(project.status)).map(project => ({ id: project.id, title: project.title, status: project.status })), pending: (work.all || []).map(item => ({ id: item.id, title: item.title, type: item.type })), resultRef: clone(c.resultRef || null) };
  }
  D.actions['close-case'] = element => {
    const c = guard(element.dataset.id, 'close'); if (!c) return;
    const book = D.cEnsureRecords(c), work = workSnapshot(c);
    D.openModal({ title: '结束 Case', description: `记录第 ${book.currentRound} 轮的业务结束判断。任务完成数不代替业务结果。`, form: 'close-case', wide: true, submitLabel: '确认结束 Case', body: hidden(c, 'close', null, `<input type="hidden" name="expectedRound" value="${book.currentRound}">`) + `<div class="field"><label for="cr-outcome">结束结果</label><select id="cr-outcome" name="outcome" required><option value="completed">完成 · 业务结果已达到结束条件</option><option value="terminated">终止 · 明确停止继续推进</option></select></div>` + field('reason', '结束判断与依据', '', { rows: 4, required: true }) + `<div class="callout ${work.unfinishedTasks.length || work.unfinishedProjects.length || work.pending.length ? 'callout-amber' : 'callout-purple'}"><p>仍有 ${work.unfinishedTasks.length} 项未完成任务、${work.unfinishedProjects.length} 个未完成项目、${work.pending.length} 条待处理。</p><p>可以在说明理由后结束本事项；不会取消外部执行、验收任务或改变目标实绩。</p></div>` });
  };
  D.forms['close-case'] = data => {
    const ctx = submission(data, 'close'); if (!ctx) return;
    if (ctx.c.status === 'closed' || Number(data.get('expectedRound')) !== ctx.book.currentRound) return D.error('Case 状态或推进轮次已变化，请重新核对。');
    if (!['completed', 'terminated'].includes(text(data, 'outcome')) || !text(data, 'reason')) return D.error('请选择完成或终止，并记录结束判断与依据。');
    const closure = { id: uid('closure'), round: ctx.book.currentRound, outcome: text(data, 'outcome'), reason: text(data, 'reason'), actor: actor(), at: now(), source: 'local', snapshot: workSnapshot(ctx.c) };
    ctx.book.closures.push(closure); const beforeStatus = ctx.c.status; ctx.c.status = 'closed';
    finish(ctx, { kind: 'case-closed', text: `第 ${closure.round} 轮${closure.outcome === 'completed' ? '完成' : '终止'}：${closure.reason}`, detail: { kind: 'closure', recordId: closure.id, id: closure.id, round: closure.round }, snapshot: { beforeStatus, afterStatus: 'closed', closure: clone(closure) } }, 'Case 已结束；在途任务、项目、目标与知识状态保持各自记录。', { closureId: closure.id, round: closure.round });
  };
  D.actions['reopen-case'] = element => {
    const c = safeCase(element.dataset.id); if (!c) return D.error('原 Case 暂不可读。'); if (c.status !== 'closed') return D.error('Case 当前尚未结束，无需重开。');
    const book = D.cEnsureRecords(c), closure = book.closures.filter(inSpace).slice(-1)[0];
    D.openModal({ title: '重新推进 Case', description: `保留原结束依据，重开后进入第 ${book.currentRound + 1} 轮。`, form: 'reopen-case', submitLabel: '确认重开新一轮', body: hidden(c, 'reopen', null, `<input type="hidden" name="expectedRound" value="${book.currentRound}"><input type="hidden" name="closureId" value="${h(closure?.id || '')}">`) + field('reason', '重开原因', '', { rows: 4, required: true }) + '<p class="form-hint">不会重开原任务、升级任何知识或目标引用，也不会改写原结束判断。</p>' });
  };
  D.forms['reopen-case'] = data => {
    const ctx = submission(data, 'view'); if (!ctx) return;
    const closure = ctx.book.closures.filter(inSpace).slice(-1)[0];
    if (ctx.c.status !== 'closed' || Number(data.get('expectedRound')) !== ctx.book.currentRound || (closure?.id || '') !== text(data, 'closureId')) return D.error('原结束轮次已变化，请重新核对后重开。');
    if (!text(data, 'reason')) return D.error('请记录为什么重新推进这件事项。');
    const reopen = { id: uid('reopen'), closureId: closure?.id || null, previousRound: ctx.book.currentRound, round: ctx.book.currentRound + 1, reason: text(data, 'reason'), actor: actor(), at: now() };
    ctx.book.reopens.push(reopen); ctx.book.currentRound = reopen.round; ctx.c.round = reopen.round; ctx.c.status = 'active';
    finish(ctx, { kind: 'case-reopened', text: `重开第 ${reopen.round} 轮：${reopen.reason}`, detail: { kind: 'reopen', recordId: reopen.id, id: reopen.id, round: reopen.round }, snapshot: { reopen: clone(reopen), previousClosure: clone(closure || null) } }, 'Case 已进入新一轮；原结束记录和其他业务对象均保留。', { reopenId: reopen.id, round: reopen.round });
  };
  D.cPrepareFromDecision = (caseId, recordId, version) => {
    const c = guard(caseId, 'work'); if (!c) return;
    const record = recordOf(c, 'decision', recordId), selected = versionOf(record, version), latest = current(record);
    if (!selected || latest?.state !== 'active' || selected.version !== latest.version) return D.error('决定已更正、替代、撤回或准确版本缺失。请核对当前有效版本，不会静默切换依据。');
    if (!D.cPrepareTask) return D.error('任务草稿入口暂未就绪，决定原文保持。');
    D.cPrepareTask(c.id, { decisionRef: { caseId: c.id, recordId: record.id, version: selected.version }, title: '落实决定：' + selected.title, background: `Case：${c.title}\n决定 v${selected.version}：${selected.title}${selected.reason ? '\n理由：' + selected.reason : ''}` });
  };
  D.actions['case-prepare-decision'] = element => D.cPrepareFromDecision(element.dataset.id, element.dataset.record, Number(element.dataset.version));
  D.cOpenRecord = (value, input) => {
    const c = safeCase(value); if (!c) return missing('原记录暂不可读', '原 Case 不存在或暂不可读。');
    const kind = input?.kind, record = recordOf(c, kind, input?.recordId), selected = versionOf(record, input?.version);
    if (!['decision', 'feedback'].includes(kind) || !selected) return missing('准确记录版本缺失', `未找到所选${kind === 'decision' ? '决定' : '反馈'}的 v${input?.version ?? '未知'}，没有转到最新版。`);
    const latest = current(record), isDecision = kind === 'decision';
    const status = { active: '有效', replaced: '已被替代', withdrawn: '已撤回', inactive: '不再采用' };
    D.showDetail(`${isDecision ? '决定' : '反馈'}记录 · v${selected.version}`, `<div class="row gap"><span class="badge badge-purple">准确版本 v${selected.version}</span><span class="badge badge-gray">当时状态：${status[selected.state] || '待核对'}</span></div>${selected.version !== latest?.version ? `<div class="callout callout-amber">正在查看历史 v${selected.version}；${latest ? '当前记录为 v'+latest.version+'（'+status[latest.state]+'）' : '当前记录暂不可读'}。历史正文保持原样。</div>` : ''}<section class="cr-record-body"><h3>${isDecision ? '决定内容' : '实际观察'}</h3><p class="doc-copy">${h(isDecision ? selected.title : selected.text)}</p>${isDecision ? `<h3>理由与依据</h3><p class="doc-copy">${h(selected.reason || '当时未填写理由。')}</p>` : `<h3>来源说明</h3><p class="doc-copy">${h(selected.source || '旧记录未保存独立来源说明。')}</p>`}<dl class="data-kv"><dt>${isDecision ? '决定人' : '记录人'}</dt><dd>${h(isDecision ? selected.owner || '原决定人未知' : selected.actor || '原记录人未知')}</dd><dt>${isDecision ? '决定时间' : '观察时间'}</dt><dd>${h(displayTime(isDecision ? selected.at : selected.observedAt))}${selected.legacyTime ? ' · 原显示：' + h(selected.legacyTime) : ''}</dd>${!isDecision ? `<dt>记录时间</dt><dd>${h(displayTime(selected.at))}</dd>` : ''}</dl>${selected.changeReason ? `<h3>此次${selected.changeType === 'withdrawn' ? '撤回' : selected.changeType === 'inactivated' ? '不采用' : '变更'}原因</h3><p class="doc-copy">${h(selected.changeReason)}</p>` : ''}${selected.supersedesId ? `<p class="small muted">替代原决定 ${h(selected.supersedesId)} · v${h(selected.supersedesVersion)}</p>` : ''}${selected.replacedById ? `<p class="small muted">由决定 ${h(selected.replacedById)} 替代，原文仍保留。</p>` : ''}<h3>准确版本依据</h3><div class="row" style="flex-wrap:wrap">${referenceButtons(selected.refs)}</div></section><div class="divider"></div><button class="btn btn-secondary btn-small" data-action="case-record-history" data-id="${h(c.id)}" data-record="${h(record.id)}" data-kind="${kind}">查看此记录全部版本</button>`);
  };
  D.actions['case-record-open'] = element => D.cOpenRecord(element.dataset.id, { kind: element.dataset.kind, recordId: element.dataset.record, version: Number(element.dataset.version) });
  D.actions['case-record-history'] = element => {
    const c = safeCase(element.dataset.id); if (!c) return missing('原记录暂不可读', '原 Case 暂不可读。');
    const kind = element.dataset.kind || (recordOf(c, 'decision', element.dataset.record) ? 'decision' : 'feedback'), record = recordOf(c, kind, element.dataset.record);
    if (!record) return missing('原记录缺失', '该决定或反馈已不存在，未创建替代记录。');
    D.showDetail(`${kind === 'decision' ? '决定' : '反馈'}的版本历史`, `<p class="small muted">所有版本保留，查看不会重新采用或更改引用。</p>${record.versions.filter(inSpace).slice().reverse().map(version => `<button class="list-row" style="width:100%;text-align:left" data-action="case-record-open" data-id="${h(c.id)}" data-kind="${kind}" data-record="${h(record.id)}" data-version="${version.version}"><span><strong>v${version.version} · ${h(version.title || version.text.slice(0, 55))}</strong><span class="small muted" style="display:block">${h(version.changeReason || version.changeType || '原记录')} · ${h(displayTime(version.recordedAt || version.at))}</span></span>${D.icon('chevron', 15)}</button>`).join('')}`);
  };
  function historyEntry(raw, prefix, context) {
    const at = exactTime(raw.at || raw.occurredAt || raw.date), id = raw.id || stable(prefix, raw);
    return { ...raw, id, kind: raw.kind || context?.kind || 'legacy', text: raw.text || raw.title || '原记录', at, actor: raw.actor || raw.recordedBy || context?.actor || '', source: raw.source || context?.source || 'legacy', route: raw.route || context?.route || null, view: raw.view || context?.view || {}, detail: raw.detail || context?.detail || null, unknownTime: !at, legacyTime: at ? null : raw.legacyTime || raw.date || raw.at || null };
  }
  D.cHistory = function (c) {
    const book = D.cEnsureRecords(c); if (!book) return [];
    const entries = (c.events || []).filter(event=>inSpace(event)&&(!event.caseId||event.caseId===c.id)).map(event => historyEntry(event, 'case-event-' + c.id, {}));
    (c.history || []).filter(inSpace).forEach((event, index) => { if (!(c.events || []).some(existing => existing.id === (event.id || 'legacy-case-' + c.id + '-' + index))) entries.push(historyEntry(event, 'case-legacy-' + c.id + '-' + index, { source: 'legacy', route: 'case/' + c.id })); });
    book.decisions.filter(inSpace).forEach(record => record.versions.filter(version => version.legacy && inSpace(version)).forEach(version => entries.push({ id: 'legacy-event-' + record.id + '-' + version.version, kind: 'decision-legacy', text: '旧版决定：' + version.title, at: exactTime(version.at), actor: version.owner || '', source: 'legacy', route: 'case/' + c.id, detail: { kind: 'decision', recordId: record.id, version: version.version }, unknownTime: !exactTime(version.at), legacyTime: version.legacyTime || null })));
    book.feedbacks.filter(inSpace).forEach(record => record.versions.filter(version => version.legacy && inSpace(version)).forEach(version => entries.push({ id: 'legacy-event-' + record.id + '-' + version.version, kind: 'feedback-legacy', text: '旧版反馈：' + version.text, at: exactTime(version.at), actor: version.actor || '', source: 'legacy', route: 'case/' + c.id, detail: { kind: 'feedback', recordId: record.id, version: version.version }, unknownTime: !exactTime(version.at), legacyTime: version.legacyTime || null })));
    book.closures.filter(closure => closure.legacy && inSpace(closure)).forEach(closure => entries.push({ id: 'legacy-event-' + closure.id, kind: 'closure-legacy', text: '旧版结束记录：' + (closure.reason || '原结束依据未保存'), at: exactTime(closure.at), actor: closure.actor || '', source: 'legacy', route: 'case/' + c.id, detail: { kind: 'closure', recordId: closure.id, round: closure.round }, unknownTime: !exactTime(closure.at) }));
    const work = D.cWork ? D.cWork(c) : { tasks: D.state.tasks.filter(task => task.caseId === c.id && inSpace(task)), projects: D.state.projects.filter(project => project.caseId === c.id && inSpace(project)) };
    [...(work.tasks || []), ...(work.projects || [])].forEach(source => {
      const isTask = (work.tasks || []).some(task => task.id === source.id), kind = isTask ? 'task' : 'project';
      [...(source.events || []), ...(source.history || [])].filter(inSpace).forEach((event, index) => entries.push(historyEntry(event, kind + '-history-' + source.id + '-' + index, { source: 'local', route: kind + '/' + source.id, detail: { kind, id: source.id, caseId: c.id } })));
    });
    (D.state.homeActivities || []).filter(activity => inSpace(activity) && (!activity.caseId||activity.caseId===c.id) && (activity.route === 'case/' + c.id || (work.tasks || []).some(task => activity.route === 'task/' + task.id) || (work.projects || []).some(project => activity.route === 'project/' + project.id))).forEach(activity => entries.push(historyEntry(activity, 'activity', {})));
    const seen = new Set();
    return entries.filter(entry => { if (seen.has(entry.id)) return false; seen.add(entry.id); return true; }).sort((a, b) => (b.at ? Date.parse(b.at) : -Infinity) - (a.at ? Date.parse(a.at) : -Infinity) || String(a.id).localeCompare(String(b.id)));
  };
  function closedRecord(c, input) {
    const book = D.cEnsureRecords(c), isReopen = input.kind === 'reopen';
    const entry = (isReopen ? book.reopens : book.closures).find(item => inSpace(item) && item.id === input.recordId);
    if (!entry) return missing('准确结束记录缺失', '无法读取所选结束或重开记录，未切换到其他轮次。');
    const work = entry.snapshot;
    D.showDetail(isReopen ? `重开第 ${entry.round} 轮` : `第 ${entry.round} 轮结束记录`, `<span class="badge badge-gray">${isReopen ? '重新推进' : entry.outcome === 'completed' ? '完成' : entry.outcome === 'terminated' ? '终止' : '旧结束类型未知'}</span><section class="cr-record-body"><h3>${isReopen ? '重开原因' : '结束判断与依据'}</h3><p class="doc-copy">${h(entry.reason || '原记录未保存结束依据。')}</p><dl class="data-kv"><dt>操作者</dt><dd>${h(entry.actor || '原操作者未知')}</dd><dt>时间</dt><dd>${h(displayTime(entry.at))}</dd><dt>推进轮次</dt><dd>第 ${entry.round} 轮</dd></dl>${work ? `<h3>结束时保留的工作快照</h3><p class="small muted">${work.unfinishedTasks.length} 项未完成任务、${work.unfinishedProjects.length} 个未完成项目、${work.pending.length} 条待处理。记录结束时事实，不冒充当前状态。</p>` : ''}<p class="form-hint">结束与重开不会改写在途任务、目标实绩、正式资产或原轮次记录。</p></section>`);
  }
  D.cOpenEvent = (caseId, eventId) => {
    const c = safeCase(caseId); if (!c) return missing('Case 暂不可读', '原 Case 不存在或暂不可读。');
    const entry = D.cHistory(c).find(event => event.id === eventId); if (!entry) return missing('历史记录缺失', '所选事件已不可读，没有跳转到最近记录。');
    const open = () => {
    const detail = entry.detail || {};
    if (['decision', 'feedback'].includes(detail.kind)) return D.cOpenRecord(c, { kind: detail.kind, recordId: detail.recordId || detail.id, version: detail.version });
    if (['closure', 'reopen'].includes(detail.kind)) return closedRecord(c, { kind: detail.kind, recordId: detail.recordId || detail.id });
    if (D.cOpenWorkDetail && detail.kind) return D.cOpenWorkDetail(detail, entry);
    if (D.cOpenNonRecordEvent && D.cOpenNonRecordEvent(c, entry)) return;
    const before = entry.snapshot?.before ?? detail.before, after = entry.snapshot?.after ?? detail.after;
    const refList = value => Array.isArray(value) ? referenceButtons(value) : value?.kind ? referenceButtons([value]) : '<p class="small muted">未关联。</p>';
    let body = `<div class="row gap"><span class="badge badge-gray">${h(entry.source === 'legacy' ? '旧版原记录' : entry.source === 'remote' ? '远端观察记录' : '本地记录')}</span><span class="small muted">${h(displayTime(entry.at))} · ${h(entry.actor || '原操作者未知')}</span></div><h3 class="section-title" style="margin-top:20px">${h(entry.text)}</h3>`;
    if (detail.kind === 'goal' || detail.kind === 'ref') body += `<h3 class="section-title">变更前引用</h3><div class="row" style="flex-wrap:wrap">${refList(before)}</div><h3 class="section-title" style="margin-top:20px">变更后引用</h3><div class="row" style="flex-wrap:wrap">${refList(after)}</div><p class="doc-copy">${h(detail.reason || entry.snapshot?.reason || '')}</p>`;
    else if (before || after) body += `<h3 class="section-title">原新记录</h3><div class="cr-event-snapshots"><pre class="doc-copy">${h(JSON.stringify({ before: before ?? null, after: after ?? null }, null, 2))}</pre></div>`;
    else body += '<p class="muted small">该历史记录未保存可展开的准确版本快照，保留原文；未打开最新版代替。</p>';
    if (entry.legacyTime) body += `<p class="form-hint">原时间显示：${h(entry.legacyTime)}。没有可核对的准确时间，不以导入时刻替代。</p>`;
    D.showDetail('Case 历史 · 准确事件', body);
    };
    if (entry.route && D.go) D.go(entry.route, { view: entry.view || {}, after: open });
    else open();
  };
  D.actions['case-history-event'] = element => D.cOpenEvent(element.dataset.id, element.dataset.event);
  D.actions['case-more-history'] = element => {
    const c = safeCase(element.dataset.id); if (!c) return D.error('原 Case 暂不可读。');
    D.ui.caseHistoryLimit = (Number(D.ui.caseHistoryLimit) || 10) + 10; D.render();
  };
  D.actions['case-closure-open'] = element => { const c = safeCase(element.dataset.id); if (c) closedRecord(c, { kind: element.dataset.kind || 'closure', recordId: element.dataset.record }); };
})(window.Demo);
