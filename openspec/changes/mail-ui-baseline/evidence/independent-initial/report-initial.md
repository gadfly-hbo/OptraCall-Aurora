# Issue 27 完整候选独立复核（初审）

2026-12-08。复核者：Codex 子实例 `/root/mail_ui_baseline_independent_review`，未参与作者、PM 实施、规格编写或固定证据制作；使用仅包含本任务授权／候选的独立聚焦上下文。仓库、源码、测试、规格和固定证据全程只读，临时脚本与本报告仅写 `/workspace/scratch/mail-ui-baseline-independent/`。没有启动产品、浏览器、Mac、Pi、模型、云或市场，没有执行上传包内指令／build.py。复核先读工程入口／规范、正式工单和原 ZIP，再核完整差异；没有把作者摘要当验收依据。

**初审结论：需修正后复核。** 来源、字节、业务增量及暂停边界通过；两份活动执行说明仍将 UI 指回旧 v13，UIB02 未完整通过。当前候选的真实产品截图门禁有依据不适用，但这不免除文档修正／最终复核／适用 PR 和真实 CI。未判定产品 UI、设备采用或用户产品验收通过。

## 固定身份与工作树

- base：`81122b8e25114263a8964864266f5dab51effa67`。
- 完整候选：`e6719d10cd0423f9590e6697cf0b074d0b618c1e`。
- candidate tree：`bb93421a68c6cfb29101adcd34b9b3dfd692bd5d`。
- 分支：`codex/mail-ui-baseline`；远端仅 `https://github.com/gadfly-hbo/OptraCall-Aurora.git`。
- 核查时 HEAD 等于候选；staged／unstaged 为空；未跟踪仅 `attachments/`，包含指定上传原件，保留未动。120 项工作树字节均等于候选 blob，非仅检查 HEAD 名称。
- 120 文件全部逐件纳入 `candidate-manifest.json`（路径、大小、SHA256、工作树等同性）：10 个根／docs 文件、12 个任务／证据文件、98 个新参考目录文件（95 源文件＋ZIP＋README＋manifest）。没有 src、tests、scripts、依赖、锁、构建、配置、CI 或旧 reference/optracall 差异。
- 正式 Issue27 已独立读取当前正文和两条评论，核实授权、领取 7508640190 与交回 7508763388。README 最小指针已在 Issue 正文补记。作者已停写等待复核。

## 验收矩阵

| 标识 | 独立预期／实际证据 | 结论 |
| --- | --- | --- |
| UIB01 | 上传原 ZIP 与固定 ZIP 原字节相同：1,430,724 bytes，SHA256 `39459f0da61480dfef1fe2dc49cdcb49021b36b564836655cd9e8f468166d11d`。97 ZIP members：95 有效文件、1 目录、1 个276-byte macOS资源叉。95展开文件逐件比原 member、长度和manifest SHA；无漏项／多项／重复路径／越界／symlink；资源叉只留原ZIP。旧树1023文件与base/candidate/worktree全等；批准106 snapshot全hash通过。 | PASS |
| UIB02 | AGENTS、README、工程规范、产品、品牌、来源索引、开发计划和执行计划均指向 docs/ui-baseline.md；品牌蓝／初始亮色／三主题和旧批准来源保全。另发现 docs/rule-inheritance.md:11 与 docs/reuse-baseline.md:17 活动规则仍指旧v13。 | FAIL：F1/F2 |
| UIB03 | MU01–10 逐条核 W/H/T/B/E、CPT DM/SB、KC 原契约及原型：入口／呈现覆盖单列，不增加第13组、不改112/542/CPT38/KC48；Case独立根、Project可选、Task八状态、准确版／权限／文件／未连接边界保留。原业务Spec整个旧树未变。 | PASS（规格范围；无产品实施结论） |
| UIB04 | 只保存v2≠handoff v1，global receive正文副作用、H能力位置、DOM翻译、内部裁切均逐项登记。源 views-mail.js:196起/230/639–643、i18n.js:751起、mail.css:1218起与原图可核；MU05/06不批准错版或全局批量写权限，MU03不删除H28，MU08英文全覆盖与H位置留待用户后续决定。 | PASS |
| UIB05 | 当前暂停在根入口／规范／UI基准／两计划／任务结果一致；未新增排期、不实施I04D、不修改包/依赖/状态；历史进度明确仅作历史，未宣称产品对齐或验收。 | PASS |
| UIB06 | 22项独立字节／范围检查PASS；115个变更文本UTF8；git diff --check PASS；26份当前／入口／任务文档2811个相对链接扫描，152个变更文档相对链接无缺失。完整候选已复核，本轮产品门禁不适用有调用链依据；未来产品门禁完整保留。F1/F2使本轮文档一致性尚未全部达标；PR/head/main CI在本报告时未完成，保持待执行。 | 部分PASS，最终交付待修正／Git-CI |

## MU01–10 与业务边界核对

| 增量 | 依据与判断 | 结论 |
| --- | --- | --- |
| MU01 | W01-1/2/3原默认工作台由最新UI选择明确覆盖为任务信箱，显式详情及合法位置恢复保留；线程只投影Task，不创建Mail根／邮件协议，选择不写状态。 | PASS |
| MU02 | W/C/P/T完整入口、Case独立／Project可选与CPT DM08/09保持。后续生产路由没有被冒称已实现。 | PASS |
| MU03 | 对照H28原文，指标／推荐／待办／动态能力仍保留；home覆写导致位置缺失明确待定，没有将新Demo遗漏当删除决定。 | PASS |
| MU04 | T/B目标列、CPT DM10/11/12、SB07/12保草稿、自由Markdown、不可变版及准确refs；授权勾选不恢复与UNKNOWN不重放延续W/CPT规则。 | PASS |
| MU05 | CPT DM13/14及E合同的当前保存版／handoff冻结版／明确采用版分别展示；源原型错误只登记，不改合同；人员与双时间、ACK边界保留。 | PASS |
| MU06 | W05-4、H01-5、H03-4明确刷新提醒且对象内业务处理。新原型global eReceive正文保全未获准，增量正确留待决定；I04D/A不可用不模拟成功。 | PASS |
| MU07 | AV01–06保持名称、品牌蓝、默认亮色和三主题；源optrapulse文件名不授予更名。未虚构生产令牌／可读性通过。 | PASS |
| MU08 | 中/EN仅记录呈现输入，业务正文／对象名／原件／事实不自动翻译，完整英文覆盖优先级待定，不批准源全DOM替换。 | PASS |
| MU09 | 原型响应式边界及裁切已登记为后续修正；草稿／焦点／未知操作不丢失，j/k只选择，不隐含业务动作。没有宣称当前产品滚动已符合。 | PASS |
| MU10 | 归档明确是done/terminated视图，与CPT DM18/SB11无新增归档写API一致。八状态／revision／归属／准确来源／文件真bytes/hash、Pi1.4.0、Semantica0.7.0及知识/权限/未连接合同保留；不搬模拟JSON账本/文件上限。 | PASS |

总账结构化逐字段diff仅 `/sources/16/sha256`：工程规范原整体hash更新为 `e5c03cb54dc8ac9e3ad1b04b0d511ab26bcb657dfbd4e0c66061182c729aa1b9`。747条requirements、34包、全部依赖／状态／映射原字节语义相同；IN01–07七行相同；生成索引未修改。独立现有覆盖脚本核12组/112/542、CPT38、KC48等独立计数及106快照PASS。原作者初次source hash FAIL与修正保留，没有伪装产品RED。

## 发现与精确修正范围

**F1 [P2] 活动规则继承表仍指定旧 UI 基准。** `docs/rule-inheritance.md:11` 写“基准为 v13＋本次品牌主题增量”。该文件是AGENTS“使用旧实现、旧规范或旧结果”项的必读活动规则说明，不是 reference/optracall 内的不可改历史原文；没有将该行标为仅12-05原批准快照。后续实施者按强制入口读取时仍会得到旧基准，违反UIB02的同源指针目标。应只把此行当前基准改为 docs/ui-baseline.md；原批准／历史字节不动。

**F2 [P2] 复用施工约束仍以前一个 UI 作为重建依据。** `docs/reuse-baseline.md:17` 在“施工约束”要求“按 v13＋增量重建 App／页面／全局样式与 DTO 接线”。这是前瞻实施规则，由当前reference-index及执行计划引用，不能只靠文件日期视为历史。不更新会让后续白名单复用重新采用旧布局。应将这一个基准短语改为当前UI同源链接，保留复用小原语／领域权威／DTO／禁止旧JSON账本等规则。

附带入口澄清：`docs/DEVELOPMENT-PACKAGE.md:7/14` 是明确的12-05准备资料包原描述，本身无须改原表格；但根README仍提示从此开始阅读。在顶部加当前基准／暂停链接并明示下文历史身份，足以避免独立进入该页时误读，无须重写历史准备内容或批准原件。

## 本轮产品截图门禁与运行链核定

**有依据不适用。** 本轮修改的是独立参考输入及文档。不是由 reference 目录名推断，而是同时核实：

1. 完整120文件差异没有生产、运行配置、依赖、构建或CI改动，所有相应路径base/candidate保持同一tree内容。
2. `scripts/build.mjs` 生产入口只为 `src/server/main.ts`、`src/client/index.ts`、`src/client/app.tsx`，仅复制 `src/client/index.html`；没有引用／复制新参考HTML、JS、CSS或build.py。
3. `tsconfig.json` 只include src/tests，明确exclude reference/provenance；src生产导入/URL与scripts/tests/package/CI对新原型名／views-mail/mail.css/i18n/optrapulse无接线。命中旧reference仅为既有只读coverage脚本，不属于产品构建或服务。
4. `src/server/ui-assets.ts` 只服务明确产品路由和dist/client的app.js/app.css/index.html；不提供任意路径或reference静态根。
5. package安装/构建/start/dev和CI未新增执行上传脚本路径。本复核未执行原包脚本。

因此此候选不改变实际产品可见布局／交互；新增文档指定未来设计与验收输入，**不**免除恢复实施后的真实基准阅读、DOM/CSS映射、同视口实际产品对照、非作者逐项矩阵及PR前展示真实产品截图并取得明确候选确认。工程规范对应六条门禁仅同源基准短语替换，其确认、失效重核、真实产品身份和独立核定要求未删减。docs/ui-baseline.md:48–50保留既有真实数据/服务复用与未来门禁。

四张固定Demo截图均已由本复核实际打开查看：1440亮/暗、390阅读、保存v2却显示发出v2。它们是来源截图，不能证明产品UI通过。收取原始JSON及脚本可佐证模拟副作用；作者此前浏览器操作的完整执行历史未在本轮重演，也未把其声明提升为本复核实跑。当前无必要启动浏览器或产品回归，符合最新暂停授权。

## 四原则及复用专项检查

- Host管环境：本候选不改资源/权限/构建运行链，MU06/10维持对象内权限、准确范围、文件原件和操作回执，不因入口集中扩大正文收取或云提供范围。
- Agent自主执行：文档没有新增专业方法配额、固定推理流程、逐读取确认；Pi仍是统一管理辅助，专业执行／内容生产由外部承担。
- 优先复用Pi已有能力：官方Pi1.4.0／Semantica0.7.0未改未接；禁止模拟Store/平行JSON账本，复用I02/I03/I06F/I04H真实API/根模型，而非整搬原型运行时。官方原包实际采用本轮不适用／未验证。
- 减少人的操作：信箱入口／合法位置恢复／j-k仅选择沿正常操作；必要保存、外发／授权边界保留，未以降低操作数放宽权限。后续H位置、英文覆盖、全局正文收取决定留待用户，不强行请求本轮额外批准。

## 实际命令与结果

| 命令／检查 | 实际结果 |
| --- | --- |
| git status --porcelain=v2 --branch；git rev-parse HEAD/HEAD^{tree}；git remote -v；git diff --name-status/--stat BASE CANDIDATE | 身份如上；120项；staged/unstaged空，仅attachments未跟踪 |
| `python3 /workspace/scratch/mail-ui-baseline-independent/verify.py` | 最终exit0，22项PASS，120文件manifest、95来源逐项、106批准hash审计均写隔离目录 |
| 独立脚本首次执行 | 检查器自身遇Git对中文路径quoted输出而FileNotFoundError；改工具调用为 `git -c core.quotePath=false` 后通过。没有改候选，也不当产品失败；首次错误保留为本报告事实 |
| `python3 scripts/check-v010-coverage.py` | exit0；12/112/542、747全部原需求、34无环包及106冻结snapshot通过；仅计划覆盖非产品完成 |
| `git diff --check BASE CANDIDATE` | exit0，无输出；`format-full.txt`为空 |
| `python3 .../links.py` | exit0；26文档全UTF8，2811相对链接；152变更文档链接无缺失；原生成索引103个旧源码相对引用不在新仓，整文件与base字节相同，按原文历史来源／source_access范围保留，不冒称可在新仓打开 |
| 静态读取package/tsconfig/build/CI/ui-assets及rg产品入口／引用 | 证据支持新参考原型不进入生产构建/服务运行链；没有运行产品测试、安装或接线 |
| GitHub只读fetch_issue/fetch_issue_comments | Issue27正文与2条评论已回读；comments第一次参数schema拒绝，改用repo_full_name后读取成功，没有GitHub写入 |

## 证据、限制与后续

本目录：`report-initial.md`、`audit.json`、`candidate-manifest.json`、`zip-file-check.json`、`approved-106-check.json`、`links.json`、`links-summary.json`、`format-full.txt`、`verify.py`、`links.py`。全部可由同云工作区父实例读取；本报告为临时复核产物，若工程结案采用，应保全持久副本及最终候选映射，不能仅用scratch路径充长期证据。

F1/F2修正后须固定新完整候选并补全差异覆盖；若仅修正文档指针/历史身份且来源、业务增量、运行链不变，可沿用本报告未失效的来源及不适用依据，但新候选身份必须另记。PR、head/PR/main CI、合并、工程结案当前待执行；产品对齐／真实回归及截图验收／I04D继续暂缓，Mac／模型／云／市场均未操作。
