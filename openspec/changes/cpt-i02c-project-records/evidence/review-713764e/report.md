# CPT-I02-C 固定候选独立复核（原始结论，不回写）

**结论：FAIL。** 固定候选 `713764e345e429523ec0974bc1ecd49b1496c3bd` 有四项可复现产品/UI问题 F01–F04。95项核心、27项生产浏览器测试通过，不能覆盖这些反例。该结论只指原候选；作者已接收返工，后续修复须以新完整SHA另验，不修改本报告或原始FAIL。

## 身份、权限与输入

- 正式 Issue #13；任务 `openspec/changes/cpt-i02c-project-records/`；基线 main `5172a3185741e7c67fb0ec35427351e755cef4a4`；分支 `codex/cpt-i02c-project-records`。
- 复核者 `/root/i02c_full_independent_review`，Codex 非作者独立聚焦上下文，未参与实现或修复。先读工程规范、原 P05/P07/P08/P09/P10、CPT38相关条款、品牌增量及冻结v13，再查看作者规格/实现；以实际冻结界面独立导出预期。
- 原候选61个变更文件全部审阅：新增/修改源码、测试、文档、全部文本证据和8张原始图片。`changed-files.txt`、`candidate-changed-manifest.json`、`file-review.csv`提供逐文件身份和结论。原有DDL只有加法升级接入，未改旧表DDL。
- `git archive`导出到本目录`source/`；只读复用既有node_modules；全部1961个归档文件逐Git blob比对一致，另记SHA256，见`raw/archive-verification.json`。既有共享仓库/测试/规范和固定证据未修改。所有新增探针、日志、合成SQLite及截图在本隔离目录；未接SDK/真实模型/云/业务数据/Mac设备，也未发GitHub评论或PR。
- 已读并采用 Cloud Runtime工程验证指引、Browser指引；本任务明确授权项目Playwright真实Chromium。共享CUA的gaas-browser限制沿父任务已知事实；本复核实际操作项目Chromium，未调整浏览器权限。
- 环境：Linux x86_64、Node26.14.0、Playwright1.57.0、`/usr/bin/chromium`156.0.8078.79。生产运行自归档构建`dist/server/main.mjs`与真实React bundle、loopback HTTP/SQLite；全部资料合成。冻结访问`http://127.0.0.1:3014/#project/p01`，原文件未改。
- 归档构建需要Git身份；最终在隔离副本`.git`只读查询软链、`GIT_OPTIONAL_LOCKS=0`下运行完整check。build.json的dirty=true来自本地只读node_modules软链被Git当未跟踪项（不是源文件变化），1961文件字节核验已单独证明固定身份。`dist/build.json`记录源码SHA及实际host/client hash；运行health亦保存在`run2/raw/product-independent-result.json`。

## 具体发现

### F01 [P2] 成功保存丢弃回执，完整GET完成前仍展示旧事实并开放旧动作

位置：`source/src/client/project-records.tsx:92`、`:48`、`:56`。submit等待成功但丢弃ProjectRecordReceipt，关闭表单后只触发异步读取。独立复现：在已完成v3节点点击恢复未完成并确认，使真实POST提交v4 pending；延迟其后的records GET。表单已关闭，卡仍显示已完成v3，旧“恢复未完成”按钮仍enabled。可靠回执已知成功时不应继续提供已过时事实/写基准。应立即采用准确回执并保护较新已知根修订，在完整视图追平前暂停依赖旧视图的新写入。

证据：`F01-independent.mjs`、`raw/F01-independent-red.log`（真实断言FAIL/退出1）、`raw/F01-independent-result.json`（真实完整回执、可见旧卡、旧动作enabled）、`screenshots/F01-stale-card-1440.png`。作者独立同类FAIL只读副本在`raw/F01-author-browser.txt`、`raw/F01-author-red-delayed-view.txt`。本复核常规27浏览器全部PASS，与反例并列保留。

### F02 [P2] 普通完成/恢复强制增加确认步骤

位置：`source/src/client/project-records.tsx:66`。原P05-2明确“一键完成/恢复，可补说明”。独立操作冻结：点击标记完成立即v1→v2，恢复立即v2→v3，全程没有Dialog。候选第一次点击只弹“确认节点完成”，HTTP读取仍pending v1，必须再点“确认记录”。这增加普通管理操作并改变冻结行为；可保可选说明入口，但普通完成/恢复应直接沿持久操作/UNKNOWN机制提交。

证据：`raw/freeze-operations.json`、`run2/raw/product-independent-result.json`首项（弹窗及实际服务v1）、`screenshots/freeze-nodes-after-one-click-1440-light.png`、`screenshots/product-complete-extra-confirmation.png`。

### F03 [P2] 所属Case卡片误用目录回链样式，横排挤压标题与正文

位置：`source/src/client/project-records.tsx:57`。新增Panel使用`project-parent`，而`source/src/client/app.css:7`既有同名类用于目录回链button，包含display:flex/padding/background等。结果header/body横排，“所属 Case”标题在1440侧栏挤成竖列，摘要正文只占剩余窄列；正常、暗色和父读取失败均可见。冻结为正常card header在上、body在下。应使用独立卡片样式，不改变目录回链。

证据：`run2/screenshots/product-nodes-1440-dark.png`、`run2/screenshots/product-parent-unreadable-1440-light.png`，对照`source/openspec/changes/cpt-i02c-project-records/evidence/author-baseline/02-project.png`及独立冻结截图。

### F04 [P2] 版本历史从右侧抽屉/先列表改为居中弹窗/默认最新正文

位置：`source/src/client/project-records.tsx:109–113`，具体return在113。冻结`p-records.js:354–362`通过showDetail展示右侧640px全高抽屉，初始版本列表，选版后准确正文；候选reader居中730px Dialog，默认最新版正文和chips。该布局/交互变化无批准依据，也不属于品牌增量或未来消费者延期。应保留抽屉/先列表，准确深链可直达指定版；共享I02B Dialog复用不能自动批准Project布局变化。

证据：亲自操作同1440×1000浏览器原图`screenshots/freeze-node-history-viewport-1440-2.png`、`screenshots/product-node-history-viewport-1440-2.png`；`raw/compare-readers-2.json`记录实际文本及层几何。

## PC01–PC08验收矩阵

路径以下均相对本目录`source/`；“PASS”限本行已跑范围；延期项不写生产完成。

| 条目 | 从原基准导出的预期 | 源码及真实入口 | 运行/截图证据 | 差异 | 结论 |
|---|---|---|---|---|---|
| PC01 | 节点稳定ID、可选完整日期/说明、人工事实、不可变历史、原因与原文保留 | src/server/project-records.ts 31–100；/api/projects/:id/records；Project节点区 | core95中的6域用例；独立domain-independent.ts；run2节点创建/完成/更正截图 | 领域历史成立；P05-2一键交互见F02 | PASS（领域）；UI FAIL见PC07 |
| PC02 | 约定可空、显式模板仅稿、不可变正文、no-op不造版、准确旧文 | project-records.ts save_agreement；src/client/project-records.tsx 68/73–113 | core、独立UI模板前GET无agreement、v1/v2/缺版999准确reader | 正文/版本正确；历史呈现F04 | PASS（内容）；UI FAIL见PC07 |
| PC03 | 根revision+节点版+轮次CAS；同事务根/版/事件/唯一operation；同载荷原回执、异载荷冲突、异常无半写 | root-commands.ts operation；project-records.ts write；management-http；management-api | core95：回滚、COMMIT丢ACK隔离、HTTP重启、client验证；独立domain序列 | 未发现事务/权限缺口；保存后可见结果F01 | PASS（服务）；UI FAIL见PC07 |
| PC04 | 新工作事务内核active Project及可核未结束Case；既有节点事实/有原因纠错可closed/父不可核；取消不直接完成 | project-records.ts 64–89，root port assertNewWork | domain闭Project/Case新计划拒绝、既有事实成功；core父读取失败；browser旧表单关闭 | 提交守门符合，未以全禁写替代 | PASS |
| PC05 | 结束保未完节点准确ID/版/名；多轮原依据不改；重开不改节点约定；旧轮草稿不串新轮 | root-commands lifecycle；forms.tsx milestoneSummary；draft round/sourceKey | 独立domain snapshot/重开完全比对；browser闭环/两窗口UNKNOWN/轮次 | 正常闭环数据符合 | PASS |
| PC06 | 父Case独立读，准确采用反馈版/来源/采用时间/新版失效警告；失败保Project，局部重试，不能换latest | useProjectRecordUI parent effect/reader；management-http parent降级/events project限定 | 27 browser准确v1+新版警告/父分区失败；独立run2 parent-unreadable与重试 | 功能保全成立；父卡样式F03 | PASS（读取/守门）；UI FAIL见PC07 |
| PC07 | 保冻结主次列/disclosure/弹层类型/动作；可靠草稿/UNKNOWN/冲突；1440/1024/390亮暗键盘；保存后真实准确 | src/client/project-records.tsx/app.tsx/app.css | 独立真实冻结和产品操作/同视口原图；27 suite；确定性F01 RED | F01/F02/F03/F04 | FAIL |
| PC08 | 完整检查、固定候选独立复核、PR前截图展示与明确候选确认、真实head/main CI | task/result均保未交付状态 | 本次95 core/27 browser PASS；独立矩阵已形成但4FAIL；计划self-test PASS | 新候选复验、用户截图确认、PR/head/main CI/合并/设备采用均未完成 | NOT_RUN（后续交付门禁）；本候选复核FAIL |

## 原P条款及受影响页面状态矩阵

| 原条款/页面状态 | 预期 | 源码/真实入口 | 实跑/截图 | 差异与结论 |
|---|---|---|---|---|
| P05-1 节点空/创建 | 名称必填、完整年份日期可选、稳定身份；不猜旧日期 | project-records write/date，节点添加表单 | 独立UI 2026-12-18；domain 2028-02-29；core非法日期负例 | PASS；不导入旧示例，旧日期原文只在冻结展示 |
| P05-2 pending/done切换 | 一键完成/恢复，可补说明，Host actor/time，人工判断 | client 66/92 | freeze-operations、product extra-confirmation | F02，FAIL |
| P05-3 已完成/取消/更正/恢复 | 编辑留痕，已完成纠错必原因并保原文 | server动作状态检查、不可变version | domain缺原因拒绝、旧v1准确不变；suite取消/恢复 | PASS（版本与原因）；历史外观另F04 |
| P05-4 关联Task/准确交付 | 当前项目Task和准确交付可选，不以比例自动完成 | 当前refs恒空并拒绝伪refs；显示尚无消费者 | HTTP伪refs拒绝，UI明确未开放 | NOT_RUN，有据延期I03T/I04D/REFS；未造比例/交付 |
| P07-1 未设置/模板草稿 | 可空、未设置明确、显式模板不自动保存 | agreement Empty/template/Form | run2 template截图，保存前服务agreement仍null | PASS |
| P07-2 约定v1/v2/清空/旧文 | 本地不可变轻文本版本、actor/time/可选说明；旧文可回看 | server save_agreement；history endpoint/reader | core clear/noop，独立UI准确v1/缺版999 | 数据PASS；列表/阅读层F04 FAIL |
| P07-3 新Task默认准确约定 | 可移除准确参考、不追改旧Task | 未有真实Task/Brief消费；合同refs暂空 | docs/任务范围和UI未接线说明 | NOT_RUN，延期I03T/REFS，未假接 |
| P07-4 实际引用Task新版提醒 | 只提示真实引用者；保存/接受/云发布区分 | UI本地边界说明，尚无Task消费者 | UI明确未来接通，无“0引用”冒充结果 | NOT_RUN，延期I03T/REFS，边界表达PASS |
| P08-1 Case摘要/准确来源/警告 | 回链、状态、指定反馈版、采用时间、新版/失效警告 | parent effect、RecordReader复用 | browser Case exact summary warnings用例；run2父卡 | 功能PASS，F03样式FAIL |
| P08-2 固定单主Case | 不跨Case迁移/合并/共享或换主Case | schema外键、root update白名单 | core/HTTP作用域负例及固定case_id | PASS |
| P08-3 Case暂不可读 | 保Project和原归属，摘要降级局部重试，新工作阻断 | detail parent catch；project events可不读父；parent独立读取 | 独立run2 parent-unreadable、恢复后添加入口回来；core真实父读取异常 | 功能PASS，F03样式FAIL |
| P09-1 active/closed及完成/终止 | 主状态仅两种，完成/终止可区分 | root schema；app closed-banner；closures | domain terminated；browser closed screenshot | PASS |
| P09-2 结束依据/未完提示 | 结论/actor/time、未完节点准确快照；可说明后结束 | root lifecycle snapshot；forms warning | domain closure exact、suite closed、author冻结06-close | PASS；准确成果消费者延期 |
| P09-3 closed遗留收尾/新工作 | 既有节点事实/留痕纠错可写，新计划/范围/约定重开 | common domain分类守门 | core+domain，browser closed stale forms | 守门PASS；提交后旧事实F01及一键F02另FAIL |
| P09-4 Caseclosed项目收尾 | 允许既有收尾，新工作须先开Case；互不自动联动 | parents/lifecycle/project records | domain parentclosed Project仍active，新计划拒绝，旧节点事实成功 | PASS |
| P09-5 多轮/原因/原依据 | 重开原因，新轮关系，节点/约定/其他引用不自动改 | root_reopens/round guard | domain前后完全比较；browser two stale windows | PASS |
| P09-6 误建终止/无删除 | 终止留原因，无归档/永久删/回收站API | route白名单/immutable no_delete | core反例/源路由审阅 | PASS |
| P10-1 分区空态 | 节点/约定可空；未接Task/交付不伪造完成 | ProjectRecordSections/Task placeholder | 独立initial screenshot、suite空态 | PASS，准确消费者后续 |
| P10-2 不存在/外空间/缺版/失败 | 原定位保留，不换latest，范围一致 | server scope/UUID/read；client envelope/reader | HTTP跨项目404/伪actor/ref/Origin拒绝；UI准确999缺版 | PASS（来源）；F04布局FAIL |
| P10-3 局部失败/数量未知/重试 | 保其余区、数量暂不可得而非0，重试无业务副作用 | useProjectRecordUI/error及GET方法 | browser父/records分区失败；独立GET前后DB SHA256一致 | PASS；F01为保存与异步读之间的另一反例 |
| v13项目总览主次列/折叠默认 | 范围→Task→节点→成果→约定→历史；节点/约定默认收起；窄屏侧列后排 | app.tsx project-grid、Disclosure | freeze-dom.json；独立1440/1024/390亮暗；overflow各宽度相等 | 整体顺序/折叠/响应PASS；父卡F03 FAIL |
| v13节点/约定编辑弹窗 | 受控字段、滚动正文、固定footer、Escape/焦点 | shared Dialog、ProjectRecordForm | suite窄暗长文/键盘，独立表单截图 | PASS；一键事实被误变弹窗F02 FAIL |
| v13节点/约定版本列表/准确正文 | 右侧全高抽屉；先列表、选版准确内容；准确深链不切最新版 | ProjectRecordReader | compare-readers同视口原图与DOM | F04 FAIL |
| 品牌AV01–08/主题 | Aurora蓝色、无偏好默认亮；亮暗/system偏好；状态语义 | 既有tokens/appearance，未改冻结 | 全suite appearance、独立系统dark仍默认light、亮暗截图 | PASS；原冻结输入106份未改 |

## CPT工程与职责专项检查

| 基准 | 检查结果及证据 | 结论 |
|---|---|---|
| DM07/10 | 独立稳定project_records、不可变versions，Project根revision分开；no-op不造版；没有复制Task交付 | PASS，本次真实消费者范围内 |
| DM12 | 现有节点/约定准确读取以workspace/project/record/kind/version，错误占位不切latest；伪refs拒绝；尚无正式跨领域引用消费 | PASS（当前准确reader/边界）；后续REFS NOT_RUN |
| DM18/19 | 多轮closure/reopen追加，snapshot当时ID/版/名；同event_id在Case/Project映射，完整年月日/UTC记录点，读取无写 | PASS，domain序列及core/HTTP重启 |
| SB04/06/07 | 领域port只写自有表，根协调同SQLite事务/CAS；actor来自Host，URL target、workspace和输入白名单核验，父状态在command事务重核 | PASS |
| SB08 | 单一root_operations、摘要/actor绑定，同键回原结果，异键冲突；COMMIT未知隔离，客户端先GET原回执再原载荷本地幂等重试；每operation独立待核存储 | PASS，core及两个窗口browser；UI成功回执应用F01 FAIL |
| SB09/10 | 源历史完整不受UI分页截断，同eventId保原Case/Project；新工作/旧事实/纠错分类，父未知阻断新工作而保Project/旧节点事实 | PASS，core/independent domain/browser |
| 四原则/Host职责 | 没有Pi/模型/专业推理硬编码、没有第二Runtime或Agent队列；Host只做管理持久化、资格、预算外的本地功能边界 | PASS（当前不接SDK，真实SDK采用NOT_RUN） |
| 复用 | 复用已有Root CAS/操作事务、HTTP client、Dialog和准确Case reader；未迁入旧Store/JSON/会话生命周期；包/lock/SDK源码零差异 | PASS（运行复用）；误复用样式F03/通用modalF04须修，F02增加用户操作违反减少操作原则 |
| 延期/数据回退 | Task/交付/知识/目标真实引用消费者准确延期；无假比例/假接收成果/假已发布；schema5不支持旧代码读取，不能旧库覆盖新记录 | PASS（边界声明）；真实消费者/备份/设备/云NOT_RUN |

## 实际检查与原始失败保留

| 检查 | 实际命令/原始输出 | 结果与解释 |
|---|---|---|
| 完整核心 | `PATH=<existing-node26>/bin:$PATH GIT_OPTIONAL_LOCKS=0 bash scripts/run-with-node.sh npm run check`；raw/check-final.log/.exit | PASS：typecheck/boundary/95 tests/build/smoke |
| 完整生产浏览器 | `AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=<review>/screenshots/suite-final PATH=<existing-node26>/bin:$PATH npm run test:browser`；raw/browser-suite-final.log/.exit | PASS 27/27；真实bundle/HTTP/SQLite，不证明F01–F04通过 |
| 独立领域序列 | `node domain-independent.ts`；raw/domain-independent.log/.json | PASS：关闭快照/重开无改版、父closed、新工作拒绝、旧事实可写、原因、原回执/旧文、同事件、GET物理DB hash不变 |
| 独立真实浏览器 | baseline.mjs、freeze-operate.mjs、product-independent-run2.mjs、compare-readers-2.mjs | 已执行，raw/与run2/raw/、原图保留；F02–F04 FAIL |
| 独立确定性旧卡反例 | `node F01-independent.mjs`；raw/F01-independent-red.log/.exit | FAIL/退出1，原回执v4 pending但可见done v3，旧动作仍enabled |
| 计划覆盖 | `python3 scripts/check-v010-coverage.py --self-test`；raw/planning-coverage.log | PASS：747责任行、34无环包、106冻结输入不变；非产品完成 |
| 全文件与作者manifest | raw/archive-verification.json、raw/author-manifest-verification.json | PASS：1961/1961 Git blob一致、25/25证据hash一致 |
| diff-check | raw/diff-check.log/.exit | FAIL仅原始日志尾空格及既有记录空行；按明确要求保原日志，不修改，不作为业务实现缺陷 |
| 初始环境尝试 | raw/check.log（默认Node24拒绝）；raw/check-node26.log（95core后archive无Git build失败）；raw/browser-suite.log（尚无bundle失败） | 原始FAIL保留；明确环境前置问题，最终有效check另记 |
| Git环境尝试 | raw/check-git-readonly.log | 93/95；全局GIT_DIR/GIT_WORK_TREE干扰两项自建Git夹具，不是产品缺陷；撤去这些env后完整95通过。共享HEAD/工作树/reflog核无新增操作，未使用该无效结果冒充PASS |
| 独立脚本早期定位错误 | raw/product-independent.log（深链reload会重开reader，脚本未关闭即点底层）；raw/compare-readers.log（把标题误写为节点·版本记录） | 原始FAIL保留；只修隔离探针定位/流程，分别run2和compare-readers-2成功；产品断言未改 |
| manifest初次命令 | Git默认引号转义中文路径导致rev-parse失败；最终改NUL分隔ls-tree | 环境/探针错误，1961逐blob最终验证另存，不改源 |
| 作者原失败 | source/.../evidence/author-baseline全部原件；raw/author-logs-verbatim.json仅副本 | red-domain/red-browser为缺实现反例；TS actor推断、误主题按钮/未展开节点为作者已解释的真实失败，均保原字节/原FAIL |

## 交付与证据接收

本目录可由父Agent直接读取；作者manifest已核对，作者8张基准图全部打开，独立关键同视口与正常/失败原图已打开；其余自动截图保留供复验。父Agent已接收F01–F04并开展授权内修复；原候选没有工程结案资格。PR前用户截图确认、真实最终head/main CI、合并、设备采用和用户完整产品验收均未由本复核完成，分别NOT_RUN。修复候选应提供新完整SHA，再执行受影响验证与完整非作者复验；本报告不得追溯改成PASS。

证据保管：当前Cloud任务目录 `/workspace/scratch/i02c-review-713764e/`；父Agent在任务关闭/临时环境结束前负责持久归档、接收方实际访问核验和索引。临时路径与hash本身不是长期移交完成证明；本复核不销毁现场。
