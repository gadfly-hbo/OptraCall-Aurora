# OptraCall前后端与工程底座代码复用评估

v0.1 · 2026-12-05 · 状态：静态代码/依赖评估，未迁入新仓。

**已有可抽取的前端交互、后端可靠性和工程基础，但新导航/业务页面组合、独立Case/Project/Task及知识权威、外部协作与云授权仍须按v13/CPT38/KC48建设。** 本稿覆盖前端15组、后端15组、工程10组，共40组候选，不是40个新功能决定。

此前[新仓路径](OptraCall_新仓实施路径与云知识MCP专题_v0.1.md)只列基础候选和五步，[RU20](OptraCall_旧语义与分析资产_代码复用评估_v0.1.md)专评语义/分析资产；还没有这份完整前后端模块级清单。本次补齐，同时另有[Semantica系统评估](OptraCall_Semantica系统能力与复用补充评估_v0.1.md)。

## 1. 判断口径

沿RU分档：A低耦合原语优先迁用；B抽取/适配；C只借设计/反例并重建领域；D独立生产侧工具候选；E退出新版默认运行。S/M/L为小函数/薄接口、抽取与改消费者、涉及领域/存储/API重建的相对范围，不是工期或复用比例。

先看实际代码、直接依赖与测试线索，再映射新版职责。源码存在、旧PASS和原型行为分别记录；本轮不启动浏览器/Host/Pi/云，不重跑测试或安装依赖，不判断生产UI已与v13视觉一致。HEAD及源指纹见[本轮输入](../openspec/changes/management-hub-platform-reuse-assessment/evidence/source-inputs.json)，指纹集合不是逐行审计声明。

## 2. 前端复用矩阵（FE01–FE15）

| 编号/模块 | 实际代码与依赖 | 复用判断、新去向及改造 | 既有测试线索/限制 |
| --- | --- | --- | --- |
| FE01 应用壳/导航 | [App.tsx](../src/host/ui/App.tsx#L171)、[main.tsx](../src/host/ui/main.tsx#L4)混合旧业务状态、专业插件和全局CSS。 | C/L：新导航、页面组合和状态归属按v13重建；仅取适用布局/交互经验。 | browser-issue-142-workspace-home；旧入口不证明新版W/H。 |
| FE02 品牌件 | [BrandMark.tsx](../src/host/ui/BrandMark.tsx#L1)仅DOM，但依赖styles.css和accent/canvas变量。 | A→B/S：可优先迁小组件，连同收窄后的样式/主题接口。 | browser-ui-129-visual-refresh；新主题未验。 |
| FE03 弹窗/响应面板 | [PersonalDialog.tsx](../src/host/ui/PersonalDialog.tsx#L4)、[ResponsiveWorkspacePanel.tsx](../src/host/ui/ResponsiveWorkspacePanel.tsx#L4)：React/native dialog、portal、焦点与断点。 | B/M：统一基础弹窗/窄屏面板，合并焦点/嵌套关闭规则并适配v13样式。 | 旧浏览器脚本；新嵌套/窄屏未验，未发现通用拖拽弹窗。 |
| FE04 会话抽屉 | [ConversationDrawer.tsx](../src/host/ui/ConversationDrawer.tsx#L25)使用portal、ResizeObserver并保持子树/滚动。 | B/M：管理辅助会话放大阅读，替换布局和owner接口。 | browser-analysis-conversation；不是新助手完整页。 |
| FE05 主题/样式 | [styles.css](../src/host/ui/styles.css#L10)、App主题状态；样式绑app及旧页面层叠。 | B/C/M：抽颜色/尺寸令牌与适用样式，不整包搬CSS；当前主题驻React状态，新偏好按W/O接线。 | 旧明暗截图不证明持久偏好或v13一致。 |
| FE06 Markdown阅读 | [StrategyDiscussionReply.tsx](../src/host/ui/StrategyDiscussionReply.tsx#L14)：React/Marked/CJK、战略CSS和附件件。 | B/M：抽安全Markdown渲染，剥离战略Transcript与旧引用协议；接新准确来源。 | strategy-discussion-markdown；新内容/样式未验。 |
| FE07 文件/原文读取 | [runtime-client.ts](../src/host/ui/runtime-client.ts#L93)、[DailyArtifactPreview.tsx](../src/host/ui/DailyArtifactPreview.tsx#L8)：hash、AbortSignal、403/409与旧项目路径。 | B/M：复用准确读取、取消与错误呈现；改接共享文件/交付合同，不沿旧路径猜正文。 | project-files-host；新文件/权限未验。 |
| FE08 报告/来源桌面 | [TaskReportDesk.tsx](../src/host/ui/TaskReportDesk.tsx#L243)、[TaskReportReferences.tsx](../src/host/ui/TaskReportReferences.tsx#L13)依赖Case、核算、数据说明、项目文件。 | C/L：交付/来源阅读器按新对象重组，只取取消/迟到/失读保全；不迁专业核算页面。 | browser-workspace-report-recovery；非可直接移植整页。 |
| FE09 会话投影/折叠 | [conversation-collapse.tsx](../src/host/ui/conversation-collapse.tsx#L31)：NativeMessage、BrandMark、CSS、sessionStorage。 | B/M：保会话投影/折叠，隔离存储key/owner，native历史沿统一Pi。 | conversation-collapse；新owner和恢复未验。 |
| FE10 任务事件观察 | [runtime-client.ts](../src/host/ui/runtime-client.ts#L129)的watchTask/observeTask：SSE/GET读回/requestId及旧project/task。 | B/M：借观察、断连回读、不重发命令机制；重绑管理辅助/业务事件DTO。 | task-observation；旧运行状态不变成新Task业务状态。 |
| FE11 草稿保全 | [case-action-draft.ts](../src/host/ui/case-action-draft.ts#L24)、[useCaseActionDraft.ts](../src/host/ui/useCaseActionDraft.ts#L7)依赖旧IssueDraft/API/input guard。 | B/M：抽冲突/丢ACK/保稿，接新草稿contract；不是通用现成hook。 | case-action-draft系列；新B/Task草稿未验。 |
| FE12 Case/项目/任务页 | [CaseBoard.tsx](../src/host/ui/CaseBoard.tsx#L57)、[ProjectBoard.tsx](../src/host/ui/ProjectBoard.tsx#L26)、[ProjectDialogs.tsx](../src/host/ui/ProjectDialogs.tsx#L12)使用旧模型/API。 | C/L：C/P/T页面按v13和独立根模型重组；不继承Task必须project+model。旧Home/Case展示可参考，新W/H/B/E仍需对应施工。 | case-board-navigation-model；新版状态/归属未验。 |
| FE13 战略与目标 | [StrategyWorkbench.tsx](../src/host/ui/StrategyWorkbench.tsx#L40)、[StrategyGoalsPage.tsx](../src/host/ui/StrategyGoalsPage.tsx#L373)挂Map/Simulation/Review/Studio/Board。 | C/L：取版本/来源/历史交互，S/G轻管理重新接线，专业生成/模拟/测算退出。 | v12-strategy-ui；不等于新S/G已实现。 |
| FE14 知识/来源页面 | [PersonalMaterialsPage.tsx](../src/host/ui/PersonalMaterialsPage.tsx#L86)、[StudioPage.tsx](../src/host/ui/StudioPage.tsx#L532)、[StrategyDiscussionSourceView.tsx](../src/host/ui/StrategyDiscussionSourceView.tsx#L8)。 | B/C/L：取准确阅读和版本经验；K接收/云提供/操作状态按KC/K80重建，旧专业Studio页不搬。 | personal-retention-ui、studio-phase2-app；云授权与KC接收未验。 |
| FE15 设置与client | [ModelSettings.tsx](../src/host/ui/ModelSettings.tsx#L8)、runtime-client/case-client与[project-types.ts](../src/host/ui/project-types.ts#L6)绑定旧配置/Store DTO。 | B/M：Pi配置表单可适配；删新项目模型前置。新client/DTO按领域重建，不把不同fetch/错误策略直接拼接成统一API。 | config-store；无现成DTO生成/运行时schema链。 |

旧CaseStarMap的drag是图视口平移，不作为通用拖拽弹窗证据。旧v13 Demo的58 JS/18 CSS及单HTML是冻结布局/行为输入；可用于DOM/CSS骨架与页面映射，但虚构数据、模拟回复/ACK、授权及浏览器存储规则不能迁成生产逻辑。本轮不改变冻结Demo。

## 3. 后端复用矩阵（BE01–BE15）

| 编号/模块 | 实际代码与耦合 | 复用判断、改造与目标 | 既有测试线索/限制 |
| --- | --- | --- | --- |
| BE01 Host组合/HTTP | [server.ts](../src/host/server.ts#L190)的json/body与createHost（L216），整合全部旧域。 | 基础错误/响应原语A/B/S，composition/routes C/L；按新领域装配，不带旧执行API。 | project-host；非新Host验收。 |
| BE02 Case存储 | [case-store.ts](../src/host/case-store.ts#L190)私有旧SQLite、transaction（L306）、operation（L344）。 | B/M借CAS、事务事件、原操作回读；C/L重建单SQLite下Case根repository，不复用旧多项目关系作新版归属。 | case-store；旧schema断言不迁。 |
| BE03 决定/反馈来源 | [case-decision-service.ts](../src/host/case-decision-service.ts#L58)依赖Case/Project、Board、RAP、个人资料。 | B/M准确版/失读/分页；C/L按DM05重建决定/反馈子身份、摘要和准入。 | case-decision-store/integration；不直接共用旧权威。 |
| BE04 旧反馈交接 | [decision-feedback-store.ts](../src/host/decision-feedback-store.ts#L22)、[decision-feedback-routes.ts](../src/host/decision-feedback-routes.ts#L8)：JSON handoff/operations/deliveries，routes建旧Task/需求实例。 | B/M取冻结/unknown思想，C/L新Collaboration和Case反馈；不能将旧handoff命名当E合同已实现。 | feedback-case-boundary；新manual/市场接线未验。 |
| BE05 Case关系 | [case-relations-service.ts](../src/host/case-relations-service.ts#L30)依赖旧Case/Project与企业scope。 | B/M投影/准确来源/有界分页；新refs和正式写权C/L。 | case-relations-service；无云授权证明。 |
| BE06 Project/Task | [project-store.ts](../src/host/project-store.ts#L278)及createTask（L380）、[task-assignment.ts](../src/host/task-assignment.ts#L31)：JSON嵌入Task、模型/session、六类专业skill/固定目录。 | C/L：独立Project/Task、Brief/协作新建；仅取适用校验/可靠文件原语，不迁旧必经层和执行类型。 | project-store、project-task-assignments-v13；创建前置断言替换。 |
| BE07 战略 | [strategy-discussion-store.ts](../src/host/strategy-discussion-store.ts#L51)、[strategy-map-store.ts](../src/host/strategy-map-store.ts#L59)绑定讨论owner/config/方法/地图模拟。 | B/M借准确版/来源；C/L轻量S编辑和版本repository，管理讨论走统一Pi，退出专业执行。 | strategy-history-host、strategy-map-store。 |
| BE08 目标 | [strategy-goals-store.ts](../src/host/strategy-goals-store.ts#L533)：index/blobs、SAP/Board和分解/测算/试验。 | B/M取采用/CAS/no-op/原操作；C/L新版G存储与观察/判断，专业计算分支退出。 | strategy-goals-store；不照搬旧状态机。 |
| BE09 草稿/工作台投影 | [workspace-draft-store.ts](../src/host/workspace-draft-store.ts#L73)锁/CAS/原子JSON，[workspace-daily-routes.ts](../src/host/workspace-daily-routes.ts#L27)旧首页投影。 | B/M抽草稿保全，payload/正式Task状态与W/H同源读投影C/L重建。 | workspace-daily-backend；新待办/搜索/计数未实现。 |
| BE10 文件/资料原语 | [project-data-context-io.ts](../src/host/project-data-context-io.ts#L31)安全路径/bytes/独占写；[agent/project-files.ts](../src/agent/project-files.ts#L39)分页；Host层仍绑旧目录。 | A/B/S–M抽小原语，接共享文件服务与准确refs，解除020/060/project默认约束。 | project-files；链接/竞态/取消反例可借。 |
| BE11 M2数据上下文 | [project-data-context-store.ts](../src/host/project-data-context-store.ts#L40)：Project/020_clean、JSON数据集/引用/发布。 | B/M借bytes冻结/漂移；C/L新文件/manifest模型，专业数据加工不恢复。 | project-data-context-store；不迁整M2业务。 |
| BE12 备份恢复 | [case-backup.ts](../src/host/case-backup.ts#L41)：schema1、case-structure-only，排除native与010/020/060。 | 原语A/S；新版一致单库/files/Pi实际覆盖与原子恢复C/L。旧备份不是O06/CPT38/KC46完整实现。 | case-backup；旧排除项/故障反例作素材。 |
| BE13 配置/凭据 | [config-store.ts](../src/host/config-store.ts#L153)、snapshot（L287）有Host凭据隔离/配置版/journal恢复。 | B/M：接O/Pi集中配置，重绑空间及发布身份；不把凭据入知识SQLite，不保普通Task创建模型门槛。 | config-store；实际SDK/新设置未验。 |
| BE14 SSE/MCP原语 | server heartbeat/SSE、[agent/events.ts](../src/agent/events.ts#L3)、[agent/sdk.ts](../src/agent/sdk.ts#L6)公共MCP Client/Transport；service-connection-mcp绑旧服务和OAuth写scope。 | A/B/S–M迁协议/观察/脱订阅；新持久业务事件和云只读MCP C/L，不把旧GitHub/Gmail连接当市场/知识服务。 | task-observation、service-connection-mcp、sdk-mcp-loader。 |
| BE15 统一Pi会话 | [agent-sessions.ts](../src/host/agent-sessions.ts#L85)→[project-runtime.ts](../src/agent/project-runtime.ts#L91)→project-entry/project-session，仍装配旧专业工具。 | B/M抽统一生命周期/owner/取消/native治理并裁工具，注册新管理辅助profile；不能两文件直接搬，也不建第二Runtime。 | agent-sessions/execution/boundary；SDK1.4.0及内部例外逐版核。 |

知识/来源/语义模块沿已固化RU20及Semantica补评，不在此重复。真实任务市场代码/部署/协议仍须定位，旧Skill/plugin目录、GitHub连接或旧Feedback链都不作为已经接通的市场证据。

## 4. 工程底座矩阵（EN01–EN10）

| 编号/范围 | 可借代码/规则与改造 | 分档/量级及限制 |
| --- | --- | --- |
| EN01 前端构建 | [frontend.mjs](../scripts/frontend.mjs#L1)实际是esbuild、自有dev代理/资源哈希，绑定main/index/dist/static-ui。 | B/M：改入口/路径/API与新产物核对；不是现成Vite项目。 |
| EN02 构建身份 | [stamp-build.mjs](../scripts/stamp-build.mjs)的Git/bytes/SHA清单与静态产物身份。 | B/S–M：新仓/产物范围重绑，重新验证，不继承旧build。 |
| EN03 CI | [check.yml](../.github/workflows/check.yml)固定Action SHA、准确checkout、只读权限、npm ci/check/audit及限定文档路径。 | B/S–M：按新repo/路径调整；当前没有Python/Semantica验证，不称全平台CI。 |
| EN04 SDK/边界规则 | [check-agent-session-boundary.mjs](../scripts/check-agent-session-boundary.mjs)、[check-pi-sdk.mjs](../scripts/check-pi-sdk.mjs)及工程规范。 | B/M：迁有效约束/负例，缩旧白名单/例外，重绑owner；静态检查不是完整隔离证明。 |
| EN05 合成Provider | [synthetic-provider.ts](../tests/fixtures/synthetic-provider.ts)、[tool-provider.ts](../tests/fixtures/tool-provider.ts)的成功/失败/慢流等。 | B/S–M：去固定旧业务回复，保协议故障场景；不当真实模型结果。 |
| EN06 Host/会话测试根 | [host-process.ts](../tests/fixtures/host-process.ts)、[session-events.ts](../tests/fixtures/session-events.ts)与runtime-cases绑定旧启动参数/routes。 | B/M：改新Host与独立根Task，不整套继承旧case/task接口断言。 |
| EN07 UI/存储验证 | [register-ui.ts](../tests/fixtures/register-ui.ts)提供JSX hook但跳CSS；session-compatibility旧SQLite快照/停机比较。 | B/M：复用机制和反例，库名/schema/旧迁移断言重写；JSX测试不证明v13视觉。 |
| EN08 共享DTO | case-client手工import后端类型，project-types引config-store/project-store/诊断；未见通用Schema/codegen流水线。 | C/L：定义新领域与传输合同，类型共享不等于运行时验证。 |
| EN09 桌面启动/更新 | [trial-launcher.mjs](../scripts/trial-launcher.mjs)的身份/锁/端口；[trial-update.mjs](../scripts/trial-update.mjs)和trial-command绑定旧origin、repo、workflow、Mac路径，更新会安装/构建/启动。 | B/M–L：发布/data/health身份重绑，在新repo核验前不原样执行。 |
| EN10 依赖与原型 | [package.json](../package.json)Node≥25、Pi1.4.0；Semantica锁Python3.12.14/macOS arm64/0.7.0，另有分析Python/DuckDB锁；[v13 README](prototypes/management-hub-v13/README.md)。 | 依赖按用途裁剪，不复制venv或自动升级/混锁；v13作冻结验收输入，mock不迁生产。当前Node24及上轮41旧测试仅局部观察。 |

## 5. 面向新版模块的施工结论

| 新版范围 | 现有可借 | 仍须建设 |
| --- | --- | --- |
| W/H全局、工作台 | 弹窗/响应式、draft guard、有限旧首页展示与观察机制。 | 新导航、跨对象搜索、同源待办/计数与当前空间读投影。 |
| C/P/T/B/E | Case事务/事件/来源、草稿及可靠文件、旧预览/unknown反例。 | 独立根模型、Brief准确版、manual/市场交接、交付验收与新页面接线；不迁旧project/model前置。 |
| A/O | 配置/凭据隔离、统一Pi owner/native/事件、会话阅读和桌面运行身份。 | 新管理辅助工具集、权限command、新设置/可靠操作与真实备份覆盖；无第二Runtime。 |
| S/G | 版本、来源、采用/观察及CAS/no-op经验。 | 已确认战略/目标的轻量领域/页面，专业研究/测算/生成外部完成。 |
| K/云知识 | RU20底层原语、Semantica图/结构检查/受控worker及准确读取。 | KC48机器合同/接收、正式SQLite、独立云发布授权/撤回/索引与只读MCP，真实使用验收。 |

保留已确认新仓五步：有效文档与规则→新骨架→精选复用→真实manual任务闭环→Pi/云知识/真实市场。先迁低耦合组件与反例，再接新领域和新权威；复用数量、行数或旧PASS不作为开发完成比例。

## 6. 验证范围与交付状态

本轮4分域只读评估覆盖系统/前端/后端/工程，具体锚点与imports为实际分析范围；广一些的指纹集合仅固定定位依据，不表示完整逐行/安全审计。所有测试列均为既有线索，**本轮未运行前端/后端/Python/浏览器测试**；上一轮41旧测试不覆盖本稿新模块。没有升级、启动服务、改源码或搬库。

以后迁入每一组需核必要依赖闭包、当前官方版本、来源许可、适用正常/反例及真实新接口；UI实现按冻结v13做实际DOM/CSS/截图与行为对照。静态复用评估不替代这些验证。[本轮记录](../openspec/changes/management-hub-platform-reuse-assessment/result.md)。
