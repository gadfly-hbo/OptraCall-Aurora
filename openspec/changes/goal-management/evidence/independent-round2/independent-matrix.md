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

## 修复复核候选04（在跑）

候选3c9675653350e0a3149b4b87c4aca1f3fe19cdf2，完整manifest04 SHA256 ef9cf5cadc6aafaca5858d6fd3caf56da16f9e4d7898c394de1de652dad0746c，295真实路径逐摘要核实全部匹配，无删除。三份独立浏览器脚本已与仓库运输副本逐字相同。F2同原独立反例及相关client合并实跑10/10通过（round2-client-check.log），合法tracking/archive no-op另有回归。F1新scoped key/React key/payload绑定静态支持；旧共享base只对原观察读取，原operation清稿定位包括新旧base且匹配op。

F1旧每窗copy残余：原persist保留的`.summary.select.new.copy.<window>`在新scoped读取/副本扫描/legacy显示均未扫描。旧base已由B窗口覆盖时，A只存在旧copyA而无可读恢复入口。是此前实际写法可达数据，不能只以原bytes仍在磁盘代替原稿可用保全。独立最小浏览器反例legacy-window-copy-repro.mjs已固定SHA256 efbe22e60610903e85a15827a44bba62546c0fe987643eccecce6b8dbb3052b8，待远端实证；本轮正常CI及完整UI仍在运行，不记PASS。

## 3c实际正常独立实物结果（不作完整通过）

本人经GitHub工具亲取run48917410546 job150447769775原日志。416核心PASS；211浏览器210PASS/1FAIL/0取消。唯一FAIL在本人完整UI探针getByLabel(主题偏好,exact=true)定位超时；产品外观为隐式label内span+select，探针现按外观dialog内真实select[name=theme]定位并打印actual labels/options/outerHTML，SHA256 e7265b7110de1c17bfa84adbcd477a6f9c4225fbf9087630eac3ba343a272e8c，原7a837脚本/FAIL保留。冻结DOM采集同时扩到原型.modal控件，旧controls=[]不冒实读默认值。

本人独立解析原PNG分块重组14图，逐SHA全符且全部亲看，位于3c-ui/frames.json及同名原PNG。冻结04六图实际阅读与操作完成：目标目录1440/1024/390、接收/修订/观察；桌面248/205目录+详情、窄屏横滚目录、蓝色品牌、可后补资料与独立滚动可见。真实产品接收表单（明确0阈值、无代填owner）、Case原准确v1稿、结束后迟到跟进/原状态、GET503保原输入与核对按钮、完整历史分页、23目标无匹配目录以及F1两图均亲看。

F1主路径在原最小脚本实际PASS：界面/POST/结果均B=b31ea4c0-78c5-460f-9a42-3ac1b9dc2d32，截图实绩2件/11-02，pageerrors=[]。生命周期独立脚本完整INDEPENDENT_LIFECYCLE_COMPLETED，posts=1/errors=[]；其明确判断→结束→归档/取消不重开→迟到跟进→恢复、Case稿取消刷新不创建、丢ACK/GET503不重放/GET恢复、历史及目录分页断言通过。该脚本d4b5字节不变。三主题×三视口/焦点与准确reader失败重试仍待完整e7265脚本补完，不从已过前半拼成全部PASS。旧legacy window-copy残余仍未关闭。

另行MAIL guard本轮正常通过：新阶段从fixture-ready到original-document-visible为1860ms；新timeOrigin，heldHits=1，recover.disabled=true/编辑disabled=true，释放后只核原请求。原eec总15秒取消根因仍UNKNOWN，当前一次成功不能追改原取消。

## 另行root提出、本人独立核定的恢复问题

旧b38 GoalWrite修订恢复：真实黄金revise输入无reason/details；normalize与原receipt验证接受该shape，但helper与editor成功提示两处input.reason.trim会抛TypeError。本人独立真实黄金反例legacy-definition-reason-repro.test.ts实际RED，日志legacy-definition-reason-red.log；详情legacy-definition-read-only-01.md。root已拟最小predicate/typeof保护，等新固定候选同原反例与原编辑器GET恢复重验，不改旧payload/receipt。

新G两表单原查询403/404：DefinitionEditor与GoalManagementForm的recover catch原按FORBIDDEN/NOT_FOUND直接release+pending=null，未辨原GET失读与checked-not-found之后POST明确未写。本人已逐路径独立核定适用GG10；应初次明确拒仍保原稿，恢复仅在成功查得not_found后重提原命令且被原子拒才清pending；GET403/404保持UNKNOWN/原键原输入，不把无权当未保存。globalGcore已有absent门禁可作对照。真实403浏览器与新候选复核待，不先扩张其他旧消费者，也不推断它们已全部通过。


## 候选05正常独立完整实物复核

固定af44c1f96f74be64a2661194d8a15ac71162d719与04产品源码相同；manifest05 SHA256 e40ff8a92b04f01083e11844c89120238436df90277b97e0d3b03a40bb62e197，297真实路径全摘要匹配、无删除。后续作者WIP不在此已核范围。

本人亲取run48918584944 jobs：Node25 job150451751913成功；Node26 job150451752099核心416PASS，正常浏览器212/211PASS/1FAIL/0取消。GitHub连接器两次Transport closed，直接gh api日志重定向Forbidden，均未当产品失败。本人用gh run view --job --log独立成功取得完整带步骤前缀运输文本af-node26-run-view.log（10757452字节，SHA256 e6aa5f5fea3a876adacf27d4db3b99015925104b94d36c87a881a0bdffcf8e58）；该文件不是原raw逐字副本。每张原PNG独立按parts重组并核bytes/SHA，35/35全部一致，均已本人逐张亲看（af-ui/frames.json与同名原PNG）。原图不改绘、不注入样式。

本人控制的e7265完整UI脚本正常远端Chrome执行至INDEPENDENT_UI_REVIEW_COMPLETED，errors=[]、external=[]；d4b5生命周期脚本同样完整至INDEPENDENT_LIFECYCLE_COMPLETED，posts=1、errors=[]。真实三主题light/dark/system×1440/1024/390的准确旧v1页面与观察表单18图均完成；实际浅/深文字与卡片对比可读、窄屏358px单列/目录自身横滚无整页溢出；桌面目录248px、1024下205px与冻结骨架相符。三主题对话框输入焦点可见、关闭/丢弃/保存底栏可达；脚本实际Tab/ShiftTab留dialog与Escape回原按钮通过。system在该远端系统实际解析深色，不把它记成另一个独立OS浅色运行。

冻结04目录三视口与接收/修订/观察六图再次亲看，真实DOM确认新建名称/定义/标准required、owner/period/scope/caliber/source空默认可后补；产品新增结构化目标类型/方向/阈值/单位与GG01/02一致。本次接收<=0真实阈值、负数-1与0观察、未知owner/外部确认/事实日期保空不代填，修订新v2初始无本版实绩；原v1人工选择指针被更正后保持原指针并明确待核，未静默换到新事实。准确reader503时原位置保留、只显示不可读与重试，不切latest；重试回原v1。完整历史定义/纠错/摘要关系分类、原有效/被更正标签和准确回链可读。23条管理历史分页与23项目录20/3、空间23/匹配0分态通过。目标准确v1准备Case稿、取消刷新仍稿且未创建，GET503丢ACK跟进保原输入/核对按钮、POST总1、恢复只GET均通过。G01-1/2/3/4/5/6、G02-1/2/3/5、G03-3/4、G04-1/2/3/8/9、G05-1/4/5/6及G07-5中本脚本实际覆盖的正常/失败UI路径由待独立实物更新为通过；其余来源选择/比较/关系消费者仍按代码与既有专项的实证粒度报告，不凭这35图夸大。

F1主路径原最小脚本本轮PASS：界面/POST/摘要均B=51c15865-b179-4157-a4d0-6195fea258a2，实绩2件/事实11-02，pageerrors=[]。但旧window-copy独立原反例本轮确实RED：A=6e8ca05e-c189-4e90-b048-20af16feedcb、B=15500f2e-6777-4bcb-a819-6443102e0990，A copy原文仍有『A窗口独立未提交原说明，不能丢失入口』；打开A恢复表单reason却空且可见原文入口缺失。本次唯一浏览器FAIL为该反例，原PNG已亲看，不以rawA仍在localStorage判保全成功。

当前结论仍REQUEST_CHANGES：F1旧copy不可读恢复、旧GoalWrite reason恢复修复待固定候选、F4原GET403/404丢pending待真实反例及修复。完整UI主题与布局证据本轮已补齐，但不代替这些事务/原operation/稿保全缺口。原eec MAIL取消根因仍UNKNOWN；旧FAIL、探针定位FAIL、首轮REQUEST_CHANGES与所有原日志均保留。REFS/WH/PIA后续责任和非整阶段/0.1声明不变。


## CA01–24独立适用性与本包结论（候选05）

以下逐项从原CA正文导出，不以台账的历史“已交付”标签代替本包验证；“原域继续”表示没有本包重新交付该合同的主张。

| CA | 本包关联与独立核定 | 结论/余责 |
| --- | --- | --- |
| CA01 | 目标页蓝色品牌及Case+知识双核心；无Project/独立战略活跃入口；A=Task未被新管理判断偷换 | 本包可见路径相符；PIA管理辅助后续 |
| CA02 | forms保持Case仅名称必填、主G可空；Goal准备稿不直接创建Case | 真实独立Case稿取消/刷新通过，Case原域继续 |
| CA03 | Goal独立创建；Case主G存稳定ID+准确version，createCase主G同原事务，CAS/closed/缺版不fallback | 代码/HTTP及准确v1稿实物支持；原GET/UNKNOWN保全F4阻断仍适用 |
| CA04 | 新Goal关系投影只读原Case-S；未恢复独立S根或S采用层 | 原Case-S权威继续，不以G48中旧S条款重建已退役根 |
| CA05 | 新G表单/command不要求Task/Case；无修改Task owner默认语义 | 独立Goal实际创建通过；Task原域继续 |
| CA06 | G管理事实不调用Task首次关联/组织改挂 | 原Task组织资格继续，不宣称本包重新交付 |
| CA07 | case-strategies新增聚合保主S归属和组织/准确正文区别，无Goal修改副写Brief/handoff | 代码支持，完整正文选材REFS后续 |
| CA08 | Task聚合Map/Set按原TaskID去重，主与reference区别，引用区回原Task | G本域聚合代码/专项支持，不把reference当第二主Case |
| CA09 | 新Goal管理无新增Task组织/自办完成资格旁路 | 原完整外部痕迹门禁继续；未把Goal达成当Task完成资格 |
| CA10 | 真21迁移追加4表，73旧表DDL/211行/旧回执/原件字节不改；不造Project关闭/Case事实 | 迁移专项/黄金原件支持；不迁旧OptraCall业务 |
| CA11 | 新Goal生命周期只写Goal records，无节点完成/比例/猜日期副写 | 原Case节点权威继续 |
| CA12 | Goal新版本不更新已用Case约定/Brief要求；准确知识来源只读复用 | 原约定准确reader/REFS责任继续，不以Goal来源当要求已采用 |
| CA13 | Goal引用交付仅走既有准确来源Port；不复制交付验收或Case结束事实 | 源资格/失败专项支持，I04D/A原权威继续 |
| CA14 | Goal观察/判断/阈值越线不调用Task done、自办完成command或造验收 | 代码与独立生命周期实物支持；SELF原域继续 |
| CA15 | Goal与Case结束分别守权威；ended Goal禁止修订但允许原版迟到事实；Case主G改写仍核Case closed | 领域专项与ended/archive/restore实际操作支持 |
| CA16 | 新Goal写入不回填原Brief/handoff snapshot/event/request/receipt；可靠operation仍同库 | 代码/回执兼容专项支持；原Task外部收尾继续 |
| CA17 | 准确来源先读/事务内核，FP与原字节不改，CAS/原operation、UNKNOWN、稿权利不得弱化 | F1旧copy/F4原GET拒绝仍阻断；REFS完整材料消费后续 |
| CA18 | app接新G页但默认任务信箱未变；management.resolve添加knownUnapplied避免503当未写；无Mail根 | 当前正常全浏览器与Case丢ACK回归支持；原MAIL15秒取消归因UNKNOWN保留 |
| CA19 | 侧栏目标管理/星图/知识，真实关系返回原Case；不造H平行计数或全局取正文 | 本包UI支持；WH完整提醒/动态消费者后续 |
| CA20 | 主G准确版与参考/历史分开、直属Task不遗漏、按ID去重；Task完成不算Goal达成 | 本域聚合代码/领域专项和页面文案支持；跨域准确正文引用REFS后续 |
| CA21 | Goal版本/状态更新不由图布局写关系，无Pi/Semantica语义推断；投影依旧Case/Goal/Case-S/Task权威 | 原STAR域继续；不以本轮目标页面图冒作全星图重验 |
| CA22 | 真实light/dark/system×1440/1024/390、对话框焦点/Tab/Escape与独立滚动；窄屏目录自身横滚 | 本包18张实际三主题图与断言支持；原全屏/设备采用未重做 |
| CA23 | 无依赖/锁修改和SDK调用；正式Goal经原command/root_operations，候选材料只入稿 | 四原则/官方版本规则相符；PIA会话/语言写入接线未交付 |
| CA24 | 原G48批准输入/CA覆盖有历史身份；原FAIL/UNKNOWN/取消和review失败均保留；工程出口尚未完成 | 不称全部G48消费者、整阶段3/4、0.1、设备或发布完成 |

b778旧reason兼容增量单独复验：本人原黄金反例未改与永久draft专项合并3/3通过，legacy-definition-reason-green.log，模式仍受限本地Node26。新独立legacy-definition-browser-repro.mjs SHA256 204331994070f53e4abed6c88150f41dafd60c9be6266196a9e48f44146cca15，实际21 SQL+contents/原无reason/details pending在原编辑器只GET恢复，待正常远端运行。F4独立original-query-denied-repro.mjs SHA256 647257fa625ce2cec1a1ffbf3016d6cb9d084b23ee9278fab8c9bde30a8c33a3已与b778运输副本逐字一致，两表单各403/404共四scenario待结果。
