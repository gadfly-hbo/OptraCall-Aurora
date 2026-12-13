# CLOUD0 逐项归属 · #90

只核本包。沿用 04 与 Case/GSA 增量。T 为 tests/server/cloud-identity.test.ts，B 为 tests/browser/cloud-identity.test.mjs，L 为实际 HTTPS 合成联调及本机原图，见 [结果与限制](result.md)。

| 条目 | 实施与验证 | 剩余 |
|---|---|---|
| [W02-1](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L18) | 本机单空间与云绑定分开，Host 不改本地名称。T B | 沿 WH，不增多空间管理 |
| [W02-2](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L19) | 本地操作者与授权账号分离，匿名拒绝，失联后本地管理。T L | 独立于负责人及执行者 |
| [W02-3](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L20) | 认证不授予其他本地协作者写入权。T | 沿 WH，不增团队管理 |
| [O04-1](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L56) | 原设置栏目，名称、目标、服务地址、身份与保存。B L | 外部读取地址归 CLOUDMCP |
| [O04-2](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L57) | 显式授权绑定账号、空间和目标，错误归属拒绝。T L | 不从同名推断 |
| [O04-3](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L58) | 服务分态、实际校验时间、重启待核。B L | 正文激活与索引归 CLOUDK，工具归 CLOUDMCP |
| [O04-4](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L59) | 只按实际校验、失败和重连。T B L | 无模拟开关 |
| [O04-5](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L60) | 独立进程不依赖本地在线，本机离线不撤权。T L | 云正文连续供给归 CLOUDK |
| [O04-6](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L61) | 设置有外部读取与撤回指引。B L | 可核地址和调用身份归 CLOUDMCP |
| [O04-7](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L62) | 按地址和身份确认切换，原操作固定，迟到回执不能切回。T B L | 发布待核和重放归 CLOUDK |
| [O04-8](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L63) | 确认后解除本地关联，旧目标不可继续校验，未撤销远端授权。T B L | 具体撤回入口及回执归 CLOUDK |
| [SB01](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L41) | 单进程本地 Host 及独立部署的 Node 云身份服务。T L | 沿既有本地分层 |
| [TA05](../../../reference/optracall/docs/OptraCall_原产品删减与后端架构_讨论稿_v0.1.md#L72) | 已批准拓扑、私有存储、真实空间和认证。L | 授权发布、索引与 MCP 后续另验 |
| [BE13](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L53) | 复用 Host 凭据检查、SQLite 修订与原请求回执。T B | 沿 PI0 原边界 |
