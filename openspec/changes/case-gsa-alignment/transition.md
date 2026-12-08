# 既有 Aurora 工程与数据承接合同

对应CA05–17／24。只制定方案，不打开业务库或执行转换。**既有Aurora SQLite／内容的有界演进与“不迁旧OptraCall JSON／Task／会话”分别处理。** 当前schema9的Task、Brief、事件和handoff都含非空Case／复合FK，不能只改tasks一列。

| 当前身份／机制 | 后续承接 | 保全与验证 |
| --- | --- | --- |
| workspace、root ID／编号、创建人、revision、CAS／root_operations | 保原身份和可靠操作权威；新增关系约束／事件资格 | schema精确预检、短事务、幂等／同键异请求拒绝、UNKNOWN查原结果。禁止按当前模型改写旧operation请求digest／result JSON。 |
| Task非空且冻结case_id、可选project_id | Case可空；允许可核独立Task显式首次关联；旧project_id成为历史来源，不作新组织层 | 全链调整DTO、DDL／FK／trigger、事件／history和parent ports；保Task owner／Brief／要求／发生时语境。有痕／未知不任意改挂。 |
| Project范围／预期／owner／日期／Case／结束轮次 | 逐记录来源映射到Case上下文或相关Task，不盲覆盖Case当前属性 | 固定旧记录原文／准确版。多Project差异保来源分组；关闭Project不关闭Case，不改Task责任或恢复外部执行。 |
| Project milestone／agreement及版本／usage | Case子记录、来源ID映射和新Case准确reader；新增Case约定ref类型 | 旧ID／版／ref key／bytes不改写；多份约定并存可辨，节点同名不去重。新引用用新身份，历史引用仍由旧reader精确读取。 |
| Brief docs／drafts／versions、Task事件、handoff／fact／request | 有无Case均可沿原服务；新增父资格和可空事件支持 | 旧snapshot JSON、准确refs、提供范围、原采用／往来轮次保持原身份，不能按新Case/S“补全”。草稿与UNKNOWN原请求均保全，授权勾选不恢复。 |
| I06F contents、payload／bytes／hash、intent／operation／resume | 直接复用workspace级内容机制 | 不搬payload／换hash，不清理未明intent／临时原件；已发布未关联内容按原operation核，不换键重做。文件元数据不代可读正文。 |
| 旧Case记录、关闭／恢复、历史查询 | 继续原权威，补节点／约定／新关系读投影 | 决定／反馈／摘要的ID、准确内容版、轮次和事实人员／双时间不变；原读者／父级资格分别核。 |

实施时先生成可审阅清单：schema／workspace／代码／构建身份；各类根及子记录数量和ID；Task主Case与旧Project；节点／约定版／usage；Brief／准确refs／handoff／协作；历史事件／operation及未明请求；内容manifest与文件bytes／hash；每条旧→新映射、冲突及未决原因。只用合成或明确获准的Aurora副本，不从Mac取库或旧仓业务数据。

顺序：只读精确预检和可恢复固定副本 → 保存原件／历史清单 → 建新组织／映射与双reader → 迁移并验证关联/FK/索引/请求回执 → command／HTTP／最小真UI消费者适配 → 新写切换前验收。每次提交内重核Task／父Case／S及外部痕迹，异步读取bytes后再次核资格。存量未知就列未知，不能以空合成库推导真实库零冲突。

转换副本至少覆盖：老schema有效样例升级、无Case新工作、首次关联、已有交接／未知来源拒绝、旧准确Project约定及Brief／handoff读取、新Case约定和旧版共存、多个不同Project约定／范围冲突、SQL／文件失败、升级中断、COMMIT未明、并发和失读。比较前后固定行／原JSON／内容摘要与操作结果，不只比较总行数；失败不产生半根或丢回执。

回退：未切新写的候选副本可停用，保原副本和失败证据；切换后已有新工作时，停止受影响写入、保全新旧库／文件／全部新增回执，验证兼容恢复或前向修正。旧Host可能拒绝新schema，源码回退不等于数据回退；禁止旧快照覆盖新数据、强删侧文件、重发外部动作或复活云授权。I06F不是完整一致备份恢复，本次转换使用的备份／恢复方法须先具体验证，不等最终BACKUP包才保护数据。

只有清点发现真实无法无损归并的责任／范围／约定取舍时，提交具体记录、候选映射与影响请用户决定。通用ID映射、兼容reader、事务／索引和非破坏迁移由工程自主完成，不将技术工作转为用户逐项录入。
