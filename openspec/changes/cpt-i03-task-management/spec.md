# CPT-I03T 独立 Task 轻管理与中心

Refs #17 / #10。基线 main `b1dba1a5cb8780efc08ca37962c9eacb5aa8481f`，唯一实施者 Codex `/root`，分支 `codex/cpt-i03-task-management`。I02-C 已经 PR18、实际 PR/main CI 及工单13工程交付；不是 Mac 已采用或整个 I02/0.1.0 完成。

沿原确认 T01–T10 的44项目标列、C11/P04/P07/P09真实Task消费者、CPT DM03/08/09/17/18/19、SB03/04/06–10/13、冻结v13＋品牌增量。已批准范围不重新讨论；旧原型行为中的四段Brief/模拟云/自动复制背景不成为生产合同。

| 验收 | 可观察结果 |
| --- | --- |
| TC01 身份/创建 | 名称＋明确主Case即可正式保存draft Task；Project可空或同Case。独立ID/空间编号/creator/owner，owner按Project→Case→操作者预填，显式清空保null；完整日期不继承项目。重名提示不阻止，原操作重复返回原结果。 |
| TC02 属性与边界 | 名称/摘要/owner/日期/优先级/轻用途走同一typed command和CAS；no-op不造业务变化。关闭/结束/来源不可核时只允许明确留痕纠错，理由必填，不改外部承诺、说明书或状态。旧rename接缝同守，不能旁路。 |
| TC03 归属 | 主Case不可改；Task侧与Project侧共用组织入口和command，同Case加入/移出/改挂，保ID/旧refs/历史发生时归属。事务核源/目标项目及父Case、revision、外部痕迹；从未交接须有可信当前来源证明，未知旧Task不当作未交接。 |
| TC04 生命周期 | 八主状态沿既定枚举；不开放任意status PATCH或拖拽。明确从未交接且draft/ready可带原因终止；从未交接terminated带原因恢复为draft并核当前父级。不提供外部已停止替代动作。done的新需求只准备关联后续未提交稿，不复制交接/交付/验收/完成事实。 |
| TC05 准确来源 | 从Case准确决定准备未提交稿，明确主Case；当前Project约定默认可移除准确ref。保存核空间/来源/准确版，旧选择不静默换latest；来源/默认变化不覆文本。历史ref缺失/暂不可读保定位；不使用另一版正文。I03B接续正式Brief manifest，不另造全文账本。 |
| TC06 查询/历史 | 当前空间四指标按Task项计、当前查询另计；指标点击清冲突条件。列表/看板同查询，独立两页签偏好，搜索/来源/人员/状态/排序、完整年份日期。Task自身可读保详情，缺父级保原ID。Task过程完整同eventId查询/继续加载，C/P投影保事件发生时项目；浏览与偏好不改最近变化。 |
| TC07 UI与恢复 | 实施前亲自真实浏览器操作基准并记DOM/CSS映射；沿v13中心、三页签、主侧列、表单/过程阅读入口及蓝色默认亮。真实HTTP/SQLite保存、刷新/Host重开、局部错误、父级变化/冲突、每个UNKNOWN原操作独立保全和先查询回执。1440/1024/390亮暗/长文/键盘及共享C/P回归。 |
| TC08 交付 | 完整check/生产浏览器、固定完整候选非作者逐条矩阵/职责复用复核、真实产品图展示并获用户明确候选确认后PR、实际head/PR/main CI，结果/总账和工程回执。原FAIL保留，Mac采用另记。 |

允许本OpenSpec、必要shared/server/client Task/root/storage/HTTP/C/P消费者、tests与工程docs/覆盖索引。reference/provenance原字节、依赖/CI/SDK/设备不改。不安装或调用Pi/Semantica/模型/云/市场，不访问两台Mac。

使用现有同一SQLite、root_operations/短事务/CAS/Host actor和可靠HTTP/草稿/准确reader原语。Task专属服务拥有其来源/事件表，经受限根port改自身Task根；不另建状态或操作账本。schema加法升级保原根/事件/回执，不为旧Task补造交接证明、操作者或历史。

Brief全文/不可变版本为紧随I03B；真实交接/外部执行/停止/交付/验收为I04，W05需我处理和全局搜索为WH，真实知识/目标来源为KLOCAL/REFS。当前无消费者的数量/事实如实未接线；本地Task已知状态计数可准确为0，外部未知不能归零。后续消费者用同Task command，不以本次占位冒充已接通。
