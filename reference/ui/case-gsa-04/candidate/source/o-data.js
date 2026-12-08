(function (D) {
  'use strict';
  const FORMAT = 'optracall-local-demo-backup', SCHEMA = 1, VERSION = 13, MAX_BYTES = 12 * 1024 * 1024;
  const copy = value => value == null ? value : structuredClone(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const now = () => new Date().toISOString();
  const workspaceId = () => D.state.workspace?.id;
  const domains = ['cases', 'projects', 'tasks', 'strategies', 'goals', 'assets'];
  const localKeys = new Set(['schemaVersion', 'workspace', ...domains, 'activities', 'homeActivities', 'personal', 'assistance', 'cOperations', 'pCreateOperations', 'lastBusinessAt', 'nextCaseNumber', 'nextProjectNumber']);
  const accessKeys = ['readDenied', 'accessDenied', 'permissionDenied', 'readable', 'readError', 'readFailed', 'blocked'];
  const configDraft = /(?:setting-model|setting-collaboration|workspace-cloud|workspace-save|theme-preference|o-(?:model|cloud|collaboration|test|restore|reset))/;
  const previews = new Map();
  const result = (ok, status, message, extra = {}) => ({ ok, status, message, mock: true, simulated: true, ...extra });
  const jsonValue = value => JSON.parse(JSON.stringify(value, (_key, item) => { if (typeof item === 'number' && !Number.isFinite(item)) throw Error('当前资料含不能完整备份的数值。'); return item; }));
  const stable = value => Array.isArray(value) ? value.map(stable) : object(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
  const hash = value => D.eHash(JSON.stringify(stable(value)));
  const denied = value => value && (value.readDenied || value.accessDenied || value.permissionDenied || value.readable === false || value.readError || value.readFailed);
  function ensureCurrentCloud() {
    if (D.kCloudEnsure?.() === false) throw Error('当前云端演示事实不可核对，原记录保留。');
    if (!object(D.state.knowledgeCloud)) throw Error('当前云端演示事实缺失，不能把备份历史用作当前权限。');
    return D.state.knowledgeCloud;
  }
  function cleanDrafts(personal) {
    if (object(personal?.drafts)) personal.drafts = Object.fromEntries(Object.entries(personal.drafts).filter(([key]) => !configDraft.test(key)));
    if (personal) delete personal.oSettingsDrafts;
    return personal;
  }
  function localSnapshot(forBackup = false) {
    if (forBackup && domains.some(key => denied(D.state[key]))) throw Error('部分业务集合当前不可读，不能生成完整备份。');
    const value = {};
    for (const key of localKeys) if (own(D.state, key)) value[key] = copy(D.state[key]);
    value.personal = cleanDrafts(value.personal || {});
    if (object(value.assistance)) delete value.assistance.simulation;
    return jsonValue(value);
  }
  function assertSafeTree(value, path = '$', depth = 0, budget = { nodes: 0 }) {
    if (depth > 80 || ++budget.nodes > 250000) throw Error('备份结构超出此离线演示可检查范围。');
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
    if (typeof value === 'number') { if (!Number.isFinite(value)) throw Error('备份包含无效数值。'); return; }
    if (!value || typeof value !== 'object') throw Error('备份包含不能保存的内容。');
    for (const key of Object.keys(value)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) throw Error('备份含不受支持的对象结构。');
      if (/^(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|authorization|credential(?:Ref|Reference|Preset|s)?)$/i.test(key)) throw Error('业务备份不得包含凭据字段。');
      assertSafeTree(value[key], path + '.' + key, depth + 1, budget);
    }
  }
  function snapshotFingerprint() {
    const state = localSnapshot();
    if (state.personal) delete state.personal.navigation;
    if (state.assistance) for (const session of state.assistance.sessions || []) { delete session.scrollTop; delete session.followLatest; }
    return hash(state);
  }
  function inspectOriginals(local) {
    const seen = new Set(), missing = new Set(); let byteLength = 0;
    function walk(value, path) {
      if (!value || typeof value !== 'object') return;
      if (value.stored === false && (own(value, 'bytesBase64') || value.sha256)) throw Error('未保全的原件不能带字节或SHA-256保全回执。');
      if (own(value, 'bytesBase64') || own(value, 'dataBase64')) {
        const encoded = own(value, 'bytesBase64') ? value.bytesBase64 : value.dataBase64;
        if (typeof encoded !== 'string' || encoded.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw Error('原件的字节编码不完整，未恢复。');
        let bytes; try { bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0)); } catch (_) { throw Error('原件字节不能解码，未恢复。'); }
        if (!Number.isSafeInteger(value.byteLength) || value.byteLength !== bytes.length || own(value, 'size') && value.size !== bytes.length) throw Error('原件实际长度与记录不一致，未恢复。');
        const expected = value.sha256 || value.checksum;
        if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/i.test(expected) || D.eHashBytes(bytes) !== expected.toLowerCase()) throw Error('原件SHA-256核对失败，未恢复。');
        if (bytes.length > 200 * 1024) throw Error('单份原件超出此浏览器演示200KB边界。');
        if (typeof value.text === 'string') { try { if (new TextDecoder('utf-8', { fatal: true }).decode(bytes) !== value.text) throw Error(); } catch (_) { throw Error('原件可读文本与实际字节不一致。'); } }
        const id = String(value.id || path) + '|' + expected;
        if (!seen.has(id)) { seen.add(id); byteLength += bytes.length; }
      } else if (value.kind === 'text' && typeof value.content === 'string' && value.checksum) {
        const bytes = new TextEncoder().encode(value.content);
        if (value.byteLength !== bytes.length || D.eHashBytes(bytes) !== value.checksum) throw Error('已保存成果正文的长度或摘要不一致。');
        const id = String(value.id || path) + '|' + value.checksum;
        if (!seen.has(id)) { seen.add(id); byteLength += bytes.length; }
      } else if (value.stored === true) throw Error('声称已保全的原件缺少实际字节，不能恢复为已保存原件。');
      else if (value.kind === 'file' && !own(value, 'dataBase64')) missing.add(String(value.id || path));
      for (const [key, child] of Object.entries(value)) if (!['bytesBase64', 'dataBase64'].includes(key)) walk(child, path + '.' + key);
    }
    walk(local, 'local');
    return { originals: seen.size, originalBytes: byteLength, missingOriginals: missing.size };
  }
  function inspectLocal(local, expectedWorkspace) {
    if (!object(local) || local.schemaVersion !== 1 || !object(local.workspace) || local.workspace.id !== expectedWorkspace) throw Error('备份不是当前本地空间的受支持v13业务快照。');
    if (Object.keys(local).some(key => !localKeys.has(key))) throw Error('备份业务根含不受支持的字段。');
    const maps = {}, warnings = [];
    for (const key of domains) {
      if (!Array.isArray(local[key])) throw Error('备份缺少必要业务集合：' + key + '。');
      if (denied(local[key])) throw Error('部分业务集合当前不可读，不能生成完整备份。');
      const ids = new Set();
      for (const row of local[key]) {
        if (!object(row) || typeof row.id !== 'string' || !row.id || ids.has(row.id)) throw Error('业务对象身份缺失或重复，未擅自合并。');
        if (row.workspaceId && row.workspaceId !== expectedWorkspace || denied(row)) throw Error('备份含当前不可读或其他空间的业务对象。');
        ids.add(row.id);
      }
      maps[key] = new Map(local[key].map(row => [row.id, row]));
    }
    const knownReference = value => value !== null && value !== undefined && value !== '';
    const requireReference = (value, map, label) => {
      if (typeof value !== 'string' || !value.trim() || !map.has(value)) throw Error(label + ' 的明确归属引用不存在或格式无效，未恢复、换绑或自动创建对象。');
    };
    for (const project of local.projects) {
      if (knownReference(project.caseId)) requireReference(project.caseId, maps.cases, '项目 ' + project.id + ' 的Case');
      else warnings.push('项目 ' + project.id + ' 的原Case未记录，保持未知，不补当前归属。');
    }
    for (const task of local.tasks) {
      if (knownReference(task.caseId)) requireReference(task.caseId, maps.cases, '任务 ' + task.id + ' 的主Case');
      else warnings.push('任务 ' + task.id + ' 的原主Case未记录，保持未知，不会自动建Case或换绑。');
      if (knownReference(task.projectId)) {
        requireReference(task.projectId, maps.projects, '任务 ' + task.id + ' 的项目');
        const project = maps.projects.get(task.projectId);
        if (knownReference(project.caseId) && knownReference(task.caseId) && project.caseId !== task.caseId) throw Error('任务 ' + task.id + ' 与所选项目的明确Case归属不一致，未恢复或自动搬移。');
        if (!knownReference(project.caseId) || !knownReference(task.caseId)) warnings.push('任务 ' + task.id + ' 的项目/Case一致性仍未知，未由其他对象补齐。');
      }
    }
    warnings.push('历史可选目标、知识和版本来源保留原身份；缺项不自动补齐，当前可读资格仍由原业务阅读器核对。');
    for (const asset of local.assets) if (Array.isArray(asset.revisions)) {
      const versions = new Set();
      for (const row of asset.revisions) { if (!Number.isSafeInteger(row.version) || row.version < 1 || versions.has(row.version)) throw Error('知识确认版本缺失或重复，未恢复替代版本。'); versions.add(row.version); }
    }
    if (local.assistance && (!object(local.assistance) || !Array.isArray(local.assistance.sessions))) throw Error('助手历史结构不受支持，未自造新的会话库。');
    if (!object(local.personal)) throw Error('个人业务记录结构不完整，未恢复。');
    if (own(local.personal, 'oSettingsDrafts')) throw Error('环境配置草稿不属于业务备份，未从备份导入旧配置。');
    const sessionIds = new Set();
    for (const session of local.assistance?.sessions || []) {
      if (!session.id || sessionIds.has(session.id) || session.workspaceId !== expectedWorkspace || !Array.isArray(session.messages) || !Array.isArray(session.runs)) throw Error('助手会话身份、空间或历史结构不一致。');
      sessionIds.add(session.id);
    }
    const originals = inspectOriginals(local);
    if (originals.missingOriginals) warnings.push(originals.missingOriginals + '份原件只有材料记录，备份不宣称含其字节。');
    return { warnings, ...originals };
  }
  function counts(local, cloudHistory) {
    const value = Object.fromEntries(domains.map(key => [key, Array.isArray(local[key]) ? local[key].length : null]));
    value.versions = (local.assets || []).reduce((total, row) => total + (Array.isArray(row.revisions) ? row.revisions.length : 0), 0);
    value.sessions = local.assistance?.sessions?.length || 0;
    value.drafts = Object.keys(local.personal?.drafts || {}).length + Object.keys(local.personal?.knowledgeDrafts || {}).length + (local.assistance?.sessions || []).filter(row => row.draft).length;
    value.operations = cloudHistory?.operations?.length || 0;
    try { value.originals = inspectOriginals(local).originals; } catch (_) { value.originals = null; }
    return jsonValue(value);
  }
  function cloudHistorySnapshot(cloud) {
    const value = copy(cloud);
    for (const key of ['indexEntries', 'reads']) delete value[key];
    return value;
  }
  function makeSummary(local, history, inspection, createdAt) {
    return { workspace: copy(local.workspace), createdAt, sourceVersion: 'v13', counts: { ...counts(local, history), originals: inspection.originals }, originalBytes: inspection.originalBytes, missingOriginals: inspection.missingOriginals,
      coverage: ['本地业务与准确版本/关系', '实际保全的原件字节及其SHA-256', '个人业务状态、未提交稿和当前捕获输入', '浏览器内A会话/输入/候选/来源结构', '云操作与回执历史（不作为当前权限）'],
      omissions: ['模型、云和渠道配置及凭据/凭据引用', '设备外观偏好', '生产SQLite/文件库及Pi原生会话文件', '尚未保全的原件、未下载链接及当前远端授权证明'], warnings: [...inspection.warnings, '完整性摘要只核对文件内容，不认证外部来源或远端当前状态。'], historicalCloud: true, mock: true };
  }
  function externalFacts(task) {
    if (!task) return null;
    const e = task.e;
    const meaningful = e && ((e.intents || []).length || Object.keys(e.operations || {}).length || Object.keys(e.receipts || {}).length || Object.values(e.handoffs || {}).some(row => !row.legacy));
    const values = { dispatches: task.dispatches || [], deliveries: task.deliveries || [], reviews: task.reviews || [], cloudEvents: task.cloudEvents || [], ...(meaningful ? { e } : {}) };
    return Object.values(values).some(value => Array.isArray(value) ? value.length : Object.keys(value).length) ? values : null;
  }
  function externalConflict(local) {
    const incoming = new Map(local.tasks.map(row => [row.id, row]));
    for (const current of D.state.tasks || []) {
      const facts = externalFacts(current);
      if (facts && (!incoming.has(current.id) || hash(facts) !== hash(externalFacts(incoming.get(current.id))))) return '备份早于当前或包含不同的外部协作事实；此Demo不合并交接/接收/停止历史，请保留当前数据并使用新备份。';
    }
    return null;
  }
  D.oCreateBackup = () => {
    try {
      D.aCaptureComposer?.(); D.captureDrafts?.();
      const cloud = ensureCurrentCloud(), local = localSnapshot(true); assertSafeTree(local);
      const inspection = inspectLocal(local, workspaceId()), history = cloudHistorySnapshot(cloud); assertSafeTree(history);
      const createdAt = now(), payload = { local, cloudHistory: history };
      const summary = makeSummary(local, history, inspection, createdAt);
      const envelope = { format: FORMAT, schemaVersion: SCHEMA, demoVersion: VERSION, workspaceId: workspaceId(), createdAt, summary, payload, integrity: { algorithm: 'SHA-256', payloadHash: hash(payload), statement: 'Local content integrity only; not a signature or remote authority.' } };
      const text = JSON.stringify(envelope, null, 2) + '\n';
      if (new TextEncoder().encode(text).length > MAX_BYTES) return result(false, 'too-large', '此离线演示的备份文件上限12MB，未截断或生成不完整文件。');
      D.state.oData ??= { version: VERSION }; D.state.oData.lastBackupPreparedAt = createdAt;
      return result(true, 'prepared', '备份文件已生成，包含当前捕获草稿；实际下载由浏览器完成，请核对下载目录。', { filename: 'optracall-v13-' + createdAt.slice(0, 10) + '.json', text, summary });
    } catch (error) { return result(false, 'failed', error.message || '备份生成失败，当前资料保留。'); }
  };
  D.oValidateBackup = text => {
    try {
      if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTES) return result(false, 'too-large', '请选择不超过12MB的本原型JSON备份。');
      let envelope; try { envelope = JSON.parse(text); } catch (_) { return result(false, 'invalid', '文件不是可读取的JSON备份；现有数据未变。'); }
      if (!object(envelope) || envelope.format !== FORMAT || envelope.schemaVersion !== SCHEMA || envelope.demoVersion !== VERSION) return result(false, 'unsupported', '备份格式或版本不受支持；没有尝试猜测迁移。');
      assertSafeTree(envelope);
      if (typeof envelope.createdAt !== 'string' || !Number.isFinite(Date.parse(envelope.createdAt))) return result(false, 'invalid', '备份生成时间未记录或格式无效，未伪造当前时间。');
      if (envelope.workspaceId !== workspaceId()) return result(false, 'foreign', '备份属于另一个本地空间，不能覆盖当前空间。');
      if (!object(envelope.payload) || Object.keys(envelope.payload).some(key => !['local', 'cloudHistory'].includes(key))) throw Error('备份封套内容不完整或含未知根字段。');
      assertSafeTree(envelope.payload);
      if (envelope.integrity?.algorithm !== 'SHA-256' || envelope.integrity.payloadHash !== hash(envelope.payload)) return result(false, 'tampered', '备份内容摘要不一致；现有数据未变。');
      const inspection = inspectLocal(envelope.payload.local, workspaceId());
      const externalProblem = externalConflict(envelope.payload.local); if (externalProblem) return result(false, 'external-conflict', externalProblem);
      if (!object(envelope.payload.cloudHistory) || !Array.isArray(envelope.payload.cloudHistory.operations)) throw Error('云历史记录格式不完整，不将其作为当前权限。');
      const operations = new Set();
      for (const operation of envelope.payload.cloudHistory.operations) {
        if (!operation?.id || typeof operation.id !== 'string' || operations.has(operation.id) || !['publish', 'withdraw'].includes(operation.kind) || !Number.isSafeInteger(operation.sequence) || operation.sequence < 1 || operation.workspaceId !== workspaceId() || typeof operation.accountId !== 'string' || !object(operation.payload) || operation.payload.workspaceId !== operation.workspaceId || operation.payload.accountId !== operation.accountId || operation.payload.assetId !== operation.assetId) throw Error('备份中的原云操作身份或范围不一致。');
        operations.add(operation.id);
        if (operation.fingerprint !== D.eHash(JSON.stringify(operation.payload))) throw Error('备份中的原云操作冻结内容校验失败。');
      }
      D.aCaptureComposer?.(); D.captureDrafts?.();
      const summary = makeSummary(envelope.payload.local, envelope.payload.cloudHistory, inspection, envelope.createdAt || null);
      const token = D.oUid?.('restore-preview') || 'restore-preview-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
      const currentCounts = counts(localSnapshot(), D.state.knowledgeCloud);
      const preview = { ...summary, token, currentCounts, incomingCounts: summary.counts, replacementSummary: '明确恢复将替换当前本地业务/个人业务状态与浏览器助手历史；环境配置和当前云端事实保留。', warnings: [...summary.warnings, '来自备份的远端历史不代表当前服务状态；未明意图仅按原身份待核，不自动发送。'] };
      if (previews.size >= 3) previews.delete(previews.keys().next().value);
      previews.set(token, { envelope: copy(envelope), fingerprint: snapshotFingerprint(), workspaceId: workspaceId(), preview: copy(preview) });
      return result(true, 'validated', '格式、空间、必要归属引用与实际字节已核对；请先查看替换范围再明确恢复。', { token, preview });
    } catch (error) { return result(false, 'invalid', error.message || '备份校验失败，现有数据未变。'); }
  };
  D.oInspectBackup = D.oValidateBackup;
  function canReplace() {
    if (domains.some(key => denied(D.state[key]))) return '当前业务集合不可读，不能用整空间恢复绕过原资格。';
    if (domains.some(key => (D.state[key] || []).some(denied))) return '部分当前业务对象不可读，无法安全替换整空间资料。';
    if (D.state.workspace?.readOnly || D.state.profile?.readOnly || Object.entries({ ...D.state.permissions, ...D.state.profile?.permissions }).some(([key, value]) => /write$/i.test(key) && value === false)) return '当前本地业务存在只读限制，不能通过整空间恢复绕过权限。';
    return null;
  }
  function preserveCurrentAccess(next, previous) {
    for (const key of domains) {
      const current = new Map((previous[key] || []).map(row => [row.id, row]));
      for (const row of next[key] || []) { const original = current.get(row.id); if (original) for (const flag of accessKeys) if (own(original, flag)) row[flag] = copy(original[flag]); }
    }
  }
  function commit(next, notice) {
    const previous = D.state, previousSkip = D.skipCapture; let saved = false, previousRaw;
    try {
      previousRaw = localStorage.getItem(D.storageKey);
      D.skipCapture = true; D.state = next;
      D.ensureGlobalState?.();
      if (next.oSettings?.simulation?.saveFailure) throw Error('模拟本地保存失败，原资料和输入保留。');
      if (D.save?.() === false) throw Error('本地保存未成功，已保留原资料与恢复预览。');
      saved = true;
      D.aDispose?.(); D.oCancelChecks?.();
      D.ui.aHistoryOpen = false; D.ui.aPersistenceError = null; D.ui.assistant = false;
      D.ui.assistantMessages = []; D.ui.assistantProposal = null; D.ui.assistantBusy = false;
      D.ui.assistantOperation = (D.ui.assistantOperation || 0) + 1;
      return result(true, 'saved', notice);
    } catch (error) {
      if (!saved) {
        D.state = previous;
        try { if (localStorage.getItem(D.storageKey) !== previousRaw) { if (previousRaw === null) localStorage.removeItem(D.storageKey); else localStorage.setItem(D.storageKey, previousRaw); } } catch (_) { D.ui.oDataRollbackUnverified = true; }
      }
      return result(false, saved ? 'unknown' : 'failed', error.message || '本地保存失败，原资料保留。');
    } finally { D.skipCapture = previousSkip; }
  }
  D.oRestoreBackup = (token, options = {}) => {
    if (object(token)) { options = token; token = options.token || options.previewId; }
    if (options.confirm !== true) return result(false, 'confirmation-required', '请先查看恢复范围并明确确认；现有数据未变。');
    const entry = previews.get(token);
    if (!entry || entry.workspaceId !== workspaceId()) return result(false, 'missing', '原恢复预览已失效或不属于当前空间，请重新核对原文件。');
    try {
      D.aCaptureComposer?.(); D.captureDrafts?.();
      const permission = canReplace(); if (permission) return result(false, 'denied', permission);
      if (snapshotFingerprint() !== entry.fingerprint) return result(false, 'conflict', '预览后本地业务、会话或原稿已有变化；请重新核对备份，未覆盖后来输入。');
      const liveCloud = copy(ensureCurrentCloud()), local = copy(entry.envelope.payload.local), previous = D.state;
      const externalProblem = externalConflict(local); if (externalProblem) return result(false, 'external-conflict', externalProblem);
      liveCloud.legacyImported = true;
      const existing = new Map(liveCloud.operations.map(row => [row.id, row])); let recovered = 0;
      for (const original of entry.envelope.payload.cloudHistory.operations) {
        if (existing.has(original.id) || ['success', 'cancelled'].includes(original.phase)) continue;
        const operation = { ...copy(original), phase: 'unknown', status: 'unknown', result: null, receiptId: null, restoredNeedsVerification: true, restoredOriginalPhase: original.phase, restoredAt: now(), message: '来自本地备份，原服务结果待核；未恢复旧权限或自动重发。' };
        liveCloud.operations.push(operation); existing.set(operation.id, operation); recovered++;
      }
      liveCloud.sequence = Math.max(liveCloud.sequence || 0, ...liveCloud.operations.map(row => Number(row.sequence) || 0));
      const next = { ...copy(previous), ...local, profile: copy(previous.profile), settings: copy(previous.settings), oSettings: copy(previous.oSettings), knowledgeCloud: liveCloud };
      const currentTasks = new Map(previous.tasks.map(row => [row.id, row]));
      for (const task of next.tasks) if (externalFacts(task) && !externalFacts(currentTasks.get(task.id))) { task.oRestoredExternalHistory = true; if (task.e) task.e.restoredNeedsVerification = true; }
      preserveCurrentAccess(next, previous);
      next.personal ??= {}; next.personal.ownerId = previous.profile?.id || next.personal.ownerId;
      if (own(previous.personal, 'oSettingsDrafts')) next.personal.oSettingsDrafts = copy(previous.personal.oSettingsDrafts);
      if (next.assistance) {
        next.assistance.simulation = copy(previous.assistance?.simulation || {});
        for (const session of next.assistance.sessions || []) for (const run of session.runs || []) if (['running', 'stopping'].includes(run.status)) { run.status = run.status === 'stopping' ? 'unknown' : 'interrupted'; run.error = '来自备份的原请求未自动续跑；已有业务结果仍需按原身份核对。'; }
      }
      next.oData = { version: VERSION, restoredAt: now(), restoreNotice: '已恢复本地业务快照；云端既有事实保持，外部当前状态另行核对。', historicalCloud: { at: entry.envelope.createdAt || null, publications: entry.envelope.payload.cloudHistory.publications?.length || 0, receipts: entry.envelope.payload.cloudHistory.receipts?.length || 0, recoveredUnknownOperations: recovered } };
      const response = commit(next, '已恢复本地业务快照；没有发送任务、发布知识或恢复旧云授权。');
      if (response.ok) previews.delete(token);
      return { ...response, summary: copy(entry.preview), recoveredUnknownOperations: recovered, remoteStatePreserved: true };
    } catch (error) { return result(false, 'failed', error.message || '恢复未完成，原资料与预览保留。'); }
  };
  D.oResetPreview = () => {
    const local = localSnapshot(), cloud = D.state.knowledgeCloud;
    return { workspace: copy(D.state.workspace), counts: counts(local, cloud), clears: ['本v13浏览器空间的合成业务与版本', '个人示例关注、筛选、提醒及未提交稿', '浏览器演示会话、输入、候选和合成运行', '模拟云操作、授权与回执示例'], preserves: ['W06设备外观偏好', '当前环境配置、连接描述与合成凭据设置', '其他版本Demo及真实外部服务'], warnings: ['这不是正式空间清空、远端停止或云端撤权。', '取消保持现有记录与输入；确认仅恢复本原型初始合成样例。'], mock: true };
  };
  D.oResetDemo = (options = {}) => {
    if (options.confirm !== true) return result(false, 'confirmation-required', '请先核对仅本Demo的影响范围并明确确认。');
    const permission = canReplace(); if (permission) return result(false, 'denied', permission);
    const previous = D.state, next = copy(D.initial);
    next.workspace = copy(previous.workspace); next.profile = copy(previous.profile); next.settings = copy(previous.settings); next.oSettings = copy(previous.oSettings);
    if (own(previous.personal, 'oSettingsDrafts')) next.personal = { ownerId: previous.profile?.id || previous.personal.ownerId, oSettingsDrafts: copy(previous.personal.oSettingsDrafts) };
    next.oData = { version: VERSION, resetAt: now(), restoreNotice: '已恢复本v13初始合成示例，设备外观和环境配置保留。' };
    const response = commit(next, '已恢复本v13合成示例，设备外观和环境配置保留；未改变真实外部服务。');
    if (response.ok) { previews.clear(); D.ui.oRestorePreview = null; }
    return response;
  };
  D.oRestoredExternalPending = taskId => !!D.state.tasks?.find(task => task.id === taskId)?.oRestoredExternalHistory;
  D.oDataStatus = () => {
    const local = localSnapshot(), cloud = D.state.knowledgeCloud;
    let inspection; try { inspection = inspectOriginals(local); } catch (error) { inspection = { originals: null, originalBytes: null, warning: error.message }; }
    const storage = D.ui.oStorageState || D.state.oSettings?.storage || {};
    return { workspace: copy(D.state.workspace), counts: { ...counts(local, cloud), originals: inspection.originals }, originalBytes: inspection.originalBytes, storage: { status: storage.status || 'unknown', lastSavedAt: storage.lastSuccessAt || storage.lastSavedAt || null, lastAttemptAt: storage.lastAttemptAt || null, location: '当前浏览器独立v13数据；非生产SQLite/文件库', reason: storage.reason || D.ui.oSaveError || null }, lastBackupAt: D.state.oData?.lastBackupPreparedAt || null, restoreNotice: D.state.oData?.restoreNotice || null, warning: inspection.warning || null, runningCount: (D.state.assistance?.sessions || []).reduce((sum, session) => sum + (session.runs || []).filter(run => ['running', 'stopping'].includes(run.status)).length, 0), unknownOperations: (cloud?.operations || []).filter(row => ['sent', 'unknown'].includes(row.phase)).length, backupLimitBytes: MAX_BYTES, mock: true, simulated: true };
  };
})(window.Demo);
