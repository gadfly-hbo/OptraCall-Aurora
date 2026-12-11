# KC4 编码前真实 UI 阅读

root已用项目Playwright与实际Chromium156亲自操作冻结04、main79实际Host的普通知识接收及规范包预检，并用view_image逐一亲看四图（UI编码前）；见[evidence/ui-reading/reading.json](evidence/ui-reading/reading.json)，冻结SHA256 d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2。

冻结04点击知识资产→接收知识，核名称/正文、三组可折叠字段、独立本地确认、底部取消/确认；生产main79执行相同动作，再选择normal-three真实ZIP进入预检，当前仅材料保存。

|冻结骨架|当前生产/本包映射|
|---|---|
|知识页标题/蓝色接收入口/目录|沿Knowledge页面，不重做首页或导航|
|740px modal.wide/可滚动body/固定footer|沿Dialog及现有package form；接收所选知识为不同明确动作|
|名称+正文轻接收/三个details|原KnowledgeForm保持独立；包元数据放准确来源，不截断或伪映射|
|650详情/366窄屏|沿准确reader，新增映射/原声明/逐项回执，窄屏按现有max-width|
|蓝色/亮暗system/邮箱侧栏|沿现有token，不动冻结字节/品牌口号|

实际本地浏览器因共享进程资源沿公开single-process/低线程参数，不作为进程隔离/代理/字体引擎认证；正常远端CI仍原配置。最初file协议导航被策略拒绝，后用本机只读HTTP提供原字节，未修改浏览器策略或冻结文件。read-ui.log保原错误。准备旧库首轮漏设FK-off导入失败，未改历史库；另建隔离目录按既有fixture安装法修正，实际main79服务完成保存/关闭/重开。
