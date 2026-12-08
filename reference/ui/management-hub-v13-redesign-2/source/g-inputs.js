(function (D) {
  'use strict';
  const copy = value => value == null ? value : structuredClone(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const positive = value => value !== null && value !== undefined && String(value).trim() !== '' && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const workspace = () => D.state.workspace.id;
  const goalInput = value => !!value && own(value, 'goalSource');
  const accessKeys = new Set(['blocked', 'readDenied', 'accessDenied', 'permissionDenied', 'readable', 'readError', 'readFailed']);
  function access(value) {
    if (!value || typeof value !== 'object') return null;
    if (value.workspaceId && value.workspaceId !== workspace() || value.blocked || value.readDenied || value.accessDenied || value.permissionDenied || value.readable === false) return 'foreign';
    if (value.readError || value.readFailed) return 'failed';
    for (const child of Object.values(value)) { const result = access(child); if (result) return result; }
    return null;
  }
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    return value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).filter(key => !accessKeys.has(key)).sort().map(key => [key, canonical(value[key])])) : value;
  }
  const hash = text => D.eHash(String(text));
  function opaque(input, invalid = false) {
    const source = input?.goalSource || {};
    return { id: typeof input?.id === 'string' ? input.id : '', workspaceId: input?.workspaceId || workspace(), goalSource: { kind: 'goal', id: typeof source.id === 'string' ? source.id : '', version: positive(source.version), observationRefs: Array.isArray(source.observationRefs) ? source.observationRefs.map(ref => ({ kind: 'observation', id: typeof ref?.id === 'string' ? ref.id : '', goalId: typeof ref?.goalId === 'string' ? ref.goalId : '', goalVersion: positive(ref?.goalVersion) })) : [], contentHash: typeof source.contentHash === 'string' ? source.contentHash : '' }, unavailable: true, ...(invalid || input?.invalid ? { invalid: true } : {}) };
  }
  function unavailable(input, status, reason, invalid = false) { return { status, input: opaque(input, invalid), reason }; }
  function refsFor(goalId, version, refs) {
    if (!Array.isArray(refs)) return { error: '请明确选择本准确目标版的观察记录；未按当前摘要补齐原来源。' };
    const selected = new Map();
    for (const ref of refs) {
      const id = typeof ref === 'string' ? ref : ref?.id || ref?.recordId;
      if (!id || typeof id !== 'string' || typeof ref === 'object' && (access(ref) || ref.kind && ref.kind !== 'observation' || ref.goalId && ref.goalId !== goalId || ref.goalVersion != null && positive(ref.goalVersion) !== version)) return { error: '所选观察的目标、准确版或可读身份不一致，未换用其他事实。' };
      selected.set(id, { kind: 'observation', id, goalId, goalVersion: version });
    }
    return { refs: [...selected.values()].sort((a, b) => a.id.localeCompare(b.id)) };
  }
  function resolve(goalId, value, observationRefs) {
    const version = positive(value);
    if (!goalId || typeof goalId !== 'string' || !version) return { status: 'missing', reason: '目标准确身份或版本未明确，没有采用当前最新版代替。' };
    const definition = D.gVersion?.(goalId, version);
    if (definition?.status !== 'ready' || !definition.record) return { status: definition?.status || 'missing', reason: definition?.reason || '原目标准确定义暂不可读。' };
    const denied = access(definition.record);
    if (denied) return { status: denied, reason: '原目标准确定义不在当前可读范围。' };
    const normalized = refsFor(goalId, version, observationRefs);
    if (normalized.error) return { status: 'failed', reason: normalized.error };
    const observations = [], warnings = [];
    for (const ref of normalized.refs) {
      const result = D.gRecord?.(goalId, 'observation', ref.id);
      if (result?.status !== 'ready' || !result.record) return { status: result?.status || 'missing', reason: result?.reason || '所选原观察暂不可读，未换用最新记录。' };
      if (positive(result.goalVersion ?? result.record.goalVersion) !== version) return { status: 'failed', reason: '所选观察不属于此目标准确定义版，未混入另一版事实。' };
      const blocked = access(result.record);
      if (blocked) return { status: blocked, reason: '所选原观察不在当前可读范围。' };
      observations.push(copy(result.record));
      if (result.effective === false) warnings.push('原观察 ' + ref.id + ' 后来已有更正、撤销或待核对后继；本输入保留原准确快照，未换成新事实。');
    }
    const definitionText = JSON.stringify(canonical(definition.record), null, 2);
    const observedText = observations.length ? observations.map(record => '### 原观察 ' + record.id + '\n\n' + JSON.stringify(canonical(record), null, 2)).join('\n\n') : '本次未附观察记录；不据此补造实绩、判断或达成结论。';
    const text = '# 目标准确输入\n\n目标 ID：' + goalId + '\n定义版：v' + version + '\n\n## 已确认的目标准确定义\n\n' + definitionText + '\n\n## 本次所选观察的原始文本快照\n\n' + observedText + '\n\n这份材料是本次提供的准确文本快照；后来的定义、观察或判断不自动改写它，也不表示外部已获得访问资格。';
    const title = '目标准确参考：' + (definition.record.title || '该版名称未记录') + ' · v' + version;
    const identity = { workspaceId: workspace(), goalId, version, observationRefs: normalized.refs };
    return { status: 'ready', id: 'goal-input-' + hash(JSON.stringify(identity)).slice(0, 24), title, text, refs: normalized.refs, contentHash: hash(text), reason: warnings.join('\n') || null };
  }
  D.gMakeGoalInput = (goalId, version, observationRefs) => {
    let selected = observationRefs, summaryReason = null;
    if (selected === undefined) {
      const summary = D.gSummary?.(goalId, version);
      selected = summary?.status === 'ready' && summary.recordId ? [{ kind: 'observation', id: summary.recordId, goalId, goalVersion: positive(version) }] : [];
      if (!selected.length) summaryReason = '本次没有可明确选取的摘要观察，仅提供原准确定义，没有猜选最新事实。';
    }
    const result = resolve(goalId, version, selected);
    if (result.status !== 'ready') return { ok: false, status: result.status, message: result.reason };
    const input = { id: result.id, title: result.title, note: result.text, text: result.text, workspaceId: workspace(), goalSource: { kind: 'goal', id: goalId, version: positive(version), observationRefs: copy(result.refs), contentHash: result.contentHash } };
    return { ok: true, input, message: [result.reason, summaryReason].filter(Boolean).join('\n') || '已准备原目标准确版与所选观察文本快照；尚未保存Task或外发。' };
  };
  D.gGoalInputState = input => {
    if (!goalInput(input)) return { status: 'ready', input: copy(input), title: input?.title, text: input?.note ?? input?.text ?? '' };
    const source = input.goalSource, blocked = access(input);
    if (blocked) return unavailable(input, blocked, '原目标输入或准确来源不在当前可读范围，保留身份但未展开缓存全文。', true);
    if (input.invalid || !source || source.kind !== 'goal' || typeof source.id !== 'string' || !positive(source.version) || !Array.isArray(source.observationRefs) || !/^[a-f0-9]{64}$/i.test(source.contentHash || '')) return unavailable(input, 'failed', '目标输入的原准确身份或文本校验信息不可读，未补造来源。', true);
    const result = resolve(source.id, source.version, source.observationRefs);
    if (result.status !== 'ready') return unavailable(input, result.status, result.reason);
    if (source.contentHash !== result.contentHash || input.id !== result.id || input.title != null && input.title !== result.title || own(input, 'note') && input.note !== result.text || own(input, 'text') && input.text !== result.text || !input.unavailable && !own(input, 'note') && !own(input, 'text')) return unavailable(input, 'failed', '原目标输入文本、准确身份或来源校验已不一致；原快照保留，未用当前内容覆盖或把遮蔽稿当空正文保存。', true);
    const hydrated = { id: result.id, title: result.title, note: result.text, text: result.text, workspaceId: workspace(), goalSource: { kind: 'goal', id: source.id, version: positive(source.version), observationRefs: copy(result.refs), contentHash: result.contentHash } };
    return { status: 'ready', title: result.title, text: result.text, input: hydrated, reason: result.reason };
  };
  D.gValidateGoalInputs = record => {
    const inputs = Array.isArray(record) ? record : record?.inputRefs || [];
    if (!Array.isArray(inputs)) return { ok: false, error: '原输入材料清单格式不可读，未将它当作空材料保存或提供。' };
    for (const input of inputs) {
      if (!goalInput(input)) continue;
      const state = D.gGoalInputState(input);
      if (state.status !== 'ready') return { ok: false, error: state.reason || '本次目标输入的原准确来源暂不可读。' };
      if (input.unavailable || !own(input, 'note') && !own(input, 'text')) return { ok: false, error: '原目标输入当前仅保遮蔽身份；请恢复原输入稿后再明确保存或提供材料，未把空材料当已提供。' };
    }
    return { ok: true };
  };
  D.gInstallInputs = () => {
    if (D._gInputsInstalled) return; D._gInputsInstalled = true;
    const validate = D.bValidateRefs, read = D.bReadDraftFields, preflight = D.ePreflight;
    D.bReadDraftFields = (...args) => { const result = read(...args); return { ...result, inputRefs: (result.inputRefs || []).map(input => goalInput(input) ? D.gGoalInputState(input).input : input) }; };
    D.bValidateRefs = (task, draft) => { const result = D.gValidateGoalInputs(draft); return result.ok ? validate(task, draft) : result; };
    D.ePreflight = (task, options) => { const result = preflight(task, options), check = D.gValidateGoalInputs(result.record); return check.ok ? result : { ...result, ok: false, blockers: [...new Set([...(result.blockers || []), check.error])] }; };
  };
})(window.Demo);
