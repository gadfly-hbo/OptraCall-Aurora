(function (D) {
  'use strict';
  const clone = value => value == null ? value : structuredClone(value);
  const text = value => typeof value === 'string' ? value : value == null ? '' : String(value);
  const space = () => D.state.workspace?.id || 'workspace-local';
  const at = () => D.aNow?.() || new Date().toISOString();
  const safe = value => D.aSafeTree ? D.aSafeTree(value) : !value || typeof value !== 'object' || (!value.workspaceId || value.workspaceId === space()) && Object.values(value).every(safe);
  const belongs = value => !!value && (!value.workspaceId || value.workspaceId === space());
  const sourceKey = ref => D.aSourceKey ? D.aSourceKey(ref) : JSON.stringify(ref);
  const ownerObject = owner => D.aOwnerObject ? D.aOwnerObject(owner) : owner?.kind === 'task' ? D.tTask?.(owner.id) : owner?.kind === 'case' ? D.cCase?.(owner.id) : owner?.kind === 'project' ? D.pProject?.(owner.id) : owner?.kind === 'asset' ? D.state.assets.find(item => item.id === owner.id && belongs(item)) : owner?.kind === 'space' || owner?.kind === 'help' ? D.state.workspace : null;
  const dateText = value => value && Number.isFinite(Date.parse(value)) ? D.tTime?.(value) || value : '原记录时间未知';
  const kindName = kind => ({ space: '工作空间', case: 'Case', project: '项目', task: 'Task', asset: '知识', help: '操作帮助' })[kind] || '对象';
  const emptyRow = (ref, state, reason, label) => ({ ref: clone(ref), label: label || ref?.label || '原准确来源', state, range: 'metadata', reason });
  const row = (ref, label, body, extras = {}) => ({ ref: clone(ref), label, state: typeof body === 'string' ? 'ready' : 'missing', range: typeof body === 'string' ? 'full' : 'metadata', ...(typeof body === 'string' ? { body } : {}), ...extras });
  const uniqueRows = rows => [...new Map(rows.filter(Boolean).map(item => [sourceKey(item.ref), item])).values()];
  const currentTask = id => D.eTask?.(id) || D.tTask?.(id);

  function allowed(session, ref, object) {
    if (!session || !belongs(session) || !safe(ref) || !session.owner || !ownerObject(session.owner)) return false;
    const owner = session.owner;
    if (['asset', 'goal', 'strategy', 'guide', 'temporary'].includes(ref.kind)) return true;
    if (owner.kind === 'space') return true;
    if (owner.kind === 'help') return ref.kind === 'guide';
    if (owner.kind === 'asset') return ref.kind === 'asset' && (ref.id || ref.assetId) === owner.id;
    const taskId = ref.taskId || (['task', 'brief', 'handoff', 'delivery', 'artifact'].includes(ref.kind) ? ref.id : null);
    if (taskId) {
      const task = object || currentTask(taskId);
      if (!task) return false;
      if (owner.kind === 'task') return task.id === owner.id;
      if (owner.kind === 'case') return task.caseId === owner.id;
      if (owner.kind === 'project') {
        const project = ownerObject(owner);
        return task.projectId === owner.id && task.caseId === project?.caseId;
      }
    }
    if (ref.kind === 'case') return owner.kind === 'case' && ref.id === owner.id || owner.kind === 'project' && ownerObject(owner)?.caseId === ref.id || owner.kind === 'task' && ownerObject(owner)?.caseId === ref.id;
    if (ref.kind === 'project') return owner.kind === 'project' && ref.id === owner.id || owner.kind === 'case' && (object || D.pProject?.(ref.id))?.caseId === owner.id || owner.kind === 'task' && ownerObject(owner)?.projectId === ref.id;
    if (ref.kind === 'agreement') {
      const project = D.pProject?.(ref.projectId || ref.id);
      return !!project && (owner.kind === 'project' && project.id === owner.id || owner.kind === 'case' && project.caseId === owner.id || owner.kind === 'task' && ownerObject(owner)?.projectId === project.id);
    }
    if (ref.kind === 'decision') {
      const caseId = ref.caseId;
      return owner.kind === 'case' && caseId === owner.id || ['task', 'project'].includes(owner.kind) && ownerObject(owner)?.caseId === caseId;
    }
    return false;
  }

  function guideRecord(ref) {
    const guide = (D.helpGuides || []).find(item => item.id === ref.id);
    if (!guide || ref.version == null) return null;
    return text(guide.version) === text(ref.version) ? guide : (guide.history || []).find(item => text(item.version) === text(ref.version)) || null;
  }
  function guideBody(guide) {
    return '# ' + guide.title + '\n\n' + (guide.summary || '') + '\n\n' + (guide.steps || []).map((step, index) => `${index + 1}. ${step.title}：${step.text}`).join('\n') + '\n\n' + (guide.notes || []).join('\n');
  }
  function publicTask(task) {
    const external = D.eSummary?.(task);
    return { id: task.id, title: task.title, code: task.code || task.id, status: D.tStatus?.(task) || task.status, state: task.status, owner: task.owner || '待指定', caseId: task.caseId || null, projectId: task.projectId || null, due: task.due || '', updatedAt: task.updatedAt || null, external: external?.known?.label || '外部情况待核对', externalAt: external?.known?.at || null, lastReceivedAt: external?.lastReceivedAt || null, savedVersion: task.briefVersion || null };
  }
  function taskMetadata(task) {
    const item = publicTask(task);
    return `Task ${item.code}：${item.title}\n本地管理：${item.status}\n负责人：${item.owner}\n期望日期：${item.due || '未指定'}\n外部最后已知：${item.external}\n外部事实时间：${dateText(item.externalAt)}\n上次接收到本地：${dateText(item.lastReceivedAt)}\n任务完成、Case结果、目标实绩与知识发布分别管理。`;
  }

  D.aContextFromRoute = function (route, options = {}) {
    if (options.owner && ['space', 'case', 'project', 'task', 'asset', 'help'].includes(options.owner.kind)) return clone(options.owner);
    const [type, id] = text(route || D.ui.route || 'home').split('/');
    if (options.mode === 'help') return { kind: 'help', id: options.contextRoute || route || 'home', purpose: 'help', ...(options.guideId ? { guideId: options.guideId } : {}), ...(options.guideVersion || options.version ? { guideVersion: options.guideVersion || options.version } : {}) };
    const taskId = options.taskId || (type === 'task' ? id : null);
    if (taskId) {
      const task = currentTask(taskId);
      let basis = clone(options.basis || null);
      if (!basis) {
        const draft = task && D.bDraft?.(task, false);
        if (task && D.ui.briefEditingTask === task.id && draft) basis = { kind: 'draft', version: draft.baseVersion, revision: draft.revision };
        else if (task && ['dispatch', 'delivery'].includes(D.ui.taskTab)) {
          const selected = D.ui.eHandoffTask === task.id ? D.ui.eHandoffId : 'current';
          const handoffId = selected && !['all', 'unbound', 'current'].includes(selected) ? selected : selected === 'current' ? task.e?.activeHandoffId : null;
          basis = handoffId ? { kind: 'handoff', handoffId } : { kind: 'handoff', handoffId: null };
        } else basis = { kind: 'saved', version: task?.briefVersion || null };
      }
      return { kind: 'task', id: taskId, purpose: 'management', basis };
    }
    if (options.caseId || type === 'case') return { kind: 'case', id: options.caseId || id, purpose: 'management' };
    if (options.projectId || type === 'project') return { kind: 'project', id: options.projectId || id, purpose: 'management' };
    if (options.assetId || type === 'asset') {
      const assetId = options.assetId || id, asset = D.state.assets.find(item => item.id === assetId && belongs(item));
      return { kind: 'asset', id: assetId, purpose: 'management', basis: { kind: 'saved', version: options.version ?? asset?.version ?? null } };
    }
    return { kind: 'space', id: space(), purpose: 'management' };
  };

  D.aResolveSource = function (ref, session) {
    if (!ref || !safe(ref) || !session || !belongs(session)) return emptyRow(ref || {}, 'foreign', '原准确来源不在当前可读空间。');
    if (ref.kind === 'temporary') {
      const material = (session.materials || []).find(item => item.kind === 'temporary' && item.id === ref.id);
      if (!material || !safe(material)) return emptyRow(ref, 'missing', '该临时材料已不在本会话中，未使用缓存或其他会话内容代替。');
      return row({ ...clone(ref), body: undefined }, material.label || material.title || '会话临时材料', typeof material.body === 'string' ? material.body : null, { range: material.range || 'full', reason: '仅供本次辅助；没有成为正式Task引用、知识资产或外部授权。' });
    }
    if (ref.kind === 'guide') {
      const guide = guideRecord(ref);
      return guide ? row(ref, `${guide.title} · v${guide.version}`, guideBody(guide), { reason: '本地已保存的准确操作指南，不是业务事实或真实模型回复。' }) : emptyRow(ref, 'missing', '该指南准确版本暂不可读，未换用当前指南。');
    }
    const taskId = ref.taskId || (['task', 'brief', 'handoff', 'delivery', 'artifact'].includes(ref.kind) ? ref.id : null), task = taskId && currentTask(taskId);
    const object = task || (ref.kind === 'case' ? D.cCase?.(ref.id) : ref.kind === 'project' ? D.pProject?.(ref.id) : null);
    if (!allowed(session, ref, object)) return emptyRow(ref, 'foreign', '来源不属于本会话获准的对象范围，未读取其内容。');
    if (ref.kind === 'goal' || ref.kind === 'strategy') {
      const original = (ref.kind === 'goal' ? D.state.goals || [] : D.state.strategies || []).find(item => item.id === ref.id);
      if (!original || !safe(original)) return emptyRow(ref, 'foreign', '原准确参考或其子记录不在可读空间。');
      if (ref.kind === 'strategy') { const asset = D.findAsset?.(original.assetId); if (!asset || !safe(asset)) return emptyRow(ref, 'foreign', '战略方案准确资料不在可读空间。'); }
      const resolved = D.cResolveReference?.({ kind: ref.kind, id: ref.id, version: ref.version });
      return resolved?.readable && safe(resolved) ? row(ref, `${resolved.title} · v${ref.version}`, resolved.content, { currentVersion: resolved.meta?.currentVersion || null, reason: '复用Case既有准确参考读回；未改目标实绩、战略采用或版本。' }) : emptyRow(ref, 'missing', resolved?.reason || '该参考准确版本不可读，未换用最新版。');
    }
    if (['asset', 'agreement', 'decision'].includes(ref.kind)) {
      const normalized = ref.kind === 'asset' ? { assetId: ref.assetId || ref.id, version: ref.version, workspaceId: ref.workspaceId } : ref.kind === 'agreement' ? { projectId: ref.projectId || ref.id, version: ref.version, workspaceId: ref.workspaceId } : { caseId: ref.caseId, recordId: ref.recordId || ref.id, version: ref.version, workspaceId: ref.workspaceId };
      const resolved = D.bRefState?.(normalized, ref.kind);
      if (!resolved) return emptyRow(ref, 'missing', '准确来源读取接口暂不可用。');
      const state = resolved.status === 'ready' ? 'ready' : resolved.status === 'foreign' ? 'foreign' : resolved.status === 'failed' ? 'unreadable' : resolved.status === 'body-missing' && resolved.body ? 'partial' : 'missing';
      const label = ref.kind === 'agreement' ? '项目约定 · v' + (ref.version ?? '未知') : /^知识\s+\S+.*未记录/.test(resolved.title || '') ? '知识资料 · 所选版本名称未记录' : resolved.title || ref.label || '原准确来源';
      return row(ref, label, state === 'ready' || state === 'partial' ? resolved.body : null, { state, range: resolved.metadata?.visibility === 'summary' ? 'summary' : resolved.metadata?.visibility === 'excerpt' ? 'excerpt' : state === 'ready' ? 'full' : 'metadata', reason: resolved.reason || resolved.note || (state !== 'ready' ? '准确内容不可读，原引用保留。' : ''), currentVersion: resolved.metadata?.currentVersion || null });
    }
    if (ref.kind === 'case') {
      const item = D.cCase?.(ref.id);
      if (ref.recordId) {
        if (!item || ref.recordKind !== 'feedback' || ref.version == null) return emptyRow(ref, 'missing', '原Case反馈身份或准确版本不可读。');
        const record = D.cFeedbacks?.(item).find(entry => entry.id === ref.recordId), selected = record?.versions?.find(entry => Number(entry.version) === Number(ref.version));
        return selected && safe(selected) ? row(ref, `Case结果反馈 · v${ref.version}`, selected.text, { reason: '固定反馈版本；不以当前反馈或其他结果摘要替代。' }) : emptyRow(ref, 'missing', '该准确反馈版本缺失或不可读，原引用保留。');
      }
      return item ? row(ref, `Case · ${item.title}`, `${item.title}\n背景：${item.description || '未记录'}\n预期：${item.expected || '未记录'}\n状态：${item.status === 'closed' ? '已结束' : item.status === 'watching' ? '待观察' : '推进中'}\n负责人：${item.owner || '待指定'}`, { range: 'metadata' }) : emptyRow(ref, 'unreadable', 'Case暂不可读，未创建替代对象。');
    }
    if (ref.kind === 'project') {
      const item = D.pProject?.(ref.id);
      return item ? row(ref, `项目 · ${item.title}`, `${item.title}\n范围：${item.description || '未记录'}\n预期交付：${item.expected || '未记录'}\n状态：${item.status === 'closed' ? '已结束' : '推进中'}\n负责人：${item.owner || '待指定'}\n期望日期：${item.due || '未指定'}`, { range: 'metadata' }) : emptyRow(ref, 'unreadable', '项目暂不可读，未改用其他项目。');
    }
    if (!task) return emptyRow(ref, 'missing', '原Task暂不可读。');
    if (ref.kind === 'task') return row(ref, `任务 · ${task.title}`, taskMetadata(task), { range: 'metadata' });
    if (ref.kind === 'brief') {
      if (ref.basisKind === 'draft') {
        const draft = D.bDraft?.(task, false);
        if (!draft || !safe(draft) || Number(draft.baseVersion) !== Number(ref.version) || Number(draft.revision) !== Number(ref.draftRevision)) return emptyRow(ref, 'missing', '原未保存稿的准确修订已变化或不可读，未拿后来稿冒充。');
        return row(ref, `说明书未保存稿 · 基于v${draft.baseVersion} / 稿修订${draft.revision}`, draft.body, { reason: '未保存编辑稿；不代表新保存版或外部有效要求。' });
      }
      if (ref.version == null) return emptyRow(ref, 'missing', '原说明书未记录准确版次。');
      const state = D.bVersionState?.(task, ref.version);
      if (!state || state.status !== 'ready' || !safe(state.record)) return emptyRow(ref, state?.status === 'foreign' ? 'foreign' : 'missing', state?.reason || '准确说明书版本暂不可读。');
      return row(ref, `任务说明书 · v${ref.version}`, state.record.body, { reason: '准确本地保存版；不自动代表已交接或对方采用。' });
    }
    if (ref.kind === 'handoff') {
      if (!ref.handoffId) return emptyRow(ref, 'missing', '尚未明确准确交接；本地保存版未被用来冒充外部要求。');
      const handoff = D.eHandoff?.(task, ref.handoffId);
      if (!handoff || !safe(handoff)) return emptyRow(ref, 'missing', '该次准确交接不可读，未回退其他轮次。');
      const body = typeof handoff.body === 'string' ? handoff.body : D.bBodyFromLegacy?.(handoff.brief);
      return row(ref, `${task.e?.activeHandoffId === handoff.id ? '当前有效' : '历史'}交接${handoff.revision ? ' · 第'+handoff.revision+'次' : ''} · 说明书v${handoff.briefVersion ?? '未知'}`, body, { reason: '本次交接冻结的正文；当前保存版不追改它。' });
    }
    if (ref.kind === 'delivery' || ref.kind === 'artifact') {
      const delivery = D.eDeliveryOf?.(task, ref.deliveryId, ref.deliveryVersion);
      if (!delivery || !safe(delivery)) {
        const pending=D.eSummary?.(task)?.pendingRemote?.some(item=>item.readable&&item.deliveryId===ref.deliveryId&&String(item.deliveryVersion)===String(ref.deliveryVersion));
        return pending?emptyRow(ref,'not-received','已发现准确交付元数据，正文尚未接收到本地；未读取远端正文。'):emptyRow(ref, 'missing', '准确交付版本不可读，未使用其他提交代替。');
      }
      const receipt = D.eReceiptOf?.(task, delivery);
      if (!receipt?.received) return emptyRow(ref, 'not-received', '只有外部提交或提醒元数据；交付内容尚未接收到本地。');
      if (ref.kind === 'artifact') {
        const artifact = (delivery.artifacts || []).find(item => item.id === ref.artifactId);
        const preserved = receipt.materialStatus?.find(item => item.artifactId === ref.artifactId)?.status === 'preserved';
        if (!artifact || !safe(artifact)) return emptyRow(ref, 'missing', '原材料准确记录缺失。');
        if (!preserved) return emptyRow(ref, 'partial', '该件原材料尚未实际完整保全，未提供其缓存内容。', artifact.name);
        return typeof artifact.content === 'string' ? row(ref, artifact.name || '交付文本原件', artifact.content, { range: artifact.range || 'full', reason: '本地已接收保全的准确文本bytes；未上传或另存知识。' }) : row(ref, artifact.name || '交付文件原件', null, { state: 'ready', range: 'metadata', reason: '文件已保全，仅提供文件名/类型/长度元数据；本演示没有解析二进制或宣称理解文件内容。', body: `文件：${artifact.name || ref.artifactId}\n类型：${artifact.mime || '未记录'}\n长度：${artifact.byteLength ?? '未知'} bytes` });
      }
      const bodyArtifact = (delivery.artifacts || []).find(item => item.kind === 'text');
      const bodyStatus = bodyArtifact && receipt.materialStatus?.find(item => item.artifactId === bodyArtifact.id)?.status;
      const legacyBody = !delivery.artifacts?.length && typeof delivery.content === 'string' && receipt.fullyPreserved;
      if (bodyArtifact && bodyStatus === 'preserved' || legacyBody) return row(ref, `${delivery.title} · 交付v${delivery.version}`, bodyArtifact?.content ?? delivery.content, { range: delivery.contentRange || 'full', reason: '只读已接收到本地的准确成果，阅读不作验收或Task完成。' });
      if (bodyArtifact && bodyStatus === 'partial') return row(ref, `${delivery.title} · 交付v${delivery.version}`, typeof bodyArtifact.content === 'string' ? bodyArtifact.content : null, { state: 'partial', range: bodyArtifact.range || delivery.contentRange || 'excerpt', reason: '只有节选或摘要，不能代表完整交付。' });
      return row(ref, `${delivery.title} · 交付v${delivery.version}`, `交付：${delivery.title}\n摘要：${delivery.summary || '未记录'}\n已接收：是\n必要材料：${receipt.fullyPreserved ? '已完整保全' : '仍有缺项'}\n本文本范围：仅交付元数据，未读取文件正文。`, { state: receipt.fullyPreserved ? 'ready' : 'partial', range: 'metadata', reason: '没有可读取的完整正文；文件须明确选择，不能把摘要当原件。' });
    }
    return emptyRow(ref, 'missing', '该来源类型暂不支持准确读取。');
  };

  function references(task, record) {
    return (D.bReferenceRows?.(task, record) || []).map(item => ({ kind: item.kind, ...(item.kind === 'asset' ? { id: item.ref.assetId || item.ref.id } : item.kind === 'agreement' ? { id: item.ref.projectId, projectId: item.ref.projectId } : { id: item.ref.recordId, recordId: item.ref.recordId, caseId: item.ref.caseId }), version: item.ref.version, workspaceId: item.ref.workspaceId }));
  }
  function selectedTaskRecord(task, basis) {
    if (basis?.kind === 'draft') {
      const draft = D.bDraft?.(task, false);
      return draft && Number(draft.baseVersion) === Number(basis.version) && Number(draft.revision) === Number(basis.revision) && safe(draft) ? draft : null;
    }
    if (basis?.kind === 'handoff') return basis.handoffId ? D.eHandoff?.(task, basis.handoffId) : null;
    if (basis?.kind === 'delivery') {
      const delivery = D.eDeliveryOf?.(task, basis.deliveryId, basis.deliveryVersion);
      return delivery && safe(delivery) ? D.eDeliveryBasis?.(task, delivery)?.record || null : null;
    }
    return basis?.version == null ? null : D.bVersionState?.(task, basis.version)?.status === 'ready' ? D.bVersion?.(task, basis.version) : null;
  }
  function scopedTasks(owner) {
    return D.state.tasks.filter(item => D.homeTaskInSpace(item) && (owner.kind === 'space' || owner.kind === 'case' && item.caseId === owner.id || owner.kind === 'project' && item.projectId === owner.id && item.caseId === ownerObject(owner)?.caseId || owner.kind === 'task' && item.id === owner.id));
  }
  function sourceForTaskBasis(task, basis) {
    const base = { taskId: task.id, id: task.id, workspaceId: space() };
    if (basis?.kind === 'handoff') return { ...base, kind: 'handoff', handoffId: basis.handoffId || null };
    if (basis?.kind === 'delivery') return { ...base, kind: 'delivery', deliveryId: basis.deliveryId, deliveryVersion: basis.deliveryVersion };
    return { ...base, kind: 'brief', version: basis?.version ?? null, ...(basis?.kind === 'draft' ? { basisKind: 'draft', draftRevision: basis.revision } : {}) };
  }

  D.aContextSnapshot = function (session) {
    const owner = clone(session?.owner || {}), object = ownerObject(owner), remoteAt = D.state.personal?.remoteInbox?.lastRefresh || null;
    const result = { ok: !!object && belongs(session) && safe(owner), label: `${kindName(owner.kind)} · ${object?.title || object?.name || owner.id || '原对象暂不可读'}`, owner, asOf: object?.updatedAt || D.state.lastBusinessAt || null, remoteAt, basis: clone(owner.basis || null), basisLabel: '', sources: [], missing: [], facts: {} };
    if (!result.ok) { result.label = `${kindName(owner.kind)} · 原对象暂不可读`; result.missing = ['原讨论对象或工作空间暂不可读，未改用其他对象。']; return result; }
    const refs = [], facts = { kind: owner.kind, id: owner.id, title: object.title || object.name || '当前空间', status: object.status || null, description: object.description || '', expected: object.expected || '', readAt: at() };
    if (owner.kind === 'help') {
      result.label = '操作帮助 · ' + (D.helpContext?.(owner.id)?.label || owner.id || '当前页');
      result.basisLabel = '版本化本地指南';
      const guides = owner.guideId ? [owner.guideId] : (D.helpContext?.(owner.id)?.guideIds || []).slice(0,2);
      guides.forEach(id => { const guide = (D.helpGuides || []).find(item => item.id === id); refs.push({ kind: 'guide', id, version: owner.guideId === id && owner.guideVersion ? owner.guideVersion : guide?.version || null }); });
    } else if (owner.kind === 'asset') {
      result.basisLabel = '知识准确版 v' + (owner.basis?.version ?? '未知');
      refs.push({ kind: 'asset', id: owner.id, version: owner.basis?.version ?? null, workspaceId: space() });
    } else if (owner.kind === 'task') {
      const task = object, basis = owner.basis || { kind: 'saved', version: null }, draft = D.bDraft?.(task, false), external = D.eSummary?.(task);
      Object.assign(facts, publicTask(task), { savedVersion: task.briefVersion || null, hasDraft: !!draft, draftRevision: draft?.revision ?? null, activeHandoffId: external?.active?.id || null, adoptedVersion: external?.adoptedVersion ?? null, pendingRemote: external?.pendingRemote?.length || 0, pendingIntents: external?.pendingIntents?.length || 0 });
      result.label = `任务 · ${task.title}`;
      refs.push({ kind: 'task', id: task.id, taskId: task.id, workspaceId: space() }, sourceForTaskBasis(task, basis));
      const record = selectedTaskRecord(task, basis);
      if (record && safe(record)) refs.push(...references(task, record));
      if (basis.kind === 'draft') result.basisLabel = `未保存稿 · 基于v${basis.version ?? '未知'} / 稿修订${basis.revision ?? '未知'}`;
      else if (basis.kind === 'handoff') { const original=basis.handoffId&&D.eHandoff?.(task,basis.handoffId); result.basisLabel=original?`${task.e?.activeHandoffId===original.id?'当前有效':'历史'}交接${original.revision?' · 第'+original.revision+'次':''} · 说明书v${original.briefVersion??'未知'}`:basis.handoffId?'原准确交接暂不可读':'准确交接尚未明确'; }
      else if (basis.kind === 'delivery') { const original=D.eDeliveryOf?.(task,basis.deliveryId,basis.deliveryVersion);result.basisLabel=`${original?.title||'原准确交付'} · v${basis.deliveryVersion??'未知'}${original?'':'（暂不可读）'}`; }
      else result.basisLabel = `本地保存版 v${basis.version ?? '未知'}`;
      facts.deliveries = (task.deliveries || []).filter(item => safe(item)).map(item => { const state = D.eDeliveryState?.(task, item), receipt = D.eReceiptOf?.(task,item); return { id:item.id,version:item.version,title:item.title,kind:item.kind,received:!!receipt?.received,fullyPreserved:!!receipt?.fullyPreserved,basisReady:!!state?.basisReady,late:!!state?.late,handoffId:item.handoffId||null }; });
      facts.selectedDelivery = basis.kind === 'delivery' ? facts.deliveries.find(item => item.id === basis.deliveryId && String(item.version) === String(basis.deliveryVersion)) || null : null;
    } else {
      const tasksReadable = owner.kind !== 'project' || D.pSectionState?.(object,'tasks') !== 'failed';
      const tasks = tasksReadable ? scopedTasks(owner).map(publicTask) : [];
      facts.tasks = tasks; facts.totalTasks = tasksReadable ? tasks.length : null; facts.doneTasks = tasksReadable ? tasks.filter(item=>item.state==='done').length : null;
      facts.collaborating = tasksReadable ? tasks.filter(item=>['queued','running','review','changes'].includes(item.state)).length : null;
      facts.readyTasks = tasksReadable ? tasks.filter(item=>item.state==='ready').length : null;
      const items = D.inboxItems?.() || [], pending = D.inboxVisibleItems ? D.inboxVisibleItems({scope:owner.kind==='space'?'mine':'all',view:'active',type:'all',...(owner.kind==='case'?{caseId:owner.id}:owner.kind==='project'?{projectId:owner.id}:{})}) : items.filter(item=>!item.hidden&&!item.snoozed&&(owner.kind==='space'?item.requiresMe:owner.kind==='case'?item.caseId===owner.id:D.findTask(item.taskId)?.projectId===owner.id&&D.findTask(item.taskId)?.caseId===object.caseId));
      facts.pending = pending.slice(0,5).map(item=>({id:item.id,title:item.sourceTitle||item.title,detail:item.detail||'',urgency:item.urgency||'普通',taskId:item.taskId||null})); facts.pendingCount = pending.length;
      pending.slice(0,5).forEach(item=>{const source=item.source||{},taskId=item.taskId;if(!taskId)return;if(source.kind==='e-delivery'&&source.deliveryId&&source.deliveryVersion!=null)refs.push({kind:'delivery',id:taskId,taskId,deliveryId:source.deliveryId,deliveryVersion:source.deliveryVersion,handoffId:source.handoffId||null,workspaceId:space()});else if(source.handoffId)refs.push({kind:'handoff',id:taskId,taskId,handoffId:source.handoffId,workspaceId:space()});});
      if(owner.kind==='space'){
        const recommended=D.homeSnapshot?.()?.recommendation?.item,caseObject=recommended?.id&&D.cCase?.(recommended.id);
        if(caseObject&&safe(caseObject)&&caseObject.status!=='closed'){facts.recommendedCase={id:caseObject.id,title:caseObject.title,code:caseObject.code||null};refs.push({kind:'case',id:caseObject.id,workspaceId:space()});}
      }
      if (owner.kind === 'case') {
        refs.push({kind:'case',id:object.id,workspaceId:space()});
        const decisions=(D.cDecisions?.(object)||[]).filter(item=>safe(item)&&item.state==='active');
        facts.decisions=decisions.map(item=>({id:item.id,version:item.version,title:item.title,reason:item.reason||''}));
        decisions.forEach(item=>refs.push({kind:'decision',id:item.id,recordId:item.id,caseId:object.id,version:item.version,workspaceId:space()}));
        const result=D.cResult?.(object);if(result&&safe(result))facts.result={text:result.text||'',warning:result.warning||'',legacy:!!result.legacy,feedbackId:result.feedbackId||null,version:result.version||null};
        if(result?.feedbackId&&result.version!=null)refs.push({kind:'case',id:object.id,recordId:result.feedbackId,recordKind:'feedback',version:result.version,workspaceId:space()});
        if(object.goalId)refs.push({kind:'goal',id:object.goalId,version:object.goalVersion??null,workspaceId:space()});
        (D.cReferences?.(object)||[]).filter(ref=>['asset','goal','strategy'].includes(ref.kind)).forEach(ref=>refs.push({...clone(ref),workspaceId:space()}));
      }
      if (owner.kind === 'project') {
        refs.push({kind:'project',id:object.id,workspaceId:space()});
        if (D.pSectionState?.(object,'agreements') !== 'failed') { const agreement=D.pAgreement?.(object); if(agreement) { refs.push({kind:'agreement',id:object.id,projectId:object.id,version:agreement.version,workspaceId:space()});facts.agreementVersion=agreement.version; } }
      }
      tasks.slice(0,6).forEach(item=>refs.push({kind:'task',id:item.id,taskId:item.id,workspaceId:space()}));
      result.basisLabel = owner.kind === 'space' ? '当前空间与本人可见工作' : '当前对象的本地记录与明确归属工作';
      if (!tasksReadable) result.missing.push('项目任务分区暂不可读，任务数量不能按0解释。');
    }
    const exclusions = new Set(session.excludedSourceKeys || []);
    const materials = (session.materials || []).filter(material=>safe(material)).map(material=>material.ref || material);
    result.sources = uniqueRows([...refs, ...materials].filter(ref=>!exclusions.has(sourceKey(ref))).map(ref=>D.aResolveSource(ref,session)));
    result.sources.filter(item=>item.state!=='ready').forEach(item=>result.missing.push(item.label+'：'+(item.reason||'准确内容待核对')));
    const primary = result.sources.find(item=>['brief','handoff','delivery','asset'].includes(item.ref.kind)&&item.state==='ready'&&item.range!=='metadata');
    if (primary) result.body=primary.body;
    const included=ref=>result.sources.some(item=>sourceKey(item.ref)===sourceKey(ref)&&item.state==='ready');
    if(facts.decisions)facts.decisions=facts.decisions.filter(item=>included({kind:'decision',id:item.id,recordId:item.id,caseId:owner.id,version:item.version,workspaceId:space()}));
    if(facts.result?.feedbackId&&!included({kind:'case',id:owner.id,recordId:facts.result.feedbackId,recordKind:'feedback',version:facts.result.version,workspaceId:space()}))facts.result={text:'',warning:'结果摘要的准确反馈未在本次可读来源中提供。'};
    const ownRef=['case','project','task'].includes(owner.kind)?{kind:owner.kind,id:owner.id,...(owner.kind==='task'?{taskId:owner.id}:{}),workspaceId:space()}:null;
    if(ownRef&&exclusions.has(sourceKey(ownRef))){facts.title=kindName(owner.kind)+' '+owner.id;facts.description='';facts.expected='';result.label=facts.title+' · 对象资料本轮已排除';if(owner.kind==='task')for(const key of ['status','external','externalAt','lastReceivedAt','due','owner'])delete facts[key];}
    if(facts.tasks){const excludedTasks=new Set(facts.tasks.filter(item=>exclusions.has(sourceKey({kind:'task',id:item.id,taskId:item.id,workspaceId:space()}))).map(item=>item.id));if(excludedTasks.size){facts.tasks=facts.tasks.filter(item=>!excludedTasks.has(item.id));facts.totalTasks=facts.tasks.length;facts.doneTasks=facts.tasks.filter(item=>item.state==='done').length;facts.collaborating=facts.tasks.filter(item=>['queued','running','review','changes'].includes(item.state)).length;facts.readyTasks=facts.tasks.filter(item=>item.state==='ready').length;facts.pending=(facts.pending||[]).filter(item=>!excludedTasks.has(item.taskId));facts.pendingCount=facts.pending.length;facts.rangeLimited=true;}}
    facts.excludedSourceCount=exclusions.size; result.facts=facts;
    return result;
  };

  D.aMaterialOptions = function (session) {
    if (!session || !belongs(session) || !ownerObject(session.owner)) return [];
    const unexcluded={...session,excludedSourceKeys:[]}, initial=D.aContextSnapshot(unexcluded).sources;
    const refs=initial.map(item=>item.ref);
    for(const asset of D.state.assets.filter(belongs)) {
      const versions=[asset.version,...(asset.revisions||[]).filter(safe).map(item=>item.version),...(asset.cloudReleases||[]).filter(safe).map(item=>item.version)];
      [...new Set(versions.filter(value=>value!=null))].forEach(version=>refs.push({kind:'asset',id:asset.id,version,workspaceId:space()}));
    }
    for(const task of scopedTasks(session.owner)) {
      (task.deliveries||[]).filter(safe).forEach(delivery=>{
        const receipt=D.eReceiptOf?.(task,delivery);if(!receipt?.received)return;
        refs.push({kind:'delivery',id:task.id,taskId:task.id,deliveryId:delivery.id,deliveryVersion:delivery.version,workspaceId:space()});
        (delivery.artifacts||[]).filter(artifact=>safe(artifact)&&receipt.materialStatus?.some(item=>item.artifactId===artifact.id&&item.status==='preserved')).forEach(artifact=>refs.push({kind:'artifact',id:task.id,taskId:task.id,deliveryId:delivery.id,deliveryVersion:delivery.version,artifactId:artifact.id,workspaceId:space()}));
      });
    }
    return uniqueRows(refs.map(ref=>D.aResolveSource(ref,session)));
  };

  D.aSuggestions = function (session) {
    const owner=session?.owner||{};
    if(owner.kind==='help')return [{label:'说明当前页面怎么用',prompt:'请依据当前页面的准确操作指南说明步骤。'},{label:'解释关键状态',prompt:'请解释这里需要区分哪些状态。'}];
    if(owner.kind==='task')return [{label:'解释协作边界',prompt:'请解释这项任务的管理与外部协作边界。'},{label:'梳理当前进展',prompt:'请梳理当前任务进展、未知项与下一步。'},{label:'检查要求变化',prompt:'请核对当前保存版、交接版和准确资料变化。'},{label:'准备说明书建议',prompt:'请基于准确上下文准备这项任务的说明书全文建议。',options:{briefMode:'full'}}];
    if(owner.kind==='case'||owner.kind==='project')return [{label:'梳理下一步',prompt:'请依据当前对象的可读记录梳理下一步，并说明来源与未知。'},{label:'建议任务拆解',prompt:'请围绕当前对象准备两项可分别核对的任务草稿。'},{label:'整理范围与约定',prompt:owner.kind==='project'?'请准备项目约定草稿。':'请准备当前Case的事项说明草稿。'}];
    return [{label:'梳理下一步',prompt:'请根据当前空间与本人待处理梳理下一步，并说明依据。'},{label:'解释产品分工',prompt:'请解释Case、项目、Task和外部Agent怎样分工。'},{label:'查找准确资料',prompt:'请列出本次可提供的准确资料和缺失项。'}];
  };

  function dateValue(question) {
    const iso=question.match(/\b(20\d{2})[-年/.](\d{1,2})[-月/.](\d{1,2})日?/);
    if(iso){const value=`${iso[1]}-${iso[2].padStart(2,'0')}-${iso[3].padStart(2,'0')}`;return Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:null;}
    if(/清空|不设|取消日期/.test(question))return '';
    if(/明天|后天|今天/.test(question)){
      const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at())).map(item=>[item.type,item.value]));
      const date=new Date(Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)+(/后天/.test(question)?2:/明天/.test(question)?1:0)));return date.toISOString().slice(0,10);
    }
    return null;
  }
  function metadataTarget(session,question) {
    const candidates=[...D.state.tasks.filter(D.homeTaskInSpace).map(item=>({kind:'task',id:item.id,item})),...D.state.cases.filter(belongs).map(item=>({kind:'case',id:item.id,item})),...D.state.projects.filter(belongs).map(item=>({kind:'project',id:item.id,item}))];
    const named=candidates.filter(entry=>(entry.item.code&&question.toLowerCase().includes(entry.item.code.toLowerCase()))||new RegExp('(^|[^A-Za-z0-9_-])'+entry.id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^A-Za-z0-9_-]|$)','i').test(question)||entry.item.title&&question.includes('「'+entry.item.title+'」'));
    if(named.length>1)return null;
    if(named.length===1){const target={kind:named[0].kind,id:named[0].id};return allowed(session,{kind:target.kind,id:target.id,taskId:target.kind==='task'?target.id:undefined},named[0].item)?target:null;}
    if(['case','project','task'].includes(session.owner.kind)){
      if(/(?:当前|这个|这项)?任务|\btask\b/i.test(question)&&session.owner.kind!=='task'||/(?:当前|这个)?项目|\bproject\b/i.test(question)&&session.owner.kind!=='project'||/case/i.test(question)&&session.owner.kind!=='case')return null;
      return clone(session.owner);
    }
    return null;
  }
  function metadataPlan(session,question) {
    const reason=question.match(/(?:原因|理由)(?:是|为|[:：])\s*([^\n]+)/)?.[1]?.trim()||'';
    const directive=question.split(/(?:原因|理由)(?:是|为|[:：])/)[0].trim();
    const intentLanguage=directive.replace(/[「“"'][^」”"']*[」”"']/g,'指定内容');
    if(!/(?:改为|改成|修改为|设置为|调整为|更名为|重命名为|修改|更新|清空|取消日期)/.test(intentLanguage)||/(?:如果|假设|考虑|建议|要不要|能否|是否|如何|怎么|可以吗|会怎样|不要|不必|无需|不需要|禁止|没有|尚未|并未|不是|不想|不能|未曾|不应|不该|勿|别(?:把|将|改|设|更新)|解释|什么影响|会发生|影响[？?]|[？?])/.test(intentLanguage))return null;
    if(!/优先级|日期|截止|到期|名称|标题|名字|更名|重命名/.test(intentLanguage))return null;
    if(!/^(?:(?:请你?|帮我|麻烦(?:你)?|现在|立即|正式)\s*)*(?:把|将|修改|更新|设置|调整|清空|取消|改名|更名|重命名)/.test(intentLanguage))return {clarify:'如果需要正式修改，请明确表达要修改的对象和新值；对现状的描述不会被当作保存指令。'};
    const target=metadataTarget(session,directive);if(!target)return {clarify:'请明确要正式修改的具体Case、项目或Task（名称/编号），以及新值；当前没有默认选取某个任务。'};
    const changes={};
    const priority=directive.match(/优先级[\s\S]{0,12}?(?:改为|改成|修改为|设置为|调整为|为|到)\s*(高|普通|正常|中|低|high|normal|low)/i);
    if(priority)changes.priority=/高|high/i.test(priority[1])?'high':/低|low/i.test(priority[1])?'low':'normal';
    if(/日期|截止|到期/.test(directive)){const due=dateValue(directive);if(due!==null)changes.due=due;}
    const title=directive.match(/(?:名称|标题|名字)[\s\S]{0,8}?(?:改为|改成|修改为|设置为|调整为)\s*[「“"']([^」”"']+)[」”"']/)||directive.match(/(?:更名为|重命名为)\s*[「“"']([^」”"']+)[」”"']/)||directive.match(/(?:名称|标题|名字)[\s\S]{0,8}?(?:改为|改成|修改为|设置为|调整为)\s*([^\n，,；;。]+)/)||directive.match(/(?:更名为|重命名为)\s*([^\n，,；;。]+)/);
    if(title)changes.title=title[1].trim();
    if(!Object.keys(changes).length)return {clarify:'请给出本次正式修改的新值；日期可用明确年月日，优先级为高/普通/低。'};
    if(target.kind==='case'&&Object.hasOwn(changes,'due')||target.kind==='project'&&Object.hasOwn(changes,'priority'))return {clarify:'这个属性不在该对象已确认的轻编辑范围内；未新增字段或改写其他对象。'};
    const baseline=D.aMetadataBaseline?.(target);if(!baseline)return {clarify:'原对象或属性基准暂不可核对，未执行修改。'};
    return {intent:{kind:'metadata',target,changes,baseline:clone(baseline),reason,explicit:true}};
  }
  function baseCandidate(session,kind,title,fields,context,target=session.owner) {
    return {kind,title,target:clone(target),fields:clone(fields),baseline:clone(D.aMetadataBaseline?.(target)||{status:context.facts?.status,caseId:context.facts?.caseId,projectId:context.facts?.projectId,version:context.facts?.savedVersion}),sourceRefs:context.sources.filter(item=>item.state==='ready').map(item=>clone(item.ref)),mode:'append',status:'pending'};
  }
  function selectedDelivery(session,context) {
    if(session.owner.kind!=='task')return null;
    const basis=context.basis||session.owner.basis;
    if(basis?.kind!=='delivery'||!basis.deliveryId||basis.deliveryVersion==null)return null;
    const task=ownerObject(session.owner),delivery=task&&D.eDeliveryOf?.(task,basis.deliveryId,basis.deliveryVersion);
    if(!delivery||!safe(delivery))return null;
    const state=D.eDeliveryState?.(task,delivery),accurate=D.eDeliveryBasis?.(task,delivery);
    return {deliveryId:delivery.id,deliveryVersion:delivery.version,handoffId:accurate?.handoff?.id||null,basisReady:!!state?.basisReady,localAssessment:accurate?.kind==='local-assessment',received:!!state?.received};
  }
  function communicationHandoff(session,context,delivery) {
    const basis=context.basis||session.owner.basis,task=ownerObject(session.owner);
    const missing=reason=>({ok:false,handoffId:null,explicit:['handoff','delivery'].includes(basis?.kind),reason});
    if(!task||session.owner.kind!=='task')return missing('请先明确要沟通的原Task。');
    let id=null;
    if(basis?.kind==='handoff'){
      if(!basis.handoffId)return missing('本次明确选择的交接尚未核定；请先选择原准确轮次，或明确返回当前有效交接。没有使用另一active委托代替。');
      id=basis.handoffId;
    }else if(basis?.kind==='delivery'){
      if(!delivery)return missing('本次明确选择的准确交付已缺失或不可读；请恢复原交付或重新明确选择，没有改用当前委托。');
      if(!delivery.handoffId)return missing(delivery.localAssessment?'本次成果使用本地核对依据，没有旧外部交接；本地意见可记录，外部沟通需另明确真实交接。':'这份准确交付的原交接关系尚未核定，未使用当前active委托补填。');
      id=delivery.handoffId;
    }else id=context.facts.activeHandoffId||null;
    const handoff=id&&D.eHandoff?.(task,id);
    if(!handoff||!safe(handoff))return missing('原准确交接当前不可读，未回退其他轮次；请恢复原来源或明确选择。');
    return {ok:true,handoffId:handoff.id,explicit:['handoff','delivery'].includes(basis?.kind),reason:''};
  }
  function readableCitations(context) {return context.sources.filter(item=>item.state==='ready'||item.state==='partial').map(item=>clone(item.ref));}
  function factSummary(context) {
    const facts=context.facts||{};
    if(!context.ok)return '原讨论对象暂不可读；当前没有使用其他对象或最新版替代。';
    if(facts.kind==='task')return `**已知记录**\n- ${facts.title}\n- 本地管理：${facts.status||'本轮未提供'}；外部最后已知：${facts.external||'本轮未提供'}。\n- 当前保存版v${facts.savedVersion??'未知'}；本次依据为${context.basisLabel}。\n- 待接收元数据${facts.pendingRemote||0}条；上次成功接收：${dateText(facts.lastReceivedAt)}。\n\n**建议**\n先处理准确来源中的待办/缺口；外部已提交、已承接、已开始、已接收与验收分别核对。任务完成仍不自动证明Case/目标结果。`;
    if(['case','project','space'].includes(facts.kind))return `**已知记录**\n- ${facts.title}\n- 本次可读${facts.rangeLimited?'且未排除的':''}归属任务：${facts.totalTasks==null?'暂不可得':facts.totalTasks}项；其中已完成${facts.doneTasks==null?'暂不可得':facts.doneTasks}项。\n- 待外发${facts.readyTasks==null?'暂不可得':facts.readyTasks}项，外部协作中${facts.collaborating==null?'暂不可得':facts.collaborating}项。\n- 当前可见待处理${facts.pendingCount||0}条。${facts.pending?.length?'\n'+facts.pending.map((item,index)=>`${index+1}. ${item.title}：${item.detail}（${item.urgency}）`).join('\n'):''}${facts.decisions?.length?'\n- 当前有效决定：'+facts.decisions.map(item=>item.title+' v'+item.version).join('；')+'。':''}${facts.result?'\n- 当前结果摘要：'+(facts.result.text||'尚无可核对摘要')+(facts.result.warning?'（'+facts.result.warning+'）':'')+'。':''}\n\n**建议**\n按实际待谁处理、来源和紧急原因安排下一步；已读/稍后不等于业务解决，任务完成比例不替代经营结果。`;
    return '**已知范围**\n'+context.label+'；'+context.basisLabel+'。\n\n'+(context.body||'当前没有可核对的完整正文，不能凭摘要补造内容。');
  }

  D.aBuildReply = function (session,prompt,run={}) {
    const question=text(prompt).trim(),context={sources:[],missing:[],facts:{},...clone(run.context||D.aContextSnapshot(session))};
    const reply={text:'',citations:readableCitations(context),candidates:[],intents:[],readLog:context.sources.map(item=>({kind:'read',label:item.label,state:item.state,range:item.range,sourceRef:clone(item.ref),at:run.at||at(),note:item.reason||'读取本次获准的准确本地来源。'}))};
    const provide=source=>{if(!source||!['ready','partial'].includes(source.state))return;const key=sourceKey(source.ref);if(!reply.citations.some(ref=>sourceKey(ref)===key))reply.citations.push(clone(source.ref));if(!reply.readLog.some(item=>sourceKey(item.sourceRef)===key))reply.readLog.push({kind:'read',label:source.label,state:source.state,range:source.range,sourceRef:clone(source.ref),at:run.at||at(),note:source.reason||'本次明确请求使用的准确来源。'});};
    const finish = value => {
      reply.text=value+(context.missing.length?'\n\n**未知/缺失**\n'+context.missing.map(item=>'- '+item).join('\n'):'')+'\n\n以上基于本地示例与有限规则模拟，未调用真实Pi、模型或外部服务；实际业务结果以原入口回执为准。';
      return reply;
    };
    if(!context.ok)return finish('原对象或空间当前暂不可读。可以保留问题，恢复准确来源后继续；没有改用其他对象回答。');
    if(session.owner.kind==='help') {
      const guideResult=D.helpReply?.(question,session.owner.id,session.owner.guideId);
      if(!guideResult)return finish('当前操作指南读取不可用，问题已保留。');
      const refs=(guideResult.citations||[]).map(item=>({kind:'guide',id:item.id,version:session.owner.guideId===item.id&&session.owner.guideVersion?session.owner.guideVersion:item.version}));
      const sources=refs.map(ref=>D.aResolveSource(ref,session));reply.citations=sources.filter(item=>item.state==='ready').map(item=>item.ref);reply.readLog=sources.map(item=>({kind:'read',label:item.label,state:item.state,range:item.range,sourceRef:item.ref,at:run.at||at()}));
      if(session.owner.guideVersion){const exact=sources.find(item=>item.state==='ready');return finish(exact?exact.body:'原指南准确版本暂不可读，未换成当前指南。');}
      return finish(guideResult.text);
    }
    const clauses=question.split(/[；;\n]+(?=\s*(?:请|帮我|把|将|修改|更新|设置|调整|清空|取消|改名|更名|重命名))/).map(item=>item.trim()).filter(Boolean),plans=clauses.map(item=>metadataPlan(session,item)).filter(Boolean);
    const metadata=plans.length?plans:[metadataPlan(session,question)].filter(Boolean);
    if(metadata.length){
      const unclear=metadata.find(item=>item.clarify);if(unclear)return finish(unclear.clarify);
      const merged=new Map();
      for(const plan of metadata){const intent=plan.intent,key=intent.target.kind+':'+intent.target.id,old=merged.get(key);if(!old){merged.set(key,clone(intent));continue;}for(const [field,value]of Object.entries(intent.changes)){if(Object.hasOwn(old.changes,field)&&old.changes[field]!==value)return finish('同一对象的同一属性出现了不同新值，请先明确最终值；本次没有采用后一句覆盖前一句。');old.changes[field]=value;}if(intent.reason&&intent.reason!==old.reason)old.reason=[old.reason,intent.reason].filter(Boolean).join('；');}
      reply.intents.push(...merged.values());return finish(`已识别${reply.intents.length}项针对明确对象与新值的正式轻属性修改请求。将经原业务保存服务核对范围、基准、结束/原因规则并逐项返回前后值；这段文字本身不冒充保存成功。`);
    }
    const isQuestion=/[？?]|为什么|如何|怎么|能否|是否|什么意思|是什么|区别|解释/.test(question);
    const wantsPreparation=!isQuestion&&/准备|起草|拟一|生成|写一|编写|补齐|完善|改进|检查整稿|核对整稿|审查整稿|拆解|拆分/.test(question)&&!/如果|假设|要不要/.test(question);
    if(session.owner.kind==='task'&&(run.options?.briefMode||wantsPreparation&&/说明书|全文|选段|这段|整稿|验收标准/.test(question))) {
      if(['handoff','delivery'].includes(session.owner.basis?.kind)&&!run.options?.briefMode)return finish('当前对话依据准确交接或交付。请先明确是原要求内补交/澄清，还是要修订当前本地说明书；修订可从本地说明书的全文/选段/整稿检查入口明确开始，原交接不会被改写。');
      const mode=run.options?.briefMode||(/选段|这段/.test(question)?'selection':/检查|审查|核对整稿/.test(question)?'check':'full');
      const prepared=D.aPrepareBrief?.(session,{mode,selection:run.options?.selection,instruction:question});
      if(!prepared?.ok)return finish(prepared?.error||'说明书候选准备暂不可用，原稿和保存版保留。');
      if(prepared.candidate)reply.candidates.push(prepared.candidate);
      (prepared.providedSources||[]).forEach(provide);
      return finish(`已准备${mode==='selection'?'准确选段':mode==='check'?'整稿检查':'全文'}候选，保留本次问题和原基准。${prepared.providedSources?.length?'本次候选实际依据：'+prepared.providedSources.map(item=>item.label).join('；')+'。':''}可先阅读、追问或修改后采用；采用只进入原B编辑稿，明确保存后才成为新版本，尚未外发。`);
    }
    if(wantsPreparation&&/审阅任务|审查任务|外部审阅/.test(question)&&session.owner.kind==='task') {
      const delivery=selectedDelivery(session,context);if(!delivery)return finish('请先明确要审阅的准确交付ID和版本，或从该交付的阅读入口进入；未默认取最后一份成果。');
      reply.candidates.push(baseCandidate(session,'review-draft','准备外部专业审阅Task草稿',delivery,context));
      return finish('可以准备关联这份准确交付的审阅任务草稿。专业工作由外部Agent、服务或人工完成；原交付和本Task验收结论不会因此自动改变。');
    }
    if(wantsPreparation&&/澄清|补交|补充意见|验收意见|缺口/.test(question)&&session.owner.kind==='task') {
      const delivery=selectedDelivery(session,context),communication=communicationHandoff(session,context,delivery),handoffId=communication.handoffId;
      const supplement=/补交|补充意见|验收意见|缺口/.test(question);
      if(supplement&&!delivery)return finish('请先选择需要补充的准确交付及版本，缺口沿原要求记录，不默认取最后一份交付。');
      const localReviewOnly=supplement&&delivery?.localAssessment&&delivery.basisReady&&delivery.received;
      const externalRequest=/发送|发出|传达|催交|外部补交|补交请求|补交要求|向(?:对方|外部)|让(?:对方|外部).*补交|要求(?:对方|外部).*补交/.test(question);
      if(!communication.ok&&(!localReviewOnly||externalRequest))return finish(localReviewOnly?'这份成果按冻结的本地核对依据验收，没有旧外部交接。可以先准备本地验收意见；向外部发送补交或澄清须先明确真实交接，不能把本地核对补造成此前已外发。':communication.reason);
      reply.candidates.push(baseCandidate(session,supplement?'e-supplement':'e-clarification',localReviewOnly?'本地验收补充意见草稿':supplement?'原要求内补充意见草稿':'协作澄清草稿',{text:question,reason:question,handoffId,...(delivery||{}),...(localReviewOnly?{localReviewOnly:true}:{})},context));
      if(localReviewOnly)return finish('已按这份交付冻结的本地核对依据准备本地验收/补充意见。采用只预填原验收确认，发送选项不勾；没有声称此前外发、对方采用、自动发送补交或已通过验收。');
      return finish('已准备沿准确原要求的沟通/意见草稿。请核对缺口、对象和影响；正式登记与发送仍用E原入口，未自动验收、发出或重开业务。');
    }
    if(wantsPreparation&&(session.owner.kind==='case'||session.owner.kind==='project')&&/反馈|观察|决定|决策|事项说明|背景|预期|范围|节点|里程碑|约定/.test(question)&&!/任务|拆解|拆分/.test(question)) {
      const facts=context.facts||{},project=session.owner.kind==='project';
      let kind,fields,title;
      if(project&&/约定/.test(question)){kind='project-agreement';fields={text:`# 项目约定草稿\n\n${question}\n\n范围：${facts.description||'待确认'}\n预期交付：${facts.expected||'待确认'}\n\n请补明确切责任、例外和验收口径。`,reason:'依据当前讨论准备，待确认保存'};title='项目约定候选';}
      else if(project&&/节点|里程碑/.test(question)){kind='project-milestone';fields={title:question.match(/[「“]([^」”]+)[」”]/)?.[1]||'核对交付范围与验收条件',note:question,due:dateValue(question)||''};title='关键节点候选';}
      else if(!project&&/反馈|观察/.test(question)){kind='case-feedback';fields={text:question,source:'Pi管理辅助 · 有限模拟'};title='Case反馈草稿';}
      else if(!project&&/决定|决策/.test(question)){kind='case-decision';fields={title:question.match(/[「“]([^」”]+)[」”]/)?.[1]||'待确认：'+question.slice(0,64),reason:question};title='Case决定草稿';}
      else {kind=project?'project-edit':'case-edit';fields={description:(facts.description?facts.description+'\n\n':'')+'待核对补充：'+question,expected:facts.expected||''};title=project?'项目说明草稿':'Case事项说明草稿';}
      reply.candidates.push(baseCandidate(session,kind,title,fields,context));
      return finish('已准备带当前上下文的内容候选。采用后预填原业务表单并保留已有输入；正式保存由原入口完成，这次回复没有新增正式记录。');
    }
    if(wantsPreparation&&/任务|拆解|拆分|分析|制定战略|战略方案|预测|业务报告|数据报告|专业审查/.test(question)) {
      const object=ownerObject(session.owner);let caseId=session.owner.kind==='case'?session.owner.id:object?.caseId||null,projectId=session.owner.kind==='project'?session.owner.id:session.owner.kind==='task'?object?.projectId||null:null,candidateTarget=clone(session.owner),caseNote='';
      if(session.owner.kind==='space'){
        const named=D.state.cases.filter(item=>belongs(item)&&safe(item)&&(question.includes(item.title)||item.code&&question.toLowerCase().includes(item.code.toLowerCase())));
        if(named.length>1)return finish('本次提到了多个Case，请先明确各任务归属哪一个Case；未默认采用第一项。');
        const chosen=named[0]||context.facts.recommendedCase&&D.cCase?.(context.facts.recommendedCase.id);
        if(!chosen||!safe(chosen))return finish('请先明确已有Case，或从新建Case入口记录这件事项后继续；当前仍可讨论需求，不会默认建立杂项Case或选第一项Task。');
        caseId=chosen.id;candidateTarget={kind:'case',id:chosen.id,purpose:'management'};caseNote=named[0]?`按本次明确提到的Case「${chosen.title}」预填。`:`按首页已显示的推荐Case「${chosen.title}」准备候选，正式保存前可核对或改选。`;
        provide(D.aResolveSource({kind:'case',id:chosen.id,workspaceId:space()},session));
      }
      const count=/两|2|拆解|拆分/.test(question)?2:1;
      const labels=count===2?['整理准确资料与待确认问题','完成约定成果并注明证据与限制']:['围绕'+(context.facts.title||'本次需求')+'完成外部成果'];
      labels.forEach((label,index)=>{
        const body=`# 背景与目的\n\n${question}\n\n当前对象：${context.facts.title||'尚未指定'}。\n\n# 预期交付\n\n${label}；说明已做、未做、证据与适用限制。\n\n# 范围与约束\n\n使用明确提供的准确材料，不直接扩大业务范围或执行经营动作。\n\n# 验收依据\n\n由负责人核对成果与原要求、来源和限制；缺失信息保留待确认。`;
        const candidate=baseCandidate(session,'task-draft',(count>1?`${index+1}. `:'')+label,{title:label,initialBody:body,summary:question,caseId,projectId,...(session.owner.kind==='task'&&object?.status==='done'?{followupOf:session.owner.id}:{})},context,candidateTarget);
        if(session.owner.kind==='space')candidate.sourceRefs.push({kind:'case',id:caseId,workspaceId:space()});
        reply.candidates.push(candidate);
      });
      return finish(`已准备${count}项可分别核对的Task候选。${caseNote}${caseId?'沿已有Case，项目仍可选。':'正式保存前需明确选择或轻建Case，当前仅保草稿。'}每项可独立采用、修改、保存，外发仍需明确交接。实际分析、战略制定或专业产出由外部执行者完成。`);
    }
    if(!isQuestion&&/发送|外发|派发|停止外部|请求停止|本地终止|验收通过|不予通过|结束项目|结束case|关闭case/i.test(question)) {
      let action=/本地终止/.test(question)?'e-local-end':/停止外部|请求停止/.test(question)?'e-stop':/验收通过|不予通过/.test(question)?'e-review':/结束项目/.test(question)?'complete-project':/结束case|关闭case/i.test(question)?'close-case':'e-dispatch';
      const valid=action==='complete-project'?session.owner.kind==='project':action==='close-case'?session.owner.kind==='case':session.owner.kind==='task';
      const delivery=selectedDelivery(session,context);
      if(!valid)return finish('请先明确相应业务对象，再使用其原确认入口；当前没有执行或更改其他对象。');
      if(action==='e-review'&&!delivery)return finish('请先选择准确交付及版本再进入验收；没有默认最后一份或自动给出通过结论。');
      let params={};
      if(action==='e-review')params=delivery;
      if(action==='e-stop'){
        const communication=communicationHandoff(session,context,delivery);if(!communication.ok)return finish(communication.reason);
        params={...(delivery||{}),handoffId:communication.handoffId};
      }
      if(action==='e-dispatch'){
        const basis=context.basis||session.owner.basis;
        if(['handoff','delivery'].includes(basis?.kind)&&!communicationHandoff(session,context,delivery).ok)return finish('当前明确选择的原轮或交付没有可用外部交接。请先明确要按本地当前保存要求创建新交接，还是恢复原轮继续沟通；没有自动选择active委托或新建外发。');
      }
      reply.intents.push({kind:'business',target:clone(session.owner),action,params,label:action==='e-dispatch'?'核对本地当前要求并打开新交接确认':'打开原业务确认 · 不自动提交'});
      if(action==='e-dispatch')return finish('已提供原外发确认入口，按本地当前保存要求与明确选材核对新交接；未把原轮或active交接作为本次要求，也未自动发送。若需原轮补发或变更，请选择相应准确协作入口。');
      return finish('这项操作需要原业务的明确确认。已提供准确入口供你核对对象、要求和影响；未因对话、关闭面板或生成完成自动发出、验收、停止或结束。');
    }
    if(/资料|来源|引用|材料|读了什么|发给模型/.test(question)&&!/变化|新版|版本/.test(question))return finish('**本次范围**\n'+context.label+'；'+context.basisLabel+'。\n\n'+context.sources.map(item=>`- ${item.label}：${({ready:'准确可读',partial:'只有部分内容',missing:'准确内容缺失',foreign:'不在可读范围',unreadable:'本次读取失败','not-received':'尚未接收'})[item.state]}，${({full:'全文',excerpt:'节选',summary:'摘要',metadata:'仅元数据'})[item.range]||item.range}。`).join('\n')+`\n\n已排除${context.facts.excludedSourceCount||0}项来源。临时材料只供本会话，选择不会自动改Task引用、知识版本或云权限；本演示没有向真实提供方发送内容。`);
    if(/变化|新版|版本|变更|过期/.test(question)) {
      const changes=context.sources.filter(item=>item.currentVersion&&Number(item.currentVersion)>Number(item.ref.version)).map(item=>`- ${item.label}：所选v${item.ref.version}，当前已知有v${item.currentVersion}；本次未升级引用。`);
      if(context.facts.kind==='task')changes.unshift(`- 本地保存版v${context.facts.savedVersion??'未知'}；本次讨论${context.basisLabel}；对方确认采用版${context.facts.adoptedVersion==null?'尚无准确确认':'v'+context.facts.adoptedVersion}。`);
      return finish('**已知变化**\n'+(changes.length?changes.join('\n'):'当前可读引用中未发现可核实的新版差异；这不证明全部材料或远端从未变化。')+'\n\n**影响待判断**\n可读新版不自动成为原Task/外部要求。请比较实际正文与引用，再决定是否准备修订草稿并重新交接；历史原版与原采用关系保留。');
    }
    if(/解释|区别|边界|是什么|什么意思|如何|怎么|为什么/.test(question)) {
      if(/关闭|停止|取消/.test(question))return finish('关闭助手面板只隐藏本次对话，明确停止才请求取消本次辅助。停止中、已停止和未知按真实回执分开；已经完成的保存不会自动回滚。外部Task独立运行，请求外部停止仍走E的原委托与确认，不能用关闭本地应用代替。');
      if(/编辑稿|保存|采用|说明书/.test(question))return finish('编辑稿是可继续修改的个人未提交内容；准确保存版由明确保存形成。建议采用只进入原编辑稿，不自动保存、交接或外发。已交接的正文/资料保持当时快照，对方采用新要求需另有准确确认。\n\n本次讨论依据：'+context.basisLabel+'。');
      return finish('Case组织要解决的事项，项目是可选的工作组织层，Task管理明确要求、交接、进展、交付与验收。Pi在已有授权内辅助理解、查找资料和准备管理内容，实际业务任务由外部Agent、服务或人工执行。\n\n'+factSummary(context));
    }
    if(/你好|您好|hello|^hi\b/i.test(question))return finish(`可以围绕${context.label}自由提问、澄清要求、查看准确来源或准备管理草稿。普通问题会正常回答；只有明确要求准备内容时才产生候选。`);
    if(/继续|具体一点|展开|再说明|然后呢/.test(question))return finish('接着前一轮的管理讨论，以下重新基于本次可读记录整理，不重放前次业务操作或把旧回复当当前事实。\n\n'+factSummary(context));
    return finish(factSummary(context)+'\n\n如果你希望落成内容，可以直接说明要准备说明书、反馈、约定或Task草稿；若只是讨论，可继续追问，不需要先创建任务或填完整表单。');
  };
})(window.Demo);
