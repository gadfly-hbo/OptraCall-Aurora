(function (D) {
  'use strict';
  const h = D.h;
  const types = [
    ['all', '全部类型'], ['review', '待验收'], ['clarification', '待澄清'],
    ['blocked', '阻塞与失败'], ['knowledge', '知识变化'], ['sync', '待同步'], ['remote', '远端交付'],
  ];
  const titles = Object.fromEntries(types);
  const icons = { review: 'check', clarification: 'help', blocked: 'flag', knowledge: 'book', sync: 'cloud', remote: 'download' };
  let returnFocus = null;
  const isoNow = () => new Date().toISOString();
  const localDate = value => {
    if (!value) return '尚未同步';
    const timestamp = timeValue(value);
    return !timestamp ? String(value) : new Date(timestamp).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  };
  const unresolved = source => source && !source.resolved && !['resolved', 'answered', 'closed', 'cancelled'].includes(source.status);
  const timeValue = value => {
    if (!value) return 0;
    const raw = String(value), day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
    const relative = raw.match(/^(今天|昨天)\s*(\d{1,2}):(\d{2})/);
    if (relative) {
      const date = relative[1] === '今天' ? day : new Date(Date.now() - 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
      return Date.parse(date + 'T' + relative[2].padStart(2, '0') + ':' + relative[3] + ':00+08:00');
    }
    const monthDay = raw.match(/^(\d{1,2})[\/月](\d{1,2})日?(?:\s+(\d{1,2}):(\d{2}))?$/);
    if (monthDay) return Date.parse(day.slice(0, 4) + '-' + monthDay[1].padStart(2, '0') + '-' + monthDay[2].padStart(2, '0') + 'T' + (monthDay[3] || '00').padStart(2, '0') + ':' + (monthDay[4] || '00') + ':00+08:00');
    return Number.isFinite(Date.parse(raw)) ? Date.parse(raw) : 0;
  };
  const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
  const currentWorkspaceId = () => D.state.workspace?.id || 'workspace-local';
  const directWorkspace = record => !record?.workspaceId || record.workspaceId === currentWorkspaceId();
  function inCurrentWorkspace(record) {
    if (!record || !directWorkspace(record) || !directWorkspace(record.source)) return false;
    const task = record.taskId ? D.findTask(record.taskId) : null;
    if (task && !directWorkspace(task)) return false;
    const projectId = record.projectId || task?.projectId;
    const project = projectId && D.state.projects.find(value => value.id === projectId);
    if (project && !directWorkspace(project)) return false;
    const caseIds = [record.caseId, task?.caseId, project?.caseId, record.sourceCaseRef?.caseId].filter(Boolean);
    return caseIds.every(id => { const source = D.findCase(id); return !source || directWorkspace(source); });
  }
  function ensureInboxFields() {
    if (D.ensureGlobalState) D.ensureGlobalState();
    const personal = D.state.personal || (D.state.personal = {});
    if (!personal.inboxMeta) personal.inboxMeta = {};
    if (!personal.remoteInbox) personal.remoteInbox = { items: [], lastRefresh: null };
    if (!Array.isArray(personal.remoteInbox.items)) personal.remoteInbox.items = [];
    // These two synthetic business sources are installed once, never restored after resolution.
    if (!personal.inboxSourcesVersion) {
      const research = D.findTask('t02'), storeTask = D.findTask('t05');
      if (research && inCurrentWorkspace(research) && !Array.isArray(research.clarifications)) research.clarifications = [{ id: 'w05-interview-quote', question: '访谈交付是否需要保留匿名编号与客户原句？', status: 'open', createdAt: '2026-12-03T01:25:00Z', synthetic: true }];
      if (storeTask && inCurrentWorkspace(storeTask) && !Array.isArray(storeTask.blockers)) storeTask.blockers = [{ id: 'w05-store-material', title: '试点门店资料尚未齐备', description: '尚缺两家门店的服务反馈。请核对补齐资料，或明确调整本轮范围。', status: 'open', severity: 'high', createdAt: '2026-12-02T08:20:00Z', synthetic: true }];
      personal.inboxSourcesVersion = 1;
    }
    return personal;
  }
  function priorityFor(task, fallback) {
    if (task?.due && task.due < today()) return { priority: 0, urgency: '已过截止日' };
    if (task?.due === today()) return { priority: 0, urgency: '今日到期' };
    return { priority: fallback === 'high' ? 1 : 2, urgency: fallback === 'high' ? '优先处理' : '常规事项' };
  }
  function itemForTask(task, type, id, title, detail, date, source, high) {
    return { id, type, title, detail, owner: task.owner, taskId: task.id, sourceTitle: task.title,
      caseId: task.caseId || null, workspaceId: task.workspaceId || currentWorkspaceId(),
      route: 'task/' + task.id, source, createdAt: date || null, origin: 'local', ...priorityFor(task, high) };
  }
  function sourceResolved(item) {
    const task = item.taskId && D.findTask(item.taskId);
    if (item.origin !== 'remote' || !task) return false;
    if ((task.cloudEvents || []).some(event => event.id === item.eventId && event.pulled)) return true;
    const originalEvent=(task.cloudEvents||[]).find(event=>event.id===item.eventId);if(originalEvent)return !!originalEvent.pulled;return Boolean(item.deliveryId&&item.deliveryVersion&&(task.deliveries||[]).some(delivery=>delivery.id===item.deliveryId&&Number(delivery.version)===Number(item.deliveryVersion)&&delivery.received));
  }
  D.inboxItems = function () {
    const personal = ensureInboxFields(), result = [];
    D.state.tasks.filter(inCurrentWorkspace).forEach(task => {
      if (task.status === 'review') {
        (task.deliveries || []).filter(delivery => inCurrentWorkspace(delivery) && delivery.received && !delivery.review).forEach(delivery => result.push(itemForTask(task, 'review', 'review:' + task.id + ':' + delivery.id, '一份交付等待验收', delivery.title,
          delivery.pulledAt || delivery.date, { kind: 'review', deliveryId: delivery.id }, 'high')));
      }
      (task.clarifications || []).filter(question => inCurrentWorkspace(question) && unresolved(question)).forEach(question => result.push(itemForTask(task, 'clarification', 'clarification:' + task.id + ':' + question.id, '协作者有待澄清的问题', question.question || question.title || '请回到任务明确工作要求。', question.createdAt, { kind: 'clarification', sourceId: question.id }, 'high')));
      (task.blockers || []).filter(blocker => inCurrentWorkspace(blocker) && unresolved(blocker)).forEach(blocker => result.push(itemForTask(task, 'blocked', 'blocker:' + task.id + ':' + blocker.id, blocker.title || '任务遇到阻塞', blocker.description || '请核对原因，明确下一步安排。', blocker.createdAt, { kind: 'blocker', sourceId: blocker.id }, blocker.severity)));
      if (['blocked', 'failed'].includes(task.status) && !task.w05IssueResolution) result.push(itemForTask(task, 'blocked', 'state:' + task.id + ':' + task.status, task.status === 'failed' ? '任务有失败事项待核对' : '任务阻塞待处理', '保留当前业务状态，核对失败或阻塞的原因和后续安排。', task.updatedAt, { kind: 'task-issue' }, 'high'));
      if (task.status === 'changes') result.push(itemForTask(task, 'blocked', 'supplement:' + task.id + ':' + (task.reviews || []).length, '交付需要补充，等待下一步安排', '核对验收缺口，完善说明书后，再确认外发。', (task.reviews || []).slice(-1)[0]?.date, { kind: 'supplement' }, 'high'));
      if (!['done', 'terminated', 'closed', 'cancelled'].includes(task.status)) (task.contextRefs || []).forEach(ref => {
        const asset = D.findAsset(ref.assetId);
        if (!asset || !inCurrentWorkspace(asset) || !['指标口径', '业务规则'].includes(asset.category) || Number(asset.version) <= Number(ref.version)) return;
        const checked = task.knowledgeChecks?.[ref.assetId + '@' + ref.version];
        if (checked && Number(checked.reviewedVersion) >= Number(asset.version)) return;
        result.push(itemForTask(task, 'knowledge', `knowledge:${task.id}:${asset.id}:${ref.version}:${asset.version}`, '引用的业务口径有新版本', `${asset.title}：任务引用 v${ref.version}，本地已确认 v${asset.version}。请核对变化是否影响当前工作。`, asset.updatedAt || asset.updated, { kind: 'knowledge', assetId: asset.id, referenceVersion: ref.version, changedVersion: asset.version }, 'normal'));
      });
    });
    D.state.assets.filter(inCurrentWorkspace).forEach(asset => {
      const action = asset.pendingPublication;
      if (!action || !inCurrentWorkspace(action)) return;
      result.push({ id: `sync:${asset.id}:${action.kind}:${action.version}`, type: 'sync', title: action.kind === 'withdraw' ? '知识撤回等待云端确认' : '知识发布等待同步',
        detail: `${asset.title} · v${action.version}。${action.kind === 'withdraw' ? '确认前，云端原发布版本仍可能被读取。' : '本地确认与云端发布分别记录。'}`, owner: asset.owner,
        assetId: asset.id, caseId: asset.caseId || null, workspaceId: asset.workspaceId || currentWorkspaceId(), route: 'knowledge', sourceTitle: asset.title, createdAt: action.createdAt, origin: 'local', source: { kind: 'sync' }, priority: action.kind === 'withdraw' ? 1 : 2, urgency: action.kind === 'withdraw' ? '优先核对撤回' : '等待连接同步' });
    });
    personal.remoteInbox.items.filter(item => inCurrentWorkspace(item) && !sourceResolved(item)).forEach(item => result.push({ ...item, source: { kind: 'remote' } }));
    const profileName = D.state.profile?.name || '林悦';
    return result.map(item => {
      const meta = personal.inboxMeta[item.id] || {};
      const caseId = item.caseId || (item.taskId && D.findTask(item.taskId)?.caseId) || null;
      const sourceCase = caseId && D.findCase(caseId);
      return { ...item, caseId, caseTitle: sourceCase?.title || null, caseCode: sourceCase?.code || null,
        requiresMe: item.owner === profileName, read: Boolean(meta.readAt), readAt: meta.readAt || null,
        hidden: Boolean(meta.hiddenAt), snoozed: Boolean(meta.snoozedUntil && timeValue(meta.snoozedUntil) > Date.now()), snoozedUntil: meta.snoozedUntil || null };
    });
  };
  D.inboxVisibleItems = function ({ scope = 'mine', view = 'active', type = 'all', sort = 'urgency', caseId = null, projectId = null, taskId = null } = {}) {
    return D.inboxItems().filter(item => (!taskId||item.taskId===taskId) && (!caseId||item.caseId===caseId) && (!projectId||(D.findTask(item.taskId)?.projectId===projectId&&D.findTask(item.taskId)?.caseId===D.pProject(projectId)?.caseId)) && (scope !== 'mine' || item.requiresMe) && (type === 'all' || item.type === type) &&
      (view === 'hidden' ? item.hidden : view === 'later' ? !item.hidden && item.snoozed : !item.hidden && !item.snoozed))
      .sort((a, b) => sort === 'time' ? timeValue(b.createdAt) - timeValue(a.createdAt) || a.priority - b.priority : a.priority - b.priority || timeValue(b.createdAt) - timeValue(a.createdAt));
  };
  D.inboxUnreadCount = () => D.inboxVisibleItems().filter(item => !item.read).length;
  function selectedItems() {
    return D.inboxVisibleItems({ scope: D.ui.inboxScope || 'mine', view: D.ui.inboxView || 'active', type: D.ui.inboxType || 'all', sort: D.ui.inboxSort || 'urgency',caseId:D.ui.inboxCaseId||null,projectId:D.ui.inboxProjectId||null,taskId:D.ui.inboxTaskId||null });
  }
  D.inboxTypeLabel = type => titles[type] || '待处理';
  const primaryLabel = D.inboxPrimaryLabel = item => ({ review: '查看交付', clarification: '处理澄清', blocked: item.source.kind === 'supplement' ? '核对补充要求' : '查看阻塞', knowledge: '核对知识变化', sync: '查看同步事项', remote: '前往任务接收' })[item.type] || '查看源事项';
  D.inboxHomeRow = function (item) {
    if (!item || !inCurrentWorkspace(item)) return '';
    return `<article class="hh-inbox-row ${item.read ? 'is-read' : 'is-unread'}" data-id="${h(item.id)}" data-inbox-id="${h(item.id)}"><span class="hh-inbox-icon hh-inbox-kind-${h(item.type)}">${D.icon(icons[item.type], 17)}</span><div class="hh-inbox-body hh-inbox-content"><div class="hh-inbox-meta"><span class="hh-inbox-type">${h(D.inboxTypeLabel(item.type))}</span>${item.priority < 2 ? `<span class="hh-inbox-urgency ${item.priority === 0 ? 'is-urgent' : ''}">${h(item.urgency)}</span>` : ''}<time>${h(localDate(item.createdAt) === '尚未同步' ? '来源时间未提供' : localDate(item.createdAt))}</time></div><button class="hh-inbox-title" data-action="inbox-source" data-id="${h(item.id)}">${h(item.sourceTitle)}</button><p class="hh-inbox-reason">${h(item.title)}${item.detail ? ' · ' + h(item.detail) : ''}</p><div class="hh-inbox-source"><span>${D.icon(item.origin === 'remote' ? 'cloud' : item.assetId ? 'book' : 'tasks', 12)}${item.origin === 'remote' ? '远端提醒快照' : item.assetId ? '知识资产' : '原任务'}</span>${item.caseId ? `<span class="hh-inbox-case">所属 Case：<button data-go="case/${h(item.caseId)}">${h(item.caseTitle || '原 Case 待核对')}</button></span>` : '<span class="hh-inbox-case">知识同步事项 · 无所属 Case</span>'}<span>${h(item.owner || '负责人待定')}</span></div>${item.origin === 'remote' ? '<p class="hh-inbox-remote-note">仅提醒元数据，交付正文仍需在原任务接收。</p>' : ''}<div class="hh-inbox-actions"><button class="btn btn-secondary btn-small" data-action="inbox-source" data-id="${h(item.id)}">${h(primaryLabel(item))}${D.icon('arrow', 12)}</button><div class="hh-inbox-preferences"><button class="btn btn-quiet btn-small" data-action="inbox-read" data-id="${h(item.id)}">${item.read ? '标为未读' : '标为已读'}</button><button class="btn btn-quiet btn-small" data-action="inbox-later" data-id="${h(item.id)}">稍后</button><button class="icon-btn" data-action="inbox-hide" data-id="${h(item.id)}" aria-label="隐藏提醒：${h(item.title)}" title="隐藏提醒，不改变业务">${D.icon('close', 13)}</button></div></div></div></article>`;
  };
  function card(item) {
    return `<article class="wi-item ${!item.read ? 'is-unread' : ''}" data-id="${h(item.id)}" data-inbox-id="${h(item.id)}"><div class="wi-item-symbol wi-kind-${item.type}">${D.icon(icons[item.type], 18)}</div><div class="wi-item-main"><div class="wi-item-top"><span class="wi-type">${h(titles[item.type])}</span>${item.priority < 2 ? `<span class="wi-urgency ${item.priority === 0 ? 'is-urgent' : ''}">${h(item.urgency)}</span>` : ''}<time>${h(localDate(item.createdAt) === '尚未同步' ? '来源时间未提供' : localDate(item.createdAt))}</time></div><h3>${h(item.title)}${!item.read ? '<span class="wi-unread-dot" aria-label="未读"></span>' : ''}</h3><p>${h(item.detail)}</p><div class="wi-source"><span>${D.icon(item.origin === 'remote' ? 'cloud' : 'tasks', 12)}${h(item.sourceTitle)}</span><span>${h(item.owner || '负责人待定')}${item.requiresMe ? ' · 需要我处理' : ''}</span></div>${item.origin === 'remote' ? '<div class="wi-remote-note">仅提醒元数据。交付正文尚未接收，请在原任务手动拉取。</div>' : ''}${item.snoozed ? `<div class="wi-later-note">${D.icon('clock', 12)}稍后至 ${h(localDate(item.snoozedUntil))}</div>` : ''}<div class="wi-item-actions"><button class="btn btn-secondary btn-small" data-action="inbox-source" data-id="${h(item.id)}">${h(primaryLabel(item))}${D.icon('arrow', 13)}</button><div class="wi-meta-actions"><button class="btn btn-quiet btn-small" data-action="inbox-read" data-id="${h(item.id)}">${item.read ? '标为未读' : '标为已读'}</button>${item.hidden || item.snoozed ? `<button class="btn btn-quiet btn-small" data-action="inbox-restore" data-id="${h(item.id)}">恢复提醒</button>` : `<button class="btn btn-quiet btn-small" data-action="inbox-later" data-id="${h(item.id)}">稍后处理</button>`}${!item.hidden ? `<button class="icon-btn" aria-label="隐藏提醒：${h(item.title)}" title="隐藏提醒，不处理业务" data-action="inbox-hide" data-id="${h(item.id)}">${D.icon('close', 14)}</button>` : ''}</div></div></div></article>`;
  }
  D.inboxMarkup = function () {
    if (!D.ui.inboxOpen) return '';
    const all = D.inboxItems().filter(item=>(!D.ui.inboxTaskId||item.taskId===D.ui.inboxTaskId)&&(!D.ui.inboxCaseId||item.caseId===D.ui.inboxCaseId)&&(!D.ui.inboxProjectId||(D.findTask(item.taskId)?.projectId===D.ui.inboxProjectId&&D.findTask(item.taskId)?.caseId===D.pProject(D.ui.inboxProjectId)?.caseId))), items = selectedItems(), remote = D.state.personal.remoteInbox;
    const own = all.filter(item => item.requiresMe && !item.hidden && !item.snoozed).length;
    const hidden = all.filter(item => item.hidden).length, later = all.filter(item => !item.hidden && item.snoozed).length;
    return `<div class="detail-backdrop wi-backdrop" data-backdrop="inbox"><section class="detail-panel wi-panel" role="dialog" aria-modal="true" aria-labelledby="wi-title"><header class="detail-header wi-header"><div><span class="wi-eyebrow">INBOX · 应用内提醒</span><h2 id="wi-title">待处理 <span>${D.ui.inboxTaskId?D.inboxVisibleItems({taskId:D.ui.inboxTaskId}).filter(i=>!i.read).length:D.ui.inboxProjectId?D.inboxVisibleItems({projectId:D.ui.inboxProjectId}).filter(i=>!i.read).length:D.ui.inboxCaseId?D.inboxVisibleItems({caseId:D.ui.inboxCaseId}).filter(i=>!i.read).length:D.inboxUnreadCount()} ${D.ui.inboxTaskId?'该任务需我处理的未读':D.ui.inboxProjectId?'该项目需我处理的未读':D.ui.inboxCaseId?'该Case需我处理的未读':'未读'}</span></h2><p>${D.ui.inboxTaskId?'当前任务：'+h(D.tTask(D.ui.inboxTaskId)?.title||'原任务暂不可读'):D.ui.inboxProjectId?'当前项目：'+h(D.pProject(D.ui.inboxProjectId)?.title||'原项目暂不可读'):D.ui.inboxCaseId?'当前Case：'+h(D.findCase(D.ui.inboxCaseId)?.title||'原事项不可读'):'看清下一步，回到原事项处理。'}</p></div><button class="icon-btn" data-action="inbox-close" aria-label="关闭待处理中心">${D.icon('close', 20)}</button></header><div class="wi-remote-strip"><div>${D.icon('cloud', 17)}<span><strong>远端提醒</strong><small>${remote.lastRefresh ? '上次同步 ' + h(localDate(remote.lastRefresh)) + ' · 仅代表该次记录' : '尚未刷新；当前仅有本地提醒'}</small></span></div><button class="btn btn-secondary btn-small" data-action="inbox-refresh">${D.icon('refresh', 13)}手动刷新</button></div>${D.state.settings.offline ? `<div class="wi-offline">${D.icon('clock', 14)}当前离线。保留上次提醒快照和同步时间，不接收新内容。</div>` : ''}${D.ui.inboxRefreshError ? `<div class="wi-refresh-error" role="status">${h(D.ui.inboxRefreshError)}</div>` : ''}<div class="wi-controls"><div class="wi-scope" role="group" aria-label="提醒范围"><button class="${D.ui.inboxScope !== 'all' ? 'active' : ''}" data-action="inbox-scope" data-value="mine" aria-pressed="${D.ui.inboxScope !== 'all'}">需要我处理 <span>${own}</span></button><button class="${D.ui.inboxScope === 'all' ? 'active' : ''}" data-action="inbox-scope" data-value="all" aria-pressed="${D.ui.inboxScope === 'all'}">全部事项</button></div><div class="wi-types" role="group" aria-label="提醒类型">${types.map(([value, label]) => `<button class="filter-chip ${(D.ui.inboxType || 'all') === value ? 'active' : ''}" data-action="inbox-type" data-value="${value}">${h(label)}</button>`).join('')}</div><div class="wi-viewbar"><div class="wi-views"><button class="${!D.ui.inboxView || D.ui.inboxView === 'active' ? 'active' : ''}" data-action="inbox-view" data-value="active">待处理</button><button class="${D.ui.inboxView === 'later' ? 'active' : ''}" data-action="inbox-view" data-value="later">稍后${later ? ' ' + later : ''}</button><button class="${D.ui.inboxView === 'hidden' ? 'active' : ''}" data-action="inbox-view" data-value="hidden">已隐藏${hidden ? ' ' + hidden : ''}</button></div><label class="wi-sort"><span class="sr-only">提醒排序</span><select data-inbox-sort aria-label="提醒排序"><option value="urgency" ${D.ui.inboxSort !== 'time' ? 'selected' : ''}>紧急程度优先</option><option value="time" ${D.ui.inboxSort === 'time' ? 'selected' : ''}>最新时间优先</option></select></label><button class="wi-read-all" data-action="inbox-read-all">全部标为已读</button></div></div><div class="wi-list">${items.length ? items.map(card).join('') : `<div class="empty-state wi-empty">${D.icon('check', 30)}<h3>${D.ui.inboxView === 'hidden' ? '没有已隐藏的提醒' : D.ui.inboxView === 'later' ? '没有稍后处理的提醒' : '当前范围没有待处理事项'}</h3><p>${D.ui.inboxView === 'active' && D.ui.inboxScope !== 'all' ? '可以切换到全部事项，查看其他负责人的进展。' : '源业务处理完成后，对应提醒会自动从这里移除。'}</p></div>`}</div><footer class="wi-footer"><span>${items.length} 条提醒</span><span>已读、稍后和隐藏只改变个人提醒，不改变业务状态。</span></footer></section></div>`;
  };
  function metaFor(id) { const personal = ensureInboxFields(); return personal.inboxMeta[id] || (personal.inboxMeta[id] = {}); }
  function findItem(id) { return D.inboxItems().find(item => item.id === id); }
  function elementFor(id) { return { dataset: { id } }; }
  function businessNavigate(item, after, tab) {
    D.ui.inboxOpen = false;
    D.go(item.route, { view: { taskTab: tab || (item.type === 'review' ? 'delivery' : item.type === 'knowledge' ? 'brief' : 'dispatch') }, after });
  }
  D.actions.notifications = element => {
    D.ui.inboxTaskId=element?.dataset?.task||null;D.ui.inboxCaseId=element?.dataset?.case||null;D.ui.inboxProjectId=element?.dataset?.project||null;
    returnFocus = document.activeElement?.getAttribute('data-action') || 'notifications';
    D.ui.modal = null; D.ui.detail = null; D.ui.search = false; D.ui.inboxOpen = true;
    if (!D.ui.inboxScope) D.ui.inboxScope = 'mine';
    D.render(); requestAnimationFrame(() => document.querySelector('[data-action="inbox-close"]')?.focus());
  };
  D.openHomeInbox = () => {
    D.ui.inboxScope = 'mine'; D.ui.inboxView = 'active'; D.ui.inboxType = 'all'; D.ui.inboxSort = 'urgency';
    D.actions.notifications();
  };
  D.actions['inbox-close'] = () => { D.ui.inboxOpen = false; D.render(); requestAnimationFrame(() => (document.querySelector(`[data-action="${returnFocus || 'notifications'}"]`) || document.getElementById('main-content'))?.focus()); };
  D.actions['inbox-scope'] = element => { D.ui.inboxScope = element.dataset.value; D.render(); };
  D.actions['inbox-type'] = element => { D.ui.inboxType = element.dataset.value; D.render(); };
  D.actions['inbox-view'] = element => { D.ui.inboxView = element.dataset.value; D.render(); };
  D.actions['inbox-read'] = element => { const item = findItem(element.dataset.id); if (!item) return; const meta = metaFor(item.id); if (meta.readAt) delete meta.readAt; else meta.readAt = isoNow(); D.commit(); };
  D.actions['inbox-read-all'] = () => { selectedItems().forEach(item => { metaFor(item.id).readAt = isoNow(); }); D.commit('当前列表已标为已读，源业务仍待处理。'); };
  D.actions['inbox-hide'] = element => { const item = findItem(element.dataset.id); if (!item) return; metaFor(item.id).hiddenAt = isoNow(); D.commit('提醒已隐藏，可在“已隐藏”中恢复。源业务没有改变。'); };
  D.actions['inbox-restore'] = element => { const meta = metaFor(element.dataset.id); delete meta.hiddenAt; delete meta.snoozedUntil; D.commit('提醒已恢复。'); };
  D.actions['inbox-later'] = element => {
    const item = findItem(element.dataset.id); if (!item) return;
    D.openModal({ title: '稍后处理这条提醒', description: item.title + '。仅调整个人提醒时间，不改变任务或知识状态。', form: 'inbox-snooze', submitLabel: '保存稍后提醒', body: `<input type="hidden" name="itemId" value="${h(item.id)}"><input type="hidden" name="returnToInbox" value="${D.ui.inboxOpen ? 'true' : 'false'}"><div class="field"><label for="wi-snooze-time">再次显示</label><select id="wi-snooze-time" name="period"><option value="hour">1 小时后</option><option value="tomorrow" selected>明天上午 9:00</option><option value="week">一周后</option></select></div><p class="form-hint">到期后，再次查看应用内待处理列表会显示未解决事项；不发送系统通知或邮件。</p>` });
  };
  D.forms['inbox-snooze'] = data => {
    const item = findItem(String(data.get('itemId'))); if (!item) return D.error('源事项已处理，无需再设置稍后提醒。');
    const period = String(data.get('period')); let deadline = Date.now() + (period === 'week' ? 7 * 86400000 : 3600000);
    if (period === 'tomorrow') { const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }); deadline = Date.parse(day + 'T09:00:00+08:00'); }
    metaFor(item.id).snoozedUntil = new Date(deadline).toISOString(); D.closeModal(); D.ui.inboxOpen = String(data.get('returnToInbox')) === 'true'; D.commit('已保存稍后提醒，源业务保持原状。');
  };
  D.actions['inbox-refresh'] = () => {
    const personal = ensureInboxFields();
    if (D.state.settings.offline) { D.ui.inboxRefreshError = '本次刷新未完成：当前离线。上次提醒与同步时间保持原状。'; D.render(); return; }
    const refreshedAt = isoNow(), entries = [];
    D.state.tasks.filter(inCurrentWorkspace).forEach(task => (task.cloudEvents || []).filter(event => inCurrentWorkspace(event) && event.type === 'delivery' && inCurrentWorkspace(event.delivery) && (!D.tReadableTree||D.tReadableTree(event)) && !event.pulled).forEach(event => {
      const delivery = event.delivery || {};
      entries.push({ id: `remote:${task.id}:${event.id || delivery.id}`, type: 'remote', origin: 'remote', title: '外部有新交付等待接收', detail: '远端已登记一份交付。提醒刷新没有接收正文，也没有更改任务业务状态。',
        owner: task.owner, taskId: task.id, caseId: task.caseId || null, workspaceId: task.workspaceId || currentWorkspaceId(), sourceTitle: task.title, route: 'task/' + task.id, eventId: event.id || null, deliveryId: delivery.id || null,
        briefVersion: delivery.briefVersion || null, deliveryVersion:delivery.version||null,handoffId:event.handoffId||delivery.handoffId||null, createdAt: event.occurredAt || event.date || refreshedAt, snapshotAt: refreshedAt, ...priorityFor(task, 'high') });
    }));
    personal.remoteInbox = { items: entries, lastRefresh: refreshedAt };
    D.ui.inboxRefreshError = null; D.commit(`已刷新 ${entries.length} 条远端提醒，仅接收元数据。`);
  };
  D.actions['inbox-source'] = element => {
    const item = findItem(element.dataset.id); if (!item) { D.render(); return; }
    if (item.type === 'review' || item.type === 'remote' || item.source.kind === 'supplement') { businessNavigate(item); return; }
    if (item.type === 'sync') { businessNavigate(item, () => D.actions['asset-manage']?.(elementFor(item.assetId))); return; }
    if (item.type === 'knowledge') {
      businessNavigate(item, () => {
        D.showDetail('核对任务的知识变化', `<div class="wi-source-detail"><span class="badge badge-purple">任务知识核对</span><h3>${h(item.sourceTitle)}</h3><p>${h(item.detail)}</p><div class="callout callout-purple">知识新版本不自动替换任务原引用。可以修订说明书，也可以在核对后明确记录继续采用原版的理由。</div><div class="wi-source-buttons"><button class="btn btn-primary" data-action="inbox-edit-brief" data-id="${h(item.id)}">修订任务说明书</button><button class="btn btn-secondary" data-action="inbox-keep-knowledge" data-id="${h(item.id)}">记录核对，保持原版</button><button class="btn btn-quiet" data-action="asset-history" data-id="${h(item.source.assetId)}">查看知识版本</button></div></div>`);
      }); return;
    }
    businessNavigate(item, () => {
      const task = D.findTask(item.taskId), source = item.source.kind === 'clarification' ? task?.clarifications?.find(question => question.id === item.source.sourceId) : task?.blockers?.find(blocker => blocker.id === item.source.sourceId);
      D.openModal({ title: item.type === 'clarification' ? '处理任务澄清' : '记录阻塞处理', description: item.sourceTitle, form: 'inbox-source-resolution', submitLabel: item.type === 'clarification' ? '记录答复并解决澄清' : '记录处理并解除此阻塞', body: `<input type="hidden" name="itemId" value="${h(item.id)}"><div class="callout callout-purple">${h(item.detail)}</div><div class="field"><label for="wi-source-answer">${item.type === 'clarification' ? '明确答复' : '处理结果与依据'}</label><textarea id="wi-source-answer" name="answer" rows="4" required placeholder="${item.type === 'clarification' ? '说明对这项工作要求的明确答复。' : '说明资料如何补齐、范围如何调整，或其他已落实的处理。'}"></textarea></div><p class="form-hint">这是源业务处理记录，与提醒已读不同。${source?.synthetic ? '本条为合成示例，未向外部发送真实消息。' : '不会自动重新执行任务，也不会发送外部消息。'}</p>` });
    });
  };
  D.actions['inbox-edit-brief'] = element => { const item = findItem(element.dataset.id); if (!item) return; D.ui.detail = null; D.actions['task-edit-brief']?.(elementFor(item.taskId)); };
  D.actions['inbox-keep-knowledge'] = element => { const item = findItem(element.dataset.id); if (!item) return; D.openModal({ title: '记录知识核对结果', description: `${item.sourceTitle} · 明确保持 v${item.source.referenceVersion}，本地新版为 v${item.source.changedVersion}。`, form: 'inbox-knowledge-resolution', submitLabel: '确认记录核对结果', body: `<input type="hidden" name="itemId" value="${h(item.id)}"><div class="field"><label for="wi-knowledge-reason">继续采用原版的理由</label><textarea id="wi-knowledge-reason" name="reason" rows="4" required placeholder="说明新版本为何暂不影响本次工作，或原交接为何需要保持旧版。"></textarea></div><p class="form-hint">原知识引用保持不变；结果记录在任务中。知识再次更新后会重新提示。</p>` }); };
  D.forms['inbox-knowledge-resolution'] = data => {
    const item = findItem(String(data.get('itemId'))), reason = String(data.get('reason') || '').trim();
    if (!item) return D.error('这项知识变化已核对或来源已更新。');
    if (!reason) return D.error('请填写继续采用原版的理由。');
    const task = D.findTask(item.taskId); if (!task) return D.error('原任务已不可用。');
    const source = item.source;
    (task.knowledgeChecks || (task.knowledgeChecks = {}))[source.assetId + '@' + source.referenceVersion] = { assetId: source.assetId, referenceVersion: source.referenceVersion, reviewedVersion: source.changedVersion, decision: 'keep-current', reason, reviewedAt: isoNow() };
    D.tEvent(task,{kind:'knowledge-check',text:`已核对知识新版本 v${source.changedVersion}，本任务继续采用 v${source.referenceVersion}：${reason}`});
    D.activity(`已记录「${task.title}」的知识版本核对`); D.closeModal(); D.commit('核对结果已写入原任务，对应提醒已解决。');
  };
  D.forms['inbox-source-resolution'] = data => {
    const item = findItem(String(data.get('itemId'))), answer = String(data.get('answer') || '').trim();
    if (!item) return D.error('源事项已处理，无需重复记录。');
    if (!answer) return D.error('请填写明确答复或已经落实的处理结果。');
    const task = D.findTask(item.taskId); if (!task) return D.error('原任务已不可用。');
    const source = item.source.kind === 'clarification' ? task.clarifications?.find(question => question.id === item.source.sourceId) : task.blockers?.find(blocker => blocker.id === item.source.sourceId);
    if (source) { source.status = item.type === 'clarification' ? 'answered' : 'resolved'; source.resolution = answer; source.resolvedAt = isoNow(); source.resolvedBy = D.state.profile?.name || '林悦'; }
    else if (item.source.kind === 'task-issue') task.w05IssueResolution = { reason: answer, resolvedAt: isoNow(), originalStatus: task.status };
    else return D.error('原澄清或阻塞事项已不可用。');
    D.tEvent(task,{kind:item.type,text:`${item.type === 'clarification' ? '澄清已答复' : '阻塞处理已记录'}：${answer}`});
    D.activity(`已处理「${task.title}」的${item.type === 'clarification' ? '澄清' : '阻塞'}事项`); D.closeModal(); D.commit('已记录源业务处理结果，对应提醒已移除。');
  };
  document.addEventListener('change', event => { if (!event.target.matches('[data-inbox-sort]')) return; D.ui.inboxSort = event.target.value; D.render(); });
})(window.Demo);
