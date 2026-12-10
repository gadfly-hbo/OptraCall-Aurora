# GCORE 独立最终复核

**结论：最终产品 `94a20140ebf47af7d07a212d966d819d80595525` 在 GC01–06 本包范围内 PASS；没有剩余可操作源码问题。** 最终完整候选含 `24047ebb879df2dbfb3a4c7889fad517d43e1d45` 的测试就绪修复。原80c准确路由产品FAIL、完整浏览器103/104及050定向4/5的夹具FAIL均保留，不追改为PASS。本报告不代替实际最终head/PR/main CI、获准合并、工程关单或设备/全产品验收。

## 身份、独立性和输入

复核者gcore_review独立于唯一作者root。先读AGENTS、engineering-workflow/foundation、GCORE、CA01–24、ui-baseline/brand delta及原G01–G07，独立预期见expected-initial.md及其后GC01必填criterion更正。已实际渲染、操作并亲看冻结04目标目录/新建弹窗；248px左选取＋右阅读、准确定义/标准/来源、准确版本与原Case定位、740px模态及可选资料层级为具体对照。

使用独立clone `final-checkout`，每次clone/fetch/checkout/build/check子进程清除全部继承GIT_*；只读本机源仓取固定commit，不从副本调用原仓run-with-node。唯一未跟踪项为复用已安装node_modules的链接；未改源码、测试、规范、冻结输入、依赖、原仓Git或原附件。Node26.14.0、Linux x64、真实SQLite/loopback HTTP、Chromium/Playwright及生产bundle；合成数据、没有Mac/真实模型/云/市场/用户正式库操作。

最终41路径摘要在manifest-final-94a2014.json；80c、050与240摘要分别保留。完整base为e3b8972c8b7f18fe6265f32a5ac5e805615f513d。最终报告前已核所有41路径hash一致。

## 检查结果及精确承接

| 固定身份与实际命令/探针 | 实际结果 | 当前适用性 |
|---|---|---|
| 80c514b 完整npm run check | PASS，196/196 core，0fail/skip/cancel；typecheck、静态边界、生产build、隔离smoke全部0 | backend/schema/shared authority及全部既有迁移/原件/Brief/manual未再变化；原日志final-check.log/exit |
| 80c514b 完整生产npm run test:browser | **103/104 PASS，1 FAIL**，0skip/cancel | 唯一失败是新增双pending测试在区域挂载前立即count得0；其余Case/Task/Brief/manual/MAIL共享消费者103条通过，不冒称最终全105重跑 |
| 050f864 build/typecheck/boundaries及GCORE定向5条 | build/typecheck/boundaries PASS；**4/5**，同一立即count夹具失败 | 原日志checks-050f864.log保留；Back/Forward永久新用例通过 |
| 自导two-pending-timing真实诊断 | immediate DOM按钮0、持久operation索引2；就绪后DOM2，两个原键分别恢复、正式Goal恰2且均v1 | 直接证明测试等待缺失；没有改产品、删断言或换数据凑绿 |
| 24047eb 精确测试/历史元数据delta | 独立GCORE **5/5 PASS**，0fail/skip/cancel | 测试只在严格count2前等待第二个实际按钮，仍逐个恢复并断言无额外对象/版；targeted-final.log/exit |
| 050f864 独立probes-050f864 | 准确Back/Forward、旧版/缺版/Case深链、普通稿重开、Goal/Case多窗稿、失读、9组主题/视口/模态/键盘全PASS | 服务/schema/恢复helper与80c精确相同；UI修复实际重验而非凭diff猜测 |
| 94a2014 最终两文案delta及生产build/probes-94a2014 | PASS；全上述自导UI路径再次通过、0pageerror，真实health.commit为94a2014 | 两处文案不改逻辑/样式；最终9组正常页/9组modal新图及身份明确，不把050旧图重标94 |
| 独立final-http | PASS：空业务、外workspace403、伪actor400、空criterion400、原receipt重放、同键异文409、缺准确版404且Case/history不变、旧版关系不自动升版、Case CAS409及closed409 | HTTP/command/schema在80c→050→240→94逐字相同，可承接 |
| 独立final-recovery | PASS：commit丢ACK仅1 POST＋1原operation GET；其他窗口稿不删；明确not_found后CAS拒绝移至unapplied并保原稿，历史严格[2,1]；Case旧操作恢复保另一窗口较新选择 | recovery helper/提交持久化逻辑在之后candidate未变 |
| 独立final-conflict | PASS：真实另窗口v2导致旧稿CAS冲突，稿保留；刷新读当前定义后显式保稿重定基准，再保存原稿成功 | 记录真实流程：冲突后直接关闭重开仍沿旧已读基准；刷新后显式重定，不宣称自动合并 |
| check-v010-coverage | PASS，747原来源/24CA/106旧快照/202冻结04输入核验 | 这是覆盖计划与输入完整性，不是542项业务完成 |

80c→050精确4文件：goals.tsx准确route驱动读取/invalid UUID、740px模态/可选区；goals.css；新增Back/Forward测试；result历史。050→240仅上述等待修复及历史记录。240→94只有两处用户文案：本地人工确认，不冒作当前读者本人；未开放能力准确说明，不暴露内部工作包。除明确影响的UI/测试均有逐文件不变映射，故不要求无关完整core/全浏览器重复运行；上述不同身份和局部/全量结果分别报告。

## GC01–06 逐项矩阵

| 条目 | 独立预期 → 实际实现/路径 | 结论 |
|---|---|---|
| GC01 | 独立Goal稳定UUID/code，名称＋清楚criterion才确认；其他可空，草稿不进正式目录；goals/goal_definitions追加准确内容，actor/time保存，不造实绩/达成 | PASS；HTTP空criterion拒绝、core无seed/重开/原CRLF测试；UI独立新建、稿/正式分开 |
| GC02 | Goal ID/version读取，旧正文/actor/time不借current补齐；Goal CAS/no-op；浏览器地址/选择/版本保持同一对象 | PASS最终；80c Back错误已真实复现保图，050/94 Back/Forward及缺v99不fallback通过；core CAS/no-op/原版/receipt重开 |
| GC03 | Case零或一准确同workspace confirmed Goal；Case CAS/closed；明确解除与追加历史，不复制/自动升版，保原Case事实 | PASS；HTTP缺版无部分改、旧v1关系在Goal变v2后仍v1；closed/CAS拒绝；全部历史版可选、Case/Goal互回原对象 |
| GC04 | 单一runOperation，原请求指纹/原receipt、原子写；发前设备保全、UNKNOWN先查原键；其他窗口普通稿及原操作不能互相抹除 | PASS；operation独立索引＋每编辑器稿copy；实际双窗普通Goal/Case稿可从界面取回；真实丢ACK、独立原操作恢复、确定未应用分态、较新选择保留均实证；不存在第二Runtime/新业务写权 |
| GC05 | 04导航/标题/两列准确阅读、标准/来源/相关原Case、保存/失败/重开/冲突；亮暗system及1440/1024/390、键盘 | PASS本包；最终截图亲看。740px桌面模态，390宽358在视口内；optional字段折叠且能编辑，Tab仍在modal，Esc关闭返焦点；失读明确未知而不是无关系。实绩/达成/完整G仍准确未开放 |
| GC06 | v11→12加法不重写旧行/准确refs/receipt，旧schema签名仍核；完整候选和相称复测 | PASS工程实现/独立复核；永久v11全旧表行比较及196全部既有迁移检查通过，独立另有Case/独立Task/原receipt/reopen探针。Git/CI及关单由PM另记实际事实 |

## UI实物与职责核定

最终截图在shots-94a2014：三主题各1440/1024/390，正常页和新建modal；history-address、goal-editor-light、case-read-failed等状态一并保留。本人实际打开查看了最终1440亮色、1024system暗色、390暗色modal，050同组和原04同视口原图亦已亲看；没有用DOM文本/根scrollWidth代替图像判断。其余组合同时有实际键盘、内部字段、模态边界与稳定过渡等待断言。允许的合成/未接G实绩差异明确，截图来自真实生产组件/HTTP，非Demo替身或注入样式。

Host持久化/资格/CAS/原件/回执权威保持，Goal/Case独立生命周期；Task完成不被推为目标达成。无Pi/语义引擎/依赖/官方包修改、没有并行Runtime或业务方法编排；复用既有transport/runOperation/Case CAS/Dialog/令牌。普通读取没有新增确认，显式准确关系/冲突重定基准/原结果核对有必要业务目的。职责/四原则/复用专项PASS。

## MAIL覆盖专项（另请求）

mail-coverage-review.md核定：17条current可按已交付生产适配证据同步delivered；CA02继续partial并有GCORE/CASE-S，P10-1/2/3继续partial并有I04D。已读取最终coverage与生成索引diff及校验结果，该处理没有把未接成果/完整G-S或旧PASS当完成；原条目/冻结字节不追改。MAIL最终PR37/#36链接由PM同步，不由本报告虚构远端核验。

## 证据移交与限制

证据索引/逐文件SHA256见evidence-manifest-final.json，含原FAIL、最终报告、命令日志、探针脚本/JSON、候选manifest与PNG。可迁入这些静态证据；不要把final-checkout、WIP/source快照、node_modules、dist、临时SQLite/备份/profile/tmp作为交付源码或公开业务数据。保留本目录原件直至PM确认迁入并可读取。

本次没有独立联网核最终branch/PR/main CI，也没有Mac、真实业务存量、模型、Semantica、市场、完整G48或整体0.1产品验收结论。Goal专属真实浏览器quota极限未额外测试；已实测网络/读失败/UNKNOWN，发前storage exception守门经代码核定，既有共享quota保护由未改消费者完整回归承接。该限制不被伪写为Goal quota实跑PASS。最终head/PR/main CI和工程交付待PM记录准确SHA；此独立结论只适用于以上固定产品/完整候选及明确无影响delta。
