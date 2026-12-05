(function (D) {
  'use strict';
  const h = D.h, icon = D.icon, originalTask = D.views.task;
  const states = ['draft', 'ready', 'queued', 'running', 'review', 'changes', 'done', 'terminated'];
  const changedTime = task => { const value = D.tChangedAt(task); return D.tTime(typeof value === 'number' ? value > 0 ? new Date(value).toISOString() : null : value); };
  const owner = value => value && value !== '待定' ? value : '待指定';
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value.replaceAll('-', '/') : value ? '原日期待核对' : '未指定日期';
  const btn = (label, action, id = '', style = 'secondary', attrs = '') => `<button class="btn btn-${style} btn-small" data-action="${action}" data-id="${h(id)}" ${attrs}>${label}</button>`;
  const statusBadge = task => `<span class="badge badge-${({ draft: 'gray', ready: 'gray', queued: 'blue', running: 'purple', review: 'amber', changes: 'amber', done: 'green', terminated: 'gray' })[task.status] || 'amber'}"><i></i>${h(D.tStatus(task))}</span>`;
  D.tStatusBadge = statusBadge;
  const priority = task => `<span class="tt-priority tt-priority-${h(D.tPriority(task))}"><i></i>${h(D.tPriorityLabel(task))}</span>`;
  const isOverdue = task => !D.tEnded(task) && /^\d{4}-\d{2}-\d{2}$/.test(task.due || '') && Date.parse(task.due + 'T23:59:59+08:00') < Date.now();
  function empty(title, description, actions = '', symbol = 'tasks') {
    return `<div class="tt-empty"><span>${icon(symbol, 24)}</span><h3>${h(title)}</h3><p>${h(description)}</p>${actions ? `<div class="tt-empty-actions">${actions}</div>` : ''}</div>`;
  }
  function sourceLabel(task, mode = 'compact') {
    const source = D.tSource(task), caseId = task.caseId, projectId = task.projectId;
    const caseLine = source.case ? `<button data-go="case/${h(caseId)}">${h(source.case.title)}</button>` : `<span class="is-unknown">${source.caseState.status === 'missing' ? '原 Case 不存在' : source.caseState.status === 'foreign' ? '原 Case 不在当前空间' : '原 Case 暂不可读'}${caseId ? ' · ' + h(caseId) : ''}</span>`;
    const projectLine = !projectId ? '<span class="tt-direct">Case 直属</span>' : source.project ? `<button data-go="project/${h(projectId)}">${h(source.project.title)}</button>` : `<span class="is-unknown">${source.anomaly ? '项目归属待核对' : source.projectState?.status === 'missing' ? '原项目不存在' : source.projectState?.status === 'foreign' ? '原项目不在当前空间' : '原项目暂不可读'} · ${h(projectId)}</span>`;
    return mode === 'full' ? `<div class="tt-source-full"><div><span>主 Case</span>${caseLine}${source.case ? D.badge(source.case.status) : ''}</div><div><span>所属项目</span>${projectLine}${source.project ? D.pStatusBadge(source.project) : ''}</div></div>` : `<div class="tt-source-lines"><span>${icon('cases', 11)}${caseLine}</span><span>${icon(projectId ? 'folder' : 'link', 11)}${projectLine}</span></div>`;
  }
  function clues(task) {
    return !D.tHanded(task) && D.tHasExternalClues(task) ? '<span class="tt-clue">外部线索 · 交接待核对</span>' : '';
  }
  function needs(task) {
    const reminders = D.tNeeds(task), pending = D.tPending(task), flags = [];
    if (isOverdue(task)) flags.push('<span class="tt-flag is-overdue">已逾期</span>');
    if (reminders.some(item => item.type === 'clarification')) flags.push('<span class="tt-flag">待澄清</span>');
    if (reminders.some(item => item.type === 'blocked' && item.source?.kind !== 'supplement')) flags.push('<span class="tt-flag">有阻塞待核对</span>');
    return `<div class="tt-needs">${reminders.length ? `<button data-action="t-needs" data-id="${h(task.id)}">${reminders.length} 条需我处理${icon('chevron', 11)}</button>` : '<span class="tt-no-needs">暂无可见需我提醒</span>'}${pending.length ? `<button class="tt-new-events" data-action="t-open-progress" data-id="${h(task.id)}">${pending.length} 条新进展</button>` : ''}${flags.length ? `<div class="tt-task-flags">${flags.join('')}</div>` : ''}</div>`;
  }
  function taskTable(rows) {
    return `<section class="card table-wrap tt-directory-table"><table class="data-table"><thead><tr><th>任务与来源</th><th>管理状态</th><th class="hide-mobile">负责人／外部执行者</th><th class="hide-mobile">优先级／期望日期</th><th>待处理</th><th><span class="sr-only">打开</span></th></tr></thead><tbody>${rows.map(task => `<tr data-task-id="${h(task.id)}" data-status="${h(task.status)}"><td><button class="task-title" data-go="task/${h(task.id)}">${h(task.title)}</button><span class="tt-code">${h(task.code)}</span>${sourceLabel(task)}<div class="tt-mobile-meta"><span>负责人 ${h(owner(task.owner))}</span><span>执行者 ${h(task.executor || '未指定')}</span>${priority(task)}<span>${h(date(task.due))}</span></div></td><td>${statusBadge(task)}${!states.includes(task.status) ? `<span class="tt-old-status">原状态：${h(task.status || '未记录')}</span>` : ''}${clues(task)}</td><td class="hide-mobile"><div class="tt-role-cell"><span><small>负责人</small>${h(owner(task.owner))}</span><span><small>外部执行者</small>${h(task.executor || '尚未指定')}</span></div></td><td class="hide-mobile"><div class="tt-plan-cell">${priority(task)}<span>${h(date(task.due))}</span></div></td><td>${needs(task)}</td><td><button class="icon-btn" data-go="task/${h(task.id)}" aria-label="打开任务 ${h(task.title)}">${icon('chevron', 15)}</button></td></tr>`).join('')}</tbody></table></section>`;
  }
  function kanban(rows) {
    const groups = [['preparing', '准备中', ['draft', 'ready']], ['queued', '待承接', ['queued']], ['running', '外部执行中', ['running']], ['review', '待验收', ['review']], ['changes', '需补充', ['changes']], ['ended', '已结束', ['done', 'terminated']]];
    if (rows.some(task => !states.includes(task.status))) groups.push(['unknown', '待核对', []]);
    return `<div class="tt-kanban" aria-label="任务看板，无拖拽状态变更">${groups.map(([key, title, members]) => {
      const tasks = rows.filter(task => key === 'unknown' ? !states.includes(task.status) : members.includes(task.status));
      return `<section class="tt-kanban-column" data-status="${key}"><div class="tt-kanban-heading"><h2>${title}</h2><span>${tasks.length} 项</span></div>${tasks.length ? tasks.map(task => `<article class="card tt-kanban-card" data-task-id="${h(task.id)}" data-status="${h(task.status)}"><div class="tt-card-labels">${statusBadge(task)}${priority(task)}</div><span class="tt-code">${h(task.code)}</span><h3><button data-go="task/${h(task.id)}">${h(task.title)}</button></h3>${!states.includes(task.status) ? `<p class="tt-old-status">原状态：${h(task.status || '未记录')}</p>` : ''}${clues(task)}${sourceLabel(task)}<div class="tt-kanban-roles"><span>负责人 <strong>${h(owner(task.owner))}</strong></span><span>外部执行者 <strong>${h(task.executor || '尚未指定')}</strong></span></div><p class="tt-kanban-due">期望日期 ${h(date(task.due))}</p>${needs(task)}</article>`).join('') : '<div class="tt-column-empty">当前查询无此状态任务</div>'}</section>`;
    }).join('')}</div>`;
  }
  function filterOptions(directory) {
    const cases = new Map(), projects = new Map(), prefs = directory.prefs;
    for (const item of D.state.cases) { const read = D.cReadState(item.id); if (read.status === 'ready') cases.set(item.id, { id: item.id, title: read.item.title }); }
    for (const task of directory.all) {
      const source = D.tSource(task);
      if (task.caseId && !cases.has(task.caseId)) cases.set(task.caseId, { id: task.caseId, title: '原 Case ' + task.caseId + ' · 待核对' });
      if (task.projectId && (!prefs.caseId || task.caseId === prefs.caseId) && !source.project && !projects.has(task.projectId)) projects.set(task.projectId, { id: task.projectId, title: '原项目 ' + task.projectId + ' · 待核对' });
    }
    for (const item of D.state.projects) { const read = D.pReadState(item.id); if (read.status === 'ready' && (!prefs.caseId || read.item.caseId === prefs.caseId)) projects.set(item.id, { id: item.id, title: read.item.title }); }
    if (prefs.caseId && !cases.has(prefs.caseId)) cases.set(prefs.caseId, { id: prefs.caseId, title: '原筛选 Case · 待核对' });
    if (prefs.projectId && prefs.projectId !== 'direct' && !projects.has(prefs.projectId)) projects.set(prefs.projectId, { id: prefs.projectId, title: '原筛选项目 · 待核对' });
    return { cases: [...cases.values()], projects: [...projects.values()] };
  }
  function filters(directory) {
    const prefs = directory.prefs, options = filterOptions(directory), expanded = D.ui.taskFiltersExpanded == null ? Boolean(prefs.caseId || prefs.projectId || prefs.person) : D.ui.taskFiltersExpanded;
    const statusOptions = [['unfinished', '全部未结束'], ['all', '全部状态'], ['collaborating', '外部协作中'], ...states.map(value => [value, D.tStatus(value)]), ['unknown', '旧状态待核对']];
    return `<section class="card tt-query"><div class="tt-query-toolbar"><form class="search-field tt-search" data-form="task-search">${icon('search', 16)}<input name="query" type="search" aria-label="搜索任务" value="${h(prefs.query || '')}" placeholder="名称、编号、摘要、人员或来源…"><button class="icon-btn" type="submit" aria-label="提交任务搜索">${icon('arrow', 14)}</button></form><div class="tt-query-tools"><label class="tt-sort"><span>排序</span><select data-t-sort aria-label="任务排序">${[['recent', '最近业务变化'], ['due', '期望日期'], ['priority', '管理优先级'], ['title', '名称']].map(([value, label]) => `<option value="${value}" ${prefs.sort === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><div class="cc-view-switch" role="group" aria-label="任务排列">${[['list', 'list', '列表'], ['kanban', 'grid', '看板']].map(([value, symbol, label]) => `<button class="icon-btn ${prefs.view === value ? 'active' : ''}" data-action="t-view" data-value="${value}" aria-label="任务${label}" aria-pressed="${prefs.view === value}">${icon(symbol, 16)}</button>`).join('')}</div></div></div><div class="tt-primary-filters"><div class="tt-scope" role="group" aria-label="任务责任范围">${[['all', '全部'], ['mine', '我负责'], ['needs', '需我处理']].map(([value, label]) => `<button class="${prefs.scope === value ? 'active' : ''}" data-action="t-scope" data-value="${value}" aria-pressed="${prefs.scope === value}">${label}</button>`).join('')}</div><label class="tt-status-select"><span class="sr-only">任务状态</span><select data-t-filter aria-label="任务状态">${statusOptions.map(([value, label]) => `<option value="${value}" ${prefs.filter === value ? 'selected' : ''}>${h(label)}</option>`).join('')}</select></label><button class="tt-more-filters ${expanded ? 'active' : ''}" data-action="t-expand-filters" aria-expanded="${expanded}">${icon('settings', 13)}来源与人员${icon('down', 11)}</button>${directory.hasFilters ? '<button class="tt-clear" data-action="t-clear">清除筛选</button>' : ''}</div>${expanded ? `<div class="tt-extra-filters"><label><span>来源 Case</span><select data-t-case aria-label="按 Case 筛选"><option value="">全部 Case</option>${options.cases.map(item => `<option value="${h(item.id)}" ${prefs.caseId === item.id ? 'selected' : ''}>${h(item.title)}</option>`).join('')}</select></label><label><span>所属项目</span><select data-t-project aria-label="按项目筛选"><option value="">全部项目与直属任务</option><option value="direct" ${prefs.projectId === 'direct' ? 'selected' : ''}>Case 直属（无项目）</option>${options.projects.map(item => `<option value="${h(item.id)}" ${prefs.projectId === item.id ? 'selected' : ''}>${h(item.title)}</option>`).join('')}</select></label><form data-form="t-person-filter"><label><span>负责人或执行者</span><input name="person" aria-label="筛选负责人或执行者" value="${h(prefs.person || '')}" placeholder="输入名称"></label><button class="btn btn-secondary btn-small" type="submit">筛选</button></form></div>` : ''}</section>`;
  }
  D.views.tasks = function () {
    const directory = D.tDirectory(), counts = directory.counts, prefs = directory.prefs;
    const metricData = [['all', '全部任务', counts.all, 'tasks'], ['ready', '待外发', counts.ready, 'send'], ['collaborating', '外部协作中', counts.collaborating, 'globe'], ['review', '待验收', counts.review, 'check']];
    let content;
    if (directory.localError) content = `<section class="card tt-local-error">${empty('本地任务暂不可读', '数量与当前结果暂不可得。已保存筛选和原有记录保留，读取失败不表示没有任务。', btn('重试本地读取', 't-retry', '', 'primary', 'data-kind="local"'), 'help')}</section>`;
    else if (directory.rows.length) content = prefs.view === 'kanban' ? kanban(directory.rows) : taskTable(directory.rows);
    else if (directory.isNew) content = `<section class="card">${empty('从一项需要交接的工作开始', '先记录任务名称和明确的来源 Case，其余内容可以逐步完善。项目、目标和模型不是额外门槛。', '<button class="btn btn-primary btn-small" data-action="new-task">新建任务</button>', 'tasks')}</section>`;
    else if (prefs.scope === 'needs') content = `<section class="card">${empty('当前范围无需我处理', directory.remoteError ? '当前没有可见的本地提醒，远端本次读取失败；不能据此判断没有新的外部事项。' : '此查询没有对应的可见未解决提醒。已读不等于解决，稍后和隐藏继续沿用个人设置。', '<button class="btn btn-secondary btn-small" data-action="t-scope" data-value="all">查看全部任务范围</button>' + '<button class="btn btn-quiet btn-small" data-action="notifications">查看待处理中心</button>', 'check')}</section>`;
    else if (!directory.base.length && directory.market) content = `<section class="card">${empty('此视图尚无外部协作任务', '待外发任务与已有交接历史的任务会出现在这里。出现在本视图不会自动对外发布。', '<button class="btn btn-secondary btn-small" data-action="t-tab" data-value="all">查看全部任务</button>')}</section>`;
    else content = `<section class="card">${empty('没有符合当前条件的任务', '调整状态、来源、人员或关键词。清除筛选不会改变任务和个人提醒设置。', '<button class="btn btn-secondary btn-small" data-action="t-clear">清除当前视图筛选</button>', 'search')}</section>`;
    const allCount = directory.localError ? '—' : directory.all.length, marketCount = directory.localError ? '—' : directory.marketCount;
    return `<div class="tt-center" id="t-task-center"><header class="page-heading tt-center-heading"><div><p class="eyebrow">任务管理</p><h1 class="page-title">任务中心</h1><p class="page-description">记录要交接的工作，管理责任、进展与准确依据。</p></div><div class="page-actions"><button class="btn btn-primary" data-action="new-task">${icon('plus', 16)}新建任务</button><button class="btn btn-secondary tt-center-assistant" data-action="assistant" aria-label="打开任务中心 AI 助手">${icon('sparkle', 15)}AI 助手</button></div></header><section class="tt-metrics" aria-label="当前空间任务概览">${metricData.map(([value, label, count, symbol]) => `<button class="card tt-metric" data-action="t-metric" data-value="${value}"><span class="tt-metric-title">${h(label)}${icon(symbol, 16)}</span><span class="tt-metric-value"><strong>${directory.localError ? '—' : count}</strong><small>${directory.localError ? '暂不可得' : '项任务'}</small></span><span class="tt-metric-hint">当前空间 · 点击查看${icon('arrow', 12)}</span></button>`).join('')}</section><div class="tt-freshness"><span>${icon('clock', 13)}${directory.localError ? '本地管理记录暂不可读' : '本地管理状态按已保存记录展示'}</span><span>${directory.offline ? '当前离线 · 外部信息为最后已知快照' : directory.remoteError ? '外部本次读取失败 · 最后快照保留' : '外部新进展需明确接收，不等于实时执行状态'}</span></div><div class="tabs tt-center-tabs" role="tablist" aria-label="任务视图"><button class="tab ${!directory.market ? 'active' : ''}" role="tab" aria-selected="${!directory.market}" data-action="t-tab" data-value="all">全部任务 <span>${allCount}</span></button><button class="tab ${directory.market ? 'active' : ''}" role="tab" aria-selected="${directory.market}" data-action="t-tab" data-value="market">任务市场 <span>${marketCount}</span></button></div>${directory.market ? '<div class="tt-market-note">' + icon('globe', 16) + '<span><strong>同一任务的外部协作视图</strong> · 待外发与已有交接历史在此回看；出现在此处不代表已发布、获授权或已被承接。</span></div>' : ''}${directory.remoteError ? `<div class="tt-remote-error" role="status">${icon('help', 16)}<div><strong>远端信息本次读取失败</strong><p>保留最后已知提醒与同步记录；本地任务仍可管理，不把读取失败当作没有新事项。</p></div>${btn('重试远端读取', 't-retry', '', 'secondary', 'data-kind="remote"')}</div>` : ''}${filters(directory)}<div class="tt-result-caption"><span>${directory.localError ? '当前查询数量暂不可得' : `本次查询 ${directory.rows.length} 项任务 · ${directory.needsCount} 项任务需我处理 / ${directory.reminderCount} 条可见提醒`}</span><span>视图条件独立记忆，不改变业务状态</span></div><div id="t-directory-results">${content}</div></div>`;
  };
  function externalState(task) {
    const external = D.tExternal?.(task);
    if (external) return `<div class="tt-external-state"><strong>${h(external.label || '外部最后已知信息待核对')}</strong><p>${h(external.note || '')}</p><small>${h(external.source || '已保存外部记录')} · ${h(D.tTime(external.at))}</small></div>`;
    return `<div class="tt-external-state"><strong>${D.tHanded(task) ? '已有交接记录，外部状态以接收事实为准' : D.tHasExternalClues(task) ? '保留外部线索，准确交接待核对' : '尚无已记录的外部交接'}</strong><p>此处不推定外部实时状态。</p><small>本地最后接收 ${h(D.tTime(task.lastPulled))}</small></div>`;
  }
  function freshness(task) {
    return `<div class="tt-local-external">${D.state.settings.offline || D.state.taskSimulation.remoteError || D.ui.inboxRefreshError ? `<p class="tt-snapshot-notice">${D.state.settings.offline ? '当前离线' : '远端本次读取失败'}，以下为最后已知记录，未推定外部实时状态。</p>` : ''}<div><span>本地管理状态</span>${statusBadge(task)}<small>最近业务变化 ${h(changedTime(task))}</small></div><div><span>外部最后已知</span>${externalState(task)}</div></div>`;
  }
  function properties(task, source) {
    const reminders = D.tNeeds(task), pending = D.tPending(task), deliveries = D.tPendingDeliveries(task), previousTask = task.followupOf && D.tTask(task.followupOf);
    return `<section class="card" id="t-task-properties"><div class="card-header"><h2 class="card-title">任务管理信息</h2>${btn('编辑', 't-edit', task.id, 'quiet')}</div><dl class="tt-properties"><div><dt>负责人</dt><dd>${h(owner(task.owner))}</dd></div><div><dt>外部执行者</dt><dd>${h(task.executor || '尚未指定')}${clues(task)}</dd></div><div><dt>管理优先级</dt><dd>${priority(task)}</dd></div><div><dt>期望日期</dt><dd>${h(date(task.due))}${isOverdue(task) ? '<span class="tt-flag is-overdue">已逾期 · 不改变状态</span>' : ''}</dd></div><div><dt>用途</dt><dd>${h(task.type || '未设置')}</dd></div><div><dt>创建人</dt><dd>${h(task.createdBy || '原记录未提供')}</dd></div><div><dt>创建时间</dt><dd>${h(D.tTime(task.createdAt))}</dd></div></dl><div class="tt-property-sources">${sourceLabel(task, 'full')}${source.caseState.status === 'unreadable' ? btn('重试原 Case', 'case-retry', task.caseId, 'quiet') : ''}${source.projectState?.status === 'unreadable' ? btn('重试原项目', 'p-retry', task.projectId, 'quiet') : source.project && D.pSectionState(source.project, 'tasks') === 'failed' ? btn('重试项目任务区', 'p-retry', task.projectId, 'quiet', 'data-section="tasks"') : ''}${task.followupOf ? `<div class="tt-followup-source"><span>关联原任务</span>${previousTask ? `<button data-go="task/${h(previousTask.id)}">${h(previousTask.title)} · ${h(previousTask.code)}</button>` : `<p>原任务 ${h(task.followupOf)} 暂不可读，原关联保留。</p>`}</div>` : ''}${D.tCanOrganize?.(task) ? btn('整理项目归属', 't-organize', task.id, 'quiet') : ''}</div><p class="tt-property-note">负责人管理本地计划，执行者由交接记录确定；属性修订不会追改外发约定。</p></section><section class="card tt-task-attention"><div class="card-header"><h2 class="card-title">本任务待处理</h2>${reminders.length ? btn('查看提醒', 't-needs', task.id, 'quiet') : ''}</div><div class="tt-attention-counts"><span><strong>${reminders.length}</strong> 条需我处理</span><span><strong>${pending.length}</strong> 条未接收进展</span><span><strong>${deliveries.length}</strong> 份已接收待验收交付</span></div><p>来源与待处理中心一致；已读、稍后和隐藏不改任务状态。</p></section><section class="card tt-task-status-card"><div class="card-body"><h3>状态与处理边界</h3><p>${task.status === 'draft' ? '这是已正式保存的待完善任务，区别于尚未提交的表单草稿。' : task.status === 'ready' ? '待外发表示基本准备；交接前仍需核对说明书与本次外发条件。' : task.status === 'terminated' ? '本地终止记录保留，不代表发生过外部停止确认。' : task.status === 'done' ? '已完成事实继续保留；新的需求准备关联后续任务。' : '状态由明确动作或已接收事实更新；查看、筛选与属性编辑不改变外部执行状态。'}</p>${D.tCanTerminate(task) ? btn('终止未交接任务', 't-terminate', task.id, 'quiet') : ''}${D.tCanRestore(task) ? btn('恢复到准备阶段', 't-restore', task.id) : ''}${task.status === 'done' ? btn('准备后续任务草稿', 't-followup', task.id) : ''}</div></section>`;
  }
  function processPreview(task) {
    const events = D.tHistory(task).slice(0, 3);
    return `<section class="card tt-process-preview" id="t-process-preview"><div class="card-header"><div><h2 class="card-title">任务过程</h2><p>创建、资料、归属和协作共用原任务记录</p></div>${btn('查看完整过程', 't-history', task.id, 'quiet')}</div>${events.length ? events.map(event => `<button class="tt-process-row" data-action="t-event" data-id="${h(task.id)}" data-event="${h(event.id)}"><span></span><div><strong>${h(event.text || '任务记录')}</strong><small>${h(event.actor || '原操作者未知')} · ${h(D.tTime(event.at))}${event.legacyTime ? ' · 原时间：' + h(event.legacyTime) : ''}</small></div>${icon('chevron', 12)}</button>`).join('') : '<div class="tt-small-empty">暂无可回读的任务过程记录，旧未知字段不补造。</div>'}</section>`;
  }
  D.views.task = function (id) {
    const task = D.tTask(id);
    if (!task) {
      const raw = D.findTask(id), foreign = raw && !D.homeTaskInSpace(raw);
      return `<section class="card">${empty(foreign ? '此任务不在当前空间' : '这项任务不存在或暂不可读', '原定位保留，请返回任务中心查看可读任务。不会创建替代任务或改挂来源。', '<button class="btn btn-secondary btn-small" data-go="tasks">返回任务中心</button>', 'help')}</section>`;
    }
    const source = D.tSource(task), template = document.createElement('template');
    template.innerHTML = originalTask(id);
    const page = template.content.querySelector('.tx-detail');
    if (!page) return originalTask(id);
    page.id = 't-task-detail'; page.dataset.id = task.id; page.classList.add('tt-task-detail');
    const ended = D.tEnded(task), newWork = D.tCanNewWork(task), requirementsReadable = D.tRequirementsReadable(task);
    const canDispatch = requirementsReadable && (D.tCanDispatch ? D.tCanDispatch(task) : !ended && (newWork || task.status === 'changes' && D.tHanded(task)));
    const header = page.querySelector('.tx-detail-heading');
    header.outerHTML = `<header class="page-heading tt-task-heading"><div><div class="tt-task-labels"><span class="eyebrow">${h(task.code)}</span>${statusBadge(task)}${priority(task)}${task.type ? `<span class="tt-task-type">${h(task.type)}</span>` : ''}</div><h1 class="page-title">${h(task.title)}</h1><p class="page-description">说明书 v${h(task.briefVersion || 1)} · 原任务记录持续保留</p>${task.summary ? `<p class="tt-task-summary">${h(task.summary)}</p>` : ''}<div class="tt-header-links"><button data-action="t-edit" data-id="${h(task.id)}">${icon('edit', 12)}编辑基本信息</button><button data-action="t-history" data-id="${h(task.id)}">${icon('clock', 12)}任务过程</button></div></div><div class="page-actions"><button class="btn btn-secondary" data-action="task-assistant" data-id="${h(task.id)}">${icon('sparkle', 15)}任务助手</button>${canDispatch && ['draft', 'ready', 'changes'].includes(task.status) ? `<button class="btn btn-primary" data-action="dispatch-task" data-id="${h(task.id)}">${icon('send', 15)}${task.status === 'changes' ? newWork ? '外发补充要求' : '原要求内补交' : '外发任务'}</button>` : task.status === 'review' && D.tPendingDeliveries(task).length ? '<button class="btn btn-primary" data-action="task-detail-tab" data-value="delivery">查看待验收交付</button>' : task.status === 'done' ? `<button class="btn btn-primary" data-action="t-followup" data-id="${h(task.id)}">${icon('plus', 15)}准备后续草稿</button>` : D.tCanRestore(task) ? `<button class="btn btn-primary" data-action="t-restore" data-id="${h(task.id)}">${icon('refresh', 15)}恢复准备</button>` : ''}</div></header>`;
    page.querySelector('.tx-task-sidebar').innerHTML = properties(task, source);
    const warnings = [...source.warnings];
    if (!requirementsReadable) warnings.push('准确说明书正文或资料引用暂不可读，原版本保留；任务管理信息仍可查看。');
    if (source.case?.status === 'closed' || source.project?.status === 'closed') warnings.push('父事项已结束。原要求内的接收、验收和事实收尾继续保留；首次外发、扩大要求或新轮工作需先恢复所涉父事项。');
    if (!states.includes(task.status)) warnings.push('原管理状态为“' + (task.status || '未记录') + '”，保留原值待核对，不擅自映射为外部完成或停止。');
    const heading = page.querySelector('.tt-task-heading');
    if (warnings.length) heading.insertAdjacentHTML('afterend', `<div class="tt-source-warning" id="t-source-warning">${icon('help', 17)}<div>${[...new Set(warnings)].map(text => `<p>${h(text)}</p>`).join('')}</div></div>`);
    if (ended) heading.insertAdjacentHTML('afterend', `<div class="tt-ended-banner"><strong>${h(D.tStatus(task))}记录保留</strong><span>${task.status === 'done' ? '新需求通过后续任务继续，旧交付、验收和完成事实不被覆盖。' : '从未交接的任务可以带理由恢复准备，不生成外部停止或承接事实。'}</span></div>`);
    for (const [tab, text, number, unit] of [['dispatch', '外发与进展', D.tPending(task).length, '条'], ['delivery', '交付与验收', D.tPendingDeliveries(task).length, '份']]) {
      const button = page.querySelector(`.tx-detail-tabs [data-value="${tab}"]`);
      if (button) button.innerHTML = `${text}${number ? `<span class="tt-tab-count">${number} ${unit}</span>` : ''}`;
    }
    const externalBlock = page.querySelector('.tx-collaboration-states'); if (externalBlock) externalBlock.outerHTML = freshness(task);
    if (!canDispatch) page.querySelectorAll('[data-action="dispatch-task"]').forEach(element => element.remove());
    if (ended) page.querySelectorAll('[data-action="task-review"]').forEach(element => element.remove());
    if (ended || !D.tHanded(task)) page.querySelector('.tx-simulation')?.remove();
    if (!requirementsReadable) {
      const sections = page.querySelector('.tx-brief-sections');
      if (sections) sections.outerHTML = '<div class="card-body" id="t-requirements-unavailable"><div class="callout callout-amber">准确说明书正文或引用资料不在当前可读范围，未展开原正文，也未使用其他版本替代。任务本身的管理信息继续保留。</div></div>';
      page.querySelector('.tx-brief-assist')?.remove();
    }
    const canBrief = requirementsReadable && (D.tCanEditBrief ? D.tCanEditBrief(task) : newWork && !ended);
    if (!canBrief) {
      page.querySelectorAll('[data-action="task-edit-brief"]').forEach(element => element.remove());
      const assist = page.querySelector('.tx-brief-assist');
      if (assist) { assist.querySelector('div>span').textContent = '回看原要求与准确任务依据'; assist.querySelector('button').textContent = '与任务助手讨论'; }
    }
    page.querySelector('.tx-history-card')?.remove();
    page.querySelector('.tx-main-column').insertAdjacentHTML('beforeend', processPreview(task));
    if (!externalBlock) page.querySelector('.tt-task-heading').insertAdjacentHTML('afterend', `<div class="tt-task-freshness">${freshness(task)}</div>`);
    return template.innerHTML;
  };
  function update(values) { Object.assign(D.tPrefs(), values); D.persistPersonal(); D.render(); }
  D.actions['t-tab'] = element => { D.ui.taskCenterTab = element.dataset.value === 'market' ? 'market' : 'all'; D.persistPersonal(); D.render(); };
  D.actions['t-filter'] = element => update({ filter: element.dataset.value });
  D.actions['t-scope'] = element => update({ scope: element.dataset.value });
  D.actions['t-view'] = element => update({ view: element.dataset.value === 'kanban' ? 'kanban' : 'list' });
  D.actions['t-clear'] = () => update({ filter: 'unfinished', query: '', scope: 'all', caseId: '', projectId: '', person: '' });
  D.actions['t-metric'] = element => { D.ui.taskCenterTab = 'all'; update({ filter: element.dataset.value === 'all' ? 'all' : element.dataset.value, query: '', scope: 'all', caseId: '', projectId: '', person: '' }); };
  D.actions['t-expand-filters'] = element => { D.ui.taskFiltersExpanded = element.getAttribute('aria-expanded') !== 'true'; D.render(); };
  D.actions['t-open-progress'] = element => D.go('task/' + element.dataset.id, { view: { taskTab: 'dispatch' } });
  D.forms['task-search'] = data => update({ query: String(data.get('query') || '').trim() });
  D.forms['t-person-filter'] = data => update({ person: String(data.get('person') || '').trim() });
  D.actions['task-center-tab'] = D.actions['t-tab']; D.actions['task-filter'] = D.actions['t-filter']; D.actions['task-view'] = D.actions['t-view'];
  document.addEventListener('change', event => {
    const target = event.target;
    if (target.matches('[data-t-filter]')) update({ filter: target.value });
    if (target.matches('[data-t-sort]')) update({ sort: target.value });
    if (target.matches('[data-t-case]')) update({ caseId: target.value, projectId: '' });
    if (target.matches('[data-t-project]')) update({ projectId: target.value });
  });
})(window.Demo);
