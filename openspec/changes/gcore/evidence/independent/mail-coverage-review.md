# MAIL 已交付状态同步：21行覆盖归属独立检查

2026-12-10，gcore_review，只读审查；本次未改coverage或任何源文件。本检查是既有工程证据/合同适配状态核定，不重新宣称运行全产品、设备采用或用户产品验收。

## 判定

**建议4行保持partial并补真实后续owner；其余17行可将current适配状态置delivered。** 原12组条目及其原status/evidence保原历史身份，不因current适配同步追改冻结源或原旧结论。

| 行 | current建议 | 剩余责任/理由 |
|---|---|---|
| CA02 | partial | GCORE、CASE-S。Case仅名称/稳定身份/责任/三状态/决定反馈摘要与逐轮结束、无G/S不阻塞工作已有工程基础；本行还明确要求G/S“可后补”，MAIL/CASE-TRANSFER并未实现主G及Case-S补关联。GCORE正在实现而未固定最终交付，CASE-S尚未交付，因此不把空G/S正常误记为后补整项已完成。 |
| P10-1 | partial | I04D。节点、共同约定、Task及历史Project只读的空态已承接，但“已接收成果”的真实空/有数据/缺件路径未交付。 |
| P10-2 | partial | I04D。现有原件/Brief/manual/Case记录的准确读取与缺失/不可读分态可沿已交付证据；真实交付准确对象、正文/缺件/缺版权限读取及详情预览范围仍不能从未接线占位证明。 |
| P10-3 | partial | I04D。已实现分区局部失败/未知不归零/局部读取不收正文的现有路径；成果分区仍明确not_implemented，尚不能证明真实交付分区失读时其他区域、计数与局部恢复。 |
| CA05 | delivered | TASK-ALIGN独立原事实已覆盖名称创建、无隐式Case/S、Host owner默认/显式null、稳定身份/CAS/原键及可空父整链；MAIL将其接到真信箱。这里不把S关联/改挂（CA07/CASE-S）或完整八状态所有未来交付消费者记完成。 |
| CA18 | delivered | 正好对应MAIL ML01–07：线程Task同源分类/去重/读取无写、默认入口和合法位置、真Task/Brief/manual、授权稿与原pending分离、原operation恢复及command/smoke URL；C2独立报告专门重核ACK丢失时序。 |
| B01-1、B01-2、B01-3、B01-4、B01-5 | delivered | I03B正文/建议章节/Markdown/准确refs，I04H保存-交接-采用事实，TASK-ALIGN可空父及原来源保全，CASE-TRANSFER Case约定准确ref，MAIL实际连续阅读与真编辑/准确旧版/稿；均有已交付生产消费者。 |
| B04-1、B04-2、B04-3、B04-4、B04-5 | delivered | 现有BriefSide/reader/compare/restore真实版本列表、actor/time/reason、分页、准确旧正文/refs、两版比较、旧版只回填稿及已知handoff/采用位置；I04H已补真实手工交接回链，MAIL准确v1交接与v2保存共存及UNKNOWN恢复已有独立证据。不是把尚未存在的市场/知识消费者冒称已接。 |
| E01-1、E01-2、E01-5、E03-4、E05-4 | delivered | I04H已交付单确认卡、空正文/不可读阻断及显式语义确认、提交内CAS/父级/选材重核、精确正文/选定文件清单/bytes下载、人工事实actual actor/evidence/双时间；TASK-ALIGN与CASE-TRANSFER/MAIL承接可空父/Case约定及真入口。该组条目是本地manual，不要求真实MARKET或I04D/A才能成立。 |

## 实际读取依据

- 当前`docs/v0.1.0-coverage.json`中21条行与各current字段；CA01–24正式增量。
- 原P v5 P10-1/2/3、B v7 B01/B04、E v8 E01/E03/E05对应原文。
- `openspec/changes/task-align/spec.md`、`evidence/independent/review-final-81a.md`与前后反例报告：CA05、无隐式父/S、owner default/null、可空父Brief/manual/原件和原operation实际检查。
- `openspec/changes/case-transfer/spec.md`、`result.md`与`evidence/independent/review.md`：XF06/CA13明确成果暂不可用，未实现不冒充0或完成；真实Case约定/节点/历史Project准确只读。
- `openspec/changes/cpt-i03-brief-versions/spec.md` BV06–08，以及当前`src/client/brief.tsx`实际BriefSide/准确reader/CompareDialog/RestoreDialog/handoff回链实现。
- `openspec/changes/cpt-i04h-manual-handoff/spec.md` H02–09与`evidence/independent/cfa7055/report.md`完整适用性/实际路径承接，不拿早期requirements-matrix里的“候选待交付”当最终完成或失败。
- `openspec/changes/mail/spec.md` ML01–09、`result.md`阶段历史、`evidence/independent/review-c1.md`及`evidence/c2/independent/review-c2.md`：当前保存/准确交接/采用、无Case及Case准确约定、真实稿/并发/unknown、partial未实现能力、C1失败与C2因果修复完整保留。

MAIL本地result/tasks仍保留“交付进行中/ML09未勾”阶段文字；最终PR37/#36回执与main CI的真实性由PM正在同步，不能由本检查替代。上述17条是已有合同/生产适配证据足以支持current状态的判断；正式标记delivered仍应同时链接MAIL实际PR37/最终回执，并保留4条partial的后续owner而不是为通过coverage校验删掉剩余合同。
