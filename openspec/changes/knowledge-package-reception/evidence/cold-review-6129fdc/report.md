# KC4 固定完整候选独立冷复核：REQUEST_CHANGES

复核者 `/root/kc4_full_cold_review`，2026-12-11–12 UTC，独立于全部作者；根 `/root` 是唯一实现作者。本复核未继承作者会话，只按任务传入的固定候选、实际工单及只读仓库重新导出预期。基线 `79bde68165b2656c696cc832f26040fab271c849`，完整受核候选 **6129fdcbdbfafa6c3a90c4054d24333d49dbe12d**；产品源码提交 `5ba9e2bc6d21a16f16aac3e1923d5e82e2f59973`。实际 Git HEAD 在开始及结束均为6129，tracked/index无WIP，仅原 `?? attachments/`；未读该目录。

**结论：REQUEST_CHANGES，三个已独立复现的P2。** 已完成全包静态、隔离核心/SQL/文件/真实HTTP/消费者及真实浏览器/亲看图复核。测试通过不能关闭下列合同及产品缺口；修复后需按影响重新验证并由非作者复核。

## 1. 验收输入与完整范围

实际通过连接读取工单66完整KR01–12，另读当前AGENTS、唯一 `docs/engineering-workflow.md` 的SDD/TDD、冻结UI、完整非作者/逐项矩阵、职责复用、Git/CI、数据及证据要求，当前UI baseline/brand、product-and-brand/development-plan/execution-plan/reference-index/reuse-baseline、本包spec/tasks/result/reuse/ui-reading，以及KC48原spec/tasks、K04–07。历史授权/已批准原件按历史身份，不将旧tasks/DONE改称新生产事实。连续阶段3/4授权免逐候选等待，不免实图/非作者/实际CI。

完整base..6129共 **107文件**，不是只看某个bug。逐文件SHA/大小见 `reviewed-candidate-manifest.json`，类别如下：

- 活动AGENTS/开发计划/execution/task-index/coverage：KC3结案与KC4 partial状态，原KLOCAL/SEM/KC5等责任及旧历史保持；未宣称整阶段完成。
- 本包OpenSpec和UI阅读图片/JSON：在研身份、原失败与限制保留；当前tasks未冒全DONE。前KC3最小末证据9项全部按其sha256索引核实，六份完整CI raw、末静态原文、最终回执及归档准备失败均保原身份。
- 全部新增/修改shared/server/client运行叶、HTTP/Host/唯一保存/可靠操作/增量DDL/读端/来源/比较导出消费者：审实际调用链与约束，不以DTO或入口存在代行为。
- 全部新增永久核心/HTTP/场景/迁移/浏览器/Storage测试，所有已有测试调整（主要schema20→21和新增六表）、populated20 SQL/fixture/13份原件：审范围、真实数据与保全断言，独立运行下述检查。
- 受保护 `reference/`、`contracts/`、唯一workflow、package/lock、.github均无差异；没有依赖/SDK/CI放宽。

## 2. 可行动问题

### F1 [P2] 有效外部字段无法安全投影到较窄本地字段，正常规范接收失败

位置：`/workspace/OptraCall-Aurora/src/shared/knowledge-reception-projection.ts:14–23`（重点23行；本地约束在knowledge-input.ts）。`projectKnowledgeDelivery` 直接复制外部name/summary/tags/scope及external_confirmation.by，而本地字符串上限用JS UTF-16 length；JSON Schema上限用Unicode code points，且外部确认人允许2000字符、本地只允许200。合法外部内容会在正式 `parseKnowledgeWrite` 拒绝，被持久回执记为泛化failed；准备适配draft也使用同一投影，client会拒绝该草稿，普通用户无法从这个有效包正常继续。

独立真实输入：`external_confirmation.by='甲'.repeat(201)`（schema允许2000），或名称101个😀（schema允许200 code points）、tag51个😀（允许100）均预检structure=valid/item=valid，真实receive=failed；控制包accepted。扩展18向量见 `projection-matrix.json` / `projection-matrix-retry.log`：name100个😀、summary/scope10000个😀、tag50个😀、确认人200汉字均accepted；分别跨本地边界后7个向量failed；长conditions安全保在来源、trim标签去重、NUL/C0/补充字符、未知offset高精度、未投影大metadata等其余11个向量accepted，准确原声明均逐字相同。不是假设Unicode缺陷，也没有把准备脚本语法错误算产品RED。

真实产品从有效201汉字确认人包提交后显示“未确认成功”，见已亲看 `product-valid-long-metadata-before-confirm.png` / `product-valid-long-metadata-failed.png`；原包可复现于 `ui-long-confirmer.zip`。影响KR01/03及完整合法格式接收。修复应使受支持外部字段→本地projection有明确、全域可行的规则；不能缩外部schema、静默截断或要求用户篡改原声明。保完整原来源，并准确提示未直接映射的字段；必要显式本地调整应真的能准备完整草稿。

### F2 [P2] 材料已接收的同来源同版包不参与manifest硬冲突检查

位置：`/workspace/OptraCall-Aurora/src/server/knowledge-reception.ts:140`；同版SQL防线 `knowledge-reception-schema.ts` 也只看已正式采用的来源。`packageConflict` 从 `knowledge_package_sources JOIN knowledge_reception_mappings` 查历史，而此前仅“保存为材料”的准确包不在这些表中。

独立复现：A正常包通过预检并实际 `save_materials`；B保持同producer_id/package_id/package_version及完全相同item内容，仅更改正式manifest.description，令JCS manifestDigest改变。B的 `originOperationId` **明确指向A实际材料operation**，因此已经是同一明确来路；B receive仍返回accepted/本地v1，而KR02/KC29要求同版不同正式manifest硬冲突。见 `probe.mjs` 最后一场景及 `probe-results.json`：记录A/B不同digest与实际accepted回执。这里没有按名称/hash臆认来源，没有要求跨独立未核来路串映射。

影响用户常用“先保存材料、随后正式知识接收”的顺序：同一包身份的已收冲突manifest可被当新规范内容接受，直到某版先形成知识映射才出现防护。修复应对当前可核、同一明确归属来路下已收到的准确规范材料也执行包版本身份核验，并保双方材料、真实逐项冲突回执；独立来路与ZIP重压不应误阻。

### F3 [P2] 恢复修订稿后隐藏准确本地目标和比较，仍可确认

位置：`/workspace/OptraCall-Aurora/src/client/knowledge-receptions.tsx:57`，显示条件在224、238–239行。恢复selections会保住id/baseline/reason，但 `bases` 每次从空对象开始，没有按保留的准确id/version/fingerprint重新读取；只有重新操作picker的onApply填bases。所有本地基准名称、原正文、全部本地字段差异都条件依赖base，所以刷新/重开后消失。

独立真实built Host操作：正式接收normal-minimal为本地v1 → 选择same-version-different包 → 明确revise并选准确本地v1 → 等待“本地基准”显示后填写非空说明并核localStorage → 取消 → 刷新 → 继续**同一**修订稿。实测action/reason及baseline(r1/v1/FP)保持，但基准标识、旧正文和metadata comparison数量为0/0/0，**确认按钮enabled=true**。见 `revision-restore-probe.mjs`、`revision-restore-final.log`、`revision-restored-observed.json`，及已亲看 `revision-restored-confirmable-no-baseline.png`。首次综合浏览器脚本也观察同一消失现象；后来独立单稿反例排除了其他稿干扰。

服务端CAS仍防并发覆盖，此问题不声称绕过CAS；实际风险是用户继续修订时不再知道将修改哪份本地知识、原准确正文与正式字段差异，只看到外部内容却可确认。影响KR04/KR11、K04-9/K06-7/K07-2。修复需按原准确基准恢复只读信息/比较，并明确展示缺版、暂败、冲突；不能换latest，也不能抹原稿或强迫重选基准来掩盖丢失。

## 3. 独立实际检查

所有输出仅写本目录。源码、测试、参考、依赖、暂存区、分支与附件未写；合成数据在本目录隔离，未动真实用户资料或设备。

| 检查 | 实际命令/证据 | 结果 |
| --- | --- | --- |
| 全核心Node26.14.0 | subreaper + GOMAXPROCS=2/UV_THREADPOOL_SIZE=1/NODE_OPTIONS=--v8-pool-size=1 + `scripts/run-with-node.sh node --test --test-concurrency=1 tests/server/*.test.ts tests/client/*.test.ts tests/engineering/*.test.mjs`；`independent-full-core-node26.log` | **385/385 PASS**，0fail/cancel/skip |
| 本包Node26 | knowledge-reception核心/HTTP/scenarios/migration+client storage五文件；`independent-permanent-node26.log` | **27/27 PASS** |
| 本包Node25.9.0 | 同五文件，用已核官方私有副本绝对node路径；`independent-permanent-node25.log` | **27/27 PASS**；未把系统Node作验证 |
| 本包真实浏览器 | 原 `tests/browser/knowledge-reception.test.mjs`，AURORA_BROWSER_BUNDLED=1，已读公开低线程launch适配；`independent-permanent-browser.log` | **11/11 PASS**，0fail/cancel/skip，built Host |
| 自编独立接收反例 | `probe.mjs` / `probe.log` / 每场景JSON | 正常accepted，F1三原例failed，F2同版材料来源冲突漏判accepted；SQL计数/FK/来源与回执可查 |
| Schema→本地边界扩展 | `projection-matrix.mjs` / `projection-matrix.json` | 18个全schema/item valid真实receive，11accepted保完整原声明、7failed，确认F1同根因覆盖范围 |
| 自编真实HTTP及读端消费者 | `http-consumer-probe.mjs` / `http-consumer-results.json` / `http-consumer.log` | 真实multipart201；有效UTF8/BOM/CRLF/NUL/😀正文bytes相同；未知分类/维护者/高精度offset/extensions完整；本地owner空；client准确版/原operation可读；compare相同；export保完整原声明；错误requestDigest拒绝 |
| 独立冻结/实物 | `frozen-browser.mjs`/`frozen-reading.json`；`product-browser.mjs`/`product-reading.json`；独立修订反例 | 冻结3视口、产品18截图状态及恢复反例1图，全部亲自view_image；F3确认，其余所测视觉骨架通过 |
| 完整差异/归档 | `reviewed-candidate-manifest.json` / `diff-numstat.txt`；KC3 archive sha索引 | 107文件hash已核，9项旧证据SHA全相符；无保护目录/SDK/CI差异 |
| diff格式 | `git diff --check 79bde68..6129fdc` | **FAIL**：新增源码空行若干尾空格；两fixture CRLF按原字节不应清洗。非本报告P2，不以格式遮业务问题 |

初次冻结浏览器使用旧action定位器超时，后改用实际按钮名称成功；projection扩展脚本初稿括号语法错；修订恢复调查早期定位多稿及恢复textarea带value的label导致exact定位失败。全部原日志保留为验证脚本/定位工程错误，不冒产品RED或环境UNKNOWN，也没有放宽超时/断言换绿。恢复反例最终使用新隔离数据、原准确稿和当前textarea实际值完成。

本地浏览器Chromium156.0.8078.79用公开single-process/低线程参数，**只证明所测应用布局、交互及持久化**，不能认证多进程隔离、代理、字体引擎。正常远端CI保持原配置。root另报实际head CI run48822678149两Node385、Node26正常192；本复核未取该run原日志，不拿这条作者回报代独立结果。PR/main实际CI、squash/结案此时NOT_RUN；新P2成立时不得据head GREEN称KC4完成。

## 4. KR01–12 逐项预期/调用链/行为矩阵

| 条款 | 从原验收导出的预期及实际入口 | 独立证据/差异 | 结论 |
| --- | --- | --- | --- |
| KR01 | KnowledgePackages预检→材料/知识不同明确动作；普通表单不依赖规范包；一次确认v1，预检/适配0正式写 | 27核心/11浏览器、真实HTTP、普通/包实图；未知核心转普通原浏览器通过；合法包投影失败见F1 | **FAIL F1**，其他所测通过 |
| KR02 | 实际来路隔离；同版同FP unchanged，异文/同包JCS不同硬冲突，ZIP重压不误冲突 | 既有采用后的同版/重压/企业v2保留/重叠默认接收均实跑PASS；仅材料先接收漏判见F2 | **FAIL F2** |
| KR03 | 完整正式原文/原声明/未知/时间精度/控制与补充字符保全，不假企业真相 | 自编HTTP及18边界；accepted样例准确snapshot/export保原；合法较宽字段接收失败F1 | **FAIL F1** |
| KR04 | 新建/准确修订/显式派生、明确完整差异、一对多关系；no-op/企业改版不回滚 | 核心no-op/owner/适配/并发通过，浏览器修订和适配通过；恢复后准确基准/完整比较消失F3 | **FAIL F3** |
| KR05 | 所选坏项保index/未知；准确有界依赖、合法环、按用途/强弱/范围分开，不造未选知识/latest | 全核心含reader边界；本包partial/unsupported→显式body-only、未保存semantic阻断、既有原依赖/传递失读实跑；visited集合/100000边/63外部源上限不会截断冒成功 | **PASS**，合法字段失败另列F1 |
| KR06 | UI/API同领域confirm，每知识正文/源/映射/业务回执同事务，文件IO先于SQL；独立部分成功 | knowledge.confirm→p.operation/runOperation→map trigger；实际映射SQL故障整份回滚；partial、双重叠同原请求/不同请求通过 | **PASS** |
| KR07 | 冻结原BE02请求、异请求冲突、ACK/取消/UNKNOWN先查，成功不重放/迟到不盖新稿 | 原场景真实v2r4→v3r5只冲突相应项；原lostACK两查询、parentCOMMIT未知隔离重开、已提交child失源后恢复、sealed原input、失败outcome拦迟到；浏览器query503零重发、cancel迟到保持 | **PASS** |
| KR08 | Host actor/workspace/写权/准确源当前资格重核，已独立正文/历史与原件资格分开 | 实际HTTP403 origin/foreign actor字段拒绝/外workspace拒绝；SQL伪actor/版/bytes/origin拒绝；source reader current/read/current及正式事务verify；失原材料不抹已确认正文/已提交child事实 | **PASS** |
| KR09 | 材料/知识/语义三维真实结果，准确reader/来源/历史/compare/export完整原metadata，不冒ready | 自编消费者读取/导出/compare/错误digest拒绝；accepted/partial/failed真实UI；source原声明/本地事实分开，not_requested；未出现自动云/语义启用 | **PASS**，F1合法输入未能成为正式版本已单列 |
| KR10 | 一库/I06/root_operations，真实populated20增量保67旧表/DDL/行/文件/FP/receipt，备份/DDL故障 | 迁移两测试独立两Node通过，385全核心含旧schema升级；新73表/六新增表，FK/immutable/原子映射约束；SQL fixture hash及旧记录/原件/备份逐项断言成立 | **PASS**；KC6全云备份未实现属后续 |
| KR11 | 编码前root实读证据；非作者同视口亲操作/亲看；纵向持久化、错误恢复、三主题/视口/键盘、PR前实图 | root既有reading的冻结hash/映射可读；独立3冻结+18产品截图、11永久浏览器及新增单稿恢复反例；740/366/650骨架通过，但F3隐藏基准仍可确认 | **FAIL F3**；PM向用户展示工程出口待完成 |
| KR12 | 原KC2 executed=false保持，新真实command映射/不同digest、真实反例；完整非作者/职责/CI/Git后结案 | scenarios独立实跑通过，未改原fixture；107全包/本报告完成；385全核心、27双Node、11浏览器；三个P2尚未修，PR/main/结案NOT_RUN | **FAIL：需返工/复核及后续工程出口** |

KC48映射：KC01–04/07–10/17–24/25–28/31–32沿未变KC1/KC3 reader和完整385检查；KC05–06/29/30受KR02/KR04/F2/F3；KC11–16受KR03/F1；KC33–40受KR01/04/06/07/F1/F3；KC41–46受KR07–10；KC47–48受KR12及职责边界。KCT-V01/04/05/07/08在上述所测机制内通过，V02受F2，V03受F1，V06恢复呈现受F3。K04–07的当前切片对应KR01/03/04/07/08/09/11；Pi辅助、完整跨域引用、云发布/撤回、语义启用等未在本包实现的原责任不被这些PASS覆盖。

## 5. 非作者真实UI逐项矩阵

所有下表图均由复核者实际渲染/操作并用view_image亲看。`product-reading.json`保实际URL、视口、dialog text/rect/scroll/footer/focus与build identity。冻结HTML SHA256为 `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`，只读HTTP唯一提供原HTML，没改原件或浏览器策略。首次旧action定位错误保原日志。

实际构建 `dist/build.json.commit=6129...`，app.js SHA256 `c3de74a09aa19722565fccae29e66c724c6f78a495607ac0c075b151a316a675`，app.css `a747bdede8e9fda16d5e3d3d95690a43e1211ea64999c754bf83bc3b6c664e34`；dirty仅原attachments未跟踪，tracked源未变。普通轻接收与当前增量不是照搬原型模拟状态。

| 基准/条目 | 预期 → 实际生产入口 | 实图/实跑及差异 | 判定 |
| --- | --- | --- | --- |
| 04普通接收/K04-1 | 740px宽、名称+正文、三折叠段、独立确认、固定footer | `frozen-receive-{1440,1024,390}` 与 `product-ordinary-1440`；原三组/主次层级、品牌蓝和本地动作保持；Pi未接线不冒调用 | PASS所测骨架 |
| 04窄屏/CA22 | 390内366弹窗，内部body滚动/底部动作可达，Esc焦点治理 | frozen3视口，product三主题×3视口；rect/scroll/footer与Tab实际检查 | PASS |
| KC33/34新包接收 | 材料意图与知识意图明确；默认独立来路；动作/关系/范围/原声明按需 | `product-reception-{light,dark,system}-{1440,1024,390}`九图；无新增裁切/溢出，弱背景/焦点/状态可辨 | PASS所测视觉 |
| 主题AV01–06 | 蓝主色、亮暗system三项，真实设备偏好而非业务版 | 同九图；dark对比可辨、system当前环境为亮；原11主题/键盘流程通过 | PASS所测范围；未测mac设备 |
| KR09回执 | 正式accepted/blocked/failed逐项与材料/语义分维，不把材料当知识成功 | `product-accepted-receipt-1440`、`product-partial-receipt`、`product-valid-long-metadata-failed` | 呈现PASS；最后一图证明F1业务FAIL |
| K05准确reader/来源 | 650桌面drawer、窄屏可滚动，确认正文/准确源当前资格分开，原声明折叠 | `product-exact-reader-1440`、`product-exact-source-390`，实际打开准确v1与原来源；metadata/声明不丢 | PASS所测路径 |
| KR04版本比较 | 明确本地目标/准确旧正文/新外部正文/全部字段差异 | `product-revise-before-refresh`可见原准确基准及旧正文；`revision-restored-confirmable-no-baseline`恢复后消失而可确认 | **FAIL F3** |
| 草稿/存储/UNKNOWN/取消 | 保存原操作/选择/窗口归属，失败不发、未知先查、迟到不盖 | 原11实跑包含存储拒绝、丢ACK、刷新、显式独立稿、unknown503零POST、cancel迟到；本复核未以截图代副作用断言 | PASS原所测，恢复比较F3除外 |

未将normal字段的视觉PASS外推为所有超长metadata布局认证；F1修复会改变投影/草稿，需补代表边界实图和读端验证。未将截图路径存在称用户已看；PR前由PM按连续授权展示本矩阵、图及差异。

## 6. 职责、四原则、复用与数据矩阵

| 专项 | 实际调用链/证据 | 结论 |
| --- | --- | --- |
| Host管环境/资格 | Host从本机userInfo绑定actor；workspace/scope、Origin守门、I06准确文件、sources.current/verify、同DB事务/原operation治理 | PASS；F2身份核验完整性另列，不是新外部授权 |
| Agent自主执行 | 未加硬编码专业分析步骤/方法配额/Agent队列；新command只是用户明确知识接收业务动作 | PASS；本包未运行真实Agent/模型，不冒能力验证 |
| 复用Pi已有能力 | 原target1.4.0/integrations.not_connected；package/lock/SDK未改，未安装/调用、未只读内部SDK接口 | PASS范围；真实Pi运行NOT_RUN且属后续PI0/PIA |
| Semantica职责 | source声明与本地正式知识仍为权威；语义结果not_requested，未建第二Runtime/执行IR/脚本/自动真相 | PASS范围；真实0.7.0未安装调用，SEM/KC5后续 |
| 同一知识正式保存 | reception→knowledge.confirm→既有sources/operation；新增六表是同域意图/准确来源/映射，root_operations是唯一业务回执 | PASS，SQL映射失败反例证明原子性 |
| 正常用户动作/减负 | 普通名称正文独立；包一次知识确认、独立默认来源、可明确只正文/派生，无逐字段审批/Case三仓前置 | PASS设计；F1失败/F3重开隐藏比较须修 |
| 专业执行/许可 | 外部maintainer/confirmation/rights均原声明，owner不自动填；公式/IR/verification bytes保存不运行，不自动发布 | PASS，HTTP/18边界验证owner与metadata |
| 存储/旧记录/恢复 | 一SQLite+I06，additive20→21、原67表/13原件/旧FP/回执/一致备份保全，失败/COMMIT未知不恢复旧库盖新事实 | PASS所测迁移；KC6/真实云备份不在本包 |
| 范围/隐私/设备 | 未读取私人attachments，未操作Mac/上游三仓/AO/模型/云/MCP市场/发布；未联网抓包/加SaaS/RBAC | PASS已检查的源码与本复核行动边界 |
| 质量与工程事实 | 接收完整性≠专业真相/企业制度/许可/语义ready；本地测试、正常CI、工程交付、设备采用与用户验收分别记 | PASS原则；本候选工程不得结案 |

## 7. 返工与复核出口

请保留本固定6129报告、原P2/FAIL/CI全绿事实和验证脚本错误；不追改原结论。F1修复覆盖所有投影边界及准备草稿/正式写/读端/导出，F2补材料先接收与同源JCS冲突/独立来源/ZIP重压的正反及并发，F3补正常/缺版/暂败/并发恢复后的准确基准与完整比较，保持原选择与CAS。然后固定新的完整候选，重跑适用双Node/正常浏览器/CI并交非作者复核；原截图沿用须有明确影响判断。

复核者的浏览器、Host及子进程均已正常退出，已明确向root释放Chrome/构建独占窗口。原合成验证数据留本目录，不删除唯一现场；公开归档请仅复制下述证据索引中的非运行DB文件，并核字节。Git/PR/main/squash/结案继续由PM按有效授权完成；本报告不授权改变验收标准、设备采用或整阶段宣告。
