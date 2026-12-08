(function (D) {
  'use strict';
  const copy = value => value == null ? value : structuredClone(value);
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const own = owner => owner?.kind === 'goal' && owner.purpose === 'goal-management';
  const kinds = new Set(['g-definition', 'g-observation', 'g-note', 'g-judgement', 'g-task-draft', 'g-case-draft']);
  const recordKinds = new Set(['observation', 'judgement', 'note', 'management', 'event']);
  const names = { observation: '实绩观察', judgement: '达成判断', note: '管理跟进', management: '跟踪管理', event: '业务事件' };
  const space = () => D.state.workspace.id;
  const safe = value => D.aSafeTree(value);
  const key = ref => D.aSourceKey(ref);
  const show = value => value == null || value === '' ? '未记录' : typeof value === 'string' || typeof value === 'number' ? String(value) : '见准确原记录';
  const failed = (message, status = 'failed', extra = {}) => ({ ok: false, status, message, ...extra });
  const scope = owner => own(owner) ? { kind: owner.kind, id: owner.id, purpose: owner.purpose, goalId: owner.goalId, goalVersion: owner.goalVersion, basis: copy(owner.basis), recordKind: owner.recordKind || null, recordId: owner.recordId || null } : null;
  const goalRef = (owner, version = owner.goalVersion) => ({ kind: 'goal', id: owner.goalId, version: Number(version), workspaceId: space() });
  const factRef = (owner, kind, id, version = owner.goalVersion) => ({ ...goalRef(owner, version), recordKind: kind, recordId: id });
  const sourceRef = ref => ref.kind === 'delivery' ? { kind: 'delivery', id: ref.id || ref.taskId, taskId: ref.taskId || ref.id, deliveryId: ref.deliveryId, deliveryVersion: ref.deliveryVersion ?? ref.version, workspaceId: ref.workspaceId || space() } : { ...copy(ref), workspaceId: ref.workspaceId || space() };
  function problem(owner) {
    if (!own(owner) || !safe(owner) || !owner.goalId || owner.id !== owner.goalId || !Number.isInteger(Number(owner.goalVersion)) || Number(owner.goalVersion) <= 0 || owner.basis?.kind !== 'saved' || Number(owner.basis.version) !== Number(owner.goalVersion)) return '原目标准确定义版尚未明确，未选择当前版或其他目标代替。';
    if (!!owner.recordId !== !!owner.recordKind || owner.recordKind && !recordKinds.has(owner.recordKind)) return '原准确记录的类型或身份未明确，未选择另一份事实补齐。';
    const state = D.gReadState(owner.goalId);
    return state.status === 'ready' ? '' : state.reason || '原目标当前不可读，原身份和问题保留。';
  }
  function definitionText(record) {
    return `目标名称：${show(record.title)}\n目标定义：${show(record.definition)}\n类型：${record.kind === 'qualitative' ? '定性' : record.kind === 'quantitative' ? '定量' : '未记录'}\n${record.kind === 'qualitative' ? '达成标准：' + show(record.criteria) : '衡量条件：' + ({ gte: '至少达到', lte: '不超过' })[record.direction] + ' ' + show(record.target) + ' ' + show(record.unit)}\n期间：${show(record.period)}\n范围：${show(record.scope)}\n口径：${show(record.caliber)}\n当时负责人：${show(record.owner)}\n目标确认来源：${show(record.source)}\n外部确认人：${show(record.externalConfirmedBy)}\n外部确认时间：${show(record.externalConfirmedAt)}\n本地接收人：${show(record.receivedBy)}\n本地接收时间：${show(record.receivedAt)}`.replace('衡量条件：undefined', '衡量条件：方向未记录');
  }
  function recordText(kind, record, effective) {
    const rows = [`记录类别：${names[kind] || '原准确记录'}`, `对照目标准确定义版：v${record.goalVersion ?? '未记录'}`];
    if (kind === 'observation') rows.push('实际数值：' + show(record.value), '实际观察：' + show(record.text), '观察截至：' + show(record.observedAt), '单位：' + show(record.unit), '期间：' + show(record.period), '范围：' + show(record.scope), '口径：' + show(record.caliber));
    else { rows.push('原记录内容：' + show(record.text || record.reason)); if (kind === 'judgement') rows.push('原记录判断：' + ({ met: '达成', 'not-met': '未达成', undetermined: '尚不能判断' })[record.conclusion], '判断人：' + show(record.judgedBy), '判断时间：' + show(record.judgedAt)); }
    rows.push('本记录来源：' + show(record.source), '本地记录人：' + show(record.recordedBy || record.actor), '本地记录时间：' + show(record.recordedAt || record.at));
    if (effective === false) rows.push('这份原记录已被更正或撤销，仅按原身份阅读，不作为新的当前事实。');
    return rows.join('\n').replace('原记录判断：undefined', '原记录判断：未记录');
  }
  function stored(session, candidate) {
    const live = D.aSession(session?.id);
    if (!live || live.workspaceId !== space() || !candidate?.id) return null;
    for (const message of live.messages || []) {
      const found = (message.candidates || []).find(row => row.id === candidate.id);
      if (found && safe(found)) return { session: live, candidate: found };
    }
    return null;
  }
  function editRows(candidate) {
    let rows;
    if (candidate.kind === 'g-definition') rows = [['reason', '接收或修订说明', 'textarea'], ...['title', 'definition', 'criteria'].filter(name => Object.hasOwn(candidate.fields || {}, name)).map(name => [name, ({ title: '目标名称参考', definition: '目标定义参考', criteria: '达成标准参考' })[name], name === 'title' ? 'text' : 'textarea'])];
    else if (candidate.kind === 'g-observation') rows = [...(candidate.goalKind === 'quantitative' && candidate.draftAction !== 'withdraw' ? [['value', '真实实绩数值（未知留空）', 'text']] : []), ...(candidate.draftAction !== 'withdraw' ? [['text', '实际观察说明（仅填写已知事实）', 'textarea'], ['observedAt', '实际观察时间（未知留空）', 'text'], ['source', '实绩来源说明', 'textarea']] : []), ...(candidate.draftAction !== 'record' ? [['reason', '更正或撤销原因', 'textarea']] : [])];
    else if (['g-note', 'g-judgement'].includes(candidate.kind)) rows = [['text', candidate.kind === 'g-judgement' ? '判断说明候选（结论仍在原表单确认）' : '跟进说明候选', 'textarea'], ['source', '来源说明', 'textarea'], ...(candidate.draftAction === 'correct' ? [['reason', '更正原因', 'textarea']] : [])];
    else if (candidate.kind === 'g-task-draft') rows = [['title', '外部任务名称', 'text'], ['content', '外部任务说明书', 'textarea'], ['summary', '工作摘要', 'textarea']];
    else rows = [['title', 'Case名称', 'text'], ['description', '事项背景', 'textarea'], ['expected', '预期结果', 'textarea']];
    return rows.map(([name, label, type]) => ({ key: name, label, type, value: String(candidate.fields?.[name] ?? '') }));
  }
  const bodyOf = candidate => editRows(candidate).map(row => '## ' + row.label + '\n\n' + (row.value || '（待提供真实内容，未替填）')).join('\n\n');

  D.gInstallAssistant = () => {
    if (D.gAssistantInstalled) return; D.gAssistantInstalled = true;
    const previous = Object.fromEntries(['aOwnerObject', 'aContextFromRoute', 'aChooseSession', 'aResolveSource', 'aContextSnapshot', 'aMaterialOptions', 'aSuggestions', 'aBuildReply', 'aCandidateState', 'aCandidateEditFields', 'aUpdateCandidate', 'aPrepareProposal', 'aOpenBusinessAction', 'aOpenSource', 'aViewModel'].map(name => [name, D[name]]));
    D.aOwnerObject = owner => {
      if (!own(owner)) return previous.aOwnerObject(owner);
      if (!safe(owner)) return null;
      const state = D.gReadState(owner.goalId || owner.id); return state.status === 'ready' ? state.goal : null;
    };
    D.aContextFromRoute = (route, options = {}) => {
      if (own(options.owner)) return copy(options.owner);
      if (options.goalId) return { kind: 'goal', id: options.goalId, purpose: 'goal-management', goalId: options.goalId, goalVersion: options.version ?? null, basis: { kind: 'saved', version: options.version ?? null }, ...(options.recordKind ? { recordKind: options.recordKind, recordId: options.recordId } : {}) };
      return previous.aContextFromRoute(route, options);
    };
    D.aChooseSession = (owner, options = {}) => {
      if (!own(owner)) return previous.aChooseSession(owner, options);
      const reason = problem(owner); if (reason) { D.error(reason); return null; }
      const session = previous.aChooseSession(owner, options);
      if (session && !same(scope(session.owner), scope(owner))) { session.owner = copy(owner); D.aSave(); }
      return session;
    };
    D.aResolveSource = (ref, session) => {
      if (!own(session?.owner) || !['goal', 'asset', 'delivery'].includes(ref?.kind)) return previous.aResolveSource(ref, session);
      if (ref.kind !== 'goal') {
        const original = ref.kind === 'delivery' ? { kind: 'delivery', id: ref.id || ref.taskId, deliveryId: ref.deliveryId, version: ref.deliveryVersion ?? ref.version, ...(ref.artifactId ? { artifactId: ref.artifactId } : {}), workspaceId: ref.workspaceId || space() } : { ...ref, id: ref.id || ref.assetId };
        const result = D.gReadSource(original);
        return { ref: copy(ref), label: (ref.kind === 'asset' ? '准确知识 · ' : '已接收成果 · ') + (result.title || '该版名称未记录') + ' · v' + (ref.deliveryVersion ?? ref.version ?? '未知'), state: result.status === 'ready' ? 'ready' : result.status === 'foreign' ? 'foreign' : result.status === 'failed' ? 'unreadable' : 'missing', range: result.status === 'ready' ? 'full' : 'metadata', ...(result.status === 'ready' ? { body: result.body } : { reason: result.reason || '原准确来源暂不可读，未用其他版本代替。' }) };
      }
      const id = ref.id || ref.goalId, version = Number(ref.version), base = { ref: copy(ref), label: '目标准确定义版 v' + (ref.version ?? '未知'), state: 'missing', range: 'metadata' };
      if (!safe(ref) || !id || !Number.isInteger(version) || version <= 0) return { ...base, state: !safe(ref) ? 'foreign' : 'missing', reason: '未能核对原目标准确身份，未回退当前定义。' };
      const definition = D.gVersion(id, version);
      if (definition.status !== 'ready') return { ...base, state: definition.status === 'foreign' ? 'foreign' : definition.status === 'failed' ? 'unreadable' : 'missing', reason: definition.reason || '准确定义未保存，未用当前版补齐。' };
      if (ref.recordId || ref.recordKind) {
        if (!ref.recordId || !recordKinds.has(ref.recordKind)) return { ...base, reason: '原记录类型与身份不完整，没有选另一份事实。' };
        const dto = D.gRecord(id, ref.recordKind, ref.recordId);
        if (dto.status !== 'ready' || Number(dto.goalVersion) !== version) return { ...base, state: dto.status === 'foreign' ? 'foreign' : dto.status === 'failed' ? 'unreadable' : 'missing', reason: dto.status === 'ready' ? '原事实不属于这份准确定义版，未改变归属。' : dto.reason || '原准确事实暂不可读，没有改用当前摘要。' };
        return { ...base, label: (names[ref.recordKind] || '原记录') + ' · ' + (definition.record.title || '该版名称未记录') + ' · 定义v' + version, state: 'ready', range: 'full', body: recordText(ref.recordKind, dto.record, dto.effective) };
      }
      return { ...base, label: '目标 · ' + (definition.record.title || '该版名称未记录') + ' · v' + version, state: 'ready', range: 'full', body: definitionText(definition.record), currentVersion: D.gBaseline(id)?.latestVersion ?? null };
    };

    D.aContextSnapshot = session => {
      if (!own(session?.owner)) return previous.aContextSnapshot(session);
      const owner = copy(session.owner), reason = problem(owner), readAt = D.aNow(), result = { ok: !reason && session.workspaceId === space(), owner, label: '目标 · 准确定义', basis: copy(owner.basis), basisLabel: '目标准确定义版 v' + (owner.goalVersion ?? '未知') + (owner.recordKind ? ' · 原' + (names[owner.recordKind] || '记录') : ''), asOf: readAt, remoteAt: null, sources: [], missing: [], facts: { kind: 'goal', goalId: owner.goalId, goalVersion: owner.goalVersion, readAt } };
      if (!result.ok) { result.missing.push(reason || '本对话不在当前空间。'); return result; }
      const primary = goalRef(owner), excluded = new Set(session.excludedSourceKeys || []), refs = [primary], exact = !excluded.has(key(primary)) && D.gVersion(owner.goalId, owner.goalVersion), detail = D.gDetail(owner.goalId, owner.goalVersion);
      result.facts.baseline = copy(D.gBaseline(owner.goalId));
      result.facts.current = { observedAt: readAt, latestVersion: detail.latestVersion ?? null, tracking: detail.tracking || 'unknown', archived: detail.archived, round: detail.round ?? null };
      result.facts.capabilities = copy(detail.capabilities || {});
      if (exact?.status === 'ready') {
        result.facts.record = copy(exact.record); delete result.facts.record.content;
        result.label = '目标 · ' + (exact.record.title || '该版名称未记录');
        for (const ref of exact.record.sourceRefs || []) refs.push(sourceRef(ref));
        if (exact.record.strategyRef?.id && exact.record.strategyRef.version != null) refs.push({ kind: 'strategy', id: exact.record.strategyRef.id, version: exact.record.strategyRef.version, workspaceId: space() });
      }
      if (owner.recordId) {
        refs.push(factRef(owner, owner.recordKind, owner.recordId));
        const selected = D.gRecord(owner.goalId, owner.recordKind, owner.recordId);
        if (selected.status === 'ready' && Number(selected.goalVersion) === Number(owner.goalVersion)) {
          result.facts.selectedRecord = { kind: owner.recordKind, id: owner.recordId, record: copy(selected.record), effective: selected.effective };
          for (const ref of selected.record.sourceRefs || []) refs.push(sourceRef(ref));
          for (const evidence of selected.record.evidenceRefs || []) if (evidence.kind === 'observation' && evidence.goalId === owner.goalId && Number(evidence.goalVersion) === Number(owner.goalVersion)) refs.push(factRef(owner, 'observation', evidence.id));
        }
        result.facts.summary = { status: 'not-selected', reason: '本次锚定原准确记录，未用另一份当前摘要代替。' };
      } else {
        const summary = D.gSummary(owner.goalId, owner.goalVersion); result.facts.summary = copy(summary);
        const summaryId = summary.recordId || summary.observation?.id;
        if (summary.status === 'ready' && summaryId) { result.facts.summary.recordId = summaryId; refs.push(factRef(owner, 'observation', summaryId)); }
        const judgement = detail.latestJudgement;
        const record = judgement?.record || judgement;
        if (record?.id && Number(record.goalVersion) === Number(owner.goalVersion)) refs.push(factRef(owner, 'judgement', record.id));
      }
      refs.push(...(session.materials || []).filter(safe).map(row => row.ref || row));
      const seen = new Set(); result.sources = refs.filter(ref => { const identity = key(ref); if (excluded.has(identity) || seen.has(identity)) return false; seen.add(identity); return true; }).map(ref => D.aResolveSource(ref, session));
      result.sources.filter(row => row.state !== 'ready').forEach(row => result.missing.push(row.label + '：' + (row.reason || '准确内容待核对')));
      const included = ref => result.sources.some(row => key(row.ref) === key(ref) && row.state === 'ready');
      const ownSource = result.sources.find(row => key(row.ref) === key(primary) && row.state === 'ready');
      if (ownSource) result.body = ownSource.body;
      else { delete result.facts.record; result.label = '目标 · 原准确定义未提供'; if (excluded.has(key(primary))) result.missing.push('本次排除了原准确定义及其正式元数据，没有借当前字段补入。'); }
      if (result.facts.selectedRecord && !included(factRef(owner, owner.recordKind, owner.recordId))) delete result.facts.selectedRecord;
      if (result.facts.summary?.recordId && !included(factRef(owner, 'observation', result.facts.summary.recordId))) result.facts.summary = { status: 'not-provided', reason: '该摘要的原观察未在本轮获准范围内提供，未展示缓存实绩。' };
      result.facts.observationRefs = result.sources.filter(row => row.state === 'ready' && row.ref.kind === 'goal' && row.ref.id === owner.goalId && row.ref.recordKind === 'observation' && Number(row.ref.version) === Number(owner.goalVersion)).map(row => ({ kind: 'observation', id: row.ref.recordId, goalId: owner.goalId, goalVersion: Number(owner.goalVersion) }));
      result.facts.excludedSourceCount = excluded.size;
      return result;
    };
    D.aMaterialOptions = session => {
      if (!own(session?.owner)) return previous.aMaterialOptions(session);
      if (problem(session.owner)) return [];
      const refs = D.aContextSnapshot({ ...session, excludedSourceKeys: [] }).sources.map(row => row.ref);
      D.gKnownVersions(session.owner.goalId).forEach(version => refs.push(goalRef(session.owner, version)));
      const history = D.gHistory(session.owner.goalId);
      if (['ready', 'partial'].includes(history.sections?.observations?.status)) for (const dto of history.observations || []) if (dto.status === 'ready' && dto.recordId && dto.goalVersion != null) refs.push(factRef(session.owner, 'observation', dto.recordId, dto.goalVersion));
      (D.gSources() || []).forEach(row => refs.push(sourceRef(row.ref)));
      const seen = new Set(); return refs.filter(ref => { const identity = key(ref); if (seen.has(identity)) return false; seen.add(identity); return true; }).map(ref => D.aResolveSource(ref, session));
    };
    D.aSuggestions = session => !own(session?.owner) ? previous.aSuggestions(session) : [
      { label: '解释目标与实绩', prompt: '请解释当前目标准确定义、观察、判断与结束跟踪的区别。' },
      { label: '核对来源与未知', prompt: '请整理本轮准确目标资料与未知项。' },
      { label: '准备跟进说明', prompt: '请准备这项目标的跟进说明草稿。' },
      { label: '准备外部分析任务', prompt: '请基于这份准确定义和获准观察准备外部分析任务草稿。' }
    ];

    D.aBuildReply = (session, prompt, run = {}) => {
      if (!own(session?.owner)) return previous.aBuildReply(session, prompt, run);
      const question = String(prompt || '').trim(), context = copy(run.context || D.aContextSnapshot(session)), owner = copy(context.owner || session.owner), sources = context.sources || [], facts = context.facts || {}, record = facts.record;
      const reply = { text: '', citations: sources.filter(row => ['ready', 'partial'].includes(row.state)).map(row => copy(row.ref)), candidates: [], intents: [], readLog: sources.map(row => ({ kind: 'read', label: row.label, state: row.state, range: row.range, sourceRef: copy(row.ref), at: run.at || D.aNow(), note: row.reason || '本轮获准的准确本地资料；有限模拟读取。' })) };
      const finish = value => { reply.text = value + ((context.missing || []).length ? '\n\n**未知/缺失**\n' + context.missing.map(row => '- ' + row).join('\n') : '') + '\n\n以上为本地示例与有限规则模拟，未调用真实Pi、模型或外部服务。目标制定、测算和专业分析在外部完成；候选只进入原稿，正式记录以原G/Case/Task入口为准。'; return reply; };
      if (!context.ok) return finish('原目标或准确依据当前不可读，问题仍保留，没有改用当前版或另一个目标。');
      const current = facts.current || {}, version = owner.goalVersion, selected = facts.selectedRecord;
      const summary = facts.summary || {}, summaryText = summary.status === 'ready' && summary.observation ? `这版匹配的${summary.manual ? '人工指定' : '当前'}实绩：${summary.observation.kind === 'qualitative' ? show(summary.observation.text) : show(summary.observation.value) + ' ' + show(summary.observation.unit)}；观察截至${show(summary.observation.observedAt)}，实绩来源${show(summary.observation.source)}。数值条件是否满足与达成判断、结束跟踪分开。` : '这版实绩摘要：' + (({ none: '尚无匹配实绩', conflict: '存在冲突待核对', incomparable: '口径或期间不足，不能确定对照', 'not-selected': '本次讨论原指定记录', 'not-provided': '原观察未提供', foreign: '原记录不可访问', failed: '读取失败', missing: '准确记录缺失' })[summary.status] || '尚无可核对摘要') + (summary.reason ? '；' + summary.reason : '') + '。';
      const stateText = `本次依据：${context.label} · 定义v${version}${owner.recordKind ? ' · 原' + names[owner.recordKind] : ''}。\n\n本轮另核对的当前状态：最新定义${current.latestVersion == null ? '未知' : 'v' + current.latestVersion}，${current.tracking === 'active' ? '跟踪中' : current.tracking === 'ended' ? '已结束' : '跟踪状态待核对'}，${current.archived == null ? '归档状态待核对' : current.archived ? '已归档' : '未归档'}。当前状态不覆盖原定义、原观察或结束时依据。\n\n${selected ? recordText(selected.kind, selected.record, selected.effective) : summaryText}`;
      const isQuestion = /[?？]|如何|怎么|为什么|解释|能否|是否|什么意思|是什么|区别|只想知道操作/.test(question);
      const prepare = !isQuestion && /准备|起草|拟一|写一|编写|整理.*稿|新建|创建|生成|拆解/.test(question) && !/不要|无需|不需要|别(?:再|帮|替|给|准备|生成)|假设|如果|要不要/.test(question);
      const make = (kind, title, fields, extra = {}) => { const candidate = { kind, title, target: copy(owner), baseline: copy(facts.baseline), sourceRefs: sources.filter(row => ['ready', 'partial'].includes(row.state)).map(row => copy(row.ref)), fields, mode: 'append', originalPrompt: String(prompt || ''), goalKind: record?.kind, ...extra }; candidate.body = bodyOf(candidate); return candidate; };
      if (prepare) {
        if (!record || !context.body) return finish('本轮没有提供原准确定义，不能据此准备目标内容。请恢复准确来源或明确选择可读版；未借当前定义补齐。');
        if (owner.recordId && !selected) return finish('本次明确选择的原准确记录缺失、不可读或已排除，不能据此准备候选。请恢复原记录或重新明确选择；没有改用当前摘要或另一观察。');
        const correction = /纠错|更正|纠正/.test(question), withdraw = /撤销/.test(question);
        if (/任务|task|外发|测算|专业分析|归因|预测|目标制定|专业复盘/i.test(question)) {
          const title = '外部工作：' + (record.title || '所选目标') + ' · 定义v' + version;
          reply.candidates.push(make('g-task-draft', '目标相关外部Task草稿', { title, content: `# ${title}\n\n## 本次要求\n${question}\n\n## 明确背景与输入\n参考所选目标准确定义v${version}，以及本次明确提供的原观察。Goal/观察文本由原B输入快照保留准确来源；没有自动造知识资产或把普通链接当可信材料。\n\n## 交付要求\n请由外部执行者提供专业成果、证据、口径、适用范围和限制；未知项单列，不把任务完成直接当目标达成。\n\n保存前在原Task表单选择唯一主Case，项目按需。保存与外发分别确认。`, summary: question, observationRefs: copy(facts.observationRefs || []) }));
          return finish('已准备外部Task说明书候选，锁定所看准确定义与本轮实际提供的观察。采用只进入原Task未提交稿，仍需选择主Case；没有生成知识、保存Task、外发或在G内执行专业分析。');
        }
        if (/case|事项草稿/i.test(question)) {
          reply.candidates.push(make('g-case-draft', '目标准确参考的Case草稿', { title: '推进事项：' + (record.title || '所选目标'), description: '本次要求：' + question + '\n\n参考目标准确定义v' + version + '；是否作为可选主目标仍由原创建表单明确选择。', expected: '请明确本事项预期结果与核对依据，不以Task完成率替代目标达成判断。' }));
          return finish('已准备Case内容候选。采用只进原创建稿，预填这份目标准确参考并保留可选主目标选择；未自动创建工作、补造战略或项目。');
        }
        if (/判断|结论|评估意见/.test(question)) {
          if (correction && (!selected || selected.kind !== 'judgement')) return finish('请先明确选择要更正的原判断记录；未选择最新判断代替。');
          const evidenceRefs = copy(facts.observationRefs || []);
          reply.candidates.push(make('g-judgement', '达成判断说明候选', { text: '待核对的判断说明：' + question + '\n\n结论、判断来源及真实人员/时间请在原判断表单明确；本候选不根据数值越线作达成判断。', source: '', ...(correction ? { reason: question } : {}) }, { draftAction: correction ? 'correct' : 'record', evidenceRefs }));
          return finish('已准备判断说明稿，并锁定本轮实际提供的同版观察证据。未填写达成结论、外部判断人或判断时间；采用只进原判断表单，记录判断也不自动结束目标。');
        }
        if (/实绩|观察|补录|观测/.test(question)) {
          if ((correction || withdraw) && (!selected || selected.kind !== 'observation')) return finish('更正或撤销需要明确原观察记录及其准确目标版；没有用当前摘要或其他事实替代。');
          if ((correction || withdraw) && selected.effective === false) return finish('原观察已被更正或撤销，原件保留；请从有效的准确后续记录继续，未从旧分支重复更正。');
          const action = withdraw ? 'withdraw' : correction ? 'correct' : 'record';
          reply.candidates.push(make('g-observation', action === 'record' ? '实绩观察未提交稿' : '原观察更正或撤销说明稿', { ...(action !== 'withdraw' ? { text: '', source: '', observedAt: '', ...(record.kind === 'quantitative' ? { value: '' } : {}) } : {}), ...(action !== 'record' ? { reason: question } : {}) }, { draftAction: action }));
          return finish('已准备原准确定义版下的观察稿。实际数值、观察说明、截至时间和来源保持待提供；没有以0、今天或旧摘要替填。采用只打开原实绩表单，迟到事实和结束后补录沿G原规则。');
        }
        if (/定义|修订|接收|新周期|下期|下一期|新目标/.test(question)) {
          const fresh = /新周期|下期|下一期|新建.*目标|新目标/.test(question);
          if (!fresh && current.tracking === 'ended') return finish('目标已结束，修订定义须先明确恢复或准备新目标；原版迟到观察、纠错和跟进仍可沿原入口保留。');
          const fields = { reason: question + '\n\n待核对正式定义、来源及真实确认信息；本说明不表示已接收。' };
          if (fresh && /参考|沿用.*标准/.test(question)) for (const name of ['title', 'kind', 'definition', 'criteria', 'direction', 'target', 'unit', 'scope', 'caliber']) if (record[name] != null) fields[name] = copy(record[name]);
          if (fresh) { fields.period = ''; fields.externalConfirmedBy = ''; fields.externalConfirmedAt = ''; }
          reply.candidates.push(make('g-definition', fresh ? '新周期目标接收稿' : '目标准确定义修订说明稿', fields, { draftAction: fresh ? 'new' : 'revise', ...(fresh ? { priorGoalRef: { id: owner.goalId, version: Number(version) } } : {}) }));
          return finish(fresh ? '已准备全新目标接收候选，原目标仅作为上期准确来源。新期间、外部确认人时留空，旧实绩和判断不复制；采用只进原新建接收稿，不建立目标树。' : '已准备目标准确定义的修订说明候选。采用只进原G接收稿，基于所选准确版；名称、标准或口径等正式变更及接收仍由原表单明确完成，不增加直接属性写权。');
        }
        if (correction && (!selected || selected.kind !== 'note')) return finish('请先明确要更正的原管理跟进记录，未使用另一份说明替代。');
        reply.candidates.push(make('g-note', '管理跟进说明草稿', { text: '本次跟进：' + question + '\n\n尚需核对的事实、依据与后续事项单列，不混作实绩或达成结论。', source: '', ...(correction ? { reason: question } : {}) }, { draftAction: correction ? 'correct' : 'record' }));
        return finish('已准备简短跟进说明候选，无需新数值。采用只进原跟进表单；未修改定义、写实绩、作达成判断或结束跟踪。');
      }
      if (/比较|差异|变化/.test(question)) {
        if (/实绩|观察|观测/.test(question)) {
          const refs = sources.filter(row => row.state === 'ready' && row.ref.kind === 'goal' && row.ref.id === owner.goalId && row.ref.recordKind === 'observation').map(row => row.ref);
          if (refs.length !== 2) return finish('请在资料范围明确选择要比较的两份准确观察。本轮有' + refs.length + '份可读观察，未自动取前两条或把当前摘要补成另一份。可以跨版并列事实，但不据此自动换算或作趋势结论。');
          const comparison = D.gCompareObservations(owner.goalId, refs[0].recordId, refs[1].recordId);
          if (!comparison.canCompare) return finish(comparison.reason || '两份原准确观察暂不可读，不能比较，未换用其他事实。');
          const changes = (comparison.fields || []).filter(row => !same(row.before, row.after)).map(row => '- ' + row.label + '：' + (['sourceRefs', 'evidenceRefs'].includes(row.key) ? '准确来源不同，请回看原记录' : show(row.before) + ' → ' + show(row.after)));
          return finish('**两份准确观察并列**\n' + (changes.join('\n') || '可读原记录字段未发现差异。') + '\n\n' + (comparison.comparable ? '原服务标记口径可对照；本轮仍不自动计算专业趋势、归因或业务达成。' : '原定义版、期间或口径不可直接对照，只并列各自原值，不强算差额。') + (comparison.reason ? '\n' + comparison.reason : ''));
        }
        const versions = [...new Set([...question.matchAll(/(?:v\s*|第\s*)(\d+)\s*(?:版)?/gi)].map(row => Number(row[1])))];
        if (/最新/.test(question) && current.latestVersion != null) versions.push(Number(version), Number(current.latestVersion));
        if (/上一版/.test(question) && Number(version) > 1) versions.push(Number(version), Number(version) - 1);
        const selectedVersions = [...new Set(versions)]; if (selectedVersions.length === 1 && selectedVersions[0] !== Number(version)) selectedVersions.unshift(Number(version));
        if (selectedVersions.length < 2) return finish(stateText + '\n\n请明确比较的两份准确定义版，例如v1与v2；若要比较两份实绩，先在原实绩历史明确选择两记录。未拿最新实绩替原事实，也不自动计算趋势或评分。');
        const refs = selectedVersions.slice(0, 2).map(v => goalRef(owner, v)), exclusions = new Set(session.excludedSourceKeys || []);
        if (refs.some(ref => exclusions.has(key(ref)))) return finish('指定比较定义已被本会话排除，未越过资料范围读取。');
        const rows = refs.map(ref => D.aResolveSource(ref, session));
        for (const row of rows) if (row.state === 'ready' && !reply.citations.some(ref => key(ref) === key(row.ref))) { reply.citations.push(copy(row.ref)); reply.readLog.push({ kind: 'read', label: row.label, state: row.state, range: row.range, sourceRef: copy(row.ref), at: run.at || D.aNow(), note: '本轮明确指定的准确比较版。' }); }
        if (rows.some(row => row.state !== 'ready')) return finish('两份准确定义中有原记录缺失、无权或失败，不能完整比较；原身份保留，未借当前字段补齐。\n\n' + rows.map(row => '- ' + row.label + '：' + (row.state === 'ready' ? '准确可读' : row.reason)).join('\n'));
        const comparison = D.gCompare(owner.goalId, selectedVersions[0], selectedVersions[1]);
        if (!comparison.canCompare) return finish(comparison.reason || '两准确版当前不可比较。');
        const changes = (comparison.fields || []).filter(row => !same(row.before, row.after)).map(row => '- ' + row.label + '：' + (['sourceRefs', 'strategyRef', 'priorGoalRef'].includes(row.key) ? '准确来源或关系有变化，请查看两原版' : show(row.before) + ' → ' + show(row.after)));
        return finish(`**准确定义比较：v${selectedVersions[0]} → v${selectedVersions[1]}**\n${changes.join('\n') || '可读定义字段未发现变化。'}\n\n只整理实际字段与标准差异，不作专业优劣评分。旧观察与判断仍归原定义，新版没有匹配实绩时不能套用旧汇总。`);
      }
      if (/来源|资料|引用|读了什么/.test(question)) return finish(stateText + '\n\n**本轮资料范围**\n' + (sources.map(row => '- ' + row.label + '：' + ({ ready: '准确可读', partial: '部分可读', missing: '准确来源缺失', foreign: '不在可读范围', unreadable: '读取失败', 'not-received': '尚未接收' })[row.state] + '，' + ({ full: '全文', excerpt: '节选', summary: '摘要', metadata: '仅元数据' })[row.range]).join('\n') || '没有提供准确正文。') + '\n\n目标是本地业务对象；临时材料和来源引用不自动建立知识资产、云发布或外部权限。');
      if (/关闭|停止助手|取消辅助/.test(question)) return finish('关闭只隐藏同一助手面板，不授权提交任何候选。停止只针对本轮辅助；已保存业务事实不回滚，目标结束、Task外部停止及Case结束各沿原业务入口。');
      if (/关联|战略|case|主目标/i.test(question)) return finish(stateText + '\n\n战略与主目标均可选；关系随准确定义版冻结，旧版缺关系就保未知。Case主目标与额外参考分开，G只提供准确目录，调整回原C08；Goal换版不升级原Case/Task/B/E引用，不把关联数量当目标贡献率。');
      if (/定义|观察|实绩|判断|结束|归档|恢复|解释|如何|怎么|区别/.test(question)) return finish(stateText + '\n\n定义记录要达到什么；观察记录实际发生了什么；判断记录已有人工或外部评估结论；结束只明确停止本轮跟踪。四者分别保留准确版和来源，不因数值越线自动判断或结束。新版定义不继承旧版实绩，归档只收起，取消归档不自动恢复跟踪；结束后迟到事实与纠错仍保原依据。');
      return finish(stateText + (record ? '\n\n**所选定义原文**\n' + show(record.definition) + (record.kind === 'qualitative' ? '\n标准：' + show(record.criteria) : '\n方向：' + (({ gte: '至少达到', lte: '不超过' })[record.direction] || '未记录') + '；阈值：' + show(record.target) + ' ' + show(record.unit)) : '\n\n原准确定义未提供，未用当前名称、负责人或口径补齐。') + '\n\n可继续自由追问，或明确准备接收、观察、判断、跟进及外部Task草稿。');
    };

    function eligible(session, candidate) {
      const live = D.aSession(session?.id);
      if (!live || live.workspaceId !== space() || !kinds.has(candidate?.kind) || !safe(candidate) || !same(scope(live.owner), scope(candidate.target))) return { canApply: false, reason: '后来明确选择的目标版或原记录与候选不同；原内容保留，未重新绑定。' };
      if (!['pending', 'conflict', 'failed'].includes(candidate.status || 'pending') || ['draft', 'saved'].includes(candidate.result?.status)) return { canApply: false, reason: '候选已经采用或放弃，请到原稿继续，未重复采用。' };
      const reason = problem(candidate.target); if (reason) return { canApply: false, reason };
      const baseline = D.gBaseline(candidate.target.goalId); if (!baseline || !same(baseline, candidate.baseline)) return { canApply: false, reason: '目标管理基准或父记录状态已有变化；原候选和后来输入均保留，请重新核对。' };
      if (candidate.kind === 'g-definition' && candidate.draftAction === 'new' && !same(candidate.priorGoalRef, { id: candidate.target.goalId, version: Number(candidate.target.goalVersion) })) return { canApply: false, reason: '新目标稿的上期准确来源与原候选不同，未重新绑定。' };
      const refs = candidate.sourceRefs || [], primary = goalRef(candidate.target), exclusions = new Set(live.excludedSourceKeys || []);
      if (!refs.some(ref => key(ref) === key(primary))) return { canApply: false, reason: '候选缺少原准确定义来源，未补当前版。' };
      if (candidate.target.recordId) {
        const originalRef = factRef(candidate.target, candidate.target.recordKind, candidate.target.recordId);
        if (!refs.some(ref => key(ref) === key(originalRef)) || D.aResolveSource(originalRef, live).state !== 'ready') return { canApply: false, reason: '候选所锚定的原准确记录未提供或不可读，未用另一观察或摘要补齐。' };
      }
      for (const ref of refs) if (!safe(ref) || exclusions.has(key(ref)) || !['ready', 'partial'].includes(D.aResolveSource(ref, live).state)) return { canApply: false, reason: '原准确来源已排除或不可读，没有换用其他事实或定义。' };
      const owner = candidate.target, detail = D.gDetail(owner.goalId, owner.goalVersion), work = ['g-task-draft', 'g-case-draft'].includes(candidate.kind);
      if (!work && (D.state.profile?.readOnly || D.state.profile?.permissions?.goalWrite === false || D.state.permissions?.goalWrite === false || D.state.goalSimulation?.unauthorized || D.state.goalSimulation?.permissionDenied)) return { canApply: false, reason: '当前仅可读Goal，候选保留，未借助手写入原业务。' };
      if (candidate.kind === 'g-definition' && candidate.draftAction !== 'new' && !detail.capabilities?.canRevise || candidate.kind === 'g-observation' && !detail.capabilities?.canObserve || ['g-note', 'g-judgement'].includes(candidate.kind) && !detail.capabilities?.canFollowup) return { canApply: false, reason: '原目标当前不允许此管理入口；结束后事实补录沿原规则，修定义须先恢复。' };
      if (['correct', 'withdraw'].includes(candidate.draftAction)) {
        const kind = candidate.kind === 'g-observation' ? 'observation' : candidate.kind === 'g-judgement' ? 'judgement' : 'note';
        const original = owner.recordKind === kind && owner.recordId && D.gRecord(owner.goalId, kind, owner.recordId);
        if (!original || original.status !== 'ready' || original.effective === false || Number(original.goalVersion) !== Number(owner.goalVersion)) return { canApply: false, reason: '原待更正记录的准确身份、有效状态或定义版已变化，未从旧分支另造事实。' };
      }
      for (const evidence of [...(candidate.evidenceRefs || []), ...(candidate.fields?.observationRefs || [])]) {
        const ref = factRef(owner, 'observation', evidence.id);
        if (evidence.kind !== 'observation' || evidence.goalId !== owner.goalId || Number(evidence.goalVersion) !== Number(owner.goalVersion) || !refs.some(row => key(row) === key(ref)) || D.aResolveSource(ref, live).state !== 'ready') return { canApply: false, reason: '原观察证据未在候选准确范围内，未换用当前摘要补齐。' };
      }
      return { canApply: true };
    }
    D.aCandidateState = (session, candidate) => !kinds.has(candidate?.kind) ? previous.aCandidateState(session, candidate) : eligible(session, candidate);
    D.aCandidateEditFields = (session, candidate) => {
      if (!kinds.has(candidate?.kind)) return previous.aCandidateEditFields(session, candidate);
      const entry = stored(session, candidate); return entry && eligible(entry.session, entry.candidate).canApply ? editRows(entry.candidate) : [];
    };
    D.aUpdateCandidate = (session, candidate, changes, { expectedRevision } = {}) => {
      if (!kinds.has(candidate?.kind)) return previous.aUpdateCandidate(session, candidate, changes, { expectedRevision });
      const entry = stored(session, candidate); if (!entry) return failed('原候选不属于本对话，未改其他内容。');
      const live = entry.session, current = entry.candidate, state = eligible(live, current); if (!state.canApply) return failed(state.reason, 'conflict');
      const revision = Number(current.editRevision) || 0;
      if (expectedRevision != null && (!Number.isInteger(expectedRevision) || revision !== expectedRevision)) return failed('候选已有后来修改，原候选和本次输入保留。', 'conflict');
      const rows = editRows(current), allowed = new Set([...rows.map(row => row.key), 'adoptionMode']);
      if (!changes || typeof changes !== 'object' || Array.isArray(changes) || Object.entries(changes).some(([name, value]) => !allowed.has(name) || typeof value !== 'string')) return failed('只能修改列出的内容；目标、原事实、准确版、基准、来源、证据及正式确认意图不可修改。');
      if (changes.adoptionMode && !['append', 'replace'].includes(changes.adoptionMode)) return failed('请选择追加或替换的原稿方式。');
      if (Object.hasOwn(changes, 'value') && changes.value.trim() && !Number.isFinite(Number(changes.value))) return failed('实绩数值需为真实有限数值，未知可留空；未自动转为0。');
      const before = Object.fromEntries(rows.map(row => [row.key, row.value])), after = { ...before, ...Object.fromEntries(Object.entries(changes).filter(([name]) => name !== 'adoptionMode')) }, modeBefore = current.mode || 'append', modeAfter = changes.adoptionMode || modeBefore, changedFields = rows.filter(row => before[row.key] !== after[row.key]).map(row => row.key);
      if (modeBefore !== modeAfter) changedFields.push('adoptionMode');
      if (!changedFields.length) return { ok: true, status: 'pending', editRevision: revision, changedFields, message: '候选未变化，可沿原准确基准继续采用到原稿。' };
      const backup = copy(current), priorAt = live.updatedAt, priorRevision = live.revision, at = D.aNow();
      current.fields = { ...current.fields, ...after }; current.mode = modeAfter; current.body = bodyOf(current);
      current.edits ??= []; current.edits.push({ id: D.aUid('candidate-edit'), at, actor: D.state.profile?.name || '原操作者未知', before, after: copy(after), modeBefore, modeAfter, previousResult: copy(current.result || null) });
      current.editRevision = revision + 1; current.status = 'pending'; delete current.result; live.updatedAt = at; live.revision = (Number(live.revision) || 0) + 1;
      if (!D.aSave()) { for (const name of Object.keys(current)) delete current[name]; Object.assign(current, backup); live.updatedAt = priorAt; live.revision = priorRevision; return failed('候选修改保存失败，原候选已还原；编辑输入保留，未采用或写业务。'); }
      return { ok: true, status: 'pending', editRevision: current.editRevision, changedFields, message: '仅候选内容已修改并保留编辑轨迹；原问题与准确依据保持原样，尚未提交G业务。' };
    };
    D.aPrepareProposal = (session, candidate) => {
      if (!kinds.has(candidate?.kind)) return previous.aPrepareProposal(session, candidate);
      const entry = stored(session, candidate); if (!entry) return failed('原G候选不在本对话中，未打开其他稿。');
      const current = entry.candidate, state = eligible(entry.session, current); if (!state.canApply) return failed(state.reason, 'conflict', { target: copy(current.target) });
      D.aCaptureComposer?.(); D.captureDrafts?.();
      const owner = current.target, fields = copy(current.fields), mode = current.mode || 'append'; let result;
      if (current.kind === 'g-definition') result = D.gOpenReceive(current.draftAction === 'new' ? { prefill: { ...fields, priorGoalRef: copy(current.priorGoalRef), period: '', externalConfirmedBy: '', externalConfirmedAt: '', mode } } : { id: owner.goalId, basedOnVersion: Number(owner.goalVersion), prefill: { ...fields, mode } });
      else if (current.kind === 'g-observation') result = D.gOpenObservation({ id: owner.goalId, goalVersion: Number(owner.goalVersion), action: current.draftAction || 'record', ...(['correct', 'withdraw'].includes(current.draftAction) ? { recordId: owner.recordId } : {}), prefill: { ...fields, mode } });
      else if (['g-note', 'g-judgement'].includes(current.kind)) result = D.gOpenFollowup({ id: owner.goalId, goalVersion: Number(owner.goalVersion), kind: current.kind === 'g-note' ? 'note' : 'judgement', ...(current.draftAction === 'correct' ? { recordId: owner.recordId } : {}), prefill: { ...fields, ...(current.kind === 'g-judgement' ? { evidenceRefs: copy(current.evidenceRefs || []) } : {}), mode } });
      else result = D.gPrepareWork({ kind: current.kind === 'g-task-draft' ? 'task' : 'case', goalId: owner.goalId, version: Number(owner.goalVersion), fields, mode });
      if (!result || typeof result.ok !== 'boolean') return failed('原业务草稿入口未返回可核对结果，原候选与输入保留，未声称成功。');
      return { ...result, target: copy(owner), message: result.message || (result.ok ? '仅准备原业务未提交稿，正式记录、结束或外发仍需原入口明确完成。' : '本次未准备成功，原候选与已有输入保留。') };
    };
    D.aOpenBusinessAction = (session, intent) => own(intent?.target) ? failed('Goal正式变更须在原G入口确认，助手未增加直接写属性、自动判断或结束权。') : previous.aOpenBusinessAction(session, intent);
    D.aOpenSource = (ref, session) => {
      if (!own(session?.owner) || ref?.kind !== 'goal') return previous.aOpenSource(ref, session);
      const row = D.aResolveSource(ref, session);
      if (row.state !== 'ready') return D.showDetail('原目标准确来源暂不可读', '<p>' + D.h(row.reason || '原记录不可读，未用当前版替代。') + '</p>');
      return ref.recordId ? D.gOpenRecord(ref.id, ref.recordKind, ref.recordId) : D.gOpenExact(ref.id, Number(ref.version));
    };
    D.aViewModel = () => {
      const view = previous.aViewModel();
      const label = owner => { const reason = problem(owner), exact = !reason && D.gVersion(owner.goalId, owner.goalVersion); return reason || exact.status !== 'ready' ? '原目标准确定义版暂不可读' : '目标 · ' + (exact.record.title || '该版名称未记录') + ' · v' + owner.goalVersion + (owner.recordKind ? ' · 原' + names[owner.recordKind] : ''); };
      for (const row of view.sessions || []) { const session = D.aSession(row.id); if (own(session?.owner)) { row.label = label(session.owner); row.readable = !problem(session.owner); } }
      const session = D.aSession(view.session?.id); if (!view.session || !own(session?.owner)) return view;
      for (const message of view.session.messages || []) {
        for (const candidate of message.candidates || []) if (kinds.has(candidate.kind)) candidate.targetLabel = label(candidate.target);
        const raw = session.messages.find(row => row.id === message.id);
        message.receipts = (message.receipts || []).map(receipt => { const source = raw?.receipts?.find(row => row.operationId === receipt.operationId); if (!own(source?.target)) return receipt; const check = !problem(source.target) && D.aResolveSource(goalRef(source.target), session); return check?.state === 'ready' ? { ...copy(source), targetLabel: label(source.target) } : receipt; });
      }
      return view;
    };
  };
})(window.Demo);
