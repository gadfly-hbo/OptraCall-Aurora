# 退役测试与新合同映射

原main42aeb8e的178项核心检查和75项浏览器结果保留为原阶段事实。本包第一次完整核心回归182项中53项FAIL（含当时新增4项），原因包括schema升级和已明确退役的Project写入前提；后续替换源于CA10–13/15–17及XF01–08，不通过跳过／空断言换绿。原日志固定在本包结果索引；测试或定位器错误不冒充产品RED。

| 原覆盖 | 本包保留／替代入口与反例 |
| --- | --- |
| PC01–05 Project节点／约定版本、同键、no-op、旧轮CAS、闭父事实、更正理由、事件回滚、丢COMMIT ACK、SQL不可变 | `project-records.test.ts`的原确定性断言转向Case planning（XF02/03）；仍测原准确版、独立版本、闭Case新工作拒绝与事实收尾，SQL表改为新权威表。 |
| PC06 v4迁移及独立Project父分区 | `case-transfer.test.ts`精确v10原行/原回执/文件/同名多来源；固定合成v10行投影到schema2–9 DDL后逐原列、ID、JSON比较（历史新增默认列单列），另有原schema1–9/旧v3/v5迁移测试。这里不声称历史v2–9真实Host生成了这些投影。Project只读不再以当前父分区作为新计划资格。 |
| I01根模型、编号、owner、父资格与跨空间约束 | Case/独立Task/Case直属Task保留真实命令；需要Project外键行的SQL独立约束测试使用明确`historicalProject`原行夹具，不启用生产legacy模式。新增Project create/rename/update/close/reopen/node/agreement/organize全部拒绝且无事件/回执副作用。原创建/约定/Task同键回执用真实旧Host固定夹具核对。 |
| TC03组织及历史归属／TC05/BV07约定版本 | 当前写入使用Case准确约定；新组织命令改测PROJECT_RETIRED且无变化。旧Task.project_id、旧Project准确ref/Brief/manifests/handoff/JSON保持原值。决定版本、缺版/越权、来源不可用、属性/Lifecycle/CAS/回滚/UNKNOWN保留。 |
| NA05 schema9→10动态旧Project构造 | 改为固定旧Host v10合成行在精确schema9上的投影，带原Project、私有draft、准确旧约定、manual事实和二进制原件。原Task表重建中断回滚、所有旧行/文件不变、恶意schema只读拒绝仍保留；最后目标schema改11，历史签名仍验证原版本。 |
| I02 HTTP C/P CRUD／PC HTTP | Case CRUD/关闭/重开/无级联/事件回滚/Origin/媒体/体积/actor保护保留；节点/约定HTTP转Case URL authority，测伪path作用域、准确历史、原operation和Host重开；新Project HTTP409。 |
| 浏览器Project活跃目录/创建/编辑/关闭/归属、源变化表单 | 保留Case列表/卡片优先级与最近变化、重复Case身份、Task同查询列表/看板；历史Project只读真UI核原范围/责任/日期/轮次/关闭事实、原准确reader，断言无写按钮。Task创建不选Project、不继承Project责任，原Project ID深链只作明确历史来源查询。 |
| 浏览器I02C九组恢复/交互 | 逐组转Case planning：保存/重开/旧版/保稿/闭父事实、分区读取失败、丢ACK跨导航、CAS人工比较并仅合并明确编辑、双窗口原键跨轮次、存储失败零POST/长文/明暗/窄屏/键盘、早到receipt/迟到完整read、节点事实弹窗、最新节点结束提示。原单击完成改成04已确认事实弹窗，不伪称旧交互仍有效。 |
| 根/版本升级固定schema期望与空表清单 | 最终schema11及新增表；原schema1–10构造/签名/固定备份schema10不改成11。保留空业务、外来/损坏/sidecar/符号链接拒绝。 |

TDD新增Case能力和Project退役存在真实产品RED；Case准确ref未接线的INVALID_INPUT为第二个真实RED。后续fixture原列/对象prototype、等待加载、drawer按钮、Task/Brief源位置、handoff列表摘要与准确详情混用等是测试工具问题，保留失败，不列作产品缺陷。浏览器整套回归检出的通用INVALID_INPUT提示误删属于本包回归，已恢复原文并重验无效时间保稿/零POST。

fixture仅合成数据；历史35表58行1个二进制原件来自修改前实际Aurora Host。`historicalProject`只供独立SQL约束测试的明确原行插入，生产代码没有开启旧写入的开关或隐式代理。

## 独立复核新增反例

冷复核基于初始71文件候选，发现R1（Project根pending挂载重序列化原JSON）、R2（Case迟到成功ACK删除另一窗口较新普通稿／UNKNOWN恢复覆盖新稿）、R3（1024规划区未按04在1100px内堆叠）。独立原复现与不通过报告保留，作者也固化真实RED：`review-root-pending-red-valid.log`、`review-r2-r3-red.log`。

修正R1根Project挂载及原结果查询无写本地包装；顺带核Task组织pending读取不重序列化，仅GET原回执。记录级Project恢复也只读显示原输入，不残留写表单自动动作。R2沿现TaskForm编辑器归属，Case普通稿加editorId，成功只清原请求拥有的槽，UNKNOWN挂载/失败不写ordinary；已核未提交的原pending转回自己的普通稿，不覆盖其他编辑器较新稿。R3在≤1100px规划区改单列，并以真实1024布局坐标断言及新图核对。新增永久浏览器反例保护原格式/未知字段、零POST、坏稿、两个双窗口时序和1024布局；初始通过不冒充修复候选通过。

R4补充成功回执分支：退役Project根／记录查询到原COMMITTED结果后，也不得删除另一窗口的普通稿。独立probe及作者record/root两个子用例均真实复现；`review-r4-red.log`保留。修正为Project记录仅清稳定待核槽，普通稿保留；根Project亦保普通槽，仅旧式未分槽base原包装仍逐字节等于挂载时原文时清该已完成入口。合成旧operation仅在迁移前为此HTTP恢复测试绑定当前合成Host actor并恢复原触发器；不把该变体冒作35表58行原夹具保全样本，生产无任何actor改写开关。`review-r4-green.log`包括原轮次/创建恢复及R2保稿共9项PASS，0skip。
