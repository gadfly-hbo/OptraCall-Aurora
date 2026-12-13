# WH 实施结果

2026-12-12（Asia/Shanghai）：正式领取工单72/分支codex/wh-local-work，基线main19845ff。当前在研；规格/89来源与权限固定。尚未完成新产品实现/迁移/浏览器实读/验证/独立复核/实图/PR，不称WH或阶段完成。

REFS已由PR71/main19845ff交付，实际head48956998917、PR48958241559、main48959172251各双Node465核心、Node26正常246浏览器全通过，最终7649447688精确回读、工单70 closed/completed。最终05及PR/main原证据待本包静态归档；原FAIL/UNKNOWN/REQUEST_CHANGES保留。

恢复环境Node为26.14.0，依赖已具备，无setup/重装。仍观察到本地rg默认线程EAGAIN，改用rg --threads 1；本地进程资源限制与产品结果分开，不能伪称云恢复即所有原限制消失。真实浏览器优先沿正常CI Chrome路径，不修改CI/断言以规避限制。两Mac未操作。

REFS静态尾件覆盖维护首跑拒绝：unfinished row has no open owner: CA07（同查CA10）；因REFS变为已交付，原CA07/10未同步，非产品RED。依据849完整非作者CA逐项PASS与05增量沿用、实际main结案同步这两项有效合同为delivered；83+R02原需求closure与162逐行后续保持，不借结构校验造产品证明。最终WH冷复核须核此静态映射。

真实未改main19845ff运行时已在任何WH运行时改动前生成并重开schema24合成基线：84表/来源refs与原回执，保继承23/22及原件；见tests/fixtures/aurora-v24/provenance.json，SQL逐表重载/DDL/FK/integrity相等。原两次生成器失败（feedback不允许person、create_node使用note且不接expectedVersion/content）保留日志与失败目录；均为作者准备脚本前提错误，不是产品RED。第三次按原合同成功，不更改源以迁就输入。

作者已在UI编码前亲看ee92/run48960198780实际Chrome158的12原PNG/DOMCSS，范围与未操作项见ui-reading.md。当前WH01/03/04后端已具备空间CAS改名/原回执及同源搜索；两次真实HTTP404和24→25要求保RED，后分别3迁移/改名测试、1搜索测试GREEN，typecheck GREEN（首轮health24字面量过期已修）。存储/health断言仅将当前版本改25，旧fixture及故障回滚旧版本不改。准备新增产品浏览器测试，当前UI尚未接线，预期将检出disabled搜索入口；未运行前不称RED。REFS最终静态尾件/closure及CA07/10当前映射待完整非作者复核。

扩大到30项原Host/storage/API定向首轮25PASS/5FAIL：1个health旧版本断言、1个新表枚举和1个故意破坏旧fixture的FK前提，以及2个真实回归（动态workspace getter在隔离关闭/UNKNOWN后读取已关数据库，影响health503及关闭后身份）。现保最后有效空间metadata并在正常关闭前更新缓存，业务仍由DB名称权威，隔离后health沿available返回503；未放宽正常读/写权限。原元数据损坏反例仅在其隔离copy关FK造损坏，不改运行库保护。旧FAIL保留，待二轮/完整回归。

定向二/三轮保留过期断言FAIL（health旧24、元数据故意破坏的新FK先被integrity检出）；四轮30项中29PASS，原2实际回归均通过，剩余原storage跨进程启动测试在本环境spawnSync超时，原20秒断言不放宽，保此限制并单跑复核/正常CI。type/boundaries/coverage通过。

原storage跨进程单跑10/10通过（1.93秒），未改20秒超时；当前Host未知隔离503、关闭后身份及新空间改名/搜索回归保持。原新表/损坏前提断言相称更新，不弱化“拒绝并逐字保全”检查。原CLI断言空白/CRLF合成原件用仅证据/fixture局部属性保字节，不trim或绕过源码检查。

实际7e7/head run48961767649双Node核心469中468PASS/1FAIL：SF06最终schema枚举断言仍写24；旧13源/原行/DDL/refs/回执断言未改变。修正仅为升级后预期25，原fixture13不动。该轮浏览器步骤未执行，不称新增UI测试已有Browser RED。原日志保留后继续真实回归。

实际99a/head run48962245286双Node469核心全PASS，正常Node26浏览器248中247PASS/1真实RED（global search disabled），不是locator/fixture失败。旧247回归通过。当前作者已接首个真实搜索/空间改名UI及只读待处理后端（未接待处理UI）；搜索当前/历史精确reader/返回query、空间原operation/坏槽/待核保全进入新回归。两条真实Hub HTTP404保RED后GREEN；rename-storage新增反例检出同pending ID仍可改名稿，已冻结未知期间整个原稿，3/3通过。两次client guard TS窄化错误保留后修正，type GREEN；本地build首轮Git默认线程EAGAIN（非产品FAIL），仅当前命令GIT_CONFIG_COUNT关闭preload/index线程后构建通过，CI与脚本定义不改。其余WH责任仍在研，尚未最终实物/独立复核/PR。

额外准确归属检查以另一稳定actor修订所引知识，检出提醒误用consumer创建人为来源修订人；真实反例保RED，改为各来源实际版本/更正/停用记录的actor/时间，停用token锁原retire事件，不因普通管理说明复活新提醒。3项attention实际回归GREEN，原件/operation读前后字节相同；受控元数据暂败返回attentionComplete=false及needsMine=null，可读动态保留，重试恢复不造零。当前前端首段type/构建及9项原相关测试通过，最终正常Browser仍待新候选真实运行。

实际1f295db/head run48963747292 SUCCESS：两Node各475核心、Node26正常248浏览器全通过。作者亲看三张实际产品原PNG（历史准确知识搜索/390返回原查询/空间改名后重开），原图与两CLI gzip归档evidence/vertical-1f；仅首段纵向通过，不称全WH。

当前继续同源提醒与个人偏好：真实反例检出验收已解决但Task仍review时Mail按状态误计需我处理，改为同SQLite快照中同一Hub源ID。个人偏好按workspace+稳定actor、浏览器原生锁与最新字段意图合并，保旧关注原字节与首本人迁入provenance；已读/隐藏/稍后不改业务。已核成功命令只发本地失效通知，无后台轮询/事件账本。10项定向与typecheck通过，提醒真实浏览器尚待当前候选CI。新client测试初次因hub方法未建、随后fixture共享actor对象误改预期而失败，不冒称这两次为产品RED；修复fixture克隆后跨actor/来源路径/重复/虚构计数/未知归零反例均通过。新抽屉沿已亲读04的780右侧层级，原图和完整WH后续仍待核，不开PR。

实际4347d3d/head run48965752397：双Node各482核心通过，Node26正常249浏览器中248PASS/1FAIL。唯一断言失败是workspace-hub重载后未等待原异步directory读取即取占位符；现等待原名称出现再保留名称/空间身份断言，不增加timeout或删断言。新增提醒准确v1读取/已读仍待处理/隐藏恢复/稍后重开/Mail同窗口偏好/受控刷新失败保原事实均通过。作者亲看两个原PNG，发现桌面抽屉被后载通用detail-drawer同specificity压成640而非冻结780；保该视觉不通过，修正专属selector并加实际宽度断言，待新Browser。原日志/原图见evidence/reminders-434。

帮助/个人关注UI沿ee92已读04和W03/W08合同接入，新增正式版本指南/可跳过不阻塞引导/原创建表单，已结束关注不删除；完整真实路径待新候选。Case/Task受影响补阅读脚本已补，尚待真实运行与亲看，未先改这些UI。T01/H01明确ready为待外发，真实draft反例检出旧Hub计数含draft，改成ready；5项实际source/legacy动态/client检查通过。旧目标定义无后来details被INNER JOIN漏掉，先保fixture尝试UPDATE被不可变trigger拒绝（准备错误非RED），改为隔离旧形状只追加定义后取得真实遗漏RED，LEFT JOIN按准确复合源ID补读，不造operation或改历史，GREEN。

本地npm run check尝试停在typecheck启动且资源耗尽，exec创建EAGAIN；作者Ctrl-C仅停止自启动session93878，exit130。原日志wh-help-pins-full-check.log保留，记受环境阻塞/未完成；不改CI/检查脚本/断言、不清理全局或PID1。直接受限typecheck及相称定向仍能通过。云恢复后依然观察19,284僵尸与54存活进程；此限制与产品/远端CI事实分开。

实际faa1a72/head run48967061879双Node486核心通过；正常250浏览器247PASS/3FAIL：补冻结实读脚本重开后原型恢复help路线，mail-view选择器未到达（准备/导航错误，不是产品RED，Case/Task额外实读尚未完成）；帮助实际/help未进Host固定产品路由，故新引导不可见（真实产品缺口，已补路由）；原搜索reader可见但正文异步未读完即断言（保原断言，先等准确原正文）。新780宽度与提醒功能通过，作者亲看实际780桌面PNG并核nativeDialog DOM/CSS；仍未称全WH。原FAIL/原图/DOM/CLI见evidence/pins-help-faa。

云桌面工具初始化返回“the gaas-browser node_repl sandbox cannot be disabled”，未取得可控制浏览器；没有改权限/重启环境或操作Mac。按cloud-desktop允许继续项目正常Chrome自动化；补实读改为可见侧栏信箱导航后切视图，不注入原型state或调用隐藏旧Home。

当前9项定向与type通过：知识引用者的提醒原先只带asset而缺version，真实HTTP投影反例RED后改为当前准确确认版路径，旧引用仍v1；来源metadata复用既有严格parser，外部不可变package不凭名称推latest关系。Case推进推荐/观察范围/本地自然日暂隐纯查询已备，未提前改其UI。既有Case主G读取校验仅移为薄共用API，无可见改动；后续完整非作者与正常Browser仍待完整WH候选。覆盖检查误用--check为命令用法错误，改原无参数入口后747来源/24CA/106+202原输入检查通过，不当实现验收。

实际dcc15c0/head run48968466243双Node490核心、Node26正常250浏览器全通过，含帮助原路由/首次引导跳过重开/关注手排前五与已结束保留/提醒/空间与准确reader返回。作者亲看实际帮助1440/390、780提醒及额外冻结Case目录/GSA/Task中心原图/DOM后记录映射，再开始这些UI接线。桌面Task详情照片实际仍是切页前中心而DOM已换，不能接受为详情已看；原图保留、补等待准确heading与实际manualTask。归档evidence/reading-dcc，不称全WH交付或用户逐候选验收。

新增Case只读参考范围来自原case_task_reference_events的同一读快照，不转主归属/责任；撤销后旧已开drawer不得用旧TaskIDs复活关联。首次测试误写caseStrategies为fixture调用错误，改实际strategies后明确HTTP缺caseLinks反例RED；补映射与严格client验证后11项定向/type通过，进一步实际K1→TaskB/他人负责→CaseA只读参考→K2→撤销参考保持同一源id/Task原revision通过。Case引用源单独局部未知，不把可读全局源归零；受控源失败重试后恢复，原Case未改写。

当前TaskCenter已接原四Task状态指标/稳定actor责任/同源需我处理/执行者搜索/归属切换与显式URL下钻保筛选；Case侧列待处理同源，关闭警示看全部原未解决来源（含个人隐藏稍后），只读参考不计直属完成。原表单跳转源前先保全原关闭稿，失败留页面；不代提交关闭或取消外部。新UI正常Browser尚待当前候选，不把type GREEN当实物。全局Hub仅base route进入/手动刷新/已核本地变更读取，查询输入不重复全局读；无后台轮询。帮助常规文案仅显示可读标题/版本，指南机器ID留数据属性给正式引用，不要求用户读技术键。

实际68aac48/head run48970374051：两Node494核心通过；正常251Browser249PASS/2FAIL。Case完整关闭警示含个人隐藏来源与跳原任务/原主归属/不提交关闭通过，重开字段仍超时，原因待DOM诊断；Task ready指标测试把初次draft当ready，修正测试预期且保ready零/显式URL/清冲突条件，再全部任务验证原行与重开。原FAIL/CLI/实图见evidence/case-task-68，不称全WH通过。

局部来源失败时，原前端只保全量HTTP失败而未保局部旧源；新增短时内存读缓存将上次成功来源/时间独立标为待核，不混本次已核数量；责任变化用当前稳定actor范围，只读关联失败保旧范围并明示，恢复后按真实源清除。反例检出同准确引用新v3已读仍并存旧v2提醒，先RED后按消费者+原准确引用消重GREEN；初次fixture缺objectKind为准备错误保留。5项缓存与7项范围测试通过、native type通过，实际Browser待当前候选。无第二正式账本/后台轮询。

Case“持续推进”首段当前接入同页次视图：四指标按Case/Task/提醒分单位，前五本人同源事项与原偏好，推荐与关注独立/自然日暂隐/恢复/收起重开，持续推进含待观察且全部入口显式同范围及本人事项优先，最近五条来自原事件。推荐先选原Case反馈准确版，再只读原主目标定义版及原观察来源/期间/口径；数值不推断达成。只读参考Case纳入推荐/排序的真实源关联，不转主归属；新反例先RED后GREEN。Case内状态/关键词/负责人及执行者轻筛沿原Task元数据，失败保原行动/只读参考并明示；Task详情待处理接同一投影，不从状态换算交付份数。

Task近期动态原historyEvent接完整原分页，只定位指定原事件，缺失/失败不换最近；Case history/event显式选页/展开并保原准确链接。15项定向/native type/build/boundaries通过，首次TS精确可选caseId类型错误保留后相称修正；实际新UI/准确定位/三主题Browser待新候选，不把本地构建当产品已验收。知识管理动态精确事件消费者仍待补：先补原冻结04知识reader/history真实阅读，不提前改受影响UI。

实际fb4912c/head run48972239685双Node499核心通过，正常251Browser249PASS/2FAIL：新局部读取保留/恢复及Task中心draft指标路径通过；Case重开实际DOM和原PNG证实原reason仍保全，隐式label含初始textarea正文干扰exact label，补字段明确aria-label；不删原稿/主归属断言。原BF08显式基准review测试保存按钮不可用；新增反例证实草稿autosave及其GET原回执误发全局业务刷新，排除仅brief-draft回执，正式保存/正式回执仍通知。该回归因果与实际修复须下一正常Browser核，不冒称已修复；原FAIL及2PNG/DOM/CLI保evidence/partial-fb。

后续推荐真实主G消费者回归已准备（未运行）：原v1真实零值/期间/来源，确认v2后Case仍明确关联v1，须显示v1并回准确观察，不换新版；受控失败保原内容并明示，恢复后重读。H卡片“稍后”提取原同一Snooze表单直接操作同源ID，不让用户再次找事项。Case行动筛选无匹配与没有任务分开，人员metadata失读保原行动并明示，真实保存/重开/失读恢复回归已补待运行。未新增业务事实/Runtime。

本地一次未受限node --check因进程资源卡住；只Ctrl-C该自启session74099（exit130），原现场保全。紧随native tsc出现newosproc/EAGAIN为环境失败，原shared-snooze-type.log保留，非产品RED；受限语法检查与native type重试通过。不清理全局/PID1，不改CI或超时。

原fb窄屏原图的显示时间只有月日/时分，未达DM19完整年月日/明确时区；WH新投影与受影响Case/Task/搜索消费者改用共用完整年份+浏览器实际GMT偏移，原ISO来源不改、未知不补时间。跨年和非整小时区的回归已补。当前本地运行受线程资源再次阻塞（Node uv_thread_create、native tsc newosproc；19289僵尸/56存活，live清单无本任务遗留Node），两日志保留，记环境NOT_RUN而非产品RED或GREEN；后续远端正常检查核定。未清理系统进程或其他chat。

## Mac mini 接任与恢复

2026-12-13。[源码抢救说明](../../../docs/recovery/wh-c301f05-source-rescue.md)中的十项原 blob 已逐一核定，二十份旧诊断材料仍缺失。暂停现场 34a4675 的 19 项文件 SHA-256 一致。主线 #74、#76 仅变更治理，冲突的入口沿 #76，原进度留历史和工单。覆盖台账同步当前工程规范原文摘要，IN01–07 未改。

[原 3ef Node26 工作日志](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48973350734/job/150629014701) 实读 500 核心通过，Browser 252/253，BF08 和关闭稿重开通过。失败源为 feedback fixture 携带不允许的 person。另纠正目标零值样本期间与口径，保留产品可比性限制。推荐收起待保存可观察后重开。macOS ICU 日期、时间与时区顺序不同，三者仍按实际跨年和偏移逐项断言。旧 11 个浏览器入口优先尊重现有 Chrome 路径配置。此前浏览器缺失、安装未完成和用户暂停的两次全量均未算通过。

实际缺口及回归为知识近期动态缺少原事件定位、显式筛选首帧残留旧范围。保留原失败。知识用原记录和分页，不建第二事实源，核跨页、旧版、缺版、失读、重试与无业务写入。恢复后 Node 26.14.0 check 501/501、构建、隔离 smoke、audit 和覆盖结构通过；完整浏览器及非作者结论另记。

### a3c94ab 首次非作者复核与返工

实际 [push 49053623113](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/49053623113) 双 Node 工作成功；[首轮非作者 REQUEST_CHANGES](evidence/review-a3c94ab/review.md)及[原 89 项矩阵](evidence/review-a3c94ab/matrix.md)保留。前一 Mac 本地整站 Chrome 158 为 247/255，5 项启动阶段 dyld 找不到签名临时副本框架，3 项全屏超时。两项浏览器启动失败遗留的合成 Host 已核路径和进程树后定向结束。无法从这些日志确定是否手工中止过。未干预系统 Chrome，改用 Playwright 1.57.0 指定的官方 mac-arm64 chromium-headless-shell 1200 / 143.0.7499.4，下载原包 SHA256 e1620402b69716fa17e38e394c34121ac64c054251803cb13dde58458136e03c，解压到任务专用目录，无工具链及 CI 变更。星图 7/7 定向通过。

|发现|因果复现与修正|永久检查|
|---|---|---|
|F1|新版明确采用后旧澄清仍计数。信箱与提醒共用适用交接，控制请求不冒充澄清，停止返回准备中时遵守 ML01，准备改派不等于已发送。首个样本缺验收描述触发 REQUIREMENTS_CONFIRMATION，修正样本后复现。|collaboration-store、mail|
|F2|原请求落说明书、原阻塞只有交接号。沿外发与进展页签直接定位请求/事实，超过最近八条仍准确，失读可重试，缺失保原地址。|workspace-dispatch|
|F3|未连接范围冒零、筛选无匹配误称无本人事项。按范围区分，原已读数和事项不变。|workspace-reminders|
|F4|动态局部失败清空。仅在同空间同操作者内存保留旧五条与原时间，恢复清除，不并入本次已核。|workspace-hub-read、workspace-case-work|
|F5|390 直接进入无顶部搜索。按 04 断点恢复按钮，检查十档及触发、Esc 返回焦点与键盘。|workspace-hub|
|F6|原标签命中 0。复用知识目录元数据匹配，分类、标签及历史准确版本；同查询按对象分类型计数，命中高亮，正文仍显式选择。|workspace-search、workspace-hub|
|F7|原管理事件、准确资料及说明书时间缺年和偏移。复用完整日期与时区，保原时间。|workspace-knowledge-activity、workspace-hub、workspace-dispatch|

上述首轮结论不追改，修正后另核完整候选与矩阵。

### 7ae4206 复核及回归收口

[固定产品复核](evidence/review-7ae4206/review.md)重验原七项，89 项矩阵区分本地通过 83、后续 4、退役 2。工程复核另暴露 ML04 两例和 F02/06 一例，均保留原失败。[分支执行](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/49054650426)不能抵销独立反例。Mac check 503，首次 Browser 256/257，KB05/08 仅 reload 等待 load 超时，原样单例通过，未确认原超时根因。

- ML04 旧待核按钮在上传草稿时已经可见，实测重载前正式保存次数 0。现拦截真实正式保存响应，校验成功回执的 operation 与断开请求一致、浏览器确认请求失败且显示结果待核才重开，仍核只写一次、准确版本及正文。F02/06 原 fs.watch 可能在提交后才通知（12 次中 3 次），现只在真正 rename 之后打开 contents 同步目录时取消，仍核 pending、原件和恢复。三例专项通过。
- 修正三例后第二次全站 256/257。I02B 补录后重开等不到第 2 轮，单例通过。控制外层详情延迟后，记录已成功写到 revision 3，页面仍用 2 发起重开被 409 拒绝。现在详情使用现有记录 hook 核过工作空间、id 和 revision 的最新对象。永久回归在提交前保留旧详情，查真实记录并断言重开依据，未取消并发冲突防护。
- DM19 交付/验收原卡片显示月日时分，新增真实保存后本地接收及实际确认日期时区检查，复用 WH 时间格式化，未知仍未知。两例先失败，修正后与真实冲突保稿共 3/3。原始诊断、未完成环境尝试和窄屏原图保留在接续作者私有证据目录。

### 22e01a5 后的 Case 再核

[22e01a5 独立复核](evidence/review-22e01a5/review.md)为 REQUEST_CHANGES。Mac 核心 503/503、Browser 257/257，独立抽核核心 90、浏览器 134。原时序、真并发、交付验收 DM19 均通过，独立延迟读取发现 F8、F9。

- F8 反馈写入 r2 后立即点待观察，状态请求仍带 r1。现在按点击时所见版本提交，未知结果仅核原请求。F9 第二轮已完成但详情暂留第一轮终止依据时，按空间、类型、ID、轮次、修订及未重开匹配，待核期不展示错轮原因，暂停重开。旧节点入口原能提交到 409，记录与规划现共用已核的最新同一根对象，沿原准入暂停新增，真实并发仍由 Host 拒绝。三处各有原失败和定向修正，受影响 17 项浏览器通过。未改业务写权、原件、凭据或 SDK。
- 本包 89 项按[独立矩阵](evidence/review-7ae4206/matrix.md)、上述退回和[工单 72 最终复验及交付回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/72)合读。尤其 C06-2、C14-2、DM17、DM19、SB09、FE12 必须复验 F8/F9 后才可交付。合并候选的 coverage 保 6 项原已交付与 2 项退役，70 项 current 闭合、7 项部分、4 项后续；CA19 本地入口单列。H01-5、H03-4 的真实远端部分随同源 W05 交 CLOUDK，避免漏记。原文、历史交付列及冻结输入不变。
- 私有证据由接续作者保管于 Mac mini 专用目录 OptraCall-Aurora-evidence/wh-72。author 下有抢救核验、原始回归与 resume-1213 各候选，review-短提交号保存原独立报告、试验及图像。获准本机用户可据索引和摘要复核；显示名和原始日志不公开。原云 20 个诊断附件仍缺，不追补。交付截图按同一来源 04 及正式增量与实际 Host/随机端口/隔离合成数据对照。设备未采用。
- 数据演进为 24→25 加法迁移。回退先保全当前数据库、原件和新增事实；独立恢复经核验的升级前完整副本并用原版本验证，不对现用库强降级。代码回退通过独立审查变更。正式采用及业务数据处置另行授权。
