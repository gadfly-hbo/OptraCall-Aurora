(function (D) {
  'use strict';
  const h = D.h, icon = D.icon;

  const CASE_COLORS = ['#2563EB', '#0D9488', '#D97706', '#7C3AED', '#DB2777', '#059669'];
  const FOLDER_META = [
    { id: 'inbox', icon: 'inboxIn', label: '收件箱', desc: '待收回验收、需补充或有新回执的任务' },
    { id: 'drafts', icon: 'draft', label: '草稿箱', desc: '待完善或待外发的任务说明书' },
    { id: 'sent', icon: 'send', label: '已外发', desc: '已发出等待承接或外部执行中的任务' },
    { id: 'all', icon: 'mail', label: '全部任务', desc: '当前工作空间内的全部外发与收回任务' },
    { id: 'archive', icon: 'archive', label: '已归档', desc: '已完成验收或已终止的任务记录' },
  ];

  D.mailFolderMeta = id => FOLDER_META.find(item => item.id === id) || FOLDER_META[0];
  D.mailCaseColor = caseId => {
    const idx = D.state.cases.findIndex(c => c.id === caseId);
    return CASE_COLORS[(idx >= 0 ? idx : 0) % CASE_COLORS.length];
  };

  function isInboxTask(task) {
    if (['review', 'changes'].includes(task.status)) return true;
    if (!['draft', 'ready', 'done', 'terminated'].includes(task.status) && (D.tPending(task).length > 0 || D.tNeeds(task).length > 0)) return true;
    return false;
  }

  const STATUS_RANK = { review: 0, changes: 1, running: 2, queued: 3, ready: 4, draft: 5, done: 6, terminated: 7 };

  D.mailBuckets = () => {
    const tasks = D.state.tasks.filter(D.homeTaskInSpace);
    return {
      inbox: tasks.filter(isInboxTask),
      drafts: tasks.filter(t => ['draft', 'ready'].includes(t.status)),
      sent: tasks.filter(t => ['queued', 'running'].includes(t.status)),
      all: tasks,
      archive: tasks.filter(t => ['done', 'terminated'].includes(t.status)),
    };
  };

  D.mailFolderCounts = () => {
    const buckets = D.mailBuckets();
    const byCase = {};
    for (const c of D.state.cases.filter(D.inHomeWorkspace)) {
      byCase[c.id] = buckets.all.filter(t => t.caseId === c.id && !D.tEnded(t)).length;
    }
    return {
      inbox: buckets.inbox.length,
      drafts: buckets.drafts.length,
      sent: buckets.sent.length,
      all: buckets.all.length,
      archive: buckets.archive.length,
      byCase,
    };
  };

  function formatShortDate(value) {
    if (!value) return '待定';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [, m, d] = value.split('-');
      return `${Number(m)}/${Number(d)}`;
    }
    const parsed = new Date(value);
    if (Number.isFinite(parsed.getTime())) {
      return parsed.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric' });
    }
    return String(value);
  }

  function formatStamp(value, fallback = '时间未记录') {
    if (!value) return fallback;
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) return String(value);
    return parsed.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  function taskDirectionBadge(task) {
    const hasDeliveries = (task.deliveries || []).some(d => d.received);
    if (task.status === 'review' || (task.status === 'done' && hasDeliveries)) return { text: '↙ 收回', tone: 'return' };
    if (task.status === 'changes') return { text: '↩ 需补充', tone: 'warn' };
    if (['queued', 'running'].includes(task.status)) return { text: '↗ 在途', tone: 'sent' };
    if (['draft', 'ready'].includes(task.status)) return { text: '✎ 草稿', tone: 'draft' };
    return { text: '✓ 归档', tone: 'done' };
  }

  function taskPreviewSnippet(task) {
    const deliveries = (task.deliveries || []).filter(d => D.eSafeTree?.(d) ?? true);
    const latestDelivery = deliveries.at(-1);
    if (latestDelivery?.summary) return latestDelivery.summary;
    const latestHistory = (task.history || [])[0];
    if (latestHistory?.text) return latestHistory.text;
    return task.brief?.deliverables || task.brief?.background || '暂无摘要说明';
  }

  function visibleThreads() {
    const buckets = D.mailBuckets();
    const folder = D.ui.mailFolder || 'inbox';
    const caseFilter = D.ui.mailCaseFilter || '';
    const quick = D.ui.mailQuickFilter || 'all';
    const query = String(D.ui.mailQuery || '').trim().toLowerCase();

    const folderList = buckets[folder] || buckets.inbox;
    let list = caseFilter ? folderList.filter(t => t.caseId === caseFilter) : folderList;
    if (quick === 'needs') {
      list = list.filter(t => isInboxTask(t));
    } else if (quick === 'delivered') {
      list = list.filter(t => (t.deliveries || []).some(d => d.received));
    }
    if (query) {
      list = list.filter(t => {
        const c = D.findCase(t.caseId);
        const deliveryText = (t.deliveries || []).map(d => `${d.title || ''} ${d.summary || ''}`).join(' ');
        const hay = `${t.title} ${t.code} ${t.executor || ''} ${t.owner || ''} ${c?.title || ''} ${deliveryText}`.toLowerCase();
        return hay.includes(query);
      });
    }
    return list.slice().sort((a, b) => {
      const pa = D.tPending(a).length > 0 ? -1 : (STATUS_RANK[a.status] ?? 9);
      const pb = D.tPending(b).length > 0 ? -1 : (STATUS_RANK[b.status] ?? 9);
      return pa - pb;
    });
  }

  function threadRowHTML(task, selectedId) {
    const c = D.findCase(task.caseId);
    const dir = taskDirectionBadge(task);
    const unread = ['review', 'changes'].includes(task.status) || D.tPending(task).length > 0 || D.tNeeds(task).length > 0;
    const active = task.id === selectedId;
    const counterparty = task.executor
      ? task.executor
      : (['draft', 'ready'].includes(task.status) ? '草稿 · 未指定收件方' : '外部待承接');
    const latestDelivery = (task.deliveries || []).filter(d => d.received).at(-1);
    const refCount = (task.contextRefs || []).length;
    const caseColor = D.mailCaseColor(task.caseId);

    return `<button type="button" class="mail-thread-item ${active ? 'is-selected' : ''} ${unread ? 'is-unread' : ''}" data-action="mail-select" data-id="${h(task.id)}" aria-current="${active ? 'true' : 'false'}">
      <div class="mail-thread-dot-col">${unread ? '<span class="mail-unread-dot" aria-label="需关注"></span>' : ''}</div>
      <div class="mail-thread-main">
        <div class="mail-thread-top">
          <span class="mail-thread-sender">${h(counterparty)}</span>
          <span class="mail-thread-top-right">
            <span class="mail-dir-pill is-${dir.tone}">${h(dir.text)}</span>
            <time class="mail-thread-date">${h(formatShortDate(latestDelivery?.submittedAt || task.due))}</time>
          </span>
        </div>
        <div class="mail-thread-subject">${h(task.title)}</div>
        <div class="mail-thread-snippet">${h(taskPreviewSnippet(task))}</div>
        <div class="mail-thread-meta">
          ${c ? `<span class="mail-case-tag"><i style="background:${h(caseColor)}"></i>${h(c.title)}</span>` : ''}
          ${D.tStatusBadge ? D.tStatusBadge(task) : D.badge(task.status)}
          ${latestDelivery ? `<span class="mail-attach-chip">${icon('paperclip', 11)}交付 v${h(latestDelivery.version)}</span>` : refCount ? `<span class="mail-attach-chip">${icon('paperclip', 11)}${refCount} 份资料</span>` : ''}
        </div>
      </div>
    </button>`;
  }

  function briefInlineEditor(task, draft) {
    const error = D.ui.briefError?.taskId === task.id ? D.ui.briefError.message : '';
    return `<section class="mail-message-card mail-msg-outbound is-editing" id="b-brief-main">
      <header class="mail-msg-head">
        <div class="mail-msg-sender">
          ${D.avatar(task.owner)}
          <div>
            <strong>编辑外发说明书 · 基于 v${h(draft.baseVersion)}</strong>
            <span>修改后请保存为新版本，保存不会自动外发</span>
          </div>
        </div>
        <span class="badge badge-blue"><i></i>编辑稿</span>
      </header>
      ${error ? `<div class="callout callout-amber" role="alert">${h(error)}</div>` : ''}
      <form data-form="b-save" class="mail-brief-editor" id="b-editor-form">
        ${D.bEditorIdentity(task, draft)}
        <div class="field">
          <label for="b-editor-body">说明书正文（Markdown）</label>
          <textarea id="b-editor-body" name="body" rows="12" spellcheck="false" placeholder="写清楚背景、交付物、范围约束与验收标准…">${h(draft.body ?? '')}</textarea>
        </div>
        <div class="form-grid">
          <div class="field"><label for="b-reason-input">本次修改说明（可选）</label><input id="b-reason-input" name="reason" value="${h(draft.reason || '')}" placeholder="例如：补充验收口径"></div>
          <div class="field"><label for="b-provider-input">内容提供者（可选）</label><input id="b-provider-input" name="providedBy" value="${h(draft.providedBy || '')}" placeholder="与保存人分别记录"></div>
        </div>
        ${D.bReferenceHTML ? `<details class="mail-editor-refs"><summary>${icon('paperclip', 14)}随信附带参考资料</summary><div class="mail-editor-refs-body">${D.bReferenceHTML(task, draft, { editable: true })}</div></details>` : ''}
        <div class="mail-msg-actions">
          <button class="btn btn-primary btn-small" type="submit">${icon('check', 13)}保存新版本</button>
          <button type="button" class="btn btn-secondary btn-small" data-action="b-cancel-edit" data-id="${h(task.id)}">退出编辑（保留草稿）</button>
          <button type="button" class="btn btn-quiet btn-small" data-action="b-discard-draft" data-id="${h(task.id)}">丢弃编辑稿</button>
        </div>
      </form>
    </section>`;
  }

  function outboundMessageHTML(task, summary, caps, hasDeliveries) {
    D.bEnsure(task);
    const editing = D.ui.briefEditingTask === task.id && D.bCanEdit(task);
    const draft = D.bDraft(task, editing);
    if (editing && draft) return briefInlineEditor(task, draft);

    const state = D.bVersionState(task);
    const record = state.status === 'foreign' ? null : state.record;
    const isExpanded = D.ui.mailBriefExpanded[task.id] != null ? !!D.ui.mailBriefExpanded[task.id] : !hasDeliveries;
    const active = summary.active;
    const refCount = (record?.contextRefs || task.contextRefs || []).length;

    let bodyHTML = '';
    if (state.status !== 'ready') {
      bodyHTML = `<p class="muted small">${h(state.reason || '当前说明书版本暂不可读。')}</p>`;
    } else if (record?.body && D.bMarkdown) {
      bodyHTML = `<div class="mail-markdown-body">${D.bMarkdown(record.body, { prefix: `mail-b-${task.id}-v${record.version}-` })}</div>`;
    } else if (task.brief) {
      const fields = [['背景与目的', task.brief.background], ['交付物要求', task.brief.deliverables], ['范围与约束', task.brief.constraints], ['验收标准', task.brief.acceptance]];
      bodyHTML = `<div class="mail-brief-sections">${fields.map(([label, val]) => `<div class="mail-brief-sec"><h4>${label}</h4><p>${h(val || '尚未填写')}</p></div>`).join('')}</div>`;
    }

    const refsHTML = record && D.bReferenceHTML
      ? `<div class="mail-attachments-block"><div class="mail-attachments-title">${icon('paperclip', 13)}随信附带资料${refCount ? ` (${refCount})` : ''}</div>${D.bReferenceHTML(task, record, { editable: false })}</div>`
      : '';

    const snippetText = task.brief?.deliverables || task.brief?.background || '查看完整任务说明书正文与参考资料';

    return `<section class="mail-message-card mail-msg-outbound ${isExpanded ? 'is-open' : 'is-collapsed'}">
      <header class="mail-msg-head">
        <div class="mail-msg-sender">
          ${D.avatar(task.owner)}
          <div>
            <strong>${h(task.owner || '负责人')} <span>→ ${h(task.executor || '待指定收件方')}</span></strong>
            <span>发出 · 任务说明书 v${h(task.briefVersion)}${active ? ` · 交接于 ${h(formatStamp(active.at, '已登记'))}` : ' · 尚未外发'}</span>
          </div>
        </div>
        <div class="mail-msg-head-right">
          <span class="badge badge-${active ? 'blue' : 'gray'}"><i></i>${active ? '已发出说明书' : '本地草稿'}</span>
          <button type="button" class="btn btn-quiet btn-small" data-action="mail-toggle-brief" data-id="${h(task.id)}" aria-expanded="${isExpanded}">
            ${isExpanded ? '收起正文' : '展开正文'} ${icon('down', 12)}
          </button>
        </div>
      </header>
      ${isExpanded ? `
        <div class="mail-msg-body">
          ${bodyHTML}
          ${refsHTML}
        </div>
        <footer class="mail-msg-actions">
          ${D.bCanEdit(task) ? `<button type="button" class="btn btn-secondary btn-small" data-action="b-edit" data-id="${h(task.id)}">${icon('edit', 13)}编辑说明书</button>` : ''}
          <button type="button" class="btn btn-quiet btn-small" data-action="b-history" data-id="${h(task.id)}">${icon('clock', 13)}版本记录 (v${h(task.briefVersion)})</button>
          ${caps.canPrepare ? `<button type="button" class="btn btn-primary btn-small" data-action="e-dispatch" data-id="${h(task.id)}">${icon('send', 13)}外发任务</button>` : ''}
          ${active && summary.currentSavedVersion !== active.briefVersion && caps.canRevise ? `<button type="button" class="btn btn-secondary btn-small" data-action="e-update-requirements" data-id="${h(task.id)}" data-handoff="${h(active.id)}">同步新版 v${h(summary.currentSavedVersion)} 给对方</button>` : ''}
        </footer>
      ` : `
        <button type="button" class="mail-collapsed-preview" data-action="mail-toggle-brief" data-id="${h(task.id)}">
          <span>${h(snippetText)}</span>
          <small>点击展开完整说明书 v${h(task.briefVersion)}${refCount ? ` · ${refCount} 份参考资料` : ''}</small>
        </button>
      `}
    </section>`;
  }

  function activityMessageHTML(task, summary, caps) {
    const active = summary.active;
    const life = summary.life;
    const pendingRemote = summary.pendingRemote || [];
    const pendingIntents = summary.pendingIntents || [];
    const messages = (life?.messages || []).filter(m => D.eSafeTree?.(m) ?? true);
    const historyRows = D.tHistory ? D.tHistory(task) : [];

    if (!active && !pendingRemote.length && !pendingIntents.length && !messages.length && historyRows.length <= 1) {
      return '';
    }

    const canSim = active && life?.send === 'sent' && !D.tEnded(task);

    return `<section class="mail-message-card mail-msg-transit">
      <header class="mail-msg-head">
        <div class="mail-msg-sender">
          <span class="mail-transit-icon">${icon('refresh', 15)}</span>
          <div>
            <strong>在途回执与协作往来</strong>
            <span>外部最后已知：${h(summary.known.label)}${summary.lastReceivedAt ? ` · 上次接收 ${h(formatStamp(summary.lastReceivedAt))}` : ''}</span>
          </div>
        </div>
        ${pendingRemote.length ? `<button type="button" class="btn btn-primary btn-small" data-action="e-receive" data-id="${h(task.id)}">${icon('refresh', 13)}收取 ${pendingRemote.length} 条新回执</button>` : caps.canReceive ? `<button type="button" class="btn btn-quiet btn-small" data-action="e-receive" data-id="${h(task.id)}">${icon('refresh', 13)}检查回执</button>` : ''}
      </header>
      <div class="mail-msg-body">
        ${pendingRemote.length ? `<div class="mail-remote-alert"><strong>发现 ${pendingRemote.length} 条未收取的外部动态</strong><span>包含外部回执或新交付，点击“收取新回执”以拉取到本地收件箱。</span></div>` : ''}
        ${pendingIntents.length ? `<div class="mail-intents-strip">${pendingIntents.map(intent => `<div class="mail-intent-chip"><span>待送达请求（${h(intent.kind)} · ${h(intent.status)}）</span><div><button type="button" class="text-link" data-action="${intent.status === 'unknown' ? 'e-intent-query' : 'e-intent-retry'}" data-id="${h(task.id)}" data-intent="${h(intent.id)}">${intent.status === 'unknown' ? '核对结果' : '继续发送'}</button></div></div>`).join('')}</div>` : ''}
        <ul class="mail-timeline-list">
          ${messages.slice().reverse().map(m => `<li><span class="mail-tl-badge">${h(m.kind === 'blocker' ? '阻塞' : m.kind === 'clarification' ? '澄清' : m.kind === 'reply' ? '回复' : '协作')}</span><div><strong>${h(m.actor?.label || m.actor?.name || m.actor || '协作者')}</strong><p>${h(m.text || '')}</p></div><time>${h(formatStamp(m.receivedAt || m.at, ''))}</time></li>`).join('')}
          ${historyRows.slice(0, 4).map(ev => `<li><span class="mail-tl-dot"></span><div><span>${h(ev.text || '过程记录')}</span></div><time>${h(ev.legacyTime || formatStamp(ev.at, ''))}</time></li>`).join('')}
        </ul>
      </div>
      ${(caps.canMessage || caps.canWithdraw || caps.canStop || canSim) ? `<footer class="mail-msg-actions mail-transit-footer">
        <div class="mail-msg-action-group">
          ${caps.canMessage && active ? `<button type="button" class="btn btn-secondary btn-small" data-action="e-message" data-id="${h(task.id)}" data-handoff="${h(active.id)}">发消息 / 澄清</button>` : ''}
          ${caps.canWithdraw && active ? `<button type="button" class="btn btn-quiet btn-small" data-action="e-withdraw" data-id="${h(task.id)}" data-handoff="${h(active.id)}">撤回外发</button>` : ''}
          ${caps.canStop && active ? `<button type="button" class="btn btn-quiet btn-small" data-action="e-stop" data-id="${h(task.id)}" data-handoff="${h(active.id)}">请求停止</button>` : ''}
        </div>
        ${canSim ? `<div class="mail-sim-strip"><span>演示模拟对方回信：</span><button type="button" class="mail-sim-btn" data-action="e-sim-claim" data-id="${h(task.id)}" data-handoff="${h(active.id)}">承接</button><button type="button" class="mail-sim-btn" data-action="e-sim-start" data-id="${h(task.id)}" data-handoff="${h(active.id)}">开始</button><button type="button" class="mail-sim-btn" data-action="e-sim-submit" data-id="${h(task.id)}" data-handoff="${h(active.id)}">提交交付</button><button type="button" class="mail-sim-btn" data-action="e-sim-message" data-id="${h(task.id)}" data-handoff="${h(active.id)}">请求澄清</button>${life.control ? `<button type="button" class="mail-sim-btn" data-action="e-sim-control-ack" data-id="${h(task.id)}" data-handoff="${h(active.id)}">确认撤回/停止</button>` : ''}</div>` : ''}
      </footer>` : ''}
    </section>`;
  }

  function deliveryCardHTML(task, delivery, summary) {
    const state = D.eDeliveryState(task, delivery);
    if (!state.readable) {
      return `<section class="mail-message-card mail-msg-delivery"><p class="muted">该份交付记录暂不可读，原身份保留。</p></section>`;
    }
    const receipt = D.eReceiptOf(task, delivery);
    const basis = D.eDeliveryBasis(task, delivery);
    const review = D.eReviewOf(task, delivery);
    const handoffId = basis.handoff?.id || delivery.handoffId || '';
    const dData = `data-id="${h(task.id)}" data-delivery="${h(delivery.id)}" data-version="${h(delivery.version)}" ${handoffId ? `data-handoff="${h(handoffId)}"` : ''}`;
    const decisionLabels = { accepted: ['已验收收回', 'green'], supplement: ['已要求补充', 'amber'], rejected: ['不予通过', 'red'] };
    const [revLabel, revColor] = review ? (decisionLabels[review.decision] || ['已核对', 'gray']) : ['待验收收回', 'amber'];
    const artifacts = delivery.artifacts || [];
    const statuses = receipt.materialStatus || [];

    return `<section class="mail-message-card mail-msg-delivery ${review ? 'is-reviewed' : 'is-pending-review'}">
      <header class="mail-msg-head">
        <div class="mail-msg-sender">
          ${D.avatar(delivery.author || task.executor || '外')}
          <div>
            <strong>${h(delivery.author || task.executor || '外部执行者')} <span>→ ${h(task.owner || '我')}</span></strong>
            <span>收回 · 交付 v${h(delivery.version)} · ${h(delivery.submittedAt ? formatStamp(delivery.submittedAt) : delivery.date || '已接收')}</span>
          </div>
        </div>
        <div class="mail-msg-head-right">
          <span class="badge badge-${receipt.fullyPreserved ? 'green' : 'amber'}"><i></i>${receipt.fullyPreserved ? '原件已保全' : '材料待补收'}</span>
          <span class="badge badge-${revColor}"><i></i>${h(revLabel)}</span>
        </div>
      </header>
      <div class="mail-msg-body">
        <div class="mail-delivery-title-row">
          <h3>${h(delivery.title || '外部提交交付')}</h3>
          <span class="small muted">${delivery.kind === 'stage' ? '阶段成果' : '最终交付'} · 依据说明书 v${h(basis.handoff?.briefVersion ?? delivery.briefVersion ?? task.briefVersion)}</span>
        </div>
        ${delivery.summary ? `<p class="mail-delivery-summary">${h(delivery.summary)}</p>` : ''}
        ${delivery.content ? `<div class="mail-delivery-content">${h(delivery.content).replace(/\n/g, '<br>')}</div>` : ''}
        ${artifacts.length ? `<div class="mail-attachments-block">
          <div class="mail-attachments-title">${icon('paperclip', 13)}随信交付附件 (${artifacts.length})</div>
          <div class="mail-attachment-grid">${artifacts.map(art => {
            const st = statuses.find(s => s.artifactId === art.id);
            const saved = st?.status === 'preserved';
            return `<div class="mail-attachment-file">
              <span>${icon(art.kind === 'link' ? 'link' : 'file', 15)}</span>
              <div>
                <strong>${h(art.name || '交付文件')}</strong>
                <small>${art.kind === 'link' ? '外部链接' : saved ? '已本地保全' : '待补收'}</small>
              </div>
              ${saved && art.kind === 'file' ? `<button type="button" class="btn btn-quiet btn-small" data-action="e-artifact-download" ${dData} data-artifact="${h(art.id)}">下载</button>` : `<button type="button" class="btn btn-quiet btn-small" data-action="e-delivery-open" ${dData}>查看</button>`}
            </div>`;
          }).join('')}</div>
        </div>` : ''}
        ${review ? `<div class="mail-review-note">
          <strong>${h(revLabel)}</strong> · ${h(review.actor?.label || review.actor?.name || review.actor || '负责人')} · ${h(formatStamp(review.at, ''))}
          ${review.reason ? `<p>${h(review.reason)}</p>` : ''}
        </div>` : ''}
      </div>
      <footer class="mail-msg-actions">
        <button type="button" class="btn btn-secondary btn-small" data-action="e-delivery-open" ${dData}>${icon('file', 13)}阅读完整原件与验收依据</button>
        ${!receipt.fullyPreserved ? `<button type="button" class="btn btn-secondary btn-small" data-action="e-receive-retry" ${dData}>补收缺失材料</button>` : ''}
        ${review && D.eGuard(task, 'correct').ok ? `<button type="button" class="btn btn-quiet btn-small" data-action="e-review-correct" ${dData}>更正验收记录</button>` : ''}
        ${basis.ok && D.eGuard(task, 'new').ok ? `<button type="button" class="btn btn-quiet btn-small" data-action="e-review-task" ${dData}>发起专业审阅</button>` : ''}
      </footer>
    </section>`;
  }

  function readerPaneHTML(task) {
    if (!task) {
      const counts = D.mailFolderCounts();
      return `<div class="mail-reader-empty">
        <div class="mail-reader-empty-card">
          <span class="mail-empty-emblem">${icon('mail', 28)}</span>
          <h2>任务外发与收回信箱</h2>
          <p>像处理邮件一样管理工作：左边撰写任务说明书并外发，右边查收外部执行者回传的交付成果并一键验收。</p>
          <div class="mail-empty-stats">
            <div><strong>${counts.inbox}</strong><span>收件箱待处理</span></div>
            <div><strong>${counts.drafts}</strong><span>草稿待外发</span></div>
            <div><strong>${counts.sent}</strong><span>在途执行中</span></div>
          </div>
          <div class="mail-empty-actions">
            <button type="button" class="btn btn-primary" data-action="new-task">${icon('draft', 15)}撰写新任务</button>
            <button type="button" class="btn btn-secondary" data-action="mail-folder" data-folder="all">查看全部任务</button>
          </div>
        </div>
      </div>`;
    }

    D.eEnsure(task);
    const summary = D.eSummary(task);
    const caps = D.eCapabilities(task);
    const source = D.tSource(task);
    const deliveries = (task.deliveries || []).filter(d => D.eSafeTree?.(d) ?? true);
    const latestDelivery = deliveries.slice().reverse().find(d => !D.eReviewOf(task, d)) || deliveries.at(-1);
    const latestState = latestDelivery ? D.eDeliveryState(task, latestDelivery) : null;
    const latestBasis = latestDelivery ? D.eDeliveryBasis(task, latestDelivery) : null;
    const latestHandoffId = latestBasis?.handoff?.id || latestDelivery?.handoffId || summary.active?.id || '';
    const dData = latestDelivery ? `data-id="${h(task.id)}" data-delivery="${h(latestDelivery.id)}" data-version="${h(latestDelivery.version)}" ${latestHandoffId ? `data-handoff="${h(latestHandoffId)}"` : ''}` : '';
    const canReviewLatest = Boolean(latestDelivery && latestState?.canReview && !D.eReviewOf(task, latestDelivery));
    const caseColor = D.mailCaseColor(task.caseId);

    // Sticky top toolbar buttons
    let primaryToolbar = '';
    if (canReviewLatest) {
      primaryToolbar = `
        <button type="button" class="btn btn-primary btn-small" data-action="e-review" ${dData} data-decision="accepted">${icon('check', 14)}验收收回</button>
        <button type="button" class="btn btn-secondary btn-small" data-action="e-supplement" ${dData}>${icon('reply', 14)}退回补充</button>
        <button type="button" class="btn btn-quiet btn-small" data-action="e-review" ${dData} data-decision="rejected">不予通过</button>`;
    } else if (['draft', 'ready'].includes(task.status) || (task.status === 'changes' && caps.canPrepare)) {
      primaryToolbar = `
        <button type="button" class="btn btn-primary btn-small" data-action="e-dispatch" data-id="${h(task.id)}">${icon('send', 14)}外发任务</button>
        ${D.bCanEdit(task) ? `<button type="button" class="btn btn-secondary btn-small" data-action="b-edit" data-id="${h(task.id)}">${icon('edit', 14)}编辑说明书</button>` : ''}`;
    } else if (['queued', 'running'].includes(task.status)) {
      primaryToolbar = `
        <button type="button" class="btn btn-primary btn-small" data-action="e-receive" data-id="${h(task.id)}">${icon('refresh', 14)}收取回执</button>
        ${caps.canMessage && summary.active ? `<button type="button" class="btn btn-secondary btn-small" data-action="e-message" data-id="${h(task.id)}" data-handoff="${h(summary.active.id)}">发消息 / 澄清</button>` : ''}`;
    } else if (task.status === 'done') {
      primaryToolbar = `<button type="button" class="btn btn-secondary btn-small" data-action="t-followup" data-id="${h(task.id)}">${icon('plus', 14)}撰写后续任务</button>`;
    } else if (D.tCanRestore(task)) {
      primaryToolbar = `<button type="button" class="btn btn-secondary btn-small" data-action="t-restore" data-id="${h(task.id)}">${icon('refresh', 14)}恢复草稿</button>`;
    }

    // Bottom inline reply / decision dock
    let dockHTML = '';
    if (canReviewLatest) {
      dockHTML = `<div class="mail-reply-dock is-review">
        <div class="mail-reply-prompt">
          <strong>外部交付已收回，请确认是否验收</strong>
          <span>验收通过后，交付原件与结论将归档保全，并计入所属 Case 进展。</span>
        </div>
        <div class="mail-reply-actions">
          <button type="button" class="btn btn-primary" data-action="e-review" ${dData} data-decision="accepted">${icon('check', 15)}验收通过并收回</button>
          <button type="button" class="btn btn-secondary" data-action="e-supplement" ${dData}>${icon('reply', 15)}要求补充说明</button>
          <button type="button" class="btn btn-quiet" data-action="e-review" ${dData} data-decision="rejected">不予通过</button>
        </div>
      </div>`;
    } else if (['draft', 'ready'].includes(task.status)) {
      dockHTML = `<div class="mail-reply-dock is-draft">
        <div class="mail-reply-prompt">
          <strong>说明书已保存（v${h(task.briefVersion)}），随时可外发</strong>
          <span>支持指派外部 Agent、GitHub 任务市场或人工协作者。</span>
        </div>
        <div class="mail-reply-actions">
          <button type="button" class="btn btn-primary" data-action="e-dispatch" data-id="${h(task.id)}">${icon('send', 15)}准备并外发任务</button>
          <button type="button" class="btn btn-secondary" data-action="open-assistant" data-task="${h(task.id)}" data-prompt="补齐这份任务的验收标准">${icon('sparkle', 14)}让 AI 完善验收标准</button>
        </div>
      </div>`;
    } else if (['queued', 'running'].includes(task.status)) {
      dockHTML = `<div class="mail-reply-dock is-transit">
        <div class="mail-reply-prompt">
          <strong>任务已外发，正在等待外部回执与交付</strong>
          <span>最后已知状态：${h(summary.known.label)}。点击“收取回执”同步最新进展。</span>
        </div>
        <div class="mail-reply-actions">
          <button type="button" class="btn btn-primary" data-action="e-receive" data-id="${h(task.id)}">${icon('refresh', 15)}收取最新进展</button>
          ${caps.canMessage && summary.active ? `<button type="button" class="btn btn-secondary" data-action="e-message" data-id="${h(task.id)}" data-handoff="${h(summary.active.id)}">记录澄清 / 催办</button>` : ''}
        </div>
      </div>`;
    } else if (task.status === 'done') {
      dockHTML = `<div class="mail-reply-dock is-done">
        <div class="mail-reply-prompt">
          <strong>任务已验收归档</strong>
          <span>原说明书与交付记录已永久保全；如需继续推进相关事项，可基于此任务撰写后续任务。</span>
        </div>
        <div class="mail-reply-actions">
          <button type="button" class="btn btn-secondary" data-action="t-followup" data-id="${h(task.id)}">${icon('plus', 15)}撰写后续任务</button>
        </div>
      </div>`;
    }

    return `<div class="mail-reader-toolbar">
        <div class="mail-toolbar-left">
          <button type="button" class="btn btn-quiet btn-small mail-mobile-back" data-action="mail-mobile-back">${icon('back', 14)}返回列表</button>
          ${primaryToolbar}
        </div>
        <div class="mail-toolbar-right">
          <button type="button" class="btn btn-quiet btn-small" data-action="open-assistant" data-task="${h(task.id)}">${icon('sparkle', 14)}AI 助手</button>
          <button type="button" class="btn btn-quiet btn-small" data-go="task/${h(task.id)}">完整任务页 ↗</button>
        </div>
      </div>
      <div class="mail-reader-scroll">
        <header class="mail-envelope">
          <div class="mail-envelope-subject-row">
            <div>
              <div class="mail-envelope-kicker">
                <span class="mail-code-pill">${h(task.code)}</span>
                ${D.tStatusBadge ? D.tStatusBadge(task) : D.badge(task.status)}
                <span class="mail-priority-pill is-${h(D.tPriority(task))}">${h(D.tPriorityLabel(task))}优先级</span>
              </div>
              <h1 class="mail-subject">${h(task.title)}</h1>
            </div>
          </div>
          <dl class="mail-envelope-grid">
            <div><dt>发件人</dt><dd><span class="person">${D.avatar(task.owner)}${h(task.owner || '待指定')}</span></dd></div>
            <div><dt>收件方</dt><dd>${h(task.executor || '尚未指定（草稿）')}${summary.active ? ` <span class="muted">· ${h(summary.active.mode === 'manual' ? '人工交接' : summary.active.mode === 'market-open' ? '开放领取' : '定向市场')}</span>` : ''}</dd></div>
            <div><dt>所属 Case</dt><dd>${source.case ? `<button type="button" class="mail-case-pill" data-go="case/${h(task.caseId)}"><i style="background:${h(caseColor)}"></i>${h(source.case.title)}</button>` : '<span class="muted">未关联 Case</span>'}${source.project ? `<button type="button" class="mail-case-pill" data-go="project/${h(task.projectId)}">${icon('folder', 11)}${h(source.project.title)}</button>` : ''}</dd></div>
            <div><dt>期望收回</dt><dd>${h(task.due || '未指定日期')} · <span class="muted">说明书 v${h(task.briefVersion)}</span></dd></div>
          </dl>
        </header>
        <div class="mail-thread-stream">
          ${outboundMessageHTML(task, summary, caps, deliveries.length > 0)}
          ${activityMessageHTML(task, summary, caps)}
          ${deliveries.map(d => deliveryCardHTML(task, d, summary)).join('')}
        </div>
        ${dockHTML}
      </div>`;
  }

  D.views.home = function () {
    const threads = visibleThreads();
    const folder = D.ui.mailFolder || 'inbox';
    const caseFilter = D.ui.mailCaseFilter || '';
    const activeCase = caseFilter ? D.findCase(caseFilter) : null;
    const meta = D.mailFolderMeta(folder);
    const listTitle = activeCase ? activeCase.title : meta.label;

    let selectedTask = threads.find(t => t.id === D.ui.mailSelectedTask);
    if (!selectedTask && threads.length) {
      selectedTask = threads[0];
      D.ui.mailSelectedTask = selectedTask.id;
    }

    const remote = D.state.personal?.remoteInbox || {};
    const quick = D.ui.mailQuickFilter || 'all';
    const isReading = Boolean(D.ui.mailMobileReader && selectedTask);
    const folderList = D.mailBuckets()[folder] || [];
    const activeCases = D.state.cases.filter(c => D.inHomeWorkspace(c) && c.status !== 'closed');

    return `<div class="mail-shell ${isReading ? 'is-reading' : ''}" id="mail-workbench">
      <section class="mail-list-pane" aria-label="任务往来列表">
        <header class="mail-list-header">
          <div class="mail-list-title-row">
            <div>
              <h2 class="mail-list-title">${h(meta.label)}</h2>
              <span class="mail-list-subtitle">${threads.length} 封任务${activeCase ? ` · ${h(activeCase.title)}` : ''}</span>
            </div>
            <div class="mail-list-header-actions">
              <select class="mail-view-select" data-mail-view-switch aria-label="切换视图">
                <option value="mail" selected>信箱视图</option>
                <option value="tasks">任务中心 · 表格/看板</option>
                <option value="cases">Case 总览</option>
              </select>
              <button type="button" class="btn btn-quiet btn-small" data-action="mail-refresh" title="同步远端回执与待处理提醒">
                ${icon('refresh', 14)}<span>收取</span>
              </button>
            </div>
          </div>
          <div class="mail-list-search-row">
            <label class="mail-search-box" for="mail-list-search">
              ${icon('search', 14)}
              <input id="mail-list-search" type="search" data-mail-search value="${h(D.ui.mailQuery || '')}" placeholder="搜索任务、执行者、Case 或交付…">
            </label>
          </div>
          <div class="mail-case-filter-row">
            <select class="mail-case-select" data-mail-case-select aria-label="按 Case 筛选">
              <option value="" ${!caseFilter ? 'selected' : ''}>全部 Case (${folderList.length})</option>
              ${activeCases.map(c => {
                const cnt = folderList.filter(t => t.caseId === c.id).length;
                return `<option value="${h(c.id)}" ${caseFilter === c.id ? 'selected' : ''}>${h(c.title)} (${cnt})</option>`;
              }).join('')}
            </select>
            <button type="button" class="btn btn-secondary btn-small mail-new-case-btn" data-action="new-case" title="新建 Case">
              ${icon('plus', 13)}<span>Case</span>
            </button>
          </div>
          <div class="mail-quick-filters" role="group" aria-label="快速筛选">
            ${[['all', '全部'], ['needs', '需我处理'], ['delivered', '有交付']].map(([val, lbl]) => `<button type="button" class="mail-qf-btn ${quick === val ? 'is-active' : ''}" data-action="mail-quick-filter" data-value="${val}">${lbl}</button>`).join('')}
            ${activeCase ? `<button type="button" class="text-link mail-open-case-link" data-go="case/${h(activeCase.id)}">进入 Case ↗</button>` : ''}
          </div>
          ${remote.lastRefresh ? `<div class="mail-sync-note">上次同步 ${h(formatStamp(remote.lastRefresh))}</div>` : ''}
        </header>
        <div class="mail-thread-list" role="list">
          ${threads.length ? threads.map(t => threadRowHTML(t, selectedTask?.id)).join('') : `<div class="mail-list-empty">
            <span class="mail-empty-icon">${icon('inbox', 24)}</span>
            <h3>${D.ui.mailQuery ? '没有匹配的任务' : `「${h(listTitle)}」当前为空`}</h3>
            <p>${D.ui.mailQuery ? '试试清除搜索词或切换筛选条件。' : meta.desc}</p>
            <div class="mail-list-empty-actions">
              <button type="button" class="btn btn-primary btn-small" data-action="new-task">${icon('draft', 13)}撰写新任务</button>
              ${folder !== 'all' || caseFilter ? `<button type="button" class="btn btn-secondary btn-small" data-action="mail-folder" data-folder="all">查看全部任务</button>` : ''}
            </div>
          </div>`}
        </div>
      </section>
      <section class="mail-reader-pane" aria-label="任务信件详情">
        ${readerPaneHTML(selectedTask)}
      </section>
    </div>`;
  };

  D.actions['mail-folder'] = el => {
    D.ui.mailFolder = el.dataset.folder || 'inbox';
    D.ui.mailCaseFilter = '';
    D.ui.mailMobileReader = false;
    D.ui.mailSelectedTask = null;
    if (D.ui.route !== 'home') return D.go('home');
    D.persistPersonal?.();
    D.render();
  };

  D.actions['mail-case'] = el => {
    const id = el.dataset.case || '';
    D.ui.mailCaseFilter = D.ui.mailCaseFilter === id ? '' : id;
    D.ui.mailMobileReader = false;
    D.ui.mailSelectedTask = null;
    if (D.ui.route !== 'home') return D.go('home');
    D.persistPersonal?.();
    D.render();
  };

  D.actions['mail-select'] = el => {
    D.ui.mailSelectedTask = el.dataset.id;
    D.ui.mailMobileReader = true;
    D.persistPersonal?.();
    D.render();
  };

  D.actions['mail-mobile-back'] = () => {
    D.ui.mailMobileReader = false;
    D.render();
  };

  D.actions['mail-quick-filter'] = el => {
    D.ui.mailQuickFilter = el.dataset.value || 'all';
    D.persistPersonal?.();
    D.render();
  };

  D.actions['mail-toggle-brief'] = el => {
    const id = el.dataset.id;
    if (!id) return;
    const task = D.findTask(id);
    const hasDeliveries = (task?.deliveries || []).some(d => d.received);
    const current = D.ui.mailBriefExpanded[id] != null ? !!D.ui.mailBriefExpanded[id] : !hasDeliveries;
    D.ui.mailBriefExpanded[id] = !current;
    D.render();
  };

  D.actions['mail-refresh'] = () => {
    let pulledCount = 0;
    for (const t of D.state.tasks.filter(D.homeTaskInSpace)) {
      if (D.tPending(t).length > 0 && D.eReceive) {
        const res = D.eReceive(t);
        if (res?.ok && !res.empty) pulledCount += (res.received || 1);
      }
    }
    if (D.actions['inbox-refresh']) {
      D.actions['inbox-refresh']();
    } else {
      D.render();
    }
    if (pulledCount > 0) D.toast(`已收取 ${pulledCount} 项最新外部回执与交付`);
  };

  document.addEventListener('change', event => {
    const caseSel = event.target.closest('[data-mail-case-select]');
    if (caseSel) {
      D.ui.mailCaseFilter = caseSel.value || '';
      D.ui.mailSelectedTask = null;
      D.ui.mailMobileReader = false;
      D.persistPersonal?.();
      D.render();
      return;
    }
    const viewSel = event.target.closest('[data-mail-view-switch]');
    if (viewSel) {
      const target = viewSel.value;
      if (target === 'cases') D.go('cases');
      else if (target === 'tasks') D.go('tasks');
    }
  });

  document.addEventListener('input', event => {
    const input = event.target.closest('[data-mail-search]');
    if (!input) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    D.ui.mailQuery = input.value;
    D.render();
    const next = document.getElementById('mail-list-search');
    if (next) {
      next.focus();
      try { next.setSelectionRange(start, end); } catch (_) {}
    }
  });

  document.addEventListener('keydown', event => {
    if (D.ui.route !== 'home') return;
    if (D.ui.modal || D.ui.detail || D.ui.search || D.ui.inboxOpen || D.ui.assistant) return;
    const inField = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
    if (inField || event.metaKey || event.ctrlKey || event.altKey) return;
    if (!['j', 'k', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const threads = visibleThreads();
    if (!threads.length) return;
    event.preventDefault();
    const idx = threads.findIndex(t => t.id === D.ui.mailSelectedTask);
    const delta = (event.key === 'j' || event.key === 'ArrowDown') ? 1 : -1;
    const nextIdx = Math.max(0, Math.min(threads.length - 1, (idx < 0 ? 0 : idx) + delta));
    D.ui.mailSelectedTask = threads[nextIdx].id;
    D.render();
    document.querySelector(`.mail-thread-item[data-id="${CSS.escape(threads[nextIdx].id)}"]`)?.scrollIntoView({ block: 'nearest' });
  });
})(window.Demo);
