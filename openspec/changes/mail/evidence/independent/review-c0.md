# MAIL C0 完整候选独立冷复核

复核者：`/root/mail_cold_review`，非任何产品源码/测试/规格作者；仅写隔离临时验证输出。本报告不代替用户对明确候选截图确认、PR/head/main CI、Mac采用或完整0.1产品验收。

## 候选、输入与范围

- Issue 36，base `dac83492675b88c4ca828d0b7b4f2dba7d0ebbf1`；C0 `de7522a83480e06dd43bcaf3242b405ef786dd41`。
- 完整36文件清单 `/workspace/artifacts/mail/candidate-files-c0.json`，SHA256 `d1537f12e10d7174fcc2d937eaa49933cb0283233dd758308393310f64e70041`；在独立克隆前逐文件SHA全同。原`attachments/`排除并保留。
- 冻结04 HTML SHA256 `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`，真实HTTP `127.0.0.1:4320`读取和点击。
- 先读工程规范、MAIL五份spec/tasks/test-mapping/browser-reading/result、UI baseline、品牌增量及CA18/19/22；预期见独立 `expectations.md`。完整36文件差异均审阅，包括公共shell/CSS、服务投影、原Brief校验、UI资产、command/smoke、测试改动及所有台账/入口文档。
- 验证范围为MAIL接线及现有Case/Task/Brief/原件/manual/UNKNOWN/历史Project消费者；不含完整G/S/SELF/STAR/I04D/A/WH/知识/设置/真实SDK接线和两台Mac。

## 验证隔离事故与无效原跑

复核者首轮错误地将`GIT_DIR=/workspace/OptraCall-Aurora/.git`和`GIT_WORK_TREE=/workspace/OptraCall-Aurora`全局传给隔离archive中的`npm run check`。工程测试的git init/add/commit继承了它，实际向共享Git写入fixture提交`b74eb8813017d611addc41093886dc8badcf2a54`；原附件暂被该fixture追踪。此为复核操作错误，不是MAIL产品缺陷。

收到root停止指示后未再写共享Git、未reset/clean/改历史或自行恢复；两条check会话均已退出，没有遗留自己的Host进程。只读检查区分root的服务和浏览器测试，未误杀任何进程。root已保全现场，保留原分支fixture头，创建`codex/mail-safe`恢复C0符号HEAD/索引，工作树候选36hash全同，附件原路径/1430724字节/sha`39459f0da61480dfef1fe2dc49cdcb49021b36b564836655cd9e8f468166d11d`保持并恢复untracked。保全记录已实际读取：`../recovery/preservation-before.json`、`preservation-after.json`。

- `check-c0.log/exit`：189/193，4 FAIL；两个launcher受全局Git环境污染，两个页面503反映无dist前置。整体INVALID，不沿用任何通过结论。
- `build-c0.log`、`check-c0-built.log/exit`：191/193，两个launcher FAIL；同样污染，整体INVALID。
- `check-c0-clean-env.exit`仅为前置文件尚不存在导致短路的exit1；未运行第三条check，未创建snapshot`.git`。

后续采用root授权的临时独立克隆：清除全部继承`GIT_*`，`git clone --no-local --single-branch --branch codex/mail-safe /workspace/OptraCall-Aurora /workspace/artifacts/mail/independent/checkout-git`，将临时origin只设为唯一GitHub URL，不网络fetch/push；实际git-dir为该临时目录自己的`.git`，HEAD为C0。依赖只读symlink现有node_modules；所有Node命令仅设置私有Node26 PATH，cwd显式为临时克隆，不调用会cd回原仓的原wrapper。`TMPDIR`为independent/tmp。临时symlink node_modules被Git显示为untracked，因此独立build.dirty=true；它不是源码变更，完整候选hash另核。

## 实际版本与命令

- Linux x64；Node `v26.14.0`，npm `11.21.3`，SQLite `3.54.1`，现有Playwright `1.57.0`，真实Chromium `/usr/bin/chromium` `156.0.8078.79`。未安装或改变依赖/SDK/锁。
- `npm run build` → 0，`npm run check` → 0：typecheck、boundaries、193/193 core、生产build、隔离smoke。日志 `build-isolated-c0.log`、`check-isolated-c0.log`，所有exit独立保留。这一跑明确先构建过，不能证明干净无dist的CI顺序。
- `AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=.../suite-shots npm run test:browser` → 0，97/97 PASS、0 fail/skip/cancel，376457.882217ms。固定独立C0生产bundle完整浏览器回归；截图helper每次核HTTP实际app.js/app.css hash与build manifest。结束后36候选文件SHA再核全同。日志`browser-isolated-c0.log/exit`。
- `node visual-probes.mjs` → 0，17个自导探针、16张截图、0 pageerror。实际生产Host进程、合成SQLite；独立操作冻结04默认/草稿/Case总览/收起及窄屏。正常Task/Brief/manual经正式HTTP/原command；截图来自生产组件，无注入样式。
- `node theme-supplement.mjs` → 0，补深色实际computed tokens、当前稿/保存比较、390内部字段键盘焦点、列表与阅读独立滚动。
- `node unknown-draft-probe.mjs` → 0，构造获准合成Aurora v5 schema/原行副本，再真实Host迁移、GET/api/mail和真实浏览器，保存历史未知假零问题。
- `node ready-request-probe.mjs` → 0，当前合成running/blocked/待本地答复线程经正式`stopped`事实回ready，协作元数据完整、待本地澄清仍true；实际收件箱却0，保存F3的当前合法路径复现。
- 干净无dist独立archive `node --test tests/server/local-host.test.ts tests/server/mail.test.ts` → 1：8 PASS/2 FAIL，均503!==200。无Git环境、无任何Git子进程；日志 `clean-no-dist-probe.log`，完整保留。
- `git diff --check base C0` → 0；`python3 scripts/check-v010-coverage.py` → PASS（747来源行、24CA、43包、106旧快照、202冻结输入）；计划覆盖不等于实现完成。
- 自导首个浏览器脚本误用静态服务路径导致`.mail-shell`超时，保留`visual-probes-baseline-path-first.*`；仅验证脚本URL错误，修实际HTTP路径后通过。补基准深色独立短脚本在390再次点击已隐藏列表超时，1440深色截图成功，390该次NOT_PROVED；实际390选中阅读已有`baseline-selected-reader-390.png`。不将这些探针错误报产品RED。

独立生产build：commit C0；host SHA256 `c977b2608ded242b4955bbc00ab20d9bf7d468a739a26832e21d1ef0eabe7e21`；app.js `b62d62b7904036a016dfa61f3acb86d8b3ed042111a12a7398ff19e1b6848719`；app.css `a5aa8d1829e4b1521b015a30c91e7433e6e735315ce3d692c9b637d7dcd142e3`；index.html `61239698d865a5b49c0d7e5db450057b0ac9d48492e7078a388ec217c18fdb01`。

## 逐项矩阵

| 合同/预期 | 实现与真实入口/状态 | 独立证据 | C0结论/差异 |
| --- | --- | --- | --- |
| ML01，同Task去重、重叠分类、Case/独立Task/搜索/同源计数 | shared queryMail；GET/api/mail；MailFolders/MailView | 193 core中MAIL服务/纯查询；visual scope-counts为23独立+1Case，同Case筛选1；blocked+waitingLocal线程同时进inbox/sent | 正常PASS；历史未知draft假零FAIL F3 |
| ML01/07，GET/选择无业务写 | server/mail纯投影读既有Task/Collaboration | 服务测试全表原行不变；自导真实刷新/切分类/选线程前后所有表原行逐字相同 | PASS，不建Mail根/表/operation |
| ML02/CA18/19，04三栏骨架 | 240侧栏+48顶栏+368列表；1024侧栏224/列表310；Case总览/Task中心真实可达 | baseline-inbox/drafts/cases/collapsed与product-inbox/reader/cases/collapsed同视口亲看 | 骨架PASS；toolbar按现有manual能力换真实动作，未接能力禁用，内容不是模拟外部交付 |
| ML02，Case总览真实Case与任务计数/旧Project只读 | app Directory/WorkCounts/原详情路径；Task中心及历史Project保留 | product-cases-1440；完整浏览器含历史只读/过滤/准确旧reader | PASS本包；G/S/推荐/提醒完整工作流未接，需保范围说明，不报整04/全H完成 |
| ML03/CA16/17，当前保存/交接/采用分开 | MailTaskReader+BriefBody+CollaborationPanel+HandoffReader | 合成manual发送/承接/开始/阻塞后保存v2，准确reader仍v1、采用v1；product-exact-handoff-v1；visual-probes.json | PASS；创建人与收件方分列，无渠道ACK/外部发件人伪造 |
| ML03，准确资料/原件/历史 | 沿BriefSidebar/准确reader/content原件链 | 原有core及完整浏览器消费者；MAIL已发v1准确reader实读；不改原snapshot | PASS已实现范围；交付/验收仍准确未开放 |
| ML04，稿刷新/切页/保存重开 | 原useBrief/TaskForm/Collaboration hooks，不另造写权 | 自导即时改稿切Case再回Mail仍逐字；MAIL浏览器有Case约定refs、刷新、失ACK等；编辑390截图 | PASS，授权勾选不恢复；同保存内容仍醒目稿提示为非阻塞UX建议 |
| ML04，CAS/UNKNOWN/原operation/多人窗口 | 既有operation和稿隔离原语，MAIL复用 | 完整浏览器97/97，原Case/Task/Brief/manual回归及MAIL失ACK探针 | PASS本次覆盖；无新键盲重放路径发现 |
| ML05/AV03–05，默认亮/三主题/旧theme/设备合并 | devicePreferences/saveDevicePreferences | 首入系统暗仍亮；旧theme dark保留；两页交错theme/collapsed更新仍保language/future字段；失败提示原浏览器探针 | 行为PASS；深色palette FAIL F2 |
| ML05/CA22，1440/1024/390与961/960/768/767 | 新CSS断点/高度/分屏 | 自导七视口几何+实图；1440/1024/768/390亲看，边界数据均保留 | PASS布局；>960可76图标，≤960抽屉，≤767读/列表分屏 |
| ML05，独立滚动/键盘/焦点/返回/内部字段 | reader/list overflow与Drawer inert/Tab/Esc | list.scrollTop=200、reader=200、body=0；四窄视口trap/Esc回打开按钮；390 textarea Tab至briefReason，截图字段/保存按钮可见 | PASS；不只测根scrollWidth |
| ML06，默认信箱/深链优先/合法位置/安全守门 | 根route/validProductLocation；固定/mail command+smoke | 完整core/mac guard tests、MAIL浏览器深链/恢复、恶意存储位置纯函数反例 | PASS候选行为；干净check顺序FAIL F1；不冒称Mac采用 |
| ML07，刷新只GET/未接能力准确不可用 | 元数据refresh按钮只readMail；有交付禁用；真实未连接说明 | 自导全业务表不变；代码调用链；真实页面禁用状态 | PASS已实现范围；无模型/市场/云调用 |
| ML08，自行操作/亲看冻结和实际产品 | Chromium普通HTTP，无Browser扩展工具 | shots中的同视口原图及visual-probes/theme数据；实际view_image亲看主要图 | 本次独立证据已做；用户对产品候选确认仍待PM/用户，不替代 |
| ML09，check/browser/CI/回执/设备分报 | MAIL tasks/result仍交付中；Refs，不自动关单 | 任务文档及本报告 | C0未满足工程完成，F1–F3待修，真实候选CI/截图确认/PR/main阶段另记 |
| 覆盖台账CA11/P05-4 | CASE-TRANSFER已交付来源#34/PR35；准确Task revision已交付，交付依据消费者归I04D | coverage.json/task-index diff+coverage checker | PASS，P05-4/CA11保持partial，没有假报真实交付已接 |

## 可操作发现与C0结论

F1 [P1] 干净CI在构建之前运行依赖UI资产的测试。`tests/server/local-host.test.ts:60`和新增`tests/server/mail.test.ts:33`要求200/HTML；`npm run check`先test后build，CI在新checkout/npm ci后直接check，无dist。真实无dist复现两项503。预构建后的193 PASS不能关闭此项。应保留build后产品正例，同时让干净check顺序自洽。

F2 [P2] `src/client/mail.css:5`的`html[data-theme=dark]`优先级低于旧`src/client/app.css:2`的`:root[data-theme=dark]`，整组新暗色令牌失效。实际选深色computed为旧`#17161e/#201f2a/#373242`而非新`#101722/#172131/#324157`；亲看深色产品仍紫灰，冻结04为蓝黑。应修级联并验证真实computed palette，非只看data-theme。

F3 [P2] `src/shared/mail-contracts.ts:22`和`:31`对draft/ready作过度排除。第一条真实当前路径：running/blocked且有待本地澄清的线程，经正式`stopped`事实（含rightsDisposition）合法回ready，collaboration=ready、waitingLocal=true，现分类仍不给进收件，实际显示0/空列表，漏掉真实待处理。第二条真实v5迁移draft任务externalHistory/collaboration均unknown，未核全条件也返回`{rows:[],complete:true}`，实际UI“0封任务/当前没有匹配任务”，违ML01/07不可得不归零。应分别保留未结束且有真实blocked/waitingLocal者的inbox成员资格、未结束协作未知者的未核全；未知本身不表示应虚构待处理事实。证据`ready-request-probe.*`、`unknown-draft-probe.*`及两张inbox截图。

非阻塞建议：相同Host草稿与已保存v2在普通阅读中仍出现大块“编辑稿已保留/明确保存才形成版本/继续编辑稿”。证据theme-supplement.savedEqualsDraft=true且current=2/draftBase=2，建议MAIL阅读降低相同稿提示层级；真实dirty/元数据差异/CAS/pending必须完整保留。

**C0不能结案。** 已向作者立即反馈三项真实发现；需要新固定候选重核受影响范围。未发现新的Runtime/官方组件修改、模型/云/市场调用、原件重写或业务动作权限扩张。普通点击、保存沿既有原语；没有把专业执行/内容生产搬回Host或强加无必要确认。

## 职责与复用专项

MAIL server只是既有Root/Task/Collaboration查询投影，client组合现有TaskForm、BriefBody/Sidebar、CollaborationPanel和准确reader；未建Mail根/SMTP或第二套Store/Runtime。GET、刷新、选择无业务副作用。Host只管持久化/权限/稿/operation与设备外观，未硬编码专业分析或替Agent决定方法。Pi1.4.0、Semantica0.7.0、依赖锁和冻结输入均不在差异内，不能据此称已接通；未真实模型验证也不需要本包授权。新任务独立可建，人工事实分开准确记录，用户无需重建Case/输入机器身份或逐次批准普通读取。四原则在MAIL范围内PASS，F1–F3仍须修复后验收。
