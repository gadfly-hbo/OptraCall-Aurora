(function (D) {
  'use strict';
  const h = D.h, clone = value => value == null ? value : structuredClone(value);
  const rangeName = value => ({ full: '全文', excerpt: '节选', summary: '摘要', metadata: '仅元数据' })[value] || '范围待核对';
  const sourceState = value => ({ ready: '可读', partial: '部分内容', missing: '准确版缺失', unreadable: '暂不可读', foreign: '不在可读范围', 'not-received': '尚未接收' })[value] || '状态待核对';
  const button = (label, action, attrs = '') => `<button type="button" class="btn btn-secondary" data-action="${action}" ${attrs}>${h(label)}</button>`;
  let opener = null;
  function sessionOf(element) { return D.aSession(element?.dataset?.session || element?.get?.('sessionId')); }
  function candidateOf(session, id) { for (const message of session?.messages || []) { const candidate = message.candidates?.find(row => row.id === id); if (candidate) return candidate; } return null; }
  function persistAndPaint() { D.aSave(); D.render(); }
  const currentOwner = () => D.aContextFromRoute(D.ui.route);
  D.aPrepareBrief = (session, options = {}) => {
    const task = session.owner.kind === 'task' && D.bTask(session.owner.id), mode = ['full', 'selection', 'check'].includes(options.mode) ? options.mode : 'full';
    if (!task) return { ok: false, error: '请先明确讨论哪一项Task。' };
    if (D.bVersionState(task).status !== 'ready') return { ok: false, error: '准确说明书暂不可读，没有用其他版本替代。' };
    if (['handoff', 'delivery'].includes(session.owner.basis?.kind)) return { ok: false, error: '当前讨论依据是原交接或交付。若要修订本地说明书，请从当前Task编辑稿明确准备建议，未把本地新稿冒充原委托要求。' };
    const excludedBody = session.excludedSourceKeys.some(key => { try { const ref = JSON.parse(key); return ref.kind === 'brief' && (ref.taskId || ref.id) === task.id; } catch (_) { return false; } });
    if (excludedBody) return { ok: false, error: '本次会话已排除说明书正文，未越过排除范围读取当前稿。请先在资料范围中明确调整后再生成全文或选段建议。' };
    if (mode !== 'check' && !D.bCanEdit(task)) return { ok: false, error: '该Task或父级当前不能准备新要求；原资料仍可阅读。' };
    D.bCaptureEditor?.();
    const draft = D.bDraft(task, D.bCanEdit(task)) || { taskId: task.id, baseVersion: task.briefVersion, revision: 0, ...D.bPayload(D.bVersion(task)) };
    if (Number(draft.baseVersion) !== Number(task.briefVersion)) return { ok: false, error: '编辑稿与保存版已有变化，原稿保留；请先处理准确基准。' };
    let selection = options.selection;
    const editor = document.querySelector('form[data-form="b-save"] [name="body"]');
    if (!selection && editor?.form.elements.namedItem('taskId')?.value === task.id) selection = { start: editor.selectionStart, end: editor.selectionEnd, text: editor.value.slice(editor.selectionStart, editor.selectionEnd) };
    if (mode === 'selection' && (!selection || selection.start === selection.end || draft.body.slice(selection.start, selection.end) !== selection.text)) return { ok: false, error: '请在当前Task编辑稿中明确选择原文，再准备选段建议。' };
    const draftRef = { kind: 'brief', id: task.id, taskId: task.id, version: draft.baseVersion, basisKind: 'draft', draftRevision: draft.revision, workspaceId: D.state.workspace.id };
    const actualDraft = D.aResolveSource(D.bDraft(task, false) ? draftRef : { kind: 'brief', id: task.id, taskId: task.id, version: draft.baseVersion, workspaceId: D.state.workspace.id }, session);
    if (actualDraft.state !== 'ready') return { ok: false, error: actualDraft.reason || '本次实际编辑稿的准确来源暂不可读。' };
    const snapshot = D.aContextSnapshot(session), available = [...snapshot.sources.filter(source => source.state === 'ready' || source.state === 'partial'), actualDraft];
    const has = (kind, id, version) => available.some(source => source.ref.kind === kind && (source.ref.id || source.ref.projectId || source.ref.recordId) === id && (version == null || Number(source.ref.version) === Number(version)));
    const checkView = { ...draft, contextRefs: (draft.contextRefs || []).filter(ref => has('asset', ref.assetId || ref.id, ref.version)), projectAgreementRef: draft.projectAgreementRef && has('agreement', draft.projectAgreementRef.projectId, draft.projectAgreementRef.version) ? draft.projectAgreementRef : null, decisionRef: draft.decisionRef && has('decision', draft.decisionRef.recordId, draft.decisionRef.version) ? draft.decisionRef : null };
    const checked = D.bCheckDraft(task, checkView), instruction = String(options.instruction || '').trim();
    const notes = [...checked.notes];
    if (instruction) notes.unshift('本次明确要求：' + instruction);
    const addition = '\n\n## 待澄清与确认\n' + notes.map(note => '- ' + note).join('\n');
    const proposal = { readOnly: !D.bCanEdit(task), basisKind: actualDraft.ref.basisKind || 'saved', id: D.aUid('brief-proposal'), workspaceId: D.state.workspace.id, taskId: task.id, baseVersion: draft.baseVersion, draftRevision: draft.revision, mode, body: mode === 'selection' ? selection.text + '\n\n> 管理建议：明确本段交付、证据、适用范围及核验条件。' : draft.body + addition, selection: mode === 'selection' ? clone(selection) : null, originalBody: draft.body, checkSources: clone(checked.sources), notes, at: D.aNow(), source: 'pi-management-simulation' };
    return { ok: true, providedSources: [actualDraft], candidate: { kind: 'brief', title: mode === 'selection' ? '说明书选段建议' : mode === 'check' ? '整稿检查与修订建议' : '说明书全文建议', target: clone(session.owner), body: proposal.body, fields: {}, baseline: { baseVersion: draft.baseVersion, draftRevision: draft.revision, originalBody: draft.body }, sourceRefs: available.map(source => clone(source.ref)), mode: mode === 'selection' ? 'replace' : 'append', bProposal: proposal } };
  };
  D.aOpenSource = (ref, session) => {
    const source = D.aResolveSource(ref, session);
    if (!['ready', 'partial'].includes(source.state)) return D.showDetail('原准确来源暂不可读', `<p>${h(source.reason || sourceState(source.state))}。原身份保留，未读取当前版或其他空间内容替代。</p>`);
    const key = ref.kind;
    if (key === 'case' && ref.recordId && ref.recordKind === 'feedback') return D.cOpenRecord(ref.id || ref.caseId, { kind: 'feedback', recordId: ref.recordId, version: Number(ref.version) });
    if (key === 'case' || key === 'project' || key === 'task') return D.go(key + '/' + ref.id);
    if (key === 'brief' && ref.basisKind !== 'draft') return D.actions['b-version']({ dataset: { id: ref.taskId || ref.id, version: String(ref.version) } });
    if (key === 'handoff') return D.actions['e-handoff-open']({ dataset: { id: ref.taskId, handoff: ref.handoffId || ref.id } });
    if (key === 'delivery') return D.actions['e-delivery-open']({ dataset: { id: ref.taskId, delivery: ref.deliveryId || ref.id, version: String(ref.deliveryVersion || ref.version) } });
    if (key === 'guide') return D.actions['help-open-guide']({ dataset: { id: ref.id, version: String(ref.version) } });
    D.showDetail(source.label || '本次准确来源', `<p class="small muted">${h(rangeName(source.range))} · 本次读取范围</p>${source.body ? D.bMarkdown(source.body, { prefix: 'a-source-' }) : '<p>当前只核对文件或对象元数据，未声称已读取完整正文。</p>'}`);
  };
  D.aInstall = () => {
    if (D.aInstalled) return; D.aInstalled = true;
    D.aEnsure();
    const reviseGuide = (id, patch) => { const guide = D.helpGuides.find(item => item.id === id); if (!guide) return; guide.history ??= []; guide.history.push(clone(guide)); Object.assign(guide, { version: '1.1', updatedAt: '2026-12-04', ...patch }); };
    reviseGuide('guide-ai-assistant', {
      summary: '围绕明确对象自由讨论、准备管理草稿、核对来源，按授权处理日常计划属性。',
      steps: [
        { title: '先看讨论对象', text: '普通助手入口先打开对话。固定栏显示对象与准确依据；导航保原对话，切到当前页面需明确选择，旧对话保留。' },
        { title: '直接提问或明确准备建议', text: '普通解释与追问正常回答；明确请求全文、选段或整稿检查才准备候选。每条回复可回看准确来源及模拟读取范围。' },
        { title: '采用进入原模块草稿', text: '候选预览目标和范围；B建议只进入编辑稿，明确保存后才成新版本。Case、项目及任务候选带入原未提交表单，已有输入不被覆盖。' },
        { title: '明确授权的日常属性', text: '明确对象、新值与正式意图后可调整已确认可轻改的本地属性，核对真实回执；外发、验收、发布和结束等仍需原业务确认。' },
        { title: '关闭、停止与继续', text: '关闭只隐藏面板，不授权待确认动作；停止仅针对本轮助手。对话、未发送输入及候选在本浏览器保留，重开不自动重放中断操作。' }
      ],
      notes: ['Pi继续统一支撑管理辅助，具体业务任务由外部执行者完成。', '本原型的回复、运行及会话恢复均为有限本地模拟，未接真实Pi/native SDK/模型或外部服务。']
    });
    reviseGuide('guide-task-brief', {
      summary: '用Markdown全文管理任务要求，草稿、保存版与交接版分开。',
      steps: [
        { title: '阅读准确保存版', text: '从任务说明书查看当前完整正文和资料；历史保留当时正文与准确引用，不用当前版替代旧版。' },
        { title: '编辑或粘贴全文', text: '内容进入未保存编辑稿，可以自由组织章节。资料在同一编辑路径选择，不完整也可以明确保存。' },
        { title: '按需请求管理建议', text: '准备全文、准确选段或整稿检查均先形成候选。采用只入编辑稿，用户可继续修改，再由同一保存入口生成新版本。' },
        { title: '保存与交接分开', text: '新保存版不自动替换外部有效要求。正式交接、对方采用与交付验收沿原协作入口确认。' }
      ],
      notes: ['已有个人稿和后来输入在冲突时继续保留，不静默合并或覆盖。', '模型不可用不阻塞手工编辑与管理；原型建议不证明真实模型质量或外部完成。']
    });
    const paint = D.render;
    D.render = (...args) => {
      const focused = document.activeElement, selection = focused && typeof focused.selectionStart === 'number' ? { selector: D.aCaptureFocus?.(), start: focused.selectionStart, end: focused.selectionEnd, direction: focused.selectionDirection, value: focused.value, sessionId: focused.form?.dataset.form === 'a-chat' ? focused.form.elements.namedItem('sessionId')?.value : null } : null;
      D.aCaptureComposer(); D.aEnsure(); const result = paint(...args), session = D.aSession(), bottom = D.ui.aScrollToEnd === session?.id;
      D.ui.aScrollToEnd = null;
      if (session && !D.ui.aHistoryOpen) requestAnimationFrame(() => { const list = document.getElementById('a-message-list'); if (list) { list.scrollTop = bottom ? list.scrollHeight : session.scrollTop || 0; session.scrollTop = list.scrollTop; session.followLatest = list.scrollHeight - list.scrollTop - list.clientHeight < 40; } });
      if (selection?.selector && !D.ui.modal && !D.ui.detail && !D.ui.search && !D.ui.inboxOpen && (!selection.sessionId || selection.sessionId === session?.id && D.ui.assistant && !D.ui.aHistoryOpen)) requestAnimationFrame(() => {
        const target = document.querySelector(selection.selector);
        if (target && target.value === selection.value && typeof target.setSelectionRange === 'function') { target.focus({ preventScroll: true }); target.setSelectionRange(selection.start, selection.end, selection.direction || 'none'); }
      });
      return result;
    };
    D.openAssistant = (prompt = '', taskId, options = {}) => {
      D.aCaptureComposer(); D.bCaptureEditor?.();
      if (!D.ui.assistant) opener = D.aCaptureFocus?.();
      const owner = D.aContextFromRoute(D.ui.route, { ...options, taskId });
      const session = D.aChooseSession(owner); if (!session) return;
      if (session.followLatest !== false) D.ui.aScrollToEnd = session.id;
      D.ui.modal = null; D.ui.detail = null; D.ui.search = false; D.ui.inboxOpen = false;
      D.ui.assistantMode = options.mode || 'management'; D.ui.assistantTask = owner.kind === 'task' ? owner.id : null;
      D.ui.assistantCase = owner.kind === 'case' ? owner.id : null; D.ui.assistantProject = owner.kind === 'project' ? owner.id : null;
      if (prompt) D.aStart(session, prompt); else D.render();
      requestAnimationFrame(() => document.getElementById('assistant-prompt')?.focus());
    };
    const open = element => D.openAssistant(element?.dataset?.prompt || '', element?.dataset?.task || element?.dataset?.id);
    D.actions['open-assistant'] = open; D.actions.assistant = open;
    D.actions['task-assistant'] = element => D.openAssistant('', element.dataset.id, { mode: 'management' });
    D.actions['project-assistant'] = element => D.openAssistant('', null, { mode: 'project-management', projectId: element.dataset.id });
    D.actions['case-assistant'] = element => D.openAssistant('', null, { mode: 'case-management', caseId: element.dataset.id });
    const close = () => { D.aCaptureComposer(); D.ui.assistant = false; D.aSave(); D.render(); D.aRestoreFocus?.(opener); };
    D.actions['a-close'] = close; D.actions['close-assistant'] = close;
    D.actions['stop-assistant'] = element => D.aStop(sessionOf(element)?.id); D.actions['a-stop'] = D.actions['stop-assistant'];
    D.actions['a-new'] = () => { const owner = D.aSession()?.owner || currentOwner(); D.aChooseSession(owner, { fresh: true }); D.render(); requestAnimationFrame(() => document.getElementById('assistant-prompt')?.focus()); };
    D.actions['a-resume'] = element => { D.aCaptureComposer(); const session = sessionOf(element); if (!session) return D.error('原会话不在当前空间。'); D.state.assistance.selectedId = session.id; D.ui.assistant = true; D.ui.aHistoryOpen = false; persistAndPaint(); };
    D.actions['a-history'] = () => { D.ui.aHistoryOpen = !D.ui.aHistoryOpen; D.render(); };
    D.actions['a-switch-context'] = () => { D.aChooseSession(currentOwner()); D.render(); };
    D.forms['a-chat'] = data => { const session = D.aSession(data.get('sessionId')); if (session) D.aStart(session, data.get('prompt')); else D.error('当前准确会话不可读。'); };
    D.forms['assistant-chat'] = data => { const session = D.aSession(); if (session) D.aStart(session, data.get('prompt')); };
    D.actions['assistant-suggest'] = element => { const session = sessionOf(element) || D.aSession(); if (session) D.aStart(session, element.dataset.prompt); };
    D.actions['a-suggest'] = D.actions['assistant-suggest'];
    D.actions['a-retry'] = element => D.aRetry(sessionOf(element)?.id, element.dataset.run);
    D.actions['a-query'] = element => D.aQueryRun(sessionOf(element)?.id, element.dataset.run);
    D.actions['a-candidate-preview'] = element => {
      const session = sessionOf(element), candidate = candidateOf(session, element.dataset.candidate);
      if (!candidate || !D.aSafeTree(candidate)) return D.error('原建议暂不可读。');
      const state = D.aCandidateState?.(session, candidate) || { canApply: true };
      const readable = (candidate.sourceRefs || []).every(ref => ['ready', 'partial'].includes(D.aResolveSource(ref, session).state));
      if (!readable) return D.error('候选的准确来源暂不可读，没有展开缓存全文。');
      const body = candidate.bProposal ? D.bProposalHTML(D.bTask(candidate.target.id), candidate.bProposal) : `<p class="small muted">${h(candidate.target.kind)} · 未提交候选</p>${D.bMarkdown(candidate.body || Object.entries(candidate.fields || {}).map(([key, value]) => key + '：' + value).join('\n'), { prefix: 'a-candidate-' })}`;
      const actionable = ['pending', 'conflict', 'failed'].includes(candidate.status);
      const editable = actionable && (D.aCandidateEditFields?.(session, candidate) || []).length > 0;
      const hint = actionable ? state.reason || '采用进入对应编辑稿或未提交表单，正式保存仍由原入口完成。' : candidate.status === 'discarded' ? '这份候选已暂不采用，本窗口只读预览。' : '已进入原模块草稿，请在那里继续编辑；本窗口只读预览。';
      D.openModal({ title: candidate.title + ' · 模拟预览', wide: true, body: body + `<p class="form-hint">${h(hint)}</p><div class="row">${actionable && state.canApply ? button('采用到草稿', 'a-candidate-apply', `data-session="${h(session.id)}" data-candidate="${h(candidate.id)}"`) : ''}${editable ? button('修改后采用', 'a-candidate-edit', `data-session="${h(session.id)}" data-candidate="${h(candidate.id)}"`) : ''}${button(actionable ? '保留建议，暂不采用' : '关闭预览', 'close-modal')}</div>` });
    };
    D.actions['a-candidate-edit'] = element => {
      const session = sessionOf(element), candidate = candidateOf(session, element.dataset.candidate);
      if (!candidate || !D.aSafeTree(candidate)) return D.error('原候选暂不可读。');
      const fields = D.aCandidateEditFields?.(session, candidate) || [];
      if (!Array.isArray(fields) || !fields.length) return D.error('这份候选当前不可修改；已采用内容请在原模块草稿中继续编辑。');
      if (D.ui.modal) document.querySelector(`#a-panel [data-action="a-candidate-edit"][data-candidate="${CSS.escape(candidate.id)}"]`)?.focus({ preventScroll: true });
      const mode = candidate.kind === 'brief' ? `<p class="callout">${candidate.bProposal?.mode === 'selection' ? '修改后替换准确选段，原选段身份保持不变。' : '修改后替换本地编辑稿全文，原保存版保持不变。'}</p>` : `<label class="field"><span>采用范围</span><select name="adoptionMode"><option value="append" ${candidate.mode === 'append' ? 'selected' : ''}>追加候选内容</option><option value="replace" ${candidate.mode === 'replace' ? 'selected' : ''}>替换可采用的原字段</option></select><small>后来已有用户输入仍会保留并提示冲突，选择替换不绕过基准保护。</small></label>`;
      D.openModal({ title: '修改候选后采用', wide: true, description: '只调整这份候选的内容，目标对象、准确来源、版本与交付绑定保持原样。下一步仅进入原模块草稿。', form: 'a-candidate-edit', submitLabel: '修改并采用到草稿', body: `<input type="hidden" name="sessionId" value="${h(session.id)}"><input type="hidden" name="candidateId" value="${h(candidate.id)}"><input type="hidden" name="candidateRevision" value="${h(candidate.editRevision || 0)}">${mode}${fields.map(field => `<label class="field"><span>${h(field.label)}</span>${['input','text','date','datetime-local'].includes(field.type) ? `<input name="edit-${h(field.key)}" value="${h(field.value || '')}" type="${h(['date','datetime-local'].includes(field.type) ? field.type : 'text')}">` : `<textarea name="edit-${h(field.key)}" rows="${field.key === 'body' || field.key === 'initialBody' ? '9' : '4'}">${h(field.value || '')}</textarea>`}</label>`).join('')}` });
    };
    D.forms['a-candidate-edit'] = data => {
      const session = D.aSession(data.get('sessionId')), candidate = candidateOf(session, data.get('candidateId'));
      if (!candidate) return D.error('原候选当前不可读，填写内容保留。');
      const fields = D.aCandidateEditFields?.(session, candidate) || [], changes = Object.fromEntries(fields.map(field => [field.key, String(data.get('edit-' + field.key) || '')]));
      if (candidate.kind !== 'brief') changes.adoptionMode = String(data.get('adoptionMode') || candidate.mode);
      const result = D.aUpdateCandidate?.(session, candidate, changes, { expectedRevision: Number(data.get('candidateRevision')) });
      if (!result?.ok) return D.error(result?.message || '候选修改尚未保存，填写内容保留。');
      // Let the original editor submit finish before preparing a different form.
      // Its existing draft capture is intentionally locked until afterSubmit.
      setTimeout(() => D.actions['a-candidate-apply']({ dataset: { session: session.id, candidate: candidate.id } }), 0);
    };
    D.actions['a-candidate-apply'] = element => {
      const session = sessionOf(element), candidate = candidateOf(session, element.dataset.candidate); if (!candidate) return D.error('原候选暂不可读。');
      if (!['pending', 'conflict', 'failed'].includes(candidate.status)) return D.error(candidate.status === 'discarded' ? '这份候选已暂不采用，没有重复写入草稿。' : '这份候选已采用，请在原模块草稿中继续编辑，没有重复写入。');
      const result = D.aPrepareProposal(session, candidate);
      const live = D.aSession(session.id), current = candidateOf(live, candidate.id); if (!current) return;
      current.status = result.status || (result.ok ? 'draft' : 'failed'); current.result = clone(result);
      D.aAppend(live, { text: result.message || (result.ok ? '候选已进入未提交草稿，尚未正式保存或外发。' : '本次未采用，原建议和后来输入保留。'), receipts: [{ ...result, operationId: 'candidate:' + candidate.id, target: candidate.target, at: D.aNow() }] });
      if (!result.ok) D.error(result.message || '本次未采用，候选和原稿继续保留。');
      if (result.ok && candidate.kind === 'brief') { D.ui.modal = null; D.ui.briefEditingTask = candidate.target.id; D.ui.taskTab = 'brief'; if (window.innerWidth <= 600) D.ui.assistant = false; D.go('task/' + candidate.target.id, { view: { taskTab: 'brief' } }); }
      persistAndPaint();
      return result;
    };
    D.actions['a-candidate-discard'] = element => { const session = sessionOf(element), candidate = candidateOf(session, element.dataset.candidate); if (candidate) { candidate.status = 'discarded'; persistAndPaint(); } };
    D.actions['assistant-apply'] = () => D.error('请从准确对话中的具体候选采用，未使用旧入口直接保存。');
    D.actions['assistant-discard'] = () => D.error('请明确选择要暂不采用的候选。');
    D.actions['a-business-open'] = element => { const session = sessionOf(element), message = session?.messages.find(row => row.id === element.dataset.message), intent = message?.businessActions?.[Number(element.dataset.index)]; if (!intent) return D.error('原待确认动作暂不可读。'); D.aOpenBusinessAction(session, intent); };
    D.actions['a-source'] = element => {
      const session = sessionOf(element); if (!session) return;
      const message = session.messages.find(row => row.id === element.dataset.message);
      const ref = message?.citations?.[Number(element.dataset.index)] || D.aMaterialOptions(session).map(row => row.ref).find(ref => D.aSourceKey(ref) === element.dataset.sourceKey);
      if (ref) D.aOpenSource(ref.ref || ref, session); else D.error('原准确引用不可读，未改用当前来源。');
    };
    D.actions['a-receipt-open'] = element => {
      const session = sessionOf(element), message = session?.messages.find(row => row.id === element.dataset.message), receipt = message?.receipts.find(row => row.operationId === element.dataset.operation);
      if (!receipt) return D.error('原回执暂不可读。');
      const checked = D.aQueryOperation?.(session, receipt.operationId);
      if (!checked?.ok || !checked.businessRef) return D.error('该回执尚无可核对的正式业务记录。');
      const ref = checked.businessRef;
      if (ref.kind === 'case') return D.cOpenEvent(ref.id, ref.eventId);
      if (ref.kind === 'project') return D.pOpenEvent(ref.id, ref.eventId);
      if (ref.kind === 'task') {
        const task = D.tTask(ref.id), event = task && D.tHistory(task).find(row => row.id === ref.eventId);
        return event ? D.tOpenEvent(task, event) : D.showDetail('原正式记录暂不可读', '<p>原准确事件未找到，未使用当前属性代替。</p>');
      }
      D.error('原正式记录入口暂不可用，未打开其他记录代替。');
    };
    D.actions['a-copy'] = async element => {
      const view = D.aViewModel(), message = view.session?.id === element.dataset.session && view.session.messages.find(row => row.id === element.dataset.message);
      if (!message) return D.error('当前可读回复不存在。');
      try { await navigator.clipboard.writeText(message.text); D.toast('已复制当前可读回复'); }
      catch (_) { D.openModal({ title: '复制回复', body: `<label class="field"><span>浏览器未完成自动复制，可选中下方文字</span><textarea rows="12" readonly>${h(message.text)}</textarea></label>` }); }
    };
    D.actions['a-materials'] = element => {
      const session = sessionOf(element) || D.aSession(); if (!session) return;
      const options = D.aMaterialOptions(session), snapshot = D.aContextSnapshot(session), active = new Set(snapshot.sources.filter(row => !session.excludedSourceKeys.includes(D.aSourceKey(row.ref))).map(row => D.aSourceKey(row.ref)));
      D.openModal({ title: '本次会话资料范围', description: '选择或排除只影响助手上下文，不修改Task正式引用、知识发布或外部访问资格。', form: 'a-materials', submitLabel: '保存本次资料范围', body: `<input type="hidden" name="sessionId" value="${h(session.id)}"><input type="hidden" name="revision" value="${h(session.revision)}">${options.map(row => `<label class="checkbox-row"><input type="checkbox" name="sourceKey" value="${h(D.aSourceKey(row.ref))}" ${active.has(D.aSourceKey(row.ref)) ? 'checked' : ''} ${!['ready', 'partial'].includes(row.state) ? 'disabled' : ''}><span>${h(row.label)} · ${h(rangeName(row.range))} · ${h(sourceState(row.state))}</span></label>`).join('') || '<p>当前没有额外可选的准确材料。</p>'}<label class="field"><span>临时材料名称 · 可选</span><input name="temporaryTitle" placeholder="只加入本次会话"></label><label class="field"><span>补充临时文本 · 可选</span><textarea name="temporaryBody" rows="5"></textarea></label><p class="form-hint">文件沿已有K/O存储与E准确保全；本入口不新增上传服务，不自动读取全部交付文件。</p>` });
    };
    D.forms['a-materials'] = data => {
      const session = D.aSession(data.get('sessionId')); if (!session || Number(data.get('revision')) !== session.revision) return D.error('会话已有变化，填写内容保留，请重新核对资料范围。');
      const options = D.aMaterialOptions(session), chosen = new Set(data.getAll('sourceKey').map(String)), keys = options.map(row => D.aSourceKey(row.ref));
      if ([...chosen].some(key => !keys.includes(key))) return D.error('选中的准确来源已不在当前范围内。');
      session.excludedSourceKeys = [...new Set([...session.excludedSourceKeys.filter(key => !keys.includes(key)), ...options.filter(row => !chosen.has(D.aSourceKey(row.ref))).map(row => D.aSourceKey(row.ref))])];
      session.materials = [...session.materials.filter(ref => ref.kind === 'temporary' || chosen.has(D.aSourceKey(ref))), ...options.filter(row => chosen.has(D.aSourceKey(row.ref)) && !session.materials.some(ref => D.aSourceKey(ref) === D.aSourceKey(row.ref))).map(row => clone(row.ref))];
      const body = String(data.get('temporaryBody') || '').trim(); if (body) session.materials.push({ kind: 'temporary', id: D.aUid('temporary'), workspaceId: D.state.workspace.id, label: String(data.get('temporaryTitle') || '').trim() || '本次临时文本', body, range: 'full' });
      session.revision++; D.aSave(); D.closeModal(); D.toast('已更新本次会话范围，正式业务引用和发布状态保持原记录');
    };
    D.actions['a-model-details'] = () => {
      const session = D.aSession(), current = D.aModelSnapshot(), run = session?.runs.at(-1), snapshot = run?.model || current;
      const sources = run?.context?.sources || [];
      D.openModal({ title: '模型与本轮提供范围 · 演示', wide: true, body: `<div class="callout">本原型未连接真实Pi、Provider或MCP。以下是模拟请求快照，本地应用不等于所有模型均在本地处理。</div><p>本轮提供方：${h(snapshot.provider)}；模型：${h(snapshot.model)}；处理位置：${snapshot.location === 'local' ? '本机模型演示' : '远端模型演示'}。</p><p>当前配置：${h(current.model)}。运行中配置变化只影响下一次请求。</p><h3>本轮实际选择的准确资料</h3>${sources.map(row => { const live = D.aResolveSource(row.ref, session); return `<p>${h(live.state === 'foreign' ? '原来源当前暂不可读' : live.label)} · ${h(rangeName(live.range))} · ${h(sourceState(live.state))}</p>`; }).join('') || '<p>本轮无额外选定资料；依据当前对象可读记录。</p>'}<p>凭据、费用与供应商结算未接通，不显示虚构用量或费用。提供范围与知识云发布、外部Task授权分别管理。</p>${button('查看模型配置入口', 'a-settings')}` });
    };
    D.actions['a-settings'] = () => { D.aCaptureComposer(); D.ui.assistant = false; D.ui.modal = null; D.aSave(); D.go('settings', { view: { settingsTab: 'ai' } }); };
    D.actions['a-simulation'] = () => {
      const sim = D.aEnsure().simulation;
      D.openModal({ title: '助手流程演示设置', description: '仅改变当前浏览器的合成演示，不连接或切换真实模型。', form: 'a-simulation', submitLabel: '保存演示条件', body: `<label class="field"><span>模型状态</span><select name="modelState">${[['ready','可用 · 模拟'],['missing','未配置'],['failed','不可用']].map(([v,l])=>`<option value="${v}" ${sim.modelState===v?'selected':''}>${l}</option>`).join('')}</select></label><label class="field"><span>处理位置</span><select name="location"><option value="remote" ${sim.location==='remote'?'selected':''}>远端 · 模拟</option><option value="local" ${sim.location==='local'?'selected':''}>本机 · 模拟</option></select></label><label class="field"><span>生成/操作结果</span><select name="outcome">${[['success','正常'],['model-error','模型失败'],['partial','部分操作未完成'],['unknown','操作回执未知']].map(([v,l])=>`<option value="${v}" ${sim.outcome===v?'selected':''}>${l}</option>`).join('')}</select></label><label class="field"><span>停止回执</span><select name="stopOutcome"><option value="confirmed" ${sim.stopOutcome==='confirmed'?'selected':''}>已确认停止</option><option value="unknown" ${sim.stopOutcome==='unknown'?'selected':''}>停止待核对</option></select></label><label class="field"><span>本轮延迟 · 毫秒</span><input name="latency" type="number" min="100" max="10000" value="${h(sim.latency)}"></label><label class="checkbox-row"><input name="saveFailure" type="checkbox" ${sim.saveFailure?'checked':''}><span>本地保存失败演示</span></label>` });
    };
    D.forms['a-simulation'] = data => {
      const values = { modelState: String(data.get('modelState')), location: String(data.get('location')), outcome: String(data.get('outcome')), stopOutcome: String(data.get('stopOutcome')), latency: Math.max(100, Math.min(10000, Number(data.get('latency')) || 700)), saveFailure: data.has('saveFailure') };
      if (!['ready','missing','failed'].includes(values.modelState) || !['remote','local'].includes(values.location) || !['success','model-error','partial','unknown'].includes(values.outcome) || !['confirmed','unknown'].includes(values.stopOutcome)) return D.error('请选择有效演示条件。');
      Object.assign(D.aEnsure().simulation, values); D.aSave(); D.closeModal();
    };
    D.actions['a-clear-session'] = element => {
      const session = sessionOf(element) || D.aSession(); if (!session) return;
      if (session.runs.some(run => ['running','stopping','unknown'].includes(run.status))) return D.error('请先明确停止或核对当前运行，再清理本地会话。');
      D.openModal({ title: '清理本地对话', description: '仅清理这段会话，不删除Task、正式说明书、交付、业务记录或已采用草稿，也不会撤销外部操作。', form: 'a-confirm-clear', submitLabel: '清理这段本地对话', body: `<input type="hidden" name="sessionId" value="${h(session.id)}"><p>${h(session.title || '新对话')}</p>` });
    };
    D.forms['a-confirm-clear'] = data => {
      const session = D.aSession(data.get('sessionId')); if (!session) return D.error('原会话当前不在本空间。');
      if (session.runs.some(run => ['running','stopping','unknown'].includes(run.status))) return D.error('原运行尚未结束或核实，未清理。');
      for (const key of Object.keys(D.state.personal.drafts || {})) if (key.startsWith('a-') && (key.includes('sessionId=' + session.id + '&') || key.endsWith('sessionId=' + session.id))) delete D.state.personal.drafts[key];
      D.state.assistance.sessions = D.state.assistance.sessions.filter(row => row.id !== session.id); D.state.assistance.selectedId = null;
      D.ui.modal = null; D.ui.assistant = false; D.aSave(); D.render(); D.toast('已清理本地会话，正式业务记录和已采用草稿仍保留');
    };
    D.actions['b-assistant'] = element => {
      const task = D.bTask(element.dataset.id); if (!task) return D.error('准确Task暂不可读。');
      D.bCaptureEditor?.(); const mode = element.dataset.mode || 'full';
      if (mode !== 'check' && !D.bCanEdit(task)) return D.error('当前Task不能准备新要求。');
      if (D.bCanEdit(task)) D.bDraft(task);
      const draft = D.bDraft(task, false), owner = { kind: 'task', id: task.id, purpose: 'management', basis: draft ? { kind: 'draft', version: draft.baseVersion, revision: draft.revision } : { kind: 'saved', version: task.briefVersion } };
      const session = D.aChooseSession(owner); if (!session) return;
      D.ui.modal = null;
      const prompt = mode === 'selection' ? '请改进当前明确选中的说明书原文。' : mode === 'check' ? '请检查当前整稿的缺项、歧义、约束冲突和准确引用。' : '请根据当前任务要求准备说明书全文建议。';
      D.aStart(session, prompt, { briefMode: mode });
    };
    const deliveryReader = D.actions['e-delivery-open'];
    D.actions['e-delivery-open'] = element => {
      const result = deliveryReader(element), task = D.eTask(element.dataset.id), delivery = task?.deliveries.find(row => row.id === element.dataset.delivery && String(row.version) === String(element.dataset.version));
      if (task && delivery && D.eSafeTree(delivery) && D.eReceiptOf(task, delivery).received && D.ui.detail) {
        D.ui.detail.body += `<div class="row" style="margin-top:18px">${button('围绕这份准确交付讨论', 'a-open-delivery', `data-id="${h(task.id)}" data-delivery="${h(delivery.id)}" data-version="${h(delivery.version)}"`)}</div><p class="form-hint">只打开管理辅助，不自动验收、准备新要求或执行专业分析。</p>`;
        D.render();
      }
      return result;
    };
    D.actions['a-open-delivery'] = element => {
      const task = D.eTask(element.dataset.id), delivery = task?.deliveries.find(row => row.id === element.dataset.delivery && String(row.version) === String(element.dataset.version));
      if (!task || !delivery || !D.eSafeTree(delivery) || !D.eReceiptOf(task, delivery).received) return D.error('原准确交付当前不可读或尚未接收，未打开其他成果代替。');
      D.openAssistant('', task.id, { basis: { kind: 'delivery', deliveryId: delivery.id, deliveryVersion: delivery.version, handoffId: delivery.handoffId || null } });
    };
    const reset = D.forms['reset-demo']; D.forms['reset-demo'] = (...args) => { D.aDispose(); D.ui.aHistoryOpen = false; D.ui.aPersistenceError = null; return reset(...args); };
    for (const key of Object.keys(D.actions).filter(key => key.startsWith('a-'))) D.cOwnedCommands?.add(key);
    for (const key of ['a-chat','a-materials','a-simulation','a-confirm-clear','a-candidate-edit']) D.cOwnedCommands?.add(key);
    document.addEventListener('input', event => { if (event.target.form?.dataset.form === 'a-chat') { const session = D.aSession(event.target.form.elements.namedItem('sessionId')?.value); if (session) { session.draft = event.target.value; D.aSave(); } } });
    window.addEventListener('pagehide', () => { D.aCaptureComposer(); D.aSave(); });
    window.addEventListener('resize', () => {
      const panel = document.getElementById('a-panel'), narrow = window.innerWidth <= 600;
      if (panel) { panel.setAttribute('role', narrow ? 'dialog' : 'region'); if (narrow) panel.setAttribute('aria-modal', 'true'); else panel.removeAttribute('aria-modal'); }
      const otherLayer = D.ui.modal || D.ui.detail || D.ui.search || D.ui.inboxOpen;
      document.body.style.overflow = otherLayer || D.ui.assistant && narrow ? 'hidden' : '';
      if (panel && narrow && !otherLayer && !panel.contains(document.activeElement)) panel.querySelector('#assistant-prompt')?.focus({ preventScroll: true });
    });
  };
})(window.Demo);
