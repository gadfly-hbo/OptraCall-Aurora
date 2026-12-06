| 条目 | 独立预期 | 实现/入口 | 本人证据与实跑 | 差异/结论及后续责任 |
| --- | --- | --- | --- | --- |
| T01-1 | 当前空间四项按Task计，外部无事实不伪造 | TaskCenter metrics；management counts | 全41查询用例；product-center-1440/390 | PASS本地计数；I04外部状态事实未接线 |
| T01-2 | 指标不跟随查询，点击消除冲突条件，结果另计 | TaskCenter metric/rows；C/P count URL | 全41 center metrics、C/P count导航 | PASS；提醒条/交付份未接WH/I04 |
| T01-3 | 本地/外部/时间分开，故障与未知不能当无 | TaskDetailPage local-external、TaskCenter failure | edge-oldv5-unknown；edge-failure-visible | PASS，原F02已修；外部最后已知真实时间未接I04 |
| T01-4 | 首次空、无匹配、需我处理未知、局部错分开 | TaskCenter Empty、TaskRoute/TaskPanel | 全41 query/failure/closed；edge-needs-unknown | PASS本切片；WH实际无需处理未证 |
| T02-1 | 两视图共用Task且无交易流程 | TaskCenter base/market | 全41 independent tabs；源码无另一根 | PASS |
| T02-2 | ready及外部历史视图保守纳入，旧来源待核 | market predicate、externalHistory | 全41 v5 unknown；edge oldv5/kanban | PASS本地ready/保守旧线索；真实handoff纳入I04未证 |
| T02-3 | 市场出现不代表发布或授权 | TaskCenter 空态；无外发写入口 | 全41 market empty；源码POST白名单 | PASS；实际发布/邀请/授权I04未实施 |
| T02-4 | 页签偏好独立并限定空间 | workspace key/all/market；DTO空间校验 | 全41 tabs；105客户端越空间反例 | PASS |
| T03-1 | 八状态、未结束默认、聚合/标记独立 | root-schema Task CHECK、labels/clean | 全41默认查询与无拖拽；105状态非法输入 | PASS；无非法旧JSON/旧状态兼容范围 |
| T03-2 | 未提交稿不是Task，saved draft真实存在 | TaskForm ordinary draft、create command | product UI创建/刷新；全41 decision draft | PASS；ready准备条件归I03B |
| T03-3 | 读/筛选/聊天/属性不直接切外态 | typed update whitelist；无SDK/chat写入 | 105 no-op/revision/HTTP非法status；全41查询 | PASS；外部事实驱动I04未实施 |
| T03-4 | 可信未交接draft/ready带理由终止且保ID | TaskManagement lifecycle/never | product terminate/reopen；105守门；edge未知禁动作 | PASS |
| T03-5 | 本地终止不等于外部停止 | lifecycle只可信never；按钮边界文案 | 全41 unknown no terminate；105 running拒绝 | PASS禁止伪造；真实停止/撤回I04未实施 |
| T03-6 | terminated恢复准备，done新需求关联新稿 | restore/followupOf；TaskDetailPage按钮 | 105同Case/done受控夹具；独立followup-duplicate真实未提交稿/保存新ID/draft；不是E完成验证 | PASS当前恢复/受控done消费者；真实E完成未证 |
| T03-7 | 关闭父级可读/纠错，不能开始新工作 | newWork/qualifyCorrection/parents事务 | 105 closed/missing原语；全41 closed correction | PASS本地；原要求内接收/验收I04未实施 |
| T04-1 | 局部搜索身份/摘要/人员/来源 | TaskCenter normalized search | 全41 query含摘要/来源；源码核executor未提供 | PASS当前字段；executor/I04、正文历史WH未证 |
| T04-2 | 全部/我负责；需我处理不能伪为空 | scope mine、needs Unknown Empty | edge-needs-unknown；全41 center scopes | PASS本地owner；WH真实Task提醒未接 |
| T04-3 | 可组合状态来源人员，清除只改视图 | TaskCenter Query/expanded/savePreference | 全41 center filters/metric reset | PASS当前owner/来源；executor/I04未证 |
| T04-4 | 最近业务变化等排序、缺日期后、浏览不改时间 | TaskCenter sort；更新仅command | 全41 query；105读取no-op时间不变 | PASS |
| T05-1 | 首次列表，看板与列表同查询并记忆 | TaskRows/同rows；Query.view | 全41 same-query；edge-kanban-visible两Task | PASS |
| T05-2 | 任务/状态/责任/来源/日期清晰，owner≠executor | TaskRows/TaskPriority/Source/NeedState | product center1440/390与edge-kanban-visible亲看 | PASS当前层级；executor/待处理真实数据后续 |
| T05-3 | 合并栏显示真状态，不拖拽丢Task | TaskRows 六groups，schema枚举 | 全41 list/kanban ID一致；源码无drag handler | PASS八合法态；非法旧状态不在新仓兼容范围 |
| T06-1 | 仅名称+明确Case必填，余项渐进 | TaskForm create；RootCommands.createTask | product-create-1440、真实POST保存 | PASS；Brief正文I03B |
| T06-2 | owner优先级及显式空，creator/time独立 | parents/selectedOwner；ownerEdited | product Project默认→清空→Host重开null；105 | PASS |
| T06-3 | 完整日期可选，不继承项目，不改状态 | date parser；TaskForm blank dueDate | product project有日期但Task空；105闰日反例 | PASS |
| T06-4 | ID/编号独立，同名非阻断，防重复保存 | randomUUID/root_counters/operation/start guard | 105幂等同键/异载荷；独立followup-duplicate真实同名警告与保存不同ID/编号 | PASS；多handoff同主体I04未证 |
| T06-5 | 文本/准确ref恢复，来源变化不覆稿 | ordinary/pending隔离、source warnings | 全41 decision→new source/UNKNOWN；edge recovered edit | PASS当前普通稿与refs；正式Brief manifest I03B |
| T06-6 | 关联后续是新未提交稿，不复制旧完成外部事实 | followupOf验证、create default fields | 105同Case/done受控夹具；独立followup-duplicate真实未提交稿/保存新ID/draft；不是E完成验证 | PASS准备消费者；旧要求参考I03B、真实完成I04未证 |
| T07-1 | 中心不取首Case；来源变化保输入/准确选择 | TaskCenter form explicit filter；TaskForm change | product-create默认空；全41 changed source/owner | PASS |
| T07-2 | 无Case可保稿或轻建后返回，不造杂项Case | TaskForm createCase→ManagementForm | 全41 lightweight Case returns intact Task draft | PASS |
| T07-3 | 主Case固定，同Case可信未交接同组织入口 | root SQL immutable；task organize/newWork | product组织→直属；105跨Case/源目标关闭；全41P入口 | PASS当前封闭组合；I04开放前须实际痕迹替换never |
| T07-4 | 父缺失/不可读保ID与Task内容，不伪直属 | TaskParent DTO、Source、TaskRoute fallback | 105来源分区不可读；全41local failure/snapshots | PASS本地分层；无跨空间旧数据迁入 |
| T08-1 | 轻属性可达，主状态无属性下拉 | TaskForm edit whitelist/update command | product-edit1440/390；105非法status HTTP | PASS |
| T08-2 | 优先级high/normal/low默认normal，仅管理 | priority parser，TaskCenter sort | product detail/high；105默认/invalid priority | PASS |
| T08-3 | executor来自未来交接，owner/actor分开 | TaskRoot owner/creator；UI不提供executor编辑 | product center/detail；HTTP keys拒绝executor | PASS禁止改派；实际executor/I04未证 |
| T08-4 | 属性前后值/actor/准确时间及纠错理由 | task_events同事务immutable；qualifyCorrection | 105 event rollback/commit ACK；edge58历史；全41closed | PASS本地；B/E快照实际不追改消费者未接 |
| T08-5 | 用途可选轻标签，无固定专业工作流/runtime | purpose字段；无Pi导入/旧TaskTypes | 105/task update；源码及BE06独立来源核对 | PASS |
| T09-1 | 三页签首次brief，记忆，编辑易达 | TaskDetailPage key/tab与edit入口 | product detail1440/1024/390；edge pane clicks；全41 | PASS壳/导航；B/E正文与动作明确未开放 |
| T09-2 | Task项/进展条/交付份不能混算 | metrics TaskRoot计数；未接数量暂不可得 | product center/detail；源码无status→份数换算 | PASS未知表达；真实条/份I04/WH未证 |
| T09-3 | 主体/当前归属/准确依据分清，助手不写状态 | Source/TaskReferences/Reader；助手disabled | product exactreader、detail side列；全41版本warning | PASS当前来源；Pi/A真实助手未接 |
| T10-1 | 完整源事件同ID投影，未来B/E/H共源 | root_events+task_events UNION；c.events | 105 eventID/目标归入；全41组织C/P投影 | PASS C/P；Brief/协作/Home/W未来消费者未证 |
| T10-2 | 准确时间/actor/当时归属，外部未知不补造 | event before.projectId；TaskReferenceReader | 105 histories；product process/reader；edge oldv5 | PASS本地事件；外部发生/接收/确认三时间I04未证 |
| T10-3 | Task/操作身份独立，UNKNOWN先查原回执 | root_operations digest/TaskClient.resolve | 105 lost ACK；全41两UNKNOWN；edgeunapplied CAS | PASS本地操作；handoff/delivery/Brief身份后续 |
| T10-4 | 新到旧/同事件去重/继续加载/发生时语境 | history revision DESC；50分页；TaskProcess去重 | 105同毫秒57；edge亲验58完整；全41分页53 | PASS当前源；H显示上限不参与源查询 |
