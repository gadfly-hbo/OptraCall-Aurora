# W01–W08 spec 与 UI demo v2

2026-12-03。用户已确认全部27项建议；本轮将其固化为 [spec](spec.md)，并交付 [v2 可交互 HTML](../../../docs/prototypes/management-hub-v2/index.html)。v1 保留原字节。

## 交付与范围

- [产品讨论稿 v0.5 / 修订2](../../../docs/OptraCall_产品讨论稿_v0.5.md)及[功能清单 v0.1 / 修订2](../../../docs/OptraCall_功能模块清单_v0.1.md)：W 的27个子决定已确认，其余104个主条目继续待讨论，主清单仍112条。
- 全局壳与位置/草稿、单一本地空间、个人关注、六类搜索、待处理中心、独立设备主题、窄屏键盘、入门和指南问答已接入 v2。
- [演示说明](../../../docs/prototypes/management-hub-v2/README.md)、[ZIP](../../../docs/prototypes/management-hub-v2/optracall-management-hub-v2.zip)、[目标清单与分工](tasks.md)。

此为浏览器模拟原型。生产源码、SDK/依赖、真实模型/云服务/MCP/GitHub认证、数据库及设备部署未改。本地单空间、云账号与个人操作者是演示模型，不代表真实多租户/权限实现。Pi 的统一管理辅助角色保留。

## 验证

最终候选：`8bbb57dfacabbbb944ffaa81daba4e2fbd145b4d60449dd1135a1aeb8e7ebc5b`。

| 检查 | 范围 | 证据 |
| --- | --- | --- |
| 全局行为 | 14组，覆盖27项中的可观察交互及关键状态边界 | [W结果](evidence/w-results.json)、[脚本](evidence/verify-w.mjs) |
| 旧业务桌面回归 | 14条，含两任务路径、辅助采用、外发/接收/验收、准确旧依据、知识发布和离线撤回 | [桌面结果](evidence/regression-results.json) |
| 窄屏核心回归 | 11条，390px深色下Case、说明书、外发、交付、接收/验收及重开 | [窄屏结果](evidence/narrow-regression-results.json) |
| 布局 | 16状态×3宽度×浅深=96状态，页面和对话框无横向溢出 | [布局结果](evidence/layout-results.json) |
| 发布名称保全 | 在线发布后、本地改名；离线发布意图后、本地改名再同步，均保持准确云搜索 | [2条反例回归](evidence/published-search-results.json)、[RED记录](evidence/published-search-red.json) |
| 帮助追问相关性 | 从说明书转问交付验收时切换准确指南；点名优先、引用版本准确、Task不变 | [反例回归](evidence/help-followup-results.json)、[RED记录](evidence/help-followup-red.json) |
| 文档/构建保全 | 27决定、112主条目、链接、内嵌源码、ZIP读回、v1所有文件hash | [清单](evidence/manifest.json)、[文档检查](evidence/document-checks.json) |
| 独立非作者复核 | 最终完整候选14/14 PASS，27项映射与修复反例；前后hash一致 | [独立复核](evidence/independent/review.md) |

浏览器最终运行未发起第三方请求，无脚本异常。独立复核记录了一条本机预览 favicon.ico 的404，不影响原型行为。失败夹具与修正、复杂配置窄屏限制及 file:// 管理策略见[验证说明](evidence/test-notes.md)。不把浏览器结果当作真实服务、手机远程访问、全套生产无障碍或产品上线证明。

## 预览

- [工作台](evidence/preview-home-1440-light.png)
- [搜索](evidence/preview-search-1440-light.png)
- [待处理／窄屏深色](evidence/preview-inbox-390-dark.png)
- [帮助中心](evidence/preview-help-1440-light.png)

本轮阶段为已确认W决定的原型实现与工程验证；用户对v2的实际体验、其他模块逐项决定及后续生产实施分别继续。
