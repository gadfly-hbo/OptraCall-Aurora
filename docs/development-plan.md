# 前端＋后端整套开发计划

**独立端 GSA 第一阶段**　[开发计划 v0.1](gsa-phase1/development-v0.1/development-plan.md) 已于 2027-01-01 通过并正式冻结。[专题入口与批准范围](gsa-phase1/README.md) 记录产品方案、配套交互基准与实施顺序。计划归档完成后首批仅 T01–T03。

**独立端五入口 V1.2**　[冻结基准与覆盖范围](../openspec/changes/standalone-five-v12/spec.md) · [执行清单](../openspec/changes/standalone-five-v12/tasks.md)。首页、任务、日历、Case、知识；星图仍在 Case 内。已批准且未被覆盖的业务要求继续有效。界面按[现行 UI 基准](ui-baseline.md)核对，运行采用另核。

**独立端六单元 V1.1**　[冻结输入与覆盖关系](../openspec/changes/standalone-six-p3/spec.md) · [阶段验收](../openspec/changes/standalone-six-p3/tasks.md)。任务、Case、知识三入口，Case 下设目录与星图。P2 已合入，P3 获准，后续阶段保持原计划并按三入口回归。下方旧版记录按当时状态保留。

**0.1.0 工程候选（2026-12-14）。** KC6 经 [PR #101](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/101) 合入 a075982。见[版本说明](release-0.1.0.md)、[组合核验](../openspec/changes/release-candidate/source-matrix.md)和[工单 102](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/102)。台账展示拟合入的工程结果，实际状态以完整 SHA 和 main CI 回执为准。设备采用、用户产品验收、商业发布另计。以下日期进展与早期阶段状态按当时记录保留。

**KC6 本地候选（2026-12-13）。** BACKUP 经 [PR #99](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/99) 合入 3703908。[工单 100](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/100) 按[接收矩阵](../openspec/changes/knowledge-reliability/source-matrix.md)核对中断、恢复及有限领域试点。台账为拟合入状态，实际交付待合并与 main CI 回执。专业收益与发布另验。

**BACKUP 本地候选（2026-12-13）。** MARKET 经 [PR #97](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/97) 合入 1f35c07。[工单 98](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/98) 按[备份矩阵](../openspec/changes/workspace-backup/source-matrix.md)核对一致快照、原件、会话与恢复。台账为拟合入状态，实际交付待合并与 main CI 回执。KC6 和发布另验。

**MARKET 测试候选（2026-12-13）。** CLOUDMCP 经 [PR #95](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/95) 合入 568770f。[工单 96](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/96) 在私有 GitHub 仓按[市场责任](../openspec/changes/task-market/source-matrix.md)核对合成任务。工程状态待合并及 main CI 证实，备份、KC6 和 RELEASE 另验。

**CLOUDMCP 测试候选（2026-12-13）。** CLOUDK 经 [PR #93](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/93) 合入 932d9b2。[工单 94](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/94) 仅在隔离环境核对[云端只读责任](../openspec/changes/cloud-mcp/source-matrix.md)。候选记录待合并及 main CI 确认。市场、备份、KC6 和 RELEASE 分别验收。

**CLOUDK 测试候选（2026-12-13）。** CLOUD0 由 [PR #91](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/91) 合入 2396a4f。[工单 92](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/92) 使用同一隔离服务，按[逐项矩阵](../openspec/changes/cloud-knowledge/source-matrix.md)核对准确提供、主体授权、撤回、索引、原操作和同源提醒。限合成知识。外部只读 MCP/API、市场、备份、KC6 与 RELEASE 单独验收。

**CLOUD0 测试候选（2026-12-13）。** PIA 由 [PR #89](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/89) 合入 1ee3959。[工单 90](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/90) 按用户本轮另行授权接入独立隔离服务，只核合成账号、空间与凭据。按照[逐项责任](../openspec/changes/cloud-identity/source-matrix.md)保留后续云知识、MCP、市场、备份、KC6 和 RELEASE。阶段 3/4 连续执行例外不延伸至本包。候选台账为拟合入状态，须完成明确截图确认、合并和 main 实际 CI 后按工单认定交付。

**PIA 本地候选（2026-12-13）。** PI0 随 [PR #87](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/87) 合入 87ec153。[工单 88](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/88) 接入统一管理助手、原生对话、准确来源及原模块采用，见[逐项责任](../openspec/changes/management-assistant/source-matrix.md)。固定候选和交付按该单后续回执。云、市场、备份、KC6 与 RELEASE 另核。


**当前实施：** REFS已由[PR71](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/71)/main `19845ffdecfd50da583a3449c46b3a0b228b6bae`及[工单70最终7649447688](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/70#issuecomment-7649447688)结案；最终head/PR/main各两Node465核心、Node26正常246浏览器通过，原三P2/P3/REQUEST_CHANGES/FAIL/UNKNOWN保留。现按连续阶段3/4授权实施[WH工单72](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/72)，同源搜索/本人待处理/入口收口仅在研，不逐包等待。248共同归属仅按独立closure闭83+R02当前适配，BE04/07保partial、其余162逐行保后续；KLOCAL及SEM/KC5/PI0/PIA仍按原责任，不称整阶段或0.1完成，不操作两Mac。以下旧文字保历史身份。


**当前实施：** G本域已由[PR69](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/69)/main `b1306fb60ab870f6886442f90fa7ceabdd40955f`及[工单68最终7644658001](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/68#issuecomment-7644658001)结案；head/PR/main各两Node421核心、Node26正常222浏览器全通过，原RED/REQUEST_CHANGES/FAIL/UNKNOWN保留。现按连续阶段3/4授权实施[REFS工单70](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/70)，准确材料/跨域消费仅在研，当时以候选 04 为编码前走查对象，不逐包等待。G全消费者及KLOCAL仍partial，WH/OLOCAL和SEM/KC5/PI0/PIA沿原责任继续，不称整阶段/0.1完成，不操作两Mac。以下旧文字保历史身份。


**当前实施：** KC4已由[PR67](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/67)/main `b38d08db5b325606fea3ed7d94f35225789ecc2e`及[工单66最终7629407678](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/66#issuecomment-7629407678)结案；最终head/PR/main各两Node389核心、Node26正常194浏览器通过，原F1–F6/REQUEST_CHANGES/FAIL/UNKNOWN与日期勘误保留。现按连续第3/4步授权实施[工单68 G](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/68)，准确定义/实绩观察/目标管理判断仅在研，不逐包等待。KLOCAL仍partial，REFS/WH/OLOCAL及SEM/KC5/PI0/PIA沿原责任继续，不称整阶段或0.1完成，不操作两Mac。以下旧文字保历史身份。


**当前实施：** KC3已由[PR65](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/65)/main `79bde68165b2656c696cc832f26040fab271c849`及[工单64最终7623028366](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/64#issuecomment-7623028366)结案；最终head/PR/main各358核心、Node26正常全181浏览器通过，原P2/REQUEST_CHANGES/FAIL/UNKNOWN及本地浏览器模式限制保留。现按连续第3/4步授权实施[KC4工单66](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/66)，正式知识接收/准确映射/逐项回执尚在研，不等待逐包确认。KLOCAL仍partial，G/REFS/WH/OLOCAL及SEM/KC5/PI0/PIA沿原责任继续，不称整阶段或0.1完成，不操作两Mac。以下旧文字保历史身份。


**当前实施：** KC2已由[PR63](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/63)/main `f85df3ce5dd588680d8bb13c321f0e17be39b027`及[工单62最终7618464403](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/62#issuecomment-7618464403)结案，实际最终head/PR/main各326核心、Node26全173浏览器通过；原ac7取消1/UNKNOWN及冻结请求RED保留。现按连续第3/4步授权实施[KC3工单64](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/64)，安全读包与材料保存纵向切片尚在研，未正式知识接收/语义启用；不等待逐包确认。KLOCAL仍partial，KC4、G/REFS/WH/OLOCAL及SEM/KC5/PI0/PIA按原责任继续，不称整阶段或0.1完成，不操作两Mac。以下旧文字保历史身份。


**当前实施：** KC1已由 [PR61](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/61)/main `b7d5027a8287d37d1b938e6aca0fdebbea1cd2d2`及[工单60最终7616968207](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/60#issuecomment-7616968207)结案，实际最终head/PR/main各313核心、Node26全173浏览器通过；原两P2/REQUEST_CHANGES/RED保留。现按连续第3/4步授权实施 [KC2工单62](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/62)，形成可复算合成正常/反例交付物，尚未交付；不把包外并发/UNKNOWN情境当已运行接收器，不等待逐包确认。KLOCAL仍partial，KC3/4、G/REFS/WH/OLOCAL及SEM/KC5/PI0/PIA沿责任继续，不称整阶段或0.1完成，不操作两Mac。以下旧文字保历史身份。


**当前实施：** KLOCAL-M 已由 [PR59](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/59)/main `8427732de6516b76da7c1faf16bc323751bc3775`及[工单58最终7615289248](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/58#issuecomment-7615289248)结案，实际最终head/PR/main各297核心、Node26全173浏览器通过；原PR首轮MAIL取消1与UNKNOWN归因保留。现按连续第3/4步授权实施 [KC1工单60](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/60)，固定知识交付机器合同和纯验证原语，尚未交付；不等待逐包用户确认，完整非作者及适用实物证据仍执行。KLOCAL保持partial，KC2/3/4、G/REFS/WH/OLOCAL及SEM/KC5/PI0/PIA沿原责任继续，不称整阶段或0.1完成，不操作两Mac。以下旧阶段文字保历史身份。


**最新连续执行授权（2026-12-11）：** 用户已确认已展示的KLOCAL-A产品候选 `7f7c9b03bd792a715d14117c63c1ae36187c5534`，并明确要求按既定顺序持续完成第3步“本地知识与产品收口”和第4步“管理辅助与语义”，每包Git/PR/实际CI/合并后继续，全部完成两阶段后停住，不逐包暂停索取用户确认；[决定全文及精确回读](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/56#issuecomment-7612752473)。该决定仅覆盖两阶段逐候选等待，当时仍要求走查候选 04、展示真实产品截图、完成非作者复核及矩阵，并按正式工单、分支和 CI 流程执行，不伪称逐包用户已验收。KLOCAL-A已由[PR57](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/57)/main `39633eb536392ac15615564efc723bf18f433c8e`及[最终回执7613104866](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/56#issuecomment-7613104866)交付结案；现领取[KLOCAL-M工单58](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/58)落实知识比较/管理说明/归档停用/准确导出，KLOCAL仍partial，后续KC/G/REFS/WH/OLOCAL及SEM/KC5/PI0/PIA按责任继续；其余责任/禁止范围及既有产品方案不变。实际模型提供方/费用等确有缺失的必要决定按原规则聚焦处理；不自动进入真实云/市场/发布，不操作两Mac。以下旧“待确认/停止点”等文字保当时历史身份。

**当前实施（2026-12-11）：** KBASE已由PR55/main `ad985758004c0263d5dca1e50ea4418888a0158f`及[工单54最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/54#issuecomment-7610997309)交付并结案，实际head/PR/mainCI各262核心、Node26全站160浏览器通过；用户已确认明确3dc实物，旧FAIL保留。现按原第3步授权实施[KLOCAL-A工单56](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/56)，只接准确知识版/实际交付材料到知识稿，见[本包规格](../openspec/changes/klocal-accurate-sources/spec.md)。当前新切片仅在研，完整比较/管理说明/归档停用/影响/导出及Case-G/REFS/KC/WH/OLOCAL按原责任继续，不称全部KLOCAL/第3步/0.1完成。当时仍要求走查候选 04、完成非作者复核并在 PR 前确认明确候选的实物截图；两Mac不操作。以下旧阶段文字保历史身份。


**当前授权（2026-12-11）：** 用户确认Aurora消费受支持资产契约而不依赖三仓，三仓标准化商业化另属独立项目；见[讨论最终结论](discussions/2026-12-11-asset-consumption-boundary.md)。现按[工单51](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/51)先归档／复核／Git／实际CI／合并，完成后继续原计划第3步“本地知识与产品收口”，从KBASE另单实施；不重做已确认UI或已交付闭环，不扩张专业执行或提前接SDK。该阶段的 UI 走查对象为候选 04，PR 前明确候选截图门禁继续执行，原六包不暂停确认的例外不自动延伸。两Mac不操作。以下旧停止点／阶段文字保历史身份，实际本次完成以工单51回执为准。

**本轮交付与停止点：** 用户授权的 GCORE（PR39）→ CASE-S（PR41）→ SELF（PR43）→ STAR（PR45）→ I04D（PR47）→ I04A（PR49）已按各包范围完成产品工程交付；最后产品 main `8a9a0fda38dec46ce28773376825e99595b5de30` 的实际 head／PR／main CI 齐备，见[工单48产品回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/48#issuecomment-7595185180)和[I04A结果](../openspec/changes/cpt-i04a-acceptance/result.md)。现仅收尾同包静态台账／证据，完成后停住，不自动领取下一功能包。C09-2执行者轻筛、C14-2完整待处理由WH继续，T06-6通用后续Task旧要求选择由REFS继续；Pi／知识／云／市场／发布仍按后续责任，不把本轮交付当整个0.1.0完成。两台Mac未操作。以下此前阶段文字保历史身份，最新工程关闭及静态收尾CI以[工单48](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/48)最终回执为准。

**2026-12-10 历史授权：** MAIL 已由 PR37/main `e3b8972c8b7f18fe6265f32a5ac5e805615f513d`及[工单36最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/36#issuecomment-7554482290)交付。用户明确要求顺序完成 GCORE → CASE-S → SELF／STAR → I04D → I04A，每包复核、Git／PR／实际CI／合并后继续，完成阶段1和2后停住，中途不暂停要求用户确认。该明确决定仅覆盖本轮六包的逐候选用户确认，当时仍要求实施前用真实浏览器走查候选 04、提供真实产品截图和完整候选非作者复核，不伪称用户已验收产品。GCORE 已由 PR39/main `4725e91163aea87f1fcb40ca6d1743cd68791445`及[工单38最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/38#issuecomment-7583274827)交付；CASE-S 已由 PR41/main `d8eed1d30d8772d6a97582ad4cf6f6fb1f4aeb28`及[工单40最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/40#issuecomment-7585404808)交付；SELF 已由 PR43/main `489e30bdef1bab15539a5a6da80374ef3c7e18b0`及[工单42最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/42#issuecomment-7587137391)交付；STAR 已由 PR45/main `c84a67b49124183d7ec878f88dd2346f1bbf422e`及工单44最终回执7589353702交付；I04D 已由 PR47/main `f53493acd4433400051f6bce529673588a6e635f`及[工单46最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/46#issuecomment-7592136674)交付；当前 I04A 工单48（本轮最后一包，完成工程交付后停住）；两台Mac不操作。以下旧阶段文字保历史身份。


**MAIL当前执行覆盖：** CASE-TRANSFER已由PR35/main `dac83492675b88c4ca828d0b7b4f2dba7d0ebbf1`及工单34最终回执7537618892交付；用户明确继续[MAIL工单36](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/36)，按[ML01–09](../openspec/changes/mail/spec.md)接新信箱与现有Task/Brief/manual、Case总览及设备偏好。完整G/S/SELF/STAR/I04D/A及两Mac不在本包；真实产品截图和交付以工单36为准。下列原阶段文字保历史身份。

开发前准备基线 v0.1 · 2026-12-05。本文编排已确认方案，不把后续实施标作完成。完整原件见[参考索引](reference-index.md)。

**2026-12-08 历史记录：** 已确认[候选 04 及 Case／GSA 正式增量](ui-baseline.md#固定输入与优先关系)，用户授权先做[工单30正式合同／覆盖与工程衔接](../openspec/changes/case-gsa-alignment/spec.md)。生产改造／真实产品回归和截图、I04D及两台Mac不在本步执行。已交付I01、I02A/B/C、I03T/B、I06F、I04H继续保原证据；I04H以[最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/24#issuecomment-7499523462)为准，不依旧领取文字重做。

**持续施工入口：** [新总计划](v0.1.0-execution-plan.md)、[完整逐项索引](v0.1.0-task-index.md)、[下一TASK-ALIGN包验收](../openspec/changes/case-gsa-alignment/next-slice.md)。先SPEC-ALIGN → TASK-ALIGN／CASE-TRANSFER → MAIL；GCORE／CASE-S／SELF／STAR与新链稳定后的I04D／A按真实依赖推进，知识／权限早期持续落实。原五步保持工程阶段框架，具体活动依赖以下述增量及总账为准。

## 已确认方案覆盖

| 分域 | 依据 | 实施范围 |
| --- | --- | --- |
| 产品与交互 | 产品 v0.5、112 主模块清单、12 正式 Spec、[当前 UI 基准及增量](ui-baseline.md)＋[品牌增量](brand-visual-delta.md) | 原W/H/C/P/T/B/E/A/S/G/K/O的542条保源；CA逐项覆盖P／独立战略退役与Case／Task／G／Case-S，同源组件／API接线仍待实施 |
| 本地管理核心 | CPT38：DM20＋SB18 | 沿已有单SQLite／领域写权／CAS／准确引用／UNKNOWN，演进Case／Task／Goal及Case-S；旧Project历史保全，Task可无Case |
| 知识生产／应用解耦 | 已确认 v0.1 方案 | 外部生产，本地接收治理，选定发布到云；职责和权威独立 |
| 知识交付 | KC01–KC48 正式 Spec | `knowledge-delivery/0.1.0`、JSON Schema 2020-12、来源／版本／接收／冲突合同；真实 Schema 和导入器待实现 |
| Pi 管理辅助 | 统一接入规则 IN01–07、A43、CPT I05 | 官方 Pi 1.10.0，统一 Runtime／native 历史、真实 owner/profile，不把 Task 等同会话 |
| Semantica | SM01–SM11 与 RU20 | 官方 0.7.0 保留，派生图／检索／约束按实际范围接入，不能以六查询旧接缝定义组件能力上限 |
| 精选复用／删减 | RU20、FE15／BE15／EN10、R15、路径1 | 保留可用原语，抽离适配，重建权威模型与页面；旧专业执行链不进入新版运行 |
| 云知识与外部协作 | K80／O44／E65、CPT／KC | 发布副本、授权撤回、只读 MCP、可靠操作；manual 路径先通，真实云和市场另核 |

## 五步施工与依赖

| 顺序 | 交付及完成条件 | 当前状态 |
| --- | --- | --- |
| 1 文档与规则 | 本资料包确认、入新远端，建立统一规则及新仓来源索引 | 已完成，原包与确认状态已入main，见确认记录 |
| 2 新产品骨架 | 新目录、依赖／锁、检查入口、空数据 workspace／SQLite、前后端连接及独立持久数据位置 | 已交付；[工单1](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/1)与[骨架任务](../openspec/changes/engineering-skeleton/tasks.md)；云环境已创建验证，双Mac及启动器见已结案[工单3](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/3) |
| 3 白名单复用 | 逐候选记录来源、改造、依赖、适用验证及移入结果；不整搬旧 App／业务 Store | I01根模型及BE02机制适配已实施、非作者复验PASS；实际Git/CI交付见[工单6](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/6)、[I01任务](../openspec/changes/cpt-i01-root-models/tasks.md)与[复用回执](../openspec/changes/cpt-i01-root-models/reuse.md)；其他候选仍按后续切片 |
| 4 真实 manual 管理闭环 | 独立Task或Case→Task → Brief → manual外发 → 交付 → 验收，真实保存／重开／错误／权限 | 首个[I02-A C/P轻管理切片](../openspec/changes/cpt-i02-case-project/tasks.md)实现/非作者复核及用户实物截图确认完成；实际Git／CI交付和结案见[工单8](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/8)。原I02B/C、Task／Brief／manual交接已分别交付；完整交付／验收及新关系／新UI尚未完成 |
| 5 扩展接线与完整验收 | 统一 Pi、云知识、真实市场及其余模块，按 Spec 逐项接线和验收 | 未实施 |

阶段 4 依赖 CPT I01–I04、必要的 I06 共享文件和 I07 界面；不等待真实市场才能通过 manual 路径，也不能把 manual 当完整市场验收。阶段 5 的知识能力包括 KC-I01–KC-I06，不意味着需等到最后才设计知识接缝；早期数据库／文件／权限设计必须保留其准确版本边界。

具体 CPT I01–I08 与 KC-I01–I06 任务原文均在包内，保留其当时「未实施（方案已确认）」历史身份。当前Aurora实施从上述I01任务开始单独追踪，后续仍未完成。前端和后端按纵向可运行切片交付，不先写完全部页面再接数据。

## 技术边界与待展开设计

本地为 React／TypeScript＋Node／TypeScript 模块化核心；一份新版 SQLite 正式账本＋不可变文件内容。UI／Pi／API 经同一 command／领域权限入口，读投影同源；外部执行、Pi native 会话、知识正式版本、云发布副本、Semantica 派生索引各有权威。云端只持获准发布内容，不复制整个本地管理库。

本轮工具链和workspace/只读API基础见[工程底座](engineering-foundation.md)；首批业务切片继续展开DDL/索引、Command/DTO、生产组件映射、可靠文件/队列/备份恢复、新owner/profile、云存储/鉴权/发布撤回及真实市场协议。Node最低 **≥25**，本轮首选26.14.0 LTS；旧构建/检查经验作为来源，实际新锁/新检查与平台证据分别记录，不继承旧PASS。

Pi 1.10.0／Semantica 0.7.0 的官方精确基线按工程规则继承；Python 旧 macOS arm64 锁不能证明 Linux 云环境可用。新仓初次采用必须核实际官方来源和平台闭包。云供应商、真实试点、最终生产接口及精确视觉令牌仍待对应阶段落实，不用这些工作重开既有产品批准。

## 完成标准

每个切片按正式 Spec、冻结输入、实际生产路径、适用测试与非作者复核交付，UI 按适用截图确认门禁。单独记录规格确认、原型验收、旧测试观察、新工程验证、CI、设备采用及用户产品验收。旧版的 PASS、局部测试、文档 DONE 或 ZIP hash 均不能代替新产品完成证明。

2026-12-06合并前历史进展（保留，以下最新阶段已推进）：I03T产品候选dfeb326已完成作者与冷上下文非作者105核心/41生产浏览器及实物对照，真实分支CI通过，当前待本chat明确候选截图确认后PR/实际PR和mainCI交付；总账仍pending。下一[ I03B说明书工单19](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/19)只读准备，沿既定B40方案，不改冻结输入或提前声明Brief/E消费者完成。Mac未操作。

2026-12-06最新工程阶段：I03T确认候选ec26259（产品dfeb326）经[PR20](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/20)合并main `15cdee3725201da623d213d14e270822f9e232d6`，PR CI47607641105与main push CI47607907087精确SHA/实际jobs均success；[工单17结案回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/17#issuecomment-7451525160)已回读并closed。I03B工单19领取7451545576，正开发草稿/不可变保存版/准确选材/全文和历史恢复；B40未来K/A/E消费者及整个0.1.0仍未完成。Mac未操作。


2026-12-07 最新阶段：I03B经[PR22](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/22)交付，main `5fbfb80d80fbd08a97c708a4f49e44571088244d`；PR CI47806802662/main push CI47807479044精确SHA与实际Node25/26步骤成功（核心各121、Node26浏览器62），[结案回执7480250941](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/19#issuecomment-7480250941)已回读，Issue19 closed/completed。前文“待确认/待PR”保留当时历史身份。用户随后明确“继续I06F”，现领取[工单21](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/21#issuecomment-7483691916)，共享不可变内容/文件按原计划实施；尚未交付I06F或I04。B40真实K/PIA/I04消费者仍partial，不能以本地Brief交付称全B40或整个产品完成。两台Mac未操作。


2026-12-07 实际交付同步（I04H准备时回读）：I06F已由[PR23](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/23)squash至main `fd832fe73cd5baf56550d30faf14242fb1a52300`，Issue21 closed/completed；实际head CI47842150057、PR CI47843013788、main push CI47843925584双Node25/26各141/Node26浏览器62及audit0均通过。[最终工程回执7485516593](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/21#issuecomment-7485516593)已原文回读。上文待PR/待交付是当时历史，不删除原FAIL。本轮已按用户“继续I04H”领取[Issue24](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/24#issuecomment-7485909624)，在fd832fe上实现真实manual交接；候选、完整非作者、UI截图确认与Git/CI按该单结果分别报告，当前不宣称I04H已交付或整产品完成。两台Mac未操作。
