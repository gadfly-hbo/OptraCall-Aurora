# CASE-TRANSFER 独立冷复核（待修复候选重核）

复核者：`/root/case_transfer_cold_review`，独立于候选全部作者，只读候选；临时构建、合成库、缓存、原始日志及报告均在本目录。未碰Mac、真实业务库、SDK、真实模型、云发布、原dist或4320静态服务。用户PR前截图确认、Git/CI/设备采用不由本报告代替。

## 候选与环境

初始完整候选manifest `/workspace/artifacts/case-transfer/candidate-files-pre-review.json`，SHA256 `aca76c403fef081d2bd81e8fab9ab0b9099c8ef7678525425ca80bb71bb6eedc`，71文件逐个读回核hash零差异；base `42aeb8e8c8c7054e7dcc3bd3e9ccff6679383e9f`，branch `codex/case-transfer`，root单作者。排除原有attachments。隔离拷贝`checkout/`只用于本轮验证，不是worktree/设备采用副本。固定04 HTML `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`，经4320真实HTTP与Chromium渲染并实际点击。

先读AGENTS、工程规范、XF01–08、CA10–13/15–17、transition、当前UI/品牌增量、test-mapping。预期从上述规范独立导出，再看实际源码/测试。检查全部71文件差异及新增生产文件，核心关注server/shared/client、原版本/operation、准确ref/reader、草稿/CAS/UNKNOWN、Project全活跃写退役及历史只读。未把作者历史通过作为独立结论。

环境实际有默认Node24.22.3和已获准项目私有工具链Node26.14.0；最终适用执行使用Node26。Chromium /usr/bin/chromium（Playwright实际启动，headless），合成profile、Asia/Shanghai，1440×1000/1024×900/390×844，真实生产构建assets；不是静态仿制或注入样式。初始构建`dist/build.json`及浏览器元数据见`manual-review.json`。初始Node24检查187项186PASS/1FAIL（launcher setup-child.pid未创建）原样保留在check.log/launcher-rerun.log；Node26独立187/187PASS消除了该环境差异，不追改旧FAIL。

## 发现（初始候选不通过）

1. **R1/P2：历史Project根操作恢复挂载重写原本地输入。** `src/client/forms.tsx` persist/useEffect/submit仍在历史只读分支运行。用真实Chromium在旧Project编辑pending槽写带缩进、换行及opaqueOriginal字段的合成原JSON，点击核对编辑Project原结果，未POST即丢未知字段并压缩重写。因果及前后原文见`manual-review.json.rootProjectPending`，脚本`manual-review.mjs`，图`shots/product-root-project-pending-before-fix.png`。作者已收到，待固定修复重核。
2. **R2/P2：旧Case成功回执删除另一窗口较新普通草稿。** `src/client/case-planning.tsx`成功路径无条件`removeItem(sourceKey)`，恢复挂载persist也可覆盖较新普通稿。真实双页操作：A提交实际已COMMIT且hold响应；B在同“添加节点”表单输入较新草稿后取消；释放A响应；B普通槽由含原文变null，刷新重开名称变空。见`race-probe.json`、`race-probe.mjs`、`shots/product-newer-draft-lost.png`。作者已收到，待编辑器归属及UNKNOWN保护修复重核。
3. **R3/P2：1024px规划区未按冻结04堆叠。** 冻结HTML3706在≤1100px将`.ct-case-grid`设为单列；生产`src/client/case-planning.css`≤1100仍设主列+260px，≤760才单列。亲看同视口`shots/baseline-planning-1024-light.png`与`shots/product-planning-1024-light.png`；后者约定挤入窄主栏且节点在右，与本包直接映射不同。作者已收到，待修复及新1024证据。

## 独立执行与原始结果

| 检查 | 命令/证据 | 初始结果 |
| --- | --- | --- |
| manifest身份 | identity.json、逐文件sha256 | PASS 71/71 |
| 类型/导入约束 | npm run check前两步，check.log | PASS |
| 核心完整回归 | 私有Node26 PATH下npm test，core-node26.log | PASS 187/187，0skip |
| 隔离生产构建 | 仅build命令使用原.git只读GIT_DIR/GIT_WORK_TREE，build.log | PASS |
| 实际CLI/精确assets/HTTP/关停/重开 | npm run smoke，smoke.log | PASS |
| 浏览器完整回归 | AURORA_BROWSER_BUNDLED=1 + AURORA_SCREENSHOT_DIR，browser-suite.log | PASS 80/80，0skip（初始Node24补充，非最终Node26门禁） |
| 独立规格外探针 | manual-review.json、race-probe.json | R1/R2 FAIL，UI R3 FAIL |
| 独立实物操作 | manual-review.mjs、ui-followup.mjs、viewport-stable.mjs及各json | 已生成并逐图亲看，最终修复后须重拍受影响页 |

## 逐项合同及实物矩阵

| 合同/冻结项 | 独立预期 | 代码/实际入口与证据 | 差异与结论 |
| --- | --- | --- | --- |
| XF01/transition旧schema1–10精确预检 | 不碰外来/坏/侧文件库；锁下再核，升级原子 | storage.ts、root-schema.ts、Node26 storage/schema/migration tests | 代码及合成反例PASS；真实存量UNKNOWN |
| XF01改前备份及恢复 | 备份必须在DDL前固定SQLite、文件、清单并实际可恢复 | case-transfer-backup.ts、case-transfer.test.ts、core-node26.log | PASS合成v10恢复；非完整BACKUP产品 |
| XF01/CA17保原行/JSON/operation/原件 | 原35表58行/二进制文件逐原文保留，旧同键回原结果 | 固定v10夹具、case-transfer.test.ts第17项、migrateCaseTransfer历史digest比较 | PASS合成v10；schema2–9明确是精确DDL投影，非历史Host原生样本 |
| XF01事务失败/COMMIT未明 | 无半迁移；未明不暴露Host，重开核原升级 | case-transfer.test.ts interruption/lost-commit tests | PASS |
| XF02/CA11稳定节点ID/版本 | 人工新建/编辑/完成/恢复/取消/纠错，记录人时原因 | case-planning.ts、schema、project-records.test.ts转Case等效断言；实际UI保存/刷新/事实modal | 正常PASS；R2保稿FAIL待修 |
| XF02准确Task基准 | 只接同Case明确revision，保存真实snapshot，不用Task done冒交付 | case-transfer.test.ts Task basis、client validation；Case reader依据区 | PASS；未实现交付类型拒伪依据 |
| XF02/CA15闭父/CAS/旧轮 | 新计划/约定/恢复受closed，既有事实收尾可留 | Case command baseline+round、core tests、browser I02C等 | PASS现覆盖；双窗新稿另由R2揭示缺口 |
| XF03/CA10多来源迁移 | 旧ID/版/内容/人时不变；同名不合并，不把Project范围和结束写成Case | migration/schema精确origin；实际迁移Case来源页、历史Project页 | PASS；多约定当前为空、分组准确reader |
| XF03共同约定可空/模板 | 明确保存才成版、模板只入稿、空文保旧版 | CasePlanningForm/command、core immutable/empty tests；实际保存v1/v2 | PASS |
| XF04/CA12双reader | 新case_agreement身份，旧Project key/ref/快照不改；缺版不回latest | sourceHistory、reference-history、brief/collaboration guards、精确旧版抽屉 | PASS |
| XF04 Task预填可移除 | 可空、Case准确约定预填可移除，保存/外发核版和Case权利 | task-forms/BriefPicker、core XF04、browser新建/移除/Brief/manual | PASS现覆盖 |
| XF04真实引用者/新版不自动采用 | usage按准确版找实际Brief使用者，旧refs/handoff不改 | brief-commands.caseAgreementUsage、CaseAgreementUsageView；Case v2后manual仍v1测试 | PASS |
| XF05 Project全活跃写退役 | create/update/rename/close/reopen/record/organize拒绝，原键先查旧回执 | root/project/task command退役分支、case-transfer.test.ts全部渠道、HTTP409 | PASS |
| XF05历史深链原责任事实 | 原范围/负责人/日期/轮次/结束及原记录/快照准确可读，无写按钮 | HistoricalProject+HistoryView，ui-followup.json historicalText/writeButtons=0，历史reader图 | PASS |
| XF05旧Project pending GET-only及原输入 | 只核原结果，原包装不变，不生成POST | record pending已有浏览器反例PASS；根pending独立探针 | R1 FAIL待修；普通Task organize同类须一并重核 |
| XF05导航/表单/搜索退役 | 不再活跃Project目录/创建/整理、不再继承Project责任 | app/tasks/task-forms、browser Case/Task目录、source标识 | PASS；共享MAIL/G/S壳完整迁入另包 |
| XF06/CA13成果接缝 | I04D/A未实现明确不可用，不用done/缺正文/假0 | outcomes not_implemented、成果汇总实际点击、Task交付页 | PASS本包未接线边界 |
| XF07草稿/存储失败 | 取消保稿、失败零POST、坏原稿不覆盖、UNKNOWN原键恢复 | browser I02C及末尾坏稿/Project pending新增；实际窄屏Esc重开保稿 | 已测单窗PASS；R2双窗FAIL待修 |
| XF08/04桌面规划骨架 | 主约定卡+历史，右节点；共同约定740px、节点560px | baseline/product 1440 paired shots、manual-review.json DOM/CSS | 1440骨架/宽度PASS；产品有留痕/依据/模板增量及准确reader附加信息 |
| XF08/04 1024规划布局 | 冻结≤1100堆叠单列 | baseline/product 1024 paired shots、冻结CSS3706 | R3 FAIL待修 |
| XF08/04 390及内部字段 | 单列、抽屉、模态内字段/动作可达，不能只看根overflow | 稳定态viewport-stable；product-node-modal-390-dark及ui-followup.focus | 当前单列/模态358px/789px、焦点name、Esc保稿PASS；最初过渡帧图不用作验收 |
| XF08三主题/亮暗键盘 | 初始亮色、显式暗色及system保留，焦点可见 | ui-followup.systemDarkFreshDefault=light、暗色图；browser主题/键盘 tests | 已核初始亮及显式暗；system完整行为见独立浏览器回归 |
| XF08真实基准及交付门禁 | 独立读04并操作产品、逐图亲看；用户对明确候选确认后才PR | 本目录脚本/原图/矩阵；root负责向用户展示 | 实物检查已做；用户候选确认/PR/head CI/设备采用NOT_RUN |

共享壳与04完整邮箱/G/S/星图可见差异：实际当前侧栏仍为已交付最小工程壳，没有04邮箱分类/G主卡等，用户本包明确排除完整MAIL/G/S/SELF/星图，不能将本包截图称整04UI一致或全产品完成。此次直接受影响的Case约定/节点布局和模态仍逐项对照，1024差异已提出。原共享壳差异不据本包新增授权静默扩写。

## 测试替换及职责复用

独立比对原main和当前测试差异：原Project节点版本/同键/no-op/CAS/闭父/不可变/回滚/COMMIT断言转Case，原Project资格转显式退役反例；迁移/历史读由真实旧Host固定合成v10夹具和精确schema投影补齐。旧失败必须保留。未见skip/空断言换绿；但总回归覆盖未发现R1/R2/R3，故不能按187PASS通过完整候选。新回归需保护发现的实际时序和原字节。

实际调用链复核：Host保环境/权限/短事务/CAS/准确ref/原件；Case规划为业务权威子记录，复用既有runOperation、Case revision/事件、Dialog、准确reader和I06F，未建立第二Runtime/全局Agent队列/硬编码专业执行链。本包SDK/依赖/锁/冻结输入未改，Pi1.4.0/Semantica0.7.0仍未连接，未假冒实际调用或设备采用。无新增逐步确认普通读取的流程。职责/复用目前PASS，数据保全两项必须修复后才能最终通过。

截图限定：最初390截图处于侧栏动画过渡；viewport-stable第一次在390首屏找不可见Case按钮失败；第二次dark截图只打开外观弹窗。原输出均保留；用于有效对照的是shots/*390*-stable-verified.png，已经实际选择深色/应用并等侧栏完全收起后拍摄及亲看，四张根overflow均false。

## 第一轮修复候选重核

新完整manifest `candidate-files-review-fixes.json` SHA256 `a9967364919c5b9a26b3f4e8db6bcf03394a8574e3a0a9a9d01d36d24420cec6`，71文件逐hash读回零差异。相对初始候选8文件变化：result/test-mapping、Case CSS/表单、Project表单、根表单、Task表单及浏览器测试；已逐差异阅读并同步隔离副本，后端/共享合同无变。

Node26独立typecheck/boundaries/build/smoke全部PASS（*-fixed.log）；核心完整187/187 PASS、0skip（core-node26-fixed.log）；完整Node26生产bundle浏览器回归进行中（browser-suite-node26-fixed.log）。

R1原始探针在真实生产bundle重跑，挂载和not_found查询后原JSON字节都不变且POST=0（manual-review-fixed.json，rootProjectExtra）；PASS。R2用我原始hold-ACK脚本独立重跑，B普通稿前后字节一致、刷新重开原文仍在（race-probe-fixed.json，failed:false）；PASS。UNKNOWN恢复改为不落ordinary槽，原操作owner参与清理，已读修复源码及新增双窗回归。R3已实际操作修复后产品并亲看`fixed-shots/product-planning-1024-light.png`，1024下约定/历史全宽、节点在其下，吻合04；PASS。此次实际构建/运行身份见manual-review-fixed.json（Node26，独立bundle）。

**R4/P2，修复候选仍不通过：Project成功原回执恢复会误删另一较新ordinary稿。** `src/client/project-records.tsx`96及根`forms.tsx`成功分支仍无条件清除initial.sourceKey。`project-success-probe.mjs`在固定v10合成fixture上仅在迁移前把原回执actor绑定到当前合成HTTP Host，恢复全部触发器后沿真实Host迁移及实际ChromiumUI；A stable pending对应原来已COMMIT的准确约定v2回执，B在相同ordinary槽留下pending:null、内容不同并有未知字段的新稿。打开恢复时B原文未变；点击核对后实际GET返回COMMITTED，B槽变null。证据`project-success-probe.json`（afterMount仍原文、afterResolve:null、failed:true）。这不是生产库操作或修改候选，也不是用模拟结果冒充业务完成。建议只清已核stable pending，ordinary不能证明归属时保留；根Project成功恢复同类路径需一起核。

第一轮修复候选的完整Node26生产bundle浏览器回归最终 **85/85 PASS、0skip**（405739ms，browser-suite-node26-fixed.log）；它包括R1/R2/R3新回归及原全套Brief/manual/独立Task/迁移/错误恢复，但不包含后发现R4，故第一轮修复候选结论仍为R4阻塞。

## 最终候选与结论

**本包受影响技术与UI独立复核：PASS；没有遗留的可操作代码问题。** R1–R4原始FAIL及复现仍保留，未被改写成初始候选通过。规则/工程/设备采用/用户产品验收分别报告；本结论不等于已获用户截图确认、PR/head/main CI、合并/关单或设备采用。

最终完整71文件manifest `candidate-files-final-r4.json` SHA256 **`f7917d6335b976fc9f5d5eb5baaeb7a0fbfe540f1046d7a2d5d2662fa39b359a`**，base `42aeb8e8c8c7054e7dcc3bd3e9ccff6679383e9f`，分支codex/case-transfer。已独立逐文件读回零漂移，并进一步逐文件读取Git对象，确认提交 **`7e8c3574d3c57672886d6d35dbdfed66b3e86541`** 的全部71文件与该manifest逐sha256相同。identity-final-r4.json保存与85项全套受验候选的精确路径/旧hash/新hash映射。

从已独立Node26完整85/85 PASS候选`a996…cec6`到最终`f791…359a`仅6文件变化：`src/client/forms.tsx`、`src/client/project-records.tsx`成功恢复清理边界；相应浏览器回归；result/tasks/test-mapping三个进度/覆盖文档。后端/共享合同/Case规划主体/CSS/Task/Brief/manual代码均未变。两处生产变化已逐行审阅：Project记录成功仅清stable pending；根Project保留ordinary，仅无分槽旧base入口仍逐字节等于挂载rawSource时清理，防止误删新稿同时避免旧入口循环。Case原行为保留。此精确差异决定最终重验范围，不声称独立重跑了最终全部88项。

最终Node26独立typecheck/boundaries/build/smoke全部PASS（typecheck-final-r4.log、boundaries-final-r4.log、build-final-r4.log、smoke-final-r4.log）；受影响真实生产bundle浏览器 **13/13 PASS，0skip**（browser-final-r4-affected.log）。命令以`review:|round-bound drafts|lost response after real commit|UNKNOWN quick status|lost ACK survives navigation|unreadable ordinary Case draft`明确选择受影响链，涵盖R1原字节、Task组织原包装、R2旧ACK/UNKNOWN、R3 1024、R4实际COMMITTED record/root及原关闭/轮次/失ACK恢复。未选测试由85项完整候选及上述不变文件映射承接。

R4我自己的原探针再次运行（project-success-probe-final.mjs/json），afterMount与afterResolve均逐字节等于B普通稿，failed:false；PASS。R1在最终bundle中挂载/原GET仍raw不变且POST0，见manual-review-final.json。R2原独立探针及最终恢复回归均PASS。R3最终bundle1024图`final-shots/product-planning-1024-light.png`已亲看，约定与历史全宽，关键节点在下，正式断点≤1100与04相同；实际主体图正常保存/重载/准确v1/事实弹窗仍通过。

逐项矩阵最终状态修正只适用于最终候选：原表R1/R2/R3/R4对应FAIL已由上述具体重核转为最终PASS；其余行依完整检查和不变文件hash映射继续有效。四原则/职责/复用保持PASS，无新增SDK/模型/外部权限或用户普通读取确认。真实存量、完整MAIL/G/S/SELF/星图/I04D/A、两台Mac及完整产品验收保持本包原边界。

提交身份变为7e8c357后另行重建和smoke并以相同最终源再次运行独立产品交互/截图；见build-7e8c357.log、smoke-7e8c357.log、manual-review-7e8c357.json及commit-7e8c357-shots。已读取该轮实际build commit为7e8c357，UI无pageerror且R1原文/零POST继续PASS；不以旧42a dirty构建冒充新提交运行身份。
