# A01–A08 讨论前的v8阅读

2026-12-04。只读盘点本机HTTP的v8固定HTML，SHA256 `0f1dd7af585bbfa7a6024510b1e5a27d21f54631439ff6ebc9fb541d73a50db4`，1,212,366 bytes。使用隔离浏览器和虚构示例，未调用真实模型或外部服务，未修改v8源码、ZIP、既有spec或两份canonical。

实际交互及DOM/状态见 [read-observations.json](read-observations.json)。PM根通过view_image实际打开以下四张阅读图；它们是面板/弹窗阅读截图，不当作新UI设计或产品验收。

- [首页建议与来源](01-home-context.png)
- [Case上下文和管理草稿入口](02-case-context.png)
- [Task自由提问进入B候选弹窗](03-task-proposal.png)
- [窄屏停止模拟](04-stopped-mobile.png)

要点：仅导航保留原讨论对象，从新对象重新打开会清消息；同对象关闭重开保内存消息但丢未发送输入；刷新丢会话/候选，已采用B编辑稿仍保留且保存版未变。Task部分自由问题未写入user消息便进入B建议；真实采用沿B接缝只入编辑稿。上述差异供 [43项待决策稿](../../OptraCall_A01-A08_待决策清单_v0.1.md)讨论，本次不更新产品基线已确认统计。
