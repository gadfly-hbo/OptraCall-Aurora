# 开发方案与原件总索引

**Aurora 独立端 GSA 第一阶段 v0.1**　[正式冻结记录与验收对应](gsa-phase1/README.md) · [完整阅读件](gsa-phase1/v0.1/plan.md) · [V2 首轮规划](gsa-phase1/v0.1/demo-v2/Aurora-GSA-v2.html) · [V3 提交后接续](gsa-phase1/v0.1/demo-v3/Aurora-GSA-v3.html)。2027-01-01 产品方案、交互基准和[详细开发计划 v0.1](gsa-phase1/development-v0.1/development-plan.md) 已冻结。2027-01-02 T01–T16 工程交付已确认，产品验收待定。[真模型优化方案 v0.1](gsa-phase1/optimization-v0.1/optimization.md) 已冻结，O1–O6 工程交付已确认。[真模型优化方案 v0.2](gsa-phase1/optimization-v0.2/optimization.md) 已正式冻结，U1–U6 工程交付已确认。[真模型优化方案 v0.3](gsa-phase1/optimization-v0.3/optimization.md) 已正式冻结，按专题入口的决定连续推进 R1–R6，产品验收待定，暂不启动第二阶段。

**Aurora 四项产品迭代方案 v0.2**　[正式冻结记录及验收对应](four-iterations/README.md) · [完整阅读件](four-iterations/v0.2/plan.md) · [原件](four-iterations/v0.2/aurora-v0.2.docx)。任务详情、附件与自主学习、工作空间目录及品牌主张。2026-12-31 已授权启动开发，见[工程工单 #302](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/302)及[执行清单](../openspec/changes/four-iterations-v02/tasks.md)。

**Aurora for Buddy 极简化 v0.1**　[冻结专题、方案与可点击 Demo](../openspec/changes/buddy-minimal/spec.md) · [执行清单](../openspec/changes/buddy-minimal/tasks.md)。仅覆盖个人及本机联用面板的明确增量。独立端、业务契约与其他宿主保持原范围。

**知识与记忆管理**　[专题入口](knowledge-memory.md)维护正式版本、局部覆盖关系、开发附件及后续阶段边界。执行进度回到各任务原记录。

**独立端五入口 V1.2**　[冻结基准与覆盖范围](../openspec/changes/standalone-five-v12/spec.md) · [执行清单](../openspec/changes/standalone-five-v12/tasks.md)。首页、任务、日历、Case、知识；星图仍在 Case 内。已批准且未被覆盖的业务要求继续有效。界面按[现行 UI 基准](ui-baseline.md)核对，运行采用另核。

**独立端六单元 V1.1**　[冻结输入与覆盖关系](../openspec/changes/standalone-six-p3/spec.md) · [阶段验收](../openspec/changes/standalone-six-p3/tasks.md)。任务、Case、知识三入口，Case 下设目录与星图。P2 已合入，P3 获准，后续阶段保持原计划并按三入口回归。下方旧版记录按当时状态保留。

**独立端六单元 v1.0（2026-12-24）**　[离线原件交接入口、摘要及优先关系](../openspec/changes/standalone-six-p0/result.md) · [404 项主验与现状](../openspec/changes/standalone-six-p0/matrix.csv) · [复现与回退](../openspec/changes/standalone-six-p0/verification.md)。产品负责人和 PM 按授权交接原设计会话资料，仓内保留脱敏索引。分阶段计划 v0.1 已认可，仅授权 P0。

2026-12-05。以下均在本包内可直接读取。`reference/optracall/` 中的文件保持原字节和原相对目录；最新 Aurora 身份与主题按[增量 Spec](brand-visual-delta.md)覆盖，当前工程规则以根入口为准。

## 总体产品、路径与前后端

| 资料 | 角色 |
| --- | --- |
| [产品讨论稿 v0.5](../reference/optracall/docs/OptraCall_产品讨论稿_v0.5.md) | 当前修订19；已确认双核心、职责、产品与知识决定 |
| [全部功能模块](../reference/optracall/docs/OptraCall_功能模块清单_v0.1.md) | 当前修订16；12组、112主模块、542子决定 |
| [前端＋后端开发总目录](../reference/optracall/docs/OptraCall_开发方案总目录_前端与后端_v0.1.md) | 当前修订7；原确认方案完整导航 |
| [新仓路径及云知识专题](../reference/optracall/docs/OptraCall_新仓实施路径与云知识MCP专题_v0.1.md) | 路径1与五步顺序；其中旧名／仓库待定句已由本次新身份覆盖 |
| [直接重构决定](../reference/optracall/openspec/changes/management-hub-direct-rebuild/spec.md) | 无旧业务兼容和迁移前提 |
| [原产品删减与后端架构](../reference/optracall/docs/OptraCall_原产品删减与后端架构_讨论稿_v0.1.md) | R15、TA01–09及退役／保留边界 |

## 12组正式产品 Spec

以下12组是原已确认来源，原字节／112主条目／542子决定保历史身份。当前有效关系和P／S逐项去向由[CA01–24及覆盖台账](../openspec/changes/case-gsa-alignment/spec.md)承接，不能按本表旧标题继续建立活跃Project或独立战略。CPT38和KC48分别计数，不与产品或增量相加。

| 组 | 功能范围 | 正式 Spec | 子决定 |
| --- | --- | --- | --- |
| W01–W08 | 全局／工作空间 | [W](../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md) | 27 |
| H01–H08 | 工作台 | [H](../reference/optracall/openspec/changes/management-hub-home-h-v3/spec.md) | 28 |
| C01–C17 | Decision Case | [C](../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md) | 46 |
| P01–P10 | 可选项目 | [P](../reference/optracall/openspec/changes/management-hub-project-p-v5/spec.md) | 40 |
| T01–T10 | Task／任务中心 | [T](../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md) | 44 |
| B01–B07 | 任务说明书 | [B](../reference/optracall/openspec/changes/management-hub-brief-b-v7/spec.md) | 40 |
| E01–E14 | 外发／交付／验收 | [E](../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md) | 65 |
| A01–A08 | Agent管理辅助 | [A](../reference/optracall/openspec/changes/management-hub-assistant-a-v9/spec.md) | 43 |
| S01–S06 | 战略方案 | [S](../reference/optracall/openspec/changes/management-hub-strategy-s-v10/spec.md) | 37 |
| G01–G07 | 目标／进展 | [G](../reference/optracall/openspec/changes/management-hub-goal-g-v11/spec.md) | 48 |
| K01–K11 | 知识／发布／授权／只读MCP | [K](../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md) | 80 |
| O01–O06 | 设置／本地数据 | [O](../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md) | 44 |

## UI及批准原件

- [现行 UI 基准与双端增量](ui-baseline.md)
- **历史 UI**　[候选 04 随仓入口](../reference/ui/case-gsa-04/README.md)、[完整离线HTML](../reference/ui/case-gsa-04/candidate/OptraCall-Aurora-侧栏与星图全屏-候选04.html)、[202文件摘要](../reference/ui/case-gsa-04/manifest.json)和[CA正式增量](../openspec/changes/case-gsa-alignment/spec.md)。AD／CT／SG／LC和确认回执从该入口可读。本步交付正式合同／台账，不宣称生产对齐。
- 前身[原邮箱冻结输入](../reference/ui/management-hub-v13-redesign-2/source/index.html)、[原摘要／ZIP](../reference/ui/management-hub-v13-redesign-2/manifest.json)及以下旧v13保原字节；其未被明确覆盖的合同继续，不单独决定新版布局／关系。

- [v13确认基线](../reference/optracall/docs/OptraCall_v13及Spec_确认基线_2026-12-05.md)、[v13离线HTML](../reference/optracall/docs/prototypes/management-hub-v13/index.html)、[演示说明](../reference/optracall/docs/prototypes/management-hub-v13/README.md)、[原离线ZIP](../reference/optracall/docs/prototypes/management-hub-v13/optracall-management-hub-v13.zip)。v13目录完整92文件。
- [原批准manifest](../reference/optracall/openspec/changes/management-hub-v13-approved-baseline/baseline-manifest.json)及其同目录 `snapshot/` 保留106项批准输入：92原型＋12 Spec＋当时产品／功能稿2份。不能用当前修订稿替换当时快照。
- 原型v1–v12位于同级历史目录，对应迭代结果和评审记录按原身份阅读；不是新产品蓝色UI已完成。

## Aurora资产消费边界的最新确认

[2026-12-11讨论最终结论](discussions/2026-12-11-asset-consumption-boundary.md)：Aurora消费兼容资产而不依赖具体三仓，三仓独立商业化，客户可自有兼容来源；既有产品／KC／UI继续。工单51先纯文档Git交付，再进入原计划第3步。本记录不把附件能力设想或前轮评估建议自动变成新产品范围，也不宣称三仓现状已经独立验证。原参考文件／批准输入不改。

## 数据模型、服务与知识

| 资料 | 角色 |
| --- | --- |
| [CPT38正式Spec](../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md) | DM20＋SB18、CPT-V01–V09 |
| [CPT38可读确认清单](../reference/optracall/docs/OptraCall_Case项目Task_数据模型与服务边界_待决策清单_v0.1.md) | 文件名保原路径，内容已全部确认 |
| [CPT实施目标](../reference/optracall/openspec/changes/management-hub-cpt-model-services/tasks.md) | I01–I08仍未实施；A类是文档固化 |
| [知识生产／应用解耦v0.1](../reference/optracall/docs/OptraCall_知识生产与应用解耦方案_v0.1.md)及[确认基线](../reference/optracall/docs/OptraCall_知识生产与应用解耦方案_v0.1_确认基线_2026-12-05.md) | 已确认方案；批准原文在对应approved目录 |
| [KC48正式Spec](../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md) | 全部48项、字段／示例／版本／接收和KCT验收 |
| [KC48可读清单](../reference/optracall/docs/OptraCall_知识交付契约_待决策清单_v0.1.md)及[确认基线](../reference/optracall/docs/OptraCall_知识交付契约_确认基线_2026-12-05.md) | 文件名不改变确认状态 |
| [KC批准manifest](../reference/optracall/openspec/changes/management-hub-knowledge-contract/baseline-manifest.json)与[实施目标](../reference/optracall/openspec/changes/management-hub-knowledge-contract/tasks.md) | 原件4项；KC-I01–I06仍未实施 |

## 复用、工程来源与历史证据

**版本管理与发布管理**　[正式规则及 D1–D6](version-management.md) · [工程衔接](engineering-workflow.md#产品版本与发布管理) · [第一阶段交付](../openspec/changes/version-governance-phase1/result.md)。产品发行号、专题设计版本与业务对象历史分别管理。

三份复用报告、批准SHA与边界见[复用评估固化](reuse-baseline.md)。原调查／复核结果在 `reference/optracall/openspec/changes/management-hub-semantic-reuse-assessment/` 与 `management-hub-platform-reuse-assessment/`，本次固化输入在 `aurora-development-preparation/`。

规则来源见[继承说明](rule-inheritance.md)；旧工程规范、会话接入、分析Skill编写／评估及verification接入文档作为历史来源携带，不成为新产品内置分析能力。源代码不搬入运行目录，其旧路径及精确来源状态由 [source-manifest](../provenance/source-manifest.json) 和 [历史引用登记](../provenance/historical-reference-gaps.json) 追溯。

本包保留原稿中的历史链接，不逐个重写已批准字节。**当前入口所需全部方案已随包携带，但未声称全部历史截图／日志／旧源码也已携带。**未纳入文件的状态、hash、恢复位置和限制见[来源说明](../provenance/README.md)。
