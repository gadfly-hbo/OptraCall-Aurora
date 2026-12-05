(function(D){
  'use strict';
  const h=D.h,copy=v=>v==null?v:structuredClone(v),iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))?v:null;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),keys=['background','deliverables','constraints','acceptance'],labels=['背景与目的','交付物','范围与约束','验收标准'];
  D.bTask=D.tTask;
  D.bBodyFromLegacy=brief=>!brief||!D.tReadableTree(brief)?null:keys.map((k,i)=>'# '+labels[i]+'\n\n'+(typeof brief[k]==='string'?brief[k]:'')).join('\n\n');
  D.bLegacyFromBody=body=>{
    const out=Object.fromEntries(keys.map(k=>[k,'']));let key='background',lines=[];
    for(const line of String(body||'').split('\n')){const m=line.match(/^#{1,6}\s+(.+?)\s*#*$/);const n=m&&labels.findIndex((x,i)=>[x,...({background:['背景','目标','背景与目标'],deliverables:['交付','期望交付','交付要求'],constraints:['范围约束','范围','约束'],acceptance:['验收','接受标准']})[keys[i]]].includes(m[1]));if(n!==null&&n!==false&&n>=0){out[key]+=(out[key]?'\n':'')+lines.join('\n').trim();lines=[];key=keys[n];}else lines.push(line);}
    out[key]+=(out[key]?'\n':'')+lines.join('\n').trim();return out;
  };
  const payload=r=>({body:r.body,contextRefs:copy(r.contextRefs||[]),projectAgreementRef:copy(r.projectAgreementRef||null),decisionRef:copy(r.decisionRef||null),inputRefs:copy(r.inputRefs||[])});
  D.bPayload=payload;
  function oldRecord(t,r,version,current=false){
    return {version:Number(version),body:typeof r.body==='string'?r.body:typeof r.briefBody==='string'?r.briefBody:D.bBodyFromLegacy(r.brief),contextRefs:copy(r.contextRefs||[]),projectAgreementRef:copy(r.projectAgreementRef||null),decisionRef:copy(r.decisionRef||null),inputRefs:copy(r.inputRefs||[]),actor:r.actor||null,at:iso(r.at),reason:'',legacyReason:r.reason||'',providedBy:r.providedBy||'',origin:'legacy',legacy:true,legacyDate:!iso(r.at)?r.date||null:null,workspaceId:r.workspaceId,bodyUnavailable:!!r.brief&&!D.tReadableTree(r.brief),legacyBrief:copy(r.brief||null)};
  }
  D.bEnsure=t=>{
    D.state.personal.briefDrafts??={};D.state.personal.briefDraftBackups??={};
    for(const task of t?[t]:D.state.tasks.filter(D.homeTaskInSpace)){
      if(!D.homeTaskInSpace(task))continue;
      if(!task.briefBook){const records=(task.briefHistory||[]).map(r=>oldRecord(task,r,r.version));const current=oldRecord(task,{brief:task.brief,briefBody:task.briefBody,contextRefs:task.contextRefs,projectAgreementRef:task.projectAgreementRef,decisionRef:task.decisionRef,inputRefs:task.briefInputs},task.briefVersion||1,true);if(!records.some(r=>Number(r.version)===Number(current.version)))records.push(current);task.briefBook={records,operations:{}};}
      task.briefBook.records??=[];task.briefBook.operations??={};
    }
  };
  D.bVersion=(t,v)=>{if(!D.bTask(t?.id))return null;D.bEnsure(t);const n=Number(v??t.briefVersion??1);const r=t.briefBook.records.find(r=>Number(r.version)===n);return r&&D.inHomeWorkspace(r)?r:null;};
  D.bVersionState=(t,v)=>{
    if(!D.bTask(t?.id))return {status:'foreign',record:null,reason:'原任务不在当前可读空间。'};D.bEnsure(t);const r=t.briefBook.records.find(r=>Number(r.version)===Number(v??t.briefVersion??1));
    if(!r)return {status:'missing',record:null,reason:'该说明书准确版本未保存，未使用其他版本替代。'};
    if(!D.inHomeWorkspace(r)||r.bodyUnavailable||r.legacyBrief&&!D.tReadableTree(r.legacyBrief))return {status:'foreign',record:null,reason:'该说明书正文的准确来源不在当前可读空间。'};
    if(typeof r.body!=='string')return {status:'body-missing',record:r,reason:'该版本正文未保存；仅保留准确版本身份。'};
    return {status:'ready',record:r,reason:''};
  };
  D.bVersions=t=>{D.bEnsure(t);return [...(t.briefBook?.records||[])].filter(D.inHomeWorkspace).sort((a,b)=>Number(b.version)-Number(a.version));};
  D.bCanEdit=t=>!!D.bTask(t?.id)&&!D.tEnded(t)&&D.tCanNewWork(t)&&D.bVersionState(t).status==='ready';
  D.bDraft=(t,create=true)=>{
    if(!D.bTask(t?.id))return null;D.bEnsure(t);let d=D.state.personal.briefDrafts[t.id];
    if(d&&(d.taskId!==t.id||!D.inHomeWorkspace(d)||typeof d.body!=='string'))return null;
    if(!d&&create){const s=D.bVersionState(t);if(s.status!=='ready')return null;d={taskId:t.id,workspaceId:D.state.workspace.id,baseVersion:Number(t.briefVersion||1),revision:0,...payload(s.record),reason:'',providedBy:'',source:'edit',at:null};D.state.personal.briefDrafts[t.id]=d;}
    return d||null;
  };
  D.bDirty=t=>{const d=D.bDraft(t,false),r=d&&D.bVersion(t,d.baseVersion);return !!d&&(!r||!same(payload(d),payload(r)));};
  D.bUpdateDraft=(t,patch,{expectedRevision}={})=>{
    const d=D.bDraft(t);if(!d)return null;if(expectedRevision!=null&&Number(d.revision)!==Number(expectedRevision))return null;
    const changed=Object.entries(patch).some(([k,v])=>!same(d[k],v));if(changed){Object.assign(d,copy(patch));d.revision=(Number(d.revision)||0)+1;d.at=D.tNow();}return d;
  };
  D.bDiscardDraft=t=>{delete D.state.personal.briefDrafts[t.id];};
  D.bCanSave=(t,d)=>{
    if(!D.bCanEdit(t))return {ok:false,error:'任务或父级已结束、来源暂不可读或归属待核对。原稿保留，新工作先恢复来源。'};
    if(D.state.taskSimulation.localError||D.state.homeSimulation.localError)return {ok:false,error:'本地记录读取失败，请重试；原稿与保存版保留。'};
    if(!d||!D.inHomeWorkspace(d)||d.taskId!==t.id||Number(d.baseVersion)!==Number(t.briefVersion))return {ok:false,error:'当前保存版已经变化，编辑稿仍基于原版本。请比较后处理，未覆盖任何内容。'};
    if(typeof d.body!=='string')return {ok:false,error:'编辑正文格式不可读，原保存版未改变。'};
    if(!D.tReadableTree(d.contextRefs||[])||!D.tReadableTree(d.projectAgreementRef)||!D.tReadableTree(d.decisionRef)||!D.tReadableTree(d.inputRefs||[]))return {ok:false,error:'编辑稿包含不在可读空间的准确引用，请恢复来源或明确移除。'};
    return D.bValidateRefs?D.bValidateRefs(t,d):{ok:true};
  };
  D.bCommit=(t,d,{operationId,baseVersion,revision}={})=>{
    if(!D.bTask(t?.id)||!d||d.taskId!==t.id||!D.inHomeWorkspace(d))return {ok:false,error:'任务或编辑稿身份不可读，本次未保存。'};
    D.bEnsure(t);if(!operationId)return {ok:false,error:'本次保存身份缺失，请重新打开编辑稿。'};
    const old=t.briefBook.operations[operationId];if(old)return {ok:true,duplicate:true,record:D.bVersion(t,old)};
    if(Number(baseVersion)!==Number(d?.baseVersion)||Number(revision)!==Number(d?.revision))return {ok:false,error:'编辑稿已变化，本次保存未覆盖后来输入。'};
    const check=D.bCanSave(t,d);if(!check.ok)return check;
    const current=D.bVersion(t),nextPayload=payload(d);if(same(payload(current),nextPayload))return {ok:false,unchanged:true,error:'正文与准确引用没有变化，未生成重复版本。'};
    if(D.state.briefSimulation?.saveFailure)return {ok:false,error:'本次演示保存失败，编辑稿保留；原版本和过程未改变。'};
    const before={task:copy(t),cases:copy(D.state.cases),projects:copy(D.state.projects),activities:copy(D.state.homeActivities||[]),lastBusinessAt:D.state.lastBusinessAt,lastSaved:D.state.lastSaved};
    const version=Number(t.briefVersion||1)+1,at=D.tNow(),record={version,...nextPayload,actor:D.tActor(),at,reason:String(d.reason||'').trim(),providedBy:String(d.providedBy||'').trim(),origin:d.source||'edit',workspaceId:D.state.workspace.id};
    // Validate everything before the one atomic in-memory append.
    t.briefBook.records.push(copy(record));t.briefBook.operations[operationId]=version;t.briefVersion=version;t.briefBody=record.body;t.brief=D.bLegacyFromBody(record.body);t.contextRefs=copy(record.contextRefs);t.projectAgreementRef=copy(record.projectAgreementRef);t.briefInputs=copy(record.inputRefs);
    if(['draft','ready'].includes(t.status))t.status=record.body.trim()?'ready':'draft';
    D.tEvent(t,{kind:'brief',text:`保存说明书 v${version}${record.reason?'：'+record.reason:''}`,detail:{kind:'brief',id:t.id,version}});D.bDiscardDraft(t);if(D.save?.()===false){const restore=(target,value)=>{for(const k of Object.keys(target))delete target[k];Object.assign(target,copy(value));};restore(t,before.task);for(const c of D.state.cases){const old=before.cases.find(x=>x.id===c.id);if(old)restore(c,old);}for(const p of D.state.projects){const old=before.projects.find(x=>x.id===p.id);if(old)restore(p,old);}D.state.homeActivities=before.activities;D.state.lastBusinessAt=before.lastBusinessAt;D.state.lastSaved=before.lastSaved;D.state.personal.briefDrafts[t.id]=d;return {ok:false,error:'本地保存未成功，保存版本与过程均已保留原状；编辑稿仍在本次页面，可恢复保存条件后重试。'};}return {ok:true,record};
  };
  D.bOnTaskCreated=(t,data)=>{
    const refs=D.bReadDraftFields?.(data,{contextRefs:t.contextRefs||[],projectAgreementRef:t.projectAgreementRef,decisionRef:t.decisionRef,inputRefs:[]})||{};
    const body=data.has('initialBody')?String(data.get('initialBody')||''):D.bBodyFromLegacy(t.brief)||'';
    t.briefBody=body;t.brief=D.bLegacyFromBody(body);t.contextRefs=copy(refs.contextRefs||t.contextRefs||[]);t.projectAgreementRef=copy(refs.projectAgreementRef||null);t.briefInputs=copy(refs.inputRefs||[]);
    if(data.get('followupOf'))t.decisionRef=null;
    t.briefBook={records:[{version:1,body,contextRefs:copy(t.contextRefs),projectAgreementRef:copy(t.projectAgreementRef),decisionRef:copy(refs.decisionRef??t.decisionRef??null),inputRefs:copy(t.briefInputs),actor:t.createdBy||null,at:iso(t.createdAt),reason:'',providedBy:'',origin:'create',workspaceId:D.state.workspace.id}],operations:{}};
  };
  const safeURL=url=>{const s=String(url||'').trim();return /^(https?:\/\/|mailto:)/i.test(s)||/^#[\w-]+$/.test(s)?s:null;};
  D.bSafeURL=safeURL;
  function inline(s){
    let value=h(s),tokens=[];value=value.replace(/`([^`]+)`/g,(_,x)=>{tokens.push('<code>'+x+'</code>');return '\u0001'+(tokens.length-1)+'\u0001';});
    value=value.replace(/!\[([^\]]*)\]\(([^)]+)\)/g,'[图片：$1]');
    value=value.replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,label,url)=>{const raw=url.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'");const href=safeURL(raw);return href?'<a href="'+h(href)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>':label+'（链接不可直接打开）';});
    value=value.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');
    return value.replace(/\u0001(\d+)\u0001/g,(_,n)=>tokens[Number(n)]||'');
  }
  D.bOutline=(body,{prefix='b-h-'}={})=>{let code=false,n=0,out=[];for(const line of String(body||'').split('\n')){if(/^\s*```/.test(line)){code=!code;continue;}const m=!code&&line.match(/^(#{1,6})\s+(.+?)\s*#*$/);if(m)out.push({id:prefix+n++,level:m[1].length,text:m[2]});}return out;};
  D.bMarkdown=(body,{prefix='b-h-'}={})=>{
    const lines=String(body??'').replace(/\r\n/g,'\n').split('\n');let out=[],paragraph=[],list=null,code=false,codeLines=[],n=0;
    const flush=()=>{if(paragraph.length){out.push('<p>'+paragraph.map(inline).join('<br>')+'</p>');paragraph=[];}};
    const endList=()=>{if(list){out.push('</'+list+'>');list=null;}};
    for(let i=0;i<lines.length;i++){const line=lines[i];if(/^\s*```/.test(line)){flush();endList();if(code){out.push('<pre><code>'+h(codeLines.join('\n'))+'</code></pre>');codeLines=[];}code=!code;continue;}if(code){codeLines.push(line);continue;}
      const heading=line.match(/^(#{1,6})\s+(.+?)\s*#*$/);if(heading){flush();endList();out.push('<h'+heading[1].length+' id="'+h(prefix+n++)+'">'+inline(heading[2])+'</h'+heading[1].length+'>');continue;}
      if(line.includes('|')&&i+1<lines.length&&/^\s*\|?\s*:?-{3,}/.test(lines[i+1])){flush();endList();const cells=s=>s.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(x=>x.trim());let head=cells(line);i++;let rows=[];while(i+1<lines.length&&lines[i+1].includes('|')&&lines[i+1].trim()){rows.push(cells(lines[++i]));}out.push('<div class="table-wrap"><table><thead><tr>'+head.map(c=>'<th>'+inline(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+inline(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>');continue;}
      const item=line.match(/^\s*(?:([-*+])|\d+[.)])\s+(.+)$/);if(item){flush();const type=item[1]?'ul':'ol';if(list!==type){endList();list=type;out.push('<'+type+'>');}out.push('<li>'+inline(item[2])+'</li>');continue;}
      endList();if(!line.trim()){flush();continue;}if(/^>\s?/.test(line)){flush();out.push('<blockquote>'+inline(line.replace(/^>\s?/,''))+'</blockquote>');continue;}paragraph.push(line);
    }
    flush();endList();if(code)out.push('<pre><code>'+h(codeLines.join('\n'))+'</code></pre>');return '<div class="b-markdown">'+(out.join('')||'<p class="muted">正文尚待补充，可以先保存当前内容。</p>')+'</div>';
  };
  D.bDiff=(a,b)=>{
    const left=String(a?.body??'').split('\n'),right=String(b?.body??'').split('\n');let start=0,endL=left.length,endR=right.length;
    while(start<endL&&start<endR&&left[start]===right[start])start++;while(endL>start&&endR>start&&left[endL-1]===right[endR-1]){endL--;endR--;}
    const lines=[...left.slice(0,start).map(s=>'<div class="b-diff-same"> '+h(s)+'</div>'),...left.slice(start,endL).map(s=>'<div class="b-diff-remove">− '+h(s)+'</div>'),...right.slice(start,endR).map(s=>'<div class="b-diff-add">＋ '+h(s)+'</div>'),...left.slice(endL).map(s=>'<div class="b-diff-same"> '+h(s)+'</div>')];
    return '<section class="b-diff"><h3>正文变化</h3><div class="b-diff-lines">'+lines.join('')+'</div>'+(D.bReferenceDiff?D.bReferenceDiff(a,b):'')+'</section>';
  };
  D.bUsedBy=(t,version)=>{
    const rows=[];(t.dispatches||[]).filter(d=>D.tReadableTree(d)&&Number(d.briefVersion)===Number(version)).forEach(d=>rows.push({id:d.id,kind:'dispatch',version:Number(version),sourceVersion:d.revision,label:'交接 '+(d.revision||d.id)}));
    (t.deliveries||[]).filter(d=>D.tReadableTree(d)&&d.received&&Number(d.briefVersion)===Number(version)).forEach(d=>rows.push({id:d.id,kind:'delivery',version:Number(version),sourceVersion:d.version,label:'交付 v'+d.version}));return rows;
  };
  D.bChangeHint=t=>{const all=t.dispatches||[],last=all.at(-1),known=all.filter(D.tReadableTree),versions=[...new Set(known.map(d=>Number(d.briefVersion)))],base={currentVersion:Number(t.briefVersion),versions};if(last&&!D.tReadableTree(last))return {...base,changed:false,unknown:true,lastVersion:null,text:'最近交接的准确记录暂不可读；历史可读记录不冒充当前交接。'};if(!last&&D.tHasExternalClues(t))return {...base,changed:false,unknown:true,lastVersion:null,text:'存在外部协作线索，准确交接待核对；未补造外发或承接事实。'};return {...base,changed:!!last&&Number(last.briefVersion)!==Number(t.briefVersion),lastVersion:last?Number(last.briefVersion):null,text:last&&Number(last.briefVersion)!==Number(t.briefVersion)?`当前保存 v${t.briefVersion}，最近交接仍采用 v${last.briefVersion}。保存不自动重交接。`:last?`最近交接采用说明书 v${last.briefVersion}。`:'当前为本地保存版，尚无已记录的外部交接。'};};
  D.bCaptureEditor=form=>{
    form??=document.querySelector('form[data-form="b-save"]');if(!form)return null;const t=D.bTask(form.elements.namedItem('taskId')?.value),d=t&&D.bDraft(t,false);if(!d)return null;
    const expected=Number(form.elements.namedItem('draftRevision')?.value);if(Number.isFinite(expected)&&expected!==Number(d.revision))return d;
    const fd=new FormData(form),refs=D.bReadDraftFields?.(form,d)||{},body=fd.has('body')?String(fd.get('body')||''):d.body;
    D.bUpdateDraft(t,{body,reason:String(fd.get('reason')||''),providedBy:String(fd.get('providedBy')||''),...refs});const field=form.elements.namedItem('draftRevision');if(field)field.value=d.revision;D.persistPersonal();return d;
  };
})(window.Demo);
