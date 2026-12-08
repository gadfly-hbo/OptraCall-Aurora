# 工单30修订完整候选独立复验

2026-12-08 UTC。复核者 Codex /root/case_gsa_alignment_cold_review，独立于本包全部作者；未参与修复。仅对90c→65e受影响面重验并固定新完整文件集，源码/规格/冻结输入/证据只读，报告及临时输出仅在获准independent目录。旧报告不改写。

**结论：PASS，原两项发现均关闭，未发现新的actionable问题。本步产品截图门禁N/A继续成立。** 此结论限本步正式规格、冻结输入、覆盖与工程衔接，不能代替新候选后续实际Git/PR/CI、设备采用或产品验收。

## 完整身份与复验范围

- 新候选 `65ecfc93a1a629442d3d6dcedcf97f224e9d55eb`，基线 `3c5fa0914a853d1fc698d1dbfb5150e127b9344c`，旧受验候选 `90c57a26a506d39b19c993809d69aff997956028`。
- 新247文件清单 [reviewed-manifest-65ecfc9.json](reviewed-manifest-65ecfc9.json)，SHA256 `22cfc625b5be70cee30193f852638fb09e3baa032bcf0d69cf6cf26703770100`。独立逐项核路径、bytes、SHA256与工作树，精确匹配BASE→65e Git差异；实际HEAD为65e，无tracked脏改，原 `?? attachments/`仍保留。
- 90c→65e共18条文件差异。逐读README、资料包、三包验收/生成索引、Spec允许路径、scope脚本及result差异和新作者日志；归档原独立报告/日志/清单8文件与independent原件逐bytes相等。没有重新全产品审查，也没有按作者摘要跳过差异。
- 直接读Issue30最新评论，确认[7519836316](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/30#issuecomment-7519836316)补记README最小范围；Spec和scope只增加活动README允许路径，没有放开src/测试/旧冻结/SDK/设备等范围。

## 两项发现关闭

| 原发现 | 修正及独立检查 | 结论 |
| --- | --- | --- |
| P3：I04D/WH/REFS活跃验收残留旧活动模块 | I04D明确Case聚合原Task准确交付和无Case路径；WH沿MAIL/Case/提醒/往来承接H能力且不新建第二首页；REFS分开新主G/Case-S组织与选材、旧Project/独立战略仅准确历史只读，并保ref key/snapshot/operation原文。生成索引22/24/28同源，三包仍pending，依赖/证据未被伪改完成 | CLOSED |
| P2：README/资料包活动入口遗漏 | README区分新目标关系与生产旧关系实况，写明已交付I01/I02/I03/I06F/I04H和当前/cases、根404；已确认04与第一步授权及不实施产品/数据/I04D/两Mac边界一致。资料包把旧准备说明明确标历史，当前指针指CA/计划，不再让读者等待重批或重做骨架 | CLOSED |

README工具链说明只改善当前文档指引，未执行安装/设备动作；专业执行、知识核心、官方Pi1.4.0/Semantica0.7.0及未来真实产品截图门禁均未扩大或删除。

## 原矩阵沿用与不变证明

旧逐CA及Issue30六验收矩阵见原[90c报告](review-90c57a2.md)，随仓原字节副本位于 `openspec/changes/case-gsa-alignment/evidence/independent/90c57a2/`。这是明确候选映射，不把旧需修结论追写为当时PASS。

| 项目 | 65e复验结果 |
| --- | --- |
| CA01/13/18/19/24相关活动入口和三包完成条件 | 上述两项已关闭；旧矩阵所记合同本身不变 |
| 其余CA01–24合同、写权/closed/自办纠错、迁移和NA01–07 | 24行alignment要求逐结构相等；Spec仅允许路径一句增加README；transition/next-slice同字节。90c合同审查可沿用到65e |
| 原747来源/current与计数 | requirements全部逐结构相等（含source/line/body/历史状态/证据/责任/current）；sources相等；alignment仅Spec SHA同步。542/CPT38/KC48等独立计数/P40/S37去向没有重算 |
| 包依赖与状态 | 仅I04D/WH/REFS的acceptance改变；43包其他字段/依赖/状态/证据相等，无环且无活跃包依赖退役S |
| 冻结和旧来源 | `reference/ui/case-gsa-04/`全部202及manifest、旧原件/邮箱源无90c→65e差异；随仓检查再核202/153和106快照。旧报告已直接比对确认ZIP202原bytes；本次无输入漂移，可沿用该明确身份结果 |
| 生产与根规则 | src/tests/依赖锁/build/CI/启动器/coverage脚本/AGENTS/工程规范均无90c→65e差异；当前允许改动没有生产接线 |
| 失败与证据 | 原8文件归档逐bytes保留，包括两份原EOF空行日志；新格式FAIL原输出可读。作者未成功提交时的临时封装错误由result单列，未将无效临时清单当本次候选；本次实际247清单完全重验通过 |

## 实际命令与输出

见 [verification-65ecfc9.log](verification-65ecfc9.log)、[coverage-65ecfc9.log](coverage-65ecfc9.log)、[scope-65ecfc9.log](scope-65ecfc9.log)。

- 完整manifest/247路径/bytes/SHA核验及旧新ledger/合同/固定路径比较：exit0。
- `python3 scripts/check-v010-coverage.py --self-test`：exit0；747原来源、24CA、P40/S37、43无环包、106旧快照/202冻结文件通过，全部9组内存故障反例仍以预期原因被拒绝。未使用`--write`。
- `python3 openspec/changes/case-gsa-alignment/evidence/verify-scope.py`：exit0；当前本地Markdown链接4489、UTF-8、范围和有界公开模式检查通过。作者早一份原scope日志记录4488，原字节保留；本复验对最终247文件实跑为4489，不改原记录。
- `git diff --check BASE 65e -- .`仅明确排除冻结candidate树、author/diff-frozen-whitespace.log及归档90c的independent-probes.log/zip-and-format.log：exit0。后两份仅保原日志EOF空行，未修剪原证据或额外豁免活动文档/代码；无排除的旧格式FAIL仍保留。
- 新result新增的旧分支CI事实已直接GET核验：[48079155278](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48079155278)确为event=push、head_sha=90c完整SHA、completed/success；job147522141457(Node25)/147522141957(Node26)的check/audit均success，只有Node26浏览器success、Node25按配置skipped。它只对应90c，不替代65e或未来PR/main结果；未下载或重跑全产品套件，也未引用总测试数证明新方案落地。

## N/A与交付边界

本步产品截图N/A继续成立：本次只修非运行时活动说明/规划验收/范围校验与保全原证据；冻结202、生产代码/测试/构建/配置/输入及启动器都未变，reference代码仍无生产接线。90c的影响分析和N/A核定对这些明确不变项有效；未来TASK-ALIGN等可见产品切片仍须真实浏览器阅读04、独立实物复核、真实产品截图展示与明确候选确认后才开PR。

当前本地复核通过不表示正式库迁移、I04D、真实新UI/回归、模型/SDK/云/市场或两台Mac完成。没有打开业务库/运行服务/安装依赖/调用模型/操作GitHub写入；真实存量冲突仍UNKNOWN，未执行项仍NOT_RUN。新候选push/PR/headCI/mainCI及正式回执由PM在获准流程中据实完成，不能由旧90c CI预填。

本报告写毕停写。PM可读取本目录证据并按工程要求持久归档；若最终候选仅增加结果/进度/本报告原字节等证据，仍须固定新身份并核额外差异，不能拿本报告冒充未知新SHA复核。
