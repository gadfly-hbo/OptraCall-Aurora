# 新方案与现有工程衔接评估

2026-12-08（Asia/Shanghai）。范围：按用户要求核对已确认 UI／产品决定、当前正式合同和已有实现，提出后续切片。本次为只读评估；仅在仓库外生成报告，未修改正式 Spec、生产代码、数据库、GitHub 或设备。

## 结论

**已确认产品关系和候选04 UI 足以继续工程化，无需再做一轮产品方案或 Demo 确认。正式仓库入口、部分合同及任务账仍需集中同步；已有工程中涉及归属、Project 职责和页面的部分需要调整。**

现有 SQLite／Host、可靠操作、文件、Brief 版本和 manual 交接机制继续复用。变化已涉及领域关系：Task 可没有 Case、取消活跃 Project、引入 Case 内 S、准确主 G 和其他 Case 的只读 Task 引用。不能只改名称、隐藏 Project 导航后直接续写原 I04D。

推荐下一张正式切片为 **“新方案正式增量、覆盖台账与既有工程衔接”**，交付明确合同和下一条可运行链的验收；随后实施关系及既有消费者适配，与新版邮箱真实读写纵向接通。本文列出的顺序是恢复路线建议，本轮不执行生产改造或解除原 I04D 暂缓。

## 核验身份与现状

- 本地 `main`、HEAD 与实际远端 main 均为 `3c5fa0914a853d1fc698d1dbfb5150e127b9344c`；唯一 origin 为用户指定 Aurora 仓库。工作树仅原有 `?? attachments/`，保留不动。
- 项目隔离 Node 实测 `v26.14.0`；本轮统一检查日志显示 typecheck、边界检查、169 项测试、构建、隔离 smoke 均通过。[完整日志](baseline-check.log)。这些结果验证当前实现的合同，不证明新模型或新 UI 已实现；本轮未重跑浏览器套件或真实 CI。
- 最新具体 UI 为用户已确认的候选04：[确认回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/29#issuecomment-7518576544)。已重新核 HTML SHA256 `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`、候选 manifest SHA256 `8fb1eae1d06251e92db339ab88e430db87c77e20b6399601240343dbca4c4038`、ZIP SHA256 `f222360cf5de9a2d63051b5c38b431d4df5c5077124fb9cb0cd58b5104877610`，均匹配已确认对象。
- 输入链：邮箱冻结原件＋[AD01–08](../aurora-case-gsa-02/accepted-decision.md)／[CT01–24](../aurora-case-gsa-02/candidate-spec.md)＋[SG01–16](../aurora-decision-map-03/graph-spec.md)＋[LC01–07](../aurora-layout-controls-04/spec.md)，以及未被明确覆盖的原业务合同。冻结文件内确认前文字保留，由活动记录追加当前身份。
- I01、I02A/B/C、I03T/B、I06F、I04H 已按各自原范围交付。I04H 最新交付见 [Issue24 最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/24#issuecomment-7499523462)，不因索引旧 pending 再做一次。I04D 交付接收保全、I04A 验收仍未交付。

## 正式 Spec 需要对齐的内容

| 对齐项 | 必须写清的合同 | 依据及处理 |
| --- | --- | --- |
| 当前输入及优先关系 | 最新04确认、品牌主张、默认信箱、Case 总览由信箱到达、侧栏星图／目标管理／知识资产、侧栏收起与图全屏／Esc | 更新活动 `ui-baseline`、product、reference、工程入口及执行计划；新旧冻结原件和原 FAIL 保持原字节。 |
| 新根关系 | G 可独立；Case 可选一个准确主 G；S 为 Case 内可选条目；A=同一个 Task；Task 可无 Case／S；唯一可选主 Case、同 Case S、其他 Case 只读引用 | 增量覆盖旧 C/P/T/G/S、CPT 关系／owner／事件／父级资格；不得暗建“杂项 Case”或复制行动账本。旧 A43 指管理助手，与 GSA 的 A 分别命名，不退役管理辅助。 |
| 身份、版本、写权 | Case-S 稳定 ID、所属 Case、自身 revision／正文历史；G ID＋准确定义版；策略组织关系与准确材料引用分开；首次关联条件、并发重核、只读引用增撤／计数去重、closed 动作矩阵 | 这些是已决定产品的工程细化，可由工程形成可测试合同；不把修改策略或 Goal 新版自动写进旧 Brief／交接。空父、缺父、无权与暂败分别处理。 |
| Project 职责承接 | 节点、共同约定、成果汇总在 Case／Task 的位置与命令；活跃 Project 入口／创建／写入退役；旧准确读取保留 | P40 逐条标承接、结构退役、治理继承或资料保全。旧 Project 的范围／负责人／关闭事实不能改写为 Case 事实；节点同名不按名称合并，多个约定不拼接覆盖。 |
| 既有 Brief／外发接缝 | 无 Case Task 可用同一 Brief／文件／manual 服务；新增 Case 约定准确 ref，旧 Project 约定精确 reader、key、snapshot、原操作回执保留 | 不改历史准确引用，不切 latest，不因关联 Case／S 加材料或扩大提供范围。I04H 保原轮次、人工来源、采用区别、停止和 UNKNOWN。 |
| 自办完成 | 专用完成／纠错命令、八状态衔接、可核完整外部痕迹资格、操作者／时间／事实、失败／幂等／UNKNOWN、closed 原工作收尾边界 | CT14 UI 已确认，仍需补正式状态合同；不给通用 status 写权。自办完成不生成外部交付、验收、外部停止或 Goal 达成事实；资格未知不按“无记录”放行。 |
| 读投影、原范围与台账 | 信箱／Case／G／星图同源；星图仅展示明示可读关系；H 的指标／推荐／待办／动态保留位置；覆盖和依赖重编 | 星图不等于 Semantica 知识图。全局刷新仅更新提醒元数据，正式正文接收沿原权限；默认中文，英文覆盖不据 Demo 扩张。修正 I04H 活动状态、退役旧 S 前置、解除邮箱壳对完整 I04A 的错误等待。 |

采用一份 Aurora 正式增量覆盖受影响条款，保留原12组 Spec、原112／542、CPT38／KC48 的批准身份。以 `docs/v0.1.0-coverage.json` 更新逐项关系，再生成 task-index；不能只手改索引，也不能计算 `542−P40−S37` 作为新范围。已交付记录继续有效，同时单列“新方案适配待交付”的责任，不把历史全部重置或算作新版全部完成。

## 已开发内容如何接续

| 现有能力 | 处理 | 主要实际依据 |
| --- | --- | --- |
| Host、稳定 workspace、单 SQLite、ID／编号、CAS／短事务、原操作及 UNKNOWN | 保留机制，调整新实体／关系约束和迁移 | [root-contracts.ts](/workspace/OptraCall-Aurora/src/shared/root-contracts.ts:23)、[root-schema.ts](/workspace/OptraCall-Aurora/src/server/root-schema.ts:45)。当前 Task Case 仍非空，触发器禁止更新；新独立 Task 尚未实现。 |
| I02B Case 决定／反馈／摘要、结束／恢复与历史 | 继续使用；去 Project 聚合／入口并补新关系资格 | 原 Case 根和记录机制继续有效；新 G／S 不代替既有决定与反馈。 |
| I02C Project 节点／约定 | 复用机制，新增 Case owner／命令／reader，保原 Project 历史准确定位 | [project-records.ts](/workspace/OptraCall-Aurora/src/server/project-records.ts:8)。不能将旧表简单改名或静默覆盖 Case 内容。成果汇总完整消费者仍待交付。 |
| I03T Task | 适配可空 Case、首次关联、同 Case S、只读引用及父级资格；另补自办完成 | [task-management.ts](/workspace/OptraCall-Aurora/src/server/task-management.ts)、[task-contracts.ts](/workspace/OptraCall-Aurora/src/shared/task-contracts.ts)。责任、状态、历史仍一份权威。 |
| I03B Brief／草稿／Markdown／准确版本，I04H manual | 保留业务机制；一起适配可空父、Case 约定和历史双读 | [brief-schema.ts](/workspace/OptraCall-Aurora/src/server/brief-schema.ts)、[collaboration-schema.ts](/workspace/OptraCall-Aurora/src/server/collaboration-schema.ts:11)。复合 FK、事件及 handoff 也绑定非空 Case，不能仅放宽 tasks 一列。 |
| I06F 不可变内容／真实文件 bytes／hash／intent／resume | 直接复用；新页面重组入口 | [content-schema.ts](/workspace/OptraCall-Aurora/src/server/content-schema.ts:2)按 workspace 绑定，不依赖 Case／Project；不搬 payload、换 hash 或清理未知 intent。完整一致备份恢复尚不能据此宣布已实现。 |
| 现有 React API、准确 reader、保稿／冲突／恢复控件 | 保留可用逻辑，按04重组路由、导航、布局与交互 | [ui-assets.ts](/workspace/OptraCall-Aurora/src/server/ui-assets.ts:8)当前仅 C/P/T 产品路径；新版信箱、G／Case-S、星图、折叠及图全屏均尚非生产能力。不能整搬 Demo Store 或 HTML 作为生产实现。 |

旧 OptraCall 的精选复用继续按[既定复用基线](/workspace/OptraCall-Aurora/docs/reuse-baseline.md)执行：可用旧 CAS、准确读取、Markdown、草稿、文件等小原语先核固定来源／hash、可达性与实际依赖，再迁入并验新接缝。旧源码并非全部随 reference 携带；不可达就记录缺口，不向 Mac 取源、不整搬 App／业务 Store／JSON／专业执行链，也不重建已经可用的机制。

## 推荐的恢复顺序与出口

每个实际业务包均按前后端纵向切片交付，含真实保存、重开、失败／并发／UNKNOWN、非作者复核和适用产品截图门禁。以下编号是建议次序，尚未冒充已建立或已完成的新工单。

| 顺序 | 切片 | 可验收出口 |
| --- | --- | --- |
| 0 · 下一张 | 新方案正式增量与衔接台账 | 将已确认04 HTML、必要源码、规格／决定、manifest及确认回执索引，以原字节纳入仓内新冻结目录，更新活动指针；旧基准／原FAIL保留。写上述合同、P／S逐项去向、准确历史／存量映射方案；同步覆盖源、生成索引、依赖及 I04H 交付；明确下一包允许路径和验收。不再重做 Demo。 |
| 1 | 关系模型、数据转换与既有链适配 | 在合成／获准 Aurora 副本验证迁移；独立 Task→Brief→文件→manual handoff 作为同一集成链验收；可核首次主 Case 关联、Case 承接节点／约定、历史 Project 只读和精确 reader 可用。配最小真实界面，保 ID／责任／准确 refs／事件／回执。可拆实现子任务，不能交付“建 Task 成功、保存 Brief 或外发失败”的半通链。 |
| 2 | 邮箱外壳与核心真实任务读写 | 新版信箱默认入口、同源分类／筛选／阅读、Case 总览、真实新建／编辑、Brief 和准确往来／恢复；主题、侧栏收起、窄屏与内部滚动。同步仓库启动器打开的固定产品 URL 与构建 smoke，保原深链及启动安全守门；不在设备执行。组件准备可与1并行，交付必须接真实服务。 |
| 3a | 目标／Case-S／只读 Task 引用 | 独立 G 与准确定义版、Case 主 G、Case 内 S、同 Case Task-S、其他 Case 引用和去重汇总真实持久化；补自办完成及纠错。Task 完成、交付／验收、Case 结果和 Goal 实绩／达成分别保留。模型接缝在1预留，不等独立战略或完整知识模块。 |
| 3b | 决策星图 | 从3a同源业务对象读显式关系；独立／孤立对象、准确旧版／失读、全局／邻域、筛选及等价列表；全屏／Esc和迟到申请清理。无需 Pi 或 Semantica。 |
| 4 | I04D 交付保全 → I04A 验收／补充／纠错 | 在新 Task／Case 合同上接真实交付与验收，信箱／Case 成果读取同一准确记录。1／2及 manual 新链稳定后即可安排，可与3并行，不让整张星图或完整 G48 成为新业务前置。 |
| 持续／后续 | 知识本地核心、KC、设置与搜索提醒；Pi／Semantica、真实云知识和市场；备份恢复与0.1.0收口 | 按真实依赖拆包，知识／权限／准确引用早期持续设计和实现。保留原未覆盖范围，不将所有知识核心拖到最后。正式 SDK 仍为 Pi1.4.0／Semantica0.7.0，按对应阶段核接；真实服务／费用等只有实际新选择时聚焦处理。 |

第一条实现链最低回归：空空间仅名称创建正式独立 Task；保存 Brief／文件／manual 后重启可准确读回；另用可核无外部痕迹的独立 Task 验证首次关联主 Case、S 为 null 的成功例，保 ID／owner／正文／历史并重核双 revision；已有外部痕迹／资格未知拒绝首次关联，已有主 Case 的跨 Case 改挂拒绝且无部分写；旧 C/P/T／准确 Brief／交接／原回执仍可定位；失败保稿，UNKNOWN 先查原操作；新 Case 节点／约定可保存重开且旧版不漂移。3a 再验真实同 Case S 的可选关联、跨 Case／失配 S 拒绝和只读引用；不为首包要求提前完成整个 Case-S 模块。

## 数据与交付边界

本次没有打开业务库，真实 Aurora 业务存量和多 Project 冲突数量均未知。后续转换只处理已有 Aurora 数据，不恢复旧 OptraCall JSON／Task／业务会话迁移；不访问两台 Mac 来做清点。先形成映射，在合成或明确获准的副本核验证据，再安排设备采用。

多个 Project 的约定、范围、责任、日期和关闭事实不能盲目合并；已知可无损处理的由工程完成，确有业务取舍时才拿具体记录与候选问用户。历史 snapshot、event、fact、request、receipt 和准确引用保原身份／语境；通过新增映射和兼容 reader承接。新的 Case 关系不能重写发生时事实，额外引用不扩大写权或外发范围。

转换前核可恢复副本和原件清单，注入失败、中断、未明提交和并发；关键保全未通过不切正式写入。切换后有新数据时保所有新增内容和回执，在兼容副本验证恢复或前向修正；旧 Host 可能拒绝新 schema，源码回退不等于数据回退，不能拿旧快照覆盖新工作。

UI 实施者编码前亲自用真实浏览器操作确认基准、记录生产映射。新产品候选独立复核、展示适用真实产品截图并获得对明确候选的确认后，才走 PR、实际 head CI 和 main push CI。Demo 已确认无需重复，但它不替代产品截图。整个过程不自动更新／重启两台 Mac。

启动入口另核：[open-product.mjs](/workspace/OptraCall-Aurora/scripts/macos/open-product.mjs:7)当前固定打开 `/cases`，[smoke.mjs](/workspace/OptraCall-Aurora/scripts/smoke.mjs:66)也验证该入口；切换默认信箱时须同步这一仓库内接缝，避免用户采用新 main 后仍被启动器带到旧默认页。该适配不需要访问两台 Mac，实际设备采用仍由用户另行安排。

## 分项审计

- [正式合同差异与逐条证据](contract-audit.md)
- [后端／数据／准确引用衔接](backend-audit.md)
- [前端／执行计划／依赖衔接](frontend-plan-audit.md)

以上审计与本文共同说明建议范围，不声明生产迁移、新版 UI、I04D／A、完整0.1.0或设备验收完成。
