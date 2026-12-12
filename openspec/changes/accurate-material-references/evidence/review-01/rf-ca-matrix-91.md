# 固定91候选 RF/CA专项矩阵

身份及完整文件核验、3项P2、全部限制见review-91-initial.md。下面PASS只用于已明确范围/证据，NOT_PROVED不伪成通过；同域其他原批准条目由shared-248-matrix-91.md逐行保责任。原Node25/26 joblog均本人亲取，两Node462core；正常browser242/241PASS/1脚本locator FAIL/0取消跳过，未称全绿。本人独立浏览器脚本90dc尚未运输执行；共享4图本人亲看仍不代独立操作。

| 基准 | 预期 | 代码/真实入口或状态 | 实跑/图 | 差异 | 结论 |
| --- | --- | --- | --- | --- | --- |
| RF01 | 九种材料准确ID/版/范围/源FP；不改旧refs key/旧operation/snapshot | shared/material-contracts/input/key；server/material-{sources,case-sources,knowledge-sources}；Brief和handoff旧key继续 | 正常核心材料源/版本/迁移用例；本人核旧22/23 fixture及加法SQL | 新snapshot只存metadata/hash；读端显式范围，不暗展开所引原件 | PASS静态/核心 |
| RF02 | 主G原Case command；额外资料不冒组织；记录/节点/约定原内容版承载 | caseMaterials；caseRecords.writeWithMaterials；casePlanning.writeWithMaterials；goals/case-strategies原权威 | 核心case-materials；实际浏览器Case记录/补充资料原测试PASS（共享log） | CaseMaterials仅Goal/knowledge，正文选择不改mainGoal | PASS静态/共享实跑；本人浏览器待 |
| RF03材料 | 创建/编辑同picker，可空；只查当前资格；Goal/观察/判断/Case-S/记录/节点/Task/交付/知识 | MaterialPicker嵌原BriefPicker；TaskForm/BriefBody；统一materials目录/read/versions | 原HTTP九源和browser原纵向PASS；本人独立旧版/Unicode脚本待 | 不从Case组织自动加载全部正文 | PASS静态/共享实跑；本人浏览器待 |
| RF03知识稿 | 仅明确Case复盘/观察/已确认结论→原K稿；不另复制S正式正文 | PrepareKnowledge business集合→knowledgeMaterialDraft→原KnowledgeForm | 91共享Goal自动K图/测试；静态确证集合含case_strategy | 自动把Case-S正式正文送入可另改K稿，未有允许决定 | FAIL/P2-2 |
| RF04 | 选/移/换先入稿；full/excerpt/summary/metadata真实；普通link不抓取 | parseMaterialRange；ScopeDialog；materialSelections原稿；outboundBrief投影去未选summary正文 | HTTP Unicode/摘要/metadata；客户端hash/manifest；manual源权限原tests | title/来源FP与所选bodyhash分开，summary明标非原正文 | PASS静态/核心；本人浏览器待 |
| RF05 | 准确当前/历史/过程reader；原metadata；无正文/缺版/无权/暂败分态，不跳latest | MaterialReader/Snapshot；BriefVersionReader/过程；typed source read | 503/403/404受控UI返回原稿原testsPASS；真实私有owner权限测试PASS；本人亲看准确旧v1三主题共享图 | 节点cancelled v2的state/action/reason未显示，warnings=[] | FAIL/P2-3 |
| RF06 | 仅实际引用新版/撤回/停用/影响；同源数字下钻/对象去重/组织分开 | material-usage SQL实际关系聚合+事务；MaterialUsagePanel；准确sourceRef下钻 | 核心sameID/legacy sources/materials/历史去重；共享390 nested Esc图亲看 | 草稿/组织/云提供明确排除；节点取消无提示 | FAIL/P2-3其余已检静态/共享实跑 |
| RF07 | manual重核当前可提供范围，准确input snapshot冻结；未选不出站，旧交接不改 | collaboration checkedMaterialReferences/checkedPreview；原prepare/fact；outboundBrief只manifest | 原Brief/manual纵向、私有交付跨actor/坏原件/丢ACK原tests；共享UI原PASS | 来源IO事务外，verify原事务内；getHandoff冻结正文沿contents.get权限 | PASS静态/核心/共享浏览器；节点状态修复后重验 |
| RF08 | 原Task/Goal/观察准备未提交稿；可选旧要求，保原关联，不复制外部/完成事实 | materialTaskPreparation/followupPreparation；原TaskForm origin分槽；followupOf | 本人真实隔离probe64→65；原浏览器普通Goal准备PASS/后续保存脚本locator FAIL | 合法64材料再被暗加旧task_brief成65，稿及命令拒绝 | FAIL/P2-1；后续UI保存NOT_PROVED |
| RF09 | 单SQLite/原command/CAS/root_operations；IO外/metadata内；坏槽/双窗/取消/UNKNOWN保稿 | qualifyMaterialSelections与各原领域薄入口；TaskDraft读取/expected bytes；Dialog自身事件 | 原ordinary坏槽/双窗/迟到/403404503浏览器PASS，核心共享用例PASS；本人probe只证边界失败 | 没有新Runtime或队列；原回执先查。完整本人浏览器待 | PASS静态/核心/共享实跑；本人浏览器待 |
| RF10 | populated22/23加法/故障回滚；旧DDL/行/原件/FP/回执原字节；历史P不恢复写权 | material/business-material schemas；storage/root-schema；pre24读保护；SQL BLOB保持NUL | 77表244行23件22与79表300行24件23原fixture；两Node相关迁移全部PASS | 无旧JSON/Task/native迁移；源schema23引用展示metadata变化需修复后复验 | PASS91静态/核心；后续改label不能沿用 |
| RF11实施者 | UI编码前root真浏览器冻结阅读及亲看映射 | ui-reading各阶段；原log/帧证据 | 本人核91f/212/665/abe/918回执路径与SHA，原FAIL/未读历史保留 | 独立复核不承接作者“已亲看”作为自己操作 | PASS可访问证据/执行顺序；本人操作NOT_PROVED |
| RF11产品 | 三主题/1440/1024/390/键盘焦点/稿返回/保存重开/失败 | 原Dialog/Markdown/CSS变量；源选择在原布局 | 本人亲看shared91四图；原browser多视口原PASS；独立90dc待CI | 原始独立浏览器未运行，不能完整UI APPROVE | NOT_PROVED |
| RF12 | 完整冷非作者/四原则/全检查/实际head PR main CI/squash结案 | 本独立review-only，唯一root作者；工单70Open，RF任务未勾结案 | 91正常head有1locator FAIL，3P2未修；PR/main未发生 | 继续修复/新固定候选复核；不称阶段3/4或0.1完成 | FAIL/NOT_PROVED；REQUEST_CHANGES |

| CA基准 | 预期与本包影响 | 代码/入口 | 证据/差异 | 结论 |
| --- | --- | --- | --- | --- |
| CA01 | 双核心/品牌；退役活跃P/独立S，不借材料恢复 | 原App/Case-S/Task；材料类型无Project根 | 来源读历史P，不新增P command；无专业执行链 | PASS静态，品牌共享实图可见 |
| CA02 | Case仅名，G/S可空，不暗建 | 原createCase不增加前置；补充资料details可空 | 核心及原Case入口回归；本包无改变Case轻创建 | PASS |
| CA03 | 主G准确版/原Case command/CAS，其他目标正文引用分开 | 原goals/case主关系；caseMaterials | 本包额外资料独立版本，不改原主关系；实际测试 | PASS |
| CA04 | Case内S准确正文/修订与组织独立，旧内容不改 | case-strategies/readCaseMaterial | 原领域SSOT保留，但PrepareK自动复制S正式正文 | FAIL/P2-2 |
| CA05 | Task独立仅名，Case/S/模型空可保存 | createTaskWithMaterials仍原createCore；TaskForm | 新材料不造Case/G/模型前置；正常原回归 | PASS |
| CA06 | 首次关联资格/同command/不可跨Case | 原Task组织command未改；稿materials只在create | 原全量核心/浏览器回归；无新组织绕口 | PASS回归范围 |
| CA07 | S组织稳定ID与正文材料准确版分开 | strategy与material refs不同接缝 | 不自动改Brief/交接，明确选S正文 | PASS |
| CA08 | 额外Case只读同Task，去重不复制事实 | 原relations/GSA，material usage按TaskID | 原组织关系不算正文选材，真实关系去重 | PASS |
| CA09 | 外部痕迹/UNKNOWN守原资格 | 原Task/selfCompletion/协作command | 新材料读/准备只入稿；不根据空材料认为从未外发 | PASS |
| CA10 | P历史完整/不造新Case事实 | casePlanning sourceProjectId/origin；旧ref key不变 | 原fixture/迁移保全；未调用createProject新写 | PASS |
| CA11 | 节点稳定ID/状态/理由/真实依据 | 原casePlanning+materials准确读端 | 原节点cancelled被准确材料reader隐藏 | FAIL/P2-3 |
| CA12 | 共同约定可空/准确版/原Project旧ref只读 | 原BriefPicker/legacy resolve与newmaterial并存 | 旧keys/snapshots留原形；换版先稿 | PASS |
| CA13 | 原准确接收交付/权限/自办事实分开 | knowledge.sources/selectedMaterial→Material源；原delivery域 | 真收取资格/私有content权重核；无材料不冒成果 | PASS |
| CA14 | 自办command与新后续分离，不复制done/验收 | 原selfCompletion；FollowupPreparation | 原事实不复制；64材料后续草稿不可保存 | FAIL/P2-1；原完成权威PASS |
| CA15 | closed新工作保护与原事实收尾区分 | caseMaterials closed；原Brief qualifyCorrection/原handoffnewWork | 领域同事务核父状态，未新增任意PATCH | PASS |
| CA16 | 独立Task同Brief/manual；已保存/交接/采用分开 | 原Brief/collaboration异步薄适配 | 不改旧snapshot/event/fact/request/receipt | PASS |
| CA17 | 原bytes/hash/准确版本/范围/稿/CAS/UNKNOWN，无自动扩权 | sharedmaterial contracts + qualifiers + outboundmanifest | 本包核心/迁移/权限回归；3已知问题不删除 | PASS已列范围；缺陷另列 |
| CA18 | 信箱原Task线程/深链/正常新建恢复 | App原navigator Provider薄暴露；无Mail根新增 | 原信箱回归；新准备本地稿只draftID URL，无正文入URL | PASS |
| CA19 | 现导航/原H范围继续，不抢WH | 原App导航保持；统计原投影 | 原总数/248共责仍非整包完成；全局提醒后续WH | PASS本包边界；WH完整有据NA |
| CA20 | 同源Goal/Case-S/Task去重；不推达成 | 原GSA与material usage分开 | 精确版本/主关系/正文引用分别呈现；原G本域证据仅历史交付 | PASS |
| CA21 | 星图只读显式关系，不拿材料猜语义/因果 | 本包无星图权威/SDK改造 | 原star回归；SEM与真实模型无接线 | PASS边界；新增星图功能有据NA |
| CA22 | 主题/窄屏/焦点/独立滚动，原全屏资格不变 | Dialog自身cancel/Tab事件修复；materials CSS原变量 | 本人亲看共享三主题视口/390焦点；本人脚本待CI | PASS共享证据；本人NOT_PROVED |
| CA23 | 四原则/官方版本/统一Pi保持；不搬Runtime | 原command/source/contents/Markdown/Dialog/草稿叶复用 | dependencies/locks/SDK未变；旧src缺包按provenance，不伪读Mac | PASS静态职责/复用专项 |
| CA24 | 747/12/542/CPT38/KC48/43包和原批准字节保历史；各层结果分开 | coverage/index/AGENTS只前G结案和本REFS在研 | 22source hash全一致，原冻结04hash一致；本REFS未假done，任务旧阶段措辞待作者静态收尾 | PASS身份；最终文档差异需重核 |
