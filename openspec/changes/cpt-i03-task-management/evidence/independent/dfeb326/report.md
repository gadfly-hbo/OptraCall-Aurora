# CPT-I03T 完整候选独立复核

结论：**固定完整产品候选 `dfeb326116d767325fd74e80d778069ce1d4adb2` 在 I03T 当前有效范围内通过独立复核，未发现尚未修复的可行动产品问题。** 原575的未知交接文案问题已经在新候选复验通过；作者发现的滚动导航与普通恢复多余理由问题也已实际复验。这里的通过包括轻管理、准确创建依据、C/P消费者、同源历史、正常/失败/恢复与适用冻结布局；不表示T44全部后续消费者、整个I03、CPT38、0.1.0、工程Git交付、Mac采用或用户产品验收完成。

复核者：独立非作者 Agent `/root/i03t_full_independent_review`。未参与实现，未继承作者会话历史。先读根AGENTS、工程流程、T v6完整44目标列、CPT38、冻结v13及品牌增量、当前TC01–08，再核实现及作者映射。全程只读源仓、冻结输入和既有证据；本人脚本、报告、固定产物副本和合成数据只写 `/workspace/scratch/i03t-independent-575e9fb/`。未发Git/GitHub写入，未访问Mac、真实业务资料、模型、Pi/Semantica、云或市场。

## 候选、基准与边界

- main基线 `b1dba1a5cb8780efc08ca37962c9eacb5aa8481f`；分支 `codex/cpt-i03-task-management`；唯一origin为 `https://github.com/gadfly-hbo/OptraCall-Aurora.git`。原候选575开始时clean，最终dfeb开始与交回时clean。
- 原575完整235个变更对象，dfeb完整289个变更对象均逐一记录路径/长度/SHA256与实际Git字节。清单及原始binary diff见各自 `hash-before.json` / `full.diff`；dfeb相对575另有 `from575.diff`，覆盖产品小修、永久反例和原证据归档。非作者未修改源仓。
- 冻结实际入口 `http://127.0.0.1:3014/index.html`。本人操作中心列表/看板、创建来源默认、ready详情三页签、编辑、组织表单、理由终止/恢复、过程抽屉、外观、设置中的任务目录失败场景和局部重试；不是只读作者截图。冻结原图和DOM/字段结果在上级目录的 `frozen*.json/png/mjs`，与产品使用同一1440×1000、1024×1000、390×844视口。
- 真实产品从独立固定 `dfeb326/dist/` 副本启动，每个Host为本人的合成目录和port0。构建元数据 `commit=dfeb完整SHA, dirty=false`；health同SHA。host SHA256 `53ef2626d4d23e2621dd0c614ad15daf08429c548f564f464229899af5c0f975`；app.js `62c173d71a5372c983644595557173c9a99af8a014b7756148e1920a79b57dac`；app.css `20eaf18f27cda853db1b369865c50e977c987995f6b62ea6298d7e17e590c678`。复制文件与实际HTTP资产分别重算相等。
- 产品与冻结数据不同，逐项比较布局、默认、行为与边界。v13紫色按AV改蓝，未接模块显示禁用/未开放/暂不可得。未把原型专业执行、模拟云、四段说明书或自动复制Case背景搬入生产。

## 原问题与修复复验

| 项目 | 原证据/影响 | dfeb独立复验 |
| --- | --- | --- |
| F01 作者发现：共享topbar不sticky | 原575长列表/长文滚动后顶部导航移出视口；作者60 RED保留 | 41生产浏览器回归通过；本人长内容滚动后topbar.top=0，并从该位置打开移动导航。稳定图 `edge-scrolled-navigation-stable.png` 的sidebar.left=0。原动画中间图仍保留，不能当稳定图 |
| F02 本人发现：[P2] 未知交接被显示尚无外发 | 原 `src/client/tasks.tsx:84` brief callout无条件“尚无外发”，与服务 `externalHistory:'unknown'` 及同页“待核对”矛盾。最初由本人源码审查导出，作者64真实v5→6 UI反例证实；没有伪造本人原575产品RED | 本人另建合法v5数据库→固定真实Host加法升级，逐原表核行/回执不变。`edge-oldv5-unknown.png` 顶部与brief均为待核对，无终止或整理入口；独立41也覆盖三个页签 |
| F03 作者发现：UNKNOWN普通编辑恢复多要求理由 | 恢复请求不含request.task，旧optional判断把undefined当父级不可读；原操作未生效且父active时重基准仍迫使纠错说明，增加无必要操作。作者67 RED保留 | 本人中断一次实际POST，另一窗口改摘要，再查原操作not_found→原载荷冲突→保输入重基准。reason无required，保另一摘要并直接正常保存。`edge-recovered-edit.png` 及独立41永久反例通过 |

当前没有新增inline可行动项。原问题、旧FAIL、作者/非作者发现身份和后续修复分别保留，不将旧候选追改为PASS。

## 独立类型与导入边界检查

`bash scripts/run-with-node.sh npm run typecheck`、`npm run check:boundaries` 对dfeb均退出0。Node26.14.0；未安装或修改依赖。源码检出边界只证明其覆盖的静态约束，不推导真实SDK采用。

## 独立核心测试

`bash scripts/run-with-node.sh npm test`：105/105，退出0，无跳过。覆盖实际SQLite/HTTP、升级原行保全、CAS、同操作原结果/异载荷、closed父级、事件回滚及丢COMMIT ACK、准确ref读取和跨空间响应拒绝。原日志 `tests.log`。原575独立105同样通过并保原身份；最终判断使用dfeb复验。

## 独立生产浏览器检查

`AURORA_BROWSER_BUNDLED=1 bash scripts/run-with-node.sh node --test <独立production-tests.mjs>`：41/41，退出0、无跳过。该副本仅把Playwright/readonly源码import与固定dist启动路径改为绝对路径，断言与正式测试逐字保持；不写源仓或共享dist。完整包含11条Task和30条C/P既有生产浏览器路径。

原575的独立39虽然退出0，但共享dist曾在执行中被作者重建，不能固定其575身份，已作废为通过证据。原输出及 `identity-interruption.json` 保留；本轮41使用已核hash的独立副本，后续不受共享dist变动影响。本人未执行会改共享dist的 `build/check`；作者clean完整check日志属于作者证据，独立真实Host/资产另核。

## 本人补充实际操作与截图

本人另写 `product.mjs`、`edge.mjs`、`stable-nav.mjs`、`followup-duplicate.mjs`，实际UI与HTTP完成并查看：

- 名称+明确Case创建、中心首次无首Case默认；Project→Case→actor的owner预填，显式清空后保存为null；项目有日期但Task不继承。准确约定默认勾选、准确reader返回保稿；属性、组织为直属、带理由终止/恢复后同TaskID与准确引用保持。Host正常关闭再从同数据目录重开，revision5/draft/null owner和ref v1保持。
- 同源中心指标、列表/看板、独立页签、来源/人员/状态组合、清除冲突条件、C/P计数准确导航由41正式测试实际核对。本人看板与列表同2根，真实同名警告后仍可保存两个不同ID/编号；需我处理为明确未知，不冒称无需处理。
- 58条Task源历史通过真实HTTP生成，过程抽屉50条后继续加载为58；105另核同毫秒57条按真实revision顺序，源事件与C/P同ID和发生时项目。本人检查过程是右侧640px全高抽屉、窄屏满宽，属性/组织是居中表单。
- 系统暗色+无偏好实际显示亮色；明确选择暗色后390暗页面、控件/焦点可读。1440/1024为主侧列，390为单列，无整页横溢。永久浏览器覆盖显式亮/暗/system/无效偏好恢复、键盘焦点/陷阱、长纯文本安全、C/P共享UI回归。
- 目录网络失败显示“—/暂不可得”并保查询，局部重试后出现原Task；准确来源/父级局部不可读通过DTO/105及41分区路径核保定位。本人故障画面 `edge-failure-visible.png` 与恢复画面 `edge-recovered-visible.png` 已实际查看。
- 受控done夹具只验证T后续消费者：打开关联后续稿不增加Task；不带旧日期/用途/优先级/refs；保存新独立draft并有followupOf，原done保持。没有真实E完成、交接或验收声明。`edge-followup-unsubmitted.png`、`followup-duplicate.json`。

实际产品原图共26张：14张product、8张edge、2张stable、2张followup/duplicate，均本人通过view_image查看。`edge-scrolled-mobile-navigation.png` 是动画中间态，不用于稳定视觉结论，另有稳定图；部分截图带正常保存toast，元数据保留实际状态，没有注入样式或仿制页。本人产品脚本无页面错误、无非本Host请求；全41亦要求无uncaught pageerror。

截图数量不代替覆盖。T44完整逐项矩阵见下文与 `t44-matrix.json`（保完整批准目标列）；CPT38逐项适用矩阵见下文与 `cpt-matrix.json`。当前切片PASS与未来未接消费者在每行分开。

## TC01–08与C/P适用消费者

| 条目 | 独立预期与实现/真实证据 | 结论 |
| --- | --- | --- |
| TC01 | 同一Task根最小创建、独立身份/owner默认及空值/日期不继承；product UI、Host重开、105/41、同名UI | PASS当前范围 |
| TC02 | typed update/旧rename同理由守门、CAS/no-op/保原输入，属性不切外态；105/41/edge普通恢复 | PASS |
| TC03 | 固定主Case、源目标父级同事务核验、同Case组织保ID/ref/发生时项目；旧v5不补never；105/41及本人edge v5 | PASS当前封闭组合；I04开放前须实际外部痕迹查询 |
| TC04 | 可信never终止恢复有理由；done只关联后续稿；product生命周期、受控done消费者 | PASS本地；真实E停止/完成未证 |
| TC05 | 决定/约定准确ID/版，不换latest、变源保稿，类型化reader；105/41和product准确reader | PASS创建依据；Brief manifest I03B |
| TC06 | 空间指标、同查询列表看板、独立偏好、当前来源/完整过程/发生时归属，读不改业务；105/41+本人58事件 | PASS当前本地；WH/I04外部消费者未证 |
| TC07 | 本人冻结和产品真实操作、实际看图、同视口层级/默认/错误恢复；共享C/P完整回归 | PASS适用布局与路径；不替代用户候选确认 |
| TC08 | 本人完整候选/矩阵/职责复用复核有效；作者clean105/check和41、实际push CI另存 | 本次独立复核PASS；用户截图确认、PR/head/main CI/工程结案尚未发生 |
| C11-3 | 从准确决定只准备未提交Task稿，正文不自动复制，变版/清空owner保稿；41准确决定v1→v2 | PASS当前消费者 |
| P04-1–4 | 同根任务分区/同Case/预填、Task和Project共organize command；105/41真实保存/计数/事件 | PASS本地；executor与待验收真实交付I04 |
| P04-5 | 无依赖/甘特/批量调度扩张 | 有据不适用新增实现 |
| P07-3–4 | 已保存Project约定默认准确ref可去选、旧选择不换版；41+本人reader/组织后ref仍v1 | PASS创建依据；正式Brief快照/版本消费者I03B |
| P09 / C/P关闭边界 | 不级联Task，旧Task可读、纠错留理由，新建/恢复/组织提交核当前父级；105/41 | PASS本地；外部遗留收尾I04 |

## 职责、复用与来源核定

实际调用链为React Task UI→共用Management transport→同源Host HTTP→同一RootCommands.operation短事务→受限Task port修改自身根/来源/事件表。Host管理actor、workspace、SQLite、错误和HTTP资源，不编排Agent推理；没有模型前置、专业skill配额、额外会话队列或平行Runtime。任务状态唯一写权未复制；普通轻属性直接保存，仅终止/恢复理由和真正closed纠错要求必要信息。F03修复实际减少了无必要理由输入。

复用本仓I01/I02的SQLite、CAS、root_operations、Dialog、准确reader与草稿机制。BE06旧两源由本人用GitHub只读连接器从 `418a8f8a2d6c627cd1984a4e87924b1349228bb2` 重新读取，Gitblob/SHA256/bytes独立重算：project-store `b6de303633acd1be09703c5403ac7f95cce3f0aa` / 68587 / `d8029dc732d3edc80f655a3dbf44307b54f5fd121c912473907faea099fc22c1`；task-assignment `b79566b8b810533b9cff1e515a6f443a520934c7` / 5963 / `02ef80d5d5bf825ef9fa3d777cd76c0e6da6b13ece4d14fc06bbd7c870ecf0ff`。旧嵌套Project JSON、operation兼TaskID、模型配置/会话目录/专业类型均未迁入。来源真实可达不等于采用旧PASS；本次仅参考机制，不能称旧Store直接迁入。

Pi1.4.0/Semantica0.7.0仍为精确目标，未安装/调用或修改官方包，health如实not_connected。没有真实外发、云副本、语义图或设备副作用；SDK实际来源/Runtime/消费者采用验收仍属后续任务，不从静态边界通过推导。

## 完整diff、记录与原证据检查

完整289对象包含所有产品代码/合同/HTTP/storage升级、旧测试适配、新永久反例、作者原日志/图/元数据、OpenSpec和前序I02C追加记录/规划生成索引。未改依赖/CI/SDK/Mac启动器/reference/provenance。I02C追加保留旧“待执行”与FAIL原段落，单列实际PR18/main b1dba阶段；本人只读GitHub回读PR18为merged、mergeSHA=b1dba，确认/工程回执与#17领取评论吻合。按精确SHA/event查询前序PR/main CI成功；规划只把已有I02C交付同步，不提前将I03T/T44/0.1.0全标完成。

作者进展/575/后续小修三个manifest共107项字节/摘要全部相符；初轮原56日志+冻结公开映射/排除项+92输入共272项也全符。新证据清楚区分575原图、后续dirty修正、原Case消费者截图实际/tasks的脚本错误、共享dist重建导致独立身份失效；没有拿错图作Case证据或把dirty图冒充dfeb。

**`git diff --check b1dba1a..dfeb326` 真实退出2，原输出127行，保留为FAIL。** 全部是证据 `.log` 原始测试输出的尾空格/EOF空行；非证据产品/测试/规格/规划差异相同检查退出0。为保原始失败字节，不清洗旧日志，不报告全diff格式全绿。这是证据格式已知项，没有运行时影响。

本人脚本错误在工具回执与可用原始文件中保留：冻结首URL404（原图被后续读取覆盖，不能声称其原图已封存）、外观dialog未关闭、设置页签/表格class错误；产品合成Case漏person/factAt的400、reader返回details折叠后填隐藏字段；补充故障画面的metadata重挂DOM detach；followup提交按钮未限定dialog的严格定位；移动导航动画中间图。上述是脚本/夹具/过渡截图，不是产品因果RED。修正只改本人scratch脚本，源/测试断言未因此删减。

## CI、工程门禁与未证范围

本人通过GitHub只读连接器按完整dfeb SHA及push event查询到 run `47604548642` completed/success；原响应 `ci-readback.json`。这是分支push CI，不是PR/main CI。作者另核Node25/26核心审计与26生产41，本人不拿远端总绿代替UI。

仍须PM向用户展示这个明确候选真实产品截图及本矩阵，取得当前候选确认后才创建PR；随后核实际PR head CI、获准合并及main push CI、工单回执和工程结案。当前本报告不批准提前越过门禁。

明确未证：I03B正式Markdown/不可变Brief/manifest/准备资格；I04真实handoff/执行者/采用/停止/交付/验收/实际done；WH全局搜索/Task提醒及无需我处理事实；真实知识/目标/战略引用和Semantica；Pi官方SDK真实接入/会话原生历史；文件/备份恢复；真实市场/云；两台Mac安装更新运行；用户最终产品验收。`never`在当前无E写入的可信出生封闭组合成立，I04引入外部写入前必须替换为实际handoff/attempt/delivery痕迹核验，不能仅保现代码判定。

schema6不能让旧源码直接读取，源码回退与数据兼容分别核；不能用旧库覆盖新增Task/引用/事件/操作。本人Host均正常或明确结束，合成SQLite/固定dist/重复源副本只保scratch现场，公开归档按 `public-archive-map.json` 排除，不销毁唯一副本。最终源与证据身份见 `hash-after.json` / `review-receipt.json`。

## T44逐项独立矩阵

以下PASS均受每行当前范围约束。批准目标完整原文另存在 `t44-matrix.json.expected`，后续消费者未证没有改成已完成。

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

## CPT38逐项适用矩阵

| 条目 | 适用性/独立预期 | 实现/实际验证 | 结论/未来责任 |
| --- | --- | --- | --- |
| DM01 | 适用：不可变根ID/空间编号，重名非阻断 | root counters/UUID；105 root tests、独立duplicate UI | PASS本地，子对象完整合同按后续 |
| DM02 | 适用：每层workspace及同Case约束 | SQL复合FK、scope/DTO；105越空间反例 | PASS；不建设多空间系统 |
| DM03 | 适用：actor/creator/owner/executor分开 | parents优先级、explicit null；product保存/重开 | PASS本地；真实executor I04未接 |
| DM04 | 既有Case根被Task读取，不新增整条Case实现 | 全41既有C/P回归；Task只持caseId | PASS受影响回归 |
| DM05 | 既有准确决定被Task消费 | 全41准确决定v1→v2保原选择 | PASS当前消费者，不冒称全部新实现 |
| DM06 | 目标/战略/知识关系不属本切片 | 未新增来源或权限；REFS负责 | 有据不适用真实接线 |
| DM07 | 既有Project根及Task分区受影响 | 全41Project任务/组织/计数；105FK | PASS本地；成果I04未接 |
| DM08 | 独立Task最小字段/八状态，无model/session前置 | Task表/create；product最小保存 | PASS本地；当前Brief引用I03B未接 |
| DM09 | 同Case组织核源目标父级及可信来源 | newWork/never/SQL；105组织负例、全41C/P投影 | PASS当前封闭组合；I04须查实际外部痕迹 |
| DM10 | revision与准确版独立，无变化不增业务版 | 105 no-op/CAS；准确refs不变 | PASS本地；Brief immutable保存I03B |
| DM11 | 普通草稿与saved draft区分 | TaskForm ordinary/pending；全41恢复/独立edge | PASS轻管理稿；Brief稿修订/manifest未实施 |
| DM12 | 准确ref不取latest，缺版保定位 | task_refs/source/client guard；全41reader/105故障 | PASS创建依据；完整资料角色/manifest归I03B/REFS |
| DM13 | 交接/发送/采用身份归I04 | 未创建handoff或假ACK | 有据不适用 |
| DM14 | 有效外部要求归I04 | 无最高版推断/外部合同状态写入 | 有据不适用 |
| DM15 | delivery及补交/更正归I04 | 数量暂不可得，无成果账本 | 有据不适用 |
| DM16 | 保全/验收/完成事实归I04 | done仅受控夹具测试消费者，无验收动作 | 有据不适用 |
| DM17 | 主状态/外部事实/个人提醒分层 | 明确动作、逾期仅标、needs未知；全41与edge | PASS本地/禁止副作用；外部/提醒后续 |
| DM18 | Task终止恢复留痕且无正式删除 | 105 lifecycle/parent gate；product同ID恢复 | PASS |
| DM19 | 同eventId/准确actor时间/发生时项目 | 105同毫秒57、独立58分页及全41组织 | PASS本地；外部三时间I04 |
| DM20 | 业务ID与operation分开，不写Runtime资格 | UUID独立、root_operations；105重放 | PASS当前，无Pi SessionLink采用声明 |
| SB01 | 模块化单Host、领域公开接口 | Task服务受限port，未拆微服务 | PASS |
| SB02 | 同一SQLite、表写权，无并行JSON正式账本 | task_origins/refs/events+root_operations | PASS |
| SB03 | Task独立聚合及数据库/提交不变量 | TaskManagement+SQL immutability/constraints；105 | PASS本地；Brief/Collaboration后续 |
| SB04 | Task根/来源/事件/回执同短事务 | root operation+Task port；105 rollback/lostACK | PASS |
| SB05 | 无网络/模型I/O持有Task事务 | 同步短command；未接外部调用 | PASS现有；真实外发/文件I/O未证 |
| SB06 | UI/API同typed command，Host actor/space | HTTP白名单/strict keys；105攻击输入/全41 | PASS当前；Pi工具尚未接线 |
| SB07 | CAS、父级提交重核、冲突保输入 | baseline/newWork/qualifyCorrection；全41/edge | PASS |
| SB08 | 原操作持久摘要、同键回原结果、unknown先查 | root_operations/client.resolve；105/全41两UNKNOWN | PASS本地；远端可靠协议后续 |
| SB09 | 同事件投影而非重复过程库 | UNION源事件、C/P eventId、50分页 | PASS C/P；Home/W/Brief/协作后续 |
| SB10 | 新工作/纠错分类，关闭不一律禁写 | 105 closed reason、源目标父级；全41closed | PASS本地；原要求收尾I04 |
| SB11 | 无Task归档/删除通用API | HTTP命令白名单及schema RESTRICT | PASS禁止新增删除 |
| SB12 | 共享实际bytes文件保全不在本切片 | 未创建文件服务或假内容身份 | 有据不适用，I06/I03B/I04 |
| SB13 | Task写本地根，Brief/Collaboration未来分权 | 受限Task root port、无另一本状态账本 | PASS当前；联动消费者未证 |
| SB14 | 真实市场租约/回执未接 | UI明确未连接，无交易/派发/ACK | 有据不适用真实市场；禁止虚构通过 |
| SB15 | K/E可靠队列不在本切片 | 复用原操作基础但无全产品同步器 | 有据不适用 |
| SB16 | Host本地actor/space资格，普通读取不增确认 | strict HTTP/server guard；UI轻属性直接保存 | PASS当前单机范围，未建立团队RBAC |
| SB17 | 未引入Pi消息/第二Runtime或模型前置 | 源码/边界检查；健康准确not_connected | PASS禁止副作用；真实SDK/native采用未证 |
| SB18 | schema5→6加法保全，无旧库暗导入 | 105v5全表比较；独立edge旧表逐行相等 | PASS升级；备份/恢复I06未实施 |
