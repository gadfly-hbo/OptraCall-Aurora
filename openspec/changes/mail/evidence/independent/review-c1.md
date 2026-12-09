# MAIL C1 最终独立复核与C0影响映射

**结论：C1在本次MAIL实现、真实路径和独立复核范围内PASS，没有剩余可操作源码发现。** C0的F1–F3已由新候选重验关闭，原C0 FAIL、无效污染run和验证环境事故完整保留于`review-c0.md`及原始日志。本结论不代替用户对明确C1产品截图确认、真实head/main CI、PR/合并/结案、设备采用或完整0.1验收。

## 固定身份与隔离

- base `dac83492675b88c4ca828d0b7b4f2dba7d0ebbf1`；C0 `de7522a83480e06dd43bcaf3242b405ef786dd41`；C1 `483824263b4cf1c4502b0e478e2d5be2cb681c30`。
- C1完整38文件manifest `../candidate-files-c1.json` SHA256 `900992e31ace78bf114445993cecc72b5536d08884cc086be34975e95a51d99d`，开始/结束两次逐文件hash全同。原附件不在候选。
- 在已有临时独立clone `checkout-git/`用自身`.git`仅fetch本机C1并detach，所有子进程清除全部继承`GIT_*`，只设私有Node26 PATH与`TMPDIR=.../independent/tmp`，不调用原仓wrapper。无安装/依赖/锁/官方SDK/冻结输入变更，不访问Mac/真实业务库/模型/云/市场。C0源码archive与完整证据保留。
- Node `v26.14.0` / npm `11.21.3` / SQLite `3.54.1` / Playwright `1.57.0` / Chromium `156.0.8078.79` Linux x64。
- C1 build.commit及真实生产Host health.runtime.commit均为完整C1；build.dirty=true仅因临时node_modules symlink显示untracked，38源码hash未改。host SHA256 `1a39c02e147cb1234dbc2f6322e405774c4c593806095285123e51e743eef0a4`；app.js `5dfcc7134686f2e374566efd9e2a2d40ee9219f15b8be66d3dac8433239d5582`；app.css `21efbab4cf72e264912a95f9eef45d2e4f64ac4be6be3773a11038ed4dca81a4`；index.html `61239698d865a5b49c0d7e5db450057b0ac9d48492e7078a388ec217c18fdb01`。独立smoke严格核HTTP资产hash/CSP/真实页面及持久化。

## F1：干净无dist统一检查

仅将复核者自有C0 dist移到`independent/c0-build-retained/`，确认C1临时clone的dist不存在，直接`npm run check`，没有预build：**exit0，193/193 core，0 fail/skip/cancel；typecheck、边界、随后生产build、smoke全通过**。核心57245.849857ms。证据`check-isolated-c1-cold.log/exit`。

两处测试明确无index时要求503且错误恰为UI_UNAVAILABLE，已有index时仍要求200/HTML；未接受任意失败、未改CI顺序、未跳过/删除测试。build后的smoke及11项MAIL真实生产bundle浏览器均要求真实页面可用。F1关闭。

## F2：暗色令牌、三主题及实物

新`:root[data-theme=dark]`与旧规则同级且后定义，真实计算canvas/surface/line分别为`#101722/#172131/#324157`，ink`#e8eef9`、accent`#80aaff`。`visual-probes-c1`与永久浏览器新用例均验证计算值，实际亲看新蓝黑阅读区、390及Case总览，替代旧C0紫灰截图的适用性。

`system-theme-c1.mjs`通过真实外观对话框选择system，同一1440×1000视口模拟系统亮/暗并截图，存储始终system，实际canvas分别`#f8faff/#101722`；无偏好系统暗仍默认亮和显式偏好恢复由11项MAIL/6项既有回归核。截图在`c1-evidence/shots/product-{dark-reader-1440,dark-reader-390,dark-cases-1440,system-light-1440,system-dark-1440}.png`，均已实际view_image亲看。F2关闭。

## F3：真实ready待答与历史未知

- `ready-request-c1.mjs`重新读取与C0相同的合成真实stopped后ready线程：status=ready、waitingLocal=true，现inbox恰1行，实际信箱显示该线程及“待本地答复”，不再漏待办。`ready-request-c1.json`与`c1-evidence/shots/ready-request-inbox.png`。
- `unknown-draft-probe-c1.mjs`新建精确Aurora v5合成DDL/原行副本后真实迁移：draft、externalHistory=unknown、collaboration=unknown，query仍不虚构匹配行，但complete=false；实际侧栏“待核”、header“数量尚待核全”、正文“协作信息尚未核全/不能据此判断收件箱为空”，可进入全部任务。`c1-evidence/unknown-draft-probe.json`与`shots/unknown-draft-inbox.png`。
- 193 core含纯查询draft/ready/queued/running未知反例与正式stopped事实回归；永久新浏览器覆盖历史未知。done/terminated继续归档，need查询不把已结束旧阻塞当新待办。F3关闭。

## MAIL稿层级、失败、恢复及并发

- `BriefBody.quietSavedDraft`仅MAIL启用，其他调用默认false，新增判定无副作用；相同稿普通阅读不再占醒目提示，但没有删除Host/本地稿或改稿保存逻辑。
- `visual-probes-c1.mjs`保存v2后准确交接/采用仍v1，普通相同稿提示隐藏；metadata-only修改内容提供者仍显提示并能继续取回，真正正文dirty退出/刷新仍提示并逐字恢复。
- `mail-cas-c1.mjs`直接在两个MAIL窗口操作：窗口乙Host稿与窗口甲本地稿冲突时，真实提示未隐藏，展开同时显示当前保存/Host稿/本地稿；明确rebase后只保存甲后续正文为v2，quiet提示随后隐藏，草稿实体仍存在。截图`c1-evidence/shots/mail-cas-both-drafts.png`已亲看。
- MAIL11项生产浏览器完整重跑包括metadata/Brief读失败暂停写、准确Case约定稿即时刷新、刷新新线程不换读者、丢ACK刷新后查原operation且不重发造版、连续搜索不失焦；6项既有回归含Case保存/窄暗长文/三主题/Brief lostACK及双窗口CAS/manual授权勾选不恢复。均PASS。

## 实际命令与逐项矩阵修正

所有命令cwd均为独立clone、Node26私有PATH，日志保留于本目录。

| 命令/证据 | 结果 | 覆盖 |
| --- | --- | --- |
| 冷态`npm run check` | 0，193/193 | F1、全部core、边界、build、smoke |
| `AURORA_BROWSER_BUNDLED=1 node --test tests/browser/mail.test.mjs` | 0，11/11，47454.273944ms | 全MAIL旧9+新2，未skip |
| `node --test --test-name-pattern='BV05 browser: two windows\|BV04/05 browser: lost\|browser I03T: narrow dark\|browser: explicit/system\|browser: Case save\|browser I04H: semantic' tests/browser/case-project.test.mjs`，生产bundle模式 | 0，选中6/6，51067.83623ms，runner报告0skip | 公共暗色/Brief消费者/失败恢复；不是C1全99 |
| `node visual-probes-c1.mjs` | 0，21探针/20截图/0 pageerror | 七视口/抽屉Tab与Esc焦点/读写/准确版本/偏好合并/quiet与metadata、dirty |
| `node mail-cas-c1.mjs` | 0 | 直接MAIL两窗口真实CAS和quiet |
| `node unknown-draft-probe-c1.mjs` | 0 | 真实合成v5迁移及未知不假零 |
| `node ready-request-c1.mjs` | 0 | 同C0真实ready待答线程重核 |
| `node system-theme-c1.mjs` | 0 | 明确system两种系统外观、同视口实物、C1 health |
| `git diff --check base C1` / `python3 scripts/check-v010-coverage.py` | 0/PASS | 格式/747来源行/24CA/43包/106旧快照/202冻结输入；不是业务完成证明 |

自导C1首次视觉脚本在异步列表尚未加载时立即设置scrollTop，得到0!==200；原始log/script/JSON/全部当次截图保留`c1-evidence/diagnostic-first/`，这是探针时序错误，不报产品FAIL。补等第24真实线程可见，使用新的独立合成库重跑，真实list.scrollTop=200、reader=200、body=0；其余原始失败和污染run不改写。

| C0矩阵条目 | C1重核/承接 | 最终范围结论 |
| --- | --- | --- |
| ML01/07分类/计数/未知/无写 | F3两支真实路径+193+MAIL11+自导全表行不变 | PASS |
| ML02/CA18/19三栏/Case/Task/历史 | 同冻结04再次操作与同视口拍摄；既有Case/Task/历史未变路径沿C0完整97，受影响Case/窄暗长文另跑 | PASS本包；完整G/S/推荐/提醒仍未接 |
| ML03准确版本/责任事实/原件 | C1自导manual v1、保存v2、准确reader；C0原件/历史业务代码未变 | PASS；无假发送/采用/渠道ACK |
| ML04稿/UNKNOWN/CAS/失败/刷新 | MAIL11、旧6与直接MAIL CAS、quiet/metadata/dirty探针 | PASS，原稿/operation不变 |
| ML05品牌/主题/偏好/响应/焦点 | 新palette计算及亮/暗/system亲看；七断点；两窗口偏好未知字段仍保留；独立滚动200/200/0 | PASS |
| ML06入口/恢复/安全守门 | 相关生产代码C0→C1未变；C1冷check/smoke/MAIL11及旧6重核 | PASS；不证明Mac实际采用 |
| ML07未实现能力 | 无新增模型/云/市场/I04D/A路径，未接能力禁用及文字保留 | PASS真实边界，非完整WH/H |
| ML08矩阵/独立实物 | 本报告+C0完整矩阵，新受影响图全部亲看 | 独立复核PASS；用户C1截图确认待PM取得 |
| ML09工程交付 | 本地独立检查齐；C1真实CI/PR/合并/main/回执不由本报告代写 | 未到阶段另记，不可据此关单 |

## C0完整97沿用依据

C0完整独立193/97和所有原始结果不重写。C0→C1精确13文件均已读：5份MAIL记录/事件；3份生产UI（BriefBody、mail.tsx、mail.css）；shared mail query；4份测试。没有改server/mail投影、HTTP写权限、Task/Case/Brief/Collaboration领域command、CAS/operation/原件/准确snapshot、设备偏好存储/路由/command守门、schema或依赖。新增quiet默认false使既有Task入口原展示分支保持，公共暗色只替换令牌不改布局属性，且Case/窄暗/三主题/双窗口等受影响消费者已另重跑。Mail query变更及新展示分支均由C1全MAIL与独立真实探针覆盖。因此无影响原功能承接C0全97，有影响UI与F1–F3使用C1证据；**不声称独立重跑了C1全部99**。

## 职责复用、未决门禁与证据

C0职责/复用专项检查在C1仍有效，新增仅最小查询纠错、主题级联及呈现flag，没有第二Runtime、官方包改写、新写权/模型/云调用、无必要人工确认。未侵入Agent自主专业方法；Host原件/稿/CAS权限保全保持。CASE-TRANSFER已交付同步和P05-4/CA11 partial/I04D归属未变，覆盖校验再次通过。

剩余为交付阶段门禁：PM向用户展示真实C1截图与矩阵、取得明确候选确认；核真实C1 head CI，满足后续PR/main CI和正式回执；Mac及全0.1另包。本复核没有替这些步骤记完成。C0事故、原FAIL与C1探针时序FAIL均可访问保留；临时clone/合成库尚保留，未清理唯一证据。当前无剩余可操作inline评论。
