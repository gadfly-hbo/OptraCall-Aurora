> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# C v4 并行实现合同

先读 `openspec/changes/management-hub-case-c-v4/spec.md`。各自只写指定文件，不改v1–v3、不调用running summary、不做真实外呼。现有helpers沿D=window.Demo，actions/forms全局委托，root负责app/build/旧模块接缝。

## 分工与加载

- root：c-model.js、app/base/global-state/home-model及旧模块适配、文档/集成。
- demo_case_views：c-views.js / c.css。仅Case目录/详情；覆盖D.views.cases/case，不改项目详情。
- execution_navigation_inventory：c-records.js。C11–15决策/反馈/摘要/关闭重开/历史动作、只读准确记录弹层。
- strategy_goal_inventory：c-relations.js。C08目标/战略参考绑定、准确版本/实绩摘要及引用选择/读取动作。
- case_verification：仅本change/evidence作者验证脚本，C46/布局，不写实现。
- product_boundary_review：非作者，仅本change/evidence/independent及review-plan，候选固定后独立真实UI。

build顺序：base/global-state/旧views/W/home-model → c-model → c-records → c-relations → c-views → views-home → app。模块注册时不可调用尚未定义D.openModal/go/commit，只在动作时调用。

## root提供的Case数据/方法

- `D.cEnsure()`初始化新字段和legacy边界。`D.cCase(id)`只返当前空间可读Case；`D.cWritable(c,kind)` bool：closed只允许kind=correction|feedback|view；其他拒绝并由调用者D.error/toast。
- `D.cNow()`ISO、`D.cUid(prefix)`、`D.cActor()`当前操作者、`D.cTime(iso)`未知旧时间明确标记。
- `D.cEvent(c,{id?,kind,text,detail?,at?,actor?,source?,snapshot?})`：向c.events追加唯一事件并同id投影homeActivities，不自动save/render。新事件默认真实时间/操作者；legacy缺失不补造。
- `D.cCommit(message)`=save/render/toast；所有作者动作写完event后调用；表单成功先closeModal。`D.cOpenEvent(caseId,eventId)`打开精确记录由records作者提供。
- `D.cWork(c,{status,query,owner}={})`：{tasks,filteredTasks,direct,projects,groups:[{project,tasks}],anomalies,mine,all,reviewTasks,done,total}。mine/all均W05同一可见源，明确task归此Case才纳入，非关键字猜测。异常任务单列，不自动修归属。
- `D.cDirectory()` → {index:'cases'|'projects',query,filter,scope,view,sort,cases,projects,rows,totalCases,totalProjects,resultCount}，rows已过滤排序；scope all/mine/pinned；filter all/unfinished/active/observing/closed；sort recent/priority/title。UI动作case-index/filter/view/scope/sort及input=case-index-search由root注册；UI只渲染，事件重绘保焦点。
- c-views继续使用new-case/edit-case/link-case-goal/case-tab/case-assistant/new-task/new-project。case-tab根登记data-tab；task筛选root用case-task-filter(data-value),case-task-query表单(name=query),case-task-owner(name=owner)；D.ui.caseTaskFilter/Query/Owner。
- `D.cOpenInbox(caseId,scope='mine')`明确W05该Case上下文；root加case-reminder-scope(data-value mine|all)与D.ui.caseReminderScope。
- Case基本字段沿旧结构，补priority high/normal/low、createdAt/By、updatedAt/events；closed普通edit拒绝，`case-correct-name`只更正名称并留原因。
- root注册`case-change-status`数据id/value(active|observing)；create-case/edit-case表单字段title/description/expected/owner/priority（创建补充区可折叠），名称必填，双提交防护/重名提示root。

## records作者负责的公共API与状态

你可选内部持久schema，但必须保留legacy原文并向root/UI提供下列稳定视图：

- `D.cEnsureRecords(c)`初始化/legacy只标已知，不拿当前时间/操作者回填。
- `D.cDecisions(c)` → 当前记录数组，每项 `{id,version,title,reason,owner,at,state:'active'|'replaced'|'withdrawn',refs:[],supersedesId?,versions:[...]}`；不同议题active可多项。
- `D.cFeedbacks(c)` → `{id,version,text,observedAt,source,actor,at,state:'active'|'inactive',refs:[],versions:[...]}`。
- `D.cResult(c)` → `{text,source,at,version,feedbackId,refs:[],warning,legacy,unknown}`；正式摘要权威为c.resultRef={feedbackId,version}，不要写第二份c.result。旧c.result只读legacy fallback。更正不自动升级摘要引用；不再采用要warning。
- `D.cHistory(c)`全量按准确时间倒序/同id去重，未知时间单列末尾；`D.cClosures(c)` → 轮次闭环数组，所有旧结束依据保留。
- rootCase新建不预建决定反馈。records注册原名case-decision/feedback/close-case/reopen-case +新case-decision-correct/replace/withdraw、case-feedback-correct/inactivate、case-set-result、case-record-history、case-more-history；每动作dataset.id=CaseId，dataset.record=recordId，dataset.version可选。
- forms可自行命名但基本case-decision含title/reason/owner，case-feedback含text/observedAt/source；反馈两submitter决定普通追加或同时setSummary（可用button name=useAsResult value=yes、event.submitter读取）。空观察/来源须给可理解校验，不伪造事实。
- `D.cOpenRecord(c,{kind:'decision'|'feedback',recordId,version})`准确只读；D.cOpenEvent识别detail.kind decision/feedback/case-edit/closure/reopen/goal/ref，无法读准确版显示缺失不跳latest。root可补非record detail helper。
- `D.cPrepareFromDecision(caseId,recordId,version)`可调用root `D.cPrepareTask(caseId,{decisionRef,title?,background?})`，只预填草稿不提交。UI给“准备任务草稿”。
- closed：允许既有记录更正/撤回与事实反馈补录，不允许新决定/替代（新经营选择），结束/重开记录outcome completed|terminated、reason、actor、at、round；在途任务不改。
- 每正式动作调用cEvent一次；同id供H投影，UI不要另造业务历史。记录参考可复用relations下方API，UI缺少该API时运行时再调用。

## relations作者负责的公共API

- `D.cGoalSummary(c)` → 兼容H `{id,title,version,currentVersion,readable,definitionReadable,target,current,unit,period,source,note,...}`。旧目标可从准确history取定义，只从匹配版本/期间/单位的observations取实绩；未知不混用。`D.homeGoal=c=>D.cGoalSummary(c)`覆盖首页同口径。
- `D.cReferences(c)` → 参考数组 `{kind:'goal'|'strategy'|'asset',id,version,label?}`；主目标沿goalId/goalVersion，参考存c.references，不能重复当主目标汇总。
- `D.cReferenceOptions(c)` → [{value: JSON.stringify(ref),label}]，可包括当前空间已确认goal/strategy/asset及本Case已接收delivery（kind delivery,id=taskId,deliveryId,version），注明准确版及未知可读性。
- `D.cResolveReference(ref)` → {readable,title,version,content,source,period,reason,meta}；不跨空间，不把旧缺失字段补当前值。`D.cOpenReference(ref)`准确只读弹层，版本缺失明确未知。
- 注册link-case-goal表单（主目标选择含准确version，明确改版）；case-goal-detail以dataset.case=CaseId回读绑定；case-references打开轻量管理modal（多参考，固定版本），case-reference-open通过data-ref JSON安全读取。
- 所有关联写入都检查closed及space，cEvent保存原新引用，不改Task/Goal/Cloud。没有独立策略对象时不假称已实现策略管理。

## c-views布局与读写

默认列表/卡片可切，目录各自条件与当前空间总量/筛选量明确。详情五页签；概览待处理直接复用D.inboxHomeRow（home.css沿用），以Case scope的mine/all列表前几条呈现并查看全部。结果读cResult、有效决定读cDecisions(active)、关联读cGoalSummary/cReferences；不要读旧c.result/当前goal裸值。

closed：保留任务处理/反馈补录/名称纠错/历史，核心编辑/关联/新决定/新Task/Project隐藏或给明确重开入口；别把closed当不可访问。所有对应提交也校验。

空态/错误：root提供D.state.caseSimulation={unreadableIds:[],...}及case-retry；页面能保留不受影响内容，真实权限/云故障仍为模拟。index view无对象不创建替代Case。
