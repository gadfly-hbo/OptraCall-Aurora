# 项目 v5 迭代结果

2026-12-03。按用户“全部按建议，更新spec和更新迭代UI demo”完成P01–P10的40项规格与原型迭代。W27/H28/C46继续有效，累计141子决定、43主条目确认；112主编号不变，其余69主条目待讨论。

## 交付与身份

- [v5单文件原型](../../../docs/prototypes/management-hub-v5/index.html) · [完整可重建包](../../../docs/prototypes/management-hub-v5/optracall-management-hub-v5.zip) · [打开和范围说明](../../../docs/prototypes/management-hub-v5/README.md)
- [P40规格](spec.md) · [目标清单](tasks.md) · [讨论稿修订5](../../../docs/OptraCall_产品讨论稿_v0.5.md) · [功能清单修订5](../../../docs/OptraCall_功能模块清单_v0.1.md)
- HTML SHA-256：`5486734a203d5b1ec0a194c0ba7f86f7e6e441349e023f4c97fdb5add23a3ef4`，772,160 bytes。19个JS、10个CSS内嵌，36份可重建包文件。
- v1–v4原件逐文件hash保全，见[保全清单](evidence/previous-preservation.json)。v5独立业务记录键，设备外观沿W共用。

## 变化

项目目录增加未结束／已结束和本人范围、期望日期排序与准确数量。详情保持单页，范围、预期交付、任务和同源待处理优先，节点、已接收成果、约定、历史按需展开。创建和编辑轻量，改动保留前后值、来源与时间。

同Case且从未交接的任务可加入、移出或改挂项目，保原任务与准确引用，异常归属单列。里程碑保持人工判断，稳定身份、完整日期、留痕调整与事实记录；旧月日不补年份。成果按准确交付版本和自身验收状态聚合，接收、保全、任务验收和项目结束分别判断。

约定修订保准确版本，模板只到草稿。新Task默认引用可移除，明确未采用不补回；已有Task显式修订说明书才换版，旧briefHistory及外发文本快照保原版。完成/终止与恢复各轮依据保留，Case/Project双层新工作限制及遗留事实处理一致。历史完整源按发生时项目保留，同id投影Case/H；同一Pi模拟管理助手明确当前Project，选Task才切换。

## 固定候选检查

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| P40作者行为/反例 | 23/23 PASS，40ID全部映射 | [作者报告](evidence/author/author-report.md)、[行为](evidence/author/verify-p-2026-12-03T14-59-54.693Z/report.json) |
| 明暗三宽与键盘 | 6/6组，每组19状态，共114原图；含第二节点焦点返回 | [布局](evidence/author/layout-p-2026-12-03T14-59-54.791Z/report.json) |
| 继承W/H | 14/14、19/19 PASS | [W](evidence/inherited/w-results.json)、[H](evidence/inherited/h-results.json) |
| 继承C46 | 20/20 PASS，46ID全部映射 | [C报告](evidence/inherited/c20/verify-2026-12-03T14-59-07.997Z/report.json) |
| 既有业务桌面/390深色 | 14/14、11/11 PASS | [桌面](evidence/inherited/regression-results.json)、[窄屏](evidence/inherited/narrow-regression-results.json) |
| 发布准确来源、帮助追问、草稿上下文、目标实绩换版、首页Case排序 | 2/2＋各1/1 PASS | [发布](evidence/inherited/published-search-results.json)、[帮助](evidence/inherited/help-followup-results.json)、[草稿](evidence/inherited/draft-context-results.json)、[实绩](evidence/inherited/goal-observation-version-results.json)、[排序](evidence/inherited/case-order-results.json) |

完整固定候选非作者复核 **20/20 PASS**，P40逐ID全部覆盖。来源、异常事件、foreign外发快照、焦点和failed区旧表单等7个真实反例已在同候选GREEN；页面、控制台错误及第三方请求均为0。分组原始证据与同hash聚合来源见[独立报告](evidence/independent/review.md)、[完整结果](evidence/independent/results.json)。

## 修复与限制

独立真实反例发现历史foreign源Task/版本、异常Task事件改归属、foreign dispatch及约定快照读取、第二节点模态焦点返回、failed分区旧组织表单仍提交问题，均保留原RED和原HTML，修复后分别复验。测试设施定位、等待、明确空版与未设置、C继承脚本路径等修正另记，不将真实缺陷归为fixture，也不把旧候选PASS当最终结论。

全部资料为明确合成示例，没有真实Pi/模型、云MCP、GitHub、身份授权或生产持久库验收。HTTP本机浏览器验证；file协议限制、范围与因果证据见[集成说明](evidence/integration-notes.md)。

[文档与包闭合检查](evidence/document-checks.json)、[manifest](evidence/manifest.json)记录P40/W27/H28/C46、112主ID、原件保全、当前内嵌源码、链接及ZIP逐项读回。生产实施、设备采用与用户产品验收另行记录；其余69主条目按用户节奏继续讨论。
