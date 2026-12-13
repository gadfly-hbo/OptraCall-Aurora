# #80 作者开工前实读

Mac mini，Chromium 143 Headless Shell，冻结 04 侧栏与星图全屏 HTML SHA-256 d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2。与 main 5d2d06c 同树产品、合成 v24 升级数据对照。原图及实操留 #80 作者 prep，含 impact、linked、read-product、handoff-read、usage-read2 日志及脚本。

| 操作与已查看原图 | 骨架与差异 | 生产映射 |
| --- | --- | --- |
| 知识资产 → a01 v3 更多管理 → 准确引用与影响，k-impact-390；再打开 a02 v2，linked-390 | 右抽屉内滚动，标题下分列当前工作与历史位置，未知非零。原引用位置可折叠，任务上下文、说明书保存记录、准备交接分列。同一 Task 多处只计一次 | KnowledgeKnownReferencesReader 接入 MaterialUsagePanel 与原知识来源分页，汇总与逐版记录范围分明。保留 MaterialReader 阅读原准确来源 |
| 查看引用知识、到原 Task 材料，linked-target；原产品 product-usage-390 | 04 的 .kk-relations 在 1440/1024 宽 597，.detail-body 649，内距 24×26。390 为 353/389、内距 18。生产 .material-usage 597/337，顶距 14。原入口并列，实测漏准备交接 | 沿 Dialog 和知识阅读器、正文列表、text-link 及现行主题色，窄屏单列换行。按 Host 实际位置显示，不生成模拟上下文或推荐。沿用原 Task 的 handoff 查询参数 |
| 手工交接、Esc 返回，产品 product-handoff-390 | 原链接受限内容 403 同时出现读取中与失败；准备与实际提供应分开 | HandoffReader 同一抽屉按原 ID 重试，失败与加载互斥，保留关闭和原业务动作，不增加授权 |

## 目标筛选补核

实操同一 04 的目标管理页，阅读 v3、相关 Case、关联已有 Case 对话框、Esc 返回后进入 Case，查看 goal04-1024/390。实际是 .gsa-layout 左列与右侧准确定义、事实、同源策略与行动，并非 HTML 内旧的 gg-relations 弹层（旧定位两次未命中保留）。1440 内容区 1128，卡头 856、flex 内距 22/22/18；390 展开侧栏遮挡部分页面，生产沿既有可收起导航。G07-1 保留的准确版/全版、状态选择实现于 goals.tsx。原目录仅按主目标过滤，现由 case-strategies.goal 在同一快照查 Case 当前补充资料，合并定位但不改变主关系、推断正文使用或把仅参考 Case 的 Task 算入主目标进度。保留底部各历史位置。原目标卡的未结束主目标数仍只数主关系。
