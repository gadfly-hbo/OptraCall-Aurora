# T44 v6 目标清单

确认依据：用户批准T01–T10全部44项建议，授权更新spec与UI demo。完成状态只反映本轮已存证工作，不能由授权或文件存在推定通过。

| 目标 | 负责人 / 允许写入范围 | 完成条件与对应要求 | 状态 |
| --- | --- | --- | --- |
| G01 决定固化 | product_boundary_review：本变更proposal/spec/tasks，两份canonical修订6；root：合同与分工 | T44子ID唯一、逐条v5差异/目标/UI-spec分类；185子/53确认主条目/59待讨论/112总数；不扩大B/E/A。 | DONE：规格及canonical修订6已固化，44ID/分类/计数/链接核对通过 |
| G02 对象读模型与治理接缝 | root明确实现文件归属，仅v6原型 | T01/T02/T03/T07/T09/T10；空间/角色/提醒/状态/外部事实分离，终止恢复、父closed及来源历史与旧W/H/C/P一致。 | DONE：[C3读模型与接缝](../../../docs/prototypes/management-hub-v6/CONTRACT-T.md)，[独立44矩阵](evidence/independent/review.md)通过 |
| G03 目录、详情与轻量表单 | root分配v6模块作者 | T04/T05/T06/T08及T09；精确数量/筛选、列表看板、轻属性、草稿、准确引用与稳定Task身份。 | DONE：目录/详情/表单已迭代；[作者30行为及96状态](evidence/author/author-report.md)通过 |
| G04 原型场景与局部恢复 | root及模块作者，仅v6原型 | unknown旧数据、外空间嵌套记录、局部读取失败、离线快照、缺失父级、准确版缺失；其他可读内容保留且不补造。 | DONE：旧unknown/来源失败/嵌套空间/准确引用与恢复实跑通过；原RED及C3更正保留于[独立报告](evidence/independent/review.md) |
| G05 作者与继承回归 | 验证作者仅本变更evidence；root负责继承套件 | 全44ID要求映射、关键正反路径、旧表单/助手源校验、W/H/C/P及旧业务、桌面/窄屏/浅深主题；保留RED与夹具错误。 | DONE：[作者30/30](evidence/author/author-report.md)、[继承105/105](evidence/inherited/inherited-report.md)，C3同hash稳定 |
| G06 固定完整候选独立复核 | root安排未参与v6任何实现的非作者，仅evidence/independent | 同hash真实浏览器逐项验证，实际查看截图；before/after/HTTP身份、完整来源历史、错误/外部请求与限制报告，不复用作者结论冒充独立执行。 | DONE：[非作者结果](evidence/independent/results.json)及[44逐项矩阵](evidence/independent/review.md)，18行为组/96视觉与空态通过 |
| G07 交付与历史保全 | root：README、构建HTML、ZIP、result、manifest、链接与包读回；不由本文档作者写入 | v1–v5原件和证据保全，v6源/HTML/ZIP一致，文档引用闭合；只在证据齐全后标记工程结果。 | DONE：[最终交付检查](evidence/document-checks.json)通过；41文件ZIP逐项读回、33内嵌源码、12份同候选通过报告、128旧文件保全、编号/链接闭合 |

四原则专项：Host提供当前对象、准确来源、权限/资源/状态及可读性治理；Pi沿统一SDK作管理辅助，不另建runtime或强制硬编码推理；合理默认与轻量表单减少操作，用户编辑/准确选材和必要授权不被默认覆盖。真实Pi/云MCP/任务市场/生产权限均不在本轮原型验证范围；无PR/部署。
