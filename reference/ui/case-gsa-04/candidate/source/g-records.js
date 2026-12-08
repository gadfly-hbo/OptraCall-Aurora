(function (D) {
  'use strict';
  const U = D._g, { own, copy, str, clean, number, finite, accessState, topState } = U;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const revision = v => v !== null && v !== undefined && ['string', 'number'].includes(typeof v) && String(v).trim() !== '' && Number.isSafeInteger(Number(v)) && Number(v) >= 0;
  const kinds = ['receive', 'observation', 'followup', 'summary', 'transition'];
  const operationFields = { receive: ['basedOnVersion', ...U.formal, 'reason'], observation: ['action', 'recordId', 'value', 'text', 'observedAt', 'source', 'sourceRefs', 'reason'], followup: ['kind', 'text', 'source', 'sourceRefs', 'evidenceRefs', 'conclusion', 'judgedBy', 'judgedAt', 'correctsId', 'reason'], summary: ['recordId', 'reason'], transition: ['action', 'reason', 'judgementId'] };
  function outcome(status, message, extra = {}) { return { ok: ['saved', 'unchanged', 'duplicate'].includes(status), status, message, ...extra }; }
  function reject(message, status = 'failed', extra = {}) { D.submitFailed = true; return outcome(status, message, extra); }
  function stable(value) {
    if (value === undefined) return null;
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
    return value;
  }
  function fingerprint(kind, input) {
    const fields = { kind, id: str(input.id), goalVersion: number(input.goalVersion), expectedRevision: revision(input.expectedRevision) ? Number(input.expectedRevision) : null, expectedLatestVersion: number(input.expectedLatestVersion) };
    for (const key of operationFields[kind]) fields[key] = own(input, key) ? input[key] : null;
    return String(U.hash(JSON.stringify(stable(fields))));
  }
  function findOperations(operationId) {
    const found = [];
    for (const goal of D.state.goals || []) {
      const operations = goal?.g?.operations;
      if (!operations || !own(operations, operationId)) continue;
      const operation = operations[operationId], state = U.state(goal.id), result = operation?.result;
      let blocked = state.status !== 'ready' || topState(operations) || accessState(operation) || !operation || typeof operation !== 'object' || Array.isArray(operation) || !str(operation.fingerprint) || !kinds.includes(operation.kind) || !result || typeof result !== 'object' || Array.isArray(result) || result.operationId !== operationId || result.goalId !== goal.id || !['saved', 'unchanged'].includes(result.status);
      if (!blocked && D.gVersion(goal.id, result.version).status !== 'ready') blocked = true;
      if (!blocked && result.recordId && D.gRecord(goal.id, result.recordKind, result.recordId).status !== 'ready') blocked = true;
      if (!blocked && result.eventId && D.gRecord(goal.id, 'event', result.eventId).status !== 'ready') blocked = true;
      found.push(blocked ? { goalId: goal.id, blocked: true } : { goalId: goal.id, operation });
    }
    return found;
  }
  function prior(operationId, hash, kind) {
    const rows = findOperations(operationId); if (!rows.length) return null;
    if (rows.some(row => row.blocked)) return reject('原操作或准确结果暂不可核对，未当作不存在或重新执行。', 'failed', { operationId });
    if (rows.length !== 1 || rows[0].operation.fingerprint !== hash || rows[0].operation.kind !== kind) return reject('相同操作身份对应的对象、基准或内容不同；原结果保留。', 'conflict', { operationId });
    return { ...copy(rows[0].operation.result), ok: true, status: 'duplicate', message: '已核对原操作，未重复创建正式记录。' };
  }
  function start(kind, input) {
    D.gEnsure();
    if (!input || !clean(input.operationId)) return { error: reject('本次操作身份缺失，请重新打开原表单，个人稿保留。') };
    const operationId = input.operationId.trim(), hash = fingerprint(kind, input), duplicate = prior(operationId, hash, kind);
    if (duplicate) return { error: duplicate };
    if (accessState(input)) return { error: reject('本次输入或引用的准确记录不在可读范围或读取失败，未保存。', 'failed', { operationId }) };
    return { operationId, kind, hash, id: str(input.id) };
  }
  function writable(input, options = {}) {
    const state = U.state(input.id);
    if (state.status !== 'ready') return { error: reject(state.reason || '原目标准确记录暂不可读。', 'failed', { goalId: input.id, operationId: input.operationId }) };
    const goal = state.goal, baseline = D.gBaseline(goal.id);
    if (!U.canWrite(goal)) return { error: reject('当前操作者没有目标写入资格，未以负责人姓名替代权限。', 'failed', { goalId: goal.id, operationId: input.operationId }) };
    if (!baseline || !revision(input.expectedRevision) || Number(input.expectedRevision) !== baseline.revision || number(input.expectedLatestVersion) !== baseline.latestVersion) return { error: reject('目标业务状态或当前定义基准已有变化，原输入保留；请核对后重新提交。', 'conflict', { goalId: goal.id, operationId: input.operationId }) };
    const containers = ['operations', 'events', ...(options.collections || [])];
    for (const key of containers) {
      const value = key === 'observations' ? goal.observations : goal.g[key];
      if (topState(value) || !value || typeof value !== 'object' || (['operations', 'summarySelections'].includes(key) ? Array.isArray(value) : !Array.isArray(value))) return { error: reject('本次正式记录的父容器暂不可核对，未将它当作空记录覆盖。', 'failed', { goalId: goal.id, operationId: input.operationId }) };
    }
    const version = number(input.goalVersion);
    const definition = options.definition === false ? null : D.gVersion(goal.id, version);
    if (definition && definition.status !== 'ready') return { error: reject(definition.reason || '原表单的准确定义不可读，未改用最新定义。', 'failed', { goalId: goal.id, operationId: input.operationId }) };
    return { state, goal, baseline, version, definition: definition?.record };
  }
  function event(goal, action, version, reason, details = {}) {
    const labels = { receive: '接收已确认目标准确定义', revise: '接收目标准确定义修订版', 'observation-record': '记录准确实绩观察', 'observation-correct': '追加实绩更正', 'observation-withdraw': '追加实绩撤销说明', 'note-record': '记录目标跟进', 'note-correct': '更正目标跟进', 'judgement-record': '记录目标判断', 'judgement-correct': '更正目标判断', 'summary-select': '明确指定本版实绩摘要', 'summary-clear': '清除本版人工摘要指定', end: '结束本轮目标跟踪', restore: '恢复新一轮目标跟踪', archive: '将目标收起归档', unarchive: '取消目标归档' };
    const label = labels[action] || '记录目标管理动作', at = U.now(), row = { id: U.uid('goal-event'), kind: action, action, label, text: label + ' · v' + version, goalId: goal.id, version, goalVersion: version, actor: U.actor(), at, source: 'local', reason: reason || null, round: goal.g.round, tracking: goal.g.tracking, archived: !!goal.g.archived, workspaceId: D.state.workspace.id, ...copy(details) };
    goal.g.events.push(row); goal.g.revision++; goal.g.updatedAt = at; D.state.lastBusinessAt = at;
    return row;
  }
  function atomic(context, mutate) {
    const before = { goals: copy(D.state.goals || []), lastBusinessAt: copy(D.state.lastBusinessAt), lastSaved: copy(D.state.lastSaved), hadBusinessAt: own(D.state, 'lastBusinessAt'), hadSaved: own(D.state, 'lastSaved') };
    try {
      const change = mutate(); if (change?.ok === false) throw new Error(change.message || '保存未完成。');
      const goal = U.raw(change.goalId); if (!goal) throw new Error('目标准确保存身份未完成。');
      const result = outcome(change.status || 'saved', change.message || '目标准确记录已保存。', { goalId: goal.id, version: change.version ?? number(goal.version), operationId: context.operationId, ...(change.recordId ? { recordKind: change.recordKind, recordId: change.recordId } : {}), ...(change.eventId ? { eventId: change.eventId } : {}) });
      goal.g.operations[context.operationId] = { kind: context.kind, fingerprint: context.hash, result: copy(result), at: U.now(), workspaceId: D.state.workspace.id };
      if (D.state.goalSimulation.saveFailure || D.save() === false) throw new Error('本地保存失败，正式定义、记录、事件与操作均已回滚；个人稿保留。');
      if (D.state.goalSimulation.unknownAfterSave) return reject('本地保存已完成，但本次回执未知；请核对原操作，不要盲目重放。', 'unknown', { ...result, ok: false, status: 'unknown', message: '本地保存已完成，但本次回执未知；请核对原操作，不要盲目重放。' });
      return result;
    } catch (error) {
      D.state.goals = before.goals;
      if (before.hadBusinessAt) D.state.lastBusinessAt = before.lastBusinessAt; else delete D.state.lastBusinessAt;
      if (before.hadSaved) D.state.lastSaved = before.lastSaved; else delete D.state.lastSaved;
      return reject(String(error?.message || error), 'failed', { operationId: context.operationId });
    }
  }
  function parseArray(value, label) {
    let values = value ?? [];
    if (typeof values === 'string') { try { values = JSON.parse(values); } catch (_) { return { error: label + '格式不可读，未静默丢弃。' }; } }
    return !Array.isArray(values) || accessState(values) ? { error: label + '不在可读范围、读取失败或格式不完整。' } : { values };
  }
  function sources(value) {
    const parsed = parseArray(value, '准确来源'); if (parsed.error) return parsed;
    const refs = [], seen = new Set();
    for (const original of parsed.values) {
      const ref = D._s?.normalizeRef?.(original);
      if (!ref) return { error: '来源身份不完整，须选择准确知识版或已接收成果原件。' };
      const read = D.gReadSource(ref);
      if (read.status !== 'ready' || typeof read.body !== 'string' || !read.body.trim()) return { error: read.reason || '原准确来源本次不可读，请恢复或明确移除该引用。' };
      const key = JSON.stringify(stable(ref)); if (!seen.has(key)) { seen.add(key); refs.push(ref); }
    }
    refs.sort((a, b) => JSON.stringify(stable(a)).localeCompare(JSON.stringify(stable(b)))); return { refs };
  }
  function optionalRef(value, kind, original) {
    let ref = value;
    if (typeof ref === 'string') { if (!ref.trim()) ref = null; else try { ref = JSON.parse(ref); } catch (_) { return { error: '准确参考身份格式不可读。' }; } }
    if (ref == null || ref === '') return { ref: null };
    if (!ref || typeof ref !== 'object' || Array.isArray(ref) || accessState(ref) || !clean(ref.id)) return { error: '准确参考身份不可核对。' };
    const normalized = { id: ref.id.trim(), version: number(ref.version) };
    if (kind === 'strategy' && !normalized.version && original?.id === normalized.id && !number(original.version)) return { ref: normalized };
    if (!normalized.version) return { error: '准确参考版本未指定，不能补成当前版本。' };
    const read = kind === 'strategy' ? D.gStrategyVersion(normalized.id, normalized.version) : D.gVersion(normalized.id, normalized.version);
    return read?.status === 'ready' ? { ref: normalized } : { error: read?.reason || '原准确参考本次不可读。' };
  }
  function formalComparable(record) {
    const value = {};
    for (const key of U.formal) value[key] = key === 'target' ? finite(record[key]) : key === 'direction' ? ['gte', 'lte'].includes(record[key]) ? record[key] : null : ['strategyRef', 'priorGoalRef'].includes(key) ? record[key]?.id ? { id: record[key].id, version: number(record[key].version) } : null : key === 'sourceRefs' ? (record[key] || []).map(ref => D._s.normalizeRef(ref)).filter(Boolean).sort((a, b) => JSON.stringify(stable(a)).localeCompare(JSON.stringify(stable(b)))) : clean(record[key]);
    return value;
  }
  D.gReceive = input => {
    const context = start('receive', input); if (context.error) return context.error;
    const id = context.id, reason = clean(input.reason); let state = null, original = null, basedOnVersion = null;
    if (id) {
      state = writable(input, { definition: false }); if (state.error) return state.error;
      if (state.goal.g.tracking === 'ended') return reject('目标已结束跟踪；修订定义须先明确恢复，或接收另一个新周期目标。', 'failed', { goalId: id, operationId: context.operationId });
      basedOnVersion = number(input.basedOnVersion);
      if (input.basedOnVersion !== undefined && input.basedOnVersion !== null && input.basedOnVersion !== '' && !basedOnVersion) return reject('原表单的基准准确版不可核对，没有改用最新定义。', 'conflict', { goalId: id, operationId: context.operationId });
      basedOnVersion ||= state.baseline.latestVersion;
      const based = D.gVersion(id, basedOnVersion), latest = D.gVersion(id, state.baseline.latestVersion);
      if (based.status !== 'ready' || latest.status !== 'ready') return reject(based.reason || latest.reason || '原准确版暂不可读。', 'failed', { goalId: id, operationId: context.operationId });
      original = based.record;
    } else if (D.state.goalSimulation.readFailure || !U.canWrite({}) || topState(D.state.goals) || !Array.isArray(D.state.goals)) return reject('当前目标接收或读取资格暂不可核对，原个人稿保留。', 'failed', { operationId: context.operationId });
    const normalized = sources(input.sourceRefs); if (normalized.error) return reject(normalized.error, 'failed', { operationId: context.operationId, goalId: id || null });
    const strategy = optionalRef(input.strategyRef, 'strategy', original?.strategyRef), priorGoal = optionalRef(input.priorGoalRef, 'goal');
    if (strategy.error || priorGoal.error) return reject(strategy.error || priorGoal.error, 'failed', { operationId: context.operationId, goalId: id || null });
    const data = { kind: input.kind, target: input.kind === 'quantitative' ? finite(input.target) : null, direction: input.kind === 'quantitative' && ['gte', 'lte'].includes(input.direction) ? input.direction : null, sourceRefs: normalized.refs, strategyRef: strategy.ref, priorGoalRef: priorGoal.ref };
    for (const key of U.textFields) data[key] = clean(input[key]);
    if (!['quantitative', 'qualitative'].includes(data.kind) || !data.title || !data.definition || data.kind === 'quantitative' && (data.target === null || !data.direction || !data.unit) || data.kind === 'qualitative' && !data.criteria) return reject('请填写名称与准确定义；定量须明确方向、有限阈值和单位，定性须明确达成标准。', 'failed', { operationId: context.operationId, goalId: id || null });
    if (data.kind === 'qualitative') { data.unit = null; data.criteria = clean(input.criteria); } else data.criteria = null;
    if (data.externalConfirmedAt && !U.dateValue(data.externalConfirmedAt)) return reject('外部确认时间格式不可核对；未知可留空，未用本地记录时间代替。', 'failed', { operationId: context.operationId });
    const matched = id && same(formalComparable(original), formalComparable(data)) ? basedOnVersion : id && same(formalComparable(D.gVersion(id, state.baseline.latestVersion).record), formalComparable(data)) ? state.baseline.latestVersion : null;
    if (id && !matched && !reason) return reject('接收修订定义须简述变化原因；原因不会写入衡量口径。', 'failed', { goalId: id, operationId: context.operationId });
    return atomic(context, () => {
      let goal = state?.goal;
      if (!goal) { const at = U.now(); goal = { id: U.uid('goal'), workspaceId: D.state.workspace.id, version: 0, definitions: [], observations: [], g: { schema: 11, revision: 0, tracking: 'active', archived: false, round: 1, summarySelections: {}, judgements: [], notes: [], management: [], events: [], operations: {}, createdAt: at, createdBy: U.actor(), updatedAt: null } }; D.state.goals.unshift(goal); }
      if (matched) return { goalId: goal.id, version: matched, status: 'unchanged', message: '正式字段与准确来源均相同，未创建新定义，也未切换当前版。' };
      const version = Math.max(number(goal.version) || 0, ...goal.definitions.map(row => number(row?.version) || 0)) + 1;
      goal.definitions.push({ version, ...copy(data), status: 'confirmed', receivedBy: U.actor(), receivedAt: U.now(), reason, basedOnVersion, workspaceId: D.state.workspace.id }); goal.version = version; U.project(goal);
      const row = event(goal, id ? 'revise' : 'receive', version, reason, { basedOnVersion, contentVersionCreated: true });
      return { goalId: goal.id, version, eventId: row.id, message: '已接收准确定义；实绩、判断与原工作引用保留各自准确版本。' };
    });
  };
  D.gSaveObservation = input => {
    const context = start('observation', input); if (context.error) return context.error;
    const state = writable(input, { collections: ['observations'] }); if (state.error) return state.error;
    const { goal, version, definition } = state, action = input.action || 'record', reason = clean(input.reason);
    if (!['record', 'correct', 'withdraw'].includes(action)) return reject('观察动作不可核对，未保存替代记录。', 'failed', { operationId: context.operationId });
    if (action !== 'record') {
      const target = D.gRecord(goal.id, 'observation', str(input.recordId));
      if (target.status !== 'ready' || target.goalVersion !== version || !target.effective || target.record.action === 'withdraw') return reject(target.reason || '须纠错或撤销同版仍有效的准确原观察，不能从旧分支再造更正。', 'conflict', { operationId: context.operationId, goalId: goal.id });
      if (!reason) return reject('更正或撤销须说明原因，原事实将继续保留。', 'failed', { operationId: context.operationId });
    }
    const normalized = sources(input.sourceRefs); if (normalized.error) return reject(normalized.error, 'failed', { operationId: context.operationId });
    const observedAt = clean(input.observedAt);
    if (observedAt && !U.dateValue(observedAt)) return reject('观察截至时间无法核对；未知可留空，未用录入时间补齐。', 'failed', { operationId: context.operationId });
    const value = action === 'withdraw' || definition.kind !== 'quantitative' ? null : finite(input.value), text = action === 'withdraw' ? null : clean(input.text);
    if (action !== 'withdraw' && (!['quantitative', 'qualitative'].includes(definition.kind) || definition.kind === 'quantitative' && value === null || definition.kind === 'qualitative' && !text)) return reject('定量观察须填写有限数值；定性观察须填写准确事实说明。', 'failed', { operationId: context.operationId });
    return atomic(context, () => {
      const row = { id: U.uid('goal-observation'), action, goalVersion: version, kind: definition.kind, value, text, observedAt: observedAt || null, recordedAt: U.now(), recordedBy: U.actor(), source: clean(input.source), sourceRefs: normalized.refs, ...Object.fromEntries(['unit', 'period', 'scope', 'caliber'].map(key => [key, copy(definition[key] ?? null)])), ...(action !== 'record' ? { supersedesId: input.recordId, reason } : {}), workspaceId: D.state.workspace.id };
      goal.observations.push(row); const ev = event(goal, 'observation-' + action, version, reason, { recordKind: 'observation', recordId: row.id, supersedesId: row.supersedesId || null }); U.project(goal);
      return { goalId: goal.id, version, recordKind: 'observation', recordId: row.id, eventId: ev.id, message: action === 'record' ? '实绩已记入原准确定义；未改写定义或自动结束。' : '已追加更正或撤销，原事实与原引用完整保留。' };
    });
  };
  D.gSaveFollowup = input => {
    const context = start('followup', input); if (context.error) return context.error;
    const kind = input.kind, collection = kind === 'judgement' ? 'judgements' : 'notes';
    if (!['note', 'judgement'].includes(kind) || !clean(input.text)) return reject('请选择跟进或判断，并填写清楚的说明/依据。', 'failed', { operationId: context.operationId });
    const state = writable(input, { collections: [collection] }); if (state.error) return state.error;
    const { goal, version } = state, reason = clean(input.reason), correctsId = clean(input.correctsId);
    if (correctsId) { const original = D.gRecord(goal.id, kind, correctsId); if (original.status !== 'ready' || !original.effective || original.goalVersion !== version) return reject(original.reason || '更正须指向同版仍有效的原跟进或判断。', 'conflict', { operationId: context.operationId }); if (!reason) return reject('更正原跟进或判断须说明原因。', 'failed', { operationId: context.operationId }); }
    const normalized = sources(input.sourceRefs); if (normalized.error) return reject(normalized.error, 'failed', { operationId: context.operationId });
    const evidence = [], refs = parseArray(input.evidenceRefs, '观察证据'); if (refs.error) return reject(refs.error, 'failed', { operationId: context.operationId });
    if (kind === 'judgement') {
      if (!['met', 'not-met', 'undetermined'].includes(input.conclusion)) return reject('判断须明确达成、未达成或无法判断。', 'failed', { operationId: context.operationId });
      for (const ref of refs.values) { const record = ref?.kind === 'observation' && ref.goalId === goal.id && number(ref.goalVersion) === version ? D.gRecord(goal.id, 'observation', ref.id) : null; if (!record || record.status !== 'ready' || record.goalVersion !== version || record.record.action === 'withdraw') return reject(record?.reason || '判断证据须为本准确定义版可读的准确观察原件；撤销说明本身不作事实。', 'failed', { operationId: context.operationId }); if (!evidence.some(item => item.id === ref.id)) evidence.push({ kind: 'observation', id: ref.id, goalId: goal.id, goalVersion: version }); }
      if (clean(input.judgedAt) && !U.dateValue(input.judgedAt)) return reject('外部判断时间无法核对；未知可留空。', 'failed', { operationId: context.operationId });
    }
    return atomic(context, () => {
      const row = { id: U.uid('goal-' + kind), goalVersion: version, text: clean(input.text), source: clean(input.source), sourceRefs: normalized.refs, recordedAt: U.now(), recordedBy: U.actor(), ...(correctsId ? { correctsId, reason } : {}), ...(kind === 'judgement' ? { conclusion: input.conclusion, evidenceRefs: evidence, judgedBy: clean(input.judgedBy), judgedAt: clean(input.judgedAt) } : {}), workspaceId: D.state.workspace.id };
      goal.g[collection].push(row); const ev = event(goal, kind + (correctsId ? '-correct' : '-record'), version, reason, { recordKind: kind, recordId: row.id, correctsId });
      return { goalId: goal.id, version, recordKind: kind, recordId: row.id, eventId: ev.id, message: '已记录跟进或判断；记录依据独立保留，没有自动结束目标。' };
    });
  };
  D.gSelectSummary = input => {
    const context = start('summary', input); if (context.error) return context.error;
    const state = writable(input, { collections: ['summarySelections'] }); if (state.error) return state.error;
    const { goal, version, definition } = state;
    if (input.recordId !== null && !clean(input.recordId)) return reject('须明确选择准确观察或清除人工指定。', 'failed', { operationId: context.operationId });
    const recordId = input.recordId === null ? null : clean(input.recordId), reason = clean(input.reason);
    const selection = goal.g.summarySelections[String(version)];
    if (accessState(selection)) return reject('原摘要指定暂不可核对，未覆盖它或换用其他记录。', 'failed', { operationId: context.operationId });
    if (recordId) { const record = D.gRecord(goal.id, 'observation', recordId); if (record.status !== 'ready' || !record.effective || !U.matches(definition, record.record).eligible) return reject(record.reason || '摘要只能指定本准确定义版有效且期间/单位/口径匹配的原观察。', 'failed', { operationId: context.operationId }); if (!reason) return reject('人工指定须说明原因，未知观察时间仍会保留未知。', 'failed', { operationId: context.operationId }); }
    return atomic(context, () => {
      if ((selection?.recordId || null) === recordId) return { goalId: goal.id, version, status: 'unchanged', message: '摘要指定未变化，没有产生重复管理事实。' };
      goal.g.summarySelections[String(version)] = { recordId, reason, at: U.now(), actor: U.actor(), workspaceId: D.state.workspace.id };
      const ev = event(goal, recordId ? 'summary-select' : 'summary-clear', version, reason, { recordKind: 'observation', recordId, previousRecordId: selection?.recordId || null }); U.project(goal);
      return { goalId: goal.id, version, eventId: ev.id, message: recordId ? '已明确指定本版摘要；未改写任何实绩。' : '已清除人工指定，按本版原记录重新读取摘要。' };
    });
  };
  D.gTransition = input => {
    const context = start('transition', input); if (context.error) return context.error;
    const state = writable(input, { collections: ['management'] }); if (state.error) return state.error;
    const { goal, version } = state, action = input.action, reason = clean(input.reason);
    if (!['end', 'restore', 'archive', 'unarchive'].includes(action)) return reject('管理动作不可核对，未执行替代动作。', 'failed', { operationId: context.operationId });
    if (['end', 'restore'].includes(action) && !reason) return reject('结束或恢复跟踪须明确原因。', 'failed', { operationId: context.operationId });
    let judgement = null;
    if (action === 'end' && clean(input.judgementId)) { const dto = D.gRecord(goal.id, 'judgement', input.judgementId); if (dto.status !== 'ready' || !dto.effective || dto.goalVersion !== version) return reject(dto.reason || '结束须引用同版有效的准确判断，或明确不作判断停止。', 'failed', { operationId: context.operationId }); judgement = dto.record; }
    const evidenceSnapshot = [];
    if (judgement) for (const ref of judgement.evidenceRefs || []) {
      const dto = ref?.kind === 'observation' && ref.goalId === goal.id && number(ref.goalVersion) === version ? D.gRecord(goal.id, 'observation', ref.id) : null;
      if (!dto || dto.status !== 'ready' || dto.goalVersion !== version || dto.record.action === 'withdraw') return reject(dto?.reason || '判断所引准确观察本次不可核对，未换用新事实结束。', 'failed', { operationId: context.operationId });
      evidenceSnapshot.push({ ref: copy(ref), record: copy(dto.record) });
    }
    const unchanged = action === 'end' && goal.g.tracking === 'ended' || action === 'restore' && goal.g.tracking === 'active' || action === 'archive' && goal.g.archived || action === 'unarchive' && !goal.g.archived;
    return atomic(context, () => {
      if (unchanged) return { goalId: goal.id, version, status: 'unchanged', message: '管理状态已是本次选择，没有追加重复事实。' };
      const before = { tracking: goal.g.tracking, archived: goal.g.archived, round: goal.g.round };
      if (action === 'end') goal.g.tracking = 'ended';
      if (action === 'restore') { goal.g.tracking = 'active'; goal.g.round++; }
      if (action === 'archive') goal.g.archived = true;
      if (action === 'unarchive') goal.g.archived = false;
      const row = { id: U.uid('goal-management'), action, goalVersion: version, round: goal.g.round, actor: U.actor(), at: U.now(), reason, before, tracking: goal.g.tracking, archived: goal.g.archived, ...(action === 'end' ? { judgementId: judgement?.id || null, judgementSnapshot: copy(judgement), evidenceSnapshot: copy(evidenceSnapshot), conclusion: judgement?.conclusion || 'stopped' } : {}), workspaceId: D.state.workspace.id };
      goal.g.management.push(row); const ev = event(goal, action, version, reason, { recordKind: 'management', recordId: row.id, conclusion: row.conclusion || null, judgementId: row.judgementId || null, before }); U.project(goal);
      return { goalId: goal.id, version, recordKind: 'management', recordId: row.id, eventId: ev.id, message: ({ end: '已结束跟踪并保留准确依据；关联工作不被自动关闭。', restore: '已恢复新一轮跟踪；关联工作保留原状态。', archive: '已收起归档，跟踪状态与正式历史保持原记录。', unarchive: '已取消归档，未自动恢复跟踪。' })[action] };
    });
  };
  D.gQueryOperation = (id, operationId) => {
    D.gEnsure();
    if (!clean(operationId)) return reject('原操作身份缺失，未重放业务。');
    if (id) { const state = U.state(id); if (state.status !== 'ready') return reject(state.reason || '原目标暂不可读，不能核对原操作。', 'failed', { goalId: id, operationId }); }
    const all = findOperations(operationId), rows = all.filter(row => !id || row.goalId === id);
    if (all.some(row => row.blocked)) return reject('原操作或准确结果暂不可读，未当作不存在后重放。', 'failed', { goalId: id || null, operationId });
    if (rows.length !== 1 || all.length !== 1) return outcome(rows.length || all.length ? 'conflict' : 'unknown', rows.length || all.length ? '原操作身份存在冲突或指向其他目标，未选择一份结果。' : '尚未找到可核对的原结果；不会据此自动重放。', { goalId: id || null, operationId });
    return { ...copy(rows[0].operation.result), ok: true, message: '已核对原操作记录，没有重新执行。' };
  };
})(window.Demo);
