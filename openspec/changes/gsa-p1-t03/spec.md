# GSA P1-1 · T03 接通统一会话与授权检索

#340 · [共用规格与职责](../gsa-p1-t01/spec.md) · [冻结范围](../../../docs/gsa-phase1/README.md)

承接 #335、#337、PR #338 与 openspec/changes/gsa-p1-t01/spec.md，计划第 15 页，02/03/04/17。并行准备，提案落地依赖 T02。T03 独占统一助手 Topic 与工具接入。

- 先测规划工具白名单、排除、仅摘要、撤权、处理位置、模型切换、取消迟到。没有本人绑定拒绝接入。
- 沿用 Pi management 和 IN01–07，接通 Host 绑定、授权检索、草稿提案、用量与停止。覆盖历史回归、跨会话和失权上下文，零正式写入。
- 限助手相关 src/shared、src/server、必要消费者、tests、本单 OpenSpec。不得自建 Runtime，未齐前保留入口拒绝，回退仅停 gsa。无 T04，真模型有无历史分组与真实讨论页另验。

本次先实现隔离验证部分，不改界面、服务配置、业务事实、实际库或 SDK。Host 管本人身份、权限、版本及恢复。管理辅助由原 Pi 承担，Agent 自主判断，不新增运行时、编排或确认动作。按[验收索引](../gsa-p1-t01/tasks.md)分开举证。阶段内可撤本单新增实现与测试。

工程 IN01–07。pi/port.ts Interface v3，Pi 1.10.0，Host 的 management 域按空间、本人、目标和 conversation 绑定不透明 Ref。沿用订阅、取消和配置快照。不接受客户端自报授权。首步仅改 shared/assistant.ts、server/assistant-tools.ts、client/assistant-api.ts 的 workParts 既有映射与独立测试，不放宽 assistant-sources 的主题校验。
