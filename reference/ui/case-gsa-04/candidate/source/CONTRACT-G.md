> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# G48 v11 原型接口与写入归属

2026-12-04。用户已确认全部G48，规格为 openspec/changes/management-hub-goal-g-v11/spec.md，原48逐字保在evidence/approved-g48-original.md。仅独立v11及获准文档；v1–v10共408原件、生产源码、SDK/依赖不改。Pi/native SDK/模型/Provider/MCP/市场/真实云权限与远端ACK不接，有限本地模拟不证明真实服务。

## 分工和加载

- goal_domain：仅g-model.js/g-records.js。只读领域DTO与唯一Goal正式写服务，无DOM/actions/forms。
- demo_case_views：仅g-views.js/g.css。纯markup/modal配置，无业务写、无动作注册。
- a_context：仅g-assistant.js。沿A/S的统一助手薄接缝；非G全部委托原方法。
- root：g-seams.js、build/app/base/global-state及必要C/S/H/B/T接缝、README、构建、ZIP与最终证据。旧Goal写入口一律转新服务或拒绝，不留旁路。
- product_boundary_review：新proposal/spec/tasks、canonical修订11及原G稿仅前缀；author/independent各自仅指定evidence。

6份G JS在s-seams之后、views-home/app之前加载；g-model/records/views/inputs/assistant/seams依次。app render先gEnsure后A，sInstall后gInstall，gInstall最后调用gInstallAssistant。独立storage key optracall-management-hub-demo-v11，不迁移旧Demo。新增7内嵌源+CONTRACT-G，共77源（48JS/16CSS），含ZIP后78；最终以实际清单核验。

## 单一数据权威

Goal本身是本地业务对象，不自动创建Knowledge。canonical为goal.definitions（不可变准确定义数组）、goal.observations（稳定id的观察/更正/撤销追加数组）、goal.g内的judgements/notes/management/events/operations。goal当前字段和history只作兼容投影，绝不被旧Goal/K/C表单另写；history包含每份完整定义的战略准确关系。g读API只读canonical，原source refs不接管原件。

定义record：{version,kind:'quantitative'|'qualitative',title,definition,criteria,direction:'gte'|'lte'|null,target:number|null,unit,period,scope,caliber,owner,source,sourceRefs:[],strategyRef:{id,version}|null,externalConfirmedBy,externalConfirmedAt,receivedBy,receivedAt,reason,basedOnVersion,workspaceId}。新定量title/definition/direction/finite target/unit必需；定性title/definition/criteria必需。其余可缺且标未知，无固定百分比/季度/负责人。默认新表单quantitative/gte，但旧版未知direction不得补gte，用户修订时需明确。新定义接收后即当前定义，无独立采用版。

观测record：{id,action:'record'|'correct'|'withdraw',goalVersion,kind,value:number|null,text,observedAt:string|null,recordedAt,recordedBy,source,sourceRefs:[],unit,period,scope,caliber,supersedesId?,reason?,workspaceId}。new/更正均锁所选定义快照；更正/撤销追加关联原id不原位改原事实。withdraw不带新value，reason必需。不能无视同链已有更正再次改旧分支。record可补旧准确定义，结束后可补录/纠错；读/写逐层重核原记录资格。来源为asset/delivery的既有准确引用；判断另有观察证据ref。

goal.g={schema:11,revision:0,tracking:'active'|'ended',archived:false,round:1,summarySelections:{[goalVersion]:{recordId|null,reason,at,actor}},judgements:[],notes:[],management:[],events:[],operations:{},createdAt?,createdBy?,updatedAt?,legacy?:true}。

跟进记录{ id,goalVersion,text,source,sourceRefs,recordedAt,recordedBy,correctsId?,reason?,workspaceId }；判断额外{conclusion:'met'|'not-met'|'undetermined',evidenceRefs:[],judgedBy,judgedAt}，外部判断来源/人时与本地记录人时分开。evidenceRef={kind:'observation',id:recordId,goalId,goalVersion}。判断/更正只入其准确版，不自动结束；当前card称“最近记录的判断”而非已验证真相。

管理记录含action end/restore/archive/unarchive及准确goalVersion/round/actor/at/reason、结束的judgementId/evidence快照与conclusion。end可选同版有效判断（met/not-met/undetermined）或不作判断停止(conclusion stopped)，不能凭数值越线自动造判断；结束原因必需。不强制关联工作先结束。restore明确原因、round++，不恢复Case/Task。归档只收起，active/ended不变，取消归档不重开；归档本身不阻塞可读原目标上的普通管理。只有ended不可修定义，需恢复或新建。无硬删正式记录。

legacy仅迁移已知当前字段/历史/观察，稳定id可从既有内容派生，旧receivedAt/actor不编。没有history中的旧关系不能从current填；旧strategyId关系version null。旧current绝不造observation。若旧source/note角色混杂，原值保留并标legacy provenance不明，后续写观察不再覆定义。旧direction未知只禁阈值结论，不禁看原数值；原有效goalVersion/unit/period明确的旧观察可显示，未提供的额外口径不声称经专业验证。

## 领域API及安全DTO

统一读取状态ready/missing/foreign/failed（正文或定义缺失可body-missing）。资格依当前空间、顶层blocked/readDenied/readError/readable=false等及所选准确子对象/来源深层状态；不因另一未选记录拒读而全对象不可用。父容器自身不可读则对应区段不可读。缺失/无权/失败不返回title/actor/text，不借当前/其他版/缓存补全文。所有读取可重复，无新业务事件。

- gEnsure()：准备可读legacy/个人prefs/演示状态；不创造业务事实。
- gReadState(id) -> {status,goal?,reason?}，不ready不泄漏对象内容。
- gVersion(id,version) -> {status,goalId,version,record?,ref:{kind:'goal',id,version},reason?}。
- gKnownVersions(id) -> sorted numbers；gBaseline(id) -> {goalId,revision,latestVersion,tracking,archived,round} 或null。
- gPrefs() -> {query:'',tracking:'active'|'ended'|'all',archive:'active'|'archived'|'all',owner:'all'|'mine'|string,sort:'recent'|'title'}，默认未归档且跟踪中。
- gRecord(id,kind,recordId) -> {status,goalId,goalVersion,recordKind,recordId,record?,effective?,reason?}。kind observation/judgement/note/management/event。原被更正/撤销的可读记录仍可准确阅读，effective=false并标状态。
- gSummary(id,version) -> {status:'ready'|'none'|'conflict'|'incomparable'|'foreign'|'failed'|'missing',goalId,version,observation?:record,recordId?,manual:boolean,selection?,condition:'meets'|'not-meets'|'unknown',reason?}。只取本准确定义版有效记录，unit/period明确匹配；定义明确的scope/caliber也匹配。缺期间等不足不做确定对照。未指定时仅明确观察时间的唯一最新；同日值冲突、未知时间不猜不平均。人工选择只能有效同版匹配记录，未知观察时间可明确指定仍显示未知。指定被更正/撤销保失效指针/待核对，不自动fallback。
- gDetail(id,version?) -> { ...versionDTO,latestVersion,tracking,archived,round,baseline,summary,latestJudgement?,capabilities:{canRevise,canObserve,canFollowup,canEnd,canRestore,canArchive,canUnarchive}}。不传version默认latest，明确传版绝不fallback。
- gCard(id) -> 安全detail兼容展示DTO {id,goalId,version/latestVersion,title,kind,definition,criteria,direction,target,unit,period,scope,owner,source,summary,latestJudgement,tracking,archived,updatedAt,counts:{cases,unfinished,main,reference,unknown},warnings:[]}。
- gDirectory() -> {status,items,counts:{all,active,ended,archived}|null,total,reason?}。unknown/读取失败不假写0，可读空间计数。
- gHistory(id) -> {...detail,definitions:[versionDTO],observations:[recordDTO],judgements:[recordDTO],notes:[recordDTO],management:[recordDTO],events:[安全原事件],sections:{definitions/observations/judgements/notes/management/events:{status,reason?}}}。partial/foreign/failed与真实空分开，不截断原历史。
- gCompare(id,left,right) -> {...detail,left:versionDTO,right:versionDTO,canCompare,fields:[{key,label,before,after}],reason?}。只轻量字段/定义比较，未读部分不补齐。
- gRelations(id,version='all',scope='unfinished') -> {status,goalId,version,scope,cases:[{id,title,code,status,mainRefs:[],referenceRefs:[],goalVersion?}],unknown:[],counts:{cases,unfinished,active,observing,closed,main,reference,unknown},reason?}。主目标与额外goal参考分别来源、去重；准确版缺失列unknown，closed只可查看。
- gReadSource(ref)/gSources() 复用已有S准确K/E来源读取，返回同S source DTO；要覆盖准确revision/delivery/所选artifact/receipt自身状态，未选坏artifact不能阻断选中可读原件。来源列表/预览/预填/正式提交一律同检查。
- gCaseSummary(c)返回原cGoalSummary字段{id,version,currentVersion,title,current,target,unit,period,source,definitionSource,observationSource,observedAt,definitionReadable,observationReadable,readable,unknownBinding,hasNewerVersion,note,meta}，另加kind/criteria/summary/conclusion可显示。仅沿c.goalId+goalVersion；unknown/旧版缺失不补最新，定量raw条件未知仍可读原值，定性不显示0%或undefined。

所有DTO允许增加字段，既定字段含义不可静默变。输出安全clone，model内部raw用于服务不可外泄。

## 唯一正式写服务

共同input：{id?,operationId,expectedRevision?,expectedLatestVersion?,goalVersion?}。existing每次必核当前业务revision与当前head；所选准确旧goalVersion另锁，不用最新替换。原UI开表时隐藏机器基准，恢复稿保原值，UI不让用户手填operationId。new接收无目标基准，稳定op必需。所有动作指纹含对象/准确版/基准/正式payload，重复同op同payload只返原结果，不同内容/对象冲突；同op原记录不可读保持阻断身份，不当missing重放。

- gReceive(input)：{...,basedOnVersion?,title,kind,definition,criteria?,direction?,target?,unit?,period?,scope?,caliber?,owner?,source?,sourceRefs?,strategyRef?,externalConfirmedBy?,externalConfirmedAt?,reason?}。已确认定义全相同不造新版本/reason-only不造版；从准确旧版编辑保存仍创建下一head，旧版相同则no-op而非切当前。strategyRef必须准确可读新选择；旧ID-only未知允许在原版保留，不能补猜，明确变更需准确版。existing ended拒绝。new无任何Case/Task/K side effect。
- gSaveObservation(input)：{...,goalVersion,action:'record'|'correct'|'withdraw',recordId?,value?,text?,observedAt?,source?,sourceRefs?,reason?}。goalVersion必须原表单准确版；新记录unit/period/scope/caliber取这一版快照，非最新。recordId为被纠错/撤销原观察；reason于纠错/撤销必需。不改definition，不自动终止。
- gSaveFollowup(input)：{...,goalVersion,kind:'note'|'judgement',text,source?,sourceRefs?,evidenceRefs?,conclusion?,judgedBy?,judgedAt?,correctsId?,reason?}。判断text/basis清楚，refs逐个重核同版准确记录；外部人时未知不冒充录入者。更正追加关联原id；保旧判断与结束依据。
- gSelectSummary(input)：{...,goalVersion,recordId:string|null,reason?}。null清人工选择，非null为同版有效匹配记录，显式原因；不改变observations/definitions。
- gTransition(input)：{...,goalVersion,action:'end'|'restore'|'archive'|'unarchive',reason?,judgementId?}。end时可选有效同版judgement，否则stopped不作达成判断；记录准确依据快照。archive不结束，unarchive不restore。restore不重开关联业务。
- gQueryOperation(id,operationId)只读原记录，绝不重放。

统一result {ok,status:'saved'|'unchanged'|'duplicate'|'conflict'|'failed'|'unknown',goalId?,version?,recordKind?,recordId?,eventId?,operationId,message}。g业务writer原子更新goals与lastBusinessAt/lastSaved，D.save false或gSimulation.saveFailure回滚全部正式变更（不回滚个人稿）；unknownAfterSave为已本地保存但回执未知，提供原op核对。不要调用D.commit/render。g.state events原始权威，**不写第二份D.activity/homeActivities**；root从安全事件投影H/W。

D.state.goalSimulation={readFailure:false,saveFailure:false,unknownAfterSave:false}，另识别现有profile.readOnly/permissions.goalWrite=false/对象readOnly等写资格；model可读状态逐所选对象。别用无权记录当缺失造替代业务。

## 纯视图/表单合同

gPageMarkup()只输出目标tab内容；root保页头/页签。gReceiveModal({id?,basedOnVersion?,prefill?})、gReadMarkup(dto)、gObservationModal({id,goalVersion,action='record',recordId?})、gObservationMarkup(recordDTO)、gHistoryMarkup(dto)、gCompareModal({id,left?,right?})、gCompareMarkup(dto)、gSummaryModal({id,goalVersion})、gFollowupModal({id,goalVersion,kind:'note'|'judgement',recordId?})、gRecordMarkup(recordDTO)、gTransitionModal({id,goalVersion,action})、gRelationsMarkup(dto)。返回原D.openModal配置或字符串，不注册actions/forms。

通用data-id=goalId，data-version=goalVersion，data-record=recordId，data-kind=recordKind；策略选择data-ref(JSON)。form名g-save/g-observation/g-followup/g-summary/g-transition/g-compare/g-directory。各写表单hidden id/operationId/baseRevision/latestVersion/goalVersion，receive另basedOnVersion；root将operation/baseRevision/latestVersion等机器字段排除draftKey而保输入值以恢复旧基准；goalVersion及G接收basedOnVersion属于准确业务依据，进入draftKey，跨准确版不混稿；同业务依据恢复旧机器基准，保存时显式核冲突。sources字段hidden gSourceRefs，strategyRef hidden或select JSON；evidenceRefs hidden/select JSON。无需同义confirmed checkbox。

receive字段同服务，kind select quantitative/qualitative；量化direction select gte/lte（旧未知空选项）/target/unit；qual criteria textarea。首屏title/kind/definition及条件字段，period/scope/caliber/owner/source/external信息折叠；root按kind切hidden/disabled与required，保两类草稿输入不丢。reason改版必需、独立于caliber。

observation字段action/recordId/value/text/observedAt/source/reason；quant/qual条件显隐，观察时间默认空，当前录入时间由服务写不当观察时间。来源选择复用root source picker，view留# g-selected-sources（实际id g-selected-sources）。判断form kind固定、text/source/conclusion/judgedBy/judgedAt/evidenceRefs/correctsId/reason，notes无虚构conclusion。end form显示同版有效判断选择或‘不作判断停止’，默认不捏造达成。

动作names：g-open/receive/revise/history/compare/observe/observation-open/observation-correct/observation-withdraw/summary/followup/judge/record-open/record-correct/end/restore/archive/unarchive/relations/relation-version/relation-scope/open-case/prepare-case/prepare-task/open-assistant/source-picker/open-source/apply-source/source-return/retry/simulation/query/clear-filters。所有正式变更只经上列model服务。

## root原稿与助手接缝

- gOpenReceive({id?,basedOnVersion?,prefill?,frame?})；gOpenObservation({id,goalVersion,action?,recordId?,prefill?})；gOpenFollowup({id,goalVersion,kind,recordId?,prefill?})：仅打开原G未提交表单，旧用户稿冲突保两份，返回{ok,status:'draft'|'conflict'|'failed',form,message}。prefill可mode append/replace，追加不可丢原前缀。
- gPrepareWork({kind:'task'|'case',goalId,version,fields?,mode?})：原C/T未提交表单，不正式保存/执行。Case隐藏initialGoalRef与useGoalReference（可选主目标）由原Ccreate服务核对后同一次创建写goalId/goalVersion，不能新建后另写。Task沿B inputRefs保存明确文本快照（id/title/note/text及goalSource:{kind:'goal',id,version,observationRefs:[]}），不造Knowledge或新Task归属；Goal快照文本、来源/准确版均保，保存/读取/外发重核来源资格。原B inputRefs不是新GoalRef union，普通链接不当可信快照。
- gOpenExact(id,version)打开准确定义；gOpenRecord(id,kind,recordId)打开准确事实/判断。

G assistant owner={kind:'goal',id:goalId,purpose:'goal-management',basis:{kind:'saved',version},goalId,goalVersion,recordKind?,recordId?}。显式准确版/记录切换同步完整owner，老消息/候选原依据不重绑。aSourceKey已有recordKind/id沿用；普通打开不生成，有限模拟解释/比较0候选，明确准备才kind g-definition/g-observation/g-note/g-judgement/g-task-draft/g-case-draft；候选target锁goal/版/原事实/refs与baseline。白名单编辑仅内容字段，不能改locked身份/来源/正式确认意图。采用仅调上述root原稿API；不调用G正式服务，不添G metadata直接写权。未知、取消、配置、历史与并发仍A统一治理。

## root跨模块和验证

替换D.cGoalSummary/homeGoal/cResolveReference(kind goal)为同gVersion/gSummary安全读，C08编辑仍原C服务。S关系读所引用准确定义的strategyRef，不能用cached当前goal字段绕gVersion权限。H移除旧G canonical event投影后只追加可读原事件；W已知引用变更新提醒也原ID去重，不另成权威。搜索/准确深链转gOpenExact。旧management-save-goal/observation等所有写handler阻断或委托新G同服务，不留旧表单旁路。

正式冻结完整77源+3doc（spec+2canonical）+实际HTTP，作者全48、六宽主题(1440/1024/390×浅深)及必要继承、新非作者完整同候选验证，实际看图。源/原报告不变，真RED先全close并保完整原候选，再改下一候选；不拼旧PASS。所有在线读集关闭后再加已逐字回读ZIP，原408旧原型保持hash。正常本地交互/真正文本bytes与真实外部服务证明边界明确分开。

## 必要只读与承接补充

- gSummaryOptions(id,version) -> {status,goalId,version,items:[recordDTO + eligible:boolean,eligibilityReason],selection}，UI只展示原服务匹配/纠错资格，不另算。
- gCompareObservations(id,leftId,rightId) -> {status,goalId,left:recordDTO,right:recordDTO,canCompare,comparable,fields:[{key,label,before,after}],reason}。准确事实跨版可并列原值但不强算差额/趋势；对应gObservationCompareModal/Markup，action/form g-compare-observations，left/right为recordId。
- 定义/receive可选priorGoalRef:{id,version}作为上期准确来源，gVersion逐次重核；不构成父子目标树，不复制原实绩/判断/外部确认元数据。g-prepare-next从所看准确版准备全新接收稿，period与外部确认人时留空待新确认，原标准可作明确参考。assistant draftAction new同此入口，target仍锚原来源和baseline。
- followup judgement的evidenceRefs为multiple select，每个option一份JSON观察ref，root getAll解析；未选择为[]。正式sources仍gSourceRefs JSON array。

同日冲突落实：默认摘要按原观察日（所存观察时间的YYYY-MM-DD部分）选择最新日；该日存在多条有效匹配事实即待核，不以时分或录入顺序仲裁，原完整时间仍原样保留。人工指针与未知时间规则保持上文。

G准确来源补充：gReadSource逐层核D.state.assets/tasks最外集合及准确子版/接收材料父容器；gSources不能枚举被拒父集合的名称。gStrategyVersion(id,version)在原S准确reader前核strategies/assets父集合与所选原记录，G接收/比较/选择统一用此安全DTO；G关联目录对cases父集合不可读返回分态与未知计数，不假写空目录。已有Goal独立事实不因此被反向抹去。

来源选择器个人稿的sourceOwner复用原form.dataset.draftKey（已有route/form/Goal id/准确basis/kind/action/record身份），并锁原hidden priorGoalRef，进入picker draftKey；不再另列一份身份字段，不按每次新op拆稿。同原稿可恢复取消后未采用勾选，跨目标/准确版/记录不混；使用所选才更新原Goal稿，原稿正式提交成功或明确丢弃时清理仅所属picker稿。旧无owner选择器稿保原但不猜测套到任何Goal。

G键盘关闭统一走原G close动作：来源选择器Escape与取消都恢复原表单/准确frame/输入/焦点；G业务稿及G准备的原Case/Task稿沿同一返回路径。其他模块仍委托原D.closeModal，不另造关闭管理。
