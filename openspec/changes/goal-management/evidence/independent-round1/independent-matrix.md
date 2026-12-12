# G 冷复核独立预期及工作矩阵

复核者 `/root/g_full_cold_review_01`，独立于唯一作者root；源码/测试/规格/既有证据只读。以下预期从工单68全文GG01–12、原G48规格及验收冻结、CA01/03/04/17/20/22/23、冻结04原HTML与AV01–08导出；作者工作矩阵不作为验收依据。

候选01：base b38d08db5b325606fea3ed7d94f35225789ecc2e，HEAD c7678528ea11d97d5b3b1ce0d29a82c62262a834 + WIP，215路径manifest SHA256 454c130f175ca1af040820d1b36c9ba44dcd5fc79340ed5c7719bbf91dd03e22，初检全部匹配。作者修复后01部分失效。候选02：eec50eb3f3ad153fc45ed6f70eb69ddd24a25b5e，245路径manifest SHA256 b06fbdf4f6808dbcabfe33cff03de13062bf39d20c6db4c722200de010c21d15，全部路径逐摘要核实无差异。

“代码支持/专项支持”均不是完整验收PASS；实际UI操作/原图未完成项保待验证。远端正常Chrome执行本人独立脚本并亲取/亲看输出后方能更新；作者CI/图仅作为补充证据。原FAIL/UNKNOWN/取消均保留。审查不操作Mac/三仓/AO/真实模型/SDK/云市场。

## 独立G48矩阵

| ID | 独立预期 | 实际代码/入口及已核证据 | 当前差异/结论 |
| --- | --- | --- | --- |
| G01-1 | 定量与定性；一目标一业务期望，不建权重树 | shared/goal-input.ts条件验证；definition-editor显式类型；领域专项 | 代码/专项支持；UI待独立运行 |
| G01-2 | ≥/≤、零/负数原值；不算达成率；旧字段未知 | goals.tsx并列阈值/单位，旧details缺失不猜；17项含旧类型/零负值 | 代码/专项支持；UI待 |
| G01-3 | 卡片版/标准/期间/范围/负责人/实绩日期来源/跟踪/Case；两来源分开 | goals.tsx目录与detail来源分区、mainCaseCount准确版/未结束同源查询 | 代码支持；实际布局/可读性待 |
| G01-4 | 空间搜索/owner/跟踪/归档；默认active未归档；最近业务变化；总/匹配数分开 | goal-management.directory过滤、updatedAt由正式定义/record修订决定；UI显示三数与分页 | 代码支持；分页浏览器待 |
| G01-5 | 最新定义默认；摘要只读同版有效匹配，旧实绩不套新定义 | summary.matches锁goalVersion+口径/单位/期间；detail指定版；领域专项 | 代码/专项支持 |
| G01-6 | 无目标/无结果/无匹配/失败/不可访问分态；窄屏键盘，无模型前置 | GoalsPage分别directoryError/readError/empty/none；Dialog焦点；health未连接 | 独立UI脚本待运行；不从测试数推导 |
| G02-1 | 名称/清楚定义必需；数量条件或定性判断标准；资料未知允许 | goal-input.goaldetails + goals.write文本验证；editor表单 | 代码支持；UI独立最少输入待 |
| G02-2 | 不代填人/季度/%；口径可空，不建组织树 | initialDetails空owner/unit/caliber；空period/scope；确认数值单位必填 | 代码支持，独立UI脚本核默认 |
| G02-3 | 外部确认人/时与Host接收人/时独立；不宣称核真 | GoalDetails confirmedBy/At与GoalDefinition actor/recordedAt；来源文案 | 代码/专项支持 |
| G02-4 | 复用已有准确知识/交付读源，可预填，原件不接管，无G解析器 | KnowledgeSourcesField→同knowledge.sources.read/verify；GOAL源表存准确snapshot；源IO专项 | 代码/专项支持；UI选材待 |
| G02-5 | 一次明确接收创建v1无实绩；无G/Case/Task/模型前提 | /api/goals→confirm；单事务定义与receipt；无额外确认勾选 | 代码/HTTP专项支持；UI待 |
| G02-6 | 输入/准源/基准关开刷新保留；稿不入正式目录，丢弃仅本稿 | GoalDefinitionEditor持久稿及每窗copy、operation槽；独立client专项 | 代码支持；窗口/刷新独立实跑待 |
| G02-7 | 同Pi管理助手准确上下文，建议仅入稿，无G正式语言旁路 | 本包没有Pi/SDK调用、health not_connected；同领域command供未来使用 | PIA明确后续；本包不得宣称该消费者已完成 |
| G03-1 | 同身份修订，新周期明确另建新稿，不复制实绩 | priorGoal精确来源、new-from隔离稿key、period留空；领域/稿专项 | 代码/专项支持 |
| G03-2 | 正式字段变更造不可变版；观察/管理不造定义版 | 旧goal_definitions追加 + details/source附表；management只增goals.revision与record | 代码/专项支持 |
| G03-3 | 新确认成为current；旧版reader不跳latest，无另采用层 | history/exact按version；GoalsPage URL/下拉明确版；detail失败不fallback | 代码支持；独立浏览器新旧切换待 |
| G03-4 | 旧事实/判断留原版，新版初始无匹配事实 | raw records.goal_version不可变、detail同版filter；字段变版专项 | 代码/专项支持；UI待 |
| G03-5 | 正式变化理由、no-op不造版、重名仅警告、幂等 | write正规字段比较；nameMatches NFKC/trim；no-op说明仅跟进稿；root_operations | 代码/专项支持；浏览器新候选待 |
| G03-6 | 完整旧定义/来源/接收信息、两版比较，未知不补现值 | history左联details保历史未知；Compare独立字段表/双准确来源 | 代码支持；真实比较/历史UI待 |
| G03-7 | 全入口同空间/基准/当前资格/原operation；UNKNOWN先查不盲重放 | goals/management经runOperation；稿锁原expectedRevision；02 Forms GET失败不清pending | 代码/受限专项支持；02浏览器恢复待；不得沿用c767完整通过 |
| G04-1 | 锁所看准确版，显式可补旧版，不自动换latest | GoalManagementForm key含version；payload.goalVersion；baseline CAS + exact | 代码/专项支持 |
| G04-2 | 数值真零/负数；定性实际文本；无默认零或自动评分 | form value空；semantic quantitative value required / qualitative text required；专项 | 代码/专项支持；UI待 |
| G04-3 | 事实日期可未知，本地recordedAt分开；旧事实不抢最新 | observedAt null合法；summary按事实日期；同日冲突pending；专项 | 代码/专项支持；独立UI将核未知 |
| G04-4 | 来源/样本/范围/限制/可比性/成熟度与定义来源独立；不自动认证 | GoalObservation完整字段；fresh comparability/maturity unknown；matches要求confirmed | 代码/专项支持 |
| G04-5 | 选已接收可读准确知识/交付后明确记录；完成/验收不自动观察 | 同source Port；Task域无Goal观察副写；源资格专项含文件丢失 | 代码/专项支持；UI材料预填待 |
| G04-6 | 同版有效/口径单位期间匹配/事实日期最新；同日冲突不凑值 | summary有日期排序，同日多份明确pending，不平均/录入抢值；专项 | 代码/专项支持 |
| G04-7 | 指定明确原观察+理由；未知日仍未知；新记录不盖；失效保指针 | 服务严格同版matches+qualified；客户端select稿key未含observationId | 疑点F1：A保稿后打开B，文案B/payload A；独立正常浏览器复现待；未通过 |
| G04-8 | 更正/撤销追加原关系/理由/actor/time；原件/引用不改/不删；幂等 | goal_records.target_id + immutable/no_delete + correction_scope；原事实effective派生 | 代码/故障原子性专项支持；UI待 |
| G04-9 | 观察不改定义/达成判断/Case/Task状态 | manage只写goals.revision/goal_records/source/operation；领域专项 | 代码/专项支持 |
| G05-1 | 一轻量历史区分定义/观察纠错/判断跟进/生命周期，准确回链 | History定义区+record分类标签，准确Reader；记录每页20有next | 代码支持；独立UI历史待 |
| G05-2 | 指定版/记录及原证据不跳latest，比较两定义/两事实，不截断源 | exact/record独立HTTP；CompareObservations可继续分页+各自标准 | 代码/历史27项分页专项支持；完整UI待 |
| G05-3 | 跟进与人工判断分开，判断准确Goal/观察材料/原人时与本地人时；纠正追加 | kind note/judgement分开，evidence重核同版有效与源资格；专项 | 代码/专项支持 |
| G05-4 | 仅active/ended；明确结束可无判断；阈值/到期/工作结束不联动 | tracking end command显式reason，可null judgementId；领域专项 | 代码/专项支持；UI待 |
| G05-5 | 结束后补原版事实/纠错/跟进，原结论不倒写；修定义先恢复/新建 | ended拒confirm revise；late management仍保原版；restore增round不改Case/Task | 代码/专项支持 |
| G05-6 | archive只收起，不锁active修订，不复活ended；正式不硬删 | archive单独record、directory过滤；SQL no_delete；ended/archived专项 | 代码/专项支持；UI待 |
| G05-7 | H/W同源可读事件投影及准确回链，无平行事实缓存 | 本域goal_records/exact reader已提供；不新增全局通知系统 | WH消费者后续，不把本包算跨域事件投影已完成 |
| G06-1 | 原可选独立战略主参考由CA01/04结构覆盖，不恢复独立根 | Case-S仍Case领域；Goal UI无战略创建/采用 | 原入口有依据退役；Case-S/REFS责任继续 |
| G06-2 | 准确关系随内容版，组织关系不冒正文引用 | Case主G存ID+version；Case-S准确内容与组织分开 | CA03/04/20替代；旧独立战略引用不新增 |
| G06-3 | 旧strategyId-only关系未知，不补当前战略 | 新Aurora Goal旧definition无details保持undefined；不读取名称猜 | 代码支持；未声称迁旧OptraCall业务 |
| G06-4 | S新版/停用/归档不自动换G/结束/判断 | 无独立S→G写入链；Case-S/Case主G各守权威 | CA结构覆盖；REFS实际影响通知后续 |
| G06-5 | 关系不自动知识化/云发布/外传授权 | Goal来源存snapshot，未调用knowledge.write/publish；无cloud SDK | 代码支持；无新增授权 |
| G07-1 | 同Case/S/直属/参考Task，主/参考分开，TaskID去重，按准确版/状态过滤 | strategies.goal当前Case主G+明确query，Map/Set按TaskID；mainCaseCount同源 | 本包主关系聚合支持；正文跨域Goal引用REFS后续并UI明示 |
| G07-2 | Case/Home/S打开原G准确版及同版事实，缺版不切latest | CaseGoalPanel deep link带version；GoalsPage exact detail；旧版Reader | 本包Case入口支持；其他H/W/REFS消费者后续 |
| G07-3 | G关系目录只读回原Case改主G，closed保护；无批量写 | GoalCases→CaseGSA/Case原页面；goals.link核Case CAS/closed | 代码支持；UICase稿/回链待 |
| G07-4 | 只提示真实准确旧引用/差异，不升级Case/Task/B/交接 | all/exact版本过滤保Case relation.version；修改Goal无跨域写 | 本域准确关系支持；完整影响/材料REFS后续 |
| G07-5 | 所看G版准备原Case稿，可撤G/取消，不直接创建；保存原子主G | forms goalOrigin独立key，createCase.mainGoal同事务关系/receipt | 代码/HTTP专项支持；c767恢复FAIL已在02修复但实际回归待 |
| G07-6 | 准备Task/Brief输入精确Goal/观察与提供范围，不自动专业执行 | 本包明确无Goal/observation→Brief材料消费接线 | REFS后续；不得声称全G48已交付 |
| G07-7 | 关联/Task完成数不算目标达成/贡献 | GoalCases文案明确、只读counts，summary没有百分比计算 | 代码支持；实际UI待 |

## GG专项与四原则

GG01–09分别由上表覆盖；GG10写入路径`management-http→goals.confirm/manage→同runOperation→SQLite root_operations`，文件与准确来源read在事务前、verify与CAS在事务内，不另建JSON业务账本。当前Host actor由可信组合注入并冻定，不由HTTP指定。无自然语言正式Goal写入旁路。普通接收无需Case/Task/模型，无专业执行/目标计算/推理队列。Pi/Semantica未提前接入；依赖声明/锁未改，health仍明确Pi1.4.0/Semantica0.7.0 not_connected，不把版本标签当真实运行采用证据。

GG11独立实物操作当前待：本人脚本`independent-ui-review.mjs` SHA256 0b463616a1885e913c3d3da9d79eb26859ab414aea7434009061b5cb86928692；原04 SHA与UI骨架预期已固定，正常远端Chrome代执行本人控制的逐动作脚本、本人亲取结果/亲看原PNG才算独立浏览器阅读。作者既有15图、源码/DOM及CI全绿不替代这一项。

GG12已独立执行受限Node26真实21迁移测试两项：73旧表DDL/211行、旧Goal回执/Case v1、知识FP/正式接收回执和内容文件字节保留；中途DDL故障回滚到21、可靠副本保留，重开不以备份覆盖升级后事实。fixture来源声明b38；源码原writer文件将另与git blob核原字节。历史12/13夹具仅以公开Node TS擦除执行冻结b38叶，未向产品增加legacy runtime。

## 实际验证事实

本地受限模式：Node26.14.0，UV_THREADPOOL_SIZE=1，NODE_OPTIONS=--v8-pool-size=1，GOMAXPROCS=2，`--test-isolation=none`，自有subreaper，仅TMPDIR指定本隔离reviewer/tmp。不是正常CI或正常全站浏览器。

- core-check.log：实际server goal-management/http/migration 17/17通过，0失败/取消/跳过；命令另给不存在的client/goal-management.test.ts未被Node发现，未把它计入客户端覆盖。
- client-check.log：实际4个client goal-management-api/goal-definition-receipt/goal-definition-drafts/case-goal-drafts文件6/6通过；02共享resolve新增逻辑需后续定向。
- 正常CI c767作者回执为两Node410核心及Node26 206/205PASS/1实际Case恢复FAIL/0取消；本人未以回执替最终CI核定，旧FAIL保留。02正常CI与独立摘要因果复现运行中，不能写PASS。

## 暂定结论

完整通过尚不成立：F1摘要指定稿目标错配待独立实证；02恢复修复/完整正常CI待；本人完整实物操作/原PNG与最终候选矩阵待。工程PR/main CI及结案均未发生，不把本包当阶段3/4或0.1完成。该文件为工作矩阵，不是已完成验收记录。

## 清单03及补充实证

作者用git-z更正非ASCII路径漏列后，HEAD仍eec50eb3f3ad153fc45ed6f70eb69ddd24a25b5e。manifest03 SHA256 473170f73fbbb12b8d13de43e27bc424f72a4ea5f30ccf82c0e99e70df74a8e4，248路径全摘要匹配，deleted=[]；补入3张作者历史冻结阅读PNG已亲看，仅证明其图可读，不替代本人独立操作。冻结b38 Goal writer已与git blob逐字比较相同，SHA256 429f691d5e6274b6b166f4d9af5da372910cd4e6fcbd3ec27122228ea800dba0。真实21 fixture provenance为73表/211行/25文件；全部25文件SHA256逐项匹配。

02共享恢复客户端定向8/8通过，0失败/取消/跳过，日志recovery02-client-check.log，模式同上受限本地Node26；仍不替代正常浏览器恢复重验。

## F2独立因果反例

候选eec客户端goal-management-api.ts:40允许summary/select接受changed=false、record=null且revision未增回执；该回执没有原observationId/动作/理由/来源身份，服务端也不存在summary no-op语义。GoalManagementForm和GcorePendingRecovery会把它当成功释放原操作并清原稿，违反GG10畸形回执保UNKNOWN。本人独立summary-noop-receipt-repro.test.ts已在上述受限Node26执行，退出1/1失败0取消，日志summary-noop-receipt-red.log；实际validator返回true，期望false。F2为P2，待作者修复后同反例因果复验，并核合法tracking/archive no-op不受损。

前包KC4 final-delivery十份索引文件/六份raw日志及正式回执SHA全部匹配。原失败/UNKNOWN/日期勘误在当前result持续保留，未发现把本包G写成整阶段或0.1完成。

## eec正常远端独立F1确认

本人经GitHub工具亲取run48915645573 job150441816528原日志，并重组82/77块PNG校SHA后亲看。界面B=076bf8cd-8c74-45e7-9a12-a529ef586221，POST/最终摘要却A=21a158f0-e5c5-4a64-b1bf-a6724a805d09，pageerrors=[]。F1由疑点改为已实证P2，原断言FAIL保留。正常Node26原日志确核心413通过；浏览器207/205PASS/1FAIL(F1)/1取消(旧MAIL15秒总超时，归因UNKNOWN)。首轮正式结论REQUEST_CHANGES见findings-01.md。

完整独立UI脚本在运输前仅补非dialog页面滚至真实main顶部，同阅读位置截图；新SHA256 7a837e51d0a56b540d3859a3c217cd095f34d25e950f8dc8c81a468f863eb0da，旧版未执行，不替换已执行身份。新增独立生命周期/Case稿/UNKNOWN/分页脚本independent-lifecycle-review.mjs SHA256 d4b5fe78c84ef434daedef726005ebab2850a52af47b1b3be3cfdcb9e117879e。两脚本待下轮正常远端执行/本人取图；不算已通过。
