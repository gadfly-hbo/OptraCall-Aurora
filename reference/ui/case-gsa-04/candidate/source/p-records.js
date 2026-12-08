(function (D) {
  'use strict';
  const h = D.h, clone = value => value === undefined ? undefined : structuredClone(value);
  const now = () => D.pNow(), actor = () => D.pActor(), uid = prefix => D.pUid(prefix);
  const belongs = value => Boolean(value && (D.pBelongs ? D.pBelongs(value) : !value.workspaceId || value.workspaceId === D.state.workspace?.id));
  const stamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
  const str = (data, name) => String(data.get(name) || '').trim();
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  function stable(prefix, value) { let hash = 2166136261; for (const char of JSON.stringify(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619); return prefix + '-' + (hash >>> 0).toString(36); }
  function validDate(value) {
    if (!value) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const parsed = new Date(value + 'T00:00:00Z');
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
  }
  function project(value) { return D.pProject(typeof value === 'string' ? value : value?.id); }
  function requireProject(id, kind, section) {
    const p = project(id);
    if (!p || !D.pWritable(p, kind)) { D.pDenied(p); return null; }
    if (section && D.pSectionState(p, section) !== 'ready') { D.error('这部分项目资料暂不可读。请重试后再操作，其他记录仍保留。'); return null; }
    D.pEnsureRecords(p); return p;
  }
  function visibleReference(ref) {
    if (!ref || !belongs(ref)) return false;
    const lists = { goal: D.state.goals, strategy: D.state.strategies, asset: D.state.assets };
    if (lists[ref.kind]) {
      const source = lists[ref.kind].find(item => item.id === ref.id); if (!source) return true; if (!belongs(source)) return false;
      const versions = [...(source.revisions || []), ...(source.versions || []), ...(source.history || []), ...(source.cloudReleases || [])].filter(item => item && typeof item === 'object' && Number(item.version) === Number(ref.version));
      return versions.every(belongs);
    }
    if (ref.kind === 'delivery') {
      const task = D.findTask(ref.id || ref.taskId);
      if (task && !visibleTaskIds([task.id]).length) return false;
      const delivery = task?.deliveries?.find(item => item.id === ref.deliveryId && Number(item.version) === Number(ref.version));
      return !delivery || belongs(delivery);
    }
    return true;
  }
  const visibleRefs = refs => (Array.isArray(refs) ? refs : []).filter(visibleReference).map(clone);
  function visibleTaskIds(ids) {
    return (Array.isArray(ids) ? ids : []).filter(id => {
      const task = D.findTask(id);
      if (!task) return true;
      const parentProject = task.projectId && D.state.projects.find(p => p.id === task.projectId);
      return belongs(task) && (!task.caseId || !D.findCase(task.caseId) || belongs(D.findCase(task.caseId))) && (!parentProject || belongs(parentProject) && (!parentProject.caseId || !D.findCase(parentProject.caseId) || belongs(D.findCase(parentProject.caseId))));
    });
  }
  function latest(record) { const value = record?.versions?.slice(-1)[0]; return value && belongs(value) ? value : null; }
  function milestoneRecord(p, id) { const matches = D.pEnsureRecords(p)?.milestones.filter(item => belongs(item) && item.id === id) || []; return matches.length === 1 ? matches[0] : null; }
  function milestoneVersion(record, version) { const matches = (record?.versions || []).filter(item => belongs(item) && Number(item.version) === Number(version)); return matches.length === 1 ? matches[0] : null; }
  function milestoneDto(record) {
    const value = latest(record); if (!value) return null;
    const clean = version => ({ version: version.version, title: version.title, due: version.due || '', legacyDate: version.legacyDate || '', note: version.note || '', state: version.state, taskIds: visibleTaskIds(version.taskIds), refs: visibleRefs(version.refs), actor: version.actor || '', at: stamp(version.at), reason: version.reason || '', changeType: version.changeType || '', ...(version.legacy ? { legacy: true } : {}) });
    return { ...clean(value), id: record.id, versions: record.versions.filter(belongs).map(clean) };
  }
  function importMilestone(p, entry, index) {
    const due = validDate(entry.due || entry.date || '');
    return { id: entry.id || stable('legacy-milestone-' + p.id, [index, entry]), workspaceId: entry.workspaceId, original: clone(entry), versions: [{ version: Number.isInteger(entry.version) && entry.version > 0 ? entry.version : 1, title: entry.title || '', due: due || '', legacyDate: due ? '' : entry.legacyDate || entry.date || entry.due || '', note: entry.note || '', state: ['pending', 'done', 'cancelled'].includes(entry.state) ? entry.state : entry.done ? 'done' : 'pending', taskIds: clone(entry.taskIds || []), refs: clone(entry.refs || []), actor: entry.actor || entry.recordedBy || '', at: stamp(entry.at || entry.recordedAt), reason: entry.reason || '', legacy: true, changeType: 'legacy' }] };
  }
  function importAgreements(p) {
    if (!Object.hasOwn(p, 'agreements') || p.agreements == null) return [];
    const input = Array.isArray(p.agreements) ? p.agreements : [typeof p.agreements === 'string' ? { text: p.agreements } : p.agreements];
    return input.filter(entry => typeof entry === 'string' || belongs(entry)).map((raw, index) => {
      const entry = typeof raw === 'string' ? { text: raw } : raw;
      return { id: entry.id || stable('legacy-agreement-' + p.id, [index, entry]), workspaceId: entry.workspaceId, version: Number.isInteger(entry.version) && entry.version > 0 ? entry.version : index + 1, text: typeof entry.text === 'string' ? entry.text : '', refs: clone(entry.refs || []), actor: entry.actor || entry.recordedBy || '', at: stamp(entry.at || entry.recordedAt), reason: entry.reason || '', legacy: true, original: clone(raw) };
    });
  }
  D.pEnsureRecords = function (p) {
    if (!p || !belongs(p) || D.pParent(p).status === 'foreign') return null;
    if (!p.recordBook) {
      p.recordBook = { schema: 1, milestones: (p.milestones || []).filter(belongs).map((entry, index) => importMilestone(p, entry, index)), agreements: importAgreements(p), closures: [], reopens: [], edits: [], operations: {}, coreVersion: 1, round: Number.isInteger(p.round) && p.round > 0 ? p.round : 1 };
      if (p.status === 'closed') p.recordBook.closures.push({ id: 'legacy-project-closure-' + p.id, round: p.recordBook.round, outcome: ['completed', 'terminated'].includes(p.closeOutcome) ? p.closeOutcome : null, reason: p.closeReason || p.deliveryNote || '', at: stamp(p.closedAt), actor: p.closedBy || '', refs: clone(p.closeRefs || []), snapshot: null, legacy: true });
    }
    const book = p.recordBook;
    book.milestones ||= []; book.agreements ||= []; book.closures ||= []; book.reopens ||= []; book.edits ||= []; book.operations ||= {}; book.coreVersion ||= 1; book.round ||= 1;
    if (p.status === 'closed' && !book.closures.some(item => belongs(item) && item.round === book.round)) book.closures.push({ id: 'legacy-project-closure-' + p.id + '-' + book.round, round: book.round, outcome: null, reason: '', at: null, actor: '', refs: [], snapshot: null, legacy: true });
    return book;
  };
  D.pMilestones = p => (D.pEnsureRecords(p)?.milestones || []).filter(belongs).map(milestoneDto).filter(Boolean);
  D.pAgreement = function (p, version) {
    const entries = D.pEnsureRecords(p)?.agreements || [];
    const wanted = version == null ? entries.slice(-1)[0]?.version : Number(version);
    const matches = entries.filter(item => belongs(item) && Number(item.version) === Number(wanted));
    if (matches.length !== 1 || version == null && !belongs(entries.slice(-1)[0])) return null;
    const value = matches[0]; return { id: value.id, version: value.version, text: value.text, refs: visibleRefs(value.refs), actor: value.actor || '', at: stamp(value.at), reason: value.reason || '', ...(value.legacy ? { legacy: true } : {}) };
  };
  D.pRound = p => D.pEnsureRecords(p)?.round || 1;
  function cleanSnapshot(value) {
    if (!value || !belongs(value)) return null;
    const snapshot = {};
    for (const key of ['unfinishedTasks', 'milestones', 'pending']) snapshot[key] = Array.isArray(value[key]) ? value[key].filter(item => {
      if (!belongs(item)) return false;
      if (item.taskId || key === 'unfinishedTasks') { const task = D.findTask(item.taskId || item.id); if (task && !visibleTaskIds([task.id]).length) return false; }
      return true;
    }).map(item => ({ ...Object.fromEntries(['id', 'title', 'status', 'version', 'state', 'taskId', 'type'].filter(name => Object.hasOwn(item, name)).map(name => [name, item[name]])), ...(Array.isArray(item.refs) ? { refs: visibleRefs(item.refs) } : {}), ...(Array.isArray(item.taskIds) ? { taskIds: visibleTaskIds(item.taskIds) } : {}) })) : null;
    snapshot.readState = Object.fromEntries(['tasks', 'milestones', 'pending'].map(key => [key, value.readState?.[key] === 'failed' ? 'failed' : 'ready']));
    return snapshot;
  }
  D.pClosures = p => {
    const book = D.pEnsureRecords(p); if (!book) return [];
    return book.closures.filter(belongs).map(closure => {
      const reopen = book.reopens.find(entry => belongs(entry) && entry.closureId === closure.id);
      return { id: closure.id, round: closure.round, outcome: ['completed', 'terminated'].includes(closure.outcome) ? closure.outcome : null, reason: closure.reason || '', actor: closure.actor || '', at: stamp(closure.at), refs: visibleRefs(closure.refs), snapshot: cleanSnapshot(closure.snapshot), ...(closure.legacy ? { legacy: true } : {}), reopen: reopen ? { id: reopen.id, closureId: reopen.closureId, previousRound: reopen.previousRound, round: reopen.round, reason: reopen.reason || '', actor: reopen.actor || '', at: stamp(reopen.at) } : null };
    });
  };
  function field(name, label, value, options = {}) {
    return `<div class="field"><label for="pr-${name}">${h(label)}${options.optional ? ' <span class="small muted">可选</span>' : ''}</label>${options.rows ? `<textarea id="pr-${name}" name="${h(name)}" rows="${options.rows}" ${options.required ? 'required' : ''}>${h(value)}</textarea>` : `<input id="pr-${name}" name="${h(name)}" type="${options.type || 'text'}" value="${h(value)}" ${options.required ? 'required' : ''} ${options.max ? 'maxlength="' + options.max + '"' : ''}>`}${options.hint ? `<p class="form-hint">${h(options.hint)}</p>` : ''}</div>`;
  }
  function hidden(p, mode, expectedVersion, extra) {
    return `<input type="hidden" name="id" value="${h(p.id)}"><input type="hidden" name="operationId" value="${h(uid('project-op'))}"><input type="hidden" name="mode" value="${h(mode)}"><input type="hidden" name="expectedRound" value="${D.pRound(p)}">${expectedVersion != null ? `<input type="hidden" name="expectedVersion" value="${expectedVersion}">` : ''}${extra || ''}`;
  }
  function context(data, kind, section) {
    const p = requireProject(str(data, 'id'), kind, section); if (!p) return null;
    const book = D.pEnsureRecords(p), op = str(data, 'operationId');
    if (!op) { D.error('旧表单缺少固定操作身份，请重新打开此入口。'); return null; }
    if (book.operations[op]) { D.error('这项操作已经保存，未重复记录。'); return null; }
    if (Number(data.get('expectedRound')) !== book.round) { D.error('项目推进轮次已变化，请重新核对。'); return null; }
    return { p, book, op };
  }
  function finish(ctx, kind, text, detail, snapshot, message, options = {}) {
    const id = uid('project-event'); ctx.book.operations[ctx.op] = { id, kind, at: now() };
    D.pEvent(ctx.p, { ...options, id, kind, text, detail: { ...detail, id: ctx.p.id }, snapshot: clone(snapshot || null) });
    if (options.closeModal !== false) D.closeModal(); D.pCommit(message);
  }
  function referenceKey(ref) { return [ref?.kind, ref?.id, ref?.version, ref?.deliveryId || ''].join(':'); }
  function referenceOptions(p) {
    const parent = D.cCase(p.caseId), options = parent && D.cReferenceOptions ? D.cReferenceOptions(parent) : [];
    const result = options.filter(option => { try { return visibleReference(JSON.parse(option.value)); } catch (_) { return false; } });
    if (D.pSectionState(p, 'deliveries') === 'ready') D.pWork(p).deliveries.forEach(({ task, delivery }) => {
      const ref = { kind: 'delivery', id: task.id, deliveryId: delivery.id, version: delivery.version };
      if (!result.some(option => { try { return referenceKey(JSON.parse(option.value)) === referenceKey(ref); } catch (_) { return false; } })) result.push({ value: JSON.stringify(ref), label: `${delivery.title} · 交付 v${delivery.version} · ${task.title}` });
    });
    return result;
  }
  function referenceFields(p, selected) {
    const options = referenceOptions(p), keys = new Set(options.map(option => referenceKey(JSON.parse(option.value))));
    visibleRefs(selected).filter(ref => !keys.has(referenceKey(ref))).forEach(ref => options.push({ value: JSON.stringify(ref), label: `原准确引用 · ${ref.kind} ${ref.id} · v${ref.version}（当前可读性待核对）` }));
    const chosen = new Set(visibleRefs(selected).map(referenceKey));
    return `<fieldset><legend class="small">准确版本依据 <span class="muted">可选</span></legend>${options.length ? options.map(option => `<label class="checkbox-row"><input type="checkbox" name="refs" value="${h(option.value)}" ${chosen.has(referenceKey(JSON.parse(option.value))) ? 'checked' : ''}><span>${h(option.label)}</span></label>`).join('') : '<p class="form-hint">当前没有可选的准确资料；可以先记录明确的文本依据。</p>'}</fieldset>`;
  }
  function readReferences(p, data, original) {
    const allowed = new Set(referenceOptions(p).map(option => referenceKey(JSON.parse(option.value))));
    visibleRefs(original).forEach(ref => allowed.add(referenceKey(ref)));
    const refs = [];
    for (const value of data.getAll('refs')) {
      let ref; try { ref = JSON.parse(value); } catch (_) { throw new Error('引用格式已变化，请重新选择准确版本。'); }
      if (!visibleReference(ref) || !allowed.has(referenceKey(ref))) throw new Error('引用不在当前项目可用范围内，未改用其他版本。');
      if (!refs.some(item => referenceKey(item) === referenceKey(ref))) refs.push(clone(ref));
    }
    return refs;
  }
  function referenceButtons(refs) { return visibleRefs(refs).map(ref => { const resolved = D.cResolveReference?.(ref); return `<button class="btn btn-secondary btn-small" data-action="case-reference-open" data-ref="${h(JSON.stringify(ref))}">${D.icon('link', 13)}${h(resolved?.title || ref.label || ref.id)} · v${h(ref.version)}</button>`; }).join('') || '<p class="small muted">未附准确版本引用。</p>'; }
  function fail(error) { D.error(error?.message || '输入尚未保存，请重新核对。'); }
  function basic(p) { return Object.fromEntries(['title', 'description', 'expected', 'owner', 'due'].map(key => [key, p[key] ?? ''])); }
  function parentReady(id) { const state = D.cReadState(id); return state.status === 'ready' && D.cWritable(state.item, 'new-work') ? state.item : null; }
  function ownerDefault(c) { return c?.owner && !['待定', '待指定', '负责人待定'].includes(c.owner) ? c.owner : actor(); }
  function projectFields(p, parent) {
    return field('title', '项目名称', p?.title || '', { required: true, max: 100 }) + '<div class="form-hint" id="pr-duplicate-title" role="status"></div>' + `<details ${p ? 'open' : ''}><summary>补充范围、交付与责任（可选）</summary><div style="margin-top:14px">${field('description', '项目范围', p?.description || '', { rows: 3, optional: true })}${field('expected', '预期交付', p?.expected || '', { rows: 3, optional: true })}<div class="form-grid">${field('owner', '项目负责人', p ? p.owner : ownerDefault(parent), { optional: true, hint: '操作者与负责人分别记录；留空表示待指定。' })}${field('due', '期望交付日期', p?.due || '', { type: 'date', optional: true })}</div></div></details>`;
  }
  D.actions['new-project'] = element => {
    const caseId = element.dataset.case || '', parent = caseId && parentReady(caseId);
    if (caseId && !parent) return D.error('所属 Case 已结束或暂不可读。请先返回原 Case 核对，不会改绑其他事项。');
    const choices = D.state.cases.filter(c => belongs(c) && parentReady(c.id));
    if (!choices.length) return D.openModal({ title: '先选择可推进的 Case', description: '项目是 Case 内按需使用的交付组织层。', body: '<p class="callout callout-amber">当前没有可创建新项目的 Case。可以回到原 Case 核对状态，或先建立业务事项。</p><button type="button" class="btn btn-secondary" data-go="cases">查看 Case</button>' });
    D.openModal({ title: '新建项目', description: '为需要共同协调的一组工作明确交付边界。仅项目名称必填。', form: 'create-project', wide: true, submitLabel: '创建项目', body: `<input type="hidden" name="operationId" value="${h(uid('project-create'))}"><input type="hidden" name="caseRound" value="${parent ? D.cCurrentRound(parent) : ''}">${parent ? `<input type="hidden" name="caseId" value="${h(parent.id)}"><p class="form-hint">所属 Case：${h(parent.title)}</p>` : `<div class="field"><label for="pr-caseId">所属 Case</label><select id="pr-caseId" name="caseId" required data-project-parent><option value="">请选择已有 Case</option>${choices.map(c => `<option value="${h(c.id)}">${h(c.title)}</option>`).join('')}</select></div>`}${projectFields(null, parent)}` });
  };
  D.forms['create-project'] = data => {
    const parent = parentReady(str(data, 'caseId')); if (!parent) return D.error('所属 Case 状态或可读性已变化。新项目未创建，原草稿保留。');
    const op = str(data, 'operationId'); D.state.pCreateOperations ||= {};
    if (!op) return D.error('创建表单身份缺失，请重新打开项目入口。');
    if (D.state.pCreateOperations[op]) return D.error('这个项目已经创建，未重复提交。');
    if (Number(data.get('caseRound')) !== D.cCurrentRound(parent)) return D.error('所属 Case 已进入另一轮，请重新打开草稿核对后创建。');
    const title = str(data, 'title'), due = validDate(str(data, 'due'));
    if (!title || title.length > 100) return D.error('请填写 1–100 字的项目名称。');
    if (due === null) return D.error('日期请填写完整年份、月份和日期。');
    const next = Math.max(Number(D.state.nextProjectNumber) || 0, ...D.state.projects.filter(belongs).map(p => Number(String(p.code || '').match(/\d+$/)?.[0]) + 1 || 1), 1);
    const p = { id: uid('project'), code: 'PRJ-' + String(next).padStart(3, '0'), caseId: parent.id, workspaceId: D.state.workspace.id, title, description: str(data, 'description'), expected: str(data, 'expected'), owner: str(data, 'owner') || '待指定', due, status: 'active', milestones: [], history: [], events: [], createdAt: now(), createdBy: actor(), pEventsReady: true };
    D.state.nextProjectNumber = next + 1; D.state.projects.push(p);
    const book = D.pEnsureRecords(p), edit = { id: uid('project-created'), version: 1, before: null, after: basic(p), at: now(), actor: actor(), reason: '创建项目', changeType: 'created' }; book.edits.push(edit);
    D.state.pCreateOperations[op] = p.id; book.operations[op] = { kind: 'created', recordId: edit.id };
    D.pEvent(p, { kind: 'project-created', text: '创建项目，按需组织共同交付', detail: { kind: 'p-edit', id: p.id, recordId: edit.id, version: 1, snapshot: clone(edit) }, snapshot: clone(edit) });
    D.closeModal(); D.pCommit('项目已创建，未自动创建或外发任务。'); D.go('project/' + p.id);
  };
  D.actions['edit-project'] = element => { const p = requireProject(element.dataset.id, 'core'); if (p) D.openModal({ title: '编辑项目', description: '范围和日期变化只记录到项目；原任务说明书、日期与外发快照保持原状。', form: 'edit-project', wide: true, submitLabel: '保存项目修改', body: hidden(p, 'edit', D.pEnsureRecords(p).coreVersion) + projectFields(p) }); };
  D.forms['edit-project'] = data => {
    const ctx = context(data, 'core'); if (!ctx) return;
    if (Number(data.get('expectedVersion')) !== ctx.book.coreVersion) return D.error('项目资料已有新版本，请重新核对。');
    const title = str(data, 'title'), due = validDate(str(data, 'due'));
    if (!title || title.length > 100 || due === null) return D.error('请填写有效名称；日期需要完整年份。');
    const before = basic(ctx.p), after = { title, description: str(data, 'description'), expected: str(data, 'expected'), owner: str(data, 'owner') || '待指定', due };
    if (same(before, after)) return D.error('内容尚未变化。');
    Object.assign(ctx.p, after); ctx.book.coreVersion += 1;
    const edit = { id: uid('project-edit'), version: ctx.book.coreVersion, before, after: clone(after), at: now(), actor: actor(), reason: '', changeType: 'edited' }; ctx.book.edits.push(edit);
    finish(ctx, 'project-edited', '更新项目范围、交付或管理属性；任务未追改', { kind: 'p-edit', recordId: edit.id, version: edit.version, snapshot: clone(edit) }, edit, '项目修改已保存；请按需核对在途工作，原任务未自动修改。');
  };
  D.actions['p-correct-name'] = element => { const p = requireProject(element.dataset.id, 'correction'); if (p) D.openModal({ title: '更正项目名称登记', description: '仅更正名称错误。范围、交付、日期和主 Case 均保持原状。', form: 'p-correct-name', submitLabel: '保存留痕更正', body: hidden(p, 'correct-name', D.pEnsureRecords(p).coreVersion) + field('title', '更正后的名称', p.title, { required: true, max: 100 }) + field('reason', '更正原因', '', { rows: 3, required: true }) }); };
  D.forms['p-correct-name'] = data => {
    const ctx = context(data, 'correction'); if (!ctx) return;
    if (Number(data.get('expectedVersion')) !== ctx.book.coreVersion) return D.error('项目资料已变化，请重新核对。');
    if (!str(data, 'title') || str(data, 'title').length > 100 || !str(data, 'reason')) return D.error('请填写名称和明确更正原因。');
    if (ctx.p.title === str(data, 'title')) return D.error('名称尚未变化。');
    const before = { title: ctx.p.title }; ctx.p.title = str(data, 'title'); ctx.book.coreVersion += 1;
    const edit = { id: uid('project-name-correction'), version: ctx.book.coreVersion, before, after: { title: ctx.p.title }, reason: str(data, 'reason'), actor: actor(), at: now(), changeType: 'name-corrected' }; ctx.book.edits.push(edit);
    finish(ctx, 'project-name-corrected', '更正项目名称登记，原文及原因保留', { kind: 'p-edit', recordId: edit.id, version: edit.version, snapshot: clone(edit) }, edit, '名称更正已保存，未更改项目范围或所属 Case。');
  };
  function taskFields(p, selected) {
    if (D.pSectionState(p, 'tasks') !== 'ready') return '<p class="callout callout-amber">任务区暂不可读，不能新增或改变关联；已有任务引用保留。</p>';
    const tasks = D.pWork(p).tasks, choices = tasks.map(task => ({ id: task.id, label: task.code + ' · ' + task.title }));
    visibleTaskIds(selected).filter(id => !choices.some(item => item.id === id)).forEach(id => choices.push({ id, label: '原关联任务 ' + id + '（当前项目列表未包含，保留原身份）' }));
    return `<fieldset><legend class="small">关联本项目任务 <span class="muted">可选，仅作参考</span></legend>${choices.map(task => `<label class="checkbox-row"><input type="checkbox" name="taskIds" value="${h(task.id)}" ${(selected || []).includes(task.id) ? 'checked' : ''}><span>${h(task.label)}</span></label>`).join('') || '<p class="form-hint">项目尚无任务，可以先记录关键节点。</p>'}</fieldset>`;
  }
  function readTaskIds(p, data, original) {
    const selected = [...new Set(data.getAll('taskIds').map(String))];
    if (D.pSectionState(p, 'tasks') !== 'ready') { if (selected.length) throw new Error('任务分区暂不可读，不能改动关联。'); return visibleTaskIds(original); }
    const allowed = new Set([...D.pWork(p).tasks.map(task => task.id), ...visibleTaskIds(original)]);
    if (selected.some(id => !allowed.has(id) || !visibleTaskIds([id]).length)) throw new Error('所选任务不在本项目可关联范围内，请重新核对。');
    return selected;
  }
  function nextMilestone(before, changes, changeType, reason) {
    const version = { ...clone(before || {}), ...changes, version: (before?.version || 0) + 1, actor: actor(), at: now(), changeType, reason: reason || '' };
    delete version.legacy; delete version.legacyTime; return version;
  }
  function milestoneModal(p, mode, record) {
    const previous = record && latest(record), correcting = mode === 'correct';
    const initial = previous ? milestoneDto(record) : { title: '', due: '', legacyDate: '', note: '', taskIds: [], refs: [] };
    D.openModal({ title: mode === 'create' ? '添加关键节点' : correcting ? '更正既有节点' : '编辑关键节点', description: correcting ? '只更正名称、日期和说明，不增加任务关联或改变完成事实。' : '节点由你判断和维护，任务完成比例不会自动达成节点。', form: 'p-milestone', wide: true, submitLabel: mode === 'create' ? '保存节点' : correcting ? '保存节点更正' : '保存节点新版本', body: hidden(p, mode, previous?.version || 0, record ? `<input type="hidden" name="recordId" value="${h(record.id)}">` : '') + field('title', '节点名称', initial.title, { required: true }) + field('due', '节点日期', initial.due, { type: 'date', optional: true }) + (initial.legacyDate ? `<p class="form-hint">原日期显示：${h(initial.legacyDate)}。没有年份，未推断为今年。</p><div class="field"><label for="pr-clearLegacyDate">旧日期原文的展示</label><select id="pr-clearLegacyDate" name="clearLegacyDate"><option value="no">保留旧日期原文</option><option value="yes">本版本移除旧日期展示，历史仍保留</option></select></div>` : '') + field('note', '节点说明', initial.note, { rows: 3, optional: true }) + (correcting || previous?.state === 'done' ? field('reason', '更正原因', '', { rows: 2, required: true }) : field('reason', '修改说明', '', { rows: 2, optional: true })) + (correcting ? '<p class="form-hint">原任务关联和准确版本依据保持不变。新增计划请先恢复项目与 Case。</p>' : taskFields(p, initial.taskIds) + referenceFields(p, initial.refs)) });
  }
  D.actions['add-milestone'] = element => { const p = requireProject(element.dataset.id, 'new-plan', 'milestones'); if (p) milestoneModal(p, 'create'); };
  D.actions['p-edit-milestone'] = element => { const p = project(element.dataset.id), record = p && milestoneRecord(p, element.dataset.record); if (!record || !latest(record)) return D.error('原节点不存在、身份重复或当前版本不可读。'); const mode = latest(record).state === 'pending' ? 'edit' : 'correct'; if (requireProject(p.id, mode === 'correct' ? 'correction' : 'new-plan', 'milestones')) milestoneModal(p, mode, record); };
  D.actions['p-correct-milestone'] = element => { const p = requireProject(element.dataset.id, 'correction', 'milestones'), record = p && milestoneRecord(p, element.dataset.record); if (record && latest(record)) milestoneModal(p, 'correct', record); else if (p) D.error('原节点身份或版本不可读。'); };
  D.forms['p-milestone'] = data => {
    const mode = str(data, 'mode'); if (!['create', 'edit', 'correct'].includes(mode)) return D.error('节点表单类型已变化，请重新打开。');
    const ctx = context(data, mode === 'correct' ? 'correction' : 'new-plan', 'milestones'); if (!ctx) return;
    const record = mode === 'create' ? null : milestoneRecord(ctx.p, str(data, 'recordId')), before = record && latest(record);
    if (mode !== 'create' && (!before || before.version !== Number(data.get('expectedVersion')))) return D.error('原节点已有新版本或身份不明确，请重新核对。');
    if (mode === 'edit' && before.state !== 'pending') return D.error('节点已完成或取消，请使用留痕更正入口。');
    if (mode === 'correct' && !str(data, 'reason')) return D.error('请填写既有节点的更正原因。');
    const due = validDate(str(data, 'due')); if (!str(data, 'title') || due === null) return D.error('请填写节点名称；日期需含完整年份。');
    try {
      const previous = record && milestoneDto(record), changes = { title: str(data, 'title'), due, legacyDate: due || data.get('clearLegacyDate') === 'yes' ? '' : previous?.legacyDate || '', note: str(data, 'note'), state: before?.state || 'pending', taskIds: mode === 'correct' ? visibleTaskIds(before.taskIds) : readTaskIds(ctx.p, data, previous?.taskIds || []), refs: mode === 'correct' ? visibleRefs(before.refs) : readReferences(ctx.p, data, previous?.refs || []) };
      if (before && same(Object.fromEntries(Object.keys(changes).map(key => [key, previous[key]])), changes)) return D.error('节点内容尚未变化。');
      const next = nextMilestone(before, changes, mode === 'correct' ? 'corrected' : mode === 'create' ? 'created' : 'edited', str(data, 'reason'));
      const target = record || { id: uid('milestone'), versions: [] }; target.versions.push(next); if (!record) ctx.book.milestones.push(target);
      finish(ctx, 'milestone-' + next.changeType, `${mode === 'create' ? '添加' : mode === 'correct' ? '更正' : '修订'}节点「${next.title}」v${next.version}`, { kind: 'p-milestone', recordId: target.id, version: next.version }, { before: clone(before), after: clone(next) }, '节点版本已保存；没有自动改变任务完成或业务结果。');
    } catch (error) { fail(error); }
  };
  D.actions['toggle-milestone'] = element => {
    const p = requireProject(element.dataset.id, 'fact', 'milestones'); if (!p) return;
    if (!element.dataset.record) return D.error('旧节点入口没有稳定身份，请重新打开项目；未按数组位置修改其他节点。');
    const record = milestoneRecord(p, element.dataset.record), before = latest(record); if (!before) return D.error('原节点身份或准确版本不可读。');
    if (before.state === 'cancelled') return D.error('已取消节点请通过“恢复节点”明确重新计划。');
    const book = D.pEnsureRecords(p), op = element.dataset.operationId || uid('milestone-fact'); element.dataset.operationId = op;
    if (book.operations[op]) return D.error('本次节点事实已经记录，未重复切换。');
    if (element.dataset.version && Number(element.dataset.version) !== before.version) return D.error('节点已有新版本，请重新核对。');
    const next = nextMilestone(before, { state: before.state === 'done' ? 'pending' : 'done', taskIds: visibleTaskIds(before.taskIds), refs: visibleRefs(before.refs) }, 'fact', before.state === 'done' ? '用户恢复为未完成' : '用户确认节点完成'); record.versions.push(next);
    finish({ p, book, op }, 'milestone-fact', `${next.state === 'done' ? '确认完成' : '恢复未完成'}节点「${next.title}」`, { kind: 'p-milestone', recordId: record.id, version: next.version }, { before: clone(before), after: clone(next) }, '节点事实已记录；任务状态保持不变。', { closeModal: false });
  };
  D.actions['p-cancel-milestone'] = element => {
    const p = project(element.dataset.id), record = p && milestoneRecord(p, element.dataset.record), before = latest(record); if (!before) return D.error('原节点身份或版本不可读。');
    const restore = before.state === 'cancelled'; if (!requireProject(p.id, restore ? 'new-plan' : 'fact', 'milestones')) return;
    D.openModal({ title: restore ? '恢复节点计划' : '取消这个节点', description: restore ? '恢复为待完成，原取消及完成事实仍保留。' : '保留节点原文和历史依据，不删除相关任务。', form: 'p-cancel-milestone', submitLabel: restore ? '确认恢复为待完成' : '确认取消节点', body: hidden(p, restore ? 'restore' : 'cancel', before.version, `<input type="hidden" name="recordId" value="${h(record.id)}">`) + field('reason', restore ? '恢复原因' : '取消原因', '', { rows: 4, required: true }) });
  };
  D.forms['p-cancel-milestone'] = data => {
    const restore = str(data, 'mode') === 'restore'; if (!['restore', 'cancel'].includes(str(data, 'mode'))) return D.error('节点操作已变化，请重新打开。');
    const ctx = context(data, restore ? 'new-plan' : 'fact', 'milestones'); if (!ctx) return; const record = milestoneRecord(ctx.p, str(data, 'recordId')), before = latest(record);
    if (!before || before.version !== Number(data.get('expectedVersion')) || restore !== (before.state === 'cancelled')) return D.error('节点状态或版本已变化，请重新核对。');
    if (!str(data, 'reason')) return D.error('请填写明确原因。');
    const next = nextMilestone(before, { state: restore ? 'pending' : 'cancelled', taskIds: visibleTaskIds(before.taskIds), refs: visibleRefs(before.refs) }, restore ? 'restored' : 'cancelled', str(data, 'reason')); record.versions.push(next);
    finish(ctx, 'milestone-' + next.changeType, `${restore ? '恢复' : '取消'}节点「${next.title}」`, { kind: 'p-milestone', recordId: record.id, version: next.version }, { before: clone(before), after: clone(next) }, '节点状态与原因已记录，原版本和任务均保留。');
  };
  const agreementTemplate = '共同范围：以已确认的项目预期交付为准，有变化先核对再交接。\n资料口径：引用准确版本，区分已知事实、假设与未知。\n交付方式：保留来源、适用限制和未完成事项。\n任务安排：每项工作以各自说明书和验收标准为准。';
  function agreementModal(p, useTemplate) {
    const book = D.pEnsureRecords(p), saved = D.pAgreement(p);
    if (book.agreements.length && !saved) return D.error('当前约定版本暂不可读，不能把未知当作未设置。');
    D.openModal({ title: useTemplate ? '从模板准备约定草稿' : '编辑项目共用约定', description: useTemplate ? '以下仅为未提交建议。保存前不会成为项目约定或进入任务。' : '修订为项目本地准确版本，不自动发送、发布或改变旧任务引用。', form: 'p-agreement', wide: true, submitLabel: '保存约定新版本', body: hidden(p, useTemplate ? 'template' : 'edit', saved?.version || 0) + field('text', '共用约定', useTemplate ? agreementTemplate : saved?.text || '', { rows: 7, optional: true, hint: saved ? '保存空文本表示明确清空当前约定；旧版本和已引用任务保留。' : '当前尚未设置。空白不是已采用模板。' }) + field('reason', '本次修改说明', '', { rows: 2, optional: true }) + referenceFields(p, saved?.refs || []) + (!useTemplate ? `<button type="button" class="btn btn-secondary btn-small" data-action="p-agreement-template" data-id="${h(p.id)}">从建议模板准备草稿</button>` : '<p class="form-hint">模板尚未保存，关闭此弹窗不会改动正式约定。</p>') });
  }
  D.actions['project-agreements'] = element => { const p = requireProject(element.dataset.id, 'agreement', 'agreements'); if (p) agreementModal(p, false); };
  D.actions['p-agreement-template'] = element => { const p = requireProject(element.dataset.id, 'agreement', 'agreements'); if (p) agreementModal(p, true); };
  D.forms['p-agreement'] = data => {
    const ctx = context(data, 'agreement', 'agreements'); if (!ctx) return; const before = D.pAgreement(ctx.p);
    if (ctx.book.agreements.length && !before || Number(data.get('expectedVersion')) !== (before?.version || 0)) return D.error('约定版本已有变化或不可读，请重新打开核对。');
    try {
      const refs = readReferences(ctx.p, data, before?.refs || []), body = String(data.get('text') || '').trim();
      if (before && before.text === body && same(before.refs, refs)) return D.error('约定正文与引用尚未变化。');
      const next = { id: uid('agreement'), version: (before?.version || 0) + 1, text: body, refs, actor: actor(), at: now(), reason: str(data, 'reason') }; ctx.book.agreements.push(next);
      finish(ctx, 'agreement-saved', body ? `保存项目约定 v${next.version}` : `明确清空项目约定，保留 v${next.version} 记录`, { kind: 'p-agreement', recordId: next.id, version: next.version }, { before: clone(before), after: clone(next) }, body ? '约定已保存为本地准确版本；旧任务与外发引用未自动改变。' : '当前约定已明确清空，历史版本与旧任务引用保留。');
    } catch (error) { fail(error); }
  };
  function workSnapshot(p) {
    const taskReadable = D.pSectionState(p, 'tasks') === 'ready', nodesReadable = D.pSectionState(p, 'milestones') === 'ready', work = D.pWork(p);
    return { unfinishedTasks: taskReadable ? work.tasks.filter(task => !['done','terminated'].includes(task.status)).map(task => ({ id: task.id, title: task.title, status: task.status })) : null,
      milestones: nodesReadable ? D.pMilestones(p).filter(node => node.state === 'pending').map(node => ({ id: node.id, title: node.title, version: node.version, state: node.state })) : null,
      pending: taskReadable ? work.all.map(item => ({ id: item.id, taskId: item.taskId, title: item.title, type: item.type })) : null,
      readState: { tasks: taskReadable ? 'ready' : 'failed', milestones: nodesReadable ? 'ready' : 'failed', pending: taskReadable ? 'ready' : 'failed' } };
  }
  function workSummary(snapshot) { return `未完成任务 ${snapshot.unfinishedTasks == null ? '暂不可得' : snapshot.unfinishedTasks.length + ' 项'}；未完成节点 ${snapshot.milestones == null ? '暂不可得' : snapshot.milestones.length + ' 个'}；待处理 ${snapshot.pending == null ? '暂不可得' : snapshot.pending.length + ' 条'}。`; }
  D.actions['complete-project'] = element => {
    const p = requireProject(element.dataset.id, 'close'); if (!p) return; const snapshot = workSnapshot(p);
    D.openModal({ title: '结束项目', description: `记录第 ${D.pRound(p)} 轮的完成或终止依据。`, form: 'complete-project', wide: true, submitLabel: '确认结束项目', body: hidden(p, 'close') + '<div class="field"><label for="pr-outcome">结束结果</label><select id="pr-outcome" name="outcome" required><option value="completed">完成 · 共同交付已达到结束条件</option><option value="terminated">终止 · 明确不再继续推进</option></select></div>' + field('reason', '结束结论与依据', '', { rows: 4, required: true }) + referenceFields(p, []) + `<div class="callout callout-amber"><p>${h(workSummary(snapshot))}</p><p>可以在说明理由后结束；不会取消外部执行、验收任务、关闭 Case 或改变目标实绩。</p></div>` });
  };
  D.forms['complete-project'] = data => {
    const ctx = context(data, 'close'); if (!ctx) return;
    if (!['completed', 'terminated'].includes(str(data, 'outcome')) || !str(data, 'reason')) return D.error('请选择完成或终止，并填写明确依据。');
    try {
      const closure = { id: uid('project-closure'), round: ctx.book.round, outcome: str(data, 'outcome'), reason: str(data, 'reason'), refs: readReferences(ctx.p, data, []), actor: actor(), at: now(), snapshot: workSnapshot(ctx.p) };
      ctx.book.closures.push(closure); const beforeStatus = ctx.p.status; ctx.p.status = 'closed';
      finish(ctx, 'project-closed', `第 ${closure.round} 轮${closure.outcome === 'completed' ? '完成' : '终止'}项目：${closure.reason}`, { kind: 'p-closure', recordId: closure.id }, { beforeStatus, afterStatus: 'closed', closure: clone(closure) }, '项目已结束，遗留任务与 Case 继续保留各自状态。');
    } catch (error) { fail(error); }
  };
  D.actions['reopen-project'] = element => {
    const p = requireProject(element.dataset.id, 'reopen'); if (!p) return; const closure = D.pEnsureRecords(p).closures.filter(belongs).slice(-1)[0];
    D.openModal({ title: '恢复项目推进', description: `保留各次结束记录，进入第 ${D.pRound(p) + 1} 轮。所属 Case 不会自动重开。`, form: 'reopen-project', submitLabel: '确认恢复项目', body: hidden(p, 'reopen', null, `<input type="hidden" name="closureId" value="${h(closure?.id || '')}">`) + field('reason', '恢复原因', '', { rows: 4, required: true }) + '<p class="form-hint">任务、目标、约定和知识引用均不自动重开或升级。</p>' });
  };
  D.forms['reopen-project'] = data => {
    const ctx = context(data, 'reopen'); if (!ctx) return; const closure = ctx.book.closures.filter(belongs).slice(-1)[0];
    if (!str(data, 'reason')) return D.error('请填写项目恢复原因。');
    if ((closure?.id || '') !== str(data, 'closureId')) return D.error('原结束记录已有变化，请重新核对。');
    const reopen = { id: uid('project-reopen'), closureId: closure?.id || null, previousRound: ctx.book.round, round: ctx.book.round + 1, reason: str(data, 'reason'), actor: actor(), at: now() };
    ctx.book.reopens.push(reopen); ctx.book.round = reopen.round; ctx.p.round = reopen.round; ctx.p.status = 'active';
    finish(ctx, 'project-reopened', `恢复第 ${reopen.round} 轮项目推进：${reopen.reason}`, { kind: 'p-reopen', recordId: reopen.id }, { reopen: clone(reopen), previousClosure: clone(closure || null) }, '项目已恢复；原任务、目标、约定和知识引用未自动改变。');
  };
  function unavailable(p, title, message) { D.showDetail(title, `<div class="callout callout-amber">${h(message)}</div><p class="form-hint">保留原定位，没有改用最新版或新建替代记录。</p>${p ? `<button class="btn btn-secondary" data-go="project/${h(p.id)}">返回原项目</button>` : '<button class="btn btn-secondary" data-go="cases">返回目录</button>'}`); }
  const itemFacts = (value, pairs) => `<dl class="data-kv">${pairs.map(([label, key]) => `<dt>${h(label)}</dt><dd>${h(key === 'at' ? D.pTime(value.at) : value[key] || '原记录未提供')}</dd>`).join('')}</dl>`;
  D.pOpenRecord = (input, options) => {
    const p = project(input); if (!p) return unavailable(null, '项目记录暂不可读', '原项目不存在、属于其他空间或暂不可读。');
    const book = D.pEnsureRecords(p), kind = options?.kind;
    if (['agreement', 'milestone'].includes(kind) && D.pSectionState(p, kind === 'agreement' ? 'agreements' : 'milestones') !== 'ready') return unavailable(p, '原记录分区暂不可读', '请先重试对应分区，不把缓存内容冒充当前可读取记录。');
    if (kind === 'agreement') {
      const value = D.pAgreement(p, options.version); if (!value) return unavailable(p, '约定准确版本缺失', '所选版本不存在或不可读，没有改用当前约定。');
      return D.showDetail(`项目约定 · 准确 v${value.version}`, `<span class="badge badge-purple">v${value.version}${value.legacy ? ' · 旧版原记录' : ''}</span><h3 class="section-title" style="margin-top:20px">${value.text.trim() ? '约定正文' : '此版本明确已清空'}</h3><div class="doc-copy">${h(value.text || '此版本为空；未回退到模板或旧正文。')}</div>${itemFacts(value, [['记录人', 'actor'], ['记录时间', 'at'], ['修改说明', 'reason']])}<h3 class="section-title" style="margin-top:20px">准确版本依据</h3><div class="row" style="flex-wrap:wrap">${referenceButtons(value.refs)}</div><p class="form-hint">本地保存不代表协作者已接受或云端已发布。</p>`);
    }
    if (kind === 'milestone') {
      const record = milestoneRecord(p, options.recordId), selected = options.version == null ? latest(record) : milestoneVersion(record, options.version);
      if (!selected) return unavailable(p, '节点准确版本缺失', '原节点身份不明确或所选准确版本缺失，没有打开最新版代替。');
      const value = { ...clone(selected), taskIds: visibleTaskIds(selected.taskIds), refs: visibleRefs(selected.refs) };
      const labels = { pending: '待完成', done: '已完成', cancelled: '已取消' };
      return D.showDetail(`关键节点 · 准确 v${value.version}`, `<div class="row gap"><span class="badge badge-purple">v${value.version}</span><span class="badge badge-gray">当时状态：${labels[value.state] || '未知'}</span></div><h3 class="section-title" style="margin-top:20px">${h(value.title)}</h3><div class="doc-copy">${h(value.note || '当时未填写说明。')}</div><dl class="data-kv"><dt>节点日期</dt><dd>${h(value.due || '未保存完整日期')}${value.legacyDate ? ' · 原显示：' + h(value.legacyDate) : ''}</dd><dt>记录人</dt><dd>${h(value.actor || '原记录人未知')}</dd><dt>记录时间</dt><dd>${h(D.pTime(value.at))}</dd><dt>变更原因</dt><dd>${h(value.reason || '当时未填写')}</dd></dl><h3 class="section-title" style="margin-top:20px">当时的任务关联</h3>${value.taskIds.length ? value.taskIds.map(id => `<p class="small">${h(D.findTask(id)?.title || '原任务身份 ' + id)}</p>`).join('') : '<p class="small muted">未关联任务。</p>'}<h3 class="section-title" style="margin-top:20px">准确版本依据</h3><div class="row" style="flex-wrap:wrap">${referenceButtons(value.refs)}</div><div class="divider"></div><button class="btn btn-secondary btn-small" data-action="p-milestone-history" data-id="${h(p.id)}" data-record="${h(record.id)}">查看节点全部版本</button>`);
    }
    if (kind === 'closure' || kind === 'reopen') {
      const value = (kind === 'closure' ? D.pClosures(p) : book.reopens.filter(belongs)).find(item => item.id === options.recordId);
      if (!value) return unavailable(p, '轮次准确记录缺失', '原结束或恢复记录不存在，没有打开其他轮次代替。');
      return D.showDetail(kind === 'closure' ? `第 ${value.round} 轮项目结束记录` : `恢复项目第 ${value.round} 轮`, `<span class="badge badge-gray">${kind === 'reopen' ? '恢复推进' : value.outcome === 'completed' ? '完成' : value.outcome === 'terminated' ? '终止' : '旧结束类型未知'}</span><h3 class="section-title" style="margin-top:20px">${kind === 'closure' ? '结束结论与依据' : '恢复原因'}</h3><div class="doc-copy">${h(value.reason || '原记录未保存明确依据。')}</div>${itemFacts(value, [['操作者', 'actor'], ['记录时间', 'at']])}${value.snapshot ? `<h3 class="section-title" style="margin-top:20px">结束时的工作快照</h3><p>${h(workSummary(value.snapshot))}</p><p class="form-hint">这是结束时事实，未当作当前状态。</p>` : ''}<h3 class="section-title" style="margin-top:20px">准确版本依据</h3><div class="row" style="flex-wrap:wrap">${referenceButtons(value.refs || [])}</div><p class="form-hint">轮次记录保留原文，未改变任务、Case、目标或知识状态。</p>`);
    }
    if (kind === 'edit') {
      let value = book.edits.filter(belongs).find(item => options.recordId ? item.id === options.recordId : options.version != null && item.version === Number(options.version));
      if (!value && options.eventId) { const event = D.pHistory(p).find(entry => entry.id === options.eventId); if (event?.detail?.kind === 'p-edit') value = event.detail.snapshot || event.snapshot; }
      if (!value || !belongs(value) || value.before && !belongs(value.before) || value.after && !belongs(value.after)) return unavailable(p, '项目变更记录缺失', '此条变更没有可读取的准确前后值，未使用当前项目资料回填。');
      const names = { title: '名称', description: '范围', expected: '预期交付', owner: '负责人', due: '期望日期' };
      return D.showDetail('项目资料 · 准确变更记录', `<p class="small muted">${h(D.pTime(value.at))} · ${h(value.actor || '原操作者未知')}</p>${Object.keys(names).filter(key => Object.hasOwn(value.before || {}, key) || Object.hasOwn(value.after || {}, key)).map(key => `<section style="margin-top:20px"><h3 class="section-title">${names[key]}</h3><div class="doc-copy">原值：${h(value.before?.[key] || '未填写')}<br>新值：${h(value.after?.[key] || '未填写')}</div></section>`).join('')}<p class="doc-copy" style="margin-top:20px">${h(value.reason || '')}</p>`);
    }
    unavailable(p, '准确记录暂不可读', '这条记录没有可识别的准确版本入口。');
  };
  D.actions['p-agreement-open'] = element => D.pOpenRecord(element.dataset.id, { kind: 'agreement', version: element.dataset.version == null ? undefined : Number(element.dataset.version) });
  D.actions['p-agreement-history'] = element => {
    const p = requireProject(element.dataset.id, 'view', 'agreements'); if (!p) return;
    const entries = D.pEnsureRecords(p).agreements.filter(belongs).slice().reverse();
    D.showDetail('项目约定 · 版本历史', `${entries.length ? entries.map(value => `<button class="list-row" style="width:100%;text-align:left" data-action="p-agreement-open" data-id="${h(p.id)}" data-version="${value.version}"><span><strong>v${value.version} · ${value.text.trim() ? '保存约定' : '明确清空'}</strong><span class="small muted" style="display:block">${h(D.pTime(value.at))} · ${h(value.actor || '原记录人未知')} · ${h(value.reason || '')}</span></span>${D.icon('chevron', 14)}</button>`).join('') : '<div class="empty-state">尚未设置项目约定。模板未被当作已保存版本。</div>'}`);
  };
  D.actions['p-milestone-history'] = element => {
    const p = requireProject(element.dataset.id, 'view', 'milestones'), record = p && milestoneRecord(p, element.dataset.record); if (!record) return D.error('原节点身份不明确或不可读。');
    D.showDetail('节点 · 全部版本', record.versions.filter(belongs).slice().reverse().map(value => `<button class="list-row" style="width:100%;text-align:left" data-action="p-milestone-open" data-id="${h(p.id)}" data-record="${h(record.id)}" data-version="${value.version}"><span><strong>v${value.version} · ${h(value.title)}</strong><span class="small muted" style="display:block">${h(D.pTime(value.at))} · ${h(value.actor || '原记录人未知')} · ${h(value.reason || '旧版未附变更说明')}</span></span>${D.icon('chevron', 14)}</button>`).join(''));
  };
  D.actions['p-milestone-open'] = element => D.pOpenRecord(element.dataset.id, { kind: 'milestone', recordId: element.dataset.record, version: Number(element.dataset.version) });
  D.actions['p-closure-open'] = element => D.pOpenRecord(element.dataset.id, { kind: element.dataset.kind === 'reopen' ? 'reopen' : 'closure', recordId: element.dataset.record });
  D.pOpenEvent = (projectId, eventId) => {
    const p = project(projectId); if (!p) return unavailable(null, '项目历史暂不可读', '原项目不存在、暂不可读或属于其他空间。');
    const event = D.pHistory(p).find(item => item.id === eventId); if (!event) return unavailable(p, '准确历史事件缺失', '没有找到这条历史记录，未跳转到最近记录。');
    if(D.pValidateHistoryEvent&&!D.pValidateHistoryEvent(event,p))return unavailable(p,'准确来源暂不可读','原来源、所属Case或准确版本不在当前可读范围，未跳转或打开其他版本。');
    const open = () => { const detail = event.detail || {}, mapping = { 'p-agreement': 'agreement', 'p-milestone': 'milestone', 'p-closure': 'closure', 'p-reopen': 'reopen', 'p-edit': 'edit' }; if (mapping[detail.kind]) return D.pOpenRecord(p, { kind: mapping[detail.kind], recordId: detail.recordId, version: detail.version, eventId: event.id }); if (detail.kind && D.pOpenWorkDetail) return D.pOpenWorkDetail(detail, event); return D.showDetail('项目历史 · 原记录', `<p class="doc-copy">${h(event.text || '原记录')}</p><p class="small muted">${h(D.pTime(event.at))} · ${h(event.actor || '原操作者未知')}</p>${event.legacyTime ? `<p class="form-hint">原时间显示：${h(event.legacyTime)}，没有补造准确时间。</p>` : ''}`); };
    D.go(event.route || 'project/' + p.id, { view: event.view || {}, after: open });
  };
  D.actions['p-history-event'] = element => D.pOpenEvent(element.dataset.id, element.dataset.event);
  D.actions['p-more-history'] = () => { D.ui.projectHistoryLimit = (Number(D.ui.projectHistoryLimit) || 10) + 10; D.render(); };
  D.pLegacyEvents = p => {
    const book = D.pEnsureRecords(p); if (!book) return [];
    const result = [];
    book.milestones.filter(belongs).forEach(record => record.versions.filter(value => belongs(value) && value.legacy).forEach(value => result.push({ id: `legacy-p-milestone-${p.id}-${record.id}-${value.version}`, projectId: p.id, caseId: p.caseId, route: 'project/' + p.id, kind: 'legacy-milestone', text: '旧节点记录：' + value.title, actor: value.actor || null, at: stamp(value.at), source: 'legacy', detail: { kind: 'p-milestone', id: p.id, recordId: record.id, version: value.version } })));
    book.agreements.filter(value => belongs(value) && value.legacy).forEach(value => result.push({ id: `legacy-p-agreement-${p.id}-${value.id}-${value.version}`, projectId: p.id, caseId: p.caseId, route: 'project/' + p.id, kind: 'legacy-agreement', text: `旧约定 v${value.version}${value.text.trim() ? '' : '（已清空）'}`, actor: value.actor || null, at: stamp(value.at), source: 'legacy', detail: { kind: 'p-agreement', id: p.id, recordId: value.id, version: value.version } }));
    book.closures.filter(value => belongs(value) && value.legacy).forEach(value => result.push({ id: `legacy-p-closure-${p.id}-${value.id}`, projectId: p.id, caseId: p.caseId, route: 'project/' + p.id, kind: 'legacy-closure', text: '旧项目结束记录：' + (value.reason || '原依据未保存'), actor: value.actor || null, at: stamp(value.at), source: 'legacy', detail: { kind: 'p-closure', id: p.id, recordId: value.id } }));
    return result;
  };
  for (const name of ['add-milestone', 'project-agreements']) D.forms[name] = () => D.error('旧表单未携带稳定记录与版本身份，请重新打开当前项目入口。');
  document.addEventListener('input', event => {
    const form = event.target.form;
    if (event.target.id === 'pr-owner' && form) form.dataset.ownerTouched = 'yes';
    if (event.target.id !== 'pr-title') return;
    const title = str({ get: () => event.target.value }, 'title').normalize('NFKC').toLowerCase(), id = form?.querySelector('[name=id]')?.value;
    const duplicate = D.state.projects.some(p => belongs(p) && p.id !== id && String(p.title).normalize('NFKC').trim().toLowerCase() === title);
    const note = document.getElementById('pr-duplicate-title'); if (note) note.textContent = duplicate ? '已有同名项目，请核对是否重复；不同交付仍可同名。' : '';
  });
  document.addEventListener('change', event => {
    if (!event.target.matches('[data-project-parent]')) return;
    const parent = parentReady(event.target.value), form = event.target.form, round = form?.querySelector('[name=caseRound]'), owner = form?.querySelector('[name=owner]');
    if (round) round.value = parent ? D.cCurrentRound(parent) : '';
    if (owner && !form.dataset.ownerTouched) owner.value = ownerDefault(parent);
  });
})(window.Demo);
