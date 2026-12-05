# B40 v7 实施与验证结果

2026-12-04。用户批准 B01–B07 全部40项建议并授权更新 spec 与 UI demo。本轮完成 [B40规格](spec.md)、[产品讨论稿修订7](../../../docs/OptraCall_产品讨论稿_v0.5.md)、[功能模块清单修订7](../../../docs/OptraCall_功能模块清单_v0.1.md)及独立 v7 原型。累计 W27/H28/C46/P40/T44/B40＝225子决定、60主条目确认，112主编号不变，52主条目继续讨论。B40保留31项UI与spec、4项UI、5项spec分类。

- [打开v7单文件Demo](../../../docs/prototypes/management-hub-v7/index.html)
- [下载v7离线源包](../../../docs/prototypes/management-hub-v7/optracall-management-hub-v7.zip)
- [体验说明与模拟边界](../../../docs/prototypes/management-hub-v7/README.md)

说明书改为Task内Markdown全文阅读与编辑，资料单列，自定义章节和外部原文完整保留。人工、粘贴、Pi全文/选段/整稿建议均先进入未提交稿，明确保存才形成不可变版本。当前保存版、草稿和既有交接分别表达；版本历史支持准确读回、正文/引用比较及旧版回填为新稿。新建与编辑共用准确选材，Task与知识模块复用同一版本阅读规则，并保留往返定位与草稿。

Pi继续统一管理辅助定位。整稿检查以有限模拟展示具体缺项、歧义及正文与准确资料的潜在冲突，引用原句和准确版本，由负责人澄清；不自动决定哪一方正确，也不改变已交接要求。

## 最终身份与验证

固定 **C3 index SHA256 `426c4ad7595243de3aaee62eea74acac2ad799562a71ad4033295eccf19525c2`，1,030,852字节**。27个JS、12个CSS全部内嵌，完整48个原型文件及3份canonical/spec文档在验证前后匹配 [候选清单](evidence/candidate-c3.json)，HTML与实际HTTP响应一致。

| 检查 | 最终结果 | 证据 |
| --- | --- | --- |
| 作者说明书行为 | 单次23/23通过，40ID完整覆盖 | [报告](evidence/author/author-report.md)、[机读](evidence/author/brief-behavior.json) |
| 作者布局与键盘 | 1440/1024/390 × 浅深，6组132状态通过；实际看6张总览和8张原图 | [布局](evidence/author/brief-layout.json)、[实际查看](evidence/author/visual-review-c3.json) |
| 受影响模块及业务继承 | W14/H19/C20/P23/业务14/390深色业务11/草稿1/发布搜索2/帮助1＝105；另T30，合计135/135通过 | [报告](evidence/inherited/inherited-report-c3.md)、[严格汇总](evidence/inherited/summary-final-426c4ad7.json) |
| 非作者完整候选复核 | 35组行为、40/40要求通过；150状态经6张总览实际查看，另放大9张关键原图 | [逐项报告](evidence/independent/review.md)、[机读](evidence/independent/results.json)、[视觉范围](evidence/independent/visual-review.json) |
| 历史Demo保全 | v1–v6索引所列170个原文件摘要不变，独立核对一致 | [原索引](evidence/previous-preservation-before.json)、[独立核对](evidence/independent/previous-preservation-independent.json) |
| 源码、离线包与文档 | 48个包内文件逐一读回匹配，HTML嵌入源码、27份JS语法、编号及相对链接核对 | [包读回](evidence/packaging/c3-readback-preparation.json)、[交付检查](evidence/document-checks.json)、[最终清单](evidence/manifest.json) |

离线包576,626字节，SHA256 `c8498b3ed45b9bb82c7a9e62a3a1e79daef3948e1df70d1f5bca9e404c0a4cf4`。独立复核全部结束后仅新增同源ZIP及完成状态/结果索引，原48源与3份文档不变。总证据入口为 [final-evidence.json](evidence/final-evidence.json)。工程完成状态见 [tasks](tasks.md)，最终纯打包闭合与浏览器行为验证分开。

## 原失败与范围限制

C1、C2完整源及原始结论保留，不能用后续PASS改写旧失败。C1发现知识旧阅读入口未沿用深层空间检查，以及编辑回收重排引用而误造新版；C2发现整稿建议未具体展示准确约定冲突与歧义。C3沿用原语义反例均通过，并补旧准确约定、新版不冒充旧ref、来源不可读不引用文本、旧建议来源变化后拒绝展开/采用等检查。见 [C1](evidence/independent/c1-review.md)、[C2](evidence/independent/c2-review.md)、[C1原件](evidence/c1-preserved/candidate-c1.json)、[C2原件](evidence/c2-preserved/candidate-c2.json)。定位器、夹具、包装preflight错误及冻结前诊断另分类保留，详见 [接线说明](evidence/integration-notes.md)。

应用脚本异常、应用console错误和意外外部请求为空；静态服务器默认favicon.ico 404按准确URL单列。验证使用Chromium HTTP和合成资料，file协议受环境策略限制未宣称实测。132/150为采集状态数，实际查看方式与放大范围分别记录，不声称每张原图均逐字放大检查。

这些结果仅适用于获准原型。Pi建议为本地模拟，不证明真实模型或通用语义能力；真实Pi/SDK/模型、文件上传、云发布/MCP授权、任务市场和外部执行均未接通。没有生产源码/依赖改动、真实任务外发、Git推送、PR或部署。E/A/S/G/K/O其余52主项继续逐项讨论，未借本轮必要接缝扩大确认范围；工程验证也不替代用户的产品体验确认。
