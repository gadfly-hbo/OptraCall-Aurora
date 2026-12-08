(function (D) {
  'use strict';
  const h = D.h;
  const PAGE_SIZE = 10;
  const types = [
    ['all', '全部', 'search'], ['case', 'Case', 'cases'], ['project', '项目', 'folder'],
    ['task', '任务', 'tasks'], ['strategy', '战略', 'flag'], ['goal', '目标', 'target'], ['knowledge', '知识', 'book'],
  ];
  const typeLabel = type => types.find(item => item[0] === type)?.[1] || type;
  const typeIcon = type => types.find(item => item[0] === type)?.[2] || 'file';
  const text = value => String(value ?? '');
  const normalize = value => text(value).normalize('NFKC').toLowerCase().trim();
  const briefText = brief => Object.entries(brief || {}).map(([key, value]) => `${({ background: '背景与目的', deliverables: '交付物', constraints: '范围与约束', acceptance: '验收标准' })[key] || key}\n${text(value)}`).join('\n\n');
  const firstLine = value => text(value).split('\n').find(line => line.trim())?.slice(0, 140) || '';
  const workspaceId = () => D.state.workspace?.id || 'workspace-local';
  const belongs = item => !item.workspaceId || item.workspaceId === workspaceId();
  let returnFocus = null;
  function state() {
    D.ui.wSearch = D.ui.wSearch || { query: '', type: 'all', scope: 'local', includeBody: false, includeHistory: false, limit: PAGE_SIZE };
    return D.ui.wSearch;
  }
  function localAssetVersions(asset, strategy) {
    const versions = new Map();
    versions.set(Number(asset.version), { ...asset, version: Number(asset.version), current: true });
    for (const rev of asset.revisions || []) {
      if (Number(rev.version) === Number(asset.version)) continue;
      versions.set(Number(rev.version), { ...rev, title: rev.title || asset.title, currentName: !rev.title, current: false });
    }
    if (asset.previousContent && !versions.has(Number(asset.version) - 1)) versions.set(Number(asset.version) - 1, { version: Number(asset.version) - 1, title: asset.title, currentName: true, content: asset.previousContent, current: false });
    for (const rev of strategy?.history || []) {
      if (!versions.has(Number(rev.version))) versions.set(Number(rev.version), { version: Number(rev.version), title: rev.title || asset.title, currentName: !rev.title, summary: rev.reason || '', content: null, current: false });
    }
    return [...versions.values()];
  }
  function cloudAssetVersions(asset) {
    if (Array.isArray(asset.cloudReleases)) return asset.cloudReleases.filter(release => release.active).map(release => ({ ...release, current: Number(release.version) === Number(asset.cloudVersion) }));
    if (!asset.cloudVersion || asset.cloudStatus === 'withdrawn') return [];
    const rev = asset.revisions?.find(item => Number(item.version) === Number(asset.cloudVersion));
    const content = asset.cloudContent !== undefined ? asset.cloudContent : rev?.content ?? (Number(asset.cloudVersion) === Number(asset.version) ? asset.content : Number(asset.cloudVersion) === Number(asset.version) - 1 ? asset.previousContent : null);
    return [{ version: Number(asset.cloudVersion), content, source: rev?.source || asset.source, audience: asset.cloudAudience || asset.audience, active: true, current: true }];
  }
  function publishedMetadata(asset, release) {
    const rev = asset.revisions?.find(item => Number(item.version) === Number(release.version));
    const seed = D.initial.assets.find(item => item.id === asset.id);
    const seedContent = seed && (Number(seed.cloudVersion) === Number(seed.version) ? seed.content : seed.previousContent);
    const knownSeed = seed && Number(seed.cloudVersion) === Number(release.version) && seedContent === release.content;
    const current = Number(asset.version) === Number(release.version);
    return {
      title: release.title || rev?.title || (current ? asset.title : knownSeed ? seed.title : `已发布知识 · ${asset.id}`),
      summary: release.summary || (current ? asset.summary : '') || firstLine(release.content),
      category: release.category || (current ? asset.category : knownSeed ? seed.category : '知识'),
    };
  }
  // Optional publication hook: root can freeze searchable metadata at the same ACK as the body.
  D.capturePublishedSearchMetadata = (asset, version) => {
    const release = asset?.cloudReleases?.find(item => Number(item.version) === Number(version) && item.active);
    if (!release) return;
    const rev = asset.revisions?.find(item => Number(item.version) === Number(version));
    const current = Number(asset.version) === Number(version);
    const title = rev?.title || (current ? asset.title : null);
    if (title) Object.assign(release, { title, summary: rev?.summary || (current ? asset.summary : '') || firstLine(release.content), category: rev?.category || (current ? asset.category : '知识') });
  };
  function assetVariants(asset, strategy, options) {
    const variants = [];
    if (options.local) for (const rev of localAssetVersions(asset, strategy)) {
      if (!rev.current && !options.includeHistory) continue;
      variants.push({ key: `local:asset:${rev.version}`, source: 'local', kind: 'asset', version: Number(rev.version), label: `本地 v${rev.version}`, title: rev.title, summary: rev.summary || (rev.current ? asset.summary : ''), body: typeof rev.content === 'string' ? rev.content : '', readable: typeof rev.content === 'string' && Boolean(rev.content), history: !rev.current, currentName: rev.currentName, sourceName: rev.source || (rev.current ? asset.source : ''), category: rev.category || (rev.current ? asset.category : ''), assetId: asset.id });
    }
    if (options.cloud) for (const release of cloudAssetVersions(asset)) {
      if (!release.current && !options.includeHistory) continue;
      const metadata = publishedMetadata(asset, release);
      variants.push({ key: `cloud:asset:${release.version}`, source: 'cloud', kind: 'asset', version: Number(release.version), label: `云发布 v${release.version}`, title: metadata.title, summary: metadata.summary, body: typeof release.content === 'string' ? release.content : '', readable: typeof release.content === 'string' && Boolean(release.content), history: !release.current, sourceName: release.source || '', category: metadata.category, audience: release.audience || '', audienceNote: release.audienceNote || '', assetId: asset.id });
    }
    return variants;
  }
  const goalText = goal => `目标：${text(goal.title)}\n定义：${text(goal.definition)}\n${goal.kind==='qualitative'?'达成标准：'+text(goal.criteria):'目标值：'+text(goal.target)+text(goal.unit)}\n期间：${text(goal.period)}\n负责人：${text(goal.owner)}\n来源：${text(goal.source)}\n说明：${text(goal.note || goal.reason)}`;
  function descriptors(options) {
    const records = [], push = (type, item, summary, body, route, variants) => {
      if (!belongs(item)) return;
      records.push({ key: `${type}:${item.id}`, type, id: item.id, title: item.title, code: item.code || item.id, summary: summary || '', route, variants: variants || [{ key: 'local:current', source: 'local', kind: type, label: '本地当前记录', title: item.title, summary: summary || '', body: body || '', readable: true, history: false }] });
    };
    if (options.local) {
      (D.state.cases || []).forEach(item => push('case', item, item.description, [item.description, item.expected, item.result, ...(item.decisions || []).map(decision => `${decision.title}\n${decision.reason}`)].filter(Boolean).join('\n\n'), 'case/' + item.id));
      (D.state.projects || []).forEach(item => push('project', item, item.description, [item.description, item.agreements, ...(item.milestones || []).map(milestone => `${milestone.title} ${milestone.date}`)].filter(Boolean).join('\n\n'), 'project/' + item.id));
      (D.state.tasks || []).forEach(item => {
        if(!D.homeTaskInSpace(item))return;
        const currentBrief=D.bVersion(item),safeBrief=D.bVersionState(item).status==='ready',summary=firstLine(D.tSummary(item));
        const variants = [{ key: `local:brief:${item.briefVersion || 1}`, source: 'local', kind: 'brief', version: item.briefVersion || 1, label: `说明书 v${item.briefVersion || 1}`, title: item.title, summary, body: safeBrief?currentBrief.body:'', readable: safeBrief, history: false }];
        if (options.includeHistory) for (const rev of D.bVersions(item).filter(r=>Number(r.version)!==Number(item.briefVersion))) if(D.bVersionState(item,rev.version).status==='ready')variants.push({ key: `local:brief:${rev.version}`, source: 'local', kind: 'brief', version: rev.version, label: `说明书历史 v${rev.version}`, title: rev.title || item.title, summary: rev.reason || '', body: rev.body, readable: typeof rev.body==='string', history: true, currentName: !rev.title });
        const received=(item.deliveries||[]).filter(d=>d.received===true),deliveries=received.filter(D.tReadableTree),latest=received.at(-1);const selectedDeliveries=options.includeHistory?deliveries:latest&&D.tReadableTree(latest)?[latest]:[];
        if (options.includeBody || options.includeHistory) for (const delivery of selectedDeliveries) variants.push({ key: `local:delivery:${delivery.id}:${delivery.version}`, source: 'local', kind: 'delivery', version: delivery.version, deliveryId: delivery.id, label: `交付 v${delivery.version}`, title: item.title, summary: `${delivery.title} ${delivery.summary || ''}`, body: delivery.content || '', readable: Boolean(delivery.content), history: delivery !== latest, sourceName: delivery.title });
        push('task', item, summary, '', 'task/' + item.id, variants);
      });
      (D.state.goals || []).forEach(item => {
        const head=D.gVersion?.(item.id,item.version);if(head?.status!=='ready')return;
        const definitions=options.includeHistory?D.gKnownVersions(item.id):[Number(item.version)],variants=[];
        for(const version of definitions){const dto=D.gVersion(item.id,version);if(dto.status!=='ready')continue;const rev=dto.record;variants.push({key:`local:goal:${version}`,source:'local',kind:'goal',version,label:`目标${version===Number(item.version)?'':'历史'} v${version}`,title:rev.title||'该版名称未提供',summary:rev.reason||rev.definition||'',body:goalText(rev),readable:true,history:version!==Number(item.version),sourceName:rev.source});}
        push('goal',{id:item.id,title:head.record.title||'该版名称未提供',code:item.code,workspaceId:D.state.workspace.id},head.record.definition,'','management',variants);
      });;
    }
    const strategicAssets = new Map((D.state.strategies || []).filter(belongs).map(strategy => [strategy.assetId, strategy]));
    for (const asset of (D.state.assets || []).filter(belongs)) {
      const strategy = strategicAssets.get(asset.id);
      const type = strategy && options.type !== 'knowledge' ? 'strategy' : 'knowledge';
      if (options.type === 'strategy' && !strategy) continue;
      const variants = assetVariants(asset, strategy, options);
      if (!variants.length) continue;
      const newest = variants.find(variant => variant.source === 'local' && !variant.history) || variants.find(variant => !variant.history) || variants[0];
      records.push({ key: `asset:${asset.id}`, type, id: strategy && type === 'strategy' ? strategy.id : asset.id, assetId: asset.id, title: options.local ? asset.title : newest.title, code: asset.code || asset.id, summary: newest.summary || '', route: type === 'strategy' ? 'management' : 'knowledge', variants });
    }
    return records;
  }
  function matching(record, variant, terms, includeBody) {
    const title = normalize(variant.title || record.title), code = normalize(record.code), summary = normalize(variant.summary), body = normalize(variant.body);
    let score = 0, field = '摘要';
    for (const term of terms) {
      if (code === term) { score += 150; field = '编号'; }
      else if (title === term) { score += 140; field = '名称'; }
      else if (title.startsWith(term)) { score += 95; field = '名称'; }
      else if (title.includes(term)) { score += 75; field = '名称'; }
      else if (code.includes(term)) { score += 65; field = '编号'; }
      else if (summary.includes(term)) score += 30;
      else if (includeBody && body.includes(term)) { score += 12; field = '正文'; }
      else return null;
    }
    return { ...variant, score: score + (variant.source === 'local' ? 3 : 0) + (!variant.history ? 1 : 0), matchedField: terms.length ? field : '' };
  }
  D.searchResults = function (given = {}) {
    const options = { ...state(), ...given };
    options.includeBody = Boolean(options.includeBody); options.includeHistory = Boolean(options.includeHistory);
    const offline = Boolean(D.state.settings.offline);
    options.local = options.scope !== 'cloud'; options.cloud = options.scope !== 'local' && !offline;
    if (!options.local && !options.cloud) return [];
    const terms = normalize(options.query).split(/\s+/).filter(Boolean);
    return descriptors(options).filter(record => options.type === 'all' || options.type === record.type).map(record => {
      const variants = record.variants.map(variant => matching(record, variant, terms, options.includeBody)).filter(Boolean).sort((a, b) => b.score - a.score || Number(b.version || 0) - Number(a.version || 0));
      if (!variants.length) return null;
      return { ...record, variants, score: variants[0].score, matchedField: variants[0].matchedField };
    }).filter(Boolean).sort((a, b) => b.score - a.score || types.findIndex(type => type[0] === a.type) - types.findIndex(type => type[0] === b.type) || text(a.title).localeCompare(text(b.title), 'zh-CN'));
  };
  function highlighted(value, query) {
    const source = text(value), term = text(query).trim().split(/\s+/)[0];
    if (!term) return h(source);
    const at = source.toLowerCase().indexOf(term.toLowerCase());
    return at < 0 ? h(source) : h(source.slice(0, at)) + '<mark>' + h(source.slice(at, at + term.length)) + '</mark>' + h(source.slice(at + term.length));
  }
  function snippet(record, query) {
    const best = record.variants[0], source = best.matchedField === '正文' ? best.body : best.summary || record.summary;
    const term = text(query).trim().split(/\s+/)[0], at = term ? source.toLowerCase().indexOf(term.toLowerCase()) : -1;
    const start = at > 35 ? at - 35 : 0;
    return (start ? '…' : '') + source.slice(start, start + 140).replace(/\n/g, ' ') + (source.length > start + 140 ? '…' : '');
  }
  function resultMarkup(record, query) {
    const best = record.variants[0];
    return `<article class="w-search-result" role="listitem"><button class="w-search-result-main" data-action="w-search-open" data-key="${h(record.key)}" data-type="${h(record.type)}" data-variant="${h(best.key)}"><span class="w-search-result-icon">${D.icon(typeIcon(record.type), 19)}</span><span class="w-search-result-copy"><span class="w-search-result-top"><span class="w-search-kind">${h(typeLabel(record.type))}</span><span class="w-search-code">${h(record.code)}</span>${best.matchedField ? `<span class="w-search-match">匹配${h(best.matchedField)}</span>` : ''}</span><strong>${highlighted(record.title, query)}</strong><span class="w-search-snippet">${highlighted(snippet(record, query), query) || '打开查看当前记录'}</span></span>${D.icon('chevron', 16)}</button><div class="w-search-variants">${record.variants.map(variant => `<button class="w-search-version ${variant.source === 'cloud' ? 'is-cloud' : ''}" data-action="w-search-open" data-key="${h(record.key)}" data-type="${h(record.type)}" data-variant="${h(variant.key)}">${D.icon(variant.source === 'cloud' ? 'cloud' : variant.history ? 'clock' : 'file', 12)}${h(variant.label)}${variant.history ? ' · 历史' : ''}${!variant.readable ? ' · 正文未载入' : ''}</button>`).join('')}</div></article>`;
  }
  D.searchMarkup = function () {
    if (!D.ui.search) return '';
    const current = state(), results = D.searchResults(), shown = results.slice(0, current.limit), offline = D.state.settings.offline;
    const counts = Object.fromEntries(types.map(([type]) => [type, D.searchResults({ type }).length]));
    const cloudBlocked = current.scope === 'cloud' && offline;
    const countVersions = results.reduce((sum, result) => sum + result.variants.length, 0);
    return `<div class="search-backdrop w-search-backdrop" data-backdrop="search"><section class="search-modal w-search-modal" role="dialog" aria-modal="true" aria-labelledby="w-search-title"><header class="w-search-heading"><div><h2 id="w-search-title">搜索工作空间</h2><p>${h(D.state.workspace?.name || '当前空间')} · 本地优先</p></div><button class="icon-btn" data-action="close-search" aria-label="关闭搜索">${D.icon('close', 19)}</button></header><form class="w-search-input-row" data-form="w-search-query">${D.icon('search', 21)}<label class="sr-only" for="w-global-search-input">搜索名称、编号或摘要</label><input id="w-global-search-input" name="query" value="${h(current.query)}" placeholder="搜索 Case、项目、任务、战略、目标或知识…" autocomplete="off">${current.query ? `<button class="icon-btn" type="button" data-action="w-search-clear" aria-label="清空搜索">${D.icon('close', 15)}</button>` : '<kbd>⌘ / Ctrl K</kbd>'}</form><div class="w-search-options"><div class="w-search-scope" role="group" aria-label="搜索位置">${[['local', '当前空间本地', 'folder'], ['all', '本地 + 云发布', 'globe'], ['cloud', '云端已发布', 'cloud']].map(([value, label, icon]) => `<button class="${current.scope === value ? 'active' : ''}" data-action="w-search-scope" data-value="${value}" aria-pressed="${current.scope === value}">${D.icon(icon, 14)}${label}</button>`).join('')}</div><div class="w-search-checks"><label><input type="checkbox" data-w-search-option="includeBody" ${current.includeBody ? 'checked' : ''}>包括正文</label><label><input type="checkbox" data-w-search-option="includeHistory" ${current.includeHistory ? 'checked' : ''}>包括历史版本</label></div></div><div class="w-search-types" role="group" aria-label="对象类型">${types.map(([type, label]) => `<button class="${current.type === type ? 'active' : ''}" data-action="w-search-type" data-value="${type}" aria-pressed="${current.type === type}">${label}<span>${counts[type]}</span></button>`).join('')}</div>${offline && current.scope !== 'local' ? `<div class="w-search-scope-note is-offline">${D.icon('cloud', 15)}<span>${cloudBlocked ? '当前离线，云端检索不可用。可切换到当前空间本地继续搜索。' : '当前离线，本次只检索本地内容；没有查询云端发布范围。'}</span>${cloudBlocked ? '<button data-action="w-search-scope" data-value="local">搜索本地</button>' : ''}</div>` : `<div class="w-search-scope-note">${D.icon(current.scope === 'local' ? 'folder' : 'shield', 14)}<span>${current.scope === 'local' ? '名称、编号和摘要为默认范围；正文与历史版本按需开启。' : '云端范围仅含已生效的知识发布快照（模拟），不包含云端业务库；同一资产合并显示。'}</span></div>`}<div class="w-search-scroll"><div class="w-search-results-heading"><span role="status" aria-live="polite">${cloudBlocked ? '云端范围不可用' : `${results.length} 个对象 · ${countVersions} 个匹配版本`}</span><span>相关度排序 · 本地优先</span></div><div class="w-search-results" role="list" aria-label="搜索结果">${shown.map(record => resultMarkup(record, current.query)).join('') || `<div class="w-search-empty">${D.icon(cloudBlocked ? 'cloud' : 'search', 29)}<h3>${cloudBlocked ? '离线时无法检索云端' : current.query ? '没有找到匹配内容' : '此范围暂无可读内容'}</h3><p>${cloudBlocked ? '既有云端发布不会因为本地离线而自动撤回。' : current.type !== 'all' ? '可以切换对象类型，或按需包括正文和历史版本。' : '试试名称、编号或摘要；历史正文缺失时不会采用新版替代。'}</p>${!cloudBlocked && current.type !== 'all' ? '<button class="btn btn-secondary btn-small" data-action="w-search-type" data-value="all">查看全部类型</button>' : ''}</div>`}</div>${results.length > shown.length ? `<div class="w-search-more"><button class="btn btn-secondary" data-action="w-search-more">显示更多结果 <span>${shown.length} / ${results.length}</span>${D.icon('down', 14)}</button></div>` : ''}</div><footer class="w-search-footer"><span>仅检索当前空间的正式记录与可读发布快照</span><span><kbd>Tab</kbd> 选择 <kbd>Esc</kbd> 关闭</span></footer></section></div>`;
  };
  function focusInput(selection) {
    requestAnimationFrame(() => { const input = document.getElementById('w-global-search-input'); if (input) { input.focus(); if (selection) input.setSelectionRange(selection[0], selection[1]); } });
  }
  function redrawInput(value, selection) { const current = state(); current.query = value; current.limit = PAGE_SIZE; D.render(); focusInput(selection); }
  function focusControl(action, value) {
    requestAnimationFrame(() => [...document.querySelectorAll('[data-action]')].find(element => element.dataset.action === action && (value === undefined || element.dataset.value === value))?.focus({ preventScroll: true }));
  }
  function exactDetail(record, variant) {
    if(record.type==='goal')return D.gOpenExact(record.id,variant.version);
    const version = variant.version ? `<span class="badge badge-purple">${h(variant.label)}</span>` : '';
    const scope = variant.source === 'cloud' ? '云端已发布快照 · 模拟读取' : variant.history ? '本地历史版本 · 只读' : '本地当前版本 · 只读';
    const body = `<div class="w-search-document-heading"><span class="eyebrow">${h(typeLabel(record.type))} · ${h(record.code)}</span><h2>${h(variant.title || record.title)}</h2><div class="row gap">${version}<span class="small muted">${scope}</span></div></div>${variant.currentName ? '<div class="callout callout-amber">按对象当前名称定位。此历史记录未保存当时的名称；正文只展示该准确版本已有内容。</div>' : ''}${variant.sourceName ? `<p class="small muted w-search-source">来源：${h(variant.sourceName)}</p>` : ''}${variant.audience ? `<p class="small muted">发布范围：${h(variant.audience)}${variant.audienceNote ? ' · ' + h(variant.audienceNote) : ''}（演示标签）</p>` : ''}${variant.readable ? `<div class="w-search-document">${h(variant.body || '此记录暂无正文。').replace(/\n/g, '<br>')}</div>` : '<div class="empty-state">此准确版本的正文尚未载入或已经不可读；不会用当前版本替代。</div>'}<p class="form-hint">查看不会修改对象、升级引用、发布知识或改变任务状态。</p>`;
    D.showDetail(variant.source === 'cloud' ? '云端知识 · 准确版本' : '搜索定位 · 准确版本', body);
  }
  function openResult(element) {
    const records = D.searchResults({ query: '', type: element.dataset.type || 'all', scope: 'all', includeHistory: true, includeBody: true });
    const record = records.find(item => item.key === element.dataset.key), variant = record?.variants.find(item => item.key === element.dataset.variant);
    D.ui.search = false;
    if (!record || !variant) { D.showDetail('搜索结果已不可读', '<div class="empty-state">对象、准确版本或发布资格已变化。原搜索结果不会被替换成其他版本，请重新搜索。</div>'); return; }
    const view = record.type === 'strategy' ? { managementTab: 'strategy' } : record.type === 'goal' ? { managementTab: 'goals' } : record.type === 'task' ? { taskTab: variant.kind === 'delivery' ? 'deliveries' : 'brief' } : record.type === 'knowledge' ? { knowledgeFilter: 'all', assetQuery: '' } : {};
    const detail = !['case', 'project'].includes(record.type);
    D.go(record.route, { view, after: detail ? () => exactDetail(record, variant) : undefined });
  }
  D.installSearchActions = function () {
    D.actions['open-search'] = () => {
      D.ensureGlobalState?.(); state(); const active = document.activeElement;
      returnFocus = active?.id ? { id: active.id } : active?.dataset?.action ? { action: active.dataset.action, label: active.getAttribute('aria-label') } : null;
      D.ui.search = true; D.ui.modal = null; D.ui.detail = null; D.ui.sidebar = false; D.render(); focusInput();
    };
    D.actions['close-search'] = () => {
      D.ui.search = false; D.render();
      requestAnimationFrame(() => {
        let target = returnFocus?.id ? document.getElementById(returnFocus.id) : null;
        if (!target && returnFocus?.action) target = [...document.querySelectorAll('[data-action]')].find(element => element.dataset.action === returnFocus.action && (!returnFocus.label || element.getAttribute('aria-label') === returnFocus.label));
        (target || document.querySelector('.global-search') || document.getElementById('main-content'))?.focus(); returnFocus = null;
      });
    };
    D.actions['w-search-type'] = el => { state().type = el.dataset.value; state().limit = PAGE_SIZE; D.render(); focusControl('w-search-type', el.dataset.value); };
    D.actions['w-search-scope'] = el => { state().scope = el.dataset.value; state().limit = PAGE_SIZE; D.render(); focusControl('w-search-scope', el.dataset.value); };
    D.actions['w-search-more'] = () => { const previous = state().limit; state().limit += PAGE_SIZE; D.render(); requestAnimationFrame(() => { const results = document.querySelectorAll('.w-search-result-main'); (results[previous] || document.querySelector('[data-action="w-search-more"]'))?.focus(); }); };
    D.actions['w-search-clear'] = () => redrawInput('');
    D.actions['w-search-open'] = openResult;
    D.forms['w-search-query'] = form => redrawInput(text(form.get('query')));
  };
  D.installSearchActions();
  document.addEventListener('input', event => {
    if (event.target.id !== 'w-global-search-input' || !D.ui.search || event.isComposing) return;
    if (event.target.value !== state().query) redrawInput(event.target.value, [event.target.selectionStart, event.target.selectionEnd]);
  });
  document.addEventListener('compositionend', event => {
    if (event.target.id === 'w-global-search-input' && D.ui.search) redrawInput(event.target.value, [event.target.selectionStart, event.target.selectionEnd]);
  });
  document.addEventListener('change', event => {
    const option = event.target.dataset.wSearchOption;
    if (!D.ui.search || !['includeBody', 'includeHistory'].includes(option)) return;
    state()[option] = event.target.checked; state().limit = PAGE_SIZE; D.render(); requestAnimationFrame(() => document.querySelector(`[data-w-search-option="${option}"]`)?.focus({ preventScroll: true }));
  });
})(window.Demo);
