# KC4 e792 完整返工复核：REQUEST_CHANGES

复核者 `/root/kc4_full_cold_review`，2026-12-12 UTC，独立于唯一作者/root。本次固定完整候选 **e79243f684d34ccf33843db661691295a2aa9ee4**，基线仍为 **79bde68165b2656c696cc832f26040fab271c849**。根树开始/结束均e792，仅原 `?? attachments/`，tracked/index无WIP；不读私人附件。只写本隔离目录，未改源码/测试/分支/参考/依赖。

**结论：REQUEST_CHANGES。原6129的F1/F2/F3已在本候选按原问题范围复验关闭；新发现F4、F5两个P2，另有F6/P3浏览器夹具清理缺陷。** 完整验收、职责和实物矩阵如下；正常CI全绿不关闭这些实际反例。

## 1. 全包范围、原证据与规则

重新通过连接读取工单66最新完整KR01–12（仍Open，验收未变），复读当前spec/result/tasks及返工增量。AGENTS、唯一workflow、UI/品牌基准、KC48/K04–07及产品/复用规则均沿原已实际读取的同一字节；保护输入SHA见 `protected-input-sha256.json`。连续阶段3/4免逐候选等待，不免实物/完整非作者/实际CI，不把当前KC4等同整阶段或0.1完成。

完整base..e792为 **188文件**，6129..e792为 **94文件**，完整与增量diff分别保 `complete-diff.txt` / `delta-diff.txt`，逐文件SHA/大小保 `candidate-manifest.json`。不是只看三个修复：

- 原107文件中的94文件与原受核字节相同，13文件有增量，全部重核。另3个原有客户端文件（普通知识表单、管理API、草稿）首次进入本包diff；审扩大的Unicode单位/外部确认人接缝及实际消费者。
- 当前12个运行时增量叶逐项审：9个功能调整（码点验证/投影/普通编辑/来源/草稿/已知引用、材料冲突早查与SQL末防线、修订基准恢复）；3个仅去尾空白的接收API/包来源/dependency叶确认行为无变。全部原HTTP/Host/正式保存/映射/I06/恢复/迁移/消费者调用链和原永久测试仍纳入完整候选判断。
- 新3核心和1浏览器永久反例保RED/工程定位错误；外部schema/reference/冻结输入/唯一workflow/package/lock/.github均不改，没有为测试放宽原合同或CI。
- 73项原6129证据加原index全部与复核者原隔离文件逐字相等，原报告SHA仍 `0c8eda9437a79f05deb557d31d78c344fb21ba5481bd8e93fc17c3933845948f`；未复制原运行DB/contents/backups。旧6129 head CI三项索引hash/bytes全符，实际checkout与385/192计数已独立核读，见 `old-head-ci-check.json`。原REQUEST_CHANGES、三个P2、CI全绿、cancelled和脚本错误分别保原身份。

## 2. 原三个P2的复验

| 原问题 | 本候选实际修复与独立复验 | 结论 |
| --- | --- | --- |
| F1 合法宽字段/码点被本地拒绝 | shared知识输入按码点计name200、summary/scope/conditions20000、tag100，外部确认人2000；普通表单/准确来源/草稿/known references读端同核，正文25MiB/编辑器200000与I06文件名限额未借机扩大。独立原18向量现在全部accepted、准确原声明逐字相同，见 `projection-matrix.json`；本包双Node30含最大合法/越界拒绝及正式后续修订/导出；真实built UI接收200😀名称+201汉字确认人，再准备普通修订输入完整保留，见long-metadata图 | **原F1关闭**；新未知分类F4为不同根因，不冒所有合法字段已穷举 |
| F2 仅材料先接收未判同版JCS冲突 | 早查与正式knowledge事务trigger均查实际材料完成回执/Host actor/workspace/origin.id+producer/package/version+manifestDigest。原独立材料A→明确同来路B异manifest已conflict；双方材料保留，独立来路/同JCS重压正常；永久SQL反例屏蔽早查仍完整回滚无版/映射。实际UI先保存材料再明确来路接收异文回执conflict，见 `product-material-only-same-version-conflict.png` | **原F2关闭** |
| F3 重开修订稿隐藏基准/比较却可确认 | 按原id/version/FP/revision重读、key隔离过期响应；正常恢复目标/旧正文/全字段比较=1/1/1且可确认；503保稿禁新派发、重读恢复；另以真实HTTP提交并发v2，重开仍读原v1比较并禁新确认，不以mock当前版代真实并发。见 `revision-restored-observed.json` / `revision-restored-recovery.json` 和三图 | **原F3关闭**；原pending事实提示出现F5，单独保留 |

## 3. 新发现

### F4 [P2] 未映射分类误读Object继承属性，合法规范包仍接收失败

位置 `/workspace/OptraCall-Aurora/src/shared/knowledge-reception-projection.ts:17`。分类映射是普通对象，使用 `category[x.category ?? ''] ?? '未分类'` 时没有限定own property。合法外部分类 `constructor` / `__proto__` / `toString` / `hasOwnProperty` 分别返回继承的function/object，而非本地“未分类”；正式parseKnowledgeSnapshot拒绝。不是原型污染或执行攻击的声称，是支持合同中合法未映射值被拒。

独立实证覆盖纯函数、真实包/command、真实HTTP及真实built UI：

- `category-probe.json`：四个继承名称projectedType为function/object，local snapshot无效；`normal_unknown`/`prototype`正确未分类，known business_rule正确映射。
- `projection-matrix.json`：25个真实包，全部structure/item valid，原18边界及3分类对照合计21 accepted且原声明exact，四继承分类failed。
- `unknown-category-http.json` / `.log`：四例HTTP201但逐项knowledge=failed，category.state=unmapped，所选材料全部saved、原category逐字保持。normal_unknown对照accepted。对应合成ZIP随证据提供。
- 已亲看 `product-unknown-category-constructor-preview.png` 与 `product-unknown-category-constructor-failed.png`：有效预检可确认，却只得到“未确认成功”。

违反KR01/03、KC11“未知分类保原值并提示未映射”，同一投影也阻适配准备稿。修复应只映射明确七个自有代码，其他合法值均本地未分类并保持原声明，勿缩schema或保留特殊JS名称黑名单代替一般规则。

### F5 [P2] 原请求结果未明时，基准读取失败被显示为未派发/正文受阻

主要位置 `/workspace/OptraCall-Aurora/src/client/knowledge-receptions.tsx:244`，同根因展示在238行，相关泛化提示另在124/218行。

独立实际built Host反例：普通接收v1 → 明确修订 → 原请求真实HTTP201 accepted并已形成 **本地v2** → 丢弃客户端ACK → 保原pending/取消/刷新 → 打开“核对原知识请求”，将原v1基准GET设为503。此时UI断言 **“原准确修订基准暂不可核对；原选择保持，未派发接收。”**，同时因pending没有draft.inspection而显示 **“此项正文或声明受阻”**。实际原operation GET明确返回accepted v2；这些不是已知未执行或已知内容受阻，而是新的读取暂败/尚未读取。

脚本 `pending-basis-browser.mjs`、完整真实原回执 `pending-basis-observed.json`、已亲看 `pending-basis-incorrect-undispatched.png` 及 `pending-basis-original-recovered.png`。点击核对仍能正确GET原结果，**总POST=1**；因此本项不声称重复写入漏洞或GET恢复被阻断，而是UNKNOWN关键路径向用户提供错误未执行/受阻事实，违反KR07/09/KC40。成功原事实、当下来源资格和本地尚未取得inspection必须分开。

同根因应覆盖的静态分支（本轮**未另实际运行**，不冒已复现）：

- 124行补选/重预检失败对restored原pending也称“未派发接收”；当前一次补选失败不能证明原动作未执行。
- 218行原pending续办时若holdReception在赋值held前本机读取/保存失败，会走held=null的“未派发正式接收”泛化catch；应按已有冻结/派发事实区分。
- 244行basis changed提示要求“重新选择当前基准”，对已冻结原pending的控件却锁定，也不能以新基准替代原请求；应继续按原操作核对。
- 238行无inspection应标原包/声明待核对、以原回执为准；有实际inspection时继续如实标available/blocked，不能把unknown改成成功。

新未派发编辑稿的失败可以准确说本次尚未派发；原pending应保中性待核，并保原ID/载荷、原成功及GET恢复，不强迫换基准、重选或新建。

### F6 [P3] 浏览器fixture在launch成功后才注册Host清理，启动失败泄漏测试服务

位置 `/workspace/OptraCall-Aurora/tests/browser/knowledge-reception.test.mjs:2`。先await mailHost，后await chromium.launch/newContext/newPage，最后才注册t.after。launch或newPage失败时已启动的built Host没有清理器，Node测试全部报告失败后仍不退出；后续fixture继续积累Host并占线程。

本轮首轮12个launch EAGAIN时留下12个自有Host，第二轮mixed失败留下6个自有Host。已按实际PPID1438006/1439014和命令仅对本轮12/6自有Host发SIGTERM，由subreaper正常回收；未杀他人、PID1或系统进程。应在可能失败的await前注册含部分初始化状态的清理/finally，保原launch异常和断言/超时，不把全局资源错误当产品RED。作者已明确认领这项自有夹具修正。

## 4. 实际执行与环境边界

本轮所有私有数据均新建在本隔离目录或原永久测试的mkdtemp，未以新schema21冒造旧populated20。临时运行DB/contents/backups不进公开证据索引。

| 检查 | 独立实际结果/证据 |
| --- | --- |
| Node26.14.0本包核心/HTTP/scenarios/migration/client storage | 五文件 **30/30 PASS**，`independent-permanent-node26.log`，0fail/cancel/skip |
| Node25.9.0相同范围 | 已核官方私有node绝对路径，**30/30 PASS**，`independent-permanent-node25.log`；不用系统Node冒验证 |
| 自编真实接收 | 原probe现在控制/长确认人/补充名称标签全部accepted，材料同版异manifest conflict；SQL计数/receipt保 `probe-results.json` |
| 25合法投影向量 | 原18全部accepted、准确原声明相等；7分类向量3对照accepted/4继承名称failed，见 `projection-matrix.json`；不是只重跑原三个固定值 |
| 自编真实HTTP/消费者/导出 | `http-consumer-results.json`：有效UTF8+BOM/CRLF/NUL/😀bytes相同，原category/maintainer/高精度offset/extensions、local owner空、准确client operation/version、compare/export与错误requestDigest拒绝均PASS |
| 自编分类真实HTTP | 四合法unmapped failed、所有材料saved/原声明保原，正常unknown accepted；`unknown-category-http.json` |
| 独立真实浏览器 | 1个只读冻结脚本、1个单浏览器产品脚本、1个修订恢复/真实并发脚本、1个已提交失ACK/原pending脚本均完成；**3冻结+27产品图**全部逐图view_image亲看，详下表 |
| 原永久浏览器整文件两轮 | 第一轮 **0pass/12fail**：均launch pthread_create EAGAIN/Failed BrowserThread:IO，未进入应用。第二轮 **1pass/11fail**：包含waitForURL超时、失ACK替身fetch socket关闭及后续launch/newPage线程失败；前几类根因保UNKNOWN，不能由后续PASS追溯认定全同因。详两份完整原日志；未称本地12全通过 |
| 当前全核心/正常全站浏览器 | 复核者本轮未重跑全388/全193；原6129独立全385仍保原身份。已独立读root提供e792真实head CI raw，核精确checkout、Node25/26各388及Node26正常193、fail/cancel/skip0。具体SHA和摘要保 `actual-head-ci-reviewed.json`；不把CI代独立反例/视觉 |
| Git/保护集合/格式 | 188文件manifest、94增量、原73证据+index逐字核定；保护目录未改；返工src/tests diff --check退出0（原CRLF fixture保持原bytes） |

实际head CI **48827424437**：Node25 job150132364182，raw SHA256 `27ade8bb5726925e64e20eb5a3f775328e71e9aec717fcac7fa6922b818e3f42`；Node26 job150132364756，raw SHA256 `11f4612acd7d89149c4ebd8359948f8494cd2284e53baffa29c12d53ad116f45`。原日志在 `/workspace/artifacts/kc4-author-e79243f/`，实际读得两Node388、Node26浏览器193。PR/main/squash/结案NOT_RUN，当前发现未修不得结案。

共享环境有大量继承zombie/上层资源限制。首轮已证launch线程失败；第二轮原导航/Socket失败不无证断言同因。一次exec CreateProcess EAGAIN亦留事实。本复核未改系统参数/重启/清理他人进程。后续仅一浏览器一个Host顺序运行；隔离 `prime-node-io.mjs` 经公开Node --import在启动时只对自身脚本fs.stat一次，预初始化UV_THREADPOOL_SIZE=1的公共fs worker，不改产品、vendor、fetch、断言或超时。此模式成功证明所测应用行为；**不能认证浏览器进程隔离、代理、字体引擎**。正常CI保持原配置、单列证明。

修订反例首次脚本误把普通confirm成功HTTP200断言为201，原 `revision-restore.log`保工程错误，改为实际协议200后重跑通过；不冒产品RED。原6129定位/语法错误与作者原RED/UNKNOWN均未改写。

## 5. KR01–12、KC48和职责完整矩阵

| 条款 | 本候选预期/实际链路/证据 | 结论 |
| --- | --- | --- |
| KR01 双意图/轻接收 | 原普通表单独立；预检/草稿0正式知识、一次知识提交；本轮真实普通/规范/材料纵向、30核心及UI。合法unknown分类四值失败F4 | **FAIL F4**，其余所测PASS |
| KR02 来路/同版 | default独立Host来路；已有映射/材料回执同版JCS硬冲突、ZIP重压/独立来源、企业v2重导不回滚、并发唯一；30核心+独立probe+真实UI | **PASS，原F2关闭** |
| KR03 完整内容/未知 | 原18长度/Unicode/精度/元数据及原字节全部真实接受保原，后续客户端/编辑/导出同核；unknown分类继承属性F4 | **FAIL F4**，原F1关闭 |
| KR04 明确动作/准确映射 | 同一knowledge.confirm新建/修订/派生/no-op、owner、版本不串；F3恢复完整比较且真实并发禁派发 | **PASS，原F3关闭**；pending状态事实另F5 |
| KR05 所选坏项/依赖 | 30核心重跑partial/index/未知身份、显式body-only、缺未保存语义、原依赖/传递失读；bounded闭包/合法环/无latest/不造未选知识调用链不变 | **PASS所测机制**；语义引擎/专业质量后续 |
| KR06 同核心/原子性 | 同DB knowledge.confirm→runOperation→映射trigger、文件先落盘；映射故障/双重叠/迟到失败防线，以及新增材料同版SQL末防线独立于早查回滚 | **PASS** |
| KR07 原请求/UNKNOWN | BE02摘要、原冻结载荷/child sealed写/COMMIT未知/已提交child恢复由30核心重跑；真实失ACK原操作GET恢复且总POST1；但界面错误“未派发/受阻”F5 | **FAIL F5事实提示**，未发现本轮原操作重放 |
| KR08 当前资格/独立事实 | Host actor/workspace/Origin、来源ref/当前资格/正式事务verify、既有独立正文与当前源失效分开；原SQL/HTTP保护30重跑、真实HTTP消费者 | **PASS** |
| KR09 三维回执/读端 | accepted/conflict/partial/failed分别如实保存、not_requested不冒ready，完整长metadata准确读取/比较/导出；pending无inspection/基准暂败被冒已知事实F5 | **FAIL F5**，正常所测读端PASS |
| KR10 单账本/迁移 | 同一SQLite+I06+root_operations，6增量表/trigger，真实main79 populated20/67旧表/DDL/行/原件/FP/材料purpose/receipt/备份与DDL故障双Node重跑PASS；不得旧库覆新事实 | **PASS**；KC6完整云备份未实现属后续 |
| KR11 冻结/持久稿/UI | root编码前证据原字节保持，复核者本轮重操作冻结3视口，built当前三主题九状态+准确读端/长字段/F2/F3/F4/F5真路径并亲看；错误提示F5不准确 | **FAIL F5/F4业务路径**；所测骨架PASS，本地原12完整重跑失败如实保留 |
| KR12 原情境/工程出口 | 原executed=false未改；注册command/不同摘要、v2r4→v3r5单项冲突/独立成功/COMMIT未知真实场景双Node30重跑；完整188差异/职责/矩阵/当前CI raw齐，但新P2和夹具待修、PR/main等未执行 | **FAIL：待返工/复验/后续出口** |

KC48覆盖保持原完整矩阵的来源映射：KC01–10/17–28/31–32沿未改KC1/KC3及原/本轮适用检查；KC05–06/29–30由KR02/04复验，KC11–16由KR03（F4），KC33–40由KR01/04/06/07（F4/F5），KC41–46由KR07–10（F5），KC47–48由KR12/范围。KCT-V01/02/04/05/07/08所测机制通过，V03有F4，V06事实恢复提示有F5。K04–07对应接收、准确读取、来源、版本/历史/比较/导出仍按KR01/03/04/07–11；Pi、云发布/撤回、完整跨域引用、专业效果与SEM/KC5原后续责任不被这些PASS覆盖。

| 职责/四原则专项 | 本候选实际检查 | 结论 |
| --- | --- | --- |
| Host管环境/资格 | 本机actor/workspace、Origin、准确文件/源Ref、CAS、可靠操作与同库事务治理，权限非包声明授予 | PASS；F4不是授权/执行漏洞声称 |
| Agent自主/减少人操作 | 未加Agent队列/专业流程/方法配额/逐字段审批；轻接收无Case/三仓/模型前置、一次包确认；F3不再强迫重选丢失基准 | PASS方向；F4失败/F5误导须修 |
| Runtime/领域复用 | 正式knowledge.confirm/I06/runOperation唯一权威，新增准确来源/意图/映射同域，没有JSON账本/第二Runtime | PASS |
| Pi官方/版本 | target1.4.0仍not_connected，无SDK/package/lock/内部接口变化或安装调用 | PASS范围；真实Pi NOT_RUN/后续PI0/PIA |
| Semantica/专业边界 | target0.7.0未接线，语义not_requested；只存原声明/IR/验证bytes，不执行/核真/自动企业化 | PASS；真实引擎/专业质量NOT_RUN |
| 数据/副作用/设备 | main20增量迁移保旧事实；本复核只读仓库及合成隔离data，不读attachments、不动Mac/三仓/AO/真实模型/云/市场/发布 | PASS已审行动/源码范围 |
| 证据/职责/工程身份 | 原6129全绿与P2保留，e792正常CI独立核raw而新P2仍成立，本地失败/UNKNOWN/诊断限制未追改PASS | PASS记录；KC4工程出口未完成 |

## 6. 本轮真实UI矩阵与查看回执

实际build commit=e792，app.js SHA256 `e477e9ea99c9eaab97ad51f63032cb9851f18f56260a594f811ab8e99fb804b4`，app.css `a747bdede8e9fda16d5e3d3d95690a43e1211ea64999c754bf83bc3b6c664e34`；dirty仅原attachments。所有下列本轮 **3冻结+27产品图**均已通过view_image亲看，不是只生成/读DOM；`product-reading.json`保URL/视口/DOM几何/焦点/build/browser，F3/F5另保真实JSON。

| 基准/预期 | 本轮实跑图/行为 | 差异/结论 |
| --- | --- | --- |
| 04接收骨架，740桌面/366窄屏、三组details、固定footer | frozen-receive 1440/1024/390；product-ordinary-1440，实际按钮进入/Esc；冻结原HTML只读HTTP、SHA d99f83…不变 | 所测PASS；Pi未接线不冒原型模拟 |
| CA22/品牌三主题/三视口 | product-reception light/dark/system ×1440/1024/390九图，Tab在dialog内、scrollWidth/rect/footer检查 | 所测骨架/颜色/焦点PASS，未认证多进程/字体 |
| 接收/准确版本/原来源/partial | accepted-receipt/exact-reader1440/exact-source390/partial-receipt，真实保存并打开准确v1及来源 | 所测PASS，语义未请求/源原声明/本地事实分开 |
| F1长字段/普通后续编辑 | valid-long-metadata before-confirm/accepted、long-metadata-ordinary-revision390；名称200😀/确认人201原输入保全 | 原F1 UI PASS；无新裁切，文本输入内部滚动不截数据 |
| F2同版/材料意图 | material-only-same-version-conflict，先材料后明确同源B，HTTP回执也核conflict | 原F2 UI PASS，双方材料保 |
| F3正常/暂败/真实并发 | revise-before-refresh/restored；revision-restored-exact-baseline/unavailable-blocked/actual-concurrent-v2-blocked三图，原基准/全比较实际核 | 原F3功能PASS；503禁新派发可重读、实际v2后比较仍v1 |
| F4未映射分类 | unknown-category-constructor-preview/failed | **FAIL F4**，合法预检后failed |
| F5原pending/已提交原结果 | pending-basis-incorrect-undispatched/original-recovered两图；真实acceptedv2、客户端丢ACK、基准503、原GET恢复、1POST | **FAIL F5错误事实**；恢复能力PASS |

本轮没有再次独立完成原12永久浏览器全PASS；不得拿上述27图或远端193倒改两轮本地失败。实际已覆盖的单浏览器行为与正常CI分别可用，待修复fixture及F4/F5后再按资源条件定向重跑。

## 7. 返工交接

请保原6129/本e792报告、两次正常head CI全绿、真实F4/F5反例、本轮两次永久浏览器失败/UNKNOWN及自有安全收尾事实。集中修F4映射的一般规则、F5整个表单关于冻结原pending的事实用语/unknown分态、F6部分初始化资源清理；不要因此改外部schema、原operation、强制新基准或第三方。F4需含全部七个known和原型继承unknown正反；F5需对新稿/原pending分别覆盖基准503/变化/补选暂败/本机存储失败，区分实跑与静态意见。

新固定完整候选再交非作者复核，验证需保原成功/映射/准确字节/当前资格，正常head/PR/main CI及精确Git结案仍按原流程。当前源码/读取已封存；所有本复核Chrome/Host/session已退出，已明确释放Chrome/构建窗口。运行合成数据现场保留，不删唯一副本；公开归档只取evidence-index列出的非运行DB文件并逐SHA核。两Mac与整阶段3/4完成仍不在本报告结论内。
