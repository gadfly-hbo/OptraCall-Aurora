(function(D){
  'use strict';
  const U=D._s,{copy,number,tree,own}=U;
  const formal=['title','content','summary','scope','period','owner','source','externalConfirmedBy','externalConfirmedAt','sourceRefs'];
  const str=value=>typeof value==='string'?value:'',validRevision=value=>value!==null&&value!==undefined&&String(value).trim()!==''&&Number.isInteger(Number(value))&&Number(value)>=0,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function outcome(status,message,extra={}){return {ok:['saved','unchanged','duplicate'].includes(status),status,message,...extra};}
  function denied(message,status='failed',extra={}){D.submitFailed=true;return outcome(status,message,extra);}
  function fingerprint(value){const serialized=JSON.stringify(value);return D.eHash?D.eHash(serialized):serialized;}
  function writable(state){
    if(state.status!=='ready')return state.reason||'战略或绑定正文暂不可读。';
    if(D.state.strategySimulation?.unauthorized||D.state.strategySimulation?.permissionDenied||D.state.profile?.readOnly||D.state.profile?.permissions?.strategyWrite===false||state.strategy.readOnly||state.asset.readOnly||state.strategy.s?.readOnly)return '当前操作者没有战略写入资格，未用负责人姓名替代权限。';
    return null;
  }
  function findOperation(operationId){
    const found=[];for(const strategy of D.state.strategies||[]){
      const operations=strategy.s?.operations;if(!operations||!own(operations,operationId))continue;
      const state=D.sReadState(strategy.id),operation=operations[operationId],containers=[strategy.s,operations];
      const blocked=state.status!=='ready'||containers.some(v=>!U.belongs(v)||U.denied(v)||U.failed(v))||U.accessState(operation)||!operation||typeof operation!=='object'||Array.isArray(operation)||!str(operation.fingerprint)||!['receive','transition'].includes(operation.kind)||!operation.result||typeof operation.result!=='object'||Array.isArray(operation.result)||operation.result.operationId!==operationId||operation.result.strategyId!==strategy.id;
      found.push(blocked?{strategyId:strategy.id,blocked:true}:{strategyId:strategy.id,operation});
    }return found;
  }
  function prior(operationId,hash,kind){
    const rows=findOperation(operationId);if(!rows.length)return null;
    if(rows.some(row=>row.blocked))return denied('已存在的原操作暂不可核对，结果与个人稿保留；未将它当作不存在或重新执行。','failed',{operationId});
    if(rows.length!==1||rows[0].operation.fingerprint!==hash||rows[0].operation.kind!==kind)return denied('相同操作身份的内容或对象不同，原结果保留，请重新核对。','conflict',{operationId});
    return outcome('duplicate','这次操作已经生效，未重复创建版本或采用事实。',{...copy(rows[0].operation.result),ok:true,status:'duplicate',operationId});
  }
  function projection(strategy,asset){
    const records=(asset.revisions||[]).filter(r=>!U.accessState(r)),latest=records.filter(r=>number(r.version)===number(asset.version));if(latest.length!==1)return;
    const record=latest[0];for(const key of ['title','summary','scope','period','owner'])strategy[key]=record[key]??null;
    strategy.version=number(asset.version);strategy.status=strategy.s.archived?'archived':strategy.s.adoptedVersion?'adopted':'confirmed';
    strategy.history=records.slice().sort((a,b)=>Number(b.version)-Number(a.version)).map(r=>{const dto=U.metadata(r);delete dto.content;return {...dto,date:r.confirmedAt||r.legacyDate||null,actor:r.receivedBy||null};});
    asset.strategyId=strategy.id;
  }
  function event(strategy,options){
    const at=D.sNow(),id=D.sUid('strategy-event'),actor=D.sActor(),row={id,kind:options.action,action:options.action,strategyId:strategy.id,version:options.version,reason:options.reason||null,actor,at,source:'local',workspaceId:D.state.workspace.id,beforeAdoptedVersion:options.beforeAdoptedVersion??null,adoptedVersion:number(strategy.s.adoptedVersion),adoptionChanged:(options.beforeAdoptedVersion??null)!==number(strategy.s.adoptedVersion),contentVersionCreated:!!options.contentVersionCreated,...copy(options.detail||{})};
    if(row.adoptionChanged)strategy.s.legacyAdoption=false;strategy.s.events.push(row);strategy.s.revision++;strategy.s.updatedAt=at;
    D.state.homeActivities??=[];D.state.homeActivities.unshift({id,kind:'strategy',strategyId:strategy.id,title:strategy.title||'战略方案',text:options.text,actor,at,source:'local',workspaceId:D.state.workspace.id,route:'management',view:{managementTab:'strategy'},detail:{kind:'strategy',id:strategy.id,version:row.version,eventId:id}});D.state.homeActivities=D.state.homeActivities.slice(0,100);D.state.lastBusinessAt=at;return row;
  }
  function atomic({operationId,kind,hash},mutate){
    const before={strategies:copy(D.state.strategies||[]),assets:copy(D.state.assets||[]),homeActivities:copy(D.state.homeActivities||[]),lastBusinessAt:D.state.lastBusinessAt,lastSaved:D.state.lastSaved};
    try{
      const change=mutate();if(change?.ok===false)return change;
      const strategy=U.raw(change.strategyId);if(!strategy)throw new Error('战略保存身份未完成，原业务记录保留。');
      const result=outcome(change.status||'saved',change.message||'战略业务记录已保存。',{strategyId:strategy.id,version:change.version??number(strategy.version),adoptedVersion:number(strategy.s.adoptedVersion),operationId,...(change.eventId?{eventId:change.eventId}:{})});
      strategy.s.operations[operationId]={kind,fingerprint:hash,result:copy(result),at:D.sNow(),workspaceId:D.state.workspace.id};
      if(D.state.strategySimulation.saveFailure||D.save()===false)throw new Error('本地保存失败，战略、同源正文与采用记录均未完成；个人稿继续保留，可重试原操作。');
      if(D.state.strategySimulation.unknownAfterSave){D.submitFailed=true;return {ok:false,status:'unknown',strategyId:strategy.id,version:result.version,adoptedVersion:result.adoptedVersion,operationId,eventId:result.eventId,message:'业务保存已返回未知结果。请先核对原操作，不要盲目重放。'};}
      return result;
    }catch(error){
      D.state.strategies=before.strategies;D.state.assets=before.assets;D.state.homeActivities=before.homeActivities;D.state.lastBusinessAt=before.lastBusinessAt;D.state.lastSaved=before.lastSaved;
      return denied(String(error?.message||error),'failed',{operationId});
    }
  }
  function normalizeSources(input){
    let values=input??[];if(typeof values==='string'){try{values=JSON.parse(values);}catch(_){return {error:'准确来源清单格式不可读，未静默丢弃引用。'};}}
    if(!Array.isArray(values)||U.accessState(values))return {error:'准确来源不在当前可读范围、读取失败或格式不完整。'};
    const refs=[],seen=new Set();for(const value of values){const ref=U.normalizeRef(value);if(!ref)return {error:'存在无法准确定位的来源，未替换或删除它。'};const read=D.sReadSource(ref);if(read.status!=='ready'||typeof read.body!=='string')return {error:read.reason||'原准确成果暂不可读，请恢复来源或明确移除。'};const key=JSON.stringify(ref);if(!seen.has(key)){seen.add(key);refs.push(ref);}}
    refs.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));return {refs};
  }
  function payload(input){
    const sources=normalizeSources(input.sourceRefs);if(sources.error)return sources;
    const data={title:str(input.title).trim(),content:typeof input.content==='string'?input.content:null,sourceRefs:sources.refs};
    for(const key of ['summary','scope','period','owner','source','externalConfirmedBy','externalConfirmedAt'])data[key]=str(input[key]).trim();
    if(!data.title||typeof data.content!=='string'||!data.content.trim())return {error:'名称和可读的已确认正文是接收的最少内容；未定稿可继续保留个人稿。'};
    if(!tree(input)||!tree(data))return {error:'本次内容或来源包含不可读空间的数据，未接收为可信战略。'};
    return {data};
  }
  function comparable(record){const value={};for(const key of formal)value[key]=key==='sourceRefs'?(record[key]||[]).map(U.normalizeRef).filter(Boolean).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))):key==='content'?record[key]:str(record[key]).trim();return value;}
  D.sReceive=input=>{
    D.sEnsure();if(!input||!str(input.operationId))return denied('本次接收身份缺失，请重新打开原表单，个人稿仍保留。');
    const operationId=str(input.operationId),normalized=payload(input);if(normalized.error)return denied(normalized.error,'failed',{operationId});
    const data=normalized.data,id=str(input.id),reason=str(input.reason).trim(),adopt=input.adopt===true,hash=fingerprint({kind:'receive',id,basedOnVersion:number(input.basedOnVersion),expectedRevision:input.expectedRevision??null,expectedLatestVersion:input.expectedLatestVersion??null,expectedAssetId:str(input.expectedAssetId),expectedAssetVersion:number(input.expectedAssetVersion),...data,reason,adopt});
    const duplicate=prior(operationId,hash,'receive');if(duplicate)return duplicate;
    if(input.basedOnVersion!==null&&input.basedOnVersion!==undefined&&input.basedOnVersion!==''&&!number(input.basedOnVersion))return denied('所选基准版本身份不可读，未自动换成最新确认版。','conflict',{operationId,strategyId:id||null});
    let state=id?D.sReadState(id):null,base=null;
    if(id){const error=writable(state);if(error)return denied(error,'failed',{operationId,strategyId:id});base=D.sBaseline(id);if(!validRevision(input.expectedRevision)||Number(input.expectedRevision)!==base.revision||number(input.expectedLatestVersion)!==base.latestVersion||str(input.expectedAssetId)!==base.assetId||number(input.expectedAssetVersion)!==base.assetVersion)return denied('战略、绑定正文或采用基准已有变化。原输入与现有版本保留，请核对后重新提交。','conflict',{operationId,strategyId:id});if(state.strategy.s.archived)return denied('战略已归档，原记录继续可读；新增确认版或采用请先恢复目录。','failed',{operationId,strategyId:id});const based=number(input.basedOnVersion)||base.latestVersion;if(D.sVersion(id,based).status!=='ready')return denied('所选基准准确正文不可读，未用当前正文替代旧版。','failed',{operationId,strategyId:id});}
    else if(D.state.strategySimulation.readFailure||D.state.strategySimulation.unauthorized||D.state.strategySimulation.permissionDenied||D.state.profile?.readOnly||D.state.profile?.permissions?.strategyWrite===false)return denied('当前战略读取或接收资格暂不可核对，原个人稿保留。','failed',{operationId});
    const current=id?D.sVersion(id,base.latestVersion):null;if(id&&current.status!=='ready')return denied('当前确认版正文暂不可读，不能以其他文本补作一次普通修订。','failed',{operationId,strategyId:id});
    const basedRecord=id?D.sVersion(id,number(input.basedOnVersion)||base.latestVersion):null;
    const matchedVersion=id&&basedRecord.status==='ready'&&same(comparable(basedRecord.record),comparable(data))?basedRecord.version:id&&same(comparable(current.record),comparable(data))?base.latestVersion:null;
    const changed=!id||!matchedVersion;
    if(id&&changed&&!reason)return denied('接收修订版请简述本次正式内容或来源的变化。','failed',{operationId,strategyId:id});
    return atomic({operationId,kind:'receive',hash},()=>{
      let strategy=state?.strategy,asset=state?.asset;
      if(!strategy){const strategyId=D.sUid('strategy'),assetId=D.sUid('strategy-content'),at=D.sNow();asset={id:assetId,workspaceId:D.state.workspace.id,category:'战略方案',status:'confirmed',version:0,cloudVersion:null,cloudStatus:'local',audience:'仅本地',revisions:[],history:[],strategyId};strategy={id:strategyId,assetId,workspaceId:D.state.workspace.id,version:0,title:null,history:[],s:{schema:10,revision:0,adoptedVersion:null,archived:false,events:[],operations:{},createdAt:at,createdBy:D.sActor(),updatedAt:null}};D.state.assets.unshift(asset);D.state.strategies.unshift(strategy);}
      const beforeAdoptedVersion=number(strategy.s.adoptedVersion);let version=matchedVersion||number(asset.version)||0;
      if(changed){version=Math.max(version,...(asset.revisions||[]).map(r=>number(r.version)||0))+1;const record={version,...copy(data),category:'战略方案',status:'confirmed',receivedBy:D.sActor(),confirmedAt:D.sNow(),reason:reason||null,basedOnVersion:id?number(input.basedOnVersion)||base.latestVersion:null,workspaceId:D.state.workspace.id};asset.revisions.push(record);asset.previousContent=typeof asset.content==='string'?asset.content:null;for(const key of ['title','content','summary','owner','source'])asset[key]=record[key];asset.version=version;asset.category='战略方案';asset.status='confirmed';asset.updated=record.confirmedAt;asset.history??=[];asset.history.unshift(`v${version} · 本地已确认战略内容 · ${record.confirmedAt}`);}
      if(adopt)strategy.s.adoptedVersion=version;
      projection(strategy,asset);
      const adoptionChanged=beforeAdoptedVersion!==number(strategy.s.adoptedVersion);
      if(!changed&&!adoptionChanged)return {strategyId:strategy.id,version,status:'unchanged',message:'所有正式字段与准确来源均相同，未产生新内容版或重复采用事实。'};
      const action=changed?(id?'revise':'receive')+(adoptionChanged&&adopt?'-adopt':''):'adopt';
      const row=event(strategy,{action,version,reason,beforeAdoptedVersion,contentVersionCreated:changed,text:changed?`${id?'接收战略新确认版':'接收已确认战略'} v${version}${adoptionChanged&&adopt?'并明确采用':''}`:`明确采用已有战略确认版 v${version}，未创建内容新版本`});
      return {strategyId:strategy.id,version,eventId:row.id,status:'saved',message:changed?(adoptionChanged&&adopt?'已接收确认版并明确采用；云发布与原工作引用保持各自记录。':'已接收确认版，原采用版保持不变。'):'未造内容新版本，已明确采用现有准确确认版。'};
    });
  };
  D.sTransition=input=>{
    D.sEnsure();const id=str(input?.id),operationId=str(input?.operationId),action=str(input?.action),version=number(input?.version),reason=str(input?.reason).trim();
    if(!id||!operationId||!['adopt','stop','archive','restore'].includes(action))return denied('准确战略或操作身份不完整，未执行替代动作。');
    const hash=fingerprint({kind:'transition',id,action,version,reason,expectedRevision:input.expectedRevision??null,expectedAssetId:str(input.expectedAssetId),expectedAssetVersion:number(input.expectedAssetVersion)}),duplicate=prior(operationId,hash,'transition');if(duplicate)return duplicate;
    const state=D.sReadState(id),error=writable(state);if(error)return denied(error,'failed',{operationId,strategyId:id});const strategy=state.strategy,base=D.sBaseline(id);
    if(!validRevision(input.expectedRevision)||Number(input.expectedRevision)!==base.revision||str(input.expectedAssetId)!==base.assetId||number(input.expectedAssetVersion)!==base.assetVersion)return denied('战略业务状态或绑定正文基准已变化，未按过时表单修改采用或归档。','conflict',{operationId,strategyId:id});
    if(action==='adopt'&&(strategy.s.archived||D.sVersion(id,version).status!=='ready'))return denied('采用须选择未归档战略的准确可读确认版；归档先恢复，缺正文不猜。','failed',{operationId,strategyId:id});
    if((action==='adopt'&&version!==base.adoptedVersion||action==='stop'&&base.adoptedVersion||action==='archive'&&base.adoptedVersion)&&!reason)return denied('请简述本次采用或停止采用的原因。','failed',{operationId,strategyId:id});
    return atomic({operationId,kind:'transition',hash},()=>{
      const beforeAdoptedVersion=number(strategy.s.adoptedVersion),beforeArchived=!!strategy.s.archived;
      if(action==='adopt')strategy.s.adoptedVersion=version;
      if(action==='stop')strategy.s.adoptedVersion=null;
      if(action==='archive'){strategy.s.adoptedVersion=null;strategy.s.archived=true;}
      if(action==='restore')strategy.s.archived=false;
      projection(strategy,state.asset);
      if(beforeAdoptedVersion===number(strategy.s.adoptedVersion)&&beforeArchived===!!strategy.s.archived)return {strategyId:id,version:version||base.latestVersion,status:'unchanged',message:'该业务状态已是本次选择，没有重复记录事实。'};
      const targetVersion=action==='adopt'?version:beforeAdoptedVersion||base.latestVersion,row=event(strategy,{action,version:targetVersion,reason,beforeAdoptedVersion,contentVersionCreated:false,detail:{beforeArchived,archived:!!strategy.s.archived},text:({adopt:'明确采用战略准确版',stop:'停止采用战略，历史与云端授权保留原记录',archive:'归档战略并按需停止采用',restore:'恢复战略目录，未自动采用旧版'})[action]});
      return {strategyId:id,version:targetVersion,eventId:row.id,status:'saved',message:({adopt:'已明确采用该准确版本，没有创建内容新版本。',stop:'已停止采用，旧引用、工作和云发布未被自动改写。',archive:'已归档，正式版本与引用继续保留。',restore:'已恢复目录，当前没有自动恢复采用。'})[action]};
    });
  };
  D.sQueryOperation=(id,operationId)=>{
    if(!str(operationId))return denied('原操作身份缺失，未重放业务。','failed');if(id){const state=D.sReadState(id);if(state.status!=='ready')return denied(state.reason||'原操作暂不可读，请先恢复读取再核对。','failed',{strategyId:id,operationId});}const rows=findOperation(str(operationId)).filter(row=>!id||row.strategyId===id);
    if(rows.some(row=>row.blocked))return denied('原操作及其准确结果暂不可读，尚未完成核对；不会将它当作不存在后重放。','failed',{strategyId:id||null,operationId});
    if(rows.length!==1)return {ok:false,status:rows.length?'conflict':'unknown',strategyId:id||null,operationId,message:rows.length?'原操作身份存在冲突，未擅自选择结果。':'尚未找到可核对的正式操作结果；不会据此自动重放。'};
    return {...copy(rows[0].operation.result),ok:true,message:'已从原正式操作记录核对结果，没有重新执行。'};
  };
})(window.Demo);
