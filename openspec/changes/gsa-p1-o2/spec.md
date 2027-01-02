# GSA 第一阶段专项 O2 · 逐请求结算与异常说明

工单 #373，基线 5298fc82749dfd222abdf021fda9fc1c02fa054d。[冻结方案](../../../docs/gsa-phase1/optimization-v0.1/optimization.md)及第一阶段原验收均有效。2027-01-02 仅免逐项 Demo 和 PR 前截图的人工确认，实物与非作者复核照常。

## 01、04、16、17 逐请求交互额度

默认 300000，可信端对新回合接收 1–1000000 安全整数。已发记录只允许原意图只读核对。仅 Pi 1.10.0 内置官方 OpenAI Responses gpt-6-luna、已知 272000 窗口及 1536 输出、无自定义路线可启用。显式校验实际请求大小。每轮上限六笔，对应操作号和序号。原 reserved 保留累计预留，另记已结算和未决。其余线路保守累计，不释放。后台学习无变更。

先核授权与上界再记录预留。HTTP 接收不可结算。用公开 provider_stream_event 的创建及完整结束事件核对唯一响应、原始分类和总数，再以 message_end 同响应成功或工具结束核对四个安全整数，重复同值只记一次。先持久化再释放。异常、缺失、冲突或写入失败停发，不采纳未决建议。已确认用量加未决加新预留不可超限。同号、换窗、撤权、取消、重启不得补发。

失败在原讨论状态位显示已证实原因。旧 QUOTA 不推断为本地，对外兼容本地额度失败原代码。界面和英文词条，保留输入与手动恢复。异常先下线抵扣，继续保守预留，不追扣旧记录。

范围 src/server/pi/{sdk,management,assistant}.ts、src/server/gsa-budget.ts、src/server/assistant-index.ts、src/shared/assistant.ts、src/client/{gsa-discussion.tsx,english.ts}，相应 GSA server/browser 测试。验证含分差 1、缓存、乱序、双回执、故障、恢复及真实打包浏览器。只用本地合成替身，不触及真凭据。

写入另含本项 OpenSpec 与 GSA 主题索引。禁止修改官方 SDK、冻结原件、日常环境或代签产品验收。不启动第二阶段。
