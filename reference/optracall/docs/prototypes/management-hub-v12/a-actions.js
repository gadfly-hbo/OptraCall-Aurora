(function (D) {
  'use strict';
  const clone = value => value == null ? value : structuredClone(value);
  const same = (left, right) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  const workspace = () => D.state.workspace.id;
  const now = () => D.aNow();
  const safe = value => D.aSafeTree(value);
  const targetRef = target => ({ kind: target.kind, id: target.id, workspaceId: workspace() });
  const fail = (message, status = 'failed', extra = {}) => ({ ok: false, status, message, ...extra });
  const fieldsByKind = { case: ['title', 'priority'], project: ['title', 'due'], task: ['title', 'priority', 'due'] };
  const metadataKeys = { case: ['title', 'description', 'expected', 'owner', 'priority'], project: ['title', 'description', 'expected', 'owner', 'due'], task: ['title', 'owner', 'due', 'priority', 'type', 'summary'] };
  const businessKeys = ['cases', 'projects', 'tasks', 'homeActivities', 'lastBusinessAt'];

  function ownerObject(target) {
    if (!target || !safe(target) || !['case', 'project', 'task'].includes(target.kind)) return null;
    return D.aOwnerObject(target);
  }
  function liveSession(session) {
    const live = D.aSession(session?.id);
    return live && safe(live.owner) && D.aOwnerObject(live.owner) ? live : null;
  }
  function scopeAllows(session, target) {
    const live = liveSession(session), item = ownerObject(target);
    if (!live || !item) return false;
    const owner = live.owner;
    if (owner.kind === 'space') return owner.id === workspace();
    if (owner.kind === target.kind && owner.id === target.id) return true;
    if (owner.kind === 'case') return ['project', 'task'].includes(target.kind) && item.caseId === owner.id;
    if (owner.kind === 'project') return target.kind === 'task' && item.projectId === owner.id && item.caseId === D.pProject(owner.id)?.caseId;
    return false;
  }
  function properties(target, item = ownerObject(target)) {
    if (!item) return null;
    const result = Object.fromEntries(metadataKeys[target.kind].map(key => [key, item[key] ?? '']));
    if (target.kind === 'task') result.priority = D.tPriority(item);
    if (target.kind === 'case') result.priority = ['high', 'normal', 'low'].includes(item.priority) ? item.priority : 'normal';
    return result;
  }
  function parentState(target, item) {
    if (target.kind === 'case') return null;
    const cs = D.cReadState(item.caseId), ps = target.kind === 'task' && item.projectId ? D.pReadState(item.projectId) : null;
    return { caseId: item.caseId, caseReadState: cs.status, caseStatus: cs.item?.status || null, projectId: target.kind === 'task' ? item.projectId || null : null, projectReadState: ps?.status || null, projectStatus: ps?.item?.status || null, taskSection: ps?.item ? D.pSectionState(ps.item, 'tasks') : null };
  }
  D.aMetadataBaseline = target => {
    const item = ownerObject(target);
    if (!item) return null;
    const parent = parentState(target, item);
    if (parent?.caseReadState === 'foreign' || parent?.projectReadState === 'foreign') return null;
    let version = 1, round = null;
    if (target.kind === 'case') {
      version = (item.events || []).filter(event => safe(event) && (event.kind === 'edited' || event.kind === 'correction') && event.detail?.kind === 'case-edit').length + 1;
      round = D.cCurrentRound?.(item) || 1;
    } else if (target.kind === 'project') {
      const book = D.pEnsureRecords(item); version = book.coreVersion; round = D.pRound(item);
    } else version = Number.isInteger(item.managementVersion) && item.managementVersion > 0 ? item.managementVersion : 1;
    return { target: targetRef(target), properties: properties(target, item), version, round, status: item.status, parent };
  };

  function validDate(value) {
    if (value === '') return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  function normalizedChanges(target, changes) {
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return null;
    const keys = Object.keys(changes);
    if (!keys.length || keys.some(key => !fieldsByKind[target.kind]?.includes(key))) return null;
    const out = Object.fromEntries(keys.map(key => [key, String(changes[key] ?? '').trim()]));
    if (Object.hasOwn(out, 'title') && (!out.title || out.title.length > (target.kind === 'task' ? 240 : 100))) return null;
    if (Object.hasOwn(out, 'priority') && !['high', 'normal', 'low'].includes(out.priority)) return null;
    if (Object.hasOwn(out, 'due') && !validDate(out.due)) return null;
    return out;
  }
  function fingerprint(intent) {
    return D.aFingerprint ? D.aFingerprint({ target: targetRef(intent.target), changes: intent.changes, baseline: intent.baseline, reason: intent.reason || '', explicit: intent.explicit }) : JSON.stringify(intent);
  }
  function formalEvents(target) {
    const item = ownerObject(target);
    return item ? (item.events || []).filter(event => safe(event) && (target.kind === 'case' ? event.caseId === item.id : target.kind === 'project' ? event.projectId === item.id : event.taskId === item.id)) : [];
  }
  function operationEvent(target, id) {
    const entries = formalEvents(target).filter(event => event.assistance?.operationId === id);
    return entries.length === 1 ? entries[0] : null;
  }
  function eventValues(event) {
    const snapshot = event?.snapshot || event?.detail?.snapshot;
    return { before: event?.before || snapshot?.before || null, after: event?.after || snapshot?.after || null };
  }
  function hasNativeOperation(target, operationId, event) {
    const item = ownerObject(target);
    if (!item || !event) return false;
    if (target.kind === 'case') return ['edited', 'correction'].includes(event.kind) && event.detail?.kind === 'case-edit';
    const operation = target.kind === 'task' ? item.operations?.[operationId] : D.pEnsureRecords(item).operations?.[operationId];
    return Boolean(operation && operation.kind === event.kind && (target.kind === 'task' || operation.id === event.id));
  }
  function actor() { return D.tActor ? D.tActor() : D.state.profile?.name || '原操作者未知'; }
  function receipt(operationId, target, status, message, extra = {}) {
    return { operationId, ok: status === 'saved' || status === 'draft', status, target: targetRef(target), actor: actor(), at: now(), message, ...extra };
  }
  function saveIndex(entry) {
    D.aEnsure().operations[entry.operationId] = entry;
    D.aSave();
    return entry;
  }
  function indexResult(entry) {
    const { operationId, ok, status, target, actor: by, at, message, before, after, businessRef, duplicate } = entry;
    return { operationId, ok, status, target: clone(target), actor: by, at, message, ...(before ? { before: clone(before) } : {}), ...(after ? { after: clone(after) } : {}), ...(businessRef ? { businessRef: clone(businessRef) } : {}), ...(duplicate ? { duplicate: true } : {}) };
  }
  D.aQueryOperation = (session, operationId) => {
    const live = liveSession(session), entry = D.aEnsure().operations[operationId];
    if (!live || !entry || entry.conversationId !== live.id || !safe(entry) || !scopeAllows(live, entry.target)) return fail('原操作不在本对话当前可读范围，未借用其他回执。', 'unknown', { operationId });
    const event = operationEvent(entry.target, operationId);
    if (event && hasNativeOperation(entry.target, operationId, event) && event.assistance?.conversationId === live.id && event.assistance?.fingerprint === entry.fingerprint) {
      const values = eventValues(event), changes = normalizedChanges(entry.target, entry.intent?.changes);
      if (changes && values.after && Object.entries(changes).every(([key, value]) => values.after[key] === value)) {
        const result = receipt(operationId, entry.target, 'saved', '已按原正式业务记录核对成功；没有再次执行修改。', { ...values, actor: event.actor || actor(), at: event.at || entry.at, businessRef: { kind: entry.target.kind, id: entry.target.id, eventId: event.id, operationId, version: entry.businessRef?.version ?? null } });
        Object.assign(entry, clone(result)); D.aSave(); return result;
      }
    }
    if (['failed', 'not-applied', 'conflict'].includes(entry.status) && !event) return receipt(operationId, entry.target, 'not-applied', '原操作未产生匹配的正式修改；可在原请求与基准仍有效时重试。', { before: clone(entry.before) });
    return receipt(operationId, entry.target, 'unknown', '原正式业务回执暂不可读或关系待核对，未按当前值猜测成功，也未重新执行。', { before: clone(entry.before) });
  };

  function metadataForm(target, item, changes, reason, baseline, operationId) {
    const data = new FormData(), values = { ...baseline.properties, ...changes };
    Object.entries(values).forEach(([key, value]) => data.set(key, value));
    data.set('operationId', operationId); data.set('reason', reason);
    if (target.kind === 'case') {
      data.set('id', item.id);
      if (!D.cWritable(item, 'core')) {
        if (!D.cWritable(item, 'correction') || Object.keys(changes).some(key => key !== 'title') || !reason) throw new Error('Case已结束。仅名称登记纠错可在填写原因后走原更正入口；其他计划属性需先恢复。');
        return { name: 'case-correct-name', data };
      }
      return { name: 'edit-case', data };
    }
    if (target.kind === 'project') {
      data.set('id', item.id); data.set('expectedRound', baseline.round); data.set('expectedVersion', baseline.version);
      if (!D.pWritable(item, 'core')) {
        if (!D.pWritable(item, 'correction') || Object.keys(changes).some(key => key !== 'title') || !reason) throw new Error('项目或Case已结束。仅名称登记纠错可在填写原因后走原更正入口；日期等新计划需先恢复。');
        data.set('mode', 'correct-name'); return { name: 'p-correct-name', data };
      }
      data.set('mode', 'edit'); return { name: 'edit-project', data };
    }
    data.set('taskId', item.id); data.set('expectedVersion', baseline.version);
    if ((D.tEnded(item) || !D.tCanNewWork(item)) && !reason) throw new Error('任务或父级已结束、暂不可读；本地登记纠错仍需明确原因，不会恢复业务执行。');
    if (item.due && !validDate(item.due)) data.set('legacyDueChoice', Object.hasOwn(changes, 'due') ? changes.due ? 'replace' : 'clear' : 'keep');
    return { name: 't-edit', data };
  }
  function injectAssistance(event, context) {
    if (!event?.id) return;
    event.assistance = clone(context);
    for (const collection of ['cases', 'projects', 'tasks']) for (const item of D.state[collection] || []) for (const row of item.events || []) if (row.id === event.id && safe(row)) row.assistance = clone(context);
    for (const row of D.state.homeActivities || []) if (row.id === event.id && safe(row)) row.assistance = clone(context);
  }
  function nativeWrite(form, context) {
    const businessBefore = Object.fromEntries(businessKeys.map(key => [key, { present: Object.hasOwn(D.state, key), value: clone(D.state[key]) }]));
    const originals = Object.fromEntries(['error', 'save', 'persistPersonal', 'commit', 'closeModal', 'render', 'toast', 'cEvent', 'pEvent', 'tEvent'].map(key => [key, D[key]]));
    const errors = [], events = [];
    try {
      D.error = message => { errors.push(String(message)); D.submitFailed = true; };
      D.save = () => true; D.persistPersonal = () => true;
      D.commit = () => {}; D.closeModal = () => {}; D.render = () => {}; D.toast = () => {};
      for (const key of ['cEvent', 'pEvent', 'tEvent']) if (typeof originals[key] === 'function') D[key] = (item, options = {}) => {
        const event = originals[key](item, { ...options, source: 'pi-management-simulation', assistance: clone(context) });
        injectAssistance(event, context); if (event?.id && !events.some(value => value.id === event.id)) events.push(clone(event)); return event;
      };
      const result = D.forms[form.name](form.data);
      if (result && typeof result.then === 'function') throw new Error('此管理入口需要异步业务确认，未将其当普通属性直接提交。');
      if (errors.length) throw new Error(errors[0]);
      return { ok: true, events, rollback };
    } catch (error) { rollback(); return { ok: false, error: error?.message || '原业务服务未保存。', events: [] }; }
    finally { Object.assign(D, originals); }
    function rollback() {
      for (const [key, saved] of Object.entries(businessBefore)) if (saved.present) D.state[key] = clone(saved.value); else delete D.state[key];
    }
  }
  D.aExecuteMetadata = (session, intent, operation) => {
    const live = liveSession(session), target = intent?.target, operationId = operation?.id;
    if (!live || !operationId || operation?.conversationId !== live.id || intent?.kind !== 'metadata' || !safe(intent) || !scopeAllows(live, target)) return fail('本次修改不属于当前准确对象或对话，未执行。', 'failed', { operationId });
    const previous = D.aEnsure().operations[operationId], digest = fingerprint(intent);
    if (previous) {
      if (previous.conversationId !== live.id || previous.fingerprint !== digest) return receipt(operationId, target, 'conflict', '原操作身份对应不同内容，未覆盖或重复执行。');
      const known = D.aQueryOperation(live, operationId);
      if (['saved', 'unknown'].includes(known.status)) return { ...known, duplicate: true };
    } else if (operationEvent(target, operationId)) return receipt(operationId, target, 'conflict', '正式记录已有该操作身份，未借另一对话重放。');
    const current = D.aMetadataBaseline(target), changes = normalizedChanges(target, intent.changes);
    const entryBase = { conversationId: live.id, runId: operation.runId, intent: clone(intent), fingerprint: digest };
    const reject = (message, status = 'failed') => {
      const result = receipt(operationId, target, status, message, { before: clone(current?.properties) });
      saveIndex({ ...entryBase, ...clone(result) }); return result;
    };
    if (intent.explicit !== true || !changes) return reject('需明确正式修改意图、对象与有效新值；本入口仅处理原模块已确认的本地轻属性。');
    if (!current || !safe(intent.baseline) || !same(current, intent.baseline)) return reject('本地对象、属性版本或父级状态已变化，原指令保留，请基于当前记录重新核对。', 'conflict');
    if (Object.entries(changes).every(([key, value]) => current.properties[key] === value)) return reject('这些属性已经是所述值，没有新增正式修改。', 'not-applied');
    if (operation.simulatedFailure) return reject('本次模拟部分失败发生在原业务提交前；该项未执行，原指令与基准已保留，可核对后沿原操作身份续办。');
    let form;
    try { form = metadataForm(target, ownerObject(target), changes, String(intent.reason || '').trim(), current, operationId); }
    catch (error) { return reject(error.message); }
    if (typeof D.forms[form.name] !== 'function') return reject('原业务保存入口暂不可用，未创建替代记录。');
    const assistance = { conversationId: live.id, runId: operation.runId, operationId, requestedAt: operation.at || null, fingerprint: digest };
    const write = nativeWrite(form, assistance);
    if (!write.ok) return reject(write.error);
    const after = D.aMetadataBaseline(target), event = operationEvent(target, operationId);
    if (!after || !event || Object.entries(changes).some(([key, value]) => after.properties[key] !== value) || Object.keys(current.properties).some(key => !Object.hasOwn(changes, key) && current.properties[key] !== after.properties[key]) || after.status !== current.status) {
      write.rollback(); return reject('原服务未形成与本次轻属性完全一致的结果，已保留原正式记录，未报告成功。');
    }
    const saved = receipt(operationId, target, 'saved', '已通过原业务服务保存本地管理属性；说明书、外部交接及执行状态未改变。', { before: current.properties, after: after.properties, actor: event.actor || actor(), at: event.at || now(), businessRef: { kind: target.kind, id: target.id, eventId: event.id, operationId, version: after.version } });
    D.aEnsure().operations[operationId] = { ...entryBase, ...clone(saved) };
    if (!D.aSave()) {
      write.rollback(); return reject('本地保存未完成，正式属性与业务记录已整体保留原状；原指令可核对后重试。');
    }
    if (operation.simulatedUnknown) {
      const unknown = receipt(operationId, target, 'unknown', '本次模拟回执未知，请核对原正式业务操作；没有自动再次修改。', { before: current.properties });
      Object.assign(D.aEnsure().operations[operationId], { status: 'unknown', ok: false, message: unknown.message }); D.aSave(); return unknown;
    }
    return saved;
  };

  function referenceProblem(session, candidate) {
    for (const ref of candidate.sourceRefs || []) {
      if (!safe(ref)) return '原候选资料不在当前可读空间。';
      const row = D.aResolveSource?.(ref, session);
      if (row && ['missing', 'unreadable', 'foreign', 'not-received'].includes(row.state)) return '原候选的准确来源已不可读或尚未接收，未用新版替代。';
    }
    return '';
  }
  function exactDelivery(target, fields) {
    const task = ownerObject(target), id = fields.deliveryId || fields.delivery, version = Number(fields.deliveryVersion ?? fields.version);
    if (target.kind !== 'task' || !task || !id || !Number.isInteger(version)) return null;
    return (task.deliveries || []).find(row => row.id === id && Number(row.version) === version && (!fields.handoffId || row.handoffId === fields.handoffId) && safe(row)) || null;
  }
  function exactHandoff(target, candidate) {
    const task = ownerObject(target), fields = candidate.fields || {}, id = fields.handoffId || fields.handoff || target.basis?.handoffId;
    return target.kind === 'task' && task && id ? D.eHandoff(task, id) : null;
  }
  function externalBasis(basis) {
    if (basis?.kind === 'handoff') return { kind: 'handoff', handoffId: basis.handoffId || null };
    if (basis?.kind === 'delivery') return { kind: 'delivery', deliveryId: basis.deliveryId || null, deliveryVersion: basis.deliveryVersion == null ? null : String(basis.deliveryVersion), handoffId: basis.handoffId || null };
    return null;
  }
  function selectedBasisProblem(session, target, fields, requireHandoff) {
    if (target?.kind !== 'task') return '';
    const frozen = externalBasis(target.basis), sameOwner = session.owner.kind === 'task' && session.owner.id === target.id;
    if (sameOwner && !same(frozen, externalBasis(session.owner.basis)) && (frozen || externalBasis(session.owner.basis))) return '本对话后来选定的准确协作依据与原候选或原请求不同；原内容保留，未借新依据重新绑定。';
    if (!frozen) return '';
    const task = ownerObject(target);
    let expectedHandoffId = null;
    if (frozen.kind === 'handoff') {
      if (!frozen.handoffId) return '原候选或原请求明确未选定准确交接；请先明确来源，没有回退当前有效委托。';
      const handoff = task && D.eHandoff(task, frozen.handoffId);
      if (!handoff || !safe(handoff)) return '原选定交接暂不可读，未改用当前有效或其他交接。';
      expectedHandoffId = handoff.id;
      if (!requireHandoff) {
        const delivery = exactDelivery(target, fields), basis = delivery && D.eDeliveryBasis(task, delivery);
        if (!delivery || !basis?.handoff || basis.handoff.id !== expectedHandoffId) return '候选交付与原选定交接的准确归属不一致；两份原内容保留，未替换来源。';
      }
    } else {
      const original = exactDelivery(target, { deliveryId: frozen.deliveryId, deliveryVersion: frozen.deliveryVersion });
      if (!original) return '原选定的准确交付暂不可读，没有换用其他成果或当前委托。';
      if (!requireHandoff && !D.eReceiptOf(task, original).received) return '原选定的准确交付尚未接收，意见或审阅仍按原模块条件核对，未换用其他成果。';
      const basis = D.eDeliveryBasis(task, original);
      expectedHandoffId = basis?.handoff?.id || null;
      if (requireHandoff && !expectedHandoffId) return '这份准确交付没有已核实的原外部交接；本地核对意见可保留，外部澄清或控制未借用当前委托。';
      if (!requireHandoff) {
        const delivery = exactDelivery(target, fields);
        if (!delivery || delivery.id !== original.id || Number(delivery.version) !== Number(original.version)) return '候选或原请求不属于原选定的准确交付版本，未改用其他成果。';
      }
    }
    const requested = Object.hasOwn(fields, 'handoffId') ? fields.handoffId : Object.hasOwn(fields, 'handoff') ? fields.handoff : undefined;
    if (requested !== undefined && String(requested || '') !== String(expectedHandoffId || '')) return '候选或原请求的交接身份与原选定依据不一致；没有借当前有效委托补齐。';
    if (requireHandoff && frozen.kind === 'delivery' && requested === undefined) return '原请求缺少这份准确交付对应的交接身份，未自动绑定当前委托。';
    return '';
  }
  D.aCandidateState = (session, candidate) => {
    const live = liveSession(session);
    if (!live || !candidate || !safe(candidate) || !scopeAllows(live, candidate.target)) return { canApply: false, reason: '候选不在本对话准确对象及可读空间内。' };
    if (candidate.status === 'discarded') return { canApply: false, reason: '该候选已明确放弃，未改变业务。' };
    const problem = referenceProblem(live, candidate); if (problem) return { canApply: false, reason: problem };
    const target = candidate.target, item = ownerObject(target), fields = candidate.fields || {};
    if (['e-clarification', 'e-supplement', 'review-draft'].includes(candidate.kind)) {
      const basisProblem = selectedBasisProblem(live, target, fields, candidate.kind === 'e-clarification');
      if (basisProblem) return { canApply: false, reason: basisProblem };
    }
    if (candidate.kind === 'brief') {
      const allowed = Boolean(target.kind === 'task' && candidate.bProposal && safe(candidate.bProposal) && D.bCanEdit(item));
      return { canApply: allowed, ...(allowed ? {} : { reason: '准确说明书或父级当前不可编辑。' }) };
    }
    const current = D.aMetadataBaseline(target);
    if (candidate.baseline?.properties && !same(current, candidate.baseline)) return { canApply: false, reason: '候选基准或父级状态已变化；原建议和后来输入继续保留。' };
    let allowed = false;
    if (candidate.kind === 'case-feedback') allowed = target.kind === 'case' && D.cWritable(item, 'feedback');
    else if (['case-decision', 'case-edit'].includes(candidate.kind)) allowed = target.kind === 'case' && D.cWritable(item, candidate.kind === 'case-decision' ? 'decision' : 'core');
    else if (candidate.kind === 'project-edit') allowed = target.kind === 'project' && D.pWritable(item, 'core');
    else if (candidate.kind === 'project-milestone') allowed = target.kind === 'project' && D.pWritable(item, 'new-plan') && D.pSectionState(item, 'milestones') === 'ready';
    else if (candidate.kind === 'project-agreement') allowed = target.kind === 'project' && D.pWritable(item, 'agreement') && D.pSectionState(item, 'agreements') === 'ready';
    else if (candidate.kind === 'task-draft') {
      const caseId = target.kind === 'case' ? item.id : item.caseId, project = target.kind === 'project' ? item : target.kind === 'task' && item.projectId ? D.pProject(item.projectId) : null;
      allowed = D.cWritable(D.cCase(caseId), 'new-work') && !(target.kind === 'task' && item.projectId && !project) && (!project || D.pWritable(project, 'new-work'));
    } else if (candidate.kind === 'review-draft') {
      const delivery = exactDelivery(target, fields); allowed = Boolean(delivery && D.eDeliveryState(item, delivery).received && D.eGuard(item, 'new').ok);
    } else if (candidate.kind === 'e-clarification') allowed = Boolean(exactHandoff(target, candidate) && D.eGuard(item, 'control', exactHandoff(target, candidate)).ok);
    else if (candidate.kind === 'e-supplement') {
      const delivery = exactDelivery(target, fields); allowed = Boolean(delivery && D.eDeliveryState(item, delivery).received && D.eGuard(item, D.eReviewOf(item, delivery) ? 'correct' : 'review').ok);
    }
    return { canApply: Boolean(allowed), ...(allowed ? {} : { reason: '原对象、准确依据或父级状态暂不适用此草稿入口；原候选保留。' }) };
  };
  const descriptors = {
    'case-feedback': { action: 'case-feedback', form: 'case-feedback', fields: ['text', 'source', 'observedAt'] },
    'case-decision': { action: 'case-decision', form: 'case-decision', fields: ['title', 'reason'] },
    'case-edit': { action: 'edit-case', form: 'edit-case', fields: ['description', 'expected'] },
    'project-edit': { action: 'edit-project', form: 'edit-project', fields: ['description', 'expected'] },
    'project-milestone': { action: 'add-milestone', form: 'p-milestone', fields: ['title', 'note', 'due'] },
    'project-agreement': { action: 'project-agreements', form: 'p-agreement', fields: ['text', 'reason'] },
    'task-draft': { action: 'new-task', form: 'task-create', fields: ['title', 'initialBody', 'summary'] },
    'review-draft': { action: 'e-review-task', form: 'task-create', fields: ['title', 'initialBody', 'summary'] },
    'e-clarification': { action: 'e-message', form: 'e-message', fields: ['message'] },
    'e-supplement': { action: 'e-supplement', form: ['e-review', 'e-review-correct'], fields: ['reason'] }
  };
  const editableContents = {
    'task-draft': [['title', '任务名称', 'text'], ['initialBody', '任务说明书候选正文', 'textarea'], ['summary', '工作摘要', 'textarea']],
    'case-feedback': [['text', '反馈候选内容', 'textarea'], ['source', '来源说明候选', 'textarea'], ['observedAt', '实际观察时间（未知可空）', 'datetime-local']],
    'case-decision': [['title', '决定候选内容', 'text'], ['reason', '理由与依据候选', 'textarea']],
    'case-edit': [['description', '事项背景候选', 'textarea'], ['expected', '预期结果候选', 'textarea']],
    'project-edit': [['description', '项目范围候选', 'textarea'], ['expected', '预期交付候选', 'textarea']],
    'project-milestone': [['title', '节点名称', 'text'], ['note', '节点说明候选', 'textarea'], ['due', '节点日期', 'date']],
    'project-agreement': [['text', '共用约定候选正文', 'textarea'], ['reason', '修改说明候选', 'textarea']],
    'review-draft': [['title', '审阅任务名称', 'text'], ['initialBody', '审阅任务说明书候选', 'textarea'], ['summary', '审阅工作摘要', 'textarea']],
    'e-clarification': [['message', '澄清说明候选', 'textarea']],
    'e-supplement': [['reason', '补充意见候选', 'textarea']]
  };
  function storedCandidate(session, candidate) {
    const live = liveSession(session);
    if (!live || !candidate?.id) return null;
    for (const message of live.messages || []) {
      const current = (message.candidates || []).find(row => row.id === candidate.id);
      if (current && safe(current)) return { session: live, candidate: current };
    }
    return null;
  }
  function editEligibility(session, candidate) {
    if (['draft', 'saved', 'discarded'].includes(candidate.status) || ['draft', 'saved'].includes(candidate.result?.status)) return { canEdit: false, reason: '该候选已采用或放弃；已采用内容请在原业务编辑稿中继续调整。' };
    const state = D.aCandidateState(session, candidate);
    if (!state.canApply) return { canEdit: false, reason: state.reason || '原候选当前不可修改或采用。' };
    if (candidate.kind === 'brief') {
      const task = ownerObject(candidate.target), proposal = candidate.bProposal, draft = task && D.bDraft(task, false);
      if (!proposal || !draft || proposal.taskId !== task.id || Number(proposal.baseVersion) !== Number(task.briefVersion) || Number(draft.baseVersion) !== Number(proposal.baseVersion) || Number(draft.revision) !== Number(proposal.draftRevision) || typeof proposal.originalBody !== 'string' || proposal.originalBody !== draft.body) return { canEdit: false, reason: '说明书建议的准确保存版或编辑稿已变化；原建议与后来输入均保留，请重新核对，未重置基准。' };
    }
    return { canEdit: true };
  }
  function localDateTime(value) {
    if (value && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value))) return new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(0, 16);
    return String(value ?? '');
  }
  function editFieldRows(candidate) {
    if (candidate.kind === 'brief') return [{ key: 'body', label: candidate.bProposal.mode === 'selection' ? '准确选段的建议替换正文' : '建议全文', value: String(candidate.body ?? candidate.bProposal.body ?? ''), type: 'textarea' }];
    const fields = candidate.fields || {}, defaults = {};
    if (candidate.kind === 'review-draft') {
      const delivery = exactDelivery(candidate.target, fields);
      if (delivery) {
        defaults.title = '专业审阅：' + delivery.title + ' · 交付 v' + delivery.version;
        defaults.initialBody = `# 专业审阅\n\n审阅原Task ${candidate.target.id} 的准确交付 ${delivery.id} v${delivery.version}。\n\n请对照其冻结核对依据，提供专业意见、证据与限制；不直接代替负责人验收。`;
      }
    }
    if (candidate.kind === 'task-draft') defaults.initialBody = candidate.body;
    if (candidate.kind === 'e-clarification') defaults.message = fields.text ?? candidate.body;
    if (candidate.kind === 'e-supplement') defaults.reason = fields.text ?? candidate.body;
    return (editableContents[candidate.kind] || []).map(([key, label, type]) => {
      const value = fields[key] ?? defaults[key] ?? '';
      return { key, label, value: type === 'datetime-local' ? localDateTime(value) : String(value), type };
    });
  }
  D.aCandidateEditFields = (session, candidate) => {
    const owned = storedCandidate(session, candidate);
    return owned && editEligibility(owned.session, owned.candidate).canEdit ? editFieldRows(owned.candidate) : [];
  };
  D.aUpdateCandidate = (session, candidate, changes, { expectedRevision } = {}) => {
    const owned = storedCandidate(session, candidate);
    if (!owned) return fail('原候选不在本对话当前可读范围，未修改其他候选。');
    const live = owned.session, current = owned.candidate, eligible = editEligibility(live, current);
    if (!eligible.canEdit) return fail(eligible.reason, 'conflict', { candidateId: current.id });
    const revision = Number(current.editRevision) || 0;
    if (expectedRevision != null && (!Number.isInteger(expectedRevision) || expectedRevision !== revision)) return fail('候选已有后来的修改，原候选和本表单输入均保留，请重新核对。', 'conflict', { candidateId: current.id });
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return fail('候选修改内容格式不可读，未修改原建议。');
    const rows = editFieldRows(current), allowed = new Set(rows.map(row => row.key)), keys = Object.keys(changes);
    if (current.kind !== 'brief') allowed.add('adoptionMode');
    if (keys.some(key => !allowed.has(key) || typeof changes[key] !== 'string')) return fail('仅可修改列出的候选内容和采用方式；目标、基准、引用及准确绑定保持锁定。', 'failed', { candidateId: current.id });
    if (Object.hasOwn(changes, 'adoptionMode') && !['append', 'replace'].includes(changes.adoptionMode)) return fail('请选择明确的追加或替换方式，原候选保持。');
    for (const row of rows) if (Object.hasOwn(changes, row.key)) {
      const value = changes[row.key];
      if (row.type === 'date' && !validDate(value)) return fail('候选日期需为空或有效的完整年月日。');
      if (row.type === 'datetime-local' && value && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value) || !validDate(value.slice(0, 10)) || !Number.isFinite(Date.parse(value + '+08:00')))) return fail('观察时间需为实际本地日期时间；未知可保持空白。');
    }
    const before = Object.fromEntries(rows.map(row => [row.key, row.value])), after = { ...before };
    for (const row of rows) if (Object.hasOwn(changes, row.key)) after[row.key] = changes[row.key];
    const modeBefore = current.mode || 'replace', modeAfter = changes.adoptionMode || modeBefore;
    const changedFields = rows.filter(row => before[row.key] !== after[row.key]).map(row => row.key);
    if (modeBefore !== modeAfter) changedFields.push('adoptionMode');
    if (!changedFields.length) return { ok: true, status: 'pending', candidateId: current.id, editRevision: revision, changedFields: [], message: '候选内容未变化，可以沿原准确基准继续采用。' };
    const backup = clone(current), previousUpdatedAt = live.updatedAt, previousRevision = live.revision;
    if (current.kind === 'brief') { current.body = after.body; current.bProposal.body = after.body; }
    else {
      current.fields ??= {};
      Object.assign(current.fields, after);
      if (current.kind === 'e-clarification' && Object.hasOwn(current.fields, 'text')) current.fields.text = after.message;
      if (current.kind === 'e-supplement' && Object.hasOwn(current.fields, 'text')) current.fields.text = after.reason;
      current.body = rows.map(row => '## ' + row.label + '\n\n' + (after[row.key] || '（留空）')).join('\n\n');
      current.mode = modeAfter;
    }
    const editedAt = now();
    current.edits ??= [];
    current.edits.push({ id: D.aUid('candidate-edit'), at: editedAt, actor: actor(), before: clone(before), after: clone(after), modeBefore, modeAfter, previousResult: clone(current.result || null) });
    current.editRevision = revision + 1; current.status = 'pending'; delete current.result;
    live.updatedAt = editedAt; live.revision = (Number(live.revision) || 0) + 1;
    if (!D.aSave()) {
      for (const key of Object.keys(current)) delete current[key];
      Object.assign(current, backup); live.updatedAt = previousUpdatedAt; live.revision = previousRevision;
      return fail('候选修改尚未成功保存，原候选已还原；本编辑表单输入仍保留，未采用或写入业务。', 'failed', { candidateId: current.id });
    }
    return { ok: true, status: 'pending', candidateId: current.id, editRevision: current.editRevision, changedFields, message: '仅候选内容已修改并保留修改记录；目标、版本、选段和准确来源不变，尚未采用到业务稿。' };
  };
  function draftDataset(candidate) {
    const target = candidate.target, item = ownerObject(target), fields = candidate.fields || {}, dataset = { id: target.id };
    if (candidate.kind === 'task-draft') {
      dataset.case = target.kind === 'case' ? item.id : item.caseId;
      dataset.project = target.kind === 'project' ? item.id : target.kind === 'task' ? item.projectId || '' : '';
      if (target.kind === 'task' && D.tEnded(item)) dataset.followupOf = item.id;
    }
    if (['review-draft', 'e-supplement'].includes(candidate.kind)) {
      const delivery = exactDelivery(target, fields); dataset.delivery = delivery.id; dataset.version = String(delivery.version); dataset.handoff = delivery.handoffId || '';
    }
    if (candidate.kind === 'e-clarification') dataset.handoff = exactHandoff(target, candidate).id;
    return dataset;
  }
  function restoreProtectedDraft(form, snapshots) {
    D.state.personal.drafts = clone(snapshots);
    const old = form.dataset.draftKey && snapshots[form.dataset.draftKey];
    if (old && !Object.hasOwn(old.values || {}, 'reviewOf')) form.querySelector('[name="reviewOf"]')?.remove();
    D.restoreDrafts?.();
    D.aSave();
  }
  function prepareBrief(session, candidate) {
    const task = ownerObject(candidate.target), proposal = clone(candidate.bProposal);
    if (!proposal || !task || proposal.taskId !== task.id) return fail('原说明书候选的准确Task或基准缺失。');
    if (typeof candidate.body === 'string') proposal.body = candidate.body;
    const drafts = clone(D.state.personal.briefDrafts), backup = clone(D.state.personal.briefDraftBackups), savedPersist = D.persistPersonal, savedSave = D.save;
    let result;
    try { D.persistPersonal = () => true; D.save = () => true; result = D.bApplyProposal(task, proposal); }
    finally { D.persistPersonal = savedPersist; D.save = savedSave; }
    if (!result?.ok) return fail(result?.error || '原说明书候选已过期，未覆盖后来输入。', 'conflict', { target: targetRef(candidate.target) });
    if (!D.aSave()) {
      D.state.personal.briefDrafts = drafts; D.state.personal.briefDraftBackups = backup;
      return fail('采用到编辑稿的本地保存未完成，原稿与候选保留，未保存新版本。', 'failed', { target: targetRef(candidate.target) });
    }
    D.closeModal(); D.ui.briefEditingTask = task.id; D.go('task/' + task.id, { view: { taskTab: 'brief' } });
    return { ok: true, status: 'draft', target: targetRef(candidate.target), form: 'b-save', changedFields: ['body'], businessRef: { kind: 'brief', taskId: task.id, version: task.briefVersion, draftRevision: result.draft?.revision }, message: '建议已进入原说明书编辑稿；可继续修改，明确保存才形成新版本，未外发。' };
  }
  D.aPrepareProposal = (session, candidate) => {
    const state = D.aCandidateState(session, candidate);
    if (!state.canApply) return fail(state.reason, 'conflict', { target: candidate?.target ? clone(candidate.target) : null });
    if (candidate.kind === 'brief') return prepareBrief(session, candidate);
    const descriptor = descriptors[candidate.kind]; if (!descriptor) return fail('此候选尚无已确认的原业务草稿入口。');
    D.captureDrafts?.(); D.aCaptureComposer?.();
    const snapshots = clone(D.state.personal.drafts || {}), dataset = draftDataset(candidate);
    const savedPersist = D.persistPersonal, savedSave = D.save;
    let openError = null;
    try { D.persistPersonal = () => true; D.save = () => true; D.actions[descriptor.action]({ dataset }); }
    catch (error) { openError = error; }
    finally { D.persistPersonal = savedPersist; D.save = savedSave; }
    const forms = Array.isArray(descriptor.form) ? descriptor.form : [descriptor.form];
    const form = forms.map(name => document.querySelector('form[data-form="' + name + '"]')).find(Boolean);
    if (openError || !form) { D.state.personal.drafts = snapshots; return fail(openError?.message || '原业务入口未打开可填写草稿，候选保留，没有提交业务。', 'failed', { target: targetRef(candidate.target) }); }
    const originalDraft = form.dataset.draftKey && snapshots[form.dataset.draftKey];
    if (candidate.kind === 'review-draft' && originalDraft && ['title', 'initialBody', 'summary', 'reviewOf'].some(name => {
      const prior = originalDraft.values?.[name], field = form.elements.namedItem(name);
      return field && (prior == null ? name === 'reviewOf' : String(prior) !== field.value);
    })) {
      restoreProtectedDraft(form, snapshots);
      return fail('原专业审阅入口的预填与已有用户任务稿不同；原稿和准确审阅候选均保留，未覆盖标题、正文或审阅关系。', 'conflict', { target: targetRef(candidate.target), form: form.dataset.form, changedFields: [] });
    }
    const wanted = { ...candidate.fields };
    if (candidate.kind === 'e-clarification') wanted.message = wanted.message ?? wanted.text ?? candidate.body;
    if (candidate.kind === 'e-supplement') wanted.reason = wanted.reason ?? wanted.text ?? candidate.body;
    if (candidate.kind === 'task-draft' && wanted.initialBody == null && typeof candidate.body === 'string') wanted.initialBody = candidate.body;
    const fields = descriptor.fields.map(name => ({ name, field: form.elements.namedItem(name), value: wanted[name] })).filter(row => row.field && row.value != null);
    const conflicts = fields.filter(row => {
      const prior = originalDraft && Object.hasOwn(originalDraft.values || {}, row.name) ? String(originalDraft.values[row.name] ?? '') : null;
      return prior != null && prior !== String(row.value) && !(candidate.mode === 'append' && row.field.tagName === 'TEXTAREA');
    });
    if (conflicts.length) {
      restoreProtectedDraft(form, snapshots);
      return fail('已恢复用户未提交稿，与候选内容不同；两份均保留，未覆盖。可在原稿中人工调整或明确采用追加方式。', 'conflict', { target: targetRef(candidate.target), form: form.dataset.form, changedFields: [] });
    }
    const changedFields = [];
    for (const row of fields) {
      const before = row.field.value, text = String(row.value);
      const appendable = row.field.tagName === 'TEXTAREA' && candidate.mode === 'append';
      row.field.value = appendable && before ? !text || before === text || before.endsWith('\n\n' + text) ? before : before + '\n\n' + text : text;
      if (before !== row.field.value) changedFields.push(row.name);
      row.field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (candidate.kind === 'e-supplement') {
      const complete = form.elements.namedItem('completeTask'); if (complete) complete.value = 'no';
      const send = form.elements.namedItem('supplementAndSend'); if (send) send.checked = false;
    }
    if (['task-draft', 'review-draft'].includes(candidate.kind)) {
      const details = form.querySelector('details[data-t-create-details]'); if (details) details.open = true;
    }
    D.captureDrafts?.();
    if (!D.aSave()) return fail('内容已留在当前未提交表单，但本地持久保存未成功；候选保留，未提交业务。', 'failed', { target: targetRef(candidate.target), form: form.dataset.form, changedFields });
    return { ok: true, status: 'draft', target: targetRef(candidate.target), form: form.dataset.form, changedFields, message: '候选已带入原业务未提交表单，请核对内容与准确来源；尚未保存、外发、验收或发布。' };
  };

  const businessActions = {
    'e-dispatch': 'task', 'e-review': 'task', 'e-stop': 'task', 'e-withdraw': 'task', 'e-local-end': 'task',
    'complete-project': 'project', 'reopen-project': 'project', 'close-case': 'case', 'reopen-case': 'case', 't-terminate': 'task', 't-restore': 'task'
  };
  D.aOpenBusinessAction = (session, intent) => {
    const target = intent?.target, type = businessActions[intent?.action];
    const live = liveSession(session);
    if (!live || intent?.kind !== 'business' || !safe(intent) || !type || type !== target?.kind || !scopeAllows(live, target) || !D.actions[intent.action]) return fail('该动作不在当前准确对象的已确认业务入口内，未执行。');
    const params = intent.params || {}, dataset = { id: target.id };
    if (['e-review', 'e-stop', 'e-withdraw'].includes(intent.action)) {
      const problem = selectedBasisProblem(live, target, params, intent.action !== 'e-review');
      if (problem) return fail(problem, 'conflict', { target: targetRef(target) });
    }
    if (intent.action === 'e-review') {
      const delivery = exactDelivery(target, params); if (!delivery) return fail('请明确选择可读的原交付及准确版本，未采用当前最新交付代替。');
      dataset.delivery = delivery.id; dataset.version = String(delivery.version); dataset.handoff = delivery.handoffId || '';
      if (['accepted', 'supplement', 'rejected'].includes(params.decision)) dataset.decision = params.decision;
    }
    if (['e-stop', 'e-withdraw'].includes(intent.action)) {
      const id = params.handoffId || params.handoff || target.basis?.handoffId, handoff = id && D.eHandoff(ownerObject(target), id);
      if (!handoff) return fail('原委托准确身份暂不可读，未选择另一轮停止或撤回。');
      dataset.handoff = handoff.id;
    }
    D.captureDrafts?.(); D.aCaptureComposer?.();
    const previous = D.ui.modal;
    D.actions[intent.action]({ dataset });
    if (!D.ui.modal || D.ui.modal === previous) return fail('原业务确认入口当前不可用；已有记录保持原样。');
    return { ok: true, status: 'draft', target: targetRef(target), form: D.ui.modal.form || null, message: '已打开原业务确认；仍须在该入口明确提交，助手没有代为发送、验收、发布或改变结束状态。' };
  };
})(window.Demo);
