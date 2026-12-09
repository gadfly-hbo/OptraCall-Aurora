# MAIL 编码前真实阅读

基线04 HTML sha256 `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`。root在本Cloud使用已安装真实Chromium/Playwright，经127.0.0.1:4320 HTTP渲染，1440×1000、1024×900、390×844，亲自操作收件/草稿/全部、任务选择、展开正文、Case总览、侧栏收起及外观弹窗。原图和DOM/控件/几何记录在`/workspace/artifacts/mail/baseline/`，已实际用view_image亲看initial-1440、draft-reader-1440、cases-1440、reader-390、collapsed-1024、theme-1024，不以脚本完成冒称实物已读。

共享桌面连接本轮仍报`the gaas-browser node_repl sandbox cannot be disabled`；没有更改权限/策略。按cloud-desktop技能使用项目现有真实浏览器正常HTTP操作，不访问Mac/外站会话。脚本read-demo.mjs、operate-demo.mjs、operate-demo-extra.mjs在隔离artifacts保留，后续固定证据时归档。

| 04骨架/状态 | 观察与正式要求 | 生产映射 |
| --- | --- | --- |
| 1440默认信箱 | 240侧栏，48顶栏，368列表，其余阅读；蓝选中、细边线、白卡与浅底 | app shell + mail.css；Task同源投影，不能保旧Case首页骨架 |
| 1024/图标侧栏 | 展开224、收起76，列表310；桌面仍双列 | 设备偏好/sidebar class，独立面板滚动 |
| 390列表/阅读 | ≤767选任务进入单阅读、返回列表；≤960导航抽屉 | URL保存选择/筛选，返回不丢稿，原深链保留 |
| 草稿信封/Brief | 任务名、发件/收件/Case/日期；正文/资料与操作分层 | MailTaskReader + useBrief/BriefBody/准确reader；无交接不显示已发送 |
| 往来 | 原Demo有模拟回信/收取/交付 | 复用真实CollaborationPanel；未接线交付禁用并说明，不迁模拟动作 |
| Case总览 | 两列卡、业务标题/背景、计数、人员与进入Case | 现Case真实目录重排，保筛选/结束/历史入口，G/S未实现不造数 |
| 主题/收起 | 本设备偏好/外观弹窗，品牌slogan保持 | 合并偏好、失败提示、初始亮色及三主题 |

原型实测mail-shell可能随长正文撑高，390侧栏动画中间帧不可作验收；生产按CA22落实视口内独立滚动并在稳定态截图。未接线的有交付/模型/推荐等按正式合同标明，不从Demo虚构数据推导完成。
