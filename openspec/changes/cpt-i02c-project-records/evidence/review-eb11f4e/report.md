# CPT-I02-C · eb11f4e 完整独立复验

**结论：PASS（本次固定候选独立工程复核范围）。** 候选 `eb11f4e50b72b7e69801ea35856af22364e892e6` 的完整核心95/95、生产浏览器30/30及独立原F01–F06反例复验均通过，未发现新的可行动问题。PC08后续用户截图确认、PR/最终head/main CI、合并、设备采用和完整产品验收未由本复核完成，不能据此报告工程结案或设备已采用。

## 身份、输入、隔离及证据

- 正式Issue #13，任务`openspec/changes/cpt-i02c-project-records/`；main基线 `5172a3185741e7c67fb0ec35427351e755cef4a4`。完整候选相对main **131文件**，均核范围、字节及实际作用；含原实现/测试/文档/所有阶段证据，非仅检查末次修复。清单与逐文件结论见`candidate-changed-manifest.json`、`file-review.csv`，完整差异`complete.diff`，末次差异`repair.diff`。
- 复核者 `/root/i02c_full_independent_review`，非全部作者，未参与实现/修复。先从原P05/P07/P08/P09/P10、CPT38、冻结v13及品牌增量独立导出预期；本轮继续按相同未改验收要求，实际浏览器操作原字节v13及本候选，再查看同视口原图。原713/665报告是历史FAIL，不因本轮PASS改写。
- `source/`为git archive固定SHA；全部 **2030文件**逐Git blob匹配，另记SHA256及mode，见`raw/archive-verification.json`。只读复用既有node_modules；隔离`.git`只供构建身份查询，`GIT_OPTIONAL_LOCKS=0`。没有修改共享源码/测试/规则/Git，未安装、接SDK/真实模型/云/真实业务或操作Mac；没有外发评论/PR。
- 已读并采用Cloud Runtime及Browser指导，在本任务明确授权下使用项目Playwright真实Chromium；未变更CUA权限。Linux x86_64、Node26.14.0、Playwright1.57.0、Chromium156.0.8078.79；实际生产`dist/server/main.mjs`、React bundle、HTTP及SQLite，仅合成数据。构建/运行身份、root/record/receipt、URL、视口及真实browser版本见`environment.json`、`source/dist/build.json`与`independent/raw/independent-browser-result.json`。build dirty=true仅隔离node_modules软链被Git视为未跟踪项；源文件身份已单独完整核实。
- 原713的219项、原665的234项证据全部hash不变，见`raw/previous-evidence-unchanged.json`。候选中92项作者manifest全部匹配，tracked文件无SQLite/DB/WAL/SHM。新入库665的8张visual及1张overflow原图均实际打开，metadata均指向665历史身份；旧713图亦保持原身份，未冒充eb11图。
- 本轮原图在`screenshots/`及`independent/screenshots/`。原始日志及失败现场保留，完整manifest与本地DB公开排除映射分别为`evidence-manifest.json`、`public-evidence-exclusions.json`。这是可访问临时保管现场，长期归档及接收方访问仍由父Agent完成；不声称全部manifest成员已公开发布。

## 原F01–F06逐项关闭证据

| 项目/原预期 | 当前代码与真实入口 | 本轮独立运行/原图 | 结论 |
|---|---|---|---|
| F01 成功回执即反映准确记录；完整records未追平前禁旧写 | ProjectRecords acceptReceipt/committed/stale、app根动作守门 | 独立延迟records GET：成功done回执立即显示v2，恢复/结束/编辑禁用；释放读后恢复。`product-F01-known-receipt-delayed-full-view.png`，独立JSON完整回执 | PASS |
| F02 一键完成/恢复；可选说明独立 | ProjectRecordForm immediate+started及原持久操作入口 | 独立完成v2、恢复v3无Dialog；显式带说明完成v4保原因；永久用例通过 | PASS |
| F03 所属Case卡为冻结header/body纵向 | 独立project-parent-card；Panel.action状态badge | 几何header.bottom≤body.top、body覆盖卡宽；最终正常/父不可读图已看；badge回header右侧，目录原类未改 | PASS |
| F04 Project历史右侧全高640px；先列表再准确版 | Dialog.drawer默认false；ProjectRecordReader列表/选版 | 独立right1440/width640/height1000，初始无正文；选v1原文；Escape返焦；准确999缺失不切latest；同1440×1000冻结/产品图已看 | PASS |
| F05 合法长父Case名在390内换行 | 父链接span、min-width/max-width/overflow-wrap | 独立原操作Case×45/Project×28，scrollWidth390=innerWidth390；原未改长文永久用例通过。`screenshots/F05-long-parent-390.png` | PASS |
| F06 外层detail延迟时结束提示仍用当前节点事实 | app formDetail：同root revision真实records优先，同revision detail次之，否则未知 | 独立只延迟外层GET：旧detail unfinished1，当前真实0，结束表单正确提示0；断言等值。`raw/F06-projection.json`、`screenshots/F06-closure-stale-count-1440.png`，新增永久反例通过 | PASS |
| 共享Case默认reader不能变形 | drawer=false默认，原Case调用不传drawer | 独立真实Case反馈保存/reader居中，类无detail-drawer、footer保留；`product-shared-Case-reader-default-centered.png` | PASS |
| Project父Case准确来源reader | 原准确Case reader只增drawer展示选项 | 独立准确反馈v1来源正文/right1440/height1000；`product-parent-exact-feedback-drawer.png` | PASS |

上述PASS只关闭当前候选的反例，旧713四FAIL、665两FAIL、旧CI失败及环境/定位失败继续按原身份保留。

## PC01–08完整验收矩阵

源码路径以下以`source/src/`为根；独立产品真实入口均为本轮生产Host的`/projects/:id`及`/api/projects/:id/records`。每行PASS限当前切片及已接消费者。

| 基准/预期 | 源码/真实入口 | 本轮运行/截图证据 | 差异/结论 |
|---|---|---|---|
| PC01 节点稳定身份、完整日期、人工事实、一键/说明、不可变纠错 | server/project-records.ts、project-record-schema；client节点区 | core6域用例、domain-independent.ts、独立一键/说明/准确v1；节点表单与三视口原图 | PASS，无自动按Task比例完成 |
| PC02 约定可空、显式模板只到稿、清空保版、no-op、旧文准确 | save_agreement/history；约定区/右抽屉 | core清空/no-op、独立模板前GET无agreement、v1/v2/999准确缺版 | PASS；没有冒充协作者接受/云发布 |
| PC03 根revision+记录版+轮次CAS；短事务根/版/事件/operation；原回执/异载荷冲突/无半写 | root operation/Project port/typed HTTP/client | core95含回滚、COMMIT丢ACK隔离/重启；独立domain原回执/冲突/只读hash；browser UNKNOWN/2窗口 | PASS；F01与F06均复验关闭 |
| PC04 新工作事务重核Project/Case；既有事实/纠错可closed或父不可核，取消不直接完成 | server action分类、assertNewWork、UI提示 | core父读取异常；domain父/Project关闭新工作拒绝、旧事实成功；browser旧表单关闭 | PASS |
| PC05 结束未完节点准确ID/版/名称snapshot；重开不改节点/约定；草稿不串轮 | root lifecycle/closures/reopens；draft sourceKey/round | domain关闭/重开前后完全比对；browser跨轮UNKNOWN/两个窗口；F06当前结束计数 | PASS |
| PC06 父Case独立准确读/来源版/采用时间/新版失效警告；失败保项目并局部retry | parent effect/Case准确reader、HTTP父降级/Project events | browser准确v1+新版警告；独立父503保节点/禁新计划/retry恢复；父准确drawer及长名390原图 | PASS |
| PC07 冻结同页主次层级/disclosure/编辑modal/历史drawer；真实保存/刷新/重启、草稿/UNKNOWN/冲突；三视口亮暗键盘 | app.tsx/project-records.tsx/ui.tsx/app.css | 完整30生产browser；独立冻结及产品广路径；1440/1024/390亮暗、准确/缺版/父失败、共享Case及F01–06原图 | PASS；已知资料/未接线差异另列 |
| PC08 完整固定候选复核+PR前截图确认+最终head/main CI/交付 | task/result阶段声明、本报告 | 本轮95/30、独立矩阵与职责检查通过 | 本轮复核PASS；用户截图确认/PR/最终CI/合并/设备及产品验收NOT_RUN，不记工程结案 |

## 原P条款及受影响v13页面/状态矩阵

| 原基准及预期 | 当前代码/入口 | 独立运行或完整适用测试/原图 | 差异/结论 |
|---|---|---|---|
| P05-1 名称必填、日期完整年份可选、稳定节点身份；旧日期不猜年 | project-records文本/date/UUID与版本 | domain闰日/core非法日期负例；独立2026-12-18添加表单；冻结旧无年份仍保原文 | PASS；不导入旧示例 |
| P05-2 一键完成/恢复，可补说明，actor/time | immediate事实动作及独立说明入口 | 独立v2/v3无Dialog、v4原因，永久一键用例 | PASS |
| P05-3 留痕编辑/取消/恢复；完成纠错必原因/保原文 | typed action/state校验、immutable SQL | domain缺原因拒绝及准确v1；browser closed事实/历史/取消 | PASS |
| P05-4 本项目Task/准确交付可选关联，比例不自动达成 | refs当前为空、伪refs拒绝、UI未接线说明 | HTTP负例与UI真实未开放 | NOT_RUN，有据延期I03T/I04D/REFS；不伪造消费者 |
| P07-1 可选约定、未设置明确、模板显式采用只到稿 | Empty/template/Form、保存前真实GET | 独立template前agreement=null；明确保存才出正式版 | PASS |
| P07-2 不可变轻文本版/actor/time/说明/旧文 | save_agreement/history/右抽屉 | core清空/no-op；独立v1/v2及准确999缺版；版本列表/正文 | PASS |
| P07-3 新Task默认可移除准确约定，旧Task不追改 | 当前无Task/Brief真实消费 | 文档/UI明确边界，伪refs拒绝 | NOT_RUN，延期I03T/REFS |
| P07-4 仅真实引用Task提醒新版；保存/接受/发布分明 | 本地已存与未来Task消费提示 | 独立约定与原图，无“0实际引用”/假发布 | 边界PASS；消费NOT_RUN |
| P08-1 Case回链/状态及准确摘要来源版/时间/警告 | 父records独立读取、准确reader、header状态 | suite准确v1/v2警告；独立Case原摘要及父drawer，长名/状态头部原图 | PASS |
| P08-2 固定单主Case，不跨Case迁移/合并/共享 | schema同空间/Case外键、字段白名单 | core及HTTP跨项目/伪actor/Origin/refs负例；完整API审阅 | PASS |
| P08-3 父不可读保项目、摘要降级，局部retry；新工作须核父 | HTTP parent catch、Project events父不依赖、parent loading/error | 独立父503节点可读/无添加节点/retry后恢复，core真实父读异常 | PASS |
| P09-1 active/closed，完成/终止分显 | root枚举、closure、closed-banner | domain terminated与browser闭环 | PASS |
| P09-2 结束结论/依据/actor/time、未完提示/准确快照 | root lifecycle、formDetail/forms | domain闭环snapshot准确；独立外层detail延迟真实0/提示0；永久F06 | PASS；准确成果消费者延期 |
| P09-3 closed遗留事实/收尾/留痕纠错可行，新计划/范围/约定先恢复 | 共用领域分类与旧表单提交守门 | core/domain/browsers closed及stale forms | PASS |
| P09-4 父Caseclosed允许既有项目收尾，不联动；新工作先开父 | parents/lifecycle/project actions | domain父关闭Project仍active、新计划拒绝、旧节点事实成功 | PASS |
| P09-5 重开有原因，多轮依据保留；不自动升级节点/约定/引用 | reopens、round CAS/draft key | domain前后完全比对；browser两窗口跨轮UNKNOWN | PASS |
| P09-6 误建终止+原因，无归档/永久删/回收站 | route/command白名单、SQL no_delete | 完整源与API负例、领域用例 | PASS |
| P10-1 Task/成果/节点/约定/筛选空态分别提示，可选内容可空 | placeholders/Project disclosures | 独立初始/空态/正常原图，真实空业务起步 | PASS；未接成果不造已接收0 |
| P10-2 不存在/暂不可读/外空间/准确缺版区分，保原定位不换latest | scope/HTTP/client envelope/reader | core/HTTP权限负例；独立999准确缺失；原位置及retry | PASS |
| P10-3 分区失败保其余、数量未知而非0；retry不改业务 | 独立view/error及父读、只读GET | suite各分区失败，独立父失败；domain读前后物理DB hash一致 | PASS |
| v13项目总览主次列/主序/默认折叠 | app project-grid、Disclosure | 新冻结实际操作/DOM与独立三视口原图；节点/约定默认收起、窄屏侧栏后排 | PASS |
| v13节点/约定编辑modal及键盘 | shared默认Dialog、ProjectRecordForm | 独立表单、suite长文窄暗/Tab/Escape/焦点 | PASS |
| v13节点/约定历史与准确正文drawer | ProjectRecordReader、Dialog.drawer | 同1440×1000冻结/产品右640全高、初始列表、选v1正文、缺版/返回/Escape | PASS |
| AV01–08品牌蓝、默认亮、亮暗/system、本设备偏好、冻结不改 | 既有tokens/appearance与节点语义状态色 | 独立系统dark但初始light、三视口亮暗；suite appearance；106冻结输入hash | PASS；原冻结不回写 |

## API/存储、职责和复用专项

DM07/10：稳定Project记录/不可变版本与根revision分开，正文无变化不造版；无第二套Task交付。DM12：现有准确reader逐层校workspace/Project/Case/record/kind/version，缺版/失败不拿latest；未来正式跨域refs消费NOT_RUN。DM18/19：闭环逐轮追加、节点ID/版/名当时snapshot、actor/UTC记录时间、同event_id保原Case/Project语境；读取不写。基于本轮完整core与独立domain/HTTP/浏览器，当前范围PASS。

SB04/06/07：根port协调领域公开方法、单SQLite短事务，CAS与父状态同事务重核，actor来自Host、URL目标/空间/字段白名单，失败无半次写；SB08：唯一root_operations摘要/原回执、异载荷冲突、COMMIT未知隔离、先查原operation再原载荷本地幂等重试，每UNKNOWN单独存储；SB09/10：同源事件投影、源历史不被UI分页截断、新工作/原要求收尾/纠错分类。当前真实路径及负例PASS；没有把全套测试替代独立反例和真实UI。

四原则PASS限本切片：Host提供管理持久化/权限/状态/交互，未硬编码Agent推理/专业流程，未建第二Runtime/Agent队列；普通完成/恢复恢复一键，技术operation无需用户填写。复用既有CAS/短事务/operation、HTTP client、草稿、Dialog焦点/Escape和准确Case reader；drawer选项不改变默认Case形态，已独立实跑。没有迁入旧JSON/Store/native会话生命周期。Pi/Semantica/依赖/CI/设备无本轮变化，真实SDK和设备采用NOT_RUN，不由包未变推导已接通。

已知资料及未接线差异单列：冻结含Demo人物、Task/已接收交付、无年份legacy节点/未知时间；生产新schema空业务起步，本次只合成HTTP/UI资料，不导入示例。Task/Brief、准确交付/知识/目标引用、真实引用者新版提醒随I03T/I04D/REFS；当前准确显示未开放/暂不可得，不假接、不造比例/成果/引用数/接受或云发布。本延期准确，不扩大本单范围。schema4→5加法升级保全部旧行/事件/回执；旧DDL未改。schema5旧代码不能回读，源码回退不回滚新数据，不能旧库覆盖节点/约定；备份/自动恢复未实现，NOT_RUN。

## 实际命令、结果及历史证据审查

| 检查 | 实际入口与输出 | 结果 |
|---|---|---|
| 完整核心 | existing Node26＋GIT_OPTIONAL_LOCKS=0，`bash scripts/run-with-node.sh npm run check`；raw/check.log/.exit | PASS95，typecheck/boundary/build/smoke全部通过 |
| 完整生产浏览器 | `AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=... npm run test:browser`；raw/browser-suite.log/.exit | PASS30/30，无skip/cancel；原未改长文及新F06永久反例均通过 |
| 独立领域/冻结 | baseline.mjs、freeze-operate.mjs、freeze-dark.mjs、domain-independent.ts；raw | PASS；实际操作v13、domain闭环/原回执/不变旧文/同事件/只读hash |
| 独立广路径 | independent-browser-run4.mjs及independent/raw/independent-browser-result.json | 首轮PASS，原F01–04、准确缺版/父失败/草稿与共享Case形态、三视口亮暗 |
| 独立F05/F06重放 | projection-and-long.mjs；raw/F05-long-parent.json、F06-projection.json、projection-and-long.log/.exit | 首轮PASS：390=390；外层旧1/实际0/弹窗0，明确断言相等 |
| 计划覆盖 | check-v010-coverage.py --self-test；raw/planning-coverage.log | PASS：747责任行、34无环包、106冻结输入未改；仅计划覆盖 |
| 源身份/manifest/旧证据 | raw/archive-verification.json、author-manifests.json、previous-evidence-unchanged.json | 2030源文件/92作者hash全一致，旧219+234全不变 |
| 全部阶段证据 | author-baseline、author-713764e、author-665d4fa完整源与新9张图/metadata | 历史身份/原FAIL及WIP已区分；无把历史图当eb11图；manifest全核 |
| 格式差异 | git diff --check固定main…eb11；raw/diff-check.log/.exit | FAIL仅原始日志尾空格/空行，用户明确要求原字节保留，不改日志凑绿；不是产品功能FAIL |
| 最终Git/用户/设备 | 本复核未执行PR/最终head-main CI/合并/用户截图确认/设备采用/产品验收 | NOT_RUN；由后续明确门禁分别完成 |

本轮核心、浏览器及独立主探针无新的FAIL；原早期环境、定位、未填必填观察时间、真实产品与CI FAIL仍保留于713/665各自原目录及持久候选，不回写。末次原探针仅补明确F05/F06成功断言/准确分类，浏览器动作沿原反例、服务与UI断言标准未降级。源测试未删skip/放宽，新增永久F06反例与旧长文原断言都在完整30项执行。

本轮全部关键正常/失败恢复/同视口原图以及新入库665的9张历史原图已实际打开；自动fullPage中的固定导航绘制特性保原图但不当产品布局缺陷，最终对照结合viewport原图与DOM几何。当前未发现需新增产品决定或未获准UI改变的可行动项。

## 交接、公开排除及限制

本报告和当前候选可供父Agent继续PR前真实截图展示及明确候选确认，不能由复核PASS替代该确认。后续如改产品代码/构建/配置/输入，按工程规则重核受影响验证；仅结果/归档记录变更须证明无运行影响并保受验SHA映射。

完整manifest包含本轮3份本地合成SQLite（domain-data、product-data、projection-data），实际DB留获准现场、公开归档排除，精确路径/hash见`public-evidence-exclusions.json`。旧665已有3份排除映射、旧713两份DB的完整manifest身份亦保持；公开归档必须声明排除和接收访问，不能声称manifest全量已发布。当前tracked候选实际无DB。长期保管/归档和接收方实际可访问核验由父Agent负责，临时路径/hash不是已完成长期移交证明；本复核不删除现场或原FAIL。

截图补充索引：`screenshot-index.json`记录原图hash/输出像素/文件写入UTC时间及已有显式元数据位置；不把PNG整页高度误称viewport高度。F05/F06原探针首轮PASS后，另以同动作补拍`-metadata`原图和raw JSON，记录实际URL/捕获时刻/viewport/browser，补拍断言仍PASS，原证据未覆盖。
