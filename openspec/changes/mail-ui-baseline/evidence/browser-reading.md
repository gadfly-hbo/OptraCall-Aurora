# 新 UI 只读评估阅读回执

2026-12-08，本 chat Codex 在固定基准前已亲自通过项目现有真实 Chromium 156 私有 Playwright context 渲染、操作新 Demo 与旧 v13，查看原始截图及 DOM/CSS；共享浏览器因 `the gaas-browser node_repl sandbox cannot be disabled` 启动失败后使用此后备浏览器。未安装工具、未复用用户浏览器会话。私有 loopback 静态服务和所有临时浏览器已停止；外网请求 0，pageerror 0。不把浏览器脚本或摘要本身称为视觉验收。

## 操作与结构

实际点击信箱分类、Case 筛选／总览、Project、Task 表格与看板入口、知识、战略目标、设置、主题选择、中／EN、撰写／内联说明书编辑；保存新 Brief 后重开并核 handoff 不变；打开交付／验收选择；生成合成阶段交付后点全局收取并重开；键盘 j 选择。1440 亮／暗、1024／900／768、390 列表／读信／返回／菜单均已观察。

- 1440 桌面：左栏240、顶栏48、列表368、阅读区约832 CSS px；新 `mail.css`／`views-mail.js` 覆盖 home，外壳蓝／白／灰。
- ≤960 侧栏抽屉，≤767 列表／阅读独立屏和返回。实测1440面板随内容撑到约1347，1024约1534；390阅读区约405，存在内部裁切，已纳 MU09。
- `views-mail.js` 的 `outboundMessageHTML` 取当前 Brief，导致 saved2／handoff1 却显示发出v2；`mail-refresh` 遍历空间 Task 调 `D.eReceive`，不受当前 Case 筛选限定；home 无工作台别名路由；i18n 匹配全 DOM 文字。以正式合同处理，冻结源不修改。

原始 Demo 截图（非生产验收截图）：[1440亮](new-initial-1440.png)、[1440暗](new-dark-final-1440.png)、[390阅读](new-390-reader.png)、[仅保存新版却显示发出](new-saved-vs-handoff.png)。[收取前后实测](receive-scope.json)来自合成资料，pending1→0、67bytes保全且重开仍在、Task仍running；无真实渠道。

## 生产比较及错误区分

已对 main `81122b8e25114263a8964864266f5dab51effa67` 的实际生产构建以隔离合成 SQLite schema9、真实 HTTP/Host 操作 Case／Project／Task／Brief／manual 页面作只读布局比较。JS SHA256 `6b59506e0c41c795feb17c43baec5eeb2ed82ecb36c9ef75635755abac59b69a`、CSS `a13df54f522f11f9363bbd0b6adb2fc92702200a3cc6d56696aff8ac1b09a5c9`，与既有受验资产相同；build dirty=true仅因用户附件未跟踪。该比较只用于新旧映射，不是新 UI 已实现或新一轮产品回归／截图确认。

初次主题探针假设直接切换，实际先打开外观对话框，探针中止；随后实际选主题再验证。初次生产合成请求把 URL 已含 id 重复放入 body，严格合同返回400，修正 fixture 后继续。两者为评估脚本错误，未冒充产品 RED；共享浏览器启动失败也未记 PASS。完整原始评估包仍在云工作区 `/workspace/scratch/ui-mail-redesign-review/`，可复用但不作为跨环境证据唯一入口；本目录保留来源差异、关键原图及合成收取实测。

## 映射与限制

生产按 MU01–10 对照已有 I02A/B/C、I03T、I03B、I06F、I04H：外壳／导航／列表阅读／正文与往来呈现待调整，根模型／实际 API／SQLite／准确版本／文件服务继续复用。尚未恢复编码，不编造精确新组件文件名或已通过的新 UI 回归。知识／工作台／SDK／云／市场仍按各自真实实施阶段；Demo合成状态不成为产品能力。
