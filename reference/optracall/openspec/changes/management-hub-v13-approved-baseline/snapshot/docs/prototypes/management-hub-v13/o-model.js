(function (D) {
  'use strict';
  // This module stores only synthetic prototype configuration. It never loads a
  // Provider, creates a Pi session, resolves a credential or makes a request.
  const copy = value => value == null ? value : structuredClone(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const same = (left, right) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  const text = value => typeof value === 'string' ? value.trim() : '';
  const now = () => new Date().toISOString();
  const workspace = () => D.state.workspace?.id || 'workspace-local';
  const operator = () => D.state.profile?.id || 'local-operator';
  const pending = new Set(['unsent', 'sent', 'unknown', 'failed', 'blocked']);
  const checks = { model: 0, cloud: 0 };
  const modelScenarios = new Set(['ready', 'auth-failed', 'model-unavailable', 'quota', 'network-failed']);
  const cloudScenarios = new Set(['ready', 'auth-failed', 'network-failed', 'service-unavailable', 'index-building', 'index-failed', 'mcp-failed', 'body-failed', 'unknown']);
  const channels = ['复制任务说明书', 'GitHub 任务市场（演示）', '人工交接'];
  const channelPresets = { primary: { accountLabel: 'demo-optracall', targetLabel: 'optracall-demo/tasks' }, alternate: { accountLabel: 'demo-collaborator', targetLabel: 'partner-demo/tasks' } };
  const channelStates = ['unconnected', 'ready', 'expired'];
  const channelDefault = () => ({ status: 'ready', preset: 'primary', checkedAt: null });
  const result = (ok, status, message, extra = {}) => ({ ok, status, message, mock: true, simulated: true, ...extra });
  const validation = (status, message, checkedAt = null) => ({ status, message, checkedAt, mock: true });
  const service = (status = 'unknown', checkedAt = null, message = '尚未校验本项服务。') => ({ status, checkedAt, message, mock: true });

  function initial() {
    return {
      version: 13, revision: 1, workspaceId: workspace(), operatorKey: operator(),
      model: { assistantName: text(D.state.settings?.modelName) || '管理助手', providerId: 'demo-provider', modelId: 'management-demo', baseUrl: '', location: 'remote', credentialPreset: 'demo', validation: validation('ready', '合成初始配置，仅供本地管理辅助演示；未连接真实模型。') },
      collaboration: { preferredExecutor: text(D.state.settings?.preferredExecutor), handoffChannel: channels.includes(D.state.settings?.handoffChannel) ? D.state.settings.handoffChannel : channels[0] },
      channelConnections: { github: channelDefault() },
      cloud: { name: '知识云演示连接', endpoint: 'https://knowledge.optracall.example/mcp', accountId: 'demo-cloud-account', cloudWorkspaceId: workspace(), realmId: 'demo-cloud-account', connectionId: 'connection:demo-cloud-account', connected: true, credentialPreset: 'demo', validation: validation('ready', '合成初始连接，仅在本浏览器中演示云服务。'), services: { identity: service('ready', null, '合成身份已配置，未认证真实账号。'), body: service('ready', null, '可体验准确正文供给；不证明真实存储服务。'), mcp: service('ready', null, '仅本地MCP读取演示，无真实网络地址。'), index: service('unknown', null, '索引状态请按准确发布记录核对。') } },
      storage: { status: 'unknown', lastAttemptAt: null, lastSuccessAt: null },
      simulation: { saveFailure: false }
    };
  }

  function belongs(config) {
    return config?.version === 13 && config.workspaceId === workspace() && config.operatorKey === operator();
  }
  D.oEnsure = () => {
    if (!D.state.oSettings) D.state.oSettings = initial();
    const config = D.state.oSettings;
    return belongs(config) && Number.isSafeInteger(config.revision) && config.revision > 0 && config.model && config.collaboration && config.cloud && config.storage && config.simulation ? config : null;
  };
  function safeUnavailable() {
    const empty = initial();
    empty.revision = null; empty.status = 'foreign'; empty.message = '当前空间或操作者与原配置不同；未读取或迁用另一份配置。';
    empty.model = { assistantName: '管理助手', providerId: 'not-configured', modelId: '', baseUrl: '', location: 'remote', credentialPreset: 'none', validation: validation('unconfigured', empty.message) };
    empty.collaboration = { preferredExecutor: '', handoffChannel: channels[0] };
    empty.channelConnections = { github: { status: 'unknown', preset: null, checkedAt: null } };
    empty.cloud = { name: '', endpoint: '', accountId: '', cloudWorkspaceId: '', realmId: null, connectionId: null, connected: false, credentialPreset: 'none', validation: validation('disconnected', empty.message), services: { identity: service(), body: service(), mcp: service(), index: service() } };
    return empty;
  }
  D.oGetSettings = () => ({ ...copy(D.oEnsure() || safeUnavailable()), mock: true, simulated: true });

  function fields(input, allowed) {
    return input && typeof input === 'object' && !Array.isArray(input) && Object.keys(input).every(key => allowed.includes(key));
  }
  function admission(input = {}) {
    const config = D.oEnsure();
    if (!config || input.workspaceId && input.workspaceId !== workspace()) return result(false, 'foreign', '原配置不属于当前空间或操作者，未修改。');
    if (input.expectedRevision != null && (!Number.isSafeInteger(Number(input.expectedRevision)) || Number(input.expectedRevision) !== config.revision)) return result(false, 'conflict', '配置已有后来变化；当前输入保留，请核对后再保存。', { revision: config.revision });
    return null;
  }
  function finish(config, status, message, extra = {}) {
    return result(true, status, message, { revision: config.revision, settings: D.oGetSettings(), ...extra });
  }
  function transaction(input, mutator, message) {
    const blocked = admission(input); if (blocked) return blocked;
    const config = D.oEnsure(), before = copy(config), profileBefore = copy(D.state.profile), oldLastSaved = D.state.lastSaved;
    try {
      const noChange = mutator(config) === false;
      if (noChange) return finish(config, 'noop', '配置内容未变化，原记录保持。');
      config.revision += 1; config.updatedAt = now();
      config.storage = { ...config.storage, status: 'saved', lastAttemptAt: config.updatedAt, lastSuccessAt: config.updatedAt };
      if (config.simulation.saveFailure || typeof D.save !== 'function' || D.save() === false) throw Error('save-failed');
      if (D.ui) D.ui.oSaveError = null;
      return finish(config, 'saved', message);
    } catch (_) {
      D.state.oSettings = before; D.state.profile = profileBefore; D.state.lastSaved = oldLastSaved;
      if (D.ui) D.ui.oSaveError = '本次配置未实际保存，原配置已保留；当前表单输入仍可修改或复制。';
      return result(false, 'save-failed', '本地保存失败，未改变已保存配置；请保留当前输入后重试。', { revision: before.revision });
    }
  }
  function publicUrl(value, required = false) {
    const raw = text(value); if (!raw) return required ? null : '';
    try {
      const url = new URL(raw);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
      return url.href.replace(/\/$/, '');
    } catch (_) { return null; }
  }
  function short(value, maximum = 160) { return typeof value === 'string' && value.length <= maximum && !/[\u0000-\u001f\u007f]/.test(value); }
  const technicalModel = model => [model.providerId, model.modelId, model.baseUrl, model.location, model.credentialPreset];
  const cloudIdentity = cloud => [cloud.endpoint, cloud.accountId, cloud.cloudWorkspaceId];
  function realmFor(cloud) {
    if (cloud.endpoint === 'https://knowledge.optracall.example/mcp' && cloud.accountId === 'demo-cloud-account' && cloud.cloudWorkspaceId === workspace()) return 'demo-cloud-account';
    // Encoding is deliberately reversible for this public synthetic identifier;
    // it is neither an authentication token nor a secret/permission proof.
    return 'o13-realm:' + encodeURIComponent(JSON.stringify(cloudIdentity(cloud)));
  }
  function modelProblem(model) {
    if (model.providerId === 'not-configured' || !text(model.modelId)) return validation('unconfigured', '尚未配置管理辅助提供方或模型；本地业务管理仍可使用。');
    if (model.location !== 'local' && model.credentialPreset !== 'demo') return validation('auth-failed', '未选择合成凭据；Demo不会收集或解析真实密钥。');
    return null;
  }

  D.oSaveModel = (input = {}) => {
    const allowed = ['assistantName', 'providerId', 'provider', 'modelId', 'model', 'baseUrl', 'location', 'credentialPreset', 'expectedRevision', 'workspaceId'];
    if (!fields(input, allowed)) return result(false, 'invalid', '仅可保存列出的模型配置字段；没有接收任何密钥字段。');
    const blocked = admission(input); if (blocked) return blocked;
    if (own(input, 'provider') && own(input, 'providerId') && input.provider !== input.providerId || own(input, 'model') && own(input, 'modelId') && input.model !== input.modelId) return result(false, 'invalid', '模型字段存在相互矛盾的选择，原配置保持。');
    const previous = D.oEnsure().model, next = copy(previous);
    const mappings = { assistantName: 'assistantName', providerId: 'providerId', provider: 'providerId', modelId: 'modelId', model: 'modelId', location: 'location', credentialPreset: 'credentialPreset' };
    for (const [key, target] of Object.entries(mappings)) if (own(input, key)) { if (!short(input[key])) return result(false, 'invalid', '模型字段格式不可读，未保存。'); next[target] = text(input[key]); }
    next.assistantName ||= '管理助手';
    if (!['demo-provider', 'custom-provider', 'not-configured'].includes(next.providerId) || !['remote', 'local'].includes(next.location) || !['none', 'demo'].includes(next.credentialPreset)) return result(false, 'invalid', '请选择支持的演示提供方、处理位置和合成凭据。');
    if (own(input, 'baseUrl')) next.baseUrl = publicUrl(input.baseUrl, next.providerId === 'custom-provider');
    if (next.baseUrl === null || next.providerId === 'custom-provider' && !next.baseUrl) return result(false, 'invalid', '自定义兼容地址须为不含凭据、查询参数或片段的HTTP(S)地址；本原型不会请求该地址。');
    const changed = !same(technicalModel(previous), technicalModel(next));
    if (changed) next.validation = modelProblem(next) || validation('unchecked', '配置已保存，尚未校验；可直接尝试管理辅助，也可选择演示校验。');
    return transaction(input, config => { if (same(config.model, next)) return false; config.model = next; }, '已保存管理辅助配置；下一次请求使用新配置，在途请求保持原快照。');
  };

  function checkScenario(input, allowed) {
    if (own(input, 'scenario') && own(input, 'outcome') && input.scenario !== input.outcome) return null;
    const value = input.scenario || input.outcome || 'ready'; return allowed.has(value) ? value : null;
  }
  async function delayedCheck(kind, input, permitted, work) {
    if (!fields(input, ['expectedRevision', 'workspaceId', 'scenario', 'outcome'])) return result(false, 'invalid', '校验只读取已保存配置，不保存表单或接收凭据。');
    const blocked = admission(input); if (blocked) return blocked;
    const scenario = checkScenario(input, permitted); if (!scenario) return result(false, 'invalid', '请选择明确的本地演示校验场景。');
    const config = D.oEnsure(), revision = config.revision, scope = [workspace(), operator()], fingerprint = JSON.stringify(config[kind]), epoch = ++checks[kind];
    D.ui.oChecking ||= {}; D.ui.oChecking[kind] = { status: 'checking', revision, mock: true };
    await new Promise(resolve => setTimeout(resolve, 180));
    if (checks[kind] !== epoch) return result(false, 'cancelled', '这次合成校验已停止，未应用晚到结果。');
    delete D.ui.oChecking[kind];
    const current = D.oEnsure();
    if (!current || !same(scope, [workspace(), operator()]) || current.revision !== revision || JSON.stringify(current[kind]) !== fingerprint) return result(false, 'conflict', '校验期间配置或当前空间已变化；旧结果未应用到新配置。');
    const saved = transaction({ ...input, expectedRevision: revision }, state => work(state, scenario), '已完成有限本地演示校验；没有连接真实服务或执行业务。');
    if (!saved.ok) return saved;
    const diagnostic = saved.settings[kind].validation;
    return { ...saved, ok: ['ready', 'partial'].includes(diagnostic.status), status: diagnostic.status, message: diagnostic.message, configurationSaved: true };
  }
  D.oCancelChecks = () => {
    checks.model += 1; checks.cloud += 1;
    if (D.ui) D.ui.oChecking = {};
  };
  D.oTestModel = (input = {}) => delayedCheck('model', input, modelScenarios, (config, scenario) => {
    const model = config.model, at = now(), missing = modelProblem(model);
    const state = missing?.status || (D.state.settings?.offline && model.location === 'remote' ? 'network-failed' : scenario);
    const messages = { ready: '示例模型校验通过，仅本地模拟。', unconfigured: '尚未配置提供方或模型；普通本地业务仍可使用。', 'auth-failed': '合成凭据未配置或模拟鉴权失败。', 'model-unavailable': '模拟模型不可用；可修改模型后再试。', quota: '模拟限额不足；未产生真实用量或费用。', 'network-failed': '模拟网络不可达；已保存对话和本地管理仍可使用。' };
    model.validation = validation(state, messages[state], at);
  });
  D.oModelSnapshot = () => {
    const config = D.oEnsure(), model = config?.model;
    if (!config) return { provider: '未配置', model: '未配置', assistantName: '管理助手', location: 'remote', modelState: 'unconfigured', configurationRevision: null, mock: true, at: now() };
    const problem = modelProblem(model), status = problem?.status || model.validation?.status || 'unchecked';
    const legacy = D.state.assistance?.simulation?.modelState;
    const state = legacy && legacy !== 'ready' ? legacy : ['ready', 'unchecked'].includes(status) ? 'ready' : status;
    return { provider: model.providerId, model: model.modelId || '未配置', assistantName: model.assistantName, location: model.location, modelState: state, validationStatus: status, configurationRevision: config.revision, configurationId: 'o13-default-model', mock: true, at: now() };
  };

  D.oSaveCollaboration = (input = {}) => {
    if (!fields(input, ['preferredExecutor', 'handoffChannel', 'expectedRevision', 'workspaceId'])) return result(false, 'invalid', '协作偏好只保存名称提示和交接方式，不接收外部账号凭据。');
    const blocked = admission(input); if (blocked) return blocked;
    const old = D.oEnsure().collaboration, next = copy(old);
    if (own(input, 'preferredExecutor')) { if (!short(input.preferredExecutor)) return result(false, 'invalid', '协作者提示过长或格式不可读。'); next.preferredExecutor = text(input.preferredExecutor); }
    if (own(input, 'handoffChannel')) { if (!channels.includes(input.handoffChannel)) return result(false, 'invalid', '请选择支持的交接偏好；未静默切换渠道。'); next.handoffChannel = input.handoffChannel; }
    return transaction(input, config => { if (same(old, next)) return false; config.collaboration = next; }, '已保存个人协作偏好；仅为新的未编辑交接稿提供可修改提示，没有发送或授权。');
  };
  D.oCollaborationDefaults = () => {
    const config = D.oEnsure();
    return config ? { ...copy(config.collaboration), workspaceId: config.workspaceId, operatorKey: config.operatorKey, revision: config.revision, mock: true } : { preferredExecutor: '', handoffChannel: channels[0], mock: true };
  };

  function channelRow(config) {
    // Missing pre-fix v13 configuration uses the original finite ready demo.
    // An existing malformed record remains unknown; it is never repaired to ready.
    const source = config && !own(config, 'channelConnections') ? channelDefault() : config?.channelConnections?.github;
    const valid = config && source && channelStates.includes(source.status) && own(channelPresets, source.preset);
    const status = valid ? source.status : 'unknown', preset = valid ? source.preset : null;
    const identity = valid && status !== 'unconnected' ? channelPresets[preset] : null;
    const messages = { ready: '合成连接可用；实际权限、准确要求与发送仍在原交接入口核对。', unconnected: '尚未连接此渠道；可改用复制、本地导出或人工交接。', expired: '原合成连接已失效；重新连接前可改用复制、本地导出或人工交接。', unknown: '当前渠道连接暂不可核对；未推定账号已连接或具有业务权限。' };
    return { id: 'github-market', kind: 'connector', label: 'GitHub任务市场（演示）', status, preset, connectionId: identity ? 'o13-channel:' + encodeURIComponent(JSON.stringify([config.workspaceId, config.operatorKey, 'github-market', preset])) : null, accountLabel: identity?.accountLabel || null, targetLabel: identity?.targetLabel || null, checkedAt: typeof source?.checkedAt === 'string' && Number.isFinite(Date.parse(source.checkedAt)) ? source.checkedAt : null, message: messages[status], mock: true };
  }
  D.oChannelConnections = () => {
    const config = D.oEnsure();
    return { status: config ? 'ready' : 'foreign', workspaceId: workspace(), operatorKey: operator(), revision: config?.revision ?? null, mock: true, simulated: true, rows: [
      { id: 'copy-export', kind: 'local', label: '复制任务说明书 / 本地导出', status: 'ready', accountLabel: null, targetLabel: '本地准确说明书与材料清单', connectionId: null, checkedAt: null, message: '无需连接市场账号。', mock: true },
      { id: 'manual', kind: 'local', label: '人工交接', status: 'ready', accountLabel: null, targetLabel: '人工指定接收者与材料', connectionId: null, checkedAt: null, message: '身份与实际提供在原交接入口核对。', mock: true },
      channelRow(config)
    ] };
  };
  D.oSaveChannelDemo = (input = {}) => {
    if (!fields(input, ['channelId', 'status', 'preset', 'expectedRevision', 'workspaceId']) || input.channelId !== 'github-market' || !channelStates.includes(input.status) || !own(channelPresets, input.preset)) return result(false, 'invalid', '只接受列出的渠道状态与合成账号预设；未接收真实凭据或连接外部账号。');
    const blocked = admission(input); if (blocked) return blocked;
    return transaction(input, config => {
      const previous = channelRow(config);
      if (previous.status === input.status && previous.preset === input.preset) return false;
      config.channelConnections = { github: { status: input.status, preset: input.preset, checkedAt: null } };
    }, '已应用本机渠道演示状态；未修改协作偏好、旧交接、任务发送或知识授权。');
  };
  D.oTestChannel = (input = {}) => {
    if (!fields(input, ['channelId', 'expectedRevision', 'workspaceId']) || input.channelId !== 'github-market') return result(false, 'invalid', '检查只读取已保存的支持渠道，不接收账号凭据或业务发送参数。');
    const blocked = admission(input); if (blocked) return blocked;
    const before = channelRow(D.oEnsure());
    const saved = transaction(input, config => { config.channelConnections = { github: { status: before.status, preset: before.preset, checkedAt: now() } }; }, '已记录有限本机连接诊断；没有发送、领取任务或授予资料访问。');
    if (!saved.ok) return saved;
    const row = channelRow(D.oEnsure());
    return { ...saved, ok: row.status === 'ready', status: row.status, message: row.message + ' 仅本机演示，未检查真实服务。', configurationSaved: true };
  };

  function nextCloud(input = {}) {
    const current = D.oEnsure()?.cloud; if (!current) return null;
    const next = copy(current);
    for (const key of ['name', 'accountId', 'cloudWorkspaceId', 'credentialPreset']) if (own(input, key)) { if (!short(input[key])) return null; next[key] = text(input[key]); }
    if (own(input, 'endpoint')) next.endpoint = publicUrl(input.endpoint, true);
    if (!next.endpoint || !next.accountId || !next.cloudWorkspaceId || !['none', 'demo'].includes(next.credentialPreset)) return null;
    next.name ||= '知识云演示连接'; next.realmId = realmFor(next); next.connectionId = 'connection:' + next.realmId;
    return next;
  }
  function safePending() {
    let list;
    try { list = D.kOperationList?.(); } catch (_) { return null; }
    const unreadable = value => value && typeof value === 'object' && (value.unavailable || value.readDenied || value.readError || value.readFailed || value.accessDenied || value.permissionDenied || value.readable === false);
    if (!Array.isArray(list) || list.status && list.status !== 'ready' || list.quantityScope === 'readable-only' || list.totalStatus === 'unknown' || unreadable(list) || unreadable(list.metadata)) return null;
    if (list.some(row => unreadable(row) || unreadable(row?.metadata) || unreadable(row?.payload))) return null;
    const rows = list.filter(row => row && row.workspaceId === workspace() && pending.has(row.phase || row.status));
    return rows;
  }
  D.oConnectionImpact = (input = {}) => {
    const config = D.oEnsure(), next = nextCloud(input), rows = safePending();
    if (!config || !next) return { changed: false, status: 'invalid', affectedOperationCount: null, unknownOperationCount: null, operationIds: [], mock: true };
    const affected = rows?.filter(row => row.accountId === config.cloud.realmId) || [];
    return { changed: next.realmId !== config.cloud.realmId, status: rows ? 'ready' : 'unknown', previousRealmId: config.cloud.realmId, nextRealmId: next.realmId, affectedOperationCount: rows ? affected.length : null, unknownOperationCount: rows ? affected.filter(row => ['sent', 'unknown'].includes(row.phase || row.status)).length : null, operationIds: affected.map(row => row.id), mock: true };
  };
  D.oSaveCloud = (input = {}) => {
    if (!fields(input, ['name', 'endpoint', 'accountId', 'cloudWorkspaceId', 'credentialPreset', 'expectedRevision', 'workspaceId'])) return result(false, 'invalid', '仅可保存列出的知识云配置；未接收真实凭据或授权字段。');
    const blocked = admission(input); if (blocked) return blocked;
    const next = nextCloud(input); if (!next) return result(false, 'invalid', '请填写不含凭据/查询参数的HTTP(S)服务地址、账号、云空间及合成凭据。');
    const impact = D.oConnectionImpact(input), previous = D.oEnsure().cloud;
    const changed = !same(cloudIdentity(next), cloudIdentity(previous)) || next.credentialPreset !== previous.credentialPreset;
    if (changed) {
      next.validation = validation(next.credentialPreset === 'none' ? 'auth-failed' : 'unchecked', next.credentialPreset === 'none' ? '未配置合成凭据；本地业务仍可使用。' : '连接配置已保存，尚未校验；提供动作仍由原服务逐项核对。');
      next.services = { identity: service(), body: service(), mcp: service(), index: service() };
      next.connected = true;
    }
    const outcome = transaction(input, config => { if (same(config.cloud, next)) return false; config.cloud = next; D.state.profile ||= {}; D.state.profile.cloudAccount = next.realmId; }, '已保存知识云配置；原冻结操作仍保原连接、范围和身份，未迁移或重发。');
    return { ...outcome, impact };
  };
  D.oTestCloud = (input = {}) => delayedCheck('cloud', input, cloudScenarios, (config, scenario) => {
    const cloud = config.cloud, at = now();
    const outcome = cloud.credentialPreset !== 'demo' ? 'auth-failed' : D.state.settings?.offline ? 'network-failed' : scenario;
    const hardFailure = ['auth-failed', 'network-failed', 'service-unavailable'].includes(outcome), unknown = outcome === 'unknown';
    cloud.connected = true;
    cloud.validation = validation(hardFailure ? outcome : unknown ? 'unknown' : outcome === 'ready' ? 'ready' : 'partial', hardFailure ? '本次有限演示校验未通过；修复连接不改变已有云授权。' : unknown ? '本次校验结果未知，未推定成功或失败。' : '本次有限演示校验完成；各项服务状态分别表达。', at);
    cloud.services = {
      identity: service(outcome === 'auth-failed' ? 'failed' : hardFailure || unknown ? 'unknown' : 'ready', at, '最近一次合成身份诊断，不代表真实云认证。'),
      body: service(outcome === 'body-failed' ? 'failed' : hardFailure || unknown ? 'unknown' : 'ready', at, '最近一次准确正文服务诊断。'),
      mcp: service(outcome === 'mcp-failed' ? 'failed' : hardFailure || unknown ? 'unknown' : 'ready', at, '最近一次只读MCP服务诊断。'),
      index: service(outcome === 'index-building' ? 'building' : outcome === 'index-failed' ? 'failed' : hardFailure || unknown ? 'unknown' : 'ready', at, '最近一次派生索引诊断；准确发布索引仍按K记录。')
    };
  });
  D.oDisconnectCloud = (input = {}) => {
    if (!fields(input, ['expectedRevision', 'workspaceId'])) return result(false, 'invalid', '断开仅处理当前连接，不接受云端撤回或删除参数。');
    return transaction(input, config => { if (!config.cloud.connected && config.cloud.credentialPreset === 'none') return false; config.cloud.connected = false; config.cloud.credentialPreset = 'none'; config.cloud.validation = validation('disconnected', '本地连接已断开；远端原有效范围可能继续提供。'); config.cloud.services = { identity: service(), body: service(), mcp: service(), index: service() }; }, '已断开本地演示连接；没有撤回云端范围、停止外部执行或清除原操作。');
  };
  D.oReconnectCloud = async (input = {}) => {
    const config = D.oEnsure();
    if (!config || config.cloud.credentialPreset !== 'demo') return result(false, 'auth-failed', '请先保存合成凭据配置再重连；没有自动恢复凭据或云权限。');
    return D.oTestCloud(input);
  };
  D.oCloudGuard = (operation = null, action = 'provide') => {
    const config = D.oEnsure();
    if (!config) return result(false, 'foreign', '本地连接配置不属于当前空间或操作者。', { allowQueue: false });
    const cloud = config.cloud, info = { realmId: cloud.realmId, connectionId: cloud.connectionId, allowQueue: false };
    if (operation && (operation.workspaceId !== workspace() || operation.accountId !== cloud.realmId)) return result(false, 'foreign', '当前连接与原操作的空间/账号不同；原意图保留，未迁移、查询或重发到新目标。', info);
    if (D.state.profile?.cloudAccount && D.state.profile.cloudAccount !== cloud.realmId) return result(false, 'foreign', '当前云账号与已保存连接不一致；未借另一连接发送或确认。', info);
    if (!cloud.connected) return result(false, 'disconnected', '本地知识云连接已断开；请修复连接，已有云端提供范围不由本地断连撤回。', info);
    if (!cloud.endpoint || !cloud.accountId || !cloud.cloudWorkspaceId || cloud.credentialPreset !== 'demo') return result(false, 'auth-failed', '知识云演示配置或合成凭据未就绪；本地管理仍可使用。', info);
    if (cloud.validation?.status === 'auth-failed') return result(false, 'auth-failed', '最近一次连接校验明确鉴权失败；请修复配置，原操作和已有云权限保持。', info);
    if (D.state.settings?.offline) return result(false, 'offline', action === 'provide' ? '当前演示离线，可保留准确待发意图；不能声称已提供或撤回。' : '当前演示离线，不能核对云端原结果。', { ...info, allowQueue: action === 'provide' });
    if (['network-failed', 'service-unavailable'].includes(cloud.validation?.status)) return result(false, cloud.validation.status, '最近一次连接校验明确失败；请修复或重新校验，原操作和已有云权限保持。', info);
    return result(true, cloud.validation?.status === 'ready' ? 'ready' : 'unverified', '本地演示连接允许尝试原业务服务；实际结果仍由对应服务记录。', info);
  };
})(window.Demo);
