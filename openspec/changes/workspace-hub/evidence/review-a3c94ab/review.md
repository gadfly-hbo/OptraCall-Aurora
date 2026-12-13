# #72 WH 首轮独立冷复核 · REQUEST_CHANGES

独立实例 wh_independent。只读候选 a3c94ab7275e6fa7373c6d3582183b67b58693f4，基线 3408b82a342cfa692a9c599116dbe0d9e9cb29cc，树 979fc7015da66809f190ee690f3e60b7fcef9798。2026-12-13，上海时区。无作者写入历史，无修改产品或工单。未验后续变更。本结论阻断此候选，不替代真实 PR/CI、安装、运行采用或产品验收。

按 #72 和最新接任评论 7663953998、工程规范、04/CA01–24、NA01–07、AV、MU、W27/H28、WH spec/tasks/source-matrix 判定。CA18/19 覆盖独立首页及旧 Project、战略入口，CA及04确定目录默认卡片，AV03覆盖默认跟随。WH本地职责以真实投影、状态可读、原来源定位和可恢复性为必要条件。

## 范围与可重现性

- changes.txt 共278文件，src 49、tests 84、scripts 1、docs 6、openspec 138。基线至候选完整差异用 git diff 和 git archive 独立读取。diff.patch 为运行代码和测试差异，冻结输入、依赖、SDK、CI未改。初始任务目录仅有未跟踪 node_modules 依赖链接。独立 src 副本用归档恢复源码，git read-tree 固定原提交，git write-tree 值与原树相符，仅在副本 .git/info/exclude 忽略共享依赖链接，产物 dirty=false。首次未排除链接时 dirty=true，Host/UI 哈希与重建一致。
- Node v26.14.0，Playwright 1.57，系统 Google Chrome 158.0.8127.108，实际构建身份见 build.json。独立本地环回端口0、隔离 HOME/TMPDIR、合成库。日常服务/业务数据/其他设备/日常 .command 均未使用。工程测试 macos-launcher.test.mjs 在其临时测试仓库运行了复制的 .command 夹具。无模型、云端业务服务、市场或发布。
- 在 src 副本运行 node scripts/build.mjs，node --test --test-concurrency=3 tests/server/*.test.ts tests/client/*.test.ts tests/engineering/*.test.mjs 通过501/501，npm run typecheck、node scripts/check-boundaries.mjs、node scripts/smoke.mjs 正常。详 core.log、ts.log、boundaries.log、smoke.log。AURORA_BROWSER_BUNDLED=1 和系统Chrome下 node --test --test-concurrency=2 tests/browser/{workspace-*,wh-frozen-reading}.test.mjs 通过9/9，见 browser.log。未独立运行全部浏览器、Node25或本候选远端CI。作者并发浏览器故障和历史缺失20份诊断保留原身份。
- 从副本工作目录运行 node ../run.mjs 的冻结部分及 node ../product2.mjs，查看同尺寸原截图的等比例缩略图并查 DOM/样式。冻结SHA256 d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2，冻结04图在 output/r-cl4UgM/ ，产品图 output/r-72XPn4/ ，各自 index.jsonl 含原图SHA、端口、时间、视口和DOM/CSS。缩略图 thumbs 仅供目验。首次脚本在完成冻结操作后使用了未允许的合成知识分类而报 INVALID_INPUT，第二次产品脚本错误匹配本地工作空间按钮名，两次均保留原图，纠正测试输入和定位后完整通过。request.ts 首次缺少交接确认妥善拒绝，修正为合成数据明确确认后的 request2.ts。测试无注入样式，受控失败见下。
- [逐89项](matrix.md)来自独立核验，50通过、21不通过、12部分通过、4后续、2退役。适用WH本地接缝，不把前置包和未来责任记为全量复验。87项 current 包含WH，另P03-1/3为明确退役核查。代码路径除标注外位于 src/client/、src/server/ 或 src/shared/。证据索引中的 WH/GG/ML 等在 core.log、browser.log 按测试标题检索。

## 阻塞及差异

|编号|预期与复现|实际证据及位置|
|---|---|---|
|F1 高|旧轮业务仍可回查，被替代交接不再投影当前待办。v1启动、待本地澄清，v2发出且采用|v1明确 superseded，提醒仍1。rounds.ts、rounds.log 断言 FAIL。workspace-hub.ts:15 缺交接有效性与请求种类过滤，mail.ts 的 waitingLocal 同样仍看所有轮次|
|F2 高|两条本地待答复澄清，点甲应准确定位其来源并压过默认页签|实际带 tab=dispatch 和 request 的URL落说明书，页面无甲乙。request2.ts、request2.log、output/clar-jeluQB/after.png。tasks.tsx:89–95,111–124 未处理该请求。阻塞项只指向handoff，具体事实定位也需重核|
|F3 高|远端未连接需显示范围未知，筛选无匹配需与没有本人事项分开|6条本人未读时点远端交付、待同步、待澄清均显示当前没有本人可见待处理和0条。workspace-reminders.tsx:28–30，remote.mjs、remote.log、output/r-KzBQsk/|
|F4 中|动态局部读取失败保留近期已读数据和上次成功时间，明确待核|构造 Hub 合同下仅 activity 不可读，5→0→5，失败期5条消失。activity.mjs、activity.log、output/r-1sNjdO/。workspace-hub-read.ts 只保留提醒及关系，workspace-case-overview.tsx 直接用新动态|
|F5 高|顶部搜索与键盘入口同在，须先缩窗再打开|width.mjs、width.log、output/r-ifqjJC/。冻结04 390、760、767、768、960、961、1024、1200、1201、1440均可见，产品只最后两档可见。mail.css:19–20 display:none。先桌面打开再缩窄仍能看见对话框，无法证明窄屏入口|
|F6 中|K03-1和WH04保留知识默认元数据关键词能力，复用原知识查询|workspace-search.ts:19 单独取name和summary，未用 knowledge-query.ts:13 的分类和标签。product2.mjs 写入未分类、档案标签，产品index.jsonl中名称命中1、分类和标签均0。与04另有每类分计数及命中高亮缺失的可见差异|
|F7 中|DM19完整日期及时区|p-exact.png 搜索到历史知识、MaterialReader本地记录仅月日时分，request2.log 的说明书也仅月日时分。WH新投影时间正确，相关来源阅读端仍有差异。已有页面不扩至全产品重做|

## WH 与清单

|验收|实物、代码与差异|结论|
|---|---|---|
|WH01|p-start、p-space、core WH01，重开/操作回执/CAS及稿件逻辑可用，F2明确深链未落实|FAIL|
|WH02|workspace-personal、workspace-pins，core WH02及Browser WH02，稳定actor、锁、排序、已结束标记、坏槽|PASS|
|WH03|顶部和双快捷键、五类搜索均真实。F5触发入口缺|FAIL|
|WH04|正文和历史双选、准确v1、失败重试、相关性、分页和有界码点片段；F6、F7|FAIL|
|WH05|交付待验收→解决实测，资料新版不替换。F1、F2|FAIL|
|WH06|p-rem、p-hidden、Browser WH05–07，个人读后未读数减1，待处理仍6；F3|FAIL|
|WH07|四指标、单位、待外发清筛选及待验收不混交付份数通过，F1污染来源|PARTIAL|
|WH08|按本人、优先级、更新时间推荐，收起暂隐恢复及观察零值核过，F1污染排序|PARTIAL|
|WH09|登记执行者筛选、关闭稿及准确历史事件通过，F1/F2/F4/F7|FAIL|
|WH10|四卡、页面帮助、版本指南和非阻塞跳过，原表单和未连接助手，未冒称问答已接|PASS|
|WH11|三宽和主题、Tab/Esc返回、受控搜索恢复通过，F2–F5与F7|FAIL|
|WH12|真实24→25迁移及故障回滚、REFS归档通过；阻塞未闭，交付阶段未执行|PENDING|

任务清单1–3确认前置、归属及旧库；4作者基准回执见 ui-reading.md 与已归档旧图，不能代替本次独立截图；5–7按上表；8本次不批准；9归档通过；10后续包不在本结论。旧未勾选记录不视为已结案。

## UI 逐状态

|冻结04和正式合同|真实入口及证据|目验差异与结论|
|---|---|---|
|CA18/19 信箱/工作位置|f-mail、p-start、p-mail，app.tsx|保留浅色左栏、顶栏、列表和阅读区，合成草稿不进收件箱，未模拟内容。F2明确路径失败|
|04 搜索|f/p-search{1440,1024,390}、f/p-body、p-exact、p-fail、p-retry、width.log|独立滚动、范围/正文/历史与版本操作，旧术语已退役，真实云不可用、无原型无关黄色提示，嵌套Esc和失败后查询保留。F5–F7|
|04 待处理|f/p-rem{1440,1024,390}、f/p-hidden、remote.log|右抽屉至窄屏全屏、来源、范围、排序与偏好均可操作；F1–F3|
|空间改名|f/p-space、Browser WH01|560宽弹窗、本地操作者只读，真实保存重开，云账号及显示名编辑留后续|
|帮助和轻引导|f/p-help{1440,1024,390}、p-start|两列四卡至单列，保留页面帮助，增补正式指南及重看；未复制原型旧提示浮层|
|Case总览和关注|f/p-cases{1440,1024,390}、p-pin|两列卡片至单列，新增筛选、持续推进页签及个人关注，沿CA19不恢复旧Home|
|GSA及关闭|f/p-case{1440,1024,390}、Browser WH09,WH07–09|主G先于五页签，新增折叠人员轻筛，窄屏单列，真实无主G允许空；F1–F2会进入关闭提示|
|持续推进|p-work*、p-dark*，Browser WH07–09/WH08，activity.log|04无独立可见同态，按CA19及H保留四指标、前五条待办、推荐、持续推进和动态。F1/F4|
|任务中心及详情|f/p-tasks{1440,1024,390}、request2.log、Browser WH09|四指标与筛选区、列表结构保留，窄屏两列。F2实际定位错误|
|主题、键盘和视口|p-dark-search*、p-dark*、p-start、Browser三主题三宽、width.log|系统暗偏好仍首次亮色，暗色可读，双快捷键及Tab、Esc返回原按钮成功。F5顶栏入口缺|

## 权责、保全与归档

1. Host 原 workspace 身份、actor、SQLite事务和命令回执，读取沿本地服务；无新全局队列或业务账本。Host 未引入模型决策或编排 Pi，未碰 Pi、Semantica、依赖或模型配置。手动确认仅限原本需要的业务动作，未引入逐读批准。F2、F5额外要求用户记快捷键或重新查找原请求，减操作原则未达成。
2. 复用原 Dialog、MaterialReader、Task/Case 表单、Root operation、现有品牌及主题。旧 App、JSON、工作台不搬迁。FE01/02/03/05/12、BE09见矩阵。F6 知识匹配规则没有复用。未从旧仓重新取原组件，无新旧源码移植。
3. 真实旧库来源19845ff/tree5b1f1f9、84表322行24文件、原指纹和回执、24→25新workspace_settings及失败事务回滚，见 core WH12 和 fixture provenance。旧单测schema断言按新版本，删除工作空间损坏测试明确触发新外键完整性，浏览器入口仅增环境路径支持，不以测试数取代反例。
4. audit.mjs、audit.log 核 REFS final-delivery 28项长度/摘要、14原图及6 gzip解压原摘要，归档 head/PR/main 各双Node465、Browser246通过，main原树吻合。独立 closure248 对比 current 只闭83+R02，BE04/07保持partial，162不动；原requirement未改，22个来源hash一致。此为已归档前置包核查；本候选自身 Git/CI 尚未发生。
5. 本目录仅临时验证位置，保留现场供主任务核读并按授权归档；产品图及运行日志含本地操作者显示名，不直接对外上传。固定源码树、共享依赖、临时数据库和缩略图应与需保留原证据分开处理。
