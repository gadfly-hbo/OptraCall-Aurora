from pathlib import Path
import json,hashlib,datetime
p=Path('.');sha='cfa7055a07a37df9678b1fa26a45bfc7679ddab8';build=json.loads((p/'candidate/dist/build.json').read_text());now=datetime.datetime.now(datetime.timezone.utc).isoformat()
text=f'''# I04H完整候选非作者最终复核 · cfa7055

**独立复核PASS；当前无剩余actionable代码、验收差异或固定Git证据缺项。** F1–F4在cae的修复结论保持有效，F5在本候选真实产品中解决。此结论只覆盖本单manual实现/当前固定完整候选；用户当前chat对明确新候选的实际截图确认、当前实际head/PR/main CI、PR/合并、Mac采用和整产品验收仍分别待实际完成，不由本报告取得。无PR授权或截图确认记录被伪造。

复核者`/root/i04h_full_independent_review`，不是作者或实现子Agent；唯一作者/root。Issue24/领取7485909624、原main `fd832fe73cd5baf56550d30faf14242fb1a52300`、批准输入及权限保持。报告固定UTC {now}。旧051与cae报告/manifest原字节未动，原FAIL与后续修正分开。

## 固定候选、范围和实际运行身份

候选完整SHA `{sha}`，前一完整候选`cae5eb19cda994ceb4e72d7dd8b78d86073772b8`，产品提交`6a7d0e64cceb86d223d18a5f8f252d62aa155a41`。精确git archive在本目录candidate；5501 Git blob逐个与Git SHA相等，archive-integrity.json无差异。cae→cfa共423路径：仅src/client/collaboration.tsx和tests/browser/case-project.test.mjs属于产品/测试；本单result/review-fixes/review-request/screenshots四份文档只记进度/历史；其余均为证据及清单。完整changed-paths.json、product-diff.patch纳证据。无规范、验收条件、存储schema、依赖锁、构建脚本、CI、配置、冻结或批准输入变化。

原全部27 server、9 shared、其余30 client、31核心测试文件及13 scripts、1 CI和18 docs、1023 reference文件逐字节相等；只有1 client UI文件变化。range-reuse-basis.json与unchanged-range-hashes.json保完整摘要及来源路径。source权威仍精确Git对象，不因父Agent叙述默认相等。

使用既有Node26.14.0、Chromium156.0.8078.79、项目Playwright。仅build进程使用原仓GIT_DIR、该精确archive GIT_WORK_TREE与GIT_OPTIONAL_LOCKS=0读身份；其他测试没有继承。archive的node_modules只读链接导致build dirty=true，如实记录，5501源blob均相等；不是作者clean运行身份。实际从新host下载app.js/CSS并核摘要。Host源码与cae相等，bundle摘要随构建内嵌commit变动（scripts/build.mjs define __AURORA_BUILD_COMMIT__），不可把不同产物混成同一bundle：

- commit `{build['commit']}`；host `{build['hostSha256']}`
- JS `{build['client']['app.js']}`
- CSS `{build['client']['app.css']}`（cae相同）
- HTML `{build['client']['index.html']}`（cae相同）

所有输出仅当前scratch。没有源/测试/规格/固定证据修改、Git/GitHub写入、新worktree、安装/升级、Mac、SDK/真实模型/市场/云/凭据或业务数据访问。沿已经读取的Cloud runtime/desktop技能使用项目私有真实headless Chromium及合成context；不接共享/用户浏览器。update_running_summary在工具目录仍不可调用，已实际查询为空，未伪造调用。

## 基准、F5因果与完整差异判定

继续采用独立初次冷上下文从AGENTS、工程规范158–191、批准v13+品牌AV增量、E65、CPT/KC、T/B条款和本单spec/tasks先导出的预期；本次再次核工程规范及新精确archive所有变化。H06/H09、E07-5等待方应表达当前未解决请求；终态保留历史，不呈现继续等待。未按作者PASS反向定义标准。

源差异仅新增纯函数requestWaitingLabel(CollaborationRequest)，在原请求创建人/时间段替换文本。state为sent时当前等待；prepared时尚未发送/预期；answered/cancelled时原等待方。类型与真实typed客户端都只允许这四态。函数没有写入、请求、effect或新依赖，只读state/waitingFor。badge、答复、更新记录、处理按钮准入和回调都未变。

实际调用链：CollaborationPanel读取c.view.requests → requestWaitingLabel渲染；RequestDialog/RequestUpdateDialog仍走c.command → 原collaboration-state业务校验/remember → createCollaborationClient.write → collaboration-http → collaboration-commands.request/updateRequest → 原root_operations事务/准确事件。新函数不参与任何写路径。client/state/API与全部服务/schema/存储逐字节相等；未改变原waitingFor、请求状态、授权、单执行者或可靠操作。因此修复不扩大manual范围，也不引入额外人工确认。

本次还独立操作冻结实际“记录澄清/阻塞”入口：分别登记待对方/待本地两原问题，随后准确回复仅对方原问题。冻结实物会清除已答问题当前等待，仍保另一问题当前等待。frozen-f5-02.mjs/log、independent-frozen-f5-02两张原图/checks.json已亲自看图；与最终产品“终态不再呈现当前等待”的预期一致。最终产品按批准manual合同保原waitingFor并显示历史等待方，不为了显示终态修改原历史字段。

独立生产UI创建8条请求，真实点击保存/发出/答复/取消，随后重载；不是仅构造页面状态或mock响应。每条核原request.id/waitingFor/actor/createdAt在转态后不变、实际state及updates正确：

| 状态 | external期望/实测 | local期望/实测 | badge/动作及结果 |
|---|---|---|---|
| prepared | 尚未发送 · 预期对方处理 | 尚未发送 · 预期本地处理 | 草稿未发送，保留处理入口；PASS |
| sent | 等待对方处理 | 等待本地处理 | 已登记手工发送，保留处理入口；PASS |
| answered | 原等待方：对方 | 原等待方：本地 | 已记录答复、仅对应准确答复可见，无处理按钮；PASS |
| cancelled | 原等待方：对方 | 原等待方：本地 | 已取消未发请求，历史取消更新可见，无处理按钮；PASS |

八条均在六视口/主题组合重核相同文字；answered/cancelled没有“等待对方/本地处理”。原图independent-f5-02/card-*-1440-light.png为真实locator卡片原始截图，main/terminal-*.png为完整viewport原图；JSON记录实际DOM/CSS/viewport/build/UTC。已亲自用view_image查看全部八卡、六组产品首屏与终态视口及冻结六组首屏，未注入样式或以静态解析代真浏览器。pageerror=0、外部请求=0。F5 **RESOLVED**，不是接受残留差异。

## 新执行及有因果的沿用范围

| 检查/命令 | 当前候选实际结果 | 证据 |
|---|---|---|
| npm run typecheck；npm run check:boundaries | 通过 | typecheck.log / boundaries.log |
| npm run build；npm run smoke | 通过；真实资产hash、HTTP持久化、SIGTERM、workspace重开 | build.log / smoke.log |
| AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=... node --test --test-name-pattern='browser I04H' tests/browser/case-project.test.mjs | 当前生产bundle **10/10**，0fail/cancel/skip，61823ms；这不是全72 | i04h-browser.log / suite-shots |
| node f5-independent-02.mjs | 双方×四态8组合、实际UI写入/重载、原历史数据、六视口/亮暗、Tab/ShiftTab/Escape/返回焦点；通过 | independent-f5-02/checks.json与原图/JSON |
| node frozen-f5-02.mjs | 冻结双方原问题/准确单条答复/清除当前等待实测通过 | independent-frozen-f5-02及frozen-f5-02.log |
| node frozen-final.mjs | 原冻结真实交接/事实/准确reader及六组合重新操作；15张原图 | independent-frozen-final及frozen-final.log |
| python3 scripts/check-v010-coverage.py | 12/112/542、747项、34无环包、106冻结输入不变 | coverage-ledger.log |
| 固定Git对象证据读回 | 1151/1151，91,519,724 bytes，0缺失/0摘要或大小差异/0重复 | git-evidence-readback.json |

本次不盲目重跑无影响的169核心/全71旧浏览器或16 HTTP/配额/UNKNOWN/late/旧库迁移；这些是cae已经独立实际完成且原日志/探针/数据完整归档的证据，**不冒称当前cfa重新执行**。当前作者另跑169/72/新实际head CI，不用作者总PASS代本复核。

| 既有独立证据 | 未失效的精确原因与当前补验 | 结论 |
|---|---|---|
| cae完整核心169/169、生产浏览器71/71 | 31核心测试及其server/shared/client业务依赖全同；仅纯UI读函数变化，当前typecheck/build/10组I04H+8组合实际产物补验 | 无影响部分可沿用；受影响F5已替换新证据 |
| R1/R2 16真实HTTP（Case/Project×辅助facts/已采用/新采用/改派） | collaboration-commands hash faf5581cb9c56cbd89342ba8a9c33aa88ebbfa9239a74a9ffb1aaf436cb8bf89及27服务/shared/存储全同，helper不在写入调用链 | 原通过保持 |
| R3三视图、E首卡/原引用保留 | tasks hash 46f3cdee4ffc13cb7292f1662ee82419b9d776379dd171c4ca5b6be55a84237c和CSS/Brief来源全同；当前10组含R3及真实E首卡 | 原通过保持 |
| R4普通非法/ISO稿、真Chromium quota | collaboration-state hash cc1505c5d0890fd9afd567decda77e7aef33bc2152824c36d1bfe2ac68eb0fec、typed API/存储全同，当前10组含R4 | 真quota与完整日期普通稿结论保持 |
| 多UNKNOWN、原载荷/取消/late较高值不倒退 | 同state/API/reliable-operations/tasks和原准入全同；helper不写pending或receipt，当前10组重跑失ACK/取消/迟到等受影响UI路径 | 原独立查询/冻结载荷探针保持 |
| fd832fe真实schema8→cae9旧库升级 | 全storage/schema/27服务同；旧28表39行21非空8operation、原bytes/receipt及warm DB字节完全保持原证据 | 可沿用，不假称新迁移执行 |
| 准确正文/refs/实际8bytes/导出=复制/新采用/过程回链 | Brief、content、collaboration API及准入/schema同；当前10组实际产物重跑原文件/保存重开/v2采用/独立请求 | 原完整事实保持，新bundle可见路径补验 |
| 原六视口/表单/640 drawer/730确认/键盘/错误 | 全CSS、Dialog、安全Markdown、表单/回调原字节相等；本次新六组合及10组重验，八卡/终态和键盘另独立 | 未变结构可沿用；F5图片旧结论失效并已补新 |

完整逐文件SHA在range-reuse-basis和unchanged-range-hashes，不依赖目录名判定豁免。cae的旧F5 FAIL仍原样保留，只从cfa开始解决；051的原四项FAIL也不改口。

## 最终实物差异矩阵

| 批准冻结/要求 | cfa实际产品与原图 | DOM/CSS/差异及结论 |
|---|---|---|
| 1440亮/暗主852/侧255/gap25、E首卡任务管理 | main-1440-light/dark；terminal-1440-light/dark | 实测852/255/25，导航/三版/管理首卡保持；PASS |
| 1024亮/暗主526/侧220/gap18 | main/terminal-1024-light/dark | 实测526/220/18；新元信息在列内可读；PASS |
| 390亮/暗356单列 | main/terminal-390-light/dark，cancelled-390-* | 单列356、gap18，无横向溢出；终态/答复/当前等待和预期可辨；PASS |
| 品牌视觉AV | 新私有system-dark context首次light，显式切dark | 批准蓝色/default light覆盖原v13紫色/系统默认；未改冻结原图；PASS |
| 当前请求与终态 | 八卡原图、六终态viewport | 准备≠发送、答复/取消≠当前等待；保原历史等待方；F5解决 |
| 730确认/640准确reader/原正文refs/原件/三版本 | 当前10组suite-shots，原cae完整真实矩阵与不变CSS/组件 | 无新交互层/额外确认；完整材料、选择范围、不可自动采用保持；PASS |
| 表单/Keyboard/错误恢复 | 当前10组事实/请求/普通稿/失ACK/重开，独立active请求焦点返回 | 合法原动作不变，终态无动作；Tab/ShiftTab/Escape保原稿并返回来源；PASS |
| 原Brief/既有交付参考入口/E首管理卡 | tasks/Brief/来源字节同cae，当前首屏及10组 | 准确原引用未为布局删除；未连接验收/市场不假报完成；PASS |

新合成样例的Task名称/状态/数据与冻结示例不同，不宣称同数据逐像素一致；生产自由Markdown和AV覆盖仍沿批准B/E/AV合同。当前没有需用户接受的已知未修代码差异。PR前仍须PM在当前chat展示明确候选实际截图并取得确认；本报告不替代该门禁。

## H01–12、95责任及四原则/来源复用

H01同单库/真实旧库迁移、H02客观正文/准确引用/CAS/父级、H03选材/实际bytes/导出、H04人工来源/actual actor与双时间、H05单合同/提议采用/停止改派/late、H07父级新工作与原事实、H08可靠operation/UNKNOWN/普通稿/取消/真quota的cae完整结论按上述精确依据有效；当前10组补验实际生产。H06请求数据原机制有效且F5终态文案解决；H09布局/表单/导航/亮暗/视口/键盘新实际原图通过；H10四原则/复用及H11总账/I06F实际回执保持；H12本固定完整候选非作者和Git证据完整性通过，用户截图门禁/新真实GitCI/交付阶段仍待。

requirements-95-independent.json保留95条原source/line/expected/packages，原条款与source字节不变；只更新E07-5新F5验证，0未解决发现。每条whole_requirement_delivered仍false；MARKET/I04D/I04A/PIA/K/KC/WH/OLOCAL/PI0/云等后续责任未消除。747计划项/34包/106原输入与I06F PR23/main fd832fe/实际CI同步未被本manual复核改称整产品交付。

Host仍仅治理workspace资格、材料/事务/状态/可靠操作/取消与日志；专业执行在外部，Agent方法自主。此修复不改Pi1.4.0/Semantica0.7.0官方组件/版本、依赖或SDK接缝，不新增模型前置/专业执行器/Runtime/流程审批。复用原BE02单root_operations、准确Brief、Dialog/安全Markdown/草稿及I06F实际bytes；BE04白名单固定blob/SHA未变，只复用freeze/unknown思想，不迁入旧JSON Store/锁/PID/boardTask DTO/可变target或第二账本。manual标签不冒充principal/ACK，本机路径不当云交付。新helper只从已有状态推导措辞，未新增权限/人工作业或四原则例外。

## Git证据、历史FAIL与限制

主manifest1151项均已从固定cfa Git对象逐条验证bytes/SHA相等，0重复。原051完整342及cae326各自manifest全部可读且逐字节匹配；旧3及新5合成SQLite实际入Git，既有缺项已解决。old-review-archive-readback.json记录原报告/manifest完整SHA，scratch原件也核未变：051报告7de8d334d57b975351ca5027808fa2d83b7fb80d930813f12bb5e4cc2340dd54；cae报告56f015addaeaaeb360326c7cf7b9ad0fba281bd1cf3876ac0b2e11945e63c8de。原manifest相应b59dc0cc...与b7d7fed8...均精确核全长值，无删项遮掩。

author-log-audit.json已读51–54：51实际R5 RED、52检查/build、53定向10GREEN、54归档array/object前提与shell未set-e造成的分步提交错误。原40/49 missing FAIL、原051/cae作者CI与完整结果按原身份保留，不以最终Git补齐改写历史。此次没有访问GitHub查询当前CI，不能独立声称当前head或PR/main CI成功。

本次 reviewer探针原始失败也保留：两次archive审计先用格式化ls-tree误将Git非ASCII路径引号当真实路径；修正标准ls-tree -rz原始路径后5501项全相等。f5-independent初稿fixture正文缺验收表达又未提供语义确认，服务按既有契约409 REQUIREMENTS_CONFIRMATION（正确阻断）；02显式确认该合成fixture后全8组合通过。补充冻结脚本初稿生成器截取了HTTP回调中首个try而非main try，SyntaxError尚未运行浏览器；02修正截取位置后原冻结实际请求/答复通过，该脚本错误原日志保留。清单封存初稿用相对Path.parent定位旧scratch而报FileNotFound，已保留初稿/错误记录并改绝对路径核旧报告；该工具路径错误不涉及产品或Git证据缺项。原脚本/log/失败fixture未覆盖，原失败不冒作产品RED。已正常停止该初稿专属host，后续真实host/browser在finally关闭。

剩余actionable：**无**。只剩正常流程门禁和本报告/新原图/日志归档；若最后仅证据/进度记录变化，须对最后完整Git候选另核等价映射与逐对象清单，证明不改源/测试/规范要求/构建/配置/输入，不能将本报告摘要冒作未受验SHA。任何实际UI变化则重核受影响范围及用户新截图确认。
'''
(p/'report.md').write_text(text)
print('report bytes',len(text.encode()))
