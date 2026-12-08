(function (D) {
  'use strict';
  const own = (v, key) => Object.prototype.hasOwnProperty.call(v || {}, key);
  const copy = v => v == null ? v : structuredClone(v);
  const str = v => typeof v === 'string' ? v : '';
  const clean = v => typeof v === 'string' && v.trim() ? v.trim() : null;
  const number = v => v !== null && v !== undefined && ['string', 'number'].includes(typeof v) && String(v).trim() !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
  const finite = v => v !== null && v !== undefined && ['string', 'number'].includes(typeof v) && String(v).trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
  const belongs = v => !!v && (!v.workspaceId || v.workspaceId === D.state.workspace?.id);
  const denied = v => !!(v?.blocked || v?.readDenied || v?.accessDenied || v?.permissionDenied || v?.readable === false);
  const failed = v => !!(v?.readError || v?.readFailed);
  const someDeep = (v, test) => !!v && typeof v === 'object' && (test(v) || Object.values(v).some(child => someDeep(child, test)));
  const accessState = v => someDeep(v, row => !belongs(row) || denied(row)) ? 'foreign' : someDeep(v, failed) ? 'failed' : null;
  const topState = v => {
    if (!v || typeof v !== 'object') return null;
    if (!belongs(v) || denied(v)) return 'foreign';
    if (failed(v)) return 'failed';
    const metadata = Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([key]) => !/^\d+$/.test(key))) : v.metadata;
    return accessState(metadata);
  };
  function preserveAccess(from, to) {
    if (!from || typeof from !== 'object') return;
    for (const key of ['workspaceId', 'readDenied', 'readError', 'readFailed', 'blocked', 'accessDenied', 'permissionDenied', 'readable', 'metadata']) if (own(from, key)) to[key] = copy(from[key]);
  }
  const raw = id => (D.state.goals || []).find(g => g?.id === id);
  const hash = v => D.eHash ? D.eHash(typeof v === 'string' ? v : JSON.stringify(v)) : JSON.stringify(v);
  const uid = prefix => D.cUid ? D.cUid(prefix) : prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  const now = () => D.cNow ? D.cNow() : new Date().toISOString();
  const actor = () => D.state.profile?.name || D.state.profile?.id || null;
  const dateValue = v => {
    if (typeof v !== 'string' || !v.trim()) return null;
    const value = v.trim();
    if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)) return null;
    const day = value.slice(0, 10), parsed = Date.parse(value);
    return Number.isFinite(parsed) && new Date(Date.parse(day + 'T00:00:00Z')).toISOString().slice(0, 10) === day ? value : null;
  };
  const formal = ['title', 'kind', 'definition', 'criteria', 'direction', 'target', 'unit', 'period', 'scope', 'caliber', 'owner', 'source', 'sourceRefs', 'strategyRef', 'priorGoalRef', 'externalConfirmedBy', 'externalConfirmedAt'];
  const textFields = ['title', 'definition', 'criteria', 'unit', 'period', 'scope', 'caliber', 'owner', 'source', 'externalConfirmedBy', 'externalConfirmedAt'];
  const reasonFor = status => status === 'foreign' ? '原准确记录不在当前可读范围，未展开其名称、人员或内容。' : status === 'failed' ? '原准确记录本次读取失败，身份与原数据保留，可重试。' : '原准确记录未保存，未用当前或其他记录代替。';
  function rawState(id) {
    const parentState = topState(D.state.goals);
    if (parentState) return { status: parentState, reason: reasonFor(parentState) };
    if ((D.state.goals || []).filter(g => g?.id === String(id || '')).length > 1) return { status: 'failed', reason: '目标身份存在冲突，未擅自选取一份。' };
    const goal = raw(String(id || ''));
    if (!goal) return { status: 'missing', reason: '原目标不存在，未创建替代目标。' };
    const permission = topState(goal) || topState(goal.g);
    if (permission) return { status: permission, reason: reasonFor(permission) };
    if (D.state.goalSimulation?.readFailure) return { status: 'failed', reason: '本次目标读取失败，原定义和记录保留。' };
    if (goal.g?.schema !== 11) return { status: 'failed', reason: '原目标记录结构无法核对，未用旧投影覆盖正式内容。' };
    return { status: 'ready', goal };
  }
  function strategyReference(value, legacy) {
    if (value && typeof value === 'object' && !accessState(value) && clean(value.id || value.strategyId)) return { id: String(value.id || value.strategyId), version: number(value.version || value.strategyVersion), ...(legacy ? { legacy: true } : {}) };
    return null;
  }
  function legacyDefinition(goal, row, version, isCurrent) {
    const record = { version, status: 'confirmed', kind: null, direction: null, target: null, sourceRefs: [], strategyRef: null, priorGoalRef: null, receivedAt: null, receivedBy: null, externalConfirmedAt: null, externalConfirmedBy: null, reason: null, basedOnVersion: null, workspaceId: row.workspaceId || goal.workspaceId || D.state.workspace.id, legacy: true, legacyProvenanceUnknown: true };
    for (const key of textFields) record[key] = null;
    const current = isCurrent ? goal : {};
    for (const key of textFields) {
      const source = own(row, key) ? row[key] : own(current, key) ? current[key] : null;
      if (typeof source === 'string') record[key] = source;
    }
    record.target = own(row, 'target') ? finite(row.target) : isCurrent ? finite(goal.target) : null;
    const explicitKind = own(row, 'kind') ? row.kind : current.kind, explicitDirection = own(row, 'direction') ? row.direction : current.direction;
    record.kind = ['quantitative', 'qualitative'].includes(explicitKind) ? explicitKind : finite(record.target) !== null ? 'quantitative' : clean(record.criteria) ? 'qualitative' : null;
    record.direction = ['gte', 'lte'].includes(explicitDirection) ? explicitDirection : null;
    if (Array.isArray(row.sourceRefs || current.sourceRefs)) record.sourceRefs = copy(row.sourceRefs || current.sourceRefs);
    const hasRelationship = own(row, 'strategyRef') || own(row, 'strategyId') || isCurrent && (own(goal, 'strategyRef') || own(goal, 'strategyId'));
    const relation = own(row, 'strategyRef') ? row.strategyRef : own(row, 'strategyId') ? { id: row.strategyId, version: row.strategyVersion } : isCurrent ? goal.strategyRef || (goal.strategyId ? { id: goal.strategyId, version: goal.strategyVersion } : null) : null;
    record.strategyRef = strategyReference(relation, true);
    record.strategyRelationKnown = !!hasRelationship;
    record.priorGoalRef = row.priorGoalRef && !accessState(row.priorGoalRef) ? copy(row.priorGoalRef) : null;
    record.legacyNote = own(row, 'note') ? copy(row.note) : isCurrent ? copy(goal.note || null) : null;
    record.reason = clean(row.reason);
    record.legacyDate = typeof row.date === 'string' ? row.date : null;
    if (typeof (row.receivedBy || current.receivedBy) === 'string') record.receivedBy = row.receivedBy || current.receivedBy;
    if (dateValue(row.receivedAt || current.receivedAt)) record.receivedAt = row.receivedAt || current.receivedAt;
    for (const key of ['readDenied', 'readError', 'readFailed', 'blocked', 'accessDenied', 'permissionDenied', 'readable', 'metadata']) if (own(row, key)) record[key] = copy(row[key]);
    return record;
  }
  function legacyPrepare(goal) {
    if (goal.g?.schema === 11) return;
    if (goal.g || own(goal, 'definitions')) return;
    const history = Array.isArray(goal.history) ? goal.history : [], head = number(goal.version), definitions = [];
    for (const row of history) {
      if (!row || typeof row !== 'object') continue;
      const version = number(row.version); if (!version) continue;
      definitions.push(legacyDefinition(goal, row, version, version === head));
    }
    if (head && !definitions.some(row => row.version === head)) definitions.push(legacyDefinition(goal, {}, head, true));
    preserveAccess(goal.history, definitions); goal.definitions = definitions;
    const originalObservations = goal.observations;
    goal.observations = (Array.isArray(originalObservations) ? originalObservations : []).map((original, index) => {
      if (!original || typeof original !== 'object') return { id: 'legacy-observation-' + goal.id + '-' + index, readError: true, legacy: true };
      const record = copy(original), version = number(original.goalVersion);
      record.id = clean(original.id) || 'legacy-observation-' + goal.id + '-' + index + '-' + String(hash(original)).slice(0, 12);
      record.action = ['record', 'correct', 'withdraw'].includes(original.action) ? original.action : 'record';
      record.goalVersion = version;
      record.kind = ['quantitative', 'qualitative'].includes(original.kind) ? original.kind : finite(original.value) !== null ? 'quantitative' : clean(original.text || original.note) ? 'qualitative' : null;
      record.value = finite(original.value);
      record.text = typeof original.text === 'string' ? original.text : typeof original.note === 'string' ? original.note : null;
      record.observedAt = dateValue(original.observedAt || original.date);
      record.legacyDate = typeof original.date === 'string' ? original.date : null;
      record.recordedAt = dateValue(original.recordedAt);
      record.recordedBy = typeof original.recordedBy === 'string' ? original.recordedBy : null;
      record.source = typeof original.source === 'string' ? original.source : null;
      record.sourceRefs = Array.isArray(original.sourceRefs) ? copy(original.sourceRefs) : [];
      for (const key of ['unit', 'period', 'scope', 'caliber']) record[key] = typeof original[key] === 'string' ? original[key] : null;
      record.workspaceId ||= goal.workspaceId || D.state.workspace.id;
      record.legacy = true;
      return record;
    });
    preserveAccess(originalObservations, goal.observations);
    goal.g = { schema: 11, revision: 0, tracking: 'active', archived: false, round: 1, summarySelections: {}, judgements: [], notes: [], management: [], events: [], operations: {}, createdAt: null, createdBy: null, updatedAt: null, legacy: true };
    project(goal);
  }
  D.gEnsure = () => {
    D.state.personal ??= {}; D.state.personal.goalDirectory ??= { query: '', tracking: 'active', archive: 'active', owner: 'all', sort: 'recent' };
    D.state.goalSimulation ??= { readFailure: false, saveFailure: false, unknownAfterSave: false };
    if (topState(D.state.goals)) return;
    for (const goal of D.state.goals || []) {
      if (!goal || typeof goal !== 'object') continue;
      if (topState(goal) || D.state.goalSimulation.readFailure) continue;
      legacyPrepare(goal);
    }
  };
  D.gUid = uid; D.gNow = now; D.gActor = actor;
  D.gReadState = id => { D.gEnsure(); return rawState(id); };
  D.gPrefs = () => { D.gEnsure(); return D.state.personal.goalDirectory; };
  function exact(state, value) {
    const version = number(value), goalId = state.goal?.id || null, base = { status: state.status, goalId, version, ref: { kind: 'goal', id: goalId, version } };
    if (state.status !== 'ready') return { ...base, reason: state.reason };
    if (!version) return { ...base, status: 'missing', reason: '目标准确版本未指定，未使用当前版补齐。' };
    const container = state.goal.definitions, containerState = topState(container);
    if (containerState || !Array.isArray(container)) return { ...base, status: containerState || 'failed', reason: containerState ? reasonFor(containerState) : '原定义集合无法读取，未当作缺失或空数组。' };
    const rows = (state.goal.definitions || []).filter(row => number(row?.version) === version);
    const blocked = accessState(rows);
    if (blocked) return { ...base, status: blocked, reason: reasonFor(blocked) };
    if (rows.length !== 1) return { ...base, status: rows.length ? 'failed' : 'missing', reason: rows.length ? '同一目标准确版存在冲突，未擅自选取一份。' : '原目标准确定义未保存，没有改用当前定义。' };
    const record = rows[0];
    if (['draft', 'candidate', 'unconfirmed'].includes(record.status)) return { ...base, status: 'missing', reason: '这份目标尚非已确认定义。' };
    return { ...base, status: 'ready', record: copy(record), goalId: state.goal.id, ref: { kind: 'goal', id: state.goal.id, version } };
  }
  D.gVersion = (id, version) => { const state = stateOf(id); const dto = exact(state, version); dto.goalId = String(id || ''); dto.ref.id = String(id || ''); return dto; };
  D.gKnownVersions = id => {
    const state = stateOf(id); if (state.status !== 'ready') return [];
    if (topState(state.goal.definitions) || !Array.isArray(state.goal.definitions)) return [];
    return [...new Set([state.goal.version, ...(state.goal.definitions || []).map(row => row?.version)].map(number).filter(Boolean))].sort((a, b) => b - a);
  };
  D.gBaseline = id => {
    const state = stateOf(id); if (state.status !== 'ready' || state.goal.g?.schema !== 11) return null;
    const goal = state.goal;
    return copy({ goalId: goal.id, revision: goal.g.revision, latestVersion: number(goal.version), tracking: goal.g.tracking, archived: !!goal.g.archived, round: number(goal.g.round) || 1 });
  };
  const collection = (goal, kind) => kind === 'observation' ? goal.observations : kind === 'judgement' ? goal.g?.judgements : kind === 'note' ? goal.g?.notes : kind === 'management' ? goal.g?.management : kind === 'event' ? goal.g?.events : undefined;
  function listState(goal, kind) {
    const values = collection(goal, kind), parent = kind === 'observation' ? null : goal.g;
    const blocked = topState(parent) || topState(values);
    if (blocked) return { status: blocked, rows: [], reason: reasonFor(blocked) };
    if (!Array.isArray(values)) return { status: 'failed', rows: [], reason: '原记录集合无法读取，未当作空历史。' };
    const rows = values.filter(row => row && typeof row === 'object' && !accessState(row)), rejected = values.length - rows.length;
    const status = rejected ? rows.length ? 'partial' : values.some(row => accessState(row) === 'foreign') ? 'foreign' : 'failed' : 'ready';
    return { status, rows, reason: rejected ? '部分原始记录暂不可读，未展开其内容，也未将它们当作不存在。' : null };
  }
  function recordCore(state, kind, recordId) {
    const base = { status: state.status, goalId: state.goal?.id || null, goalVersion: null, recordKind: kind, recordId: String(recordId || '') };
    if (state.status !== 'ready') return { ...base, reason: state.reason };
    const values = collection(state.goal, kind), blocked = topState(kind === 'observation' ? null : state.goal.g) || topState(values);
    if (blocked) return { ...base, status: blocked, reason: reasonFor(blocked) };
    if (!Array.isArray(values)) return { ...base, status: 'missing', reason: '该类原始记录不存在，未使用其他类型代替。' };
    const rows = values.filter(row => row?.id === recordId), access = accessState(rows);
    if (access) return { ...base, status: access, reason: reasonFor(access) };
    if (rows.length !== 1) return { ...base, status: rows.length ? 'failed' : 'missing', reason: rows.length ? '原记录ID存在冲突，未擅自选一份。' : '该准确记录缺失，原引用保留。' };
    const record = rows[0], readableRows = values.filter(row => row && typeof row === 'object' && !accessState(row));
    const successors = readableRows.filter(row => row.supersedesId === recordId || row.correctsId === recordId);
    let effective = !successors.length && record.action !== 'withdraw';
    const hiddenSuccessors = values.filter(row => row && (row.supersedesId === recordId || row.correctsId === recordId) && accessState(row));
    const uncertain = hiddenSuccessors.length > 0 || successors.length > 1;
    if (uncertain) effective = false;
    const withdrawn = successors.some(row => row.action === 'withdraw') || record.action === 'withdraw';
    return { ...base, status: 'ready', goalVersion: number(record.goalVersion), record: copy(record), effective, state: uncertain ? 'pending' : withdrawn ? 'withdrawn' : successors.length ? 'corrected' : 'active', statusLabel: uncertain ? '后续记录待核对' : withdrawn ? '已撤销' : successors.length ? '已有更正' : '有效记录', supersededBy: successors.map(row => row.id), reason: uncertain ? '存在不可核对或冲突的后续更正，未认定原记录仍有效。' : null };
  }
  D.gRecord = (id, kind, recordId) => { const dto = recordCore(stateOf(id), kind, recordId); dto.goalId = String(id || ''); return dto; };
  function matches(definition, observation) {
    if (number(observation.goalVersion) !== number(definition.version)) return { eligible: false, reason: '实绩属于另一准确目标定义版。' };
    if (observation.action === 'withdraw') return { eligible: false, reason: '这是撤销说明，不是有效实绩。' };
    if (!clean(definition.period) || !clean(observation.period) || clean(definition.period) !== clean(observation.period)) return { eligible: false, reason: '目标期间缺失或不匹配，尚不能作确定对照。' };
    if (definition.kind === 'quantitative' && (!clean(definition.unit) || clean(definition.unit) !== clean(observation.unit) || finite(observation.value) === null)) return { eligible: false, reason: '实绩数值/单位与准确定义不匹配。' };
    if (definition.kind === 'qualitative' && !clean(observation.text)) return { eligible: false, reason: '尚无可读的定性事实观察。' };
    if (definition.kind && observation.kind && definition.kind !== observation.kind) return { eligible: false, reason: '实绩类型与准确定义不一致。' };
    for (const key of ['scope', 'caliber']) if (clean(definition[key]) && clean(definition[key]) !== clean(observation[key])) return { eligible: false, reason: '实绩的范围或口径与本定义不匹配。' };
    return { eligible: true, reason: null };
  }
  function summaryCore(state, version) {
    const base = { status: state.status, goalId: state.goal?.id || null, version: number(version), manual: false, condition: 'unknown' };
    if (state.status !== 'ready') return { ...base, reason: state.reason };
    const exactDefinition = exact(state, version); if (exactDefinition.status !== 'ready') return { ...base, status: exactDefinition.status, reason: exactDefinition.reason };
    const goal = state.goal, definition = exactDefinition.record, list = listState(goal, 'observation');
    const selections = goal.g.summarySelections, selectionContainer = topState(selections);
    if (selectionContainer) return { ...base, status: selectionContainer, reason: '人工摘要选择本次不可读，未退回其他摘要。' };
    const selection = selections?.[String(version)];
    const selectionState = accessState(selection);
    if (selectionState) return { ...base, status: selectionState, manual: true, reason: '原人工摘要指定暂不可读，未以别条记录替代。' };
    if (selection && selection.recordId) {
      const block = accessState(selection); if (block) return { ...base, status: block, manual: true, reason: '原人工摘要指定暂不可读，未以别条记录替代。' };
      const selected = recordCore(state, 'observation', selection.recordId);
      if (selected.status !== 'ready') return { ...base, status: selected.status, manual: true, selection: copy(selection), reason: '原人工摘要指定暂不可核对，未自动退回默认记录。' };
      const match = matches(definition, selected.record);
      if (!selected.effective || !match.eligible) return { ...base, status: 'conflict', manual: true, selection: copy(selection), recordId: selected.recordId, reason: selected.reason || match.reason || '原指定记录已有更正或撤销，请明确核对摘要。' };
      return finishSummary(base, definition, selected.record, true, selection, !dateValue(selected.record.observedAt) ? '人工明确指定；原观察时间未知，未补成记录当天。' : null);
    }
    if (list.status === 'foreign' || list.status === 'failed') return { ...base, status: list.status, reason: list.reason };
    const sameVersion = list.rows.filter(row => number(row.goalVersion) === number(version) && row.action !== 'withdraw');
    const effective = sameVersion.filter(row => recordCore(state, 'observation', row.id).effective);
    const eligible = effective.filter(row => matches(definition, row).eligible);
    if (!eligible.length) return { ...base, status: sameVersion.length ? 'incomparable' : 'none', reason: sameVersion.length ? '原事实保留，但尚无有效、期间/单位/口径匹配的摘要。' : list.status === 'partial' ? '本版尚无可读取的匹配实绩，另有原记录待核对。' : '本准确定义版尚无匹配实绩。' };
    const dated = eligible.filter(row => dateValue(row.observedAt));
    if (!dated.length) return { ...base, status: 'conflict', reason: '观察时间均未明确，未按录入时间猜测最新；可明确指定摘要。' };
    const latest = dated.map(row => row.observedAt.slice(0, 10)).sort().at(-1);
    const candidates = dated.filter(row => row.observedAt.slice(0, 10) === latest);
    if (candidates.length !== 1) return { ...base, status: 'conflict', reason: '同一最新观察日存在多份记录，请核对或明确指定；未按时分或录入顺序选择。' };
    return { ...finishSummary(base, definition, candidates[0], false, null, eligible.length > dated.length || list.status === 'partial' ? '摘要取已知观察时间中的最新有效匹配记录；另有未知时间或不可读记录待核对。' : null), hasUndated: eligible.length > dated.length };
  }
  function finishSummary(base, definition, observation, manual, selection, reason) {
    let condition = 'unknown';
    if (definition.kind === 'quantitative' && finite(definition.target) !== null && finite(observation.value) !== null && ['gte', 'lte'].includes(definition.direction)) condition = definition.direction === 'gte' ? observation.value >= definition.target ? 'meets' : 'not-meets' : observation.value <= definition.target ? 'meets' : 'not-meets';
    return { ...base, status: 'ready', manual, observation: copy(observation), recordId: observation.id, selection: selection ? copy(selection) : null, condition, reason: reason || (condition === 'unknown' ? '仅展示准确事实；衡量方向/条件未知或为定性目标，不自动判断业务达成。' : '此为数值条件对照，不等于业务目标达成判断。') };
  }
  D.gSummary = (id, version) => { const dto = summaryCore(stateOf(id), version); dto.goalId = String(id || ''); return dto; };
  D.gSummaryOptions = (id, version) => {
    const state = stateOf(id), definition = exact(state, version), summary = summaryCore(state, version);
    if (definition.status !== 'ready') return { status: definition.status, goalId: id, version: number(version), items: [], selection: summary.selection || null, reason: definition.reason };
    const list = listState(state.goal, 'observation');
    const items = list.rows.filter(row => number(row.goalVersion) === number(version) && row.action !== 'withdraw').map(row => {
      const dto = recordCore(state, 'observation', row.id), match = matches(definition.record, row);
      return { ...dto, eligible: dto.status === 'ready' && dto.effective && match.eligible, eligibilityReason: !dto.effective ? dto.reason || '这份原事实已有更正或撤销。' : match.reason, title: row.kind === 'quantitative' ? String(row.value) + (row.unit || '') : row.text || '原观察', observedAt: row.observedAt || null };
    });
    const selections = state.goal.g.summarySelections, selection = selections?.[String(version)], selectionState = topState(selections) || accessState(selection);
    return { status: selectionState || list.status, goalId: id, version: number(version), items, selection: selectionState ? null : copy(selection || null), reason: selectionState ? '原人工摘要指定暂不可核对，未展开其内容。' : list.reason };
  };
  function latestJudgement(state, version) {
    if (state.status !== 'ready') return null;
    const list = listState(state.goal, 'judgement');
    const rows = list.rows.filter(row => number(row.goalVersion) === number(version) && recordCore(state, 'judgement', row.id).effective);
    return rows.slice().sort((a, b) => (Date.parse(b.recordedAt) || 0) - (Date.parse(a.recordedAt) || 0) || list.rows.indexOf(b) - list.rows.indexOf(a))[0] || null;
  }
  function canWrite(goal) {
    return !D.state.profile?.readOnly && D.state.profile?.permissions?.goalWrite !== false && !D.state.goalSimulation?.unauthorized && !D.state.goalSimulation?.permissionDenied && !goal.readOnly && !goal.g?.readOnly;
  }
  D.gDetail = (id, value) => {
    const state = stateOf(id), baseline = D.gBaseline(id), version = value === undefined ? baseline?.latestVersion : number(value);
    const result = exact(state, version), readable = result.status === 'ready', writable = readable && canWrite(state.goal);
    const judgementList = readable ? listState(state.goal, 'judgement') : { status: result.status, reason: result.reason }, judgement = readable ? latestJudgement(state, version) : null;
    return { ...result, goalId: String(id || ''), version, latestVersion: baseline?.latestVersion || null, tracking: baseline?.tracking || null, archived: baseline ? baseline.archived : null, round: baseline?.round || null, baseline, summary: summaryCore(state, version), latestJudgement: copy(judgement), latestJudgementStatus: judgementList.status === 'ready' ? judgement ? 'ready' : 'none' : judgementList.status, latestJudgementReason: judgementList.reason || (judgement ? null : '本准确定义版尚无可读的有效判断。'), capabilities: { canRevise: writable && baseline.tracking === 'active', canObserve: writable, canFollowup: writable, canEnd: writable && baseline.tracking === 'active', canRestore: writable && baseline.tracking === 'ended', canArchive: writable && !baseline.archived, canUnarchive: writable && baseline.archived }, reason: result.reason || null };
  };
  function caseReadable(c) {
    return !!c && !topState(D.state.cases) && !topState(c) && ['title', 'code', 'status'].every(key => !accessState(c[key])) && (!D.cReadState || D.cReadState(c.id)?.status === 'ready');
  }
  D.gRelations = (id, filter = 'all', scope = 'unfinished') => {
    const state = stateOf(id), base = { status: state.status, goalId: id, version: filter, scope, cases: [], unknown: [], counts: null };
    if (state.status !== 'ready') return { ...base, reason: state.reason };
    const caseParent = topState(D.state.cases);
    if (caseParent || !Array.isArray(D.state.cases)) return { ...base, status: caseParent || 'failed', reason: '原Case关系父集合本次不可读，未将关联数量当作零。' };
    if (!['all', 'known', 'unknown'].includes(filter) && !number(filter)) return { ...base, status: 'missing', reason: '所选目标关系版本无法核对，没有换成当前版。' };
    const versions = new Set((Array.isArray(state.goal.definitions) ? state.goal.definitions : []).map(row => number(row?.version)).filter(Boolean));
    const cases = [], unknown = [];
    const accepts = version => filter === 'all' || filter === 'known' && !!version || filter === 'unknown' && !version || number(filter) === version;
    for (const c of D.state.cases || []) {
      if (!caseReadable(c)) continue;
      const mainRefs = [], referenceRefs = [], uncertain = [];
      const all = [...(c.goalId === id ? [{ kind: 'goal', id, version: number(c.goalVersion), main: true }] : []), ...(Array.isArray(c.references) && !topState(c.references) ? c.references : []).filter(ref => ref?.kind === 'goal' && ref.id === id).map(ref => ({ ...ref, main: false }))];
      for (const ref of all) {
        if (accessState(ref)) continue;
        const version = number(ref.version), definition = version ? exact(state, version) : null;
        if (!version || !versions.has(version) || definition?.status !== 'ready') {
          if (accepts(null)) uncertain.push({ kind: 'goal', id, version, main: !!ref.main, reason: !version ? '该Case未记录目标绑定版，未补成当前版。' : '该Case所引准确定义暂不可核对，未借其他版推断。' });
          continue;
        }
        if (accepts(version)) (ref.main ? mainRefs : referenceRefs).push({ kind: 'goal', id, version });
      }
      const row = { id: c.id, title: c.title || null, code: c.code || null, status: c.status, mainRefs, referenceRefs, goalVersion: mainRefs[0]?.version || referenceRefs[0]?.version || null };
      if (mainRefs.length || referenceRefs.length) cases.push(row);
      if (uncertain.length) unknown.push({ ...row, mainRefs: [], referenceRefs: [], unknownRefs: uncertain, reason: '存在未记录或暂不可核对的准确目标关系，未计入已知关联。' });
    }
    const counts = { cases: cases.length, unfinished: cases.filter(c => c.status !== 'closed').length, active: cases.filter(c => c.status === 'active').length, observing: cases.filter(c => c.status === 'observing').length, closed: cases.filter(c => c.status === 'closed').length, main: cases.filter(c => c.mainRefs.length).length, reference: cases.filter(c => c.referenceRefs.length).length, unknown: unknown.length };
    const matchesScope = c => scope === 'all' || (scope === 'unfinished' ? c.status !== 'closed' : c.status === scope);
    return { status: 'ready', goalId: id, version: filter, scope, cases: cases.filter(matchesScope), unknown: unknown.filter(matchesScope), counts, reason: null };
  };
  D.gCard = id => {
    const detail = D.gDetail(id);
    if (detail.status !== 'ready') return { status: detail.status, id, goalId: id, reason: detail.reason };
    const record = detail.record, relation = D.gRelations(id, 'all', 'all'), warnings = [];
    if (record.legacyProvenanceUnknown) warnings.push('原来源/说明字段未分离，按原文字保留，未补造确认事实。');
    if (record.kind === 'quantitative' && !['gte', 'lte'].includes(record.direction)) warnings.push('衡量方向未记录；可读原数值，不自动判断数值条件。');
    if (record.strategyRef?.id && !number(record.strategyRef.version)) warnings.push('战略版未记录，未补当前采用版。');
    if (detail.summary.reason && detail.summary.status !== 'ready') warnings.push(detail.summary.reason);
    if (relation.status !== 'ready') warnings.push(relation.reason);
    return { ...detail, ...Object.fromEntries(formal.map(key => [key, copy(record[key] ?? null)])), status: 'ready', id, goalId: id, version: detail.version, latestVersion: detail.latestVersion, updatedAt: detail.baseline ? dateValue(stateOf(id).goal.g.updatedAt) || dateValue(record.receivedAt) : null, counts: relation.counts, warnings };
  };
  D.gDirectory = () => {
    D.gEnsure();
    const parentState = topState(D.state.goals);
    if (parentState) return { status: parentState, items: [], counts: null, total: null, failures: [], reason: reasonFor(parentState) };
    const prefs = D.gPrefs(), all = [], failures = [];
    let inaccessible = false;
    for (const goal of D.state.goals || []) {
      const state = rawState(goal.id);
      if (state.status === 'foreign') { inaccessible = true; continue; }
      if (state.status !== 'ready') { failures.push({ status: state.status, reason: state.reason }); continue; }
      const card = D.gCard(goal.id);
      if (card.status !== 'ready') { if (card.status === 'foreign') inaccessible = true; else failures.push({ status: card.status, reason: card.reason }); continue; }
      all.push(card);
    }
    const query = str(prefs.query).trim().toLowerCase(), currentActor = actor();
    const items = all.filter(row => (prefs.tracking === 'all' || row.tracking === prefs.tracking) && (prefs.archive === 'all' || (prefs.archive === 'archived' ? row.archived : !row.archived)) && (prefs.owner === 'all' || (prefs.owner === 'mine' ? row.owner === currentActor : row.owner === prefs.owner)) && (!query || [row.title, row.definition, row.criteria].filter(Boolean).join(' ').toLowerCase().includes(query)));
    items.sort((a, b) => prefs.sort === 'title' ? str(a.title).localeCompare(str(b.title), 'zh-CN') : (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0) || String(a.id).localeCompare(String(b.id)));
    const unavailable = !all.length && (failures.length || inaccessible);
    return { status: unavailable ? failures.length ? 'failed' : 'foreign' : 'ready', items, counts: unavailable ? null : { all: all.length, active: all.filter(row => row.tracking === 'active').length, ended: all.filter(row => row.tracking === 'ended').length, archived: all.filter(row => row.archived).length }, total: unavailable ? null : all.length, failures, reason: failures.length ? '部分目标本次暂不可读，数量只含可读对象。' : inaccessible ? '不可访问的原目标未展开，也未按零或不存在处理。' : null };
  };
  function section(goal, kind) {
    const list = listState(goal, kind);
    return { status: list.status, reason: list.reason };
  }
  D.gHistory = id => {
    const state = stateOf(id), detail = D.gDetail(id), keys = { observations: 'observation', judgements: 'judgement', notes: 'note', management: 'management', events: 'event' };
    if (state.status !== 'ready') return { ...detail, definitions: [], observations: [], judgements: [], notes: [], management: [], events: [], sections: Object.fromEntries(['definitions', ...Object.keys(keys)].map(key => [key, { status: state.status, reason: state.reason }])) };
    const goal = state.goal, definitions = D.gKnownVersions(id).map(version => D.gVersion(id, version));
    const definitionStatus = topState(goal.definitions) || (!Array.isArray(goal.definitions) ? 'failed' : definitions.some(row => row.status !== 'ready') ? definitions.some(row => row.status === 'ready') ? 'partial' : definitions.some(row => row.status === 'foreign') ? 'foreign' : 'failed' : 'ready');
    const dto = { ...detail, definitions, sections: { definitions: { status: definitionStatus, reason: definitionStatus === 'ready' ? null : '部分准确定义暂不可读，未使用当前字段补齐。' } } };
    for (const [key, kind] of Object.entries(keys)) {
      const list = listState(goal, kind);
      dto.sections[key] = section(goal, kind);
      dto[key] = kind === 'event' ? list.rows.map(copy) : list.rows.map(row => recordCore(state, kind, row.id));
    }
    return dto;
  };
  D.gCompare = (id, left, right) => {
    const detail = D.gDetail(id, left), a = D.gVersion(id, left), b = D.gVersion(id, right);
    const labels = { title: '名称', kind: '衡量类型', definition: '目标定义', criteria: '定性标准', direction: '定量方向', target: '确认阈值', unit: '单位', period: '期间', scope: '范围', caliber: '口径', owner: '负责人', source: '确认来源', sourceRefs: '准确来源', strategyRef: '战略参考', priorGoalRef: '上期来源', externalConfirmedBy: '外部确认人', externalConfirmedAt: '外部确认时间' };
    const canCompare = a.status === 'ready' && b.status === 'ready';
    return { ...detail, left: a, right: b, canCompare, fields: canCompare ? Object.entries(labels).map(([key, label]) => ({ key, label, before: copy(a.record[key] ?? null), after: copy(b.record[key] ?? null) })) : [], reason: canCompare ? null : '两份准确定义均须可读；缺失部分未由当前版补齐。' };
  };
  D.gCompareObservations = (id, leftId, rightId) => {
    const left = D.gRecord(id, 'observation', leftId), right = D.gRecord(id, 'observation', rightId), canCompare = left.status === 'ready' && right.status === 'ready';
    const labels = { goalVersion: '对照目标版', kind: '观察类型', value: '数值', text: '观察说明', observedAt: '观察截至', unit: '单位', period: '期间', scope: '范围', caliber: '口径', source: '事实来源', sourceRefs: '准确依据', recordedBy: '本地记录人', recordedAt: '本地记录时间', reason: '纠错/撤销原因' };
    const comparable = canCompare && left.effective && right.effective && left.goalVersion === right.goalVersion && clean(left.record.unit) === clean(right.record.unit) && clean(left.record.period) === clean(right.record.period) && clean(left.record.caliber) === clean(right.record.caliber) && clean(left.record.scope) === clean(right.record.scope);
    return { status: canCompare ? 'ready' : left.status !== 'ready' ? left.status : right.status, goalId: id, left, right, canCompare, comparable, fields: canCompare ? Object.entries(labels).map(([key, label]) => ({ key, label, before: copy(left.record[key] ?? null), after: copy(right.record[key] ?? null) })) : [], reason: !canCompare ? '原准确事实暂不可读，未使用其他记录替代。' : comparable ? '仅对照两份准确事实，不自动推断趋势、因果或业务达成。' : '所选事实的版本、口径或有效性不同，只并列原记录，不作趋势或达成推断。' };
  };
  D.gReadSource = ref => {
    const inputState = accessState(ref);
    if (inputState) return { status: inputState, reason: '原准确来源身份或嵌套状态本次不可读，未展开内容。' };
    const normalized = D._s?.normalizeRef?.(ref);
    if (!normalized) return { status: 'foreign', reason: '原准确来源身份不可核对。' };
    const sourceParent = normalized.kind === 'asset' ? D.state.assets : D.state.tasks, parentState = topState(sourceParent);
    if (parentState || !Array.isArray(sourceParent)) return { status: parentState || 'failed', ref: copy(normalized), reason: '原准确来源的最外父集合本次不可读，未展开名称或正文。' };
    const containers = [];
    if (normalized.kind === 'asset') {
      const asset = (D.state.assets || []).find(row => row?.id === normalized.id);
      if (asset) containers.push(asset, asset.revisions);
    } else {
      const task = (D.state.tasks || []).find(row => row?.id === normalized.id), delivery = (task?.deliveries || []).find(row => row?.id === normalized.deliveryId && number(row.version) === normalized.version);
      if (task) containers.push(task, task.deliveries, task.e, task.e?.receipts);
      if (delivery) {
        containers.push(delivery.artifacts);
        const receiptKey = D.eReceiptKey ? D.eReceiptKey(delivery) : delivery.id + ':' + delivery.version, stored = task.e?.receipts?.[receiptKey];
        containers.push(stored, stored?.materialStatus);
        const rawReceiptState = accessState(stored && Object.fromEntries(Object.entries(stored).filter(([key]) => key !== 'materialStatus')));
        if (rawReceiptState) return { status: rawReceiptState, ref: copy(normalized), reason: '原准确接收记录本次不可读，未以归一化状态代替原件资格。' };
        const selectedIds = normalized.artifactId ? [normalized.artifactId] : (delivery.artifacts || []).filter(row => row?.kind === 'text' && row.content === delivery.content).map(row => row.id);
        const rawMaterialsState = accessState((Array.isArray(stored?.materialStatus) ? stored.materialStatus : []).filter(row => selectedIds.includes(row?.artifactId)));
        if (rawMaterialsState) return { status: rawMaterialsState, ref: copy(normalized), reason: '所选准确原件的保全记录本次不可读，未使用其他材料代替。' };
        const containerState = containers.map(topState).find(Boolean);
        if (containerState) return { status: containerState, ref: copy(normalized), reason: '原准确来源的父容器本次不可读，未改用其他原件。' };
      }
    }
    const blocked = containers.map(topState).find(Boolean);
    if (blocked) return { status: blocked, ref: copy(normalized), reason: '原准确来源的父容器本次不可读，未改用其他原件。' };
    return D.sReadSource ? D.sReadSource(normalized) : { status: 'missing', ref: copy(normalized), reason: '原准确来源读取入口暂不可用。' };
  };
  D.gSources = () => {
    const rows = [], seen = new Set(), append = (ref, prefix) => {
      const read = D.gReadSource(ref); if (read.status !== 'ready') return;
      const key = JSON.stringify(ref); if (seen.has(key)) return; seen.add(key);
      rows.push({ key, label: prefix + ' · ' + (read.title || '该版名称未记录') + ' · v' + ref.version, ref: copy(ref) });
    };
    if (Array.isArray(D.state.assets) && !topState(D.state.assets)) for (const asset of D.state.assets) {
      if (!asset || topState(asset) || topState(asset.revisions)) continue;
      const versions = [...new Set([asset.version, ...(Array.isArray(asset.revisions) ? asset.revisions : []).map(row => row?.version)].map(number).filter(Boolean))];
      for (const version of versions) append({ kind: 'asset', id: asset.id, version }, '知识');
    }
    if (Array.isArray(D.state.tasks) && !topState(D.state.tasks)) for (const task of D.state.tasks) {
      if (!task || topState(task) || topState(task.deliveries) || !Array.isArray(task.deliveries)) continue;
      for (const delivery of task.deliveries) {
        if (!delivery || topState(delivery) || topState(delivery.artifacts)) continue;
        const choices = Array.isArray(delivery.artifacts) && delivery.artifacts.length ? delivery.artifacts.filter(row => row && ['text', 'file'].includes(row.kind) && typeof row.content === 'string').map(row => row.id) : [null];
        for (const artifactId of choices) append({ kind: 'delivery', id: task.id, deliveryId: delivery.id, version: number(delivery.version), ...(artifactId ? { artifactId } : {}) }, '已接收全文');
      }
    }
    return rows;
  };
  D.gStrategyVersion = (id, value) => {
    const version = number(value), base = { goalId: null, version, ref: { kind: 'strategy', id: String(id || ''), version } };
    const parentState = topState(D.state.strategies) || topState(D.state.assets);
    if (parentState || !Array.isArray(D.state.strategies) || !Array.isArray(D.state.assets)) return { ...base, status: parentState || 'failed', reason: '原战略或绑定正文的最外父集合本次不可读，未展开名称或正文。' };
    const matches = D.state.strategies.filter(row => row?.id === id);
    if (matches.length !== 1) return { ...base, status: matches.length ? 'failed' : 'missing', reason: '原准确战略身份缺失或冲突，未改用其他战略。' };
    const strategy = matches[0], assets = D.state.assets.filter(row => row?.id === strategy.assetId), asset = assets[0];
    const blocked = topState(strategy) || topState(strategy.s) || topState(asset) || topState(asset?.revisions);
    if (blocked || assets.length > 1) return { ...base, status: blocked || 'failed', reason: '原战略或绑定正文的准确父记录本次不可读，未用其他版补齐。' };
    return D.sVersion ? copy(D.sVersion(id, version)) : { ...base, status: 'missing', reason: '原准确战略读取入口暂不可用。' };
  };
  D.gCaseSummary = c => {
    if (!c?.goalId || !caseReadable(c)) return null;
    const version = number(c.goalVersion), state = stateOf(c.goalId), latest = state.status === 'ready' ? number(state.goal.version) : null;
    const common = { id: c.goalId, version, currentVersion: latest, current: null, target: null, unit: null, period: null, source: null, definitionSource: null, observationSource: null, observedAt: null, definitionReadable: false, observationReadable: false, readable: false, unknownBinding: !version, hasNewerVersion: !!(version && latest && latest > version) };
    if (state.status !== 'ready') return { ...common, title: '原关联目标', note: state.reason || '原目标暂不可读，准确引用保留。' };
    if (!version) return { ...common, title: '原关联目标 · 绑定版本未知', note: '旧关联未记录准确版，不按当前定义补填。', meta: { currentTitle: D.gVersion(c.goalId, latest).record?.title || null } };
    const definition = exact(state, version);
    if (definition.status !== 'ready') return { ...common, title: '原关联目标准确版', note: definition.reason, meta: { definitionStatus: definition.status } };
    const d = definition.record, summary = summaryCore(state, version), observation = summary.status === 'ready' ? summary.observation : null;
    const missingFields = ['title', 'period', ...(d.kind === 'quantitative' ? ['unit', 'target'] : ['criteria'])].filter(key => d[key] === null || d[key] === undefined || d[key] === '');
    return { ...common, title: d.title || '原目标 · 该版名称未记录', kind: d.kind, criteria: d.criteria || null, definition: d.definition || null, direction: d.direction || null, target: finite(d.target), current: observation ? finite(observation.value) : null, unit: d.unit || null, period: d.period || null, source: observation?.source || d.source || null, definitionSource: d.source || null, observationSource: observation?.source || null, observedAt: observation?.observedAt || null, definitionReadable: true, observationReadable: !!observation, readable: !!observation && (d.kind === 'qualitative' || finite(d.target) !== null), summary, conclusion: summary.condition, note: [summary.reason, missingFields.length ? '此版部分字段未记录。' : '', common.hasNewerVersion ? '目标已有新版，仍沿原关联；更新须明确。' : ''].filter(Boolean).join(' '), meta: { missingFields, observation: observation ? copy(observation) : null, definition: copy(d), summary, currentTitle: latest !== version ? D.gVersion(c.goalId, latest).record?.title || null : null, legacyProvenanceUnknown: !!d.legacyProvenanceUnknown } };
  };
  function project(goal) {
    if (topState(goal.definitions)) return;
    const head = number(goal.version), rows = (goal.definitions || []).filter(row => number(row?.version) === head);
    if (rows.length !== 1 || accessState(rows[0])) return;
    const record = rows[0];
    for (const key of ['title', 'target', 'unit', 'period', 'scope', 'caliber', 'owner', 'source', 'definition', 'criteria', 'kind', 'direction']) goal[key] = copy(record[key] ?? null);
    goal.note = copy(record.caliber || record.legacyNote || null);
    goal.strategyRef = copy(record.strategyRef || null);
    goal.strategyId = record.strategyRef?.id || null;
    goal.strategyVersion = number(record.strategyRef?.version);
    goal.history = (goal.definitions || []).map(copy).sort((a, b) => Number(b.version) - Number(a.version));
    const summary = summaryCore({ status: 'ready', goal }, head);
    goal.current = summary.status === 'ready' ? finite(summary.observation?.value) : null;
    goal.status = goal.g.tracking;
  }
  function stateOf(id) { D.gEnsure(); return rawState(id); }
  D.gReadState = id => {
    const state = stateOf(id);
    if (state.status !== 'ready') return { status: state.status, reason: state.reason };
    const goal = state.goal, version = number(goal.version), definition = exact(state, version);
    return { status: 'ready', goal: { id: goal.id, workspaceId: goal.workspaceId || D.state.workspace.id, version, title: definition.status === 'ready' ? definition.record.title || null : null, g: { schema: 11, revision: goal.g?.revision, tracking: goal.g?.tracking, archived: !!goal.g?.archived, round: goal.g?.round, createdAt: goal.g?.createdAt || null, createdBy: goal.g?.createdBy || null, updatedAt: goal.g?.updatedAt || null } }, reason: null };
  };
  D._g = { own, copy, str, clean, number, finite, belongs, denied, failed, accessState, topState, raw, rawState, state: stateOf, exact, record: recordCore, summary: summaryCore, matches, collection, listState, project, formal, textFields, hash, uid, now, actor, dateValue, canWrite, strategyReference };
})(window.Demo);
