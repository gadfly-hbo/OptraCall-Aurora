# G01–G07：v10 只读源码盘点

调查对象为 v10 C4：`index.html` SHA256 `2a5773df91286b9570cc5818a205650da57a2ef78faf4c30124b6e20d5985748`，1,600,901 bytes。只读源码及已确认规格；未改原型、未运行业务写入测试、未启动浏览器。以下是现状与讨论建议，不表示 G 已获确认。

## G01 目标与实绩概览

- **已有 UI**：`views-assets.js:75` 的 `goalsView()` 显示期间、目标版次、名称、最新实绩、确认目标、单位、口径说明、负责人、单一来源、主目标关联 Case 及四个动作。主页面为 `views-assets.js:63` 的 `D.views.management`，S37 在 `s-seams.js:194` 包装它，目标分支沿用旧界面并过滤当前可读 Goal，可附战略筛选（`s-seams.js:198`）。没有目标自己的搜索、状态筛选、排序、分页或专门空态；空数组只剩底部说明。
- **实际计算**：`views-assets.js:77` 为 `target>0 && current!=null ? clamp(current/target*100,0,100) : 0`。只画进度条，不生成达成状态；没有使用 seed 的 `baseline`，没有越低越好、零/负目标或定性模型。无实绩也画 0%，超过目标也只画 100%。
- **跨版缺口**：卡片直接读 Goal 顶层 `current/target/unit/period`（`views-assets.js:78`），不验证实绩所属版、期间、单位。修订保存不清旧 `current`，因此可把旧实绩配新目标/新单位显示并算进度。Case/Home 已有另一套严格匹配，不能把两者视作同口径。
- **待决定**：匹配实绩的选择规则、缺失/不匹配应显示待核对而非 0%、进度是否保留及方向模型 **[UI+spec]**；是否需要目标目录轻筛与独立详情 **[UI+spec]**。趋势、定性、归档均是新增能力，当前不存在。

## G02 接收已确认目标

- **已有 UI**：`views-assets.js:143` 的 `receiveGoal(goal)`，由 `management-receive-goal`（`:146`）打开。字段为名称、数值 target、unit、period、owner、可选 `strategyId`、source、note，另 required 确认 checkbox。新建默认 unit `%`、period `2026 Q4`、owner `林悦`，不是按当前日期或用户推导。
- **实际提交**：`management-save-goal`（`views-assets.js:148`）检验 confirmed、非空 title 与有限数值 target；HTML 另将 unit/period/owner/source 标 required。建立稳定 Goal id、v1、空 observations、current/baseline 为 null，写一份定义 history。不会创建 Task、Case、资产或云发布。没有已接收 E 成果/K 准确版的选取、原件引用或正文导入入口。
- **待决定**：最小接收内容与渐进字段、是否保留同义确认 checkbox、默认人/期间处理、数值以外类型 **[UI+spec]**；外部确认者/确认时间/确认依据与本地接收者/准确接收时间分字段 **[UI+spec]**；准确来源选取是否复用 S 的轻接收经验 **[UI+spec]**。不能宣称已有原件治理。

## G03 接收目标新版本

- **已有行为**：`management-revise-goal`（`views-assets.js:147`）按 id 取当前 Goal 复用接收表单，预填当前字段。保存无条件 `goal.version++`（`:151`），将新版本定义追加到 history（`:152`）；原 Case 的 goalId/goalVersion、observations 与顶层 current 均保留。没有目标自己的最新确认/当前采用双指针，也没有停止采用、结束、归档或恢复。
- **定义快照缺口**：新 history 记录有 title/target/unit/period/owner/source/reason/date，但不写 strategyId、strategyVersion、strategyRef；note 被当 reason 存，未将口径与修订理由分开。旧 `prepare()`（`views-assets.js:34`）在缺 history 时只按当前定义合成一份快照，并把 `goal.period` 放进 date；这不是可核对的原接收时间。
- **可靠性缺口**：原表单只有 id，无固定基准版/修改版本/operationId；handler 按提交时当前 Goal 直接递增，没有目标专属并发冲突、无变化处理、重复提交幂等或结果未知回查。修改了单位/期间后，旧实绩仍存在但是否可对照尚无 G 自身规则。
- **待决定**：定义不可变快照应包含哪些字段、修订后实绩显示和换版规则 **[UI+spec]**；是否只管理确认版本而不增加独立采用生命周期 **[spec，若增加则 UI+spec]**；幂等/冲突/失败/旧草稿基准处理 **[UI+spec]**。不自动升级 Case 准确引用是既定 C08 边界。

## G04 记录实绩

- **已有 UI**：`management-observe-goal`（`views-assets.js:155`）打开 value、截至 date、source、note，显示当前目标 vN；默认 value 为顶层 current、date 为上海当天、note 为 Goal 顶层 note。
- **实际提交**：`management-save-observation`（`views-assets.js:159`）仅检验 Goal 存在与 value 有效。保存时从提交当下 Goal 复制 goalVersion/target/unit/period（`:161`），`unshift` 记录，再覆盖 Goal 顶层 current/source/note（`:162`）。不是按截至日期排序，后补早期数据也成为顶层“最新”；表单没有冻结基准，打开后 Goal 升版可能被记到新版本。
- **来源混用**：同一 `goal.source`/`goal.note` 先存定义确认依据/口径，记录实绩后改为实绩来源/观察说明。下一次修订会预填实绩来源；当前版准确读取也以顶层 Goal 作定义，可能把实绩来源称为确认来源。旧 history 的独立快照可能保留早期定义来源，但这不能修复当前版字段混用。
- **待决定**：定义来源、观察来源、口径、观察说明、修订理由分开 **[UI+spec]**；截至时间 vs 录入时间/操作者、补录选择哪个目标准确版、当前实绩按何规则选取 **[UI+spec]**；更正/撤销或留痕、附件准确来源/可比性只记录还是阻断 **[UI+spec]**。当前不核验样本成熟度、来源真实性，也不自动改 Case/Task。

## G05 版本与跟进记录、准确阅读

- **已有 UI**：`management-goal-history`（`views-assets.js:165`）在同一 detail panel 分两组列所有定义 history 和所有 observations；定义行仅 vN/target/unit/date/reason/source，观察行 value/unit/date/source/note/goalVersion。页头用当前 Goal 的 title/period/owner，观察缺 unit 时还回退当前 goal.unit。没有趋势、完整差异、按版筛选、准确版阅读按钮、分页或记录纠错；没有独立 Goal 详情路由。
- **已有准确读取服务**：`c-relations.js:25` 的 `goalDefinition()` 按准确版取当前 Goal 或 history；`:46` 的 `observationsFor()` 只匹配明确 goalVersion+unit+period，按数组第一条取值。`D.cGoalSummary`（`:53`）分别返回 definitionSource/observationSource，缺历史或绑定未知不冒用当前数值；`:71` 令 Home 复用。`D.cResolveReference` Goal 分支（`:86`）和 `D.cOpenReference`（`:144`）已有只读准确定义+匹配实绩阅读。A 通过 `a-context.js:108` 复用此准确引用，不新增 Goal 写服务。
- **另一条读取路径**：W 搜索 `w-search.js:94` 提供当前/历史 Goal 变体，`:171` 的 `exactDetail()` 读选中变体；缺历史名时以当前名定位但有提示。这条文本读者只列定义字段，不列匹配实绩。旧 Goal 跟进页、C 读者、W 读者目前不是同一个展示组件。
- **待决定**：G 自身统一准确版 reader、历史筛选/更正、定义与实绩分组、未知版字段明确占位 **[UI+spec]**；是否增加轻比较和趋势 **[UI+spec，新能力]**。当前“最新实绩”按录入顺序；需要先决定，再统一 C/Home/W 规则，不能悄悄跨版合并。

## G06 可选战略关联

- **旧 G 实际写入**：`receiveGoal()`（`views-assets.js:144`）战略选项显示战略 title 和 `item.version`，但 value 只有战略 id；handler（`:151`）只写 strategyId，不写版号，history（`:152`）也不存关系。选项含当时所有 `D.state.strategies`，没有按采用/归档/准确可读版本分组的选择器。
- **S37 已生效读取**：`s-model.js:99` 的 `relationOf()` 优先 strategyRef，否则 strategyId+strategyVersion；旧 id 无版经 `D.sRelations`（`:105`、`:109`）显示“战略版未记录”，不补采用版/最新版。Case 间接关系只沿 Case 引用的目标准确历史版（`:113`–`:120`）；历史缺字段列未知，不按当前 Goal 反填。S37 没有改写 G 旧存储。
- **定位差异**：S 关系行（`s-views.js:100`）“查看目标”携带 Goal version；`s-open-goal`（`s-seams.js:265`）当前忽略该 version，仅进入目标页并按当前 goal.strategyId 筛选。它没有打开/高亮所选目标准确版；过滤自身也只按顶层 strategyId（`:204`）。
- **待决定**：每份目标准确定义内保存可选战略 ref/version，旧未知不迁移成最新；是否允许明确选未采用/归档准确版并提示状态 **[UI+spec]**；已存在目标关系何时允许独立调整、是否形成新版本 **[UI+spec]**；从 S 定位准确 Goal 的回读 **[UI+spec]**。S/C 的既定未知保护不重开。

## G07 关联与定位 Case

- **已有概览**：`linkedCases()`（`views-assets.js:40`）只按 Case.goalId 相同并且 cReadState ready 取主目标 Case，不看 goalVersion/Case状态，不包括额外参考目标。卡片逐项 data-go Case（`:78`），不是版本特定关系目录。
- **已有管理入口**：`management-link-goal`（`views-assets.js:169`）是当前空间所有可读 Case 的只读目录，标当前主目标关联版和 closed；`:174` 到原 Case 后，只有 cWritable core 才打开 C08 主目标表单。旧批量 `management-save-goal-links`（`:175`）明确拒绝，不再批量修改。
- **C08 已确认**：`link-case-goal`（`c-relations.js:159`）允许空主目标与准确版本选取；提交（`:164`）显式更新 goalId/goalVersion并写 before/after/reason 事件（`:176`），新 Goal 版本不自动换绑。closed 需重开（`:149`）；`case-goal-detail`（`:179`）准确回读；额外参考与主目标不同。Case卡 `c-views.js:60` 分定义来源与实绩来源，未知/新版提示已存在。
- **待决定**：G 目录按准确 Goal 版区分主目标/额外参考、去重、Case状态筛选、数量与下钻同源 **[UI+spec]**；从 G 定位原 Case 并保留回程上下文 **[UI]**。不新增批量升级、贡献归因或按任务完成自动改实绩；C08/closed边界沿已确认规则。

## 需要优先给产品选择的议题

1. 目标定义、实绩、正式业务判断三者分离；是否继续以数值目标为首期、定性/越低越好此次纳入到什么程度。
2. 定义版本的最小字段/准确来源、当前显示哪份实绩、无/错版实绩如何占位，进度条是否还合适。
3. 修订后的新定义与旧实绩不混用，是否需要确认版/采用双指针或只需单确认版本模型；停止/结束/归档不可直接借用 S 生命周期。
4. 定义、观察、外部确认与本地接收的 provenance 分字段；实绩补录/更正、截至与录入排序。
5. G 统一准确阅读与历史/轻比较；要不要趋势需明确是展示已有记录而非平台自动分析。
6. Goal→Strategy 关系保存到准确版本；保留旧 unknown；S 跳转应定位准确 Goal，C08 固定引用不自动升级。
7. Goal→Case 目录按来源/版/状态可核对，修改回原 Case；不引入任务完成率、贡献分摊或战略达成推断。

以上建议均需用户在本轮 G 讨论决定，不是已实现或已确认范围。来源分字段、版本/实绩匹配属于规则与界面共同变化；目录布局和准确定位也需 UI，不能仅改字段后宣称体验完成。
