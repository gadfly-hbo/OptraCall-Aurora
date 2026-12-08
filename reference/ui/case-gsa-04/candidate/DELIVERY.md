# 侧栏收起与星图全屏 · 候选04交付

2026-12-08，Issue29。当前LC-04-c1只读设计候选可交付用户审阅，具体UI待确认。

[打开单文件HTML](OptraCall-Aurora-侧栏与星图全屏-候选04.html)。桌面顶栏左侧面板按钮收起/展开左栏，收起后保图标/数量/名称提示并记住设备偏好；手机仍用抽屉。星图工具栏“全屏”铺满，Esc/退出按钮返回，保范围/选择/查询/过滤/相机/临时拖点；不支持/拒绝时明确页面专注。切原对象或离开时退出，刷新不自动全屏。

HTML SHA256 `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`；candidate-manifest SHA256 `8fb1eae1d06251e92db339ab88e430db87c77e20b6399601240343dbca4c4038`，153固定项。原SG-03-c3及冻结输入不改。103 source中98不变、app/base/global-state三变、layout-controls.js/css两新；星图模型/读取资格/业务命令原字节保持。

[冷非作者报告及LC01–07矩阵](review/independent/report.md)判定本轮两项增量无阻断；153项零漂移、隔离重建同字节，17组新增焦点检查、16张亲看图，16个报告链接有效。[末次读回](review/independent/final-check.json)。真实Chromium原生API激活/HTML目标与Esc/按钮/浏览器退出已验；拒绝/不支持/延迟为分列受控场景，不混作原生成功。1440/1024/390亮暗、900/390抽屉焦点、重开/偏好保存失败、合并主题语言、全屏重绘/路由/迟到取消和不接管其他全屏已验。语言只证明偏好合并，不代表新增控件完整英文覆盖。

作者初版真实迟到获准清理RED（HTML56021ae…）保history/late-request-red，修后离路由及Esc取消均独立重验。原始探针错误和既有知识懒归一化原始差异均保：03同导航与04的10条asset差异逐项相等，属既有行为；侧栏单独及全屏正常/失败路径业务快照仍不变，未改旧业务换绿。详见[作者记录](review/author-report.md)与独立报告。

本轮只仓外Demo，使用隔离模拟数据/设备偏好。原生API结果是本次Chromium环境证据，不代表Mac操作系统屏幕或file://已验证。NOT_RUN：生产/真实SQLite/鉴权并发规模/全B40/E65/G48/KC48、跨浏览器/触屏/屏幕阅读器/Mac双击及设备采用；无SDK/模型/云/渠道/安装。main仍3c5fa0914a853d1fc698d1dbfb5150e127b9344c，原attachments保留。生产实施/迁移/产品对齐回归/产品截图验收/I04D/PR/CI/两Mac继续暂停。

[收起预览](screenshots/preview-sidebar-collapsed.png)、[原生全屏预览](screenshots/preview-star-fullscreen.png)是最终HTML真实截图，root已亲看，非生产产品截图。完整候选153项不包含后增独立报告/本回执，delivery-manifest另固定整个最终交付目录；ZIP逐项按原字节回读核验。
