> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# P v5 分工与公共合同

权威：openspec/changes/management-hub-project-p-v5/spec.md（用户已确认P40）。各自仅写分配文件，不改v1–v4，不调用running summary。沿window.Demo/actions/forms统一委托；模块加载不调用尚未定义的modal/go/commit。

## 写入归属及加载

- root：p-model.js、旧app/base/global/c/home/task/inbox/search接缝、build、spec/tasks/result/README包证据。
- demo_case_views：仅p-views.js、p.css；覆盖D.views.project，包装D.views.cases的projects目录分支；Case本身留原视图。
- execution_navigation_inventory：仅p-records.js：创建/编辑/名称纠错、milestone、agreements、close/reopen及准确历史forms/actions。
- strategy_goal_inventory：仅canonical讨论稿/功能清单/根README，revision5、141/43/69/112。
- case_verification：只本change/evidence/author作者P40/布局/接缝；product_boundary_review：非作者，只evidence/independent与review-plan。
- 加载：旧base/global/views/W/home/c-model/c-records/c-relations/c-views → p-model → p-records → p-views → views-home → app。

## root提供的项目读模型

D.pEnsure()初始化projectSimulation={unreadableIds:[],failedSections:{[projectId]:['tasks'|'deliveries'|'milestones'|'agreements']}}、personal.caseDirectory.projects初始unfinished/all/list/recent，不改旧用户资料推断未知。

- D.pReadState(id)={status:ready|missing|foreign|unreadable,item}；p显式foreign或所属Case显式foreign都不可读；Case本身missing/unreadable时项目自身可读可保留。
- D.pProject(id)只返回ready项目；D.pBelongs(item)逐层inHomeWorkspace（undefined false）。
- D.pParent(p)=D.cReadState(p.caseId)；D.pWritable(p,kind='core')。
  - core/new-work/new-plan/agreement/reopen：项目可读，Case可读且active/observing；core还须项目active，reopen须项目closed。
  - fact/correction/close：项目可读，允许Case closed或暂不可读；close须项目active。parent foreign项目已不可读。closed可以记录既有节点事实/名称纠错，不能借纠错新增计划/改变主Case。
- D.pDenied(p)错误反馈；D.pNow/Uid/Actor/Time沿C真实ISO/操作者及未知旧时间。
- D.pWork(p,{status='all',query='',owner=''}={}) → {tasks,filteredTasks,anomalies,projects不需要,total,done,reviewTasks,mine,all,deliveries:[{task,delivery}],receivedCount}。
  valid task.projectId=p.id且task.caseId=p.caseId且当前空间；同projectId且本地另Case为anomalies，foreign不显示；提醒仅valid tasks明确归属的W05可见来源，mine/all同W。
- D.pSectionState(p,section) → ready|failed。UI对failed区数量显示暂不可得，不用内部缓存冒充新鲜可读；其他区不清空。
- D.pChangedAt(p)仅准确项目事件时间；D.pTime(iso)未知明确，不解析“今天/12月”补日期。
- D.pDirectory()兼容cDirectory shape，caseIndex projects时D.cDirectory委托它：filter unfinished|closed|all，scope all|mine，sort recent|due|title；query/view沿共用caseQuery/caseView键且分别记忆。D.actions case-index/filter/view/scope/sort沿C可用。
- D.pEvent(p,{id?,kind,text,detail?,snapshot?,at?,actor?,view?})：写p.events一次，并同id进Case/H（Case暂不可读可等读取时由source合并；不借机覆盖Case资料），不自动save/render。D.pCommit=commit。
- D.pHistory(p)完整项目事件/已知旧原记录，时间倒序同id去重，未知末尾；root后续任务业务事件通过pAdoptWorkEvent保留发生时projectId，不根据迁移后归属改历史。
- D.pOpenWorkDetail(detail,event)非P记录旧任务brief/delivery等准确打开由root负责。
- D.pCanMoveTask(t,targetProjectOrNull,caseId)：仅当前空间同Case且从未交接（无dispatch/executor/remote/delivery且draft|ready）；目标项目/Case均active可写。root注册p-organize-tasks/modal/form与p-remove-task（可采用同一modal）。
- D.actions p-task-filter(data-value), D.forms p-task-query(name=query)/p-task-owner(name=owner)维护ui.projectTaskFilter/Query/Owner；p-tasks(data-id,data-filter)进入项目并滚动#p-tasks；p-inbox(data-id,data-scope)限定项目打开W。
- D.actions project-assistant(data-id)当前项目助手；p-assistant-prepare(kind task|milestone|agreement|edit)打开未提交表单；root对app统一面板接入。
- D.actions p-retry(data-id,data-section?)恢复合成故障，p-demo-scenarios供设置/帮助入口；无真实网络。

## p-records作者提供的公共API

保留所有原始project.agreements/milestones/deliveryNote/history，不用当前人/时间补旧值；可选book内部schema，但公开DTO如下：

- D.pEnsureRecords(p)；D.pAgreement(p,version?) → null或 {version,text,refs:[],actor,at,reason,legacy?}。当前版若空文本明确已清空，不回退模板/旧版；准确旧版可读，missing返回null。refs复用C准确goal/strategy/asset/本Case已接收delivery选项。默认Task只有非空已保存版才带入。
- D.pMilestones(p) → 最新本地节点数组 {id,version,title,due:'YYYY-MM-DD'|'',legacyDate?,note,state:'pending'|'done'|'cancelled',taskIds:[],refs:[],actor,at,versions:[...]}；taskIds当前项目可选，历史不静默删；原date无年份保legacyDate。完整版本空间逐层过滤。
- D.pClosures(p) → [{id,round,outcome:completed|terminated|null,reason,at,actor,refs:[],snapshot,reopen?}]；D.pRound(p)。每轮结束保原文，恢复不动Task/Case/Goal/Cloud。legacy closed未知类型不补completed。
- D.pOpenRecord(p,{kind:'agreement'|'milestone'|'closure'|'reopen'|'edit',recordId?,version?,eventId?})准确只读。D.pOpenEvent(projectId,eventId)经原route/view再展开准确记录；不能latest fallback。UI历史更多只分页显示，不截数据。
- 表单都检查pWritable；operationId去重、expectedVersion/round防过期，但operationId不进入draftKey、不恢复hidden。普通refs/reference/taskIds checkbox允许草稿，confirmation不恢复。
- 每正式动作D.pEvent一次，detail统一{kind:'p-agreement'|'p-milestone'|'p-closure'|'p-reopen'|'p-edit',id:p.id,recordId?,version?,snapshot?}，root用于C/H准确回看。new版本不能继承legacy标记制造重复旧事件。

### 注册动作/form（UI按这些名字调用）

- new-project(data-case) / form create-project(caseId,title,description,expected,owner,due)
- edit-project(data-id) / form edit-project(id,title,description,expected,owner,due)
- p-correct-name(data-id) / form p-correct-name(id,title,reason)仅留痕登记更正。
- add-milestone(data-id) / form p-milestone(id,title,due,note,taskIds[],refs[])；p-edit-milestone(data-id,data-record)同form+recordId/expectedVersion。
- toggle-milestone(data-id,data-record)：pending↔done fact，一键事件；旧data-index入口需安全兼容或明确拒绝不能数组错位。p-cancel-milestone(data-id,data-record)表单reason，可恢复取消节点但属于new-plan（closed不允许）。p-correct-milestone仅更正既有名称/日期/note，reason必填，不新增任务关联。
- project-agreements(data-id) / form p-agreement(id,text,reason,refs[])，明确未设置/模板只到草稿；p-agreement-template(data-id)打开含建议模板的未提交草稿。p-agreement-history/p-agreement-open(data-id,data-version)准确旧版。
- complete-project(data-id) / form complete-project(id,outcome completed|terminated,reason,refs[])；新文案“结束项目”，closure snapshot含unfinishedTasks/milestones/pending，不要求清零。
- reopen-project(data-id) / form reopen-project(id,reason)，Case closed先引导到Case，不能自动重开Case。p-closure-open、p-history-event、p-more-history按需注册。

## UI作者合同

单页详情以范围/预期/任务/本项目W同源提醒为主；节点/成果/约定按需details展开；history入口可折叠/加载。Project own ready但parent unavailable保本页可读区，Case摘要只读cResult且版本/警告显示，不用裸result。

- 项目任务列表通过pWork valid/anomalies，roles分清，不把异归属当正式项目任务；p-tasks精确待验收选择；已结束Project/Case无new-work入口但既有Task仍可进。
- 成果仅pWork.deliveries已接收，显示delivery.review而非task.status，保全单独；预览调用root p-delivery(data-id project,data-task,data-delivery,data-version)，进入任务p-delivery-task同准确交付。
- 约定显示pAgreement准确版、未设置/已清空/模板区分，可看历史；root D.pAgreementImpact(p) → 实际当前/历史引用Task数组，每项{task,current,versions,hasNewer}供新版提示。
- 项目目录保留两二级tabs，Case tab继续原视图；pDirectory list/cards fields/状态/本人/日期排序，默认未结束，别改Case过滤控件；父Case未知不猜名称。
- p状态active/closed outcome决定文案“已结束·完成/终止/旧类型未明确”；遗留work可处理，new要求guard。
- root可通过pUI helpers沟通缺口，先不自造与公共模型冲突的schema。
