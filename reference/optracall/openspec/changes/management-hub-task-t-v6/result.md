# T44 v6 实施与验证结果

## 交付与确认范围

用户批准 T01–T10 全部44项建议并授权更新spec和迭代UI demo。现已完成独立 v6 原型、[T44规格](spec.md)、[目标清单](tasks.md)、[产品讨论稿修订6](../../../docs/OptraCall_产品讨论稿_v0.5.md)及[功能清单修订6](../../../docs/OptraCall_功能模块清单_v0.1.md)。累计 W27/H28/C46/P40/T44＝185子决定，53主项确认，112主ID不变，59主项继续讨论。

- [打开v6单文件Demo](../../../docs/prototypes/management-hub-v6/index.html)
- [下载v6离线源包](../../../docs/prototypes/management-hub-v6/optracall-management-hub-v6.zip)
- [体验说明与边界](../../../docs/prototypes/management-hub-v6/README.md)

任务中心改为固定空间概览与精确筛选；全部/市场独立偏好，轻量创建、责任/执行者分离、基本信息及优先级管理，支持从未交接终止/恢复与关联后续草稿。Task详情复用三页签和同一助手，项目可选，准确引用和已结束父级的遗留收尾分别治理。完整Task过程使用同源事件，保留发生时归属和旧未知记录；新业务日志不重复产生一条未知历史。

## 最终身份与验证

固定 C3 index SHA256：`18d1dab887bfbd4cf7c952d6e58968e6a9fcb9cf4313b1f9a5156323c0acd18c`，888692字节。22个JS、11个CSS全部内嵌。产品源、HTML与本机HTTP字节一致；实跑前后摘要稳定。

| 检查 | 最终结果 | 证据 |
| --- | --- | --- |
| 作者T44行为 | 30/30通过，44要求全覆盖 | [报告](evidence/author/author-report.md)、[机器摘要](evidence/author/author-summary.json) |
| 作者布局与键盘 | 1440/1024/390 × 浅深，6组共96状态，实际查看 | [布局及实际查看](evidence/author/layout-t-2026-12-03T16-00-42.578Z/report.json) |
| W/H/C/P及业务继承 | 9组105/105通过：W14/H19/C20/P23/业务14/390深色业务11/草稿1/发布搜索2/帮助1 | [继承报告](evidence/inherited/inherited-report.md)、[汇总](evidence/inherited/summary-2026-12-03T16-03-34-18d1dab8.json) |
| 非作者完整候选复核 | 44条矩阵通过、18组行为及额外空态、96视觉状态实际查看；源码与HTTP稳定 | [逐项复核](evidence/independent/review.md)、[结果](evidence/independent/results.json) |
| v1–v5保全 | 128原文件逐一摘要不变，独立复核一致 | [原件摘要](evidence/previous-preservation-before.json)、[独立核对](evidence/independent/previous-preservation-independent.json) |
| 源码、ZIP与文档读回 | 41个包内文件逐一匹配；HTML包含所有源码、语法/链接/编号核对 | [打包读回](evidence/packaging/readback-preparation.json)、[交付检查](evidence/document-checks.json)、[最终清单](evidence/manifest.json) |

总证据入口为 [final-evidence.json](evidence/final-evidence.json)。独立复核时固定41个原型文件；随后仅新增同源ZIP，产品代码与HTML不变。完成状态和本结果为证据索引更新，不改变验收要求或产品行为。最终包与文档收尾另核其读回及对应关系。

## 原失败、修正与限制

C1/C2候选及真实RED全部保留，未用最终PASS覆盖原结论。修正覆盖重置后初始化缺失、窄屏/桌面悬浮助手挡控件、嵌套foreign历史正文/交付/引用保护、草稿准确ref不可读占位、局部/全文搜索与决定ref来源检查、新动作双历史及旧ID漂移。独立[原反例到C3更正矩阵](evidence/independent/review.md)与[C1](evidence/c1-preserved/index.html)/[C2](evidence/c2-preserved/index.html)原HTML保留。定位器、渐进披露、导航等待等测试夹具更正与产品RED分开记录。

通过范围仅为获准原型及合成资料。无应用脚本错误或意外外部请求；静态服务器默认favicon.ico 404已明确单列，未隐藏原严格报告。使用实际Chromium HTTP验证，file协议受环境策略限制未宣称实测。没有生产、SDK、依赖、真实Pi/模型/云MCP/GitHub/执行者调用、Git推送、PR或部署。

B完整说明书、E停止/撤回/改派/有效版本/迟到纠错/幂等ACK、A完整辅助机制等59主项继续讨论，本轮不把相邻模块整体确认为已完成。Pi保留统一管理辅助定位，Host提供来源/对象/状态治理，业务任务外发；不新建运行时或在Optracall执行业务。完整限制及四原则专项见 [接线说明](evidence/integration-notes.md)。工程原型核对不替代用户后续产品体验确认。
