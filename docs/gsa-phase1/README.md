# Aurora 独立端 GSA 第一阶段产品改造方案

## 当前决定与开发入口

**2027-01-02，第一阶段真模型优化方案 v0.3 正式冻结。** [归档工单 #397](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/397)。产品负责人已确认 U1–U6 工程交付，产品验收未通过。[上一轮原判](../../openspec/changes/gsa-p1-u6/result.md)保留。起点 1d69202f3cbdb9bea11bb4f288c4322c3693925f。七类首组候选首次 5/7、最终 2/7，M5 原话被拦，后两组和新题未验。

> 第一阶段真模型优化方案 v0.3 审阅通过，确认三项建议，正式冻结并归档。按方案连续推进 R1–R6，真模型验证费用上限15美金，豁免逐项 Demo 和 PR 前人工截图确认，其他工程质量门禁全部保留，直至全部工程交付完成后一次性提交我确认，暂不启动第二阶段。

[完整阅读件](optimization-v0.3/optimization.md) · [Word 原件](optimization-v0.3/optimization.docx) · [PDF 阅读版](optimization-v0.3/optimization.pdf) · [校验清单](optimization-v0.3/SHA256SUMS)。在本目录运行 `(cd optimization-v0.3 && shasum -a 256 -c SHA256SUMS)`。原件保留审阅时状态，批准范围以本次决定为准。仅更新独立端第一阶段下一轮优化安排，沿用产品、详细计划、18 项条件、V2/V3 与适用增量，保留旧版与失败。

1. 保护范围。明确限定、能安全分离的私下意见不带入拟稿或共享，保留其余已授权需求。整轮隐私、拒绝、失权、歧义仍从严。
2. 改动范围。GSA 内比较现有字符串与局部结构化表达。严格校验和既有授权不可降低。先验证现有契约能否表达，公共契约、新持久化、扩权和新强制交互先另评估。
3. 复验设计。独立端既有官方 gpt-6-luna，OpenAI 官方 Responses 接口，合成材料、隔离服务。另批累计 15 美元含 M5，逐笔预占与结转，未决不释放。先满足离线门槛，再跑候选 M5 原话单列一轮，失败即停。原 72 轮独立计数，固定对照 17＋17、后两组 34、独立题 4。首轮每类至少 2/3 且总计 19/21，最终 21/21 后才开新题，要求 2/2。按第 13 页分组止损，安全异常即停相关路径，不补跑、不重抽。

| 项目 | 依据 | 工程退出 |
| --- | --- | --- |
| R1 证据与判据 | 第 2–3、12–14 页 | 复算、预封、回归及预算边界 |
| R2 私人拟稿 | 第 4–5 页 | 原话与禁止条件、受限段隔离 |
| R3 提案表达 | 第 6 页 | 结构对照、错误反馈与严格校验 |
| R4 任务与整稿 | 第 7–9 页 | 手改、净新增、职责与范围联动 |
| R5 业务判读 | 第 10–11 页 | 判据、独立复述和变体 |
| R6 隔离复验 | 第 12–15 页 | M5、对照、止损、十八项交回 |

逐项工单、分支、OpenSpec、SDD/TDD、适用增量制作与实操、真实截图及差异、独立完整复核、快检、全量、PR、合并、实际 CI 与归档。仅免本轮逐项 Demo 和 PR 前截图人工确认。集中交回后等待工程确认。无真实业务外发、设备采用、代签产品验收或第二阶段授权。

[R1 · 证据、判据与独立计数](../../openspec/changes/gsa-p1-r1/spec.md) · [结果](../../openspec/changes/gsa-p1-r1/result.md) · [#399](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/399)

[R2 · 保护局部私下意见与私人拟稿](../../openspec/changes/gsa-p1-r2/spec.md) · [结果](../../openspec/changes/gsa-p1-r2/result.md) · [#401](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/401)

[R3 · 提案结构与安全错误反馈](../../openspec/changes/gsa-p1-r3/spec.md) · [结果](../../openspec/changes/gsa-p1-r3/result.md) · [#403](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/403)

[R4 · 任务边界、分工与整稿联动](../../openspec/changes/gsa-p1-r4/spec.md) · [结果](../../openspec/changes/gsa-p1-r4/result.md) · [#405](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/405)

[R5 · 业务判读与独立复述](../../openspec/changes/gsa-p1-r5/spec.md) · [结果](../../openspec/changes/gsa-p1-r5/result.md) · [#407](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/407)

[R6 · 隔离真模型复验及十八项交回](../../openspec/changes/gsa-p1-r6/spec.md) · [结果](../../openspec/changes/gsa-p1-r6/result.md) · [#409](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/409)

## 真模型优化方案 v0.2 冻结决定（历史）

**2027-01-02，第一阶段真模型优化方案 v0.2 正式冻结。** [归档工单 #383](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/383)。O1–O6 工程已由产品负责人确认，产品验收暂未通过。接续 [O6 原始结论](../../openspec/changes/gsa-p1-o6/result.md)，基线 aa7ebf71fe0d65a7a9b86ec83c0635cdd8827cde，上一轮产品 406817d05ef6c732e4e200153dd10af9a17d5aba。

产品负责人原决定“第一阶段真模型优化方案 v0.2 审阅通过，确认三项建议，正式冻结并归档。按方案连续推进六项改进，真模型验证费用上限15美金，豁免逐项 Demo 和 PR 前人工截图确认，其他工程质量门禁全部保留，直至全部工程交付完成后一次性提交我确认，暂不启动第二阶段。”

[完整阅读件](optimization-v0.2/optimization.md) · [Word 原件](optimization-v0.2/optimization.docx) · [PDF 阅读版](optimization-v0.2/optimization.pdf) · [校验清单](optimization-v0.2/SHA256SUMS)。在此目录运行 `(cd optimization-v0.2 && shasum -a 256 -c SHA256SUMS)`。原件内审阅状态及拟申请事项保留原文，以本次决定为准。适用独立端第一阶段，替代下一轮优化安排，保留旧版批准原件、首判、失败、产品与开发计划、V2/V3 基准及全部 18 项通过条件。

1. 草稿权限。区分限制业务动作、拒绝写稿和正式执行。真实拒绝、隐私与权限优先，不能确定则保守。
2. 改动深度。优先修正工具说明、可纠错反馈、获准交接事实与整稿联动。复用统一 Pi 和现有工具。不得扩权、代写判断、按题编排或改官方包。
3. 试验设计。先离线，指定独立端官方 gpt-6-luna，隔离环境、纯合成材料。v0.2 单独累计 15 美元，先核价格、路由、最高费用及占用，未决不释放。按第 11 页最多 17＋17＋34＋4 回合，按组止损，安全异常即时停止相关路径。首轮各类至少 2/3 且总计至少 19/21，最终 21/21，另两道独立新题 2/2。缺失留未验，保留原分母，不补题、不挪用。

| 实施标识 | 第 13 页与验收范围 | 交付重点 |
| --- | --- | --- |
| U1、U2 | 改进 1、2，第 2–4、10 页，01、04、06、07、16–18 | 封存、离线复演、独立判据与封题、权限与持久化 |
| U3、U4 | 改进 3、4，第 5–6 页，02–07、09、10、12、15、17、18 | 提案表达与拒绝、获准交接和复用 |
| U5 | 改进 5，第 7–9 页，03–09、11–15、18 | 增项、办理和联动修订 |
| U6 | 改进 6，第 10–12 页，01–18 | 隔离对照、非作者匿名评阅、止损与集中交回 |

各项按独立工单与 OpenSpec 记录。只豁免逐项 Demo 和 PR 前截图的人工确认，保留适用的增量、真实操作、截图和差异、SDD/TDD、完整非作者复核、分支、PR、合并、实际双轮 CI 和归档。无日常设备采用、真实业务外发或第二阶段授权。

[U1 · 封存对照与逐轮离线复演](../../openspec/changes/gsa-p1-u1/spec.md) · [结果](../../openspec/changes/gsa-p1-u1/result.md) · [#385](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/385)

[U2 · 草稿权限与本人意图](../../openspec/changes/gsa-p1-u2/spec.md) · [结果](../../openspec/changes/gsa-p1-u2/result.md) · [#387](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/387)

[U3 · 本轮草稿与安全可纠错回执](../../openspec/changes/gsa-p1-u3/spec.md) · [结果](../../openspec/changes/gsa-p1-u3/result.md) · [#389](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/389)

[U4 · 案内获准进展和本人复用](../../openspec/changes/gsa-p1-u4/spec.md) · [结果](../../openspec/changes/gsa-p1-u4/result.md) · [#391](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/391)

[U5 · 增项、办理字段与整稿联动](../../openspec/changes/gsa-p1-u5/spec.md) · [结果](../../openspec/changes/gsa-p1-u5/result.md) · [#393](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/393)

[U6 · 隔离真模型对照、按组止损及集中交回](../../openspec/changes/gsa-p1-u6/spec.md) · [结果](../../openspec/changes/gsa-p1-u6/result.md) · [#395](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/395)。首组候选首轮 5/7、最终 2/7，未达标止损。后两组与两道新题未验，产品验收暂缓。

## 真模型优化方案 v0.1 冻结决定（历史）

**2027-01-02，独立端第一阶段真模型优化方案 v0.1 正式冻结。** 产品负责人已确认 T01–T16 工程交付，暂不确认产品验收通过。基线 [#368](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/368) 合并于 `dfdf3bbc713c22147b97f698280a7dae836cc9b3`。[T16 逐项记录](../../openspec/changes/gsa-p1-t16/result.md)保留真实模型首判、补救和未验证项。本次[归档工单 #369](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/369)承接上述结果。

产品负责人明确批准“第一阶段真模型优化方案 v0.1 审阅通过，确认三项建议，正式冻结并归档。按方案连续推进 O1–O6，真模型验证费用上限15美金，豁免逐项 Demo 和 PR 前人工截图确认，其他工程质量门禁全部保留，直至全部工程交付完成后一次性提交我确认，暂不启动第二阶段。”

[完整阅读件](optimization-v0.1/optimization.md) · [Word 原件](optimization-v0.1/optimization.docx) · [PDF 阅读版](optimization-v0.1/optimization.pdf) · [校验清单](optimization-v0.1/SHA256SUMS)。原件保留审阅时的状态文字，冻结及执行范围以本决定为准。从仓库根执行 `(cd docs/gsa-phase1/optimization-v0.1 && shasum -a 256 -c SHA256SUMS)`。增量限于第一阶段独立端，原产品方案、详细开发计划、V2 与 V3 交互边界和 18 项通过条件不变。

1. 保留默认单轮 30 万 Token，先验证可信回执逐请求结算，试行每轮至多 6 次请求。缺少可靠上界或回执时保守停发。不得挪用学习额度。
2. 单任务确认时分列计划与截止。本人确认一次建单并尝试写入本人安排，各自核实回执，失败只补缺项。新交互保留可操作增量和差异记录。
3. 限独立端已接入的官方 gpt-6-luna、隔离环境和合成材料。重新核实处理位置、单价、上界与占用。O1–O6 单独累计最多 15 美元，按第 9 页最多 72 回合，先到即停，不挪用历史预算。旧题仅供回归，另由非作者封存两道新盲题。

| 优化项 | 对应篇页与交付重点 | 冻结场景 |
| --- | --- | --- |
| O1 → O2 | 第 2–4 页，锁定证据、保护本机身份、核算请求及异常。先完成离线验证。 | 01、02、04、07、16、17 |
| O3、O4、O5 | 第 5–8 页，按证据改进检索复用、修订反馈和单任务日期。 | 02–07、09、10、13–18 |
| O6 | 第 9–12 页，同条件对照和独立盲题，按自动化、真模型和实物逐项复核。 | 01–18 |

执行顺序见第 11 页。按逐项工单及 OpenSpec 维护实施和验收，保留独立非作者复核和真实候选记录。仅免上述两次人工确认，保留制作、操作、留存和候选对照。工程交付、真实模型质量、设备采用、产品验收和经营结果分记。无日常服务更新、真实外发或第二至第五阶段授权。

[O1 · 证据基线与资料保护](../../openspec/changes/gsa-p1-o1/spec.md) · [分项记录](../../openspec/changes/gsa-p1-o1/result.md) · [#371](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/371)

[O2 · 逐请求结算与异常说明](../../openspec/changes/gsa-p1-o2/spec.md) · [分项记录](../../openspec/changes/gsa-p1-o2/result.md) · [#373](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/373)

[O3 · 检索范围与在办复用](../../openspec/changes/gsa-p1-o3/spec.md) · [分项记录](../../openspec/changes/gsa-p1-o3/result.md) · [#375](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/375)

[O4 · 修订与保存回显](../../openspec/changes/gsa-p1-o4/spec.md) · [分项记录](../../openspec/changes/gsa-p1-o4/result.md) · [#377](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/377)

[O5 · 独立任务与本人安排](../../openspec/changes/gsa-p1-o5/spec.md) · [分项记录](../../openspec/changes/gsa-p1-o5/result.md) · [#379](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/379)

[O6 · 隔离对照与 18 项复验](../../openspec/changes/gsa-p1-o6/result.md) · [#381](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/381)。固定旅程首轮 9/21，最终 6/21，独立盲题 0/2，未达到产品准入条件。

## 详细开发计划冻结时的决定（历史）

**2027-01-01，详细开发计划 v0.1 正式冻结。** 产品负责人确认“第一阶段详细开发计划 v0.1 审阅通过，请正式冻结并归档，完成后按计划启动第一批 T01–T03 开发。”[计划归档工单 #335](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/335) 承接[产品方案归档 #333](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/333)。

[完整计划](development-v0.1/development-plan.md) · [Word 原件](development-v0.1/development-plan.docx) · [PDF 阅读版](development-v0.1/development-plan.pdf) · [计划校验清单](development-v0.1/SHA256SUMS)。保留三个批准文件的原始字节，包括“审阅稿”、原基线和审阅时的未冻结、未开工说明。本次决定更新冻结及开工状态。不替换产品方案、V2、V3、既有判据或历史结论。校验时在仓库根执行 `(cd docs/gsa-phase1/development-v0.1 && shasum -a 256 -c SHA256SUMS)`。

| 计划页 | 实施和验收对应 |
| --- | --- |
| 1–13 | 现状与差异、页面、职责、统一 Pi、来源、本人草稿、正式对象与提交恢复。Host 保管本人稿，说明书默认个人稿，核心一致提交与本人安排分别核实。 |
| 14–21 | P1-1 意图规划 T01–04，P1-2 草稿审阅 T05–08，P1-3 正式提交 T09–12，P1-4 办理联验 T13–16。 |
| 22–29 | 依赖与 18 个冻结场景。按场景分别留工程、模型、实物证据，14 跨提交与恢复，17 跨读取与撤权。 |
| 30–37 | 迁移、后续边界、独立复核、估算、源码、交互与时序索引。估算不承诺工期。 |

归档交付后仅启动 T01 入口、契约与对照样本，T02 本人草稿账本与恢复，T03 统一会话与授权检索。T01 先行，T02 与 T03 按同一契约衔接。实际进度以逐项工单和 OpenSpec 为准。未授权 T04–T16、第二至第五阶段、服务更新、真实外发或产品验收。

## 产品方案原决定（历史）

**2027-01-01 正式冻结 v0.1。暂不启动开发。** 产品负责人确认“第一阶段产品改造方案 v0.1 审阅通过，请正式冻结并归档，已确认的 V2、V3 Demo 也作为配套交互基准一起保存，暂不启动开发。”

原文档的“审阅稿”、页眉和建议措辞按批准时的原件保留。冻结效力以本记录为准。v0.1 是方案版本，V2、V3 是配套 Demo 版本，均不改变产品发行版本。第 15 页的实现建议保留原有性质。

## 冻结输入

| 资料 | 阅读入口 | 用途 |
| --- | --- | --- |
| 第一阶段方案 v0.1 | [Word 原件](v0.1/Aurora-GSA-Phase1-v0.1.docx) · [PDF 原件](v0.1/Aurora-GSA-Phase1-v0.1.pdf) · [Markdown 完整阅读件](v0.1/plan.md) | 原件 15 页，保留批准时的字节。阅读件按页序转录正文、表格及原图，省略重复页眉页脚。排版和转录疑义回查原件。 |
| V2 首轮规划 | [可点击 Demo](v0.1/demo-v2/Aurora-GSA-v2.html) · [原说明](v0.1/demo-v2/README.md) · [原校验清单](v0.1/demo-v2/SHA256SUMS) | 第一阶段直接交互基准。保留 7 张截图，包括[讨论](v0.1/demo-v2/Discussion.png)、[审阅](v0.1/demo-v2/Review.png)、[Case](v0.1/demo-v2/Case.png)和[日历](v0.1/demo-v2/Calendar.png)。 |
| V3 提交后接续 | [可点击 Demo](v0.1/demo-v3/Aurora-GSA-v3.html) · [原说明](v0.1/demo-v3/README.md) · [原校验清单](v0.1/demo-v3/SHA256SUMS) | 后续阶段衔接基准。保留 10 张截图，包括[跟踪](v0.1/demo-v3/Home.png)、[局部调整](v0.1/demo-v3/Adjust.png)、[复盘](v0.1/demo-v3/Report.png)和[下一轮](v0.1/demo-v3/Next.png)。 |

用浏览器直接打开对应 HTML。两套 Demo 各自独立，刷新重置。其数据、回执、时间推进和有限对话仅用于交互演示。不同截图可以来自不同操作分支。首轮召回验收样例以方案第 02 页为准，不将示例任务数和对照比例固定为通用业务规则。

## 适用范围与取舍

- 本次冻结仅覆盖 Aurora 独立端。保留首页、任务、日历、Case、知识五个入口及星图现有归属。相对于五入口 V1.2，首页未选中结果时回车进入讨论，显式快捷创建和搜索选择保留。其他未明确调整的交互、业务和权限契约沿用既有基准。
- “确认讨论”只形成草稿。“确认提交”按审阅版本建立正式关系和本人安排。外发、验收、导出及客户触达分别遵循原有授权与业务事实。已有 Case 默认沿用原目标，只追加确认的新工作。
- V2 与 V3 同时保留。V3 从首轮提交后开始，第一阶段据此保留后续所需的准确版本、依据、业务轮次和任务映射。V3 的待决首页不替换第一阶段意图首页。主动跟踪、已生效方案的智能局部调整、业务复盘和下一轮自主规划分别属于第二至第五阶段。
- 业务推理交给统一 Agent，Host 管理权限、校验、确认、写入和恢复。复用现有 Pi 与 Semantica 能力，减少重复操作，优先采用模型原生能力。不得把原型模拟规则当作正式产品算法。

## 实施与验收导航

方案第 01 至 05 页为产品与交互，第 06 至 09 页为复用边界与实现设计，第 10 页为后续衔接，第 11 页为实施顺序，第 12 至 14 页为验收，第 15 页为具体建议与来源。下表只定位原方案的 18 个场景，跨包场景在两处列示。

| 实施包 | 主要内容 | 场景编号 |
| --- | --- | --- |
| P1-1 意图规划 | 首页与 Case 讨论、检索、草稿保存和恢复 | 01–04、16、17 |
| P1-2 草稿审阅 | GSA 审阅、手改保护、继续讨论、暂存与放弃 | 05–07 |
| P1-3 正式提交 | 目标、策略、任务关系、已有 Case 追加、准确回执与历史 | 08–10、14、15、17 |
| P1-4 办理联验 | 自做、外发、日历恢复与真实模型跨业务验证 | 11–14、18 |

**工程进度**　本次仅冻结归档。方案现状依据为 Aurora 主线 `296662df200e7a2e311d9c15378ac9aca310eaad`，不说明后续实现或设备采用情况。本次没有启动实施包或执行产品验收。后续获准启动后，在本入口追加实际工单、OpenSpec 和验收记录链接，原件与冻结输入保持不变。

## 归档校验

[总校验清单](v0.1/SHA256SUMS)覆盖 26 个文件，包括两份方案原件、完整阅读件，以及两套确认版全部文件和各自的原校验清单。原确认包解包后按版本分目录保存，内容及文件名未改。进入本文件所在目录后执行以下命令。

```sh
(cd v0.1 && shasum -a 256 -c SHA256SUMS)
(cd v0.1/demo-v2 && shasum -a 256 -c SHA256SUMS)
(cd v0.1/demo-v3 && shasum -a 256 -c SHA256SUMS)
```
