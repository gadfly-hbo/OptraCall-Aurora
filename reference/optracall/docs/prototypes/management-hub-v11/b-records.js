(function (D) {
  'use strict';
  const h=D.h,clone=value=>value==null?value:structuredClone(value),text=(data,key)=>String(data.get(key)??''),str=(data,key)=>text(data,key).trim();
  const uid=prefix=>D.tUid(prefix),at=()=>D.tNow(),hidden=(name,value)=>`<input type="hidden" name="${h(name)}" value="${h(value??'')}">`;
  const field=(name,label,value='',rows=0,hint='')=>`<div class="field"><label for="b-${h(name)}">${h(label)}</label>${rows?`<textarea id="b-${h(name)}" name="${h(name)}" rows="${rows}">${h(value)}</textarea>`:`<input id="b-${h(name)}" name="${h(name)}" value="${h(value)}" maxlength="240">`}${hint?`<p class="form-hint">${h(hint)}</p>`:''}</div>`;
  const currentVersion=t=>Number(D.bVersion(t)?.version??t.briefVersion);
  function fail(t,message){D.ui.briefError={taskId:t?.id||null,message};D.error(message);return {ok:false,error:message};}
  function task(id){const t=D.bTask(id);if(!t)fail(null,'原任务暂不可读，没有打开其他任务或新版代替。');return t;}
  function draft(t,create=true){const d=D.bDraft(t,create);if(d&&(d.taskId!==t.id||!D.inHomeWorkspace(d))){fail(t,'原编辑稿身份或空间待核对，未展开或改写其他来源。');return null;}return d;}
  function capture(t,form){
    const editor=form||document.querySelector('form[data-form="b-save"]');
    if(editor&&String(editor.querySelector('[name=taskId]')?.value)===String(t.id))return D.bCaptureEditor(editor);
    return draft(t,false);
  }
  function canEdit(t){if(!D.bCanEdit(t)){fail(t,'当前任务或父级已结束、暂不可读，或当前正文缺失。历史仍可读；恢复来源后再编辑新要求。');return false;}return true;}
  function identities(t,d,extra={}){return hidden('taskId',t.id)+hidden('baseVersion',d.baseVersion)+hidden('draftRevision',d.revision)+Object.entries(extra).map(([key,value])=>hidden(key,value)).join('');}
  D.bEditorIdentity=(t,d)=>identities(t,d,{operationId:uid('brief-save')});
  function guard(data,{editable=true,requireCurrent=false}={}){
    const t=task(str(data,'taskId'));if(!t)return null;if(editable&&!canEdit(t))return null;
    const d=draft(t,false);if(!d)return fail(t,'原编辑稿已不存在。没有创建替代稿覆盖本次输入。'),null;
    if(Number(data.get('baseVersion'))!==Number(d.baseVersion)||Number(data.get('draftRevision'))!==Number(d.revision))return fail(t,'编辑稿或基准已变化。本次输入与原稿继续保留，请重新核对，未覆盖后来修改。'),null;
    if(data.get('currentVersion')!==null&&data.get('currentVersion')!==''&&Number(data.get('currentVersion'))!==currentVersion(t))return fail(t,'当前保存版已变化，原稿与新保存版均保留，请重新打开后确认。'),null;
    if(requireCurrent&&Number(d.baseVersion)!==currentVersion(t))return fail(t,'当前保存版与编辑稿基准不一致，请先明确处理基准变化。'),null;
    return {t,d};
  }
  function persist(){D.persistPersonal?.();}
  function enter(t,{render=true}={}){D.ui.briefEditingTask=t.id;D.ui.taskTab='brief';D.ui.briefError=null;persist();if(render)D.render();}
  function refs(t,record,editable=false){return D.bReferenceHTML?D.bReferenceHTML(t,record,{editable}):'<p class="form-hint">准确资料阅读器正在加载，原引用仍保留。</p>';}
  const metadata=record=>`<p class="small muted">保存人：${h(record.actor||'原记录未提供')} · ${h(record.at?D.tTime(record.at):record.legacyDate?'原日期：'+record.legacyDate+'（准确时间未知）':'原记录未提供准确时间')}</p><p class="small muted">修改说明：${h(record.reason||'未记录')} · 内容提供者：${h(record.providedBy||'未记录')}</p>${record.legacyReason?`<p class="form-hint">旧系统说明 · 归属未核定：${h(record.legacyReason)}</p>`:''}`;
  function exact(t,version){const state=D.bVersionState(t,Number(version));return state?.status==='ready'&&typeof state.record?.body==='string'?state.record:null;}
  function versionHTML(t,record,{actions=true}={}){
    const used=D.bUsedBy(t,record.version)||[];
    return `<div class="row gap"><span class="badge badge-purple">保存版 v${h(record.version)}</span>${Number(record.version)===currentVersion(t)?'<span class="badge badge-gray">当前保存版</span>':''}</div>${metadata(record)}${used.length?`<p class="form-hint">已知采用：${used.map(item=>h(item.label||item.kind)).join('、')}。旧交接要求不会被当前修订追改。</p>`:''}<article class="b-document">${D.bMarkdown(record.body,{prefix:'b-version-'+t.id+'-'+record.version})}</article><section class="card"><div class="card-header"><h3 class="card-title">当时的准确参考资料</h3></div><div class="card-body">${refs(t,record)}</div></section>${actions&&D.bCanEdit(t)?`<button type="button" class="btn btn-secondary" data-action="b-restore" data-id="${h(t.id)}" data-version="${h(record.version)}">将 v${h(record.version)} 回填到编辑稿</button><p class="form-hint">只准备未保存编辑稿，不倒拨版本，也不改已交接内容。</p>`:''}`;
  }
  D.actions['b-edit']=el=>{const t=task(el.dataset.id);if(!t||!canEdit(t))return;capture(t);const d=draft(t);if(!d)return fail(t,'当前准确正文暂不可读，未创建空正文代替。');enter(t);};
  D.actions['b-cancel-edit']=el=>{const t=task(el.dataset.id);if(!t)return;capture(t);D.ui.briefEditingTask=null;D.ui.briefError=null;persist();D.render();D.toast('已退出编辑，未提交稿继续保留。');};
  D.forms['b-save']=(data,form)=>{
    const ctx=guard(data);if(!ctx)return;
    const {t}=ctx;if(D.ui.briefEditingTask!==t.id)return fail(t,'这个任务当前不在编辑状态，旧表单没有写入其他任务。');
    const d=capture(t,form)||draft(t,false);if(!d)return fail(t,'编辑稿未就绪，原保存版保持不变。');
    const result=D.bCommit(t,d,{operationId:str(data,'operationId'),baseVersion:d.baseVersion,revision:d.revision});
    if(result?.unchanged){fail(t,'正文与准确引用没有变化，未产生新版本。编辑稿与修改说明继续保留。');return;}
    if(!result?.ok){fail(t,result?.error||'保存未完成，正文与准确引用均未部分更新，编辑稿继续保留。');if(Number(d.baseVersion)!==currentVersion(t))D.bOpenConflict(t);return;}
    D.ui.briefEditingTask=null;D.ui.briefError=null;persist();D.render();D.toast(result.duplicate?'本次保存已处理，未重复生成版本。':`已保存说明书 v${result.record?.version||t.briefVersion}，外部交接保持原要求。`);
  };
  D.actions['b-save']=el=>{const form=document.querySelector('form[data-form="b-save"]');if(!form||form.querySelector('[name=taskId]')?.value!==el.dataset.id)return fail(task(el.dataset.id),'请先打开此任务的编辑稿。');form.requestSubmit();};
  D.actions['b-discard-draft']=el=>{
    const t=task(el.dataset.id);if(!t)return;capture(t);const d=draft(t,false);if(!d)return D.toast('此任务没有未提交编辑稿。');
    D.openModal({title:'明确丢弃编辑稿',description:'仅丢弃这份未提交编辑稿，保存版、交接与历史保持原样。',form:'b-discard-draft',submitLabel:'确认丢弃未提交稿',body:identities(t,d)+`<div class="callout callout-amber">${D.bDirty(t)?'这份编辑稿包含未保存修改。':'这份编辑稿没有正文或引用变化。'}确认后不能通过草稿恢复找回。</div>`});
  };
  D.forms['b-discard-draft']=data=>{const ctx=guard(data,{editable:false});if(!ctx)return;D.bDiscardDraft(ctx.t);D.ui.briefEditingTask=null;D.ui.briefError=null;D.closeModal();persist();D.render();D.toast('已明确丢弃未提交编辑稿，保存版未变。');};
  function backups(t){D.state.personal??={};D.state.personal.briefDraftBackups??={};return D.state.personal.briefDraftBackups[t.id]??=[];}
  function keepDraft(t,d,reason){const saved={id:uid('brief-draft-backup'),taskId:t.id,at:at(),reason,draft:clone(d)};backups(t).unshift(saved);persist();return saved;}
  D.actions['b-draft-backup']=el=>{
    const t=task(el.dataset.id);if(!t)return;const backup=backups(t).find(item=>item.id===el.dataset.backup);if(!backup)return fail(t,'原稿副本暂不可读，未用其他稿代替。');
    const d=backup.draft;if(!D.inHomeWorkspace(backup)||!D.inHomeWorkspace(d)||typeof d.body!=='string')return fail(t,'原稿副本的准确来源暂不可读，未展开其他空间内容。');D.showDetail('保留的原编辑稿',`<p class="callout">${h(backup.reason)} · 保留于 ${h(D.tTime(backup.at))}。这不是保存版本，也未交接。</p><p class="small muted">原基准 v${h(d.baseVersion)} · 草稿修订 ${h(d.revision)}</p><pre class="doc-copy">${h(d.body)}</pre>${refs(t,d)}`);
  };
  D.actions['b-import']=el=>{
    const t=task(el.dataset.id);if(!t||!canEdit(t))return;capture(t);const d=draft(t);if(!d)return fail(t,'原准确正文暂不可读，不能用空稿替代。');const dirty=D.bDirty(t);
    D.openModal({title:'导入外部全文到编辑稿',description:'可粘贴人工或外部 Agent 提供的 Markdown 全文，原文原样进入同一编辑稿。资料名称、链接与版本声明不自动绑定为可信引用。',form:'b-import',wide:true,submitLabel:'导入到编辑稿 · 不保存',body:identities(t,d,{currentVersion:currentVersion(t)})+field('body','外部说明书全文','',16)+field('providedBy','外部内容提供者 · 可选','',0,'与实际保存人分别记录，不影响执行者或授权。')+(dirty?'<label class="checkbox-row"><input type="checkbox" name="replaceDraft" value="yes" required><span>以导入全文替换当前编辑稿正文，原编辑稿保留可读副本。</span></label>':'<p class="form-hint">导入后可继续修改，明确点击保存才生成版本。</p>')});
  };
  D.forms['b-import']=data=>{
    const ctx=guard(data);if(!ctx)return;const {t,d}=ctx,body=text(data,'body');if(!body.trim())return fail(t,'请粘贴外部全文；若要明确清空正文，请在编辑稿中操作。');
    if(D.bDirty(t)&&!data.get('replaceDraft'))return fail(t,'原稿含未保存修改，请明确确认替换；原稿仍保留。');
    const backup=D.bDirty(t)?keepDraft(t,d,'导入外部全文前保留的原稿'):null;
    const updated=D.bUpdateDraft(t,{body,providedBy:str(data,'providedBy'),source:'import'},{expectedRevision:d.revision});
    if(!updated||updated.ok===false)return fail(t,updated?.error||'编辑稿已有变化，导入全文未覆盖后来修改。');
    D.closeModal();enter(t);D.toast('全文已进入编辑稿，原保存版与准确引用未改变。');if(backup)D.ui.briefLastBackup={taskId:t.id,id:backup.id};
  };
  function historyHTML(t,limit){
    const versions=D.bVersions(t),rows=limit?versions.slice(0,limit):versions,oldDrafts=backups(t);
    return `<p class="small muted">${rows.length} / ${versions.length} 个保存版本；修改说明属于该次新保存，未知旧信息不补造。</p><div class="stack">${rows.map(record=>{const state=D.bVersionState(t,record.version);return `<section class="card"><div class="card-header"><button class="text-link" data-action="b-version" data-id="${h(t.id)}" data-version="${h(record.version)}">说明书 v${h(record.version)}${Number(record.version)===currentVersion(t)?' · 当前保存版':''}</button><span class="small muted">${h((D.bUsedBy(t,record.version)||[]).map(x=>x.label).join('、')||'未记录采用位置')}</span></div><div class="card-body">${state.status==='foreign'?'<p class="callout callout-amber">此准确版不在可读空间，未展开内容或元数据。</p>':metadata(record)}${state.status!=='ready'?`<p class="form-hint">${h(state.reason||'此版本准确正文暂不可读。')}</p>`:''}</div></section>`;}).join('')||'<p>没有可读保存版本。</p>'}</div>${limit&&versions.length>limit?`<button type="button" class="btn btn-secondary" data-action="b-more-versions" data-id="${h(t.id)}">继续加载版本</button>`:''}${oldDrafts.length?`<section class="card"><div class="card-header"><h3 class="card-title">明确保留的原稿副本</h3><span class="small muted">未保存稿</span></div><div class="card-body stack">${oldDrafts.map(item=>`<button type="button" class="text-link" data-action="b-draft-backup" data-id="${h(t.id)}" data-backup="${h(item.id)}">${h(item.reason)} · ${h(D.tTime(item.at))}</button>`).join('')}</div></section>`:''}`;
  }
  D.actions['b-history']=el=>{const t=task(el.dataset.id);if(!t)return;capture(t);D.showDetail('说明书保存版本 · '+t.title,historyHTML(t));};
  D.actions['b-more-versions']=el=>{const t=task(el.dataset.id);if(!t)return;capture(t);D.ui.briefVersionLimit=(D.ui.briefVersionLimit||5)+5;D.render();};
  D.actions['b-version']=el=>{
    const t=task(el.dataset.id);if(!t)return;capture(t);const state=D.bVersionState(t,Number(el.dataset.version));
    if(state.status!=='ready'||typeof state.record?.body!=='string')return D.showDetail('说明书准确版暂不可读',`<p class="callout callout-amber">${h(state.reason||'此版本正文未保存，没有使用最新版代替。')}</p><p class="small muted">准确版本 v${h(el.dataset.version)}；原版本与引用身份保持不变。</p>${state.record&&state.status!=='foreign'?`${metadata(state.record)}${refs(t,state.record)}`:''}`);
    D.showDetail('说明书 · 准确 v'+state.record.version,versionHTML(t,state.record));
  };
  D.actions['b-compare']=el=>{
    const t=task(el.dataset.id);if(!t)return;capture(t);const versions=D.bVersions(t);if(!versions.length)return fail(t,'没有可比较的保存版本。');const right=Number(el.dataset.right||versions[0].version),left=Number(el.dataset.left||versions[1]?.version||right);
    const options=selected=>versions.map(v=>`<option value="${h(v.version)}" ${Number(v.version)===selected?'selected':''}>保存版 v${h(v.version)}${D.bVersionState(t,v.version).status==='ready'?'':' · 正文暂不可读'}</option>`).join('');
    D.openModal({title:'比较两个保存版本',description:'只比较准确保存版的正文与引用，不把未保存编辑稿或当前资料补入旧版。',form:'b-compare',submitLabel:'查看差异',body:hidden('taskId',t.id)+`<div class="form-grid"><div class="field"><label for="b-leftVersion">较早版本</label><select id="b-leftVersion" name="leftVersion">${options(left)}</select></div><div class="field"><label for="b-rightVersion">对照版本</label><select id="b-rightVersion" name="rightVersion">${options(right)}</select></div></div>`});
  };
  D.forms['b-compare']=data=>{const t=task(str(data,'taskId'));if(!t)return;const a=exact(t,data.get('leftVersion')),b=exact(t,data.get('rightVersion'));if(!a||!b)return fail(t,'所选准确版本正文不可读，未用其他版比较。');D.closeModal();D.showDetail(`说明书差异 · v${a.version} → v${b.version}`,`<p class="form-hint">比较准确保存版，全文与引用分别保留；无变化不产生新版本。</p>${D.bDiff(a,b)}`);};
  function draftSnapshot(record){return {body:record.body,contextRefs:clone(record.contextRefs||[]),projectAgreementRef:clone(record.projectAgreementRef??null),decisionRef:clone(record.decisionRef??null),inputRefs:clone(record.inputRefs||[]),providedBy:record.providedBy||''};}
  D.actions['b-restore']=el=>{
    const t=task(el.dataset.id);if(!t||!canEdit(t))return;capture(t);const record=exact(t,el.dataset.version);if(!record)return fail(t,'目标旧版准确正文不可读，未回填其他版本。');const d=draft(t);if(!d)return fail(t,'当前准确编辑稿不可读，旧版未覆盖它。');
    const dirty=D.bDirty(t),current=currentVersion(t);
    D.openModal({title:`将保存版 v${record.version} 回填到编辑稿`,description:'旧保存版与采用位置保持不变。回填后仍需编辑核对，再明确保存成新序号。',form:'b-restore',wide:true,submitLabel:dirty?'保留原稿副本并回填':'回填到编辑稿 · 不保存',body:identities(t,d,{version:record.version,currentVersion:current})+`<div class="callout callout-purple">目标：准确 v${h(record.version)} → 未保存编辑稿；当前保存版仍为 v${h(current)}。</div>${dirty?`<details open><summary>当前未保存原稿 · 将完整保留副本</summary><pre class="doc-copy">${h(d.body)}</pre></details><label class="checkbox-row"><input type="checkbox" name="replaceDraft" value="yes" required><span>已核对目标版本，明确保留原稿副本并以 v${h(record.version)} 的正文与准确资料回填编辑稿。</span></label>`:''}<details><summary>预览目标保存版 v${h(record.version)}</summary>${versionHTML(t,record,{actions:false})}</details>`});
  };
  D.forms['b-restore']=data=>{
    const ctx=guard(data);if(!ctx)return;const {t,d}=ctx,record=exact(t,data.get('version'));if(!record)return fail(t,'目标准确旧版正文已不可读，原编辑稿保留。');
    if(D.bDirty(t)&&!data.get('replaceDraft'))return fail(t,'原稿含未保存修改。请明确核对目标并确认保留原稿副本，尚未覆盖。');
    const backup=D.bDirty(t)?keepDraft(t,d,'回填保存版 v'+record.version+' 前保留的原稿'):null;
    const updated=D.bUpdateDraft(t,{...draftSnapshot(record),baseVersion:currentVersion(t),reason:'',source:'restore-v'+record.version,conflict:null},{expectedRevision:d.revision});
    if(!updated||updated.ok===false)return fail(t,updated?.error||'编辑稿已有变化，旧版未覆盖后来输入。');
    if(backup)D.ui.briefLastBackup={taskId:t.id,id:backup.id};D.closeModal();enter(t);D.toast(`准确 v${record.version} 已回填到未保存编辑稿，当前保存版未变。`);
  };
  D.bOpenConflict=t=>{
    const d=draft(t,false),record=exact(t,currentVersion(t));if(!d||!record||typeof record.body!=='string')return fail(t,'草稿或当前保存版暂不可读，未替换正文。');
    D.openModal({title:'明确处理保存基准变化',description:'原编辑稿与当前保存版都保留。选择后只更新未保存稿的基准，不自动合并、不保存版本。',form:'b-rebase-draft',wide:true,submitLabel:'确认选择 · 只更新编辑稿',body:identities(t,d,{currentVersion:record.version})+`<div class="callout callout-amber">原稿基于 v${h(d.baseVersion)}，当前保存版为 v${h(record.version)}。</div><details open><summary>我的未保存原稿</summary><pre class="doc-copy">${h(d.body)}</pre></details><details><summary>当前保存版 v${h(record.version)}</summary>${versionHTML(t,record,{actions:false})}</details><div class="field"><label for="b-resolution">明确处理方式</label><select name="resolution" id="b-resolution" required><option value="">请选择，不自动合并</option><option value="keep-draft">保留我的正文与准确引用，重新确认当前保存基准</option><option value="use-current">以当前保存版正文与准确引用回填编辑稿</option></select></div><label class="checkbox-row"><input type="checkbox" name="confirmed" value="yes" required><span>已核对两份内容。原稿保留副本，下一步仍需单独保存。</span></label>`});
  };
  D.actions['b-resolve-conflict']=el=>{const t=task(el.dataset.id);if(!t||!canEdit(t))return;capture(t);D.bOpenConflict(t);};
  D.forms['b-rebase-draft']=data=>{
    const ctx=guard(data);if(!ctx)return;const {t,d}=ctx,choice=str(data,'resolution'),record=D.bVersion(t);if(!data.get('confirmed')||!['keep-draft','use-current'].includes(choice))return fail(t,'请明确选择并确认处理方式，原稿未改变。');
    if(!record||typeof record.body!=='string')return fail(t,'当前准确保存版暂不可读，原稿保留。');const backup=keepDraft(t,d,'处理保存基准变化前保留的原稿');
    const updated=D.bUpdateDraft(t,{...(choice==='use-current'?draftSnapshot(record):{}),baseVersion:record.version,conflict:null,source:'manual-base-confirmation'},{expectedRevision:d.revision});if(!updated||updated.ok===false)return fail(t,updated?.error||'基准已有变化，原稿未被覆盖。');
    D.ui.briefLastBackup={taskId:t.id,id:backup.id};D.closeModal();enter(t);D.toast('已明确处理草稿基准，未自动合并或保存版本。');
  };
  function proposalStore(){return D.ui.briefProposals??={};}
  function checkDraft(t,d){
    const notes=[],sources=[],plain=String(d.body||'').replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g,''),lines=plain.split(/\n|(?<=[。；！？])/u).map(line=>line.replace(/^\s*(?:#{1,6}|>|[-*+]|\d+\.)\s*/,'').trim()).filter(Boolean);
    const quote=text=>'「'+String(text).slice(0,140)+'」';
    for(const [label,pattern] of [['背景与目的',/背景|目的/],['交付物',/交付|成果/],['范围与约束',/范围|约束/],['验收标准',/验收|完成条件/]])if(!pattern.test(plain))notes.push(`缺项待澄清：建议交代${quote(label)}；可保留自定义章节，不要求固定四段表单。`);
    for(const [pattern,advice]of [[/尽快|近期|必要时/,'具体时限或触发条件'],[/适当|高质量|显著|尽可能/,'可核验的衡量口径与完成标准'],[/所有|全部|相关人员/,'明确的对象范围、数量或适用条件']]){const line=lines.find(value=>pattern.test(value));if(line)notes.push(`歧义待澄清：正文${quote(line)}尚需补充${advice}；请负责人确认，未自动替你作业务判断。`);}
    const negative=/禁止|不得|不允许|不能|不要|不直接|无需|不必|避免|不需要/;
    const limited=/仅限|仅允许|只能|不得超|不超过/;
    const tokens=text=>new Set([...String(text).toLowerCase().matchAll(/(?=([\p{Script=Han}]{2}))|([a-z]{3,})/gu)].map(match=>match[1]||match[2]).filter(word=>!['要求','任务','范围','约束','验收','背景','目的','进行','需要','交付','标准'].includes(word)));
    const overlap=(a,b)=>{const left=tokens(a),right=tokens(b);return [...left].filter(word=>right.has(word)).length;};
    for(const row of D.bReferenceRows?.(t,d)||[]){
      const {kind,ref,state}=row,label=(kind==='agreement'?'项目约定 '+ref.projectId:kind==='decision'?'决定 '+ref.recordId:'知识 '+(ref.assetId||ref.id))+' · v'+(ref.version??'未知');
      if(state.status!=='ready'||typeof state.body!=='string'){
        notes.push(`引用待核对：${label}当前${state.status==='foreign'?'不在可读空间':state.status==='failed'?'读取失败':state.status==='missing'?'准确版本缺失':'缺少可核对的完整正文'}；保留原身份，请恢复准确来源或明确调整选材，不使用其他版本替代。`);continue;
      }
      sources.push({kind,ref:structuredClone(ref)});
      const constraints=state.body.split(/\n|(?<=[。；！？])/u).map(line=>line.trim()).filter(line=>negative.test(line)||limited.test(line)||/必须|应当/.test(line));
      let found=false;
      for(const constraint of constraints){
        const instruction=lines.find(line=>(negative.test(constraint)&&!negative.test(line)&&overlap(line,constraint)>=2)||(limited.test(constraint)&&/所有|全部|不限|任意|任何/.test(line)&&overlap(line,constraint)>=1));
        if(instruction){notes.push(`潜在冲突，需负责人确认：正文${quote(instruction)}，而${label}记载${quote(constraint)}。请明确是否调整任务范围或约定，并补充例外与责任；资料不自动覆盖正文，未改变已交接要求。`);found=true;break;}
      }
      if(!found&&constraints.length)notes.push(`约束核对：请负责人确认正文与${label}中的${quote(constraints[0])}是否一致；如有例外，写清范围和确认依据，资料不自动覆盖任务要求。`);
    }
    const validation=D.bValidateRefs?.(t,d);if(validation&&!validation.ok)notes.push(validation.error||'准确引用需核对原来源。');
    if(!notes.length)notes.push('本次模拟暂无新增具体建议，仍需负责人核对证据、约束和验收口径；不代表已满足外发条件。');
    return {notes:[...new Set(notes)],sources};
  }
  D.bCheckDraft=checkDraft;
  function proposalHTML(t,p){return `<div class="callout callout-purple">同一 Pi 管理助手 · 模拟建议。Task ${h(t.code||t.id)}，基于保存版 v${h(p.baseVersion)} / 编辑稿修订 ${h(p.draftRevision)}。采用只进入草稿，不保存或外发。</div>${p.notes?.length?`<ul>${p.notes.map(note=>`<li>${h(note)}</li>`).join('')}</ul>`:''}${p.mode==='selection'?`<details open><summary>准确选段范围 ${h(p.selection.start)}–${h(p.selection.end)}</summary><pre class="doc-copy">${h(p.selection.text)}</pre></details><h3>建议替换的选段</h3>`:'<h3>建议全文预览</h3>'}<pre class="doc-copy">${h(p.body)}</pre><p class="form-hint">候选建议保留原基准；若后来输入或保存版变化，采用会停止并保留双方内容。</p>`;}
  D.bProposalHTML=proposalHTML;
  function proposalReadable(p){return !!p&&D.inHomeWorkspace(p)&&(!D.tReadableTree||D.tReadableTree(p))&&(p.checkSources||[]).every(source=>source.ref&&!['foreign','missing','failed'].includes(D.bRefState(source.ref,source.kind).status));}
  function previewProposal(t,p){if(!proposalReadable(p))return fail(t,'原建议的准确来源暂不可读，未展开其他空间内容。');D.openModal({title:p.mode==='selection'?'Pi 选段建议 · 模拟':p.mode==='check'?'Pi 整稿检查建议 · 模拟':'Pi 全文建议 · 模拟',wide:true,body:proposalHTML(t,p)+`<div class="row gap"><button type="button" class="btn btn-primary" data-action="b-apply-proposal" data-id="${h(t.id)}" data-proposal="${h(p.id)}">采用到编辑稿 · 不保存</button><button type="button" class="btn btn-secondary" data-action="close-modal">保留建议，暂不采用</button></div>`});}
  D.actions['b-assistant']=el=>{
    const t=task(el.dataset.id);if(!t)return;const mode=['full','selection','check'].includes(el.dataset.mode)?el.dataset.mode:'full';if(mode!=='check'&&!canEdit(t))return;
    if(D.bVersionState(t).status!=='ready')return fail(t,'当前保存版的准确正文暂不可读，未生成替代正文。');
    const textarea=document.querySelector('form[data-form="b-save"] [name=body]'),editorTask=textarea?.form?.querySelector('[name=taskId]')?.value;
    const selection=editorTask===t.id?{start:textarea.selectionStart,end:textarea.selectionEnd,text:textarea.value.slice(textarea.selectionStart,textarea.selectionEnd)}:null;
    capture(t);const d=draft(t);if(!d||!D.inHomeWorkspace(d)||typeof d.body!=='string')return fail(t,'准确正文或编辑稿暂不可读，未生成替代正文。');
    if(mode==='selection'&&(!selection||selection.start===selection.end||d.body.slice(selection.start,selection.end)!==selection.text))return fail(t,'请先在当前 Task 正文编辑区明确选择一段文字，再请求选段建议。');
    const checked=checkDraft(t,d),notes=checked.notes;
    const addition='\n\n## 待澄清与确认\n'+notes.map(note=>'- '+note).join('\n');
    const p={id:uid('brief-proposal'),taskId:t.id,baseVersion:d.baseVersion,draftRevision:d.revision,mode,body:mode==='selection'?selection.text+'\n\n> 建议补充：明确本段对应的证据、边界与验收口径。':d.body+addition,selection:mode==='selection'?selection:null,originalBody:d.body,notes,checkSources:checked.sources,at:at(),source:'pi-simulation'};
    proposalStore()[p.id]=p;D.ui.briefProposal=p;
    D.openAssistant?.('',t.id,{mode:'management',contextRoute:'task/'+t.id});D.ui.assistantProposal=p;D.ui.assistantMessages??=[];D.ui.assistantMessages.push({role:'agent',text:`已准备${mode==='selection'?'选段':mode==='check'?'整稿检查':'全文'}模拟建议，基于准确 Task 与编辑稿修订 ${d.revision}。采用只进入编辑稿，未保存或外发。`,briefProposalId:p.id});previewProposal(t,p);
  };
  D.actions['b-proposal-preview']=el=>{const p=proposalStore()[el.dataset.proposal]||D.ui.briefProposal,t=task(el.dataset.id||p?.taskId);if(!t||!p||p.taskId!==t.id)return fail(t,'原建议准确来源暂不可读。');capture(t);previewProposal(t,p);};
  D.bApplyProposal=(t,p)=>{
    if(!t||!D.bTask(t.id)||!proposalReadable(p)||p.taskId!==t.id)return fail(t,'建议不属于当前准确 Task，未写入其他任务。');if(!canEdit(t))return {ok:false,error:'当前任务不能编辑。'};
    const d=draft(t,false);if(!d||Number(p.baseVersion)!==currentVersion(t)||Number(d.baseVersion)!==Number(p.baseVersion)||Number(d.revision)!==Number(p.draftRevision)||typeof p.body!=='string')return fail(t,'建议已过期：保存版或编辑稿已有变化。原建议与后来输入均保留，未覆盖或自动合并。');
    if(typeof p.originalBody==='string'&&p.originalBody!==d.body)return fail(t,'建议所依据的正文已变化，原建议继续可读，没有覆盖后来输入。');
    let body=p.body;
    if(p.mode==='selection'){
      const s=p.selection;if(!s||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end<=s.start||s.end>d.body.length||d.body.slice(s.start,s.end)!==s.text)return fail(t,'原选段范围或原文已变化，未执行盲目替换。');
      body=d.body.slice(0,s.start)+p.body+d.body.slice(s.end);
    }
    const updated=D.bUpdateDraft(t,{body,source:'pi-simulation',providedBy:'Pi 管理助手 · 模拟'},{expectedRevision:d.revision});if(!updated||updated.ok===false)return fail(t,updated?.error||'编辑稿已变化，建议尚未采用。');
    p.appliedRevision=(updated.draft||updated).revision;persist();return {ok:true,draft:updated.draft||updated};
  };
  D.actions['b-apply-proposal']=el=>{
    const p=el?.dataset?.proposal?proposalStore()[el.dataset.proposal]:D.ui.briefProposal||D.ui.assistantProposal,t=task(el?.dataset?.id||p?.taskId);if(!t||!p)return fail(t,'原建议暂不可读，未创建替代建议。');capture(t);const result=D.bApplyProposal(t,p);if(!result.ok)return;
    D.ui.briefProposal=p;D.ui.assistantProposal=null;D.ui.assistantMessages??=[];D.ui.assistantMessages.push({role:'agent',text:'建议已进入未保存编辑稿，可继续修改。明确保存后才产生新版本；尚未外发。',briefProposalId:p.id});D.closeModal();enter(t);D.toast('建议已进入编辑稿，尚未保存版本。');
  };
})(window.Demo);
