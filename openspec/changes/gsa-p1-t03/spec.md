# GSA P1-1 · T03 接通统一会话与授权检索

#340 · [共用规格与职责](../gsa-p1-t01/spec.md) · [冻结范围](../../../docs/gsa-phase1/README.md)

承接 #335、#337、PR #338 与 openspec/changes/gsa-p1-t01/spec.md，计划第 15 页，02/03/04/17。并行准备，提案落地依赖 T02。T03 独占统一助手 Topic 与工具接入。

- 先测规划工具白名单、排除、仅摘要、撤权、处理位置、模型切换、取消迟到。没有本人绑定拒绝接入。
- 沿用 Pi management 和 IN01–07，接通 Host 绑定、授权检索、草稿提案、用量与停止。覆盖历史回归、跨会话和失权上下文，零正式写入。
- 限助手相关 src/shared、src/server、必要消费者、tests、本单 OpenSpec。不得自建 Runtime，未齐前保留入口拒绝，回退仅停 gsa。无 T04，真模型有无历史分组与真实讨论页另验。

本次先实现隔离验证部分，不改界面、服务配置、业务事实、实际库或 SDK。Host 管本人身份、权限、版本及恢复。管理辅助由原 Pi 承担，Agent 自主判断，不新增运行时、编排或确认动作。按[验收索引](../gsa-p1-t01/tasks.md)分开举证。阶段内可撤本单新增实现与测试。

工程 IN01–07。pi/port.ts Interface v3，Pi 1.10.0，Host 的 management 域按空间、本人、目标和 conversation 绑定不透明 Ref。沿用订阅、取消和配置快照。不接受客户端自报授权。首步仅改 shared/assistant.ts、server/assistant-tools.ts、client/assistant-api.ts 的 workParts 既有映射与独立测试，不放宽 assistant-sources 的主题校验。

## #341 整合后生效

只接通工程接口。Host 的草稿创建回执对应唯一的本人 conversation。POST /api/assistant/create 使用原 actorId、workspaceId、conversation 和 Topic，不按目标模糊恢复。首页与案内分别限定 workspace v1 和 case 实际 revision。显式 POST /api/gsa/drafts 的 retarget 带 draftId、expectedRevision、operationId 和 target，生成同稿新修订和新会话，保留前序绑定。旧会话不再允许派发。变更历史按对应版本回读，不接受跨会话正文继承。变更前备份不得倒退当前绑定。保持 schema 37，旧程序不能解释新增前序元数据，回退停用主题并保留当前读写校验器。

- view 给出 draftRevision。send 另需 expectedDraftRevision 及本轮 maxTokens。沿用既有策略和模型位置校验，逐请求累加保守上界，独立于学习预算。保留请求、响应、可证明的分项用量，缺报保持未知。再次发送同号只核回执。
- 仅允许 aurora_search_sources 和 aurora_propose_gsa_patch。前者复用原目录与分页，@related 在已授权的知识目录调用已有本地语义投影，失败只用文字关系。材料需 scope.include 显式选择 business:<内容摘要>:<页码>，沿用当前已索引版本、来源、暂停和处理位置检查。个人日程无受信投影，保持未知。工具只记录准确可读段及级别，不把目录命中转成已读。
- 后者核本次真实读取、本稿身份和修订，建议先暂存，原生会话成功、重验通过后与完成回执同一事务入账。旧范围的派生字段隔离，混合文字保守留待重核。停止先撤资格，刷新、重启或核对不重放。没有任务、知识或其他正式提交工具。

沿用 Pi 1.10.0、management 域和 Port v3，新增工具名称和应用层契约，不改第三方或公共运行时。客户端仅增加现有类型所需的名称映射，通用会话列表不显示个人规划。真实入口、操作映射、截图和真模型对照仍在批准范围外。
