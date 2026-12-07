import json,pathlib,datetime,hashlib
base=pathlib.Path('/workspace/scratch/i04h-independent/051895c'); c=base/'candidate'; now=datetime.datetime.now(datetime.timezone.utc).isoformat(); source=json.loads((c/'openspec/changes/cpt-i04h-manual-handoff/evidence/requirements-source-95.json').read_text()); author=json.loads((c/'openspec/changes/cpt-i04h-manual-handoff/requirements-matrix.json').read_text()); amap={r['id']:r for r in author}
findings=[
 {'id':'F1','priority':1,'title':'未发送交接的进展标记绕过首次外发父级保护','file':'src/server/collaboration-commands.ts','start':175,'end':176,'expected':'T03-7 / CPT SB10 / H07：父级关闭后首次外发须先恢复父级；准备或非发送事实不能改变首次外发资格。','actual':'真实HTTP对照组prepare→close Case→sent返回409 PARENT_CLOSED；prepared先登记progress、blocked或paused后再close→sent均201，Task转queued并建立currentHandoffId。existingExternal把任意externalKinds当作已经进入原要求工作。','evidence':['http-probes.mjs','http-probes.json','http-probes.log']},
 {'id':'F2','priority':2,'title':'已采用新版的原要求开始事实被关闭父级误阻断','file':'src/server/collaboration-commands.ts','start':176,'end':177,'expected':'T03-7 / SB10 / H07：父级结束后原准确要求的事实/收尾允许，扩大要求或重启才是新工作。','actual':'v1 sent/accepted/started→保存v2→v2 sent/adopted（父级active）→close Case→v2 started返回409 PARENT_CLOSED。当前要求已由v2采用事实固定，后续started不扩大要求；却因h.kind为update无条件newWork而被挡，持续queued。','evidence':['http-probes.mjs','http-probes.json','http-probes.log']},
 {'id':'F3','priority':2,'title':'已承接待开始在列表仍显示待承接','file':'src/client/tasks.tsx','start':33,'end':33,'expected':'E05-2 / H05/H09：queued应准确细分已承接待开始；同一个Task列表/看板/详情同源。','actual':'独立实际UI创建Task、prepare、sent、received、accepted，SQLite状态queued且executor已知；详情和看板显示已承接待开始，列表显示待承接。列表TaskStatus未传accepted，默认false。','evidence':['product-review.mjs','independent-product/checks.json','independent-product/05-accepted-list.png','independent-product/06-accepted-kanban.png']},
 {'id':'F4','priority':2,'title':'无效时间输入把正常表单变成页面级存储故障','file':'src/client/collaboration-state.ts','start':29,'end':31,'expected':'H08/H09：非法输入应保稿并可修正，不制造损坏的待核请求或把可用存储永久锁定。','actual':'真实UI在progress表单的occurredAt输入yesterday并提交：command先remember，readPending发现payload不符合collaborationInput后把storageFailure置true；api.write随后拒绝INVALID_INPUT并清pending，但flag永不清除。取消表单后所有协作写入仍禁用、本机草稿或原请求暂不可读；重载才恢复。JSON证据中pending=[]而canWriteAfterInvalid=false。','evidence':['product-review.mjs','independent-product/checks.json','independent-product/12-invalid-time.png','independent-product/13-invalid-time-after-close.png','independent-product/14-after-reload.png']}
];(base/'findings.json').write_text(json.dumps(findings,ensure_ascii=False,indent=2)+'\n')
# Exact 95 IDs/requirements retained; judgments below are independently assigned by affected behavior.
rows=[]
for r in source:
 id=r['id']; evidence=[]; scope='manual切片，后续责任不由本次复核消除'; result='CHECKED_MANUAL_SCOPE'; fs=[]
 if id.startswith(('C','P')) and not id.startswith(('CPT','PI')):
  evidence=['core.log','browser-suite.log','suite-shots/h13-case-source-change-guidance.png','suite-shots/h14-project-source-change-guidance.png']; note='原C/P轻编辑/准确约定/组织/来源提示完整回归；本地属性不追改原Brief或交接。'
 elif id.startswith('T'):
  evidence=['browser-suite.log','independent-product/checks.json','independent-followup/checks.json'];note='Task根、原状态、owner/executor、过程、同Task身份及准确回链实际验证；下游提醒/验收仍分包。'
 elif id.startswith('B') and id not in ['BE04','BE06']:
  evidence=['core.log','browser-suite.log','independent-followup/selected-export.md','independent-followup/06-process-exact-backlink.png'];note='保存/草稿/准确refs及历史回链经全回归和实际UI v2保存、重开、明确选材与原交接阅读核对。'
 elif id.startswith(('E01','E02','E03')):
  evidence=['core.log','browser-suite.log','independent-product/checks.json','independent-followup/selected-export.md'];note='单确认卡、默认受限、明确选材、实际bytes/导出/复制、语义负责人判断与准备/发送分离已核；MARKET/PIA等未接。'
 elif id.startswith(('E04','E05','E07','E09','E12','E14')):
  evidence=['core.log','browser-suite.log','independent-followup/checks.json','http-probes.json'];note='准确轮次/采用/请求及答复/停止/可靠原操作按范围核；正式交付/验收/市场续办由后续包负责。'
 elif id.startswith('O'):
  evidence=['core.log','browser-suite.log'];note='本次manual可复制导出，市场明确未连接；OLOCAL默认值与正式偏好收口仍待后续。'
 elif id in ['DM03','DM09','DM13','DM14','DM17','DM20','SB07','SB14']:
  evidence=['core.log','baseline-migration.json','independent-product/checks.json','independent-followup/checks.json','http-probes.json'];note='独立存储/身份/单有效采用指针/实际外部痕迹/Host actor/事务已核；未增加Runtime或市场权威。'
 elif id in ['FE12','BE04','BE06']:
  evidence=['archive-integrity.json','core.log','browser-suite.log','report.md'];note='重建生产App/SQLite权威，复用现成可靠操作/Markdown/Dialog/I06F；BE04仅参考freeze/unknown，旧JSON Store未迁入。'
 else: note='按来源原件、完整差异、全量检查及相关实际路径核对。';evidence=['core.log','browser-suite.log']
 if id in ['T03-7','E01-5','SB07']: result='BLOCKED';fs=['F1','F2'];note+=' 父级新工作与原要求事实分类存在已复现反例。'
 if id=='E05-2':result='BLOCKED';fs=['F3'];note+=' 列表缺承接细分事实。'
 rows.append({'id':id,'source':r['source'],'line':r['line'],'expected':r['requirement'],'manual_review':result,'reason':note,'evidence':evidence,'findings':fs,'remaining_packages':amap[id]['remaining_packages'],'whole_requirement_delivered':False})
(base/'requirements-95-independent.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
lines=['# 051895c 独立95条矩阵','', '此表逐项保留95来源身份；CHECKED只指本次manual范围，全部仍未作工程交付。F1–F4及UI确认门禁见report.md。完整原文和证据在JSON。','', '| ID | 本次结论 | 依据/差异 | 后续责任 |','|---|---|---|---|']
for r in rows:lines.append(f"| {r['id']} | {r['manual_review']} {'/'.join(r['findings'])} | {r['reason']} | {', '.join(r['remaining_packages']) or '本单尚未交付'} |")
(base/'requirements-95-independent.md').write_text('\n'.join(lines)+'\n')
report=f'''# I04H完整候选独立复核 · 051895c

结论：**复核完成，候选FAIL / 阻断交付**。4项可复现产品问题（P1×1、P2×3）未修复；另有1项同字节重复证据路径遗漏。完整167核心和69生产浏览器均通过，不能抵消这些反例。适用用户截图确认、PR/head/PR/main CI、合并、设备采用和整产品验收均没有由本报告取得。

复核者：`/root/i04h_full_independent_review`，独立于唯一作者`/root`；未参与源、测试、规格或固定证据实现。形成时间UTC：{now}。

## 固定范围及真实运行身份

- 完整候选 `051895c6ec93ae1386de0f1daabead1e71c80def`，产品提交`d9e4460`；集成基线`fd832fe73cd5baf56550d30faf14242fb1a52300`。Issue24 / 领取7485909624。
- Git完整差异338路径：29个src、14个tests、62个原始log、105个PNG，余为规格/索引/JSON/来源证据；不是只查产品提交或HEAD摘要。`changed-files.txt`固定完整清单。archive全4625项Git blob与固定SHA逐项一致，`archive-integrity.json`无任何不符。
- 主验证目录`candidate/`来自精确git archive；仅node_modules只读链接既有环境。没有worktree、setup、安装、升级、Git/GitHub写入、Mac/真实模型/市场/云/凭据/业务数据访问。父代理开始修复后，继续只读此固定archive，未把活动canonical源码当051。
- Node26.14.0现成二进制；真实系统Chromium156.0.8078.79，项目Playwright私有headless合成context；不是静态DOM解析或用户浏览器。遵循已读Cloud runtime/desktop技能，项目测试浏览器路径获准；Cloud环境状态running，只有SSH portal，没有虚构公开预览。未启用共享或用户会话。
- 仅build进程使用GIT_DIR/GIT_WORK_TREE指向精确archive读取身份；测试不继承它们。`dist/build.json.commit=051895c...`，dirty=true的唯一原因是archive中的node_modules符号链接被git视为未跟踪，不是源变更。实际app.js/CSS下载SHA与build manifest逐字节相同；health为schema9、Pi/Semantica not_connected。主机SHA `6dc210e3845052ee34c2abef86a6e65c992532a0430a614e260e114c469ccb16`；客户端JS `01866f5d21f52512e1c3da19165e82f428511b1db688e57cbabe7e519b1c1ac8`、CSS `a13df54f522f11f9363bbd0b6adb2fc92702200a3cc6d56696aff8ac1b09a5c9`。
- 工具目录查询没有`codex_app__update_running_summary`，无法调用该会话摘要工具；已向PM明确报告，并保留正常进展消息。

## 先导预期

先读AGENTS和工程规范（尤其独立复核/158–191附近），再从冻结v13、AV01–08、E65、T/B相关原文、CPT38/V05/V08/V09与KC准确bytes/范围/权限边界导出预期。随后才查本单H01–H12、tasks/result/ui-mapping/reuse/95行及实现。冻结v13用真实浏览器实际操作manual确认、完整正文、准确抽屉、sent/received/accepted/started、表单、响应式和亮暗；未修改冻结原件。

关键预期：一张卡按明确保存版/选材/对象/范围准备；普通稿不恢复授权；准备/复制/导出/发送/收到/承接/开始/采用独立；新提议不替换旧有效合同；单执行者与旧停止/旧资格治理；父级结束允许原准确要求事实，禁止首次外发/扩大/重启；UNKNOWN先核原operation，不换latest；当前/历史/准确原件及同eventId投影可回到原上下文；Host管理环境，不执行专业内容或自造Runtime。

## 实际命令与结果

命令均在scratch，PATH前置现成Node目录；完整原文日志保留。

| 检查 | 命令/证据 | 实际结果 |
|---|---|---|
| 核心 | `npm run typecheck && npm run check:boundaries && npm test` → core.log | typecheck/边界通过；167/167，0fail/skip |
| 构建 | 精确archive，仅build进程身份环境 → `npm run build` / build.log | 通过，源字节未动 |
| 构建持久化 | `npm run smoke` / smoke.log | 真HTTP资产hash/CSP、保存Case、SIGTERM、重开均通过 |
| 全生产浏览器 | `AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=.../suite-shots npm run test:browser` | 69/69，0fail/cancel/skip，345012ms；browser-suite.log |
| 冻结真实阅读 | frozen-read / frozen-flow-02 / frozen-final脚本和日志 | 独立实际点击/填写/原图/DOM；最终6视口主题组合及730卡/640抽屉/390事实表单 |
| 真实产品独立流程 | product-review / product-followup / product-stable脚本和日志 | UI创建、保存重开、实际binary下载8bytes、clipboard=Markdown下载、准确选材、v2采用、独立请求/答复/停止/原过程回链 |
| 因果HTTP反例 | http-probes.mjs → http-probes.json/log | 无标记对照409；progress/blocked/paused绕过均201；已采用v2的started被误挡409 |
| 实际main→schema9 | baseline-migration-04.mjs → baseline-migration.json/log | 从真实fd832fe源码生成schema8：28旧表/39行/21非空表/8旧operations，旧schema/行/原回执/实际bytes全保留；7新表加法；warm reopen数据库字节相同 |
| 总账/冻结 | `python3 scripts/check-v010-coverage.py` | 12/112/542；747独立计划项，34无环包，106冻结snapshot输入未改。只证明计划完整 |
| 95责任 | requirements-source-95与矩阵逐ID、来源、行、原文、packages一致 | 95唯一ID；后续MARKET/I04D/I04A/PIA/K/WH/OLOCAL/PI0等不移除；本独立矩阵见requirements-95-independent.* |
| 证据可访问 | evidence-audit.json | manifest279项中278 bytes/SHA完全匹配；1缺路径，详下 |

## 发现及复现

'''
for f in findings:
 report+=f"### {f['id']} · P{f['priority']} · {f['title']}\n\n固定051文件`{f['file']}:{f['start']}`（范围{f['start']}–{f['end']}）。\n\n预期：{f['expected']}\n\n实测与因果：{f['actual']}\n\n证据："+', '.join('`'+e+'`' for e in f['evidence'])+'。\n\n'
report+='''## H01–H12独立矩阵

| 条目 | 实现/真实路径核定 | 结论 |
|---|---|---|
| H01 | 同SQLite独立Collaboration revision、handoff/content/fact/request身份，immutable triggers；真实main8→9迁移 | 范围检查通过 |
| H02 | 保存正文/refs/bytes客观阻断，确认自动预检，语义缺项负责人明确判断；stale CAS/事务内父级规则 | 父级反例F1/F2阻断 |
| H03 | 不可变正文、显式选材、实际binary及MD/剪贴板；未选输入SECRET不在外部导出；取消只保稿不造外发 | 范围检查通过 |
| H04 | sent/received/accepted/started及local copied/exported分离；实际actor/外部occurredAt未知与recordedAt分离 | 数据路径通过，F3显示错误 |
| H05 | v2发送仍采用v1，明确adopted先queued、started后running；原h补发/linked reassign/迟到不复活/单有效指针 | 核心不变量检查通过，F2/F3阻断体验 |
| H06 | 多独立澄清只答甲不动乙；stop request仍running；停止及旧资格需另事实；本地终止不造外部停止 | 范围检查通过 |
| H07 | 实际协作痕迹保护组织/恢复；首次新工作及原要求事实应分别守门 | F1/F2 FAIL |
| H08 | 共用root_operations/原摘要/COMMIT未知隔离；重复/同键异文/多pending/ACK/取消/迟到全回归 | 可靠路径通过；无效表单污染存储状态F4 FAIL |
| H09 | 真正产物与冻结6视口主题、确认、抽屉、原过程回链、Case/Project同eventId；正常/失读/取消/重开 | 主骨架可辨，F3/F4 FAIL；视觉差异仍待用户截图确认 |
| H10 | 现成BE02、Brief、Dialog、安全Markdown、草稿、I06F bytes；BE04固定源码全读，只参考freeze/unknown | 职责复用检查通过 |
| H11 | 95独立矩阵、747/34包/106原件；I06F PR23/main/CI同步且历史FAIL保留 | 范围/账面核对通过，不能称I04H已交付 |
| H12 | 本次完整非作者已完成，但发现未修；本chat用户明确候选截图确认、实际CI/PR/main/合并未发生 | 不满足交付门禁 |

## 独立实物对照矩阵

全部为同一固定051的真实production bundle，不注入CSS。主证据使用`independent-frozen-final/`和`independent-product-stable/`；每PNG有同名JSON，记录时间/URL/真实浏览器/视口/DOM/CSS/错误。亮色在系统暗色的新context中仍为默认亮色。已用view_image实际看原图，非仅列路径。

| 冻结基准/预期 | 真产品/证据 | 差异与结论 |
|---|---|---|
| E主栏852/侧栏255/gap25，单一外发状态主卡 | 1440 light/dark：01-running-1440-light、02-running-1440-dark；DOM852/255/25 | 主要布局保留。生产另有创建依据参考卡位于侧栏任务管理卡之前；冻结E首卡是任务管理信息，这一可见差异须在用户截图确认时明示，未认定像素一致 |
| 1024主栏526/侧220/gap18 | 01-running-1024-light、02-running-1024-dark；实际DOM526/220/18 | 主侧栏/三版仍可读；接收区在生产改为垂直，内容是本地核对而非假接市场 |
| 390单列、主内容356，三版纵向、可滚动 | 01-running-390-light、02-running-390-dark | 无横向overflow；蓝色品牌与可辨状态保留。标题/页签及已知区存在字号/间距差异，不冒称pixel match |
| v13紫色→AV蓝色、默认亮色/可显式dark | 6主题视口图；系统dark的新context首屏light | AV范围通过；未新增真实模型/云能力 |
| 730确认卡、对象/范围/正文/所选资料单卡，不另向导 | 03-confirm-top-1440-dark；independent-product/02-confirm-1440-light；independent-followup/01-selected-refs-confirm | width730、内部滚动/固定footer；明确manual唯一已接通，MARKET disabled；正文自由Markdown，无四章资格 |
| 640准确抽屉/准确版/原选材 | 04-reader-1440-dark；independent-followup/02-new-exact-reader | width640；原handoff/body/准确选中input可读，未选内容不导出，metadata/下载真实bytes |
| 事实550桌面/窄屏可滚动；焦点/键盘 | 05-fact-390-dark、independent-product/09-fact-390-dark | keyboard Tab/ShiftTab/Escape及返回触发按钮通过；无效时间触发F4 |
| 保存/交接/采用三版、待采用新版/历史 | independent-followup/03-pending-new-requirements、checks.json | v2保存和发送前v1仍有效；adopted再started符合冻结；F2是关闭父级后的新反例 |
| Task列表/看板/详情均显示承接待开始 | independent-product/04-accepted-detail、05-accepted-list、06-accepted-kanban | F3 FAIL，同数据不同文案 |
| 澄清请求与准确答复/停止非确认 | independent-followup/04-distinct-requests-answer、05-stop-request-not-stopped | 甲answered、乙sent；答复时间及actor分开；停止请求不假已停 |
| Task过程/原准确工作要求/已用Brief回链 | independent-followup/06-process-exact-backlink；69全回归相关路径 | 原h2/v2可回读；Case/Project与Task同eventId且原归属，不生成第二审计台账 |
| C/P来源属性轻提示，无新增审批 | suite-shots/h13-case-source-change-guidance、h14-project-source-change-guidance | 实际看原图，既有表单只加提示；未套用其他数据更新 |
| 失读/未知ACK/普通稿/取消/迟到 | browser-suite.log的I04H实际bundle场景、core.log；F4原图 | 已有known保留、不取latest、原操作恢复/取消后不采纳均检查；F4额外正常输入恢复缺口未被原测试覆盖 |

冻结与产品的内容为不同明确合成样例/准确版，不假称同业务数据像素对比；可见未接功能、参考卡和排版差异如上。最终稳定组pageerror=0、外部请求=0、产品文档横溢出=false。早期390-light与1024-dark图曾抓到侧栏过渡态，已保留原图并排除其最终比较资格，后补等待真实侧栏边界稳定的stable组。

## 职责、复用、权限与未做范围

Host仅管理当前workspace资格、材料、状态、准确版本/事务/可靠操作、取消与日志；专业执行仍外部，manual姓名标签不是principal。没有模型前置、专业计算、外部执行器、固定方法链、第二Runtime或SDK内部改写。Pi/Semantica真实来源/运行采用未发生，不由not_connected或本地测试推导已采用。普通读/创建/保存不加审批；必要语义判断/发送事实依真实用户表达。F4是确实增加无必要人工作业的缺陷，须修。

BE04原件11828bytes，SHA256 cf77e7fc56edd460edd43c5acd4abd1e64120da40a1c1153bf75041b5f19c959，Git blob 8f5939d7d417c8ff9d85173a84dce95e00d41918独立重算相符；全源已读。它的旧JSON/锁/PID/boardTask/可改target/state/rename未迁入。现成BE02事务/唯一root_operations和I06F实际bytes有因果SQL/ACK/取消/磁盘/权限测试通过；没有新依赖/官方包变更。

I06F补记与固定原始最终回执7485516593逐项相符：PR23、main fd832fe、head47842150057/PR47843013788/main47843925584及其双Node141/浏览器62；前次FAIL保留。本复核核的是固定回执与本次账面同步，没有重新连接GitHub声称实时查询结果。95原ID不把E65全部记完成，正式交付/验收/I04D/A、可信MARKET/PIA/云/KC/WH/OLOCAL等仍属后续。计划校验PASS只证明计划覆盖，不证明整个0.1.0。

## 原始失败与证据缺口

- 候选manifest279项，唯一路径`evidence/00-main-baseline-check.log`未入Git。期望16577bytes/SHA f486d8c14a74c541025d672ec326ea11e9f39d29874f64472219dee5605a38c8，与已入Git的`evidence/author/00-main-baseline-check.log`完全同字节。源日志可复核，但固定manifest尚不自洽。PM应补入该重复路径或明确最终映射，并由非作者核最终差异；不能据manifest存在称279项可读。
- 50份author原始log实际读取，摘要在author-log-audit.json；01缺路由405→201、07外部时钟污染、13未发改派/received材料绕过、16新版started仍queued、30superseded丢失的原FAIL保留。04/05/08/09/21等原测试/夹具前提错误不冒称产品因果RED。原I06F的FAIL和历史待交付文字未被删除。
- 本独立冻结脚本最初将显式role=tab误按button定位，出现timeout；后用实际DOM的data-action点击成功。另一次prepare已自动打开drawer而脚本仍点击底层按钮，被backdrop拦截；修正脚本前提后成功。原始frozen-read*.log/frozen-flow-01.log及FAILED-state保留，均为探针错误，不是产品FAIL。
- 真正基线迁移探针初稿漏decision.person和feedback.detail，连续INVALID_INPUT为合成夹具错误；使用新的独立目录补齐后baseline-migration-04成功，01–03原日志不删，不把无解释绿跑算通过。
- F1/F2来自PM提示的待核假设，已独立依规格判定并真实HTTP做有/无标记对照和完整回执；不是采纳作者口头结论。F3/F4由本独立真实UI流程另外发现。

后续必须先修F1–F4，固定新完整候选，重验受影响真实HTTP/客户端/列表与看板/关闭父级事实/错误恢复及实物，再作完整非作者差异结论。051原FAIL报告和图不能改成新候选PASS。最终纯证据提交只有证明不改源/测试/规范要求/构建输入后才可沿用原受验映射。本报告没有批准PR或替代当前chat的用户截图确认。
'''
(base/'report.md').write_text(report)
print('report written',len(report),'chars',len(rows),'requirements')
