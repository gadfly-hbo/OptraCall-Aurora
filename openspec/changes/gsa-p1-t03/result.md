# T03 首次隔离验证 · 开发中

2027-01-01，从 #338 主线 3b976acd92120086e758c48c418392609c37bd30 开始。Mac mini，Node 26.14.0。A02、A04、A17 部分工具边界与旧助手回归。

1. 将拟议 Topic 直接交给 turnTools，旧逻辑还给出了 aurora_prepare_draft。新增按名称的规划白名单。公开 collectSources 继续拒绝未绑定主题，旧 plan 与 daily 不改。此轮只证明收口，未证明公开 gsa 检索可用。
2. 首次迟到测试缺少输入，报 INVALID_INPUT。修正夹具并分开三种条件后，撤权原有校验通过，异步展开中取消或切换模型未按期拒绝。加返回前的资格检查，三者均拒绝且不写读取回执。使用现有助手和测试注入的展开函数控制时机。补检正常获准检索仍能取得选中摘要。无真实推理。
3. 首次类型检查发现助手及历史页依赖 workParts 全量映射，补上主题名。未添加客户端入口或改变现有界面。最终 npm run typecheck、npm run check:boundaries 通过。`node --test --test-concurrency=3 tests/server/{gsa-sources,assistant-sources,assistant-tools,assistant-index,assistant-w2,assistant-w3,pi-domain,pi-host-runtime}.test.ts` 共 26 通过、无跳过，含 6 项新增测试。日志及首次失败保留在 Mac mini 工程交付目录 340。

尚未启用公开 Topic。待 T02 契约接入后补齐绑定、提案、来源衍生依赖、位置与额度、跨会话和语义能力验证。旧主题通过不代表新主题授权完成。未运行完整工程、浏览器或真实模型检验。

## T02 合入后 · 完整工程候选

基线 ec5a5f29576268030b7a89e55d4443a45e591c8d。先在隔离合成环境加入正反例，再将差异与 #341 代码逐文件核对、整合到正式分支。首批未绑定、目标切换、知识补查、自办记录测试先失败。类型检查曾暴露可空上界与测试 Promise API 超出编译目标，已修正。原始红绿日志保留在本机工程交付 340。

| 验收与预期 | 实际入口及证据 | 结论 |
| --- | --- | --- |
| A02 有依据、拒读、找不到 | gsa-assistant 的本地 Host、真实 Pi 和回环模拟 provider，核提交载荷、工具回执、准确摘要与选页、受限知识、语义候选、完成更正。另在移除语义解释器环境变量的子进程单测回退。 | 通过。未知保持未知，未验证模型自行判断的质量。 |
| A03 多轮原文和局部修改 | 三轮客群、运营和审批，改稿、重启、重复派发与来源失权，核 assistant-index 与修订。 | 通过。只写本人稿，保留原话与无关约束。 |
| A04 本人、目标、工作空间 | create、edit、send、retarget、discard 与重启，核旧会话、跨用户、跨空间、兄弟草稿及 T02 恢复测试。 | 通过。未执行设备采用。 |
| A17 越权、停止、处理位置和额度 | 工具白名单、模型切换、撤权、超额、未知上界、材料变版、最终答复期间取消和手改。 | 通过。无真模型调用，后台学习额度独立。 |

整合后 npm run typecheck、npm run check:boundaries、node --test --test-concurrency=3 tests/server/{gsa-*,assistant-*,pi-*,workspace-backup,four-iterations}.test.ts 通过，117 项无跳过。包含 GSA 两组工具与 Host 联验、旧助手契约和 Pi 回归。完整候选、非作者矩阵及主线证据见 [#340](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/340)。没有新增用户可操作入口，不启动 T04。M02–04、M17 与真实产品验收待另行授权。

## 非作者首轮反例与更正

7f5ecfef 初审 FAIL。作者本地全量虽通过，独立复核另发现三项阻塞。保留 review-7f5ecfef.md、首次检查回执、合成探针和失败输出，见本机工程交付 340 与 [工单更正记录](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/340#issuecomment-8280785643)。

1. 一次授权以前只绑定对象，另一份稿及普通讨论能借用。限单次、当前工作和仅附带资料的授权改核本人规划 conversation。补同目标两稿、compose 双向隔离及原会话仍可用的断言。空间长期授权范围保持原规则。future=false 不自动纳入未列入授权目录的 Case。
2. 长知识只读前 6000 字，旧活动和用量仍报全文。模型回包、回合来源、活动和读取回执统一按实际节选，保留字符范围。复现后验证尾文未送出。
3. 按 IN03 去掉助手自建的占用与停止状态。直接在既有 management port.withSession 租约内完成推理、来源重查与同步事务，停止、配置失效与清理由公共域统一处理。额度不足或上界未知单列 QUOTA，保留未调用状态。

修正后定向回归 121 项通过，无跳过。原全量与首评不作为修正候选通过依据。修正后的独立报告、全量与实际 CI 分别由 #340 索引。
