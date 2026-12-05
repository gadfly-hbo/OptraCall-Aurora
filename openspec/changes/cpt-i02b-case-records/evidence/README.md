# I02-B 证据入口

产品受验源为 `bc6e7d0d285700eee715e5f0bce896245d806854`；最终归档提交只补结果/任务/总账责任和原始证据，须由非作者核差异映射。实施者、复核者、展示及Git身份分别记录，不循环把包含自身SHA的记录说成同一个受验源。

| 目录 | 身份、读取与保管 |
| --- | --- |
| [baseline](baseline/manifest.json) | 作者编码前真实冻结v13阅读；原型合成状态、DOM/CSS及原图。不是产品截图。 |
| [author](author/manifest.json) | 原始TDD RED、中途实现/断言/定位失败、WIP及固定bc6的80核心/check与生产浏览器20项。文件名不决定结果；末尾空格/ANSI等机器输出按原bytes保留。 |
| [product](product/manifest.json) | 作者真实生产bundle的37组原始PNG/JSON，每图核源码bc6/dirty=false、Host health、实际JS/CSS hash、视口/主题/时间和合成数据范围。 |
| [independent](independent/manifest.json) | 独立上下文原样公开包：完整报告/逐项矩阵、独立操作脚本/输出/图、升级对照、原失败及固定hash。DB/浏览器storage-state/旧源码checkout未入包。first-captures保原失败/过渡身份，不冒充最终对照图。 |
| [ci](ci/i02b-ci-bc6e7d0.json) | 真实2f及bc6分支push CI的headSha/event/jobs原回执；后续PR/head/main另记。 |

维护者为本任务PM/root；独立报告署名及摘要保持原样。必要原图/文本随本分支推送到唯一origin，GitHub分支路径为接收方可实际读取位置；本地scratch不作唯一长期副本。用户截图确认在展示后按工单记录明确候选、原意及时间；现已确认b7实物并授权PR/合并；实际Git/CI及设备采用另记。普通检查及CI不能代替该门禁。
