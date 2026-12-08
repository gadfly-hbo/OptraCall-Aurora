# 工单30完整候选独立复核

2026-12-08 UTC。复核者 Codex /root/case_gsa_alignment_cold_review；未参与任何本包实现，使用未继承作者会话历史的聚焦上下文。源码、规格、测试、冻结输入只读；仅写 `/workspace/artifacts/aurora-alignment-step1/independent/`。本报告固定旧候选，后续修复不能追改本结论。

## 候选与验收依据

- 候选 `90c57a26a506d39b19c993809d69aff997956028`；基线 `3c5fa0914a853d1fc698d1dbfb5150e127b9344c`；分支 `codex/case-gsa-alignment-spec`。
- 完整差异234文件清单已逐文件核bytes及SHA256，路径集与基线→候选Git差异精确相等；清单副本 [reviewed-candidate-manifest.json](reviewed-candidate-manifest.json)，SHA256 `283df494ca3038d0708d8d6f8ccf2e99144088ff3f941ed31977cca3e01a63ac`。实读HEAD同候选，无tracked脏改，原 `?? attachments/`保留。
- 先读根AGENTS与工程规范，直接读取[Issue30正文和领取](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/30)；再从冻结AD01–08、CT01–24、SG01–16、LC01–07及未覆盖原合同导出预期，核[04确认回执7518576544](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/29#issuecomment-7518576544)。未把作者摘要当独立预期。
- 已完整读CA01–24、写权/closed表、transition、next-slice、tasks/result，两份Python脚本与活动文档差异/总计划；逐行读P40/S37来源和current，机械核其余747来源/current结构并对C/T/B/G/CPT/IN/KC/复用的受影响合同抽查。冻结JS仅核身份、来源和非生产接线，不重做已确认Demo或全产品审查。
- 授权只到第一步正式增量/随仓输入/覆盖与工程衔接。生产代码/业务库转换/真实产品回归截图/I04D/SDK/模型/云/市场/两Mac均未执行，也未由本报告授予。

## 结论与发现

**需修：两项活动文档一致性问题。无运行时、数据、权限或模型费用阻断。** CA核心合同、固定输入和机械覆盖检查成立；当前候选不应以“所有活动指针统一”完成交付，待以下修正及受影响复核。Git推送/PR/真实CI/结案仍按实际后续步骤分别记录。

1. **P3：活跃pending包验收仍含旧活动模块。** `docs/v0.1.0-coverage.json:176` I04D仍写“Project成果”，`:197` WH仍写“生产根路由工作台”，`:248` REFS仍以“战略/知识、C/P、G/S”描述活动消费者，没有区分新Case-S与历史只读。生成索引22/24/28同步带入。CA01/18/19已明确Project和独立战略退役、信箱为首入及H能力分布，这些是后续可领取包的验收，不是已交付历史包；应把三包验收集中同步并重新生成索引，避免按旧描述恢复活跃Project/第二首页。已先消息作者；未替作者修改。
2. **P2：主入口同步遗漏。** 经root另行发现并由本复核者实读确认：未列入本候选的 `README.md:5/7/18/33` 仍标骨架初始化、Case→Project→Task、等待用户调整、无CRUD；`docs/DEVELOPMENT-PACKAGE.md:5` 的“当前指针”仍称开发方案待调整。它们是新读者的活动入口，与已确认04/当前第一步授权及已交付I04H事实冲突。需要在正式工单允许范围内最小更新当前指针，原准备阶段/冻结历史原文继续保留；README若纳入须显式补允许路径及完整候选清单。

## CA逐项矩阵（合同完备性，不是生产验收）

| CA | 独立预期和所核证据 | 本步结论 |
| --- | --- | --- |
| 01 | AD01/CT01，Case+知识双核心、P/独立战略活跃入口退役、A43命名空间保留；正式行19及current P/S去向 | 合同PASS；上述活动入口需修 |
| 02 | AD02/CT02，仅名称建Case、G/S可空、不暗建根，保稳定身份和历史；正式行20 | PASS |
| 03 | AD02/CT03，独立G、一个可选准确主G、CAS与不可读分态、无latest替代；正式行21/GCORE | PASS |
| 04 | AD03/CT04，Case-S稳定子ID、owner不可变、revision/准确内容版、停用留痕；正式行22 | PASS |
| 05 | AD04/CT05–06，正式Task无Case、合理owner/显式null、单一身份八状态；正式行23/NA01 | PASS |
| 06 | AD04/CT07/09，无痕首次唯一主Case/可选同CaseS、事务复核、保历史；正式行24/NA03–04 | PASS |
| 07 | CT08/18，S同主Case、组织不替代选材版、失配前后端拒绝；正式行25 | PASS |
| 08 | AD05/CT12，他Case只读同Task参考、增撤/去重、不是父级；正式行26及写权表 | PASS |
| 09 | CT09，handoff/执行者/协作/交付/请求/来源统一核迹，UNKNOWN不放行、不转嫁手工证明；正式行27 | PASS |
| 10 | AD08，原Project完整身份/责任/范围/结束/回执保全、无损映射；正式行28/transition | PASS；实际存量UNKNOWN |
| 11 | CT15/P05四行，Case节点稳定ID、人工事实/纠错/准确依据、日期不猜；正式行29 | PASS |
| 12 | CT16/P07四行，Case约定不可变版/可去选参考/仅实际引用者提醒，旧Project ref/key/reader保留；正式行30 | PASS |
| 13 | CT17/P06四行，原Task本地已接收准确交付/验收/状态分开、缺件分态；正式行31 | 合同PASS；I04D活动验收需修 |
| 14 | CT14保留边界，专用自办command限draft/ready无迹，done/事实/事件/operation原子，纠错回原准备态；正式行32 | PASS；未授予通用PATCH或外部停止/验收事实 |
| 15 | C14/P09/SB10，closed新工作禁入、原事实收尾允许、无父与不可读父分开；正式行33及写权表 | PASS |
| 16 | CT18/B/E/CPT，独立Task沿同Brief/文件/manual链，保存/交接/采用分开、原轮/原operation保全；正式行34/NA02/05/06 | PASS |
| 17 | 未覆盖B/KC/权利治理，bytes/hash/准确版/明确选材/CAS/UNKNOWN不放宽；正式行35 | PASS |
| 18 | MU01/CT，首入信箱/深链优先，同Task查询不写状态、同步command URL及smoke；正式行36 | 合同PASS；WH/README入口需修 |
| 19 | SG02/MU03/06/08，导航分工、保H能力和下钻、只刷新元数据/默认中文；正式行37 | 合同PASS；WH/REFS活动验收需修 |
| 20 | AD06–07/CT11/13，G准确定义版、同源S/Task去重、完成不等达成；正式行38 | PASS |
| 21 | SG03–16，只读显式关系、独立孤立对象、两端可读/失败分态/等价列表，无Pi/语义前置；正式行39 | PASS |
| 22 | LC01–07，收起偏好合并/失败、原生全屏/回退/Esc/迟到清理/不接管他方，视口主题焦点；正式行40 | PASS（后续实测目标） |
| 23 | 四原则/IN01–07，官方Pi1.4.0与Semantica0.7.0、同command/统一Runtime/候选入稿，无done语言旁路；正式行41 | PASS；未安装/调用 |
| 24 | 747来源和542等独立计数、P/S逐行current、旧证据不当新版完成、后续分层；正式行42/台账 | 机械PASS；活动入口/三包验收需修 |

## Issue30本步验收矩阵

| 验收 | 实际证据与差异 | 结论 |
| --- | --- | --- |
| 1 原字节04和继承输入 | 202文件/20,055,846 bytes逐项核；原候选153、交付manifest201全部匹配；与确认ZIP的精确202文件集及每个原bytes直接比较相等。HTML d99f83…、manifest8fb1ea…、ZIPf22236…匹配确认来源；AD/CT/SG/LC可读。旧源与原106快照/原邮箱输入不变；原迟到全屏FAIL仍原字节 | PASS |
| 2 正式最小合同 | CA01–24/写权矩阵/transition/NA逐项如上；不扩RBAC、模型、专业执行、全英文、批量接收正文或设备权限 | PASS |
| 3 原行保全/current/P/S/新覆盖 | 747原ID/正文/路径/行/责任/source_access保全；原I04H四行状态/证据按真实回执同步。P40/S37均逐行有有效CA/责任/status，原542不减法，CA24独立。不存在缺行/退役责任/依赖环 | 结构PASS；活动包验收措辞需修 |
| 4 I04H和依赖 | 直接读最终回执7499523462，main81122b8e…/PR25/26/原main FAIL及最终CI分别保留；I04H确实delivered。43包含历史S，GCORE无S，MAIL不等全I04A，I04D等新链但可与G/STAR并行，KBASE无Task/模型业务前置 | PASS |
| 5 下一包 | NA01–07明确空空间Task→Brief/文件/manual重启整链、S=null首次关联/有迹未知拒绝、旧snapshot/ref/operation保全；CASE-TRANSFER接节点/约定/历史只读，schema/内容映射及故障/回退先验 | PASS（仅定义，NOT_RUN） |
| 6 检查/完整复核/门禁 | 本目录原输出；UTF-8/4445当前本地链接/旧源hash/范围检查通过；现固定候选两项需修，修后需重核；本候选PR/headCI/mainCI尚未发生 | 待修复后复核；不得预记工程交付 |

## 命令和真实输出

- `git status --short` / `git rev-parse HEAD` / `git diff --name-only -z BASE CANDIDATE`及独立hash遍历：234精确路径/bytes/SHA一致，无tracked差异。见 [candidate.log](candidate.log)。
- `python3 scripts/check-v010-coverage.py --self-test`：exit0，747来源/542决定/CA24/P40/S37/43无环包/106旧快照/202新冻结输入通过；9组内存反例均因预期错误拒绝。见 [coverage.log](coverage.log)。未用`--write`。
- `python3 openspec/changes/case-gsa-alignment/evidence/verify-scope.py`：exit0，原747/四manual状态、运行时与旧输入不变、UTF-8/4445本地链接及有界公开扫描通过。见 [scope.log](scope.log)。扫描仅证明所列模式，无全域安全保证。
- 独立内存反例：删原EN10、GCORE↔CASE-S成环、CA24仅归已交付I04H、current重复owner、改P05-1原正文，均被拒绝；另独立核delivery201及固定路径集。见 [independent-probes.log](independent-probes.log)。没有改原ledger/规格/冻结字节。
- 直接只读ZIP比对202及格式检查见 [zip-and-format.log](zip-and-format.log)。复核者首次ZIP脚本错误地用README后缀匹配产生双匹配AssertionError；这是诊断脚本错误，原记录见 [zip-first-probe-fail.log](zip-first-probe-fail.log)，更正为已观察精确ZIP前缀后通过，未改候选制造通过。
- 原作者的coverage RED、范围脚本中文路径首次误判和原冻结三处尾空白FAIL均保留。活动内容`git diff --check`仅排除不可改写的冻结候选树及其原空白失败日志，exit0；未把全量旧FAIL改称PASS。

## N/A、未运行与证据边界

**本候选产品截图门禁N/A成立。** 独立比较基线/候选的src/tests/依赖锁/构建/CI/启动器/UI生产入口均无变化；新增可执行JS/HTML全部处于reference冻结树，没有生产导入/构建接线。Python只读检查和生成台账不影响产品可见行为。此判断基于完整影响分析，不仅基于文件扩展名；未来TASK-ALIGN及其他可见改造仍必须先真实浏览器阅读04、独立产品实物复核并在PR前展示真实截图取得明确候选确认。

本次不重跑169产品核心/生产浏览器，不安装依赖、不启动业务/SDK/模型/云、不访问两Mac，不打开业务库。读取schema只确认当前tasks/Brief/handoff/events的非空Case、复合FK与身份trigger确实存在，transition/下一包已要求全链迁移；不证明任何转换已经成功。旧operation digest/result和准确Project约定reader/ref/key/snapshot明确保持，不以代码回退等于数据回退。实际业务存量/冲突、未来平台/并发/性能/业务UI仍UNKNOWN/NOT_RUN。原Demo的FAIL/NOT_RUN保持原候选和模拟范围，本报告未改成产品PASS。

报告/输出位于PM已授权可读的独立目录；需由作者按工程证据要求持久接纳，再进入最终完整候选复核。本次GitHub操作仅GET读取，没有评论/发信/更改远端或Git。可用工具列表未提供`codex_app__update_running_summary`，已告知PM并继续允许的只读复核。

本报告写毕后停写，等待修复后的新完整候选再仅重验受影响面与完整文件身份；不把本结论自动延用到新SHA。
