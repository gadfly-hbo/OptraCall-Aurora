(function (D) {
  'use strict';
  const h = D.h;
  let fieldPrefix = 'k';
  const categories = ['未分类', '业务背景', '指标口径', '业务规则', '战略方案', '历史经验', '数据说明', '方法知识'];
  const scopes = { full: '完整正文', excerpt: '选定节选', metadata: '仅基本信息', summary: '摘要', none: '正文未保全' };
  const statuses = { ready: '准确版本可读', missing: '准确记录缺失', foreign: '不在可读范围', failed: '本次读取失败', 'body-missing': '正文未保全', partial: '部分可用', withdrawn: '已撤回', denied: '未获授权', forbidden: '未获授权', empty: '无匹配结果', 'index-not-ready': '语义索引未就绪', metadata: '获准基本信息', cancelled: '本次查询已取消', stale: '语义索引已过期', building: '语义索引构建中' };
  const phases = { unsent: '待核对并继续', sent: '已发出，待回执', unknown: '结果待核对', success: '已取得模拟回执', failed: '失败，可核对', cancelled: '已取消未发意图', blocked: '被阻止，待处理' };
  const transitionLabels = { archive: '归档收起', unarchive: '取消归档', retire: '停用知识', restore: '恢复使用', 'retire-withdraw': '停用并撤回全部云端提供' };
  const txt = (value, fallback = '未记录') => typeof value === 'string' && value.trim() ? value : typeof value === 'number' ? String(value) : fallback;
  const arr = value => Array.isArray(value) ? value : [];
  const val = value => value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  const parse = value => { try { return typeof value === 'string' ? JSON.parse(value) : value; } catch (_) { return null; } };
  const data = obj => Object.entries(obj).filter(([, v]) => v !== undefined && v !== null).map(([key, value]) => `data-${key}="${h(val(value))}"`).join(' ');
  const hidden = (name, value) => `<input type="hidden" name="${h(name)}" value="${h(val(value))}">`;
  const icon = (name, size = 16) => D.icon ? D.icon(name, size) : '';
  const time = value => {
    if (value === null || value === undefined || value === '') return '准确时间未记录';
    const original = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(original)) return original;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(original) && Number.isFinite(Date.parse(original))) return D.tTime ? D.tTime(original) : original;
    return original + '（原时间记录，准确日期待核）';
  };
  const readable = dto => dto && ['ready', 'body-missing', 'partial', 'metadata'].includes(dto.status || 'ready');
  const markdown = (body, prefix = 'knowledge') => D.bMarkdown ? D.bMarkdown(String(body || ''), { prefix }) : `<p>${h(body || '').replace(/\n/g, '<br>')}</p>`;
  const badge = (label, tone = 'muted') => `<span class="kk-badge is-${h(tone)}">${h(label)}</span>`;
  function button(label, action, options = {}) {
    return `<button type="button" class="btn btn-${options.style || 'secondary'}${options.small === false ? '' : ' btn-small'}" data-action="${h(action)}" ${data(options.data || {})}${options.disabled ? ' disabled' : ''}${options.title ? ` title="${h(options.title)}"` : ''}>${options.icon ? icon(options.icon, 14) : ''}${h(label)}</button>`;
  }
  function field(name, label, value = '', options = {}) {
    const attributes = `${options.required ? ' required' : ''}${options.placeholder ? ` placeholder="${h(options.placeholder)}"` : ''}${options.attrs ? ' ' + options.attrs : ''}`;
    return `<div class="field${options.full ? ' kk-full' : ''}"><label for="${h(fieldPrefix)}-${h(name)}">${h(label)}${options.optional ? '<small>可选</small>' : ''}</label>${options.rows ? `<textarea id="${h(fieldPrefix)}-${h(name)}" name="${h(name)}" rows="${options.rows}"${attributes}>${h(value ?? '')}</textarea>` : `<input id="${h(fieldPrefix)}-${h(name)}" name="${h(name)}" type="${options.type || 'text'}" value="${h(value ?? '')}"${attributes}>`}${options.hint ? `<p class="form-hint">${h(options.hint)}</p>` : ''}</div>`;
  }
  function select(name, label, value, options, attrs = '') {
    return `<div class="field"><label for="${h(fieldPrefix)}-${h(name)}">${h(label)}</label><select id="${h(fieldPrefix)}-${h(name)}" name="${h(name)}" ${attrs}>${options.map(option => { const [v, labelText, disabled] = Array.isArray(option) ? option : [option, option]; return `<option value="${h(v)}"${String(v) === String(value ?? '') ? ' selected' : ''}${disabled ? ' disabled' : ''}>${h(labelText)}</option>`; }).join('')}</select></div>`;
  }
  function note(message, tone = '', actions = '') {
    return `<div class="kk-note${tone ? ' is-' + h(tone) : ''}"><span>${icon(tone === 'warning' ? 'help' : 'info', 16)}</span><div><p>${h(message)}</p>${actions ? `<div class="kk-actions">${actions}</div>` : ''}</div></div>`;
  }
  function empty(title, message, actions = '') {
    return `<div class="kk-empty">${icon('book', 27)}<h3>${h(title)}</h3><p>${h(message)}</p>${actions ? `<div class="kk-actions">${actions}</div>` : ''}</div>`;
  }
  function unavailable(dto, title = '原准确资料暂不可读') {
    return empty(title, dto?.reason || statuses[dto?.status] || '原准确身份保留，没有使用最新版本或其他资料替代。', button('重试读取', 'k-retry', { data: { id: dto?.assetId || dto?.id, version: dto?.version } }));
  }
  function machine(id, extra = {}) {
    const baseline = id ? D.kBaseline?.(id) : null;
    return hidden('id', id || '') + hidden('operationId', D.kUid ? D.kUid('knowledge-operation') : D.cUid ? D.cUid('knowledge-operation') : 'k-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)) + hidden('workspaceId', D.state.workspace?.id || '') + hidden('baseRevision', baseline?.revision ?? '') + hidden('expectedVersion', baseline?.latestVersion ?? '') + Object.entries(extra).map(([name, value]) => hidden(name, value)).join('');
  }
  function cloudOf(id) { return D.kCloudStatus ? D.kCloudStatus(id) : { activePublications: [], pending: [], activeCount: 0, pendingCount: 0, versions: [], indexStatus: 'none' }; }
  function subjects() { return D.kSubjects ? D.kSubjects() : arr(D.state.knowledgeCloud?.subjects); }
  const subjectName = id => subjects().find(row => row.id === id)?.name || '原授权主体';
  function people(ids) { return arr(ids).map(subjectName).join('、') || '未选择主体'; }
  function publicationId(pub) { return pub?.id || pub?.publicationId; }
  function publicationRecord(pub) { return pub?.record || pub?.snapshot || pub || {}; }
  function publicationTitle(pub) { return txt(publicationRecord(pub).title, '该发布版名称未记录'); }
  const stateLabel = dto => statuses[dto?.status] || txt(dto?.status, '状态待核对');
  function scopeLabel(record) { return scopes[record?.scope || record?.visibility || record?.contentKind || 'full'] || '提供范围待核对'; }
  function versionButton(id, version, label, extra = {}) { return button(label || `v${version}`, 'k-open', { style: 'quiet', data: { id, version, ...extra } }); }

  const indexLabel = value => ({ ready: '语义索引就绪（演示）', stale: '语义索引已过期', building: '语义索引构建中', partial: '部分索引未就绪', failed: '语义索引读取失败', none: '尚无语义索引', unknown: '索引状态待核对' })[value] || '索引状态待核对';
  D.kIndexDetailsMarkup = dto => {
    if (!dto) return '';
    const rows = arr(dto.indexWatermarks).length ? dto.indexWatermarks : Object.prototype.hasOwnProperty.call(dto, 'indexWatermark') || Object.prototype.hasOwnProperty.call(dto, 'indexedAt') ? [{ publicationId: dto.publicationId || dto.id, version: dto.version, status: dto.indexStatus, watermark: dto.indexWatermark, indexedAt: dto.indexedAt }] : [];
    if (!rows.length) return '';
    return `<details class="kk-machine kk-index-details"><summary>索引覆盖与更新时间</summary><p>只读派生记录；不改变确认内容、授权或准确引用。</p>${rows.map(row => `<article><p>准确版 ${row.version != null ? 'v' + h(row.version) : '未记录'} · ${h(indexLabel(row.status || row.indexStatus))}</p><p>索引生成时间：${h(time(row.indexedAt))}</p><p>覆盖标记：<code>${h(val(row.watermark ?? row.indexWatermark) || '未记录')}</code></p>${row.publicationId ? `<p>准确发布：${h(row.publicationId)}</p>` : ''}</article>`).join('')}</details>`;
  };
  D.kIndexMarkup = (dto, options = {}) => {
    if (!dto) return '';
    const status = dto.indexStatus || dto.status, stale = status === 'stale', building = status === 'building';
    const actions = (stale || building) ? button('重建语义索引（演示）', 'k-index-rebuild', { data: { id: options.assetId, publication: options.publicationId }, style: 'quiet' }) + (options.allowKeyword ? button('改用关键词查询', 'k-mcp-keyword', { style: 'quiet' }) : '') : '';
    const message = stale ? options.mode === 'keyword' ? '当前使用关键词查询；语义索引已过期，未把关键词结果冒充语义结果。准确版阅读仍按当前授权可用。' : '语义索引已过期，语义查询覆盖尚不完整。可重建后再查，或明确改用关键词；准确版仍按当前授权读取。' : building ? '语义索引正在构建，尚不能据此认定没有相关知识；准确版可单独按当前授权读取。' : '';
    return (message ? note(message, 'warning', actions) : '') + D.kIndexDetailsMarkup(dto);
  };
  function referenceLocation(row) {
    const path = String(row.path || '');
    if (path.includes('briefBook.records')) return '说明书保存记录中的材料';
    if (path.includes('dispatches')) return '准确交接中的材料';
    if (path.includes('inputRefs')) return '明确输入材料';
    if (path.includes('contextRefs')) return '工作上下文材料';
    if (path.includes('sourceRefs')) return '确认记录中的来源';
    return '原工作中的准确引用';
  }
  function referenceRowsMarkup(rows, assetId) {
    return arr(rows).map(row => {
      const kindLabel = ({ task: 'Task', case: 'Case', project: '项目', strategy: '战略', goal: '目标' })[row.kind] || '原工作';
      const exact = row.exact !== false && Number.isSafeInteger(Number(row.version)) && Number(row.version) > 0;
      return `<article class="kk-reference kk-impact-reference"><strong>${h(kindLabel)} · ${h(txt(row.title || row.label, '原工作名称未记录'))}</strong><p>${h(referenceLocation(row))} · ${exact ? '引用知识v' + h(row.version) : '引用版次未记录，影响待核对'}</p>${row.reason ? `<p>${h(row.reason)}</p>` : ''}<div class="kk-actions">${button('查看引用知识' + (exact ? 'v' + row.version : ''), 'k-open', { data: { id: assetId || row.assetId, version: row.version }, style: 'quiet', disabled: !exact })}${button('到原' + kindLabel + (row.kind === 'task' ? '材料' : '查看'), 'k-impact-open', { data: { kind: row.kind, id: row.id, asset: assetId || row.assetId, version: row.version, path: row.path }, style: 'quiet', disabled: !row.id })}</div><details class="kk-machine"><summary>原引用位置</summary><p>${h(row.path || '准确位置未记录')}</p></details></article>`;
    }).join('');
  }
  function impactTask(taskId) {
    const top = D._k?.topState, tasks = D.state.tasks;
    if (!Array.isArray(tasks) || top?.(tasks) || top?.(D.state.workspace)) return null;
    const rows = tasks.filter(row => row?.id === taskId);
    if (rows.length !== 1) return null;
    const task = D.eTask?.(taskId);
    if (!task || top?.(task) || top?.(task.e)) return null;
    if (task.caseId) {
      const parents = D.state.cases;
      if (!Array.isArray(parents) || top?.(parents)) return null;
      const matches = parents.filter(parent => parent?.id === task.caseId);
      if (matches.length !== 1 || top?.(matches[0]) || D.cReadState?.(task.caseId)?.status !== 'ready') return null;
    }
    if (task.projectId) {
      const parents = D.state.projects;
      if (!Array.isArray(parents) || top?.(parents)) return null;
      const matches = parents.filter(parent => parent?.id === task.projectId);
      if (matches.length !== 1 || top?.(matches[0]) || D.pReadState?.(task.projectId)?.status !== 'ready') return null;
    }
    return task;
  }
  D.kTaskSelectOptions = (selectedTaskId = '', emptyLabel = '选择Task') => {
    const options = [['', emptyLabel], ...arr(D.state.tasks).filter(task => !!impactTask(task?.id)).map(task => [task.id, task.title || 'Task名称未记录'])];
    if (selectedTaskId && !options.some(([id]) => id === selectedTaskId)) options.push([selectedTaskId, '原Task当前不可读（保留原身份）']);
    return options;
  };
  function impactHandoff(task, handoffId, reference) {
    if (!task || !handoffId || D._k?.topState?.(task.dispatches)) return null;
    const rows = arr(task.dispatches).filter(row => row?.id === handoffId);
    if (rows.length !== 1) return null;
    const handoff = D.eHandoff?.(task, handoffId);
    if (!handoff || D._k?.accessState?.(handoff)) return null;
    if (reference?.briefVersion != null && Number(reference.briefVersion) !== Number(handoff.briefVersion)) return null;
    if (reference?.revision != null && Number(reference.revision) !== Number(handoff.revision)) return null;
    return handoff;
  }
  D.kReadableKnowledgeTask = impactTask;
  D.kReadableKnowledgeHandoff = impactHandoff;
  function grantRangeMarkup(grant) {
    const taskId = grant.taskId || grant.delegationRef?.taskId, handoffId = grant.handoffId || grant.delegationRef?.handoffId;
    const task = taskId ? impactTask(taskId) : null, handoff = task && handoffId ? impactHandoff(task, handoffId, grant.delegationRef) : null;
    const exactBrief = grant.delegationRef?.briefVersion, revision = grant.delegationRef?.revision;
    const range = grant.resourceScope === 'asset' ? '此知识范围 · 本次准确发布' : grant.resourceScope === 'workspace' ? '工作空间范围 · 本次选定知识' : grant.resourceScope === 'task' ? 'Task专属 · ' + (task?.title || '原Task名称当前不可读') : '资源范围未记录';
    return `<article class="kk-impact-grant"><strong>${h(subjectName(grant.subjectId))}</strong><p>${h(range)}</p>${grant.resourceScope === 'task' ? `<p>准确委托：${h(handoff?.executor || '原执行者当前不可读')} · 授权说明书${exactBrief != null ? 'v' + h(exactBrief) : '版次未记录'}${revision != null ? ' · 委托修订' + h(revision) : ''}</p>${!handoff ? '<p class="kk-warning">原准确委托当前不可读；保留授权身份，不改用当前委托。</p>' : ''}` : ''}${grant.expiresAt ? `<p>授权到期：${h(time(grant.expiresAt))}</p>` : ''}<details class="kk-machine"><summary>授权准确身份</summary><p>${h(grant.id || '授权ID未记录')}</p>${taskId ? `<p>Task：${h(taskId)} · 委托：${h(handoffId || '未记录')}</p>` : ''}</details></article>`;
  }
  D.kWithdrawSubjectsMarkup = ({ assetId, publicationId: selectedPublication, subjectIds = [] } = {}) => {
    const cloud = cloudOf(assetId);
    if (!readable(cloud)) return note(cloud.reason || '当前授权范围不可读，未展开其他主体。', 'warning');
    const publication = arr(cloud.activePublications).find(pub => publicationId(pub) === selectedPublication);
    const available = [...new Set(arr(publication?.effectiveGrants || publication?.grants).map(grant => grant.subjectId).filter(Boolean))];
    return available.length ? available.map(id => `<label class="kk-subject"><input type="checkbox" name="subjectIds" value="${h(id)}" data-k-withdraw-field${subjectIds.includes(id) ? ' checked' : ''}><span>${h(subjectName(id))}</span></label>`).join('') : '<p class="form-hint">所选发布暂无可核对的有效主体授权；旧范围标签不被补成权限。</p>';
  };

  D.kSourceRowsMarkup = (refs = [], id, options = {}) => {
    if (!arr(refs).length) return '<p class="form-hint">尚未选择准确来源，可直接记录已确认内容及来源说明。</p>';
    return arr(refs).map(ref => {
      const source = D.kReadSource?.(ref) || { status: 'missing' }, ready = source.status === 'ready';
      return `<article class="kk-source-row"><div><strong>${h(ready ? txt(source.title, '准确来源') : '原准确来源暂不可读')}</strong><p>${h(ref.kind === 'delivery' ? '已接收成果材料' : ref.kind === 'goal' ? '目标准确记录' : ref.kind === 'case' ? 'Case准确记录' : '准确知识来源')}${ref.version != null ? ' · v' + h(ref.version) : ''}${ready ? '' : ' · 原身份保留'}</p></div><div class="kk-actions">${button('查看来源', 'k-open-source', { style: 'quiet', data: { id, ref: JSON.stringify(ref) } })}${options.editable ? button('移除引用', 'k-remove-source', { style: 'quiet', data: { id, ref: JSON.stringify(ref) } }) : ''}</div></article>`;
    }).join('');
  };
  D.kOriginalRowsMarkup = (originals = [], id, version, options = {}) => arr(originals).map(original => {
    const stored = original.stored === true && typeof original.bytesBase64 === 'string';
    return `<article class="kk-original"><div class="kk-original-icon">${icon('file', 19)}</div><div class="kk-original-main"><strong>${h(txt(original.name, '原件名称未记录'))}</strong><p>${h(stored ? '原件字节已保全' : original.range === 'excerpt' ? '仅保存节选' : original.kind === 'summary' ? '仅保存摘要' : '仅有原件说明，字节未保全')}${original.byteLength != null || original.size != null ? ' · ' + h(original.byteLength ?? original.size) + ' bytes' : ''}</p>${original.sha256 ? `<details class="kk-machine"><summary>内容校验</summary><code>${h(original.sha256)}</code></details>` : ''}</div><div class="kk-actions">${options.editable ? `${original.text ? button('使用原件文本', 'k-original-use-text', { style: 'quiet', data: { original: original.id } }) : ''}${button('移除', 'k-original-remove', { style: 'quiet', data: { original: original.id } })}` : button('下载原件', 'k-original-download', { style: 'quiet', data: { id, version, original: original.id }, disabled: !stored })}</div></article>`;
  }).join('') || '<p class="form-hint">未记录已保全原件。确认正文与原件保存分别管理。</p>';

  D.kSemanticMarkup = (semantics = {}, options = {}) => {
    const groups = [['concepts', '概念'], ['aliases', '别名'], ['entities', '业务实体'], ['mappings', '映射'], ['relations', '关系']];
    const label = value => typeof value === 'string' ? value : value.label || value.name || value.text || [value.from, value.predicate, value.to].filter(Boolean).join(' → ') || '已记录的结构声明';
    const body = groups.filter(([key]) => arr(semantics[key]).length).map(([key, name]) => `<div class="kk-semantic-row"><span>${h(name)}</span><div>${arr(semantics[key]).map(value => { const target = typeof value === 'object' && (value.targetRef || value.ref); return `<span class="kk-semantic-item">${h(label(value))}${target?.id && target?.version ? button('查看依据', 'k-open-source', { style: 'quiet', data: { ref: JSON.stringify(target) } }) : ''}</span>`; }).join('')}</div></div>`).join('');
    return `${badge(options.candidate ? '派生候选，尚非确认事实' : '随版保存的确认声明', options.candidate ? 'warning' : 'muted')}${body || '<p class="form-hint">未附结构化信息，可直接使用已确认正文。</p>'}${semantics.note ? `<p class="kk-semantic-note">${h(semantics.note)}</p>` : ''}`;
  };

  D.kDirectoryMarkup = dto => {
    fieldPrefix = 'k-directory';
    dto ||= D.kDirectory?.() || { status: 'failed', rows: [] };
    const prefs = D.kPrefs?.() || {}, rows = arr(dto.rows), all = arr(D.state.assets).filter(a => !a.workspaceId || a.workspaceId === D.state.workspace?.id);
    const owners = [...new Set(rows.map(row => row.record?.owner).filter(Boolean))];
    const ops = D.kOperationList ? D.kOperationList() : [], pending = ops.filter(op => !['success', 'cancelled'].includes(op.status || op.phase));
    const waitingAssets = new Set(pending.map(op => op.assetId)).size, operationStateKnown = !ops.status || ['ready', 'partial'].includes(ops.status);
    const filterCount = ['category', 'owner', 'tag', 'provision', 'archive'].filter(key => prefs[key] && !['all', 'active', ''].includes(prefs[key])).length;
    const heading = `<header class="page-heading"><div><p class="eyebrow">KNOWLEDGE & CONTEXT</p><h1 class="page-title">知识资产</h1><p class="page-description">保存已确认的业务上下文，让协作者按准确版本理解背景、口径与适用条件。</p></div><div class="page-actions">${button('云端读取演示', 'k-mcp', { icon: 'cloud', small: false })}${button('接收知识', 'k-receive', { style: 'primary', icon: 'plus', small: false })}</div></header>`;
    const banner = `<section class="kk-banner"><span class="kk-banner-icon">${icon('book', 24)}</span><div><strong>本地保存完整知识，云端仅提供选定范围</strong><p>普通接收与阅读可离线使用；发布、授权与语义查询均为本地交互演示。</p></div><div class="kk-banner-actions">${badge(D.state.settings?.offline ? '演示离线' : '演示连接在线', D.state.settings?.offline ? 'warning' : 'success')}${button(!operationStateKnown ? '同步状态待核对' : pending.length ? `${pending.length}项待处理 · ${waitingAssets}份知识` : '查看提供与同步记录', 'k-operations', { style: 'quiet' })}</div></section>`;
    const filters = `<form data-form="k-directory" class="kk-directory-form"><div class="kk-search-row"><label class="kk-query"><span class="sr-only">搜索知识</span>${icon('search', 16)}<input name="query" value="${h(prefs.query || '')}" placeholder="查名称、口径或业务背景"></label><select name="searchMode" aria-label="搜索方式"><option value="keyword"${!prefs.searchMode || prefs.searchMode === 'keyword' ? ' selected' : ''}>关键词</option><option value="fulltext"${prefs.searchMode === 'fulltext' ? ' selected' : ''}>包含正文</option><option value="semantic"${prefs.searchMode === 'semantic' ? ' selected' : ''}>语义演示</option></select><button type="submit" class="btn btn-secondary">搜索</button></div><details class="kk-filter-details"${filterCount ? ' open' : ''}><summary>筛选与排序${filterCount ? ' · ' + filterCount + '项' : ''}</summary><div class="kk-filter-grid">${select('category', '分类', prefs.category || 'all', [['all', '全部分类'], ...categories.map(c => [c, c])])}${select('owner', '负责人', prefs.owner || 'all', [['all', '全部负责人'], ['未指定', '待指定'], ...owners.map(o => [o, o])])}${field('tag', '业务标签', prefs.tag || '', { placeholder: '如品牌、地区、门店' })}${select('provision', '云端提供 / 操作', prefs.provision || 'all', [['all', '全部状态'], ['local', '仅本地'], ['published', '已提供'], ['partial', '部分提供'], ['pending', '全部待处理'], ['unsent', '待发意图'], ['processing', '处理中'], ['failed', '失败'], ['unknown', '结果待核对']])}${select('archive', '显示范围', prefs.archive || 'active', [['active', '未归档'], ['archived', '已归档'], ['all', '含归档']])}${select('sort', '排序', prefs.sort || 'recent', [['recent', '最近业务变化'], ['name', '名称']])}<label class="kk-checkbox"><input type="checkbox" name="includeHistory" value="yes"${prefs.includeHistory ? ' checked' : ''}>包含准确历史版本</label><div class="kk-filter-buttons"><button type="submit" class="btn btn-secondary btn-small">应用筛选</button>${button('清空筛选', 'k-clear-filters', { style: 'quiet' })}</div></div></details></form>`;
    let body;
    if (!['ready', 'partial'].includes(dto.status || 'ready')) body = unavailable(dto, dto.status === 'foreign' ? '当前空间知识不可访问' : '知识目录本次读取失败');
    else if (!rows.length) body = empty(dto.total ? '没有匹配的知识' : '还没有已确认知识', dto.total ? '可以调整关键词、分类或显示范围，原知识仍然保留。' : '直接接收已有的已确认内容；不需要先建Case、Task或配置模型。', dto.total ? button('清空筛选', 'k-clear-filters') : button('接收第一份知识', 'k-receive', { style: 'primary' }));
    else body = rows.map(row => {
      const asset = row.asset || {}, record = row.record || {}, id = asset.id || row.assetId, version = record.version ?? asset.version;
      const cloud = row.cloud || cloudOf(id), active = arr(cloud.activePublications), versions = arr(cloud.versions).length ? arr(cloud.versions) : [...new Set(active.map(pub => pub.version))];
      const localReady = !row.status || ['ready', 'body-missing'].includes(row.status);
      const pendingCount = cloud.pendingCount ?? arr(cloud.pending).length;
      const hasGrant = active.some(pub => arr(pub.effectiveGrants || pub.grants).length);
      const label = !active.length ? '仅本地' : !hasGrant ? '云版保留，授权待核对' : active.some(pub => (pub.scope || pub.payload?.scope) !== 'full') ? '部分内容已提供' : '云端已提供';
      return `<article class="kk-directory-row" data-k-asset="${h(id)}"><div class="kk-asset-name"><span class="kk-file-icon">${icon('file', 20)}</span><div><button type="button" class="kk-title-link" data-action="k-open" ${data({ id, version })}>${h(txt(record.title, localReady ? '该版名称未记录' : '原准确知识暂不可读'))}</button><p class="kk-summary">${h(txt(record.summary, record.category || '未分类'))}</p><div class="kk-meta-line">${badge(record.category || '未分类')}${arr(record.tags).slice(0, 3).map(tag => `<span class="tag">${h(tag)}</span>`).join('')}${asset.k?.archived ? badge('已归档') : ''}${asset.k?.retired ? badge('已停用', 'warning') : ''}</div>${record.scope || record.conditions ? `<p class="kk-condition-line">适用：${h(txt(record.scope || record.conditions))}</p>` : ''}${arr(row.matches).length ? `<div class="kk-exact-matches">${arr(row.matches).map(match => `<article><div class="kk-between"><strong>命中准确v${h(match.version)} · ${h(txt(match.record?.title, '该版名称未记录'))}</strong>${versionButton(id, match.version, '查看命中版')}</div><p>${h(txt(match.excerpt, '命中片段未记录'))}</p><small>${h(scopes[match.range] || '准确命中范围')} · ${h(txt(match.record?.source, '该版来源未记录'))}${match.semanticCandidate ? ' · 语义演示候选' : ''}</small>${match.record?.conditions ? `<p class="small muted">条件：${h(match.record.conditions)}</p>` : ''}</article>`).join('')}</div>` : row.snippet || row.match ? `<p class="kk-match">命中：${h(txt(row.snippet || row.match))}</p>` : ''}</div></div><div class="kk-cell"><span class="kk-mobile-label">本地确认</span>${versionButton(id, version, `v${version ?? '未知'}`)}<small>${h(row.status && row.status !== 'ready' ? stateLabel(row) : '已确认')}</small>${Number(asset.version) !== Number(version) ? '<small>所看历史版</small>' : ''}</div><div class="kk-cell kk-cloud-cell"><span class="kk-mobile-label">云端提供</span>${badge(label, active.length ? hasGrant ? 'success' : 'warning' : 'muted')}${versions.length ? `<button type="button" class="text-link" data-action="k-cloud-versions" data-id="${h(id)}">${versions.length > 1 ? versions.length + '个有效版本' : 'v' + versions[0]} · 查看范围</button>` : '<small>尚未对外提供</small>'}${pendingCount ? `<button type="button" class="text-link kk-warning" data-action="k-operations" data-id="${h(id)}">${pendingCount}项操作待处理</button>` : ''}${active.length ? `<small>${h(indexLabel(cloud.indexStatus))}</small>${cloud.indexStatus === 'stale' ? button('重建索引（演示）', 'k-index-rebuild', { data: { id }, style: 'quiet' }) : ''}` : ''}</div><div class="kk-cell kk-owner"><span class="kk-mobile-label">负责人</span><span>${h(txt(record.owner, '待指定'))}</span></div><div class="kk-row-actions">${button('发布', 'k-publish', { data: { id, version }, style: 'quiet' })}${button('管理', 'k-manage', { data: { id, version }, style: 'quiet' })}</div></article>`;
    }).join('');
    const count = typeof dto.total === 'number' ? dto.total : '待核对';
    return `<div class="kk-page">${heading}${banner}${filters}${prefs.searchMode === 'semantic' ? note('语义演示按本地概念、别名与词语匹配展示准确依据；未调用真实Semantica或模型。') : ''}${dto.reason ? note(dto.reason, 'warning') : ''}<section class="card kk-directory"><header class="card-header"><div><h2 class="card-title">已确认的知识</h2><p class="small muted">当前空间可读 ${h(count)}份 · 此次显示 ${h(dto.filtered ?? rows.length)}项${prefs.includeHistory ? '（含准确历史版）' : ''}</p></div><span class="small muted">本地知识目录</span></header><div class="kk-table-heading"><span>知识与适用背景</span><span>本地确认</span><span>云端提供</span><span>负责人</span><span>操作</span></div>${body}</section><footer class="kk-directory-footer"><p>引用锁定准确版本；接收新版不会自动替换已有工作材料。</p>${button('演示状态', 'k-simulation', { style: 'quiet' })}</footer></div>`;
  };

  D.kReceiveModal = ({ id, basedOnVersion, prefill = {} } = {}) => {
    fieldPrefix = 'k-receive';
    const base = id ? D.kBaseline?.(id) : null, version = basedOnVersion ?? base?.latestVersion;
    const dto = id ? D.kVersion?.(id, version) : null;
    if (id && !readable(dto)) return { title: '无法准备这份准确知识修订', body: unavailable(dto), form: '' };
    const record = { ...(dto?.record || {}), ...prefill }, semantics = record.semantics || {};
    const values = key => arr(semantics[key]).map(v => typeof v === 'string' ? v : v.label || v.name || v.text || JSON.stringify(v)).join(key === 'concepts' || key === 'aliases' ? '，' : '\n');
    const sourceRefs = arr(record.sourceRefs), originals = arr(record.originals);
    return { title: id ? '接收知识新版本' : '接收已确认知识', description: id ? `基于本地准确v${version}准备修订；保存形成新确认版，已有引用与云端提供保持原记录。` : '直接接收已有的确认内容，保存在本地；云端提供可稍后单独选择。', form: 'k-save', wide: true, submitLabel: id ? '确认接收新版本' : '接收已确认知识', body: `<div class="kk-form">${machine(id, { basedOnVersion: version ?? '', sourceRefs: JSON.stringify(sourceRefs), originals: JSON.stringify(originals) })}${id && Number(version) !== Number(base?.latestVersion) ? note(`正在基于旧版v${version}准备；当前本地确认版为v${base?.latestVersion}。提交不会倒写旧版。`, 'warning') : ''}${field('title', '知识名称', record.title || '', { required: true, placeholder: '这份知识说明什么' })}${field('content', '已确认正文', record.content || record.body || '', { required: true, rows: 8, hint: '保留已确认的业务背景、规则或口径，可使用Markdown。' })}${id ? field('reason', '此次修改说明', '', { hint: '正式内容有变化时需要说明；无变化可直接提交，不会新增确认版。' }) : ''}<details class="kk-form-section"><summary>分类、责任与适用条件</summary><div class="kk-form-grid">${select('category', '分类', record.category || '未分类', categories)}${field('owner', '负责人', record.owner || '', { optional: true, placeholder: '可待指定' })}${field('summary', '简要说明', record.summary || '', { optional: true, full: true })}${field('tags', '业务标签', arr(record.tags).join('，'), { optional: true, placeholder: '多个标签以逗号分隔', full: true })}${field('scope', '适用范围', record.scope || '', { optional: true, full: true, placeholder: '如适用品牌、地区、门店或业务场景' })}${field('conditions', '使用条件与限制', record.conditions || '', { optional: true, rows: 3, full: true })}${field('validFrom', '适用开始', record.validFrom || '', { optional: true, type: 'date' })}${field('validUntil', '适用截至', record.validUntil || '', { optional: true, type: 'date' })}</div></details><details class="kk-form-section"><summary>来源、原件与确认依据</summary><div class="kk-source-entry"><div><strong>已有准确知识或已接收成果</strong><p>选择来源只准备本稿，不接管或改写原件。</p></div>${button('选择已有来源', 'k-source-picker', { icon: 'link' })}</div><div data-k-selected-sources>${D.kSourceRowsMarkup(sourceRefs, id, { editable: true })}</div>${field('source', '来源说明', record.source || '', { optional: true, placeholder: '可记录人工确认、外部文档或原始出处' })}<label class="kk-file-picker" for="k-original-file">${icon('file', 18)}<span><strong>添加本地原件</strong><small>MD/TXT可读取正文；其他格式先保全原件，未解析内容不冒充全文。</small></span><input id="k-original-file" type="file" data-k-original-file multiple aria-label="选择本地知识原件"></label><p class="form-hint">演示原件保存在本浏览器中；单份文件不超过200KB，不上传真实服务。</p><div data-k-original-list>${D.kOriginalRowsMarkup(originals, id, version, { editable: true })}</div><div class="kk-form-grid">${field('externalConfirmedBy', '外部确认人', record.externalConfirmedBy || '', { optional: true })}${field('externalConfirmedAt', '外部确认时间', record.externalConfirmedAt || '', { optional: true, placeholder: '未知可留空' })}</div><p class="form-hint">本地接收操作者和时间另行记录；来源说明不代表平台已核实业务正确性。</p></details><details class="kk-form-section"><summary>可选概念、别名与关系</summary><p class="form-hint">可以接收外部已整理的结构，也可只保存正文。无需先创建本体或画知识图谱。</p><div class="kk-form-grid">${field('concepts', '主要概念', values('concepts'), { optional: true, placeholder: '如复购率、新客' })}${field('aliases', '别名', values('aliases'), { optional: true, placeholder: '多个别名以逗号分隔' })}${field('entities', '业务实体说明', values('entities'), { optional: true, rows: 2, full: true })}${field('mappings', '字段或口径映射', values('mappings'), { optional: true, rows: 2, full: true })}${field('relations', '相关关系说明', values('relations'), { optional: true, rows: 3, full: true, hint: '每行一条，保留关系所依据的条件和来源。文字说明不自动建立外部访问权。' })}${field('semanticNote', '结构说明与限制', semantics.note || '', { optional: true, rows: 2, full: true })}</div><details class="kk-machine"><summary>接收外部整理结构</summary>${field('semanticsJSON', '外部结构内容', '', { rows: 4, optional: true, hint: '可粘贴外部Agent提供的JSON结构；留空即使用上方轻量字段。结构作为本次确认内容接收，不会自动授权关联资料。' })}</details></details>${!id ? hidden('reason', '') : ''}<div class="kk-receive-bottom"><p>点击接收建立正式本地确认版；不会自动发布、外发任务或生成其他业务对象。</p>${button('请管理助手帮忙整理', 'k-open-assistant', { style: 'quiet', data: { id, version, draft: 'true' }, icon: 'sparkles' })}</div></div>` };
  };

  D.kReadMarkup = dto => {
    if (!readable(dto)) return unavailable(dto);
    const record = dto.record || {}, metadata = dto.metadata || {}, id = dto.assetId || dto.id, version = dto.version ?? record.version;
    const body = dto.body ?? record.content ?? record.body ?? null, cloud = cloudOf(id), state = D.kReadState?.(id), asset = state?.asset || {};
    const storage = dto.storage || metadata.storage || (dto.publicationId ? 'cloud' : 'local');
    const full = (record.visibility || metadata.visibility || record.contentKind || 'full') === 'full';
    return `<div class="kk-read" data-k-exact-version="${h(version)}"><div class="kk-read-heading"><p class="eyebrow">${storage === 'cloud' ? '云端准确发布快照' : '本地准确确认版'} · 只读</p><h2>${h(txt(record.title || metadata.title, '该版名称未记录'))}</h2><div class="kk-meta-line">${badge('v' + (version ?? '未知'), 'accent')}${badge(dto.status === 'body-missing' ? '正文未保全' : '准确版本可读', dto.status === 'body-missing' ? 'warning' : 'success')}${badge(scopes[metadata.visibility || record.visibility || dto.scope || 'full'] || '范围待核对')}${asset.k?.retired ? badge('本地已停用', 'warning') : ''}${asset.k?.archived ? badge('已归档') : ''}</div></div>${dto.reason || dto.note ? note(dto.reason || dto.note, dto.status === 'body-missing' ? 'warning' : '') : ''}<dl class="kk-kv"><dt>分类 / 负责人</dt><dd>${h(txt(record.category || metadata.category, '分类未记录'))} · ${h(txt(record.owner || metadata.owner, '负责人未记录'))}</dd><dt>来源</dt><dd>${h(txt(record.source || metadata.source, '该版来源未记录'))}</dd><dt>本地接收</dt><dd>${h(txt(record.receivedBy, '接收人未记录'))} · ${h(time(record.receivedAt || record.confirmedAt || metadata.at))}</dd><dt>外部确认</dt><dd>${h(txt(record.externalConfirmedBy, '确认人未记录'))} · ${h(record.externalConfirmedAt ? time(record.externalConfirmedAt) : '确认时间未记录')}</dd><dt>适用范围</dt><dd>${h(txt(record.scope, '范围未记录'))}</dd><dt>条件 / 期限</dt><dd>${h(txt(record.conditions, '条件未记录'))}${record.validFrom || record.validUntil ? `<br>${h(record.validFrom || '开始未记录')} — ${h(record.validUntil || '截至未记录')}` : ''}</dd></dl>${arr(record.tags).length ? `<div class="kk-tags">${record.tags.map(tag => `<span class="tag">${h(tag)}</span>`).join('')}</div>` : ''}${body !== null && body !== undefined ? `<section class="kk-document"><div class="kk-document-label">${h(scopes[metadata.visibility || record.visibility || dto.scope || 'full'] || '准确内容')}</div>${markdown(body, 'k-body-' + id + '-' + version)}</section>` : note('这个准确版本的正文没有保全，未使用当前版或其他资料补齐。', 'warning')}<details class="kk-form-section"><summary>准确来源与原件</summary><div>${D.kSourceRowsMarkup(record.sourceRefs || dto.sourceRefs || [], id)}</div><h3 class="kk-subtitle">原件保全</h3>${D.kOriginalRowsMarkup(record.originals || [], id, version)}<p class="form-hint">原来源当前不可读不会自动删除已独立接收的正文；新提供仍按当前可提供范围核对。</p></details><details class="kk-form-section"><summary>概念、别名与关系依据</summary>${D.kSemanticMarkup(record.semantics || {})}</details>${storage !== 'cloud' ? `<section class="kk-cloud-summary"><div><strong>云端提供单独管理</strong><p>${cloud.activeCount || arr(cloud.activePublications).length ? `${h(arr(cloud.versions).map(v => 'v' + v).join('、') || '所选版')}保留云端快照；具体主体授权和读取范围分别核对。` : '尚未提供此知识；本地可读不代表外部可访问。'}</p></div>${button('查看提供与同步', 'k-cloud-versions', { data: { id } })}</section>` : ''}<div class="kk-actions kk-main-actions">${button('版本与记录', 'k-history', { data: { id } })}${button('发布这一版', 'k-publish', { style: 'primary', data: { id, version }, disabled: !body || !full })}${button('准备修订', 'k-revise', { data: { id, version } })}</div><details class="kk-more-actions"><summary>更多管理</summary><div class="kk-actions">${button('比较版本', 'k-compare', { data: { id, left: version } })}${button('准确引用与影响', 'k-relations', { data: { id, version } })}${button('复制准确快照', 'k-copy', { data: { id, version } })}${button('导出准确快照', 'k-export', { data: { id, version } })}${button('记录管理说明', 'k-note', { data: { id } })}${button(asset.k?.archived ? '取消归档' : '归档收起', asset.k?.archived ? 'k-unarchive' : 'k-archive', { data: { id } })}${button(asset.k?.retired ? '恢复使用' : '停用知识', asset.k?.retired ? 'k-restore' : 'k-retire', { data: { id } })}${button('停用并撤回全部', 'k-retire-withdraw', { data: { id }, style: 'danger' })}${button('管理助手', 'k-open-assistant', { data: { id, version }, icon: 'sparkles' })}</div></details><p class="form-hint">复制或导出不自动发布、授权，也不证明执行者已收到或采用。</p></div>`;
  };

  function publicationCard(pub, id) {
    const record = publicationRecord(pub), grants = arr(pub.effectiveGrants || pub.grants), active = pub.active !== false && (pub.active || grants.length || pub.status === 'active');
    const principalIds = pub.subjectIds || grants.map(g => g.subjectId);
    const grantRanges = grants.map(grant => {
      const task = grant.taskId ? impactTask(grant.taskId) : null;
      const handoff = task && grant.handoffId ? impactHandoff(task, grant.handoffId, grant.delegationRef) : null;
      const range = grant.resourceScope === 'task' ? 'Task专属：' + (task?.title || '原Task名称暂不可读') + (handoff ? ' · ' + (handoff.executor || '原执行者') + (handoff.briefVersion != null ? ' · 说明书v' + handoff.briefVersion : '') : ' · 准确委托另核') : grant.resourceScope === 'workspace' ? '空间范围的本次知识' : '此知识范围';
      return subjectName(grant.subjectId) + ' · ' + range + (grant.expiresAt ? ' · 到期 ' + time(grant.expiresAt) : '');
    });
    return `<article class="kk-publication"><div class="kk-between"><div><strong>${h(publicationTitle(pub))} · v${h(pub.version ?? record.version ?? '未知')}</strong><div class="kk-meta-line">${badge(active ? grants.length ? '有效提供（演示）' : '快照保留，授权未确认' : '已停用', active ? grants.length ? 'success' : 'warning' : 'muted')}${badge(scopeLabel(pub))}${badge(indexLabel(pub.indexStatus), pub.indexStatus === 'stale' ? 'warning' : 'muted')}</div></div>${active ? button('撤回', 'k-withdraw', { data: { id, version: pub.version, publication: publicationId(pub), target: 'publication' }, style: 'quiet' }) : ''}</div>${grantRanges.length ? grantRanges.map(label => `<p class="small muted">${h(label)}</p>`).join('') : '<p class="small muted">旧发布未记录可核对的具体主体授权。</p>'}${D.kIndexDetailsMarkup(pub)}<p class="small muted">模拟激活：${h(time(pub.activatedAt || pub.confirmedAt || pub.createdAt))}</p><details class="kk-machine"><summary>发布与来源身份</summary><p>${h(publicationId(pub) || '旧发布身份未记录')}</p>${record.source ? `<p>来源：${h(record.source)}</p>` : '<p>该发布来源未记录</p>'}${pub.contentHash ? `<code>${h(pub.contentHash)}</code>` : ''}</details><div class="kk-actions">${button('模拟外部读取', 'k-mcp-open', { data: { id, version: pub.version, publication: publicationId(pub), subject: principalIds[0] }, style: 'quiet' })}${button('重新提供此版', 'k-publish', { data: { id, version: pub.version }, style: 'quiet' })}</div></article>`;
  }
  D.kWithdrawalDraftsMarkup = id => {
    const drafts = D.kPendingWithdrawalDrafts?.(id) || [];
    return arr(drafts).length ? `<section class="kk-pending-withdrawals"><strong>未提交的撤回稿</strong><p class="form-hint">恢复原选择和操作身份以便核对；不恢复旧授权，不自动发送或重放。</p><div class="kk-actions">${drafts.map(draft => button('恢复未提交撤回稿 · ' + (({ publication: '单次发布', version: '准确版', grant: '主体授权', asset: '全部云版' })[draft.target] || '原范围'), 'k-withdraw-restore', { data: { id, key: draft.key, operation: draft.operationId }, style: 'secondary' })).join('')}</div></section>` : '';
  };
  D.kCloudVersionsMarkup = (id, dto = cloudOf(id)) => {
    if (!readable(dto)) return unavailable(dto, '云端提供记录暂不可读');
    const active = arr(dto.activePublications).length > 0;
    const unfinishedPublish = arr(dto.pending).some(op => op.kind === 'publish' && ['unsent', 'sent', 'unknown', 'failed', 'blocked'].includes(op.phase || op.status));
    return `<div class="kk-cloud-history">${D.kWithdrawalDraftsMarkup(id)}${note('以下发布、主体授权与回执均为浏览器演示。准确正文已激活与语义索引就绪分别表达。')}<p class="form-hint">${h(dto.initialScopeNote || '旧版范围标签不推断具体主体授权；实际读取逐请求检查。')}</p><h3 class="kk-subtitle">云端提供版本与范围</h3>${arr(dto.publications).length ? arr(dto.publications).map(pub => publicationCard(pub, id)).join('') : empty('尚无发布记录', '可以从本地确认版选择准确内容和主体后提供。', button('选择版本发布', 'k-publish', { data: { id }, style: 'primary' }))}<div class="kk-actions">${button('待处理操作', 'k-operations', { data: { id } })}${button('重建语义索引（演示）', 'k-index-rebuild', { data: { id } })}${active || unfinishedPublish ? button(active ? '撤回全部云端提供' : '撤回提供及待发意图', 'k-withdraw', { data: { id, target: 'asset' }, style: 'danger' }) : ''}</div>${!active && unfinishedPublish ? note('当前没有有效云端提供，仍有未结束的提供意图。可请求撤回提供及待发意图，实际处理范围与结果以对应回执为准。', 'warning') : ''}</div>`;
  };

  D.kHistoryMarkup = dto => {
    if (!readable(dto)) return unavailable(dto, '版本与记录暂不可读');
    const id = dto.assetId || dto.id;
    const management = [...arr(dto.notes), ...arr(dto.events)], pageSize = 20, pageCount = Math.max(1, Math.ceil(management.length / pageSize));
    const page = Math.max(0, Math.min(pageCount - 1, Number(dto.page ?? D.ui.kHistoryPages?.[id] ?? 0) || 0)), pageRows = management.slice(page * pageSize, (page + 1) * pageSize);
    return `<div class="kk-history"><div class="kk-read-heading"><p class="eyebrow">版本、提供与管理记录</p><h2>${h(txt(dto.title, '知识历史'))}</h2><p class="muted">每条保留准确身份，未知信息不会由当前值补齐。</p></div><div class="kk-actions">${button('比较两版', 'k-compare', { data: { id } })}${button('记录管理说明', 'k-note', { data: { id } })}</div><h3 class="kk-subtitle">本地确认版本</h3>${arr(dto.versions).map(versionDTO => { const record = versionDTO.record || versionDTO; return `<article class="kk-history-card"><div class="kk-between"><strong>本地v${h(versionDTO.version ?? record.version ?? '未知')} · ${h(txt(record.title, '该版名称未记录'))}</strong>${versionButton(id, versionDTO.version ?? record.version, '查看准确版本')}</div><p>${h(txt(record.reason, '该版修改原因未记录'))}</p><p class="small muted">${h(txt(record.receivedBy || record.owner, '人员未记录'))} · ${h(time(record.receivedAt || record.confirmedAt))}</p><p class="small muted">来源：${h(txt(record.source, '该版来源未记录'))}</p>${versionDTO.status && versionDTO.status !== 'ready' ? note(versionDTO.reason || stateLabel(versionDTO), 'warning') : ''}</article>`; }).join('') || '<p class="muted">原确认版本集合未记录。</p>'}<h3 class="kk-subtitle">云端发布、授权与撤回</h3>${D.kCloudVersionsMarkup(id, dto.cloud || cloudOf(id))}<h3 class="kk-subtitle">管理说明与原始事件</h3>${dto.eventsStatus && dto.eventsStatus !== 'ready' || dto.notesStatus && dto.notesStatus !== 'ready' ? note('部分原管理记录暂不可读，未将其当成没有历史。', 'warning') : ''}${pageRows.map(record => `<article class="kk-event"><strong>${h(txt(record.text || record.message || record.label || record.kind || record.type, '管理记录'))}</strong>${record.reason ? `<p>${h(record.reason)}</p>` : ''}<p>${h(txt(record.actor || record.recordedBy, '操作者未记录'))} · ${h(time(record.at || record.createdAt || record.recordedAt))}</p>${record.version ? `<p>准确版v${h(record.version)}</p>` : ''}</article>`).join('') || `<p class="muted">${dto.reason ? '当前无可展示管理记录，原记录仍待核对。' : '尚无其他管理记录。'}</p>`}${management.length ? `<div class="kk-history-pagination"><span>可读管理记录 ${management.length}条 · 第${page + 1}/${pageCount}页</span><div class="kk-actions">${button('上一页', 'k-history-page', { data: { id, page: page - 1 }, disabled: page === 0 })}${button('下一页', 'k-history-page', { data: { id, page: page + 1 }, disabled: page + 1 >= pageCount })}</div></div>` : ''}<p class="form-hint">本地校验和文字记录不等于可信云端审计或外部核真证明。</p></div>`;
  };
  D.kCompareModal = ({ id, left, right } = {}) => {
    fieldPrefix = 'k-compare';
    const versions = D.kKnownVersions?.(id) || [];
    return { title: '比较两个准确版本', form: 'k-compare', submitLabel: '查看变化', description: '比较正文、来源、适用条件和确认声明；不评价专业优劣。', body: hidden('id', id) + `<div class="kk-form-grid">${select('left', '原版本', left ?? versions[1] ?? versions[0], versions.map(v => [v, '本地v' + v]))}${select('right', '对照版本', right ?? versions[0], versions.map(v => [v, '本地v' + v]))}</div>` };
  };
  D.kCompareMarkup = dto => {
    if (!readable(dto)) return unavailable(dto, '所选两版暂不能比较');
    const display = value => value == null || value === '' ? '该版未记录' : Array.isArray(value) ? value.map(v => typeof v === 'string' ? v : JSON.stringify(v)).join('\n') : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
    return `<div class="kk-compare"><p class="eyebrow">准确版本变化</p><h2>v${h(dto.left?.version ?? '未知')} → v${h(dto.right?.version ?? '未知')}</h2><p class="form-hint">变化不自动改写已有Task、Case、交接或云端发布。</p>${arr(dto.fields).map(row => `<section class="kk-diff-field${row.changed ? ' is-changed' : ''}"><header><strong>${h(row.label || row.field)}</strong>${badge(row.changed ? '有变化' : '相同', row.changed ? 'accent' : 'muted')}</header><div class="kk-diff-columns"><div><small>v${h(dto.left?.version ?? '未知')}</small><pre>${h(display(row.left))}</pre></div><div><small>v${h(dto.right?.version ?? '未知')}</small><pre>${h(display(row.right))}</pre></div></div></section>`).join('') || note('所选版本未发现可比较字段。')}<div class="kk-actions">${button('返回版本记录', 'k-history', { data: { id: dto.assetId || dto.id } })}</div></div>`;
  };

  D.kPublicationPreview = ({ assetId, version, scope = 'full', excerpt = '', subjectIds = [], resourceScope = 'asset', taskId = '', handoffId = '' } = {}) => {
    const dto = D.kVersion?.(assetId, Number(version));
    if (!readable(dto)) return unavailable(dto, '所选准确版暂不可提供');
    const record = dto.record || {}, body = scope === 'excerpt' ? excerpt : scope === 'metadata' ? null : dto.body ?? record.content;
    const metadata = D.kSuppliedMetadata ? D.kSuppliedMetadata(record) : null;
    const metadataLabels = { title: '名称', summary: '简要说明', category: '分类', owner: '负责人', source: '来源说明', scope: '业务适用范围', conditions: '使用条件与限制', validFrom: '适用开始', validUntil: '适用截至', externalConfirmedBy: '外部确认人', externalConfirmedAt: '外部确认时间', receivedBy: '本地接收人', receivedAt: '本地接收时间', tags: '业务标签' };
    const metadataMarkup = metadata ? `<details class="kk-preview-metadata"${scope === 'metadata' ? ' open' : ''}><summary>本次提供的基本信息</summary><dl class="kk-kv">${Object.entries(metadata).map(([key, value]) => `<dt>${h(metadataLabels[key] || key)}</dt><dd>${h(Array.isArray(value) ? value.length ? value.join('、') : '未记录' : value ? /At$/.test(key) ? time(value) : value : '未记录')}</dd>`).join('')}</dl><p class="form-hint">取自同一准确版及云端提供白名单；未记录的字段不以当前资料补齐。</p></details>` : note('本次基本信息预览暂未就绪，请核对后再提供。', 'warning');
    const task = taskId ? impactTask(taskId) : null, handoff = task && handoffId ? impactHandoff(task, handoffId) : null;
    const taskLabel = task ? [task.code, task.title].filter(Boolean).join(' · ') : taskId ? '原Task暂不可读' : '需选择Task';
    const handoffLabel = handoff ? [handoff.executor || '原执行者', handoff.briefVersion != null ? '说明书v' + handoff.briefVersion : null].filter(Boolean).join(' · ') : '需选择准确委托';
    return `<div class="kk-publication-preview"><div class="kk-between"><strong>${h(txt(record.title, '该版名称未记录'))} · v${h(version)}</strong>${badge(scopes[scope])}</div><p class="small muted">提供给：${h(people(subjectIds))}</p><p class="small muted">${h(resourceScope === 'task' ? 'Task专属：' + taskLabel + ' · ' + handoffLabel : resourceScope === 'workspace' ? '所选主体的空间知识授权' : '仅此知识授权')}</p>${body !== null && body !== undefined ? `<div class="kk-preview-body">${markdown(body || '尚未填写提供节选', 'k-publication-preview')}</div>` : '<p class="form-hint">只提供这份准确版的获准基本信息，不提供正文。</p>'}${metadataMarkup}<p class="small muted">来源引用 ${h(arr(record.sourceRefs).length)}项，不自动附带依赖正文或原件。</p>${scope === 'full' && record.semantics ? `<details class="kk-preview-metadata"><summary>随完整正文提供的概念与关系声明</summary>${D.kSemanticMarkup(record.semantics)}</details>` : ''}${record.scope || record.conditions ? `<p class="small muted">适用：${h([record.scope, record.conditions].filter(Boolean).join(' · '))}</p>` : ''}<p class="form-hint">原件与其他依赖全文不会随来源引用自动附带。</p></div>`;
  };
  D.kPublishModal = ({ assetId, id, version } = {}) => {
    fieldPrefix = 'k-publish';
    assetId ||= id;
    const versions = D.kKnownVersions?.(assetId) || [], selected = version != null ? Number(version) : D.kBaseline?.(assetId)?.latestVersion;
    const dto = D.kVersion?.(assetId, selected);
    if (!readable(dto)) return { title: '无法提供所选准确版本', body: unavailable(dto), form: '' };
    const list = subjects().filter(subject => subject.active !== false);
    return { title: '提供选定知识版本', description: '选择实际提供的正文范围与具体主体；本地确认和云端激活分别记录。', form: 'k-publish', wide: true, submitLabel: D.state.settings?.offline ? '保存待核对发布意图' : '模拟发布并取得回执', body: `<div class="kk-form">${machine(assetId, { assetId })}<div class="kk-form-grid">${select('version', '准确确认版', selected, versions.map(v => [v, '本地v' + v + (v === selected ? ' · 本次选定' : '')]), 'data-k-publication-field')}${select('scope', '提供内容', 'full', [['full', '完整确认正文'], ['excerpt', '明确选定节选'], ['metadata', '仅基本信息，不含正文']], 'data-k-publication-field')}</div><div data-k-excerpt-field hidden>${field('excerpt', '本次提供的节选', '', { rows: 4, hint: '请保留所选内容的上下文和适用条件。', attrs: 'data-k-publication-field' })}</div><fieldset class="kk-fieldset"><legend>获准读取的具体主体</legend><p class="form-hint">以下为合成主体，仅演示范围授权；自由文本说明不会建立权限。</p><div class="kk-subject-grid">${list.map(subject => `<label class="kk-subject"><input type="checkbox" name="subjectIds" value="${h(subject.id)}" data-k-publication-field><span><strong>${h(subject.name)}</strong><small>${h(subject.kind === 'app' || subject.kind === 'application' ? '调用应用' : '协作者 / 受控主体')}</small></span></label>`).join('')}</div></fieldset><div class="kk-form-grid">${select('resourceScope', '授权资源范围', 'asset', [['asset', '此知识 · 通用上下文'], ['workspace', '空间范围 · 本次选定知识'], ['task', '指定Task专属资料']], 'data-k-publication-field')}${field('expiresAt', '授权到期时间', '', { optional: true, type: 'datetime-local' })}</div><div data-k-task-field hidden>${select('taskId', 'Task专属范围', '', D.kTaskSelectOptions('', '选择准确Task'), 'data-k-publication-field')}<div data-k-handoff-field>${select('handoffId', '准确委托 / 交接', '', [['', '先选择Task，再选择本次委托']], 'data-k-publication-field')}</div><p class="form-hint">只限制该次准确委托；普通业务管理和通用背景知识不需要此前置。</p></div>${field('audienceNote', '范围说明', '', { optional: true, placeholder: '说明用途或额外限制；不代替主体授权' })}<details class="kk-form-section" open><summary>本次准确提供预览</summary><div data-k-publication-preview>${D.kPublicationPreview({ assetId, version: selected })}</div></details>${note(D.state.settings?.offline ? '当前演示离线。只保存这次选定的意图；云端既有有效范围保持原状。' : '以下云端回执、主体鉴权和索引均为本地演示；发布不代表执行者已经接收或采用。', D.state.settings?.offline ? 'warning' : '')}</div>` };
  };

  D.kWithdrawPreview = ({ assetId, publicationId: selectedPublication, version, target = 'publication', subjectIds = [] } = {}) => {
    const cloud = cloudOf(assetId);
    if (!readable(cloud)) return note(cloud.reason || '云端提供范围当前不可读，影响保持待核对。', 'warning');
    const publications = arr(cloud.activePublications), selected = publications.find(pub => publicationId(pub) === selectedPublication);
    if (['publication', 'grant'].includes(target) && (!selected || version != null && Number(version) !== Number(selected.version))) return note('所选发布与准确版尚未一致，未展示为可生效撤回；请核对原选择。', 'warning');
    const matching = publications.filter(pub => target === 'asset' || target === 'version' && Number(pub.version) === Number(version) || ['publication', 'grant'].includes(target) && publicationId(pub) === selectedPublication);
    const affected = matching.map(pub => ({ publication: pub, grants: arr(pub.effectiveGrants || pub.grants).filter(grant => target !== 'grant' || subjectIds.includes(grant.subjectId)) })).filter(row => target !== 'grant' || row.grants.length);
    const versions = [...new Set(affected.map(row => Number(row.publication.version)).filter(value => Number.isSafeInteger(value) && value > 0))];
    const relations = D.kRelations?.(assetId, 'all') || { status: 'failed', rows: [], unknown: true }, readableRelations = readable(relations);
    const allRows = readableRelations ? arr(relations.rows || relations.references) : [];
    const knownRows = allRows.filter(row => Number(row.version) > 0 && (target === 'asset' || versions.includes(Number(row.version))));
    const unknownRows = allRows.filter(row => !Number(row.version) && affected.length);
    const description = target === 'asset' ? '此知识全部有效云端版本与对应授权' : target === 'version' ? '准确v' + version + '的全部提供范围' : target === 'grant' ? '所选单次发布中明确选定的主体授权' : '所选单次发布的全部提供范围';
    return `<div class="kk-withdraw-preview"><strong>本次将收窄的范围</strong><p>${h(description)}</p>${target === 'grant' && !subjectIds.length ? note('请选择这次要撤回的实际主体授权；未选择不代表撤回全部主体。', 'warning') : ''}${cloud.status === 'partial' ? note(cloud.reason || '部分云端记录暂不可读，以下仅列可核范围；完整影响仍待核对。', 'warning') : ''}<details class="kk-impact-details" open><summary>受影响发布、准确版与读取主体 · ${h(affected.length)}次发布</summary>${affected.map(({ publication: pub, grants }) => `<article class="kk-impact-publication"><div class="kk-between"><strong>${h(publicationTitle(pub))} · v${h(pub.version)}</strong>${badge(scopeLabel(pub))}</div>${grants.length ? grants.map(grantRangeMarkup).join('') : '<p class="form-hint">此快照未记录可核对的有效主体授权；不从旧标签推断。</p>'}<details class="kk-machine"><summary>准确发布身份</summary><p>${h(publicationId(pub) || '未记录')}</p></details></article>`).join('') || '<p class="form-hint">尚无与当前选择匹配的已确认范围；提交时仍会重核，不将其记为成功撤回。</p>'}</details>${readableRelations ? `<details class="kk-impact-details"${knownRows.length + unknownRows.length <= 10 ? ' open' : ''}><summary>已知工作引用与材料 · ${h(knownRows.length)}项${unknownRows.length ? '，另有' + h(unknownRows.length) + '项版次待核' : ''}</summary><p class="form-hint">引用事实和已保存材料保留；其他授权可能继续提供。可查看原材料，不要求逐项处置后才能请求撤回。</p>${referenceRowsMarkup(knownRows, assetId) || '<p class="form-hint">当前未查到所选准确版的可读工作引用；不据此保证没有外部使用。</p>'}${unknownRows.length ? `<h4 class="kk-subtitle">版次未记录，影响待核对</h4>${referenceRowsMarkup(unknownRows, assetId)}` : ''}</details>${relations.status === 'partial' ? note('部分原工作或材料当前不可读，未展开其名称、正文，也未把它们当成没有引用。', 'warning') : ''}` : note(relations.reason || '原工作引用当前不可读，影响数量和范围保持未知。', 'warning')}<p class="form-hint">仅列当前可核范围；未核的外部使用保持未知。撤回影响后续访问，原件、既有确认与交接事实保留。</p></div>`;
  };
  D.kWithdrawModal = ({ assetId, id, version, publicationId: selectedPublication, target } = {}) => {
    fieldPrefix = 'k-withdraw';
    assetId ||= id;
    const cloud = cloudOf(assetId), pubs = arr(cloud.activePublications).slice(), first = pubs[0];
    if (selectedPublication && !pubs.some(pub => publicationId(pub) === selectedPublication)) {
      const retained = arr(cloud.publications).find(pub => publicationId(pub) === selectedPublication);
      pubs.push(retained ? { ...retained, unavailableSelection: true } : { id: selectedPublication, version: version || null, active: false, unavailableSelection: true });
    }
    selectedPublication ||= publicationId(first);
    target ||= selectedPublication ? 'publication' : 'asset';
    const selected = pubs.find(pub => publicationId(pub) === selectedPublication);
    if (['publication', 'grant'].includes(target)) version = selected?.version ?? version;
    else version ||= first?.version;
    const offeredVersions = [...arr(cloud.versions)]; if (Number.isSafeInteger(Number(version)) && Number(version) > 0 && !offeredVersions.some(value => Number(value) === Number(version))) offeredVersions.push(Number(version));
    return { title: '撤回云端提供', description: '明确选择撤回粒度；只有对应云端回执才表示后续访问已停止。', form: 'k-withdraw', wide: true, submitLabel: D.state.settings?.offline ? '保存撤回待核对意图' : '模拟撤回并核对回执', body: `<div class="kk-form">${machine(assetId, { assetId })}${select('target', '撤回粒度', target, [['publication', '单次发布'], ['version', '某准确版的全部提供范围'], ['grant', '所选发布中的主体授权'], ['asset', '此知识全部云端版本']], 'data-k-withdraw-field')}<div class="kk-form-grid"><div data-k-withdraw-publication>${select('publicationId', '发布记录', selectedPublication, pubs.map(pub => [publicationId(pub), (pub.unavailableSelection ? '原稿所选 · 已失效或暂不可读 · ' : '') + publicationTitle(pub) + ' · v' + (pub.version ?? '未记录') + ' · ' + scopeLabel(pub)]), 'data-k-withdraw-field')}</div><div data-k-withdraw-version>${select('version', '准确版次', version, offeredVersions.map(v => [v, 'v' + v + (arr(cloud.versions).some(current => Number(current) === Number(v)) ? '' : ' · 原稿所选，当前未提供')]), 'data-k-withdraw-field')}</div></div><p class="form-hint" data-k-withdraw-selection-version>${['publication', 'grant'].includes(target) && version ? '所选发布锁定准确v' + h(version) : ''}</p><fieldset class="kk-fieldset" data-k-withdraw-subjects><legend>收回哪些主体的授权</legend><div class="kk-subject-grid" data-k-withdraw-subject-options>${D.kWithdrawSubjectsMarkup({ assetId, publicationId: selectedPublication })}</div><p class="form-hint">仅收窄所选发布中的实际授权；通用知识和其他发布范围单独保留。</p></fieldset><div data-k-withdraw-preview>${D.kWithdrawPreview({ assetId, publicationId: selectedPublication, version, target })}</div>${note('已返回、复制或下载的内容无法远程收回。Task状态、停止执行与云端撤权回执分别管理。', 'warning')}${D.state.settings?.offline ? note('演示离线：旧云端范围仍可能可读，不能用本地意图冒充已生效撤回。', 'warning') : ''}</div>` };
  };

  D.kOperationsMarkup = (dto = {}) => {
    if (Array.isArray(dto)) dto = { operations: dto };
    const source = dto.operations || (D.kOperationList ? D.kOperationList(dto.assetId) : []);
    if (source.status && !['ready', 'partial'].includes(source.status)) return unavailable(source, '提供与同步记录暂不可读');
    const operations = arr(source);
    const pending = operations.filter(op => !['success', 'cancelled'].includes(op.status || op.phase));
    const operationRows = operations.map(op => {
      const phase = op.status || op.phase, payload = op.payload || {}, selected = payload.snapshot || payload.record || {};
      const title = op.title || selected.title || payload.title;
      return `<article class="kk-operation" data-k-operation="${h(op.id)}"><div class="kk-between"><div><strong>${h(op.kind === 'withdraw' ? '撤回提供' : op.kind === 'grant' ? '调整授权' : '提供知识')} · ${h(txt(title, '原准确知识'))}${op.version || payload.version ? ' · v' + h(op.version || payload.version) : ''}</strong><p>${h(time(op.createdAt))} · ${h(txt(op.actor, '操作者未记录'))}</p></div>${badge(phases[phase] || phase, phase === 'success' ? 'success' : ['unknown', 'failed', 'blocked'].includes(phase) ? 'warning' : 'muted')}</div><p class="small muted">${h(op.message || '原操作与所选范围保持，等待对应回执。')}</p>${payload.scope ? `<p class="small muted">${h(scopes[payload.scope] || payload.scope)} · ${h(people(payload.subjectIds))}</p>` : ''}<div class="kk-actions">${phase === 'unsent' || phase === 'failed' || phase === 'blocked' ? button(phase === 'unsent' ? '核对并继续' : '核对 / 重试', 'k-op-sync', { data: { operation: op.id }, disabled: !!D.state.settings?.offline }) : ''}${phase === 'sent' || phase === 'unknown' ? button('核对原操作结果', 'k-op-query', { data: { operation: op.id }, disabled: !!D.state.settings?.offline }) : ''}${phase === 'unsent' ? button('取消未发意图', 'k-op-cancel', { data: { operation: op.id }, style: 'quiet' }) : ''}${op.assetId ? button('查看知识记录', 'k-history', { data: { id: op.assetId }, style: 'quiet' }) : ''}</div><details class="kk-machine"><summary>准确操作身份与原范围</summary><p>${h(op.id)}</p><p>${h(payload.assetId || op.assetId || '')}${op.version || payload.version ? ' · v' + h(op.version || payload.version) : ''}</p><p>${h(payload.resourceScope || '')}${payload.taskId ? ' · Task ' + h(payload.taskId) : ''}</p>${op.result?.message ? `<p>${h(op.result.message)}</p>` : ''}</details></article>`;
    }).join('');
    const results = dto.batchResult?.results || dto.batchResult?.rows || dto.results;
    return `<div class="kk-operations"><div class="kk-read-heading"><p class="eyebrow">发布、授权与撤回</p><h2>提供与同步记录</h2><p class="muted">${h(pending.length)}项待处理 · ${h(new Set(pending.map(op => op.assetId)).size)}份知识</p></div>${note(D.state.settings?.offline ? '当前演示离线。原云端有效范围保持，待处理意图不会自动生效。' : '已发出的未知操作先核原结果；尚未发出的意图核对后继续，不使用最新内容替换。', D.state.settings?.offline ? 'warning' : '')}<div class="kk-actions">${button('批量核对并继续', 'k-sync-all', { style: 'primary', disabled: !pending.length || !!D.state.settings?.offline })}${button(D.state.settings?.offline ? '恢复演示连接' : '切换演示离线', 'setting-toggle-offline')}${button('云连接设置', 'asset-cloud-settings', { style: 'quiet' })}</div>${results ? `<section class="kk-batch-results"><h3 class="kk-subtitle">本次逐项结果</h3>${arr(results).map(row => `<div class="kk-result-line">${badge(row.ok ? '成功 / 已核对' : '待处理', row.ok ? 'success' : 'warning')}<span>${h(row.message || row.result?.message || row.status || '')}</span></div>`).join('')}</section>` : ''}${operationRows || empty('没有待处理或历史操作', '本地接收不自动发布；需要时再选择准确版和主体提供。')}<p class="form-hint">取消未发意图与撤回已激活内容不同；已成功项不会因批量部分失败被抹掉。</p></div>`;
  };

  function mcpRead(dto, options = {}) {
    if (!readable(dto)) return note(dto?.reason || dto?.message || statuses[dto?.status] || '此次模拟读取未返回可用内容。', 'warning');
    const record = dto.record || {}, metadata = dto.metadata || {}, id = dto.assetId || dto.id || record.assetId;
    return `<article class="kk-mcp-read"><div class="kk-between"><div><h3>${h(txt(record.title || metadata.title || dto.title, '该发布版名称未记录'))}</h3><div class="kk-meta-line">${badge('v' + (dto.version ?? record.version ?? '未知'), 'accent')}${badge(scopes[dto.returnedRange || (dto.hasMore ? 'excerpt' : dto.scope) || metadata.visibility || 'full'])}${badge('获准模拟返回', 'success')}</div></div></div>${dto.body != null ? `<div class="kk-document">${markdown(dto.body, 'k-mcp-body')}</div>` : '<p class="form-hint">只返回获准基本信息，不含正文。</p>'}<dl class="kk-kv"><dt>来源</dt><dd>${h(txt(record.source || metadata.source || dto.source, '来源未提供'))}</dd><dt>适用条件</dt><dd>${h(txt(dto.conditions || record.conditions, '条件未记录'))}</dd><dt>范围 / 时间</dt><dd>${h(txt(record.scope, '适用范围未记录'))} · ${h(time(record.externalConfirmedAt || record.confirmedAt || dto.activatedAt))}</dd></dl>${D.kIndexMarkup(dto, { assetId: id, publicationId: dto.publicationId, mode: 'exact' })}${dto.hasMore ? note('此次只返回指定范围的一部分，尚非完整正文。', '', button('继续读取下一段', 'k-mcp-more', { data: { kind: 'read', id, version: dto.version, publication: dto.publicationId, offset: dto.nextOffset ?? (dto.offset || 0) + String(dto.body || '').length, subject: options.subjectId, task: options.taskId } })) : ''}<div class="kk-actions">${button('查询关系与来源', 'k-mcp-relations', { data: { id, version: dto.version, publication: dto.publicationId, subject: options.subjectId, task: options.taskId } })}</div><details class="kk-machine"><summary>此次供给身份</summary><p>${h(dto.publicationId || '发布身份未提供')}</p><p>返回范围 ${h(dto.offset ?? 0)} — ${h((dto.offset || 0) + String(dto.body || '').length)}${dto.totalLength != null ? ' / ' + h(dto.totalLength) : ''}</p><p>索引：${h(dto.indexStatus || '未提供')}</p></details></article>`;
  }
  D.kMcpReadMarkup = mcpRead;
  D.kMcpMarkup = (dto = {}) => {
    fieldPrefix = 'k-mcp';
    const subjectId = dto.subjectId || subjects().find(s => s.id === 'app-research')?.id || subjects()[0]?.id || '', taskId = dto.taskId || '', handoffId = dto.handoffId || '', result = dto.result;
    const nodes = arr(dto.relations?.nodes), edges = arr(dto.relations?.relations);
    const indexIncomplete = result?.mode === 'semantic' && ['stale', 'building', 'failed', 'partial'].includes(result.indexStatus || result.status);
    const resultSummary = indexIncomplete ? arr(result?.rows).length ? `${arr(result.rows).length}项已返回 · 语义覆盖不完整` : '语义结果待索引核对' : `${result?.total ?? arr(result?.rows).length}项`;

    return `<div class="kk-mcp"><div class="kk-read-heading"><p class="eyebrow">只读语义上下文 · 本地模拟</p><h2>外部Agent读取演示</h2><p class="muted">按获准范围查背景、口径和来源；通用知识无需Task，执行由外部Agent自主完成。</p></div>${note('合成主体、授权、语义查询和回执均保存在浏览器中，未连接真实MCP、Semantica或模型。')}<p class="form-hint">初始示例仅品牌背景a02-v2设有独立标记的v12合成授权；其他旧范围标签不推断主体权限。</p><form data-form="k-mcp" class="kk-form"><div class="kk-form-grid">${select('subjectId', '模拟调用主体', subjectId, subjects().filter(s => s.active !== false).map(s => [s.id, s.name]))}${select('mode', '查找方式', dto.mode || 'keyword', [['keyword', '关键词'], ['semantic', '语义查找演示']])}</div>${field('query', '需要了解什么背景', dto.query || '', { placeholder: '如：复购率怎么定义？哪些门店适用此规则？' })}<details class="kk-form-section"><summary>Task专属范围（按需）</summary>${select('taskId', 'Task范围', taskId, D.kTaskSelectOptions(taskId, '不限定Task · 通用背景'), 'data-k-mcp-field')}<div data-k-mcp-handoff>${select('handoffId', '准确委托 / 交接', handoffId, [['', '通用背景无需委托'], ...(handoffId ? [[handoffId, '原准确委托（保留原身份，待核对）']] : [])], 'data-k-mcp-field')}</div><p class="form-hint">仅Task专属授权需要准确委托；普通知识两项均留空即可。</p></details><div class="kk-actions"><button type="submit" class="btn btn-primary">模拟查询获准知识</button>${button('重建语义索引（演示）', 'k-index-rebuild', { style: 'quiet' })}</div></form>${result ? `<section class="kk-mcp-results"><div class="kk-between"><h3>获准查询结果</h3><span class="small muted">${h(resultSummary)} · ${h(result.mode === 'semantic' ? '语义演示' : '关键词')}</span></div>${result.reason ? note(result.reason, result.status === 'ready' ? '' : 'warning') : ''}${D.kIndexMarkup(result, { mode: result.mode || dto.mode, allowKeyword: (result.mode || dto.mode) === 'semantic' })}${result.status && !['ready', 'partial', 'empty', 'stale', 'building'].includes(result.status) ? note(statuses[result.status] || '此次查询未完成', 'warning') : ''}${arr(result.rows).map(row => { const record = row.record || {}, metadata = row.metadata || {}, id = row.assetId || row.id || record.assetId; return `<article class="kk-mcp-result"><div class="kk-between"><strong>${h(txt(record.title || metadata.title || row.title, '该发布版名称未记录'))}</strong>${badge('v' + (row.version ?? record.version ?? '未知'), 'accent')}</div><p>${h(txt(row.snippet || row.excerpt || row.body || metadata.summary, '仅返回获准基本信息'))}</p><p class="small muted">${h(scopes[row.scope || metadata.visibility || 'full'])} · 来源：${h(txt(record.source || metadata.source, '未记录'))}</p>${row.conditions || record.conditions ? `<p class="small muted">条件：${h(row.conditions || record.conditions)}</p>` : ''}<div class="kk-actions">${button('读取这份准确版', 'k-mcp-open', { data: { id, version: row.version, publication: row.publicationId, subject: subjectId, task: taskId } })}${button('解析当前获准版', 'k-mcp-open', { style: 'quiet', data: { id, current: 'true', subject: subjectId, task: taskId } })}</div></article>`; }).join('') || (['ready', 'empty'].includes(result.status || 'ready') ? empty('没有获准的匹配结果', '可以换一个问题或检查此次主体范围；未返回不可见知识的标题和数量。') : '')}${result.hasMore ? button('查看更多获准结果', 'k-mcp-more', { data: { kind: 'search', offset: (result.offset || 0) + arr(result.rows).length } }) : ''}<p class="form-hint">命中与相关度不等于业务正确性；不同条件下的冲突说法并列保留。</p></section>` : ''}${dto.read ? `<section class="kk-mcp-selected"><h3 class="kk-subtitle">此次准确读取</h3>${mcpRead(dto.read, { subjectId, taskId })}</section>` : ''}${dto.relations ? `<section class="kk-mcp-relations"><h3 class="kk-subtitle">获准关系与来源</h3>${D.kIndexMarkup(dto.relations)}${dto.relations.reason ? note(dto.relations.reason, 'warning') : ''}${nodes.map(node => `<article class="kk-event"><strong>${h(txt(node.title || node.label || node.name, '获准关系节点'))}</strong>${node.version ? `<span class="small muted"> · v${h(node.version)}</span>` : ''}${node.source || node.conditions ? `<p>${h([node.source, node.conditions].filter(Boolean).join(' · '))}</p>` : ''}</article>`).join('')}${edges.map(edge => `<article class="kk-event"><strong>${h(txt(edge.label || edge.predicate || edge.text, '相关关系'))}</strong><p>${h([typeof edge.from === 'string' ? nodes.find(node => node.id === edge.from)?.title || '获准来源节点' : edge.from?.title, typeof edge.to === 'string' ? nodes.find(node => node.id === edge.to)?.title || '获准关联节点' : edge.to?.title].filter(Boolean).join(' → '))}</p>${edge.source || edge.conditions ? `<p>${h([edge.source, edge.conditions].filter(Boolean).join(' · '))}</p>` : ''}</article>`).join('')}${!nodes.length && !edges.length ? '<p class="muted">此次未返回可访问的关系或来源节点。</p>' : ''}</section>` : ''}<p class="form-hint">成功返回只记录本次供给，不代表外部已理解、采用、完成任务或产生业务效果。</p></div>`;
  };

  D.kRelationsMarkup = dto => {
    if (!readable(dto)) return unavailable(dto, '准确引用与影响暂不可核对');
    const rows = arr(dto.rows || dto.references || dto.relations);
    return `<div class="kk-relations"><p class="eyebrow">准确引用与已知影响</p><h2>${h(txt(dto.title, '知识引用'))}${dto.version && dto.version !== 'all' ? ' · v' + h(dto.version) : ''}</h2>${note(dto.reason || '仅列实际可核对的准确引用；范围未知不代表没有其他影响。新版不会自动升级这些引用。')}${referenceRowsMarkup(rows, dto.assetId || dto.id) || '<p class="muted">当前未查到可核对的准确引用；不据此保证没有外部使用。</p>'}<p class="form-hint">没有自动换版、重开工作、重新外发或重新验收。</p></div>`;
  };

  D.kTransitionModal = ({ id, action = 'archive' } = {}) => {
    fieldPrefix = 'k-transition';
    const dto = D.kVersion?.(id, D.kBaseline?.(id)?.latestVersion), record = dto?.record || {};
    const descriptions = { archive: '仅从默认目录收起；准确版本、业务引用和云端提供保持原状。', unarchive: '重新显示在默认目录；不会恢复旧云授权或改变停用状态。', retire: '记录不再适用的说明；不自动删除或撤回云端。', restore: '恢复本地使用；不恢复任何已撤回的云权限。', 'retire-withdraw': '明确同时停用本地知识，并请求撤回此知识全部云端版本；两项结果分别记录。' };
    return { title: transitionLabels[action] || '管理知识', form: 'k-transition', submitLabel: transitionLabels[action] || '确认', description: descriptions[action], body: `<div class="kk-form">${machine(id, { action })}<strong>${h(txt(record.title, '原知识'))}</strong>${field('reason', '管理说明', '', { rows: 3, required: ['retire', 'retire-withdraw'].includes(action), optional: !['retire', 'retire-withdraw'].includes(action) })}${action === 'retire-withdraw' ? note('云端撤回以回执为准；离线或未知时原范围仍可能可读。已取得的外部副本无法远程收回。', 'warning') : ''}</div>` };
  };
  D.kNoteModal = ({ id } = {}) => { fieldPrefix = 'k-note'; return ({ title: '记录知识管理说明', form: 'k-note', submitLabel: '保存说明', description: '只追加管理说明，不修改确认正文或制造新内容版。', body: machine(id) + field('text', '管理说明', '', { rows: 5, required: true }) }); };
  D.kSimulationModal = () => ({ title: '知识演示状态', description: '仅改变本浏览器的合成故障与回执，不操作真实服务。', form: 'k-simulation', submitLabel: '应用演示状态', body: `<div class="kk-simulation">${[['readFailure', '本地读取失败'], ['saveFailure', '本地保存失败并保稿'], ['unknownAfterSave', '本地保存后结果未知'], ['cloudFailure', '模拟云端请求失败'], ['cloudUnknown', '模拟云端回执未知'], ['cloudCancelled', '云端查询已取消（演示）'], ['indexBuilding', '语义索引未就绪']].map(([key, label]) => `<label class="kk-checkbox"><input type="checkbox" name="${key}" value="yes"${D.state.knowledgeSimulation?.[key] ? ' checked' : ''}>${h(label)}</label>`).join('')}</div>` });
  D.kViewHelpers = { field, select, machine, button, note, unavailable, badge, categories, scopes, phases, parse };
})(window.Demo);
