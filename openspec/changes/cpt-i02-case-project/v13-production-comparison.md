# 冻结 v13 与 I02-A 生产实现

本说明回应用户关于重复开发/是否阅读已确认v13的询问；不新增产品或设计决定，产品候选仍758a7c4，未改代码。

实施者在UI编码前已用真实Chromium阅读并操作冻结v13：工作台到Case目录、详情五页签、创建/编辑、推进/观察、结束/重开、可选Project创建/详情及1440/1024/390亮暗/移动导航。共享桌面工具连接失败的原事实也已记录；采用真实headless浏览器并实际查看原图，未仅靠文本解析。阅读/DOM-CSS/生产映射见[编码前回执](ui-mapping.md)，原图在evidence/baseline。用户询问后再次核11份输入hash全部匹配，reference相对main基线无差异。

| 已确认输入 | 本切片生产落实 | 当前边界 |
| --- | --- | --- |
| v13固定侧栏/顶栏、双目录/筛选/列表卡片、Case五页签、Project单页主次/响应式、创建与生命周期弹窗 | app.tsx/ui.tsx/forms.tsx/app.css按该骨架实现React组件；详情主辅、导航/焦点/滚动、亮暗及长文真实浏览器对照 | 同一设计落到生产，仍按冻结v13及已批准品牌增量逐项验收；完整业务继续实施 |
| v13原型数据与模拟操作 | React→typed HTTP→Host command→SQLite，真实ID/编号/revision、保存/重启重开、冲突/UNKNOWN及源事件 | 原型mock/Demo Store未成为正式账本；新增真实接线为本阶段工程工作，不另建一套Demo |
| 最新品牌增量 | 名称OptraCall-Aurora、蓝色、首次亮色，保三项设备主题 | 已批准覆盖原v13品牌紫色/旧默认；原v13原件保持不变 |
| 已确认全产品范围 | I02-A先接C/P轻属性/状态/逐轮依据/历史 | 决定反馈、准确引用、节点约定、Task/Brief/manual及其余领域按原规格继续，禁用/暂不可得只是阶段状态，不是删减产品方案 |

同视口实物：[冻结Case 1440](evidence/baseline/freeze-case-detail-1440.png) / [生产Case 1440](evidence/product-758a7c4/case-overview-1440-light.png)；[冻结Project 1440](evidence/baseline/freeze-project-detail-1440.png) / [生产Project 1440](evidence/product-758a7c4/project-1440-light.png)。原型有演示任务/项目/反馈；生产图是实际创建的合成空任务数据，不能为视觉填满而制造业务事实。

本轮请求确认的依据是用户明确要求及工程规范“PR前展示并确认”真实产品截图：核实现是否落实既有Demo，不重新请用户批准产品方案。用户先前的询问按澄清处理，得到说明后已明确回复“明白了，确认I02-A”，见[确认记录](approval.md)。据此推进PR及真实CI，未授权Mac操作。完整逐项差异与复核结论仍以最终非作者矩阵为准，原五项FAIL及纠正保留。
