# 独立后端／存储复核：FAIL，待修复

候选：`cc1fd8587758ec048b198973bce009a64b58a2a5`，tree `772cb014a6cd38fbc5d59989165cb4878ec66ad3`。复核者独立于全部作者；只读主仓源码/Git，所有探针、合成数据、报告位于独立review-work/review目录。后续Node26实跑全部从原字节archive副本导入，未修改该副本源码。预期从根AGENTS、工程规范及SK02/03导出；作者PASS没有被当成结论。

## 阻塞发现

### F-S01：验证前可写打开会恢复并改变本应拒绝保全的外来数据库（P1，SK02）

静态位置：`src/server/storage.ts:77` 使用默认可写`new DatabaseSync(databasePath)`，在78–85行才核schema版本/application标识。SQLite读取PRAGMA时会自动恢复hot rollback journal。

独立复现：用Python标准sqlite3创建外来`private_records`表及2000行大文本，提交后设置cache_size=10，开启事务更新并`os._exit(0)`模拟进程中断，留下hot journal；调用候选`openWorkspaceStore`。它报`Unsupported Aurora schema version.`，但已经修改DB并删除journal。Node25.9和Node26.14从新现场均复现：DB SHA256由`63455479caf128b60b5de594202f9f7c93d6f4a264d46a33e55432de251fd4bb`变成`0f705e73e749316e83863272521e0439fd59fdf1564c9a66d0df68f6b9350e15`，journal由存在变成不存在。

最终可保全复现保留了未被打开的完整原始DB+journal：`review-work/security/hot-fixture-original/`。复核实际打开其复制件`hot-fixture-reviewed-copy/`；原始件hash另核不变。脚本`hot-journal-preserved-probe.mjs`、原始输出`hot-journal-preserved-probe.txt`、结构结果`hot-journal-preserved-results.json`。

影响：本应拒绝的外来/不兼容库仍发生SQLite自动写入及现场删除，违背SK02“不覆盖/保全拒绝”；现有普通外来库hash测试没有覆盖恢复路径。应在任何可能恢复写入前完成无副作用识别/验证；本切片既有库可采用只读安全策略，遇需恢复状态明确失败保全，不能通过恢复外来库后再报错。修复需保留hot journal反例并验证原始DB及全部sidecar字节。

### F-S02：末级目录检查漏掉祖先符号链接，可把新数据写入链接目标（P2，SK02）

静态位置：`storage.ts:33–38`仅lstat完整末级路径；`storage.ts:65–66`随后递归mkdir。`config.ts`的resolve仅做词法规范化，无法检查祖先链接。

独立复现：先创建`review-work/security/node26/ancestor-target/`，把`ancestor-link`符号链接到它，再传`ancestor-link/aurora`。候选接受，并在`ancestor-target/aurora/`创建`aurora.sqlite`和contents/derived/native/staging四目录。Node25与Node26均复现，记录在`probes.mjs` / `probes-node26.mjs`、`probe-results.json` / `node26/probe-results.json`及`probes-node26.txt`。

影响：实际可写位置能经祖先链接跳转，现有测试只检查dataDir本身/保留子目录/DB本身为symlink的情况；与本候选result和foundation所述符号链接保全拒绝不符。修复须在创建前核现有路径组件及安全目标，兼顾macOS真实路径语义，并覆盖祖先链接反例；本次未测试并发文件系统攻击，不把静态检查当沙箱证明。

## 通过范围

- 从代码及真实原测试核：仅一张workspaces表、新库只插入一个稳定UUID/name/createdAt，schema/application标识明确；无Case/Task/Demo业务seed、旧数据读取、模型或设备调用。
- 原后端17项测试在Node25.9独立执行，exit0，17/17通过，日志`review-work/security/server-node25.txt`；涵盖保存重开、普通损坏/高版/外来库保全、元数据无效、叶级symlink/目录错误、默认平台路径、错误脱敏、真实HTTP、取消连接/关闭、端口失败与CLI信号退出。
- Node26额外原始HTTP报文探针：重复Host403、重复Origin403、absolute request target404、HEAD405、缺Host由Node解析器400；均无workspace ID泄漏。脚本`http-probes-node26.mjs`、输出`http-probes-node26.txt`和`http-probe-results.json`，exit0。
- 服务仅127.0.0.1；Host/Origin匹配实际端口；无任意CORS、文件路径API或写HTTP方法；GET仅返回启动前已初始化metadata；所有公开错误为固定脱敏文字。
- close共享幂等Promise，正常响应先排空，再在1秒强制回收残留连接并关闭store；启动监听失败关闭store。静态调用链无业务操作重放。
- Pi/Semantica仅目标标记且not_connected，云/外部执行not_configured，没有另建Runtime或专业执行流程。

## 观察、限制与失败保留

额外schema view可被接受：`readWorkspace`只核表与列，额外view没有被判不兼容。这一观察没有证明本切片产生额外写入/真实破坏，因此不升级为独立阻塞；未来写能力须重新核schema及触发器边界。

初次HTTP探针把HTTP/1.1缺Host的预期写成403，Node解析器实际400导致探针exit1；这是复核探针预期错误，不是产品失败。后续脚本明确允许并验证安全400，原初脚本保留未覆写。Node25后端原测试与初次探针曾直接只读导入主repo TS；临时数据从未进入主repo；全部关键阻塞随后用精确archive副本Node26从新现场重跑确认。

未做macOS现场、真实浏览器/产品UI、Pi/Semantica集成、真实模型/云/设备验证；均非本后端切片已实现范围。该子报告不替代完整候选/UI适用性/CI及最终Git交付复核。
