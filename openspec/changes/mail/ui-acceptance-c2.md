# MAIL 当前真实产品候选 C2

**已向用户展示并取得明确C2确认；Git交付另按实际阶段记录。** 用户原文「确认」及观测时间/工单回执见[确认记录](ui-confirmation.md)。产品候选 `7ebccc0731ffe559f4ab428384bb97dd22323229`。完整83路径manifest sha256 `50a16ff5a935d8b6b4e8df004a684a629de6b38e53cea08f92a5b37e490dd1f3`；与C1产品的源码/测试差异只有共享Brief恢复资格、按钮disabled及因果回归3路径。其他新增交付内容属于OpenSpec元数据。

原C1展示及待确认卡已由本候选替代，不能据原卡交付新C2。元数据7475ed4的真实CI失败、确定性RED与修复均保留；C2恢复按钮在真实Task明细读取完成前禁用，就绪后仍只核对原operation，不新发保存或重复造版。MAIL沿已确认04外壳、既有Task/Brief/manual与准确reader，不另建Mail根或SMTP。

## 真实产品图

以下15张均重新运行C2生产bundle、实际HTTP/SQLite拍摄，全部合成数据。每图同名JSON保留完整health/build/HTTP资产/视口/主题/时间/PNG hash；截图构建dirty=true仅因当时原有未跟踪attachments，源码/测试均已提交C2。原C1图未覆盖或重标。root已逐张亲看15图。

| 页面/状态 | C2实际产品 |
| --- | --- |
| 1440亮色三栏与真实保存v2/准确交接v1/明确采用v1 | [信箱](evidence/c2/screenshots/mail-inbox-1440-light.png) |
| 保存v2后仍读原交接v1 | [准确材料](evidence/c2/screenshots/mail-exact-handoff-v1.png) |
| 外发、执行、阻塞与待答分明 | [真实往来](evidence/c2/screenshots/mail-correspondence-1440.png) |
| 信箱进入Case总览 | [Case总览](evidence/c2/screenshots/mail-case-overview-1440.png) |
| 新建独立任务，不默认关联Case | [撰写](evidence/c2/screenshots/mail-compose-1440.png) |
| 1024与图标侧栏 | [展开](evidence/c2/screenshots/mail-1024-light.png)、[收起](evidence/c2/screenshots/mail-collapsed-1024.png) |
| 390列表、阅读、返回 | [列表](evidence/c2/screenshots/mail-list-390-light.png)、[阅读](evidence/c2/screenshots/mail-reader-390-light.png) |
| 三主题与暗色编辑 | [外观](evidence/c2/screenshots/mail-theme-picker-390.png)、[暗色阅读](evidence/c2/screenshots/mail-reader-390-dark.png)、[暗色编辑](evidence/c2/screenshots/mail-editor-390-dark.png) |
| 真实浏览器离线，读取失败后原内容/定位保留并停新写 | [离线](evidence/c2/screenshots/mail-offline-1440.png) |
| 原请求已读、真实Task GET未完成时先禁用恢复 | [读取等待](evidence/c2/screenshots/mail-recovery-waiting-task-1440.png) |
| 读取就绪后核原操作，保存POST仍1、正文恢复 | [恢复成功](evidence/c2/screenshots/mail-recovery-resolved-1440.png) |

离线图的health为故障前实际读回，未冒称离线重新读取。恢复等待图通过暂缓真实Task GET形成条件，没有注入样式或静态仿制。合成workspace在C2正常重开后身份不变，拍摄结束临时Host已SIGTERM正常停止。

## 验证及边界

作者无dist干净独立Git clone check **193/193**、生产浏览器 **100/100**，均0fail/skip/cancel；新增因果回归与原失败用例定向2/2 GREEN。真实C2 push run[48316163532](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48316163532)两Node矩阵success：Node26核心193/浏览器100，Node25核心193且浏览器按原workflow不运行；[原始CI索引](evidence/c2/ci-c2.json)。此前7475ed4的98/99 FAIL仍保留。

[非作者C2最终报告与逐项影响矩阵](evidence/c2/independent/review-c2.md)为PASS：独立复现C1缺陷、核C2前后路径与禁止写边界，MAIL12/共享Brief12/核心14及自导探针均通过，未发现剩余源码问题；其余原矩阵据精确不变映射承接。不能把作者全193/100冒称非作者执行。原诊断/夹具错误和过渡帧不用于稳定视觉结论，完整保留在新增C2归档。

完整G/S、SELF、STAR、WH、知识/设置、I04D/A、AI/真实渠道等仍沿后续包，已确认04不等于这些能力已实现。原C1未知协作/真实ready待答反例按无影响映射承接，不伪造新采样。本包无schema/依赖/SDK/冻结输入/CI流程变更，两Mac未操作。

本明确C2已按[工程规范PR前门禁](../../../docs/engineering-workflow.md#冻结基准逐项复核与-pr-前截图确认)展示真实产品及非作者矩阵并取得确认。产品确认、实际PR head/main CI、合并回执、设备采用继续分别记录，最终Git交付见工单36，不将确认提前记作main完成。
