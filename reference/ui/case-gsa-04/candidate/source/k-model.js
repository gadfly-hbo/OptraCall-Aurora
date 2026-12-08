(function (D) {
  'use strict';
  const own = (v, key) => Object.prototype.hasOwnProperty.call(v || {}, key);
  const copy = value => value == null ? value : structuredClone(value);
  const str = value => typeof value === 'string' ? value : '';
  const clean = value => str(value).trim() || null;
  const number = value => value !== null && value !== undefined && String(value).trim() !== '' && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const belongs = value => !value?.workspaceId || value.workspaceId === D.state.workspace?.id;
  const denied = value => !!(value?.readDenied || value?.accessDenied || value?.permissionDenied || value?.blocked || value?.readable === false);
  const failed = value => !!(value?.readError || value?.readFailed);
  const topState = value => {
    if (!value || typeof value !== 'object') return null;
    if (!belongs(value) || denied(value)) return 'foreign';
    if (failed(value)) return 'failed';
    const metadata = Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => !/^\d+$/.test(key))) : value.metadata;
    if (metadata && metadata !== value) return accessState(metadata);
    return null;
  };
  function accessState(value) {
    if (!value || typeof value !== 'object') return null;
    const ownState = !belongs(value) || denied(value) ? 'foreign' : failed(value) ? 'failed' : null;
    if (ownState) return ownState;
    const states = Object.values(value).map(accessState);
    return states.includes('foreign') ? 'foreign' : states.includes('failed') ? 'failed' : null;
  }
  const now = () => D.cNow ? D.cNow() : new Date().toISOString();
  const uid = prefix => D.cUid ? D.cUid(prefix) : prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  const actor = () => D.state.profile?.name || D.state.profile?.id || null;
  const hash = value => D.eHash ? D.eHash(typeof value === 'string' ? value : JSON.stringify(value)) : String(value);
  const raw = id => (Array.isArray(D.state.assets) ? D.state.assets : []).find(value => value?.id === String(id || ''));
  const formal = ['title', 'content', 'summary', 'category', 'owner', 'source', 'tags', 'scope', 'conditions', 'validFrom', 'validUntil', 'sourceRefs', 'originals', 'semantics', 'externalConfirmedBy', 'externalConfirmedAt'];
  const textFields = ['title', 'content', 'summary', 'category', 'owner', 'source', 'scope', 'conditions', 'validFrom', 'validUntil', 'externalConfirmedBy', 'externalConfirmedAt'];
  const reasonFor = status => status === 'foreign' ? '原知识或所选准确资料不在当前可读范围，未展开其他内容。' : status === 'failed' ? '原准确资料本次读取失败，身份与原记录保留，可重试。' : '原准确资料未保存，未改用当前或其他版本。';
  const categories = ['未分类', '业务背景', '指标口径', '业务规则', '战略方案', '历史经验', '数据说明', '方法知识'];
  const emptySemantics = () => ({ concepts: [], aliases: [], entities: [], mappings: [], relations: [], claims: [], note: null });
  const strategyFor = asset => {
    if (topState(D.state.strategies) || !Array.isArray(D.state.strategies)) return null;
    const candidates = (Array.isArray(D.state.strategies) ? D.state.strategies : []).filter(value => value?.assetId === asset?.id);
    return candidates.length === 1 ? candidates[0] : null;
  };
  const hasStrategyBinding = asset => !!asset?.strategyId || Array.isArray(D.state.strategies) && D.state.strategies.some(value => value?.assetId === asset?.id);
  const safeAsset = asset => ({ id: asset.id, version: number(asset.version), workspaceId: asset.workspaceId || D.state.workspace?.id, k: { schema: asset.k?.schema, revision: asset.k?.revision, archived: !!asset.k?.archived, retired: !!asset.k?.retired, retireReason: asset.k?.retireReason || null, updatedAt: asset.k?.updatedAt || null } });
  function rawState(id) {
    const parent = topState(D.state.assets);
    if (parent || !Array.isArray(D.state.assets)) return { status: parent || 'failed', reason: reasonFor(parent || 'failed') };
    const matching = D.state.assets.filter(value => value?.id === String(id || ''));
    if (matching.length !== 1) return { status: matching.length ? 'failed' : 'missing', reason: matching.length ? '知识身份存在冲突，未擅自选择一份。' : reasonFor('missing') };
    const asset = matching[0], permission = topState(asset) || topState(asset.k);
    if (permission || D.state.knowledgeSimulation?.readFailure) return { status: permission || 'failed', reason: reasonFor(permission || 'failed') };
    if (asset.k?.schema !== 12) return { status: 'failed', reason: '知识结构暂不可核对，未覆盖为新空记录。' };
    return { status: 'ready', asset };
  }
  function prepare(asset) {
    if (asset.k) return;
    if (own(asset, 'revisions') && !Array.isArray(asset.revisions)) return;
    if (!asset.revisions) {
      const record = { version: number(asset.version), status: 'confirmed', legacy: true };
      for (const key of [...formal, 'confirmedAt', 'receivedAt', 'receivedBy', 'workspaceId', 'visibility', 'contentKind', 'sourceManifest', 'manifest', 'metadata']) if (own(asset, key)) record[key] = copy(asset[key]);
      asset.revisions = record.version ? [record] : [];
      if (number(asset.version) > 1 && typeof asset.previousContent === 'string') asset.revisions.push({ version: number(asset.version) - 1, status: 'confirmed', content: asset.previousContent, legacy: true });
    }
    asset.k = { schema: 12, revision: 0, archived: false, retired: false, retireReason: null, notes: [], events: [], operations: {}, createdAt: null, createdBy: null, updatedAt: null, legacy: true };
  }
  D.kEnsure = () => {
    D.state.personal ??= {};
    D.state.personal.knowledgeDirectory ??= { query: '', category: 'all', owner: 'all', tag: '', provision: 'all', archive: 'active', sort: 'recent', searchMode: 'keyword', includeHistory: false };
    D.state.knowledgeSimulation ??= { readFailure: false, saveFailure: false, unknownAfterSave: false, operationReadFailure: false, unauthorized: false };
    if (topState(D.state.assets) || !Array.isArray(D.state.assets)) return;
    if (Array.isArray(D.state.strategies) && !topState(D.state.strategies)) D.sEnsure?.();
    for (const asset of D.state.assets) if (asset && typeof asset === 'object' && !topState(asset)) prepare(asset);
  };
  D.kPrefs = () => { D.kEnsure(); return D.state.personal.knowledgeDirectory; };
  D.kReadState = id => { D.kEnsure(); return rawState(id); };
  D.kUid = uid; D.kNow = now; D.kActor = actor;
  D.kCategories = categories;
  function metadata(record) {
    const visibility = record.visibility || record.contentKind || record.bodyKind;
    const body = typeof record.content === 'string' ? record.content : typeof record.body === 'string' ? record.body : typeof record.excerpt === 'string' ? record.excerpt : null;
    return { title: typeof record.title === 'string' ? record.title : null, source: typeof record.source === 'string' ? record.source : null, owner: typeof record.owner === 'string' ? record.owner : null, category: typeof record.category === 'string' ? record.category : null, summary: typeof record.summary === 'string' ? record.summary : null, at: record.receivedAt || record.confirmedAt || record.at || null, visibility: body === null ? typeof record.summary === 'string' && record.summary ? 'summary' : 'none' : ['excerpt', 'summary'].includes(visibility) ? visibility : 'full' };
  }
  D.kVersion = (id, value) => {
    const state = D.kReadState(id), version = number(value), base = { status: state.status, id: String(id || ''), assetId: String(id || ''), version, ref: { kind: 'asset', id: String(id || ''), version, workspaceId: D.state.workspace?.id }, body: null, metadata: { title: null, source: null, owner: null, category: null, summary: null, at: null, visibility: 'none' } };
    if (state.status !== 'ready') return { ...base, reason: state.reason };
    if (!version) return { ...base, status: 'missing', reason: '未指定准确知识版本，未用当前版补齐。' };
    const asset = state.asset, container = asset.revisions, permission = topState(container);
    if (hasStrategyBinding(asset)) {
      const strategy = strategyFor(asset);
      if (!strategy) return { ...base, status: 'failed', reason: '原战略绑定来源缺失、冲突或不可读，未以普通K版本代替。' };
      const exactStrategy = D.sVersion?.(strategy.id, version);
      if (!exactStrategy || !['ready', 'body-missing'].includes(exactStrategy.status)) return { ...base, status: exactStrategy?.status || 'failed', reason: exactStrategy?.reason || '原战略准确正文来源暂不可读。' };
    }
    if (permission || !Array.isArray(container)) return { ...base, status: permission || 'failed', reason: reasonFor(permission || 'failed') };
    const rows = container.filter(row => number(row?.version) === version);
    if (rows.length !== 1) return { ...base, status: rows.length ? 'failed' : 'missing', reason: rows.length ? '同一知识准确版存在冲突，未擅自选取一份。' : reasonFor('missing') };
    const record = rows[0], blocked = accessState(Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'originals')));
    if (blocked) return { ...base, status: blocked, reason: reasonFor(blocked) };
    if (['draft', 'candidate', 'unconfirmed'].includes(record.status)) return { ...base, status: 'missing', reason: '这份内容尚非已确认知识。' };
    // A source reference is provenance, not a read grant; inaccessible originals do not erase an independently received body.
    const result = copy(record), meta = metadata(record);
    if (Array.isArray(result.originals)) result.originals = result.originals.map(original => topState(original) ? { id: original.id || null, status: topState(original), stored: false } : original);
    if (own(record, 'originals') && record.originals !== null && !Array.isArray(record.originals)) result.originals = [{ status: 'failed', stored: false }];
    if (topState(record.originals)) result.originals = [{ status: topState(record.originals), stored: false }];
    const body = typeof record.content === 'string' ? record.content : typeof record.body === 'string' ? record.body : typeof record.excerpt === 'string' ? record.excerpt : meta.visibility === 'summary' ? record.summary : null;
    const status = typeof body === 'string' && body.trim() && !['none', 'summary'].includes(meta.visibility) ? 'ready' : 'body-missing';
    return { ...base, status, record: result, body, metadata: meta, asset: safeAsset(asset), latestVersion: number(asset.version), baseline: D.kBaseline(asset.id), strategyId: strategyFor(asset)?.id || null, archived: !!asset.k.archived, retired: !!asset.k.retired, reason: status === 'body-missing' ? meta.visibility === 'summary' ? '此准确版仅有摘要，未冒充完整正文。' : '此准确版正文未保存，未用其他版本补齐。' : null };
  };
  D.kKnownVersions = id => {
    const state = D.kReadState(id);
    if (state.status !== 'ready' || topState(state.asset.revisions) || !Array.isArray(state.asset.revisions)) return [];
    return [...new Set(state.asset.revisions.map(record => number(record?.version)).filter(Boolean))].sort((a, b) => b - a);
  };
  D.kBaseline = id => {
    const state = rawState(id);
    if (state.status !== 'ready') return null;
    const asset = state.asset;
    return { assetId: asset.id, revision: asset.k.revision, latestVersion: number(asset.version), archived: !!asset.k.archived, retired: !!asset.k.retired, workspaceId: asset.workspaceId || D.state.workspace?.id };
  };
  function cloudInfo(id) {
    const cloud = D.kCloudStatus?.(id);
    if (cloud) return cloud;
    const asset = raw(id), activePublications = (asset?.cloudReleases || []).filter(value => value?.active !== false);
    return { activePublications, publications: copy(asset?.cloudReleases || []), pending: asset?.pendingPublication ? [copy(asset.pendingPublication)] : [], indexStatus: 'not-connected' };
  }
  const contains = (value, query) => JSON.stringify(value ?? '').toLocaleLowerCase().includes(query);
  D.kDirectory = supplied => {
    D.kEnsure();
    const prefs = { ...D.kPrefs(), ...(supplied || {}) }, parent = topState(D.state.assets);
    if (parent || !Array.isArray(D.state.assets) || D.state.knowledgeSimulation.readFailure) return { status: parent || 'failed', rows: [], total: null, filtered: null, reason: reasonFor(parent || 'failed'), prefs };
    let unreadable = 0;
    const visible = [];
    for (const asset of D.state.assets) {
      const state = rawState(asset?.id);
      if (state.status !== 'ready') { unreadable++; continue; }
      const read = D.kVersion(asset.id, asset.version);
      if (['foreign', 'failed', 'missing'].includes(read.status)) { unreadable++; continue; }
      visible.push({ asset: safeAsset(asset), record: read.record || {}, read, status: read.status, cloud: cloudInfo(asset.id) });
    }
    const query = str(prefs.query).trim().toLocaleLowerCase(), tag = str(prefs.tag).trim().toLocaleLowerCase();
    const rows = visible.filter(row => {
      const { asset, record, cloud } = row, archived = !!asset.k.archived;
      if (prefs.archive !== 'all' && (prefs.archive === 'archived' ? !archived : archived)) return false;
      if (prefs.category && prefs.category !== 'all' && (record.category || '未分类') !== prefs.category) return false;
      if (prefs.owner && prefs.owner !== 'all' && (prefs.owner === 'unassigned' ? !!record.owner : (record.owner || '未指定') !== prefs.owner)) return false;
      if (tag && !contains(record.tags || [], tag) && !contains(record.scope, tag)) return false;
      const pending = (cloud.operations || cloud.pending || []).filter(value => ['unsent', 'sent', 'sending', 'unknown', 'failed', 'blocked'].includes(value.phase || value.status)), published = (cloud.activePublications || []).length > 0;
      const partial = (cloud.activePublications || []).some(value => value.scope && value.scope !== 'full');
      const provision = prefs.provision || 'all';
      if (['local', 'local-only'].includes(provision) && (published || pending.length)) return false;
      if (['provided', 'published'].includes(provision) && !published) return false;
      if (provision === 'partial' && !partial) return false;
      if (provision === 'pending' && !pending.length) return false;
      if (provision === 'unsent' && !pending.some(value => (value.phase || value.status) === 'unsent')) return false;
      if (provision === 'processing' && !pending.some(value => ['sent', 'sending'].includes(value.phase || value.status))) return false;
      if (['failed', 'unknown'].includes(provision) && !pending.some(value => (value.phase || value.status) === provision)) return false;
      if (!query) return true;
      const reads = prefs.includeHistory ? D.kKnownVersions(asset.id).map(version => D.kVersion(asset.id, version)).filter(value => ['ready', 'body-missing'].includes(value.status)) : [row.read];
      const semanticTerms = [...new Set([query, ...query.split(/[\s,，。？?]+/), query.replace(/请问|如何|怎么|什么是|是什么|哪些|需要|定义|口径|适用|的|吗|？|\?/g, '').trim()].filter(value => value.length >= 2))];
      const matching = reads.filter(value => {
        const r = value.record || {};
        return contains([r.title, r.summary, r.category, r.tags], query) || prefs.searchMode === 'fulltext' && contains(value.body, query) || prefs.searchMode === 'semantic' && semanticTerms.some(term => contains([r.title, r.summary, value.body, r.semantics, r.conditions, r.scope], term));
      });
      row.matches = matching.map(value => { const body = str(value.body), lower = body.toLocaleLowerCase(), literal = lower.indexOf(query), position = literal >= 0 ? literal : semanticTerms.map(term => lower.indexOf(term)).find(index => index >= 0) ?? 0; return { version: value.version, record: copy(value.record), read: copy(value), excerpt: body ? body.slice(Math.max(0, position - 36), Math.max(0, position - 36) + 200) : value.record?.summary || null, range: value.metadata?.visibility || 'none', semanticCandidate: prefs.searchMode === 'semantic' }; });
      return matching.length > 0;
    });
    if (['name', 'title'].includes(prefs.sort)) rows.sort((a, b) => str(a.record.title).localeCompare(str(b.record.title), 'zh-CN'));
    else rows.sort((a, b) => (Date.parse(b.asset.k.updatedAt || b.record.receivedAt || b.record.confirmedAt) || 0) - (Date.parse(a.asset.k.updatedAt || a.record.receivedAt || a.record.confirmedAt) || 0));
    const operations = D.kOperationList?.() || [];
    return { status: unreadable ? 'partial' : 'ready', rows, total: visible.length, filtered: rows.length, unreadable, reason: unreadable ? '部分知识本次不可读，未展开其内容或将它们当作零项。' : null, prefs, pendingOperations: operations.filter(value => !['succeeded', 'success', 'cancelled', 'canceled', 'superseded'].includes(value.status)).length, pendingAssets: new Set(operations.filter(value => !['succeeded', 'success', 'cancelled', 'canceled', 'superseded'].includes(value.status)).map(value => value.assetId || value.payload?.assetId)).size, semanticSimulation: prefs.searchMode === 'semantic' };
  };
  D.kReadSource = input => {
    const ref = copy(input), blocked = accessState(ref);
    if (!ref || typeof ref !== 'object' || blocked) return { status: blocked || 'missing', ref, reason: reasonFor(blocked || 'missing') };
    if (ref.kind === 'asset' || ref.kind === 'knowledge') {
      const dto = D.kVersion(ref.id || ref.assetId, ref.version);
      return { ...dto, ref, title: dto.record?.title || '原知识 · 准确名称未记录', source: dto.record?.source || null, scope: dto.metadata?.visibility || 'none' };
    }
    if (ref.kind === 'goal') {
      const definition = D.gVersion?.(ref.id || ref.goalId, ref.version);
      if (!definition || definition.status !== 'ready') return { status: definition?.status || 'missing', ref, reason: definition?.reason || reasonFor('missing') };
      if (ref.recordId) {
        const observation = D.gRecord?.(ref.id || ref.goalId, ref.recordKind || 'observation', ref.recordId);
        if (!observation || observation.status !== 'ready' || number(observation.goalVersion) !== number(ref.version)) return { status: observation?.status || 'missing', ref, reason: observation?.reason || '所选目标观察与准确版不匹配。' };
        const record = observation.record;
        return { status: 'ready', ref, title: definition.record.title || '准确目标观察', body: [record.text || '', record.value !== null && record.value !== undefined ? String(record.value) + (record.unit || '') : '', record.source || '', record.observedAt ? '观察时间：' + record.observedAt : '观察时间未记录'].filter(Boolean).join('\n'), source: record.source || null, scope: 'full', record: copy(record) };
      }
      const r = definition.record;
      return { status: 'ready', ref, title: r.title || '准确目标', body: [r.definition || '', r.criteria ? '达成标准：' + r.criteria : '', r.target !== null && r.target !== undefined ? '阈值：' + (r.direction === 'lte' ? '不超过 ' : r.direction === 'gte' ? '至少 ' : '方向未记录 ') + r.target + (r.unit || '') : '', r.period ? '期间：' + r.period : '', r.scope ? '范围：' + r.scope : ''].filter(Boolean).join('\n'), source: r.source || null, scope: 'full', record: copy(r) };
    }
    if (ref.kind === 'case' || ref.kind === 'decision' || ref.kind === 'feedback') {
      const caseId = ref.caseId || ref.id, parent = topState(D.state.cases), state = D.cReadState?.(caseId);
      if (parent || !state || state.status !== 'ready' || topState(state.item)) return { status: parent || (state?.status === 'foreign' ? 'foreign' : 'failed'), ref, reason: '原Case或父集合本次不可读。' };
      const c = state.item, kind = ref.recordKind || (ref.kind === 'decision' ? 'decision' : 'feedback');
      if (!['decision', 'feedback'].includes(kind)) return { status: 'missing', ref, reason: 'Case来源类型未明确，未用其他记录代替。' };
      const book = c.recordBook || D.cEnsureRecords?.(c), container = book?.[kind === 'decision' ? 'decisions' : 'feedbacks'];
      if (topState(book) || topState(container) || !Array.isArray(container)) return { status: topState(book) || topState(container) || 'failed', ref, reason: reasonFor(topState(book) || topState(container) || 'failed') };
      const records = container.filter(value => value?.id === ref.recordId);
      if (records.length !== 1 || topState(records[0]) || topState(records[0]?.versions)) return { status: topState(records[0]) || topState(records[0]?.versions) || (records.length ? 'failed' : 'missing'), ref, reason: '原准确Case记录或版本集合暂不可读。' };
      const record = records[0];
      if (!record || !number(ref.version)) return { status: 'missing', ref, reason: '未指定或未保留准确Case记录，未改读当前Case。' };
      const selectedRows = (record.versions || []).filter(value => number(value.version) === number(ref.version));
      if (selectedRows.length !== 1) return { status: selectedRows.length ? 'failed' : 'missing', ref, reason: '原Case准确版缺失或冲突，未换当前版。' };
      const selected = selectedRows[0];
      const deniedSource = accessState(selected);
      if (!selected || deniedSource) return { status: deniedSource || 'missing', ref, reason: reasonFor(deniedSource || 'missing') };
      const body = [selected.title || '', selected.text || selected.content || '', selected.reason || '', selected.result || ''].filter(Boolean).join('\n');
      return { status: body.trim() ? 'ready' : 'body-missing', ref, title: selected.title || 'Case准确记录', body, source: selected.source || null, scope: 'full', record: copy(selected) };
    }
    return D.gReadSource ? D.gReadSource(ref) : { status: 'missing', ref, reason: '原准确来源读取服务暂不可用。' };
  };
  D.kSources = () => {
    D.kEnsure();
    const rows = [], seen = new Set();
    const append = (ref, prefix) => { const read = D.kReadSource(ref); if (read.status !== 'ready' || !str(read.body).trim() || read.scope === 'summary') return; const key = JSON.stringify(ref); if (!seen.has(key)) { seen.add(key); rows.push({ key, ref: copy(ref), label: prefix + ' · ' + (read.title || read.record?.title || '准确来源') + (ref.version ? ' · v' + ref.version : '') }); } };
    if (!topState(D.state.assets)) for (const asset of D.state.assets || []) for (const version of D.kKnownVersions(asset.id)) append({ kind: 'asset', id: asset.id, version, workspaceId: D.state.workspace.id }, '知识');
    for (const row of D.gSources?.() || []) if (row.ref?.kind === 'delivery') append(row.ref, '已接收材料');
    if (Array.isArray(D.state.goals) && !topState(D.state.goals)) for (const goal of D.state.goals) {
      for (const version of D.gKnownVersions?.(goal.id) || []) append({ kind: 'goal', id: goal.id, version, workspaceId: D.state.workspace.id }, '目标');
      if (!topState(goal.observations)) for (const observation of goal.observations || []) append({ kind: 'goal', id: goal.id, version: number(observation.goalVersion), recordKind: 'observation', recordId: observation.id, workspaceId: D.state.workspace.id }, '目标观察');
    }
    if (Array.isArray(D.state.cases) && !topState(D.state.cases)) for (const c of D.state.cases) if (D.cReadState?.(c.id)?.status === 'ready' && !topState(c)) for (const kind of ['decision', 'feedback']) {
      const list = kind === 'decision' ? D.cDecisions?.(c) : D.cFeedbacks?.(c);
      for (const record of list || []) for (const version of [...new Set([record.version, ...(record.versions || []).map(value => value.version)].map(number).filter(Boolean))]) append({ kind: 'case', id: c.id, caseId: c.id, recordKind: kind, recordId: record.id, version, workspaceId: D.state.workspace.id }, kind === 'decision' ? 'Case决定' : 'Case反馈');
    }
    return rows;
  };
  D.kPublishEligibility = (id, version, options = {}) => {
    const dto = D.kVersion(id, version), state = D.kReadState(id);
    const scope = typeof options === 'string' ? options : options.scope;
    if (dto.status !== 'ready' && !(scope === 'metadata' && dto.status === 'body-missing' && dto.record)) return { ok: false, status: dto.status, message: dto.reason || '所选准确版暂不可提供。' };
    const asset = state.asset, record = dto.record;
    if ([asset, asset.k, record, D.state.profile].some(value => value && (value.writeDenied || value.publishDenied || value.provideDenied || value.redistributionAllowed === false || value.canPublish === false))) return { ok: false, status: 'foreign', message: '当前主体或所选准确内容不具备此次提供资格。' };
    const strategy = strategyFor(asset);
    if (hasStrategyBinding(asset) && !strategy) return { ok: false, status: 'failed', message: '原战略绑定来源缺失、冲突或不可读，未从K旁路提供。' };
    if (strategy) {
      const source = D.sReadState?.(strategy.id), exact = D.sVersion?.(strategy.id, version);
      if (source?.status !== 'ready' || exact?.status !== 'ready' && !(scope === 'metadata' && exact?.status === 'body-missing' && exact.record) || source.asset?.id !== asset.id || (source.strategy?.s?.archived && source.strategy?.publishDenied)) return { ok: false, status: source?.status !== 'ready' ? source?.status || 'failed' : exact?.status !== 'ready' && exact?.status !== 'body-missing' ? exact?.status || 'failed' : 'failed', message: 'S绑定正文或当前来源资格暂不可核对，未从K旁路提供。', strategyId: strategy.id };
    }
    return { ok: true, status: 'ready', message: '所选准确正文可在明确范围提供；原始来源全文未自动附加。', strategyId: strategy?.id || null, dto };
  };
  D.kStoreOriginal = async file => {
    if (!file || typeof file.arrayBuffer !== 'function') return { ok: false, status: 'failed', message: '未取得真实文件字节，文件名不表示已保全。' };
    if (file.size > 200 * 1024) return { ok: false, status: 'failed', message: '离线原型每份原件限200KB；未接收截断文件。' };
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length !== file.size || bytes.length > 200 * 1024) return { ok: false, status: 'failed', message: '原件字节长度无法核对，未标为已保全。' };
      let binary = ''; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const sha256 = D.eHashBytes?.(bytes);
      if (!sha256) return { ok: false, status: 'failed', message: '当前无法计算原件校验值，未造保全回执。' };
      let text = null, note = null;
      if (/\.(md|markdown|txt)$/i.test(file.name || '')) { try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (_) { note = '原件已保全，无法可靠解码UTF-8，尚非可读正文。'; } }
      const original = { id: uid('knowledge-original'), name: String(file.name || '未命名原件'), mime: file.type || 'application/octet-stream', size: bytes.length, byteLength: bytes.length, sha256, bytesBase64: btoa(binary), stored: true, kind: text === null ? 'file' : 'text', ...(text === null ? {} : { text }), range: 'full', sourcePosition: null, storedAt: now(), storedBy: actor(), workspaceId: D.state.workspace.id, ...(note ? { note } : {}) };
      return { ok: true, status: 'stored', original, text, message: text === null ? '原件字节已保存于未提交稿；尚未得到确认正文。' : '原件字节与UTF-8正文已读取，尚未正式接收知识。' };
    } catch (_) { return { ok: false, status: 'failed', message: '读取原件失败，原稿和已选材料保留。' }; }
  };
  D.kDownloadOriginal = (id, version, originalId) => {
    const dto = D.kVersion(id, version);
    if (!['ready', 'body-missing'].includes(dto.status)) return { ok: false, status: dto.status, message: dto.reason };
    const originals = dto.record?.originals;
    if (!Array.isArray(originals) || topState(originals)) return { ok: false, status: topState(originals) || 'missing', message: '该版原件集合未保全或暂不可读。' };
    const rows = originals.filter(value => value?.id === originalId);
    if (rows.length === 1 && ['foreign', 'failed'].includes(rows[0].status)) return { ok: false, status: rows[0].status, message: '所选准确原件当前不可读；独立确认正文仍保留。' };
    if (rows.length !== 1 || topState(rows[0]) || !rows[0].stored || typeof rows[0].bytesBase64 !== 'string') return { ok: false, status: rows.length > 1 ? 'failed' : topState(rows[0]) || 'missing', message: '所选原件字节不可读，未下载其他文件。' };
    const original = rows[0];
    try { const bytes = Uint8Array.from(atob(original.bytesBase64), value => value.charCodeAt(0)); if (bytes.length !== original.byteLength || D.eHashBytes(bytes) !== original.sha256) return { ok: false, status: 'failed', message: '原件字节校验不一致，未提供替代文件。' }; return { ok: true, status: 'ready', name: original.name, mime: original.mime, bytesBase64: original.bytesBase64, sha256: original.sha256, size: bytes.length, version: dto.version, assetId: dto.assetId }; } catch (_) { return { ok: false, status: 'failed', message: '所存原件字节无法读取。' }; }
  };
  D._k = { own, copy, str, clean, number, belongs, denied, failed, topState, accessState, now, uid, actor, hash, raw, rawState, formal, textFields, categories, emptySemantics, strategyFor, hasStrategyBinding, reasonFor, metadata, safeAsset };
})(window.Demo);
