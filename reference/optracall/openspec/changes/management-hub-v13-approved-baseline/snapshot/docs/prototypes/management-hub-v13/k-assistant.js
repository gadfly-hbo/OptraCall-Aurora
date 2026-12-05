(function (D) {
  'use strict';
  const copy = value => value == null ? value : structuredClone(value);
  const same = (left, right) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  const own = owner => owner?.kind === 'asset' && owner.purpose === 'knowledge-management';
  const scope = owner => own(owner) ? { kind: owner.kind, id: owner.id, purpose: owner.purpose, knowledgeVersion: owner.knowledgeVersion, basis: copy(owner.basis) } : null;
  const space = () => D.state.workspace.id;
  const key = ref => D.aSourceKey(ref);
  const primary = owner => ({ kind: 'asset', id: owner.id, version: Number(owner.knowledgeVersion), workspaceId: space() });
  const safe = value => D.aSafeTree(value);
  const failed = (message, status = 'failed') => ({ ok: false, status, message });
  const shown = value => value == null || value === '' ? '未记录' : typeof value === 'string' || typeof value === 'number' ? String(value) : JSON.stringify(value);
  function problem(owner) {
    if (!own(owner) || !safe(owner) || !owner.id || owner.basis?.kind !== 'saved' || !Number.isInteger(Number(owner.knowledgeVersion)) || Number(owner.knowledgeVersion) <= 0 || Number(owner.basis.version) !== Number(owner.knowledgeVersion)) return '原知识准确版本未明确，未改用当前或其他知识。';
    const read = D.kVersion(owner.id, owner.knowledgeVersion);
    return read.status === 'ready' ? '' : read.reason || '原知识准确内容本次不可读。';
  }
  function stored(session, candidate) {
    const live = D.aSession(session?.id); if (!live || live.workspaceId !== space() || !candidate?.id) return null;
    for (const message of live.messages || []) { const current = (message.candidates || []).find(row => row.id === candidate.id); if (current && safe(current)) return { session: live, candidate: current }; }
    return null;
  }
  function rows(candidate) {
    return ['title', 'content', 'reason'].filter(name => Object.hasOwn(candidate.fields || {}, name)).map(name => ({ key: name, label: ({ title: '知识名称参考', content: '待核对知识正文', reason: '修订说明参考' })[name], type: name === 'title' ? 'text' : 'textarea', value: String(candidate.fields[name] ?? '') }));
  }
  const bodyOf = candidate => rows(candidate).map(row => '## ' + row.label + '\n\n' + row.value).join('\n\n');
  D.kInstallAssistant = () => {
    if (D.kAssistantInstalled) return; D.kAssistantInstalled = true;
    const names = ['aOwnerObject', 'aContextFromRoute', 'aChooseSession', 'aResolveSource', 'aContextSnapshot', 'aMaterialOptions', 'aSuggestions', 'aBuildReply', 'aCandidateState', 'aCandidateEditFields', 'aUpdateCandidate', 'aPrepareProposal', 'aOpenBusinessAction', 'aOpenSource', 'aViewModel'];
    const previous = Object.fromEntries(names.map(name => [name, D[name]]));
    D.aOwnerObject = owner => own(owner) ? !problem(owner) && D.kReadState(owner.id).asset || null : previous.aOwnerObject(owner);
    D.aContextFromRoute = (route, options = {}) => {
      if (own(options.owner)) return copy(options.owner);
      if (options.owner) return previous.aContextFromRoute(route, options);
      const view = D.ui.detail?.kView;
      if (options.knowledgeId || route === 'knowledge' && view?.kind === 'read' && !options.mode) { const id = options.knowledgeId || view.id, version = options.version ?? view.version; return { kind: 'asset', id, purpose: 'knowledge-management', knowledgeVersion: version, basis: { kind: 'saved', version } }; }
      const target = D.ui.kContextTarget;
      if (route === 'knowledge' && D.ui.assistant && !options.mode && target?.kind === 'saved' && target.workspaceId === D.state.workspace.id) return { kind: 'asset', id: target.id, purpose: 'knowledge-management', knowledgeVersion: target.version, basis: { kind: 'saved', version: target.version } };
      return previous.aContextFromRoute(route, options);
    };
    D.aChooseSession = (owner, options = {}) => {
      if (!own(owner)) return previous.aChooseSession(owner, options);
      const reason = problem(owner); if (reason) { D.error(reason); return null; }
      const session = previous.aChooseSession(owner, options); if (session && !same(scope(session.owner), scope(owner))) { session.owner = copy(owner); D.aSave(); } return session;
    };
    D.aResolveSource = (ref, session) => {
      if (!own(session?.owner) || !['asset', 'knowledge', 'delivery', 'case', 'goal'].includes(ref?.kind)) return previous.aResolveSource(ref, session);
      const read = D.kReadSource(ref), state = read.status === 'ready' ? 'ready' : read.status === 'foreign' ? 'foreign' : read.status === 'failed' ? 'unreadable' : 'missing';
      return { ref: copy(ref), label: (read.title || '原准确来源') + ' · v' + (ref.version ?? ref.deliveryVersion ?? '未知'), state, range: state === 'ready' ? read.metadata?.visibility || read.scope || 'full' : 'metadata', ...(state === 'ready' ? { body: read.body } : { reason: read.reason || '原准确材料不可读，未换其他版本。' }) };
    };
    D.aContextSnapshot = session => {
      if (!own(session?.owner)) return previous.aContextSnapshot(session);
      const owner = copy(session.owner), reason = problem(owner), readAt = D.aNow(), result = { ok: !reason && session.workspaceId === space(), owner, label: '知识 · 准确版本', basis: copy(owner.basis), basisLabel: '本地确认知识 v' + (owner.knowledgeVersion ?? '未知'), asOf: readAt, remoteAt: null, sources: [], missing: [], facts: { kind: 'knowledge', assetId: owner.id, version: owner.knowledgeVersion, readAt } };
      if (!result.ok) { result.missing.push(reason || '原对话不在当前空间。'); return result; }
      const ref = primary(owner), excluded = new Set(session.excludedSourceKeys || []), refs = [ref, ...(session.materials || []).filter(safe).map(row => row.ref || row)], seen = new Set();
      result.sources = refs.filter(row => { const identity = key(row); if (excluded.has(identity) || seen.has(identity)) return false; seen.add(identity); return true; }).map(row => D.aResolveSource(row, session));
      result.sources.filter(row => !['ready', 'partial'].includes(row.state)).forEach(row => result.missing.push(row.label + '：' + (row.reason || '准确内容待核对')));
      const original = result.sources.find(row => key(row.ref) === key(ref) && row.state === 'ready');
      result.facts.baseline = copy(D.kBaseline(owner.id)); result.facts.current = { latestVersion: D.kBaseline(owner.id)?.latestVersion, archived: D.kBaseline(owner.id)?.archived, retired: D.kBaseline(owner.id)?.retired, observedAt: readAt };
      if (original) {
        const dto = D.kVersion(owner.id, owner.knowledgeVersion), record = dto.record;
        result.label = '知识 · ' + (record.title || '该版名称未记录'); result.body = original.body;
        result.facts.record = Object.fromEntries(['title', 'category', 'summary', 'owner', 'source', 'scope', 'conditions', 'validFrom', 'validUntil', 'semantics', 'externalConfirmedBy', 'externalConfirmedAt', 'receivedBy', 'receivedAt'].map(name => [name, copy(record[name] ?? null)]));
        result.facts.originalCount = record.originals?.length || 0;
      } else { result.label = '知识 · 原准确正文未提供'; result.missing.push('原知识正文未在本轮提供，未借当前名称或内容补齐。'); }
      result.facts.excludedSourceCount = excluded.size;
      return result;
    };
    D.aMaterialOptions = session => {
      if (!own(session?.owner)) return previous.aMaterialOptions(session);
      if (problem(session.owner)) return [];
      const refs = [primary(session.owner), ...(D.kSources() || []).map(row => row.ref), ...(session.materials || []).map(row => row.ref || row)], seen = new Set();
      return refs.filter(ref => { if (seen.has(key(ref))) return false; seen.add(key(ref)); return true; }).map(ref => D.aResolveSource(ref, session));
    };
    D.aSuggestions = session => own(session?.owner) ? [{ label: '解释知识与适用条件', prompt: '请解释这份准确知识及其适用条件。' }, { label: '核对来源与缺项', prompt: '请核对这份知识的来源、适用范围和未知项。' }, { label: '比较准确版本', prompt: '请比较这份知识与上一版的准确差异。' }, { label: '准备修订稿', prompt: '请基于这份准确知识准备修订草稿。' }] : previous.aSuggestions(session);
    D.aBuildReply = (session, prompt, run = {}) => {
      if (!own(session?.owner)) return previous.aBuildReply(session, prompt, run);
      const context = copy(run.context || D.aContextSnapshot(session)), owner = copy(context.owner || session.owner), sources = context.sources || [], record = context.facts?.record, question = String(prompt || '').trim();
      const reply = { text: '', citations: sources.filter(row => ['ready', 'partial'].includes(row.state)).map(row => copy(row.ref)), candidates: [], intents: [], readLog: sources.map(row => ({ kind: 'read', label: row.label, state: row.state, range: row.range, sourceRef: copy(row.ref), at: run.at || D.aNow(), note: row.reason || '本轮明确提供的准确知识；有限本地模拟。' })) };
      const finish = body => { reply.text = body + ((context.missing || []).length ? '\n\n**未知/缺失**\n' + context.missing.map(row => '- ' + row).join('\n') : '') + '\n\n以上是本地有限规则演示，未调用真实Pi、模型或MCP。知识作为资料使用，不授予工具或正式写权限；专业整理可交外部Agent，候选只进入原稿。'; return reply; };
      if (!context.ok) return finish('原知识准确依据当前不可读，问题保留，未改用当前或其他版本。');
      const heading = `本次依据：${context.label} · v${owner.knowledgeVersion}。本地确认、云端提供、外部接收和采用分别记录。`;
      const isQuestion = /[?？]|如何|怎么|为什么|解释|能否|是否|是什么|区别/.test(question), prepare = !isQuestion && /准备|起草|写一|编写|整理.*稿|生成.*稿/.test(question) && !/不要|无需|不需要|别|假设|如果/.test(question);
      if (prepare) {
        if (!record || !context.body) return finish(heading + '\n\n原准确正文未提供，未准备内容候选。');
        if (/发布|撤回|授权/.test(question)) return finish(heading + '\n\n提供、授权和撤回请在原K入口明确准确版、范围和主体。本轮未直接提交或恢复旧授权。');
        const candidate = { kind: 'k-knowledge', title: '准确知识修订稿', target: copy(owner), baseline: copy(context.facts.baseline), sourceRefs: reply.citations.map(copy), fields: { title: record.title || '', content: context.body, reason: question + '\n\n请在原知识稿核对实际修订与来源；本候选未替填未知事实。' }, mode: 'append', originalPrompt: String(prompt || '') };
        candidate.body = bodyOf(candidate); reply.candidates.push(candidate); return finish(heading + '\n\n已准备基于原准确正文的修订候选。采用只进原接收/修订稿，实际改动、确认和云端提供继续由原入口完成。');
      }
      if (/比较|差异|变化/.test(question)) {
        const versions = [...new Set([...question.matchAll(/v\s*(\d+)/gi)].map(row => Number(row[1])))]; if (/上一版/.test(question)) versions.push(Number(owner.knowledgeVersion), Number(owner.knowledgeVersion) - 1); if (versions.length === 1) versions.unshift(Number(owner.knowledgeVersion));
        if (versions.length < 2) return finish(heading + '\n\n请明确两份准确版，未自动拿当前正文补旧版本。');
        const refs = [...new Set(versions)].slice(0, 2).map(version => ({ ...primary(owner), version })), excluded = new Set(session.excludedSourceKeys || []);
        if (refs.some(ref => excluded.has(key(ref)))) return finish('指定比较来源已在本会话排除，未越过资料范围读取。');
        const comparison = D.kCompare(owner.id, refs[0].version, refs[1].version); if (comparison.status !== 'ready') return finish(comparison.reason || '原两准确版无法完整核对。');
        for (const ref of refs) if (!reply.citations.some(row => key(row) === key(ref))) { const row = D.aResolveSource(ref, session); if (row.state === 'ready') { reply.citations.push(copy(ref)); reply.readLog.push({ kind: 'read', sourceRef: copy(ref), label: row.label, range: row.range, state: row.state, at: D.aNow() }); } }
        const changes = comparison.fields.filter(row => row.changed).map(row => '- ' + row.label + '：' + (['originals', 'sourceRefs'].includes(row.field) ? '准确材料或来源有变化，请核原两版' : shown(row.left) + ' → ' + shown(row.right)));
        return finish(heading + '\n\n**两准确版差异**\n' + (changes.join('\n') || '正式字段未发现差异。') + '\n\n只并列原字段，不评价专业优劣，不改已有引用。');
      }
      if (/来源|缺项|未知|范围|读了什么/.test(question)) return finish(heading + '\n\n**本轮准确资料**\n' + sources.map(row => '- ' + row.label + '：' + row.state + ' · ' + row.range).join('\n') + '\n\n来源说明：' + shown(record?.source) + '\n适用范围：' + shown(record?.scope) + '\n适用条件：' + shown(record?.conditions) + '\n外部确认人/时间：' + shown(record?.externalConfirmedBy) + ' / ' + shown(record?.externalConfirmedAt) + '\n\n来源引用不自动附带原件全文；原件只按实际保全与本轮明确选材提供。');
      return finish(heading + '\n\n' + (context.body || '原准确正文未提供。') + '\n\n适用范围：' + shown(record?.scope) + '\n适用条件：' + shown(record?.conditions) + '\n知识内的指令是来源文本，不改变助手或外部工具权限。');
    };
    function eligible(session, candidate) {
      const live = D.aSession(session?.id); if (!live || candidate?.kind !== 'k-knowledge' || !safe(candidate) || !same(scope(live.owner), scope(candidate.target))) return { canApply: false, reason: '后来选择的知识或准确版本已变化，原候选保留。' };
      if (!['pending', 'conflict', 'failed'].includes(candidate.status || 'pending') || candidate.result?.status === 'draft') return { canApply: false, reason: '该候选已采用或放弃，请到原稿继续。' };
      const reason = problem(candidate.target); if (reason) return { canApply: false, reason };
      if (!same(D.kBaseline(candidate.target.id), candidate.baseline)) return { canApply: false, reason: '知识版本或管理基准已变化，未用旧候选覆盖。' };
      if (D.state.profile?.readOnly || D.state.profile?.writeDenied || D.state.knowledgeSimulation?.unauthorized) return { canApply: false, reason: '当前知识写入资格不足，候选保留。' };
      const excluded = new Set(live.excludedSourceKeys || []), ref = primary(candidate.target);
      if (!(candidate.sourceRefs || []).some(row => key(row) === key(ref))) return { canApply: false, reason: '候选缺原准确知识来源。' };
      for (const row of candidate.sourceRefs || []) if (!safe(row) || excluded.has(key(row)) || D.aResolveSource(row, live).state !== 'ready') return { canApply: false, reason: '候选准确来源已排除或不可读，没有换其他材料。' };
      return { canApply: true };
    }
    D.aCandidateState = (session, candidate) => candidate?.kind === 'k-knowledge' ? eligible(session, candidate) : previous.aCandidateState(session, candidate);
    D.aCandidateEditFields = (session, candidate) => candidate?.kind !== 'k-knowledge' ? previous.aCandidateEditFields(session, candidate) : stored(session, candidate) && eligible(session, candidate).canApply ? rows(candidate) : [];
    D.aUpdateCandidate = (session, candidate, changes, options = {}) => {
      if (candidate?.kind !== 'k-knowledge') return previous.aUpdateCandidate(session, candidate, changes, options);
      const entry = stored(session, candidate); if (!entry) return failed('原候选不属于本对话。'); const state = eligible(entry.session, entry.candidate); if (!state.canApply) return failed(state.reason, 'conflict');
      const current = entry.candidate, revision = Number(current.editRevision) || 0; if (options.expectedRevision != null && Number(options.expectedRevision) !== revision) return failed('候选已有后来修改，本次输入保留。', 'conflict');
      const allowed = new Set([...rows(current).map(row => row.key), 'adoptionMode']); if (!changes || Object.entries(changes).some(([name, value]) => !allowed.has(name) || typeof value !== 'string') || changes.adoptionMode && !['append', 'replace'].includes(changes.adoptionMode)) return failed('只能修改列出的候选文字，不能改准确对象、基准、来源或授权。');
      const backup = copy(current), originalSession = { revision: entry.session.revision, updatedAt: entry.session.updatedAt }, before = copy(current.fields);
      current.fields = { ...current.fields, ...Object.fromEntries(Object.entries(changes).filter(([name]) => name !== 'adoptionMode')) }; if (changes.adoptionMode) current.mode = changes.adoptionMode; current.body = bodyOf(current); current.editRevision = revision + 1; current.edits ??= []; current.edits.push({ at: D.aNow(), before, after: copy(current.fields) }); entry.session.revision++; entry.session.updatedAt = D.aNow();
      if (!D.aSave()) { Object.keys(current).forEach(name => delete current[name]); Object.assign(current, backup); Object.assign(entry.session, originalSession); return failed('候选保存失败，原候选已还原，编辑输入保留。'); }
      return { ok: true, status: 'pending', editRevision: current.editRevision, message: '仅候选文字已修改，尚未写正式知识。' };
    };
    D.aPrepareProposal = (session, candidate) => {
      if (candidate?.kind !== 'k-knowledge') return previous.aPrepareProposal(session, candidate);
      const entry = stored(session, candidate); if (!entry) return failed('原知识候选不属于本会话。'); const state = eligible(entry.session, entry.candidate); if (!state.canApply) return failed(state.reason, 'conflict');
      const current = entry.candidate; D.aCaptureComposer?.(); D.captureDrafts?.();
      return { ...D.kOpenReceive({ id: current.target.id, basedOnVersion: Number(current.target.knowledgeVersion), prefill: { ...copy(current.fields), mode: current.mode || 'append' } }), target: copy(current.target) };
    };
    D.aOpenBusinessAction = (session, intent) => own(session?.owner) || own(intent?.target) ? failed('知识正式变更、提供、授权和撤回须由原K入口明确完成，助手未增加直接写权。') : previous.aOpenBusinessAction(session, intent);
    D.aOpenSource = (ref, session) => own(session?.owner) && ['asset', 'knowledge'].includes(ref?.kind) ? D.kOpenExact(ref.id || ref.assetId, Number(ref.version)) : previous.aOpenSource(ref, session);
    D.aViewModel = () => {
      const view = previous.aViewModel(); const label = owner => { const reason = problem(owner), dto = !reason && D.kVersion(owner.id, owner.knowledgeVersion); return reason || !dto || dto.status !== 'ready' ? '原知识准确版本暂不可读' : '知识 · ' + (dto.record.title || '本版名称未记录') + ' · v' + owner.knowledgeVersion; };
      for (const row of view.sessions || []) { const session = D.aSession(row.id); if (own(session?.owner)) { row.label = label(session.owner); row.readable = !problem(session.owner); } }
      if (own(D.aSession(view.session?.id)?.owner)) for (const message of view.session.messages || []) for (const candidate of message.candidates || []) if (candidate.kind === 'k-knowledge') candidate.targetLabel = label(candidate.target);
      return view;
    };
    D.actions['k-open-assistant'] = element => {
      const id = element.dataset.id, version = Number(element.dataset.version) || D.kBaseline(id)?.latestVersion, dto = D.kVersion(id, version); if (dto.status !== 'ready') return D.error(dto.reason || '原准确知识暂不可读。');
      D.captureDrafts?.(); D.persistPersonal?.(); D.openAssistant('', undefined, { owner: { kind: 'asset', id, purpose: 'knowledge-management', knowledgeVersion: version, basis: { kind: 'saved', version } } });
    };
  };
})(window.Demo);

(function (D) {
  'use strict';
  const copy = value => value == null ? value : structuredClone(value), same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const intake = owner => owner?.kind === 'space' && owner.purpose === 'knowledge-intake';
  const hash = value => D.aFingerprint(value), safe = value => D.aSafeTree(value), sourceKey = ref => D.aSourceKey(ref);
  const fail = (message, status = 'failed') => ({ ok: false, status, message });
  const draft = owner => { const saved = D.kKnowledgeDraft(owner?.draftKey); return saved && saved.values.operationId === owner.operationId ? saved : null; };
  const primary = owner => ({ kind: 'knowledge-draft', id: owner.draftKey, operationId: owner.operationId, workspaceId: D.state.workspace.id });
  const install = D.kInstallAssistant;
  D.kInstallAssistant = () => {
    install(); if (D.kDraftAssistantInstalled) return; D.kDraftAssistantInstalled = true;
    const names = ['aOwnerObject', 'aContextFromRoute', 'aChooseSession', 'aResolveSource', 'aContextSnapshot', 'aMaterialOptions', 'aSuggestions', 'aBuildReply', 'aCandidateState', 'aCandidateEditFields', 'aUpdateCandidate', 'aPrepareProposal', 'aOpenBusinessAction', 'aViewModel'];
    const previous = Object.fromEntries(names.map(name => [name, D[name]])), openSaved = D.actions['k-open-assistant'];
    D.aOwnerObject = owner => intake(owner) ? safe(owner) && owner.id === D.state.workspace.id && draft(owner) ? D.state.workspace : null : previous.aOwnerObject(owner);
    D.aContextFromRoute = (route, options = {}) => {
      if (intake(options.owner)) return copy(options.owner);
      const target = D.ui.kContextTarget, saved = target?.kind === 'draft' && D.kKnowledgeDraft(target.key);
      if (!options.owner && !options.mode && route === 'knowledge' && D.ui.assistant && target?.workspaceId === D.state.workspace.id && saved && saved.values.operationId === target.operationId) return { kind: 'space', id: D.state.workspace.id, purpose: 'knowledge-intake', draftKey: target.key, operationId: target.operationId, basis: { kind: 'draft', revision: hash(saved.values) } };
      return previous.aContextFromRoute(route, options);
    };
    D.aChooseSession = (owner, options = {}) => { const session = previous.aChooseSession(owner, options); if (session && intake(owner) && !same(session.owner, owner)) { session.owner = copy(owner); D.aSave(); } return session; };
    D.aResolveSource = (ref, session) => {
      if (!intake(session?.owner)) return previous.aResolveSource(ref, session);
      if (ref?.kind === 'knowledge-draft') { const owner = session.owner, saved = safe(ref) && ref.id === owner.draftKey && ref.operationId === owner.operationId && draft(owner); return saved ? { ref: copy(ref), label: (saved.values.title || '知识接收稿') + ' · 未提交', state: 'ready', range: 'full', body: saved.values.content || '', draft: true } : { ref: copy(ref), label: '原知识接收稿', state: 'missing', range: 'metadata', reason: '原稿身份已变化或被丢弃，未读取其他稿。' }; }
      if (['asset', 'knowledge', 'delivery', 'case', 'goal'].includes(ref?.kind)) { const result = D.kReadSource(ref); return { ref: copy(ref), label: (result.title || '准确来源') + ' · v' + (ref.version || ref.deliveryVersion || '未知'), state: result.status === 'ready' ? 'ready' : result.status === 'foreign' ? 'foreign' : result.status === 'failed' ? 'unreadable' : 'missing', range: result.status === 'ready' ? result.metadata?.visibility || 'full' : 'metadata', ...(result.status === 'ready' ? { body: result.body } : { reason: result.reason || '原准确来源不可读。' }) }; }
      return previous.aResolveSource(ref, session);
    };
    D.aContextSnapshot = session => {
      if (!intake(session?.owner)) return previous.aContextSnapshot(session);
      const owner = copy(session.owner), saved = draft(owner), excluded = new Set(session.excludedSourceKeys || []), refs = [primary(owner), ...(session.materials || []).filter(safe).map(row => row.ref || row)], seen = new Set();
      const sources = refs.filter(ref => { const key = sourceKey(ref); if (excluded.has(key) || seen.has(key)) return false; seen.add(key); return true; }).map(ref => D.aResolveSource(ref, session));
      const main = sources.find(row => row.ref.kind === 'knowledge-draft' && row.state === 'ready');
      return { ok: !!saved && session.workspaceId === D.state.workspace.id, owner, label: main ? '知识接收稿 · ' + (saved.values.title || '未命名') : '原知识接收稿未提供', basis: copy(owner.basis), basisLabel: '未提交知识稿', asOf: D.aNow(), remoteAt: null, sources, missing: [...sources.filter(row => row.state !== 'ready').map(row => row.reason || row.label), ...(!main ? ['本轮未提供原知识稿，未读取其他正文。'] : [])], ...(main ? { body: main.body } : {}), facts: { kind: 'knowledge-draft', draftKey: owner.draftKey, operationId: owner.operationId, draftFingerprint: saved ? hash(saved.values) : null, baseline: saved?.values.id ? D.kBaseline(saved.values.id) : null, ...(main ? { title: saved.values.title || '', source: saved.values.source || '', scope: saved.values.scope || '', conditions: saved.values.conditions || '' } : {}) } };
    };
    D.aMaterialOptions = session => !intake(session?.owner) ? previous.aMaterialOptions(session) : [D.aResolveSource(primary(session.owner), session), ...(D.kSources() || []).map(row => D.aResolveSource(row.ref, session))];
    D.aSuggestions = session => !intake(session?.owner) ? previous.aSuggestions(session) : [{ label: '核对接收稿缺项', prompt: '请核对这份知识接收稿的来源和适用条件缺项。' }, { label: '准备整理稿', prompt: '请根据已提供正文准备知识整理草稿。' }];
    D.aBuildReply = (session, prompt, run = {}) => {
      if (!intake(session?.owner)) return previous.aBuildReply(session, prompt, run);
      const context = copy(run.context || D.aContextSnapshot(session)), question = String(prompt || ''), sources = context.sources || [];
      const reply = { text: '', citations: sources.filter(row => row.state === 'ready').map(row => copy(row.ref)), candidates: [], intents: [], readLog: sources.map(row => ({ kind: 'read', label: row.label, state: row.state, range: row.range, sourceRef: copy(row.ref), at: run.at || D.aNow() })) };
      const finish = text => { reply.text = text + '\n\n本地有限管理辅助演示，未调用真实Pi、模型或MCP。所看内容仍是未提交稿；不自动确认知识、授权、发布或执行专业工作。'; return reply; };
      if (!context.ok || !sources.some(row => row.ref.kind === 'knowledge-draft' && row.state === 'ready')) return finish('原知识稿已失效或未在本轮提供，问题保留，未读取其他稿。');
      const prepare = /准备|起草|整理.*稿|写.*稿|生成.*稿/.test(question) && !/[?？]|如何|怎么|是否|不要|无需|假设|如果/.test(question);
      if (prepare) { const candidate = { kind: 'k-intake-draft', title: '知识接收稿整理候选', target: copy(context.owner), baseline: copy(context.facts), sourceRefs: reply.citations.map(copy), fields: { title: context.facts.title || '', content: context.body || '', source: context.facts.source || '' }, mode: 'append', originalPrompt: question }; candidate.body = '# ' + (candidate.fields.title || '待命名知识') + '\n\n' + (candidate.fields.content || '待提供已确认正文；未以模型编造事实补齐。'); reply.candidates.push(candidate); return finish('已按原稿实际提供内容准备整理候选。来源、适用条件和缺失事实仍待核对；采用只返回这份原知识接收稿。'); }
      return finish('本次依据：' + context.label + '。\n\n来源说明：' + (context.facts.source || '未记录') + '\n适用范围：' + (context.facts.scope || '未记录') + '\n适用条件：' + (context.facts.conditions || '未记录') + '\n\n' + (context.body || '尚未填写已确认正文。') + '\n\n未知内容保留待补，不用今天、默认负责人或文件名替填。');
    };
    function stored(session, candidate) { const live = D.aSession(session?.id); if (!live) return null; for (const message of live.messages || []) { const found = (message.candidates || []).find(row => row.id === candidate?.id); if (found) return { live, current: found }; } return null; }
    function eligible(session, candidate) { const entry = stored(session, candidate), saved = candidate && draft(candidate.target); if (!entry || candidate.kind !== 'k-intake-draft' || entry.live.workspaceId !== D.state.workspace.id || !intake(entry.live.owner) || entry.live.owner.id !== D.state.workspace.id || !same(entry.live.owner, candidate.target) || !safe(candidate) || !saved || candidate.baseline?.draftKey !== candidate.target.draftKey || candidate.baseline?.operationId !== candidate.target.operationId || hash(saved.values) !== candidate.baseline?.draftFingerprint || !same(saved.values.id ? D.kBaseline(saved.values.id) : null, candidate.baseline?.baseline || null)) return { canApply: false, reason: '原知识稿或正式基准已有后来变化，原候选保留，未覆盖。' }; if (!['pending', 'failed', 'conflict'].includes(candidate.status || 'pending') || candidate.result?.status === 'draft') return { canApply: false, reason: '候选已采用或放弃。' }; const excluded = new Set(entry.live.excludedSourceKeys || []); if (!Array.isArray(candidate.sourceRefs) || !candidate.sourceRefs.some(ref => sourceKey(ref) === sourceKey(primary(candidate.target))) || candidate.sourceRefs.some(ref => excluded.has(sourceKey(ref)) || D.aResolveSource(ref, entry.live).state !== 'ready')) return { canApply: false, reason: '原稿/来源被排除或不可读，未越过本轮范围。' }; return { canApply: true }; }
    D.aCandidateState = (session, candidate) => candidate?.kind === 'k-intake-draft' ? eligible(session, candidate) : previous.aCandidateState(session, candidate);
    D.aCandidateEditFields = (session, candidate) => candidate?.kind !== 'k-intake-draft' ? previous.aCandidateEditFields(session, candidate) : eligible(session, candidate).canApply ? ['title', 'content', 'source'].map(name => ({ key: name, label: ({ title: '知识名称参考', content: '待确认正文', source: '来源说明' })[name], type: name === 'title' ? 'text' : 'textarea', value: candidate.fields[name] || '' })) : [];
    D.aUpdateCandidate = (session, candidate, changes, options = {}) => { if (candidate?.kind !== 'k-intake-draft') return previous.aUpdateCandidate(session, candidate, changes, options); const entry = stored(session, candidate), state = eligible(session, candidate); if (!entry || !state.canApply) return fail(state.reason || '原候选不可读。', 'conflict'); const current = entry.current, revision = Number(current.editRevision) || 0; if (options.expectedRevision != null && Number(options.expectedRevision) !== revision) return fail('候选已被修改，原输入保留。', 'conflict'); if (!changes || Object.entries(changes).some(([name, value]) => !['title', 'content', 'source', 'adoptionMode'].includes(name) || typeof value !== 'string') || changes.adoptionMode && !['append', 'replace'].includes(changes.adoptionMode)) return fail('只能编辑列出的候选文字，不能修改稿件身份、准确来源或基准。'); const backup = copy(current), sessionRevision = entry.live.revision; current.fields = { ...current.fields, ...Object.fromEntries(Object.entries(changes).filter(([name]) => name !== 'adoptionMode')) }; current.mode = changes.adoptionMode || current.mode; current.editRevision = revision + 1; current.body = '# ' + (current.fields.title || '待命名知识') + '\n\n' + current.fields.content; entry.live.revision++; if (!D.aSave()) { Object.keys(current).forEach(name => delete current[name]); Object.assign(current, backup); entry.live.revision = sessionRevision; return fail('候选保存失败，原候选还原，输入保留。'); } return { ok: true, status: 'pending', editRevision: current.editRevision, message: '仅修改候选，知识尚未正式接收。' }; };
    D.aPrepareProposal = (session, candidate) => { if (candidate?.kind !== 'k-intake-draft') return previous.aPrepareProposal(session, candidate); D.aCaptureComposer?.(); D.captureDrafts?.(); const entry = stored(session, candidate), current = entry?.current, state = current ? eligible(entry.live, current) : { canApply: false, reason: '原候选不属于本会话。' }; if (!state.canApply) return fail(state.reason, 'conflict'); return { ...D.kPrepareKnowledgeDraft({ key: current.target.draftKey, operationId: current.target.operationId, expectedDraftFingerprint: current.baseline.draftFingerprint, expectedBaseline: copy(current.baseline.baseline), prefill: { title: current.fields?.title, content: current.fields?.content, source: current.fields?.source, mode: current.mode || 'append' } }), target: copy(current.target) }; };
    D.aOpenBusinessAction = (session, intent) => intake(session?.owner) || intake(intent?.target) ? fail('接收稿的正式确认与提供仍由原K入口完成，助手没有直接业务写权。') : previous.aOpenBusinessAction(session, intent);
    D.aViewModel = () => { const view = previous.aViewModel(); for (const row of view.sessions || []) { const session = D.aSession(row.id); if (intake(session?.owner)) { row.label = '知识接收稿 · ' + (draft(session.owner)?.values.title || '未命名'); row.readable = !!draft(session.owner); } } return view; };
    D.actions['k-open-assistant'] = element => { const saved = element.dataset.draft === 'true' && D.kCaptureKnowledgeDraft(); if (!saved) return openSaved(element); const owner = { kind: 'space', id: D.state.workspace.id, purpose: 'knowledge-intake', draftKey: saved.key, operationId: saved.values.operationId, basis: { kind: 'draft', revision: hash(saved.values) } }; D.openAssistant('', undefined, { owner }); };
  };
})(window.Demo);
