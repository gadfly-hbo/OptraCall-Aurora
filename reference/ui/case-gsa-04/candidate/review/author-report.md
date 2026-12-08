# 侧栏与全屏 · 作者记录

2026-12-08，root唯一写入新source/规格/验证；layout_controls_assessment只读评估，非最终复核。任务沿Issue29，云环境运行，主仓3c5fa0/原attachments未改；仅仓外派生04。

编码前用现有Chromium156/Playwright、loopback完整03-c3原字节、阻断外网，亲自操作Case聚焦/点选/缩放、900侧栏抽屉/Esc、390详情关闭和缩放，并看input-desktop/input-mobile图。原始DOM/CSS/控件及状态见input-reading.json/read-input.mjs；240px侧栏/48px顶栏及固定560px星图映射为桌面76px图标栏、稳定HTML元素原生全屏和铺满视口的同一sg-shell。

输入读取探针曾误点390已打开详情后的inert背景缩放按钮，真实页面正确阻挡；保read-input-probe-drawer-blocked.*，先Esc关闭详情后读取通过，非产品RED。

实现新增layout-controls.js/css，复用D.render、设备偏好对象和原星图。Fullscreen目标documentElement稳定且包含toast，不用会被D.render删除的sg-shell。fullscreenchange同步实际原生状态，专注为显式回退；代际标识仅治理UI申请，非Agent Runtime/业务队列。Esc捕获仅限本功能活动/待准时；离开路由和迟到获准清理，不退出其他元素拥有的全屏。原SG读取/过滤/关系/业务命令源码未改。

作者实际检查见controls-results.json、extra-results.json、late-fullscreen-results.json、final-captures.json。原生成功以真实document.fullscreenElement===document.documentElement证明；拒绝/不支持为受控替身负例。延迟场景先受控挂起Promise，再由诊断按钮真实点击调用原生请求模拟迟到获准，不能当普通进入证明。截图带诊断按钮只作失败/因果证据，不作为用户主预览。

因果RED：初版离开星图时取消待准，之后实际迟到获准仍全屏；HTML56021ae…、原JS/脚本/结果及binding保history/late-request-red。修正迟到成功按当前是否仍需要此UI申请接纳或退出，不借已清空的owns标记漏清理；离开及Esc取消两路径重验为绿。原FAIL不改写。

验证覆盖桌面收起/展开/提示/计数/切路由和重开；设备保存失败仅本页生效、重开原偏好；主题/语言合并；真实全屏与Esc/按钮/浏览器退出、筛选/主题重绘、原对象跳转、刷新不重入、拒绝/不支持专注回退、不接管他人全屏、900抽屉焦点及390全屏详情退出。视图操作前后Case/Task/Goal切片一致，页错/外部请求均记录。具体结果按各JSON实际hash，不挪旧探针为本版PASS。

四原则：只改环境阅读空间/本地外观，复用现有投影/设备层与浏览器能力，无业务推理/SDK/新队列/权限放宽；不增人的重复维护。全屏不持久授权，浏览器决定原生准入；拒绝仍提供安全专注和退出。SG/GSA/准确版本/Case-Task/知识权限继续沿前身，不以图形设计证明完整合同。

本轮不运行全B40/E65/G48/KC48/生产鉴权并发规模/SDK/模型/云/渠道/两Mac/PR/CI。真实跨浏览器/触屏/屏幕阅读器及Mac原生屏幕未验证，产品/I04D暂停未恢复。完整候选非作者检查后再给最终设计结论；作者自测不代填独立PASS。

最终候选HTML `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`。上述三组结果均绑定本版，controls六组/extra五组/late因果重验通过；final-captures本版原生Fullscreen为true、Esc后选中c:c01保持。root已亲自查看preview-sidebar-collapsed及preview-star-fullscreen原图。全屏壳覆盖1440×1050，折叠保76px图标栏。
