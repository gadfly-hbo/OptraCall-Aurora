# RELEASE 直接责任

[全量逐项索引](../../../docs/v0.1.0-task-index.md) 对照来源、处置、有效条款和证据。下表仅补本包 67 行。历史 Project 与战略按 CA 承接或退役。工程判断以本次合并与实际 CI 回执为准，外部实测范围见 [结果](result.md)。

下列短码指向仓内实际测试文件名，按 tests/server/*.test.ts、tests/browser/*.test.mjs、tests/engineering/*.test.mjs 定位。代码沿各同名域以及共用 Host。附加截图、浏览器实测及失败留在本机证据。

| 范围 | 复核入口与证据 |
|---|---|
| C 事项 | root-schema、root-commands、management-http、case-records、case-project |
| X 承接 | case-transfer、case-project-migration、task-align-migration、project-records |
| G 关系 | goal-management、case-strategies、decision-map |
| T 任务 | task-management、task-align、case-project、case-strategies |
| W 工作空间 | workspace-hub、workspace-case-work、workspace-case-scope、workspace-help-pins、workspace-reminders |
| M 信箱 | mail、workspace-dispatch、case-project |
| B 说明书 | brief-versions、brief-materials-http、material-references、mail |
| A 协作 | collaboration-store、collaboration-http、delivery-http、deliveries、acceptance、acceptance-boundaries、self-completions |
| E 外部 | task-market、cloud-identity、cloud-knowledge、cloud-mcp 与对应实接回执 |
| K 知识 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception、semantic-index 及 KC6 矩阵 |
| P 助手 | pi-native、pi-domain、pi-host-runtime、assistant-tools、assistant-http、assistant-sources、assistant |
| D 备份 | workspace-backup、local-settings 与停机副本回退 |
| U 实物 | release、decision-map、mail、local-settings 及 04 逐项对照 |
| V 工程 | candidate、local-host、boundaries、macos-guards、macos-launcher、macos-product-entry、scripts/smoke.mjs、scripts/verify-candidate.mjs、scripts/check-v010-coverage.py、.github/workflows/ci.yml |

| 原决定 | 当前核对与证据 |
|---|---|
| [CA24](../../../openspec/changes/case-gsa-alignment/spec.md#L42) | 原 747 行与 24 条 CA 分列，处置、有效责任与历史证据不互相覆盖。V |
| [W07-1](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L36) | 390 窄窗保留单栏和抽屉，不开手机远程。U |
| [W07-2](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L37) | 信箱阅读、说明书、交付和验收核内部可达与返回。M A |
| [W07-3](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L38) | 搜索键盘、焦点、Esc 和星图放大；窄屏遮挡已补。W U |
| [C01-1](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L15) | 按空间核总量、筛选和原关系；二级 Project 目录依 CA10 退役。C X |
| [C02-1](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L16) | 局部目录与 W 历史全文分开核对。C W |
| [C02-2](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L17) | 仅 Case 目录保留业务视图；不恢复第二个活跃目录。C X |
| [C03-1](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L18) | 三业务状态、未结束和恢复筛选。C W |
| [C03-2](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L19) | 待观察与结束为不同动作，记录反馈非切换前置。C |
| [C03-3](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L20) | 本人、关注、状态和搜索交集，关注不授权。C W |
| [C05-1](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L24) | 名称、归属与渐进补充。C |
| [C05-2](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L25) | 稳定编号、同名提醒和幂等创建。C |
| [C07-1](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L28) | 轻编辑和三档优先级。C |
| [C07-2](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L29) | 历史原值、操作者和时间。C W |
| [C07-3](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L30) | 修订不改既有要求、引用和已发版。B A |
| [C10-1](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L38) | 直属行动、策略和历史承接，不显示活跃项目卡。X G |
| [C10-2](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L39) | 新建项目路径退役，原主 Case 归属保全。X |
| [C11-2](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L41) | 多条有效决定与更正、替代、撤回。C |
| [C11-3](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L42) | 决定只准备可编辑稿，确认后创建。T C |
| [C12-2](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L44) | 普通追加与明确设置当前摘要。C W |
| [C12-3](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L45) | 旧反馈与历史引用保留，不自动发布。C B |
| [C13-1](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L46) | 人工判断、准确观察和任务计数分列。C W |
| [C17-1](../../../reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md#L59) | 空态按权限和上下文提供入口，项目创建已退役。C X |
| [T02-1](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L23) | 任务中心与市场协作共用 Task，市场仅承接外发。T M E |
| [T03-2](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L28) | 编辑稿与已保存 Task 分开，ready 不代替渠道资格。T M |
| [T03-4](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L30) | 无外发终止要理由，历史继续可读。T A |
| [T05-1](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L38) | 中心列表和看板同筛选，邮箱另有文件夹。T M |
| [T05-2](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L39) | 编号、管理优先级、负责人、执行者及到期分开。T M |
| [T05-3](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L40) | 看板列不改真实状态或靠拖动变更。T |
| [T06-1](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L41) | 依 CA05 独立 Task 只需名称，说明书另存。T U |
| [T06-2](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L42) | 显式清空不回填，Case 与本地操作者顺序；Project 默认退役。T X |
| [T06-3](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L43) | 完整期望日期与外发约定独立。T A |
| [T06-4](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L44) | 编号、同名提示、同一 Task 多轮回执。T A |
| [T06-5](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L45) | 恢复稿保原选择，发送重核准确依据。B M A |
| [T07-1](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L47) | 仅显式 Case 预填，不取第一项。T |
| [T07-2](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L48) | 独立创建与首次关联沿 CA05–06，不建兜底 Case。T U |
| [T07-3](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L49) | 关联后主 Case 固定，Case 内策略与只读参考分开。X G |
| [T07-4](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L50) | 历史失读保原身份，不能伪装直属。X W |
| [T08-1](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L51) | 属性和状态动作分离。T |
| [T08-2](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L52) | 三档管理优先级不修改外部约定。T A |
| [T08-3](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L53) | 交接执行者与本地负责人分域。A E |
| [T08-4](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L54) | 属性修订保前值与操作者，结束纠错不改原回执。T A |
| [T08-5](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L55) | 用途不引入新执行工作流。T P |
| [O06-10](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L91) | 同空间手动备份与明确替换，无跨端协同或永久删除。D |
| [CPT-V01](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L72) | 空库、空间标识、编号唯一性和引用约束。C X |
| [CPT-V02](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L73) | Case、独立或直属 Task 及历史 Project 准确承接。T X U |
| [CPT-V03](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L74) | 条件更新、冲突保稿、旧版引用和失读。B M |
| [CPT-V04](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L75) | 决定、节点、约定及结束与重开，历史不级联。C X |
| [CPT-V05](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L76) | 人工交接、补交、验收、本人完成和任务结束独立。A |
| [CPT-V06](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L77) | 同域命令、权限、父级变化及提交时复核。T A P |
| [CPT-V07](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L78) | 幂等、未知回执、云与市场分权、不盲重试。E D |
| [CPT-V08](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L79) | 原件字节、原生会话和备份恢复。B D P |
| [CPT-V09](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L80) | 同源事件、历史语境、数量失读和 04 当前增量。W M U |
| [R08](../../../reference/optracall/docs/OptraCall_原产品删减与后端架构_讨论稿_v0.1.md#L34) | PPT、SimLab、专业预测不进 Host 或助手工具。P V |
| [R09](../../../reference/optracall/docs/OptraCall_原产品删减与后端架构_讨论稿_v0.1.md#L35) | 无旧自动五节点总控，外部行动按显式交接。A P |
| [R14](../../../reference/optracall/docs/OptraCall_原产品删减与后端架构_讨论稿_v0.1.md#L40) | 无独立战略管理、规划入口或 36 格占位。X G U |
| [RU18](../../../reference/optracall/docs/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md#L53) | 外部计算、提炼与推理不作为接收动作，不引入旧脚本。K P |
| [RU19](../../../reference/optracall/docs/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md#L54) | 不以旧启发式做准确身份，不搬旧 Studio 路由、治理链或业务库。K X |
| [SM03](../../../reference/optracall/docs/OptraCall_Semantica系统能力与复用补充评估_v0.1.md#L19) | 声明与确认知识分层；本地查询不启动专业抽取。K P |
| [SM09](../../../reference/optracall/docs/OptraCall_Semantica系统能力与复用补充评估_v0.1.md#L25) | 只核已支持声明、引用和查询；不承诺完整 OWL 验证。K |
| [BE01](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L41) | 新 local-host 按域装配，核回环、Origin、内容类型和权限。V |
| [EN01](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L63) | 使用本仓 esbuild 入口和资源路径，真实入口 GET。V U |
| [EN02](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L64) | 构建身份、五文件字节、错误提交和篡改反例。V |
| [EN03](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L65) | 只读 CI、固定 Action 引用、双 Node 和实际事件结果。V |
| [EN07](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L69) | 真实浏览器含 CSS；新库、迁移与故障回归。U X D |
| [EN09](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L71) | 只核启动、停止、更新守卫与构建，不接管日常实例。V |
| [EN10](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L72) | Node、官方 Pi 和 Semantica 分别核锁与实跑，参考不进生产。V P K |
