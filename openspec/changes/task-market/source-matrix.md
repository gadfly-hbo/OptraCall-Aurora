# MARKET 逐项映射

S 对应 server/market-*、collaboration-commands 和 tests/server/task-market.test.ts。T 对应既有任务、信箱、协作、交付、验收及资格测试。B 对应真实浏览器及 tests/browser/case-project.test.mjs 等协作路径。L 是隔离产品与私有 GitHub 合成记录。R 见 reuse.md。每行列实现或检查入口，实际覆盖度和差异以结果和非作者矩阵为准。

| 原始条目 | 实现与检查 | 后续 |
|---|---|---|
| [CA09](../../../openspec/changes/case-gsa-alignment/spec.md#L27) | 待发送、未明和已确认均参与外部资格重核，缺表不放行 T S | 本包及既有责任 |
| [CA16](../../../openspec/changes/case-gsa-alignment/spec.md#L34) | 无 Case 实测，统一沿用交接版本、采用事实和时间 S L | 本包及既有责任 |
| [T02-2](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L24) | 任务中心沿既有状态和准确痕迹列出 T | 本包及既有责任 |
| [T02-3](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L25) | 市场视图不产生操作，单独发送 B | 本包及既有责任 |
| [T02-4](../../../reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md#L26) | 沿原范围、筛选及排列，信箱增加有交付 T | 本包及既有责任 |
| [E02-1](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L33) | 保留手工、复制导出和市场 B | 本包及既有责任 |
| [E02-2](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L34) | 定向查账号，开放取领取主体 S L | 本包及既有责任 |
| [E02-3](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L35) | 单执行者与定向限制 S L | 本包及既有责任 |
| [E02-4](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L36) | 只发选材，私有仓范围明示 B L | 本包及既有责任 |
| [E02-5](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L37) | 复用一张卡及语义风险提示 B L | 本包及既有责任 |
| [E02-6](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L38) | 本地发起人、GitHub 发布身份与领取者分列 S L | 本包及既有责任 |
| [E03-1](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L44) | 冻结交接与摘要，接收者按承接记录 S | 本包及既有责任 |
| [E03-2](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L45) | 沿用保存版选择与草稿冲突 B | 本包及既有责任 |
| [E03-3](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L46) | 准备、发布与承接事实分开 S L | 本包及既有责任 |
| [E03-5](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L48) | 表单与已授权原请求分开 B S | 本包及既有责任 |
| [E04-1](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L54) | 版本列及准确阅读 B S | 本包及既有责任 |
| [E04-2](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L55) | 未领替换，竞争与旧父版本拒绝 S L | 本包及既有责任 |
| [E04-3](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L56) | 进行中展示原文和新文，采用回执才变更 S | 本包及既有责任 |
| [E04-4](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L57) | 补发原交接，重派沿原 Task S | 本包及既有责任 |
| [E05-1](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L63) | 签名、单领取与版本冲突 S L | 本包及既有责任 |
| [E05-2](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L64) | 承接不代表开始 S L | 本包及既有责任 |
| [E05-3](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L65) | 未领可撤回，已领取租约到期保留原方 S | 本包及既有责任 |
| [E07-1](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L82) | 当前、本地及上次成功核对分列 L | 本包及既有责任 |
| [E07-2](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L83) | 撤回、请求停止与确认独立 S L | 本包及既有责任 |
| [E07-3](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L84) | 阻塞和暂停反馈保留，无主动控制 S | 本包及既有责任 |
| [E07-4](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L85) | 旧方停止才释放本轮执行权，仓库可见性保留 S L | 本包及既有责任 |
| [E07-5](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L86) | 逐项澄清和回复，按实际身份显示待办方 S | 本包及既有责任 |
| [E08-1](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L92) | 交付页一次接收，外发更新只读元数据 S L | 本包及既有责任 |
| [E08-2](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L93) | 下载逐份核验摘要，原件保全沿用内容库 S | 本包及既有责任 |
| [E08-3](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L94) | 部分失败保留可读正文和准确缺件 S | 本包及既有责任 |
| [E08-4](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L95) | 签名链、原采用事实、接收去重 S | 本包及既有责任 |
| [E08-5](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L96) | 主动更新保留上次快照，失读与无新内容分列 B L | 本包及既有责任 |
| [E09-1](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L102) | 离线可读本地交付和手工准备 B S | 本包及既有责任 |
| [E09-2](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L103) | 离线发送保留原操作，变更重核与撤销 S | 本包及既有责任 |
| [E09-3](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L104) | 先查原账号与父版本，明确重试 S | 本包及既有责任 |
| [E09-4](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L105) | 本机退出后机器人独立执行和提交 L | 本包及既有责任 |
| [E14-1](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L149) | 本地去重和远端父版本条件写 S L | 本包及既有责任 |
| [E14-2](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L150) | 未明不自动重发，先核对原操作 S | 本包及既有责任 |
| [E14-3](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L151) | 竞争失败留原快照，验收沿原修订 S T L | 本包及既有责任 |
| [E14-4](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L152) | 真实市场账号、签名与双时间，沿 Task 事件 S L | 本包及既有责任 |
| [O03-3](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L47) | Host 配置及无副作用的权限检查 B L | 本包及既有责任 |
| [O03-6](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L50) | 冻结账号与仓库，换配置阻断写入 S | 本包及既有责任 |
| [DM13](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L28) | 准确要求、范围和选材，原交接补发 S | 本包及既有责任 |
| [DM14](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L29) | 按承接、采用及明确替换投影 S | 本包及既有责任 |
| [SB05](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L45) | 先存原请求，网络在事务外，正文下载后校验 S | 本包及既有责任 |
| [SB08](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L48) | 同键异载荷拒绝，接收按签名提交分配本地身份 S | 本包及既有责任 |
| [SB14](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L54) | 远端签名链重放，本地与人工事实独立 S L | 本包及既有责任 |
| [SB15](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L55) | 市场与知识操作分表，不重复发知识 S | 本包及既有责任 |
| [TA07](../../../reference/optracall/docs/OptraCall_原产品删减与后端架构_讨论稿_v0.1.md#L74) | 承接、尝试与采用分列，无旧渠道迁移 S L | 本包及既有责任 |
| [BE04](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L44) | 只沿用冻结和未明先查思想，见复用说明 R | 本包及既有责任 |
