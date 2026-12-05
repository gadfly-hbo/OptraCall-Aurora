# S37 v10 实施与验证结果

2026-12-04。用户确认S01–S06全部37项建议，已更新[确认规格](spec.md)、[产品讨论稿修订10](../../../docs/OptraCall_产品讨论稿_v0.5.md)与[功能模块清单修订10](../../../docs/OptraCall_功能模块清单_v0.1.md)，完成独立v10交互Demo。原37行逐字保留，2项UI、6项spec、29项两者；累计370子决定、88主条目确认，112主编号不变，其余G/K/O共24主条目继续讨论。

- [打开v10单文件Demo](../../../docs/prototypes/management-hub-v10/index.html)
- [下载v10离线源包](../../../docs/prototypes/management-hub-v10/optracall-management-hub-v10.zip)
- [体验路径与模拟边界](../../../docs/prototypes/management-hub-v10/README.md)

## 产品行为

最新确认版、当前采用版和云端提供版分开管理。接收可一次明确采用，也可仅接收；修订默认保旧采用。按准确版本阅读、比较与回溯，旧字段/正文缺失如实保留；停止采用、归档和恢复不删除引用、不结束工作或自动撤云。S绑定内容由同一正式版本记录承载，K复用阅读与发布，原输入知识/成果保持自身归属。

战略提供只读准确关联，直接参考与经目标准确历史关联分开、Case去重、未知关系单列。可沿准确版准备Case/Task原稿；正式保存和外发仍原入口，目标与项目不成为前置门槛。Pi继续作为统一管理助手的未来底座，原型建议只入稿，不恢复专业战略执行台或独立策略管理。

## 固定候选与验收

最终C4 HTML SHA256 `2a5773df91286b9570cc5818a205650da57a2ef78faf4c30124b6e20d5985748`，**1,600,901 bytes**。42份JS、15份CSS全部内嵌；完整69源及3份spec/canonical在作者、继承和非作者复核前后均匹配[冻结清单](evidence/candidate-c4.json)，实际HTTP摘要一致。没有拼接C1–C3正常PASS。

| 检查 | C4结果 | 证据 |
| --- | --- | --- |
| 作者功能 | 28/28组、37/37原ID覆盖 | [行为机读](evidence/author/strategy-behavior.json)、[作者报告](evidence/author/author-report-c4.md) |
| 布局与键盘 | 1440/1024/390×浅深，72/72状态 | [布局](evidence/author/strategy-layout.json)、[实际看图范围](evidence/author/visual-review-c4.json) |
| 前八组及业务继承 | 13套227/227 | [继承报告](evidence/inherited/inherited-report-c4.md)、[严格汇总](evidence/inherited/summary-final-2a5773df.json) |
| 非作者独立复核 | 37/37、112检查；42原图实际查看 | [独立报告](evidence/independent/report-c4.md)、[矩阵](evidence/independent/report-c4.json)、[看图索引](evidence/independent/visual-index-c4.json) |
| 历史保全 | v1–v9共338原文件hash不变 | [原库存](evidence/previous-preservation-before.json)、[独立身份](evidence/independent/readset-c4-after.json) |
| 文档与离线包 | 69包内文件逐字对应，57内嵌源、42JS语法、原37行/编号/链接 | [打包回读](evidence/packaging/c4-readback-preparation.json)、[实际交付包](evidence/packaging/final-copy-c4.json)、[文档审计](evidence/document-audit-c4.json)、[交付检查](evidence/document-checks.json) |

全部在线读取闭合后才将固定ZIP加入交付目录；目录共70文件、ZIP内69源。ZIP **920,814 bytes**，SHA256 `6363658c0394b88aa5c03f49671c470caaa324210d20d905327e9698a78fcbcd`。总入口为[最终证据](evidence/final-evidence.json)与[交付清单](evidence/manifest.json)，完成状态见[目标清单](tasks.md)。后续纯磁盘交付闭合保存在[独立证据目录](evidence/independent/)，不代替浏览器验收。

## 失败保全与实际看图

C1准确来源子版拒读仍入稿、C2旧发布窗口撤权仍发布、C3批量同步绕单项保护分别保原完整候选、ZIP及独立FAIL/NOT_RUN，见[C1](evidence/c1-preserved/candidate-c1.json)、[C2](evidence/c2-preserved/candidate-c2.json)、[C3](evidence/c3-preserved/candidate-c3.json)。root附加实跑确认的绑定基准、关系撤权、停止标记、原operation及事件/H投影问题也保原输出；C4全部新轮重验。夹具错误和按停验关闭浏览器的中断另行分类，未改写为产品PASS，详见[集成与分类](evidence/integration-notes.md)。

72是实际采集与交互断言数，未称全部原图逐字目审。作者、继承、独立实际看图分别单列；[PM抽看8张原图](evidence/root-final-visual-c4.json)覆盖六宽主题组合及历史/批量关键状态。截图保留焦点、滚动、瞬时toast和full-page固定层位置，不修图掩盖现场。

## 证明范围

全部合成资料与本地原型。个人稿/对话/刷新恢复、S本地事务、原C/T表单保存、B准确引用和原K模拟记录属于真实本地交互；Pi/native SDK、模型理解与检索、Provider、MCP/云服务、市场/真实远端ACK、生产principal权限尚未接通，有限模拟不当作生产证明。实际验证使用Chromium HTTP，file协议未宣称实测。没有生产源码/SDK/依赖改动、真实外发、Git推送、PR或部署；工程验收不替代用户体验与生产实施。
