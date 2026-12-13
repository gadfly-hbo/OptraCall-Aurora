# 云知识只读逐项责任

T 为 tests/server/cloud-mcp.test.ts 和原 cloud-knowledge 授权检查，B 为 tests/browser 下 cloud-knowledge、cloud-identity 和 workspace-hub，M 为准确材料与原手工交接，L 为独立 HTTPS 外部客户端与真实页面，R 见 reuse.md。按交付责任映射，不能由此推定原条目全量验收。具体复核证据及限制见工单。

| 原始条目 | 实现与检查 | 后续 |
|---|---|---|
| [W04-1](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L25) | 原 WH 类型保留，云端只列知识 B | 本包及既有责任 |
| [W04-2](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L26) | 默认字段与正文历史显式切换 B T | 本包及既有责任 |
| [W04-3](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L27) | 本地优先，按 ID 合并，同版不同发布可分读，离线提示 B L | 本包及既有责任 |
| [W04-4](../../../reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md#L28) | 相关性、下一页和准确云端阅读 B L | 本包及既有责任 |
| [E01-4](../../../reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md#L26) | 材料核同指纹、发布、主体及准确交接，手工提供另核 M L | 本包及既有责任 |
| [K01-5](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L31) | 本地退出后独立只读取获准内容 L | 本包及既有责任 |
| [K03-2](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L50) | 基于已建边匹配概念、名称及条件 T L | 本包及既有责任 |
| [K03-3](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L51) | K/W 分开本地与云端快照 B L | 本包及既有责任 |
| [K03-4](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L52) | 姓名、版、命中、来源和条件，片段带范围 L | 本包及既有责任 |
| [K03-5](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L53) | 先核范围再计数和返回，重核变化 T | 本包及既有责任 |
| [K03-6](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L54) | 多来源并列保留，显式区分有效旧版 B | 本包及既有责任 |
| [K03-7](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L55) | 部分、未建、超时、分页和主动取消 T | 本包及既有责任 |
| [K08-1](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L109) | 沿原准确版选择，显式解析另行锁定 B L | 本包及既有责任 |
| [K08-2](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L110) | 只读实际节选或所选范围 T L | 本包及既有责任 |
| [K08-3](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L111) | 按接收主体过滤，专属另核任务和准确交接 T | 本包及既有责任 |
| [K08-4](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L112) | 四个只读工具和直接 API T L | 本包及既有责任 |
| [K08-5](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L113) | 管理凭据与读取资格分开，不开放模型或写入口 T | 本包及既有责任 |
| [K08-6](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L114) | 版本、实例和资格单列 T | 本包及既有责任 |
| [K08-8](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L116) | 成功读取和管理回执独立 L | 本包及既有责任 |
| [K08-9](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L117) | 供给不回写交接与验收 M | 本包及既有责任 |
| [K10-1](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L136) | 准确发布三元组，撤销不改指 T L | 本包及既有责任 |
| [K10-2](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L137) | 显式 resolve 取该主体当前授权内最高版及最近提供 T L | 本包及既有责任 |
| [K10-3](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L138) | 本机退出，独立应用凭据读取通用知识 L | 本包及既有责任 |
| [K10-4](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L139) | 概念、条件和出处，不作专业结论 L | 本包及既有责任 |
| [K10-5](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L140) | 发布和派生词项同范围同水位 T | 本包及既有责任 |
| [K10-6](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L141) | 截断、续读、取消及失败状态 T | 本包及既有责任 |
| [K10-7](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L142) | 正文不依赖索引就绪，过期边不参与 T | 本包及既有责任 |
| [K10-8](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L143) | 最小记录主体、时间、范围及服务结果，管理预览分列 T | 本包及既有责任 |
| [K11-1](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L149) | 按原发布及主体行即时核对 T | 本包及既有责任 |
| [K11-2](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L150) | 影响范围沿原 K 实例、准确材料 T M | 本包及既有责任 |
| [K11-3](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L151) | 云事实优先，离线不假撤回 L | 本包及既有责任 |
| [K11-4](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L152) | 在途准备后再核，旧已得副本不清除 T | 本包及既有责任 |
| [K11-5](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L153) | 任务专属授权含准确交接和期限，通用权限独立 T | 本包及既有责任 |
| [K11-6](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L154) | 新授权新实例，停用不自动恢复 T | 本包及既有责任 |
| [K11-7](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L155) | 沿原撤回屏障，读取不重放 T | 本包及既有责任 |
| [K11-8](../../../reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md#L156) | 本地归档不改独立授权 L | 本包及既有责任 |
| [O04-1](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L56) | 沿原云连接，显示实际只读路径 B | 本包及既有责任 |
| [O04-2](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L57) | 按本地工作空间、云账号、空间与身份核对 T | 本包及既有责任 |
| [O04-3](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L58) | 服务声明、管理身份、正文和索引分列 B L | 本包及既有责任 |
| [O04-4](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L59) | 保留真实校验和重读，无离线模拟 B | 本包及既有责任 |
| [O04-5](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L60) | 本机退出后外部独立调用 L | 本包及既有责任 |
| [O04-6](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L61) | 地址、身份和授权管理，凭据独立签发撤销 L | 本包及既有责任 |
| [O04-7](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L62) | 切换期间复核原路由与修订，原意图不动 B | 本包及既有责任 |
| [O04-8](../../../reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md#L63) | 断开本机不等于服务撤回 L | 本包及既有责任 |
| [DM02](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L17) | 按实际账号、空间、源工作空间绑定准确资格 T | 本包及既有责任 |
| [SB16](../../../reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md#L56) | 按主体过滤目录、总数、查询和正文 T | 本包及既有责任 |
| [TA05](../../../reference/optracall/docs/OptraCall_原产品删减与后端架构_讨论稿_v0.1.md#L72) | 独立 HTTPS、主体凭据和单跳投影 L | 本包及既有责任 |
| [RU09](../../../reference/optracall/docs/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md#L39) | 原读路径的预算、续页与范围机制 T R | 本包及既有责任 |
| [RU13](../../../reference/optracall/docs/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md#L48) | 限定发布到获准词项，续页绑定范围和查询 T R | 本包及既有责任 |
| [RU14](../../../reference/optracall/docs/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md#L49) | 交付前重核账号与有效发布、撤权拒绝 T R | 本包及既有责任 |
| [BE14](../../../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md#L54) | 复用协议边界，独立 SDK 读，工具清单无写入 L R | 本包及既有责任 |
