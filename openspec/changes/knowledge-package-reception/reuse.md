# 来源与复用

基线main79，沿已确认RU/FE/BE/EN白名单及provenance先核可达性；当前直接复用的是已验证Aurora实际代码，未假定可访问Mac旧源。

|实际来源|接缝与本包复用|差异/限制|
|---|---|---|
|shared/knowledge-delivery-contracts及server/knowledge-delivery-validation|固定KC1 schema/JCS/严格JSON/FP与接收端DTO|机器schema不改；早期未消费接收DTO不足准确表达坏项时只作必要有记录增量|
|server/knowledge-package-reader/transport/materials + KC2实际包|离线安全读、真实字节/准确依赖、材料与原操作|不把材料已收当知识已确认；不复写原executed=false情境|
|server/knowledge.ts/knowledge-sources.ts|同一确认/CAS/no-op/不可变版本、准确来源Port|增加准确package来源与原子映射，不复制Store；原普通轻接收保持|
|server/content-commands/content-files/reliable-operations|唯一原件+SQLite+root_operations、可靠原请求/UNKNOWN|必要意图/映射表仍同库；不造第二账本或全局Runtime|
|client知识form/reader/比较/导出/Dialog/Markdown/草稿|真实生产入口与蓝色主题/窄屏/键盘|须编码前实读04和现main、按实际纵向差异接线，不搬旧App|

旧DomainReferenceStore同版补正文/合并路由与KC48相反，不能迁入。旧业务Store/嵌套JSON、专业分析消费者/旧Task兼容均不进入。Pi1.4.0/Semantica0.7.0未提前接线；普通读取与保存不强模型或三仓。尚未实现/验证本包，不将既有PASS代新增真实验收。
