(function (D) {
  'use strict';
  const U = D._k, { own, copy, str, clean, number, topState, accessState, now, uid, actor, hash, formal } = U;
  const same = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
  function stable(value) {
    if (value === undefined) return null;
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
    return value;
  }
  function result(status, message, extra = {}) { return { ok: ['saved', 'unchanged', 'duplicate', 'ready'].includes(status), status, message, ...extra }; }
  function reject(message, status = 'failed', extra = {}) { D.submitFailed = true; return result(status, message, extra); }
  function fingerprint(kind, input) {
    const values = { kind, id: str(input.id), workspaceId: input.workspaceId || D.state.workspace?.id, baseRevision: input.baseRevision ?? null, expectedVersion: input.expectedVersion ?? null };
    for (const key of kind === 'receive' ? [...formal, 'reason', 'basedOnVersion'] : kind === 'note' ? ['text', 'version'] : ['action', 'reason']) values[key] = own(input, key) ? copy(input[key]) : null;
    return hash(JSON.stringify(stable(values)));
  }
  function operationsFor(operationId) {
    const parent = topState(D.state.assets);
    if (parent || !Array.isArray(D.state.assets)) return { blocked: true, reason: '原知识操作父集合本次不可读。', rows: [] };
    const rows = [];
    for (const asset of D.state.assets) {
      const operations = asset?.k?.operations;
      if (!operations || !own(operations, operationId)) continue;
      const operation = operations[operationId], state = D.kReadState(asset.id);
      if (state.status !== 'ready' || topState(operations) || accessState(operation) || !operation?.result || !clean(operation.fingerprint) || operation.result.operationId !== operationId || operation.result.id !== asset.id) return { blocked: true, reason: '原操作或准确结果本次不可核对；未当作不存在重放。', rows: [] };
      const exact = D.kVersion(asset.id, operation.result.version);
      if (!['ready', 'body-missing'].includes(exact.status)) return { blocked: true, reason: '原操作对应准确版本暂不可读，未重放。', rows: [] };
      if (operation.result.eventId) {
        const events = asset.k.events, matches = Array.isArray(events) ? events.filter(value => value?.id === operation.result.eventId) : [];
        if (topState(events) || matches.length !== 1 || accessState(matches[0])) return { blocked: true, reason: '原操作对应准确事件暂不可核对，未当作不存在重放。', rows: [] };
        if (matches[0].noteId) {
          const notes = asset.k.notes, selected = Array.isArray(notes) ? notes.filter(value => value?.id === matches[0].noteId) : [];
          if (topState(notes) || selected.length !== 1 || accessState(selected[0])) return { blocked: true, reason: '原操作对应管理说明暂不可核对，未重放。', rows: [] };
        }
      }
      rows.push({ asset, operation });
    }
    return { rows };
  }
  function start(kind, input) {
    D.kEnsure();
    if (!input || !clean(input.operationId)) return { error: reject('本次操作身份缺失，请重开原表单，个人稿保留。') };
    const operationId = input.operationId.trim(), value = fingerprint(kind, input), prior = operationsFor(operationId);
    if (prior.blocked || D.state.knowledgeSimulation.operationReadFailure) return { error: reject(prior.reason || '原操作结果本次无法核对，未当作不存在执行。', 'unknown', { operationId }) };
    if (prior.rows.length) {
      const saved = prior.rows[0].operation;
      if (prior.rows.length !== 1 || saved.fingerprint !== value || saved.kind !== kind) return { error: reject('相同操作身份对应的对象、基准或内容已不同，原结果保留。', 'conflict', { operationId }) };
      return { error: { ...copy(saved.result), ok: true, status: 'duplicate', message: '已核对原操作，未重复创建知识版本或记录。' } };
    }
    if (input.workspaceId && input.workspaceId !== D.state.workspace?.id) return { error: reject('当前空间与原稿空间不同，未跨空间保存。', 'foreign', { operationId }) };
    if (topState(D.state.assets) || !Array.isArray(D.state.assets) || D.state.knowledgeSimulation.readFailure) return { error: reject('原知识集合本次不可读，正式记录未改。', 'failed', { operationId }) };
    if (input.id && !D.kBaseline(input.id)) return { error: reject('原知识暂不可读，未另建同名替代记录。', 'failed', { operationId }) };
    return { operationId, fingerprint: value, kind, id: str(input.id) };
  }
  function writable(input, { permitStrategy = false } = {}) {
    const state = D.kReadState(input.id);
    if (state.status !== 'ready') return { error: reject(state.reason, state.status, { id: input.id, operationId: input.operationId }) };
    const asset = state.asset, baseline = D.kBaseline(asset.id), profile = D.state.profile || {};
    const selected = D.kVersion(asset.id, baseline?.latestVersion);
    if (!['ready', 'body-missing'].includes(selected.status)) return { error: reject(selected.reason || '原当前确认版暂不可读。', selected.status, { id: asset.id, operationId: input.operationId }) };
    if (D.state.knowledgeSimulation.unauthorized || [asset, asset.k, profile].some(value => value.writeDenied || value.readOnly || value.canWrite === false)) return { error: reject('当前主体没有此知识写入资格，未以负责人姓名代替权限。', 'foreign', { id: asset.id, operationId: input.operationId }) };
    if (!Number.isSafeInteger(Number(input.baseRevision)) || input.baseRevision === null || input.baseRevision === undefined || String(input.baseRevision).trim() === '' || Number(input.baseRevision) !== baseline.revision || number(input.expectedVersion) !== baseline.latestVersion) return { error: reject('原知识版本或管理状态已有变化，原稿保留，请核对基准。', 'conflict', { id: asset.id, operationId: input.operationId }) };
    for (const key of ['operations', 'events', 'notes']) if (topState(asset.k[key]) || !asset.k[key] || typeof asset.k[key] !== 'object' || (key === 'operations' ? Array.isArray(asset.k[key]) : !Array.isArray(asset.k[key]))) return { error: reject('原管理记录集合暂不可核对，未用空集合覆盖。', 'failed', { id: asset.id, operationId: input.operationId }) };
    const strategy = U.strategyFor(asset);
    if (U.hasStrategyBinding(asset) && !strategy && !permitStrategy) return { error: reject('战略绑定来源缺失、冲突或不可读，未从K旁路修订。', 'failed', { id: asset.id, operationId: input.operationId }) };
    if (strategy && !permitStrategy) return { error: reject('这份正文由战略唯一正式入口管理，请到原战略修订。', 'redirect', { id: asset.id, strategyId: strategy.id, operationId: input.operationId }) };
    return { asset, baseline, strategy };
  }
  function parseArray(value, label) {
    if (value === null || value === undefined || value === '') return { value: [] };
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch (_) { return { error: label + '格式不可读，未静默丢弃。' }; } }
    if (!Array.isArray(value) || topState(value)) return { error: label + '集合不可读，未改为其他材料。' };
    return { value: copy(value) };
  }
  function semanticsOf(input) {
    if (input === null || input === undefined || input === '') return { value: U.emptySemantics() };
    if (typeof input === 'string') { try { input = JSON.parse(input); } catch (_) { return { value: { ...U.emptySemantics(), note: input } }; } }
    if (!input || typeof input !== 'object' || Array.isArray(input) || accessState(input)) return { error: '语义信息格式或来源资格不可读。' };
    const value = U.emptySemantics();
    for (const key of ['concepts', 'aliases', 'entities', 'mappings', 'relations', 'claims']) {
      const field = input[key] ?? [];
      if (typeof field === 'string') value[key] = field.split(/[\n,，]/).map(item => item.trim()).filter(Boolean);
      else if (Array.isArray(field) && field.every(item => typeof item === 'string' || item && typeof item === 'object' && !Array.isArray(item))) value[key] = copy(field);
      else return { error: '语义' + key + '需为轻量文字或结构数组，未默默丢弃。' };
    }
    value.note = clean(input.note);
    return { value };
  }
  function originalsOf(input) {
    const parsed = parseArray(input, '原件'); if (parsed.error) return parsed;
    let total = 0;
    for (const original of parsed.value) {
      if (!original || typeof original !== 'object' || accessState(original)) return { error: '所选原件或字节当前不可读。' };
      if (!original.stored) {
        if (original.bytesBase64 || original.sha256) return { error: '未保全原件不能带伪造字节回执。' };
        continue;
      }
      if (!clean(original.id) || typeof original.bytesBase64 !== 'string' || !Number.isSafeInteger(original.byteLength) || original.byteLength < 0 || original.byteLength > 200 * 1024) return { error: '原件字节记录不完整或超出原型200KB限制。' };
      try {
        const bytes = Uint8Array.from(atob(original.bytesBase64), value => value.charCodeAt(0));
        if (bytes.length !== original.byteLength || bytes.length !== original.size || D.eHashBytes(bytes) !== original.sha256) return { error: '原件长度或hash不一致，未把文件名当保全证明。' };
        if (typeof original.text === 'string' && new TextDecoder('utf-8', { fatal: true }).decode(bytes) !== original.text) return { error: '原件文本与实际保存字节不一致。' };
        total += bytes.length;
      } catch (_) { return { error: '原件字节或正文解码失败，未接收替代内容。' }; }
    }
    if (new Set(parsed.value.map(value => value.id)).size !== parsed.value.length) return { error: '原件身份重复，未擅自合并。' };
    if (total > 1024 * 1024) return { error: '离线原型单份知识原件总量限1MB，未截断保存。' };
    return parsed;
  }
  function normalize(input, prior) {
    const record = {};
    for (const key of U.textFields) record[key] = own(input, key) ? clean(input[key]) : prior && own(prior, key) ? copy(prior[key]) : null;
    record.title = clean(record.title); record.content = clean(record.content);
    if (!record.title || !record.content) return { error: '请填写知识名称和可读的已确认正文；原件或文件名不能代替确认正文。' };
    record.category ||= '未分类';
    if (!U.categories.includes(record.category)) return { error: '分类暂不支持，请选现有轻量分类或未分类。' };
    if (!prior && !own(input, 'summary') && !clean(record.summary)) record.summary = record.content.replace(/[#*`>]/g, '').split('\n').find(Boolean)?.slice(0, 140) || record.title;
    const tagInput = own(input, 'tags') ? input.tags : prior?.tags || [];
    record.tags = typeof tagInput === 'string' ? [...new Set(tagInput.split(/[\n,，]/).map(value => value.trim()).filter(Boolean))] : Array.isArray(tagInput) && tagInput.every(value => typeof value === 'string') ? [...new Set(tagInput.map(value => value.trim()).filter(Boolean))] : null;
    if (!record.tags) return { error: '业务标签格式不可读，未丢弃原输入。' };
    const sources = parseArray(own(input, 'sourceRefs') ? input.sourceRefs : prior?.sourceRefs, '准确来源'); if (sources.error) return sources;
    for (const ref of sources.value) {
      if (prior && (prior.sourceRefs || []).some(old => same(old, ref))) continue;
      const source = D.kReadSource(ref); if (source.status !== 'ready' || source.scope === 'summary' || source.metadata?.visibility === 'summary') return { error: source.reason || '所选准确来源暂不可读或仅为摘要，未冒充完整材料。' };
    }
    record.sourceRefs = sources.value;
    const originals = originalsOf(own(input, 'originals') ? input.originals : prior?.originals); if (originals.error) return originals; record.originals = originals.value;
    const semantics = semanticsOf(own(input, 'semantics') ? input.semantics : prior?.semantics); if (semantics.error) return semantics; record.semantics = semantics.value;
    return { record };
  }
  function addEvent(asset, action, reason, details = {}) {
    const label = { receive: '接收已确认知识', revise: '接收知识修订版', note: '记录知识管理说明', archive: '归档知识', unarchive: '取消知识归档', retire: '停用知识', restore: '恢复知识使用' }[action] || '知识管理记录';
    const event = { id: uid('knowledge-event'), action, kind: action, label, text: label + ' · v' + asset.version, assetId: asset.id, version: asset.version, actor: actor(), at: now(), reason: reason || null, source: 'local', workspaceId: D.state.workspace.id, ...copy(details) };
    asset.k.events.push(event); asset.k.revision++; asset.k.updatedAt = event.at; D.state.lastBusinessAt = event.at;
    return event;
  }
  function project(asset, record) {
    for (const key of formal) asset[key] = copy(record[key]);
    asset.previousContent = asset.revisions.filter(value => number(value.version) < number(record.version)).sort((a, b) => b.version - a.version)[0]?.content ?? null;
    asset.version = record.version; asset.status = 'confirmed'; asset.updated = record.receivedAt;
  }
  function atomic(context, mutate) {
    const before = { assets: copy(D.state.assets), lastBusinessAt: D.state.lastBusinessAt, lastSaved: D.state.lastSaved, hadBusiness: own(D.state, 'lastBusinessAt'), hadSaved: own(D.state, 'lastSaved') };
    try {
      const change = mutate(), asset = U.raw(change.id);
      if (!asset) throw Error('知识保存身份未完成。');
      const outcome = result(change.status || 'saved', change.message || '本地确认知识已保存，云端与旧引用保持原记录。', { id: asset.id, assetId: asset.id, version: change.version || number(asset.version), operationId: context.operationId, ...(change.eventId ? { eventId: change.eventId } : {}) });
      asset.k.operations[context.operationId] = { kind: context.kind, fingerprint: context.fingerprint, result: copy(outcome), at: now(), workspaceId: D.state.workspace.id };
      if (D.state.knowledgeSimulation.saveFailure || D.save?.() === false) throw Error('本地保存失败；知识版本、管理记录及操作已回滚，原稿保留。');
      if (D.state.knowledgeSimulation.unknownAfterSave) return reject('本地已完成保存，但回执未知；请核对原操作，不要重复造版。', 'unknown', { ...outcome, ok: false, status: 'unknown', message: '本地保存回执未知；请核对原操作。' });
      return outcome;
    } catch (error) {
      D.state.assets = before.assets;
      if (before.hadBusiness) D.state.lastBusinessAt = before.lastBusinessAt; else delete D.state.lastBusinessAt;
      if (before.hadSaved) D.state.lastSaved = before.lastSaved; else delete D.state.lastSaved;
      return reject(error.message || String(error), 'failed', { operationId: context.operationId });
    }
  }
  D.kReceive = input => {
    const context = start('receive', input); if (context.error) return context.error;
    let asset = null, prior = null;
    if (input.id) {
      const check = writable(input); if (check.error) return check.error; asset = check.asset;
      const selectedValue = own(input, 'basedOnVersion') && input.basedOnVersion !== undefined && input.basedOnVersion !== null && input.basedOnVersion !== '' ? input.basedOnVersion : asset.version;
      const selected = D.kVersion(asset.id, selectedValue);
      if (selected.status !== 'ready') return reject(selected.reason || '原修订准确版暂不可读。', selected.status, { id: input.id, operationId: input.operationId });
      prior = selected.record;
    } else if (D.state.knowledgeSimulation.unauthorized || [D.state.profile, D.state.assets].some(value => value?.writeDenied || value?.readOnly || value?.canWrite === false)) return reject('当前主体无新增知识资格，未正式接收。', 'foreign', { operationId: input.operationId });
    const normalized = normalize(input, prior); if (normalized.error) return reject(normalized.error, 'failed', { id: input.id || null, operationId: input.operationId });
    const record = normalized.record, reason = clean(input.reason);
    if (asset) {
      const current = D.kVersion(asset.id, asset.version);
      if (current.status !== 'ready') return reject(current.reason || '当前确认基准暂不可读。', 'failed', { id: asset.id, operationId: input.operationId });
      const normalizedCurrent = normalize({}, current.record);
      if (normalizedCurrent.error) return reject(normalizedCurrent.error, 'failed', { id: asset.id, operationId: input.operationId });
      if (same(record, normalizedCurrent.record)) return atomic(context, () => ({ id: asset.id, version: asset.version, status: 'unchanged', message: '正式字段没有变化，未创建新版本。' }));
      if (!reason) return reject('正式知识变化请简述修改原因，原稿保留。', 'failed', { id: asset.id, operationId: input.operationId });
    }
    return atomic(context, () => {
      if (!asset) {
        asset = { id: uid('knowledge'), workspaceId: D.state.workspace.id, version: 0, revisions: [], history: [], cloudVersion: null, cloudStatus: 'local', audience: '仅本地', k: { schema: 12, revision: 0, archived: false, retired: false, retireReason: null, notes: [], events: [], operations: {}, createdAt: now(), createdBy: actor(), updatedAt: null } };
        D.state.assets.unshift(asset);
      }
      const version = number(asset.version) ? number(asset.version) + 1 : 1, at = now();
      const frozen = { ...copy(record), version, status: 'confirmed', workspaceId: D.state.workspace.id, visibility: 'full', receivedAt: at, receivedBy: actor(), confirmedAt: at, reason: reason || null, basedOnVersion: input.id ? number(input.basedOnVersion) || number(asset.version) : null, contentHash: hash(record.content) };
      asset.revisions.push(frozen); project(asset, frozen);
      asset.history ??= []; asset.history.unshift('v' + version + ' · ' + (reason || '接收已确认知识') + ' · 本地已确认');
      const event = addEvent(asset, version === 1 ? 'receive' : 'revise', reason, { basedOnVersion: frozen.basedOnVersion });
      return { id: asset.id, version, eventId: event.id };
    });
  };
  D.kTransition = input => {
    const context = start('transition', input); if (context.error) return context.error;
    const check = writable(input, { permitStrategy: true }); if (check.error) return check.error;
    const { asset } = check, action = input.action;
    if (!['archive', 'unarchive', 'retire', 'restore'].includes(action)) return reject('不支持此管理动作；正式版本不硬删除。', 'failed', { id: asset.id, operationId: input.operationId });
    if (action === 'retire' && !clean(input.reason)) return reject('请记录知识不再适用的说明；停用不会自动撤回云端。', 'failed', { id: asset.id, operationId: input.operationId });
    const property = ['archive', 'unarchive'].includes(action) ? 'archived' : 'retired', value = ['archive', 'retire'].includes(action);
    return atomic(context, () => {
      if (!!asset.k[property] === value) return { id: asset.id, version: asset.version, status: 'unchanged', message: '管理状态没有变化；云授权未恢复或撤回。' };
      asset.k[property] = value; if (property === 'retired') asset.k.retireReason = value ? clean(input.reason) : null;
      const event = addEvent(asset, action, clean(input.reason));
      return { id: asset.id, version: asset.version, eventId: event.id, message: '本地管理状态已记录，云端提供与历史引用保持独立。' };
    });
  };
  D.kAddNote = input => {
    const context = start('note', input); if (context.error) return context.error;
    const check = writable(input, { permitStrategy: true }); if (check.error) return check.error;
    if (!clean(input.text)) return reject('请填写管理说明。', 'failed', { id: input.id, operationId: input.operationId });
    const version = number(input.version) || check.asset.version;
    if (!['ready', 'body-missing'].includes(D.kVersion(check.asset.id, version).status)) return reject('说明所对应准确版本暂不可读。', 'failed', { id: input.id, operationId: input.operationId });
    return atomic(context, () => { const note = { id: uid('knowledge-note'), assetId: check.asset.id, version, text: input.text.trim(), actor: actor(), at: now(), workspaceId: D.state.workspace.id }; check.asset.k.notes.push(note); const event = addEvent(check.asset, 'note', null, { noteId: note.id, version }); return { id: check.asset.id, version, eventId: event.id, message: '管理说明已追加；未创建内容新版。' }; });
  };
  D.kQueryLocalOperation = (id, operationId) => {
    D.kEnsure();
    if (!clean(operationId) || D.state.knowledgeSimulation.operationReadFailure) return reject('原操作本次无法核对，未当作不存在重新执行。', 'unknown', { id: id || null, operationId });
    const found = operationsFor(operationId);
    if (found.blocked || found.rows.length > 1) return reject(found.reason || '原操作身份存在冲突。', 'unknown', { id: id || null, operationId });
    if (!found.rows.length) return result('missing', '原操作未找到；未自动重放。', { id: id || null, operationId });
    if (id && found.rows[0].asset.id !== id) return reject('原操作属于其他知识，未替换当前稿件身份。', 'conflict', { id, operationId });
    return { ...copy(found.rows[0].operation.result), ok: true, status: 'saved', message: '已核对原操作准确结果，没有重复保存。' };
  };
  D.kHistory = id => {
    const state = D.kReadState(id), base = { status: state.status, id, assetId: id, title: null, versions: [], events: [], notes: [], eventsStatus: state.status, cloud: null, operations: [] };
    if (state.status !== 'ready') return { ...base, reason: state.reason };
    const asset = state.asset, versions = D.kKnownVersions(id).map(version => D.kVersion(id, version));
    const readList = kind => { const values = asset.k[kind], parent = topState(values); if (parent || !Array.isArray(values)) return { status: parent || 'failed', rows: [] }; const rows = values.filter(value => !accessState(value)); return { status: rows.length === values.length ? 'ready' : 'partial', rows: copy(rows) }; };
    const events = readList('events'), notes = readList('notes');
    return { ...base, status: versions.some(value => !['ready', 'body-missing'].includes(value.status)) || events.status !== 'ready' || notes.status !== 'ready' ? 'partial' : 'ready', title: D.kVersion(id, asset.version).record?.title || null, versions, events: events.rows.slice().sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0)), notes: notes.rows.slice().reverse(), eventsStatus: events.status, notesStatus: notes.status, reason: events.status !== 'ready' || notes.status !== 'ready' ? '部分管理历史暂不可读，未显示为空或补造记录。' : null, cloud: D.kCloudStatus?.(id) || null, operations: D.kOperationList?.(id) || [] };
  };
  D.kCompare = (id, left, right) => {
    const a = D.kVersion(id, left), b = D.kVersion(id, right), labels = { title: '名称', content: '确认正文', summary: '摘要', category: '分类', owner: '负责人', source: '来源说明', tags: '业务标签', scope: '适用范围', conditions: '适用条件', validFrom: '适用起始', validUntil: '适用截至', sourceRefs: '准确来源', originals: '原件', semantics: '已确认语义声明', externalConfirmedBy: '外部确认人', externalConfirmedAt: '外部确认时间' };
    if (![a, b].every(value => ['ready', 'body-missing'].includes(value.status))) return { status: [a, b].some(value => value.status === 'foreign') ? 'foreign' : 'failed', assetId: id, id, left: a, right: b, fields: [], reason: '所选两版不能完整核对，未用当前内容代替。' };
    const fields = formal.map(field => ({ field, label: labels[field], left: copy(a.record?.[field] ?? null), right: copy(b.record?.[field] ?? null), changed: !same(a.record?.[field], b.record?.[field]) }));
    return { status: 'ready', assetId: id, id, left: a, right: b, fields, changed: fields.filter(value => value.changed).length, reason: '仅比较准确文字与字段变化，不评价专业优劣。' };
  };
  D.kRelations = (id, version = 'all') => {
    const read = D.kReadState(id);
    if (read.status !== 'ready') return { status: read.status, assetId: id, id, rows: [], reason: read.reason, unknown: true };
    const selected = version === 'all' ? null : number(version), rows = [], seen = new Set(); let partial = false;
    const walk = (value, context, path = '', inherited = false) => {
      if (!value || typeof value !== 'object') return;
      if (topState(value)) { partial = true; return; }
      const isRef = value.kind === 'asset' && value.id === id || value.assetId === id;
      if (isRef && (selected === null || number(value.version) === selected)) {
        const refVersion = number(value.version), key = context.kind + ':' + context.id + ':' + path;
        if (!seen.has(key)) { seen.add(key); rows.push({ ...context, assetId: id, version: refVersion, path, exact: !!refVersion, reason: refVersion ? null : '引用未记录准确知识版，未补成当前版。' }); }
      }
      for (const [key, child] of Object.entries(value)) if (!['k', 'cloudReleases', 'cloudContent', 'operations', 'metadata', 'originals'].includes(key)) walk(child, context, path ? path + '.' + key : key, inherited);
    };
    // Relation rows expose names, so selected work and its unique current parents
    // must qualify before walking references. Older C/P/T readers alone only
    // check part of this boundary; do not infer access from their ready shortcut.
    const selectedWork = (kind, value) => {
      const values = D.state[kind === 'case' ? 'cases' : kind === 'project' ? 'projects' : 'tasks'];
      if (!clean(value) || topState(values) || !Array.isArray(values)) return null;
      const matching = values.filter(row => row?.id === value);
      return matching.length === 1 && !topState(matching[0]) ? matching[0] : null;
    };
    const sameWork = (actual, expected) => !!actual && actual.id === expected.id && !topState(actual) && (actual.workspaceId || D.state.workspace.id) === (expected.workspaceId || D.state.workspace.id);
    const readableCase = id => {
      const c = selectedWork('case', id); if (!c) return null;
      const state = D.cReadState?.(id);
      return state?.status === 'ready' && sameWork(state.item, c) ? c : null;
    };
    const readableProject = (id, caseId) => {
      const p = selectedWork('project', id);
      if (!p || caseId !== undefined && p.caseId !== caseId || !readableCase(p.caseId)) return null;
      const state = D.pReadState?.(id);
      return state?.status === 'ready' && sameWork(state.item, p) && state.item.caseId === p.caseId ? p : null;
    };
    const readableTask = id => {
      const t = selectedWork('task', id); if (!t || !readableCase(t.caseId)) return null;
      if (t.projectId) {
        const p = readableProject(t.projectId, t.caseId);
        if (!p || D.pSectionState && D.pSectionState(p, 'tasks') !== 'ready') return null;
      }
      const task = D.tTask?.(id);
      return sameWork(task, t) && task.caseId === t.caseId && (task.projectId || null) === (t.projectId || null) ? t : null;
    };
    const sources = [['case', D.state.cases, value => !!readableCase(value.id)], ['project', D.state.projects, value => !!readableProject(value.id)], ['task', D.state.tasks, value => !!readableTask(value.id)], ['strategy', D.state.strategies, value => D.sReadState?.(value.id)?.status === 'ready'], ['goal', D.state.goals, value => D.gReadState?.(value.id)?.status === 'ready']];
    for (const [kind, values, qualifies] of sources) {
      if (topState(values) || !Array.isArray(values)) { partial = true; continue; }
      for (const value of values) { if (topState(value) || !qualifies(value)) { partial = true; continue; } walk(value, { kind, id: value.id, title: value.title || '原业务记录' }); }
    }
    return { status: partial ? 'partial' : 'ready', assetId: id, id, version, rows, total: rows.length, unknown: true, reason: '仅列当前可核的准确引用；未核范围保未知，新版不会自动升级或重发已有工作。' };
  };
  D._kRecords = { stable, same, result, reject, normalize, originalsOf, semanticsOf, writable, addEvent, project };
})(window.Demo);
