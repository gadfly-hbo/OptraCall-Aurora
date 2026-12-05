# 来源、完整性与历史限制

资料包版本 v0.1 · 2026-12-05。包内旧资料是从本任务旧工作区的实际有效字节复制，不把未跟踪资料伪称为已存在于旧 GitHub 提交。

| 文件 | 用途 |
| --- | --- |
| [source-manifest.json](source-manifest.json) | 每份原件的源路径、包路径、角色、bytes／SHA-256、tracked、HEAD字节是否相符；映射前缀为 `reference/optracall/` |
| [excluded-historical-files.json](excluded-historical-files.json) | 24个management-hub变更目录未纳入的历史重复快照／截图／原始验证文件，逐件登记bytes／hash／恢复状态及影响 |
| [historical-reference-gaps.json](historical-reference-gaps.json) | 原文里未随包本地解析的历史链接；说明来源、恢复性或可访问性未证明，不追改原稿 |
| [package-manifest.json](package-manifest.json) | 当前包中全部有效载荷的SHA／bytes；明确排除自身及最终核验／评审回执，避免自引用摘要 |
| [verification.json](verification.json) | 本次有限文档核验：复制身份、原冻结manifest、计数、活动链接、保护文件及包边界 |
| [review.md](review.md) | 完整固定候选的非作者独立复核；不代替生产产品验收 |

`sourceCommit` 仅在当前源文件字节与该旧提交完全匹配时填写；仅tracked但有WIP也不宣称提交可恢复。`NOT_INCLUDED_LOCAL_ONLY`表示未复制且不能证明从旧HEAD取得，恢复位置仍是旧工作区，由用户保留；本包不假称已完成这些证据的独立持久移交。`NOT_INCLUDED_COMMIT_RECOVERABLE`仅表示字节可在记录的旧提交定位，不表示接收者已验证远端可访问。私密／外部路径不复制、不读取其凭据或会话；缺失和目录引用明确登记。

省略登记只覆盖本次选择的旧变更目录及原文历史链接，不是旧仓所有数据清单。未纳入文件未被删除；不为缩包清理旧仓。包带上原型及原批准快照、正式Spec、当前方案、批准原文和相关有限复核，不带旧生产 `src`、根依赖清单、`.git`、`node_modules`、`.local`、真实会话、凭据或旧可执行启动命令。原型中的JS／CSS是设计参考，不是迁入的新产品运行时。

复制完整性、历史原型通过、旧测试结果和本次独立文档复核各有范围。当前Node24观察不能证明目标Node≥25，新Schema／数据库／云／市场／Mac命令未实施。原始FAIL／UNKNOWN／NOT_RUN及旧更正保留，不能从源manifest hash推导业务正确或设备已采用。

用户确认后才可推送；本包当前不含Git提交或远端写入。之后实际推送还须核最终公开清单和remote／提交，不能把本地目录存在当成远端已接收。
