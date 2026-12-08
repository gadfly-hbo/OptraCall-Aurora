(function (CT) {
  'use strict';
  const { D, h, button, field, hidden } = CT;
  const readable = row => !!row && D.inHomeWorkspace(row) && !row.readDenied && !row.accessDenied && !row.permissionDenied && !row.blocked && row.readable !== false && !row.readError && !row.readFailed;
  const text = (value, fallback = '未提供') => value !== null && value !== undefined && String(value).trim() ? String(value) : fallback;
  const person = value => text(typeof value === 'object' ? value?.name || value?.label : value, '待指定');
  const tag = label => `<span class="gsa-state-pill">${h(label)}</span>`;
  const para = value => h(value).replace(/\n/g, '<br>');
  const localTime = value => value ? text(D.tTime ? D.tTime(value) : value) : '未知';
  const action = (label, name, id, extra = '', style = 'secondary') => `<button type="button" class="btn btn-${style} btn-small" data-action="${name}" data-id="${h(id)}" ${extra}>${h(label)}</button>`;
  const allGoals = () => Array.isArray(D.state.goals) ? D.state.goals.filter(readable) : [];
  const goalVersions = g => Array.isArray(g?.definitions) ? [...new Set(g.definitions.map(row => Number(row?.version)).filter(v => Number.isSafeInteger(v) && v > 0))].sort((a, b) => b - a) : [];
  const availableCase = c => readable(c) && CT.activeCase(c) && !['ended', 'terminated'].includes(c.status);

  // The Goal object's definitions and observations are the only active prototype authority.
  // Existing g/legacy projection fields stay as historical source data, never as another Goal list.
  CT.goalDef = (g, version = g?.version) => {
    if (!readable(g) || !readable(g.definitions) || !Array.isArray(g.definitions) || !Number.isSafeInteger(Number(version)) || Number(version) <= 0) return null;
    const rows = g.definitions.filter(row => Number(row?.version) === Number(version));
    return rows.length === 1 && readable(rows[0]) && !['draft', 'candidate', 'unconfirmed'].includes(rows[0].status) ? rows[0] : null;
  };
  CT.goalTitle = g => readable(g) ? text(CT.goalDef(g)?.title || g.title, '目标准确名称未记录') : '目标暂不可读';
  const criterion = def => {
    if (!def) return '原准确标准暂不可读';
    if (def.criteria) return String(def.criteria);
    if (def.target !== null && def.target !== undefined) return `${def.direction === 'gte' ? '至少达到' : def.direction === 'lte' ? '不超过' : '原衡量方向未记录'} ${def.target}${def.unit ? ' ' + def.unit : '（单位未记录）'}`;
    return '本准确版判断标准未记录';
  };
  CT.goalOptions = selected => '<option value="">稍后补充</option>' + allGoals().map(g => `<option value="${h(g.id)}" ${String(selected || '') === String(g.id) ? 'selected' : ''}>${h(CT.goalTitle(g))} · v${h(g.version ?? '未知')}${CT.goalDef(g) ? '' : '（原准确版待核对）'}</option>`).join('');
  CT.goalCard = c => {
    const g = c?.goalId ? CT.goal(c.goalId) : null, def = CT.goalDef(g, c?.goalVersion);
    if (!c?.goalId) return `<section class="card"><div class="gsa-goal-head"><span class="gsa-label">G · CASE 主目标</span><h2 class="gsa-goal-title">目标可以稍后补充</h2><p class="gsa-subtle">Case 与行动可以直接推进。需要时关联同一份目标和准确版本。</p><div class="row" style="margin-top:14px">${button('关联目标', 'ct-link-goal', c.id)}</div></div></section>`;
    return `<section class="card"><div class="gsa-goal-head"><div class="row">${tag('G · 主目标')}${tag('准确 v' + text(c.goalVersion, '未知'))}</div><h2 class="gsa-goal-title">${h(def ? text(def.title, '本准确版名称未记录') : '原目标准确版暂不可读')}</h2><p class="gsa-subtle">${h(c.goalId)} · ${def ? para(text(def.definition, '本准确版定义未记录，未借最新定义补齐。')) : '原身份保留，未改用最新定义。'}</p><div class="callout" style="margin-top:14px;overflow-wrap:anywhere"><span class="gsa-label">判断标准</span><p>${para(criterion(def))}</p></div>${g && Number(g.version) > Number(c.goalVersion) ? `<p class="gsa-subtle" style="margin-top:12px">目标已有 v${h(g.version)}。本 Case 仍引用原准确版，更新需显式选择；旧实绩不套入新版。</p>` : ''}<div class="row" style="margin-top:14px;flex-wrap:wrap">${action('到目标管理阅读', 'ct-goal-select', c.goalId, `data-version="${h(c.goalVersion ?? '')}"`)}${button('选择／更新目标引用', 'ct-link-goal', c.id)}</div></div></section>`;
  };

  const observations = (g, version) => readable(g?.observations) && Array.isArray(g.observations) ? g.observations.filter(row => readable(row) && Number(row.goalVersion) === Number(version) && row.action !== 'withdraw' && !g.observations.some(next => readable(next) && next.supersedesId === row.id)) : [];
  const observationValue = row => row?.kind === 'quantitative' && row.value !== null && row.value !== undefined ? `${row.value}${row.unit ? ' ' + row.unit : ''}` : text(row?.text, '事实正文未记录');
  const relatedCases = id => (D.state.cases || []).filter(c => readable(c) && c.goalId === id);
  const referenceIds = c => Array.isArray(c.ctTaskRefs) ? c.ctTaskRefs.map(ref => typeof ref === 'string' ? ref : ref?.taskId || ref?.id).filter(Boolean) : [];

  function observationRows(g, version) {
    const rows = observations(g, version);
    if (!rows.length) return '<div class="gsa-empty">尚无此准确版的匹配实绩。未知保持未知，Task 全部完成也不替代目标事实。</div>';
    return rows.slice().reverse().map(row => `<article class="gsa-action" style="grid-template-columns:minmax(0,1fr)"><div><div class="row" style="flex-wrap:wrap">${tag('实绩 · 目标 v' + version)}<span class="gsa-subtle">${h(row.id)}</span></div><p class="gsa-action-title" style="margin-top:8px;overflow-wrap:anywhere">${para(observationValue(row))}</p>${row.kind === 'quantitative' && row.text ? `<p class="gsa-action-detail">${para(row.text)}</p>` : ''}<p class="gsa-action-detail">事实时间：${h(row.observedAt || '未知')} · 来源：${h(text(row.source, '未知'))}</p><p class="gsa-action-detail">口径：${h(text(row.caliber, '未知'))} · 期间：${h(text(row.period, '未知'))} · 范围：${h(text(row.scope, '未知'))}</p><p class="gsa-subtle">本地登记：${h(person(row.recordedBy))} · ${h(row.recordedAt ? localTime(row.recordedAt) : '原本地记录时间未记载')}</p></div></article>`).join('');
  }
  function caseMarkup(c, goalVersion) {
    const tasks = CT.ownedTasks(c.id), ids = new Set(tasks.map(t => t.id)), refs = [...new Set(referenceIds(c))].filter(id => !ids.has(id));
    const linked = CT.goalDef(CT.goal(c.goalId), c.goalVersion);
    return `<section class="card" style="margin-bottom:18px" data-ct-goal-case="${h(c.id)}"><div class="gsa-strategy-head"><div class="gsa-strategy-mark">C</div><div style="min-width:0;flex:1"><div class="row" style="flex-wrap:wrap">${tag('主关联 · 目标 v' + text(c.goalVersion, '未知'))}${Number(c.goalVersion) !== Number(goalVersion) ? tag('引用其他准确版') : ''}${c.status === 'closed' ? tag('Case 已结束') : ''}</div><h3 style="margin-top:8px;overflow-wrap:anywhere"><button type="button" class="gsa-task-name" data-go="case/${h(c.id)}">${h(c.title)}</button></h3><p>${h(c.code || c.id)} · ${h(text(linked?.title, '原目标准确版暂不可读'))}</p><p>${ids.size} 个直属 Task · ${refs.length} 个额外引用${refs.length ? '（不计直属进度）' : ''}</p></div><div class="row" style="flex-wrap:wrap">${availableCase(c) ? button('添加本 Case 策略', 'ct-add-strategy', c.id) : ''}<button type="button" class="btn btn-secondary btn-small" data-go="case/${h(c.id)}">进入 Case</button></div></div>${CT.strategies(c.id).map(s => CT.strategySection(c, s)).join('')}${CT.strategySection(c, null)}${typeof CT.referenceSection === 'function' ? CT.referenceSection(c) : refs.length ? `<div class="gsa-action-add"><p class="gsa-subtle">引用保留原 Task 身份、主 Case 与只读权限。到 Case 阅读准确引用。</p><button type="button" class="btn btn-secondary btn-small" data-go="case/${h(c.id)}">查看引用任务</button></div>` : ''}</section>`;
  }
  function goalReader(g, version) {
    const def = CT.goalDef(g, version), facts = observations(g, version), last = facts.at(-1), cases = relatedCases(g.id);
    const uniqueTasks = new Set(cases.flatMap(c => CT.ownedTasks(c.id)).map(t => t.id));
    const oldFactCount = Array.isArray(g.observations) ? g.observations.filter(row => readable(row) && Number(row.goalVersion) !== Number(version)).length : 0;
    return `<div><section class="card"><div class="gsa-goal-head"><div class="row" style="flex-wrap:wrap">${tag('G · 准确定义 v' + text(version, '未知'))}${tag(Number(version) === Number(g.version) ? '当前定义' : '历史准确版')}<span class="gsa-subtle">${h(g.id)}</span></div><h2 class="gsa-goal-title" style="overflow-wrap:anywhere">${h(def ? text(def.title, '本准确版名称未记录') : '原目标准确版暂不可读')}</h2><p class="gsa-subtle" style="overflow-wrap:anywhere">${def ? para(text(def.definition, '本准确版完整定义未记录，未借新版补齐。')) : '缺版、不可读或冲突时保留原身份，不跳到最新定义。'}</p><div class="gsa-meta"><span>期间 ${h(text(def?.period, '未指定'))}</span><span>负责人 ${h(person(def?.owner))}</span><span>${cases.length} 个 Case · ${uniqueTasks.size} 个直属 Task</span></div><div class="gsa-measure"><div><span class="gsa-label">判断标准</span><strong style="font-size:16px;overflow-wrap:anywhere">${h(criterion(def).length > 24 ? '见下方准确定义' : criterion(def))}</strong><p>任务完成不推导目标达成</p></div><div><span class="gsa-label">本版实绩</span><strong style="font-size:16px;overflow-wrap:anywhere">${h(last ? '已记录 ' + facts.length + ' 份事实' : '尚无匹配实绩')}</strong><p>达成判断另行留据</p></div></div></div><div class="gsa-tracking" style="flex-wrap:wrap"><i></i>定义、事实与行动分别记录${def ? action('修订为新版本', 'ct-goal-edit', g.id) : ''}${def ? action('记录本版实绩', 'ct-goal-observe', g.id, `data-version="${h(version)}"`) : ''}</div></section><section class="card" style="margin-top:18px"><div class="gsa-goal-head"><h3 class="gsa-action-title">准确判断标准与口径</h3><p class="gsa-task-body" style="padding:12px 0 0">${para(criterion(def))}</p><p class="gsa-subtle" style="margin-top:12px">口径：${h(text(def?.caliber, '未知'))} · 范围：${h(text(def?.scope, '未知'))}<br>定义来源：${h(text(def?.source, '未知'))}</p>${Number(version) !== Number(g.version) ? `<p class="gsa-subtle" style="margin-top:10px">当前保存版为 v${h(g.version)}；这里仍阅读原准确版，Case 引用不会随版本切换。</p>` : ''}<div class="row" style="margin-top:16px;flex-wrap:wrap" aria-label="目标准确版本">${goalVersions(g).map(v => action('阅读 v' + v, 'ct-goal-select', g.id, `data-version="${v}" aria-pressed="${v === Number(version)}"`, v === Number(version) ? 'primary' : 'secondary')).join('')}</div></div></section><div class="gsa-section-title"><div><h2>实绩事实</h2><p>只对照目标 v${h(text(version, '未知'))}；事实时间与本地登记时间分别记录。</p></div></div><section class="card">${observationRows(g, version)}${oldFactCount ? `<div class="gsa-action-add"><p class="gsa-subtle">另有 ${oldFactCount} 条其他定义版记录，仍归原版。切换准确定义版阅读，不套用到本版。</p></div>` : ''}</section><div class="gsa-section-title"><div><h2>相关 Case · 同一份策略与行动</h2><p>直属行动按 Task ID 去重；额外引用单列，不计直属进度。Case 关联版与当前阅读版分别标明。</p></div></div><div class="row" style="margin-bottom:16px;flex-wrap:wrap">${action('关联已有 Case', 'ct-goal-link-case', g.id, `data-version="${h(version)}"`)}${action('新建关联 Case', 'ct-new-case', '', `data-goal="${h(g.id)}" data-version="${h(version)}"`)}</div>${cases.length ? cases.map(c => caseMarkup(c, version)).join('') : '<section class="card gsa-empty">此目标还没有关联 Case。目标可以先存在；需要组织行动时显式关联或创建 Case。</section>'}<p class="gsa-subtle">本候选展示定义版本、实绩与 Case 同源汇总。原 G48 的比较、纠错、历史、结束与恢复等合同保留，未全量重画。合成资料保存于本浏览器；未连接真实模型、SDK 或云。</p></div>`;
  }
  D.views.management = () => {
    const goals = allGoals();
    let selected = CT.goal(D.ui.ctGoalId);
    if (!selected || !goals.includes(selected)) { selected = goals[0]; D.ui.ctGoalId = selected?.id || null; D.ui.ctGoalVersion = selected?.version; }
    const version = D.ui.ctGoalVersion === undefined ? selected?.version : D.ui.ctGoalVersion;
    return `<div class="gsa-page"><header class="page-heading"><div><div class="gsa-kicker"><b>GOALS</b><span>持续做出更好的决策</span></div><h1 class="page-title">目标管理</h1><p class="page-description">管理同一份目标，沿 Case 查看策略与行动。目标实绩与 Task 完成分别留据。</p></div><div class="page-actions">${button('新建目标', 'ct-goal-new', '', 'primary')}</div></header><div class="gsa-subhead"><span class="gsa-candidate-strip">Case GSA · UI 候选</span><span>合成资料 · 仅本浏览器演示存储</span></div><div class="gsa-layout"><aside class="gsa-goals" aria-label="目标目录">${goals.map(g => `<button type="button" class="gsa-goal-choice${selected?.id === g.id ? ' active' : ''}" data-action="ct-goal-select" data-id="${h(g.id)}" data-version="${h(g.version)}" aria-pressed="${selected?.id === g.id}"><span class="gsa-label">G · 当前 v${h(g.version ?? '未知')}</span><strong style="overflow-wrap:anywhere">${h(CT.goalTitle(g))}</strong><small>${relatedCases(g.id).length} 个关联 Case · ${h(text(CT.goalDef(g)?.period, '期间可后补'))}</small></button>`).join('') || '<section class="card gsa-empty">尚无目标。可以先建立目标，也可以先推进 Case 与 Task。</section>'}</aside>${selected ? goalReader(selected, version) : `<section class="card gsa-empty"><h2>记录一份清晰的期望</h2><p>只需名称、定义和判断标准，不要求先创建 Case。</p><div style="margin-top:16px">${button('新建目标', 'ct-goal-new', '', 'primary')}</div></section>`}</div></div>`;
  };

  D.actions['ct-goal-select'] = element => {
    const g = CT.goal(element.dataset.id);
    if (!readable(g)) return D.toast('原目标暂不可读，未打开其他目标替代。');
    D.ui.ctGoalId = g.id;
    D.ui.ctGoalVersion = Object.prototype.hasOwnProperty.call(element.dataset, 'version') ? element.dataset.version || null : g.version;
    if (D.ui.route !== 'management') D.go('management'); else D.render();
  };
  function goalEditor(g) {
    const def = g ? CT.goalDef(g) : null;
    if (g && !def) return D.toast('原当前准确定义暂不可读，未用投影字段补写新版本。');
    D.openModal({ title: g ? '修订目标定义' : '新建目标', description: g ? `以当前 v${g.version} 为基准追加新版本。已有 Case 引用与旧实绩保留原版。` : '目标可以独立存在，Case、期间和负责人都可以后补。', form: 'ct-goal-save', wide: true, submitLabel: g ? '保存新版本' : '保存目标', body: hidden('id', g?.id || '') + hidden('baseVersion', g?.version || '') + field('title', '目标名称', def?.title || '', false, true) + field('definition', '清晰定义', def?.definition || '', true, true) + field('criteria', '可判断的标准', def ? criterion(def) : '', true, true) + `<details style="margin:16px 0"><summary>期间、负责人、口径与来源（可后补）</summary><div style="margin-top:16px">${field('period', '适用期间', def?.period || '')}${field('owner', '负责人', typeof def?.owner === 'string' ? def.owner : def?.owner?.name || '')}${field('scope', '适用范围', def?.scope || '')}${field('caliber', '定义口径', def?.caliber || '', true)}${field('source', '定义来源', def?.source || '')}</div></details>${g ? field('reason', '本次修订说明', '', true, true) : ''}<p class="gsa-subtle">这里按文字保存准确定义与判断标准；本候选不连接模型作专业测算。${g ? '旧版原件及准确来源保留原版，新版只接收本表明确填写的内容。' : '保存不会创建 Case、策略或行动。'}</p>` });
  }
  D.actions['ct-goal-new'] = () => goalEditor(null);
  D.actions['ct-goal-edit'] = element => goalEditor(CT.goal(element.dataset.id));
  D.forms['ct-goal-save'] = fd => {
    const id = String(fd.get('id') || ''), existing = id ? CT.goal(id) : null;
    if (id && (!readable(existing) || Number(existing.version) !== Number(fd.get('baseVersion')))) return D.error('原目标版本已变化或暂不可读，请保留输入并重新核对基准。');
    const title = String(fd.get('title') || '').trim(), definition = String(fd.get('definition') || '').trim(), criteria = String(fd.get('criteria') || '').trim(), reason = String(fd.get('reason') || '').trim();
    if (!title || !definition || !criteria || existing && !reason) return D.error('请填写目标名称、清晰定义、判断标准及适用的修订说明。');
    if (existing && !CT.goalDef(existing)) return D.error('当前准确定义暂不可读，未新增替代版本。');
    const values = { title, definition, criteria, kind: 'qualitative', period: String(fd.get('period') || '').trim(), owner: String(fd.get('owner') || '').trim(), scope: String(fd.get('scope') || '').trim(), caliber: String(fd.get('caliber') || '').trim(), source: String(fd.get('source') || '').trim() };
    const previous = existing && CT.goalDef(existing);
    if (previous && Object.keys(values).every(key => String(previous[key] || '') === String(values[key] || ''))) return D.error('定义没有变化；如需记录新事实，请使用“记录本版实绩”。');
    const g = existing || { id: CT.uid('goal'), version: 0, definitions: [], observations: [] };
    const version = Number(g.version) + 1;
    g.definitions.push({ ...values, version, status: 'confirmed', reason: reason || null, receivedAt: CT.now(), receivedBy: D.state.profile?.name || '本地演示用户', prototype: true });
    // These fields are a derived display projection for inherited read-only surfaces.
    Object.assign(g, { version, title, definition, criteria, period: values.period, owner: values.owner, ctAuthority: 'definitions', ctUpdatedAt: CT.now() });
    if (!existing) D.state.goals.push(g);
    D.ui.ctGoalId = g.id; D.ui.ctGoalVersion = version;
    if (CT.save(existing ? '目标准确定义新版本已保存，原 Case 引用保持原版' : '目标已保存')) D.closeModal();
  };
  D.actions['ct-goal-observe'] = element => {
    const g = CT.goal(element.dataset.id), version = Number(element.dataset.version || g?.version), def = CT.goalDef(g, version);
    if (!def) return D.toast('原目标准确版暂不可读，未记录替代实绩。');
    D.openModal({ title: '记录实绩事实', description: `${text(def.title, '目标准确版')} · 准确 v${version}。实绩不自动形成达成结论。`, form: 'ct-goal-observe-save', wide: true, submitLabel: '保存实绩事实', body: hidden('goalId', g.id) + hidden('goalVersion', version) + field('text', '观察到的事实', '', true, true) + field('observedAt', '事实时间（未知可留空）') + field('source', '事实来源（未知可留空）') + field('caliber', '观察口径（未知可留空）', def.caliber || '', true) + field('period', '事实适用期间（未知可留空）') + field('scope', '事实适用范围（未知可留空）') + '<p class="gsa-subtle">来源、事实时间或口径未知将显示为“未知”。本地登记时间另存，不代填为事实时间；Task 完成记录不会作为目标实绩自动带入。</p>' });
  };
  D.forms['ct-goal-observe-save'] = fd => {
    const g = CT.goal(String(fd.get('goalId') || '')), version = Number(fd.get('goalVersion')), body = String(fd.get('text') || '').trim();
    if (!CT.goalDef(g, version)) return D.error('原目标准确版暂不可读，请保留输入并核对。');
    if (!body) return D.error('请填写实际观察到的事实。');
    if (!Array.isArray(g.observations)) return D.error('原观察记录集合暂不可读，未覆盖历史。');
    g.observations.push({ id: CT.uid('observation'), goalVersion: version, action: 'record', kind: 'qualitative', text: body, observedAt: String(fd.get('observedAt') || '').trim() || null, source: String(fd.get('source') || '').trim() || null, caliber: String(fd.get('caliber') || '').trim() || null, period: String(fd.get('period') || '').trim() || null, scope: String(fd.get('scope') || '').trim() || null, recordedAt: CT.now(), recordedBy: D.state.profile?.name || '本地演示用户', prototype: true });
    D.ui.ctGoalId = g.id; D.ui.ctGoalVersion = version;
    if (CT.save('实绩事实已保存，目标达成另行判断')) D.closeModal();
  };
  D.actions['ct-goal-link-case'] = element => {
    const g = CT.goal(element.dataset.id), version = Number(element.dataset.version || g?.version);
    if (!CT.goalDef(g, version)) return D.toast('原目标准确版暂不可读，未建立替代关联。');
    const choices = (D.state.cases || []).filter(availableCase);
    D.openModal({ title: '关联已有 Case', description: `显式将一个 Case 的主目标设为 ${CT.goalTitle(g)} · 准确 v${version}。`, form: 'ct-goal-link-case-save', submitLabel: '保存主目标关联', body: hidden('goalId', g.id) + hidden('goalVersion', version) + `<div class="field"><label for="ct-goal-case">选择 Case</label><select id="ct-goal-case" name="caseId" required><option value="">请选择 Case</option>${choices.map(c => `<option value="${h(c.id)}">${h(c.title)}${c.goalId ? '（已有主目标，提交后替换引用）' : '（尚无主目标）'}</option>`).join('')}</select></div><p class="gsa-subtle">提交只调整明确选定 Case 的主目标与准确版，原关联留历史；不创建 Case，不改 Task 说明书、交接或其他准确要求。${choices.length ? '' : '当前没有可关联的未结束 Case，请返回后显式新建。'}</p>` });
  };
  D.forms['ct-goal-link-case-save'] = fd => {
    const g = CT.goal(String(fd.get('goalId') || '')), version = Number(fd.get('goalVersion')), c = CT.case(String(fd.get('caseId') || ''));
    if (!CT.goalDef(g, version) || !availableCase(c)) return D.error('请选择一个可读、未结束的 Case，并核对目标准确版。');
    if (c.goalId === g.id && Number(c.goalVersion) === version) return D.error('这个 Case 已引用同一目标准确版，无需重复保存。');
    c.ctGoalHistory ||= [];
    c.ctGoalHistory.push({ at: CT.now(), actor: D.state.profile?.name || '本地演示用户', previous: c.goalId ? { id: c.goalId, version: c.goalVersion ?? null } : null, next: { id: g.id, version } });
    c.goalId = g.id; c.goalVersion = version;
    D.ui.ctGoalId = g.id; D.ui.ctGoalVersion = version;
    if (CT.save('Case 主目标准确关联已保存')) D.closeModal();
  };
})(window.CT);
