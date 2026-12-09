# MAIL 真实产品候选验收

**本页保留C1历史展示。交付CI随后暴露恢复时序，当前候选已改为[C2](ui-acceptance-c2.md)，C1确认卡不授权C2交付；原图及固定证据身份不改写。**

**状态：待用户对明确候选确认，尚未创建PR（含draft）。** 产品候选 `483824263b4cf1c4502b0e478e2d5be2cb681c30`；完整38文件manifest sha256 `900992e31ace78bf114445993cecc72b5536d08884cc086be34975e95a51d99d`。本页/证据属于交付元数据，不改变受验源码、测试、依赖、配置或冻结输入。

本包将已交付Task/Brief/manual服务接入04邮箱外壳；默认信箱、Case总览入口、三栏/侧栏收起、窄屏分屏、三主题、准确版本及原键恢复均为真实产品。当前保存v2、准确已发出v1、明确采用v1分别显示；历史未知显示待核，真实待本地答复不因回ready而消失。

图片为实际生产bundle/HTTP/SQLite，**全部合成数据**，没有注入样式或静态仿制。主13图同名JSON含实际完整commit、health/build/HTTP资产身份、视口/时间/主题/PNG hash；build.dirty=true在截图构建时仅因原有未跟踪attachments，38受验文件与Git逐hash相同。离线图使用真实浏览器离线环境造成GET失败，记录故障前已核运行身份，不冒称故障时重新读到了health。root已亲看全部13图。两个补充图由非作者独立C1合成探针拍摄，详细运行证明见原报告/归档，root也已亲看。

## 实物

| 页面/状态 | 实际产品图 |
| --- | --- |
| 1440亮：信箱、真实线程、说明书与准确版本 | [主页面](evidence/screenshots/mail-inbox-1440-light.png) |
| 保存v2仍读准确交接v1 | [准确材料抽屉](evidence/screenshots/mail-exact-handoff-v1.png) |
| 人工发送/承接/阻塞/待答与当前要求分开 | [真实往来](evidence/screenshots/mail-correspondence-1440.png) |
| Case总览从信箱视图进入 | [Case总览](evidence/screenshots/mail-case-overview-1440.png) |
| 新任务可无Case，不默认选第一个Case | [撰写弹窗](evidence/screenshots/mail-compose-1440.png) |
| 1024双列及图标侧栏 | [展开](evidence/screenshots/mail-1024-light.png)、[收起](evidence/screenshots/mail-collapsed-1024.png) |
| 390列表/阅读与返回 | [列表](evidence/screenshots/mail-list-390-light.png)、[阅读](evidence/screenshots/mail-reader-390-light.png) |
| 真暗色与编辑稿，字段/动作沿独立滚动可达 | [暗色阅读](evidence/screenshots/mail-reader-390-dark.png)、[暗色编辑](evidence/screenshots/mail-editor-390-dark.png) |
| 三主题选择 | [外观](evidence/screenshots/mail-theme-picker-390.png) |
| 元数据读取失败保定位/已读内容、暂停新写 | [离线故障](evidence/screenshots/mail-offline-1440.png) |
| 历史协作未知不显示假零 | [独立反例修复](evidence/screenshots/mail-unknown-draft-inbox.png) |
| stopped后ready仍有真实待本地澄清 | [独立待答复修复](evidence/screenshots/mail-ready-request-inbox.png) |

## 范围与验证

保留生产Case筛选/列表卡片切换、准确版本/资料历史与稿冲突说明。创建人/实际登记者/接收对象依原事实展示；原型模拟回信不当真实渠道。完整G/S、自办完成、星图、完整提醒/知识/设置、I04D/A沿后续包；本包的“有交付”、AI/真实渠道等准确未接线，英文界面预留且默认中文。这里不声称整04或整个0.1.0完成，两台Mac未操作。

作者在无dist干净临时clone直接check **193/193**、随后完整生产浏览器 **99/99**（0skip），保存/重开/失败/CAS/UNKNOWN与实际文件原件旧链均覆盖。非作者完整C0 **193/97**后发现3项问题，C1冷态193、全MAIL11和受影响旧6及21项独立探针重核PASS；有精确不变映射，**不冒称非作者独立重跑最终全99**。[最终矩阵](evidence/independent/review-c1.md)、[原C0 FAIL与环境事件](evidence/independent/review-c0.md)均原字节保留。

[真实C1分支push CI](evidence/ci-c1.json) run48310528062：两Node矩阵check/audit成功，Node26日志核心193/193、真实浏览器99/99，0fail/skip。C0真实CI的2个503失败保留；PR/main CI尚未发生，不能由分支CI代替。

根据[工程规范PR前展示并确认](../../../docs/engineering-workflow.md#冻结基准逐项复核与-pr-前截图确认)，须向用户实际展示上述明确C1截图并取得确认后再开PR。新旧冻结输入确认与工程检查均不能代替此门禁。Git合并、设备采用及完整产品验收分记。
