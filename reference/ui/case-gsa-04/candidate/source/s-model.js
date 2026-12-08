(function(D){
  'use strict';
  const own=(v,k)=>Object.prototype.hasOwnProperty.call(v||{},k),copy=v=>v==null?v:structuredClone(v),number=v=>Number.isSafeInteger(Number(v))&&Number(v)>0?Number(v):null;
  const text=v=>typeof v==='string'?v:null,iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))?v:null;
  const belongs=v=>!!v&&(!v.workspaceId||v.workspaceId===D.state.workspace?.id),tree=v=>v==null||typeof v!=='object'||belongs(v)&&Object.values(v).every(tree);
  const denied=v=>!!(v?.blocked||v?.readDenied||v?.accessDenied||v?.permissionDenied||v?.readable===false),failed=v=>!!(v?.readError||v?.readFailed);
  const someDeep=(value,test)=>!!value&&typeof value==='object'&&(test(value)||Object.values(value).some(child=>someDeep(child,test)));
  const accessState=value=>someDeep(value,v=>!belongs(v)||denied(v))?'foreign':someDeep(value,failed)?'failed':null;
  const without=(value,keys)=>value&&Object.fromEntries(Object.entries(value).filter(([key])=>!keys.includes(key)));
  const raw=id=>(D.state.strategies||[]).find(v=>v.id===id),assetOf=s=>s&&(D.state.assets||[]).find(v=>v.id===s.assetId);
  const scalarKeys=['title','content','summary','scope','period','owner','source','externalConfirmedBy','externalConfirmedAt','confirmedAt','receivedBy','reason','basedOnVersion','legacyDate','legacyReason'];
  D.sUid=prefix=>D.cUid?D.cUid(prefix):prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
  D.sNow=()=>D.cNow?D.cNow():new Date().toISOString();D.sActor=()=>D.state.profile?.name||D.state.profile?.id||null;
  function rawState(id){
    const strategy=raw(id);if(!strategy)return {status:'missing',reason:'原战略不存在，准确身份保留。'};
    if(!belongs(strategy)||denied(strategy)||!['title','scope','period','owner','summary','source'].every(k=>tree(strategy[k]))||strategy.s&&!belongs(strategy.s))return {status:'foreign',reason:'该战略不在当前可读范围，未展开其他空间内容。'};
    const asset=assetOf(strategy);if(!asset)return {status:'missing',strategy,reason:'战略绑定的正文资产缺失，未创建替代资产或改用其他正文。'};
    if(!belongs(asset)||denied(asset))return {status:'foreign',reason:'战略绑定内容不在当前可读范围，未展开名称或正文。'};
    if(D.state.strategySimulation?.readFailure||failed(strategy)||failed(asset))return {status:'failed',strategy,asset,reason:'本次战略读取失败，原记录与准确版本保留，可重试。'};
    return {status:'ready',strategy,asset};
  }
  function metadata(record){
    const out={version:number(record.version),status:record.status||'confirmed'};
    for(const key of scalarKeys)out[key]=own(record,key)?copy(record[key]):null;
    out.sourceRefs=copy(record.sourceRefs||[]);if(own(record,'workspaceId'))out.workspaceId=record.workspaceId;if(record.legacy)out.legacy=true;return out;
  }
  function legacyPrepare(strategy,asset){
    if(strategy.s?.schema===10)return;
    if(strategy.s&&!tree(strategy.s))return;
    const histories=(strategy.history||[]).filter(tree),current=number(strategy.version),assetCurrent=number(asset.version);
    asset.revisions??=[];
    if(assetCurrent&&current===assetCurrent&&!asset.revisions.some(r=>number(r.version)===current)){
      const record={version:current,status:'confirmed',content:typeof asset.content==='string'?asset.content:null,legacy:true};
      for(const key of ['title','category','summary','source','owner'])if(own(asset,key)&&tree(asset[key]))record[key]=copy(asset[key]);
      asset.revisions.push(record);
    }
    for(const record of asset.revisions){
      if(accessState(record))continue;const history=histories.find(v=>number(v.version)===number(record.version));
      if(history)for(const key of ['title','summary','scope','period','owner','source','externalConfirmedBy','externalConfirmedAt','sourceRefs'])if(!own(record,key)&&own(history,key))record[key]=copy(history[key]);
      if(number(record.version)===current&&current===assetCurrent){for(const key of ['title','summary','scope','period','owner'])if(!own(record,key)&&own(strategy,key))record[key]=copy(strategy[key]);}
      if(!own(record,'sourceRefs'))record.sourceRefs=[];
      if(!own(record,'receivedBy'))record.receivedBy=null;
      if(!own(record,'externalConfirmedBy'))record.externalConfirmedBy=null;if(!own(record,'externalConfirmedAt'))record.externalConfirmedAt=null;
      if(!iso(record.confirmedAt)){if(record.confirmedAt&&!record.legacyDate)record.legacyDate=record.confirmedAt;record.confirmedAt=null;}
      if(!own(record,'reason')&&history?.reason)record.reason=history.reason;
      if(history?.date&&!record.confirmedAt&&!record.legacyDate)record.legacyDate=history.date;
      record.legacy=true;
    }
    for(const history of histories){
      const version=number(history.version);if(!version||asset.revisions.some(r=>number(r.version)===version))continue;
      const old={version,status:'confirmed',content:typeof history.content==='string'?history.content:typeof history.body==='string'?history.body:version===assetCurrent-1&&typeof asset.previousContent==='string'?asset.previousContent:null,title:null,summary:null,scope:null,period:null,owner:null,source:null,externalConfirmedBy:null,externalConfirmedAt:null,confirmedAt:iso(history.confirmedAt||history.at),receivedBy:history.receivedBy||history.actor||null,reason:history.reason||null,legacyDate:history.date||null,sourceRefs:[],legacy:true};
      for(const key of ['title','summary','scope','period','owner','source','externalConfirmedBy','externalConfirmedAt','sourceRefs'])if(own(history,key))old[key]=copy(history[key]);asset.revisions.push(old);
    }
    asset.strategyId=strategy.id;
    strategy.s={schema:10,revision:0,adoptedVersion:strategy.status==='adopted'?current:null,archived:!!strategy.archived,events:[],operations:{},createdAt:null,createdBy:null,updatedAt:null,legacyAdoption:strategy.status==='adopted'&&!!current};
  }
  D.sEnsure=()=>{
    D.state.personal??={};D.state.personal.strategyDirectory??={query:'',filter:'active',sort:'recent'};D.state.strategySimulation??={saveFailure:false,unknownAfterSave:false,readFailure:false};
    for(const strategy of D.state.strategies||[]){const state=rawState(strategy.id);if(state.status!=='ready')continue;legacyPrepare(state.strategy,state.asset);}
  };
  D.sReadState=id=>{D.sEnsure();return rawState(String(id||''));};
  D.sPrefs=()=>{D.sEnsure();return D.state.personal.strategyDirectory;};
  D.sKnownVersions=id=>{
    const state=D.sReadState(id);if(state.status!=='ready')return [];
    return [...new Set([state.strategy.version,state.asset.version,...(state.asset.revisions||[]).map(v=>v.version),...(state.strategy.history||[]).filter(tree).map(v=>v.version)].map(number).filter(Boolean))].sort((a,b)=>b-a);
  };
  D.sVersion=(id,v)=>{
    const version=number(v),ref={kind:'strategy',id:String(id||''),version},state=D.sReadState(id),base={status:state.status,version,ref,contentRef:{assetId:state.strategy?.assetId||null,version}};
    if(state.status!=='ready')return {...base,reason:state.reason};if(!version)return {...base,status:'missing',reason:'未指定准确战略版本，未用最新或采用版补填。'};
    const rows=(state.asset.revisions||[]).filter(r=>number(r.version)===version);
    if(!rows.length)return {...base,status:'missing',reason:'该准确战略版本正文未保存，未使用当前版本代替。'};
    if(rows.some(r=>accessState(r)==='foreign'))return {...base,status:'foreign',reason:'该准确子版本或来源不在可读范围，未展开其他版本。'};
    if(rows.length!==1)return {...base,status:'failed',reason:'同一准确版存在冲突记录，未选择其中一份冒充唯一正文。'};
    const record=rows[0];if(accessState(record)==='failed')return {...base,status:'failed',reason:'该准确版本或其嵌套来源本次读取失败，原身份保留。'};
    if(['draft','candidate','unconfirmed'].includes(record.status))return {...base,status:'missing',reason:'此准确版本尚非已确认成果，未作为正式战略读取。'};
    const dto=metadata(record);if(typeof record.content!=='string'||!record.content.trim())return {...base,status:'body-missing',record:{...dto,content:null},reason:'已知该版本身份，但原正文未保存；没有从当前正文补造。'};
    return {...base,status:'ready',record:dto};
  };
  D.sBaseline=id=>{const state=D.sReadState(id);if(state.status!=='ready'||!state.strategy.s)return null;const s=state.strategy;return copy({strategyId:s.id,revision:s.s.revision,latestVersion:number(state.asset.version)||number(s.version),adoptedVersion:number(s.s.adoptedVersion),archived:!!s.s.archived,assetId:state.asset.id,assetVersion:number(state.asset.version)});};
  function adoptionState(strategy){if(number(strategy.s?.adoptedVersion))return 'adopted';const last=(strategy.s?.events||[]).filter(row=>!accessState(row)&&row.adoptionChanged===true).at(-1);return last&&['stop','archive'].includes(last.action||last.kind)&&!number(last.adoptedVersion)?'stopped':'unadopted';}
  D.sDetail=(id,v)=>{
    const state=D.sReadState(id),baseline=state.status==='ready'?D.sBaseline(id):null;
    if(!baseline)return {status:state.status,strategyId:id,assetId:state.strategy?.assetId||null,version:number(v),reason:state.reason};
    const version=v===undefined||v===null||v===''?baseline.adoptedVersion||baseline.latestVersion:number(v),exact=D.sVersion(id,version),asset=state.asset;
    return {...exact,strategyId:id,assetId:asset.id,version,latestVersion:baseline.latestVersion,adoptedVersion:baseline.adoptedVersion,adoptionState:adoptionState(state.strategy),archived:baseline.archived,cloudVersion:number(asset.cloudVersion),cloudState:asset.pendingPublication?'pending':asset.cloudStatus||'local',baseline,legacyAdoption:!!state.strategy.s.legacyAdoption,reason:exact.reason||null};
  };
  D.sHistory=id=>{
    const detail=D.sDetail(id),state=D.sReadState(id);if(state.status!=='ready')return {...detail,versions:[],events:[],eventsStatus:state.status==='foreign'?'foreign':'failed',eventsReason:state.reason||'原历史来源暂不可核对，未将它当作空历史。'};
    const source=state.strategy.s,records=source.events??[],containers=[source,records],containerStatus=containers.some(v=>!belongs(v)||denied(v))?'foreign':containers.some(failed)||!Array.isArray(records)?'failed':null;
    const events=[],blocked=[];
    if(!containerStatus)for(const event of records){const status=accessState(event)||(!event||typeof event!=='object'||Array.isArray(event)?'failed':null);if(status)blocked.push(status);else events.push(copy(event));}
    const eventsStatus=containerStatus||(!blocked.length?'ready':events.length?'partial':blocked.includes('foreign')?'foreign':'failed'),eventsReason=eventsStatus==='ready'?null:eventsStatus==='partial'?'部分采用与目录变化记录暂不可读；当前仅显示可读事实，未将其他记录当作不存在。':eventsStatus==='foreign'?'采用与目录变化历史不在当前可读范围，原事实保留；未展开记录或把它当作空历史。':'采用与目录变化历史本次读取失败，原事实保留；恢复后可重试，未当作空历史。';
    return {...detail,versions:D.sKnownVersions(id).map(version=>({...D.sVersion(id,version),latest:version===detail.latestVersion,adopted:version===detail.adoptedVersion})),events:events.sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0)),eventsStatus,eventsReason};
  };
  D.sCompare=(id,left,right)=>{
    const detail=D.sDetail(id,left),a=D.sVersion(id,left),b=D.sVersion(id,right),labels={title:'名称',summary:'摘要',scope:'范围',period:'期间',owner:'负责人',source:'来源',externalConfirmedBy:'外部确认人',externalConfirmedAt:'外部确认时间',sourceRefs:'准确来源引用',content:'方案正文'};
    return {...detail,left:a,right:b,canCompare:a.status==='ready'&&b.status==='ready',fields:a.status==='ready'&&b.status==='ready'?Object.entries(labels).map(([key,label])=>({key,label,before:copy(a.record[key]??null),after:copy(b.record[key]??null)})):[],reason:a.status!=='ready'||b.status!=='ready'?'两份准确正文须可读才能比较；缺正文不会用其他版本补齐。':null};
  };
  function relationOf(definition){
    if(!definition||!tree(definition))return null;
    const ref=definition.strategyRef;if(ref&&tree(ref))return {id:ref.id||ref.strategyId,version:number(ref.version)};
    return own(definition,'strategyId')?{id:definition.strategyId,version:number(definition.strategyVersion)}:null;
  }
  function matchesVersion(v,filter){return filter==='all'||filter==='known'&&!!v||filter==='unknown'&&!v||number(filter)===v;}
  D.sRelations=(id,filter='all')=>{
    const state=D.sReadState(id);if(state.status!=='ready')return {status:state.status,strategyId:id,version:filter,goals:[],cases:[],unknown:[],counts:null,reason:state.reason};
    if(!['all','known','unknown'].includes(filter)&&!number(filter))return {status:'missing',strategyId:id,version:filter,goals:[],cases:[],unknown:[],counts:null,reason:'所选战略关系版本不可核对，没有替换成当前版或未知关系。'};
    const known=new Set(D.sKnownVersions(id)),goals=[],cases=[],unknown=[];
    for(const goal of D.state.goals||[]){if(!belongs(goal)||denied(goal)||failed(goal))continue;const exact=D.gVersion?.(goal.id,number(goal.version)),definition=exact?(exact.status==='ready'?exact.record:null):goal;if(!definition)continue;const relation=relationOf(definition);if(relation?.id!==id)continue;const value=known.has(relation.version)?relation.version:null,row={id:goal.id,title:text(definition.title),goalVersion:number(definition.version),strategyVersion:value,bindingState:value?'known':'unknown'};if(matchesVersion(value,filter))goals.push(row);if(!value&&matchesVersion(null,filter))unknown.push({...row,kind:'goal',reason:'目标记录未提供可核对的准确战略版，未补成当前采用版。'});}
    for(const c of D.state.cases||[]){if(!belongs(c)||denied(c)||failed(c)||!['title','code','status'].every(k=>tree(c[k]))||D.cReadState?.(c.id)?.status!=='ready')continue;const directRefs=[],indirectRefs=[],uncertain=[];
      const refs=(c.references||[]).filter(tree);
      for(const ref of refs.filter(r=>r.kind==='strategy'&&r.id===id)){const v=number(ref.version);if(v&&known.has(v)){if(matchesVersion(v,filter))directRefs.push({kind:'strategy',id,version:v});}else if(matchesVersion(null,filter))uncertain.push({kind:'strategy',id,version:v,reason:'直接战略参考的准确版本缺失或未记录。'});}
      const goalRefs=[...(c.goalId?[{kind:'goal',id:c.goalId,version:number(c.goalVersion),primary:true}]:[]),...refs.filter(r=>r.kind==='goal')];
      for(const ref of goalRefs){const goal=(D.state.goals||[]).find(g=>g.id===ref.id);if(!goal||!belongs(goal)||denied(goal)||failed(goal))continue;const current=D.gVersion?.(goal.id,number(goal.version)),visibleCurrent=current?(current.status==='ready'?current.record:null):goal,candidate=refs.some(r=>r.kind==='strategy'&&r.id===id)||relationOf(visibleCurrent)?.id===id,version=number(ref.version),exact=version&&D.gVersion?.(goal.id,version),entries=exact?(exact.status==='ready'?[exact.record]:[]):version===number(goal.version)?[goal]:(goal.history||[]).filter(g=>number(g.version)===version);if(!version||entries.length!==1||!tree(entries[0])||denied(entries[0])||failed(entries[0])){if(candidate&&matchesVersion(null,filter))uncertain.push({kind:'goal',id:goal.id,goalVersion:version,strategyVersion:null,relationConfirmed:false,reason:'Case所引用的目标准确版本不可核对，无法判断该历史关系的战略归属；未借当前目标反填。'});continue;}
        const relation=relationOf(entries[0]);if(!relation){if(candidate&&matchesVersion(null,filter))uncertain.push({kind:'goal',id:goal.id,goalVersion:version,strategyVersion:null,relationConfirmed:false,reason:'该目标准确历史版未记录战略关系，未使用目标当前关系补填。'});continue;}if(relation.id!==id)continue;
        if(relation.version&&known.has(relation.version)){if(matchesVersion(relation.version,filter))indirectRefs.push({kind:'goal',id:goal.id,goalVersion:version,strategyId:id,strategyVersion:relation.version,primary:!!ref.primary});}else if(matchesVersion(null,filter))uncertain.push({kind:'goal',id:goal.id,goalVersion:version,strategyVersion:null,relationConfirmed:true,reason:'该目标版关联此战略，但准确战略版未记录。'});
      }
      const row={id:c.id,title:text(c.title),code:text(c.code),status:c.status,directRefs,indirectRefs,bindingState:'known'};
      if(directRefs.length||indirectRefs.length)cases.push(row);
      if(uncertain.length)unknown.push({...row,kind:'case',bindingState:'unknown',directRefs:[],indirectRefs:[],unknownRefs:uncertain,reason:'存在未能核对的历史关系，未计入该战略的已知Case关联。'});
    }
    const counts={goals:goals.length,goalKnown:goals.filter(g=>g.strategyVersion).length,goalUnknown:goals.filter(g=>!g.strategyVersion).length,cases:cases.length,unfinished:cases.filter(c=>c.status!=='closed').length,active:cases.filter(c=>c.status==='active').length,observing:cases.filter(c=>c.status==='observing').length,closed:cases.filter(c=>c.status==='closed').length,direct:cases.filter(c=>c.directRefs.length).length,indirect:cases.filter(c=>c.indirectRefs.length).length,unknown:unknown.length,caseUnknown:unknown.filter(r=>r.kind==='case').length};
    return {status:'ready',strategyId:id,version:filter,goals,cases,unknown,counts};
  };
  function periodSpan(value){
    if(typeof value!=='string'||!value.trim())return null;const v=value.trim(),year=v.match(/^(\d{4})\s*年?$/),quarter=v.match(/^(\d{4})\s*[年\s]*Q([1-4])$/i),dates=v.match(/\d{4}-\d{2}-\d{2}/g);
    if(year)return {start:year[1]+'-01-01',end:year[1]+'-12-31'};
    if(quarter){const y=Number(quarter[1]),q=Number(quarter[2]),start=String((q-1)*3+1).padStart(2,'0'),end=new Date(Date.UTC(y,q*3,0)).toISOString().slice(0,10);return {start:y+'-'+start+'-01',end};}
    if(dates?.length){const valid=dates.every(d=>Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d);if(valid)return {start:dates[0],end:dates.at(-1)};}
    return null;
  }
  function scopeHints(id,baseline,latest){
    const hints=[],selected=baseline.adoptedVersion?D.sVersion(id,baseline.adoptedVersion):null;if(selected&&selected.status!=='ready')return ['当前采用版的准确内容暂不可读，未用最新版本的范围或期间代替。'];const record=selected?selected.record:latest,span=periodSpan(record?.period),today=new Date(D.sNow()).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
    if(span&&span.end<today)hints.push((baseline.adoptedVersion?'当前采用版':'最新确认版')+'的已识别期间可能已结束，请核对；不会自动停用、续期或换版。');
    const scope=String(record?.scope||'').normalize('NFKC').trim();if(!baseline.adoptedVersion||!scope||!span)return hints;
    for(const other of D.state.strategies||[]){if(other.id===id||!other.s?.adoptedVersion||other.s.archived||rawState(other.id).status!=='ready')continue;const exact=D.sVersion(other.id,other.s.adoptedVersion);if(exact.status!=='ready')continue;const second=periodSpan(exact.record.period);if(second&&String(exact.record.scope||'').normalize('NFKC').trim()===scope&&span.start<=second.end&&second.start<=span.end){hints.push('另有采用中的战略使用相同范围且已识别期间可能重叠，请核对适用边界；不会自动替换任何采用版。');break;}}
    return hints;
  }
  D.sCard=id=>{
    const state=D.sReadState(id);if(state.status!=='ready')return {id,strategyId:id,status:state.status,reason:state.reason};const baseline=D.sBaseline(id),detail=D.sVersion(id,baseline.latestVersion),record=detail.record||{},body=typeof record.content==='string'?record.content:'',summary=record.summary||body.replace(/[#*`>]/g,'').replace(/\s+/g,' ').trim().slice(0,140),relations=D.sRelations(id,'all');
    return {id,strategyId:id,assetId:state.asset.id,status:detail.status,title:record.title??null,summary:summary||null,summaryDerived:!record.summary&&!!summary,scope:record.scope??null,period:record.period??null,owner:record.owner??null,source:record.source??null,latestVersion:baseline.latestVersion,adoptedVersion:baseline.adoptedVersion,adoptionState:adoptionState(state.strategy),archived:baseline.archived,hasNewer:!!baseline.adoptedVersion&&baseline.latestVersion>baseline.adoptedVersion,updatedAt:iso(state.strategy.s.updatedAt)||iso(record.confirmedAt),cloudVersion:number(state.asset.cloudVersion),cloudState:state.asset.pendingPublication?'pending':state.asset.cloudStatus||'local',baseline,counts:relations.counts,warnings:[...(detail.reason?[detail.reason]:[]),...scopeHints(id,baseline,record)]};
  };
  D.sDirectory=()=>{
    D.sEnsure();if(D.state.strategySimulation.readFailure)return {status:'failed',items:[],counts:null,total:null,reason:'本次战略目录读取失败，数量暂不可得；原记录保留。',failures:[]};
    const all=[],failures=[];let inaccessible=0;
    for(const strategy of D.state.strategies||[]){const state=rawState(strategy.id);if(state.status==='ready'){const card=D.sCard(strategy.id);if(card.status==='foreign')inaccessible++;else if(card.status==='failed')failures.push({id:strategy.id,status:card.status,reason:card.warnings?.join('；')});else all.push(card);}else if(state.status==='foreign')inaccessible++;else failures.push({id:strategy.id,status:state.status,reason:state.reason});}
    const prefs=D.sPrefs(),q=String(prefs.query||'').normalize('NFKC').toLowerCase(),items=all.filter(c=>(prefs.filter==='all'||prefs.filter==='archived'&&c.archived||prefs.filter==='active'&&!c.archived||prefs.filter==='adopted'&&!c.archived&&!!c.adoptedVersion||prefs.filter==='unadopted'&&!c.archived&&!c.adoptedVersion)&&(!q||[c.title,c.summary].join(' ').normalize('NFKC').toLowerCase().includes(q)));
    items.sort((a,b)=>prefs.sort==='title'?String(a.title||'').localeCompare(String(b.title||''),'zh-CN'):(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0)||String(a.id).localeCompare(String(b.id)));
    return {status:!all.length&&failures.length?'failed':!all.length&&inaccessible?'foreign':'ready',items,counts:!all.length&&(failures.length||inaccessible)?null:{all:all.length,active:all.filter(c=>!c.archived).length,adopted:all.filter(c=>!c.archived&&c.adoptedVersion).length,unadopted:all.filter(c=>!c.archived&&!c.adoptedVersion).length,archived:all.filter(c=>c.archived).length},total:!all.length&&(failures.length||inaccessible)?null:all.length,failures,reason:failures.length?'部分原战略暂不可读，未用0或其他对象替代。':!all.length&&inaccessible?'当前没有可访问的战略，未展开其他空间内容。':null};
  };
  function normalizeRef(input){
    let ref=input;if(typeof ref==='string'){try{ref=JSON.parse(ref);}catch(_){return null;}}
    if(!ref||accessState(ref)||!number(ref.version))return null;
    const kind=ref.kind||(ref.deliveryId?'delivery':'asset'),id=kind==='delivery'?ref.id||ref.taskId:ref.id||ref.assetId;if(!id||!['asset','delivery'].includes(kind)||kind==='delivery'&&!ref.deliveryId)return null;
    return {kind,id:String(id),version:number(ref.version),...(kind==='delivery'?{deliveryId:String(ref.deliveryId),...(ref.artifactId?{artifactId:String(ref.artifactId)}:{})}:{}),...(own(ref,'workspaceId')?{workspaceId:ref.workspaceId}:{})};
  }
  D.sReadSource=input=>{
    const inputState=accessState(input);if(inputState)return {status:inputState,ref:copy(input),reason:'原准确来源的权限或读取状态暂不可核对，未展开内容。'};
    const ref=normalizeRef(input);if(!ref)return {status:'foreign',ref:copy(input),reason:'原来源身份或空间不可核对，未改用当前资料。'};
    if(ref.kind==='asset'){
      const asset=(D.state.assets||[]).find(a=>a.id===ref.id);if(!asset)return {status:'missing',ref,reason:'原准确知识来源缺失。'};if(!belongs(asset)||denied(asset))return {status:'foreign',ref,reason:'原知识来源不在当前可读空间。'};if(failed(asset))return {status:'failed',ref,reason:'原知识来源本次读取失败。'};
      const rows=(asset.revisions||[]).filter(r=>number(r.version)===ref.version),blocked=accessState(rows);if(blocked)return {status:blocked,ref,reason:blocked==='foreign'?'准确知识子版或其嵌套来源不在可读范围。':'准确知识子版或其嵌套来源本次读取失败。'};
      if(rows.length>1)return {status:'failed',ref,reason:'该准确知识版存在重复记录，未选其中一份或改读当前正文。'};
      let r=rows[0];if(!r&&number(asset.version)===ref.version){r={version:ref.version};for(const key of ['workspaceId','title','category','owner','source','summary','content','body','excerpt','visibility','contentKind','bodyKind','contentRange','range','status','confirmed','confirmedAt','at','sourceManifest','manifest','metadata'])if(own(asset,key))r[key]=copy(asset[key]);}
      if(!r)return {status:'missing',ref,reason:'该准确知识版本未保存，未采用当前、上一版或云端正文。'};
      const recordState=accessState(r);if(recordState)return {status:recordState,ref,reason:'准确知识正文及其来源暂不可读，未使用其他版本替代。'};
      if(['draft','candidate','unconfirmed'].includes(r.status)||!rows.length&&r.status!=='confirmed'&&r.confirmed!==true)return {status:'missing',ref,reason:'该准确知识版本尚非本地已确认成果。'};
      const failedRefs=D.state.briefSimulation?.failedRefs||[];if(failedRefs.includes(ref.id)||failedRefs.includes('asset:'+(ref.workspaceId||D.state.workspace?.id||'local')+':'+ref.id+':'+ref.version))return {status:'failed',ref,reason:'该准确知识版本次读取失败，原引用保留。'};
      const range=r.visibility||r.contentKind||r.bodyKind||r.contentRange||r.range||'full',body=typeof r.content==='string'?r.content:typeof r.body==='string'?r.body:null;
      if(range!=='full'||!body?.trim())return {status:'body-missing',ref,reason:'需要本地已保存可读的准确全文；摘要、节选或只有云端正文不作为已接收原件。'};
      return {status:'ready',ref,title:text(r.title),body,source:text(r.source),owner:text(r.owner)};
    }
    const t=D.tTask?.(ref.id);if(!t)return {status:'missing',ref,reason:'原成果Task不可读，未读取其他来源。'};if(!belongs(t)||denied(t))return {status:'foreign',ref,reason:'原成果Task不在当前可读范围。'};if(failed(t))return {status:'failed',ref,reason:'原成果Task本次读取失败。'};
    const matches=(t.deliveries||[]).filter(d=>d.id===ref.deliveryId&&number(d.version)===ref.version);if(matches.length!==1)return {status:'missing',ref,reason:'原准确交付身份缺失或冲突。'};const d=matches[0],deliveryState=accessState(without(d,['artifacts']));if(deliveryState)return {status:deliveryState,ref,reason:'准确成果或其自身来源本次不可读。'};
    const receipt=D.eReceiptOf?.(t,d,ref.artifactId?{artifactId:ref.artifactId}:undefined)||t.e?.receipts?.[D.eReceiptKey?D.eReceiptKey(d):d.id+':'+d.version],received=receipt?receipt.received??d.received:d.received;
    if(ref.artifactId&&receipt?.status&&receipt.status!=='ready')return {status:receipt.status,ref,reason:receipt.reason||'所选原件的准确接收记录本次不可读。'};
    const receiptState=accessState(without(receipt,['materialStatus']));if(receiptState)return {status:receiptState,ref,reason:'准确成果的接收保全记录本次不可读。'};if(!received)return {status:'missing',ref,reason:'此准确成果尚未接收或接收来源不可核对，未读取远端消息。'};
    const artifacts=Array.isArray(d.artifacts)?d.artifacts:[];
    if(ref.artifactId){
      const originals=artifacts.filter(a=>a.id===ref.artifactId);if(originals.length!==1)return {status:'missing',ref,reason:'所选准确原件身份缺失或冲突，未改读其他文件。'};const original=originals[0];
      const originalState=accessState(original);if(originalState)return {status:originalState,ref,reason:'所选原件的准确来源本次不可读。'};const range=original.range||original.contentRange||'full',materials=(receipt?.materialStatus||[]).filter(m=>m.artifactId===original.id);if(materials.length>1)return {status:'failed',ref,reason:'所选原件的保全事实存在冲突，未选择其中一条。'};const material=materials[0],materialState=accessState(material);if(materialState)return {status:materialState,ref,reason:'所选原件的准确保全事实本次不可读。'};
      if(range!=='full')return {status:'body-missing',ref,range,reason:range==='excerpt'?'所选原件仅节选，未作为完整方案来源。':'所选原件仅摘要，未冒充方案正文。'};
      if(!['text','file'].includes(original.kind)||typeof original.content!=='string'||!original.content.trim())return {status:'body-missing',ref,range,reason:'该原件没有已保存的可读文本；不按文件名读取二进制或未选文件。'};
      if(material?.status!=='preserved')return {status:'failed',ref,range,reason:'所选文本原件尚未实际保全并核对字节，不能以整个交付标签代替。'};
      return {status:'ready',ref,range,title:(text(d.title)||'准确成果')+' · '+(text(original.name)||'所选文本原件'),body:original.content,source:text(d.source)||text(d.author),owner:text(d.author)};
    }
    const range=d.contentRange||'full';if(range!=='full')return {status:'body-missing',ref,range,reason:'成果正文仅为摘要或节选，未作为完整方案来源。'};
    if(typeof d.content!=='string'||!d.content.trim())return {status:'body-missing',ref,range,reason:'成果没有直接保存全文；请明确选择已接收的文本原件，不默读其他文件。'};
    const bodyArtifacts=artifacts.filter(a=>a.kind==='text'&&a.content===d.content&&(a.range||a.contentRange||'full')==='full');if(bodyArtifacts.length>1)return {status:'failed',ref,range,reason:'交付正文对应多个原件身份，须明确选择准确原件。'};const bodyArtifact=bodyArtifacts[0],bodyMaterials=bodyArtifact?(receipt?.materialStatus||[]).filter(m=>m.artifactId===bodyArtifact.id):[];if(bodyMaterials.length>1)return {status:'failed',ref,range,reason:'准确正文的保全事实存在冲突，未选择其中一条。'};const bodyStatus=bodyMaterials[0],bodyState=accessState([bodyArtifact,bodyStatus]);if(bodyState)return {status:bodyState,ref,range,reason:'准确正文对应的原件或保全事实本次不可读。'};
    if(artifacts.length?bodyStatus?.status!=='preserved':!(receipt?.fullyPreserved??receipt?.preserved??d.preserved))return {status:'failed',ref,range,reason:'准确正文尚未实际接收保全，未以摘要或通知代替。'};
    return {status:'ready',ref,range,title:text(d.title),body:d.content,source:text(d.source)||text(d.author),owner:text(d.author)};
  };
  D.sSources=()=>{
    const rows=[];
    for(const asset of D.state.assets||[]){if(!belongs(asset)||denied(asset)||failed(asset))continue;const versions=[...new Set([asset.version,...(asset.revisions||[]).map(r=>r.version)].map(number).filter(Boolean))];for(const v of versions){const ref={kind:'asset',id:asset.id,version:v},read=D.sReadSource(ref);if(read.status==='ready')rows.push({key:JSON.stringify(ref),label:'知识 · '+(read.title||'该版名称未记录')+' · v'+v,ref});}}
    for(const t of D.state.tasks||[]){if(!D.tTask?.(t.id))continue;for(const d of t.deliveries||[]){const choices=Array.isArray(d.artifacts)&&d.artifacts.length?d.artifacts.filter(a=>['text','file'].includes(a.kind)&&typeof a.content==='string').map(a=>a.id):[null];for(const artifactId of choices){const ref={kind:'delivery',id:t.id,deliveryId:d.id,version:number(d.version),...(artifactId?{artifactId}:{})},read=D.sReadSource(ref);if(read.status==='ready')rows.push({key:JSON.stringify(ref),label:'已接收全文 · '+(read.title||'该版名称未记录')+' · v'+d.version,ref});}}}
    return rows;
  };
  D._s={own,copy,number,text,iso,belongs,tree,denied,failed,accessState,raw,assetOf,rawState,metadata,normalizeRef};
})(window.Demo);
