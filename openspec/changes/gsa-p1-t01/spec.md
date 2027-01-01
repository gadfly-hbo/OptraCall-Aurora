# P1-1 · T01 入口、契约与对照样本

[工单 #337](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/337) 按 [#335 决定及冻结摘要](../../../docs/gsa-phase1/README.md)、[计划第 14 页及第十一章](../../../docs/gsa-phase1/development-v0.1/development-plan.md)、[产品方案第 1、3、11 页](../../../docs/gsa-phase1/v0.1/plan.md) 实施。本单只写本目录。交付 [实测对照](baseline.md) 和 [清单](tasks.md)。回退只撤本目录。未授权 T04 及以后。

## 从什么位置进入，哪次操作生效

- 首页未主动选中结果时，明确发送一次才开始本人讨论。组合输入、229、按住回车、仅检索或刷新均不得多发。慢查不替用户改选。保留显式打开、建独立任务、独立目标和原稿续办，模型不可用仍可快捷创建。不要按关键词推断授权或截断长意见建单。
- 在已有 Case 显式讨论时先取其当前版、所绑目标定义和已覆盖工作。保留原速记和单任务拆解。追加意图不能隐式新建案或改绑既有任务。关闭案只读。建议归属有歧义时集中询问。切换目标须重查权限与基线。
- 「确认讨论，生成初稿」只产生本人稿。「稍后提交」可恢复。「确认提交」才可能落正式对象，先预览影响并复验，拟外发另行确认，日历另核回执。前三单无正式提交能力，禁止改目标、策略、任务、说明书、日历、知识或发送。无新增模型调用入口。

## T02 单写本人草稿、迁移与恢复契约

Host 从当前工作空间、操作者和恢复代际定位本人，生成 draftId、时间和稳定 nodeId。代际来自 workspace-generation，原库空 token 也要精确区分。请求不指定本人。绑定起点、会话引用、目标案和版本基线，保存原始意图、约束、开放问题、状态和唯一当前头。首页可无案，案内须有案及版本。跨人、跨空间、旧代际读取不暴露存在性。

每次保存比较 expectedRevision，原子登记父版、作者类型、回合、快照、字段来源、手改与差异。过期请求不改头，保留本人可核的冲突内容。恢复历史新增修订。放弃后旧请求不得复活。损坏拒绝读取或写入，不初始化为空稿。重启后逐字回读。恢复备份以受检映射迁入新代际，旧会话无写资格。检查 core-storage、root-schema、backup-archive、backup-snapshot、workbuddy-personal-backup、共享版本常量和所有旧版入口。起始 schema 36，实施迁移前再核。保留历史档，旧程序不得写新库。先做隔离单元，未接全前不注册表、HTTP 或工具。

## T03 单写统一会话及来源接线

按工程 IN01–07。src/server/pi/port.ts Interface v3 管理子集，Pi 1.10.0。沿 pi/host.ts 注入的 management，由 Host 根据 workspaceId、actorId、kind、object、version、conversation 建立不透明 SessionRef。沿用配置快照、取消、用量、订阅、释放和原生证据。业务只存引用和决定，不自建 Runtime。sessionKey 不含 part，不能靠换 part 隔离，必须核对 Host 绑定的会话、主题和本人稿。

| 字段或入口 | 约束与消费者 |
| --- | --- |
| Topic.kind / object / version | 首页 workspace / 当前空间 / 1，案内 case / 当前案 / 读取修订。只在这两类允许新增 part=gsa。旧 plan、daily、writing 和历史 turn 保持。 |
| conversation / draftId | Host 建立绑定。草稿修订独立于对象 version、Thread.revision。切目标另派会话并留前序，只携重新核准内容。不得接受任意 record 或客户端自报绑定。 |
| Source.key / title / link / digest / level | 延用 shared/assistant.ts，区分 metadata、summary、excerpt、full、missing、denied、unavailable。仅传可见内容。读取记录另存来源版、已读范围、处理位置、用途、适用限制与衍生依赖，摘要不算全文。 |
| 业务、知识、材料、个人安排 | assistant-sources、assistant-policy、business-materials 按对象关系和授权组候选。语义补发现须回查。可见、交当前模型、进入任务、向外转交分开核验。不可读的安排不能解释为有空。 |
| 工具与状态 | 仅可按需调用 aurora_search_sources，以及 T02 接通后才可用的本人稿提案。工具以名称白名单选择。禁止落入通用工具集合。提案校验 draftId、expectedRevision、变更、来源键和操作资格。 |
| 失效 | 排除、撤权、模型或位置变化、取消、迟到均在读前、返回前、提案前重验。撤销派发资格，失权片段及衍生内容隔离，重建干净上下文。恢复只查状态，不自动推理。缺额度或处理许可不得调用。 |

Host 核授权、版本、用量与落盘。Agent 自主判断取材、追问、分工和纠错，不引入固定召回模板、步骤编排或独立语义服务。T03 改动须贯穿 shared/assistant、assistant-index、pi/assistant、collectSources、turnTools 与消费者，关闭主题能回原助手。T02 未稳定前仅隔离验证，不能向终端暴露新主题。
