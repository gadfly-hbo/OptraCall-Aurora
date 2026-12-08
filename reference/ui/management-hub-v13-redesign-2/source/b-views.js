(function (D) {
  'use strict';
  const h = D.h, icon = D.icon, previousTask = D.views.task;
  const button = (text, action, task, style = 'secondary', extra = '') => `<button type="button" class="btn btn-${style} btn-small" data-action="${action}" data-id="${h(task.id)}" ${extra}>${text}</button>`;
  function empty(title, text, actions = '') {
    return `<div class="bb-empty"><span>${icon('file', 24)}</span><h3>${h(title)}</h3><p>${h(text)}</p>${actions ? `<div>${actions}</div>` : ''}</div>`;
  }
  function metadata(record) {
    return `<div class="bb-version-metadata"><span>保存人 ${h(record.actor || '旧记录未提供')}</span><span>${h(D.tTime(record.at))}</span>${record.legacyDate ? `<span>原时间显示：${h(record.legacyDate)}</span>` : ''}${record.providedBy ? `<span>内容提供者 ${h(record.providedBy)}</span>` : ''}</div>${record.reason ? `<p class="bb-version-reason">修改说明：${h(record.reason)}</p>` : ''}${record.legacyReason ? `<p class="bb-legacy-reason">旧系统修改说明 · 版本归属未核定：${h(record.legacyReason)}</p>` : ''}`;
  }
  function draftNotice(task, draft, editing) {
    if (!draft) return '';
    const conflict = Number(draft.baseVersion) !== Number(task.briefVersion) || draft.conflict, dirty = D.bDirty(task);
    return `<div class="bb-draft-notice ${conflict ? 'has-conflict' : ''}" id="b-draft-notice">${icon(conflict ? 'help' : 'file', 17)}<div><strong>${conflict ? '保存基准已有变化，编辑稿与保存版分别保留' : dirty ? '有尚未保存为版本的修改' : '本地编辑稿已保留'}</strong><p>${conflict ? `编辑稿基于 v${h(draft.baseVersion)}，当前保存 v${h(task.briefVersion)}。请核对双方内容，不自动覆盖或合并。` : `编辑稿基于 v${h(draft.baseVersion)}；${dirty ? '正文或准确资料已变化，' : ''}明确保存才形成说明书版本。`}</p></div><div class="bb-notice-actions">${conflict && D.actions['b-resolve-conflict'] ? button('处理基准变化', 'b-resolve-conflict', task) : ''}${!editing && D.bCanEdit(task) ? button('继续编辑稿', 'b-edit', task) : ''}${!editing ? button('明确丢弃编辑稿', 'b-discard-draft', task, 'quiet') : ''}</div></div>`;
  }
  function changeNotice(task) {
    const hint = D.bChangeHint(task);
    if (!hint) return '';
    return `<div class="bb-handoff-notice" id="b-handoff-notice">${icon('link', 16)}<div><strong>${hint.unknown ? '原准确交接版本待核对' : hint.changed ? '当前保存内容与已交接要求分别保留' : hint.lastVersion ? '已知交接采用位置' : '当前保存与外部交接分别管理'}</strong><p>${h(hint.text || '当前本地修订不会追改已经交接的正文与准确引用。')}</p><div>${(hint.versions || []).map(version => button(`查看已知交接 v${h(version)}`, 'b-version', task, 'quiet', `data-version="${h(version)}"`)).join('')}</div></div></div>`;
  }
  function outline(task, record, prefix) {
    const items = D.bOutline(record.body, { prefix });
    if (items.length < 2) return '';
    return `<details class="bb-outline" ${items.length > 5 ? 'open' : ''}><summary>${icon('list', 13)}正文目录 <span>${items.length} 节</span>${icon('down', 12)}</summary><nav id="b-outline" aria-label="说明书正文目录">${items.map(item => `<button type="button" class="bb-outline-level-${h(Math.min(3, item.level))}" data-action="b-ui-outline" data-anchor="${h(item.id)}">${h(item.text)}</button>`).join('')}</nav></details>`;
  }
  function reading(task, state, draft) {
    const record = state.status === 'foreign' ? null : state.record;
    const prefix = `b-${task.id}-v${h(record?.version || task.briefVersion)}-`;
    let body;
    if (state.status !== 'ready') body = empty(state.status === 'body-missing' ? '该保存版的准确正文尚未保存' : '准确说明书版本暂不可读', state.reason || '保留原版本身份，不采用其他版本或当前来源替代。', button('查看版本记录', 'b-history', task));
    else if (!record.body) body = empty('正文尚未填写', '当前版本可以是不完整的本地记录。四类建议信息与自定义章节均可逐步补充。', D.bCanEdit(task) ? button('继续完善正文', 'b-edit', task, 'primary') : '');
    else body = `${outline(task, record, prefix)}<article class="bb-markdown" id="b-saved-body" data-version="${h(record.version)}">${D.bMarkdown(record.body, { prefix })}</article>`;
    return `${draftNotice(task, draft, false)}${changeNotice(task)}<section class="card bb-document" id="b-brief-main"><header class="bb-document-header"><div><p class="bb-document-label">当前保存版</p><h2>任务说明书 <span>v${h(task.briefVersion)}</span></h2><p>本地保存版本，不代表已外发、已发布或已满足全部交接条件。</p></div><div class="bb-document-actions">${D.bCanEdit(task) ? button('编辑正文', 'b-edit', task, 'primary') : ''}${D.bCanEdit(task) ? button('粘贴外部全文', 'b-import', task, 'quiet') : ''}${state.status === 'ready' ? button('检查整稿', 'b-assistant', task, 'secondary', 'data-mode="check"') : ''}</div></header>${record ? `<div class="bb-document-meta">${metadata(record)}</div>` : ''}${body}</section>`;
  }
  function referenceSection(task, payload, editable) {
    return `<section class="card bb-reference-card" id="b-reference-region"><div class="card-header"><div><h2 class="card-title">参考资料</h2><p>${editable ? '先选入编辑稿，保存后属于新版本' : '此保存版冻结的准确来源'}</p></div><span class="bb-optional">可选</span></div><div class="bb-reference-content">${D.bReferenceHTML(task, payload, { editable })}</div><p class="bb-reference-boundary">资料、项目约定和正文分别表达。绑定不自动发布、授权或改变外部执行要求。</p></section>`;
  }
  function versions(task) {
    const all = D.bVersions(task), limit = Math.max(5, Number(D.ui.briefVersionLimit || 5)), shown = all.slice(0, limit);
    return `<section class="card bb-versions" id="b-version-list"><div class="card-header"><div><h2 class="card-title">保存版本 <span>${all.length}</span></h2><p>当前与历史均保留原正文及准确引用</p></div>${button('比较', 'b-compare', task, 'quiet')}</div>${shown.length ? shown.map(candidate => {
      const state = D.bVersionState(task, candidate.version), record = state.status === 'foreign' ? null : state.record, used = D.bUsedBy(task, candidate.version) || [];
      return `<article class="bb-version-row" data-version="${h(candidate.version)}"><div class="bb-version-row-title"><button type="button" data-action="b-version" data-id="${h(task.id)}" data-version="${h(candidate.version)}">v${h(candidate.version)}${icon('chevron', 12)}</button>${Number(candidate.version) === Number(task.briefVersion) ? '<span class="badge badge-purple">当前保存</span>' : ''}${state.status !== 'ready' ? `<span class="bb-version-unavailable">${state.status === 'body-missing' ? '正文未保存' : '准确版暂不可读'}</span>` : ''}</div>${record ? `<p class="bb-version-row-reason">${h(record.reason || (record.legacyReason ? '旧系统说明（归属未核定）：' + record.legacyReason : '未填写修改说明'))}</p><p class="bb-version-row-meta">${h(record.actor || '旧保存人未知')} · ${h(D.tTime(record.at))}</p>${record.providedBy ? `<p class="bb-version-provider">提供者 ${h(record.providedBy)}</p>` : ''}` : ''}${used.length ? `<div class="bb-version-uses">${used.map(item => `<span>${h(item.label || (item.kind === 'delivery' ? '交付引用' : '已交接采用'))}</span>`).join('')}</div>` : ''}<div class="bb-version-actions">${button('准确阅读', 'b-version', task, 'quiet', `data-version="${h(candidate.version)}"`)}${state.status === 'ready' && D.bCanEdit(task) ? button('回填到编辑稿', 'b-restore', task, 'quiet', `data-version="${h(candidate.version)}"`) : ''}</div></article>`;
    }).join('') : '<div class="bb-small-empty">暂无可回读的保存版，不创建替代正文。</div>'}<footer>${all.length > shown.length ? button(`继续显示 ${Math.min(5, all.length - shown.length)} 个版本`, 'b-more-versions', task) : '<span>已显示全部已知版本</span>'}${button('完整版本记录', 'b-history', task, 'quiet')}</footer></section>`;
  }
  function editor(task, draft) {
    const error = D.ui.briefError?.taskId === task.id ? D.ui.briefError.message : '';
    return `<div id="b-brief-main">${draftNotice(task, draft, true)}${changeNotice(task)}${error ? `<div class="bb-editor-error" role="alert">${icon('help', 16)}<span>${h(error)}</span></div>` : ''}<form data-form="b-save" class="bb-editor-form" id="b-editor-form">${D.bEditorIdentity(task, draft)}<div class="bb-editor-layout"><section class="card bb-editor-main"><header class="bb-document-header"><div><p class="bb-document-label">未保存编辑稿 · 基于 v${h(draft.baseVersion)}</p><h2>编辑任务说明书</h2><p>使用 Markdown 自由组织全文；建议交代背景、交付、范围与验收，章节不限于此。</p></div><div class="bb-document-actions">${button('粘贴外部全文', 'b-import', task, 'quiet')}${button('检查整稿', 'b-assistant', task, 'secondary', 'data-mode="check"')}</div></header><div class="bb-editor-body"><label for="b-editor-body" class="sr-only">Markdown 说明书全文</label><textarea id="b-editor-body" name="body" spellcheck="false" placeholder="用 Markdown 写清楚这项工作，未明确的内容可以先保留。">${h(draft.body ?? '')}</textarea><div class="bb-editor-tools"><span>Markdown · 可添加自定义章节</span><div>${button('准备全文建议', 'b-assistant', task, 'quiet', 'data-mode="full"')}${button('改进选中文本', 'b-assistant', task, 'quiet', 'data-mode="selection"')}</div></div></div><div class="bb-editor-metadata"><label><span>本次修改说明 <small>可选，随新版本保存</small></span><input name="reason" value="${h(draft.reason || '')}" placeholder="说明本次正文或资料调整"></label><label><span>内容提供者 <small>可选，与保存人分别记录</small></span><input name="providedBy" value="${h(draft.providedBy || '')}" placeholder="例如外部协作者或原材料提供者"></label></div><footer class="bb-save-footer"><div><strong id="b-draft-status">编辑稿保存在本地，尚未保存为版本</strong><span>正文不完整也可保存；无正文或引用变化不另造版。</span></div><div><button class="btn btn-primary" type="submit">保存新版本</button>${button('退出编辑，保留稿', 'b-cancel-edit', task, 'secondary')}${button('明确丢弃编辑稿', 'b-discard-draft', task, 'quiet')}</div></footer></section><aside class="bb-editor-reference">${referenceSection(task, draft, true)}</aside></div></form></div>`;
  }
  D.views.task = function (id) {
    const task = D.bTask(id), html = previousTask(id);
    if (!task || (D.ui.taskTab && D.ui.taskTab !== 'brief')) return html;
    D.bEnsure(task);
    const template = document.createElement('template'); template.innerHTML = html;
    const page = template.content.querySelector('#t-task-detail'), content = page?.querySelector('.tx-tab-content'), sidebar = page?.querySelector('.tx-task-sidebar');
    if (!page || !content || !sidebar) return html;
    const state = D.bVersionState(task), editing = D.ui.briefEditingTask === task.id && D.bCanEdit(task), draft = D.bDraft(task, editing);
    page.classList.add('bb-brief-page'); if (editing) page.classList.add('bb-inline-editing');
    content.innerHTML = editing && draft ? editor(task, draft) : reading(task, state, draft);
    if (editing) sidebar.insertAdjacentHTML('afterbegin', versions(task));
    else sidebar.insertAdjacentHTML('afterbegin', `${state.record && state.status !== 'foreign' ? referenceSection(task, state.record, false) : `<section class="card bb-reference-card" id="b-reference-region"><div class="card-header"><h2 class="card-title">参考资料</h2><span class="bb-version-unavailable">准确清单暂不可读</span></div><div class="bb-reference-content"><p>${h(state.reason || '该保存版的准确参考清单暂不可回读。')}</p><p class="form-hint">保留原版本身份，不将读取失败当作未绑定资料，也不使用当前来源替代。</p>${button('查看版本记录', 'b-history', task, 'quiet')}</div></section>`}${versions(task)}`);
    return template.innerHTML;
  };
  D.actions['b-ui-outline'] = element => {
    const target = document.getElementById(element.dataset.anchor); if (!target) return;
    target.scrollIntoView({ block: 'start', behavior: 'smooth' }); target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true });
  };
  document.addEventListener('input', event => {
    if (!event.target.closest('form[data-form="b-save"]')) return;
    const status = document.getElementById('b-draft-status'); if (status) status.textContent = '编辑稿自动保留在本地，尚未保存为版本';
  });
})(window.Demo);
