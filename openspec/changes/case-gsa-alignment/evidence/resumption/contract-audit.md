# 恢复方案评估：产品合同差异审计

2026-12-08。只读核对生产仓库 `main 3c5fa0914a853d1fc698d1dbfb5150e127b9344c` 与仓外已确认 02／03／04 输入。按父任务给定事实，候选04已由 Issue29 `issuecomment-7518576544` 确认；交付文档中“待确认”是确认前阶段记录。未改仓库、正式 Spec、Schema、服务、GitHub、SDK 或设备，未恢复生产实施／I04D。本文仅为评估。

**结论：需要调整正式合同、覆盖映射与施工依赖；无需重新确认已选产品关系或 UI。** 现有 Task 独立根仍有非空固定 Case，现有 Project 节点／约定已经持久化。因此“删除两个导航＋换外壳”不足以接入新方案。应新增 Aurora 增量合同覆盖原条款，保留 12 份原 Spec 和冻结输入原字节；先补关系、写权和存量保全，再安排获准的生产切片。

## 判断依据与当前记录缺口

| 依据 | 已确定内容／需要同步的记录 |
| --- | --- |
| [AD01–08](/workspace/artifacts/aurora-case-gsa-02/accepted-decision.md:11)、[CT01–24](/workspace/artifacts/aurora-case-gsa-02/candidate-spec.md:9) | G 独立；Case 可无 G/S；Case 内可选 S；A=Task；Task 可无 Case；唯一可选主 Case／同 Case S；其他 Case 只读引用；不把完成当达成；承接节点／约定／成果。产品关系已决定。 |
| [SG关系定义](/workspace/artifacts/aurora-decision-map-03/graph-spec.md:9)、[SG01–16](/workspace/artifacts/aurora-decision-map-03/graph-spec.md:28)、[LC01–07](/workspace/artifacts/aurora-layout-controls-04/spec.md:7) | 星图为可读显式关系投影，独立 G／独立 Task 可见；桌面侧栏设备偏好；星图全屏／Esc／降级与清理。均已有具体候选依据。 |
| [workflow:11](/workspace/OptraCall-Aurora/docs/engineering-workflow.md:11) | 最新明确决定优先，受影响实施前同步 Spec；普通技术选择不再逐次确认。 |
| [product:21](/workspace/OptraCall-Aurora/docs/product-and-brand.md:21)、[UI:24](/workspace/OptraCall-Aurora/docs/ui-baseline.md:24)、[UI:32](/workspace/OptraCall-Aurora/docs/ui-baseline.md:32) | 正式入口仍写可选 Project、战略目标入口；MU02／10 必须被新关系和入口覆盖，不能继续作为未变业务合同。品牌主张本身已正确。 |
| [plan:22–26](/workspace/OptraCall-Aurora/docs/v0.1.0-execution-plan.md:22)、[index:21–28](/workspace/OptraCall-Aurora/docs/v0.1.0-task-index.md:21) | 仍有旧 Case→Project→Task 主线、独立 S→G 依赖、Project 成果和旧 REFS 归属。I04H 索引仍 pending，而 [计划当前覆盖](/workspace/OptraCall-Aurora/docs/v0.1.0-execution-plan.md:9)已记交付；只同步状态与范围，不重做已交付 I04H。 |

## 旧条款如何承接

下表的“补”指新增量合同与对应实现包，不指改写 `reference/optracall/` 原文；已交付证据继续证明原候选的原范围。

| 范围／现行佐证 | 新方案中的处理 | 最小合同缺口 |
| --- | --- | --- |
| **C46**：[C01/C06](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md:15)、[C08–10](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md:31) | 退役 Project 双目录／页签与独立战略关联；Case 保独立根、直属 Task、决定／反馈／摘要及三状态，新增 Case 内 S。主 G 与其他准确目标参考分开。 | C08 的 G 定义版和关系历史；Case-S 写权；主／引用 Task 查询与去重；节点／约定／成果位置；空态、closed、新工作／遗留收尾规则。 |
| **P40**：[P01–04](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-project-p-v5/spec.md:15)、[P05–10](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-project-p-v5/spec.md:31) | P01–04(16)、P08(3)、P09(6)、P10(3) 的独立 Project 结构／工作流退役，管理信息和治理逐条转移；P05(4)节点→Case、P06(4)成果聚合→Case/Task、P07(4)约定→Case。 | 逐记录映射旧范围、责任、日期、关闭事实、节点、约定版与准确 refs；不把 Project 关闭伪造为 Case 关闭，不强迫用户逐条重建，不把所有 P40 都算删除。 |
| **T44**：[T06/T07](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-task-t-v6/spec.md:41)、[TC01/03](/workspace/OptraCall-Aurora/openspec/changes/cpt-i03-task-management/spec.md:9) | 名称即可建正式独立 Task；Case 可空，后显式首次关联一个主 Case；可选该 Case S；已有主 Case 跨 Case 改挂不开放；其他 Case 引用不产生第二归属。 | 可空 Case、首次关联资格／原子性、同 Case S、引用增撤／只读边界、owner 默认 Case→actor 且显式 null 保留；中心／信箱／Case／G 同源，原事件允许无 Case 且不搬历史。 |
| **G48**：[G02-5](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-goal-g-v11/spec.md:42)、[G03](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-goal-g-v11/spec.md:50)、[G04/05](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-goal-g-v11/spec.md:62)、[G06/07](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-goal-g-v11/spec.md:88) | 定义、观察、来源／口径、判断、跟踪、归档及准确历史继续。G06 的活跃独立战略关系退役；G03/G07相关语句同步覆盖；目标页聚合同一 Case 的 S/Task。 | `Goal ID＋定义版` 关系、当前／历史版聚合范围、主 G／参考 G 标识、跨 Case Task ID 去重；旧定义中的战略来源只读保真。G07-6 不再强制外发稿先选 Case。 |
| **S37／新 Case-S**：[旧S身份](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-strategy-s-v10/spec.md:9)、[S01–06](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-strategy-s-v10/spec.md:25) | 原独立战略根／接收／采用／停止／归档关系退出活跃产品；旧正文、确认版、来源、权利、准确引用保留。新 S 是 Case 内策略，不能把旧战略换名导入。 | 新 S 稳定身份、所属 Case、内容与 revision、编辑资格、历史／纠错／取消边界；Task 选 S 的准确语义与变更；原37项分别记结构退役／治理继承／资料保全／承接位置。 |
| **CPT38**：[DM03–12](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md:18)、[SB03–10](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md:43)、[CPT-V02/04/09](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md:73) | 改写增量中的关系／owner／聚合及父级守门；沿单 SQLite、Host actor、领域 command、短事务、CAS、原 operation、准确 refs、UNKNOWN 与稳定历史。 | DM07/08/09、SB03/04/09/10与验收补新关系；“无 Case”与“有 Case 但缺失／无权／暂败”必须分态；旧发生时 Project 语境不可按当前 Case/S 回填。 |
| **B40**：[B01-4/B03-3](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-brief-b-v7/spec.md:22)、[B05](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-brief-b-v7/spec.md:44)、[BV02/07/09](/workspace/OptraCall-Aurora/openspec/changes/cpt-i03-brief-versions/spec.md:8) | 复用全文 Markdown、草稿、不可变版、refs、比较／历史和准确 reader。新增量改 Case 约定选材及无 Case Task。 | 退役 Project 作为新选材入口，但旧 `projectAgreement` 准确版仍能读；新 `caseAgreement` 类型、ID/版号／范围；组织变化不自动替换或新增 refs，不从当前 Case/S 拼正文。 |
| **E65／I04H**：[E01/E03](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md:23)、[E11–14](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-external-e-v8/spec.md:120)、[H02/03/07](/workspace/OptraCall-Aurora/openspec/changes/cpt-i04h-manual-handoff/spec.md:8) | 保准确 handoff／采用、单有效执行者、人工事实、文件真实 bytes、原操作及迟到／纠错。无 Case Task 可沿同一协作服务，不造假父。 | 可空父资格传递；已有父仅核真实父；所有外部痕迹统一查询；自办完成与交付验收分开。I04D/A仍是未交付阶段，不能因新UI或自办 done 宣称完成。 |
| **K80／KC48**：[K身份](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md:9)、[K06-5/6](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md:90)、[K10](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-knowledge-k-v12/spec.md:136) | 知识、原件、业务对象、派生图各守权威；准确版／来源／发布／授权撤回不变。 | K06-5 旧战略修订→旧 S 的活跃旁路须退役且保准确历史；引用类型、来源枚举、样例、影响目录和 schema 检查新 Case 约定／Case-S身份。KC协议不因组织变化自动升级。 |
| **W27／H28**：[W01/04/05](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-global-w-v2/spec.md:15)、[H01–08](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-home-h-v3/spec.md:15)、[MU01–09](/workspace/OptraCall-Aurora/docs/ui-baseline.md:23) | 首次信箱；侧栏星图；Case 总览仍可达；搜索／提醒／推荐移除活跃 P／旧战略。H指标、推荐、待办与动态范围未被整体取消。 | 把每项保留 H 能力安放到信箱／Case等具体位置并映射，不能默删 H28；H06-1 强制选 Case 被覆盖；独立 Task 的提醒／动态不伪造所属 Case；邮箱按 Task、提醒按 event，查询口径一致。 |
| **O44／布局增量**：[O06](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-settings-o-v13/spec.md:82)、[LC02–05](/workspace/artifacts/aurora-layout-controls-04/spec.md:8) | 继续真实保存／备份覆盖和权限；侧栏收起为设备偏好，不写业务 revision。全屏为瞬态。 | 偏好与主题/语言合并、写失败/重开；Fullscreen 拒绝回退、Esc优先、迟到清理、不退出他方全屏；未来备份覆盖新关系/内容版和退役历史，恢复不重放外部操作。 |
| **旧A43 管理助手**：[A05/06](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-assistant-a-v9/spec.md:64)、[CPT SB17](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md:57) | **新 GSA 的 A=Task，与旧规格 A43=Assistant 是两个命名空间。A43不退役。** 管理辅助仍同一 Pi。 | 去旧Project owner/profile和草稿类型；Case-S/G/Task上下文锁真实对象/版，独立Task不借首Case；内容候选入稿，G/S/完成动作无新增自然语言直接正式写权。 |

## 开工前最小合同清单与建议顺序

| 顺序 | 必补合同与最低验收 | 决定性质 |
| --- | --- | --- |
| 1. 固定正式覆盖入口 | 记录04确认回执与HTML `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`、02/03/04范围及优先级；以新增量覆盖 C/P/T/G/S/CPT 等旧条款。更新 product/UI/development/execution/reference/coverage 入口及暂停身份；保旧文件／原批准计数。 | 已决定产品的记录工作，无需重批。 |
| 2. 关系与权限骨架 | Task `case_id` 可空，空不等于缺父；Case-S稳定ID／Case归属；Task最多一个主Case、S只能同Case；只读Task参考为独立显式关系。首次关联仅“原本独立＋无外部痕迹且资格可核＋目标Case可读未结束”；事务内重核准确基准、归属与痕迹，保ID/责任/正文/原历史。禁止已有主Case跨Case改挂。 | AD04/05、CT05–12的工程化。DB约束、command名称、端口拆法自主选择。 |
| 3. Case-S、G与准确引用 | 建议Case-S采用稳定子记录ID＋自身CAS revision，正文更改追加不可变内容版；修改回Case command，Goal和星图只读。Task的组织S关系需明确“当前策略关联”与“某准确策略内容作为Brief材料”不同：内容输入仍须明确选材并冻结版，不能随策略修改改要求。G关系锁Goal ID/定义版，新版只提醒；G观察/判断仍锁定义版。 | 产品已决定，revision/不可变版、reader和无双写是普通合同细化；不要求照搬旧战略采用机制。 |
| 4. 节点／约定／成果与存量 | Case节点沿稳定ID和人工状态/说明/历史；Case约定沿准确版和可去选引用，新版只提醒实际使用者；成果只聚合同一Task已接收准确交付和自身验收，按Task/交付身份去重。先清点现有Aurora Project及嵌套记录/refs，生成一一或冲突映射、来源与回退边界，在隔离副本验证；不读旧OptraCall库。 | AD08已决定承接。具体映射可技术拟定；实查出现不能无损合并的责任/范围/约定冲突时，才提交具体业务选项。 |
| 5. 自办完成及纠错 | 新增专用 `completeSelfManagedTask` 等等价command，**不给任意status PATCH**。最窄建议限明确自办、draft/ready、完整来源可核、无handoff/执行者/外部协作/交付/未明请求；资格事务重核。一次提交完成说明/事实、actor/time、Task状态、不可变完成事实与event/operation，重复幂等、失败保稿、UNKNOWN先查原操作。不得生成交付/验收/外部停止/G达成。纠错追加原完成关系/原因，明确恢复本地准备状态；新需求走后续Task，恢复不启动外部。 | CT14交互已随04确认；[CT保留合同:38](/workspace/artifacts/aurora-case-gsa-02/candidate-spec.md:38)明确仍须补状态/资格/纠错。上述是可自主形成的保守工程合同，不以合同未写为由重复问“是否允许自办完成”。 |
| 6. closed完整动作矩阵 | Case closed禁止新S、策略新计划、首次关联/新Task、改G、首次外发/扩要求/重启；允许原有Task收尾、原节点进展、事实与留痕纠错。自办原Task完成应归原要求收尾；纠错恢复不得借此新增工作。无Case Task仅核自身资格；**引用Case的closed不当作原Task父级**，只限制引用Case关系写入，不控制原Task状态。父资格未知阻断依赖该父的新工作，保可读范围。 | 继承[C14/closed](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-case-c-v4/spec.md:48)、[P09](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-project-p-v5/spec.md:46)、[SB10](/workspace/OptraCall-Aurora/reference/optracall/openspec/changes/management-hub-cpt-model-services/spec.md:50)，是新关系下必须补齐的同一守门。 |
| 7. 同源查询与星图 | 节点、关系、当前空间可读范围、准确G版、孤立对象、missing/denied/failed分态、全局/邻域、列表等价、Task去重、计数/筛选/深链。只读引用区不直接改原Task；明确“打开原Task”后按原Task真实资格操作。只返回两端可读关系，不泄标题/计数。图视图/相机/临时位置不写业务关系。 | SG已决定。星图查询可直读业务关系，**不依赖SEM／PIA、语义图或相似度推断**，不把Task完成线变目标达成线。 |
| 8. 重新编排实施包与验收 | 保已交付Host/command/operation/Brief/bytes/manual基础；先关系模型与安全转换→Case承接/Task独立与引用/自办完成→G准确来源和汇总→星图与邮箱布局的真实生产切片。可独立推进的外壳/设备偏好不必等G/语义；旧S工作包退役，G不再以S为前置，REFS按Case-S/Task/G真实来源分解。每切片验证实际保存/重开/失败/UNKNOWN，最后真实产品逐项对照和适用PR前截图门禁。 | 此处仅建议顺序；本评估不解除生产/UI回归/I04D暂停，也不操作设备。 |

自办资格不应要求用户维护“从未外发证明”，Host应从同源持久事实和当前请求查证；普通读取不增加审批。历史不全的旧Task保UNKNOWN并禁快完成，不因为显示draft/ready就视为无痕。

## 需要新用户决定的边界

目前没有证据显示已确认产品方向还缺新的必答决定；上述合同足以由工程先形成具体方案。只有出现以下**具体**情形才需新决定：

- 实际 Aurora 存量存在无法无损归并的多份 Project 范围／责任／共同约定，需用户作业务取舍；先提交准确记录与候选映射，不能先清空再问。
- 想扩大到已有主 Case 的跨 Case 改挂、有外部痕迹Task快完成、其他Case可写同Task、多主Case、图谱推断关系、G/S/Pi新直接写权；这些均超出已确认范围，应先补新决定。
- 想删除未被覆盖的 H 能力、开放全局批量接收正文、提前做完整英文或真实云/市场/设备采用；[MU03/06/08](/workspace/OptraCall-Aurora/docs/ui-baseline.md:25)及当前暂停仍约束这些扩围。可以按保留功能、原正文接收权限、默认中文继续形成不依赖扩围的方案，无需重开整个产品讨论。

## 计数、证据与范围

原批准 **12组／112主条目／542子决定、CPT38、KC48** 保历史身份。P40有职责转移，S37有结构退役和治理／资料保全，C/T/G/CPT又有新增与覆盖；不能计算 `542−40−37=465`，也不能直接加 CT24／SG16／LC7。应在 `docs/v0.1.0-coverage.json` 逐原条目建立“继续／覆盖／结构退役／转移／资料保全＋新验收ID＋责任包”，再生成索引与核新版有效范围；旧来源/批准列不改。当前 [coverage说明](/workspace/OptraCall-Aurora/docs/v0.1.0-execution-plan.md:67)已允许先记新决定、局部调映射而不回写冻结源。

本次只做相称文档与合同核对，没有运行产品、测试无关模块、安装依赖或接触两台Mac。本文不证明正式数据已转换、UI已对齐、产品回归通过、PR/CI完成或用户产品验收完成。
