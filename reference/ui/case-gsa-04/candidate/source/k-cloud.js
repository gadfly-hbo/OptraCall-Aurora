(function (D) {
  'use strict';
  // This is an offline service simulator. It never authenticates a real principal,
  // sends a request, calls Pi/Semantica or changes local knowledge content.
  const copy = value => value == null ? value : structuredClone(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const text = value => typeof value === 'string' ? value.trim() : '';
  const positive = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const now = () => D.kNow?.() || D.cNow?.() || new Date().toISOString();
  const uid = prefix => D.kUid?.(prefix) || D.cUid?.(prefix) || prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  const actor = () => D.state.profile?.name || D.state.profile?.id || null;
  const workspace = () => D.state.workspace?.id || 'local';
  const account = () => D.state.profile?.cloudAccount || D.state.knowledgeSimulation?.accountId || 'demo-cloud-account';
  const digest = value => D.eHash ? D.eHash(typeof value === 'string' ? value : JSON.stringify(value)) : 'unverified:' + JSON.stringify(value);
  const denied = value => !!value && (value.readDenied || value.blocked || value.accessDenied || value.permissionDenied || value.readable === false);
  const failed = value => !!value && (value.readError || value.readFailed);
  const belongs = value => !value?.workspaceId || value.workspaceId === workspace();
  const deepState = value => {
    if (!value || typeof value !== 'object') return null;
    if (!belongs(value) || denied(value)) return 'foreign';
    if (failed(value)) return 'failed';
    for (const child of Object.values(value)) { const state = deepState(child); if (state) return state; }
    return null;
  };
  const topState = value => {
    if (!value || typeof value !== 'object') return null;
    if (!belongs(value) || denied(value)) return 'foreign';
    if (failed(value)) return 'failed';
    const metadata = Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => !/^\d+$/.test(key))) : value.metadata;
    return metadata && metadata !== value ? deepState(metadata) : null;
  };
  const result = (ok, status, message, extra = {}) => ({ ok, status, message, simulated: true, ...extra });
  const cloud = () => D.state.knowledgeCloud;
  const sim = () => D.state.knowledgeSimulation || {};
  const operationId = value => text(value) || uid('knowledge-cloud-operation');
  const pendingPhases = new Set(['unsent', 'sent', 'unknown', 'failed', 'blocked']);
  const cap = (value, fallback, max) => Math.min(max, Math.max(1, positive(value) || fallback));
  const position = value => Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : 0;
  function storeState(keys = []) {
    const ownState = topState(cloud()); if (ownState) return ownState;
    for (const key of keys) { const state = topState(cloud()?.[key]); if (state) return state; }
    return null;
  }
  function stateProblem(status, message) { return result(false, status || 'failed', message || '原云端记录本次不可核对，未展开或重放。'); }

  function recordBody(record) {
    if (typeof record?.content === 'string') return record.content;
    if (typeof record?.body === 'string') return record.body;
    if (typeof record?.excerpt === 'string') return record.excerpt;
    return null;
  }
  function legacyRecord(asset, version) {
    const revisions = Array.isArray(asset.revisions) ? asset.revisions : [];
    const rows = revisions.filter(row => Number(row?.version) === version);
    if (rows.length === 1 && !deepState(rows[0])) return copy(rows[0]);
    if (rows.length) return null;
    if (Number(asset.version) === version) {
      const record = { version };
      for (const key of ['title', 'summary', 'category', 'owner', 'source', 'content', 'scope', 'conditions', 'tags', 'semantics', 'sourceRefs']) if (own(asset, key)) record[key] = copy(asset[key]);
      return deepState(record) ? null : record;
    }
    if (Number(asset.version) - 1 === version && typeof asset.previousContent === 'string') return { version, content: asset.previousContent };
    return null;
  }
  function suppliedMetadata(record) {
    const dto = {};
    for (const key of ['title', 'summary', 'category', 'owner', 'source', 'scope', 'conditions', 'validFrom', 'validUntil', 'externalConfirmedBy', 'externalConfirmedAt', 'receivedBy', 'receivedAt']) dto[key] = typeof record?.[key] === 'string' ? record[key] : null;
    dto.tags = Array.isArray(record?.tags) ? record.tags.filter(value => typeof value === 'string') : [];
    return dto;
  }
  D.kSuppliedMetadata = record => copy(suppliedMetadata(record));
  function makeSnapshot(record, scope, excerpt) {
    const body = recordBody(record);
    const metadata = suppliedMetadata(record);
    const snapshot = { ...metadata, content: scope === 'metadata' ? null : scope === 'excerpt' ? excerpt : body, visibility: scope === 'metadata' ? 'metadata' : scope === 'excerpt' ? 'excerpt' : ['excerpt', 'summary'].includes(record?.visibility) ? record.visibility : 'full', sourceRefs: Array.isArray(record?.sourceRefs) ? copy(record.sourceRefs) : [], semantics: scope === 'full' ? copy(record?.semantics || {}) : {} };
    // Original byte stores and whole delivery objects are never implicitly attached.
    return snapshot;
  }
  function appendEvent(kind, values) {
    const row = { id: uid('knowledge-cloud-event'), kind, at: now(), actor: actor(), workspaceId: workspace(), ...copy(values) };
    cloud().events.push(row);
    return row;
  }
  function nextSequence() { cloud().sequence += 1; return cloud().sequence; }
  function acknowledged(operationIdValue) { return !storeState(['receipts', 'acknowledgedReceipts']) && cloud().acknowledgedReceipts.some(id => cloud().receipts.some(row => row.id === id && row.operationId === operationIdValue && !deepState(row))); }
  function factVisible(fact, management) { return !management || fact.legacy || fact.seeded || acknowledged(fact.operationId); }

  function importLegacy() {
    if (cloud().legacyImported) return;
    if (storeState(['publications', 'grants', 'operations', 'receipts', 'indexEntries']) || topState(D.state.assets)) return;
    for (const asset of D.state.assets || []) {
      if (!asset?.id || !belongs(asset) || denied(asset) || failed(asset)) continue;
      let rows = Array.isArray(asset.cloudReleases) ? asset.cloudReleases : null;
      if (!rows && positive(asset.cloudVersion)) {
        const version = Number(asset.cloudVersion), exact = legacyRecord(asset, version), snapshot = exact || {};
        const content = own(asset, 'cloudContent') ? asset.cloudContent : recordBody(snapshot);
        rows = [{ ...snapshot, version, content, active: asset.cloudStatus !== 'withdrawn', audience: asset.cloudAudience || asset.audience, audienceNote: asset.cloudAudienceNote || '', confirmedAt: asset.cloudAckAt || null }];
      }
      for (const old of rows || []) {
        const version = positive(old?.version); if (!version || deepState(old)) continue;
        const id = 'legacy-publication-' + asset.id + '-v' + version + '-' + cloud().publications.length;
        const scope = ['excerpt', 'summary'].includes(old.visibility) ? 'excerpt' : recordBody(old) === null ? 'metadata' : 'full';
        const snapshot = makeSnapshot(old, scope, recordBody(old));
        const sequence = nextSequence();
        cloud().publications.push({ id, assetId: asset.id, version, workspaceId: workspace(), accountId: account(), scope, snapshot, contentHash: digest(snapshot), sourceVersionHash: null, createdAt: old.confirmedAt || null, actor: null, sequence, operationId: null, legacy: true, legacyActive: old.active !== false && asset.cloudStatus !== 'withdrawn', legacyRangeUnknown: true, legacyAudience: typeof old.audience === 'string' ? old.audience : null });
        cloud().indexEntries.push({ publicationId: id, status: 'ready', indexedAt: null, watermark: null, contentHash: digest(snapshot), derived: true, legacy: true });
      }
      if (asset.pendingPublication && typeof asset.pendingPublication === 'object') {
        const old = copy(asset.pendingPublication), version = positive(old.version), kind = old.kind === 'withdraw' ? 'withdraw' : 'publish';
        const payload = { assetId: asset.id, version, workspaceId: workspace(), accountId: account(), legacyIntent: old };
        cloud().operations.push({ id: 'legacy-cloud-intent-' + asset.id, kind, assetId: asset.id, version, workspaceId: workspace(), accountId: account(), actor: null, createdAt: old.createdAt || null, sequence: nextSequence(), phase: 'blocked', status: 'blocked', message: '旧待同步意图已保留；原标签未记录准确主体/撤回粒度，请明确重建提供或撤回操作，未自动推断权限。', payload, fingerprint: digest(payload), result: null, legacy: true, requiresReview: true });
      }
    }
    // A separately labelled v12 initial scenario makes the external reader useful
    // immediately. This is not inferred from any old free-text audience label.
    const sample = cloud().publications.find(pub => pub.assetId === 'a02' && pub.version === 2 && pub.legacyActive && typeof pub.snapshot.content === 'string');
    if (sample) for (const subjectId of ['subject-linyue', 'app-research']) cloud().grants.push({ id: 'v12-sample-grant-' + subjectId, publicationId: sample.id, subjectId, resourceScope: 'asset', taskId: null, expiresAt: null, workspaceId: workspace(), accountId: account(), createdAt: null, actor: null, sequence: sample.sequence, operationId: null, seeded: true, note: 'v12合成场景初始授权；未由旧范围标签推断，不代表真实外部授权。' });
    cloud().legacyImported = true;
  }
  D.kCloudEnsure = function () {
    D.kEnsure?.();
    D.state.knowledgeSimulation ||= {};
    if (!D.state.knowledgeCloud) D.state.knowledgeCloud = { schema: 12, sequence: 0, subjects: [
      { id: 'subject-linyue', name: '林悦 · 协作者', kind: 'person', type: 'person', workspaceId: workspace(), active: true },
      { id: 'app-research', name: '通用研究 Agent', kind: 'application', type: 'application', workspaceId: workspace(), active: true },
      { id: 'app-executor', name: '外部执行 Agent', kind: 'application', type: 'application', workspaceId: workspace(), active: true }
    ], publications: [], grants: [], revocations: [], operations: [], receipts: [], acknowledgedReceipts: [], indexEntries: [], reads: [], events: [], accountId: account(), legacyImported: false };
    const store = cloud();
    if (store.schema !== 12 || topState(store) || !Array.isArray(store.publications) || !Array.isArray(store.operations)) return false;
    for (const key of ['grants', 'revocations', 'receipts', 'acknowledgedReceipts', 'indexEntries', 'reads', 'events', 'subjects']) if (!Array.isArray(store[key])) return false;
    importLegacy();
    return true;
  };
  D.kSubjects = () => { if (!D.kCloudEnsure() || storeState(['subjects'])) return []; return copy(cloud().subjects.filter(row => belongs(row) && row.active !== false && !deepState(row))); };

  function validSubject(id) {
    if (storeState(['subjects'])) return null;
    const rows = cloud().subjects.filter(row => row.id === id && belongs(row));
    return rows.length === 1 && rows[0].active !== false && !deepState(rows[0]) && !sim().deniedSubjectIds?.includes(id) ? rows[0] : null;
  }
  function expiry(value) {
    const raw = text(value); if (!raw) return null;
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw + 'T23:59:59+08:00' : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(raw) ? raw + '+08:00' : raw;
    return Number.isFinite(Date.parse(normalized)) ? new Date(normalized).toISOString() : false;
  }
  function revokeMatches(revocation, publication, grant) {
    if (revocation.assetId !== publication.assetId || revocation.accountId !== publication.accountId || revocation.workspaceId !== publication.workspaceId || Number(publication.sequence) > Number(revocation.barrierSequence)) return false;
    if (revocation.target === 'asset') return true;
    if (revocation.target === 'version') return Number(revocation.version) === Number(publication.version);
    if (revocation.target === 'publication') return revocation.publicationId === publication.id;
    if (revocation.target !== 'grant' || !grant) return false;
    if (revocation.publicationId && revocation.publicationId !== publication.id) return false;
    if (revocation.version && Number(revocation.version) !== Number(publication.version)) return false;
    if (revocation.taskId && grant.taskId !== revocation.taskId || revocation.handoffId && grant.handoffId !== revocation.handoffId) return false;
    if (revocation.grantIds?.length && !revocation.grantIds.includes(grant.id) || revocation.subjectIds?.length && !revocation.subjectIds.includes(grant.subjectId)) return false;
    return !!revocation.grantIds?.length || !!revocation.subjectIds?.length || !!revocation.taskId && !!revocation.handoffId;
  }
  function publicationWithdrawn(publication, management = false) {
    if (publication.legacy && !publication.legacyActive) return true;
    return cloud().revocations.some(row => factVisible(row, management) && row.target !== 'grant' && revokeMatches(row, publication));
  }
  function publicationState(publication) {
    const access = deepState(publication); if (access) return access;
    if (!publication || !publication.snapshot || !publication.id || cloud().publications.filter(row => row.id === publication.id).length !== 1) return 'failed';
    return publication.contentHash && digest(publication.snapshot) !== publication.contentHash ? 'failed' : null;
  }
  function effectiveGrants(publication, management = false) {
    if (storeState(['grants', 'revocations']) || publicationState(publication)) return [];
    if (publicationWithdrawn(publication, management)) return [];
    return cloud().grants.filter(grant => grant.publicationId === publication.id && grant.accountId === publication.accountId && grant.workspaceId === publication.workspaceId && !deepState(grant) && factVisible(grant, management) && (!grant.expiresAt || Date.parse(grant.expiresAt) > Date.parse(now())) && validSubject(grant.subjectId) && !cloud().revocations.some(row => factVisible(row, management) && row.assetId === publication.assetId && row.accountId === publication.accountId && row.workspaceId === publication.workspaceId && (deepState(row) || revokeMatches(row, publication, grant))));
  }
  function readRealm(request, publication) {
    if (request.workspaceId && request.workspaceId !== workspace() || request.accountId && request.accountId !== account()) return false;
    return !publication || belongs(publication) && publication.workspaceId === workspace() && publication.accountId === account();
  }
  function subjectGrant(publication, request, management = false) {
    if (!readRealm(request, publication)) return null;
    return effectiveGrants(publication, management).find(grant => grant.subjectId === request.subjectId && (grant.resourceScope !== 'task' || !!text(request.taskId) && grant.taskId === request.taskId && !!text(request.handoffId) && grant.handoffId === request.handoffId));
  }
  function indexInfo(publication) {
    const unavailable = { indexStatus: 'failed', indexWatermark: null, indexedAt: null };
    if (storeState(['indexEntries'])) return unavailable;
    const rows = cloud().indexEntries.filter(row => row.publicationId === publication.id);
    const last = rows.at(-1);
    if (!last) return { indexStatus: 'none', indexWatermark: null, indexedAt: null };
    if (deepState(last)) return unavailable;
    const storedStatus = ['ready', 'stale', 'building', 'failed', 'none'].includes(last.status) ? last.status : 'unknown';
    const status = sim().indexFailure ? 'failed' : sim().indexBuilding ? 'building' : storedStatus === 'ready' && last.contentHash && last.contentHash !== publication.contentHash ? 'stale' : storedStatus;
    const watermark = typeof last.watermark === 'number' && Number.isFinite(last.watermark) || typeof last.watermark === 'string' && last.watermark.trim() ? last.watermark : null;
    return { indexStatus: status, indexWatermark: watermark, indexedAt: typeof last.indexedAt === 'string' && last.indexedAt.trim() ? last.indexedAt : null };
  }
  const indexState = publication => indexInfo(publication).indexStatus;
  function aggregateIndexStatus(statuses) {
    if (!statuses.length) return 'none';
    for (const status of ['failed', 'stale', 'building', 'unknown', 'none']) if (statuses.includes(status)) return status;
    return 'ready';
  }
  function indexWatermarks(publications) {
    return publications.map(publication => { const info = indexInfo(publication); return { publicationId: publication.id, version: publication.version, status: info.indexStatus, watermark: info.indexWatermark, indexedAt: info.indexedAt }; });
  }
  function publicationDTO(publication, management = false) {
    const grants = effectiveGrants(publication, management);
    return { ...copy(publication), ...copy(publication.snapshot), scope: publication.scope, applicabilityScope: publication.snapshot.scope || null, active: !publicationWithdrawn(publication, management) && (publication.legacy || grants.length > 0), effectiveGrants: copy(grants), grants: copy(grants), subjectIds: grants.map(row => row.subjectId), ...indexInfo(publication), simulated: true };
  }

  function compatibilityProjection() {
    if (storeState(['publications', 'grants', 'revocations', 'operations', 'receipts', 'acknowledgedReceipts', 'subjects'])) return;
    for (const asset of D.state.assets || []) {
      if (!asset?.id || !belongs(asset)) continue;
      const publications = cloud().publications.filter(row => row.assetId === asset.id && !publicationState(row) && factVisible(row, true));
      if (!publications.length && !cloud().operations.some(op => op.assetId === asset.id)) continue;
      const projected = publications.map(pub => {
        const dto = publicationDTO(pub, true);
        return { ...copy(pub.snapshot), version: pub.version, publicationId: pub.id, content: pub.snapshot.content, visibility: pub.scope === 'metadata' ? 'none' : pub.snapshot.visibility, active: dto.active, audience: dto.effectiveGrants.length ? dto.effectiveGrants.map(grant => validSubject(grant.subjectId)?.name).filter(Boolean).join('、') : pub.legacyAudience || '未授予主体读取', audienceNote: '', confirmedAt: pub.createdAt, workspaceId: pub.workspaceId, contentHash: pub.contentHash, simulated: true };
      });
      const active = projected.filter(row => row.active);
      const selected = active.at(-1);
      asset.cloudReleases = projected;
      asset.cloudVersion = selected?.version ?? null;
      asset.cloudContent = selected?.content ?? null;
      asset.cloudAudience = selected?.audience ?? null;
      asset.audience = selected?.audience || '仅本地';
      const pending = cloud().operations.filter(op => op.assetId === asset.id && op.workspaceId === workspace() && pendingPhases.has(op.phase));
      if (pending.length) {
        const first = pending[0];
        asset.pendingPublication = { kind: first.kind, version: first.version, operationId: first.id, count: pending.length, phase: first.phase, createdAt: first.createdAt };
      } else delete asset.pendingPublication;
      asset.cloudStatus = pending.length ? 'pending' : active.length ? 'published' : publications.length ? 'withdrawn' : 'local';
      if (!selected && projected.length) asset.cloudLastVersion = projected.at(-1).version;
    }
  }
  D.kCloudProject = () => { if (!D.kCloudEnsure()) return false; compatibilityProjection(); return true; };

  function managerProblem(payload, { publishing = false } = {}) {
    if (!D.kCloudEnsure()) return result(false, 'failed', '云端演示记录结构无法核对，原记录保留。');
    const collectionState = storeState(['publications', 'grants', 'revocations', 'operations', 'receipts', 'acknowledgedReceipts', 'subjects']);
    if (collectionState) return stateProblem(collectionState, '原云端或操作集合当前不可核对，原意图保留，未发送或重放。');
    if (payload.workspaceId && payload.workspaceId !== workspace()) return result(false, 'foreign', '原意图不属于当前空间，未跨空间发送。');
    if (payload.accountId && payload.accountId !== account()) return result(false, 'blocked', '云账号已变化，原操作保留，未改用新账号发送。');
    if (D.state.profile?.readOnly || D.state.profile?.publishDenied || D.state.workspace?.readOnly || D.state.workspace?.publishDenied || sim().publishDenied) return result(false, 'foreign', '当前操作者没有云端提供/撤回资格，原意图保留。');
    const asset = (D.state.assets || []).find(row => row.id === payload.assetId);
    if (!asset) return result(false, 'missing', '原知识身份缺失，未操作同名或其他知识。');
    const state = D.kReadState?.(payload.assetId);
    if (state && state.status !== 'ready') return result(false, state.status, state.reason || '原知识当前不可读，意图保留。');
    if (!belongs(asset) || denied(asset) || failed(asset) || asset.readOnly || asset.writeDenied || asset.publishDenied || asset.provideDenied || asset.redistributionAllowed === false) return result(false, 'foreign', '原知识当前的提供权限不可用，未扩大范围。');
    if (publishing && D.kPublishEligibility) {
      const eligibility = D.kPublishEligibility(payload.assetId, payload.version, { scope: payload.scope || 'full' });
      if (!eligibility.ok) return result(false, eligibility.status || 'foreign', eligibility.message || '原准确知识版暂不可提供。');
    }
    return null;
  }
  function exactForPublish(assetId, version) {
    if (D.kVersion) return D.kVersion(assetId, version);
    const asset = (D.state.assets || []).find(row => row.id === assetId), record = asset && legacyRecord(asset, version);
    return record ? { status: recordBody(record) === null ? 'body-missing' : 'ready', record, body: recordBody(record), version } : { status: 'missing', reason: '原准确知识版未保存。' };
  }
  function sourceVersionHash(record) {
    const fields = ['version', 'title', 'summary', 'category', 'owner', 'source', 'content', 'body', 'visibility', 'tags', 'scope', 'conditions', 'validFrom', 'validUntil', 'sourceRefs', 'semantics', 'externalConfirmedBy', 'externalConfirmedAt', 'redistributionAllowed'];
    return digest(Object.fromEntries(fields.filter(key => own(record, key)).map(key => [key, record[key]])));
  }
  function operationById(id) { return cloud().operations.find(row => row.id === id); }
  function operationProblem(id) {
    const parent = storeState(['operations']); if (parent) return stateProblem(parent, '原操作集合当前不可读，未展开或重放。');
    const rows = cloud().operations.filter(row => row.id === id);
    if (rows.length !== 1) return stateProblem(rows.length ? 'failed' : 'missing', rows.length ? '原操作身份存在冲突，未擅自选择一份。' : '原操作不存在，未创建替代请求。');
    const state = deepState(rows[0]);
    return state ? stateProblem(state, '原操作或原结果当前不可读，原身份保留，未重放或展开。') : null;
  }
  function operationResult(op) {
    return result(op.phase === 'success' || op.phase === 'unsent' || op.phase === 'unknown' || op.phase === 'sent' || op.phase === 'cancelled', op.phase, op.message || '原操作状态已保留。', { id: op.assetId, assetId: op.assetId, version: op.version, operationId: op.id, operation: copy(op), publicationId: op.result?.publicationId, receiptId: op.result?.receiptId });
  }
  function reused(id, kind, payload) {
    const parent = storeState(['operations']); if (parent) return stateProblem(parent, '原操作集合不可读，不能把原意图当作不存在重新提交。');
    const old = operationById(id); if (!old) return null;
    const ownState = deepState(old); if (ownState) return stateProblem(ownState, '原操作或其结果当前不可读，未重放或展开原内容。');
    if (old.kind !== kind || old.fingerprint !== digest(payload)) return result(false, 'conflict', '同一操作身份对应的内容或范围已变化；原操作未重放，请明确准备新操作。', { operationId: id });
    return operationResult(old);
  }
  function enqueue(kind, payload, id) {
    const op = { id, kind, assetId: payload.assetId, version: payload.version || null, workspaceId: workspace(), accountId: account(), actor: actor(), createdAt: now(), sequence: nextSequence(), phase: 'unsent', status: 'unsent', message: '意图已保存在本地，尚未发送；云端原范围保持。', payload: copy(payload), fingerprint: digest(payload), result: null };
    cloud().operations.push(op);
    appendEvent('intent-created', { assetId: op.assetId, version: op.version, operationId: op.id, operationKind: kind, phase: op.phase });
    return op;
  }
  function save() { compatibilityProjection(); return D.save?.() !== false; }
  function atomic(action) {
    const before = copy(D.state.knowledgeCloud), assetFields = (D.state.assets || []).map(asset => ({ id: asset.id, fields: Object.fromEntries(['cloudReleases', 'cloudVersion', 'cloudContent', 'cloudAudience', 'audience', 'cloudStatus', 'cloudLastVersion', 'pendingPublication'].filter(key => own(asset, key)).map(key => [key, copy(asset[key])])) }));
    try {
      const outcome = action();
      if (save()) return outcome;
      throw Error('浏览器未能持久保存本次演示操作。');
    } catch (error) {
      D.state.knowledgeCloud = before;
      for (const row of assetFields) { const asset = D.state.assets.find(item => item.id === row.id); if (!asset) continue; for (const key of ['cloudReleases', 'cloudVersion', 'cloudContent', 'cloudAudience', 'audience', 'cloudStatus', 'cloudLastVersion', 'pendingPublication']) delete asset[key]; Object.assign(asset, row.fields); }
      return result(false, 'failed', error.message || '本次未保存，原意图和云端演示事实保留。');
    }
  }
  function selectedSubjects(value) { return [...new Set((Array.isArray(value) ? value : value ? [value] : []).map(text).filter(Boolean))]; }
  function selectedParent(collection, id, reader) {
    if (!Array.isArray(collection) || topState(collection) || !text(id) || typeof reader !== 'function') return null;
    const rows = collection.filter(row => row?.id === id);
    if (rows.length !== 1 || topState(rows[0])) return null;
    const state = reader(id), item = state?.item || state?.record;
    return state?.status === 'ready' && item?.id === id && !topState(item) ? rows[0] : null;
  }
  function delegation(taskId, handoffId, { requireParents = false } = {}) {
    if (!taskId || !handoffId) return null;
    if (!Array.isArray(D.state.tasks) || topState(D.state.tasks)) return null;
    const tasks = D.state.tasks.filter(row => row?.id === taskId);
    if (tasks.length !== 1 || topState(tasks[0])) return null;
    const task = D.eTask?.(taskId);
    if (!task || task !== tasks[0] || topState(task.e) || !Array.isArray(task.dispatches) || topState(task.dispatches) || topState(task.e?.handoffs)) return null;
    const hands = task.dispatches.filter(row => row?.id === handoffId);
    if (hands.length !== 1 || deepState(hands[0]) || topState(task.e?.handoffs?.[handoffId])) return null;
    const handoff = D.eHandoff?.(task, handoffId);
    if (!handoff || handoff !== hands[0] || deepState(handoff)) return null;
    if (requireParents) {
      const parent = selectedParent(D.state.cases, task.caseId, D.cReadState);
      if (!parent) return null;
      if (task.projectId) {
        const project = selectedParent(D.state.projects, task.projectId, D.pReadState);
        if (!project || project.caseId !== parent.id || typeof D.pSectionState !== 'function' || D.pSectionState(project, 'tasks') !== 'ready') return null;
      }
    }
    return { taskId, handoffId, briefVersion: positive(handoff.briefVersion), revision: positive(handoff.revision), workspaceId: workspace(), ...(requireParents ? { caseId: task.caseId, projectId: task.projectId || null } : {}) };
  }
  D.kDelegationRef = (taskId, handoffId) => copy(delegation(taskId, handoffId, { requireParents: true }));

  D.kPublish = function (input = {}) {
    if (!D.kCloudEnsure()) return result(false, 'failed', '云端演示记录结构不可读。');
    const assetId = text(input.assetId || input.id), version = positive(input.version), scope = input.scope || 'full', subjectIds = selectedSubjects(input.subjectIds);
    const resourceScope = input.resourceScope || 'asset', taskId = text(input.taskId) || null, handoffId = text(input.handoffId || input.delegationRef?.handoffId) || null, expiresAt = expiry(input.expiresAt);
    if (!version || !assetId || !['full', 'excerpt', 'metadata'].includes(scope) || !['asset', 'workspace', 'task'].includes(resourceScope)) return result(false, 'invalid', '请选择知识准确版本和有效提供范围。');
    if (!subjectIds.length || subjectIds.some(id => !validSubject(id))) return result(false, 'foreign', '请选择当前有效的具体协作者或调用应用；范围文字不构成授权。');
    const delegationRef = resourceScope === 'task' ? delegation(taskId, handoffId, { requireParents: true }) : null;
    if (resourceScope === 'task' && !delegationRef) return result(false, 'invalid', 'Task专属提供必须明确选择实际可读的准确交接/委托，未借当前轮次补填。');
    if (expiresAt === false || expiresAt && Date.parse(expiresAt) <= Date.parse(now())) return result(false, 'invalid', '授权到期时间必须明确且晚于当前时间。');
    const problem = managerProblem({ ...input, assetId, version }, { publishing: true }); if (problem) return problem;
    const exact = exactForPublish(assetId, version);
    if (!['ready', 'body-missing'].includes(exact.status) || !exact.record) return result(false, exact.status, exact.reason || '原准确知识版暂不可读，未用当前版代替。');
    if (exact.record.redistributionAllowed === false || exact.record.provideDenied || exact.record.publishDenied) return result(false, 'foreign', '所选准确版未获准再次提供。');
    const body = recordBody(exact.record), visibility = exact.record.visibility || exact.metadata?.visibility || 'full';
    if (scope === 'full' && (typeof body !== 'string' || !body.trim() || ['summary', 'excerpt', 'metadata', 'none'].includes(visibility))) return result(false, 'body-missing', '所选版没有可提供的完整确认正文；请明确选择实际保存的节选或metadata。');
    const excerpt = scope === 'excerpt' ? text(input.excerpt) : null;
    if (scope === 'excerpt' && (!excerpt || typeof body !== 'string' || !body.includes(excerpt))) return result(false, 'invalid', '节选须是所选准确版实际保存正文中的连续原文。');
    const snapshot = makeSnapshot(exact.record, scope, excerpt);
    const payload = { assetId, version, scope, snapshot, sourceVersionHash: sourceVersionHash(exact.record), contentHash: digest(snapshot), subjectIds, resourceScope, taskId: resourceScope === 'task' ? taskId : null, handoffId: resourceScope === 'task' ? handoffId : null, delegationRef, expiresAt, audienceNote: text(input.audienceNote), workspaceId: input.workspaceId || workspace(), accountId: input.accountId || account(), strategyId: problem?.strategyId || exact.strategyId || null };
    const id = operationId(input.operationId), old = reused(id, 'publish', payload); if (old) return old;
    return atomic(() => { const op = enqueue('publish', payload, id); if (!D.state.settings?.offline) process(op); return operationResult(op); });
  };
  D.kWithdraw = function (input = {}) {
    if (!D.kCloudEnsure()) return result(false, 'failed', '云端演示记录结构不可读。');
    const assetId = text(input.assetId || input.id), target = input.target || 'publication', version = positive(input.version), publicationId = text(input.publicationId) || null;
    const subjectIds = selectedSubjects(input.subjectIds), grantIds = selectedSubjects(input.grantIds), taskId = text(input.taskId) || null, handoffId = text(input.handoffId) || null;
    if (!assetId || !['publication', 'version', 'grant', 'asset'].includes(target)) return result(false, 'invalid', '请选择明确的撤回对象和范围。');
    if (target === 'publication' && !publicationId || target === 'version' && !version || target === 'grant' && !subjectIds.length && !grantIds.length && !(taskId && handoffId)) return result(false, 'invalid', '请明确所选发布、准确版、授权主体或准确委托，未默认撤回全部。');
    if ((taskId || handoffId) && !delegation(taskId, handoffId)) return result(false, 'foreign', '原准确委托当前不可读，未借另一轮次撤回权限。');
    const problem = managerProblem({ ...input, assetId }); if (problem) return problem;
    const payload = { assetId, target, version, publicationId, subjectIds, grantIds, taskId, handoffId, reason: text(input.reason), workspaceId: input.workspaceId || workspace(), accountId: input.accountId || account() };
    if (input.version !== undefined && input.version !== null && input.version !== '' && !version) return result(false, 'invalid', '所选准确版次无效，未忽略版次扩大撤回范围。');
    const id = operationId(input.operationId), old = reused(id, 'withdraw', payload); if (old) return old;
    const selectionProblem = withdrawalSelectionProblem(payload); if (selectionProblem) return selectionProblem;
    return atomic(() => { const op = enqueue('withdraw', payload, id); if (!D.state.settings?.offline) process(op); return operationResult(op); });
  };
  function remainingGrants(publication) {
    if (publicationWithdrawn(publication)) return [];
    return cloud().grants.filter(grant => grant.publicationId === publication.id && grant.workspaceId === publication.workspaceId && grant.accountId === publication.accountId && !deepState(grant) && (!grant.expiresAt || Date.parse(grant.expiresAt) > Date.parse(now())) && !cloud().revocations.some(row => row.assetId === publication.assetId && row.accountId === publication.accountId && row.workspaceId === publication.workspaceId && (deepState(row) || revokeMatches(row, publication, grant))));
  }
  function disposablePublication(publication) {
    return !publicationWithdrawn(publication) && (publication.legacy && publication.legacyActive || remainingGrants(publication).length > 0);
  }
  function pendingPublishNeedsBarrier(op, payload, beforeSequence) {
    if (op.kind !== 'publish' || op.workspaceId !== payload.workspaceId || op.accountId !== payload.accountId || op.assetId !== payload.assetId || !['unsent', 'failed', 'blocked', 'sent', 'unknown'].includes(op.phase) || op.requiresReview || deepState(op) || !(Number(op.sequence) < beforeSequence) || superseded(op)) return false;
    if (op.phase === 'blocked' && cloud().receipts.some(receipt => receipt.operationId === op.id)) return false;
    if (payload.version && op.version !== payload.version || payload.taskId && op.payload.taskId !== payload.taskId || payload.handoffId && op.payload.handoffId !== payload.handoffId || payload.subjectIds.length && !op.payload.subjectIds?.some(id => payload.subjectIds.includes(id))) return false;
    const existing = cloud().publications.filter(pub => pub.operationId === op.id && pub.assetId === payload.assetId && pub.workspaceId === payload.workspaceId && pub.accountId === payload.accountId);
    if (existing.length) return existing.some(pub => (!payload.publicationId || pub.id === payload.publicationId) && !publicationWithdrawn(pub) && (payload.target !== 'grant' ? disposablePublication(pub) : remainingGrants(pub).some(grant => (!payload.grantIds.length || payload.grantIds.includes(grant.id)) && (!payload.subjectIds.length || payload.subjectIds.includes(grant.subjectId)) && (!payload.taskId || grant.taskId === payload.taskId) && (!payload.handoffId || grant.handoffId === payload.handoffId))));
    if (payload.publicationId || payload.grantIds.length) return false;
    return !cloud().receipts.some(receipt => receipt.operationId === op.id && receipt.status === 'blocked');
  }
  function withdrawalSelectionProblem(payload, { beforeSequence = cloud().sequence + 1 } = {}) {
    const { assetId, target, version, publicationId, subjectIds, grantIds, taskId, handoffId } = payload;
    if (target === 'asset' && (version || publicationId || subjectIds.length || grantIds.length || taskId || handoffId)) return result(false, 'conflict', '全资产撤回不能同时带单版、发布或授权限定，请明确实际粒度。');
    if (target === 'version' && (publicationId || subjectIds.length || grantIds.length || taskId || handoffId)) return result(false, 'conflict', '按准确版撤回不能同时带单次发布或授权限定，未扩大所选范围。');
    if (target === 'publication' && (subjectIds.length || grantIds.length || taskId || handoffId)) return result(false, 'conflict', '单次发布撤回与主体授权撤回是不同粒度，请明确选择。');
    const publications = cloud().publications.filter(pub => pub.assetId === assetId && pub.workspaceId === payload.workspaceId && pub.accountId === payload.accountId);
    let selectedPublication = null;
    if (publicationId) {
      const rows = publications.filter(pub => pub.id === publicationId);
      if (rows.length !== 1) return result(false, rows.length ? 'conflict' : 'missing', '所选准确发布不在当前知识、账号或空间范围，未撤回替代对象。');
      selectedPublication = rows[0];
      if (publicationState(selectedPublication)) return result(false, 'failed', '所选准确发布当前不可核对，未创建撤回成功事实。');
      if (version && selectedPublication.version !== version) return result(false, 'conflict', '发布身份与准确版次不一致，未发送或创建撤回回执。');
    }
    const matchesPublication = pub => (!publicationId || pub.id === publicationId) && (!version || pub.version === version);
    const matchesGrant = grant => (!subjectIds.length || subjectIds.includes(grant.subjectId)) && (!taskId || grant.taskId === taskId) && (!handoffId || grant.handoffId === handoffId);
    for (const id of grantIds) {
      const rows = cloud().grants.filter(grant => grant.id === id && grant.workspaceId === payload.workspaceId && grant.accountId === payload.accountId);
      if (rows.length !== 1 || deepState(rows[0]) || !matchesGrant(rows[0]) || !publications.some(pub => pub.id === rows[0].publicationId && matchesPublication(pub))) return result(false, 'conflict', '所选授权与发布、版次、主体或准确委托限定不一致，未扩大撤回范围。');
    }
    const matchingPublications = publications.filter(pub => matchesPublication(pub) && disposablePublication(pub));
    const matchingGrants = matchingPublications.flatMap(remainingGrants).filter(grant => matchesGrant(grant) && (!grantIds.length || grantIds.includes(grant.id)));
    const pendingPublish = cloud().operations.some(op => pendingPublishNeedsBarrier(op, payload, beforeSequence));
    if (target === 'grant' && !matchingGrants.length && !pendingPublish || target !== 'grant' && !matchingPublications.length && !pendingPublish) return result(false, 'missing', '当前没有符合全部限定的有效或尚未处置范围，也没有需阻止的旧在途提供意图；原稿保留，未创建空撤回成功回执。');
    return null;
  }
  function superseded(op) {
    const payload = op.payload;
    return cloud().revocations.some(revocation => revocation.assetId === payload.assetId && revocation.accountId === payload.accountId && revocation.workspaceId === payload.workspaceId && revocation.barrierSequence > op.sequence && (revocation.target === 'asset' || revocation.target === 'version' && Number(revocation.version) === Number(payload.version) || revocation.target === 'grant' && (!revocation.version || Number(revocation.version) === Number(payload.version)) && (!revocation.publicationId) && (!revocation.taskId || revocation.taskId === payload.taskId) && (!revocation.handoffId || revocation.handoffId === payload.handoffId) && (payload.subjectIds?.some(id => revocation.subjectIds?.includes(id)) || !!revocation.taskId && !!revocation.handoffId)));
  }
  function serviceApply(op) {
    const existing = cloud().receipts.find(row => row.operationId === op.id); if (existing) return existing;
    const payload = op.payload, publicationIds = [], grantIds = [], revocationIds = [];
    let status = 'success', message = op.kind === 'publish' ? '已模拟收到云端激活回执；索引状态另计。' : '已模拟收到对应范围的云端撤回回执。';
    if (op.kind === 'publish' && superseded(op)) { status = 'blocked'; message = '这项旧发布意图已被后续撤回收窄；未恢复任何权限。请明确准备新的提供操作。'; }
    if (op.kind === 'publish' && status === 'success') {
      const publication = { id: uid('knowledge-publication'), assetId: payload.assetId, version: payload.version, workspaceId: payload.workspaceId, accountId: payload.accountId, scope: payload.scope, snapshot: copy(payload.snapshot), contentHash: payload.contentHash, sourceVersionHash: payload.sourceVersionHash, createdAt: now(), actor: op.actor, sequence: op.sequence, operationId: op.id, audienceNote: payload.audienceNote, legacy: false };
      cloud().publications.push(publication); publicationIds.push(publication.id);
      for (const subjectId of payload.subjectIds) {
        const grant = { id: uid('knowledge-grant'), publicationId: publication.id, subjectId, resourceScope: payload.resourceScope, taskId: payload.taskId, handoffId: payload.handoffId, delegationRef: copy(payload.delegationRef), expiresAt: payload.expiresAt, workspaceId: payload.workspaceId, accountId: payload.accountId, createdAt: now(), actor: op.actor, sequence: op.sequence, operationId: op.id };
        cloud().grants.push(grant); grantIds.push(grant.id);
      }
      cloud().indexEntries.push({ publicationId: publication.id, status: sim().indexFailure ? 'failed' : sim().indexBuilding ? 'building' : 'ready', indexedAt: sim().indexFailure || sim().indexBuilding ? null : now(), watermark: op.sequence, contentHash: publication.contentHash, derived: true });
    }
    if (op.kind === 'withdraw') {
      const revocation = { id: uid('knowledge-revocation'), assetId: payload.assetId, target: payload.target, publicationId: payload.publicationId, version: payload.version, subjectIds: copy(payload.subjectIds), grantIds: copy(payload.grantIds), taskId: payload.taskId, handoffId: payload.handoffId, barrierSequence: op.sequence, operationId: op.id, workspaceId: payload.workspaceId, accountId: payload.accountId, createdAt: now(), actor: op.actor, reason: payload.reason };
      cloud().revocations.push(revocation); revocationIds.push(revocation.id);
    }
    const receipt = { id: uid('knowledge-cloud-receipt'), operationId: op.id, requestFingerprint: op.fingerprint, status, message, workspaceId: payload.workspaceId, accountId: payload.accountId, publicationIds, grantIds, revocationIds, publicationId: publicationIds[0] || null, version: payload.version, receivedAt: now(), simulated: true };
    cloud().receipts.push(receipt);
    return receipt;
  }
  function acknowledge(op, receipt) {
    if (!cloud().acknowledgedReceipts.includes(receipt.id)) cloud().acknowledgedReceipts.push(receipt.id);
    const wasKnown = op.phase === receipt.status;
    op.phase = receipt.status; op.status = receipt.status; op.message = receipt.message; op.result = { receiptId: receipt.id, publicationId: receipt.publicationId, publicationIds: copy(receipt.publicationIds), grantIds: copy(receipt.grantIds), revocationIds: copy(receipt.revocationIds) }; op.acknowledgedAt ||= now();
    if (!wasKnown) appendEvent(receipt.status === 'success' ? op.kind === 'publish' ? 'publication-activated' : 'scope-withdrawn' : 'old-intent-blocked', { assetId: op.assetId, version: op.version, operationId: op.id, receiptId: receipt.id, publicationId: receipt.publicationId, phase: op.phase });
  }
  function process(op) {
    if (storeState(['operations', 'receipts', 'acknowledgedReceipts']) || deepState(op)) return;
    if (['success', 'cancelled'].includes(op.phase)) return;
    if (['sent', 'unknown'].includes(op.phase)) { query(op); return; }
    if (op.phase === 'blocked' && cloud().receipts.some(row => row.operationId === op.id)) return;
    if (op.requiresReview) { op.message = '原旧意图缺少准确主体或撤回粒度，已保留供核对；请选择明确的新操作，未自动补权或发送。'; return; }
    if (digest(op.payload) !== op.fingerprint) { op.phase = 'blocked'; op.status = 'blocked'; op.message = '原操作冻结内容校验不一致，未发送被改写的范围或主体。'; return; }
    if (D.state.settings?.offline) { op.message = '当前离线，原意图尚未发送；云端此前范围保持。'; return; }
    const problem = managerProblem(op.payload, { publishing: op.kind === 'publish' });
    if (problem) { op.phase = 'blocked'; op.status = 'blocked'; op.message = problem.message; return; }
    if (op.kind === 'withdraw') { const selectionProblem = withdrawalSelectionProblem(op.payload, { beforeSequence: op.sequence }); if (selectionProblem) { op.phase = 'blocked'; op.status = 'blocked'; op.message = selectionProblem.message; return; } }
    if (op.kind === 'publish') {
      const exact = exactForPublish(op.assetId, op.version);
      if (!exact.record || !['ready', 'body-missing'].includes(exact.status) || sourceVersionHash(exact.record) !== op.payload.sourceVersionHash || digest(op.payload.snapshot) !== op.payload.contentHash) { op.phase = 'blocked'; op.status = 'blocked'; op.message = '待提供的准确版内容或资格已变化，原意图保留，未用最新正文替代。'; return; }
      if (op.payload.subjectIds.some(id => !validSubject(id)) || op.payload.expiresAt && Date.parse(op.payload.expiresAt) <= Date.parse(now())) { op.phase = 'blocked'; op.status = 'blocked'; op.message = '原调用主体已失效或授权时间已到期，未扩大或替换对象。'; return; }
      if (op.payload.resourceScope === 'task' && digest(delegation(op.payload.taskId, op.payload.handoffId, { requireParents: true })) !== digest(op.payload.delegationRef)) { op.phase = 'blocked'; op.status = 'blocked'; op.message = '原准确委托身份或其父来源资格已变化，未改用当前轮次、Case或项目发送。'; return; }
    }
    if (sim().cloudFailure) { op.phase = 'failed'; op.status = 'failed'; op.message = '模拟发送前失败，已确认未送达；原准确意图可重试。'; return; }
    op.phase = 'sent'; op.status = 'sent'; op.sentAt ||= now();
    const priorReceipts = cloud().receipts.filter(row => row.operationId === op.id);
    if (priorReceipts.length > 1 || priorReceipts.some(row => deepState(row))) { op.phase = 'unknown'; op.status = 'unknown'; op.message = '原回执当前不可核对，未以新请求替代；仍待核对。'; return; }
    const receipt = serviceApply(op);
    if (sim().unknownAfterCloud || sim().cloudUnknown || sim().unknownAfterPublish && op.kind === 'publish' || sim().unknownAfterWithdraw && op.kind === 'withdraw') { op.phase = 'unknown'; op.status = 'unknown'; op.message = '请求已发出，回执结果待核对；只查询原操作，不重新发布或撤回。'; return; }
    acknowledge(op, receipt);
  }
  function query(op) {
    if (!['unknown', 'sent'].includes(op.phase)) return operationResult(op);
    if (storeState(['receipts', 'acknowledgedReceipts']) || deepState(op)) return result(false, 'unknown', '原操作或原结果集合当前不可读，继续保留待核对，未重放请求。', { operationId: op.id });
    if (digest(op.payload) !== op.fingerprint) return result(false, 'unknown', '原操作冻结内容已不一致，未用现有内容确认旧回执，也未重放。', { operationId: op.id });
    if (D.state.settings?.offline || sim().cloudQueryFailure || sim().queryFailure) { op.message = '原操作回执暂不可核对，继续保留待核对；未重放请求。'; return operationResult(op); }
    if (op.workspaceId !== workspace() || op.accountId !== account()) { op.message = '当前空间或账号与原操作不同，未跨账号查询或重发。'; return operationResult(op); }
    const receipts = cloud().receipts.filter(row => row.operationId === op.id && row.workspaceId === op.workspaceId && row.accountId === op.accountId);
    if (receipts.length > 1 || receipts.some(row => deepState(row) || row.requestFingerprint !== op.fingerprint)) return result(false, 'unknown', '所选原回执当前不可读、内容校验不一致或存在冲突，未确认成功，也未重放请求。', { operationId: op.id });
    const receipt = receipts[0];
    if (!receipt) { op.phase = 'unknown'; op.status = 'unknown'; op.message = '未取得可确认的原回执，仍为结果未知；不能据此判定请求未发生。'; return operationResult(op); }
    acknowledge(op, receipt);
    return operationResult(op);
  }
  D.kSync = function (id) { if (!D.kCloudEnsure()) return result(false, 'failed', '云操作记录暂不可读。'); const problem = operationProblem(text(id)); if (problem) return problem; const op = operationById(text(id)); return atomic(() => { process(op); return operationResult(op); }); };
  D.kQueryOperation = function (id) { if (!D.kCloudEnsure()) return result(false, 'failed', '云操作记录暂不可读。'); const problem = operationProblem(text(id)); if (problem) return problem; const op = operationById(text(id)); return atomic(() => query(op)); };
  D.kSyncAll = function () {
    if (!D.kCloudEnsure()) return result(false, 'failed', '云操作记录暂不可读。');
    const parent = storeState(['operations']); if (parent) return stateProblem(parent, '原操作集合不可读，没有把它显示为无待处理。');
    return atomic(() => {
      const rows = cloud().operations.filter(op => op.workspaceId === workspace() && pendingPhases.has(op.phase)).map(op => { const problem = operationProblem(op.id); if (problem) return { ...problem, operationId: op.id }; process(op); return operationResult(op); });
      const counts = Object.fromEntries([...new Set(rows.map(row => row.status))].map(status => [status, rows.filter(row => row.status === status).length]));
      return result(rows.every(row => row.ok), rows.some(row => row.status !== 'success') ? 'partial' : 'success', '已逐项核对演示云回执；每项成功、失败及待核对结果分别保留。', { rows, counts, total: rows.length });
    });
  };
  D.kCancelOperation = function (id) {
    if (!D.kCloudEnsure()) return result(false, 'failed', '云操作记录暂不可读。');
    const problem = operationProblem(text(id)); if (problem) return problem;
    const op = operationById(text(id)); if (!op) return result(false, 'missing', '原操作不存在。');
    if (['sent', 'unknown'].includes(op.phase)) return result(false, 'unknown', '请求已经发出或结果未知，请先核对原操作；不能删除意图来撤销云端事实。', { operationId: op.id });
    if (op.phase === 'success' || cloud().receipts.some(row => row.operationId === op.id)) return result(false, 'conflict', '原操作已有服务结果，若要停止提供请明确发起对应撤回。', { operationId: op.id });
    if (op.phase === 'cancelled') return operationResult(op);
    return atomic(() => { op.phase = 'cancelled'; op.status = 'cancelled'; op.message = '尚未发出的本地意图已取消，云端原有事实保持。'; op.cancelledAt = now(); appendEvent('intent-cancelled', { assetId: op.assetId, version: op.version, operationId: op.id }); return result(true, 'cancelled', op.message, { operationId: op.id, operation: copy(op) }); });
  };

  function safeOperation(op) {
    const state = D.kReadState?.(op.assetId);
    if (deepState(op) || state && state.status !== 'ready') return { id: op.id, kind: op.kind, assetId: op.assetId, version: op.version, workspaceId: op.workspaceId, phase: op.phase, status: op.phase, createdAt: null, actor: null, sequence: op.sequence, message: '原知识或操作当前不可读；操作身份保留，未展开名称、人员或正文。', payload: { assetId: op.assetId, version: op.version }, unavailable: true, simulated: true };
    return { ...copy(op), simulated: true };
  }
  D.kOperationList = assetId => { if (!D.kCloudEnsure()) return Object.assign([], { status: 'failed', reason: '云操作记录结构不可读。' }); const parent = storeState(['operations']); if (parent) return Object.assign([], { status: parent, reason: '云操作集合当前不可读，待处理数量未知。' }); return cloud().operations.filter(op => op.workspaceId === workspace() && (!assetId || op.assetId === assetId)).map(safeOperation); };
  D.kCloudStatus = function (assetId) {
    if (!D.kCloudEnsure()) return { status: 'failed', publications: [], activePublications: [], pending: [], grants: [], reason: '云端演示记录不可读。', simulated: true };
    const state = assetId && D.kReadState?.(assetId);
    if (state && state.status !== 'ready') return { status: state.status, publications: [], activePublications: [], pending: [], grants: [], activeCount: 0, pendingCount: 0, versions: [], currentVersion: null, indexStatus: 'none', reason: state.reason || '原知识暂不可读。', simulated: true };
    compatibilityProjection();
    const parent = storeState(['publications', 'grants', 'revocations', 'operations', 'receipts', 'acknowledgedReceipts', 'subjects']);
    if (parent) return { status: parent, publications: [], activePublications: [], pending: [], grants: [], activeCount: null, pendingCount: null, versions: [], currentVersion: null, indexStatus: 'unknown', reason: '原云端或操作集合当前不可读，数量与状态待核对。', simulated: true };
    const selected = cloud().publications.filter(pub => belongs(pub) && factVisible(pub, true) && (!assetId || pub.assetId === assetId));
    const rejected = selected.some(pub => publicationState(pub));
    const publications = selected.filter(pub => !publicationState(pub)).map(pub => publicationDTO(pub, true));
    const activePublications = publications.filter(pub => pub.active), pending = D.kOperationList(assetId).filter(op => pendingPhases.has(op.phase));
    const indexStatus = aggregateIndexStatus(activePublications.map(pub => pub.indexStatus));
    return { status: rejected ? 'partial' : 'ready', assetId: assetId || null, accountId: account(), publications, activePublications, pending, operations: D.kOperationList(assetId), grants: activePublications.flatMap(pub => pub.effectiveGrants), activeCount: activePublications.length, pendingCount: pending.length, versions: [...new Set(activePublications.map(pub => pub.version))], currentVersion: activePublications.at(-1)?.version || null, indexStatus, receipts: copy(cloud().receipts.filter(receipt => !deepState(receipt) && cloud().acknowledgedReceipts.includes(receipt.id) && (!assetId || cloud().operations.find(op => op.id === receipt.operationId)?.assetId === assetId))), reads: storeState(['reads']) ? [] : copy(cloud().reads.filter(row => !deepState(row) && (!assetId || row.assetId === assetId))), initialScopeNote: '仅品牌背景a02-v2有单独标记的v12合成初始授权；其他旧范围标签不推断主体授权。', reason: rejected ? '部分所选云端发布暂不可读，未展开其内容或冒充完整结果。' : null, simulated: true };
  };
  D.kTaskGrantRows = function (taskId, handoffId) {
    if (!D.kCloudEnsure()) return Object.assign([], { status: 'failed', reason: '云端演示记录不可读。' });
    const parent = storeState(['publications', 'grants', 'revocations', 'receipts', 'acknowledgedReceipts', 'subjects']);
    if (parent) return Object.assign([], { status: parent, reason: '原委托授权集合暂不可核对。' });
    if (handoffId && !delegation(taskId, handoffId)) return Object.assign([], { status: 'foreign', reason: '原准确委托当前不可读。' });
    const rows = [];
    for (const publication of cloud().publications.filter(pub => belongs(pub) && !deepState(pub) && factVisible(pub, true))) {
      const assetState = D.kReadState?.(publication.assetId); if (assetState && assetState.status !== 'ready') continue;
      for (const grant of effectiveGrants(publication, true)) if (grant.resourceScope === 'task' && grant.taskId === taskId && (!handoffId || grant.handoffId === handoffId)) rows.push({ id: grant.id, grantId: grant.id, assetId: publication.assetId, version: publication.version, publicationId: publication.id, title: publication.snapshot.title || null, subjectId: grant.subjectId, subjectName: validSubject(grant.subjectId)?.name || null, scope: publication.scope, taskId: grant.taskId, handoffId: grant.handoffId, delegationRef: copy(grant.delegationRef), expiresAt: grant.expiresAt, simulated: true });
    }
    rows.status = 'ready';
    rows.unknown = cloud().operations.some(op => op.kind === 'publish' && op.payload?.resourceScope === 'task' && op.payload.taskId === taskId && (!handoffId || op.payload.handoffId === handoffId) && ['sent', 'unknown'].includes(op.phase));
    return rows;
  };
  D.kWithdrawDelegation = function (input = {}) {
    if (!D.kCloudEnsure()) return result(false, 'failed', '云端演示记录不可读。');
    const taskId = text(input.taskId), handoffId = text(input.handoffId);
    if (!delegation(taskId, handoffId)) return result(false, 'foreign', '必须明确实际可读的准确委托，未借当前委托替代。');
    const parent = storeState(['publications', 'grants', 'revocations', 'operations']);
    if (parent) return stateProblem(parent, '原委托授权或操作来源当前不可读，未推定已撤回。');
    const assetIds = new Set();
    for (const pub of cloud().publications.filter(pub => belongs(pub) && !deepState(pub))) if (cloud().grants.some(grant => !deepState(grant) && grant.publicationId === pub.id && grant.resourceScope === 'task' && grant.taskId === taskId && grant.handoffId === handoffId)) assetIds.add(pub.assetId);
    for (const op of cloud().operations) if (!deepState(op) && op.workspaceId === workspace() && op.kind === 'publish' && op.payload.resourceScope === 'task' && op.payload.taskId === taskId && op.payload.handoffId === handoffId && op.phase !== 'cancelled') assetIds.add(op.assetId);
    const base = operationId(input.operationId), rows = [...assetIds].map(assetId => D.kWithdraw({ assetId, target: 'grant', taskId, handoffId, operationId: base + ':' + assetId, workspaceId: input.workspaceId || workspace(), reason: text(input.reason) || '明确撤回此准确委托的专属读取授权' }));
    const counts = Object.fromEntries([...new Set(rows.map(row => row.status))].map(status => [status, rows.filter(row => row.status === status).length]));
    return result(rows.every(row => row.ok), rows.every(row => row.status === 'success') ? 'success' : 'partial', rows.length ? '已逐项提交此准确委托的专属范围撤回；E停止/结束事实与云端回执分别记录。' : '没有发现此准确委托的专属授权或在途提供意图；通用授权未改变。', { rows, counts, total: rows.length, taskId, handoffId, operationId: base });
  };

  function permittedPublications(request) {
    if (storeState(['publications', 'grants', 'revocations', 'subjects']) || !readRealm(request) || !validSubject(request.subjectId)) return [];
    return cloud().publications.filter(pub => readRealm(request, pub) && subjectGrant(pub, request));
  }
  function selectedReadIssue(publications, request) {
    for (const pub of publications) {
      if (!readRealm(request, pub)) continue;
      const grants = cloud().grants.filter(grant => grant.publicationId === pub.id && grant.subjectId === request.subjectId && (!grant.expiresAt || Date.parse(grant.expiresAt) > Date.parse(now())) && (grant.resourceScope !== 'task' || grant.taskId === request.taskId && grant.handoffId === request.handoffId));
      if (!grants.length) continue;
      const publicationAccess = publicationState(pub); if (publicationAccess) return publicationAccess;
      if (!subjectGrant(pub, request)) {
        const badGrant = grants.map(deepState).find(Boolean); if (badGrant) return badGrant;
        const badRevocation = cloud().revocations.filter(row => row.assetId === pub.assetId).map(deepState).find(Boolean); if (badRevocation) return badRevocation;
      }
    }
    return null;
  }
  function deniedRead(status, reason) { return { status, body: null, metadata: {}, sourceRefs: [], hasMore: false, totalLength: 0, reason, simulated: true }; }
  function safeSources(publication, request) {
    const output = [];
    for (const ref of publication.snapshot.sourceRefs || []) {
      if (!ref || typeof ref !== 'object' || deepState(ref)) continue;
      const id = ref.assetId || ref.id, version = positive(ref.version);
      if (['asset', 'knowledge'].includes(ref.kind || 'asset') && id && version) {
        const candidate = permittedPublications(request).filter(pub => pub.assetId === id && pub.version === version).at(-1);
        if (candidate) output.push({ kind: 'asset', id, version, publicationId: candidate.id, title: candidate.snapshot.title || null, visibility: candidate.scope });
      } else if (ref.publicMetadataAllowed === true && typeof ref.title === 'string') output.push({ kind: 'provided-source-note', title: ref.title, locator: typeof ref.locator === 'string' ? ref.locator : null });
    }
    return output;
  }
  function safeSemantics(publication, request) {
    const semantics = publication.snapshot.semantics;
    if (!semantics || typeof semantics !== 'object' || Array.isArray(semantics)) return { note: typeof semantics === 'string' ? semantics : null, concepts: [], aliases: [], entities: [], mappings: [], relations: [], claims: [] };
    const permitted = permittedPublications(request), authorizedRef = ref => !ref || ['asset', 'knowledge'].includes(ref.kind || 'asset') && permitted.some(pub => pub.assetId === (ref.id || ref.assetId) && pub.version === positive(ref.version));
    const output = {}, allowedFields = ['name', 'definition', 'description', 'from', 'predicate', 'to', 'statement', 'text', 'conditions', 'type'];
    for (const key of ['concepts', 'aliases', 'entities', 'mappings', 'relations', 'claims']) output[key] = (Array.isArray(semantics[key]) ? semantics[key] : []).filter(item => item != null && !deepState(item) && (typeof item !== 'object' || authorizedRef(item.sourceRef) && authorizedRef(item.targetRef))).map(item => {
      if (typeof item === 'string') return item;
      const safe = Object.fromEntries(allowedFields.filter(field => typeof item[field] === 'string').map(field => [field, item[field]]));
      if (Array.isArray(item.aliases)) safe.aliases = item.aliases.filter(value => typeof value === 'string');
      for (const field of ['sourceRef', 'targetRef']) if (item[field]) safe[field] = { kind: item[field].kind || 'asset', id: item[field].assetId || item[field].id, version: positive(item[field].version) };
      return safe;
    });
    output.note = typeof semantics.note === 'string' ? semantics.note : null;
    return output;
  }
  function readPublication(publication, request) {
    const grant = subjectGrant(publication, request); if (!grant) return deniedRead('foreign', '此调用主体没有所选准确发布范围的当前读取授权。');
    const snapshot = publication.snapshot, content = typeof snapshot.content === 'string' ? snapshot.content : null;
    const offset = position(request.offset), limit = cap(request.limit, 1200, 12000), body = content === null ? null : content.slice(offset, offset + limit), hasMore = content !== null && offset + limit < content.length;
    const metadata = { ...suppliedMetadata(snapshot), at: publication.createdAt, visibility: publication.scope === 'metadata' ? 'metadata' : snapshot.visibility || publication.scope };
    const semantics = safeSemantics(publication, request), sourceRefs = safeSources(publication, request);
    return { status: publication.scope === 'metadata' ? 'metadata' : 'ready', assetId: publication.assetId, version: publication.version, publicationId: publication.id, scope: publication.scope, body, metadata, record: { ...copy(metadata), version: publication.version, content: body, sourceRefs, semantics }, title: metadata.title || '该发布版名称未记录', sourceRefs, semantics, conditions: snapshot.conditions || null, contentHash: publication.contentHash, publicationAt: publication.createdAt, grantId: grant.id, resourceScope: grant.resourceScope, taskId: grant.taskId, handoffId: grant.handoffId || null, delegationRef: copy(grant.delegationRef || null), offset, limit, totalLength: content?.length || 0, hasMore, nextOffset: hasMore ? offset + limit : null, returnedRange: content === null ? 'metadata' : offset || hasMore ? 'excerpt' : publication.scope, completePublishedRange: !offset && !hasMore, ...indexInfo(publication), reason: '本地模拟云端按当前主体授权返回；服务供给不代表对方已阅读或采用。', simulated: true };
  }
  function accessLog(kind, request, output) {
    if (storeState(['reads'])) { output.accessLogStatus = 'failed'; return; }
    const identifiers = output.status === 'ready' || output.status === 'metadata' ? { assetId: output.assetId, version: output.version, publicationId: output.publicationId, scope: output.scope } : {};
    cloud().reads.push({ id: uid('knowledge-access'), at: now(), subjectId: validSubject(request.subjectId)?.id || null, operation: kind, status: output.status, ...identifiers, returnedCount: output.rows?.length ?? (['ready', 'metadata'].includes(output.status) ? 1 : 0), workspaceId: workspace(), simulated: true });
    if (D.save?.() === false) output.accessLogStatus = 'not-persisted';
  }
  function serviceProblem() {
    if (sim().cloudCancelled) return deniedRead('cancelled', '本地模拟查询已取消，没有返回正文或成功结果；不表示真实在途请求已被取消。');
    if (sim().cloudTimeout) return deniedRead('timeout', '模拟云端读取超时，没有将其当作无知识或成功返回。');
    if (sim().cloudReadFailure) return deniedRead('failed', '模拟云端读取失败，可稍后重试。');
    return null;
  }
  D.kResolveCurrent = function (request = {}) {
    if (!D.kCloudEnsure()) return deniedRead('failed', '云端演示记录不可读。');
    const parent = storeState(['publications', 'grants', 'revocations', 'subjects']); if (parent) return deniedRead(parent, '云端当前提供或授权来源不可读，没有把它当作无知识。');
    if (!validSubject(request.subjectId)) return deniedRead('foreign', '调用主体未获准或已失效。');
    if (!readRealm(request)) return deniedRead('foreign', '当前调用账号或空间与请求范围不一致，未使用旧账号或其他空间的提供记录。');
    const candidates = cloud().publications.filter(pub => readRealm(request, pub) && pub.assetId === request.assetId).sort((a, b) => b.sequence - a.sequence);
    const issue = selectedReadIssue(candidates.slice(0, 1), request); if (issue) return deniedRead(issue, '所选当前发布或授权来源暂不可读，未换用旧默认版。');
    const rows = permittedPublications(request).filter(pub => pub.assetId === request.assetId).sort((a, b) => b.sequence - a.sequence);
    const publication = rows[0];
    return publication ? { status: 'ready', assetId: publication.assetId, version: publication.version, publicationId: publication.id, scope: publication.scope, resolvedAt: now(), defaultForSubject: request.subjectId, ...indexInfo(publication), simulated: true } : deniedRead('missing', '此调用主体当前没有可用默认发布版；没有改用本地或未授权版本。');
  };
  D.kCloudRead = function (request = {}) {
    if (!D.kCloudEnsure()) return deniedRead('failed', '云端演示记录不可读。');
    const parent = storeState(['publications', 'grants', 'revocations', 'subjects']);
    let output = parent ? deniedRead(parent, '云端当前提供或授权集合不可读，没有返回缓存或本地正文。') : serviceProblem();
    if (!output && !validSubject(request.subjectId)) output = deniedRead('foreign', '调用主体未获准或已失效。');
    if (!output && !readRealm(request)) output = deniedRead('foreign', '当前调用账号或空间与请求范围不一致，未返回其他账号或空间的知识。');
    let publication;
    if (!output) {
      if (request.current) {
        const current = D.kResolveCurrent(request);
        if (current.status !== 'ready') output = current;
        else { publication = cloud().publications.find(pub => pub.id === current.publicationId); request = { ...request, version: current.version, publicationId: current.publicationId, resolvedAt: current.resolvedAt }; }
      } else if (request.publicationId) publication = cloud().publications.find(pub => pub.id === request.publicationId && (!request.assetId || pub.assetId === request.assetId) && (!request.version || pub.version === positive(request.version)) && belongs(pub));
      else if (!positive(request.version)) output = deniedRead('missing', '准确读取必须指定发布身份或知识准确版；请求当前版请显式选择当前解析。');
      else publication = permittedPublications(request).filter(pub => pub.assetId === request.assetId && pub.version === Number(request.version)).sort((a, b) => b.sequence - a.sequence)[0];
      if (!output && publication && !readRealm(request, publication)) output = deniedRead('foreign', '此准确发布不在当前调用账号和空间的获准范围内，未返回其名称、正文或其他版本。');
      if (!output && !publication) {
        const issue = selectedReadIssue(cloud().publications.filter(pub => belongs(pub) && pub.assetId === request.assetId && pub.version === positive(request.version)), request);
        output = deniedRead(issue || 'missing', issue ? '所选准确云版本的提供/授权记录暂不可读，未当作无内容或换其他版本。' : '所选准确云版本未提供或当前无授权，未换其他版本。');
      }
      if (!output && publicationState(publication)) output = deniedRead(publicationState(publication), '所选准确云端发布或快照当前不可读或内容校验失败，没有换用其他发布。');
      if (!output) { const issue = selectedReadIssue([publication], request); if (issue) output = deniedRead(issue, '所选准确发布的授权结果当前不可读，未借缓存返回正文。'); }
      if (!output && publicationWithdrawn(publication)) output = deniedRead('withdrawn', '所选准确发布范围已撤回，后续访问停止；既有本地引用仍保留。');
      if (!output) output = readPublication(publication, request);
    }
    accessLog('read', request, output); return output;
  };
  function haystack(publication, request, semantic) {
    const snapshot = publication.snapshot, data = [snapshot.title, snapshot.summary, snapshot.category, ...(snapshot.tags || []), snapshot.content, snapshot.conditions, snapshot.scope];
    if (semantic) data.push(JSON.stringify(safeSemantics(publication, request)));
    return data.filter(value => typeof value === 'string').join('\n').toLocaleLowerCase();
  }
  function queryTokens(query) {
    const clean = text(query).toLocaleLowerCase().replace(/[？?，,。.!！:：;；]/g, ' ');
    const tokens = clean.split(/\s+/).filter(Boolean);
    // This deliberately small local matching demo is labelled semantic simulation.
    // It does not claim to run an embedding model or professional reasoning.
    const add = clean.match(/复购|新客|会员|权益|门店|规则|指标|口径|客户|品牌|战略|方法|数据|定义|背景/g) || [];
    return [...new Set([...tokens, ...add])];
  }
  D.kCloudSearch = function (request = {}) {
    if (!D.kCloudEnsure()) return { ...deniedRead('failed', '云端演示记录不可读。'), rows: [], total: 0 };
    const mode = request.mode === 'semantic' ? 'semantic' : 'keyword', offset = position(request.offset), limit = cap(request.limit, 20, 100);
    const parent = storeState(['publications', 'grants', 'revocations', 'subjects']);
    let problem = parent ? deniedRead(parent, '云端当前提供或授权集合不可读，没有把失败当作零结果。') : serviceProblem();
    if (!problem && !validSubject(request.subjectId)) problem = deniedRead('foreign', '调用主体未获准或已失效。');
    if (problem) { const out = { ...problem, rows: [], total: 0, offset, hasMore: false, mode }; accessLog('search', request, out); return out; }
    const authorized = permittedPublications(request), tokens = queryTokens(request.query), query = text(request.query).toLocaleLowerCase();
    const eligible = authorized.filter(pub => mode !== 'semantic' || indexState(pub) === 'ready');
    const matches = eligible.filter(pub => !query || (mode === 'semantic' ? tokens.some(token => haystack(pub, request, true).includes(token)) : haystack(pub, request, false).includes(query)));
    const hiddenIndex = mode === 'semantic' && authorized.some(pub => indexState(pub) !== 'ready'), indexStatus = aggregateIndexStatus(authorized.map(indexState));
    const qualificationIssue = selectedReadIssue(cloud().publications.filter(pub => belongs(pub)), request);
    const rows = matches.slice(offset, offset + limit).map(pub => { const out = readPublication(pub, { ...request, offset: 0, limit: 500 }); return { ...out, snippet: out.body?.slice(0, 200) || out.metadata.summary || '', matchKind: mode === 'semantic' ? 'semantic-simulation' : 'keyword', evidence: { publicationId: pub.id, version: pub.version, visibility: out.metadata.visibility, locator: null }, derivedCandidate: mode === 'semantic' }; });
    const out = { status: hiddenIndex ? rows.length ? 'partial' : indexStatus : 'ready', rows, results: rows, total: matches.length, offset, limit, hasMore: offset + limit < matches.length, nextOffset: offset + limit < matches.length ? offset + limit : null, indexStatus, indexWatermarks: indexWatermarks(authorized), mode, simulated: true, reason: mode === 'semantic' ? '语义查找为本地合成索引匹配演示；命中不代表业务结论或正式知识修订。' : '关键词查找直接使用此调用主体当前获准的发布快照，不冒充语义索引结果。' };
    if (qualificationIssue) { out.status = rows.length ? 'partial' : qualificationIssue; out.reason += ' 部分原提供/授权记录当前不可读，未将其当作不存在。'; }
    if (hiddenIndex) out.reason += indexStatus === 'stale' ? ' 部分获准发布的派生索引已过期；准确正文仍可读，也可明确改用关键词查找或重建索引。' : indexStatus === 'failed' ? ' 部分获准发布的派生索引失败；准确正文仍可单独读取。' : ' 部分获准发布的派生索引尚未就绪；准确正文可单独读取。';
    accessLog('search', request, out); return out;
  };
  D.kPublishedSearchRows = function (request = {}) {
    if (!D.kCloudEnsure()) return Object.assign([], { status: 'failed', reason: '云端演示记录不可读。' });
    const parent = storeState(['publications', 'grants', 'revocations', 'subjects']);
    if (parent) return Object.assign([], { status: parent, reason: '当前提供/授权来源不可读，结果范围未知。' });
    if (!validSubject(request.subjectId)) return Object.assign([], { status: 'foreign', reason: '当前主体无有效读取资格。' });
    return permittedPublications(request).filter(pub => !deepState(pub)).map(pub => {
      const dto = readPublication(pub, { ...request, offset: 0, limit: 12000 });
      const body = typeof pub.snapshot.content === 'string' ? pub.snapshot.content : null;
      return { ...dto, body, record: { ...dto.record, content: body }, offset: 0, totalLength: body?.length || 0, hasMore: false, nextOffset: null, completePublishedRange: true, returnedRange: pub.scope, projectionOnly: true };
    });
  };
  D.kCloudRelations = function (request = {}) {
    if (!D.kCloudEnsure()) return { status: 'failed', nodes: [], relations: [], reason: '云端演示记录不可读。', simulated: true };
    const parent = storeState(['publications', 'grants', 'revocations', 'subjects']);
    const service = parent ? deniedRead(parent, '云端当前提供或授权集合不可读。') : serviceProblem();
    if (service) return { ...service, nodes: [], relations: [] };
    const exact = request.publicationId || request.assetId && (request.version || request.current) ? D.kCloudRead(request) : null;
    if (exact && !['ready', 'metadata'].includes(exact.status)) return { ...exact, nodes: [], relations: [] };
    if (!validSubject(request.subjectId)) return { ...deniedRead('foreign', '调用主体未获准或已失效。'), nodes: [], relations: [] };
    const sourcePubs = permittedPublications(request).filter(pub => !exact || pub.id === exact.publicationId), nodes = [], relations = [];
    for (const pub of sourcePubs) {
      const semantics = safeSemantics(pub, request);
      nodes.push({ id: pub.id, assetId: pub.assetId, version: pub.version, publicationId: pub.id, title: pub.snapshot.title || '该发布版名称未记录', type: 'knowledge', scope: pub.scope });
      for (const concept of semantics.concepts || []) nodes.push({ id: pub.id + ':concept:' + nodes.length, title: typeof concept === 'string' ? concept : concept.name || '概念', definition: typeof concept === 'object' ? concept.definition || null : null, publicationId: pub.id, version: pub.version, type: 'concept' });
      for (const relation of semantics.relations || []) {
        if (typeof relation !== 'object') { relations.push({ from: pub.id, predicate: '关系说明', to: String(relation), publicationId: pub.id, version: pub.version, derivedCandidate: true }); continue; }
        const target = relation.targetRef && permittedPublications(request).filter(other => other.assetId === (relation.targetRef.assetId || relation.targetRef.id) && other.version === positive(relation.targetRef.version)).at(-1);
        if (relation.targetRef && !target) continue;
        relations.push({ from: relation.from || pub.id, predicate: relation.predicate || '相关', to: target ? target.id : relation.to || '', targetPublicationId: target?.id || null, publicationId: pub.id, version: pub.version, sourceRef: relation.sourceRef ? safeSources({ snapshot: { sourceRefs: [relation.sourceRef] } }, request)[0] || null : null, derivedCandidate: true });
        if (target && !nodes.some(node => node.id === target.id)) nodes.push({ id: target.id, publicationId: target.id, assetId: target.assetId, version: target.version, title: target.snapshot.title || '该发布版名称未记录', type: 'knowledge', scope: target.scope });
      }
    }
    return { status: 'ready', nodes, relations, simulated: true, reason: '仅返回当前获准知识及其关系依据；关系不是专业判断或额外访问授权。' };
  };
  D.kSimulateIndexStale = function (enabled = true) {
    if (!D.kCloudEnsure()) return result(false, 'failed', '派生索引演示记录不可读，未改变正式内容或权限。');
    const parent = storeState(['publications', 'grants', 'revocations', 'indexEntries']);
    if (parent || topState(cloud().indexStaleSimulation)) return stateProblem(parent || 'failed', '本次模拟索引来源不可核对，未用全局开关伪造索引状态。');
    const previousFlag = D.state.knowledgeSimulation.indexStale;
    const out = atomic(() => {
      const previous = cloud().indexStaleSimulation;
      if (enabled && previous?.enabled) {
        D.state.knowledgeSimulation.indexStale = true;
        return result(true, 'unchanged', '本次索引过期模拟已应用；已按范围重建的条目不会因重复应用勾选再次过期。', { count: 0, simulationId: previous.id });
      }
      let count = 0, skipped = 0;
      if (enabled) {
        const id = uid('knowledge-stale-simulation');
        const publications = cloud().publications.filter(pub => readRealm({}, pub) && !publicationState(pub) && !publicationWithdrawn(pub) && effectiveGrants(pub).length);
        for (const publication of publications) {
          const entry = cloud().indexEntries.filter(row => row.publicationId === publication.id).at(-1);
          if (!entry || deepState(entry)) { skipped += 1; continue; }
          if (entry.status === 'stale') continue;
          entry.simulatedStale = { owner: 'k-simulation-ui', id, previousStatus: entry.status, markedAt: now() };
          entry.status = 'stale'; count += 1;
        }
        cloud().indexStaleSimulation = { id, enabled: true, appliedAt: now() };
        D.state.knowledgeSimulation.indexStale = true;
        return result(true, count ? 'stale' : 'unchanged', count ? '已将本次可核的派生条目标为模拟过期；水位和原索引时间保留。按范围重建只恢复实际重建的条目。' : '当前条目原已过期或没有可核的现有索引，未制造新的过期条目。', { count, skipped, simulationId: id });
      }
      for (const entry of cloud().indexEntries) {
        const marker = entry?.simulatedStale;
        if (marker?.owner !== 'k-simulation-ui') continue;
        if (deepState(entry)) { skipped += 1; continue; }
        if (entry.status === 'stale') entry.status = marker.previousStatus;
        delete entry.simulatedStale; count += 1;
      }
      cloud().indexStaleSimulation = { ...(previous || {}), enabled: false, cancelledAt: now() };
      D.state.knowledgeSimulation.indexStale = false;
      return result(true, skipped ? 'partial' : 'ready', '仅还原本次模拟标记；原来真实过期或实际重建后的条目不被改写。真实过期仍需明确重建。', { count, skipped, simulationId: previous?.id || null });
    });
    if (!out.ok) D.state.knowledgeSimulation.indexStale = previousFlag;
    return out;
  };
  D.kRebuildIndex = function (input = {}) {
    if (!D.kCloudEnsure()) return result(false, 'failed', '云端演示记录不可读。');
    const parent = storeState(['publications', 'grants', 'revocations', 'indexEntries']); if (parent) return stateProblem(parent, '原发布或索引来源不可读，没有当作无内容重建。');
    if (D.state.profile?.readOnly || sim().publishDenied) return result(false, 'foreign', '当前没有索引维护资格。');
    return atomic(() => {
      const selected = cloud().publications.filter(pub => belongs(pub) && pub.accountId === account() && (!input.assetId || pub.assetId === input.assetId) && (!input.publicationId || pub.id === input.publicationId) && !publicationWithdrawn(pub) && effectiveGrants(pub).length);
      for (const pub of selected) cloud().indexEntries.push({ publicationId: pub.id, status: sim().indexFailure ? 'failed' : sim().indexBuilding ? 'building' : 'ready', indexedAt: sim().indexFailure || sim().indexBuilding ? null : now(), watermark: cloud().sequence, contentHash: pub.contentHash, derived: true });
      return result(true, sim().indexFailure ? 'failed' : sim().indexBuilding ? 'building' : 'ready', '已按当前有效提供范围重建本地模拟派生索引；正式知识、权限和旧引用未改变。', { count: selected.length });
    });
  };
})(window.Demo);
