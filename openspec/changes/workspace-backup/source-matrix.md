# BACKUP 逐项映射

S 对应 backup-snapshot、backup-archive、backup-http、workspace-generation 和 Local Host。F 对应 tests/server/workspace-backup.test.ts 的替换、修复与失败，K 为同文件知识包用例，P 为同文件 Pi 和云历史，B 为设置及 tests/browser/local-settings.test.mjs 和实际产品，R 见 reuse.md。KC6 另验完整消费链。

| 原始条目 | 实现与检查 | 后续 |
|---|---|---|
| [CA17](../../../openspec/changes/case-gsa-alignment/spec.md#L35) | 准确快照、选材、原件摘要、关系、历史和主体校验 S K P | KC6 |
| [O06-1](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L82) | SQLite 与受管文件由 Host 处理，下载走本机 S B | 本包及既有责任 |
| [O06-2](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L83) | 实际生成和浏览器落盘分开，失败保留和重试 B F | 本包及既有责任 |
| [O06-4](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L85) | 原件逐份读回、会话索引与未落盘数，个人状态独立 S K P B | 本包及既有责任 |
| [O06-5](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L86) | 校验、替换预览、确认、并发重核、原子切换 F B | 本包及既有责任 |
| [O06-6](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L87) | 原回执只作历史，未知操作、外部记录和凭据边界 P S | 本包及既有责任 |
| [O06-7](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L88) | 正式设置无清空或重置 B | 本包及既有责任 |
| [O06-8](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L89) | 演示不改，恢复不动外观、环境与未提交输入 B | 本包及既有责任 |
| [O06-9](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L90) | 原操作、关闭弹窗、保留输入、重开 F P B | 本包及既有责任 |
| [SB18](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L58) | 单空间同版本、暂存、持久切换、实际文件和会话 S P F | 本包及既有责任 |
| [KC46](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L98) | 知识包 ZIP 与正文、来源、原映射和回执重开 K | KC6 |
| [TA09](../../../reference/optracall/docs/OptraCall_原产品删减与后端架构_讨论稿_v0.1.md#L76) | 拒绝旧格式、错误空间与覆盖待核操作 F P | 本包及既有责任 |
| [BE12](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L52) | 旧结构与本仓迁移原语逐项取舍 R S | 本包及既有责任 |
