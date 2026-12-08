(function (D) {
  'use strict';
  const h = D.h, icon = D.icon;
  const dateLabel = value => {
    const parsed = value && new Date(value);
    return parsed && Number.isFinite(parsed.getTime()) ? parsed.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'long' }) : '本地工作空间';
  };
  const stamp = (value, fallback = '时间未提供') => {
    if (!value) return fallback;
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : String(value);
  };
  const ownerName = item => item.owner || '负责人待定';
  const parentCase = reminder => reminder.caseId || (reminder.taskId && D.findTask(reminder.taskId)?.caseId) || null;
  function homePreference() {
    D.state.personal = D.state.personal || {};
    D.state.personal.home = D.state.personal.home || { collapsed: false, hiddenUntil: {} };
    return D.state.personal.home;
  }
  function goalSummary(recommendation) {
    return D.gHomeGoalMarkup(recommendation);
  }

  /* Signature OptraPulse Split Hero: Dark Night Recommendation Panel + White Progress Ring */
  function recommendationHero(snapshot) {
    const recommendation = snapshot.recommendation;
    const collapsed = Boolean(homePreference().collapsed);
    const hidden = snapshot.recommendationHidden || 0;
    const restoreBar = hidden ? `<div class="hh-recommend-restore"><span>今天已隐藏 ${hidden} 个推荐</span><button class="hh-inline-button" data-action="home-recommend-restore">恢复推荐</button></div>` : '';

    if (collapsed) {
      return `<section class="hh-hero is-collapsed" id="home-recommendation" aria-labelledby="hh-recommend-title">
        <div class="hh-hero-collapsed-bar">
          <div>
            <span class="hh-hero-kicker" id="hh-recommend-title">✦ 系统推荐焦点 · 已收起</span>
            <p>${recommendation ? h(recommendation.item.title) : '独立于你的个人关注，随时展开查看'}</p>
          </div>
          <button class="icon-btn" id="home-recommendation-toggle" data-action="home-recommend-collapse" aria-label="展开系统推荐" aria-expanded="false" aria-controls="home-recommendation-content">${icon('down', 17)}</button>
        </div>${restoreBar}
      </section>`;
    }

    if (!recommendation) {
      return `<section class="hh-hero is-collapsed" id="home-recommendation" aria-labelledby="hh-recommend-title">
        <div class="hh-hero-dark" id="home-recommendation-content">
          <div class="hh-hero-top">
            <span class="hh-hero-pill" id="hh-recommend-title">✦ 系统推荐焦点</span>
            <div class="hh-hero-meta">
              <span>独立于你的个人关注</span>
              <button class="icon-btn" id="home-recommendation-toggle" data-action="home-recommend-collapse" aria-label="收起系统推荐" aria-expanded="true" aria-controls="home-recommendation-content">${icon('down', 17)}</button>
            </div>
          </div>
          <div>
            <h2 class="hh-hero-title">${snapshot.localError ? '推荐范围待核对' : hidden ? '今日推荐已暂时隐藏' : '当前没有待推荐的 Case'}</h2>
            <p class="hh-hero-summary">${snapshot.localError ? '本地记录恢复后，再核对可推进的事项。' : hidden ? '你可以继续处理下方待办，或随时恢复今天隐藏的系统推荐。' : '继续从事项列表推进工作，系统推荐不替代你的个人关注。'}</p>
          </div>
        </div>${restoreBar}
      </section>`;
    }

    const done = Number(recommendation.done || 0);
    const total = Number(recommendation.total || 0);
    const pct = total > 0 ? Math.round((done / total) * 100) : (recommendation.item.result ? 60 : 25);
    const dashOffset = Math.round(314 - (314 * pct) / 100);
    const hasFeedback = Boolean(recommendation.item.result && String(recommendation.item.result).trim());

    return `<section class="hh-hero" id="home-recommendation" aria-labelledby="hh-recommend-title">
      <div class="hh-hero-dark" id="home-recommendation-content">
        <div>
          <div class="hh-hero-top">
            <span class="hh-hero-pill" id="hh-recommend-title">✦ 系统推荐推进</span>
            <div class="hh-hero-meta">
              ${D.badge(recommendation.item.status)}
              <button class="icon-btn" id="home-recommendation-toggle" data-action="home-recommend-collapse" aria-label="收起系统推荐" aria-expanded="true" aria-controls="home-recommendation-content">${icon('down', 17)}</button>
            </div>
          </div>
          <h2 class="hh-hero-title" style="margin-top:16px"><button data-go="case/${h(recommendation.item.id)}">${h(recommendation.item.title)}</button></h2>
          <p class="hh-hero-summary">${h(recommendation.item.expected || '预期结果可以在推进中逐步补充。')}</p>
          <div class="hh-hero-reason">
            <strong>推荐依据</strong>${h(recommendation.reason)}
          </div>
          ${recommendation.keyItem ? `<div class="hh-hero-keyitem"><span class="hh-hero-keyitem-label">关键事项</span><strong>${h(recommendation.keyItem.title)}</strong>${(recommendation.keyItem.detail || recommendation.keyItem.sourceTitle) ? `<p>${h(recommendation.keyItem.detail || recommendation.keyItem.sourceTitle)}</p>` : ''}</div>` : ''}
          <div class="hh-hero-signals">
            <span><span class="is-mint">✓</span> ${done} / ${total} 项任务已完成</span>
            ${hasFeedback ? '<span><span class="is-mint">✓</span> 已记录实际业务反馈</span>' : '<span><span class="is-yellow">◷</span> 业务反馈待补充</span>'}
          </div>
        </div>
        <div class="hh-hero-actions">
          <button class="btn btn-primary" data-go="case/${h(recommendation.item.id)}">进入 Case 推进 →</button>
          ${recommendation.keyItem ? `<button class="hh-hero-ghost" data-action="inbox-source" data-id="${h(recommendation.keyItem.id)}">${h(D.inboxPrimaryLabel?.(recommendation.keyItem) || '查看关键事项')} ↗</button>` : ''}
          <button class="hh-hero-link" data-action="home-recommend-hide" data-id="${h(recommendation.item.id)}" title="今天暂不推荐，下一自然日可再次出现，也可主动恢复">今天暂时隐藏</button>
        </div>
      </div>

      <aside class="hh-hero-ring-panel">
        <div class="hh-ring-head">
          <span>推进就绪度</span>
          <span class="person">${D.avatar(ownerName(recommendation.item))}${h(ownerName(recommendation.item))}</span>
        </div>
        <div class="hh-ring-wrap" aria-label="任务推进进度 ${pct}%">
          <svg viewBox="0 0 120 120" class="hh-ring-svg" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--p-subtle)" stroke-width="8"/>
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--p-mint)" stroke-width="8" stroke-linecap="round" stroke-dasharray="314" stroke-dashoffset="${dashOffset}"/>
          </svg>
          <div class="hh-ring-value">
            <strong class="optra-num">${pct}</strong><span>%</span>
          </div>
        </div>
        <div class="hh-ring-checklist">
          <div class="hh-ring-item"><span class="hh-ring-dot ${done > 0 ? 'is-done' : 'is-pending'}">${done > 0 ? '●' : '○'}</span><span>任务推进：已完成 ${done} / ${total} 项</span></div>
          <div class="hh-ring-item"><span class="hh-ring-dot ${hasFeedback ? 'is-done' : 'is-pending'}">${hasFeedback ? '●' : '○'}</span><span>${hasFeedback ? h(recommendation.item.result) : '尚未记录实际观察与结果'}</span></div>
          ${recommendation.keyItem ? `<div class="hh-ring-item"><span class="hh-ring-dot is-pending">○</span><span>待处理：${h(recommendation.keyItem.title)}</span></div>` : ''}
        </div>
        ${goalSummary(recommendation)}
      </aside>
      ${restoreBar ? `<div style="grid-column:1/-1">${restoreBar}</div>` : ''}
    </section>`;
  }

  function statistics(snapshot) {
    const stats = snapshot.stats;
    const entries = [
      { key: 'cases', title: '未结束 Case', icon: 'cases', count: stats.cases.length, unit: '个 Case', scope: '当前空间 · 含待观察' },
      { key: 'ready', title: '待外发任务', icon: 'send', count: stats.ready.length, unit: '项任务', scope: '当前空间 · 已准备交接' },
      { key: 'collaborating', title: '外部协作中', icon: 'people', count: stats.collaborating.length, unit: '项任务', scope: '当前空间 · 待承接或执行中' },
      { key: 'mine', title: '需我处理', icon: 'inbox', count: stats.mine.length, unit: '条提醒', scope: '本人 · 可见且未解决' },
    ];
    return `<section class="hh-stat-grid" aria-label="当前管理概览">${entries.map(entry => `<button class="hh-stat ${entry.key === 'mine' ? 'hh-stat-mine' : ''}" data-action="home-metric" data-kind="${entry.key}" aria-label="${entry.title}：${snapshot.localError ? '本地读取待核对' : entry.count + entry.unit}，查看相应范围"><span class="hh-stat-top"><span>${entry.title}</span><span class="hh-stat-symbol">${icon(entry.icon, 16)}</span></span><span class="hh-stat-value"><strong class="optra-num">${snapshot.localError ? '—' : entry.count}</strong><span>${entry.unit}</span></span><span class="hh-stat-scope">${snapshot.localError ? '本地读取待核对' : entry.scope}</span>${entry.key === 'mine' ? '<span class="hh-stat-detail">已读未解决仍计入</span>' : ''}</button>`).join('')}</section>`;
  }

  function dataStatus(snapshot) {
    const remote = snapshot.remote || {}, lastRemote = remote.lastRefresh ? `上次刷新 ${stamp(remote.lastRefresh)}` : '尚未刷新';
    return `<section class="hh-data-status" aria-label="数据更新范围"><span class="hh-local-stamp">${icon('check', 13)}本地业务更新：${h(stamp(snapshot.localUpdatedAt, '暂无更新记录'))}</span><div class="hh-remote-status"><span class="hh-remote-state ${remote.offline || remote.error ? 'has-issue' : ''}">${icon(remote.offline ? 'clock' : 'cloud', 14)}${remote.offline ? '远端离线' : '远端提醒'} · ${h(lastRemote)}</span><button class="hh-inline-button" data-action="inbox-refresh">${icon('refresh', 13)}手动刷新</button></div></section>${remote.offline || remote.error || !remote.lastRefresh ? `<div class="hh-remote-note ${remote.error ? 'has-error' : ''}" role="status">${icon('help', 13)}<span>${remote.error ? h(remote.error) + '。保留上次提醒和同步时间。' : remote.offline ? '本地工作可以继续。远端未接收的新进展将在恢复连接并刷新后核对。' : '当前先展示本地记录；远端提醒尚未刷新。刷新只接收提醒元数据，不接收交付正文。'}</span></div>` : ''}`;
  }

  function pendingEmpty(snapshot) {
    if (snapshot.localError) return `<div class="hh-empty hh-pending-empty"><span class="hh-empty-symbol">${icon('inbox', 24)}</span><h3>待处理范围尚未完成读取</h3><p>已有可读内容仍会保留；恢复本地读取后，再核对是否还有待办。</p><button class="btn btn-secondary btn-small" data-action="home-retry-local">重试本地读取</button></div>`;
    const personal = [];
    if (snapshot.snoozedCount) personal.push(`${snapshot.snoozedCount} 条已设为稍后处理`);
    if (snapshot.hiddenCount) personal.push(`${snapshot.hiddenCount} 条已隐藏`);
    return `<div class="hh-empty hh-pending-empty"><span class="hh-empty-symbol hh-empty-success">${icon('check', 24)}</span><h3>当前没有可见的待处理事项</h3><p>${personal.length ? h(personal.join('，')) + '。提醒偏好不改变原业务状态。' : '当前范围的本地记录暂无待办。需要时可以继续推进 Case 或建立任务。'}</p>${snapshot.remote?.offline || !snapshot.remote?.lastRefresh || snapshot.remote?.error ? '<p class="hh-empty-boundary">远端范围请以上方连接和上次刷新状态为准。</p>' : ''}<div class="hh-empty-actions">${snapshot.snoozedCount ? '<button class="btn btn-secondary btn-small" data-action="home-inbox-later">查看稍后提醒</button>' : ''}${snapshot.hiddenCount ? '<button class="btn btn-secondary btn-small" data-action="home-inbox-hidden">查看隐藏提醒</button>' : ''}<button class="btn btn-quiet btn-small" data-action="home-inbox-all">打开待处理中心</button></div></div>`;
  }

  function pendingCard(snapshot) {
    const pending = snapshot.pending || [], visible = pending.slice(0, 5);
    return `<section id="home-pending" aria-labelledby="hh-pending-title">
      <div class="hh-block-head">
        <div>
          <span class="eyebrow">DECISION QUEUE</span>
          <h2 id="hh-pending-title">需要你处理 <span class="hh-count">${snapshot.localError ? '待核对' : pending.length}</span></h2>
          <p class="hh-block-sub">${snapshot.localError ? '当前保留已读取的内容，完整范围待恢复后核对。' : `展示 ${visible.length} / 共 ${pending.length} 条 · 与待处理中心使用同一范围`}</p>
        </div>
        <button class="text-link" data-action="home-inbox-all">查看全部 →</button>
      </div>
      <div class="card hh-pending">
        <div class="hh-pending-list">${visible.length ? visible.map(item => D.inboxHomeRow(item)).join('') : pendingEmpty(snapshot)}</div>
        <footer class="hh-pending-footer">
          <span>${icon('help', 13)}已读未解决仍保留，稍后和隐藏沿用个人设置。</span>
          <button class="btn btn-dark btn-small" data-action="home-assistant">${icon('sparkle', 14)}梳理下一步</button>
        </footer>
      </div>
    </section>`;
  }

  function recentActivity(snapshot) {
    const activities = (snapshot.activities || []).slice(0, 5);
    return `<section class="hh-activities" id="home-activity" aria-labelledby="hh-activity-title">
      <div class="hh-block-head">
        <div>
          <span class="eyebrow">ACTUAL ACTIVITY</span>
          <h2 id="hh-activity-title">最近业务动态</h2>
          <p class="hh-block-sub">最近 ${activities.length} 条 · 按实际记录时间</p>
        </div>
      </div>
      <div class="hh-activity-list">${activities.length ? activities.map(activity => `<button class="hh-activity-row" data-action="home-activity" data-id="${h(activity.id)}"><span class="hh-activity-dot ${activity.source === 'remote' ? 'is-remote' : ''}"></span><span class="hh-activity-content"><strong>${h(activity.text || activity.title)}</strong>${activity.title && activity.title !== activity.text ? `<span class="hh-activity-object">${h(activity.title)}</span>` : ''}<span class="hh-activity-meta"><span>${h(activity.actor || '操作者未提供')} · ${activity.source === 'remote' ? '外部记录' : '本地记录'}</span><time datetime="${h(activity.at || '')}">${h(stamp(activity.at))}</time></span></span>${icon('chevron', 13)}</button>`).join('') : `<div class="card hh-empty hh-activity-empty"><span class="hh-empty-symbol">${icon('clock', 22)}</span><h3>${snapshot.localError ? '业务动态暂待核对' : '还没有业务变化记录'}</h3><p>${snapshot.localError ? '恢复读取后再确认近期活动。' : '创建、交接、验收和确认发布等动作会在这里留痕。浏览和草稿输入不记为业务动态。'}</p></div>`}</div>
      <p class="hh-activity-foot">点击动态回到对应对象或准确版本；完整过程在原对象中查看。</p>
    </section>`;
  }

  function caseList(snapshot) {
    const items = snapshot.filteredCases || [], shown = items.slice(0, 5), unfinished = snapshot.stats.cases || [];
    const filters = [['unfinished', '全部未结束'], ['active', '推进中'], ['observing', '待观察']];
    let body;
    if (shown.length) body = `<div class="hh-case-list">${shown.map(item => {
      const reminders = (snapshot.pending || []).filter(reminder => parentCase(reminder) === item.id).length;
      const tasks = D.state.tasks.filter(task => task.caseId === item.id && (D.homeTaskInSpace ? D.homeTaskInSpace(task) : !task.workspaceId || task.workspaceId === D.state.workspace?.id));
      const changedAt = D.homeCaseChangedAt?.(item);
      return `<button class="hh-case-row" data-go="case/${h(item.id)}"><span class="hh-case-list-icon">${icon('cases', 16)}</span><span class="hh-case-row-main"><strong>${h(item.title)}</strong><span><span>${h(ownerName(item))}</span><span class="optra-num">${tasks.length} 项任务</span><span class="optra-num">最近变化 ${h(stamp(changedAt ? new Date(changedAt).toISOString() : item.updatedAt || item.updated, '时间未提供'))}</span></span></span><span class="hh-case-row-end">${reminders ? `<span class="hh-case-pending optra-num">${reminders} 条待处理</span>` : ''}${D.badge(item.status)}${icon('chevron', 15)}</span></button>`;
    }).join('')}</div>`;
    else if (snapshot.localError) body = '<div class="hh-empty"><h3>当前 Case 清单待核对</h3><p>本地部分记录未完成读取，恢复后再确认筛选结果。</p><button class="btn btn-secondary btn-small" data-action="home-retry-local">重试本地读取</button></div>';
    else if (unfinished.length) body = '<div class="hh-empty"><span class="hh-empty-symbol">' + icon('cases', 23) + '</span><h3>当前筛选没有 Case</h3><p>可以切回全部未结束事项，继续查看待观察或推进中的工作。</p><button class="btn btn-secondary btn-small" data-action="home-case-filter" data-filter="unfinished">查看全部未结束</button></div>';
    else body = `<div class="hh-empty"><span class="hh-empty-symbol">${icon('cases', 25)}</span><h3>${snapshot.isNew ? '从一件值得推进的事开始' : '当前没有未结束的 Case'}</h3><p>${snapshot.isNew ? '先记下业务问题与预期结果，战略、正式目标和项目都可以后续按需关联。' : '历史事项可以继续回看；仍需处理的交付与提醒保留在上方。'}</p><div class="hh-empty-actions"><button class="btn btn-primary btn-small" data-action="new-case">${icon('plus', 14)}新建 Case</button>${snapshot.isNew ? '<button class="btn btn-quiet btn-small" data-action="help-start-onboarding">了解入门步骤</button>' : '<button class="btn btn-quiet btn-small" data-action="home-case-history">回看全部 Case</button>'}</div></div>`;

    return `<section class="hh-cases-section" id="home-cases" aria-labelledby="hh-cases-title">
      <div class="hh-block-head">
        <div>
          <span class="eyebrow">DECISION CASE SPACE</span>
          <h2 id="hh-cases-title">持续推进的 Case</h2>
          <p class="hh-block-sub">${snapshot.localError ? '已保留可读取的事项' : `展示 ${shown.length} / 共 ${items.length} 个 · 需我处理的事项优先`}</p>
        </div>
        <button class="text-link" data-action="home-cases-all">全部 Case →</button>
      </div>
      <div class="card hh-cases">
        <div class="hh-case-filters" role="group" aria-label="首页 Case 范围">${filters.map(([value, label]) => `<button class="${snapshot.caseFilter === value ? 'active' : ''}" id="home-case-filter-${value}" data-action="home-case-filter" data-filter="${value}" aria-pressed="${snapshot.caseFilter === value}">${label}</button>`).join('')}</div>
        ${body}
      </div>
    </section>`;
  }

  D.views.home = function () {
    const snapshot = D.homeSnapshot();
    const stats = snapshot.stats;
    return `<div class="hh-home">
      <header class="page-heading hh-heading">
        <div>
          <span class="eyebrow">${h(dateLabel(snapshot.now))} · DECISION OVERVIEW</span>
          <h1 class="page-title">今天，先推进重要的判断。</h1>
          <p class="page-description">${h(D.state.workspace.name)} · ${snapshot.localError ? '本地记录待核对' : `${stats.cases.length} 个未结束 Case 正在推进，${stats.mine.length} 项等待你处理。`}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary" data-action="new-task">${icon('plus', 15)}新建任务</button>
          <button class="btn btn-primary" data-action="new-case">${icon('plus', 15)}新建 Case</button>
        </div>
      </header>
      ${snapshot.localError ? `<div class="callout callout-amber hh-local-error" role="alert">${icon('help', 19)}<div><strong>部分本地记录暂不可读</strong><p>以下保留可读取的内容，概览总数暂待核对；不会把读取失败当成没有事项。</p></div><button class="btn btn-secondary btn-small" data-action="home-retry-local">重试读取</button></div>` : ''}
      ${recommendationHero(snapshot)}
      <div class="hh-metrics-block">
        ${statistics(snapshot)}
        ${dataStatus(snapshot)}
      </div>
      <div class="hh-editorial-grid">
        ${pendingCard(snapshot)}
        ${recentActivity(snapshot)}
      </div>
      ${caseList(snapshot)}
    </div>`;
  };

  D.actions['home-metric'] = element => {
    if (element.dataset.kind === 'cases') D.go('cases', { view: { caseIndex: 'cases', caseFilter: 'unfinished', caseQuery: '', caseView: 'list', caseScope:'all',caseSort:'recent' } });
    else if (element.dataset.kind === 'ready') { D.tEnsure();Object.assign(D.state.personal.taskDirectory.all,{filter:'ready',query:'',scope:'all',caseId:'',projectId:'',person:''});D.go('tasks', { view: { taskCenterTab: 'all', taskFilter: 'ready', taskSearch: '' } }); }
    else if (element.dataset.kind === 'collaborating') { D.tEnsure();Object.assign(D.state.personal.taskDirectory.all,{filter:'collaborating',query:'',scope:'all',caseId:'',projectId:'',person:''});D.go('tasks', { view: { taskCenterTab: 'all', taskFilter: 'collaborating', taskSearch: '' } }); }
    else if (element.dataset.kind === 'mine') D.openHomeInbox();
  };
  D.actions['home-inbox-all'] = () => D.openHomeInbox();
  D.actions['home-inbox-hidden'] = () => { D.openHomeInbox(); D.actions['inbox-view']?.({ dataset: { value: 'hidden' } }); };
  D.actions['home-inbox-later'] = () => { D.openHomeInbox(); D.actions['inbox-view']?.({ dataset: { value: 'later' } }); };
  D.actions['home-case-filter'] = element => { D.ui.homeCaseFilter = element.dataset.filter; D.render(); };
  D.actions['home-cases-all'] = () => {
    const filter = D.homeSnapshot().caseFilter;
    D.go('cases', { view: { caseIndex: 'cases', caseFilter: filter, caseQuery: '', caseView: 'list',caseScope:'all',caseSort:'recent' } });
  };
  D.actions['home-case-history'] = () => D.go('cases', { view: { caseIndex: 'cases', caseFilter: 'all', caseQuery: '', caseView: 'list',caseScope:'all',caseSort:'recent' } });
  D.actions['home-recommend-collapse'] = () => { const preference = homePreference(); preference.collapsed = !preference.collapsed; D.commit(); };
  D.actions['home-recommend-hide'] = element => D.homeHideRecommendation(element.dataset.id);
  D.actions['home-recommend-restore'] = () => D.homeRestoreRecommendations();
  D.actions['home-activity'] = element => D.openHomeActivity(element.dataset.id);
  D.actions['home-assistant'] = () => D.openAssistant('请根据当前空间、需我处理的事项和近期业务变化，帮我梳理下一步，并给出相关对象依据。', null, { mode: 'home-management', contextRoute: 'home' });
  D.actions['home-cases'] = () => D.actions['home-metric']({ dataset: { kind: 'cases' } });
  D.actions['home-running'] = () => D.actions['home-metric']({ dataset: { kind: 'collaborating' } });
  D.actions['home-reviews'] = () => D.openHomeInbox();
})(window.Demo);
