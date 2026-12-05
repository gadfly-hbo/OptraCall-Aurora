# OptraCall开发方案总目录：前端＋后端

v0.1 · 目录修订7 · 2026-12-05 · PM-agent：Codex

本目录汇总当前有效的产品、UI和后端工程方案，不新增决定。当前状态：**v13及12组产品行为规格已确认；本地模型/服务的CPT38工程基线已确认；I01–I08生产实施未开始，详细DDL/API和云/渠道接入仍需细化。**

**路径1及五步顺序已确认。双核心＝以Decision Case为核心的任务管理＋知识资产；解耦方案v0.1与KC01–KC48具体契约全部确认并固化，机器Schema等工程产物及云服务选型/真实接入继续落实。新仓尚未创建。**

产品计数为12组、112主条目、542子决定；CPT38单记38项工程决定，不混加为580产品决定，不增加第13组。

KC48单记独立知识交付工程合同，48项已确认、0项待决策；不与上述产品或CPT计数混加。具体规则获批与机器产物/生产实现完成分别记录。

## 1. 总体方案与优先阅读入口

| 文档 | 用途与当前状态 |
| --- | --- |
| [产品讨论稿v0.5 · 修订19](OptraCall_产品讨论稿_v0.5.md) | 当前产品定位、核心对象、功能取舍、本地/云端分工、Pi角色及最新用户决定总入口。 |
| [功能模块清单v0.1 · 修订16](OptraCall_功能模块清单_v0.1.md) | 12组112主条目、542子决定与各Spec索引，记录已确认范围和X台账。 |
| [v13及Spec确认基线](OptraCall_v13及Spec_确认基线_2026-12-05.md) | 用户确认的UI/行为冻结入口，106输入快照及摘要；修订13原文冻结，后续最新决定沿当前修订19及新工程Spec。 |
| [直接重构决定](../openspec/changes/management-hub-direct-rebuild/spec.md) | 旧版未实际使用且用户已封存；允许清理旧链，新版不承担legacy模式、旧JSON/Task或业务会话指针迁移。 |
| [新仓实施路径与云知识MCP专题](OptraCall_新仓实施路径与云知识MCP专题_v0.1.md) | 路径1及五步顺序、精选复用、双核心定位；KM01–KM08区分已对齐原则与待深化/待验证工程。 |
| [知识生产与应用解耦方案v0.1确认基线](OptraCall_知识生产与应用解耦方案_v0.1_确认基线_2026-12-05.md) | 整份方案已确认；批准原字节与当前确认提示分开保留，具体尚未定值事项继续详设，不等于工程已实施。 |
| [知识交付契约KC01–KC48确认基线](OptraCall_知识交付契约_确认基线_2026-12-05.md) | 48项全部确认，批准原文/正式Spec/manifest固化；[可读清单](OptraCall_知识交付契约_待决策清单_v0.1.md)保稳定文件名，内容已确认。 |

当前用户决定及后续正式确认优先；各轮Spec引用的“后续讨论”“本轮进度”按当时历史身份阅读，并结合E/A/S/G/K/O及CPT38的后续确认。旧产品稿v0.1–v0.4、旧原型和旧结果仅作溯源，不覆盖当前方案。

## 2. 前端、交互与产品行为方案

| 文档 | 用途与状态 |
| --- | --- |
| [v13单文件UI Demo](prototypes/management-hub-v13/index.html) | 已确认的布局、导航、信息层级和交互验收基线；当前代码是独立离线原型。 |
| [v13演示说明](prototypes/management-hub-v13/README.md) | 使用方式、实际本地交互与有限模拟范围。 |
| [v13离线包](prototypes/management-hub-v13/optracall-management-hub-v13.zip) | 冻结HTML、源码与原型合同；不作为生产数据库/接口实现。 |

以下12组Spec全部已确认，既约束页面/交互，也约束相应后端业务行为。它们不是12份已完成的生产前端组件设计；生产组件拆分、路由与真实API接线按I07映射到冻结UI。

| 范围 | 功能主题 | 正式行为Spec | 子决定 |
| --- | --- | --- | --- |
| W01–W08 | 全局与工作空间 | [W规格](../openspec/changes/management-hub-global-w-v2/spec.md) | 27 |
| H01–H08 | 工作台 | [H规格](../openspec/changes/management-hub-home-h-v3/spec.md) | 28 |
| C01–C17 | Case | [C规格](../openspec/changes/management-hub-case-c-v4/spec.md) | 46 |
| P01–P10 | 项目 | [P规格](../openspec/changes/management-hub-project-p-v5/spec.md) | 40 |
| T01–T10 | 任务中心与Task | [T规格](../openspec/changes/management-hub-task-t-v6/spec.md) | 44 |
| B01–B07 | 任务说明书 | [B规格](../openspec/changes/management-hub-brief-b-v7/spec.md) | 40 |
| E01–E14 | 外发协作、交付与验收 | [E规格](../openspec/changes/management-hub-external-e-v8/spec.md) | 65 |
| A01–A08 | Agent管理辅助 | [A规格](../openspec/changes/management-hub-assistant-a-v9/spec.md) | 43 |
| S01–S06 | 战略方案 | [S规格](../openspec/changes/management-hub-strategy-s-v10/spec.md) | 37 |
| G01–G07 | 目标与进展 | [G规格](../openspec/changes/management-hub-goal-g-v11/spec.md) | 48 |
| K01–K11 | 知识、发布、授权与读MCP | [K规格](../openspec/changes/management-hub-knowledge-k-v12/spec.md) | 80 |
| O01–O06 | 设置与本地数据 | [O规格](../openspec/changes/management-hub-settings-o-v13/spec.md) | 44 |

## 3. 后端工程方案

| 文档 | 用途与当前状态 |
| --- | --- |
| [CPT38正式工程Spec](../openspec/changes/management-hub-cpt-model-services/spec.md) | 已确认：DM20模型＋SB18服务，包括独立根模型、准确版本、单SQLite、领域写权/短事务、幂等/unknown、文件及Pi/云/市场接缝；含CPT-V01–V09验收目标。 |
| [KC48正式知识交付Spec](../openspec/changes/management-hub-knowledge-contract/spec.md) | 已确认48原行、字段/示例、条款合读及KCT-V01–V08验收目标；[实施清单](../openspec/changes/management-hub-knowledge-contract/tasks.md)的KC-I01–KC-I06均未实施。 |
| [旧语义与分析资产评估固化记录](OptraCall_旧语义与分析资产_代码复用评估_v0.1_固化记录_2026-12-05.md) | RU01–RU20原评估已按用户要求固化，保原字节及Node24下41旧测试范围；不作为迁入验收。 |
| [Semantica系统能力补评](OptraCall_Semantica系统能力与复用补充评估_v0.1.md) | 固定0.7.0的11组系统能力，分开静态可见、旧调用、历史验证和新去向；不把六查询接缝当组件上限或自动启用全部能力。 |
| [前后端与工程底座复用评估](OptraCall_前后端与工程底座_代码复用评估_v0.1.md) | 前端15/后端15/工程10，共40组候选，代码/依赖/改造/测试线索与新模块映射；静态补评，未迁代码或重跑测试。 |
| [CPT38可读确认清单](OptraCall_Case项目Task_数据模型与服务边界_待决策清单_v0.1.md) | 文件名保原稳定路径，内容已转为全部确认；含实体关系图、38原行、9模块职责。它是正式Spec的便于讨论版本。 |
| [原产品删减与后端架构 · 讨论修订4](OptraCall_原产品删减与后端架构_讨论稿_v0.1.md) | R15旧能力清单、RQ退役边界、TA01–TA09状态；按新仓方式退出旧链，知识资产价值与专业执行链分别核对。 |
| [统一Pi会话接入说明](agent-session-integration.md) | 已有Interface v3公共入口、owner/profile、native历史及运行资格边界。新版接入要按I05验证，旧专业消费者不因此继续保留。 |
| [CPT38实施目标](../openspec/changes/management-hub-cpt-model-services/tasks.md) | 已列8个工程切片；A01–A03固化完成，I01–I08全部未实施。 |

当前技术基线为：React/TypeScript前端；本地Node/TypeScript模块化管理核心；一份新版SQLite正式账本＋文件；统一Pi管理辅助；独立云知识发布/授权/语义MCP；外部市场/人工执行渠道。目标设计不等于这些生产接线均已完成。

## 4. 前后端一体实施顺序

按[已确认五步推进顺序](OptraCall_新仓实施路径与云知识MCP专题_v0.1.md#11-已确认的推进顺序)在新仓实施：文档/规则→新骨架→白名单复用→真实manual闭环→Pi/云知识MCP/真实市场。下列[CPT38目标清单](../openspec/changes/management-hub-cpt-model-services/tasks.md)提供具体范围、依赖和完成条件，当前8项均未实施：

| 切片 | 核心内容 |
| --- | --- |
| I01 | 新管理数据库、workspace、ID/编号、Case/Project/Task根模型与强归属。 |
| I02 | Case/Project决定、反馈、节点、约定、结束/重开及同源读取。 |
| I03 | Task/Brief、项目组织、草稿、准确版本/引用、冲突及事件。 |
| I04 | 外部协作、handoff/采用/交付、保全、验收及manual路径。 |
| I05 | UI/Pi/API统一command、owner/profile与真实统一Pi接入。 |
| I06 | 共享文件、可靠操作与K队列、一致备份及原子恢复。 |
| I07 | v13生产界面接线、真实数据状态；被替代旧页面/API/工具/专用依赖不进入新运行，不要求清空旧参考仓。 |
| I08 | 完整候选集成验收、适用UI对照、独立复核及实际工程交付。 |

## 5. 尚需补齐的详细工程设计

这些是下一阶段的具体设计/实施资料，不把既有方向重复记为未确认：

| 资料 | 已有依据 | 尚需展开 |
| --- | --- | --- |
| 前端生产施工映射 | v13＋12组行为Spec | 生产路由、组件/样式骨架、页面状态与真实API映射；需要实际阅读冻结UI后在I07落实。 |
| 新管理数据库DDL | CPT38 DM/SB | 完整表/字段/索引/外键与约束、schema版本和具体repository。 |
| Command／API／DTO合同 | CPT38 SB04–SB08/SB13/SB16 | 具体路由/方法、入出参、错误/冲突结果、准确版本和幂等字段。不能把原型内部API合同当生产接口。 |
| 云知识MCP与语义资产建设 | K80/O44＋TA05＋[解耦方案](OptraCall_知识生产与应用解耦方案_v0.1.md) | 独立生产/治理/应用职责已明确；继续细化交付契约、最小语义结构、来源与更新、真实使用验收及云存储/鉴权/发布/撤回落地。 |
| 真实任务市场适配 | E65＋SB14＋TA07 | 实际仓库/部署/协议位置、可信身份、claim/lease/attempt/ACK及停止/查询接线。 |
| 文件、Pi、可靠队列与备份施工细节 | CPT38＋既有Pi公共接口 | 内容可靠落盘、调度/回执适配、新owner/profile、native可移植覆盖及真实备份恢复验证。 |

## 6. 工程执行与验收规则

- [AGENTS入口](../AGENTS.md)：按任务触发必读来源。
- [工程规范](engineering-workflow.md)：连续SDD/TDD、四点原则、官方SDK治理、独立复核及适用Git/CI流程。
- [冻结基线](OptraCall_v13及Spec_确认基线_2026-12-05.md)：前后端都以确认的业务行为及UI为验收输入。
- [v13结果](../openspec/changes/management-hub-settings-o-v13/result.md)与[CPT38固化结果](../openspec/changes/management-hub-cpt-model-services/result.md)：分别记录离线原型验收、文档确认；均不代替新版生产工程验收。

建议阅读顺序：产品稿→功能清单→v13及基线→受影响模块Spec→CPT38→实施目标→工程规范/实际适配文档。各轮旧tasks/result的DONE描述当时原型或文档工作，不能当成本轮I01–I08完成；原型CONTRACT文件亦不提升为生产DDL或接口详设。
