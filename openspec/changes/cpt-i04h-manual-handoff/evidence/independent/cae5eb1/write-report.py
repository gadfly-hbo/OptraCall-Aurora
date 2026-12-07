import pathlib,json,datetime
b=pathlib.Path('/workspace/scratch/i04h-independent/cae5eb1'); old=pathlib.Path('/workspace/scratch/i04h-independent/051895c'); now=datetime.datetime.now(datetime.timezone.utc).isoformat(); rows=json.loads((old/'requirements-95-independent.json').read_text())
for r in rows:
 r['manual_review']='CHECKED_MANUAL_SCOPE';r['findings']=[]
 if r['id'] in ['T03-7','E01-5','SB07']:r['reason']='R1/R2已复验：Case/Project关闭后的首次发送均阻断；已采用准确合同的started允许；未采用新版/新改派仍阻断。';r['evidence']=['http-recheck.json','core.log','browser-suite.log']
 elif r['id']=='E05-2':r['reason']='R3已复验：同Task的list/kanban/detail均显示已承接待开始，started后再running。';r['evidence']=['independent-product/checks.json','independent-product/05-accepted-list.png','independent-product/06-accepted-kanban.png','browser-suite.log']
 elif r['id']=='E07-5':r['manual_review']='BLOCKED_UI_TEXT_F5';r['findings']=['F5'];r['reason']='请求/答复/独立ID和真实终态保留；但answered/cancelled仍显示当前等待方，实物已复现F5。';r['evidence']=['independent-terminal-request/checks.json','terminal-request-probe.log']
 elif r['id'] in ['E03-5','E14-3']:r['reason']+=' R4实际非法/完整时间草稿跨取消/重载、0错误POST/0pending及真实QuotaExceeded保护通过。';r['evidence']=['independent-product/checks.json','independent-unknown-03/checks.json','core.log','browser-suite.log']
 elif r['id']=='FE12':r['reason']='新E移除创建依据卡，首卡为任务管理信息，与冻结E一致；Brief/原保存版/准确handoff/既有交付侧入口引用保留。';r['evidence']=['independent-product-stable/01-running-1440-light.png','source-ui-check-02.log','core.log','browser-suite.log']
 # Retain source/approved expectation and every remaining owner; this is not product delivery.
 r['whole_requirement_delivered']=False
(b/'requirements-95-independent.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
md=['# cae5eb1 独立95条复验矩阵','','逐项沿原批准来源和全部后续责任；CHECKED仅本次manual范围。F5与3项Git证据缺口阻断完整候选结论，当前仍未取得用户截图确认或Git工程交付。','','| ID | 本次结论 | 依据/差异 | 后续责任 |','|---|---|---|---|']
for r in rows:md.append(f"| {r['id']} | {r['manual_review']} | {r['reason']} | {', '.join(r['remaining_packages']) or '本单尚未交付'} |")
(b/'requirements-95-independent.md').write_text('\n'.join(md)+'\n')
finding={'id':'F5','priority':3,'file':'src/client/collaboration.tsx','start':38,'title':'终态请求仍显示当前等待处理','expected':'E07-5/H06/H09：待谁处理应反映当前请求待办；answered/cancelled不再呈现未解决等待。','actual':'真实产品answered请求显示已记录答复及实际答复，同时创建人下面仍写等待对方处理；prepared→cancelled后显示已取消未发请求但仍写等待本地处理。实际r.state正确、终态无处理按钮，属于低优先级UI措辞冲突。','evidence':['terminal-request-probe.mjs','terminal-request-probe.log','independent-terminal-request/checks.json','independent-terminal-request/01-answered-still-waiting.png','independent-terminal-request/02-cancelled-still-waiting.png']}
(b/'findings.json').write_text(json.dumps({'resolvedFrom051':['F1','F2','F3','F4'],'remainingCodeFindings':[finding],'evidenceMissing':json.loads((b/'evidence-audit.json').read_text())['errors']},ensure_ascii=False,indent=2)+'\n')
s=f'''# I04H完整修复候选独立复验 · cae5eb1

**R1–R4及本次完整功能复验通过；固定候选仍待修正F5（P3终态请求措辞）和3项Git证据遗漏，不能认定完整交付PASS。** 用户对该明确候选的当前chat截图确认、实际新head/PR/main CI、PR、合并、Mac采用和整产品验收均没有由本报告取得。

复核者`/root/i04h_full_independent_review`，独立于唯一作者/root，未修改实现/测试/规格或固定证据。形成时间UTC：{now}。旧051的FAIL报告原字节不改；此次是新候选复验，不追溯将旧FAIL改PASS。

## 固定候选与完整差异

- 新完整SHA `cae5eb19cda994ceb4e72d7dd8b78d86073772b8`；上一完整复核`051895c6ec93ae1386de0f1daabead1e71c80def`；原main `fd832fe73cd5baf56550d30faf14242fb1a52300`。Issue24/领取7485909624、许可/批准输入不变。
- 仅从新精确git archive验证，5085项Git blob全部同候选，见archive-integrity.json。051→cae共470路径：产品/测试仅3src+2tests；其余为报告、证据和5份本单进度/复核/UI映射文档。没有改冻结spec、验收要求、schema/依赖/构建/CI/SDK或扩大产品权限。
- 3src为collaboration-commands、collaboration-state、tasks；2tests只追加R1–R4反例/三视图和E首卡断言，没有弱化旧断言。R1以真实发送资格而非辅助facts分类，R2区分已采用准确合同原事实与首次新版采用，R3列表复用executor事实，R4在remember前合法性校验且ordinary occurredAt允许可编辑字符串。E移除创建依据卡仅影响dispatch，源引用未删除。
- 输出仅本scratch；源码/测试/规范/固定证据只读，没有Git/GitHub写入、worktree/setup/安装/升级、Mac、SDK/真实模型/市场/云/凭据/业务数据访问。沿已读Cloud runtime/desktop技能的项目私有真实Chromium，不连接共享或用户浏览器。
- Node26.14.0、系统Chromium156.0.8078.79、Playwright私有合成context。仅build进程使用GIT_DIR/GIT_WORK_TREE读取该精确archive身份；tests不继承。源码commit=cae5eb1，dirty=true仅archive node_modules符号链接未跟踪；archive source全blob相等。实际下载app.js/CSS均核build摘要：JS `33a5e8b0270db6e21c26536667c72f5fde035d8a39cadcb1939d49717bf35e10`；CSS `a13df54f522f11f9363bbd0b6adb2fc92702200a3cc6d56696aff8ac1b09a5c9`；HTML `61239698d865a5b49c0d7e5db450057b0ac9d48492e7078a388ec217c18fdb01`；Host `d6bc8f33c2433f6099256ee3428a8dccae816898bc34d9e7d64d6491a860a954`。health schema9，Pi/Semantica仍not_connected。
- update_running_summary在本子Agent工具目录仍不存在，已显式查询并报告，无伪造摘要调用。

## 验收预期与独立结论依据

保留上轮从AGENTS/工程规范、批准冻结v13+AV增量、E65、CPT/KC及T/B相关条款先导出的预期。再次使用新archive中的冻结真实浏览器操作manual准备/完整正文/准确drawer/sent/received/accepted/started、外观及窄屏，亲自查看原图，不以作者PASS或旧051截图代替新产品。关键规则继续是准确正文/选材、三版本及单执行者、原授权请求与普通稿分开、UNKNOWN先查原operation、父级新工作/原要求事实分别守门、同eventId原语境，以及Host治理/Agent自主/复用现成Runtime/减少人工。

| 实际检查 | 命令/原始证据 | 结果 |
|---|---|---|
| 完整核心 | `npm run typecheck && npm run check:boundaries && npm test` → core.log | 169/169，0fail/cancel/skip；typecheck/边界通过 |
| 精确构建/产物启动 | `npm run build` / build.log；`npm run smoke` / smoke.log | 通过，真HTTP/CSP/实际资产hash/保存重开/SIGTERM |
| 全生产浏览器 | `AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=.../suite-shots npm run test:browser` | 71/71，0fail/cancel/skip，362695ms；browser-suite.log |
| R1/R2独立HTTP | http-recheck.mjs/json/log | 16变体，Case/Project×无标记/progress/blocked/paused/unblocked/resumed均不能首次sent；被拒无操作回执；已采用v2 started允许，未采用adopt/新改派仍PARENT_CLOSED |
| R3/R4独立真实UI | product-recheck.mjs/log、independent-product/checks.json | 三视图承接待开始一致；invalid time 0POST/0pending/无虚假storageFailure；invalid/valid ISO ordinary稿取消/重载保持；纠正一次合法POST |
| 真浏览器存储故障 | 同上14-real-storage-quota-blocked/15-storage-recovered | 实际Chromium本地存储填到5241972字符并抛10次QuotaExceededError；pending不能保全时0POST/保原稿；清配额重载后可合法保存。没有改Storage原型来冒充真实配额 |
| 多UNKNOWN及原载荷 | unknown-recheck-03.mjs/log、independent-unknown-03/checks.json | 两Task各原回执查询，不重发POST；较新ordinary稿按原tab保全；真正not_found才续办，原POST payload逐字相同 |
| 较旧回执/较高已知值 | late-receipt-probe.mjs/log、independent-late-receipt | 当前较高Task名称已读，恢复旧operation同时hold后续GET，已知名称不倒退；放行读后仍相同 |
| 主流程/准确材料 | product-followup、product-stable及source-ui-check-02 | binary8bytes准确下载；clipboard与MD下载完全相同；只导出明确选中input，未选SECRET不泄出；保存/重开v2、发送前旧v1有效、采用后queued/开始running；独立请求/答复/停止及准确过程回链 |
| 真main旧库→新候选 | baseline-migration.mjs/json/log | 从fd832fe真实源码生成schema8：28旧表/39行/21非空/8旧operation，升级cae schema9后旧schema/行/原回执/原bytes全保留；7新表加法；warm reopen DB字节一致 |
| 95/747/106 | `python3 scripts/check-v010-coverage.py`及requirements-95-independent.* | 95源ID/行/原要求/packages无变化；12/112/542、747计划项、34无环包、106冻结输入不变，后续责任未消除 |

## R1–R4复验矩阵

| 原051发现 | 新代码依据 | 独立因果复验 | 结论 |
|---|---|---|---|
| F1 P1 辅助事实绕过首次外发父级 | collaboration-commands.ts:175–177，仅state.send资格 | Case/Project、5辅助标记+无标记；所有首次sent=409；current=null/send=unrecorded；原operation not_found | RESOLVED |
| F2 P2 已采用v2原started误挡 | 同处，首次新版adopt仍newWork，已采用轮原started不再次当新工作 | 两种父级：active时v2 sent/adopt→close→started=201/running；close前未adopt→close后adopt仍409；新reassign仍409 | RESOLVED |
| F3 P2 list遗漏承接细分 | tasks.tsx:33 list与kanban同executor事实 | 同Task真正sent/received/accepted；detail/list/kanban全已承接待开始，started才running | RESOLVED |
| F4 P2 invalid时间误污染pending/锁写 | collaboration-state.ts:31及draft occurredAt字段 | 原yesterday保持可编辑，0错误POST/pending；有效ISO重开不误当UUID；真实QuotaExceeded仍fail closed；普通/授权原payload互不替换 | RESOLVED |

## 新发现 F5（P3）：终态请求仍显示当前等待处理

固定cae `src/client/collaboration.tsx:38`。E07-5/H06/H09要求等待方表达当前待办；当前创建人/时间段无条件拼接“等待对方/本地处理”。独立真产品对照：请求甲answered、badge已记录答复并显示实际答复，同时仍等待对方处理；另一请求prepared→cancelled后，badge已取消未发请求、处理按钮已消失，却仍等待本地处理。后端state、原waitingFor、reply和actor/time均正确，因此定为P3低优先级UI措辞冲突，不误报状态机或权限失效。

证据为terminal-request-probe.mjs/log、independent-terminal-request/checks.json及01/02原图。该问题由PM提示待核后，复核者按原条款及实际answered/cancelled两终态独立核定；没有预先采信修复倾向。适当修复是只在活跃请求呈现当前等待，终态明示已答复/已取消，并保原waitingFor历史数据。后续真实UI代码/构建变化必须另定候选，不能归入纯证据等价映射。

## 新实物/DOM/CSS逐项矩阵

当前主组为independent-product-stable（9张）及independent-frozen-final（15张）；全部是浏览器真实渲染操作后的原图和同名JSON，记录UTC、URL、实际browser、viewport、theme、DOM/CSS、build、errors/外部请求。已用view_image实际看图；六个产品组合无横向overflow、pageerror=0、external requests=0。没有注入样式或使用旧图冒作新产品。

| 冻结/期望 | 新实际产品证据 | 差异与结论 |
|---|---|---|
| 1440亮/暗，主852/侧255/gap25 | 01-running-1440-light、02-running-1440-dark | 骨架/导航/单一外发主状态/三版保留；E首卡现为任务管理信息，051多余创建依据卡顺序差异已消除 |
| 1024亮/暗，主526/侧220/gap18 | 01-running-1024-light、02-running-1024-dark | 两栏/三版可读；等待侧栏边界稳定后截图，无动画瞬态混淆 |
| 390亮/暗，356单列/三版纵向 | 01-running-390-light、02-running-390-dark | 无横溢出；控件/状态/正文可辨，正常关闭侧栏；窄屏表单可用 |
| AV蓝色/默认light/显式dark | 同六组合；system dark新context首屏light | 品牌增量符合；未把原v13紫色/系统默认回写冻结原件 |
| 730单确认卡/保存正文/对象/范围/选材 | 03-confirm-top-1440-dark；independent-product/02-confirm-1440-light；independent-followup/01-selected-refs-confirm | 自动预检+单准备动作，受限默认，MARKET disabled；无新增向导/模型前置/固定章节资格 |
| 640准确reader及来源/保存版 | 04-reader-1440-dark；independent-source-ui-02/01/02 | 准确h2/v2保持，选中input可导出；原保存版/Brief仍保两项准确refs（未选项仅内部），未为E布局删引用 |
| 原交付侧参考入口 | independent-source-ui-02/03-existing-delivery-reference-entry-retained | 既有入口保留；未把未连接交付/验收数量假填0 |
| 事实表单/键盘/焦点/错误恢复 | 05-fact-390-dark；independent-product/09/12/13/14/15 | Tab/ShiftTab/Escape及返回焦点正常；R4非法输入与真实存储失败准确区分 |
| 三视图同承接事实 | independent-product/04/05/06、suite-shots/h17 | R3差异已消除；queue主状态不变，只准确细分 |
| 保存/交接/采用/当前历史 | independent-followup/02/03及checks.json | v2发送前仍v1合同；明确adopt后queued、started后running；旧准确h/Brief不追改 |
| 多请求/准确答复/停止/终态 | independent-followup/04/05、independent-terminal-request | 各请求/回复独立、停止request不等于已停；终态措辞F5仍待修 |
| 同eventId/原上下文/准确回链 | independent-followup/06及核心/全71相关路径 | Task源事件及C/P投影、原准确h2/v2回链保留；无第二审计账本 |
| 取消/失读/迟到/原UNKNOWN | 全71的I04H故障场景+独立UNKNOWN/late receipt探针 | 已知保留，不换latest；普通稿不恢复授权、取消撤后续采纳；已提交/未生效分别查原操作 |

这些合成样例的内容、准确版与冻结示例不同，不冒称同数据像素一致。生产自由Markdown与冻结表单正文表达不同已沿原B/E批准合同；蓝色/默认light为AV明确覆盖。现剩终态文案F5，未借用户确认去接受已知未修逻辑；最终用户截图门禁仍待。

## H01–H12及职责/复用完整范围

H01同单库/immutable/独立identity和真旧库升级通过；H02客观正文/准确refs/实际bytes、CAS和父级分类复验通过；H03外部明确选材/正文/原件/导出/取消通过；H04人工facts/actual actor/source/未知外部occurredAt与recordedAt分开通过；H05单有效合同、提议/采用/开始/补发/linked改派、旧轮/late不复活经169/71和独立流复验；H06请求数据/答复/停止/本地终止/旧资格机制通过，F5文案待修；H07新工作与原事实16反例通过；H08原可靠operation/COMMIT未知/多pending/真实quota/取消与迟到通过；H09骨架/来源入口/新三视图/六viewport/key/focus实物通过，F5待修；H10精选复用/职责检查有效；H11总账/95责任/106冻结/I06F同步仍有效；H12证据3项、F5及当前chat用户明确截图确认/新实际GitCI尚待。

四原则未因修复变化：Host只管当前workspace资格、材料、事务、状态、可靠操作、取消与日志；专业执行仍外部。没有新模型前置、专业执行器、固定分析流程或第二Runtime；未碰Pi1.4.0/Semantica0.7.0官方包或依赖。R4减少非法输入带来的无必要reload；真正存储故障仍须保全后才派发。manual姓名标签不冒充principal/ACK；没有把本机路径当交付或云授权。

复用仍沿现成BE02单root_operations/事务、准确Brief、安全Markdown/Dialog/草稿/I06F真实bytes。BE04固定源blob/SHA与原051核定相同，只有freeze/unknown思想，旧JSON Store/锁/PID/boardTask DTO/可改target未迁入。此次无新依赖/SDK/并行服务。747计划项/34包/106原件及95全部后续责任不移除；MARKET/I04D/I04A/PIA/K/KC/WH/OLOCAL/PI0/云仍未由manual复验完成。原I06F PR23/main fd832fe/实际CI回执同步未改成新I04H交付。

## 固定证据审计与原FAIL保留

主manifest739项中**736项在Git对象中可读且bytes/SHA完全匹配**。缺3项均在旧非作者归档下：

- evidence/independent/051895c/baseline-v8-data-04/aurora.sqlite
- evidence/independent/051895c/http-probe-data/aurora.sqlite
- evidence/independent/051895c/independent-data/aurora.sqlite

旧342 manifest因此339/342可读；旧报告SHA `7de8d334d57b975351ca5027808fa2d83b7fb80d930813f12bb5e4cc2340dd54` 和manifest `b59dc0cca7652baab8d892145b3f63a49a97bf2a35c669ff65d207dd6a08f6d6`完整保留。旧根层00-main-baseline-check.log已实际入Git，16577bytes/SHA f486d8c...与author副本相等，上轮缺项已补；不能因此推导新739全部可读。当前3项为已声明合成SQLite，被忽略规则漏入，原scratch仍有；PM需按完整路径清单补Git并让非作者核最终纯证据映射，不删清单/不改原FAIL。evidence-audit.json记录固定cae当前事实。

10份新增author原始日志已读，new-author-log-audit.json保摘要。38/39是旧051全167/69，41/42因果RED、43/46核心169、44/47定向9、45父级variants、原40读回missing FAIL均以各自候选/阶段保留；未冒称新71或独立通过已被旧CI覆盖。原051CI47861421545是旧候选事实，不代本新候选CI。本独立复核没有连接GitHub重新查询新CI，因此新Git/CI由PM另按真实SHA核定。

本复验脚本原始非产品失败也保留：unknown-recheck初稿将原生fetch Response.ok误当Playwright方法；02错误要求另一tab读到tab私有普通稿；修正为各自原tab验证的03通过。source-ui-check初稿以过紧的getByText定位含可选标签的标题，超时；02按实际标题DOM定位后通过。没有改产品或测试来消除这些探针错误，不冒作产品RED。新增F5为真实产品answered/cancelled文本反例，与这些脚本错误分开。

后续F5改变UI源码，须新候选和受影响实物/功能复核；只有其后剩余报告/补SQLite/清单等纯证据提交且证明不改源、测试、规格要求、构建/配置/输入时，才可作最终映射。当前报告不批准PR，也不代替用户在当前chat确认新的明确候选截图。
'''
(b/'report.md').write_text(s);print('report',len(s),'chars; 95 rows; F5 P3 remains')
