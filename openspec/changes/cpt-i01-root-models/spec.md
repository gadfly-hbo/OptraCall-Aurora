# CPT-I01 新管理存储与根模型

2026-12-05；[工单 #6](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/6)。基线 `8873b36877a4c38d36382e3b818dd1d9b177540e`，分支 `codex/cpt-i01-root-models`，云端 Codex /root 独占实施。依据当前用户全面开发授权、工程规范、已确认 CPT38 I01 和 KC48；不重开批准方案。

| ID | 可观察结果与验收 |
| --- | --- |
| I01-S1 | schema v2 单 SQLite；全新空间业务表为空。仅识别且完整验证的 Aurora v1 可事务升级，稳定 workspace 原字节/身份保持；既有 v2 重开不写库。外来/坏库/高版本/非预期 schema、侧文件、symlink 保全拒绝。 |
| I01-S2 | Case/Project/Task 独立根表；系统 UUID 与按 workspace/type 唯一的 C/P/T 显示编号分离，重名合法。固定 workspace/id/编号/创建人/主Case；Project 必属 Case，Task 可直属 Case 或属同 Case Project；复合 FK、唯一约束和不可变触发器兜底，无正式删除接口。 |
| I01-S3 | 名称为普通创建唯一业务必填（Project/Task 另需明确 Case）；actor 来自 Host 内部可信组合，不从客户端数据取。owner 省略按 Project→Case→actor 继承，显式 null 保 null；手工姓名与本地身份有区别，无 executor 或模型前置。完整日期与状态枚举严格校验。 |
| I01-S4 | 每个根 revision 从1开始；名称编辑条件更新，过时返回冲突及当前基准，原输入不变；无变化不增 revision/事件。创建/改名/事件/编号/operation 同短事务，失败全部回滚；同 operation 同请求回原结果、异请求冲突，重开仍有效。COMMIT 未明隔离连接并保持 UNKNOWN，不自动重放。 |
| I01-S5 | 仅 Host 内部 typed command、读取和根事件接缝；显式 workspace、Host actor、按类型目标和准确 revision。父级状态在提交事务核验，新工作只在未结束父级下；Case/Project/Task 事件保发生时 Case/Project。HTTP仍仅health/workspace，根404；health如实报schema2和未接线组件。 |
| I01-S6 | 保存重开、v1升级/失败保全、跨空间/Case、固定归属、并发、rollback/幂等、真实Host组合路径及已有完整check/build/smoke/audit；固定完整候选非作者复核，四原则与UI影响核定，适用PR/head/main CI。 |

根字段：Case背景/预期/owner/优先级/三状态/轮次；Project范围/预期交付/owner/完整日期/两状态；Task摘要/用途/owner/日期/优先级/八状态。初始为active/active/draft；本单仅创建与名称CAS，不提供状态PATCH、组织移动、Brief、结束重开、交接或验收。尚未有 Brief 的 Task 是内部存储接缝，不能冒充I03的完整Task创建。无不可变内容版本表，不把根revision当Brief/知识内容版；不建立泛型JSON账本或latest引用。

允许修改：server存储/管理领域/Host组合、shared必要合同、client健康解析、tests、docs工程进度与本目录。reference/provenance/冻结v13只读；无依赖升级、Pi/Semantica安装、模型/云/市场调用、Mac访问或采用。

UI影响分析：不新增/修改DOM、HTML、CSS、导航、业务HTTP入口，React接缝不变；只新增内部存储能力和health schema号。无可见产品影响，截图门禁预判不适用，最终由非作者核定。I02/I03开始绑定UI的切片前仍须本人真实浏览器阅读v13及生产映射。

四原则：Host提供本地存储、actor和短事务；不编排Agent方法、不建Runtime；无SDK调用，不重复SDK能力；机器ID由工程生成，不要求用户填写。I06一致备份/恢复尚未实现；升级后旧schema1代码拒绝schema2，代码回退不回滚数据，保留库而不删除或覆盖。
