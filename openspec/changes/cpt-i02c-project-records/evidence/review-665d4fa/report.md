# CPT-I02-C · 665d4fa 完整独立复验

**结论：FAIL。** 候选 `665d4fa3d264819e369c9bbf4c38b4d8a5ff2b43` 已修复原F01–F04的具体反例，但有新增F05（长名称横向溢出）和F06（外层详情延迟时结束提示使用旧计数）。完整核心95 PASS；完整生产浏览器28/29，长名称回归FAIL。不能按四项修复或定向8项通过宣布整候选通过。

## 固定身份与复核方式

正式Issue #13，任务 `openspec/changes/cpt-i02c-project-records/`；完整基线仍为main `5172a3185741e7c67fb0ec35427351e755cef4a4`。本次审阅相对main全部96文件，包含原61文件及修复、新证据、Spec映射更正，并非只查原四个位置。完整差异在`complete.diff`，713→665差异在`repair.diff`，逐文件在`file-review.csv`。

复核者 `/root/i02c_full_independent_review`，未参与任何实现/修复。原任务中已独立先读工程规则、原P/CPT、品牌增量和冻结v13并导出预期；本轮再次亲自操作原字节冻结及665真实生产bundle，查看同视口截图。沿Cloud Runtime及Browser指引，使用获准项目Playwright与真实Chromium；没有接SDK/模型/云/真实数据/Mac，也不发GitHub消息。

隔离位置为本目录；`source/`来自固定SHA的git archive，全部1995文件逐Git blob匹配，SHA256另记`raw/archive-verification.json`。共享node_modules只读复用，`.git`只供构建查询且`GIT_OPTIONAL_LOCKS=0`，未改共享源码、测试、规范、Git。原713报告及219项证据逐项核hash一致，见`raw/prior-713-evidence-unchanged.json`；旧FAIL原字节保留。

环境为Linux x86_64、Node26.14.0、Playwright1.57.0、Chromium156.0.8078.79，HTTP/SQLite及React产物均真实运行，仅合成资料。构建身份见`source/dist/build.json`：commit为665完整SHA，host SHA256 `23824d9c14dc80f1b89c499b7a71853bf797846953afca542ec94afe6c1b32ea`，app.js `ac669ea184af82d24ea7e5af099f3538826206a686a7e839d66c93414ea2ae4f`。dirty=true仅隔离node_modules软链被Git视为未跟踪项，源字节核验单列成立。真实运行URL/合成对象身份/几何/回执在`run4/raw/independent-browser-result.json`。

## 新发现

### F05 [P2] 长Case名称溢出项目详情

位置 `source/src/client/project-records.tsx:76`，父卡链接使用inline-flex的`text-link`，名称成为不可收缩的匿名flex项，缺少名称span及宽度/换行约束。固定665的完整浏览器已有用例在`tests/browser/case-project.test.mjs:507`失败。独立再现：通过真实Host创建名称`Case`重复45次及`Project`重复28次的合成对象，在390×844进入项目详情，父Case链接越出卡片，document.scrollWidth=1204、innerWidth=390。这破坏窄屏布局且合法长名称无法正常阅读。

证据：`raw/browser-suite.log`（28/29）、`projection-and-long.mjs`、`raw/F05-long-parent.json`（DOM溢出元素与几何）、`screenshots/F05-long-parent-390.png`，原图已实际查看。应为名称建立可收缩/可换行的文本span并限制链接宽度，保留chevron。

### F06 [P2] records视图追平后，结束表单仍可能读取旧detail计数

位置 `source/src/client/app.tsx:121–122`，`source/src/client/forms.tsx:169`；`project-records.tsx`的stale只比较records.view与最高已知root，没有覆盖外层ManagementDetail投影。独立确定性复现：初始唯一pending节点、detail.unfinished=1；只延迟`GET /api/projects/:id`，records GET正常；一键完成后记录视图已追平、节点done且根/记录写按钮重新启用。点击结束，真实弹窗仍提示“1 个未完成节点”，同源当前API实际unfinished=0。最高root已被采用，但传给生命周期表单的detail仍旧。

证据：`projection-and-long.mjs`、`raw/F06-projection.json`（完整before/actual/dialog）、`raw/F06-independent-red.log/.exit`（显示1与实际0断言FAIL）、`raw/F06-assessment.json`、`screenshots/F06-closure-stale-count-1440.png`。原probe的CHECK分类标签来自匹配字符串误写，未改原输出；完整记录及独立断言足以确定FAIL。应等待同修订外层detail，或从已核当前records视图形成当前节点提示，不能把已知过期数作为当前依据。服务事务结束快照仍正确，本反例未提交结束。

另有小项视觉差异已告知作者：冻结所属Case状态badge在card-header右侧，665放在card-body首行；状态本身正确且fresh。应随父卡修复对齐，不能把这处位置当品牌增量。

## 原F01–F04复验及共享Dialog

| 原项 | 预期/当前实现 | 独立真实运行与原图 | 当前结论 |
|---|---|---|---|
| F01 已提交旧卡 | 接受准确回执更新记录、保存最高根；完整records视图revision不冒升，期间禁新写 | run4 F01 observation完整回执/卡片done/disabled；`product-F01-known-receipt-delayed-full-view.png`；根结束/编辑也禁用 | 原具体反例PASS；外层详情另F06 FAIL |
| F02 一键 | 普通完成/恢复无Dialog直接同可靠保存；可选说明另入口 | run4直接完成v2、恢复v3无Dialog；“完成并补充说明”显式表单保存v4原因；29 suite一键用例PASS | PASS |
| F03 父卡横排 | 独立project-parent-card，header/body纵向 | run4几何header.bottom≤body.top、body覆盖卡宽；正常/父失败1440原图；目录旧project-parent未改 | 原横排反例PASS；合法长名称另F05 FAIL |
| F04 历史形态 | Project右640×全高、初始版本列表、显式选版准确内容、深链准确/缺版 | run4抽屉right1440/width640/height1000、初始无正文，查看v1旧文；Escape回焦点；`product-F04-history-list-1440-light.png`与`product-F04-exact-v1-1440-light.png` | PASS |
| 共享Case默认 | 新drawer=false默认，Case已有reader保居中及footer | run4真实Case反馈创建、打开reader，类无drawer，居中左右留白；`product-shared-Case-reader-default-centered.png` | PASS |
| Project父Case准确来源 | 同准确reader以drawer选项呈现、无管理选择冒权 | run4准确反馈v1来源正文、right1440/height1000；`product-parent-exact-feedback-drawer.png` | PASS |

## PC01–08完整矩阵

以下源码以`source/src/`为根。每行分别说明基准预期、真实入口、实跑/截图和差异，PASS不扩展到未接消费者。

| 条目/基准预期 | 源码及真实入口 | 本轮运行/截图 | 差异与结论 |
|---|---|---|---|
| PC01 稳定节点/完整日期/人工完成恢复/不可变纠错 | server/project-records.ts、schema、client节点区 | core6域用例；独立domain序列；run4一键/带说明/准确v1 | 领域与动作PASS |
| PC02 可选约定/模板仅稿/清空保版/no-op/准确旧文 | server save_agreement；/records/:record；Project约定区 | core clear/no-op；run4模板前GET仍null，v1/v2与准确缺版999 | PASS；不代表Task接受/云发布 |
| PC03 根/子版/轮次CAS、短事务、单operation、回执/冲突/半写保护 | root operation/Project port/HTTP/client验证 | core95及domain原回执/异载荷冲突/GET不写；browser UNKNOWN/冲突/2窗口 | 服务PASS；成功回执记录更新PASS；外层计数F06 FAIL |
| PC04 新工作核Project+Case；既有事实/纠错可closed/父未知；取消不直接完成 | server write状态分类及assertNewWork | core父读取异常；domain父closed/Projectclosed新工作拒绝、旧事实成功；browser旧表单 | PASS |
| PC05 未完节点结束准确快照；重开无改版；草稿轮次隔离 | root lifecycle/closures/reopens；Project草稿/表单 | domain前后节点/约定/闭环snapshot完全比较；browser两窗口跨轮UNKNOWN | 数据/轮次PASS；结束提示F06 FAIL |
| PC06 父Case独立准确来源/新版警告，失败保项目/局部retry | parent effect/Case准确reader；HTTP父降级/Project events | suite父准确v1/新版警告；run4父503仍保节点/阻新计划/重试恢复/准确来源drawer | 读取功能PASS；长名F05 FAIL |
| PC07 冻结同页层级/disclosure/编辑modal/历史drawer；保存刷新/草稿/UNKNOWN；三视口亮暗键盘 | client app/ProjectRecords/Dialog/CSS | 独立冻结新操作及run4全路径/1440、1024、390原图；29 suite | 原F01–04已闭；F05/F06，FAIL |
| PC08 完整固定候选复核、截图确认、最终head/main CI/合并 | task/result保未交付；本报告 | 本轮95 PASS、29中1FAIL，独立2个反例；plan self-test | 候选复核FAIL；用户确认/PR/head/main CI/合并/设备验收NOT_RUN |

## 原P及冻结页面/状态逐项矩阵

| 基准及预期 | 当前源码/真实入口 | 本轮实跑与截图 | 差异/结论 |
|---|---|---|---|
| P05-1 名称必填、完整年份日期可选、稳定ID，不猜旧日期 | project-records date/UUID/版本；添加节点 | domain闰日、core非法日期；run4 2026-12-18表单 | PASS；旧样例不导入 |
| P05-2 一键完成/恢复，可补说明，操作者/时间 | ProjectRecordForm immediate+started；独立可选说明入口 | run4直接两次切换无Dialog及带说明v4；suite一键用例 | PASS |
| P05-3 留痕编辑/取消/恢复、已完成纠错原因/原文 | typed动作状态校验、immutable SQL | domain缺原因拒绝/准确v1不变；suite closed事实/取消历史 | PASS |
| P05-4 本项目Task/准确交付可选关联，不自动按比例完成 | refs目前空并拒绝伪refs；界面说明 | core/HTTP负例；run4无正式消费者说明 | NOT_RUN，有据延期I03T/I04D/REFS |
| P07-1 未设置/模板显式采用只到稿 | template/Empty/Form及真实GET | run4保存前agreement=null；实际模板表单 | PASS |
| P07-2 不可变约定/actor/time/说明/旧文 | save_agreement/history/右抽屉 | core清空/no-op；run4 v1/v2及缺版，准确reader | PASS |
| P07-3 新Task默认可移除准确约定，旧Task不追改 | 未建真实Task/Brief消费；不造引用 | 文档与UI明确未接线，伪refs提交拒绝 | NOT_RUN，延期I03T/REFS |
| P07-4 只提示真实引用Task，保存/接受/发布分层 | 本地保存边界/未来消费者提示 | run4约定本地已存、未声称已外发/接受/发布 | 现有边界PASS；消费者NOT_RUN |
| P08-1 Case回链/状态/准确摘要来源版/采用时间/警告 | parent independent records/RecordReader | suite准确v1及v2警告；run4父准确v1 drawer | 准确功能PASS；长名F05 FAIL；badge位置小差异已列 |
| P08-2 单固定主Case，不迁移/合并/共享 | schema外键、typed字段白名单 | core作用域/同Case与HTTP跨项目负例 | PASS |
| P08-3 父不可读保项目，摘要降级局部重试，新工作先核 | HTTP parent catch/Project events不依赖父；parentError/Loading | run4父503、节点继续可读、无添加节点、新计划恢复需retry；core真读失败 | PASS |
| P09-1 active/closed，完成/终止分显 | 根枚举/closed-banner/closure | domain terminated、browser闭环 | PASS |
| P09-2 结束结论/依据/actor/time/未完提示/准确快照 | root lifecycle；forms169 | domain快照正确；独立延迟detail结束提示1对实际0 | 数据PASS；F06，FAIL |
| P09-3 closed原要求收尾/事实纠错可行，新工作须恢复 | 共用领域分类守门/旧表单 | core、domain、browser closed/stale forms | PASS；结束前外层投影另F06 |
| P09-4 Caseclosed项目可收尾，不联动；新工作先开父 | parents/close/reopen | domain父关闭不关闭Project、新计划拒绝、旧节点可恢复 | PASS |
| P09-5 恢复原因/多轮原依据保留；不自动升级引用 | root_reopens/round CAS、draft sourceKey | domain重开节点/约定完全不变，suite跨轮UNKNOWN | PASS |
| P09-6 误建走终止，无归档/删/回收站 | route白名单/SQL no_delete | 核完整API/typed command，core不支持方法负例 | PASS |
| P10-1 任务/成果/节点/约定/筛选空态分别提示 | app placeholders/Project disclosures | run4 initial及正常页面；真实业务初始为空 | PASS；无成果消费者不造0已接收 |
| P10-2 不存在/暂不可读/外空间/准确缺版分明，不换latest | server scope/HTTP/client envelope/reader | coreHTTP权限负例；run4版本999明确缺失，原定位保留 | PASS |
| P10-3 分区失败保其余/数量未知/局部重试不改业务 | view/error与父独立读；GET只读 | suite分区失败、domain读前后物理DB SHA256不变 | PASS；已知旧结束数量另F06 FAIL |
| v13项目主/侧列及顺序 | app project-grid/disclosure | 独立freeze-dom及run4三视口亮暗图 | 普通内容/顺序PASS；长合法名F05 FAIL |
| v13节点/约定编辑弹窗 | 默认native Dialog、滚动body/footer | run4节点表单；suite长文/窄暗/Tab/Escape | PASS |
| v13版本历史/准确正文 | 640全高右Drawer、先列表/选版正文 | run4同1440×1000列表/准确v1及焦点返回，与冻结实操比较 | PASS |
| AV01–08品牌蓝/默认亮/主题偏好/冻结不改 | 既有tokens/appearance；新增状态语义样式 | run4系统dark但初始light、亮暗；suite appearance；106冻结hash | PASS，原冻结输入未改 |

## CPT、职责/复用及范围

DM07/10：根revision和节点/约定不可变版分开，稳定身份及no-op成立。DM12：当前准确reader逐层校验workspace/Project/Case/record/kind/version、缺版不换latest；未来正式Task/交付/知识引用仍NOT_RUN。DM18/19：闭环逐轮追加、准确snapshot、actor/时间及同eventId保原语境，读取无副作用。以上均以本轮core95、独立domain及真实HTTP/浏览器执行复核，PASS限当前消费者。

SB04/06/07：领域自有表+根port同SQLite事务/CAS/Host actor/URL目标/输入白名单/父状态提交重核；SB08：唯一root_operations摘要与原回执、COMMIT未知隔离、先查原操作/原载荷安全重试、每UNKNOWN独立待核；SB09/10：同源事件投影及新工作/原要求收尾/纠错分类。服务实现未在713→665改变，本轮完整再跑及独立序列PASS；前端外层投影F06须修。

四原则检查：没有SDK/依赖/CI变更，没有第二Runtime/推理流程/专业执行链；Host只作管理持久化、资格与环境治理。一键恢复减少无必要确认；Dialog drawer选项复用焦点/Escape，默认Case行为已真实复验。未迁入旧Store/JSON/native生命周期。真实Pi1.4.0/Semantica0.7.0接入和设备采用NOT_RUN，不把依赖未变当实际采用证明。

单列已知资料/未接线差异：冻结有Demo人物、Task与已接收交付、legacy无年份节点/未知时间；生产为空业务起步，用本轮合成对象验证，没有导入这些示例。Task/Brief/交付接收/知识目标/实际引用提醒随I03T/I04D/REFS，UI准确显示未开放/暂不可得，refs为空且不接受伪造。不复制第二套交付/验收、不自动发布/接受。schema5不能由旧代码回读；源码回退不回滚新增节点/约定，不能旧快照覆盖数据。上述延期不构成扩大本单的理由。

## 实际执行及证据审查

| 检查 | 输出 | 结果 |
|---|---|---|
| 完整check | `raw/check.log/.exit`；existing Node26、GIT_OPTIONAL_LOCKS=0、npm run check | PASS95、typecheck/boundary/build/smoke |
| 完整生产浏览器 | `raw/browser-suite.log/.exit`；AURORA_BROWSER_BUNDLED=1、截图到screenshots/suite | FAIL：28/29，原长文507断言；所有8项I02C通过也不能抹除此失败 |
| 独立冻结/领域 | baseline.mjs、freeze-operate.mjs、freeze-dark.mjs、domain-independent.ts及raw | PASS，亲自操作v13亮暗三视口，domain闭环/原回执/只读hash成立 |
| 独立665广路径 | `independent-browser-run4.mjs`、`run4/raw/independent-browser-result.json`、run4原图 | PASS限定脚本范围；F01–04具体反例及共享Dialog已复验，不覆盖F05/F06 |
| 独立新增边界 | projection-and-long.mjs、F05/F06 JSON/图、F06-independent-red.log/.exit | F05 FAIL 1204>390；F06 FAIL 1≠0；未修改源或断言 |
| 计划覆盖 | raw/planning-coverage.log；check-v010-coverage.py --self-test | PASS：747责任行/34无环包/106冻结输入未改；非产品完成 |
| 固定归档/作者manifest | raw/archive-verification.json、raw/author-manifests.json | 1995/1995源匹配；58作者hash全部匹配 |
| 旧证据保全 | raw/prior-713-evidence-unchanged.json | 原713的219项全部原字节未变 |
| 新入库证据 | author-713764e README/17份日志/CI JSON/7图及元数据 | 完整审查；7图build均为713且明确原始身份，未冒充665；green命名下两份FAIL仍保FAIL；旧CI失败保留 |
| 新Spec/说明 | PC01补一键、PC07更正右抽屉、ui-baseline与result补原错误映射/四FAIL/返工 | 是恢复原批准P/v13要求，无缩验收或新产品决定；最终门禁仍未完成 |
| diff-check | raw/diff-check.log/.exit | FAIL仅原始日志尾空格/空行，依明确指令保原文，不改证据凑绿 |

早期独立探针失败全部保留：run1的两个“名称纠错”按钮导致严格locator重复；run2准确正文同时出现在底层卡片和drawer导致重复；run3未填必填观察时间，浏览器原生required正确阻断。只修改隔离探针作用域/补必填输入，run4完整成功，不改生产代码/断言。相应raw日志、partial JSON和原图仍在原run目录，不追溯写PASS。一次在非Git的隔离根执行差异命令只得到usage，随后基于固定source执行；没有Git写操作。

所有当前关键原图、失败原图及新入库7张713产品证据已实际打开。自动fullpage图存在固定侧栏绘制位置等捕获特性；布局结论优先用同视口viewport截图、DOM几何和真实操作，不把捕获伪影当产品缺陷。截图用户确认、PR/最终head/main CI/合并/设备采用/完整产品验收仍未由本复核执行。父Agent已接收F05/F06，后续固定新SHA另行完整复验；本665报告不得回写PASS。

证据保管责任为父Agent；目录`/workspace/scratch/i02c-review-665d4fa/`可直接读取。结束临时环境前须持久归档并核接收方实际访问，本临时路径/hash不等于长期移交完成；本复核不清理或销毁任何唯一现场。

公开归档排除映射：本manifest保留3份本地合成SQLite夹具的原身份（`domain-data/aurora.sqlite`、`product-data/aurora.sqlite`、`projection-data/aurora.sqlite`），实际DB留获准临时现场、不进入公开Git；`public-evidence-exclusions.json`列精确路径/hash/处置。公开归档须声明此排除及接收访问，不能宣称manifest全量已发布；原现场及完整manifest不删改。
