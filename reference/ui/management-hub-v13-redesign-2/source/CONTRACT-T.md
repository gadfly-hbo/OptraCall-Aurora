> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# T v6 实现分工与共享合同

权威 `openspec/changes/management-hub-task-t-v6/spec.md`，用户批准 T01–T10 44项。只迭代独立原型，不接生产/真实Pi/模型/外部服务，不改v1–v5。

## 文件归属 / 加载

- root: t-model.js（读模型/目录/过程/边界），旧app/base/global/home/c/p/W接缝、build、README及打包。
- demo_case_views: 只 t-views.js / t.css，覆盖任务中心、包装单任务详情，不修改旧views-tasks.js。
- execution_navigation_inventory: 只 t-records.js，覆盖任务创建/编辑基本信息/终止恢复/后续草稿/过程记录查看actions/forms。
- strategy_goal_inventory: 只本change/evidence/author 的作者浏览器验证脚本与报告，不改源。
- product_boundary_review: 新spec/proposal/tasks和canonical两份文档。
- 独立reviewer另行固定完整候选；任何agent不调用running summary。
- 加载：旧views和W/H/C/P全部 → t-model → t-records → t-views → views-home → app；app依次c/p guards、tInstallGuards、原有tracking，root保持包装顺序。

## root 读模型 / 过程 API（视图与记录作者使用）

- D.tEnsure() 初始化 personal.taskDirectory={all:{filter:'unfinished',query:'',scope:'all',view:'list',caseId:'',projectId:'',person:'',sort:'recent'},market:同shape}; taskSimulation={localError:false,remoteError:false}。不推断旧事实。
- D.tTask(id) 仅Task本身当前空间可读（沿homeTaskInSpace，不因父缺失删除）；D.tEnded(t) done|terminated；D.tHanded(t) 明确dispatch历史（含不可读存在防误操作），D.tHasExternalClues(t) 兼容旧executor/cloud/delivery/status。
- D.tSource(t) → {caseState:D.cReadState,projectState:D.pReadState或null,case:ready时对象,project:ready且同Case对象,anomaly:boolean,warnings:[string]}。projectId存在而missing不可说直属。D.tCanNewWork(t) 核Case active/observing，项目若有须active可读同Case且tasks区ready；D.tCanTerminate(t) 从未交接/无线索且draft|ready；D.tCanRestore(t) 同样但terminated且父可新工作。
- D.tStatus(tOrString) → 文案（running外部执行中/terminated已终止/unknown待核对）；D.tPriority(t) high|normal|low，默认normal；D.tPriorityLabel(t)。D.tPending(t) 未pulled且当前空间事件；D.tPendingDeliveries(t) 已received且未review准确delivery去重。
- D.tNeeds(t) → W05可见scope mine活动条目，仅明确taskId当前Task；D.tNeedTaskIds() Set；D.tIsMine(t) 当前profile.id或name对应owner。
- D.tPrefs() 返回当前all/market的独立目录偏好；D.tDirectory() → {prefs,market,all:当前空间Task数组,base:当前tab全部Task,rows:筛选排序后,counts:{all,ready,collaborating,review},needsCount:当前rows需我Task数,reminderCount:提醒条数,localError,remoteError,offline,isNew,hasFilters}。metrics固定当前空间未受目录filters影响。market含ready或曾交接或external线索待核。
- D.tChangedAt(t) ISO准确业务时间戳或0；D.tSummary(t) 轻summary/title/brief背景文本；D.tTime ISO未知明确；D.tUid(prefix), D.tNow(), D.tActor()沿C。
- D.tEvent(t,{kind,text,before?,after?,detail?,occurredAt?,receivedAt?,confirmedAt?,actor?}) 存task.events完整源，event含id/at/actor/Case/Project发生时id/detail；同id投影C/P/H，Hcap100不截Task源；不commit。默认现在管理确认时间，不替外部发生时间补值。
- D.tHistory(t) 完整typed events +旧history（明确旧日期/actor未知），按准确时间倒序未知末尾、去重；D.tOpenEvent(t,event) root默认查看准确详情，records作者可覆盖/调用。

## UI作者约定

任务目录中心统一读tDirectory，全部/市场、过滤、scope、view、search/sort动作可在t-views注册（前缀t-），保留旧task-center-tab/task-filter/task-view/task-search别名；指标data-action=t-metric value all|ready|collaborating|review，清冲突筛选/可切all，点击后精确。

单Task详情可包装旧D.views.task，保留brief/dispatch/delivery原内容；建议用临时DOM解析HTML修改header/aside/tabbadge，避免重复B/E流程。按tSource不显示父未读缓存；添加轻编辑、Task过程、合法终止/恢复、done后续草稿、归属整理入口。过程默认轻入口data-action=t-history id，基本信息t-edit，终止t-terminate，恢复t-restore，后续t-followup，整理复用p-organize-tasks（项目参数按root桥接）。本地状态/外部最后已知+时间分层；本地失败unknown不归零；不加已交接“直接停止”按钮。

## records作者约定

覆盖new-task/task-create；任务center无显式Case不选第一条；可用过滤caseId，否则空选项；from Case/Project dataset.case/project/decisionRef沿用。父无可用仍允许未提交草稿，需显式Case才正式保存；给轻建Case入口。必填title+source，其余details。owner显式空保空，creator/time另存；完整due无自动继承；priority默认normal；uniqueid/code+operationId防双提、同Case同名提示非阻塞。当前form名字task-create继续供W草稿恢复，exactrefs沿pTaskAgreementFields和原contextPicker方式。source change只更新未用户编辑默认；decisionRef跨Case必须显式核对/移除（hidden不恢复），agreement精确版本不替latest。草稿key稳定，禁止恢复operationId/确认；根接缝会协助。

注册actions/form t-edit（属性变更记录old/new，不改执行状态或外发snapshot；ended需reason）；t-terminate/restore理由必填，submit时重新查资格；t-followup仅new-task未提交草稿，followupOf固定原Task，optional copyRequirements显式checkbox，不复制外发/交付/验收。t-history展示tHistory首批+加载更多，事件打开t-event id+event。所有写用tEvent记录；提交前查Task/父边界/expectedVersion/operationId防过期和双提。

root tInstallGuards在所有actions/forms后安装：父结束限制brief扩要求/新轮dispatch/assistant apply，保留pull/review遗留事实；p organizerTask入口；现有brief/dispatch/pull/review等源事件接缝由root保证，避免双写。
