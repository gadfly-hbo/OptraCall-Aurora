# I04D 最终metadata完整独立复核

复核者`/root/i04d_cold_review`，沿同一非作者冷复核上下文，只读全部候选和固定证据，无实现/规范/测试改写。受验产品`8fe0836b36329c761df1b85f40873d271bb73a05`；最终完整候选 **fee539be1a48d597db7bd3e23e9d3d0ff88b0e37**，基线c84a67b49124183d7ec878f88dd2346f1bbf422e。

**PASS，无未决复核发现；可沿用8fe产品实物、测试与独立复核，继续既有授权的PR流程。** 本报告不将未发生的最终head/PR/main实际CI、合并、工单结案、Mac采用或用户产品验收写为已完成。

## 完整差异与受验身份

相对8fe仅93条本包OpenSpec路径；相对原基线完整323路径全部固定Git blob/主仓字节匹配。src、tests、scripts、reference冻结、build/config、package/lock、CI及验收要求相对8fe零变化。新图/原图/CI/原FAIL及PASS复核/结果/任务/manifest/图库记录属证据与进度，不改变产品输入。根tracked clean，只保留原用户attachments；复核未操作附件。完整映射见`finalmetadata-check.json`。

故原D01–10/E65适用/CA/CPT与职责复用矩阵继续沿`report.md`及`recheck-8fe.md`；两个P2在8fe闭合，最终metadata未触及其代码。8fe真实截图和独立操作身份到fee的一致映射成立，未以最终文件摘要冒充原受验产品SHA。

## 证据完整性

- 最终manifest **230/230**文件大小及SHA256正确；**70/70 PNG**签名、全部chunk CRC、IEND有效，18张当前图库视口均与名称/声明相符。
- 46个最终新增归档图与仍可读取的原本地文件逐字节相同；图库20个相对引用（18图、identity和复现脚本）全可达。独立初FAIL43项及修复PASS14项子manifest全部通过。
- 原142份证据中141份不变；`author/core-final-1.log`由54行追加完成为233行，原6148字节prefix完整保留，最终225/225、0fail/cancel/skip；不是原FAIL追改。原b257两P2 FAIL、远端127/128 FAIL、e22取消及中间脚本FAIL全部保留，结果明确按候选分别陈述。
- 当前18图identity的source/build.commit/health.runtime.commit均准确8fe，schema15、外部/SDK/云未连接准确。实际Host/app.js/CSS/index哈希与复核者隔离clean构建完全一致；root的dirty=true仅保留附件，不隐瞒现场。原identity与归档逐字相同。脚本只正常操作产品、合成HTTP/SQLite/bytes和设备主题，无CSS/DOM注入。
- 复核者已亲看归档暗390原件与被更正原件图，和先前独立操作/原图一致；未再启动浏览器。

## 单独的CI准确性检查

通过GitHub插件独立回读commit8fe的push run **48582074287**：completed/success；jobs **149278256111**（Node25.9.0）及 **149278256900**（Node26.14.0）均success。独立重新下载两job实际日志，与归档逐行完全一致，仅归档多一个终端空行；不据此宣称字节完全同一。实际checkout完整8fe，两Node各225/225核心、0fail/cancel/skip、check/build/smoke/audit成功。Node26 browser129/129、0fail/cancel/skip；Node25 browser步骤按未变workflow跳过，未声称Node25运行browser。

CI新MAIL诊断实际新document timeOrigin、heldHits=1，原结果核对按钮及编辑按钮均disabled；原断言和不重复save仍通过。作者最终实际bundled browser原log129/129、0fail/cancel/skip、355619.776ms与记录相符。新PASS不追溯解释b257 FAIL根因，旧FAIL仍保留。独立下载与远端状态保存于`github-ci-live.json`/node25、node26日志，核对结果见`finalmetadata-original-ci-check.json`和`finalmetadata-identity-check.json`。

## 进度与后续门禁

D09标完成有真实来源；D10仍未勾选并明确本最终metadata待闭合；最终head/PR/main CI、merge、最终回执/关闭46仍未勾选。图库说明本轮用户连续推进免逐候选确认，未声称单独产品验收。无范围/权限扩大，无Mac/模型/云/市场/知识发布动作。

本次metadata复核已完成，PM可在工单直接发布本报告全文/摘要及hash，不必为报告自引用再提交。推进PR前仍须实际最终fee head CI通过，之后核PR实际head/合并main CI；若再改产品/构建/配置/输入，则本沿用影响范围须重核。
