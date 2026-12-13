# KC6 逐项映射

P 为 tests/server/knowledge-delivery* 和 knowledge-package*。R 为 knowledge-reception* 和共享 Host。B 为 workspace-backup.test.ts。D 为 knowledge-declarations、semantic-index、KC5 准确消费者以及云与 Pi 的独立权限测试。U 为 tests/browser/knowledge-reception.test.mjs 与实际产品。原结果、试点与证据边界见 result.md。

| 原始条目 | 实现与检查 | 后续 |
|---|---|---|
| [CA17](../../../openspec/changes/case-gsa-alignment/spec.md#L35) | 准确版本、来源、材料、CAS 与选用范围 R D B | 本包及既有责任 |
| [KC41](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L93) | 保存、接收、启用三层；未选项不计失败 R U | 本包及既有责任 |
| [KC42](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L94) | 完整时间、责任主体、三层准确引用和字节摘要技术折叠 U B | 本包及既有责任 |
| [KC43](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L95) | 本机 Host 核对主体与空间，包声明、云读取和助手不额外授予确认权 R B | 本包及既有责任 |
| [KC44](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L96) | 校验、来源与许可、质量、企业效力、语义和云提供分开 U D | 本包及既有责任 |
| [KC45](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L97) | 预检取消、原选择续办、已提交子项只读核对 R B U | 本包及既有责任 |
| [KC46](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L98) | 完整与中断接收均真实备份、替换、重开、核对原操作 B | 本包及既有责任 |
| [KC47](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L99) | 三类正常及反例 P R，公开脱敏画像有限试点见 result.md | 本包及既有责任 |
| [KC48](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L100) | 规范包和轻接收分别入库；无订阅或自动执行和发布 P R U | 本包及既有责任 |
| [KCT-V01](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L189) | ZIP、目录、准确交付文件，越界、重复、大小、UTF-8 P | 本包及既有责任 |
| [KCT-V02](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L190) | 同版复用、不同内容冲突、节选链接权利 P R | 本包及既有责任 |
| [KCT-V03](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L191) | 未知核心、语义与扩展、摘要复算 P | 本包及既有责任 |
| [KCT-V04](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L192) | 三类依赖、准确版、声明与停用 D R | 本包及既有责任 |
| [KCT-V05](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L193) | 单项事务、独立成功、材料意图和知识意图区分 R U | 本包及既有责任 |
| [KCT-V06](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L194) | 并发、基准冲突、同 ID 异请求、断点与取消 B R U | 本包及既有责任 |
| [KCT-V07](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L195) | 本地主体、恢复未明身份及云历史不复权 B R | 本包及既有责任 |
| [KCT-V08](../../../reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md#L196) | 合成样例和试点分列，准确消费及专业收益限制 D U | 本包及既有责任 |
| [RU20](../../../reference/optracall/docs/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md#L55) | 四份历史测试按来源取舍，见 reuse.md | 本包及既有责任 |
