(function (D) {
  'use strict';
  const h = D.h;
  const date = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
  const id = prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const field = (name, label, value, options = {}) => `<div class="field ${options.full ? 'asset-field-full' : ''}"><label for="asset-field-${h(name)}">${h(label)}</label>${options.textarea ? `<textarea id="asset-field-${h(name)}" name="${h(name)}" rows="${options.rows || 5}" ${options.required ? 'required' : ''}>${h(value)}</textarea>` : `<input id="asset-field-${h(name)}" name="${h(name)}" value="${h(value)}" type="${options.type || 'text'}" ${options.required ? 'required' : ''} ${options.step ? `step="${options.step}"` : ''}>`}${options.hint ? `<p class="form-hint">${h(options.hint)}</p>` : ''}</div>`;
  const heading = (eyebrow, title, description, action) => `<div class="page-heading"><div><p class="eyebrow">${h(eyebrow)}</p><h1 class="page-title">${h(title)}</h1><p class="page-description">${h(description)}</p></div><div class="page-actions">${action || ''}</div></div>`;
  const notice = text => `<div class="callout callout-purple asset-notice">${D.icon('shield', 19)}<span>${text}</span></div>`;
  const number = value => value === null || value === undefined || value === '' ? '—' : h(value);
  const finite = value => value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  const option = (value, current) => `<option value="${h(value)}" ${value === current ? 'selected' : ''}>${h(value)}</option>`;
  function cloudReleases(asset) {
    if (!asset) return [];
    if (!Array.isArray(asset.cloudReleases)) {
      const published = asset.cloudVersion;
      const snapshot = asset.revisions?.find(item => item.version === published);
      const content = asset.cloudContent !== undefined ? asset.cloudContent : snapshot?.content ?? (published === asset.version ? asset.content : published === asset.version - 1 ? asset.previousContent : null);
      asset.cloudReleases = published ? [{ version: published, content, title:snapshot?.title, category:snapshot?.category, owner:snapshot?.owner, summary:snapshot?.summary, source: snapshot?.source ?? (Number(published) === Number(asset.version) ? asset.source : asset.cloudSource ?? null), audience: asset.cloudAudience || asset.audience, audienceNote: asset.cloudAudienceNote || '', active: true, confirmedAt: asset.cloudAckAt || '已有云端确认版本' }] : [];
    }
    return asset.cloudReleases;
  }
  const cloudRelease = (asset, version) => cloudReleases(asset).find(item => D.inHomeWorkspace(item) && item.version === Number(version) && item.active);
  D.cloudVersionAvailable = (asset, version) => { const release = cloudRelease(asset, version); return Boolean(release && typeof release.content === 'string' && release.content.length); };
  function prepare() {
    D.state.assets.forEach(asset => {
      if (!asset.revisions) {
        asset.revisions = [{ version: asset.version, title: asset.title, category: asset.category, content: asset.content, summary: asset.summary, source: asset.source, owner: asset.owner, confirmedAt: asset.updated }];
        if (asset.previousContent && asset.version > 1) asset.revisions.push({ version: asset.version - 1, content: asset.previousContent });
      }
      if (asset.cloudContent === undefined) asset.cloudContent = asset.cloudVersion ? (asset.revisions.find(rev => rev.version === asset.cloudVersion)?.content ?? null) : null;
      if (asset.cloudAudience === undefined) asset.cloudAudience = asset.cloudVersion ? asset.audience : null;
      cloudReleases(asset);
    });
    D.state.goals.forEach(goal => {
      if (!goal.observations) goal.observations = []; // Missing provenance remains unknown; browsing cannot invent an observation.
      if (!goal.history) goal.history = [{ version: goal.version, target: goal.target, unit: goal.unit, period: goal.period, owner: goal.owner, title: goal.title, source: goal.source, reason: '接收已确认目标', date: goal.period }];
    });
  }
  const revision = (asset, version) => asset.revisions.find(item => D.inHomeWorkspace(item) && item.version === Number(version));
  const linkedCases = goalId => D.state.cases.filter(item => item.goalId === goalId && D.cReadState(item.id).status === 'ready');
  function cloudLabel(asset) {
    if (asset.pendingPublication) return D.badge('pending');
    return D.badge(asset.cloudStatus);
  }
  function cloudDescription(asset) {
    if (asset.pendingPublication?.kind === 'withdraw') return `撤回待同步；云端仍提供 v${asset.cloudVersion}`;
    if (asset.pendingPublication?.kind === 'publish') return `本地 v${asset.pendingPublication.version} 等待发布${asset.cloudVersion ? `；云端仍为 v${asset.cloudVersion}` : '；外部尚不可读取'}`;
    if (asset.cloudVersion) return `外部当前读取 v${asset.cloudVersion} · ${asset.cloudAudience || '获准协作者'}`;
    return asset.cloudStatus === 'withdrawn' ? `已收到云端撤回确认${asset.cloudLastVersion ? ` · 原 v${asset.cloudLastVersion}` : ''}` : '完整资料保存在本地，尚未对外发布';
  }
  function textBody(content) { return `<div class="asset-document">${h(content).replace(/\n/g, '<br>')}</div>`; }
  function showAsset(assetId, version, cloud) {
    prepare(); const asset = D.findAsset(assetId); if (!asset) return D.error('找不到该知识资产。');
    const selectedVersion = cloud ? Number(version || asset.cloudVersion) || null : Number(version || asset.version);
    const rev = revision(asset, selectedVersion || asset.version);
    const release = cloud ? cloudRelease(asset, selectedVersion) : null;
    const content = cloud ? release?.content : rev?.content;
    const metadata=cloud?release:rev;
    const canRead = !cloud || D.cloudVersionAvailable(asset, selectedVersion);
    const missing = canRead ? '这份历史版本的正文尚未载入演示，仅保留版本身份；不会用当前正文替代。' : '云端没有可读取的发布版；本地正文不会通过此入口提供。';
    D.showDetail(cloud ? '外部读取 · 云端准确版本' : '知识资产 · 准确版本', `<div class="asset-detail-head"><span class="asset-category">${h(metadata?.category || '该版分类未记录')}</span><h2>${h(metadata?.title || '知识 '+asset.id+' · 该版名称未记录')}</h2><div class="row gap">${selectedVersion ? `<span class="badge badge-purple">v${selectedVersion}</span>` : D.badge(asset.cloudStatus)}<span class="small muted">${cloud ? h(release?.audience || '无生效授权') : '本地已确认版本'}</span></div></div>${cloud && asset.pendingPublication ? `<div class="callout callout-amber">${h(cloudDescription(asset))}</div>` : ''}<dl class="asset-facts"><div><dt>来源</dt><dd>${h(metadata?.source || '该版本未记录来源')}</dd></div><div><dt>负责人</dt><dd>${h(metadata?.owner || '该版本未记录负责人')}</dd></div><div><dt>本地 / 云端最新</dt><dd>v${asset.version} / ${asset.cloudVersion ? 'v' + asset.cloudVersion : '未提供'}</dd></div>${cloud && release?.audienceNote ? `<div><dt>发布范围</dt><dd>${h(release.audienceNote)}</dd></div>` : ''}</dl>${content && canRead ? textBody(content) : `<div class="empty-state">${h(missing)}</div>`}<div class="asset-detail-actions"><button class="btn btn-secondary" data-action="asset-history" data-id="${h(asset.id)}">${D.icon('clock')}版本记录</button>${cloud ? `<button class="btn btn-secondary" data-action="asset-open" data-id="${h(asset.id)}">查看本地版</button>` : `<button class="btn btn-primary" data-action="asset-publish" data-id="${h(asset.id)}">${D.icon('cloud')}发布选定版本</button>`}</div><p class="form-hint">任务引用保持原准确版本，发布或修订知识不会自动升级已有任务。已发布历史版本在获准范围内继续可读；资产撤回后全部停止对外提供。</p>`);
  }
  D.views.management = function () {
    prepare(); const goals = D.ui.managementTab === 'goals';
    return heading('DIRECTION & OUTCOMES', '战略与目标', '接收已确认的方向与目标，让版本、责任和业务进展保持清晰。', `<button class="btn btn-primary" data-action="${goals ? 'management-receive-goal' : 'management-receive-strategy'}">${D.icon('plus')}接收已确认${goals ? '目标' : '战略'}</button>`)
      + `<div class="tabs asset-main-tabs" role="tablist" aria-label="战略与目标"><button class="tab ${!goals ? 'active' : ''}" role="tab" aria-selected="${!goals}" data-action="management-tab" data-id="strategy">战略方案 <span>${D.state.strategies.length}</span></button><button class="tab ${goals ? 'active' : ''}" role="tab" aria-selected="${goals}" data-action="management-tab" data-id="goals">目标与进展 <span>${D.state.goals.length}</span></button></div>`
      + (goals ? goalsView() : strategyView());
  };
  function strategyView() {
    return `<div class="asset-strategy-grid">${D.state.strategies.map(strategy => {
      const asset = D.findAsset(strategy.assetId), cases = D.state.cases.filter(item => D.state.goals.some(goal => goal.strategyId === strategy.id && goal.id === item.goalId));
      return `<article class="card asset-strategy-card"><div class="asset-strategy-top"><div class="asset-large-icon">${D.icon('flag', 24)}</div><div class="row gap">${D.badge('adopted')}<span class="asset-version">v${strategy.version}</span></div></div><p class="eyebrow">${h(strategy.period)} · 已确认战略</p><h2>${h(strategy.title)}</h2><p class="asset-strategy-summary">${h(strategy.summary)}</p><div class="asset-strategy-meta"><span class="person">${D.avatar(strategy.owner)}${h(strategy.owner)}</span><span>${D.icon('file', 15)}${h(asset?.source || '外部确认成果')}</span></div><div class="asset-strategy-relations"><button data-action="management-tab" data-id="goals"><strong>${D.state.goals.filter(goal => goal.strategyId === strategy.id).length}</strong><span>关联目标</span>${D.icon('arrow', 16)}</button><div><strong>${cases.length}</strong><span>推进中的 Case</span></div><div><strong>${strategy.history.length}</strong><span>版本记录</span></div></div><div class="asset-card-footer"><button class="btn btn-primary" data-action="asset-open" data-id="${h(strategy.assetId)}">查看确认方案${D.icon('arrow', 16)}</button><button class="btn btn-quiet" data-action="management-strategy-history" data-id="${h(strategy.id)}">版本记录</button><button class="btn btn-quiet" data-action="management-revise-strategy" data-id="${h(strategy.id)}">记录新版本</button></div></article>`;
    }).join('')}</div>${notice('方案制定、研究和比较可以交给外部 agent 或人工。这里管理已确认成果、版本和关联，不成为 Case 的启动门槛。')}`;
  }
  function goalsView() {
    return `<div class="asset-goal-grid">${D.state.goals.map(goal => {
      const related = linkedCases(goal.id), progress = goal.target > 0 && goal.current != null ? Math.min(100, Math.max(0, goal.current / goal.target * 100)) : 0;
      return `<article class="card asset-goal-card"><div class="row between"><span class="asset-category">${h(goal.period)}</span><span class="asset-version">目标 v${goal.version}</span></div><h2>${h(goal.title)}</h2><div class="asset-goal-numbers"><div><span>最新实绩</span><strong>${number(goal.current)}<small>${h(goal.unit)}</small></strong></div><div><span>确认目标</span><b>${number(goal.target)}<small>${h(goal.unit)}</small></b></div></div><div class="progress-bar asset-goal-progress" role="progressbar" aria-label="${h(goal.title)}目标对照" aria-valuenow="${progress.toFixed(1)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${progress}%"></i></div><p class="small muted">${h(goal.note || '实绩与目标采用已确认口径。')}</p><div class="asset-goal-owner"><span class="person">${D.avatar(goal.owner)}${h(goal.owner)}</span><span class="small muted">${h(goal.source)}</span></div><div class="asset-case-links"><span class="small muted">关联 Case</span>${related.length ? related.map(item => `<button data-go="case/${h(item.id)}">${h(item.title)}${D.icon('chevron', 13)}</button>`).join('') : '<span class="small muted">暂未关联</span>'}</div><div class="asset-card-footer"><button class="btn btn-secondary btn-small" data-action="management-observe-goal" data-id="${h(goal.id)}">${D.icon('plus', 15)}记录实绩</button><button class="btn btn-quiet btn-small" data-action="management-goal-history" data-id="${h(goal.id)}">跟进记录</button><button class="btn btn-quiet btn-small" data-action="management-revise-goal" data-id="${h(goal.id)}">接收新版本</button><button class="icon-btn" aria-label="关联${h(goal.title)}的 Case" data-action="management-link-goal" data-id="${h(goal.id)}">${D.icon('link', 16)}</button></div></article>`;
    }).join('')}</div>${notice('实绩、任务交付和业务结果分别记录。目标方案可在外部完成，再接收确认版本；已有 Case 可以按需关联。')}`;
  }
  D.views.knowledge = function () {
    prepare(); const filter = D.ui.knowledgeFilter, query = (D.ui.assetQuery || '').toLowerCase();
    const assets = D.state.assets.filter(asset => (filter === 'all' || asset.category === filter || filter === 'pending' && asset.pendingPublication) && (!query || `${asset.title} ${asset.summary}`.toLowerCase().includes(query)));
    const pending = D.state.assets.filter(asset => asset.pendingPublication).length;
    return heading('KNOWLEDGE & CONTEXT', '知识资产', '把已确认的业务背景与经验交给协作者，保持来源和版本可回查。', `<button class="btn btn-secondary" data-action="asset-cloud-settings">${D.icon('cloud')}云端连接</button><button class="btn btn-primary" data-action="asset-receive">${D.icon('plus')}接收知识</button>`)
      + `<div class="asset-cloud-banner"><div class="asset-cloud-banner-icon">${D.icon('cloud', 23)}</div><div><strong>本地保存完整知识，云端提供选定版本</strong><p>${D.state.settings.offline ? '云端连接已设为离线。发布和撤回先留存意图，云端版本保持原状。' : '演示连接在线。对外读取以云端确认版本和获准范围为准。'}</p></div><span class="badge badge-${D.state.settings.offline ? 'amber' : 'green'}"><i></i>${D.state.settings.offline ? '离线' : '演示在线'}</span>${pending ? `<button class="btn btn-secondary btn-small" data-action="asset-sync-all">核对并同步 ${pending} 项</button>` : ''}</div>`
      + `<div class="asset-library-toolbar"><div class="asset-filter-list">${['all', '业务背景', '指标口径', '业务规则', '战略方案', '历史经验', ...(pending ? ['pending'] : [])].map(value => `<button class="filter-chip ${filter === value ? 'active' : ''}" data-action="asset-filter" data-id="${value}">${value === 'all' ? '全部资产' : value === 'pending' ? '待同步' : value}</button>`).join('')}</div><form class="asset-search" data-form="asset-search"><label class="search-field">${D.icon('search', 16)}<span class="sr-only">搜索知识资产</span><input name="query" aria-label="搜索知识资产" value="${h(D.ui.assetQuery || '')}" placeholder="搜索知识资产"></label><button class="btn btn-quiet btn-small" type="submit">搜索</button></form></div>`
      + `<section class="card asset-library"><div class="card-header"><div><h2 class="card-title">已确认的知识</h2><p class="small muted">${assets.length} 项资产 · 来源、版本与发布范围分别保留</p></div><span class="small muted">本地知识库</span></div><div class="table-wrap"><table class="data-table asset-table"><thead><tr><th>知识资产</th><th>本地版本</th><th>云端提供</th><th class="asset-owner-column">负责人</th><th><span class="sr-only">操作</span></th></tr></thead><tbody>${assets.map(asset => `<tr><td><div class="asset-title-cell"><span class="asset-file-icon">${D.icon(asset.category === '战略方案' ? 'flag' : 'file', 19)}</span><div><button class="task-title" data-action="asset-open" data-id="${h(asset.id)}">${h(asset.title)}</button><p class="small muted">${h(asset.category)} · ${h(asset.summary)}</p></div></div></td><td><button class="asset-version-button" data-action="asset-open" data-id="${h(asset.id)}">v${asset.version}</button><span class="asset-table-sub">已确认</span></td><td><div class="row gap">${asset.cloudVersion ? `<button class="asset-version-button ${asset.cloudVersion !== asset.version ? 'asset-version-older' : ''}" data-action="asset-cloud-read" data-id="${h(asset.id)}">v${asset.cloudVersion}</button>` : '<span class="small muted">未提供</span>'}${cloudLabel(asset)}</div><span class="asset-table-sub">${h(asset.pendingPublication ? asset.pendingPublication.kind === 'withdraw' ? '撤回等待云端确认' : `发布 v${asset.pendingPublication.version} 待确认` : asset.cloudVersion ? asset.cloudAudience : '仅保存在本地')}</span></td><td class="asset-owner-column"><span class="person">${D.avatar(asset.owner)}${h(asset.owner)}</span></td><td><button class="btn btn-quiet btn-small" data-action="asset-publish" data-id="${h(asset.id)}">发布</button><button class="icon-btn" aria-label="查看${h(asset.title)}的版本和发布" data-action="asset-manage" data-id="${h(asset.id)}">${D.icon('more')}</button></td></tr>`).join('') || `<tr><td colspan="5"><div class="empty-state">没有符合条件的资产。<button class="btn btn-quiet" data-action="asset-filter" data-id="all">查看全部</button></div></td></tr>`}</tbody></table></div></section><p class="asset-bottom-note">${D.icon('link', 15)}任务引用始终指向准确版本。新版本发布后，已有任务的上下文不会被自动替换。</p>`;
  };
  D.views.settings = function () {
    const tab = D.ui.settingsTab, pending = D.state.assets.filter(asset => asset.pendingPublication).length;
    return heading('WORKSPACE SETTINGS', '设置', '集中配置管理辅助、外部协作与云端知识连接。')
      + `<div class="asset-settings-layout"><nav class="asset-settings-nav" aria-label="设置分类">${[['general', 'sparkle', 'AI 管理辅助'], ['collaboration', 'people', '外部协作'], ['cloud', 'cloud', '云端知识连接'], ['data', 'folder', '演示数据']].map(([value, icon, label]) => `<button class="${tab === value ? 'active' : ''}" data-action="setting-tab" data-id="${value}">${D.icon(icon, 17)}${label}${value === 'cloud' && pending ? `<span class="asset-nav-count">${pending}</span>` : ''}</button>`).join('')}</nav><div class="asset-settings-content">${tab === 'cloud' ? cloudSettings() : tab === 'collaboration' ? collaborationSettings() : tab === 'data' ? dataSettings() : aiSettings()}</div></div>`;
  };
  function aiSettings() {
    return `<section class="card"><div class="card-header"><div><h2 class="card-title">AI 管理辅助</h2><p class="small muted">协助写清任务、梳理上下文和整理管理建议。</p></div><span class="badge badge-purple">Pi 统一支撑</span></div><form data-form="setting-model" class="card-body stack"><div class="asset-setting-explanation">${D.icon('sparkle', 24)}<div><strong>把任务说明白，把进展管清楚</strong><p>具体研究、分析和交付由外部执行者完成。管理辅助使用集中配置，创建任务无需先选择模型。</p></div></div><div class="form-grid">${field('modelName', '助手名称', D.state.settings.modelName, { required: true })}${field('provider', '演示配置名称', D.state.settings.provider, { required: true, hint: '仅保存演示名称，不收集 API Key，不调用真实模型。' })}</div><div class="asset-readonly-setting"><span>Agent 支撑底座</span><strong>官方 Pi Runtime</strong><span class="small muted">产品架构保留</span></div><div class="row gap"><button class="btn btn-primary" type="submit">保存演示配置</button><button class="btn btn-secondary" type="button" data-action="setting-open-assistant">${D.icon('sparkle', 16)}体验管理助手</button></div></form></section>`;
  }
  function collaborationSettings() {
    return `<section class="card"><div class="card-header"><div><h2 class="card-title">外部协作</h2><p class="small muted">连接外部 agent 与人工协作者，任务状态由交接和回执推进。</p></div></div><form class="card-body stack" data-form="setting-collaboration"><div class="asset-setting-explanation">${D.icon('people', 23)}<div><strong>执行工具由协作者自由选择</strong><p>Optracall 管理说明书、交付和验收。这里的偏好不会自动外发任务或触发外部工作。</p></div></div><div class="form-grid">${field('preferredExecutor', '默认协作者提示', D.state.settings.preferredExecutor || '按任务选择', { hint: '可填写团队、外部 agent 或人工协作者名称。' })}<div class="field"><label for="asset-channel">默认交接方式</label><select id="asset-channel" name="handoffChannel">${['复制任务说明书', 'GitHub 任务市场（演示）', '人工交接'].map(value => option(value, D.state.settings.handoffChannel || '复制任务说明书')).join('')}</select></div></div><div class="asset-connection-row"><span class="asset-file-icon">${D.icon('globe', 20)}</span><div><strong>GitHub / 外部 Agent</strong><p class="small muted">本原型通过合成交接回执演示协作，不连接真实账号。</p></div><span class="badge badge-gray">模拟</span></div><button class="btn btn-primary" type="submit">保存协作偏好</button></form></section>`;
  }
  function cloudSettings() {
    const pending = D.state.assets.filter(asset => asset.pendingPublication);
    return `<section class="card"><div class="card-header"><div><h2 class="card-title">云端知识连接</h2><p class="small muted">外部执行者通过云端 MCP 读取获准发布的知识。</p></div><span class="badge badge-${D.state.settings.offline ? 'amber' : 'green'}"><i></i>${D.state.settings.offline ? '演示离线' : '演示在线'}</span></div><div class="card-body stack"><div class="asset-readonly-setting"><span>MCP 服务</span><strong class="asset-endpoint">knowledge.optracall.example/mcp</strong><span class="small muted">演示地址，无网络请求</span></div><div class="asset-cloud-toggle"><div><strong>模拟离线</strong><p class="small muted">离线时保留发布／撤回意图，云端已确认版本保持原状。</p></div><button class="asset-switch ${D.state.settings.offline ? 'is-on' : ''}" role="switch" aria-checked="${D.state.settings.offline}" aria-label="模拟云端离线" data-action="setting-toggle-offline"><span></span></button></div>${pending.length ? `<div class="callout callout-amber">有 ${pending.length} 项等待同步。恢复在线后，点击核对以模拟收到云端确认。</div><div class="asset-sync-list">${pending.map(asset => `<div class="list-row"><div><strong>${h(asset.title)}</strong><p class="small muted">${h(cloudDescription(asset))}</p></div><button class="btn btn-secondary btn-small" data-action="asset-sync" data-id="${h(asset.id)}">核对同步</button></div>`).join('')}</div><button class="btn btn-primary" data-action="asset-sync-all">${D.icon('refresh', 16)}核对并同步全部</button>` : '<div class="asset-sync-complete">' + D.icon('check', 19) + '没有待同步的发布或撤回</div>'}<div class="divider"></div><p class="small muted">本地确认与云端发布分别记录。云端仅提供选定版本、来源与授权范围；完整资料和业务记录保存在本地。</p></div></section>`;
  }
  function dataSettings() {
    return `<section class="card"><div class="card-header"><div><h2 class="card-title">演示数据</h2><p class="small muted">当前操作保存在本机浏览器，可随时重新体验。</p></div></div><div class="card-body stack"><div class="asset-readonly-setting"><span>资料性质</span><strong>全部为合成业务资料</strong></div><div class="asset-readonly-setting"><span>保存位置</span><strong>当前浏览器 localStorage</strong><span class="small muted">不上传真实数据</span></div><div class="asset-readonly-setting"><span>当前数据</span><strong>${D.state.cases.length} 个 Case · ${D.state.tasks.length} 个任务 · ${D.state.assets.length} 项知识</strong></div><div class="divider"></div><div><h3 class="section-title">重新开始演示</h3><p class="small muted">清除本原型的修改，恢复初始合成样例；不会影响其他产品资料。</p></div><div><button class="btn btn-danger" data-action="reset-demo">重置演示数据</button><button class="btn btn-secondary" data-action="home-demo-scenarios" style="margin-left:10px">工作台边界场景</button><button class="btn btn-secondary" data-action="case-demo-scenarios" style="margin-left:10px">Case边界场景</button><button class="btn btn-secondary" data-action="p-demo-scenarios" style="margin-left:10px">项目边界场景</button><button class="btn btn-secondary" data-action="t-demo-scenarios" style="margin-left:10px">任务边界场景</button></div></div></section>`;
  }
  D.actions['management-tab'] = el => { D.ui.managementTab = el.dataset.id; D.render(); };
  D.actions['asset-filter'] = el => { D.ui.knowledgeFilter = el.dataset.id; D.render(); };
  D.actions['setting-tab'] = el => { D.ui.settingsTab = el.dataset.id; D.render(); };
  D.actions['asset-cloud-settings'] = () => { D.ui.settingsTab = 'cloud'; D.go('settings',{view:{settingsTab:'cloud'}}); };
  D.actions['asset-open'] = el => showAsset(el.dataset.id, el.dataset.version, false);
  D.actions['asset-cloud-read'] = el => showAsset(el.dataset.id, el.dataset.version || null, true);
  D.actions['asset-history'] = el => {
    prepare(); const asset = D.findAsset(el.dataset.id); if (!asset) return;
    D.showDetail('知识版本与发布记录', `<div class="asset-detail-head"><span class="asset-category">${h(asset.category)}</span><h2>${h(asset.title)}</h2></div><div class="timeline asset-version-timeline">${asset.revisions.slice().sort((a, b) => b.version - a.version).map(rev => `<div class="asset-timeline-item"><span class="asset-timeline-dot"></span><div><div class="row between"><strong>本地确认 v${rev.version}</strong><button class="btn btn-quiet btn-small" data-action="asset-open" data-id="${h(asset.id)}" data-version="${rev.version}">查看准确正文</button></div><p class="small muted">${h(rev.confirmedAt || '已确认')} · ${h(rev.owner || asset.owner)}</p><p>${h(rev.reason || rev.summary || '已确认知识版本')}</p></div></div>`).join('')}</div><div class="divider"></div><h3 class="section-title">发布记录</h3>${(asset.history || []).map(text => `<p class="small muted asset-history-line">${h(text)}</p>`).join('')}<div class="callout ${asset.pendingPublication ? 'callout-amber' : 'callout-purple'}">${h(cloudDescription(asset))}</div>`);
  };
  D.actions['asset-manage'] = el => {
    prepare(); const asset = D.findAsset(el.dataset.id); if (!asset) return;
    D.showDetail('管理知识与发布', `<div class="asset-detail-head"><h2>${h(asset.title)}</h2><p class="muted">${h(cloudDescription(asset))}</p></div><div class="asset-management-actions"><button class="btn btn-secondary" data-action="asset-open" data-id="${h(asset.id)}">${D.icon('file')}查看本地 v${asset.version}</button><button class="btn btn-secondary" data-action="asset-history" data-id="${h(asset.id)}">${D.icon('clock')}查看版本与发布记录</button><button class="btn btn-secondary" data-action="asset-revise" data-id="${h(asset.id)}">${D.icon('edit')}接收已确认新版本</button><button class="btn btn-primary" data-action="asset-publish" data-id="${h(asset.id)}">${D.icon('cloud')}发布选定版本</button><button class="btn btn-secondary" data-action="asset-cloud-read" data-id="${h(asset.id)}">${D.icon('globe')}演示外部读取</button>${asset.cloudVersion ? `<button class="btn btn-danger" data-action="asset-withdraw" data-id="${h(asset.id)}">撤回云端提供</button>` : ''}${asset.pendingPublication ? `<button class="btn btn-secondary" data-action="asset-sync" data-id="${h(asset.id)}">${D.icon('refresh')}核对待同步操作</button><button class="btn btn-quiet" data-action="asset-cancel-pending" data-id="${h(asset.id)}">取消本地待同步意图</button>` : ''}</div>`);
  };
  function receiveStrategy(strategy) {
    const asset = strategy && D.findAsset(strategy.assetId);
    D.openModal({ title: strategy ? '接收已确认的战略新版本' : '接收已确认战略', description: '将外部已完成并确认的方案留存到本地。接收不自动发布云端，也不创建目标或 Case。', form: 'management-save-strategy', wide: true, submitLabel: strategy ? `保存为 v${strategy.version + 1}` : '接收确认方案', body: `<input type="hidden" name="id" value="${h(strategy?.id || '')}"><div class="form-grid">${field('title', '战略名称', strategy?.title || '', { required: true, full: true })}${field('period', '适用期间', strategy?.period || '2027 年', { required: true })}${field('owner', '确认负责人', strategy?.owner || '林悦', { required: true })}${field('source', '成果来源', asset?.source || '', { hint: '例如外部顾问确认稿、已确认战略文档。', full: true })}${field('content', '已确认方案正文', asset?.content || '', { textarea: true, rows: 8, required: true, full: true })}${field('reason', '接收或修改说明', '', { full: true, required: true })}</div><label class="asset-confirm-check"><input type="checkbox" name="confirmed" required>该方案已在外部完成并经过确认</label>` });
  }
  D.actions['management-receive-strategy'] = () => receiveStrategy();
  D.actions['management-revise-strategy'] = el => receiveStrategy(D.state.strategies.find(item => item.id === el.dataset.id));
  D.forms['management-save-strategy'] = form => {
    prepare(); if (!form.get('confirmed')) return D.error('请先确认方案已在外部完成确认。');
    const title = String(form.get('title') || '').trim(), content = String(form.get('content') || '').trim(); if (!title || !content) return D.error('请填写战略名称和已确认正文。');
    let strategy = D.state.strategies.find(item => item.id === form.get('id')), asset = strategy && D.findAsset(strategy.assetId);
    if (!strategy) { asset = { id: id('a'), version: 0, cloudVersion: null, cloudStatus: 'local', status: 'confirmed', category: '战略方案', audience: '仅本地', revisions: [], history: [] }; D.state.assets.unshift(asset); strategy = { id: id('s'), version: 0, assetId: asset.id, history: [], status: 'adopted' }; D.state.strategies.unshift(strategy); }
    const reason = String(form.get('reason') || '').trim(); strategy.version++; Object.assign(strategy, { title, period: String(form.get('period')), owner: String(form.get('owner')), summary: content.split('\n')[0] });
    strategy.history.unshift({ version: strategy.version, date: date(), reason });
    Object.assign(asset, { title, version: strategy.version, previousContent: asset.content, content, summary: strategy.summary, source: String(form.get('source') || '外部已确认方案'), owner: strategy.owner, updated: '刚刚' });
    asset.revisions.unshift({ version: asset.version, title: asset.title, category: asset.category, content, summary: asset.summary, source: asset.source, owner: asset.owner, confirmedAt: date(), reason }); asset.history.unshift(`v${asset.version} · ${reason} · 本地已确认`);
    D.activity(`接收了「${title}」战略 v${strategy.version}`); D.closeModal(); D.commit('已接收确认方案，云端发布另行记录。');
  };
  D.actions['management-strategy-history'] = el => {
    prepare(); const strategy = D.state.strategies.find(item => item.id === el.dataset.id); if (!strategy) return;
    D.showDetail('战略版本记录', `<div class="asset-detail-head"><span class="asset-category">${h(strategy.period)}</span><h2>${h(strategy.title)}</h2></div><div class="timeline asset-version-timeline">${strategy.history.map(item => `<div class="asset-timeline-item"><span class="asset-timeline-dot"></span><div><div class="row between"><strong>战略 v${item.version} ${item.version === strategy.version ? '· 当前采用' : ''}</strong><button class="btn btn-quiet btn-small" data-action="asset-open" data-id="${h(strategy.assetId)}" data-version="${item.version}">查看准确正文</button></div><p>${h(item.reason)}</p><span class="small muted">${h(item.date)}</span></div></div>`).join('')}</div><div class="callout callout-purple">修订方案会形成新版本；历史引用和云端已发布版本分别保留。</div>`);
  };
  function receiveGoal(goal) {
    D.openModal({ title: goal ? '接收已确认目标新版本' : '接收已确认目标', description: '记录外部已确认的目标、责任与口径；目标的测算和拆解可在外部完成。', form: 'management-save-goal', submitLabel: goal ? `保存目标 v${goal.version + 1}` : '接收确认目标', body: `<input type="hidden" name="id" value="${h(goal?.id || '')}"><div class="form-grid">${field('title', '目标名称', goal?.title || '', { required: true, full: true })}${field('target', '确认目标值', goal?.target ?? '', { type: 'number', step: 'any', required: true })}${field('unit', '单位', goal?.unit || '%', { required: true })}${field('period', '期间', goal?.period || '2026 Q4', { required: true })}${field('owner', '负责人', goal?.owner || '林悦', { required: true })}<div class="field asset-field-full"><label for="asset-goal-strategy">关联战略（可选）</label><select id="asset-goal-strategy" name="strategyId"><option value="">暂不关联战略</option>${D.state.strategies.map(item => `<option value="${h(item.id)}" ${goal?.strategyId === item.id ? 'selected' : ''}>${h(item.title)} · v${item.version}</option>`).join('')}</select></div>${field('source', '确认依据与来源', goal?.source || '', { required: true, full: true })}${field('note', '适用口径与修改说明', goal?.note || '', { textarea: true, rows: 3, full: true })}</div><label class="asset-confirm-check"><input type="checkbox" name="confirmed" required>该目标已确认，可作为当前管理依据</label>` });
  }
  D.actions['management-receive-goal'] = () => receiveGoal();
  D.actions['management-revise-goal'] = el => receiveGoal(D.state.goals.find(item => item.id === el.dataset.id));
  D.forms['management-save-goal'] = form => {
    prepare(); const title = String(form.get('title') || '').trim(), target = finite(form.get('target')); if (!form.get('confirmed') || !title || target === null) return D.error('请填写有效目标并确认其已在外部确认。');
    let goal = D.state.goals.find(item => item.id === form.get('id')); if (!goal) { goal = { id: id('g'), version: 0, current: null, baseline: null, observations: [], history: [] }; D.state.goals.unshift(goal); }
    goal.version++; Object.assign(goal, { title, target, unit: String(form.get('unit')), period: String(form.get('period')), owner: String(form.get('owner')), strategyId: form.get('strategyId') || null, source: String(form.get('source')), note: String(form.get('note')) });
    goal.history.unshift({ version: goal.version, title, target, unit: goal.unit, period: goal.period, owner: goal.owner, source: goal.source, reason: goal.note || '接收已确认目标', date: date() });
    D.activity(`接收了「${title}」目标 v${goal.version}`); D.ui.managementTab = 'goals'; D.closeModal(); D.commit('目标已接收，原有 Case 和任务保持各自进展。');
  };
  D.actions['management-observe-goal'] = el => {
    const goal = D.state.goals.find(item => item.id === el.dataset.id); if (!goal) return;
    D.openModal({ title: '记录目标实绩', description: `${goal.title} · 对照已确认目标 v${goal.version}，保留实绩来源。`, form: 'management-save-observation', submitLabel: '保存跟进记录', body: `<input name="id" type="hidden" value="${h(goal.id)}"><div class="form-grid">${field('value', `实绩（${goal.unit}）`, goal.current, { type: 'number', step: 'any', required: true })}${field('date', '截至日期', date(), { type: 'date', required: true })}${field('source', '实绩来源', '', { required: true, full: true })}${field('note', '口径与观察说明', goal.note, { textarea: true, rows: 3, full: true })}</div><p class="form-hint">本次记录不改变确认目标，也不自动关闭 Case 或验收任务。</p>` });
  };
  D.forms['management-save-observation'] = form => {
    prepare(); const goal = D.state.goals.find(item => item.id === form.get('id')), value = finite(form.get('value')); if (!goal || value === null) return D.error('请输入有效实绩。');
    const observation = { value, source: String(form.get('source')), note: String(form.get('note')), date: String(form.get('date')), goalVersion: goal.version, target: goal.target, unit: goal.unit, period: goal.period };
    goal.observations.unshift(observation); goal.current = value; goal.source = observation.source; goal.note = observation.note;
    D.activity(`记录了「${goal.title}」的实绩 ${value}${goal.unit}`); D.closeModal(); D.commit('已保存实绩与来源，业务结果继续观察。');
  };
  D.actions['management-goal-history'] = el => {
    prepare(); const goal = D.state.goals.find(item => item.id === el.dataset.id); if (!goal) return;
    D.showDetail('目标版本与跟进', `<div class="asset-detail-head"><h2>${h(goal.title)}</h2><p class="muted">${h(goal.period)} · ${h(goal.owner)}</p></div><h3 class="section-title">已确认目标版本</h3>${goal.history.map(item => `<div class="asset-history-card"><div class="row between"><strong>v${item.version} · ${number(item.target)}${h(item.unit)}</strong><span class="small muted">${h(item.date)}</span></div><p>${h(item.reason)}</p><p class="small muted">${h(item.source)}</p></div>`).join('')}<h3 class="section-title asset-section-space">实绩跟进</h3>${goal.observations.map(item => `<div class="asset-history-card"><div class="row between"><strong>${number(item.value)}${h(item.unit || goal.unit)}</strong><span class="small muted">${h(item.date)}</span></div><p>${h(item.source)}</p><p class="small muted">${h(item.note)}${item.goalVersion ? ` · 对照目标 v${item.goalVersion}` : ''}</p></div>`).join('')}<button class="btn btn-primary" data-action="management-observe-goal" data-id="${h(goal.id)}">记录新实绩</button>`);
  };
  D.actions['management-link-goal'] = el => {
    const goal=D.state.goals.find(g=>g.id===el.dataset.id&&D.inHomeWorkspace(g));if(!goal)return D.error('当前目标暂不可读。');
    const cases=D.state.cases.filter(c=>D.cReadState(c.id).status==='ready');
    D.showDetail('按 Case 调整主目标',`<p class="doc-copy">当前目标：${h(goal.title)} · v${h(goal.version)}。主目标在每个 Case 中按准确版本单独确认，其他关联保持原记录。</p>${cases.length?cases.map(c=>`<div class="list-row"><div><strong>${h(c.title)}</strong><p class="small muted">${h(c.code)} · ${c.goalId===goal.id?'关联此目标 v'+h(c.goalVersion??'未知'):'未关联此目标'} · ${c.status==='closed'?'已结束，需重开才能调整':'可以进入事项选择准确版本'}</p></div><button class="btn btn-secondary btn-small" data-action="management-case-goal" data-id="${h(c.id)}">${c.status==='closed'?'查看Case':'到Case调整'}</button></div>`).join(''):'<p class="muted">当前空间暂无可读Case。</p>'}<p class="form-hint">此目录只读，不批量改写关联，也不改变目标定义或实绩。</p>`);
  };
  D.actions['management-case-goal']=el=>{const c=D.cCase(el.dataset.id);if(!c)return D.error('当前事项暂不可读。');D.ui.detail=null;D.go('case/'+c.id,{view:{caseTab:'overview'},after:()=>{if(D.cWritable(c,'core'))D.actions['link-case-goal']({dataset:{id:c.id}});}});};
  D.forms['management-save-goal-links'] = () => D.error('这份旧批量关联表单已失效。请到对应Case按准确版本调整主目标；本次未修改任何关联。');

  function receiveAsset(asset) {
    prepare();
    D.openModal({ title: asset ? '接收已确认知识新版本' : '接收已确认知识', description: '完整知识保存在本地。接收后可另行选择发布版本与对外范围。', form: 'asset-save', submitLabel: asset ? `保存本地 v${asset.version + 1}` : '接收知识', wide: true, body: `<input type="hidden" name="id" value="${h(asset?.id || '')}"><div class="form-grid">${field('title', '知识名称', asset?.title || '', { required: true, full: true })}<div class="field"><label for="asset-category-select">分类</label><select id="asset-category-select" name="category">${['业务背景', '指标口径', '业务规则', '战略方案', '历史经验'].map(value => option(value, asset?.category || '业务背景')).join('')}</select></div>${field('owner', '确认负责人', asset?.owner || '陈可', { required: true })}${field('source', '来源', asset?.source || '', { full: true, required: true })}${field('content', '已确认正文', asset?.content || '', { textarea: true, rows: 8, required: true, full: true })}${field('reason', '接收或修改说明', '', { full: true, required: true })}</div><label class="asset-confirm-check"><input type="checkbox" name="confirmed" required>已确认该内容及其适用范围</label>` });
  }
  D.actions['asset-receive'] = () => receiveAsset();
  D.actions['asset-revise'] = el => receiveAsset(D.findAsset(el.dataset.id));
  D.forms['asset-save'] = form => {
    prepare(); const title = String(form.get('title') || '').trim(), content = String(form.get('content') || '').trim(); if (!form.get('confirmed') || !title || !content) return D.error('请补齐知识内容并确认。');
    let asset = D.findAsset(form.get('id')); if (!asset) { asset = { id: id('a'), version: 0, cloudVersion: null, cloudStatus: 'local', audience: '仅本地', revisions: [], history: [] }; D.state.assets.unshift(asset); }
    const reason = String(form.get('reason')); asset.version++; Object.assign(asset, { title, category: String(form.get('category')), owner: String(form.get('owner')), source: String(form.get('source')), previousContent: asset.content, content, summary: content.split('\n')[0].slice(0, 95), updated: '刚刚', status: 'confirmed' });
    asset.revisions.unshift({ version: asset.version, title: asset.title, category: asset.category, content, summary: asset.summary, source: asset.source, owner: asset.owner, confirmedAt: date(), reason }); asset.history.unshift(`v${asset.version} · ${reason} · 本地已确认`);
    const strategy = D.state.strategies.find(item => item.assetId === asset.id); if (strategy) { strategy.version = asset.version; strategy.title = asset.title; strategy.summary = asset.summary; strategy.owner = asset.owner; strategy.history.unshift({ version: asset.version, reason, date: date() }); }
    D.activity(`接收了「${title}」本地 v${asset.version}`); D.closeModal(); D.commit('已保存本地确认版，云端版本和原任务引用保持各自记录。');
  };
  D.actions['asset-publish'] = el => {
    prepare(); const asset = D.findAsset(el.dataset.id); if (!asset) return;
    D.openModal({ title: '发布选定知识版本', description: '仅将本次选定的准确版本和来源提供到云端，供获准协作者读取。', form: 'asset-confirm-publish', submitLabel: D.state.settings.offline ? '保存待同步发布' : '模拟发布并确认', body: `<input type="hidden" name="id" value="${h(asset.id)}"><div class="asset-publish-summary"><span class="asset-file-icon">${D.icon('file', 21)}</span><div><strong>${h(asset.title)}</strong><p class="small muted">${h(cloudDescription(asset))}</p></div></div><div class="form-grid"><div class="field"><label for="asset-publish-version">准确版本</label><select id="asset-publish-version" name="version">${asset.revisions.slice().sort((a, b) => b.version - a.version).map(item => `<option value="${item.version}">本地已确认 v${item.version}${item.version === asset.version ? ' · 最新' : ''}</option>`).join('')}</select></div><div class="field"><label for="asset-publish-audience">发布范围</label><select id="asset-publish-audience" name="audience">${['获准协作者', '指定项目协作者', '仅指定执行者'].map(value => option(value, asset.cloudAudience || '获准协作者')).join('')}</select></div>${field('audienceNote', '范围说明（可选）', asset.cloudAudienceNote || '', { full: true, hint: '演示授权范围，例如指定项目或执行者名称。' })}</div><div class="callout ${D.state.settings.offline ? 'callout-amber' : 'callout-purple'}">${D.state.settings.offline ? '当前离线。保存后状态为待同步；云端仍提供此前确认版本。' : '演示将返回云端接收确认，再更新云端提供版本。已有任务引用不会自动升级。'}</div>` });
  };
  function applyCloud(asset, pending) {
    const releases = cloudReleases(asset);
    if (pending.kind === 'publish') {
      const saved = releases.find(item => item.version === pending.version);
      const release = { version: pending.version, title: pending.title, summary: pending.summary, category: pending.category, content: pending.content, source: pending.source, audience: pending.audience, audienceNote: pending.audienceNote, active: true, confirmedAt: date() };
      if (saved) Object.assign(saved, release); else releases.push(release);
      asset.cloudVersion = pending.version; asset.cloudContent = pending.content; asset.cloudAudience = pending.audience; asset.cloudAudienceNote = pending.audienceNote; asset.audience = pending.audience; asset.cloudStatus = 'published';
      asset.history.unshift(`v${pending.version} · 云端已确认发布 · ${pending.audience} · ${date()}`);
    } else {
      releases.forEach(release => { release.active = false; release.withdrawnAt = date(); });
      asset.cloudLastVersion = asset.cloudVersion; asset.cloudVersion = null; asset.cloudContent = null; asset.cloudAudience = null; asset.cloudStatus = 'withdrawn';
      asset.history.unshift(`原云端 v${asset.cloudLastVersion} · 已收到撤回确认 · ${date()}`);
    }
    asset.cloudAckAt = date(); delete asset.pendingPublication;
  }
  D.forms['asset-confirm-publish'] = form => {
    prepare(); const asset = D.findAsset(form.get('id')); if (!asset) return;
    const rev = revision(asset, form.get('version')); if (!rev) return D.error('所选准确版本已不可读，请重新选择。');
    const pending = { kind: 'publish', version: rev.version, title: rev.title || (rev.version === asset.version ? asset.title : undefined), summary: rev.title ? rev.summary : (rev.content || '').split('\n')[0], category: rev.category || (rev.version === asset.version ? asset.category : undefined), content: rev.content, source: rev.source, audience: String(form.get('audience')), audienceNote: String(form.get('audienceNote') || ''), createdAt: date() };
    if (D.state.settings.offline) { asset.pendingPublication = pending; asset.cloudStatus = 'pending'; asset.history.unshift(`v${rev.version} · 发布意图已保存在本地，待云端确认`); }
    else applyCloud(asset, pending);
    D.activity(`${D.state.settings.offline ? '保存待同步发布' : '云端确认发布'}「${asset.title}」v${rev.version}`); D.closeModal(); D.commit(D.state.settings.offline ? '发布待同步；云端提供版本尚未改变。' : '已模拟收到云端确认，发布版本已更新。');
  };
  D.actions['asset-withdraw'] = el => {
    const asset = D.findAsset(el.dataset.id); if (!asset?.cloudVersion) return D.error('该资产没有云端生效版本。');
    D.openModal({ title: '撤回云端知识', description: `撤回「${asset.title}」云端 v${asset.cloudVersion} 的外部读取。本地知识与历史引用保留。`, form: 'asset-confirm-withdraw', submitLabel: D.state.settings.offline ? '保存撤回待同步' : '模拟撤回并确认', body: `<input type="hidden" name="id" value="${h(asset.id)}"><div class="callout ${D.state.settings.offline ? 'callout-amber' : 'callout-purple'}">${D.state.settings.offline ? '当前离线。撤回只能先保存在本地，收到云端确认前，外部仍可能读取原发布版。' : '演示将收到云端撤回确认，再停止提供此知识。'}</div>` });
  };
  D.forms['asset-confirm-withdraw'] = form => {
    const asset = D.findAsset(form.get('id')); if (!asset?.cloudVersion) return D.error('没有可撤回的云端版本。');
    const pending = { kind: 'withdraw', version: asset.cloudVersion, createdAt: date() };
    if (D.state.settings.offline) { asset.pendingPublication = pending; asset.cloudStatus = 'pending'; asset.history.unshift(`云端 v${asset.cloudVersion} · 撤回待同步，尚未停止提供`); } else applyCloud(asset, pending);
    D.activity(`${D.state.settings.offline ? '保存撤回意图' : '云端确认撤回'}「${asset.title}」`); D.closeModal(); D.commit(D.state.settings.offline ? '撤回待同步，云端原版本仍可能被读取。' : '已模拟收到撤回确认，云端停止提供。');
  };
  D.actions['asset-sync'] = el => {
    const asset = D.findAsset(el.dataset.id); if (!asset?.pendingPublication) return D.error('该资产没有待同步操作。');
    if (D.state.settings.offline) { D.ui.settingsTab = 'cloud'; D.go('settings',{view:{settingsTab:'cloud'}}); return D.error('当前仍为离线，请先恢复演示连接再核对。'); }
    const kind = asset.pendingPublication.kind; applyCloud(asset, asset.pendingPublication); D.ui.detail = null; D.activity(`云端确认了「${asset.title}」的${kind === 'withdraw' ? '撤回' : '发布'}`); D.commit('已模拟核对云端回执，状态已更新。');
  };
  D.actions['asset-sync-all'] = () => {
    if (D.state.settings.offline) { D.ui.settingsTab = 'cloud'; D.go('settings',{view:{settingsTab:'cloud'}}); return D.error('当前离线，恢复演示连接后才能核对同步。'); }
    const pending = D.state.assets.filter(asset => asset.pendingPublication); pending.forEach(asset => applyCloud(asset, asset.pendingPublication)); D.ui.detail = null; D.activity(`云端确认了 ${pending.length} 项知识发布或撤回`); D.commit(`已模拟核对 ${pending.length} 项云端回执。`);
  };
  D.actions['asset-cancel-pending'] = el => { const asset = D.findAsset(el.dataset.id); if (!asset?.pendingPublication) return; delete asset.pendingPublication; asset.cloudStatus = asset.cloudVersion ? 'published' : asset.cloudLastVersion ? 'withdrawn' : 'local'; asset.history.unshift('取消本地待同步意图；云端既有状态保持'); D.ui.detail = null; D.commit('已取消尚未同步的本地意图。'); };
  D.forms['asset-search'] = form => { D.ui.assetQuery = String(form.get('query') || '').trim(); D.render(); };
  D.forms['setting-model'] = form => { D.state.settings.modelName = String(form.get('modelName') || '').trim(); D.state.settings.provider = String(form.get('provider') || '').trim(); D.commit('演示模型配置已保存，不调用真实模型。'); };
  D.forms['setting-collaboration'] = form => { D.state.settings.preferredExecutor = String(form.get('preferredExecutor') || '').trim(); D.state.settings.handoffChannel = String(form.get('handoffChannel')); D.commit('已保存协作偏好，不会自动外发任务。'); };
  D.actions['setting-open-assistant'] = () => D.openAssistant('帮我把业务意图整理成一份清楚、可验收的任务说明书。');
  D.actions['setting-toggle-offline'] = () => { D.state.settings.offline = !D.state.settings.offline; D.commit(D.state.settings.offline ? '已切换演示离线；云端既有版本保持。' : '演示连接恢复；待同步操作仍需核对云端确认。'); };
})(window.Demo);
