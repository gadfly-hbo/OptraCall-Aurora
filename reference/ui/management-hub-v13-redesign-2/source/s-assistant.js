(function (D) {
  'use strict';
  const clone = value => value == null ? value : structuredClone(value);
  const same = (left, right) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  const own = value => value?.kind === 'asset' && value.purpose === 'strategy-management';
  const kinds = new Set(['s-revision', 's-task-draft', 's-case-draft']);
  const workspace = () => D.state.workspace.id;
  const safe = value => D.aSafeTree(value);
  const key = ref => D.aSourceKey(ref);
  const fail = (message, status = 'failed', extra = {}) => ({ ok: false, status, message, ...extra });
  const refFor = (owner, version = owner.strategyVersion) => ({ kind: 'asset', id: owner.id, version, workspaceId: workspace() });
  const scope = owner => own(owner) ? { kind: owner.kind, id: owner.id, purpose: owner.purpose, strategyId: owner.strategyId, strategyVersion: owner.strategyVersion, basis: clone(owner.basis) } : null;
  const missing = value => value == null || value === '' ? '未记录' : String(value);
  function ownerProblem(owner) {
    if (!own(owner) || !safe(owner) || !owner.strategyId || !Number.isInteger(Number(owner.strategyVersion)) || Number(owner.strategyVersion) <= 0 || owner.basis?.kind !== 'saved' || Number(owner.basis.version) !== Number(owner.strategyVersion)) return '原战略准确版本尚未明确，没有改用当前采用版或最新确认版。';
    const state = D.sReadState(owner.strategyId);
    if (state.status !== 'ready') return state.reason || '原战略或绑定内容当前不可读，未使用其他方案代替。';
    if (state.asset?.id !== owner.id) return '战略与原绑定内容身份不一致，原讨论保留，没有重新绑定。';
    return '';
  }
  function stored(session, candidate) {
    const live = D.aSession(session?.id);
    if (!live || !safe(live) || !candidate?.id) return null;
    for (const message of live.messages || []) {
      const current = (message.candidates || []).find(row => row.id === candidate.id);
      if (current && safe(current)) return { session: live, candidate: current };
    }
    return null;
  }
  const editRows = candidate => {
    const map = candidate.kind === 's-revision'
      ? [['reason', '接收或修订说明候选', 'textarea'], ...(Object.hasOwn(candidate.fields || {}, 'content') ? [['content', '用户提供的方案正文候选', 'textarea']] : [])]
      : candidate.kind === 's-task-draft'
        ? [['title', '外部任务名称', 'text'], ['content', '外部任务说明书候选', 'textarea'], ['summary', '任务摘要候选', 'textarea']]
        : [['title', 'Case名称', 'text'], ['description', '事项背景候选', 'textarea'], ['expected', '预期结果候选', 'textarea']];
    return map.map(([name, label, type]) => ({ key: name, label, type, value: String(candidate.fields?.[name] ?? '') }));
  };

  D.sInstallAssistant = () => {
    if (D.sAssistantInstalled) return; D.sAssistantInstalled = true;
    const original = Object.fromEntries(['aResolveSource', 'aContextSnapshot', 'aSuggestions', 'aBuildReply', 'aCandidateState', 'aPrepareProposal', 'aCandidateEditFields', 'aUpdateCandidate', 'aOpenBusinessAction', 'aOpenSource', 'aViewModel', 'aChooseSession'].map(name => [name, D[name]]));
    D.aChooseSession = (owner, options = {}) => {
      if (!own(owner)) return original.aChooseSession(owner, options);
      const problem = ownerProblem(owner);
      if (problem) { D.error(problem); return null; }
      const session = original.aChooseSession(owner, options);
      if (session && !same(scope(session.owner), scope(owner))) {
        session.owner = clone(owner); D.aSave();
      }
      return session;
    };

    D.aResolveSource = (ref, session) => {
      if (!own(session?.owner) || ref?.kind !== 'asset' || (ref.id || ref.assetId) !== session.owner.id) return original.aResolveSource(ref, session);
      const problem = ownerProblem(session.owner), exact = !problem && D.sVersion(session.owner.strategyId, ref.version);
      if (problem || exact.status !== 'ready') {
        const status = problem ? D.sReadState(session.owner.strategyId).status : exact.status;
        return { ref: clone(ref), label: '战略准确版 v' + (ref.version ?? '未知') + (!problem && exact.record?.title ? ' · ' + exact.record.title : ''), state: status === 'foreign' ? 'foreign' : status === 'failed' ? 'unreadable' : 'missing', range: 'metadata', reason: problem || exact.reason || '原准确方案不可读，未改用其他版本。' };
      }
      const row = original.aResolveSource(ref, session);
      row.label = '战略方案 · ' + (exact.record?.title || '该版名称未记录') + ' · v' + ref.version;
      return row;
    };

    D.aContextSnapshot = session => {
      if (!own(session?.owner)) return original.aContextSnapshot(session);
      const owner = clone(session.owner), problem = ownerProblem(owner), readAt = D.aNow();
      const result = { ok: !problem && safe(session), owner, label: '战略方案 · 准确版本', basis: clone(owner.basis), basisLabel: '战略准确版 v' + (owner.strategyVersion ?? '未知'), asOf: readAt, remoteAt: null, sources: [], missing: [], facts: { kind: 'strategy', strategyId: owner.strategyId, strategyVersion: owner.strategyVersion, readAt } };
      if (!result.ok) { result.missing.push(problem || '当前会话不在可读空间。'); return result; }
      const exclusions = new Set(session.excludedSourceKeys || []), primary = refFor(owner);
      const refs = [primary, ...(session.materials || []).filter(safe).map(item => item.ref || item)].filter(ref => !exclusions.has(key(ref)));
      const seen = new Set();
      result.sources = refs.filter(ref => { const id = key(ref); if (seen.has(id)) return false; seen.add(id); return true; }).map(ref => D.aResolveSource(ref, session));
      result.sources.filter(row => !['ready', 'partial'].includes(row.state)).forEach(row => result.missing.push(row.label + '：' + (row.reason || '准确内容待核对')));
      const source = result.sources.find(row => key(row.ref) === key(primary));
      const detail = D.sDetail(owner.strategyId, owner.strategyVersion), baseline = D.sBaseline(owner.strategyId);
      result.facts.baseline = clone(baseline);
      result.facts.current = { observedAt: readAt, latestVersion: detail.latestVersion ?? baseline?.latestVersion ?? null, adoptedVersion: detail.adoptedVersion ?? null, archived: !!detail.archived, cloudVersion: detail.cloudVersion ?? null, cloudState: detail.cloudState || '未知' };
      result.facts.excludedSourceCount = exclusions.size;
      if (source) {
        const exact = D.sVersion(owner.strategyId, owner.strategyVersion), record = ['ready', 'body-missing'].includes(exact.status) ? exact.record : null;
        if (record) {
          result.label = '战略方案 · ' + (record.title || '该版名称未记录');
          result.body = source.state !== 'ready' || source.range === 'metadata' ? undefined : source.body;
          result.facts.metadataOnly = exact.status !== 'ready';
          result.facts.record = Object.fromEntries(['title', 'summary', 'scope', 'period', 'owner', 'source', 'externalConfirmedBy', 'externalConfirmedAt', 'confirmedAt', 'receivedBy', 'reason', 'basedOnVersion'].map(name => [name, record[name] ?? null]));
        }
      } else if (exclusions.has(key(primary))) result.missing.push('本次已排除所选战略正文与该版正式元数据；没有借当前字段补入。');
      return result;
    };

    D.aSuggestions = session => !own(session?.owner) ? original.aSuggestions(session) : [
      { label: '解释采用与接收', prompt: '请解释这份战略的接收、当前采用和云端提供有什么区别。' },
      { label: '整理准确来源', prompt: '请说明这次讨论使用了哪份准确方案、哪些资料，以及未知项。' },
      { label: '起草修订说明', prompt: '请基于当前准确方案准备修订说明草稿。' },
      { label: '准备外部任务', prompt: '请基于当前准确战略准备一项外部专业评估任务草稿。' }
    ];

    D.aBuildReply = (session, prompt, run = {}) => {
      if (!own(session?.owner)) return original.aBuildReply(session, prompt, run);
      const context = clone(run.context || D.aContextSnapshot(session)), question = String(prompt || '').trim(), owner = clone(context.owner || session.owner);
      const sources = context.sources || [], reply = { text: '', citations: sources.filter(row => ['ready', 'partial'].includes(row.state)).map(row => clone(row.ref)), candidates: [], intents: [], readLog: sources.map(row => ({ kind: 'read', label: row.label, state: row.state, range: row.range, sourceRef: clone(row.ref), at: run.at || D.aNow(), note: row.reason || '本轮获准的准确本地来源；有限演示读取。' })) };
      const finish = text => { reply.text = text + ((context.missing || []).length ? '\n\n**未知/缺失**\n' + context.missing.map(item => '- ' + item).join('\n') : '') + '\n\n以上基于本地示例和有限规则模拟，未调用真实Pi、模型或外部服务；专业战略制定与评估由外部完成，正式接收、采用和外发以原业务入口为准。'; return reply; };
      if (!context.ok || !own(owner)) return finish('原战略或准确版本当前不可读。问题仍保留，没有选择其他方案或采用版代答。');
      const record = context.facts?.record, current = context.facts?.current || {}, version = owner.strategyVersion, label = context.label || '原准确战略';
      const stateText = `本次依据：${label} · v${version}。\n\n另于本轮读取时核对的当前状态：最新确认版${current.latestVersion == null ? '未知' : 'v' + current.latestVersion}，当前采用${current.adoptedVersion == null ? '尚未记录采用版' : 'v' + current.adoptedVersion}，${current.archived ? '已归档' : '未归档'}；云端提供版${current.cloudVersion == null ? '未记录或未知' : 'v' + current.cloudVersion}。当前状态不改写所选旧版事实。`;
      const isQuestion = /[？?]|为什么|如何|怎么|能否|是否|什么意思|是什么|区别|解释|只想知道操作/.test(question);
      const prepare = !isQuestion && /准备|起草|拟一|生成|写一|编写|新建|创建|拆解/.test(question) && !/不要|别(?:再|帮|替|给|生成|准备|创建)|无需|不需要|假设|如果|要不要/.test(question);
      const candidate = (kind, title, fields) => ({ kind, title, target: clone(owner), fields, body: Object.entries(fields).map(([name, value]) => ({ reason: '修订说明', title: '名称', content: '任务要求', summary: '摘要', description: '事项背景', expected: '预期结果' })[name] + '\n\n' + value).join('\n\n'), baseline: clone(context.facts?.baseline), sourceRefs: sources.filter(row => ['ready', 'partial'].includes(row.state)).map(row => clone(row.ref)), mode: 'append', originalPrompt: String(prompt || '') });
      if (prepare) {
        if (!record || !context.body) return finish('这份准确战略内容尚未提供或已排除，不能据此准备内容候选。请恢复原准确来源或明确选取可读版；未用最新版替代。');
        const task = /任务|task|外发|制定|研究|专业评估|专业复盘|评分|战略全文|完整战略|(?:生成|撰写|编写|写一).*(?:战略方案|完整战略)/i.test(question), createCase = /case|事项草稿/i.test(question) && !/任务|task/i.test(question);
        if (task) {
          const title = '外部工作：' + (record.title || '所选战略') + ' · v' + version;
          reply.candidates.push(candidate('s-task-draft', '外部Task说明书草稿', { title, content: `# ${title}\n\n## 本次要求\n${question}\n\n## 准确背景\n参考${record.title || '该版名称未记录'}，战略准确版 v${version}。原准确资料由任务引用提供，不把当前采用版或云端版本代入。\n\n## 交付与核对\n请由外部执行者提供专业成果、证据、适用范围和限制；确认依据不明处应单列。Optracall只管理任务及确认成果，不在内部执行研究或判定战略正确。\n\n任务保存前请在原Task表单选择唯一主Case，项目按需；本草稿不会自动保存或外发。`, summary: question }));
          return finish('已准备可修改的外部Task与说明书候选，引用锁定所选战略准确版。采用只进入原Task未提交表单，仍需选择主Case；没有自动创建Case、保存Task、外发或执行专业战略工作。');
        }
        if (createCase) {
          reply.candidates.push(candidate('s-case-draft', '战略相关Case草稿', { title: '推进事项：' + (record.title || '所选战略'), description: `本次要求：${question}\n\n参考${record.title || '该版名称未记录'}，战略准确版 v${version}；仅作为本事项的准确参考，不强制补建目标或项目。`, expected: '请继续明确此事项要解决的问题与可核对结果；本候选未替用户作专业战略判断。' }));
          return finish('已准备Case内容候选。采用只进入原Case未提交表单并预填该准确战略参考，正式保存仍沿Case入口；没有创建目标、项目或自动采用战略。');
        }
        if (/说明|修订|变更|接收|整理/.test(question)) {
          if (current.archived) return finish('战略已归档，可以继续阅读或把准确历史版作为外部Task/Case参考；修订此战略请先在原战略入口明确恢复，没有静默恢复或重新采用。');
          reply.candidates.push(candidate('s-revision', '战略接收或修订说明草稿', { reason: `基于战略准确版 v${version}，本次拟整理：${question}\n\n实际变更内容、外部确认依据及影响仍须核对；本说明不表示已经接收、采用、发布或改写原有引用。` }));
          return finish('已准备接收或修订说明候选。采用只预填原战略表单的说明，不生成专业战略正文，不代填外部确认人或确认时间；原准确版仍保留，正式接收/采用由该表单明确提交。');
        }
        return finish('请明确要准备修订说明、外部Task说明书还是Case草稿；所选战略准确版保持不变。');
      }
      if (/比较|差异|变化/.test(question)) {
        const requested = [...question.matchAll(/(?:v\s*|第\s*)(\d+)\s*(?:版)?/gi)].map(match => Number(match[1]));
        if (/采用.*最新|最新.*采用/.test(question) && current.adoptedVersion != null && current.latestVersion != null) requested.push(current.adoptedVersion, current.latestVersion);
        else if (/采用版/.test(question) && current.adoptedVersion != null) requested.push(Number(version), current.adoptedVersion);
        else if (/最新/.test(question) && current.latestVersion != null) requested.push(Number(version), current.latestVersion);
        if (/上一版/.test(question) && Number(version) > 1) requested.push(Number(version), Number(version) - 1);
        const versions = [...new Set(requested)]; if (versions.length === 1 && versions[0] !== Number(version)) versions.unshift(Number(version));
        if (versions.length < 2) return finish(stateText + '\n\n请明确需要比较的两份准确版，例如“比较v1和v2”。当前所选版不会静默换成最新；只解释可核对差异，不评价哪个战略正确。');
        const refs = versions.slice(0, 2).map(v => refFor(owner, v)), excluded = new Set(session.excludedSourceKeys || []);
        if (refs.some(ref => excluded.has(key(ref)))) return finish('指定比较版中有来源被本会话排除，未越过排除读取；可先明确调整资料范围。');
        const rows = refs.map(ref => D.aResolveSource(ref, session));
        rows.forEach(row => { if (['ready', 'partial'].includes(row.state) && !reply.citations.some(ref => key(ref) === key(row.ref))) { reply.citations.push(clone(row.ref)); reply.readLog.push({ kind: 'read', label: row.label, state: row.state, range: row.range, sourceRef: clone(row.ref), at: run.at || D.aNow(), note: '本轮明确指定的准确比较版。' }); } });
        if (rows.some(row => row.state !== 'ready' || row.range === 'metadata')) return finish('指定的两份准确方案中有正文缺失、不可读或未提供，当前不能比较全文。\n\n' + rows.map(row => '- ' + row.label + '：' + (row.state === 'ready' ? '准确可读' : row.reason || '不可比较')).join('\n') + '\n\n没有用当前版补齐旧版，也没有生成战略评分。');
        const comparison = D.sCompare(owner.strategyId, versions[0], versions[1]);
        if (!comparison.canCompare) return finish(comparison.reason || '两准确版当前不能比较，未猜测差异。');
        const fields = (comparison.fields || []).filter(field => !['content', 'sourceRefs'].includes(field.key) && !same(field.before, field.after)).map(field => `- ${field.label}：${missing(field.before)} → ${missing(field.after)}`);
        if ((comparison.fields || []).some(field => field.key === 'sourceRefs' && !same(field.before, field.after))) fields.push('- 准确来源引用有变化，请回到两份准确方案核对原来源。');
        const bodyChanged = rows[0].body !== rows[1].body;
        return finish(`**准确版本比较：v${versions[0]} → v${versions[1]}**\n${fields.join('\n') || '可读元数据未发现差异。'}\n\n正文${bodyChanged ? '存在变化，请从准确来源核对原文及适用范围' : '相同'}。本轮只整理真实可读差异，不据此判断战略优劣、达成率或自动替换采用版/引用。`);
      }
      if (/来源|资料|引用|材料|读了什么|范围/.test(question)) return finish(stateText + '\n\n**本次资料**\n' + (sources.map(row => '- ' + row.label + '：' + ({ ready: '准确可读', partial: '部分可读', missing: '缺失', foreign: '不在可读范围', unreadable: '读取失败', 'not-received': '尚未接收' })[row.state] + '，' + ({ full: '全文', excerpt: '节选', summary: '摘要', metadata: '仅元数据' })[row.range]).join('\n') || '本次没有提供正文来源。') + '\n\n临时材料只用于本会话，不会自动成为知识、正式引用或云端授权。');
      if (/关联|目标|case|进展/i.test(question)) return finish(stateText + '\n\n关联目录只沿真实准确引用区分直接战略参考与经目标找到的Case。旧目标未记录战略版的关系单列未知，不拿当前目标或采用版回填；Case调整仍到C08，目标去原G入口。关联数量和任务完成情况不代表战略成功率，也不会自动换版或终止已有工作。');
      if (/关闭|停止助手|取消辅助/.test(question)) return finish('关闭只隐藏同一个助手面板，不授权采用候选、保存战略或外发Task。明确停止只针对本轮辅助；原问题、候选及已经形成的业务事实按A规则保留，专业任务的外部执行状态独立。');
      if (/独立策略|战略与策略|策略对象/.test(question)) return finish('本轮管理已确认的战略方案。独立策略对象及其目标—策略—Case关系首期暂缓；正文里的策略段落或Case决定不自动成为独立策略对象。战略与目标仍按需关联，不阻塞Case推进。');
      if (/正文|核心|内容|概括|总结|梳理|整理/.test(question)) return finish(stateText + (record && context.body ? '\n\n**准确记录' + (record.summary ? '中的摘要' : '的原文节选') + '**\n' + (record.summary || context.body.slice(0, 300)) + '\n\n这里只转述已提供记录；未额外生成战略结论、正确性评价或专业评分。' : '\n\n本轮没有提供可读准确正文，无法据此概括内容；没有借当前版补齐。'));
      if (/采用|接收|保存|修订|发布|云端|版本|解释|如何|怎么|区别/.test(question)) return finish(stateText + '\n\n接收表示保留一份已确认成果；采用表示明确选择某准确版作为当前业务方向。新版默认仅接收，旧采用继续保留；云端提供沿K的准确版发布与授权，接收、阅读或采用都不自动发布。修订说明候选先入原稿，保存才形成正式版本；停止采用或归档不抹除历史引用。');
      return finish(stateText + (record ? '\n\n该版记录：范围' + missing(record.scope) + '，期间' + missing(record.period) + '，当时负责人' + missing(record.owner) + '；外部确认人' + missing(record.externalConfirmedBy) + '。本地接收人与时间是另一组事实，未知不替填。' : '\n\n该版正文及正式元数据尚未提供，未借当前标题、负责人或正文补作历史事实。') + '\n\n可以继续解释、追问或明确准备修订说明、外部Task及Case草稿。');
    };

    function eligibility(session, candidate) {
      const live = D.aSession(session?.id);
      if (!live || !safe(live) || !kinds.has(candidate?.kind) || !safe(candidate) || !own(live.owner) || !same(scope(live.owner), scope(candidate.target))) return { canApply: false, reason: '当前讨论对象或后来选定的准确战略版与原候选不同；原内容保留，未重新绑定。' };
      if (!['pending', 'conflict', 'failed'].includes(candidate.status || 'pending') || ['draft', 'saved'].includes(candidate.result?.status)) return { canApply: false, reason: '该候选已采用或放弃，请在原业务草稿中继续；没有重复采用。' };
      const problem = ownerProblem(candidate.target); if (problem) return { canApply: false, reason: problem };
      const baseline = D.sBaseline(candidate.target.strategyId);
      if (!baseline || !same(baseline, candidate.baseline)) return { canApply: false, reason: '战略、采用状态或绑定内容基准已变化；原建议与后来输入均保留，请重新核对。' };
      if (baseline.archived && candidate.kind === 's-revision') return { canApply: false, reason: '战略已归档，修订须先在原入口恢复；准确历史参考仍可用于Task或Case。' };
      const refs = candidate.sourceRefs || [], primary = refFor(candidate.target), exclusions = new Set(live.excludedSourceKeys || []);
      if (!refs.some(ref => key(ref) === key(primary))) return { canApply: false, reason: '候选缺少原战略准确来源，未补入当前版本。' };
      for (const ref of refs) if (!safe(ref) || exclusions.has(key(ref)) || !['ready', 'partial'].includes(D.aResolveSource(ref, live).state)) return { canApply: false, reason: '候选原准确来源已排除或不可读；没有使用新版或其他空间内容。' };
      return { canApply: true };
    }
    D.aCandidateState = (session, candidate) => !kinds.has(candidate?.kind) ? original.aCandidateState(session, candidate) : eligibility(session, candidate);
    D.aCandidateEditFields = (session, candidate) => {
      if (!kinds.has(candidate?.kind)) return original.aCandidateEditFields(session, candidate);
      const entry = stored(session, candidate); return entry && eligibility(entry.session, entry.candidate).canApply ? editRows(entry.candidate) : [];
    };
    D.aUpdateCandidate = (session, candidate, changes, { expectedRevision } = {}) => {
      if (!kinds.has(candidate?.kind)) return original.aUpdateCandidate(session, candidate, changes, { expectedRevision });
      const entry = stored(session, candidate); if (!entry) return fail('原候选不属于本对话，未改动其他内容。');
      const live = entry.session, current = entry.candidate, state = eligibility(live, current);
      if (!state.canApply) return fail(state.reason, 'conflict');
      const revision = Number(current.editRevision) || 0;
      if (expectedRevision != null && (!Number.isInteger(expectedRevision) || expectedRevision !== revision)) return fail('候选已有后来修改，本次输入和原候选均保留。', 'conflict');
      const rows = editRows(current), allowed = new Set([...rows.map(row => row.key), 'adoptionMode']);
      if (!changes || typeof changes !== 'object' || Array.isArray(changes) || Object.entries(changes).some(([name, value]) => !allowed.has(name) || typeof value !== 'string')) return fail('只能调整列出的候选内容；目标、基准、准确版本、来源和正式采用状态保持锁定。');
      if (changes.adoptionMode && !['append', 'replace'].includes(changes.adoptionMode)) return fail('请明确追加或替换的草稿方式，未改变正式采用状态。');
      const before = Object.fromEntries(rows.map(row => [row.key, row.value])), after = { ...before, ...Object.fromEntries(Object.entries(changes).filter(([name]) => name !== 'adoptionMode')) }, modeBefore = current.mode || 'append', modeAfter = changes.adoptionMode || modeBefore;
      const changedFields = rows.filter(row => before[row.key] !== after[row.key]).map(row => row.key); if (modeBefore !== modeAfter) changedFields.push('adoptionMode');
      if (!changedFields.length) return { ok: true, status: 'pending', editRevision: revision, changedFields, message: '候选内容未变化，可沿原准确基准继续采用到草稿。' };
      const backup = clone(current), previousUpdatedAt = live.updatedAt, previousRevision = live.revision, at = D.aNow();
      current.fields = { ...current.fields, ...after }; current.mode = modeAfter;
      current.body = rows.map(row => '## ' + row.label + '\n\n' + after[row.key]).join('\n\n');
      current.edits ??= []; current.edits.push({ id: D.aUid('candidate-edit'), at, actor: D.state.profile?.name || '原操作者未知', before, after: clone(after), modeBefore, modeAfter, previousResult: clone(current.result || null) });
      current.editRevision = revision + 1; current.status = 'pending'; delete current.result; live.updatedAt = at; live.revision = (Number(live.revision) || 0) + 1;
      if (!D.aSave()) { for (const name of Object.keys(current)) delete current[name]; Object.assign(current, backup); live.updatedAt = previousUpdatedAt; live.revision = previousRevision; return fail('候选修改未成功保存，原候选已还原；表单输入保留，未采用或提交业务。'); }
      return { ok: true, status: 'pending', editRevision: current.editRevision, changedFields, message: '仅候选内容已修改并记录；原问题、目标、基准、准确来源保持不变，尚未正式接收或采用。' };
    };
    D.aPrepareProposal = (session, candidate) => {
      if (!kinds.has(candidate?.kind)) return original.aPrepareProposal(session, candidate);
      const entry = stored(session, candidate); if (!entry) return fail('原S候选不在本对话中，未打开另一份业务稿。');
      const current = entry.candidate, state = eligibility(entry.session, current); if (!state.canApply) return fail(state.reason, 'conflict', { target: clone(current.target) });
      D.aCaptureComposer?.(); D.captureDrafts?.();
      const result = current.kind === 's-revision'
        ? D.sOpenReceive({ id: current.target.strategyId, basedOnVersion: current.target.strategyVersion, prefill: { ...Object.fromEntries(['reason', 'content'].filter(name => Object.hasOwn(current.fields || {}, name)).map(name => [name, current.fields[name]])), mode: current.mode || 'append' } })
        : D.sPrepareWork({ kind: current.kind === 's-task-draft' ? 'task' : 'case', strategyId: current.target.strategyId, version: current.target.strategyVersion, fields: clone(current.fields), baseline: clone(current.baseline), mode: current.mode || 'append' });
      if (!result || typeof result.ok !== 'boolean') return fail('原业务草稿入口没有返回可核对的结果；原候选和已有输入保留，未声称采用成功。', 'failed', { target: clone(current.target) });
      return { ...result, target: clone(current.target), message: result?.message || '候选仅进入原业务未提交表单，正式保存、接收、采用或外发仍须明确完成。' };
    };
    D.aOpenBusinessAction = (session, intent) => own(intent?.target) ? fail('战略正式变更沿原S入口确认；助手没有增加直接属性修改或自动采用权。') : original.aOpenBusinessAction(session, intent);
    D.aOpenSource = (ref, session) => {
      if (!own(session?.owner) || ref?.kind !== 'asset' || (ref.id || ref.assetId) !== session.owner.id) return original.aOpenSource(ref, session);
      const row = D.aResolveSource(ref, session);
      return ['ready', 'partial'].includes(row.state) ? D.sOpenExact(session.owner.strategyId, ref.version) : original.aOpenSource(ref, session);
    };
    D.aViewModel = () => {
      const view = original.aViewModel();
      const label = owner => {
        if (ownerProblem(owner)) return '原战略准确版本暂不可读';
        const exact = D.sVersion(owner.strategyId, owner.strategyVersion);
        return exact.status === 'ready' ? '战略方案 · ' + (exact.record?.title || '该版名称未记录') + ' · v' + owner.strategyVersion : '战略准确版 v' + owner.strategyVersion + '（正文待核对）';
      };
      for (const row of view.sessions || []) {
        const session = D.aSession(row.id);
        if (own(session?.owner)) { row.label = label(session.owner); row.readable = !ownerProblem(session.owner); }
      }
      const session = D.aSession(view.session?.id);
      if (!view.session || !own(session?.owner)) return view;
      for (const message of view.session.messages || []) {
        for (const candidate of message.candidates || []) if (kinds.has(candidate.kind)) candidate.targetLabel = label(candidate.target);
        const raw = session.messages.find(row => row.id === message.id);
        message.receipts = (message.receipts || []).map(receipt => {
          const source = raw?.receipts?.find(row => row.operationId === receipt.operationId);
          if (!own(source?.target)) return receipt;
          const check = !ownerProblem(source.target) && D.aResolveSource(refFor(source.target), session);
          return check && ['ready', 'partial'].includes(check.state) ? { ...clone(source), targetLabel: label(source.target) } : receipt;
        });
      }
      return view;
    };
  };
})(window.Demo);
