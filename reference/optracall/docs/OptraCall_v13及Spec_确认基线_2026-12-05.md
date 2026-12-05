# OptraCall v13及Spec确认基线

2026-12-05 · 用户确认 · PM-agent：Codex

用户明确确认：“确认v13及Spec方案并进行固化，然后，接着讨论按照此方案执行需要调整的原产品删减清单及后端底层架构。这两部分前面已经有列出来过，现在接着讨论下。”

## 1. 已固化的范围

| 内容 | 固化身份 |
| --- | --- |
| UI Demo | [management-hub-v13](prototypes/management-hub-v13/index.html)，沿最终受验C2；包含92份交付文件及91条目的离线ZIP。 |
| 功能规格 | W27、H28、C46、P40、T44、B40、E65、A43、S37、G48、K80、O44，12组、112主条目、542子决定，0主条目待讨论。 |
| 产品与功能上下文 | [产品讨论稿v0.5](OptraCall_产品讨论稿_v0.5.md)及[功能模块清单v0.1](OptraCall_功能模块清单_v0.1.md)的修订13正文。 |
| 用户确认记录 | [本次授权与范围](../openspec/changes/management-hub-v13-approved-baseline/evidence/approval-source.json)。 |
| 文件级冻结 | [baseline-manifest.json](../openspec/changes/management-hub-v13-approved-baseline/baseline-manifest.json)：106份输入，包含92份v13交付、12份模块Spec、2份修订13长期稿；每份均记录SHA256及原路径。 |
| 可复核副本 | [snapshot](../openspec/changes/management-hub-v13-approved-baseline/snapshot/)按原仓库路径保存对应文件，不覆盖原版。历史支持证据仍在原仓库路径，快照不复制整个历史证据库。 |

HTML SHA256：`78a417c12388120d00490ba9383c541b8318a28ff01114cf04555d469c3cc0fa`。

ZIP SHA256：`8c9f17e3217e11be9f1aaadadc8226ffc51a89673871dac9ecbcc6389145c51a`。

manifest SHA256：`fd4b00d6324dbea577f78701e4b6f02a52580a1a5a643ab27a2d84bb6f943d5a`。

## 2. 基线使用规则

后续生产改造以本基线的产品行为、UI和各组Spec为验收输入。已有决定不重新开放；确需实质调整时，记录新决定及影响，保留旧版对应关系。当前持续稿只追加本次确认及后续讨论入口，冻结副本保留追加前的修订13原文。

Pi继续保留统一管理辅助与SDK治理；专业任务外部执行；Case→任务与Case→项目→任务两条路径共存；战略和目标按需关联。本地业务为正式来源，云端仅持久提供选择发布的准确知识及授权/派生索引。X01–X13仍是覆盖、待实施及暂缓台账，不增加第13组功能，也不自动批准未纳入事项。

## 3. 验收与实施分别记录

用户本次接受的是v13原型和Spec方案。此前[交付记录](../openspec/changes/management-hub-settings-o-v13/result.md)中的26组交互、48布局状态和44项独立复核，均限定于有限离线原型。真实Pi/Provider、云MCP、渠道身份、SQLite/文件服务及生产备份仍按工程接入实际验证。本次固化没有修改或重测UI，没有生产删减、迁库、SDK升级、发单、Git发布或部署。

下一轮讨论见[原产品删减与后端架构讨论稿](OptraCall_原产品删减与后端架构_讨论稿_v0.1.md)。其工程细化建议保持待讨论，不随本次基线确认自动生效。
