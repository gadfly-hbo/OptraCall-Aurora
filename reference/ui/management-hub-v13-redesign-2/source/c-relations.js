(function (D) {
  'use strict';
  const h = D.h;
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  const cleanText = value => typeof value === 'string' && value.trim() ? value : null;
  const exactVersion = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const number = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  const inSpace = item => Boolean(item && (!item.workspaceId || item.workspaceId === D.state.workspace?.id));
  const admitted = item => !['draft', 'candidate', 'unconfirmed'].includes(item?.status);
  const refKinds = ['goal', 'strategy', 'asset', 'delivery'];
  function parseReference(value) {
    let input = value;
    if (typeof input === 'string') { try { input = JSON.parse(input); } catch (_) { return null; } }
    if (!inSpace(input) || !refKinds.includes(input.kind) || typeof input.id !== 'string' || !input.id) return null;
    const ref = { kind: input.kind, id: input.id, version: exactVersion(input.version) };
    if (input.kind === 'delivery') { if (typeof input.deliveryId !== 'string' || !input.deliveryId) return null; ref.deliveryId = input.deliveryId; }
    if (typeof input.label === 'string') ref.label = input.label;
    return ref;
  }
  const refKey = ref => `${ref.kind}:${ref.id}:${ref.deliveryId || ''}:${ref.version || 'unknown'}`;
  const jsonRef = ref => JSON.stringify({ kind: ref.kind, id: ref.id, ...(ref.deliveryId ? { deliveryId: ref.deliveryId } : {}), version: ref.version });
  const mainRef = c => c?.goalId ? { kind: 'goal', id: c.goalId, version: exactVersion(c.goalVersion) } : null;
  const goalById = id => (D.state.goals || []).find(item => item.id === id);
  const strategyById = id => (D.state.strategies || []).find(item => item.id === id);
  function goalDefinition(goal, version) {
    if (!inSpace(goal) || !version) return null;
    const saved = Number(goal.version) === version ? goal : (goal.history || []).find(item => Number(item.version) === version) || null;
    return inSpace(saved) && admitted(saved) ? saved : null;
  }
  function localAssetVersion(asset, version) {
    if (!inSpace(asset) || !version) return null;
    if (Number(asset.version) === version) return admitted(asset) ? asset : null;
    const saved = (asset.revisions || []).find(item => Number(item.version) === version);
    if (saved) return inSpace(saved) && admitted(saved) ? saved : null;
    // previousContent is an explicit old body only. It carries no historical source/title/period.
    if (Number(asset.version) - 1 === version && typeof asset.previousContent === 'string') return { version, content: asset.previousContent };
    return null;
  }
  function unavailable(ref, reason, meta = {}) {
    return { readable: false, title: '原参考记录', version: ref?.version || null, content: '', source: null, period: null, reason, meta };
  }
  function goalFields(definition) {
    return { title: cleanText(definition?.title), target: number(definition?.target), unit: cleanText(definition?.unit), period: cleanText(definition?.period), source: cleanText(definition?.source), note: cleanText(definition?.note || definition?.reason), owner: cleanText(definition?.owner) };
  }
  const fieldLine = (name, value) => `${name}：${value === null || value === undefined ? '此版本未记录' : value}`;
  function observationsFor(goal, definition, version) {
    if (!definition || !cleanText(definition.unit) || !cleanText(definition.period)) return [];
    return (goal.observations || []).filter(observation =>
      Number(observation.goalVersion) === version && own(observation, 'goalVersion') &&
      cleanText(observation.unit) === cleanText(definition.unit) && cleanText(observation.period) === cleanText(definition.period) &&
      number(observation.value) !== null && inSpace(observation));
  }
  D.cGoalSummary = function (c) {
    if (!c?.goalId || !inSpace(c) || D.cCase && !D.cCase(c.id)) return null;
    const version = exactVersion(c.goalVersion), goal = goalById(c.goalId);
    const common = { id: c.goalId, version, currentVersion: inSpace(goal) ? exactVersion(goal.version) : null, current: null, target: null, unit: null, period: null, source: null, definitionSource: null, observationSource: null, observedAt: null, observationReadable: false, definitionReadable: false, readable: false, unknownBinding: !version, hasNewerVersion: Boolean(version && inSpace(goal) && Number(goal.version) > version) };
    if (!inSpace(goal)) return { ...common, title: '原关联目标', note: '原目标不存在或不在当前空间可读范围，保留原引用。' };
    if (!version) return { ...common, title: '原关联目标 · 绑定版本未知', note: '旧关联没有明确版次；不会按当前目标补填原绑定。', meta: { currentTitle: goal.title } };
    const definition = goalDefinition(goal, version);
    if (!definition) return { ...common, title: `目标 ${goal.id} · v${version}`, note: '该准确目标版本的定义快照未保存，不能使用最新版替代。', meta: { currentTitle: goal.title } };
    const fields = goalFields(definition), matches = observationsFor(goal, definition, version), observation = matches[0] || null;
    const missing = ['target', 'unit', 'period', 'source'].filter(key => fields[key] === null);
    let note = fields.note || '';
    if (missing.length) note += `${note ? ' ' : ''}此版本部分字段未记录：${missing.map(key => ({ target: '目标值', unit: '单位', period: '期间', source: '来源' })[key]).join('、')}。`;
    if (!observation) note += `${note ? ' ' : ''}${(goal.observations || []).length ? '现有实绩的目标版本、期间或单位与此定义不匹配，或依据不完整；不混用数值。' : '尚无明确匹配此版本、期间和单位的实绩记录；不从当前汇总值回填。'}`;
    if (common.hasNewerVersion) note += ' 目标已有新版，当前仍沿用原关联；需要显式更新。';
    return { ...common, title: fields.title || `目标 ${goal.id} · 历史名称未记录`, definitionReadable: true, observationReadable: Boolean(observation), readable: Boolean(observation && fields.target !== null), target: fields.target, current: observation ? number(observation.value) : null, unit: fields.unit, period: fields.period,
      source: observation ? cleanText(observation.source) : fields.source, definitionSource: fields.source, observationSource: observation ? cleanText(observation.source) : null,
      observedAt: observation ? observation.observedAt || observation.date || null : null, note, meta: { missingFields: missing, matchingObservationCount: matches.length, currentTitle: Number(goal.version) === version ? null : goal.title, observation: observation ? structuredClone(observation) : null } };
  };
  D.homeGoal = c => D.cGoalSummary(c);
  D.cReferences = function (c) {
    if (!inSpace(c) || D.cCase && !D.cCase(c.id)) return [];
    const primary = mainRef(c), seen = new Set(primary ? [refKey(primary)] : []), result = [];
    for (const value of c.references || []) {
      const ref = parseReference(value);
      if (!ref || ref.kind === 'delivery' || seen.has(refKey(ref))) continue;
      seen.add(refKey(ref)); result.push(ref);
    }
    return result;
  };
  D.cResolveReference = function (value) {
    const ref = parseReference(value);
    if (!ref) return unavailable(null, '参考身份不完整或格式无法识别。');
    if (!ref.version) return unavailable(ref, '参考未记录准确版本；不会自动采用当前版本。');
    if (ref.kind === 'goal') {
      const goal = goalById(ref.id); if (!inSpace(goal)) return unavailable(ref, '原目标不存在或不在当前空间。');
      const definition = goalDefinition(goal, ref.version); if (!definition) return unavailable(ref, '该目标准确定义快照未保存。', { currentVersion: goal.version });
      const fields = goalFields(definition), observation = observationsFor(goal, definition, ref.version)[0] || null;
      const content = [fieldLine('目标名称', fields.title), fieldLine('确认目标值', fields.target), fieldLine('单位', fields.unit), fieldLine('期间', fields.period), fieldLine('确认来源', fields.source), fieldLine('负责人', fields.owner), fieldLine('当时说明', fields.note), '', observation ? [fieldLine('匹配实绩', number(observation.value)), fieldLine('实绩来源', cleanText(observation.source)), fieldLine('观察截至', observation.observedAt || observation.date || null)].join('\n') : '实绩：没有找到版本、期间和单位均明确匹配的记录，不引用当前汇总值。'].join('\n');
      return { readable: true, title: fields.title || `目标 ${goal.id} · 历史名称未记录`, version: ref.version, content, source: fields.source, period: fields.period, reason: null,
        meta: { kind: 'goal', currentVersion: goal.version, history: Number(goal.version) !== ref.version, definition: structuredClone(fields), observation: observation ? structuredClone(observation) : null, observationReadable: Boolean(observation), missingFields: Object.keys(fields).filter(key => fields[key] === null) } };
    }
    if (ref.kind === 'asset') {
      const asset = D.findAsset(ref.id); if (!inSpace(asset)) return unavailable(ref, '原知识资产不存在或不在当前空间。');
      const saved = localAssetVersion(asset, ref.version); if (!saved || typeof saved.content !== 'string' || !saved.content) return unavailable(ref, '该知识版本正文未保存或暂不可读。', { currentVersion: asset.version });
      return { readable: true, title: cleanText(saved.title) || `知识 ${asset.id} · 历史名称未记录`, version: ref.version, content: saved.content, source: cleanText(saved.source), period: cleanText(saved.period), reason: null, meta: { kind: 'asset', currentVersion: asset.version, history: Number(asset.version) !== ref.version, missingFields: ['title', 'source', 'period'].filter(key => !cleanText(saved[key])) } };
    }
    if (ref.kind === 'strategy') {
      const strategy = strategyById(ref.id); if (!inSpace(strategy)) return unavailable(ref, '原战略不存在或不在当前空间。');
      const definition = Number(strategy.version) === ref.version ? strategy : (strategy.history || []).find(item => Number(item.version) === ref.version);
      if (!inSpace(definition) || !admitted(definition)) return unavailable(ref, '该战略版本身份未保存或尚未确认。', { currentVersion: strategy.version });
      const asset = D.findAsset(strategy.assetId); if (!inSpace(asset)) return unavailable(ref, '战略对应的方案来源不存在或不在当前空间。');
      const saved = localAssetVersion(asset, ref.version);
      if (!saved || typeof saved.content !== 'string' || !saved.content) return unavailable(ref, '该战略准确版本的方案正文未保存。', { currentVersion: strategy.version });
      return { readable: true, title: cleanText(definition.title) || cleanText(saved.title) || `战略 ${strategy.id} · 历史名称未记录`, version: ref.version, content: saved.content,
        source: cleanText(definition.source) || cleanText(saved.source), period: cleanText(definition.period) || cleanText(saved.period), reason: null, meta: { kind: 'strategy', currentVersion: strategy.version, history: Number(strategy.version) !== ref.version, assetId: asset.id } };
    }
    const task = D.findTask(ref.id);
    if (!inSpace(task) || task.caseId && !D.cCase(task.caseId)) return unavailable(ref, '原交付任务不存在或不在当前可读空间。');
    if (task.projectId) { const project = (D.state.projects || []).find(item => item.id === task.projectId); if (!inSpace(project) || project.caseId !== task.caseId) return unavailable(ref, '交付任务的项目归属存在异常，需先核对来源。'); }
    const delivery = (task.deliveries || []).find(item => item.id === ref.deliveryId && Number(item.version) === ref.version && item.received === true);
    if (!delivery || !inSpace(delivery)) return unavailable(ref, '该准确交付尚未接收到本地、已不可读或不在当前空间。');
    if (typeof delivery.content !== 'string' || !delivery.content) return unavailable(ref, '该交付有接收记录，但准确正文尚未保存。');
    return { readable: true, title: cleanText(delivery.title) || `交付 ${ref.deliveryId}`, version: ref.version, content: delivery.content, source: cleanText(delivery.source) || cleanText(delivery.author), period: cleanText(delivery.period), reason: null, meta: { kind: 'delivery', taskId: task.id, caseId: task.caseId, deliveryId: delivery.id, receivedAt: delivery.pulledAt || delivery.date || null, preserved: Boolean(delivery.preserved) } };
  };
  function knownVersions(item, historyKey) {
    const values = new Set([exactVersion(item.version)]);
    for (const record of item[historyKey] || []) values.add(exactVersion(record.version));
    return [...values].filter(Boolean).sort((a, b) => b - a);
  }
  D.cReferenceOptions = function (c) {
    if (c && !D.cCase(c.id)) return [];
    const output = [], seen = new Set();
    const add = ref => {
      if (!ref.version || seen.has(refKey(ref))) return;
      seen.add(refKey(ref)); const resolved = D.cResolveReference(ref);
      const kind = ({ goal: '目标', strategy: '战略', asset: '知识', delivery: '已接收交付' })[ref.kind];
      output.push({ value: jsonRef(ref), label: `${kind} · ${resolved.title} · v${ref.version}${resolved.readable ? '' : '（准确正文未保存或不可读）'}`, readable: resolved.readable, ref });
    };
    for (const goal of (D.state.goals || []).filter(item => inSpace(item) && admitted(item))) for (const version of knownVersions(goal, 'history')) add({ kind: 'goal', id: goal.id, version });
    for (const strategy of (D.state.strategies || []).filter(item => inSpace(item) && admitted(item) && inSpace(D.findAsset(item.assetId)))) for (const version of knownVersions(strategy, 'history')) add({ kind: 'strategy', id: strategy.id, version });
    for (const asset of (D.state.assets || []).filter(item => inSpace(item) && admitted(item))) {
      const versions = knownVersions(asset, 'revisions');
      if (typeof asset.previousContent === 'string' && Number(asset.version) > 1 && !versions.includes(Number(asset.version) - 1)) versions.push(Number(asset.version) - 1);
      for (const version of versions) add({ kind: 'asset', id: asset.id, version });
    }
    if (c && D.cCase(c.id)) for (const task of (D.state.tasks || []).filter(item => inSpace(item) && item.caseId === c.id)) {
      if (task.projectId) { const project = (D.state.projects || []).find(item => item.id === task.projectId); if (!inSpace(project) || project.caseId !== c.id) continue; }
      for (const delivery of task.deliveries || []) if (delivery.received === true && inSpace(delivery)) add({ kind: 'delivery', id: task.id, deliveryId: delivery.id, version: exactVersion(delivery.version) });
    }
    return output;
  };
  D.cOpenReference = function (value) {
    const ref = parseReference(value), resolved = D.cResolveReference(value);
    const kind = ({ goal: '目标', strategy: '战略', asset: '知识资产', delivery: '交付' })[ref?.kind] || '参考';
    D.showDetail(`${kind} · 准确引用`, `<div class="asset-detail-head"><span class="eyebrow">固定准确版本 · 只读</span><h2>${h(resolved.title)}</h2><span class="badge badge-${resolved.readable ? 'purple' : 'amber'}">${ref?.version ? 'v' + ref.version : '版本未明确'}</span></div><dl class="data-kv"><dt>来源</dt><dd>${h(resolved.source || '此版本未记录')}</dd><dt>期间</dt><dd>${h(resolved.period || '此版本未记录')}</dd>${resolved.meta.currentVersion ? `<dt>当前版本</dt><dd>v${h(resolved.meta.currentVersion)}（不会替换本引用）</dd>` : ''}</dl>${resolved.meta.adoptionState === 'stopped' ? '<p class="callout callout-amber">已停止采用；准确引用仍保留，不自动撤云或结束已有工作。</p>' : ''}${resolved.readable ? `<div class="asset-document">${h(resolved.content).replace(/\n/g, '<br>')}</div>` : `<div class="callout callout-amber">${h(resolved.reason)}保留原引用，不跳到最新版。</div>`}<p class="form-hint">参考关联不等于主目标、任务上下文或云端发布授权。查看不改写任何业务记录。</p>`);
  };
  function writableCase(id) {
    const c = D.cCase(id);
    if (!c) { D.error('该 Case 不存在、暂不可读或不在当前空间。'); return null; }
    if (!D.cWritable(c, 'link')) { D.error('Case 已结束。需要更新目标或业务参考时，请先明确重开。'); return null; }
    return c;
  }
  function optionForExisting(ref, options) {
    if (!ref || options.some(option => refKey(option.ref) === refKey(ref))) return '';
    return `<option value="${h(jsonRef(ref))}" selected>保留原关联 ${h(ref.id)} · ${ref.version ? 'v' + ref.version : '版本未知'}（原快照暂不可读）</option>`;
  }
  D.actions['link-case-goal'] = element => {
    const c = writableCase(element.dataset.id || element.dataset.case); if (!c) return;
    const current = mainRef(c), options = D.cReferenceOptions(c).filter(option => option.ref.kind === 'goal'), goal = current && goalById(current.id);
    D.openModal({ title: '关联一个主目标', description: '主目标可留空。选择已确认的准确版本并保存才更新关联；其他目标可以作为参考。', form: 'link-case-goal', submitLabel: '保存主目标关联', body: `<input type="hidden" name="id" value="${h(c.id)}">${current ? `<div class="callout callout-purple">原关联：${h(current.id)} · ${current.version ? 'v' + current.version : '版本未知'}${inSpace(goal) && Number(goal.version) !== Number(current.version) ? `；目标当前 v${goal.version}，不会自动换版。` : '。'}</div>` : ''}<div class="field"><label for="c-main-goal">主目标与准确版本</label><select id="c-main-goal" name="goalRef"><option value="">暂不关联主目标</option>${optionForExisting(current, options)}${options.map(option => `<option value="${h(option.value)}" ${current && refKey(option.ref) === refKey(current) ? 'selected' : ''}>${h(option.label)}</option>`).join('')}</select></div><div class="field"><label for="c-goal-reason">关联说明（可选）</label><textarea id="c-goal-reason" name="reason" rows="2"></textarea></div><p class="form-hint">只保存 Case 的目标引用，不改变目标定义、实绩、任务或云端知识。</p>` });
  };
  D.forms['link-case-goal'] = data => {
    const c = writableCase(String(data.get('id'))); if (!c) return;
    const raw = String(data.get('goalRef') || ''), before = mainRef(c), after = raw ? parseReference(raw) : null;
    if (raw && (!after || after.kind !== 'goal')) return D.error('请选择可识别的目标准确版本。');
    if (after) {
      const goal = goalById(after.id); if (!inSpace(goal)) return D.error('目标已不在当前空间可读范围，原关联保留。');
      const known = D.cReferenceOptions(c).some(option => option.ref.kind === 'goal' && refKey(option.ref) === refKey(after));
      if (!known && (!before || refKey(before) !== refKey(after))) return D.error('该目标版本已不可选，请重新核对。');
    }
    if (JSON.stringify(before) === JSON.stringify(after)) { D.closeModal(); D.cCommit('主目标关联保持原准确版本。'); return; }
    if (after) { c.goalId = after.id; c.goalVersion = after.version; } else { c.goalId = null; c.goalVersion = null; }
    const reason = String(data.get('reason') || '').trim();
    D.cEvent(c, { kind: 'goal-link', text: after ? `显式关联主目标 ${after.id} v${after.version || '未知'}` : '解除主目标关联', detail: { kind: 'goal', ref: after, before, after, reason }, snapshot: { before, after, reason } });
    D.closeModal(); D.cCommit('主目标关联已保存，原引用留在事项历史。');
  };
  D.actions['case-goal-detail'] = element => {
    const c = D.cCase(element.dataset.case || element.dataset.id); if (!c) return D.error('原 Case 暂不可读。');
    const ref = mainRef(c); if (!ref) return D.showDetail('尚未关联主目标', '<div class="empty-state">可以直接推进 Case，按需关联目标。</div>');
    D.cOpenReference(ref);
  };
  D.actions['case-reference-open'] = element => D.cOpenReference(element.dataset.ref);
  D.actions['case-references'] = element => {
    const c = writableCase(element.dataset.id || element.dataset.case); if (!c) return;
    const existing = D.cReferences(c), options = D.cReferenceOptions(c).filter(option => option.ref.kind !== 'delivery'), primary = mainRef(c);
    const rows = [...options];
    for (const ref of existing) if (!rows.some(option => refKey(option.ref) === refKey(ref))) rows.push({ ref, value: jsonRef(ref), label: `保留原参考 ${ref.id} · ${ref.version ? 'v' + ref.version : '版本未知'}（暂不可读）` });
    D.openModal({ title: '管理额外参考', description: '其他目标、战略方案与知识可以作为参考。参考不参与主目标汇总，也不会自动成为任务上下文。', form: 'case-references', submitLabel: '保存准确参考', wide: true, body: `<input type="hidden" name="id" value="${h(c.id)}"><div class="asset-checkbox-list">${rows.filter(option => !primary || refKey(option.ref) !== refKey(primary)).map(option => `<label><input name="reference" type="checkbox" value="${h(option.value)}" ${existing.some(ref => refKey(ref) === refKey(option.ref)) ? 'checked' : ''}><span>${h(option.label)}</span></label>`).join('') || '<div class="empty-state">当前没有可引用的已确认版本。</div>'}</div><div class="field" style="margin-top:18px"><label for="c-reference-reason">关联说明（可选）</label><textarea id="c-reference-reason" name="reason" rows="2"></textarea></div>` });
  };
  D.forms['case-references'] = data => {
    const c = writableCase(String(data.get('id'))); if (!c) return;
    const before = D.cReferences(c), primary = mainRef(c), after = [], seen = new Set();
    const allowed = new Set(D.cReferenceOptions(c).filter(option => option.ref.kind !== 'delivery').map(option => refKey(option.ref)));
    for (const value of data.getAll('reference')) {
      const ref = parseReference(value);
      if (!ref || ref.kind === 'delivery') return D.error('参考身份或类型无效，请重新选择。');
      const target = ref.kind === 'goal' ? goalById(ref.id) : ref.kind === 'strategy' ? strategyById(ref.id) : D.findAsset(ref.id);
      if (!inSpace(target)) return D.error('所选参考已不在当前空间可读范围，原参考未改写。');
      if (!allowed.has(refKey(ref)) && !before.some(item => refKey(item) === refKey(ref))) return D.error('参考的准确版本已不可选，请重新核对。');
      if (seen.has(refKey(ref)) || primary && refKey(primary) === refKey(ref)) continue;
      const original = before.find(item => refKey(item) === refKey(ref));
      if (original?.label && !ref.label) ref.label = original.label;
      seen.add(refKey(ref)); after.push(ref);
    }
    if (JSON.stringify(before.map(refKey).sort()) === JSON.stringify(after.map(refKey).sort())) { D.closeModal(); D.cCommit('额外参考保持原准确版本。'); return; }
    c.references = after;
    const reason = String(data.get('reason') || '').trim();
    D.cEvent(c, { kind: 'references', text: `更新额外参考，共 ${after.length} 项`, detail: { kind: 'ref', before, after, reason }, snapshot: { before, after, reason } });
    D.closeModal(); D.cCommit('参考已保存；任务、目标与云端发布保持各自记录。');
  };
})(window.Demo);
