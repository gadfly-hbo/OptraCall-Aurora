# Case v4 迭代结果

2026-12-03。按用户“全部按建议，更新spec和更新迭代UI demo”完成C01–C17的46项规格与原型迭代。W27/H28继续有效，共101个子决定、33个主条目已确认；112主编号不变，其余79主条目待讨论。

## 交付与身份

- [v4单文件原型](../../../docs/prototypes/management-hub-v4/index.html) · [完整可重建包](../../../docs/prototypes/management-hub-v4/optracall-management-hub-v4.zip) · [打开与边界说明](../../../docs/prototypes/management-hub-v4/README.md)
- [C46规格](spec.md) · [目标清单](tasks.md) · [讨论稿修订4](../../../docs/OptraCall_产品讨论稿_v0.5.md) · [功能清单修订4](../../../docs/OptraCall_功能模块清单_v0.1.md)
- HTML SHA-256：`aaba8f891844cff5099f46e3d07f8916cf86e357af8ac91ab556e37e4acb9984`，608,618 bytes。单文件全部内嵌，共15个JS和9个CSS；ZIP包含30份可重建文件。
- v1/v2/v3分别14/21/25份原文件完整保全，逐文件身份见[保全清单](evidence/previous-preservation.json)。v4独立浏览器业务键，不迁移旧记录；设备外观偏好沿W共用。

## 变化

目录改为当前空间的轻列表，Case与项目各自记忆查询；Case状态/负责/关注组合筛选，优先级和准确业务变化可排序。轻量创建、字段前后值留痕、同源提醒、直属/项目/异常任务分组与精确待验收落地均已实现。

主目标与额外参考固定准确版本，旧定义、期间、单位和匹配实绩独立核对。决定支持多个有效议题和更正/替代/撤回；从决定准备草稿保留准确来源。反馈默认追加，明确采用才成为当前摘要，摘要锁定指定反馈版本并在源更正时提示。完成/终止及各轮重开分别留痕，关闭后允许遗留任务与事实纠错，新工作从UI和提交双重限制。

Case完整事件保留，首页同id投影；旧记录缺少的时间、来源和操作者保持未知。统一管理助手以当前Case为上下文，用户显式选任务才切换。普通业务草稿能恢复文本和准确引用，恢复不代表正式保存或动作确认。

## 固定候选验证

以下结果均绑定上述HTML，运行期间候选稳定；合成故障与真实服务验收分开。

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| C46作者行为与反例 | 20/20 PASS，46子ID全部映射 | [作者说明](evidence/author/author-report.md)、[固定候选报告](evidence/author/verify-2026-12-03T12-40-22.445Z/report.json) |
| 明暗布局与键盘 | 1440/1024/390×浅/深×21状态，126状态通过 | [布局报告](evidence/author/layout-2026-12-03T12-40-22.558Z/report.json) |
| C对W/H接缝 | 5/5 PASS | [接缝报告](evidence/author/affected-wh-2026-12-03T12-40-18.993Z/report.json) |
| 继承W全局 / H工作台 | 14/14、19/19 PASS | [W](evidence/inherited/w-results.json)、[H](evidence/inherited/h-results.json) |
| 既有业务桌面 / 390深色 | 14/14、11/11 PASS | [桌面](evidence/inherited/regression-results.json)、[窄屏](evidence/inherited/narrow-regression-results.json) |
| 发布名称/正文准确版 | 2/2 PASS | [报告](evidence/inherited/published-search-results.json) |
| 帮助追问 / 任务草稿上下文 / 目标实绩换版 / 首页Case排序 | 各1/1 PASS | [帮助](evidence/inherited/help-followup-results.json)、[草稿](evidence/inherited/draft-context-results.json)、[实绩](evidence/inherited/goal-observation-version-results.json)、[排序](evidence/inherited/case-order-results.json) |

独立非作者完整固定候选 **19/19 PASS**，C46全部覆盖；此前独立真实反例均已在同候选GREEN。运行前后hash一致，无脚本/控制台错误或第三方请求。详见[独立报告](evidence/independent/review.md)、[完整结果](evidence/independent/results.json)。

浏览器行为验证未观察到脚本异常或第三方请求。全部数据为示例，不代表生产Pi/模型、云MCP、真实授权、同步或持久库已验收。HTTP本机验证，环境阻止file协议，未宣称file已实测可用。具体限制见[说明](evidence/integration-notes.md)。

## 修复与可追溯性

独立真实反例发现历史导入空间/id、反向旧目标关联、浏览补造历史元数据、嵌套记录空间、legacy新动作重复以及Case草稿恢复与最近变化显示口径接缝问题，均按原对象和准确版本原则修正。原RED、各候选HTML、后续GREEN和测试设施错误分别保留，没有把旧候选通过当成最终通过。root另补回整合遗漏的知识修订共用函数，并由发布搜索回归验证。

旧W/H反馈双提交定位、旧goalId字段、预置资料pagehide覆盖及合成重放按钮遮挡等设施问题有单独说明；真实缺陷未被归为设施问题。详细因果见[集成说明](evidence/integration-notes.md)、作者和独立报告。

最终文件/文档身份、46+27+28子ID、112主ID、本地链接、内嵌源码及ZIP全内容读回见[交付检查](evidence/document-checks.json)与[manifest](evidence/manifest.json)。当前为产品讨论原型，不自动授权或证明生产实施；下一批模块继续按用户节奏讨论。
