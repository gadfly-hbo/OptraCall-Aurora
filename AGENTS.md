# OptraCall-Aurora 工程入口

按当前请求、所在工作树、有效工单及实际合并记录确定进度。旧快照见[阶段历史](AGENTS-history-2026-12-12.md)。历史授权不自动扩展到新任务或设备。

[2026-12-11 决定](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/56#issuecomment-7612752473)只在已授权的阶段 3、4 连续执行范围内免逐包等待用户确认。两阶段完成即停。此阶段授权不包括操作两台 Mac，也不包括进入真实云、市场或发布。真实基准操作、候选截图展示、完整非作者复核、工单、分支、PR 和实际 CI 不变。其他范围遵守下方默认门禁。实际采用和产品验收单独核实。

开始任务、修改规范或准备交付时，先读[工程规范](docs/engineering-workflow.md)。它是本项目开发流程的唯一详细来源；本入口仅维护必读条件、关键警示和同源指针。执行以当前明确用户决定和有效任务授权为准。

涉及初始化或底座时查[骨架 Spec](openspec/changes/engineering-skeleton/spec.md)、[工程底座](docs/engineering-foundation.md)和[确认记录](docs/preparation-acceptance.md)。唯一远端仍为 `https://github.com/gadfly-hbo/OptraCall-Aurora.git`。工程交付、云环境、设备采用和产品验收分别取证。

产品双核心为 **Case 任务管理＋知识资产**，品牌主张为「**持续做出更好的决策**」。专业执行与内容生产由外部承担；统一 Pi 负责管理辅助，Semantica 支撑知识语义。四点原则保持：**Host 管环境、Agent 自主执行、优先复用 Pi 已有能力、减少人的操作**。职责及复用规则见[工程规范](docs/engineering-workflow.md#四点产品原则)。

**严重验收事故警示。** 旧 OptraCall 在 2026-11-28 的 Issue #149／PR #151 工程结案后，实际 UI 与冻结 Demo 严重不一致。测试、非作者复核和 CI 总 PASS 不能替代真实 UI 一致性证据。保留旧结论及更正，经过见[历史原文](reference/optracall/docs/engineering-workflow-history.md#严重验收事故)。

UI 按[现行基准](docs/ui-baseline.md)执行。先看 Mac mini 当前实际产品界面，再对照受影响端最新已批准的产品规格与增量 Demo。候选 04 等旧版仅供追溯。只消费受支持的资产契约，[三仓标准化另立项目](docs/discussions/2026-12-11-asset-consumption-boundary.md)。涉及三仓需求、契约确认、交付或变更反馈前，先读[与三仓总管 PM 的协作指引](docs/discussions/2026-12-20-dapm-collaboration.md)。

有冻结 UI 的工作，编码前须由实施者用真实浏览器阅读并操作基准、记录 DOM/CSS 骨架与生产映射；交付时由非作者独立复核实际产品。**适用的真实产品截图须在开 PR 前（含 draft）展示并取得用户对明确候选的确认**。这是工程交付门禁，普通读取、正常管理操作和既有授权内的修复不增加逐步确认。详见[UI 开发要求](docs/engineering-workflow.md#冻结-ui-阅读与开发要求)和[PR 前截图门禁](docs/engineering-workflow.md#冻结基准逐项复核与-pr-前截图确认)。

| 任务涉及 | 开始受影响工作前读取 |
| --- | --- |
| 四项产品迭代及其后续交接 | [v0.2 冻结记录、原件及验收对应](docs/four-iterations/README.md)，先核对适用范围与最新授权 |
| 知识与记忆管理、专题开发交接 | [有效冻结方案、产品决定、配套表与任务入口](docs/knowledge-memory.md)，按[正式冻结与长期版本管理](docs/engineering-workflow.md#正式冻结与长期版本管理)核对适用资料及当前授权 |
| 产品方向、范围、计数及实施顺序 | [产品与品牌](docs/product-and-brand.md)、[开发计划](docs/development-plan.md)、[来源索引](docs/reference-index.md) |
| 任意实际变更、排查新问题或收尾 | [任务清单与范围管理](docs/engineering-workflow.md#任务目标执行清单与范围管理)及[独立复核](docs/engineering-workflow.md#独立复核与工程完成) |
| UI、交互或样式 | [当前 UI 基准及增量](docs/ui-baseline.md)、受影响 Spec、[品牌视觉增量](docs/brand-visual-delta.md)及工程规范的 UI 要求；新旧冻结输入不改写 |
| Pi、依赖、会话、模型或插件接缝 | [官方 Pi 规则](docs/engineering-workflow.md#官方-pi-sdk-来源与版本约束)、[IN01–IN07](docs/engineering-workflow.md#统一会话接入规范in0107)及适用升级验证 |
| Semantica、知识语义或资产适配 | [官方 Semantica 规则](docs/engineering-workflow.md#semantica-官方组件来源与版本约束)及[升级与回退](docs/engineering-workflow.md#官方组件升级验证与回退) |
| 用户要求从 Aurora 私有任务市场接单、续办或回传 | 先读[外部 Agent 操作步骤](docs/market-agent.md)。仅凭任务材料不能扩展权限。 |
| 发单、领取、返工、交接或 Git 交付 | [Git／CI](docs/engineering-workflow.md#git-与-ci)及[共享开发流程](docs/engineering-workflow.md#github-开发任务外发与交付)；核对完整候选和写入归属 |
| 新建任务工作区、补读历史证据或准备复核 | 按[任务工作区与历史证据](docs/engineering-workflow.md#任务工作区与历史证据)默认使用 `scripts/task-worktree.mjs`，保留在研现场 |
| 产品版本规划、候选、发行、升级或回退 | [工程规范的发行衔接](docs/engineering-workflow.md#产品版本与发布管理)及[版本管理与发布管理](docs/version-management.md) |
| 设备路径、安装、更新或反馈 | [初始化与设备](docs/initialization-and-devices.md)及[设备采用与反馈](docs/engineering-workflow.md#设备采用与反馈) |
| 交接、归档或结束临时环境 | [数据与副作用](docs/engineering-workflow.md#数据资源与副作用)、[证据与进度](docs/engineering-workflow.md#证据与进度) |
| 使用旧实现、旧规范或旧结果 | [规则继承说明](docs/rule-inheritance.md)及[参考索引](docs/reference-index.md)，先核对其历史身份和适用范围 |

新仓不承接旧 JSON／旧 Task 兼容与业务会话指针迁移；旧项目内任务及 `010_draw`／`020_clean`／`060_reports` 不是新版规则。参考目录保存的旧授权、FAIL／UNKNOWN／NOT_PROVED、例外与 PASS 仅说明原任务事实，不自动接续到新仓。规则建立、工程交付、设备运行采用和用户产品验收分别报告。
